#!/bin/bash
# Echter Durchlauf von veit-framework/scripts/deploy/release.sh mit deploy/release.conf auf dem CI-Runner (Job
# "release" in .github/workflows/ci.yml): Archiv wie reusable-deploy.yml, Instanz-Datei aus
# deploy/instances/lampdesigner.env.example (Instanz lampdesigner-ci, Port 3160), STATE_DIR und WEB_ROOT im
# Temp-Ordner, echtes pm2, PostgreSQL und pg_dump. Geprüft: Trockenlauf, erstes Release mit Migration (erster Nutzer,
# Altbestand), Schlüssel-Datei, Bindung an 127.0.0.1, Health (mit und ohne Präfix), WEB_ROOT-Symlink, keine
# Geheimnisse in der pm2-Env, INSTALL_FILTER, STL-Download, zweites Release, Rollback.
#
#   DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/lampdesigner_release_ci bash scripts/ci/test-release.sh
# Voraussetzung: pnpm build:deps && pnpm build, pm2 und pg_dump im PATH.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
REL="$ROOT/veit-framework/scripts/deploy/release.sh"
WORK="$(mktemp -d)"
STATE="$WORK/state"
INST="$WORK/instance.env"
PORT=3160
API="http://127.0.0.1:$PORT"
: "${DATABASE_URL:?DATABASE_URL setzen}"

fail() { echo "FEHLER: $*" >&2; pm2 logs --lines 80 --nostream >&2 || true; exit 1; }
cleanup() { pm2 delete lampdesigner-ci-api >/dev/null 2>&1 || true; }
trap cleanup EXIT
json() { node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const v=JSON.parse(s);console.log(eval("v"+process.argv[1]))})' "$1"; }

echo "== Instanz-Datei und STATE_DIR"
sed -e "s#^INSTANCE=.*#INSTANCE=lampdesigner-ci#" \
    -e "s#^DOMAIN=.*#DOMAIN=lampdesigner-ci.invalid#" \
    -e "s#^PORT_API=.*#PORT_API=$PORT#" \
    -e "s#^DATABASE_URL=.*#DATABASE_URL=$DATABASE_URL#" \
    -e "s#^STATE_DIR=.*#STATE_DIR=$STATE#" \
    -e "s#^WEB_ROOT=.*#WEB_ROOT=$WORK/www/lampdesigner-ci#" \
    -e "s#^MIN_FREE_MB=.*#MIN_FREE_MB=1000#" \
    "$ROOT/deploy/instances/lampdesigner.env.example" >"$INST"
echo "BACKUP_DIR=$WORK/backups" >>"$INST"
chmod 600 "$INST"
install -d -m 755 "$STATE"
install -d -m 700 "$STATE/keys"
KEY="$(head -c 32 /dev/urandom | base64)"
printf '%s\n' "$KEY" >"$STATE/keys/master.key"
chmod 600 "$STATE/keys/master.key"
SSO_SECRET="Ci-Sso-$(head -c 12 /dev/urandom | od -An -tx1 | tr -d ' \n')"
printf 'PUBLIC_URL=https://lampdesigner-ci.invalid\nSSO_CLIENT_ID=lampdesigner-ci\nSSO_CLIENT_SECRET=%s\n' "$SSO_SECRET" >"$STATE/env"
chmod 600 "$STATE/env"

echo "== Archiv (wie reusable-deploy.yml)"
COMMIT="$(git -C "$ROOT" rev-parse HEAD)"
echo "$COMMIT" >"$ROOT/.deploy-commit"
printf '%s\n' node_modules .git .github '.env' '.env.*' '*.keystore' '*.jks' '*.pem' release.tar.gz \
  branding apps/web/src apps/web/node_modules >"$WORK/exclude.txt"
tar -czf "$WORK/release.tar.gz" -C "$ROOT" --exclude-from="$WORK/exclude.txt" .
rm -f "$ROOT/.deploy-commit"
ls -lh "$WORK/release.tar.gz"

echo "== Trockenlauf"
bash "$REL" --instance-file "$INST" --archive "$WORK/release.tar.gz" --commit "$COMMIT" --dry-run
[ ! -e "$STATE/releases/$COMMIT" ] || fail "Trockenlauf hat etwas angelegt"

echo "== erstes Release"
bash "$REL" --instance-file "$INST" --archive "$WORK/release.tar.gz" --commit "$COMMIT" 2>&1 | tee "$WORK/release1.log"
[ "$(readlink "$STATE/current")" = "releases/$COMMIT" ] || fail "current zeigt nicht auf $COMMIT"
pm2 jlist | node -e '
  let s=""; process.stdin.on("data",d=>s+=d).on("end",()=>{
    const p = JSON.parse(s).find((x) => x.name === "lampdesigner-ci-api");
    if (!p || p.pm2_env.status !== "online") process.exit(1);
    if (!String(p.pm2_env.pm_cwd).startsWith(process.argv[1])) process.exit(2);
    const env = JSON.stringify(p.pm2_env);
    if (env.includes("postgres:postgres")) process.exit(3);
    if (env.includes(process.argv[2])) process.exit(4);
    if (env.includes(process.argv[3])) process.exit(5);
  });' "$STATE/" "$KEY" "$SSO_SECRET" || fail "lampdesigner-ci-api nicht aus dem Release, nicht online oder Geheimnisse in der pm2-Env (Exit $?)"
[ "$(readlink "$WORK/www/lampdesigner-ci")" = "$STATE/current/apps/web/dist" ] || fail "WEB_ROOT ist kein Symlink auf current"
[ -f "$WORK/www/lampdesigner-ci/index.html" ] || fail "Web-App fehlt unter WEB_ROOT"
curl -fsS "$API/v1/health" | grep -q '"ok":true' || fail "Health"
curl -fsS "$API/health" | grep -q '"ok":true' || fail "Health ohne Präfix (Host-Check)"
curl -fsS "$API/v1/health/ready" | grep -q '"db":{"ok":true}' || fail "Health/ready ohne Datenbank"
if ss -ltnH | awk '{print $4}' | grep -E ":$PORT\$" | grep -vE '^(127\.0\.0\.1|\[::1\]):'; then fail "API lauscht nicht nur auf 127.0.0.1"; fi

echo "== Altbestand, Anmeldung nur über das zentrale Konto, STL"
TOTAL="$(curl -fsS "$API/v1/lamps?limit=1" | json .total)"
[ "$TOTAL" -ge 50 ] || fail "Galerie hat $TOTAL Lampen"
ls "$STATE/storage/previews" | grep -q '\.jpg$' || fail "Vorschaubilder nicht in STATE_DIR/storage"
CODE="$(curl -sS -o /dev/null -w '%{http_code}' -H 'Content-Type: application/json' \
  -d '{"email":"altbestand@lampdesigner.invalid","password":"egal-egal-egal"}' "$API/v1/auth/login")"
[ "$CODE" = 403 ] || fail "lokale Anmeldung ist nicht gesperrt ($CODE)"
LOGIN="$(curl -sS -o /dev/null -w '%{http_code}' "$API/v1/auth/login?next=/")"
case "$LOGIN" in 302|503) ;; *) fail "SSO-Login fehlt ($LOGIN)" ;; esac
ID="$(curl -fsS "$API/v1/lamps?limit=1" | json '.lamps[0].id')"
curl -fsS -o "$WORK/lampe.stl" "$API/v1/lamps/$ID/stl" || fail "STL"
[ "$(stat -c %s "$WORK/lampe.stl")" -gt 1000 ] || fail "STL zu klein"

echo "== INSTALL_FILTER (@lampdesigner/api...): nur Laufzeit-Pakete"
R="$STATE/current"
[ -d "$R/apps/api/node_modules/fastify" ] || fail "API-Abhängigkeiten fehlen"
[ -e "$R/veit-framework/packages/db/node_modules/pg" ] || fail "pg für veit-db-migrate fehlt"
[ ! -e "$R/apps/web/node_modules" ] || fail "Web-App-Pakete installiert (Filter greift nicht)"
[ ! -e "$R/apps/api/node_modules/typescript" ] || fail "devDependencies installiert (--prod greift nicht)"

echo "== zweites Release, dann Rollback"
bash "$REL" --instance-file "$INST" --archive "$WORK/release.tar.gz" --commit "second-$COMMIT" 2>&1 | tee "$WORK/release2.log"
[ "$(readlink "$STATE/current")" = "releases/second-$COMMIT" ] || fail "zweites Release nicht aktiv"
bash "$REL" --instance-file "$INST" --rollback
[ "$(readlink "$STATE/current")" = "releases/$COMMIT" ] || fail "Rollback nicht auf $COMMIT"
curl -fsS "$API/v1/health/ready" >/dev/null || fail "API nach Rollback"
bash "$REL" --instance-file "$INST" --status

echo "Release-Test: alles ok"
