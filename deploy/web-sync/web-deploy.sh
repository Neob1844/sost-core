#!/usr/bin/env bash
# Publish committed website changes to sostcore.com through the restricted `sostdeploy` key (no root).
# Usage: deploy/web-sync/web-deploy.sh <label>          (label: [a-z0-9-], e.g. auc-cinematic)
# Steps (stops at the first failure; nothing is half-applied on the server):
#   1. working tree clean; every commit not yet on origin/main touches only website/ or deploy/web-sync/
#      (consensus or any other code can never reach main through this script);
#   2. drift check: production must differ from the repo ONLY in files this change touches (no unreported prod edits);
#   3. git push origin HEAD:main (fast-forward only, never --force);
#   4. the server backs up what it replaces (/opt/sost/web-backups/<ts>-<label>/ROLLBACK.sh), installs root:root 644,
#      logs to /opt/sost/web-deploys.log; excluded paths (media/music, generated api, internal pages) are refused;
#   5. drift check again: must be 0 differences, else the backup is rolled back automatically.
set -euo pipefail
L=${1:-}; [[ "$L" =~ ^[a-z0-9-]{1,40}$ ]] || { echo "usage: $0 <label [a-z0-9-]>"; exit 2; }
HOST=212.132.108.244; K=~/.ssh/sost_webdeploy
[ -f "$K" ] || { echo "restricted key $K missing: the owner runs deploy/web-sync/server/INSTALL.sh once"; exit 2; }
HERE=$(cd "$(dirname "$0")" && pwd); REPO=$(cd "$HERE/../.." && pwd); cd "$REPO"
SSHD=(ssh -i "$K" -o IdentitiesOnly=yes -o BatchMode=yes -o ConnectTimeout=15 "sostdeploy@$HOST")

[ -z "$(git status --porcelain --untracked-files=no)" ] || { echo "uncommitted changes: commit first"; exit 1; }
git fetch -q origin main
git merge-base --is-ancestor origin/main HEAD || { echo "HEAD is not ahead of origin/main: rebase first (never force)"; exit 1; }
# BASE (02-12): the commit production is known to match. Default origin/main. WEB_DEPLOY_BASE=<commit> covers a run whose
# push succeeded but whose upload failed (origin/main then already contains undeployed commits); it must be an ancestor
# of origin/main, and the drift check below still refuses any prod difference outside BASE..HEAD.
BASE=${WEB_DEPLOY_BASE:-origin/main}
git merge-base --is-ancestor "$BASE" origin/main || { echo "WEB_DEPLOY_BASE $BASE is not an ancestor of origin/main"; exit 1; }
[ "$BASE" = origin/main ] || echo "base: $BASE (declared last deployed commit)"
OUT=$(git diff --name-only "$BASE" HEAD | grep -v -E '^(website/|deploy/web-sync/)' || true)
[ -z "$OUT" ] && echo "scope OK: only website/ and deploy/web-sync/" || { echo "REFUSED: non-web files in the change:"; echo "$OUT"; exit 1; }
DEL=$(git diff --name-only --diff-filter=D "$BASE" HEAD -- website/ || true)
[ -z "$DEL" ] || { echo "REFUSED: file deletions are not deployed by this script:"; echo "$DEL"; exit 1; }
mapfile -t CHG < <(git diff --name-only "$BASE" HEAD -- website/ | sed 's#^website/##')

drift() { WEB_DRIFT_TARGET="sostdeploy@$HOST" WEB_DRIFT_KEY="$K" "$HERE/web-drift-check.sh" > "$1" 2>&1; }
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
set +e; drift "$TMP/pre"; RC=$?; set -e
[ $RC -le 1 ] || { cat "$TMP/pre"; echo "drift check error"; exit 1; }
# every difference must be one of the files this change touches (prod == origin/main for everything else)
python3 - "$TMP/pre" "${CHG[@]}" > "$TMP/todeploy" <<'PY' || { cat "$TMP/pre"; echo "REFUSED: production has changes not in GitHub (see above)"; exit 1; }
import sys
lines = open(sys.argv[1]).read().split('\n'); allowed = set(sys.argv[2:]); sec = None; diff = []
for l in lines:
    if l.startswith('CHANGED') or l.startswith('ONLY IN REPO'): sec = 'dep'; continue
    if l.startswith('ONLY IN PROD'): sec = 'prod'; continue
    if l.startswith('EXCLUDED') or l.startswith('WARNING') or not l.strip(): sec = None if not l.startswith('  ') else sec; continue
    if l.startswith('  ') and sec == 'prod': sys.exit(1)
    if l.startswith('  ') and sec == 'dep': diff.append(l.strip())
bad = [d for d in diff if d not in allowed]
if bad: print('\n'.join(bad), file=sys.stderr); sys.exit(1)
print('\n'.join(diff))
PY
mapfile -t F < "$TMP/todeploy"; F=("${F[@]/#/}")
[ -n "${F[0]:-}" ] || { echo "nothing differs from production"; }
git push origin HEAD:main
C=$(git rev-parse --short HEAD)
[ -n "${F[0]:-}" ] || exit 0
echo "deploying ${#F[@]} files at $C"
RES=$(git archive "$C:website" "${F[@]}" | "${SSHD[@]}" deploy "$C" "$L"); echo "$RES"
BKN=$(sed -n 's/.*backup \([0-9_]*-[a-z0-9-]*\)$/\1/p' <<< "$RES")
set +e; drift "$TMP/post"; RC=$?; set -e
if [ $RC -ne 0 ]; then cat "$TMP/post"; echo "POST-DEPLOY DRIFT: rolling back $BKN"; "${SSHD[@]}" rollback "$BKN"; exit 1; fi
head -1 "$TMP/post"; echo "OK $C deployed and in sync (backup $BKN)"
