#!/bin/bash
# Absturzursache eingrenzen, nur lesend (.github/workflows/host-check.yml).
set -uo pipefail
h() { printf '\n== %s\n' "$1"; }
D=/srv/veit/hochwasserdienst/releases/81dd7c4d9a2079eeae439e3bfb472f1ee1680218
h "Platz"; df -h / | tail -1; ls -la --time-sort=yes "$D"/core.* 2>/dev/null || ls -lat "$D"/core.*
h "Prozesse"
pm2 jlist 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{for(const p of JSON.parse(s.slice(s.indexOf("[{"))))if(/hochwasser|plenivo|account/.test(p.name))console.log(p.name,p.pm2_env.status,p.pm2_env.restart_time,"up_s="+Math.round((Date.now()-p.pm2_env.pm_uptime)/1000),Math.round(p.monit.memory/1048576)+"MB","cwd="+p.pm2_env.pm_cwd,"script="+p.pm2_env.pm_exec_path,"interp="+p.pm2_env.exec_interpreter,"maxmem="+p.pm2_env.max_memory_restart,"err="+p.pm2_env.pm_err_log_path)})'
h "Abbilder"; command -v gdb file eu-stack
for f in "$D"/core.*; do
  file "$f" 2>/dev/null | cut -c1-400
  exe="$(file "$f" 2>/dev/null | sed -n "s/.*execfn: '\([^']*\)'.*/\1/p")"
  echo "exe=$exe"
  command -v gdb >/dev/null && [ -n "$exe" ] && timeout 40 gdb -nx -batch -ex 'info threads' -ex 'bt 25' "$exe" "$f" 2>/dev/null | grep -vE '^\[New LWP' | sed 's/([^)]*=[^)]*)/(…)/g' | tail -60 | cut -c1-220
done
h "Logs"
for e in $(pm2 jlist 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{for(const p of JSON.parse(s.slice(s.indexOf("[{"))))if(/hochwasserdienst/.test(p.name))console.log(p.pm2_env.pm_err_log_path+"\n"+p.pm2_env.pm_out_log_path)})' | sort -u); do
  [ -s "$e" ] || continue; echo "-- $e $(stat -c %s "$e")"
  tail -c 60000000 "$e" | grep -iE 'heap|fatal|abort|segfault|signal|panicked|terminate|core dumped|free\(\)|malloc|Assertion|native stack|v8::|node::' | cut -c1-200 | sort | uniq -c | sort -rn | head -14
done
h "pm2-Log"; grep -E 'hochwasserdienst' /root/.pm2/pm2.log | grep -E '2026-12-2[23]' | grep -oE 'App \[[^]]*\].*exited.*' | sed 's/:[0-9]*\]/]/' | sort | uniq -c | sort -rn | head -12
h "Neustart 23.12."; last -x -n 8 2>/dev/null | head -8; uptime -s
h "coredump-Einstellungen"; cat /proc/sys/kernel/core_pattern; ulimit -c; grep -rn core /etc/security/limits.conf /etc/security/limits.d /etc/sysctl.d /etc/systemd/system/pm2* 2>/dev/null | grep -v ':#' | head
h "Runner"; systemctl list-units 'veit-gh-runner*' --all --no-pager --plain | head -14
exit 0
