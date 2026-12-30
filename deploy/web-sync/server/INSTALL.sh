#!/usr/bin/env bash
# One-time setup of the restricted web-deploy account. Run by the OWNER (it needs root on the server once):
#   deploy/web-sync/server/INSTALL.sh                 (from the repository, on the local machine)
# It creates a local ed25519 key ~/.ssh/sost_webdeploy (no passphrase, used only by web-deploy.sh), and on the server:
#   * user `sostdeploy` with no password; shell /bin/sh only so sshd can start the forced command (the key runs nothing else);
#   * authorized_keys entry: restrict + forced command -> sudo /usr/local/sbin/sost-web-deploy (nothing else runs);
#   * sudoers: sostdeploy may run exactly /usr/local/sbin/sost-web-deploy as root, nothing else.
# Undo: ssh root@HOST 'userdel -r sostdeploy; rm -f /etc/sudoers.d/sost-web-deploy /usr/local/sbin/sost-web-deploy'
set -euo pipefail
HOST=${1:-212.132.108.244}
HERE=$(cd "$(dirname "$0")" && pwd)
K=~/.ssh/sost_webdeploy
[ -f "$K" ] || ssh-keygen -q -t ed25519 -N '' -C sostdeploy-web-only -f "$K"
PUB=$(cat "$K.pub")
scp -q "$HERE/sost-web-deploy" "root@$HOST:/tmp/sost-web-deploy.new"
ssh "root@$HOST" "set -e
TS=\$(date -u +%Y%m%d_%H%M%S); B=/opt/sost/web-backups; mkdir -p \$B && chmod 700 \$B
# back up everything this installer overwrites (script, sudoers entry, sostdeploy authorized_keys) before touching it
[ ! -f /usr/local/sbin/sost-web-deploy ] || cp -p /usr/local/sbin/sost-web-deploy \$B/sost-web-deploy.bak-\$TS
[ ! -f /etc/sudoers.d/sost-web-deploy ] || cp -p /etc/sudoers.d/sost-web-deploy \$B/sudoers-sost-web-deploy.bak-\$TS
[ ! -f /home/sostdeploy/.ssh/authorized_keys ] || cp -p /home/sostdeploy/.ssh/authorized_keys \$B/sostdeploy-authorized_keys.bak-\$TS
ls -l \$B/*.bak-\$TS 2>/dev/null || echo 'no previous files to back up'
install -o root -g root -m 0755 /tmp/sost-web-deploy.new /usr/local/sbin/sost-web-deploy && rm -f /tmp/sost-web-deploy.new
id sostdeploy >/dev/null 2>&1 || useradd --system --create-home --shell /bin/sh sostdeploy
usermod -s /bin/sh sostdeploy   # sshd starts the forced command through the login shell; nologin would block it
passwd -l sostdeploy >/dev/null
install -d -o sostdeploy -g sostdeploy -m 700 /home/sostdeploy/.ssh
echo 'restrict,command=\"sudo -n /usr/local/sbin/sost-web-deploy\" $PUB' > /home/sostdeploy/.ssh/authorized_keys
chown sostdeploy:sostdeploy /home/sostdeploy/.ssh/authorized_keys; chmod 600 /home/sostdeploy/.ssh/authorized_keys
echo 'Defaults:sostdeploy env_keep += \"SSH_ORIGINAL_COMMAND\"
sostdeploy ALL=(root) NOPASSWD: /usr/local/sbin/sost-web-deploy' > /etc/sudoers.d/sost-web-deploy
chmod 440 /etc/sudoers.d/sost-web-deploy; visudo -cf /etc/sudoers.d/sost-web-deploy
grep -q '^AllowUsers' /etc/ssh/sshd_config && echo 'NOTE: sshd AllowUsers is set: add sostdeploy to it' || true
echo installed"
ssh -i "$K" -o IdentitiesOnly=yes "sostdeploy@$HOST" list | head -3 && echo "OK: restricted key works (list)"
