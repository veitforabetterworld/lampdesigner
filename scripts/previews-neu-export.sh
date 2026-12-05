#!/usr/bin/env bash
# Alle Vorschaubilder einer Instanz neu erzeugen (einheitliche Ansicht, durchsichtiger Grund). Läuft auf dem PC
# (Git Bash) im Repo, braucht `pnpm install` und Edge/Chrome; auf dem Pi einen Release mit deploy/previews.sh.
#
#   bash scripts/previews-neu-export.sh             # Probelauf: export, rendern, Import mit --dry-run
#   bash scripts/previews-neu-export.sh --apply     # wirklich ersetzen (sichert vorher alle bisherigen Bilder)
#
# Schritte (sudo fragt auf dem Pi zweimal nach dem Passwort):
#   1. Pi: previews.sh export -> ~/lampdesigner-vorschau/lamps.json (alle Lampen mit Parametern)
#   2. PC: apps/web/scripts/render-previews.mjs rendert jede Lampe mit der Editor-Szene -> $WORK/bilder (+ manifest.json)
#   3. PC -> Pi: Bilder nach ~/lampdesigner-vorschau/neu
#   4. Pi: previews.sh import (Sicherung unter STATE_DIR/storage/preview-backups/<zeit>/, dann ersetzen; Protokoll
#      import.log dort). Zurück: previews.sh restore --backup <ordner>.
# Umgebung: PI_HOST (rpi), INSTANCE (lampdesigner), WORK (Arbeitsordner auf dem PC, Standard storage/vorschau-export).
set -euo pipefail

APPLY=0
[ "${1:-}" = "--apply" ] && APPLY=1
HOST="${PI_HOST:-rpi}"
INSTANCE="${INSTANCE:-lampdesigner}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORK="${WORK:-$ROOT/storage/vorschau-export}"
STATE_DIR="/srv/veit/$INSTANCE"
WRAPPER="$STATE_DIR/current/deploy/previews.sh"

REMOTE_HOME="$(ssh "$HOST" 'printf %s "$HOME"')"
REMOTE="$REMOTE_HOME/$INSTANCE-vorschau"
mkdir -p "$WORK"

echo "== 1. Export der Lampen auf $HOST"
ssh "$HOST" "mkdir -p '$REMOTE' && chmod 700 '$REMOTE' && rm -rf '$REMOTE/neu'"
ssh -t "$HOST" "sudo bash '$WRAPPER' export --out '$REMOTE/lamps.json'"
scp -q "$HOST:$REMOTE/lamps.json" "$WORK/lamps.json"

echo "== 2. Rendern (Ausgabe $WORK/bilder, Protokoll render.log)"
node "$ROOT/apps/web/scripts/render-previews.mjs" --input "$WORK/lamps.json" --out "$WORK/bilder"

echo "== 3. Bilder nach $HOST:$REMOTE/neu"
scp -q -r "$WORK/bilder" "$HOST:$REMOTE/neu"

if [ "$APPLY" = 1 ]; then
  echo "== 4. Import (mit Sicherung)"
  ssh -t "$HOST" "sudo bash '$WRAPPER' import --dir '$REMOTE/neu'"
else
  echo "== 4. Import als Probelauf (nichts wird geändert; wirklich: --apply)"
  ssh -t "$HOST" "sudo bash '$WRAPPER' import --dir '$REMOTE/neu' --dry-run"
fi
