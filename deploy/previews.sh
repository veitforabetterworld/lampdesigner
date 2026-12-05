#!/usr/bin/env bash
# Vorschaubilder der Instanz verwalten (apps/api/src/cli/previews.ts) mit derselben Umgebung wie die API:
# STATE_DIR/env und die Instanz-Datei per --env-file (wie veit-framework/scripts/deploy/ecosystem.cjs).
# Braucht root (die Instanz-Datei mit DATABASE_URL ist 600). Gesamtablauf: scripts/previews-neu-export.sh.
#
#   sudo bash /srv/veit/lampdesigner/current/deploy/previews.sh export  --out /home/plenivo/lampdesigner-vorschau/lamps.json
#   sudo bash /srv/veit/lampdesigner/current/deploy/previews.sh import  --dir /home/plenivo/lampdesigner-vorschau/neu [--dry-run]
#   sudo bash /srv/veit/lampdesigner/current/deploy/previews.sh restore --backup /srv/veit/lampdesigner/storage/preview-backups/<zeit>
set -euo pipefail

INSTANCE="${VEIT_INSTANCE:-lampdesigner}"
INSTANCE_FILE="/etc/veit/${INSTANCE}/instance.env"
if [ ! -r "$INSTANCE_FILE" ]; then
  echo "previews.sh: $INSTANCE_FILE nicht lesbar (mit sudo aufrufen)" >&2
  exit 1
fi
STATE_DIR="$(sed -n 's/^STATE_DIR=//p' "$INSTANCE_FILE" | tr -d "\"'" | tail -n1)"
RELEASE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_ARGS=()
[ -n "$STATE_DIR" ] && [ -r "$STATE_DIR/env" ] && ENV_ARGS+=("--env-file=$STATE_DIR/env")
ENV_ARGS+=("--env-file=$INSTANCE_FILE")

cd "$RELEASE"
exec node "${ENV_ARGS[@]}" apps/api/dist/cli/previews.js "$@"
