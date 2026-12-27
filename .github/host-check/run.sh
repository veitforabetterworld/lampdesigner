exec 2>&1; df -h / | tail -1; cd /var/lib/docker/volumes; now=$(date +%s); n=0; k=0
for v in $(docker volume ls -qf dangling=true); do c=$(stat -c %W $v); [ $((now-c)) -gt 3600 ] || continue
g=$(ls -d $v/_data/global $v/_data/*/docker/global 2>/dev/null | head -1)
if [ -n "$g" ]; then m=$(stat -c %Y $g/pg_control); [ $((m-c)) -lt 900 ] || { k=$((k+1)); continue; }; elif [ "$(find $v/_data -type f | wc -l)" != 0 ]; then k=$((k+1)); continue; fi
docker volume rm $v >/dev/null && n=$((n+1)); done; echo "Volumes gelöscht $n, behalten $k"
docker image prune -f | tail -1; docker images --format '{{.Repository}}:{{.Tag}}' | tr '\n' ' '; echo
apt-get clean; rm -rf /root/veit-translate-units-backup /root/setup-translate.sh; systemctl reset-failed 'veit-idle-plenivo-dev-wake@*'; timeout 40 systemctl start man-db
H=$(ls /srv/gh-runner/hooks/job-started.sh /usr/local/lib/*/job-started.sh 2>/dev/null; find /srv/gh-runner /opt /usr/local -maxdepth 4 -name job-started.sh 2>/dev/null); H=$(echo "$H" | sort -u | head -1); echo "Hook $H"
if [ -f "$H" ] && ! grep -q "volume prune" "$H"; then python3 - "$H" <<'P'
import sys
p=sys.argv[1]; s=open(p).read(); assert s.rstrip().endswith("exit 0")
i=s.rstrip().rindex("exit 0")
s=s[:i]+'''# Der Runner löscht Service-Container (Postgres) ohne ihre Volumes, rund 60 MB je Lauf. Unter der Sperre läuft kein anderer
# Job; ohne --all trifft es nur namenlose Volumes ohne Container.
docker volume prune -f >/dev/null 2>&1 || true
'''+s[i:]
open(p,"w").write(s)
P
fi; bash -n "$H" && tail -9 "$H"
systemctl --failed --no-legend | awk '{print $2}'; docker volume ls -q | wc -l; docker ps --format '{{.Names}} {{.Status}}'; df -h / | tail -1
for u in account.plenivo.de plenivo.de; do curl -s -m 8 -o /dev/null -w "$u %{http_code}\n" https://$u/; done
