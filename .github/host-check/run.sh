set -u
U=/etc/systemd/system; B=/root/veit-translate-units-backup; mkdir -p $B; cp -an $U/veit-translate.service $U/veit-translate-proxy.service $B/
date; uptime; free -m | sed -n 2,3p; df -h /srv | tail -1
echo "== vorher"; grep -nE "ExecCondition|ExecStartPre|TimeoutStartSec|Requires|BindsTo" $U/veit-translate.service $U/veit-translate-proxy.service
sed -i -E "s#^ExecCondition=(/bin/sh -c .*)flock -n #ExecStartPre=\1flock -w 7200 #; s/^TimeoutStartSec=330$/TimeoutStartSec=7530/" $U/veit-translate.service
sed -i -E "s/^Requires=veit-translate.service veit-translate-proxy.socket$/BindsTo=veit-translate.service\nRequires=veit-translate-proxy.socket/" $U/veit-translate-proxy.service
echo "== nachher"; grep -nE "ExecCondition|ExecStartPre|TimeoutStartSec|Requires|BindsTo" $U/veit-translate.service $U/veit-translate-proxy.service
systemd-analyze verify $U/veit-translate.service $U/veit-translate-proxy.service 2>&1 | grep translate | head -5
systemctl daemon-reload
systemctl stop veit-translate-proxy.service; systemctl restart veit-translate-proxy.socket
systemctl is-active veit-translate-proxy.socket veit-translate-proxy.service veit-translate.service
flock -n /srv/gh-runner/.ci-job.lock true && echo "Sperre frei" || echo "CI-Job läuft"
T0=$(date +%s); curl -sS -m 50 -H 'content-type: application/json' -d '{"q":["Save changes?"],"source":"en","target":"fr","format":"text"}' http://127.0.0.1:5005/translate; echo " nach $(( $(date +%s)-T0 )) s"
systemctl is-active veit-translate-proxy.service veit-translate.service; docker ps --format '{{.Names}} {{.Status}}' | grep translate
