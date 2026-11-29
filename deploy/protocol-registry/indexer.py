#!/usr/bin/env python3
"""Protocol Registry 2.0 — on-chain indexer (read-only).

  python3 indexer.py loop        # service mode: sync, follow the tip every 20 s, track mempool, daily backup
  python3 indexer.py once        # one sync pass and exit
  python3 indexer.py rebuild     # build a fresh index.db from the chain, then swap it in atomically

Reorgs: every pass re-checks the stored block hashes backwards from the indexed tip; blocks that are no longer on
the active chain are rolled back and their registry entries marked REORGED (history kept in `events`), then the
new branch is indexed. Entries reappearing in the new branch become CONFIRMED again with their new block.
Only read-only RPC methods are used (reglib.RPC enforces the allow-list).
"""
import json
import os
import signal
import sys
import time

import reglib as R

STOP = False


def _stop(*_):
    global STOP
    STOP = True


def kv_get(db, k, d=None):
    r = db.execute("SELECT v FROM kv WHERE k=?", (k,)).fetchone()
    return r["v"] if r else d


def kv_set(db, k, v):
    db.execute("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v", (k, str(v)))


def indexed_tip(db):
    r = db.execute("SELECT MAX(height) h FROM blocks").fetchone()
    return r["h"] if r and r["h"] is not None else None


def rollback_to(db, h, rpc_hash_at):
    """Walk back while our stored hash differs from the chain; return the last common height."""
    while h is not None and h >= R.CFG["start_height"]:
        row = db.execute("SELECT hash FROM blocks WHERE height=?", (h,)).fetchone()
        if row is None:
            h -= 1
            continue
        if row["hash"] == rpc_hash_at(h):
            return h
        h -= 1
    return R.CFG["start_height"] - 1


def apply_reorg(db, common):
    ts = R.now()
    gone = db.execute("SELECT txid,height,block_hash FROM entries WHERE status='CONFIRMED' AND height>?",
                      (common,)).fetchall()
    db.execute("BEGIN IMMEDIATE")
    for e in gone:
        db.execute("UPDATE entries SET status='REORGED', updated=? WHERE txid=?", (ts, e["txid"]))
        db.execute("INSERT INTO events(ts,txid,event,height,block_hash) VALUES(?,?,?,?,?)",
                   (ts, e["txid"], "REORGED", e["height"], e["block_hash"]))
    db.execute("DELETE FROM blocks WHERE height>?", (common,))
    db.execute("COMMIT")
    return len(gone)


def index_block(db, rpc, height):
    bhash = rpc.call("getblockhash", [str(height)])
    blk = rpc.call("getblock", [bhash])
    txids = (blk.get("txids") or [])[1:]           # skip the coinbase
    found = []
    for pos, tid in enumerate(txids, start=1):
        tx = rpc.call("gettransaction", [tid])
        if not tx:
            continue
        reg = R.parse_registry(R.capsule_text_of(tx))
        if reg:
            found.append((tid, pos, R.signer_of(tx), reg, R.capsule_text_of(tx)))
    ts = R.now()
    db.execute("BEGIN IMMEDIATE")
    db.execute("INSERT OR REPLACE INTO blocks(height,hash,time) VALUES(?,?,?)", (height, bhash, blk.get("time")))
    for tid, pos, signer, reg, text in found:
        old = db.execute("SELECT status FROM entries WHERE txid=?", (tid,)).fetchone()
        db.execute("""INSERT INTO entries(txid,height,block_hash,time,position,signer,record,anchor,capsule_text,status,
                      first_seen,updated) VALUES(?,?,?,?,?,?,?,?,?,'CONFIRMED',?,?)
                      ON CONFLICT(txid) DO UPDATE SET height=excluded.height, block_hash=excluded.block_hash,
                      time=excluded.time, position=excluded.position, status='CONFIRMED', updated=excluded.updated""",
                   (tid, height, bhash, blk.get("time"), pos, signer, reg["record"], reg["anchor"], text, ts, ts))
        db.execute("INSERT INTO events(ts,txid,event,height,block_hash) VALUES(?,?,?,?,?)",
                   (ts, tid, "RECONFIRMED" if old else "CONFIRMED", height, bhash))
        db.execute("DELETE FROM mempool WHERE txid=?", (tid,))
    db.execute("COMMIT")
    return len(found)


def sync(db, rpc, max_blocks=None, log=print):
    tip = int(rpc.call("getblockcount"))
    cur = indexed_tip(db)
    reorged = 0
    if cur is not None:
        common = rollback_to(db, min(cur, tip), lambda h: rpc.call("getblockhash", [str(h)]))
        if common < cur:
            reorged = apply_reorg(db, common)
            log("reorg: rolled back to #%d, %d registry entr%s marked REORGED" % (common, reorged, "y" if reorged == 1 else "ies"))
        cur = common
    nxt = (cur + 1) if cur is not None else R.CFG["start_height"]
    done = found = 0
    db.execute("BEGIN IMMEDIATE"); kv_set(db, "chain_tip", tip); db.execute("COMMIT")   # visible progress during long syncs
    while nxt <= tip and not STOP:
        found += index_block(db, rpc, nxt)
        nxt += 1
        done += 1
        if done % 500 == 0:
            log("indexed to #%d / #%d (%d registry entries found this pass)" % (nxt - 1, tip, found))
        if max_blocks and done >= max_blocks:
            break
    db.execute("BEGIN IMMEDIATE"); kv_set(db, "chain_tip", tip); kv_set(db, "last_sync", R.now()); db.execute("COMMIT")
    return {"tip": tip, "indexed": nxt - 1, "blocks": done, "found": found, "reorged": reorged}


def sync_mempool(db, rpc):
    try:
        ids = rpc.call("getrawmempool") or []
    except Exception:
        return
    ids = ids[:200]
    ts = R.now()
    seen = []
    for tid in ids:
        if db.execute("SELECT 1 FROM entries WHERE txid=? AND status='CONFIRMED'", (tid,)).fetchone():
            continue
        row = db.execute("SELECT txid FROM mempool WHERE txid=?", (tid,)).fetchone()
        if row:
            seen.append(tid)
            continue
        try:
            tx = rpc.call("gettransaction", [tid])
        except Exception:
            continue
        reg = R.parse_registry(R.capsule_text_of(tx or {}))
        if reg:
            db.execute("INSERT OR REPLACE INTO mempool(txid,signer,record,anchor,capsule_text,first_seen,last_seen) "
                       "VALUES(?,?,?,?,?,?,?)", (tid, R.signer_of(tx), reg["record"], reg["anchor"],
                                                 R.capsule_text_of(tx), ts, ts))
            seen.append(tid)
    db.execute("BEGIN IMMEDIATE")
    for tid in seen:
        db.execute("UPDATE mempool SET last_seen=? WHERE txid=?", (ts, tid))
    db.execute("DELETE FROM mempool WHERE last_seen<?", (ts,))     # left the mempool (mined or dropped)
    db.execute("COMMIT")


def write_state(st):
    p = R.paths()["state"]
    tmp = p + ".tmp"
    with open(tmp, "w") as f:
        json.dump(st, f)
    os.replace(tmp, p)


def ensure_index_healthy(log=print):
    """index.db is derived data: if it is unreadable or corrupt, set it aside and rebuild it from the chain."""
    p = R.paths()["index"]
    if not os.path.exists(p):
        return "missing: rebuilding from the chain"
    try:
        db = R.connect("index")
        chk = db.execute("PRAGMA quick_check").fetchone()[0]
        db.close()
    except Exception as e:
        chk = "error: %s" % e
    if chk == "ok":
        return "ok"
    bad = "%s.corrupt-%d" % (p, R.now())
    for suf in ("", "-wal", "-shm"):
        if os.path.exists(p + suf):
            os.replace(p + suf, bad + suf)
    log("index.db failed its integrity check (%s): moved to %s, rebuilding from the chain" % (chk, bad))
    return "rebuilt"


def cmd_loop():
    signal.signal(signal.SIGTERM, _stop)
    signal.signal(signal.SIGINT, _stop)
    R.ensure_dirs()
    ensure_index_healthy(lambda m: print(m, file=sys.stderr, flush=True))
    db = R.connect("index")
    R.connect("meta").close()
    rpc = R.RPC()
    last_backup = 0
    while not STOP:
        try:
            st = sync(db, rpc)
            sync_mempool(db, rpc)
            st["ok"] = True
        except Exception as e:                      # keep running: the node may restart or be busy
            st = {"ok": False, "error": str(e)[:300]}
            print("sync error:", e, file=sys.stderr, flush=True)
        st["ts"] = R.now()
        write_state(st)
        if R.now() - last_backup > 86400:
            try:
                R.backup("meta"); R.backup("index", keep=3); last_backup = R.now()
                import export
                export.write_snapshot()
            except Exception as e:
                print("backup error:", e, file=sys.stderr, flush=True)
        for _ in range(20):
            if STOP:
                break
            time.sleep(1)


def cmd_rebuild():
    """Fresh index from the chain into index.db.rebuild, then atomic swap. meta.db is never touched."""
    p = R.paths()
    tmp = p["index"] + ".rebuild"
    for suf in ("", "-wal", "-shm"):
        if os.path.exists(tmp + suf):
            os.remove(tmp + suf)
    real = p["index"]
    p_index_backup = R.paths
    try:
        R.paths = lambda: dict(p_index_backup(), index=tmp)
        db = R.connect("index")
        st = sync(db, R.RPC())
        db.execute("PRAGMA wal_checkpoint(TRUNCATE)")
        db.close()
    finally:
        R.paths = p_index_backup
    os.replace(tmp, real)
    for suf in ("-wal", "-shm"):
        if os.path.exists(real + suf):
            os.remove(real + suf)
    print("rebuild done:", st)


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "once"
    if cmd == "loop":
        cmd_loop()
    elif cmd == "rebuild":
        cmd_rebuild()
    else:
        R.ensure_dirs()
        print(sync(R.connect("index"), R.RPC()))
