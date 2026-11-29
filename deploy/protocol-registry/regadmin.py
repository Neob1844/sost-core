#!/usr/bin/env python3
"""Protocol Registry 2.0 — operator CLI (run as the service user on the VPS).

  regadmin.py add-moderator <sost1…> [moderator|admin]   add or re-activate a moderator (audited)
  regadmin.py remove-moderator <sost1…>                  deactivate (history kept)
  regadmin.py moderators                                 list
  regadmin.py backup                                     consistent backup of meta.db and index.db now
  regadmin.py audit [N]                                  last N audit rows
  regadmin.py curate <card.json> [document-file]         operator-curated public card for an OFFICIAL entry (audited);
                                                         if a document file is given its SHA-256 is verified against the anchor
"""
import hashlib
import json
import sys

import reglib as R


def main(a):
    R.ensure_dirs()
    meta = R.connect("meta")
    cmd = a[0] if a else "moderators"
    if cmd == "add-moderator":
        addr, role = a[1], (a[2] if len(a) > 2 else "moderator")
        if not R.ADDR_RE.match(addr) or role not in ("moderator", "admin"):
            sys.exit("usage: add-moderator sost1<40 hex> [moderator|admin]")
        meta.execute("BEGIN IMMEDIATE")
        meta.execute("INSERT INTO moderators(address,role,added_at,added_by,active) VALUES(?,?,?,?,1) "
                     "ON CONFLICT(address) DO UPDATE SET role=excluded.role, active=1", (addr, role, R.now(), "cli"))
        R.audit(meta, "cli", "ADD_MODERATOR", addr, {"role": role})
        meta.execute("COMMIT")
    elif cmd == "remove-moderator":
        meta.execute("BEGIN IMMEDIATE")
        meta.execute("UPDATE moderators SET active=0 WHERE address=?", (a[1],))
        meta.execute("DELETE FROM sessions WHERE address=?", (a[1],))
        R.audit(meta, "cli", "REMOVE_MODERATOR", a[1])
        meta.execute("COMMIT")
    elif cmd == "curate":
        card = json.load(open(a[1]))
        idx = R.connect("index")
        e = idx.execute("SELECT * FROM entries WHERE txid=? AND status='CONFIRMED'", (card.get("txid"),)).fetchone()
        if not e:
            sys.exit("txid not indexed as a confirmed registry entry")
        if e["signer"] not in R.OFFICIAL_SIGNERS:
            sys.exit("curated cards are only for OFFICIAL entries; community cards must be signed by their own address")
        p = R.validate_payload(card)
        full, ok = p["full_sha256"], 0
        if len(a) > 2:
            h = hashlib.sha256(open(a[2], "rb").read()).hexdigest()
            if not h.startswith(e["anchor"]):
                sys.exit("document hash %s does not match the anchor %s" % (h, e["anchor"]))
            full, ok = h, 1
        elif full and not full.startswith(e["anchor"]):
            sys.exit("full_sha256 does not start with the anchor")
        sid = "s" + __import__("time").strftime("%Y%m%d", __import__("time").gmtime()) + "-" + R.new_token()[:12]
        ps = json.dumps(p, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
        meta.execute("BEGIN IMMEDIATE")
        for old in meta.execute("SELECT id FROM submissions WHERE txid=? AND status='APPROVED'", (e["txid"],)).fetchall():
            meta.execute("UPDATE submissions SET status='SUPERSEDED' WHERE id=?", (old["id"],))
        meta.execute("""INSERT INTO submissions(id,txid,signer,pubkey,created,status,payload,message,signature,full_sha256,
                        full_sha256_verified,decided_by,decided_at,decision_note) VALUES(?,?,?,'',?,'APPROVED',?,'curated','',?,?,'cli',?,?)""",
                     (sid, e["txid"], e["signer"], R.now(), ps, full, ok, R.now(), "operator-curated card"))
        R.audit(meta, "cli", "CURATE", sid, {"txid": e["txid"], "full_sha256": full, "verified": bool(ok)})
        meta.execute("COMMIT")
        print("curated", sid)
        return
    elif cmd == "backup":
        print(R.backup("meta")); print(R.backup("index", keep=3)); return
    elif cmd == "audit":
        for r in meta.execute("SELECT * FROM audit ORDER BY id DESC LIMIT ?", (int(a[1]) if len(a) > 1 else 30,)):
            print(dict(r))
        return
    for r in meta.execute("SELECT * FROM moderators ORDER BY added_at"):
        print(dict(r))


if __name__ == "__main__":
    main(sys.argv[1:])
