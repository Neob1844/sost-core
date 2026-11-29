#!/usr/bin/env python3
"""Protocol Registry 2.0: quarantine scan worker (autonomous mode).

Every PDF accepted by the API waits in docs/quarantine/ with status SCANNING. This worker, a separate process with its
own memory limit, publishes it only if all of these hold:
  1. the file still has the SHA-256 the signer signed (integrity),
  2. it passes the byte and structural PDF validation again (defence in depth: the validator may have been updated),
  3. ClamAV reports it clean.
A detection moves the submission to QUARANTINED (the file stays isolated, never served, removed after 30 days). A scan
error is retried; after 3 failed attempts the file is quarantined. With no antivirus available, nothing is published
(fail closed) while REG_REQUIRE_AV=1.

To protect the SOST node on the same server, a scan starts only when MemAvailable is above REG_AV_MIN_FREE_MB, and
clamscan runs niced inside this service's cgroup (MemoryMax), so a memory spike can only kill the scanner.
"""
import json
import os
import re
import signal
import subprocess
import sys
import time

import reglib as R

STOP = False
RETRIES = 3
QUARANTINE_KEEP_DAYS = 30


def _stop(*_):
    global STOP
    STOP = True


def mem_available_mb():
    try:
        for ln in open("/proc/meminfo"):
            if ln.startswith("MemAvailable:"):
                return int(ln.split()[1]) // 1024
    except Exception:
        pass
    return 0


def av_version():
    try:
        out = subprocess.run([R.CFG["clamscan"], "--version"], capture_output=True, text=True, timeout=60).stdout.strip()
        return out or None
    except Exception:
        return None


def write_state(st):
    p = os.path.join(R.CFG["data_dir"], "scan-state.json")
    with open(p + ".tmp", "w") as f:
        json.dump(st, f)
    os.replace(p + ".tmp", p)


def clamscan(files):
    """{path: ('OK'|'FOUND'|'ERROR', detail)} for a batch (one signature-database load per batch)."""
    cmd = [R.CFG["clamscan"], "--no-summary", "--stdout", "--max-filesize=64M",
           "--max-scansize=256M", "--alert-encrypted=yes", "--alert-broken=no", "--"] + files
    try:
        p = subprocess.run(cmd, capture_output=True, text=True, timeout=900, preexec_fn=lambda: os.nice(10))
    except subprocess.TimeoutExpired:
        return {f: ("ERROR", "scan timeout") for f in files}
    except Exception as ex:
        return {f: ("ERROR", "scanner not runnable: %s" % type(ex).__name__) for f in files}
    res = {}
    for ln in p.stdout.splitlines():
        m = re.match(r"^(.*): (.+?) FOUND$", ln)
        if m:
            res[m.group(1)] = ("FOUND", m.group(2)[:120]); continue
        m = re.match(r"^(.*): OK$", ln)
        if m:
            res[m.group(1)] = ("OK", "clean")
    for f in files:
        if f not in res:
            res[f] = ("ERROR", "no verdict (exit %d)" % p.returncode)
    return res


def set_state(meta, sid, status, why, actor="auto-scan"):
    meta.execute("UPDATE submissions SET status=?,scan_result=?,scanned_at=?,decided_by=?,decided_at=? WHERE id=?",
                 (status, why, R.now(), actor, R.now(), sid))
    R.audit(meta, actor, status, sid, {"reason": why})


def attempts(meta, sid):
    return meta.execute("SELECT COUNT(*) c FROM audit WHERE target=? AND action='SCAN_ERROR'", (sid,)).fetchone()["c"]


def cleanup_quarantine(meta):
    cut = R.now() - QUARANTINE_KEEP_DAYS * 86400
    for s in meta.execute("SELECT doc_sha256 FROM submissions WHERE status='QUARANTINED' AND scanned_at<?", (cut,)).fetchall():
        if s["doc_sha256"] and not meta.execute("SELECT 1 FROM submissions WHERE doc_sha256=? AND status='SCANNING'",
                                                (s["doc_sha256"],)).fetchone():
            p = os.path.join(R.paths()["quarantine"], s["doc_sha256"] + ".pdf")
            if os.path.exists(p):
                os.remove(p)


def once(state):
    meta = R.connect("meta")
    try:
        rows = meta.execute("SELECT id,doc_sha256,doc_size FROM submissions WHERE status='SCANNING' ORDER BY created LIMIT 20").fetchall()
        state.update(queue=len(rows), ts=R.now())
        if not rows:
            cleanup_quarantine(meta)
            return 0
        qd = R.paths()["quarantine"]
        ready, files = [], []
        for s in rows:
            p = os.path.join(qd, (s["doc_sha256"] or "") + ".pdf")
            meta.execute("BEGIN IMMEDIATE")
            try:
                if not s["doc_sha256"] or not os.path.exists(p):
                    set_state(meta, s["id"], "REJECTED", "document file missing from quarantine")
                else:
                    data = open(p, "rb").read()
                    if R.sha256_hex(data) != s["doc_sha256"] or len(data) != s["doc_size"]:
                        set_state(meta, s["id"], "QUARANTINED", "integrity check failed (file changed in quarantine)")
                    else:
                        why = R.check_pdf(data)
                        if why:
                            set_state(meta, s["id"], "REJECTED", why)
                        else:
                            ready.append(s); files.append(p)
                meta.execute("COMMIT")
            except Exception:
                meta.execute("ROLLBACK")
                raise
        if not ready:
            return 0
        ver = av_version()
        state["antivirus"] = ver
        if not ver:
            state["status"] = "antivirus unavailable: documents stay in quarantine" if R.CFG["require_av"] else "antivirus unavailable"
            if R.CFG["require_av"]:
                return 0
            verdicts = {f: ("OK", "published without antivirus (REG_REQUIRE_AV=0)") for f in files}
        else:
            free = mem_available_mb()
            if free < R.CFG["av_min_free_mb"]:
                state["status"] = "waiting for free memory (%d MB < %d MB) to protect the node" % (free, R.CFG["av_min_free_mb"])
                return 0
            state["status"] = "scanning %d file(s)" % len(files)
            write_state(state)
            verdicts = clamscan(sorted(set(files)))
        done = 0
        for s, f in zip(ready, files):
            v, why = verdicts.get(f, ("ERROR", "no verdict"))
            meta.execute("BEGIN IMMEDIATE")
            try:
                cur = meta.execute("SELECT status FROM submissions WHERE id=?", (s["id"],)).fetchone()
                if cur["status"] != "SCANNING":                 # withdrawn meanwhile
                    meta.execute("COMMIT"); continue
                if v == "OK":
                    meta.execute("UPDATE submissions SET scan_result=?,scanned_at=? WHERE id=?",
                                 ("clean: " + (ver or "no antivirus").split("/")[0], R.now(), s["id"]))
                    R.publish_submission(meta, s["id"], "auto")
                    done += 1
                elif v == "FOUND":
                    set_state(meta, s["id"], "QUARANTINED", "antivirus detection: " + why)
                else:
                    R.audit(meta, "auto-scan", "SCAN_ERROR", s["id"], {"reason": why})
                    if attempts(meta, s["id"]) >= RETRIES:
                        set_state(meta, s["id"], "QUARANTINED", "could not be scanned after %d attempts (%s)" % (RETRIES, why))
                meta.execute("COMMIT")
            except Exception:
                meta.execute("ROLLBACK")
                raise
        state.update(status="idle", last_scan=R.now(), last_batch=len(files),
                     published_total=state.get("published_total", 0) + done)
        return done
    finally:
        meta.close()


def main():
    signal.signal(signal.SIGTERM, _stop)
    signal.signal(signal.SIGINT, _stop)
    R.ensure_dirs()
    state = {"status": "starting", "antivirus": av_version(), "require_av": R.CFG["require_av"]}
    loop = len(sys.argv) > 1 and sys.argv[1] == "loop"
    while True:
        try:
            once(state)
        except Exception as e:
            state["status"] = "error: %s" % str(e)[:200]
            print("scan error:", e, file=sys.stderr, flush=True)
        state["ts"] = R.now()
        write_state(state)
        if not loop or STOP:
            break
        for _ in range(15):
            if STOP:
                break
            time.sleep(1)


if __name__ == "__main__":
    main()
