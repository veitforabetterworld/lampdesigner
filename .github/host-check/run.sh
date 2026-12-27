docker ps -a --filter ancestor=libretranslate/libretranslate:v1.7.3 --format '{{.Names}}'; docker rmi libretranslate/libretranslate:v1.7.3 2>&1 | tail -1
exec 2>/dev/null
echo "## disk"; df -h / | tail -1; timeout 40 du -xh --max-depth=2 / | sort -h | tail -32
echo "## docker"; docker system df; docker images --format '{{.Repository}}:{{.Tag}} {{.ID}} {{.Size}} {{.CreatedSince}}'; docker ps -a --format '{{.Names}} | {{.Image}} | {{.Status}}'; docker volume ls -q | cut -c1-60; docker network ls --format '{{.Name}}' | tr '\n' ' '
echo "## srv"; timeout 25 du -h --max-depth=2 /srv/veit /srv/gh-runner | sort -h | tail -45
echo "## releases"; for d in /srv/veit/*/releases; do echo "$d $(ls $d | wc -l) aktuell $(readlink $(dirname $d)/current | sed 's/.*\///' | cut -c1-10)"; done
echo "## rest"; journalctl --disk-usage; du -sh /var/cache/apt /tmp /var/tmp /root /var/lib/systemd/coredump /home/*; ls -la /root | cut -c1-140; find / -xdev \( -name 'core.[0-9]*' -o -name '*.part' -o -name '*.core' \) -size +10M -exec ls -la {} \; ; systemctl --failed --no-legend; apt-get -s autoremove | grep ^Remv | wc -l
