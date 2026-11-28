#!/usr/bin/env python3
"""SOST AEGIS secret scanner (H11 preventive control). Standard library only, no network.

Finds what generic scanners missed in this repository's history (gitleaks 8.30.1 default rules did NOT
flag the 4 hex private keys of the March wallet.json):
  * wallet / key / credential FILES by name (wallet.json, w.json, *wallet.dat, *.key, *.pem, rpc.pass, .env ...)
  * hex private keys in key/value form, PEM private keys, WIF keys (Base58Check validated)
  * BIP39 mnemonics (12/15/18/21/24 words, all in the English list, checksum validated)
  * provider tokens (GitHub, AWS, Slack, Google, Telegram bot, Stripe live, OpenAI/Anthropic style)
  * RPC passwords / HTTP Basic credentials written as literals (placeholders and $VARS ignored)
  * operational identifiers (account names, hosts) listed only as SHA-256 hashes in denylist.sha256

Output NEVER contains a secret: each finding shows rule, file:line, a 12-hex fingerprint
(sha256 of the match) and the match length. Exit 1 if any BLOCK finding remains after the allowlist.

Usage:
  secret_scan.py --staged                 # pre-commit: staged content (index), added/modified files
  secret_scan.py --range BASE..HEAD       # CI: lines added in that range + files added in it
  secret_scan.py --tree [REV]             # every tracked file at REV (default HEAD)
  secret_scan.py --paths F [F ...]        # explicit files on disk
  secret_scan.py --blob SHA               # one git blob (incident regression tests)
Allowlist: tools/aegis/allowlist.txt, lines "fingerprint<TAB>path-glob<TAB>reason" (fingerprint '*' = any).
Inline: a line containing 'aegis:allow' is skipped (only for documented public test vectors).
"""
import argparse, fnmatch, hashlib, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'

# ---------------------------------------------------------------- file-name rules
BLOCK_NAMES = ['wallet.json', 'wallet.json.*', 'w.json', 'wa.json', 'wb.json', '*wallet.dat', '*.wallet',
               '*.key', '*.pem', '*.p12', '*.pfx', 'id_rsa', 'id_rsa*', 'id_ed25519*', 'id_ecdsa*',
               'rpc.pass', 'rpc.env', '*.pass', '.env', '.env.*', 'secrets*', '*.keystore', 'keystore*.json',
               'credentials*.json', '.netrc', '.pgpass', '*.ovpn', '*seed*.txt', '*mnemonic*']
NAME_EXCEPT = ['*.example', '*.sample', '*.template', '*.md', '.env.example', 'secrets*.example*']
PUBLIC_KEY_EXT = ['*.pub']

def name_rule(path):
    b = os.path.basename(path)
    if any(fnmatch.fnmatch(b, p) for p in NAME_EXCEPT + PUBLIC_KEY_EXT):
        return None
    for p in BLOCK_NAMES:
        if fnmatch.fnmatch(b, p):
            return p
    return None

# ---------------------------------------------------------------- content rules
PLACEHOLDER = re.compile(r'(?i)^(\$|\$\{|<|\{\{|%|\*+$|x{3,}|\.{3}|change_?me|your|example|placeholder|required|'
                         r'secret$|password$|pass$|redacted|dummy|none|null|todo|fixme|test$|xxx)')

RULES = [
    # (id, regex, group with the secret, validator)
    ('pem-private-key', re.compile(r'-----BEGIN (?:RSA |EC |DSA |OPENSSH |ENCRYPTED |PGP )?PRIVATE KEY(?: BLOCK)?-----'), 0, None),
    ('hex-private-key', re.compile(r'''(?i)["']?\b(?:priv(?:ate)?[_-]?key|privkey|secret[_-]?key|sk|seckey|signing[_-]?key)["']?\s*[:=]\s*["']?(?:0x)?([0-9a-f]{64})\b'''), 1, 'hexkey'),
    ('labeled-hex-key', re.compile(r'''(?i)(?<!pub)(?<!public )(?<!public_)(?<!public-)(?<!x-only )(?<!hash )\b(?:key|seed|secret|master)\b\s*["'`]?\s*[:=]\s*["'`]?(?:0x)?([0-9a-f]{64})\b'''), 1, 'hexkey'),
    ('wif-private-key', re.compile(r'(?<![1-9A-HJ-NP-Za-km-z])([5KLc9][1-9A-HJ-NP-Za-km-z]{50,51})(?![1-9A-HJ-NP-Za-km-z])'), 1, 'wif'),
    ('github-token', re.compile(r'\b(gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{60,})\b'), 1, None),
    ('aws-access-key', re.compile(r'\b((?:AKIA|ASIA)[0-9A-Z]{16})\b'), 1, None),
    ('slack-token', re.compile(r'\b(xox[abprs]-[A-Za-z0-9-]{10,})\b'), 1, None),
    ('google-api-key', re.compile(r'\b(AIza[0-9A-Za-z_-]{35})\b'), 1, None),
    ('telegram-bot-token', re.compile(r'\b(\d{8,10}:AA[A-Za-z0-9_-]{33})\b'), 1, None),
    ('stripe-live-key', re.compile(r'\b((?:sk|rk)_live_[0-9A-Za-z]{20,})\b'), 1, None),
    ('llm-api-key', re.compile(r'\b(sk-(?:ant-|proj-)?[A-Za-z0-9_-]{32,})\b'), 1, None),
    ('rpc-password-literal', re.compile(r'''(?i)(?:--rpc-?pass(?:word)?[= ]|rpcpassword\s*=|\brpc_?pass(?:word)?["']?\s*[:=]\s*|RPC_PASS(?:WORD)?=)["']?([A-Za-z0-9_!@#%^&*+=.~/-]{8,})(?=$|[\s"'`;,])'''), 1, 'password'),
    ('basic-auth-literal', re.compile(r'(?i)\bBasic\s+([A-Za-z0-9+/]{12,}={0,2})(?![A-Za-z0-9+/=])'), 1, 'basic'),
    ('url-credentials', re.compile(r'\b[a-z][a-z0-9+.-]*://([^\s:/@"\'$<{]{2,}:[^\s:/@"\'$<{]{4,})@[A-Za-z0-9.-]+'), 1, 'urlcred'),
]

def b58decode(s):
    n = 0
    for ch in s:
        n = n * 58 + B58.index(ch)
    full = n.to_bytes((n.bit_length() + 7) // 8, 'big') if n else b''
    return b'\x00' * (len(s) - len(s.lstrip('1'))) + full

def valid_wif(s):
    try:
        raw = b58decode(s)
    except ValueError:
        return False
    if len(raw) not in (37, 38) or raw[0] not in (0x80, 0xef):
        return False
    return hashlib.sha256(hashlib.sha256(raw[:-4]).digest()).digest()[:4] == raw[-4:]

def valid_hexkey(h):
    h = h.lower()
    if len(set(h)) <= 4:            # 000..., fff..., 0101... style placeholders and test patterns
        return False
    n = int(h, 16)
    return 0 < n < 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141

def valid_basic(b):
    import base64, binascii
    try:
        d = base64.b64decode(b + '=' * (-len(b) % 4)).decode('utf-8')
    except (binascii.Error, UnicodeDecodeError):
        return False
    if ':' not in d:
        return False
    u, p = d.split(':', 1)
    return len(p) >= 6 and not PLACEHOLDER.match(p) and not PLACEHOLDER.match(u)

def valid_urlcred(c):
    u, p = c.split(':', 1)
    return not PLACEHOLDER.match(p) and not PLACEHOLDER.match(u) and p.lower() not in ('pass', 'password', 'pwd')

def valid_password(s):
    """A literal that looks like a real password: not a placeholder, and letters+digits or >= 16 chars."""
    if PLACEHOLDER.match(s) or s.startswith('$'):
        return False
    has_d, has_a = any(c.isdigit() for c in s), any(c.isalpha() for c in s)
    return len(s) >= 16 or (has_d and has_a)

VALIDATORS = {'password': valid_password, 'hexkey': valid_hexkey, 'wif': valid_wif, 'basic': valid_basic, 'urlcred': valid_urlcred,
              'notplaceholder': lambda s: not PLACEHOLDER.match(s) and not s.startswith('$')}

# BIP39 (English) — wordlist from include/sost/bip39_wordlist.h when present
def load_bip39():
    for p in (os.path.join(HERE, '..', '..', 'include', 'sost', 'bip39_wordlist.h'),):
        try:
            words = re.findall(r'"([a-z]{3,8})"', open(p, encoding='utf-8').read())
            if len(words) == 2048:
                return words
        except OSError:
            pass
    return None
BIP39 = load_bip39()
BIP39_IDX = {w: i for i, w in enumerate(BIP39)} if BIP39 else {}
WORD = re.compile(r'[a-z]{3,8}')

def mnemonic_hits(line):
    if not BIP39:
        return []
    toks = [(m.group(0), m.start(), m.end()) for m in WORD.finditer(line)]
    out = []
    i = 0
    while i < len(toks):
        j = i
        while j < len(toks) and toks[j][0] in BIP39_IDX:
            j += 1
        run = toks[i:j]
        if len(run) > 25:           # a word LIST (e.g. the BIP39 table in the web wallet), not a phrase
            i = j + 1
            continue
        for L in (24, 21, 18, 15, 12):
            if len(run) >= L:
                for k in range(0, len(run) - L + 1):
                    ws = [t[0] for t in run[k:k + L]]
                    if ws == sorted(ws):    # slice of the sorted word list, not a random phrase
                        continue
                    if bip39_checksum_ok(ws):
                        out.append(line[run[k][1]:run[k + L - 1][2]])
                        break
                else:
                    continue
                break
        i = max(j, i + 1)
    return out

def bip39_checksum_ok(ws):
    bits = ''.join(format(BIP39_IDX[w], '011b') for w in ws)
    cs = len(bits) // 33
    ent = bits[:-cs]
    data = int(ent, 2).to_bytes(len(ent) // 8, 'big')
    return format(hashlib.sha256(data).digest()[0], '08b')[:cs] == bits[-cs:]

# operational identifiers (hashed) — tokens of length >= 6
def load_denylist():
    s = set()
    try:
        for ln in open(os.path.join(HERE, 'denylist.sha256'), encoding='utf-8'):
            ln = ln.split('#', 1)[0].strip()
            if re.fullmatch(r'[0-9a-f]{64}', ln):
                s.add(ln)
    except OSError:
        pass
    return s
DENY = load_denylist()
IDTOK = re.compile(r'[A-Za-z0-9_][A-Za-z0-9_.-]{4,62}[A-Za-z0-9_]')

def load_allow():
    rows = []
    try:
        for ln in open(os.path.join(HERE, 'allowlist.txt'), encoding='utf-8'):
            if ln.strip() and not ln.startswith('#'):
                parts = ln.rstrip('\n').split('\t')
                if len(parts) >= 3:
                    rows.append((parts[0], parts[1]))
    except OSError:
        pass
    return rows
ALLOW = load_allow()

def fp(s):
    return hashlib.sha256(s.encode('utf-8', 'surrogateescape')).hexdigest()[:12]

def allowed(fprint, path):
    return any((f == '*' or f == fprint) and fnmatch.fnmatch(path, g) for f, g in ALLOW)

def scan_text(path, text, findings, line_filter=None):
    for no, line in enumerate(text.splitlines(), 1):
        if line_filter is not None and no not in line_filter:
            continue
        if 'aegis:allow' in line or len(line) > 20000:
            continue
        for rid, rx, grp, val in RULES:
            for m in rx.finditer(line):
                s = m.group(grp)
                if val and not VALIDATORS[val](s):
                    continue
                add(findings, rid, path, no, s)
        for s in mnemonic_hits(line):
            add(findings, 'bip39-mnemonic', path, no, s)
        if DENY:
            for m in IDTOK.finditer(line):
                t = m.group(0)
                if hashlib.sha256(t.encode()).hexdigest() in DENY or hashlib.sha256(t.lower().encode()).hexdigest() in DENY:
                    add(findings, 'operational-identifier', path, no, t)

def add(findings, rid, path, no, secret):
    f = fp(secret)
    if not allowed(f, path):
        findings.append((rid, path, no, f, len(secret)))

def git(*a):
    return subprocess.run(['git'] + list(a), capture_output=True, check=True).stdout

def cat_batch(shas):
    """Yield blob contents in order through one 'git cat-file --batch' process."""
    pr = subprocess.Popen(['git', 'cat-file', '--batch'], stdin=subprocess.PIPE, stdout=subprocess.PIPE)
    for s in shas:
        pr.stdin.write((s + '\n').encode()); pr.stdin.flush()
        hdr = pr.stdout.readline().split()
        size = int(hdr[2])
        data = pr.stdout.read(size); pr.stdout.read(1)
        yield data
    pr.stdin.close(); pr.wait()

def is_binary(data):
    return b'\0' in data[:8192]

def scan_file(path, data, findings, line_filter=None):
    r = name_rule(path)
    if r:
        findings.append(('credential-file-name', path, 0, 'name:' + r, 0))
    if is_binary(data):
        return
    scan_text(path, data.decode('utf-8', 'replace'), findings, line_filter)

def added_lines(base_head):
    """{path: set(line numbers added in HEAD side)} for a diff range."""
    out = {}
    cur = None
    diff = git('diff', '--no-color', '--unified=0', '--diff-filter=ACMR', base_head).decode('utf-8', 'replace')
    for ln in diff.splitlines():
        if ln.startswith('+++ '):
            cur = ln[6:] if ln.startswith('+++ b/') else None
        elif ln.startswith('@@') and cur:
            m = re.search(r'\+(\d+)(?:,(\d+))?', ln)
            start, cnt = int(m.group(1)), int(m.group(2) or 1)
            out.setdefault(cur, set()).update(range(start, start + cnt))
    return out

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument('--staged', action='store_true')
    g.add_argument('--range')
    g.add_argument('--tree', nargs='?', const='HEAD')
    g.add_argument('--paths', nargs='+')
    g.add_argument('--blob')
    a = ap.parse_args()
    findings = []
    if a.staged:
        names = git('diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z').decode().split('\0')
        for p in filter(None, names):
            scan_file(p, git('show', ':' + p), findings)
    elif a.range:
        head = a.range.split('..')[-1] or 'HEAD'
        for p, lines in added_lines(a.range).items():
            scan_file(p, git('show', f'{head}:{p}'), findings, lines)
    elif a.tree:
        ents = []
        for e in filter(None, git('ls-tree', '-r', '-z', a.tree).decode('utf-8', 'surrogateescape').split('\0')):
            meta, path = e.split('\t', 1)
            _, typ, sha = meta.split()
            if typ == 'blob':
                ents.append((sha, path))
        for (sha, path), data in zip(ents, cat_batch([s for s, _ in ents])):
            scan_file(path, data, findings)
    elif a.paths:
        for p in a.paths:
            with open(p, 'rb') as fh:
                scan_file(p, fh.read(), findings)
    else:
        scan_file('blob:' + a.blob, git('cat-file', 'blob', a.blob), findings)
    for rid, path, no, f, n in findings:
        print(f'AEGIS BLOCK {rid} {path}:{no} fingerprint={f} len={n}')
    print(f'AEGIS secret scan: {len(findings)} finding(s)' + ('' if BIP39 else ' (BIP39 list not found: mnemonic rule off)'),
          file=sys.stderr)
    return 1 if findings else 0

if __name__ == '__main__':
    sys.exit(main())
