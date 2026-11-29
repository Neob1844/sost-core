"""Protocol Registry 2.0: public, verifiable export of the whole registry.

The manifest lists every confirmed on-chain registry entry and, separately, every published off-chain card with the
exact signed bytes (payload string, signed message, DER signature, public key). Anyone can check it without trusting
this server:
  * the on-chain part against any SOST node (gettransaction: capsule text, signer, block hash), and
  * each signed card against its own signature (pubkey -> address = the registry transaction's signer),
  * each published PDF against its SHA-256 (it is served at /registry-api/doc/<sha256>.pdf).
tools/registry_verify.py does all three and can build an independent mirror.
"""
import hashlib
import json
import os
import time

import reglib as R

FORMAT = "sost-protocol-registry-manifest/1"


def build(idx, meta):
    tip = idx.execute("SELECT v FROM kv WHERE k='chain_tip'").fetchone()
    entries = []
    for e in idx.execute("SELECT * FROM entries WHERE status='CONFIRMED' ORDER BY height, position"):
        a = e["anchor"]
        entries.append({"txid": e["txid"], "height": e["height"], "block_hash": e["block_hash"], "time": e["time"],
                        "position": e["position"], "signer": e["signer"], "capsule": e["capsule_text"],
                        "record": e["record"], "anchor_hex": a, "anchor_bits": R.anchor_bits(a),
                        "capsule_version": R.capsule_version(e["capsule_text"]) or (2 if len(a) == 64 else 1),
                        "class": "official" if e["signer"] in R.OFFICIAL_SIGNERS else "community"})
    cards, withdrawn = [], []
    for s in meta.execute("SELECT * FROM submissions WHERE status IN ('APPROVED','WITHDRAWN') ORDER BY created"):
        if s["status"] == "WITHDRAWN":
            withdrawn.append({"submission": s["id"], "txid": s["txid"], "withdrawn_at": s["decided_at"]})
            continue
        c = {"submission": s["id"], "txid": s["txid"], "signer": s["signer"], "signed_at": s["created"],
             "published_at": s["decided_at"],
             "published_by": "automatic" if s["decided_by"] == "auto" else ("operator-curated" if not s["pubkey"] else "moderator"),
             "payload": s["payload"], "message": s["message"], "signature": s["signature"], "pubkey": s["pubkey"],
             "document": None}
        if s["doc_sha256"] and s["doc_publish"]:
            c["document"] = {"sha256": s["doc_sha256"], "size": s["doc_size"], "name": s["doc_name"], "role": s["doc_role"],
                             "url": "/registry-api/doc/%s.pdf" % s["doc_sha256"]}
        cards.append(c)
    return {"format": FORMAT, "generated_at": R.now(), "network": "SOST mainnet",
            "chain_tip": int(tip["v"]) if tip else None,
            "indexed_height": idx.execute("SELECT MAX(height) h FROM blocks").fetchone()["h"],
            "counts": {"entries": len(entries), "cards": len(cards), "withdrawn": len(withdrawn),
                       "documents": sum(1 for c in cards if c["document"])},
            "notes": ["entries[] is the ON-CHAIN layer: rebuildable from any SOST node; capsule v2 anchors the full "
                      "256-bit SHA-256 (base64url), v1 only its first 64 bits (16 hex).",
                      "cards[] is OFF-CHAIN: each card is valid only if `signature` verifies over `message` with `pubkey`, "
                      "hash160(pubkey) is the entry's signer and `message` contains the SHA-256 of `payload`. "
                      "Operator-curated cards have no signature and say so.",
                      "A card never proves authorship, ownership or intellectual property; the chain proves existence "
                      "of the hash at the block time."],
            "entries": entries, "cards": cards, "withdrawn": withdrawn}


def dumps(m):
    return json.dumps(m, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")


def write_snapshot(keep=30):
    """Daily snapshot into export/ (served by the API) plus its SHA-256; keeps the newest `keep`."""
    idx, meta = R.connect("index"), R.connect("meta")
    try:
        body = dumps(build(idx, meta))
    finally:
        idx.close(); meta.close()
    d = R.paths()["export"]
    name = "manifest-%s.json" % time.strftime("%Y%m%d", time.gmtime())
    p = os.path.join(d, name)
    with open(p + ".tmp", "wb") as f:
        f.write(body)
    os.replace(p + ".tmp", p)
    with open(p + ".sha256", "w") as f:
        f.write("%s  %s\n" % (hashlib.sha256(body).hexdigest(), name))
    olds = sorted(x for x in os.listdir(d) if x.startswith("manifest-") and x.endswith(".json"))
    for x in olds[:-keep]:
        for suf in ("", ".sha256"):
            if os.path.exists(os.path.join(d, x + suf)):
                os.remove(os.path.join(d, x + suf))
    return p
