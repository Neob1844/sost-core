#!/bin/bash
# Protocol Registry 2.0 — VPS install (run as root from the unpacked bundle dir). Touches only:
#   user sostreg, /opt/sost-registry, /var/lib/sost-registry, two new systemd units,
#   /etc/nginx/conf.d/sost-registry-zones.conf, /etc/nginx/snippets/sost-registry.conf and ONE include
#   line in the sostcore.com HTTPS server block. Never touches sost-node, its RPC credentials, the miner
#   or heartbeat services.
set -euo pipefail
B="$(cd "$(dirname "$0")" && pwd)"
TS=$(date -u +%Y%m%d_%H%M%S)
BK=/opt/sost/web-backups/${TS}-registry-v2-install
mkdir -p "$BK"
cp -a /etc/nginx/sites-enabled/sost "$BK/nginx-sites-enabled-sost"
echo "backup: $BK"

id sostreg >/dev/null 2>&1 || useradd --system --home-dir /var/lib/sost-registry --no-create-home --shell /usr/sbin/nologin sostreg
install -d -o root -g root -m 0755 /opt/sost-registry /opt/sost-registry/app /opt/sost-registry/app/curated
install -d -o sostreg -g sostreg -m 0750 /var/lib/sost-registry
install -o root -g root -m 0644 "$B"/app/*.py /opt/sost-registry/app/
install -o root -g root -m 0644 "$B"/app/curated/*.json /opt/sost-registry/app/curated/
install -o root -g root -m 0644 "$B"/sost-registry.env /opt/sost-registry/sost-registry.env
if [ ! -x /opt/sost-registry/venv/bin/python ]; then
  python3 -m venv --system-site-packages /opt/sost-registry/venv
  /opt/sost-registry/venv/bin/pip install --no-cache-dir -q "reportlab==4.4.10" "qrcode==8.2"
fi
/opt/sost-registry/venv/bin/python -c "import reportlab,qrcode,cryptography,hashlib;hashlib.new('ripemd160');print('deps ok',reportlab.Version)"

install -o root -g root -m 0644 "$B"/sost-registry-indexer.service "$B"/sost-registry-api.service /etc/systemd/system/
install -o root -g root -m 0644 "$B"/nginx-registry-zones.conf /etc/nginx/conf.d/sost-registry-zones.conf
install -o root -g root -m 0644 "$B"/nginx-registry-location.conf /etc/nginx/snippets/sost-registry.conf
if ! grep -q "snippets/sost-registry.conf" /etc/nginx/sites-enabled/sost; then
  [ "$(grep -c 'include snippets/sost-tokenization-auth.conf;' /etc/nginx/sites-enabled/sost)" = 1 ] || { echo "anchor line not unique"; exit 1; }
  sed -i 's#^\(\s*\)include snippets/sost-tokenization-auth.conf;#&\n\1include snippets/sost-registry.conf;#' /etc/nginx/sites-enabled/sost
fi
if ! nginx -t 2>&1; then
  echo "nginx -t FAILED -> restoring"; cp -a "$BK/nginx-sites-enabled-sost" /etc/nginx/sites-enabled/sost
  rm -f /etc/nginx/conf.d/sost-registry-zones.conf /etc/nginx/snippets/sost-registry.conf; nginx -t; exit 1
fi
systemctl daemon-reload
systemctl enable --now sost-registry-api.service sost-registry-indexer.service
systemctl reload nginx
echo "$(date -u +%FT%TZ) registry-v2 install backup=$BK" >> /opt/sost/web-deploys.log
echo "installed; backup $BK"
