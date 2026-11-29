#!/usr/bin/env python3
"""Protocol Registry 2.0, AUTONOMOUS mode (REG_MODE=auto): end-to-end tests with a simulated chain and LAB keys only.

Real API (HTTP), real indexer and real scan worker against a fake read-only RPC; a stand-in `clamscan` reproduces
ClamAV's command line and output (the real ClamAV is exercised on the server with the EICAR test file).

Covers: two independent addresses publish with NO moderator and NO approval; capsule v2 (full 256-bit SHA-256) and v1;
quarantine -> antivirus -> automatic publication; detection -> QUARANTINED, never served; PDF evasion attempts
(escaped names, compressed object streams, polyglot, executable, encryption, attachment, HTML); fail-closed without an
antivirus or without free memory; uploads switch; quotas and rate limits; replay and wrong-key signatures; markup;
reports and exceptional takedown; verifiable export + independent verifier/mirror (and tamper detection);
/verify full vs prefix; reorganisation and re-confirmation; RPC loss; API restart; corrupt index self-healing; concurrency.
"""
import base64
import hashlib
import json
import os
import shutil
import stat
import subprocess
import sys
import tempfile
import threading
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path[:0] = [ROOT, HERE]
TMP = tempfile.mkdtemp(prefix="regauto-")
FAKE_AV = os.path.join(TMP, "clamscan")
with open(FAKE_AV, "w") as f:
    f.write("""#!/usr/bin/env python3
import sys
a = sys.argv[1:]
if "--version" in a:
    print("ClamAV 1.5.4/27000/lab-stand-in"); sys.exit(0)
files = a[a.index("--") + 1:]
found = False
for p in files:
    d = open(p, "rb").read()
    if b"X5O!P%@AP[4\\\\PZX54(P^)7CC)7}$EICAR" in d or b"LAB-MALWARE-MARKER" in d:
        print(p + ": Lab.Test.Signature FOUND"); found = True
    else:
        print(p + ": OK")
sys.exit(1 if found else 0)
""")
os.chmod(FAKE_AV, stat.S_IRWXU)
os.environ.update(REG_DATA_DIR=TMP, REG_LISTEN_PORT="18621", REG_RPC_URL="http://127.0.0.1:18622/", REG_START_HEIGHT="100",
                  REG_RPC_RATE="10000", REG_MAX_PDF=str(300 * 1024), REG_MODE="auto", REG_DOC_UPLOADS="1",
                  REG_CLAMSCAN=FAKE_AV, REG_AV_MIN_FREE_MB="1", REG_RATE_POST="100000", REG_RATE_SUBMIT="100000",
                  REG_RATE_REPORT="100000", REG_MAX_PENDING="3")
import reglib as R  # noqa: E402
import indexer  # noqa: E402
import api  # noqa: E402
import scanworker  # noqa: E402
import export  # noqa: E402
import pdfgen as G  # noqa: E402
from cryptography.hazmat.primitives import hashes, serialization  # noqa: E402
from cryptography.hazmat.primitives.asymmetric import ec, utils  # noqa: E402

PASS = FAIL = 0


def check(name, cond, extra=""):
    global PASS, FAIL
    if cond:
        PASS += 1; print("PASS ", name)
    else:
        FAIL += 1; print("FAIL ", name, extra)


class Key:
    def __init__(self):
        self.k = ec.generate_private_key(ec.SECP256K1())
        self.pub = self.k.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.CompressedPoint).hex()
        self.addr = R.pubkey_to_address(self.pub)

    def sign(self, msg):
        return self.k.sign(hashlib.sha256(msg.encode()).digest(), ec.ECDSA(utils.Prehashed(hashes.SHA256()))).hex()


ALICE, BOB, EVE, ADM, CAROL = Key(), Key(), Key(), Key(), Key()     # two independent users, an attacker, an exceptional-takedown admin


def note_hex(text):
    t = text.encode()
    return "5343" + "01" + "01" + "00" * 5 + "%02x" % (len(t) + 1) + "0000" + "%02x" % len(t) + t.hex()


class Chain:
    def __init__(self):
        self.blocks, self.txs, self.mempool, self.down = [], {}, [], False
        for _ in range(100):
            self.add([])

    def add(self, txs, salt=""):
        h = len(self.blocks)
        bh = hashlib.sha256(("blk%d%s" % (h, salt)).encode()).hexdigest()
        cb = hashlib.sha256(("cb%d%s" % (h, salt)).encode()).hexdigest()
        self.txs[cb] = {"txid": cb, "vin": [], "vout": []}
        for t in txs:
            self.txs[t["txid"]] = t
        self.blocks.append((bh, 1760000000 + h * 600, [cb] + [t["txid"] for t in txs]))

    def tx(self, signer, text, salt=""):
        tid = hashlib.sha256((signer + text + salt).encode()).hexdigest()
        return {"txid": tid, "text": text, "source_address": signer, "vin": [{"address": signer}],
                "vout": [{"address": signer, "amount": 0.01, "type": 0, "payload_hex": note_hex(text)}]}


CH = Chain()


class RpcH(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_POST(self):
        if CH.down:
            self.send_response(503); self.end_headers(); return
        b = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        m, p = b["method"], b.get("params") or []
        res = None
        if m == "getblockcount":
            res = len(CH.blocks) - 1
        elif m == "getblockhash":
            res = CH.blocks[int(p[0])][0]
        elif m == "getblock":
            for i, (bh, t, txs) in enumerate(CH.blocks):
                if bh == p[0]:
                    res = {"hash": bh, "height": i, "time": t, "txids": txs}
        elif m == "gettransaction":
            res = CH.txs.get(p[0])
        elif m == "getrawmempool":
            res = list(CH.mempool)
        out = json.dumps({"jsonrpc": "2.0", "id": 1, "result": res, "error": None}).encode()
        self.send_response(200); self.send_header("Content-Length", str(len(out))); self.end_headers(); self.wfile.write(out)


def serve(srv):
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


serve(ThreadingHTTPServer(("127.0.0.1", 18622), RpcH))
R.ensure_dirs()
APISRV = serve(ThreadingHTTPServer(("127.0.0.1", 18621), api.Handler))
BASE = "http://127.0.0.1:18621/registry-api"


def call(method, path, body=None, token=None, ip=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, method=method)
    if data is not None:
        req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", "Bearer " + token)
    if ip:
        req.add_header("X-Real-IP", ip)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            b = r.read()
            try:
                return r.status, json.loads(b), dict(r.headers)
            except Exception:
                return r.status, b, dict(r.headers)
    except urllib.error.HTTPError as e:
        b = e.read()
        try:
            return e.code, json.loads(b), dict(e.headers)
        except Exception:
            return e.code, b, dict(e.headers)


def sync():
    db = R.connect("index")
    st = indexer.sync(db, R.RPC(), log=lambda *a: None)
    indexer.sync_mempool(db, R.RPC())
    db.close()
    return st


def scan():
    st = {}
    scanworker.once(st)
    return st


def submit(key, txid, payload, doc_bytes=None, nonce=None, signer=None, ip=None):
    if nonce is None:
        s, c, _ = call("POST", "/challenge", {"purpose": "submit", "txid": txid}, ip=ip)
        if s != 200:
            return s, c
        nonce = c["nonce"]
    ps = json.dumps(payload, sort_keys=True, separators=(",", ":"))
    msg = R.submission_message(txid, signer or key.addr, nonce, hashlib.sha256(ps.encode()).hexdigest())
    body = {"txid": txid, "nonce": nonce, "pubkey": key.pub, "signature": key.sign(msg), "payload": ps}
    if doc_bytes is not None:
        body["document_b64"] = base64.b64encode(doc_bytes).decode()
    s, c, _ = call("POST", "/submit", body, ip=ip)
    return s, c


def card(txid, title="Alpha", doc=None, **kw):
    p = {"v": 1, "txid": txid, "title": title, "category": "research", "version": "1",
         "short_description": "Public summary.", "long_description": "Line 1\nLine 2", "author": "Lab",
         "tags": ["lab"], "references": ["https://example.org/a"], "document": doc}
    p.update(kw)
    return p


def docdesc(b, role="registered_document", name="doc.pdf"):
    return {"sha256": hashlib.sha256(b).hexdigest(), "size": len(b), "name": name, "role": role, "publish": True}


def entry(txid):
    return call("GET", "/entry/" + txid)[1]


# ======================================================================= scenario
docA = G.valid(b"alice registered paper " * 40)
shaA = hashlib.sha256(docA).hexdigest()
docB = G.valid(b"bob public summary")
tA = CH.tx(ALICE.addr, R.capsule_v2("alice-paper", shaA))                     # v2: full SHA-256 on-chain
tB = CH.tx(BOB.addr, "sost-protocol bob-notes " + hashlib.sha256(b"bob private").hexdigest()[:16])   # v1 legacy
tBad = CH.tx(EVE.addr, "sost-protocol " + "x" * 23 + " " + R.hex_to_b64url(shaA))   # v2 name too long -> ignored
tNon = CH.tx(EVE.addr, "sost-protocol eve " + R.hex_to_b64url(shaA)[:-1] + "B")      # non-canonical base64url
tE = CH.tx(EVE.addr, R.capsule_v2("eve-thing", hashlib.sha256(b"eve").hexdigest()))
CH.add([tA, tB, tBad, tNon]); CH.add([tE])
for _ in range(2):
    CH.add([])
sync()
check("capsule v2 fits the 80-byte Open Note policy at the maximum name length",
      len(R.capsule_v2("a" * 22, shaA).encode()) == 80)
eA, eB = entry(tA["txid"]), entry(tB["txid"])
check("index: v2 entry stores the full 64-hex anchor, 256 bits, capsule_version 2",
      eA["anchor"] == shaA and eA["anchor_bits"] == 256 and eA["capsule_version"] == 2, eA.get("anchor"))
check("index: v1 entry keeps its 16-hex anchor, 64 bits", eB["anchor_bits"] == 64 and eB["capsule_version"] == 1)
s1 = call("GET", "/entry/" + tBad["txid"])[0]; s2 = call("GET", "/entry/" + tNon["txid"])[0]
check("index: over-long v2 name and non-canonical base64url are not registry entries", (s1, s2) == (404, 404), (s1, s2))
_m = R.connect("meta")
check("no moderators or admins exist at all during the autonomous flow",
      _m.execute("SELECT COUNT(*) c FROM moderators").fetchone()["c"] == 0); _m.close()
h = call("GET", "/health")[1]
check("health: autonomous mode, no manual approval required", h["phase"] == "autonomous" and h["manual_approval_required"] is False, h)

# ---- user 1 (ALICE): card + the registered PDF, fully automatic
s, c = submit(ALICE, tA["txid"], card(tA["txid"], title="Alice paper", doc=docdesc(docA)), doc_bytes=docA)
check("ALICE: card + PDF accepted into quarantine (SCANNING), no approval step", s == 200 and c["status"] == "SCANNING", c)
s404 = call("GET", "/doc/%s.pdf" % shaA)[0]
check("quarantined PDF is not served before the scan", s404 == 404, s404)
st = scan()
eA = entry(tA["txid"])
check("scan worker: clean -> published automatically (card + document)", eA["card"] and eA["card"]["documents"]
      and eA["card"]["published_automatically"], eA.get("card"))
s, body, hd = call("GET", "/doc/%s.pdf" % shaA)
check("published PDF served, bytes identical, sandbox CSP + nosniff",
      s == 200 and hashlib.sha256(body).hexdigest() == shaA and "sandbox" in hd.get("Content-Security-Policy", "")
      and hd.get("X-Content-Type-Options") == "nosniff", (s, hd))
check("v2 card: full SHA-256 is the on-chain anchor (flagged on-chain)", eA["card"]["full_sha256"] == shaA and eA["card"].get("full_sha256_onchain"))
check("quarantine copy removed after publication", not os.path.exists(os.path.join(R.paths()["quarantine"], shaA + ".pdf")))
# ---- user 2 (BOB, independent address): fingerprint-only card -> instant
s, c = submit(BOB, tB["txid"], card(tB["txid"], title="Bob notes"))
check("BOB: fingerprint-only card published instantly (APPROVED / PUBLISHED)", s == 200 and c["status"] == "APPROVED"
      and c["state"] == "PUBLISHED", c)
eB = entry(tB["txid"])
check("BOB: card visible in the archive with 'published automatically' provenance", eB["card"]["title"] == "Bob notes"
      and "automatically" in eB["card"]["provenance"])
lst = call("GET", "/entries?q=Bob%20notes")[1]
check("search finds the auto-published card", lst["total"] == 1 and lst["entries"][0]["txid"] == tB["txid"], lst["total"])
s, pdfc, hd = call("GET", "/certificate/%s.pdf" % tA["txid"])
check("certificate PDF generated automatically for the v2 entry", s == 200 and pdfc[:5] == b"%PDF-")
import io  # noqa: E402
from pypdf import PdfReader  # noqa: E402
txt = "".join(p.extract_text() for p in PdfReader(io.BytesIO(pdfc)).pages)
check("certificate states the FULL 256-bit anchor and automatic publication, and is not a patent",
      "FULL SHA-256" in txt and "automatically" in txt and "not a patent" in txt, txt[:200])
# ---- update: a new signed card supersedes the old one automatically
s, c = submit(BOB, tB["txid"], card(tB["txid"], title="Bob notes v2"))
eB = entry(tB["txid"])
check("update: new signed card supersedes the previous one automatically", eB["card"]["title"] == "Bob notes v2"
      and [v["status"] for v in eB["versions"]] == ["SUPERSEDED", "APPROVED"], eB.get("versions"))

# ---- malware -> quarantined, never published
mal = G.valid(b"LAB-MALWARE-MARKER inside a valid pdf")
s, c = submit(BOB, tB["txid"], card(tB["txid"], title="Bob infected", doc=docdesc(mal, "public_summary")), doc_bytes=mal)
scan()
sha_mal = hashlib.sha256(mal).hexdigest()
st_ = call("GET", "/signer/status?address=" + BOB.addr)[1]
last = st_["submissions"][0]
check("antivirus detection -> QUARANTINED with the signature name, card not replaced",
      last["status"] == "QUARANTINED" and "Lab.Test.Signature" in (last["reason"] or "") and entry(tB["txid"])["card"]["title"] == "Bob notes v2", last)
check("quarantined file never served", call("GET", "/doc/%s.pdf" % sha_mal)[0] == 404)
check("quarantined file isolated in docs/quarantine (0600), not in public/",
      oct(os.stat(os.path.join(R.paths()["quarantine"], sha_mal + ".pdf")).st_mode)[-3:] == "600"
      and not os.path.exists(os.path.join(R.paths()["public"], sha_mal + ".pdf")))

# ---- evasion attempts: refused synchronously, nothing stored
from pypdf import PdfWriter  # noqa: E402


def wr(fn):
    w = PdfWriter(); w.add_blank_page(100, 100); fn(w); b = io.BytesIO(); w.write(b); return b.getvalue()


attacks = {
    "#xx-escaped /JavaScript action": G.escaped_js(),
    "JavaScript inside a compressed object stream": G.objstm_js(),
    "polyglot (HTML after %%EOF)": G.valid(b"x") + b"<html><script>alert(1)</script></html>",
    "Windows executable": b"MZ\x90\x00" + G.valid(b"x"),
    "ZIP archive": b"PK\x03\x04" + G.valid(b"x"),
    "HTML page renamed .pdf": b"<!doctype html><script>alert(1)</script>",
    "encrypted PDF": wr(lambda w: w.encrypt("pw")),
    "PDF with an embedded file": wr(lambda w: w.add_attachment("a.exe", b"MZ")),
    "PDF with a JavaScript name tree": wr(lambda w: w.add_js("app.alert(1)")),
    "truncated PDF": G.valid(b"x")[:-40],
}
for name, b in attacks.items():
    s, c = submit(EVE, tE["txid"], card(tE["txid"], title="evil", doc=docdesc(b, "public_summary")), doc_bytes=b)
    check("evasion refused before storage: " + name, s == 400, (s, c))
check("no evasion sample reached quarantine or public storage",
      all(not os.path.exists(os.path.join(R.paths()[d], hashlib.sha256(b).hexdigest() + ".pdf"))
          for b in attacks.values() for d in ("quarantine", "public")))

# ---- signatures and replay
s, c = submit(EVE, tA["txid"], card(tA["txid"], title="hijack"), signer=ALICE.addr)
check("another key cannot publish a card for ALICE's registration (403)", s == 403, (s, c))
s0, ch, _ = call("POST", "/challenge", {"purpose": "submit", "txid": tB["txid"]})
s1, c1 = submit(BOB, tB["txid"], card(tB["txid"], title="Bob notes v3"), nonce=ch["nonce"])
s2, c2 = submit(BOB, tB["txid"], card(tB["txid"], title="Bob notes v3"), nonce=ch["nonce"])
check("replay: a used nonce is refused (403)", s1 == 200 and s2 == 403, (s1, s2))
s, c = submit(BOB, tB["txid"], card(tB["txid"], title="<script>alert(1)</script>"))
check("markup in public text refused (400)", s == 400, c)
s, c = submit(BOB, tB["txid"], card(tB["txid"], title="if x < a then b"))
check("ordinary '<' text accepted", s == 200, c)
s, c, _ = call("POST", "/pilot/request", {"address": BOB.addr})
s2, _, _ = call("POST", "/challenge", {"purpose": "pilot", "address": BOB.addr})
check("pilot access endpoints retired in autonomous mode (410)", (s, s2) == (410, 410), (s, s2))

# ---- fail closed: no antivirus, no free memory, uploads switched off
R.CFG["clamscan"] = "/nonexistent/clamscan"
docB2 = G.valid(b"bob summary two")
s, c = submit(BOB, tB["txid"], card(tB["txid"], title="needs av", doc=docdesc(docB2, "public_summary")), doc_bytes=docB2)
st = scan()
check("antivirus unavailable -> stays in quarantine (fail closed)", c["status"] == "SCANNING"
      and call("GET", "/signer/status?address=" + BOB.addr)[1]["submissions"][0]["status"] == "SCANNING" and "unavailable" in st["status"], st)
R.CFG["clamscan"] = FAKE_AV
R.CFG["av_min_free_mb"] = 10 ** 9
st = scan()
check("not enough free memory -> scan postponed to protect the node", "waiting for free memory" in st["status"], st)
R.CFG["av_min_free_mb"] = 1
scan()
check("once resources return, the waiting document is published automatically",
      call("GET", "/doc/%s.pdf" % hashlib.sha256(docB2).hexdigest())[0] == 200)
R.CFG["doc_uploads"] = False
s, c = submit(BOB, tB["txid"], card(tB["txid"], title="x", doc=docdesc(docB, "public_summary")), doc_bytes=docB)
s2, c2 = submit(BOB, tB["txid"], card(tB["txid"], title="fingerprint only still works"))
check("uploads switch OFF: PDFs refused (503), fingerprint cards still publish", s == 503 and s2 == 200, (s, s2))
R.CFG["doc_uploads"] = True

# ---- quotas and rate limits
R.CFG["daily_subs_per_signer"] = 3
s, c = submit(EVE, tE["txid"], card(tE["txid"], title="eve 1"))
s2, c2 = submit(EVE, tE["txid"], card(tE["txid"], title="eve 2"))
s3, c3 = submit(EVE, tE["txid"], card(tE["txid"], title="eve 3"))
s4, c4 = submit(EVE, tE["txid"], card(tE["txid"], title="eve 4"))
check("daily per-address card quota enforced (429)", (s, s2, s3, s4) == (200, 200, 200, 429), (s, s2, s3, s4, c4))
R.CFG["daily_subs_per_signer"] = 12
R.CFG["public_quota_bytes"] = 1
docB3 = G.valid(b"bob three")
s, c = submit(BOB, tB["txid"], card(tB["txid"], title="x", doc=docdesc(docB3, "public_summary")), doc_bytes=docB3)
check("total public storage quota enforced (507)", s == 507, (s, c))
R.CFG["public_quota_bytes"] = 5 * 1024 ** 3
R.CFG["rate_post_per_min"] = 5
codes = [call("POST", "/challenge", {"purpose": "submit", "txid": tB["txid"]}, ip="198.51.100.7")[0] for _ in range(7)]
other = call("POST", "/challenge", {"purpose": "submit", "txid": tB["txid"]}, ip="198.51.100.8")[0]
check("per-client rate limit (429) without affecting other clients", codes[:5] == [200] * 5 and codes[5:] == [429, 429]
      and other == 200, (codes, other))
R.CFG["rate_post_per_min"] = 100000
s, c, _ = call("POST", "/submit", {"txid": tB["txid"], "payload": "x" * 10})
check("oversized/malformed bodies rejected cleanly", s in (400, 403), s)

# ---- concurrency: two users publish in parallel, no lost updates
CH2 = []
for i in range(6):
    k = ALICE if i % 2 == 0 else BOB
    CH2.append((k, CH.tx(k.addr, R.capsule_v2("par-%d" % i, hashlib.sha256(b"par%d" % i).hexdigest()))))
CH.add([t for _, t in CH2]); sync()
res = []
th = [threading.Thread(target=lambda k=k, t=t: res.append(submit(k, t["txid"], card(t["txid"], title="parallel")))) for k, t in CH2]
[t.start() for t in th]; [t.join() for t in th]
check("concurrency: 6 parallel publications from two users all published", sorted(r[0] for r in res) == [200] * 6
      and all(entry(t["txid"])["card"] for _, t in CH2), [r[0] for r in res])

# ---- verify endpoint: full vs prefix
v = call("GET", "/verify/" + shaA)[1]
check("verify: full 256-bit match for the v2 record", v["matches"] and v["matches"][0]["match"] == "full-256", v)
bob_full = hashlib.sha256(b"bob private").hexdigest()
v = call("GET", "/verify/" + bob_full)[1]
check("verify: v1 record reported as a 64-bit prefix match", v["matches"] and v["matches"][0]["match"] == "prefix-64")
check("verify: unknown hash -> no match", call("GET", "/verify/" + "ab" * 32)[1]["matches"] == [])

# ---- reports and exceptional takedown (the only human intervention, never needed for ordinary operation)
s, c, _ = call("POST", "/report", {"txid": tA["txid"], "reason": "copyright", "details": "lab report"})
check("report accepted from the public (no account)", s == 200 and c["id"].startswith("r"), c)
s, c, _ = call("POST", "/report", {"txid": tA["txid"], "reason": "because"})
check("report with an unknown reason refused", s == 400)
R.CFG["rate_report_per_hour"] = 1
codes = [call("POST", "/report", {"txid": tA["txid"], "reason": "spam"}, ip="203.0.113.9")[0] for _ in range(2)]
check("report rate limit per client", codes == [200, 429], codes)
R.CFG["rate_report_per_hour"] = 100000
import regadmin  # noqa: E402
regadmin.main(["add-moderator", ADM.addr, "admin"])
s, ch, _ = call("POST", "/challenge", {"purpose": "login", "address": ADM.addr})
s, lg, _ = call("POST", "/admin/login", {"address": ADM.addr, "nonce": ch["nonce"], "pubkey": ADM.pub, "signature": ADM.sign(ch["message"])})
TOK = lg["token"]
reps = call("GET", "/admin/reports", token=TOK)[1]["reports"]
rid = [r for r in reps if r["reason"] == "copyright"][0]["id"]
s, c, _ = call("POST", "/admin/report/decide", {"id": rid, "action": "withdraw", "note": "lab takedown"}, token=TOK)
eA2 = entry(tA["txid"])
check("takedown: hosted card and PDF withdrawn", s == 200 and eA2["card"] is None and call("GET", "/doc/%s.pdf" % shaA)[0] == 404, c)
check("takedown: the on-chain record stays listed and certifiable", eA2["status"] == "CONFIRMED"
      and call("GET", "/certificate/%s.pdf" % tA["txid"])[0] == 200)
_m = R.connect("meta")
acts = [r["action"] for r in _m.execute("SELECT action FROM audit ORDER BY id")]
blob = "\n".join((r["detail"] or "") + (r["target"] or "") + (r["actor"] or "") for r in _m.execute("SELECT * FROM audit"))
secrets_ = [r["signature"] for r in _m.execute("SELECT signature FROM submissions")] + [k.pub for k in (ALICE, BOB, EVE, ADM)]
leak = sum(1 for x in secrets_ + ["198.51.100", "203.0.113"] if x and x in blob)
_m.close()
check("audit log records publications, scans, reports and takedown", all(a in acts for a in ("PUBLISH", "QUARANTINED", "REPORT", "WITHDRAW")))
check("audit log stores no signatures, keys or raw IPs", leak == 0)
# re-publish after takedown is possible (owner decision path) but the report is closed
s, c, _ = call("POST", "/admin/report/decide", {"id": rid, "action": "dismiss"}, token=TOK)
check("decided report cannot be decided twice (409)", s == 409)

# ---- export + independent verification + mirror
s, man, hd = call("GET", "/export/manifest.json")
s2, sh, _ = call("GET", "/export/manifest.json.sha256")
raw = json.dumps(man, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()
check("export manifest served with its SHA-256", s == 200 and hd.get("X-Content-SHA256") == hashlib.sha256(raw).hexdigest()
      and sh.decode().split()[0] == hd.get("X-Content-SHA256"), (hd.get("X-Content-SHA256"),))
check("export lists withdrawn cards only as withdrawn (no content)", any(w["txid"] == tA["txid"] for w in man["withdrawn"])
      and not any(c["txid"] == tA["txid"] for c in man["cards"]))
mf = os.path.join(TMP, "manifest.json"); open(mf, "wb").write(raw)
mirror = os.path.join(TMP, "mirror")
VER = os.path.join(ROOT, "tools", "registry_verify.py")
p = subprocess.run([sys.executable, VER, "--manifest", mf, "--rpc", "http://127.0.0.1:18622/", "--base", "http://127.0.0.1:18621",
                    "--mirror", mirror], capture_output=True, text=True, timeout=120)
check("independent verifier: chain + signatures + documents ALL VERIFIED", p.returncode == 0 and "ALL VERIFIED" in p.stdout, p.stdout[-600:] + p.stderr[-300:])
p2 = subprocess.run(["sha256sum", "-c", "MIRROR-SHA256SUMS"], cwd=mirror, capture_output=True, text=True)
check("independent mirror written and self-consistent (sha256sum -c)", p2.returncode == 0 and "FAILED" not in p2.stdout, p2.stdout[-300:])
bad = json.loads(raw); _p = json.loads(bad["cards"][0]["payload"]); _p["title"] = "tampered by a mirror"
bad["cards"][0]["payload"] = json.dumps(_p, sort_keys=True, separators=(",", ":"))
open(mf, "w").write(json.dumps(bad))
p3 = subprocess.run([sys.executable, VER, "--manifest", mf, "--rpc", "http://127.0.0.1:18622/", "--no-docs"], capture_output=True, text=True, timeout=120)
check("independent verifier detects a tampered card (exit 1)", p3.returncode == 1 and "payload differs" in p3.stdout, p3.stdout[-400:])
bad = json.loads(raw); bad["entries"][0]["signer"] = EVE.addr
open(mf, "w").write(json.dumps(bad))
p4 = subprocess.run([sys.executable, VER, "--manifest", mf, "--rpc", "http://127.0.0.1:18622/", "--no-docs"], capture_output=True, text=True, timeout=120)
check("independent verifier detects a forged on-chain field (exit 1)", p4.returncode == 1 and "differs on-chain" in p4.stdout, p4.stdout[-400:])
snap = __import__("export").write_snapshot()
check("daily export snapshot + .sha256 written", os.path.exists(snap) and os.path.exists(snap + ".sha256"))

# ---- reorganisation
h0 = len(CH.blocks)
tR = CH.tx(ALICE.addr, R.capsule_v2("reorg-me", hashlib.sha256(b"reorg").hexdigest()))
CH.add([tR]); CH.add([]); sync()
submit(ALICE, tR["txid"], card(tR["txid"], title="reorg card"))
CH.blocks = CH.blocks[:h0]
CH.add([], salt="fork"); CH.add([], salt="fork"); CH.add([], salt="fork"); sync()
eR = entry(tR["txid"])
check("reorg: entry marked REORGED, certificate refused", eR["status"] == "REORGED"
      and call("GET", "/certificate/%s.pdf" % tR["txid"])[0] == 409, eR["status"])
CH.add([tR], salt="fork"); sync()
eR = entry(tR["txid"])
check("reorg: re-mined transaction RECONFIRMED, its signed card still attached",
      eR["status"] == "CONFIRMED" and eR["card"]["title"] == "reorg card" and "RECONFIRMED" in [x["event"] for x in eR["events"]])

# ---- capsule v3 (short technical prefix "sost") + backward compatibility with v1/v2 and the legacy signed header
sha3 = hashlib.sha256(b"carol v3 document").hexdigest()
t3 = CH.tx(CAROL.addr, R.capsule_v3("carol-a-very-long-record-name-31"[:31], sha3))
t3bad = CH.tx(EVE.addr, "sost " + "y" * 32 + " " + R.hex_to_b64url(sha3))            # 32-char name -> 81 bytes, ignored
t3hex = CH.tx(EVE.addr, "sost eve-hex " + sha3[:16])                                     # v3 never carries a 16-hex prefix
CH.add([t3, t3bad, t3hex]); CH.add([]); sync()
e3 = entry(t3["txid"])
check("capsule v3 at the maximum 31-char name is exactly 80 bytes", len(R.capsule_v3("a" * 31, sha3).encode()) == 80)
check("index: v3 entry -> full 256-bit anchor, capsule_version 3, 31-char record name",
      e3.get("anchor") == sha3 and e3.get("anchor_bits") == 256 and e3.get("capsule_version") == 3 and len(e3.get("record", "")) == 31, e3)
check("index: v3 with a 32-char name or a hex prefix is not a registry entry",
      (call("GET", "/entry/" + t3bad["txid"])[0], call("GET", "/entry/" + t3hex["txid"])[0]) == (404, 404))
check("parser: the three versions coexist (v1, v2, v3) and v2/v3 decode to the same SHA-256",
      [R.parse_registry(x)["v"] for x in (tB["text"], tA["text"], t3["text"])] == [1, 2, 3]
      and R.parse_registry(R.capsule_v2("same", sha3))["anchor"] == R.parse_registry(R.capsule_v3("same", sha3))["anchor"])
sys.path.insert(0, os.path.join(HERE, "..", "tools")); import registry_verify as RV  # noqa: E402
check("independent verifier recognises v1, v2 and v3 capsules",
      [RV.anchor_of(x) for x in (tB["text"], tA["text"], t3["text"])] == [tB["text"].split()[-1], shaA, sha3])
s3, c3 = submit(CAROL, t3["txid"], card(t3["txid"], title="Carol v3"))
check("card for a v3 record signed with the CURRENT header (official name) is published", s3 == 200 and c3.get("status") == "APPROVED", c3)
check("current signed header uses the official name, never 'SOST Protocol'",
      R.submission_message("t", "s", "n", "p").startswith("Sovereign Stock Token - SOST") and "SOST Protocol" not in R.submission_message("t", "s", "n", "p"))
_c = call("POST", "/challenge", {"purpose": "submit", "txid": t3["txid"]})[1]
_ps = json.dumps(card(t3["txid"], title="Carol legacy header"), sort_keys=True, separators=(",", ":"))
_lm = R.submission_message(t3["txid"], CAROL.addr, _c["nonce"], hashlib.sha256(_ps.encode()).hexdigest(), legacy=True)
sL, cL, _ = call("POST", "/submit", {"txid": t3["txid"], "nonce": _c["nonce"], "pubkey": CAROL.pub, "signature": CAROL.sign(_lm), "payload": _ps})
check("backward compatibility: a card signed with the legacy v1 header is still accepted", sL == 200, cL)
check("export manifest carries capsule_version 3 for v3 entries",
      [x["capsule_version"] for x in export.build(R.connect("index"), R.connect("meta"))["entries"] if x["txid"] == t3["txid"]] == [3])

# ---- loss of connection to the node
CH.down = True
try:
    sync(); lost = False
except Exception:
    lost = True
s, l2, _ = call("GET", "/entries?limit=5")
check("node unreachable: indexer raises (the loop logs and retries), the archive keeps serving", lost and s == 200 and l2["total"] > 0)
CH.down = False
CH.add([]); st = sync()
check("node back: indexer resumes to the tip", st["indexed"] == len(CH.blocks) - 1)

# ---- restart and self-healing index
APISRV.shutdown(); APISRV.server_close()
APISRV = serve(ThreadingHTTPServer(("127.0.0.1", 18621), api.Handler))
check("API restart: published data intact", entry(tB["txid"])["card"] is not None)
n_before = call("GET", "/stats")[1]["confirmed"]
with open(R.paths()["index"], "r+b") as f:       # corrupt the derived index
    f.seek(100); f.write(b"\x00" * 4096)
r = indexer.ensure_index_healthy(log=lambda *a: None)
sync()
n_after = call("GET", "/stats")[1]["confirmed"]
check("corrupt index detected, set aside and rebuilt from the chain with the same records", r == "rebuilt" and n_after == n_before,
      (r, n_before, n_after))
check("signed cards survive an index rebuild (separate meta.db)", entry(tB["txid"])["card"] is not None)

print("\nRESULT: %d PASS, %d FAIL" % (PASS, FAIL))
shutil.rmtree(TMP, ignore_errors=True)
sys.exit(1 if FAIL else 0)
