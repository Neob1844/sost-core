#!/usr/bin/env python3
"""AEGIS second independent observer (09-12-2026). Runs OUTSIDE the lab machine (GitHub Actions, scheduled), read-only, no keys,
no secrets: only the public RPC and the public website. A failing run is the alarm (GitHub notifies the repository owner).
It checks facts that an agent on the lab machine could not hide: the network identity, that the chain moves, that history does
not change under fixed anchors, and that the public security endpoints are served.
State between runs (last height) is a small JSON file restored by the workflow cache; missing state is not an error."""
import json, os, sys, time, urllib.request

RPC = os.environ.get('SOST_RPC', 'https://sostcore.com/rpc'); SITE = os.environ.get('SOST_SITE', 'https://sostcore.com')
GENESIS = '6517916b98ab9f807272bf94f89297011dd5512ecea477bd9d692fbafe699f37'
ANCHORS = {10000: 'a6f59f1f2f0e6b0317d03a6c9c901764ec9fc5d1574ff29f18179682d4b8506f',
           35000: 'd5e3dd749747f621c211207b8eb6f966b0d20984d3703be60801673cee41a847'}
MAX_TIP_AGE_H = float(os.environ.get('MAX_TIP_AGE_H', '12')); STATE = os.environ.get('STATE', 'observer_state.json')
fails, notes = [], []

def rpc(m, p=()):
    req = urllib.request.Request(RPC, json.dumps({'method': m, 'params': list(p), 'id': 1}).encode(), {'content-type': 'application/json'})
    with urllib.request.urlopen(req, timeout=30) as r: d = json.load(r)
    if d.get('error'): raise RuntimeError(f'{m}: {d["error"]}')
    return d['result']

def get(path):
    with urllib.request.urlopen(urllib.request.Request(SITE + path, headers={'User-Agent': 'sost-aegis-observer'}), timeout=30) as r:
        return r.status, r.read().decode(errors='replace')

def check(cond, ok_msg, bad_msg):
    (notes if cond else fails).append(ok_msg if cond else bad_msg)

try:
    info = rpc('getinfo')
    check(info.get('genesis_hash') == GENESIS and info.get('profile') == 'mainnet', 'network identity: mainnet, expected genesis',
          f'network identity changed: genesis={info.get("genesis_hash")} profile={info.get("profile")}')
    h = int(info['blocks']); tip = rpc('getblock', [rpc('getblockhash', [h])])
    age_h = (time.time() - int(tip['time'])) / 3600
    check(age_h <= MAX_TIP_AGE_H, f'tip #{h} is {age_h:.1f} h old', f'chain stalled: tip #{h} is {age_h:.1f} h old (> {MAX_TIP_AGE_H} h)')
    for ah, want in ANCHORS.items():
        if h >= ah:
            got = rpc('getblockhash', [ah]); check(got == want, f'anchor #{ah} unchanged', f'HISTORY CHANGED at anchor #{ah}: {got} != {want}')
    try: last = json.load(open(STATE)).get('height')
    except Exception: last = None
    if last is not None:
        check(h >= last - 6, f'height {last} -> {h}', f'height went back {last} -> {h} (more than a normal reorg)')
    json.dump({'height': h, 'at': int(time.time())}, open(STATE, 'w'))
except Exception as e:
    fails.append(f'public RPC unreachable or malformed: {e!r}')

for path, needle in (('/', 'SOST'), ('/.well-known/security.txt', 'Contact: mailto:'), ('/sost-security.html', 'id="disclosure"')):
    try:
        st, body = get(path); check(st == 200 and needle in body, f'{path} served', f'{path}: status {st}, expected content missing')
    except Exception as e:
        fails.append(f'{path}: {e!r}')

report = '\n'.join(['## SOST AEGIS independent observer', *[f'- OK {n}' for n in notes], *[f'- **FAIL** {f}' for f in fails]])
print(report)
if os.environ.get('GITHUB_STEP_SUMMARY'): open(os.environ['GITHUB_STEP_SUMMARY'], 'a').write(report + '\n')
sys.exit(1 if fails else 0)
