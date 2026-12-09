"""AEGIS SENTRY unit tests (prepared 07-12-2026, run in the validation cycle). Builds a throwaway git repo in a temp dir."""
import hashlib, os, subprocess, sys, tempfile, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import aegis_sentry as S  # noqa: E402


def git(cwd, *a):
    return subprocess.run(['git', '-c', 'user.name=t', '-c', 'user.email=t@t', *a], cwd=cwd, check=True, capture_output=True, text=True).stdout


class Repo:
    def __init__(self):
        self.d = tempfile.mkdtemp(prefix='sentry-'); git(self.d, 'init', '-q'); self.w('README', 'x\n'); self.commit('base')
        self.base = git(self.d, 'rev-parse', 'HEAD').strip()

    def w(self, p, txt):
        fp = os.path.join(self.d, p); os.makedirs(os.path.dirname(fp), exist_ok=True); open(fp, 'w').write(txt)

    def commit(self, m):
        git(self.d, 'add', '-A'); git(self.d, 'commit', '-q', '-m', m)

    def run(self):
        cwd = os.getcwd(); os.chdir(self.d)
        try:
            import io, contextlib, json
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                rc = S.main(['x', self.base, '--json'])
            return rc, json.loads(buf.getvalue())
        finally:
            os.chdir(cwd)


class T(unittest.TestCase):
    def test_consensus_files_flagged(self):
        for p in ('src/sost-node.cpp', 'src/asset_gate.cpp', 'include/sost/asset_gate.h', 'src/arv/bridge_open.cpp', 'src/sbpow_pq.cpp'):
            self.assertTrue(S.CONSENSUS.search(p), p)
        self.assertFalse(S.CONSENSUS.search('src/sost-cli.cpp'))

    def test_secret_flagged_and_hash_bound_allowlist(self):
        r = Repo(); r.w('vec/v.json', '"xprv' + 'A' * 40 + '"\n'); r.commit('vec')
        rc, j = r.run(); self.assertEqual(rc, 1); self.assertGreaterEqual(j['high'], 1)
        h = hashlib.sha256(open(os.path.join(r.d, 'vec/v.json'), 'rb').read()).hexdigest()
        r.w('.aegis-sentry-allow', f'{h} vec/v.json private key / seed material  # public vectors\n'); r.commit('allow')
        rc, j = r.run(); self.assertEqual((rc, j['high'], j['allowed']), (0, 0, 1))
        r.w('vec/v.json', '"xprv' + 'B' * 40 + '"\n'); r.commit('change')     # content changed -> re-raised
        rc, j = r.run(); self.assertEqual(rc, 1); self.assertEqual(j['allowed'], 0)

    def test_consensus_never_allowlisted(self):
        r = Repo(); r.w('src/tx_validation.cpp', 'int x;\n'); r.commit('c')
        h = hashlib.sha256(b'int x;\n').hexdigest()
        r.w('.aegis-sentry-allow', f'{h} src/tx_validation.cpp consensus-critical  # must be ignored\n'); r.commit('allow')
        rc, j = r.run(); self.assertEqual(rc, 1); self.assertEqual(j['allowed'], 0)


if __name__ == '__main__':
    unittest.main()
