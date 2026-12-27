#!/bin/bash
# Zustand des Hosts, nur lesend (.github/workflows/host-check.yml).
set -uo pipefail
S=(); [ "$(id -u)" -eq 0 ] || S=(sudo -n)
h() { printf '\n== %s\n' "$1"; }
h "Host"; id -un; uptime; "${S[@]}" true && echo "root-Rechte: ja" || echo "root-Rechte: nein"
h "Platz"; df -h / /var /srv /tmp 2>/dev/null; df -i / ; free -h
h "Cluster"; pg_lsclusters
h "systemd"; systemctl status 'postgresql*' --no-pager -l -n 0
h "Journal postgresql"; "${S[@]}" journalctl -u 'postgresql@*' -n 40 --no-pager
h "Letzte Zeilen des Postgres-Logs (nur Servermeldungen)"
for f in $("${S[@]}" sh -c 'ls -t /var/log/postgresql/*.log | head -3'); do
  echo "-- $f"
  "${S[@]}" tail -n 400 "$f" | grep -E 'LOG:|FATAL:|PANIC:|HINT:' | grep -vE 'statement:|duration:|parameters:' | tail -n 40 | cut -c1-300
done
h "Port 5432"; ss -ltn | grep -E ':543[0-9]' || echo "niemand lauscht"
h "Kernel: OOM, Datenträger"; "${S[@]}" journalctl -k -n 5000 --no-pager | grep -iE 'out of memory|oom-kill|I/O error|EXT4-fs|nvme.*(error|timeout)|mmc.*error|read-only|under-?voltage' | tail -n 25
h "Paketänderungen"; "${S[@]}" sh -c 'grep -hE " (upgrade|install|remove|purge) (postgresql|libpq|libssl|openssl|libicu)" /var/log/dpkg.log /var/log/dpkg.log.1 2>/dev/null' | tail -n 20
h "pm2"; pm2 jlist 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{for(const p of JSON.parse(s.slice(s.indexOf("[{"))))console.log(p.name,p.pm2_env.status,"restarts="+p.pm2_env.restart_time)})'
exit 0
