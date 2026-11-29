#!/usr/bin/env python3
"""Protocol Registry 2.0 — HTTP API (127.0.0.1 only; nginx publishes it at /registry-api/).

Public (read):
  GET  /entries?q=&category=&class=&status=&from=&to=&page=&limit=   list (on-chain entries + approved public cards)
  GET  /entry/<txid>                                                 one entry, its card, documents, history
  GET  /stats                     GET /health
  GET  /certificate/<txid>.pdf    Blockchain Timestamp Certificate (generated from the on-chain index)
  GET  /doc/<sha256>.pdf          a document the signer chose to publish (auto mode: after the automatic checks)
  GET  /verify/<sha256>           on-chain records anchoring this hash: full 256-bit (capsule v2) or 64-bit prefix (v1)
  GET  /export/manifest.json      whole registry, verifiable offline (signed cards + on-chain entries); .sha256 beside it
  GET  /signer/status?address=    publication state of an address's cards (no content)
  POST /report {"txid","reason","details"?,"contact"?}  report abusive or unlawful hosted content (exceptional takedown)
Autonomous mode (REG_MODE=auto): no account, no approval. A card signed by the registry transaction's own key is
published at once; a PDF is validated, quarantined, antivirus-scanned by scanworker.py and published when clean.
Signed submissions (no account, no password — the signer proves control of the registry's signing address):
  POST /challenge   {"purpose":"submit","txid":…} | {"purpose":"login","address":…}   -> nonce + exact message
  POST /submit      {"txid","nonce","pubkey","signature","payload", "document_b64"?}  -> PENDING (moderated)
Pilot access (phase 1: anyone may ask; an admin approves; the on-chain registry itself never needs permission):
  POST /challenge {"purpose":"pilot","address":…} -> nonce + exact message
  POST /pilot/request {"address","nonce","pubkey","signature","note"?}      -> PENDING
  GET  /pilot/status?address=      pilot status + review status of that address's card submissions (no content)
  GET  /admin/pilot?status=        POST /admin/pilot/decide {"address","action":"approve|reject|revoke","note"}  (admin)
Moderation (session from a signed login of an address listed in `moderators`):
  POST /admin/login {"address","nonce","pubkey","signature"} -> token (Authorization: Bearer …)
  GET  /admin/queue?status=   GET /admin/submission/<id>   GET /admin/doc/<id>.pdf   GET /admin/audit
  POST /admin/decide {"id","action":"approve|reject|request_changes","note"}
  POST /admin/withdraw {"id","reason"}       (removes hosted content; never touches the chain)
"""
import base64
import hashlib
import json
import os
import re
import shutil
import sys
import time
import threading
import traceback
from collections import deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

import reglib as R

ALLOWED_ORIGINS = {"https://sostcore.com", "https://www.sostcore.com", "https://wallet.sostcore.com",
                   "https://explorer.sostcore.com"}
NOT_ALLOWED = ("public cards and documents are in the pilot phase: this address needs approved pilot access "
               "(Request Pilot Access in SOST Wallet → Protocol Registry). The on-chain registration itself needs no permission.")
MAX_BODY = R.CFG["max_pdf_bytes"] * 4 // 3 + 64 * 1024
REPORT_REASONS = ("illegal", "malware", "personal_data", "copyright", "spam", "other")
PUBLISHED_AUTO = ("Published automatically. The card is public now in Protocol Registry and the Explorer. "
                  "The on-chain record was already public from its first confirmation.")
SCANNING_NOTE = ("Received. The PDF passed the format checks and is in quarantine for the automatic antivirus scan. "
                 "It is published automatically when the scan is clean (usually within a few minutes).")
UPLOADS_OFF = ("public PDF uploads are not enabled on this server yet; submit the card without a document "
               "(the fingerprint is already anchored on-chain)")


class Limiter:
    """Sliding-window rate limiter per client key (hashed IP). In memory: resets on restart, which is acceptable."""
    def __init__(self):
        self.lock, self.h = threading.Lock(), {}

    def hit(self, key, limit, window):
        t = time.monotonic()
        with self.lock:
            q = self.h.setdefault(key, deque())
            while q and q[0] <= t - window:
                q.popleft()
            if len(q) >= limit:
                return False
            q.append(t)
            if len(self.h) > 20000:
                for k in [k for k, v in self.h.items() if not v or v[-1] <= t - 3600]:
                    del self.h[k]
            return True


LIMIT = Limiter()
UPLOAD_SLOTS = threading.BoundedSemaphore(3)     # concurrent document uploads (memory bound)
_MANIFEST = {"t": 0, "body": None, "sha": None}
_MANIFEST_LOCK = threading.Lock()


class ApiError(Exception):
    def __init__(self, code, msg):
        super().__init__(msg)
        self.code = code
        self.msg = msg


def chain_tip(idx):
    r = idx.execute("SELECT v FROM kv WHERE k='chain_tip'").fetchone()
    return int(r["v"]) if r else None


def entry_class(signer):
    return "official" if signer in R.OFFICIAL_SIGNERS else "community"


def card_state(meta, txid):
    r = meta.execute("SELECT status,scan_result FROM submissions WHERE txid=? AND pubkey<>'' ORDER BY created DESC, rowid DESC LIMIT 1",
                     (txid,)).fetchone()
    return (r["status"], r["scan_result"]) if r else (None, None)


def approved_card(meta, txid):
    s = meta.execute("SELECT * FROM submissions WHERE txid=? AND status='APPROVED' ORDER BY decided_at DESC, rowid DESC LIMIT 1",
                     (txid,)).fetchone()
    if not s:
        return None
    p = json.loads(s["payload"])
    docs = []
    if s["doc_sha256"] and s["doc_publish"]:
        docs.append({"sha256": s["doc_sha256"], "name": s["doc_name"], "size": s["doc_size"], "role": s["doc_role"],
                     "anchor_match": bool(s["doc_anchor_match"]),
                     "url": "/registry-api/doc/%s.pdf" % s["doc_sha256"]})
    return {"submission": s["id"], "title": p["title"], "category": p["category"], "version": p["version"],
            "short_description": p["short_description"], "long_description": p["long_description"],
            "author": p["author"], "tags": p["tags"], "references": p["references"],
            "full_sha256": s["full_sha256"], "full_sha256_verified": bool(s["full_sha256_verified"]),
            "documents": docs, "approved_at": s["decided_at"], "signed_at": s["created"],
            "curated": not s["pubkey"], "published_automatically": s["decided_by"] == "auto",
            "provenance": ("Off-chain public card curated by the SOST registry operator from the document published at the "
                           "reference link; it is not signed by the registering address and not stored on the blockchain."
                           if not s["pubkey"] else
                           "Off-chain public card, signed by the registry's signing address and published automatically "
                           "after the automatic checks (signature, format, PDF validation and antivirus). It is not stored "
                           "on the blockchain." if s["decided_by"] == "auto" else
                           "Off-chain public card, signed by the registry's signing address and approved by a moderator. "
                           "It is not stored on the blockchain.")}


def entry_json(e, tip, meta, mem=False):
    conf = (tip - e["height"] + 1) if (not mem and e["status"] == "CONFIRMED" and tip) else 0
    d = {"txid": e["txid"], "record": e["record"], "anchor": e["anchor"], "capsule": e["capsule_text"],
         "signer": e["signer"], "class": entry_class(e["signer"]),
         "official_label": R.OFFICIAL_SIGNERS.get(e["signer"]),
         "status": "MEMPOOL" if mem else e["status"], "confirmations": max(conf, 0)}
    if not mem:
        d.update({"height": e["height"], "block_hash": e["block_hash"], "time": e["time"]})
    else:
        d.update({"height": None, "time": e["first_seen"]})
    a = e["anchor"] or ""
    d["capsule_version"] = R.capsule_version(e["capsule_text"]) or (2 if len(a) == 64 else 1)
    d["anchor_bits"] = R.anchor_bits(a)
    d["anchor_scope"] = ("full SHA-256 (256 bits) anchored on-chain" if len(a) == 64 else
                         "first 16 hex (64 bits) of a SHA-256 anchored on-chain; any full hash shown is off-chain")
    d["card"] = approved_card(meta, e["txid"])
    if d["card"] and len(a) == 64:
        d["card"]["full_sha256"], d["card"]["full_sha256_onchain"] = a, True
    d["card_pending"] = bool(meta.execute("SELECT 1 FROM submissions WHERE txid=? AND status IN ('PENDING','SCANNING') LIMIT 1",
                                          (e["txid"],)).fetchone())
    st, why = card_state(meta, e["txid"])
    d["card_state"] = st
    if st in ("REJECTED", "QUARANTINED") and why:
        d["card_state_reason"] = why
    return d


def all_entries(idx, meta):
    tip = chain_tip(idx)
    rows = [entry_json(e, tip, meta) for e in idx.execute("SELECT * FROM entries ORDER BY height DESC, position")]
    rows += [entry_json(e, tip, meta, mem=True) for e in idx.execute("SELECT * FROM mempool ORDER BY first_seen DESC")]
    return rows, tip


def matches(e, q):
    hay = [e["record"], e["anchor"], e["txid"], e["signer"] or "", e["capsule"] or ""]
    c = e.get("card")
    if c:
        hay += [c["title"], c["short_description"], c["long_description"], c["author"], c["category"], c["version"],
                " ".join(c["tags"]), c.get("full_sha256") or ""]
    blob = "\n".join(hay).lower()
    return all(t in blob for t in q.lower().split())


class Handler(BaseHTTPRequestHandler):
    server_version = "sost-registry/2"
    sys_version = ""

    def log_message(self, fmt, *args):      # no IPs or bodies in logs
        sys.stderr.write("%s %s\n" % (self.command, self.path.split("?")[0][:120]))

    # ----------------------------------------------------------------------------------------- plumbing
    def _origin(self):
        o = self.headers.get("Origin")
        return o if o in ALLOWED_ORIGINS else None

    def _send(self, code, body, ctype="application/json; charset=utf-8", extra=None):
        if isinstance(body, (dict, list)):
            body = json.dumps(body, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-store")
        o = self._origin()
        if o:
            self.send_header("Access-Control-Allow-Origin", o)
            self.send_header("Vary", "Origin")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        o = self._origin()
        if o:
            self.send_header("Access-Control-Allow-Origin", o)
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
            self.send_header("Access-Control-Max-Age", "600")
            self.send_header("Vary", "Origin")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def _body(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n <= 0 or n > MAX_BODY:
            raise ApiError(413 if n > MAX_BODY else 400, "body missing or too large")
        if not (self.headers.get("Content-Type") or "").startswith("application/json"):
            raise ApiError(415, "application/json expected")
        try:
            return json.loads(self.rfile.read(n).decode("utf-8"))
        except Exception:
            raise ApiError(400, "invalid JSON")

    def _route(self, method):
        u = urlparse(self.path)
        path = re.sub(r"^/registry-api", "", u.path) or "/"
        q = {k: v[-1] for k, v in parse_qs(u.query).items()}
        idx = R.connect("index")
        meta = R.connect("meta")
        try:
            return self._dispatch(method, path, q, idx, meta)
        finally:
            idx.close(); meta.close()

    def do_GET(self):
        self._safe("GET")

    def do_HEAD(self):
        self._safe("GET")

    def do_POST(self):
        self._safe("POST")

    def _safe(self, method):
        try:
            self._route(method)
        except ApiError as e:
            self._send(e.code, {"error": e.msg})
        except Exception:
            traceback.print_exc()
            self._send(500, {"error": "internal error"})

    # ----------------------------------------------------------------------------------------- routes
    def _client(self):
        return R.ip_hash(self.headers.get("X-Real-IP") or "")

    def _rate(self, path):
        c = self._client()
        if not LIMIT.hit("post:" + c, R.CFG["rate_post_per_min"], 60):
            raise ApiError(429, "too many requests from this client; wait a minute")
        if path == "/submit" and not LIMIT.hit("submit:" + c, R.CFG["rate_submit_per_min"], 60):
            raise ApiError(429, "too many submissions from this client; wait a minute")
        if path == "/report" and not LIMIT.hit("report:" + c, R.CFG["rate_report_per_hour"], 3600):
            raise ApiError(429, "too many reports from this client; try again later")

    def _dispatch(self, method, path, q, idx, meta):
        if method == "POST":
            self._rate(path)
        if method == "GET":
            if path == "/health":
                st = {}
                try:
                    st = json.load(open(R.paths()["state"]))
                except Exception:
                    pass
                av = {}
                try:
                    av = json.load(open(os.path.join(R.CFG["data_dir"], "scan-state.json")))
                except Exception:
                    pass
                return self._send(200, {"ok": True, "indexer": st, "submissions_open": R.autonomous() or R.CFG["submissions_open"],
                                        "phase": R.phase(), "mode": R.CFG["mode"], "doc_uploads": R.CFG["doc_uploads"],
                                        "antivirus": av, "manual_approval_required": not R.autonomous(),
                                        "pilot_requests_open": R.CFG["pilot_requests_open"] and not R.autonomous(),
                                        "indexed_height": idx.execute("SELECT MAX(height) h FROM blocks").fetchone()["h"]})
            if path == "/stats":
                return self._send(200, self._stats(idx, meta))
            if path == "/entries":
                return self._send(200, self._entries(q, idx, meta))
            m = re.fullmatch(r"/entry/([0-9a-f]{64})", path)
            if m:
                return self._send(200, self._entry(m.group(1), idx, meta))
            m = re.fullmatch(r"/certificate/([0-9a-f]{64})\.pdf", path)
            if m:
                return self._certificate(m.group(1), idx, meta)
            m = re.fullmatch(r"/doc/([0-9a-f]{64})\.pdf", path)
            if m:
                return self._public_doc(m.group(1), meta)
            m = re.fullmatch(r"/verify/([0-9a-f]{64})", path)
            if m:
                return self._send(200, self._verify(m.group(1), idx, meta))
            if path in ("/export/manifest.json", "/export/manifest.json.sha256"):
                return self._manifest(path, idx, meta)
            if path in ("/pilot/status", "/signer/status"):
                return self._send(200, self._pilot_status(q, meta))
            if path.startswith("/admin/"):
                return self._admin_get(path, q, meta)
        if method == "POST":
            if path == "/challenge":
                return self._send(200, self._challenge(self._body(), idx, meta))
            if path == "/submit":
                return self._send(200, self._submit(self._body(), idx, meta))
            if path == "/pilot/request":
                if R.autonomous():
                    raise ApiError(410, "pilot access is no longer needed: Protocol Registry publishes automatically")
                return self._send(200, self._pilot_request(self._body(), meta))
            if path == "/report":
                return self._send(200, self._report(self._body(), idx, meta))
            if path == "/admin/report/decide":
                return self._send(200, self._report_decide(self._body(), meta))
            if path == "/admin/pilot/decide":
                return self._send(200, self._pilot_decide(self._body(), meta))
            if path == "/admin/login":
                return self._send(200, self._login(self._body(), meta))
            if path.startswith("/admin/"):
                return self._send(200, self._admin_post(path, self._body(), meta))
        raise ApiError(404, "not found")

    def _stats(self, idx, meta):
        rows, tip = all_entries(idx, meta)
        conf = [r for r in rows if r["status"] == "CONFIRMED"]
        last = max(conf, key=lambda r: r["height"]) if conf else None
        return {"confirmed": len(conf), "official": sum(r["class"] == "official" for r in conf),
                "community": sum(r["class"] == "community" for r in conf),
                "mempool": sum(r["status"] == "MEMPOOL" for r in rows),
                "reorged": sum(r["status"] == "REORGED" for r in rows),
                "with_card": sum(bool(r["card"]) for r in conf),
                "public_documents": sum(len(r["card"]["documents"]) for r in conf if r["card"]),
                "signers": len({r["signer"] for r in conf}),
                "last": {"txid": last["txid"], "record": last["record"], "height": last["height"], "time": last["time"]} if last else None,
                "chain_tip": tip,
                "indexed_height": idx.execute("SELECT MAX(height) h FROM blocks").fetchone()["h"]}

    def _entries(self, q, idx, meta):
        rows, tip = all_entries(idx, meta)
        if q.get("q"):
            rows = [r for r in rows if matches(r, q["q"][:200])]
        if q.get("class") in ("official", "community"):
            rows = [r for r in rows if r["class"] == q["class"]]
        if q.get("status") in ("CONFIRMED", "MEMPOOL", "REORGED"):
            rows = [r for r in rows if r["status"] == q["status"]]
        elif q.get("status") != "all":
            rows = [r for r in rows if r["status"] != "REORGED"]
        if q.get("category") in R.CATEGORIES:
            rows = [r for r in rows if r["card"] and r["card"]["category"] == q["category"]]
        if q.get("signer") and R.ADDR_RE.match(q["signer"]):
            rows = [r for r in rows if r["signer"] == q["signer"]]
        for k, op in (("from", lambda t, v: t >= v), ("to", lambda t, v: t <= v)):
            if q.get(k, "").isdigit():
                v = int(q[k])
                rows = [r for r in rows if r["time"] and op(r["time"], v)]
        limit = max(1, min(100, int(q["limit"]) if q.get("limit", "").isdigit() else 24))
        page = max(1, int(q["page"]) if q.get("page", "").isdigit() else 1)
        return {"total": len(rows), "page": page, "limit": limit, "chain_tip": tip,
                "indexed_height": idx.execute("SELECT MAX(height) h FROM blocks").fetchone()["h"],
                "entries": rows[(page - 1) * limit: page * limit]}

    def _entry(self, txid, idx, meta):
        tip = chain_tip(idx)
        e = idx.execute("SELECT * FROM entries WHERE txid=?", (txid,)).fetchone()
        if e:
            d = entry_json(e, tip, meta)
        else:
            m = idx.execute("SELECT * FROM mempool WHERE txid=?", (txid,)).fetchone()
            if not m:
                raise ApiError(404, "not a Protocol Registry transaction (or not indexed yet)")
            d = entry_json(m, tip, meta, mem=True)
        d["events"] = [dict(r) for r in idx.execute("SELECT ts,event,height,block_hash FROM events WHERE txid=? ORDER BY id",
                                                    (txid,))]
        d["versions"] = [{"id": r["id"], "status": r["status"], "signed_at": r["created"], "decided_at": r["decided_at"]}
                         for r in meta.execute("SELECT id,status,created,decided_at FROM submissions WHERE txid=? AND "
                                               "status IN ('APPROVED','SUPERSEDED','WITHDRAWN') ORDER BY created, rowid", (txid,))]
        d["certificate_url"] = "/registry-api/certificate/%s.pdf" % txid if d["status"] == "CONFIRMED" else None
        d["permalink"] = "%s/protocol-registry.html?tx=%s" % (R.CFG["public_base"], txid)
        return d

    def _certificate(self, txid, idx, meta):
        import certificate
        d = self._entry(txid, idx, meta)
        if d["status"] != "CONFIRMED":
            raise ApiError(409, "certificate is issued only for a confirmed registry transaction (status: %s)" % d["status"])
        pdf = certificate.render(d, tip=chain_tip(idx))
        return self._send(200, pdf, "application/pdf", {
            "Content-Disposition": 'attachment; filename="SOST-Registry-Certificate-%s-%s.pdf"' % (d["record"], txid[:12])})

    def _public_doc(self, sha, meta):
        r = meta.execute("SELECT doc_name FROM submissions WHERE doc_sha256=? AND status='APPROVED' AND doc_publish=1 LIMIT 1",
                         (sha,)).fetchone()
        p = os.path.join(R.paths()["public"], sha + ".pdf")
        if not r or not os.path.exists(p):
            raise ApiError(404, "document not published")
        data = open(p, "rb").read()
        if R.sha256_hex(data) != sha:      # silent substitution guard: the file must still match its address
            raise ApiError(500, "document integrity check failed")
        name = re.sub(r"[^A-Za-z0-9._-]", "_", r["doc_name"] or "document.pdf")[:80]
        return self._send(200, data, "application/pdf", {
            "Content-Disposition": 'inline; filename="%s"' % name,
            "Content-Security-Policy": "sandbox; default-src 'none'; object-src 'none'",
            "Cache-Control": "public, max-age=86400, immutable"})

    # ----------------------------------------------------------------------------------------- signed flows
    def _challenge(self, b, idx, meta):
        purpose = b.get("purpose")
        nonce = R.new_token()[:32]
        if purpose == "submit":
            txid = b.get("txid") or ""
            if not R.TXID_RE.match(txid):
                raise ApiError(400, "bad txid")
            e = idx.execute("SELECT signer,status FROM entries WHERE txid=?", (txid,)).fetchone()
            if not e or e["status"] != "CONFIRMED":
                raise ApiError(409, "the registry transaction must be confirmed and indexed before its public card can be submitted")
            if not R.submissions_allowed(e["signer"], meta):
                raise ApiError(503, NOT_ALLOWED)
            subject, signer = txid, e["signer"]
        elif purpose in ("login", "pilot"):
            addr = b.get("address") or ""
            if not R.ADDR_RE.match(addr):
                raise ApiError(400, "bad address")
            if purpose == "pilot" and R.autonomous():
                raise ApiError(410, "pilot access is no longer needed: Protocol Registry publishes automatically")
            if purpose == "pilot" and not R.CFG["pilot_requests_open"]:
                raise ApiError(503, "pilot access requests are closed")
            subject, signer = addr, addr
        else:
            raise ApiError(400, "purpose must be submit, login or pilot")
        ts = R.now()
        meta.execute("BEGIN IMMEDIATE")
        meta.execute("DELETE FROM challenges WHERE expires<?", (ts - 3600,))
        meta.execute("INSERT INTO challenges(nonce,purpose,subject,created,expires) VALUES(?,?,?,?,?)",
                     (nonce, purpose, subject, ts, ts + R.CFG["challenge_ttl"]))
        meta.execute("COMMIT")
        out = {"nonce": nonce, "expires": ts + R.CFG["challenge_ttl"], "signer": signer}
        if purpose == "login":
            out["message"] = R.login_message(signer, nonce)
        elif purpose == "pilot":
            out["message"] = R.pilot_message(signer, nonce)
        else:
            out["message_template"] = R.submission_message(subject, signer, nonce, "<sha256 of the exact payload string>")
        return out

    def _use_challenge(self, meta, nonce, purpose, subject):
        meta.execute("BEGIN IMMEDIATE")
        c = meta.execute("SELECT * FROM challenges WHERE nonce=?", (nonce or "",)).fetchone()
        if not c or c["purpose"] != purpose or c["subject"] != subject or c["used"] or c["expires"] < R.now():
            meta.execute("ROLLBACK")
            raise ApiError(403, "challenge invalid, expired or already used — request a new one")
        meta.execute("UPDATE challenges SET used=1 WHERE nonce=?", (nonce,))
        meta.execute("COMMIT")

    def _submit(self, b, idx, meta):
        txid = b.get("txid") or ""
        e = idx.execute("SELECT * FROM entries WHERE txid=? AND status='CONFIRMED'", (txid,)).fetchone()
        if not e:
            raise ApiError(409, "not a confirmed Protocol Registry transaction")
        if not R.submissions_allowed(e["signer"], meta):
            raise ApiError(503, NOT_ALLOWED)
        pub, sig, payload_s = b.get("pubkey") or "", (b.get("signature") or "").lower(), b.get("payload")
        if not isinstance(payload_s, str) or len(payload_s.encode()) > 16384:
            raise ApiError(400, "payload must be the exact signed JSON string (max 16 KB)")
        if not re.fullmatch(r"0[23][0-9a-f]{64}", pub) or R.pubkey_to_address(pub) != e["signer"]:
            raise ApiError(403, "this public key is not the key that signed the registry transaction")
        psha = R.sha256_hex(payload_s.encode("utf-8"))
        msg = R.verify_any(pub, lambda lg: R.submission_message(txid, e["signer"], b.get("nonce") or "", psha, lg), sig)
        if not msg:
            raise ApiError(403, "signature does not verify")
        self._use_challenge(meta, b.get("nonce"), "submit", txid)      # after the signature: no nonce burning by others
        try:
            p = R.validate_payload(json.loads(payload_s))
        except ValueError as ex:
            raise ApiError(400, str(ex))
        if p["txid"] != txid:
            raise ApiError(400, "payload txid differs")
        if p["full_sha256"] and not p["full_sha256"].startswith(e["anchor"]):
            raise ApiError(400, "full SHA-256 does not start with the on-chain anchor %s" % e["anchor"])
        doc, data = p["document"], None
        auto = R.autonomous()
        if doc and auto and not R.CFG["doc_uploads"]:
            raise ApiError(503, UPLOADS_OFF)
        if doc:
            try:
                data = base64.b64decode(b.get("document_b64") or "", validate=True)
            except Exception:
                raise ApiError(400, "document_b64 is not valid base64")
            why = R.check_pdf(data)
            if why:
                raise ApiError(400, why)
            if R.sha256_hex(data) != doc["sha256"] or len(data) != doc["size"]:
                raise ApiError(400, "uploaded file does not match the signed document hash/size")
            if doc["role"] == "registered_document" and not doc["sha256"].startswith(e["anchor"]):
                raise ApiError(400, "this file is not the registered document: its SHA-256 does not start with the "
                                    "on-chain anchor %s (send it as a public summary instead)" % e["anchor"])
        elif b.get("document_b64"):
            raise ApiError(400, "a file was sent without being declared (and consented) in the signed payload")
        signer = e["signer"]
        if data is not None and not UPLOAD_SLOTS.acquire(blocking=False):
            raise ApiError(503, "the server is busy with other uploads; retry in a minute")
        try:
            return self._store_submission(meta, txid, signer, pub, payload_s, msg, sig, p, doc, data, auto)
        finally:
            if data is not None:
                UPLOAD_SLOTS.release()

    def _store_submission(self, meta, txid, signer, pub, payload_s, msg, sig, p, doc, data, auto):
        meta.execute("BEGIN IMMEDIATE")
        try:
            n = meta.execute("SELECT COUNT(*) c FROM submissions WHERE signer=? AND status IN ('PENDING','SCANNING')",
                             (signer,)).fetchone()["c"]
            if n >= R.CFG["max_pending_per_signer"]:
                raise ApiError(429, "too many submissions from this address are still being processed")
            day = meta.execute("SELECT COUNT(*) c, COALESCE(SUM(doc_size),0) b FROM submissions WHERE signer=? AND created>=?",
                               (signer, R.now() - 86400)).fetchone()
            if auto and day["c"] >= R.CFG["daily_subs_per_signer"]:
                raise ApiError(429, "daily card limit reached for this address (%d per 24 h)" % R.CFG["daily_subs_per_signer"])
            if auto and data is not None and day["b"] + len(data) > R.CFG["daily_bytes_per_signer"]:
                raise ApiError(429, "daily document volume reached for this address (%d MB per 24 h)"
                               % (R.CFG["daily_bytes_per_signer"] // (1024 * 1024)))
            if data is not None:
                q = "SCANNING" if auto else "PENDING"
                used = meta.execute("SELECT COALESCE(SUM(doc_size),0) s FROM submissions WHERE status=?", (q,)).fetchone()["s"]
                if used + len(data) > R.CFG["pending_quota_bytes"]:
                    raise ApiError(507, "the processing queue is full; try again later")
                pub_used = meta.execute("SELECT COALESCE(SUM(doc_size),0) s FROM (SELECT DISTINCT doc_sha256, doc_size FROM "
                                        "submissions WHERE status='APPROVED' AND doc_publish=1)").fetchone()["s"]
                if pub_used + len(data) > R.CFG["public_quota_bytes"]:
                    raise ApiError(507, "the public document archive has reached its storage limit")
            sid = "s" + time.strftime("%Y%m%d", time.gmtime()) + "-" + R.new_token()[:12]
            if data is not None:
                dst = os.path.join(R.paths()["quarantine" if auto else "pending"], doc["sha256"] + ".pdf")
                tmp = dst + "." + sid + ".tmp"
                with open(tmp, "wb") as f:
                    f.write(data)
                os.chmod(tmp, 0o600)
                os.replace(tmp, dst)
            full, full_ok = p["full_sha256"], False
            if doc and doc["role"] == "registered_document":
                full, full_ok = doc["sha256"], True
            ip = self._client()
            status = ("SCANNING" if data is not None else "APPROVED") if auto else "PENDING"
            meta.execute("""INSERT INTO submissions(id,txid,signer,pubkey,created,status,payload,message,signature,doc_sha256,
                            doc_size,doc_name,doc_role,doc_publish,doc_anchor_match,full_sha256,full_sha256_verified,ip_hash)
                            VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                         (sid, txid, signer, pub, R.now(), "PENDING" if status == "APPROVED" else status, payload_s, msg, sig,
                          doc["sha256"] if doc else None, doc["size"] if doc else None, doc["name"] if doc else None,
                          doc["role"] if doc else None, 1 if doc else 0,
                          1 if (doc and doc["role"] == "registered_document") else 0, full, 1 if full_ok else 0, ip))
            R.audit(meta, signer, "SUBMIT", sid, {"txid": txid, "doc": doc["sha256"] if doc else None, "mode": R.CFG["mode"]})
            if status == "APPROVED":
                R.publish_submission(meta, sid, "auto")
            meta.execute("COMMIT")
        except Exception:
            meta.execute("ROLLBACK")
            raise
        if status == "APPROVED":
            return {"ok": True, "id": sid, "status": "APPROVED", "state": "PUBLISHED", "note": PUBLISHED_AUTO,
                    "url": "%s/protocol-registry.html?tx=%s" % (R.CFG["public_base"], txid)}
        if status == "SCANNING":
            return {"ok": True, "id": sid, "status": "SCANNING", "state": "SECURITY SCAN", "note": SCANNING_NOTE}
        return {"ok": True, "id": sid, "status": "PENDING",
                "note": "Received. A moderator reviews public cards and documents before they appear. "
                        "The on-chain registry entry is already public and is not affected by moderation."}

    # ----------------------------------------------------------------------------------------- verify / export / report
    def _verify(self, sha, idx, meta):
        tip = chain_tip(idx)
        out = []
        for e in idx.execute("SELECT * FROM entries WHERE anchor IN (?,?) ORDER BY height", (sha, sha[:16])):
            d = entry_json(e, tip, meta)
            d["match"] = "full-256" if e["anchor"] == sha else "prefix-64"
            out.append(d)
        for m in idx.execute("SELECT * FROM mempool WHERE anchor IN (?,?)", (sha, sha[:16])):
            d = entry_json(m, tip, meta, mem=True)
            d["match"] = "full-256" if m["anchor"] == sha else "prefix-64"
            out.append(d)
        return {"sha256": sha, "matches": out,
                "explanation": {"full-256": "the whole SHA-256 of this file is written in the transaction (capsule v2)",
                                "prefix-64": "only the first 16 hex characters (64 bits) are on-chain (capsule v1); "
                                             "a match is strong evidence but weaker than a full 256-bit match"}}

    def _manifest(self, path, idx, meta):
        import export
        with _MANIFEST_LOCK:
            if not _MANIFEST["body"] or time.time() - _MANIFEST["t"] > 60:
                body = export.dumps(export.build(idx, meta))
                _MANIFEST.update(t=time.time(), body=body, sha=hashlib.sha256(body).hexdigest())
            body, sha = _MANIFEST["body"], _MANIFEST["sha"]
        if path.endswith(".sha256"):
            return self._send(200, ("%s  manifest.json\n" % sha).encode(), "text/plain; charset=utf-8")
        return self._send(200, body, "application/json; charset=utf-8", {
            "X-Content-SHA256": sha, "Content-Disposition": 'inline; filename="sost-registry-manifest.json"'})

    def _report(self, b, idx, meta):
        txid = b.get("txid") or ""
        if not R.TXID_RE.match(txid):
            raise ApiError(400, "bad txid")
        if not idx.execute("SELECT 1 FROM entries WHERE txid=?", (txid,)).fetchone():
            raise ApiError(404, "not a Protocol Registry record")
        reason = b.get("reason")
        if reason not in REPORT_REASONS:
            raise ApiError(400, "reason must be one of: " + ", ".join(REPORT_REASONS))
        try:
            details = R.clean_text(b.get("details") or "", 1000, multiline=True)
            contact = R.clean_text(b.get("contact") or "", 200)
        except ValueError as ex:
            raise ApiError(400, str(ex))
        rid = "r" + time.strftime("%Y%m%d", time.gmtime()) + "-" + R.new_token()[:12]
        meta.execute("BEGIN IMMEDIATE")
        try:
            if meta.execute("SELECT COUNT(*) c FROM reports WHERE status='OPEN'").fetchone()["c"] >= 5000:
                raise ApiError(507, "the report queue is full; try again later")
            meta.execute("INSERT INTO reports(id,ts,txid,reason,details,contact,ip_hash) VALUES(?,?,?,?,?,?,?)",
                         (rid, R.now(), txid, reason, details, contact, self._client()))
            R.audit(meta, "public", "REPORT", rid, {"txid": txid, "reason": reason})
            meta.execute("COMMIT")
        except Exception:
            meta.execute("ROLLBACK")
            raise
        return {"ok": True, "id": rid, "note": "Report received. Hosted content (card text and PDFs) can be withdrawn "
                "exceptionally when it is abusive or unlawful; the blockchain record itself cannot be altered by anyone."}

    def _report_decide(self, b, meta):
        who = self._moderator(meta)
        rid, act = b.get("id") or "", b.get("action")
        if act not in ("dismiss", "withdraw"):
            raise ApiError(400, "action must be dismiss or withdraw")
        try:
            note = R.clean_text(b.get("note") or "", 1000, multiline=True)
        except ValueError as ex:
            raise ApiError(400, str(ex))
        if act == "withdraw" and not note:
            raise ApiError(400, "a reason is required to withdraw content")
        meta.execute("BEGIN IMMEDIATE")
        try:
            r = meta.execute("SELECT * FROM reports WHERE id=?", (rid,)).fetchone()
            if not r:
                raise ApiError(404, "no such report")
            if r["status"] != "OPEN":
                raise ApiError(409, "report already decided")
            withdrawn = []
            if act == "withdraw":
                for s in meta.execute("SELECT id FROM submissions WHERE txid=? AND status IN ('APPROVED','SCANNING','PENDING')",
                                      (r["txid"],)).fetchall():
                    self._withdraw(meta, s["id"], who, note)
                    withdrawn.append(s["id"])
            meta.execute("UPDATE reports SET status=?,decided_by=?,decided_at=?,decision_note=? WHERE id=?",
                         ("ACTIONED" if act == "withdraw" else "DISMISSED", who, R.now(), note, rid))
            R.audit(meta, who, "REPORT_" + act.upper(), rid, {"txid": r["txid"], "withdrawn": withdrawn})
            meta.execute("COMMIT")
        except Exception:
            meta.execute("ROLLBACK")
            raise
        return {"ok": True, "id": rid, "withdrawn": withdrawn}

    def _withdraw(self, meta, sid, who, note):
        """Exceptional takedown of hosted content (inside the caller's transaction). The chain is never touched."""
        s = meta.execute("SELECT * FROM submissions WHERE id=?", (sid,)).fetchone()
        meta.execute("UPDATE submissions SET status='WITHDRAWN',decided_by=?,decided_at=?,decision_note=? WHERE id=?",
                     (who, R.now(), note, sid))
        if s["doc_sha256"]:
            still = meta.execute("SELECT 1 FROM submissions WHERE doc_sha256=? AND status IN ('APPROVED','SCANNING','PENDING') "
                                 "AND id<>?", (s["doc_sha256"], sid)).fetchone()
            if not still:
                for d in ("public", "pending", "quarantine"):
                    p = os.path.join(R.paths()[d], s["doc_sha256"] + ".pdf")
                    if os.path.exists(p):
                        os.remove(p)
        R.audit(meta, who, "WITHDRAW", sid, {"txid": s["txid"], "reason": note})

    # ----------------------------------------------------------------------------------------- pilot access
    def _pilot_status(self, q, meta):
        a = q.get("address") or ""
        if not R.ADDR_RE.match(a):
            raise ApiError(400, "bad address")
        r = meta.execute("SELECT status,requested_at,decided_at FROM pilot_access WHERE address=?", (a,)).fetchone()
        subs = [{"id": s["id"], "txid": s["txid"], "status": s["status"], "submitted_at": s["created"],
                 "decided_at": s["decided_at"], "has_document": bool(s["doc_sha256"]),
                 "automatic": s["decided_by"] == "auto" or s["status"] in ("SCANNING", "QUARANTINED"),
                 "reason": s["scan_result"] if s["status"] in ("REJECTED", "QUARANTINED") else None}
                for s in meta.execute("SELECT id,txid,status,created,decided_at,doc_sha256,decided_by,scan_result FROM "
                                      "submissions WHERE signer=? AND pubkey<>'' ORDER BY created DESC, rowid DESC LIMIT 50", (a,))]
        allowed = R.submissions_allowed(a, meta)
        return {"address": a, "phase": R.phase(), "mode": R.CFG["mode"], "doc_uploads": R.CFG["doc_uploads"],
                "pilot_requests_open": R.CFG["pilot_requests_open"] and not R.autonomous(),
                "pilot": r["status"] if r else "NONE", "requested_at": r["requested_at"] if r else None,
                "decided_at": r["decided_at"] if r else None, "may_submit": allowed, "submissions": subs}

    def _pilot_request(self, b, meta):
        if not R.CFG["pilot_requests_open"]:
            raise ApiError(503, "pilot access requests are closed")
        addr, pub, sig = b.get("address") or "", b.get("pubkey") or "", (b.get("signature") or "").lower()
        if not R.ADDR_RE.match(addr):
            raise ApiError(400, "bad address")
        if not re.fullmatch(r"0[23][0-9a-f]{64}", pub) or R.pubkey_to_address(pub) != addr:
            raise ApiError(403, "public key does not match the address")
        msg = R.pilot_message(addr, b.get("nonce") or "")
        msg = R.verify_any(pub, lambda lg: R.pilot_message(addr, b.get("nonce") or "", lg), (b.get("signature") or "").lower()) or msg
        if not R.verify_signature(pub, msg, sig):
            raise ApiError(403, "signature does not verify")
        self._use_challenge(meta, b.get("nonce"), "pilot", addr)
        try:
            note = R.clean_text(b.get("note") or "", 500, multiline=True)
        except ValueError as ex:
            raise ApiError(400, str(ex))
        ip = hashlib.sha256((self.headers.get("X-Real-IP") or "").encode() + b"|sost-registry").hexdigest()[:16]
        meta.execute("BEGIN IMMEDIATE")
        try:
            cur = meta.execute("SELECT status FROM pilot_access WHERE address=?", (addr,)).fetchone()
            if cur and cur["status"] in ("APPROVED", "PENDING"):
                meta.execute("COMMIT")
                return {"ok": True, "address": addr, "status": cur["status"],
                        "note": "Already %s." % ("approved" if cur["status"] == "APPROVED" else "requested, waiting for review")}
            n = meta.execute("SELECT COUNT(*) c FROM pilot_access WHERE status='PENDING'").fetchone()["c"]
            if n >= R.CFG["max_pilot_pending"]:
                raise ApiError(429, "too many pilot requests are waiting for review; try again later")
            meta.execute("INSERT INTO pilot_access(address,pubkey,status,note,message,signature,requested_at,ip_hash) "
                         "VALUES(?,?,'PENDING',?,?,?,?,?) ON CONFLICT(address) DO UPDATE SET pubkey=excluded.pubkey,"
                         "status='PENDING',note=excluded.note,message=excluded.message,signature=excluded.signature,"
                         "requested_at=excluded.requested_at,ip_hash=excluded.ip_hash,decided_by=NULL,decided_at=NULL,"
                         "decision_note=NULL", (addr, pub, note, msg, sig, R.now(), ip))
            R.audit(meta, addr, "PILOT_REQUEST", addr, {"previous": cur["status"] if cur else None})
            meta.execute("COMMIT")
        except Exception:
            meta.execute("ROLLBACK")
            raise
        return {"ok": True, "address": addr, "status": "PENDING",
                "note": "Pilot access requested. An administrator reviews it; check the status in Protocol Registry."}

    def _pilot_decide(self, b, meta):
        who = self._moderator(meta, roles=("admin",))
        addr, act = b.get("address") or "", b.get("action")
        new = {"approve": "APPROVED", "reject": "REJECTED", "revoke": "REVOKED"}.get(act)
        if not new:
            raise ApiError(400, "action must be approve, reject or revoke")
        try:
            note = R.clean_text(b.get("note") or "", 1000, multiline=True)
        except ValueError as ex:
            raise ApiError(400, str(ex))
        meta.execute("BEGIN IMMEDIATE")
        try:
            cur = meta.execute("SELECT status FROM pilot_access WHERE address=?", (addr,)).fetchone()
            if not cur:
                raise ApiError(404, "no pilot request from this address")
            if act in ("approve", "reject") and cur["status"] != "PENDING":
                raise ApiError(409, "only PENDING requests can be approved or rejected")
            if act == "revoke" and cur["status"] != "APPROVED":
                raise ApiError(409, "only APPROVED access can be revoked")
            meta.execute("UPDATE pilot_access SET status=?,decided_by=?,decided_at=?,decision_note=? WHERE address=?",
                         (new, who, R.now(), note, addr))
            R.audit(meta, who, "PILOT_" + act.upper(), addr, {"note": note})
            meta.execute("COMMIT")
        except Exception:
            meta.execute("ROLLBACK")
            raise
        return {"ok": True, "address": addr, "status": new}

    # ----------------------------------------------------------------------------------------- moderation
    def _login(self, b, meta):
        addr, pub = b.get("address") or "", b.get("pubkey") or ""
        mod = meta.execute("SELECT * FROM moderators WHERE address=? AND active=1", (addr,)).fetchone()
        if not mod:
            raise ApiError(403, "not a moderator address")
        if not re.fullmatch(r"0[23][0-9a-f]{64}", pub) or R.pubkey_to_address(pub) != addr:
            raise ApiError(403, "public key does not match the address")
        if not R.verify_any(pub, lambda lg: R.login_message(addr, b.get("nonce") or "", lg), (b.get("signature") or "").lower()):
            raise ApiError(403, "signature does not verify")
        self._use_challenge(meta, b.get("nonce"), "login", addr)
        tok = R.new_token()
        ts = R.now()
        meta.execute("BEGIN IMMEDIATE")
        meta.execute("DELETE FROM sessions WHERE expires<?", (ts,))
        meta.execute("INSERT INTO sessions(token_hash,address,created,expires) VALUES(?,?,?,?)",
                     (R.sha256_hex(tok.encode()), addr, ts, ts + R.CFG["session_ttl"]))
        R.audit(meta, addr, "LOGIN", addr)
        meta.execute("COMMIT")
        return {"token": tok, "expires": ts + R.CFG["session_ttl"], "role": mod["role"]}

    def _moderator(self, meta, roles=("moderator", "admin")):
        h = self.headers.get("Authorization") or ""
        tok = h[7:] if h.startswith("Bearer ") else ""
        if not re.fullmatch(r"[0-9a-f]{64}", tok):
            raise ApiError(401, "moderator session required")
        s = meta.execute("SELECT s.address,m.role FROM sessions s JOIN moderators m ON m.address=s.address "
                         "WHERE s.token_hash=? AND s.expires>=? AND m.active=1", (R.sha256_hex(tok.encode()), R.now())).fetchone()
        if not s or s["role"] not in roles:
            raise ApiError(401, "session expired or not authorised")
        return s["address"]

    def _sub_view(self, s):
        d = dict(s)
        d["payload"] = json.loads(s["payload"])
        d.pop("ip_hash", None)
        return d

    def _admin_get(self, path, q, meta):
        who = self._moderator(meta)
        if path == "/admin/queue":
            st = q.get("status", "PENDING")
            rows = meta.execute("SELECT * FROM submissions WHERE (?='all' OR status=?) ORDER BY created DESC LIMIT 200",
                                (st, st)).fetchall()
            return self._send(200, {"moderator": who, "submissions": [self._sub_view(r) for r in rows]})
        m = re.fullmatch(r"/admin/submission/(s[0-9]{8}-[0-9a-f]{12})", path)
        if m:
            s = meta.execute("SELECT * FROM submissions WHERE id=?", (m.group(1),)).fetchone()
            if not s:
                raise ApiError(404, "no such submission")
            return self._send(200, self._sub_view(s))
        m = re.fullmatch(r"/admin/doc/(s[0-9]{8}-[0-9a-f]{12})\.pdf", path)
        if m:
            s = meta.execute("SELECT doc_sha256,status FROM submissions WHERE id=?", (m.group(1),)).fetchone()
            if not s or not s["doc_sha256"]:
                raise ApiError(404, "no document")
            for d in ("pending", "public", "quarantine"):
                p = os.path.join(R.paths()[d], s["doc_sha256"] + ".pdf")
                if os.path.exists(p):
                    R.audit(meta, who, "VIEW_DOC", m.group(1))
                    return self._send(200, open(p, "rb").read(), "application/pdf", {
                        "Content-Disposition": 'attachment; filename="review-%s.pdf"' % m.group(1),
                        "Content-Security-Policy": "sandbox; default-src 'none'"})
            raise ApiError(410, "document file no longer stored")
        if path == "/admin/pilot":
            st = q.get("status", "PENDING")
            rows = meta.execute("SELECT address,status,note,requested_at,decided_by,decided_at,decision_note FROM pilot_access "
                                "WHERE (?='all' OR status=?) ORDER BY requested_at DESC LIMIT 500", (st, st)).fetchall()
            return self._send(200, {"moderator": who, "requests": [dict(r) for r in rows]})
        if path == "/admin/reports":
            st = q.get("status", "OPEN")
            rows = meta.execute("SELECT id,ts,txid,reason,details,contact,status,decided_by,decided_at,decision_note FROM reports "
                                "WHERE (?='all' OR status=?) ORDER BY ts DESC LIMIT 500", (st, st)).fetchall()
            return self._send(200, {"moderator": who, "reports": [dict(r) for r in rows]})
        if path == "/admin/audit":
            rows = meta.execute("SELECT * FROM audit ORDER BY id DESC LIMIT 500").fetchall()
            return self._send(200, {"audit": [dict(r) for r in rows]})
        raise ApiError(404, "not found")

    def _admin_post(self, path, b, meta):
        who = self._moderator(meta)
        sid = b.get("id") or ""
        note = R.clean_text(b.get("note") or b.get("reason") or "", 1000, multiline=True)
        meta.execute("BEGIN IMMEDIATE")
        try:
            s = meta.execute("SELECT * FROM submissions WHERE id=?", (sid,)).fetchone()
            if not s:
                raise ApiError(404, "no such submission")
            if path == "/admin/decide":
                act = b.get("action")
                if s["status"] != "PENDING":
                    raise ApiError(409, "only PENDING submissions can be decided")
                if act == "approve":
                    if s["doc_sha256"] and s["doc_publish"]:
                        src = os.path.join(R.paths()["pending"], s["doc_sha256"] + ".pdf")
                        dst = os.path.join(R.paths()["public"], s["doc_sha256"] + ".pdf")
                        if not os.path.exists(dst):
                            shutil.copyfile(src, dst + ".tmp"); os.chmod(dst + ".tmp", 0o640); os.replace(dst + ".tmp", dst)
                    for old in meta.execute("SELECT id FROM submissions WHERE txid=? AND status='APPROVED'", (s["txid"],)):
                        meta.execute("UPDATE submissions SET status='SUPERSEDED' WHERE id=?", (old["id"],))
                        R.audit(meta, who, "SUPERSEDE", old["id"], {"by": sid})
                    new = "APPROVED"
                elif act == "reject":
                    new = "REJECTED"
                elif act == "request_changes":
                    new = "CHANGES_REQUESTED"
                else:
                    raise ApiError(400, "action must be approve, reject or request_changes")
                meta.execute("UPDATE submissions SET status=?,decided_by=?,decided_at=?,decision_note=? WHERE id=?",
                             (new, who, R.now(), note, sid))
                R.audit(meta, who, act.upper(), sid, {"txid": s["txid"], "note": note})
                if new != "APPROVED" and s["doc_sha256"]:
                    self._drop_pending_file(meta, s["doc_sha256"])
            elif path == "/admin/withdraw":
                if s["status"] != "APPROVED":
                    raise ApiError(409, "only published (APPROVED) content can be withdrawn")
                if not note:
                    raise ApiError(400, "a reason is required")
                self._withdraw(meta, sid, who, note)
            else:
                raise ApiError(404, "not found")
            meta.execute("COMMIT")
        except Exception:
            meta.execute("ROLLBACK")
            raise
        return {"ok": True, "id": sid}

    def _drop_pending_file(self, meta, sha):
        if not meta.execute("SELECT 1 FROM submissions WHERE doc_sha256=? AND status='PENDING'", (sha,)).fetchone():
            p = os.path.join(R.paths()["pending"], sha + ".pdf")
            if os.path.exists(p):
                os.remove(p)


def main():
    R.ensure_dirs()
    R.connect("index").close(); R.connect("meta").close()
    srv = ThreadingHTTPServer((R.CFG["listen_host"], R.CFG["listen_port"]), Handler)
    srv.daemon_threads = True
    print("sost-registry api on %s:%d" % (R.CFG["listen_host"], R.CFG["listen_port"]), flush=True)
    srv.serve_forever()


if __name__ == "__main__":
    main()
