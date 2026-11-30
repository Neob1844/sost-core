#!/usr/bin/env bash
# Upload NEW audio files to media/music/ through the restricted account (server command `music-add`: add-only, header-checked,
# backup + ROLLBACK.sh per chunk). usage: music-add.sh <dir with *.mp3/*.webm> <label>
# Files go in chunks of <= 250 MB / 120 files. The manifest that lists them is deployed separately with web-deploy.sh.
set -euo pipefail
DIR=$1; LABEL=$2; HOST=${WEB_DEPLOY_HOST:-212.132.108.244}; K=${WEB_DEPLOY_KEY:-$HOME/.ssh/sost_webdeploy}
[[ "$LABEL" =~ ^[a-z0-9-]{1,34}$ ]] || { echo "bad label"; exit 1; }
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; mkdir -p "$T/media/music"
for f in "$DIR"/*.mp3 "$DIR"/*.webm; do
  b=$(basename "$f"); [[ "$b" =~ ^[a-z0-9][a-z0-9-]{0,63}\.(mp3|webm)$ ]] || { echo "bad name $b"; exit 1; }
  cp "$f" "$T/media/music/"
done
cd "$T"; n=0; batch=(); size=0
send() {
  [ ${#batch[@]} -gt 0 ] || return 0; n=$((n + 1)); echo "chunk $n: ${#batch[@]} files, $((size / 1048576)) MB"
  tar cf - "${batch[@]}" | ssh -i "$K" -o IdentitiesOnly=yes -o BatchMode=yes "sostdeploy@$HOST" "music-add $LABEL-$n"
  batch=(); size=0
}
for f in $(ls media/music/* | sort); do
  s=$(stat -c %s "$f")
  if [ $((size + s)) -gt $((250 * 1024 * 1024)) ] || [ ${#batch[@]} -ge 120 ]; then send; fi
  batch+=("$f"); size=$((size + s))
done
send; echo "music-add done ($n chunks)"
