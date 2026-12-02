#!/bin/bash
# Migrationen über veit-db-migrate (Job "migrate" in .github/workflows/ci.yml), mit dem MIGRATE_CMD aus
# deploy/release.conf und den gebauten Dateien (dist):
#   1. Leere Datenbank ohne ADMIN_EMAIL: die Code-Migration bricht mit verständlicher Meldung ab, nichts verbucht.
#   2. Mit ADMIN_EMAIL und Passwort-Datei: Schema, erster Nutzer (Admin, bestätigt), Altbestand mit Bewertungen und
#      Vorschaubildern unter STATE_DIR/storage/previews.
#   3. Zweiter Lauf: nichts offen (--check Exit 0), nichts doppelt.
#
#   PGURL=postgresql://postgres:postgres@127.0.0.1:5432 bash scripts/ci/test-migrations.sh
# Voraussetzung: pnpm build:deps, pnpm --filter @lampdesigner/api build, psql.
set -euo pipefail

: "${PGURL:?PGURL setzen (ohne Datenbanknamen)}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"
fail() { echo "FEHLER: $*" >&2; exit 1; }
PSQL=(psql -X -v ON_ERROR_STOP=1 -q)
DB=lampdesigner_migrate
WORK="$(mktemp -d)"

MIGRATE_CMD="$(bash -c 'PORT_API=1; source deploy/release.conf; printf %s "$MIGRATE_CMD"')"
echo "MIGRATE_CMD: $MIGRATE_CMD"
"${PSQL[@]}" "$PGURL/postgres" -c "DROP DATABASE IF EXISTS $DB" -c "CREATE DATABASE $DB"
q() { "${PSQL[@]}" -At "$PGURL/$DB" -c "$1"; }

echo "== ohne ADMIN_EMAIL: Abbruch"
if env -u ADMIN_EMAIL DATABASE_URL="$PGURL/$DB" STATE_DIR="$WORK/leer" bash -c "$MIGRATE_CMD" >"$WORK/ohne.log" 2>&1; then
  cat "$WORK/ohne.log"
  fail "Migration ohne ADMIN_EMAIL lief durch"
fi
grep -q 'ADMIN_EMAIL' "$WORK/ohne.log" || { cat "$WORK/ohne.log"; fail "keine verständliche Meldung"; }
[ "$(q "SELECT count(*) FROM veit_code_migrations")" = 0 ] || fail "Code-Migration trotz Fehler verbucht"

echo "== mit ADMIN_EMAIL und keys/admin-initial-password"
STATE="$WORK/state"
install -d -m 700 "$STATE/keys"
printf 'Ci-Admin-Passwort-2026-Lampe\n' >"$STATE/keys/admin-initial-password"
export ADMIN_EMAIL=admin@lampdesigner-ci.invalid
DATABASE_URL="$PGURL/$DB" STATE_DIR="$STATE" bash -c "$MIGRATE_CMD" | tee "$WORK/eins.log"
grep -q 'Code 1' "$WORK/eins.log" || fail "Code-Migration lief nicht"
[ "$(q "SELECT is_admin AND email_verified_at IS NOT NULL FROM users WHERE email = '$ADMIN_EMAIL'")" = t ] || fail "Admin fehlt"
LAMPS="$(node -e 'console.log(JSON.parse(require("fs").readFileSync("apps/api/seed/legacy-lamps.json","utf8")).length)')"
[ "$(q "SELECT count(*) FROM lamps WHERE visibility = 'public' AND legacy_id IS NOT NULL")" = "$LAMPS" ] || fail "Altbestand unvollständig"
[ "$(q "SELECT count(*) > 0 FROM lamp_ratings WHERE user_id IS NULL")" = t ] || fail "Bewertungen fehlen"
PREVIEWS="$(q "SELECT count(*) FROM lamps WHERE preview_file IS NOT NULL")"
[ "$PREVIEWS" -gt 0 ] && [ "$(ls "$STATE/storage/previews" | wc -l)" = "$PREVIEWS" ] || fail "Vorschaubilder fehlen"
q "SELECT name, to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') FROM lamps ORDER BY created_at LIMIT 3"

echo "== zweiter Lauf: nichts offen"
DATABASE_URL="$PGURL/$DB" STATE_DIR="$STATE" bash -c "$MIGRATE_CMD --check" || fail "--check meldet Offenes"
DATABASE_URL="$PGURL/$DB" STATE_DIR="$STATE" bash -c "$MIGRATE_CMD" | tail -n 1 | grep -q 'SQL 0, Code 0' || fail "zweiter Lauf nicht leer"
[ "$(q "SELECT count(*) FROM lamps")" = "$LAMPS" ] || fail "Lampen doppelt"

echo "Migrations-Test: alles ok"
