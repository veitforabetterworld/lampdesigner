#!/bin/bash
# Einmalige Reparatur: Absturzabbilder eines Releases löschen (die 2 neuesten bleiben), PostgreSQL und Dienste starten.
set -uo pipefail
h() { printf '\n== %s\n' "$1"; }
die() { echo "ABBRUCH: $1"; exit 1; }
[ "$(id -u)" -eq 0 ] || die "nicht root"
D=/srv/veit/hochwasserdienst/releases/81dd7c4d9a2079eeae439e3bfb472f1ee1680218
[ -d "$D" ] && [ ! -L "$D" ] || die "Ordner fehlt"

h "Neue Absturzabbilder aus (bis zum Neustart)"
echo "vorher: $(cat /proc/sys/kernel/core_pattern)"
sysctl -w 'kernel.core_pattern=|/bin/false' || die "core_pattern nicht gesetzt"

h "Absturzabbilder"
open="$(find /proc/[0-9]*/fd -lname "$D/core.*" -printf '%l\n' 2>/dev/null | sort -u)"
mapfile -t F < <(find "$D" -maxdepth 1 -type f -regextype posix-extended -regex '.*/core\.[0-9]+' -printf '%T@ %p\n' | sort -rn | cut -d' ' -f2-)
echo "gefunden: ${#F[@]}"; n=0; skip=0; keep=0
for f in "${F[@]}"; do
  # ELF mit e_type 4 (ET_CORE) oder leer/abgeschnitten (Platte voll) mit 0 Byte
  m="$(od -An -tx1 -N18 "$f" | tr -d ' \n')"
  if [ -s "$f" ] && ! [[ "$m" =~ ^7f454c46.{24}0400$ ]]; then echo "kein Abbild, bleibt: $f"; skip=$((skip+1)); continue; fi
  if grep -qxF -- "$f" <<<"$open"; then echo "in Benutzung, bleibt: $f"; skip=$((skip+1)); continue; fi
  if [ -s "$f" ] && [ "$keep" -lt 2 ]; then keep=$((keep+1)); echo "behalten: $f"; continue; fi
  rm -- "$f" && n=$((n+1))
done
echo "gelöscht: $n, behalten: $keep, übersprungen: $skip"
df -h /
free="$(df --output=avail -BG / | tail -1 | tr -dc 0-9)"
[ "$free" -ge 20 ] || die "nur $free GB frei, PostgreSQL nicht gestartet"

h "PostgreSQL"
L=/var/log/postgresql/postgresql-17-main.log
before="$(stat -c %s "$L" 2>/dev/null || echo 0)"
systemctl reset-failed postgresql@17-main
timeout 60 systemctl start postgresql@17-main; echo "start: $?"
ok=0; for _ in $(seq 1 15); do pg_isready -q -h 127.0.0.1 -p 5432 && { ok=1; break; }; sleep 2; done
pg_lsclusters
new="$(tail -c +"$((before+1))" "$L" 2>/dev/null)"
grep -vE 'statement:|STATEMENT|ANWEISUNG' <<<"$new" | head -25
[ "$ok" = 1 ] || die "PostgreSQL nimmt keine Verbindungen an, Dienste nicht angefasst"
if grep -qiE 'PANIC|invalid page|could not read block|corrupt|beschädigt|ungültige Seite' <<<"$new"; then die "Datenfehler im Log, Dienste nicht angefasst"; fi

h "Dienste"
names() { pm2 jlist 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{for(const p of JSON.parse(s.slice(s.indexOf("[{"))))console.log(p.name,p.pm2_env.status.replace(/ /g,"_"),p.pm2_env.restart_time)})'; }
mapfile -t R < <(names | awk '$1=="account-api"||$1=="account-zitadel"||$2=="waiting_restart"||$2=="errored"||$3>1000{print $1}' | sort -u)
echo "neu gestartet werden: ${R[*]}"
[ "${#R[@]}" -gt 0 ] && timeout 60 pm2 restart "${R[@]}" >/dev/null 2>&1; echo "pm2: $?"
for u in http://127.0.0.1:3072/debug/ready http://127.0.0.1:3070/v1/health/ready; do
  for _ in $(seq 1 12); do c="$(curl -s -m 4 -o /dev/null -w '%{http_code}' "$u")"; [ "$c" = 200 ] && break; sleep 2; done; echo "$u $c"
done
names
exit 0
