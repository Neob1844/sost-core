#!/bin/bash
# Protocol Registry 2.0 — rollback: stop + disable the two services, remove nginx include/snippets, reload.
# Data in /var/lib/sost-registry is KEPT (pass --purge-data to delete it). Usage: rollback.sh <backup-dir> [--purge-data]
set -euo pipefail
BK="$1"
systemctl disable --now sost-registry-indexer.service sost-registry-api.service || true
cp -a "$BK/nginx-sites-enabled-sost" /etc/nginx/sites-enabled/sost
rm -f /etc/nginx/conf.d/sost-registry-zones.conf /etc/nginx/snippets/sost-registry.conf
nginx -t && systemctl reload nginx
rm -f /etc/systemd/system/sost-registry-indexer.service /etc/systemd/system/sost-registry-api.service
systemctl daemon-reload
if [ "${2:-}" = "--purge-data" ]; then rm -rf /var/lib/sost-registry; fi
echo "$(date -u +%FT%TZ) registry-v2 ROLLBACK from $BK" >> /opt/sost/web-deploys.log
echo "rolled back"
