#!/usr/bin/env python3
"""Regression tests for tools/aegis/secret_scan.py (AEGIS H11).

All positive samples are SYNTHETIC and generated at run time (random keys, random BIP39 entropy, fake
tokens), so no secret-looking literal is stored in the repository. The tests also check that the scanner
output never contains the secret itself. Standard library only. Exit code 0 = all passed.
"""
import hashlib, os, secrets, subprocess, sys, tempfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SCAN = os.path.join(ROOT, 'tools', 'aegis', 'secret_scan.py')
sys.path.insert(0, os.path.join(ROOT, 'tools', 'aegis'))
import secret_scan as S  # noqa: E402

B58 = S.B58
passed = failed = 0


def check(cond, name):
    global passed, failed
    if cond:
        passed += 1
    else:
        failed += 1
        print('FAIL', name)


def b58check(payload):
    data = payload + hashlib.sha256(hashlib.sha256(payload).digest()).digest()[:4]
    n = int.from_bytes(data, 'big')
    out = ''
    while n:
        n, r = divmod(n, 58)
        out = B58[r] + out
    return '1' * (len(data) - len(data.lstrip(b'\0'))) + out


def mnemonic(words=12):
    ent = secrets.token_bytes(words * 4 // 3)
    bits = ''.join(format(b, '08b') for b in ent)
    bits += format(hashlib.sha256(ent).digest()[0], '08b')[:len(ent) * 8 // 32]
    return ' '.join(S.BIP39[int(bits[i:i + 11], 2)] for i in range(0, len(bits), 11))


def run(path, content):
    with tempfile.TemporaryDirectory() as d:
        p = os.path.join(d, path)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, 'w') as fh:
            fh.write(content)
        r = subprocess.run([sys.executable, '-I', SCAN, '--paths', p], capture_output=True, text=True)
        return r.returncode, r.stdout + r.stderr


def rule_of(out):
    return {ln.split()[2] for ln in out.splitlines() if ln.startswith('AEGIS BLOCK')}


hexkey = secrets.token_hex(32)
wif = b58check(b'\x80' + secrets.token_bytes(32) + b'\x01')
phrase = mnemonic(12)
pem = '-----BEGIN ' + 'EC PRIVATE KEY-----\nMHcCAQEE...\n-----END ' + 'EC PRIVATE KEY-----'
gh = 'ghp_' + ''.join(secrets.choice(B58) for _ in range(36))
aws = 'AKIA' + ''.join(secrets.choice('ABCDEFGHIJKLMNOPQRSTUVWXYZ234567') for _ in range(16))
pw = 'Zq' + secrets.token_hex(10)

POSITIVE = [
    ('wallet-json privkey (the H11 shape)', 'notes.txt', '{"keys":[{"address":"sost1x","privkey":"%s"}]}' % hexkey, 'hex-private-key', hexkey),
    ('labeled hex key in a doc', 'doc.md', '- Founder key: `%s`' % hexkey, 'labeled-hex-key', hexkey),
    ('WIF key', 'a.txt', 'import ' + wif, 'wif-private-key', wif),
    ('BIP39 mnemonic', 'b.txt', 'seed words: ' + phrase, 'bip39-mnemonic', phrase),
    ('PEM private key', 'c.txt', pem, 'pem-private-key', 'MHcCAQEE'),
    ('GitHub token', 'd.sh', 'TOKEN=' + gh, 'github-token', gh),
    ('AWS key', 'e.py', 'k = "%s"' % aws, 'aws-access-key', aws),
    ('literal RPC password', 'f.service', 'ExecStart=sost-node --rpc-user u --rpc-pass ' + pw, 'rpc-password-literal', pw),
    ('wallet file by name', 'wallet.json', '{}', 'credential-file-name', None),
    ('rpc.pass by name', 'etc/rpc.pass', 'x', 'credential-file-name', None),
]
for name, path, content, rule, secret in POSITIVE:
    rc, out = run(path, content)
    check(rc == 1 and rule in rule_of(out), 'detects: ' + name)
    if secret:
        check(secret not in out, 'redacted output: ' + name)

NEGATIVE = [
    ('placeholder password', 'g.service', 'ExecStart=sost-node --rpc-user CHANGE_ME --rpc-pass CHANGE_ME'),
    ('password from variable', 'h.sh', 'sost-cli --rpc-pass "$RPC_PASS" --rpc-pass-file /etc/sost/rpc.pass'),
    ('public key 64 hex', 'i.md', 'x-only public key: %s' % hexkey),
    ('block hash', 'j.md', 'hash: %s' % hexkey),
    ('all-zero key placeholder', 'k.json', '{"privkey": "%s"}' % ('0' * 64)),
    ('sorted BIP39 word slice', 'l.js', ' '.join(S.BIP39[100:112])),
    ('example env file', 'rpc.env.example', 'RPC_USER=\nRPC_PASS=\n'),
    ('public key file', 'id_ed25519.pub', 'ssh-ed25519 AAAA'),
    ('inline allow marker', 'm.md', 'privkey: %s  aegis:allow' % hexkey),
    ('invalid WIF checksum', 'n.txt', wif[:-1] + ('2' if wif[-1] != '2' else '3')),
]
for name, path, content in NEGATIVE:
    rc, out = run(path, content)
    check(rc == 0, 'no false positive: ' + name)

# operational identifiers are matched by hash only
check(len(S.DENY) >= 4, 'denylist loaded (hashes only)')

print(f'aegis secret-scan tests: {passed} passed, {failed} failed')
sys.exit(1 if failed else 0)
