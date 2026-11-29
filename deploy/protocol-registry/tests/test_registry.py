#!/usr/bin/env python3
"""Protocol Registry 2.0 — end-to-end tests with a simulated chain and LAB keys only.

Runs the real API (HTTP) and the real indexer against a fake read-only RPC. Covers: Official/Community, normal Open
Notes ignored, confirmed / mempool / reorged, signatures (wrong key, replay, other user's tx, tampered payload),
uploads (consent, not-a-PDF, active content, hash mismatch, anchor mismatch, size, quota), moderation (auth, approve,
reject, supersede, withdraw, pending docs never public), certificate, search/filters/pagination, XSS-shaped input
returned as inert data, restart persistence, rebuild from chain, backups and append-only audit.
"""
import base64
import hashlib
import json
import os
import shutil
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
TMP = tempfile.mkdtemp(prefix="regtest-")
os.environ.update(REG_DATA_DIR=TMP, REG_LISTEN_PORT="18611", REG_RPC_URL="http://127.0.0.1:18612/", REG_START_HEIGHT="100",
                  REG_RPC_RATE="10000", REG_MAX_PDF=str(200 * 1024), REG_PENDING_QUOTA=str(300 * 1024),
                  REG_RATE_POST="100000", REG_RATE_SUBMIT="100000", REG_RATE_REPORT="100000")
sys.path.insert(0, HERE)
import pdfgen  # noqa: E402
import reglib as R  # noqa: E402
import indexer  # noqa: E402
import api  # noqa: E402
from cryptography.hazmat.primitives import hashes, serialization  # noqa: E402
from cryptography.hazmat.primitives.asymmetric import ec, utils  # noqa: E402

PASS = FAIL = 0


def check(name, cond, extra=""):
    global PASS, FAIL
    if cond:
        PASS += 1; print("PASS ", name)
    else:
        FAIL += 1; print("FAIL ", name, extra)


# ------------------------------------------------------------------ lab identities (never real keys)
class Key:
    def __init__(self):
        self.k = ec.generate_private_key(ec.SECP256K1())
        self.pub = self.k.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.CompressedPoint).hex()
        self.addr = R.pubkey_to_address(self.pub)

    def sign(self, msg):
        d = hashlib.sha256(msg.encode()).digest()
        return self.k.sign(d, ec.ECDSA(utils.Prehashed(hashes.SHA256()))).hex()


ALICE, BOB, MOD, EVE = Key(), Key(), Key(), Key()
R.OFFICIAL_SIGNERS[MOD.addr] = "lab official"


# ------------------------------------------------------------------ fake chain (read-only RPC)
def note_hex(text):
    t = text.encode()
    # SCPv1 header: magic 'SC', version 1, type 1 (open_note), 5 zero bytes, body_len at byte 9, 2 reserved bytes
    return "5343" + "01" + "01" + "00" * 5 + "%02x" % (len(t) + 1) + "0000" + "%02x" % len(t) + t.hex()


class Chain:
    def __init__(self):
        self.blocks = []          # list of (hash, time, [tx])
        self.txs = {}
        self.mempool = []
        for h in range(0, 100):
            self.add([])

    def add(self, txs, salt=""):
        h = len(self.blocks)
        bh = hashlib.sha256(("blk%d%s" % (h, salt)).encode()).hexdigest()
        cb = hashlib.sha256(("cb%d%s" % (h, salt)).encode()).hexdigest()
        self.txs[cb] = {"txid": cb, "vin": [], "vout": []}
        for t in txs:
            self.txs[t["txid"]] = t
        self.blocks.append((bh, 1760000000 + h * 600, [cb] + [t["txid"] for t in txs]))
        return bh

    def tx(self, signer, text, salt=""):
        tid = hashlib.sha256((signer + text + salt).encode()).hexdigest()
        return {"txid": tid, "source_address": signer, "vin": [{"address": signer}],
                "vout": [{"address": signer, "amount": 0.01, "type": 0, "payload_hex": note_hex(text)}]}


CH = Chain()


class RpcH(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_POST(self):
        b = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        m, p = b["method"], b.get("params") or []
        res, err = None, None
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
        else:
            err = {"message": "method not allowed in test"}
        out = json.dumps({"jsonrpc": "2.0", "id": 1, "result": res, "error": err}).encode()
        self.send_response(200); self.send_header("Content-Length", str(len(out))); self.end_headers(); self.wfile.write(out)


def serve(srv):
    threading.Thread(target=srv.serve_forever, daemon=True).start()


serve(ThreadingHTTPServer(("127.0.0.1", 18612), RpcH))
R.ensure_dirs()
API = ThreadingHTTPServer(("127.0.0.1", 18611), api.Handler)
serve(API)
BASE = "http://127.0.0.1:18611/registry-api"


def call(method, path, body=None, token=None, raw=False, origin=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, method=method)
    if data is not None:
        req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", "Bearer " + token)
    if origin:
        req.add_header("Origin", origin)
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            b = r.read()
            return r.status, (b if raw else json.loads(b)), dict(r.headers)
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


def pdf(body=b"hello registry", extra=b""):
    return pdfgen.valid(body + extra)        # a real, parseable PDF (the validator now parses the whole structure)


def submit(key, txid, payload, doc_bytes=None, nonce=None, tamper=False, pub=None):
    if nonce is None:
        s, c, _ = call("POST", "/challenge", {"purpose": "submit", "txid": txid})
        if s != 200:
            return s, c
        nonce = c["nonce"]
    ps = json.dumps(payload, sort_keys=True, separators=(",", ":"))
    msg = R.submission_message(txid, key.addr, nonce, hashlib.sha256(ps.encode()).hexdigest())
    sig = key.sign(msg)
    if tamper:
        ps = ps.replace("Alpha", "Omega")
    body = {"txid": txid, "nonce": nonce, "pubkey": pub or key.pub, "signature": sig, "payload": ps}
    if doc_bytes is not None:
        body["document_b64"] = base64.b64encode(doc_bytes).decode()
    s, c, _ = call("POST", "/submit", body)
    return s, c


def card(txid, title="Alpha project", doc=None, **kw):
    p = {"v": 1, "txid": txid, "title": title, "category": "research", "version": "1",
         "short_description": "Public summary of the alpha project.", "long_description": "Line 1\nLine 2",
         "author": "Lab", "tags": ["alpha", "test"], "references": ["https://example.org/a"], "document": doc}
    p.update(kw)
    return p


def login(key):
    s, c, _ = call("POST", "/challenge", {"purpose": "login", "address": key.addr})
    s, c, _ = call("POST", "/admin/login", {"address": key.addr, "nonce": c["nonce"], "pubkey": key.pub,
                                            "signature": key.sign(c["message"])})
    return s, c


# ================================================================== scenario
docA = pdf(b"alpha registered document")
shaA = hashlib.sha256(docA).hexdigest()
tA = CH.tx(ALICE.addr, "sost-protocol alpha-v1 " + shaA[:16])                 # community, with real document
tB = CH.tx(BOB.addr, "sost-protocol bob-notes 0123456789abcdef")              # community
tO = CH.tx(MOD.addr, "sost-protocol official-doc fedcba9876543210")           # official
tN = CH.tx(ALICE.addr, "hello world, just a note")                           # normal open note
tX = CH.tx(ALICE.addr, "sost-protocol BAD_NAME 0123")                         # malformed -> ignored
CH.add([tA, tN]); CH.add([tB]); CH.add([tO, tX])
for _ in range(3):
    CH.add([])
st = sync()
check("indexer: initial sync reaches tip", st["indexed"] == len(CH.blocks) - 1, st)
# submissions closed by default (owner GO condition 10): challenge and submit refused, login still allowed
R.CFG["submissions_open"] = False
s1, _, _ = call("POST", "/challenge", {"purpose": "submit", "txid": tA["txid"]})
s2, _, _ = call("POST", "/submit", {"txid": tA["txid"]})
s3, _, _ = call("POST", "/challenge", {"purpose": "login", "address": MOD.addr})
check("gate: submissions closed -> 503 on challenge and submit, login challenge still 200", (s1, s2, s3) == (503, 503, 200), (s1, s2, s3))
R.CFG["submit_pilot"] = {ALICE.addr}
s4, _, _ = call("POST", "/challenge", {"purpose": "submit", "txid": tA["txid"]})
s5, _, _ = call("POST", "/challenge", {"purpose": "submit", "txid": tB["txid"]})
check("gate: pilot address may submit while closed, others still 503", (s4, s5) == (200, 503), (s4, s5))
R.CFG["submit_pilot"] = set()

# ------------------------------------------------------------------ pilot access (phase 1: open requests, admin approval)
ADM, MODR = Key(), Key()
_m = R.connect("meta")
_m.execute("INSERT INTO moderators(address,role,added_at,added_by,active) VALUES(?,?,?,?,1)", (ADM.addr, "admin", R.now(), "test"))
_m.execute("INSERT INTO moderators(address,role,added_at,added_by,active) VALUES(?,?,?,?,1)", (MODR.addr, "moderator", R.now(), "test"))
_m.close()


def pilot_req(key, note="I want to test the registry", sign_with=None, nonce=None, pub=None, addr=None):
    a = addr or key.addr
    if nonce is None:
        s, c, _ = call("POST", "/challenge", {"purpose": "pilot", "address": a})
        if s != 200:
            return s, c, None
        nonce = c["nonce"]
        check_msg = c["message"] == R.pilot_message(a, nonce)
    else:
        check_msg = True
    sig = (sign_with or key).sign(R.pilot_message(a, nonce))
    s, c, _ = call("POST", "/pilot/request", {"address": a, "nonce": nonce, "pubkey": pub or key.pub, "signature": sig, "note": note})
    return s, c, (nonce, check_msg)


s, st0, _ = call("GET", "/pilot/status?address=" + BOB.addr)
check("pilot: status NONE before request, may_submit false", s == 200 and st0["pilot"] == "NONE" and not st0["may_submit"]
      and st0["phase"] == "pilot", st0)
s, c, _ = call("POST", "/pilot/request", {"address": BOB.addr, "nonce": "x" * 32, "pubkey": BOB.pub, "signature": "00" * 40})
check("pilot: unsigned / invalid signature refused (403)", s == 403, (s, c))
s, c, _ = pilot_req(BOB, sign_with=EVE)
check("pilot: signature by another key refused (403)", s == 403, (s, c))
s, c, _ = pilot_req(BOB, pub=EVE.pub, sign_with=EVE)
check("pilot: pubkey of another address refused (403)", s == 403, (s, c))
s, c, info = pilot_req(BOB)
check("pilot: signed request accepted -> PENDING, exact challenge message", s == 200 and c["status"] == "PENDING" and info[1], (s, c))
s, c, _ = call("POST", "/pilot/request", {"address": BOB.addr, "nonce": info[0], "pubkey": BOB.pub,
                                          "signature": BOB.sign(R.pilot_message(BOB.addr, info[0]))})
check("pilot: replayed nonce refused (403)", s == 403, (s, c))
s, st1, _ = call("GET", "/pilot/status?address=" + BOB.addr)
check("pilot: PENDING access does not allow submissions", st1["pilot"] == "PENDING" and not st1["may_submit"], st1)
s1, _, _ = call("POST", "/challenge", {"purpose": "submit", "txid": tB["txid"]})
check("pilot: pending address still 503 on submit challenge", s1 == 503, s1)
s, c, _ = call("GET", "/admin/pilot")
check("pilot admin: list without session -> 401", s == 401, s)
s, lm = login(MODR)
s, c, _ = call("POST", "/admin/pilot/decide", {"address": BOB.addr, "action": "approve"}, token=lm["token"])
check("pilot admin: plain moderator cannot approve access (401)", s == 401, (s, c))
s, la = login(ADM)
s, c, _ = call("GET", "/admin/pilot", token=la["token"])
check("pilot admin: admin sees the pending request with its note",
      s == 200 and [r["address"] for r in c["requests"]] == [BOB.addr] and c["requests"][0]["note"] == "I want to test the registry", c)
s, c, _ = call("POST", "/admin/pilot/decide", {"address": BOB.addr, "action": "approve", "note": "welcome"}, token=la["token"])
check("pilot admin: approve -> APPROVED", s == 200 and c["status"] == "APPROVED", (s, c))
s, st2, _ = call("GET", "/pilot/status?address=" + BOB.addr)
check("pilot: approved address may submit", st2["pilot"] == "APPROVED" and st2["may_submit"], st2)
s1, _, _ = call("POST", "/challenge", {"purpose": "submit", "txid": tB["txid"]})
s2, _, _ = call("POST", "/challenge", {"purpose": "submit", "txid": tA["txid"]})
check("pilot: approved signer gets submit challenge, unapproved signer still 503", (s1, s2) == (200, 503), (s1, s2))
s, c, _ = pilot_req(BOB)
check("pilot: re-request of approved address keeps APPROVED", s == 200 and c["status"] == "APPROVED", c)
s, c, _ = call("POST", "/admin/pilot/decide", {"address": BOB.addr, "action": "approve"}, token=la["token"])
check("pilot admin: approving twice -> 409", s == 409, s)
s, c, _ = pilot_req(EVE, note="spam\x00")
check("pilot: control characters in note refused (400)", s == 400, (s, c))
s, c, _ = pilot_req(EVE, note="<img src=x onerror=alert(1)>")
check("pilot: markup in note refused (400)", s == 400, (s, c))
s, c, _ = pilot_req(EVE, note="a < b & \"quoted\" text")
s, c, _ = call("POST", "/admin/pilot/decide", {"address": EVE.addr, "action": "reject", "note": "no"}, token=la["token"])
s, st3, _ = call("GET", "/pilot/status?address=" + EVE.addr)
check("pilot admin: reject -> REJECTED, may_submit false", st3["pilot"] == "REJECTED" and not st3["may_submit"], st3)
s, c, _ = call("POST", "/admin/pilot/decide", {"address": BOB.addr, "action": "revoke", "note": "test"}, token=la["token"])
s1, _, _ = call("POST", "/challenge", {"purpose": "submit", "txid": tB["txid"]})
check("pilot admin: revoke -> submissions refused again", s == 200 and s1 == 503, (s, s1))
s, c, _ = call("POST", "/admin/pilot/decide", {"address": BOB.addr, "action": "revoke"}, token=la["token"])
check("pilot admin: revoking non-approved -> 409", s == 409, s)
s, c, _ = pilot_req(BOB, note="again please")
call("POST", "/admin/pilot/decide", {"address": BOB.addr, "action": "approve"}, token=la["token"])
s1, _, _ = call("POST", "/challenge", {"purpose": "submit", "txid": tB["txid"]})
check("pilot: revoked address may request again and be re-approved", c["status"] == "PENDING" and s1 == 200, (c, s1))
R.CFG["pilot_requests_open"] = False
s, c, _ = call("POST", "/challenge", {"purpose": "pilot", "address": ALICE.addr})
check("pilot: requests can be closed (503)", s == 503, s)
R.CFG["pilot_requests_open"] = True
_m = R.connect("meta")
acts = [r["action"] for r in _m.execute("SELECT action FROM audit WHERE action LIKE 'PILOT_%' ORDER BY id")]
_m.close()
check("pilot: every request/decision audited", acts.count("PILOT_REQUEST") == 3 and "PILOT_APPROVE" in acts and
      "PILOT_REJECT" in acts and "PILOT_REVOKE" in acts, acts)
s, h, _ = call("GET", "/health")
check("health: reports phase pilot + requests open", h["phase"] == "pilot" and h["pilot_requests_open"] is True, h)
R.CFG["submissions_open"] = True
s, lst, _ = call("GET", "/entries?limit=100")
ids = {e["txid"] for e in lst["entries"]}
check("index: 3 registry entries, normal and malformed notes ignored",
      ids == {tA["txid"], tB["txid"], tO["txid"]}, ids)
s, e, _ = call("GET", "/entry/" + tO["txid"])
check("class: whitelisted signer is official", e["class"] == "official")
s, e, _ = call("GET", "/entry/" + tA["txid"])
check("class: other signer is community", e["class"] == "community" and e["status"] == "CONFIRMED" and e["confirmations"] == 6, e)
check("entry: exact capsule text and anchor", e["capsule"] == "sost-protocol alpha-v1 " + shaA[:16] and e["anchor"] == shaA[:16])
s, e2, _ = call("GET", "/entry/" + tN["txid"])
check("normal Open Note is not a registry entry (404)", s == 404)

# mempool
tM = CH.tx(BOB.addr, "sost-protocol pending-one 1111222233334444")
CH.txs[tM["txid"]] = tM; CH.mempool = [tM["txid"]]
sync()
s, e, _ = call("GET", "/entry/" + tM["txid"])
check("mempool: pending registry tx shown as MEMPOOL", s == 200 and e["status"] == "MEMPOOL" and e["certificate_url"] is None, e)
s, c, _ = call("POST", "/challenge", {"purpose": "submit", "txid": tM["txid"]})
check("mempool: no card submission before confirmation", s == 409)
CH.mempool = []; CH.add([tM]); sync()
s, e, _ = call("GET", "/entry/" + tM["txid"])
check("mempool -> confirmed when mined", e["status"] == "CONFIRMED" and e["height"] == len(CH.blocks) - 1, e)

# reorg: replace the last 2 blocks with a branch that does NOT contain tM, then one that re-includes it
fork_at = len(CH.blocks) - 2
CH.blocks = CH.blocks[:fork_at]
CH.add([], salt="fork"); CH.add([], salt="fork"); CH.add([], salt="fork")
st = sync()
s, e, _ = call("GET", "/entry/" + tM["txid"])
check("reorg: entry whose block left the chain is REORGED", e["status"] == "REORGED" and st["reorged"] == 1, (e["status"], st))
s, lst, _ = call("GET", "/entries?limit=100")
check("reorg: REORGED hidden from default list", tM["txid"] not in {x["txid"] for x in lst["entries"]})
s, c, _ = call("GET", "/certificate/%s.pdf" % tM["txid"], raw=True)
check("reorg: no certificate for a REORGED entry", s == 409)
CH.add([tM], salt="fork2"); sync()
s, e, _ = call("GET", "/entry/" + tM["txid"])
check("reorg: re-mined in the new branch -> CONFIRMED again with new block",
      e["status"] == "CONFIRMED" and e["height"] == len(CH.blocks) - 1 and [x["event"] for x in e["events"]][-2:] == ["REORGED", "RECONFIRMED"], e["events"])

# ------------------------------------------------------------------ signatures and submissions
doc_desc = {"sha256": shaA, "size": len(docA), "name": "alpha.pdf", "role": "registered_document", "publish": True}
s, c = submit(EVE, tA["txid"], card(tA["txid"]))
check("auth: a key that did not sign the registry tx is refused", s == 403, c)
s, c = submit(BOB, tA["txid"], card(tA["txid"]), pub=BOB.pub)
check("auth: another user's valid key cannot write someone else's card", s == 403, c)
s, c = submit(ALICE, tA["txid"], card(tA["txid"]), tamper=True)
check("auth: payload changed after signing is refused", s == 403, c)
s, ch, _ = call("POST", "/challenge", {"purpose": "submit", "txid": tA["txid"]})
s, c = submit(ALICE, tA["txid"], card(tA["txid"], doc=doc_desc), doc_bytes=docA, nonce=ch["nonce"])
check("submit: signer + registered PDF accepted as PENDING", s == 200 and c["status"] == "PENDING", c)
SUB_A = c.get("id")
s, c = submit(ALICE, tA["txid"], card(tA["txid"], doc=doc_desc), doc_bytes=docA, nonce=ch["nonce"])
check("replay: the same nonce cannot be used twice", s == 403, c)
s, e, _ = call("GET", "/entry/" + tA["txid"])
check("moderation: pending card is NOT public", e["card"] is None and e["card_pending"] is True)
s, b, _ = call("GET", "/doc/%s.pdf" % shaA, raw=True)
check("moderation: pending PDF has no public link (404)", s == 404)
check("storage: pending PDF stored privately (0600)", oct(os.stat(os.path.join(TMP, "docs/pending", shaA + ".pdf")).st_mode)[-3:] == "600")

# uploads: consent, type, active content, mismatch, anchor
s, c = submit(BOB, tB["txid"], card(tB["txid"]), doc_bytes=pdf(b"x"))
check("upload: file without signed consent is refused", s == 400 and "declared" in c["error"], c)
bad = b"MZ\x90\x00 not a pdf"
s, c = submit(BOB, tB["txid"], card(tB["txid"], doc={"sha256": hashlib.sha256(bad).hexdigest(), "size": len(bad), "name": "x.pdf",
                                                    "role": "public_summary", "publish": True}), doc_bytes=bad)
check("upload: real type checked (EXE renamed .pdf refused)", s == 400 and "not a PDF" in c["error"], c)
js = pdf(b"/OpenAction << /S /JavaScript /JS (app.alert(1)) >>")
s, c = submit(BOB, tB["txid"], card(tB["txid"], doc={"sha256": hashlib.sha256(js).hexdigest(), "size": len(js), "name": "x.pdf",
                                                    "role": "public_summary", "publish": True}), doc_bytes=js)
check("upload: PDF with JavaScript refused", s == 400 and "active" in c["error"], c)
other = pdf(b"other")
s, c = submit(BOB, tB["txid"], card(tB["txid"], doc={"sha256": hashlib.sha256(other).hexdigest(), "size": len(other),
                                                    "name": "x.pdf", "role": "registered_document", "publish": True}), doc_bytes=other)
check("upload: 'registered document' whose hash != on-chain anchor refused", s == 400 and "anchor" in c["error"], c)
s, c = submit(BOB, tB["txid"], card(tB["txid"], doc={"sha256": "0" * 64, "size": len(other), "name": "x.pdf",
                                                    "role": "public_summary", "publish": True}), doc_bytes=other)
check("upload: bytes that differ from the signed hash refused", s == 400 and "does not match" in c["error"], c)
big = pdf(b"A" * (210 * 1024))
s, c = submit(BOB, tB["txid"], card(tB["txid"], doc={"sha256": hashlib.sha256(big).hexdigest(), "size": len(big), "name": "x.pdf",
                                                    "role": "public_summary", "publish": True}), doc_bytes=big)
check("upload: size limit enforced", s == 400 and "larger" in c["error"], c)
s, c = submit(BOB, tB["txid"], card(tB["txid"], full_sha256="9" * 64))
check("card: declared full SHA-256 must start with the anchor", s == 400 and "anchor" in c["error"], c)
s, c = submit(BOB, tB["txid"], card(tB["txid"], title='<img src=x onerror=alert(1)><script>alert(2)</script>', document=None))
check("card: HTML/script markup refused at the API (400)", s == 400 and "markup" in c.get("error", ""), c)
xss = 'x < a & b > "c" \'d\' </p'          # special characters that are NOT markup: accepted, returned as inert data
s, c = submit(BOB, tB["txid"], card(tB["txid"], title=xss, short_description=xss, document=None))
check("card: special characters accepted only as inert data", s == 200, c)
SUB_XSS = c.get("id")
s, c = submit(BOB, tB["txid"], card(tB["txid"], category="weapons"))
check("card: unknown category refused", s == 400)
for i in range(3):
    submit(BOB, tB["txid"], card(tB["txid"], title="spam %d" % i))
s, c = submit(BOB, tB["txid"], card(tB["txid"], title="one too many"))
check("abuse: per-address pending limit (429)", s == 429, c)

# ------------------------------------------------------------------ moderation
s, c, _ = call("GET", "/admin/queue")
check("admin: no session -> 401", s == 401)
s, c = login(MOD)
check("admin: non-moderator address cannot log in", s == 403)
import regadmin  # noqa: E402
regadmin.main(["add-moderator", MOD.addr, "admin"])
s, c = login(EVE)
check("admin: other key cannot log in as a moderator", s == 403)
s, c, _ = call("POST", "/challenge", {"purpose": "login", "address": MOD.addr})
s, c2, _ = call("POST", "/admin/login", {"address": MOD.addr, "nonce": c["nonce"], "pubkey": EVE.pub, "signature": EVE.sign(c["message"])})
check("admin: moderator address with a foreign key refused", s == 403)
s, sess = login(MOD)
TOK = sess.get("token")
check("admin: moderator logs in with a signed challenge", s == 200 and TOK)
s, q, _ = call("GET", "/admin/queue", token=TOK)
check("admin: queue lists pending submissions", s == 200 and any(x["id"] == SUB_A for x in q["submissions"]))
s, b, h = call("GET", "/admin/doc/%s.pdf" % SUB_A, token=TOK, raw=True)
check("admin: pending PDF reviewable by moderator only (sandboxed attachment)",
      s == 200 and b == docA and "sandbox" in h.get("Content-Security-Policy", "") and "attachment" in h.get("Content-Disposition", ""))
s, c, _ = call("POST", "/admin/decide", {"id": SUB_A, "action": "approve", "note": "ok"}, token=TOK)
check("admin: approve", s == 200, c)
s, e, _ = call("GET", "/entry/" + tA["txid"])
check("public card visible after approval, with provenance", e["card"] and e["card"]["title"] == "Alpha project"
      and "not stored on the blockchain" in e["card"]["provenance"], e.get("card"))
check("full SHA-256 verified from the supplied registered document", e["card"]["full_sha256"] == shaA and e["card"]["full_sha256_verified"])
s, b, h = call("GET", "/doc/%s.pdf" % shaA, raw=True)
check("approved PDF public, sandboxed, nosniff", s == 200 and b == docA and "sandbox" in h.get("Content-Security-Policy", "")
      and h.get("X-Content-Type-Options") == "nosniff")
pub_path = os.path.join(TMP, "docs/public", shaA + ".pdf")
open(pub_path, "wb").write(pdf(b"silently replaced"))
s, b, _ = call("GET", "/doc/%s.pdf" % shaA, raw=True)
check("integrity: silently replaced file is not served", s == 500)
open(pub_path, "wb").write(docA)
s, c, _ = call("POST", "/admin/decide", {"id": SUB_A, "action": "reject"}, token=TOK)
check("admin: decided submission cannot be decided again", s == 409)
s, c, _ = call("POST", "/admin/decide", {"id": SUB_XSS, "action": "approve"}, token=TOK)
s, e, h = call("GET", "/entry/" + tB["txid"])
check("XSS: stored as JSON data, served as application/json", e["card"]["title"] == xss and h["Content-Type"].startswith("application/json"))
# a new version supersedes the old one
s, c = submit(ALICE, tA["txid"], card(tA["txid"], title="Alpha project v2"))
SUB_A2 = c.get("id")
call("POST", "/admin/decide", {"id": SUB_A2, "action": "approve"}, token=TOK)
s, e, _ = call("GET", "/entry/" + tA["txid"])
check("versions: new approved card supersedes the previous one (history kept)", e["card"]["title"] == "Alpha project v2"
      and [v["status"] for v in e["versions"]] == ["SUPERSEDED", "APPROVED"], e["versions"])
s, c, _ = call("POST", "/admin/withdraw", {"id": SUB_A2}, token=TOK)
check("withdraw requires a reason", s == 400)
s, c, _ = call("POST", "/admin/withdraw", {"id": SUB_A2, "reason": "privacy request"}, token=TOK)
s, e, _ = call("GET", "/entry/" + tA["txid"])
check("withdraw: hosted card removed, on-chain entry untouched", s == 200 and e["card"] is None and e["status"] == "CONFIRMED", e["status"])
s, c, _ = call("POST", "/admin/decide", {"id": "s20990101-000000000000", "action": "approve"}, token=TOK)
check("admin: unknown submission 404", s == 404)

# ------------------------------------------------------------------ certificate, search, CORS
s, b, h = call("GET", "/certificate/%s.pdf" % tO["txid"], raw=True)
check("certificate: PDF for a confirmed entry", s == 200 and b.startswith(b"%PDF") and "attachment" in h["Content-Disposition"])
s, b2, h = call("GET", "/certificate/%s.pdf" % tB["txid"], raw=True)
check("certificate: with an approved card", s == 200 and b2.startswith(b"%PDF"))
s, r, _ = call("GET", "/entries?q=pending-one")
check("search: by record name", r["total"] == 1)
s, r, _ = call("GET", "/entries?q=" + tB["txid"][:20])
check("search: by txid prefix", r["total"] == 1)
s, r, _ = call("GET", "/entries?q=" + ALICE.addr)
check("search: by signer address", r["total"] == 1)
s, r, _ = call("GET", "/entries?class=official")
check("filter: official", r["total"] == 1 and r["entries"][0]["txid"] == tO["txid"])
s, r, _ = call("GET", "/entries?category=research")
check("filter: category (approved cards only)", r["total"] == 1, r["total"])
s, r, _ = call("GET", "/entries?limit=2&page=2")
check("pagination", r["page"] == 2 and len(r["entries"]) == 2 and r["total"] == 4, (r["total"], len(r["entries"])))
s, r, h = call("GET", "/stats", origin="https://wallet.sostcore.com")
check("CORS: wallet origin allowed", h.get("Access-Control-Allow-Origin") == "https://wallet.sostcore.com")
s, r, h = call("GET", "/stats", origin="https://evil.example")
check("CORS: other origins not allowed", "Access-Control-Allow-Origin" not in h)
check("stats: counts", r["confirmed"] == 4 and r["official"] == 1 and r["community"] == 3, r)

# ------------------------------------------------------------------ durability
meta = R.connect("meta")
try:
    meta.execute("DELETE FROM audit"); ok = False
except Exception:
    ok = True
check("audit log is append-only (DELETE refused)", ok)
n_audit = meta.execute("SELECT COUNT(*) c FROM audit").fetchone()["c"]
meta.close()
bk = R.backup("meta")
check("backup: consistent copy written", os.path.exists(bk) and os.path.getsize(bk) > 0)
API.shutdown(); API.server_close()
API = ThreadingHTTPServer(("127.0.0.1", 18611), api.Handler); serve(API)
s, e, _ = call("GET", "/entry/" + tB["txid"])
check("restart: data intact after API restart", s == 200 and e["card"]["title"] == xss)
before = {x["txid"]: (x["height"], x["status"]) for x in call("GET", "/entries?status=all&limit=100")[1]["entries"]}
indexer.cmd_rebuild()
after = {x["txid"]: (x["height"], x["status"]) for x in call("GET", "/entries?status=all&limit=100")[1]["entries"]}
check("rebuild: fresh index from chain equals current confirmed set",
      {k: v for k, v in before.items() if v[1] == "CONFIRMED"} == after, (before, after))
meta = R.connect("meta")
check("rebuild: off-chain archive untouched", meta.execute("SELECT COUNT(*) c FROM audit").fetchone()["c"] >= n_audit)
print("\nRESULT: %d PASS, %d FAIL" % (PASS, FAIL))
shutil.rmtree(TMP, ignore_errors=True)
sys.exit(1 if FAIL else 0)
