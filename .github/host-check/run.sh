for p in api/v1/health api/v1/health/ready loading.svg ""; do printf '%s ' "/$p"; curl -s -m 15 -o /dev/null -w '%{http_code} %{size_download} %{time_total}\n' https://mapvesa.plenivo.de/$p; done
curl -s -m 15 https://mapvesa.plenivo.de/loading.svg | head -c 200; echo
pm2 jlist | python3 -c 'import json,sys
for p in json.load(sys.stdin):
  if p["name"].startswith("mapvesa"): print(p["name"],p["pm2_env"]["status"],p["pm2_env"]["restart_time"],p["monit"])'
tail -3 /srv/veit/mapvesa/releases.log; pm2 logs mapvesa-api --lines 15 --nostream 2>&1 | tail -20 | cut -c1-200
ls -la /srv/gh-runner/.ci-job.lock; which flock ionice; du -sh /srv/veit/mapvesa/*
grep -rn "srv/veit" /etc/systemd/system/*backup* /usr/local/bin/*backup* /usr/local/sbin/*backup* 2>/dev/null | head
systemctl list-timers --all --no-pager | cut -c1-150 | head -30
