#!/bin/bash
# Runner und Überwachung, nur lesend (.github/workflows/host-check.yml).
set -uo pipefail
h() { printf '\n== %s\n' "$1"; }
h "Runner"; systemctl list-units --all --no-pager --plain 'veit-gh-runner@*' ; systemctl list-unit-files --no-pager 'veit-gh*'
for r in /srv/gh-runner/*/; do n=$(basename "$r"); echo "$n registriert=$([ -f "$r/.runner" ] && echo ja || echo nein) enabled=$(systemctl is-enabled veit-gh-runner@$n 2>&1) active=$(systemctl is-active veit-gh-runner@$n)"; done
for n in veit-konto hochwasserdienst; do echo "-- $n"; journalctl -u veit-gh-runner@$n -n 25 --no-pager 2>/dev/null | cut -c1-220; ls -t /srv/gh-runner/$n/_diag/Runner_*.log 2>/dev/null | head -1 | xargs -r tail -n 12 | cut -c1-240; done
h "Überwachung"; systemctl list-timers --all --no-pager 'veit*' ; systemctl is-enabled veit-health.timer
if [ -f /etc/veit/health.env ]; then ( . /etc/veit/health.env; for v in ALERT_WEBHOOK_URL HEARTBEAT_URL; do [ -n "${!v:-}" ] && echo "$v gesetzt" || echo "$v LEER"; done; echo "warn=${DISK_WARN_PCT:-85} pfade=${DISK_PATHS:-/} health=${HEALTH_URLS:-}" ); else echo "health.env fehlt"; fi
cat /var/lib/veit-health/active 2>/dev/null
journalctl -t veit-health --no-pager --since 2026-12-19 2>/dev/null | grep -iE 'Platte|ingestion|Webhook|fehlgeschlagen' | cut -c1-200 | sed -n '1,6p;$p'
h "sysctl.d"; ls /etc/sysctl.d; ls /etc/systemd/system/pm2-root.service.d 2>/dev/null
h "Stabil?"; df -h / | tail -1; grep -a 'ingestion.*SIGABRT' /root/.pm2/pm2.log | tail -3; pm2 jlist | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{for(const p of JSON.parse(s.slice(s.indexOf("[{"))))console.log(p.name,p.pm2_env.status,p.pm2_env.restart_time,Math.round((Date.now()-p.pm2_env.pm_uptime)/1000)+"s")})'
exit 0
