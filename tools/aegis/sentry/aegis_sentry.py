#!/usr/bin/env python3
"""SOST AEGIS — SENTRY: deterministic review of a git diff before merge (no AI required). Stdlib only. MIT License.

Flags (each with file:line): consensus-critical files touched (needs owner GO + full battery), secrets-shaped strings,
private key / seed material, public IPv4 addresses, disabled SSH host-key checking, `continue-on-error: true` in CI,
unpinned GitHub actions (`uses: x@v1` instead of a commit SHA), `curl | sh`, new `-fno-stack-protector`, removal of a
test file, and tests disabled. SENTRY reports; a human decides.

F7.8 (07-12, tool): V17 consensus files (SbPoW-PQ, PQ policies, retirement schedule, node participation, UA gate),
the pinned crypto dependency (cmake/SostOqs.cmake: version + tarball SHA-256), non-cryptographic randomness in src/,
and reuse of a domain-separation tag ("SOST-..."/"SOST/...") that already exists elsewhere in the tree.

  aegis_sentry.py [<base>] [<head>]        default: origin/main HEAD      exit 1 if any HIGH finding
  aegis_sentry.py --staged                 review the index (pre-commit hook)
  --json                                   machine-readable findings
"""
from __future__ import annotations

import re
import subprocess
import sys

CONSENSUS = re.compile(r'^(src/(block_validation|tx_validation|transaction|block|subsidy|emission|utxo_set|merkle|crypto)\.cpp'
                       r'|src/pow/|include/sost/(params|bridge_params|consensus|.*_mainnet)\.h|src/arv/|include/sost/asset_gate'
                       r'|src/(sbpow_pq|pq_auth|node_participation|multisig|vdf\w*)\.cpp|include/sost/(sbpow_pq|pq_auth|tx_validation|node_participation)\.h'
                       # 07-12 triage: V17 consensus also lives in these (UA-1 signalling went through sost-node.cpp unflagged)
                       r'|src/(sost-node|asset_gate|sbpow|jackpot\w*|dtd_control|lottery|ucm\w*|ua_dvp|popc\w*|cx_guard|full_verify_history|sostcompact)\.cpp'
                       r'|include/sost/(native_assets|sbpow|jackpot\w*|ucm\w*|ua_\w*|popc\w*|lottery|transaction|block)\.h)')
CRYPTO_PIN = re.compile(r'^cmake/(SostOqs|Sost\w*Blst|\w*Secp\w*)\.cmake$|^cmake/.*pin', re.I)
TAG = re.compile(r'"(SOST[-/][A-Za-z0-9/_.-]{3,})"')
SELF = {'tools/aegis/sentry/aegis_sentry.py', 'tools/aegis/sentry/tests/test_aegis_sentry.py', 'aegis/sentry/aegis_sentry.py', 'aegis/sentry/tests/test_aegis_sentry.py'}
RULES = [
    ('HIGH', 'private key / seed material', re.compile(r'(-----BEGIN [A-Z ]*PRIVATE KEY-----|\bxprv[0-9A-Za-z]{20,}|mnemonic\s*[:=]\s*["\'][a-z]+( [a-z]+){11,})')),
    ('HIGH', 'secret-shaped assignment', re.compile(r'(?i)(password|passwd|secret|api[_-]?key|token)\s*[:=]\s*["\'][^"\'\s]{8,}["\']')),
    ('HIGH', 'SSH host-key checking disabled', re.compile(r'StrictHostKeyChecking\s*=\s*(no|off)\b', re.I)),
    ('HIGH', 'curl | sh', re.compile(r'curl[^|\n]*\|\s*(ba)?sh\b')),
    ('MEDIUM', 'continue-on-error in CI', re.compile(r'continue-on-error:\s*true')),
    ('MEDIUM', 'unpinned GitHub action', re.compile(r'uses:\s*[\w.-]+/[\w.-]+@(v?\d[\w.]*|main|master)\s*$')),
    ('MEDIUM', 'public IPv4 address', re.compile(r'\b(?!127\.|10\.|192\.168\.|0\.0\.0\.0)(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\b')),
    ('MEDIUM', 'stack protector disabled', re.compile(r'-fno-stack-protector')),
    ('MEDIUM', 'test disabled', re.compile(r'(DISABLED_|#\s*add_test|@unittest\.skip|\bit\.skip\()')),
]
SRC_RULES = [   # only for C/C++ sources
    ('HIGH', 'non-cryptographic randomness in source', re.compile(r'\b(std::rand|srand|rand\(\)|std::mt19937|random_device\s*\{?\s*\}?\s*\(\))')),
    ('MEDIUM', 'variable-time comparison (memcmp) - check it is not on secret data', re.compile(r'\bmemcmp\s*\(')),
]


def is_ip(m: re.Match) -> bool:
    return all(0 <= int(g) <= 255 for g in m.groups()) and not m.group(0).startswith(('1.0.', '2.0.'))


def review(diff: str, tag_in_tree=None) -> list:
    out, f, ln = [], None, 0
    added_tags = {}
    for line in diff.splitlines():
        if line.startswith('+++ '):
            f = line[6:] if line.startswith('+++ b/') else None
            if f in SELF:
                f = None                      # the rule file itself contains every pattern
            if f and CONSENSUS.search(f):
                out.append(('HIGH', f, 0, 'consensus-critical file changed: owner GO + full battery + replay required'))
            if f and CRYPTO_PIN.search(f):
                out.append(('HIGH', f, 0, 'pinned crypto dependency changed: verify version, tarball SHA-256 and reproducible-build hashes'))
            continue
        m = re.match(r'^@@ -\d+(?:,\d+)? \+(\d+)', line)
        if m:
            ln = int(m.group(1)) - 1
            continue
        if line.startswith('+') and not line.startswith('+++'):
            ln += 1
            if f is None:
                continue
            body = line[1:]
            for sev, name, rx in RULES:
                mm = rx.search(body)
                if mm and (name != 'public IPv4 address' or is_ip(mm)):
                    out.append((sev, f, ln, name))
            if re.search(r'\.(c|cc|cpp|h|hpp)$', f) and not re.search(r'(^|/)tests?/', f):
                for sev, name, rx in SRC_RULES:
                    if rx.search(body):
                        out.append((sev, f, ln, name))
            code = re.split(r'//|(?<![\w"])#', body, 1)[0] if not body.lstrip().startswith(('*', '/*')) else ''
            for t in TAG.findall(code):   # tags in comments are documentation, not uses
                added_tags.setdefault(t, []).append((f, ln))
        elif not line.startswith('-'):
            ln += 1
    for m in re.finditer(r'^diff --git a/(\S+) b/\S+\ndeleted file mode', diff, re.M):
        if re.search(r'(^|/)tests?/', m.group(1)):
            out.append(('MEDIUM', m.group(1), 0, 'test file deleted'))
    for t, where in added_tags.items():
        if len(where) > 1:
            out.append(('MEDIUM', where[0][0], where[0][1], f'domain tag "{t}" added in {len(where)} places: one tag per use'))
        elif tag_in_tree and tag_in_tree(t, where[0][0]):
            out.append(('MEDIUM', where[0][0], where[0][1], f'domain tag "{t}" already used elsewhere in the tree: one tag per use'))
    return out


# Allowlist (07-12): `.aegis-sentry-allow` in the reviewed tree, one entry per line:
#     <sha256 of the file content> <path> <rule prefix>   # reason
# A finding on that path whose rule starts with the prefix becomes ALLOWED only while the file content hash matches, so any
# later change of the file re-raises it. Consensus-critical and pinned-crypto findings can NEVER be allowlisted.
NEVER_ALLOW = ('consensus-critical', 'pinned crypto')


def apply_allowlist(F: list, tree) -> list:
    import hashlib
    ref = (tree + ':') if tree else ':'
    r = subprocess.run(['git', 'show', ref + '.aegis-sentry-allow'], capture_output=True, text=True)
    if r.returncode != 0:
        return F
    rules = []
    for line in r.stdout.splitlines():
        line = line.split('#', 1)[0].strip()
        parts = line.split(None, 2)
        if len(parts) == 3 and re.fullmatch(r'[0-9a-f]{64}', parts[0]):
            rules.append(parts)
    out, cache = [], {}
    for sev, f, ln, name in F:
        ok = False
        for digest, path, prefix in rules:
            if path != f or not name.startswith(prefix) or any(name.startswith(n) for n in NEVER_ALLOW):
                continue
            if f not in cache:
                blob = subprocess.run(['git', 'show', ref + f], capture_output=True)
                cache[f] = hashlib.sha256(blob.stdout).hexdigest() if blob.returncode == 0 else ''
            ok = cache[f] == digest
            if ok:
                break
        out.append(('ALLOWED' if ok else sev, f, ln, name))
    return out


def main(argv=None) -> int:
    a = list((argv or sys.argv)[1:])
    as_json = '--json' in a
    staged = '--staged' in a
    a = [x for x in a if x not in ('--json', '--staged')]
    if staged:
        cmd, tree = ['git', 'diff', '--cached', '--unified=0'], None
    else:
        base = a[0] if a else 'origin/main'
        head = a[1] if len(a) > 1 else 'HEAD'
        cmd, tree = ['git', 'diff', '--unified=0', f'{base}...{head}'], head
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        print('SENTRY: git diff failed: ' + r.stderr.strip(), file=sys.stderr)
        return 2

    def tag_in_tree(tag: str, path: str) -> bool:
        g = ['git', 'grep', '-n', '-F', '"' + tag + '"'] + ([tree] if tree else ['--cached']) + ['--', '*.cpp', '*.h', '*.c', '*.py']
        for hit in subprocess.run(g, capture_output=True, text=True).stdout.splitlines():
            parts = hit.split(':', 3) if tree else [''] + hit.split(':', 2)
            if len(parts) < 4 or parts[1] == path:
                continue
            text = parts[3]
            if text.lstrip().startswith(('*', '/*')) or '"' + tag + '"' not in re.split(r'//|(?<![\w"])#', text, 1)[0]:
                continue                       # mentioned in a comment only
            return True
        return False

    F = review(r.stdout, tag_in_tree)
    F = apply_allowlist(F, tree)
    if as_json:
        import json
        print(json.dumps({'high': sum(1 for x in F if x[0] == 'HIGH'), 'medium': sum(1 for x in F if x[0] == 'MEDIUM'),
                          'allowed': sum(1 for x in F if x[0] == 'ALLOWED'),
                          'findings': [{'level': s, 'file': f, 'line': ln, 'rule': n} for s, f, ln, n in F]}, indent=1))
    else:
        for sev, f, ln, name in F:
            print(f'[{sev}] {f}:{ln} {name}')
        print(f'SENTRY: {sum(1 for x in F if x[0] == "HIGH")} high, {sum(1 for x in F if x[0] == "MEDIUM")} medium, '
              f'{sum(1 for x in F if x[0] == "ALLOWED")} allowlisted')
    return 1 if any(x[0] == 'HIGH' for x in F) else 0


if __name__ == '__main__':
    sys.exit(main())
