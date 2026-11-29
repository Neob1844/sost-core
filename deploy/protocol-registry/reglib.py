"""Sovereign Stock Token - SOST · Protocol Registry 2.0 — shared library.

Two independent layers, never mixed:
  * index.db  — ON-CHAIN layer. Rebuildable at any time from the chain (read-only RPC). Holds every
                `sost-protocol <record> <anchor>` Open Note capsule, its block, signer and status. Two capsule forms:
                  v1  `sost-protocol <record 1-30> <16 hex>`          64-bit prefix of a SHA-256 (legacy)
                  v2  `sost-protocol <record 1-22> <43 base64url>`    the FULL 256-bit SHA-256 (RFC 4648 §5, no padding)
                Both fit the 80-byte Open Note policy; the index stores the anchor as lowercase hex (16 or 64).
  * meta.db   — OFF-CHAIN layer. Signed submissions (public card + optional PDF), moderation decisions,
                moderators, sessions and an append-only audit log. Cannot be rebuilt from the chain: backed up.

No private key, password or RPC credential is used anywhere: the chain is read through the node's public
read-only RPC proxy, and every submission is authenticated by an ECDSA secp256k1 signature made in the
user's own wallet (verified with the `cryptography` library, never hand-written crypto).
"""
import base64
import hashlib
import json
import os
import re
import secrets
import sqlite3
import time
import urllib.request

# ----------------------------------------------------------------------------------------------- config
CFG = {
    "rpc_url": os.environ.get("REG_RPC_URL", "http://127.0.0.1:18299/"),
    "data_dir": os.environ.get("REG_DATA_DIR", "/var/lib/sost-registry"),
    "listen_host": os.environ.get("REG_LISTEN_HOST", "127.0.0.1"),
    "listen_port": int(os.environ.get("REG_LISTEN_PORT", "18510")),
    "start_height": int(os.environ.get("REG_START_HEIGHT", "7000")),   # capsules exist from V12 (#7,350)
    "public_base": os.environ.get("REG_PUBLIC_BASE", "https://sostcore.com"),
    "rpc_rate": float(os.environ.get("REG_RPC_RATE", "25")),          # max RPC requests / second (indexer)
    "max_pdf_bytes": int(os.environ.get("REG_MAX_PDF", str(10 * 1024 * 1024))),
    "pending_quota_bytes": int(os.environ.get("REG_PENDING_QUOTA", str(500 * 1024 * 1024))),
    "max_pending_per_signer": int(os.environ.get("REG_MAX_PENDING", "3")),
    # Public card submissions stay closed until the production auth/security checks pass (owner GO condition 10).
    "submissions_open": os.environ.get("REG_SUBMISSIONS_OPEN", "0") == "1",
    # Pilot: while closed, only these registering addresses may submit cards (comma separated; empty = nobody).
    "submit_pilot": {x.strip() for x in os.environ.get("REG_SUBMIT_PILOT", "").split(",") if x.strip()},
    # Pilot phase: anyone may REQUEST pilot access (signed); an admin approves it. Approved addresses may then submit.
    "pilot_requests_open": os.environ.get("REG_PILOT_REQUESTS", "1") == "1",
    "max_pilot_pending": int(os.environ.get("REG_MAX_PILOT_PENDING", "500")),
    # Operating mode. "pilot": moderated, permissioned (phase 1). "auto": autonomous: any address that proves control of
    # the registry transaction's signing key publishes automatically once the automatic checks pass.
    "mode": os.environ.get("REG_MODE", "pilot"),
    # Public PDF uploads (auto mode). Enabled only after the production security tests pass.
    "doc_uploads": os.environ.get("REG_DOC_UPLOADS", "1") == "1",
    "require_av": os.environ.get("REG_REQUIRE_AV", "1") == "1",          # no antivirus verdict -> never published
    "clamscan": os.environ.get("REG_CLAMSCAN", "/usr/bin/clamscan"),
    "av_min_free_mb": int(os.environ.get("REG_AV_MIN_FREE_MB", "1700")),  # protect the node: scan only with RAM free
    "public_quota_bytes": int(os.environ.get("REG_PUBLIC_QUOTA", str(5 * 1024 ** 3))),
    "daily_subs_per_signer": int(os.environ.get("REG_DAILY_SUBS", "12")),
    "daily_bytes_per_signer": int(os.environ.get("REG_DAILY_BYTES", str(40 * 1024 * 1024))),
    "rate_post_per_min": int(os.environ.get("REG_RATE_POST", "20")),      # per client (hashed IP)
    "rate_submit_per_min": int(os.environ.get("REG_RATE_SUBMIT", "4")),
    "rate_report_per_hour": int(os.environ.get("REG_RATE_REPORT", "6")),
    "max_pdf_pages": int(os.environ.get("REG_MAX_PDF_PAGES", "2000")),
    "max_pdf_objects": int(os.environ.get("REG_MAX_PDF_OBJECTS", "200000")),
    "challenge_ttl": 600,
    "session_ttl": 1800,
}
OFFICIAL_SIGNERS = {
    "sost1059d1ef8639bcf47ec35e9299c17dc0452c3df33": "genesis / SOST developer fee wallet",
    "sost1a8eae8f80fedd8d86187db628a0d81e0367f76de": "SOST developer",
    "sost1ca9097d830b74495b95db9d779ad63c90579bc18": "Protocol Registry operator",
}
CAPSULE_RE = re.compile(r"^sost-protocol ([a-z0-9-]{1,30}) ([0-9a-f]{16})$")                 # v1: 64-bit prefix
CAPSULE_V2_RE = re.compile(r"^sost-protocol ([a-z0-9-]{1,22}) ([A-Za-z0-9_-]{43})$")        # v2: full SHA-256
# v3 (29-11-2026): same full SHA-256, shorter technical prefix "sost" -> record names up to 31 characters.
# "sost-protocol" and "sost" are internal on-chain identifiers, not product names; all three versions stay valid forever.
CAPSULE_V3_RE = re.compile(r"^sost ([a-z0-9-]{1,31}) ([A-Za-z0-9_-]{43})$")
TXID_RE = re.compile(r"^[0-9a-f]{64}$")
ADDR_RE = re.compile(r"^sost1[0-9a-f]{40}$")
SHA_RE = re.compile(r"^[0-9a-f]{64}$")
CATEGORIES = ["research", "invention", "technology", "software", "documentation", "publication", "protocol", "other"]


def now():
    return int(time.time())


def paths():
    d = CFG["data_dir"]
    return {
        "index": os.path.join(d, "index.db"),
        "meta": os.path.join(d, "meta.db"),
        "pending": os.path.join(d, "docs", "pending"),
        "public": os.path.join(d, "docs", "public"),
        "quarantine": os.path.join(d, "docs", "quarantine"),
        "export": os.path.join(d, "export"),
        "backups": os.path.join(d, "backups"),
        "state": os.path.join(d, "indexer-state.json"),
    }


def ensure_dirs():
    p = paths()
    for k in ("pending", "public", "quarantine", "backups", "export"):
        os.makedirs(p[k], mode=0o750, exist_ok=True)


# ----------------------------------------------------------------------------------------------- databases
INDEX_SCHEMA = """
CREATE TABLE IF NOT EXISTS blocks(height INTEGER PRIMARY KEY, hash TEXT NOT NULL, time INTEGER);
CREATE TABLE IF NOT EXISTS entries(
  txid TEXT PRIMARY KEY, height INTEGER, block_hash TEXT, time INTEGER, position INTEGER,
  signer TEXT, record TEXT, anchor TEXT, capsule_text TEXT,
  status TEXT NOT NULL,                 -- CONFIRMED | REORGED
  first_seen INTEGER, updated INTEGER);
CREATE INDEX IF NOT EXISTS entries_height ON entries(height);
CREATE INDEX IF NOT EXISTS entries_record ON entries(record);
CREATE TABLE IF NOT EXISTS mempool(txid TEXT PRIMARY KEY, signer TEXT, record TEXT, anchor TEXT,
  capsule_text TEXT, first_seen INTEGER, last_seen INTEGER);
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, txid TEXT, event TEXT,
  height INTEGER, block_hash TEXT);
CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY, v TEXT);
"""

META_SCHEMA = """
CREATE TABLE IF NOT EXISTS challenges(nonce TEXT PRIMARY KEY, purpose TEXT, subject TEXT, created INTEGER,
  expires INTEGER, used INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS submissions(
  id TEXT PRIMARY KEY, txid TEXT NOT NULL, signer TEXT NOT NULL, pubkey TEXT NOT NULL, created INTEGER,
  status TEXT NOT NULL,       -- PENDING | APPROVED | REJECTED | CHANGES_REQUESTED | WITHDRAWN | SUPERSEDED
  payload TEXT NOT NULL,      -- exact JSON string the signer signed (sha256 is inside the signed message)
  message TEXT NOT NULL, signature TEXT NOT NULL,
  doc_sha256 TEXT, doc_size INTEGER, doc_name TEXT, doc_role TEXT, doc_publish INTEGER DEFAULT 0,
  doc_anchor_match INTEGER DEFAULT 0, full_sha256 TEXT, full_sha256_verified INTEGER DEFAULT 0,
  ip_hash TEXT, decided_by TEXT, decided_at INTEGER, decision_note TEXT);
CREATE INDEX IF NOT EXISTS sub_txid ON submissions(txid);
CREATE INDEX IF NOT EXISTS sub_status ON submissions(status);
CREATE TABLE IF NOT EXISTS moderators(address TEXT PRIMARY KEY, role TEXT NOT NULL, added_at INTEGER,
  added_by TEXT, active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY, address TEXT, created INTEGER, expires INTEGER);
CREATE TABLE IF NOT EXISTS pilot_access(
  address TEXT PRIMARY KEY, pubkey TEXT NOT NULL,
  status TEXT NOT NULL,       -- PENDING | APPROVED | REJECTED | REVOKED
  note TEXT, message TEXT NOT NULL, signature TEXT NOT NULL, requested_at INTEGER, ip_hash TEXT,
  decided_by TEXT, decided_at INTEGER, decision_note TEXT);
CREATE INDEX IF NOT EXISTS pilot_status ON pilot_access(status);
CREATE TABLE IF NOT EXISTS reports(
  id TEXT PRIMARY KEY, ts INTEGER, txid TEXT NOT NULL, reason TEXT NOT NULL, details TEXT, contact TEXT, ip_hash TEXT,
  status TEXT NOT NULL DEFAULT 'OPEN',   -- OPEN | ACTIONED | DISMISSED
  decided_by TEXT, decided_at INTEGER, decision_note TEXT);
CREATE INDEX IF NOT EXISTS reports_status ON reports(status);
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, actor TEXT, action TEXT,
  target TEXT, detail TEXT);
CREATE TRIGGER IF NOT EXISTS audit_no_update BEFORE UPDATE ON audit BEGIN SELECT RAISE(ABORT,'audit is append-only'); END;
CREATE TRIGGER IF NOT EXISTS audit_no_delete BEFORE DELETE ON audit BEGIN SELECT RAISE(ABORT,'audit is append-only'); END;
"""


def connect(which):
    p = paths()[which]
    db = sqlite3.connect(p, timeout=30, isolation_level=None)   # explicit BEGIN/COMMIT
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA journal_mode=WAL")
    db.execute("PRAGMA synchronous=FULL")
    db.execute("PRAGMA foreign_keys=ON")
    db.executescript(INDEX_SCHEMA if which == "index" else META_SCHEMA)
    if which == "meta":                                   # additive, idempotent migrations
        have = {r["name"] for r in db.execute("PRAGMA table_info(submissions)")}
        for col, ddl in (("scan_result", "TEXT"), ("scanned_at", "INTEGER")):
            if col not in have:
                db.execute("ALTER TABLE submissions ADD COLUMN %s %s" % (col, ddl))
    return db


def audit(db, actor, action, target, detail=None):
    db.execute("INSERT INTO audit(ts,actor,action,target,detail) VALUES(?,?,?,?,?)",
               (now(), actor, action, target, json.dumps(detail, sort_keys=True) if detail is not None else None))


def backup(which, keep=14):
    """Online, consistent SQLite backup (sqlite3 backup API) into backups/, keeping the newest `keep` files."""
    p = paths()
    src = connect(which)
    name = "%s-%s.db" % (which, time.strftime("%Y%m%dT%H%M%SZ", time.gmtime()))
    dst_path = os.path.join(p["backups"], name)
    dst = sqlite3.connect(dst_path)
    with dst:
        src.backup(dst)
    dst.close(); src.close()
    os.chmod(dst_path, 0o640)
    olds = sorted(f for f in os.listdir(p["backups"]) if f.startswith(which + "-") and f.endswith(".db"))
    for f in olds[:-keep]:
        os.remove(os.path.join(p["backups"], f))
    return dst_path


# ----------------------------------------------------------------------------------------------- chain (read-only)
class RPC:
    """Read-only JSON-RPC client for the node's public proxy. Rate limited; no credentials."""
    ALLOWED = {"getblockcount", "getblockhash", "getblock", "gettransaction", "getrawmempool", "getinfo"}

    def __init__(self, url=None, rate=None):
        self.url = url or CFG["rpc_url"]
        self.min_gap = 1.0 / (rate or CFG["rpc_rate"])
        self._last = 0.0

    def call(self, method, params=None):
        if method not in self.ALLOWED:
            raise ValueError("method not allowed: " + method)
        gap = self._last + self.min_gap - time.monotonic()
        if gap > 0:
            time.sleep(gap)
        self._last = time.monotonic()
        body = json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params or []}).encode()
        req = urllib.request.Request(self.url, data=body, headers={"Content-Type": "application/json",
                                                                   "User-Agent": "sost-registry-indexer/2"})
        with urllib.request.urlopen(req, timeout=30) as r:
            j = json.loads(r.read().decode())
        if j.get("error"):
            raise RuntimeError("%s: %s" % (method, j["error"]))
        return j.get("result")


def hex_to_text(h):
    try:
        return bytes.fromhex(h).decode("utf-8")
    except Exception:
        return None


def capsule_text_of(tx):
    """Open Note text of a transaction, from the node's decoded capsule or the raw SCPv1 payload."""
    cap = tx.get("capsule")
    if isinstance(cap, dict) and cap.get("type") == "open_note" and isinstance(cap.get("text"), str):
        return cap["text"]
    vout = tx.get("vout") or []
    if vout and isinstance(vout[0].get("payload_hex"), str):
        h = vout[0]["payload_hex"].lower()
        # SCPv1: 'SC' magic, version 1, type 1 = open_note, 12-byte header, body = text_len(1) + text
        if len(h) >= 26 and h[:4] == "5343" and h[4:6] == "01" and h[6:8] == "01":
            n = int(h[24:26], 16)
            return hex_to_text(h[26:26 + 2 * n])
    return None


def b64url_to_hex(s):
    """Canonical unpadded base64url of exactly 32 bytes -> 64 lowercase hex, else None (non-canonical refused)."""
    try:
        raw = base64.urlsafe_b64decode(s + "=")
    except Exception:
        return None
    if len(raw) != 32 or base64.urlsafe_b64encode(raw).decode().rstrip("=") != s:
        return None
    return raw.hex()


def hex_to_b64url(h):
    return base64.urlsafe_b64encode(bytes.fromhex(h)).decode().rstrip("=")


def capsule_v2(record, sha_hex):
    return "sost-protocol %s %s" % (record, hex_to_b64url(sha_hex))


def capsule_v3(record, sha_hex):
    return "sost %s %s" % (record, hex_to_b64url(sha_hex))


def capsule_version(capsule_text):
    p = parse_registry(capsule_text)
    return p["v"] if p else None


def parse_registry(text):
    """v1 -> anchor = 16 hex (64-bit prefix); v2 -> anchor = 64 hex (the whole SHA-256 is on-chain)."""
    if not isinstance(text, str):
        return None
    m = CAPSULE_RE.match(text)
    if m:
        return {"record": m.group(1), "anchor": m.group(2), "v": 1}
    for rx, v in ((CAPSULE_V2_RE, 2), (CAPSULE_V3_RE, 3)):
        m = rx.match(text)
        if m:
            h = b64url_to_hex(m.group(2))
            if h:
                return {"record": m.group(1), "anchor": h, "v": v}
    return None


def anchor_bits(anchor):
    return 4 * len(anchor or "")


def signer_of(tx):
    if tx.get("source_address"):
        return tx["source_address"]
    vin = tx.get("vin") or []
    return vin[0].get("address") if vin else None


# ----------------------------------------------------------------------------------------------- signatures
def sha256_hex(b):
    return hashlib.sha256(b).hexdigest()


def hash160(b):
    return hashlib.new("ripemd160", hashlib.sha256(b).digest()).digest()


def pubkey_to_address(pub_hex):
    return "sost1" + hash160(bytes.fromhex(pub_hex)).hex()


def verify_signature(pub_hex, message, sig_der_hex):
    """ECDSA secp256k1 over SHA-256(message), DER signature — the scheme SOST Wallet uses for signed messages."""
    from cryptography.exceptions import InvalidSignature
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.asymmetric import ec, utils
    if not re.fullmatch(r"0[23][0-9a-f]{64}", pub_hex or ""):
        return False
    if not re.fullmatch(r"[0-9a-f]{16,200}", sig_der_hex or ""):
        return False
    try:
        pub = ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256K1(), bytes.fromhex(pub_hex))
        digest = hashlib.sha256(message.encode("utf-8")).digest()
        pub.verify(bytes.fromhex(sig_der_hex), digest, ec.ECDSA(utils.Prehashed(hashes.SHA256())))
        return True
    except (InvalidSignature, ValueError):
        return False


# Domain-separation headers of the signed messages. v2 uses the official name; the v1 header (used until 29-11-2026)
# is still ACCEPTED so that earlier wallets keep working, but it is never offered any more.
MSG_HEAD = {"submit": ("Sovereign Stock Token - SOST · Protocol Registry - metadata submission v2",
                       "SOST Protocol Registry - metadata submission v1"),
            "login": ("Sovereign Stock Token - SOST · Protocol Registry - moderator login v2",
                      "SOST Protocol Registry - moderator login v1"),
            "pilot": ("Sovereign Stock Token - SOST · Protocol Registry - pilot access request v2",
                      "SOST Protocol Registry - pilot access request v1")}


def submission_message(txid, signer, nonce, payload_sha, legacy=False):
    return (MSG_HEAD["submit"][1 if legacy else 0] + "\n"
            "txid: %s\nsigner: %s\nnonce: %s\npayload-sha256: %s" % (txid, signer, nonce, payload_sha))


def login_message(address, nonce, legacy=False):
    return (MSG_HEAD["login"][1 if legacy else 0] + "\n"
            "address: %s\nnonce: %s\norigin: sostcore.com" % (address, nonce))


def pilot_message(address, nonce, legacy=False):
    return (MSG_HEAD["pilot"][1 if legacy else 0] + "\n"
            "address: %s\nnonce: %s\norigin: sostcore.com" % (address, nonce))


def verify_any(pub_hex, builder, sig_der_hex):
    """Verify against the current header, then the legacy one. Returns the message that verified, or None."""
    for legacy in (False, True):
        m = builder(legacy)
        if verify_signature(pub_hex, m, sig_der_hex):
            return m
    return None


def pilot_status(meta, address):
    r = meta.execute("SELECT status FROM pilot_access WHERE address=?", (address,)).fetchone()
    return r["status"] if r else None


def autonomous():
    return CFG["mode"] == "auto"


def phase():
    return "autonomous" if autonomous() else ("open" if CFG["submissions_open"] else "pilot")


def submissions_allowed(signer, meta=None):
    """Autonomous mode: everyone (control of the signing key is proven by signature). Otherwise: general opening
    (flag), the static pilot list, or an address whose signed pilot request an admin approved."""
    if autonomous() or CFG["submissions_open"] or signer in CFG["submit_pilot"]:
        return True
    return meta is not None and pilot_status(meta, signer) == "APPROVED"


def new_token():
    return secrets.token_hex(32)


# ----------------------------------------------------------------------------------------------- documents
PDF_FORBIDDEN = (b"/JavaScript", b"/JS ", b"/JS(", b"/JS<", b"/Launch", b"/EmbeddedFile", b"/RichMedia", b"/XFA",
                 b"/SubmitForm", b"/ImportData", b"/GoToR", b"/GoToE")


# Names that make a PDF active (scripts, launch, forms that submit, embedded files, 3D/rich media, external go-to).
PDF_FORBIDDEN_NAMES = {"/JavaScript", "/JS", "/Launch", "/EmbeddedFile", "/EmbeddedFiles", "/RichMedia", "/XFA",
                       "/SubmitForm", "/ImportData", "/GoToR", "/GoToE", "/AA", "/3D", "/Sound", "/Movie", "/Rendition",
                       "/Hide", "/SetOCGState"}
PDF_FORBIDDEN_ACTIONS = {"/JavaScript", "/Launch", "/SubmitForm", "/ImportData", "/GoToR", "/GoToE", "/Rendition",
                         "/Sound", "/Movie", "/Hide", "/SetOCGState", "/RichMediaExecute"}
EXEC_MAGIC = (b"MZ", b"\x7fELF", b"\xcf\xfa\xed\xfe", b"\xca\xfe\xba\xbe", b"PK\x03\x04", b"#!")


def check_pdf_bytes(data, max_bytes=None):
    """Cheap byte-level checks (always run first). Returns None or a reason."""
    max_bytes = max_bytes or CFG["max_pdf_bytes"]
    if not data:
        return "empty file"
    if len(data) > max_bytes:
        return "file larger than %d MB" % (max_bytes // (1024 * 1024))
    if any(data.startswith(m) for m in EXEC_MAGIC):
        return "executable or archive, not a PDF"
    if not data.startswith(b"%PDF-"):
        return "not a PDF (missing %PDF- header at byte 0)"
    end = data.rfind(b"%%EOF")
    if end < 0 or end < len(data) - 2048:
        return "truncated or malformed PDF (no %%EOF trailer)"
    if data[end + 5:].strip(b" \t\r\n\x00\x0c"):
        return "data after the final %%EOF (possible polyglot file)"
    for tok in PDF_FORBIDDEN:
        if tok in data:
            return "PDF contains active or embedded content (%s), which is not accepted" % tok.decode()
    return None


def check_pdf_structure(data):
    """Full parse with pypdf (pure Python, maintained library; no hand-written crypto or parser).

    Walks every object reachable from the trailer (this also covers compressed object streams and #xx-escaped names,
    which the byte scan cannot see) and refuses encryption, active content and oversized structures.
    Returns None or a reason. A parser failure is a refusal (fail closed)."""
    try:
        import io
        import logging
        from pypdf import PdfReader
        from pypdf.generic import ArrayObject, DictionaryObject, IndirectObject, NameObject
        logging.getLogger("pypdf").setLevel(logging.ERROR)
    except Exception:
        return "the PDF validator is not available on this server; uploads are refused until it is"
    try:
        rd = PdfReader(io.BytesIO(data), strict=False)
        if rd.is_encrypted:
            return "encrypted or password-protected PDFs are not accepted"
        npages = len(rd.pages)
        if npages < 1:
            return "PDF has no pages"
        if npages > CFG["max_pdf_pages"]:
            return "PDF has more than %d pages" % CFG["max_pdf_pages"]
        seen, stack, count = set(), [rd.trailer], 0
        while stack:
            o = stack.pop()
            if isinstance(o, IndirectObject):
                key = (o.idnum, o.generation)
                if key in seen:
                    continue
                seen.add(key)
                o = o.get_object()
            count += 1
            if count > CFG["max_pdf_objects"]:
                return "PDF structure too large or recursive"
            if isinstance(o, DictionaryObject):
                for k, v in o.items():
                    if k in PDF_FORBIDDEN_NAMES:
                        return "PDF contains active or embedded content (%s), which is not accepted" % k
                    if k == "/S" and isinstance(v, NameObject) and v in PDF_FORBIDDEN_ACTIONS:
                        return "PDF contains a forbidden action (%s)" % v
                    if k == "/Type" and v in ("/EmbeddedFile", "/Filespec") and o.get("/EF") is not None:
                        return "PDF contains an embedded file"
                    if k in ("/Parent", "/P"):          # back-links: the target is reached through the tree anyway
                        continue
                    stack.append(v)
            elif isinstance(o, ArrayObject):
                stack.extend(o)
        for i, page in enumerate(rd.pages):             # every page must decode (catches broken content streams)
            if i >= 50:
                break
            page.get_contents()
    except RecursionError:
        return "PDF structure too deep"
    except Exception as ex:
        return "PDF could not be parsed (%s)" % type(ex).__name__
    return None


def check_pdf(data, max_bytes=None):
    """Return None when acceptable, else a reason: byte checks, then a full structural parse."""
    return check_pdf_bytes(data, max_bytes) or check_pdf_structure(data)


TEXT_LIMITS = {"title": 120, "category": 20, "version": 30, "short_description": 300, "long_description": 6000,
               "author": 120, "doc_name": 120}


def clean_text(v, limit, multiline=False):
    if v is None:
        return ""
    if not isinstance(v, str):
        raise ValueError("text expected")
    v = v.strip()
    bad = re.compile(r"[\x00-\x08\x0b-\x1f\x7f]" if multiline else r"[\x00-\x1f\x7f]")
    if bad.search(v):
        raise ValueError("control characters are not allowed")
    if len(v) > limit:
        raise ValueError("text longer than %d characters" % limit)
    if MARKUP_RE.search(v):     # rendered escaped anyway; refused so mirrors and third-party viewers stay safe too
        raise ValueError("HTML/script markup is not allowed in public text")
    if len(LINK_RE.findall(v)) > 5:
        raise ValueError("too many links in one text field (max 5)")
    return v


MARKUP_RE = re.compile(r"</?(script|iframe|object|embed|svg|img|style|link|meta|form|base|frame|frameset|math)\b|<a\s+href|"
                       r"javascript\s*:|vbscript\s*:|data\s*:\s*text/html|"
                       r"\bon(load|error|click|dblclick|mouse[a-z]*|focus[a-z]*|blur|key[a-z]*|submit|change|input|toggle|"
                       r"begin|end|animation[a-z]*|pointer[a-z]*|wheel|drag[a-z]*|drop|copy|paste|scroll|resize|unload|"
                       r"beforeunload|message|hashchange|popstate)\s*=", re.I)
LINK_RE = re.compile(r"https?://", re.I)


def validate_payload(p):
    """Validate the signed public card. Returns a normalised dict or raises ValueError."""
    if not isinstance(p, dict):
        raise ValueError("payload must be an object")
    allowed = {"v", "txid", "title", "category", "version", "short_description", "long_description", "author", "tags",
               "references", "full_sha256", "document"}
    extra = set(p) - allowed
    if extra:
        raise ValueError("unknown fields: " + ", ".join(sorted(extra)))
    if p.get("v") != 1:
        raise ValueError("payload version must be 1")
    out = {"v": 1, "txid": p.get("txid")}
    if not TXID_RE.match(out["txid"] or ""):
        raise ValueError("bad txid")
    out["title"] = clean_text(p.get("title"), TEXT_LIMITS["title"])
    if not out["title"]:
        raise ValueError("title is required")
    cat = clean_text(p.get("category"), TEXT_LIMITS["category"]).lower()
    if cat not in CATEGORIES:
        raise ValueError("category must be one of: " + ", ".join(CATEGORIES))
    out["category"] = cat
    out["version"] = clean_text(p.get("version"), TEXT_LIMITS["version"])
    out["short_description"] = clean_text(p.get("short_description"), TEXT_LIMITS["short_description"])
    if not out["short_description"]:
        raise ValueError("short public description is required")
    out["long_description"] = clean_text(p.get("long_description"), TEXT_LIMITS["long_description"], multiline=True)
    out["author"] = clean_text(p.get("author"), TEXT_LIMITS["author"])
    tags = p.get("tags") or []
    if not isinstance(tags, list) or len(tags) > 12:
        raise ValueError("tags: up to 12")
    out["tags"] = []
    for t in tags:
        t = clean_text(t, 40).lower()
        if t and not re.fullmatch(r"[a-z0-9][a-z0-9 ._-]{0,39}", t):
            raise ValueError("tag '%s' has invalid characters" % t)
        if t:
            out["tags"].append(t)
    refs = p.get("references") or []
    if not isinstance(refs, list) or len(refs) > 10:
        raise ValueError("references: up to 10")
    out["references"] = []
    for r in refs:
        r = clean_text(r, 300)
        if r and not re.match(r"^(https://|doi:|isbn:|arxiv:|urn:)", r, re.I) and "://" in r:
            raise ValueError("references must be https:// links or doi:/isbn:/arxiv:/urn: identifiers")
        if r:
            out["references"].append(r)
    fs = p.get("full_sha256")
    out["full_sha256"] = None
    if fs:
        if not SHA_RE.match(fs):
            raise ValueError("full_sha256 must be 64 lowercase hex")
        out["full_sha256"] = fs
    doc = p.get("document")
    out["document"] = None
    if doc is not None:
        if not isinstance(doc, dict) or set(doc) - {"sha256", "size", "name", "role", "publish"}:
            raise ValueError("bad document descriptor")
        if not SHA_RE.match(doc.get("sha256") or ""):
            raise ValueError("document sha256 missing")
        if doc.get("role") not in ("registered_document", "public_summary"):
            raise ValueError("document role must be registered_document or public_summary")
        if doc.get("publish") is not True:
            raise ValueError("a document is only sent when the signer explicitly agrees to publish it")
        if not isinstance(doc.get("size"), int) or doc["size"] <= 0:
            raise ValueError("document size missing")
        out["document"] = {"sha256": doc["sha256"], "size": doc["size"], "role": doc["role"], "publish": True,
                           "name": clean_text(doc.get("name"), TEXT_LIMITS["doc_name"]) or "document.pdf"}
    return out

# ----------------------------------------------------------------------------------------------- publication
def publish_submission(meta, sid, actor):
    """Make a submission public (inside the caller's transaction): its PDF moves to public/, it becomes APPROVED and the
    previously published card of the same registry transaction becomes SUPERSEDED. Shared by the API (cards without a
    document) and the scan worker (cards whose PDF passed the antivirus scan)."""
    import shutil
    s = meta.execute("SELECT * FROM submissions WHERE id=?", (sid,)).fetchone()
    if s["doc_sha256"] and s["doc_publish"]:
        dst = os.path.join(paths()["public"], s["doc_sha256"] + ".pdf")
        if not os.path.exists(dst):
            src = None
            for d in ("quarantine", "pending"):
                p = os.path.join(paths()[d], s["doc_sha256"] + ".pdf")
                if os.path.exists(p):
                    src = p
                    break
            if src is None:
                raise RuntimeError("document file missing for " + sid)
            data = open(src, "rb").read()
            if sha256_hex(data) != s["doc_sha256"]:
                raise RuntimeError("document integrity check failed for " + sid)
            shutil.copyfile(src, dst + ".tmp"); os.chmod(dst + ".tmp", 0o640); os.replace(dst + ".tmp", dst)
    for old in meta.execute("SELECT id FROM submissions WHERE txid=? AND status='APPROVED' AND id<>?", (s["txid"], sid)).fetchall():
        meta.execute("UPDATE submissions SET status='SUPERSEDED' WHERE id=?", (old["id"],))
        audit(meta, actor, "SUPERSEDE", old["id"], {"by": sid})
    meta.execute("UPDATE submissions SET status='APPROVED',decided_by=?,decided_at=? WHERE id=?", (actor, now(), sid))
    audit(meta, actor, "PUBLISH", sid, {"txid": s["txid"], "doc": s["doc_sha256"]})
    if s["doc_sha256"]:
        drop_unreferenced(meta, s["doc_sha256"], ("quarantine", "pending"))


def drop_unreferenced(meta, sha, dirs):
    """Remove a non-public copy of a document once no submission still waiting for it remains."""
    if meta.execute("SELECT 1 FROM submissions WHERE doc_sha256=? AND status IN ('PENDING','SCANNING') LIMIT 1",
                    (sha,)).fetchone():
        return
    for d in dirs:
        p = os.path.join(paths()[d], sha + ".pdf")
        if os.path.exists(p):
            os.remove(p)


def ip_hash(ip):
    return hashlib.sha256((ip or "").encode() + b"|sost-registry").hexdigest()[:16]
