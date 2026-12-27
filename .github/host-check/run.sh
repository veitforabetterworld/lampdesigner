date; journalctl -u veit-translate -u veit-translate-proxy.service -u veit-translate-proxy.socket --since "17:35" --no-pager -o short | grep -E "systemd\[|wait|frei" | cut -c1-170 | tail -40
echo; journalctl --since "17:40" --no-pager | grep -iE "Running job|completed with|CI-Sperre|Job .* " | cut -c1-170 | tail -20
ls -t /srv/gh-runner/*/_diag/Worker_* 2>/dev/null | head -6 | xargs ls -la --time-sync 2>/dev/null; ls -lat /srv/gh-runner/*/_diag/Worker_* | head -6 | cut -c20-200
cd /; runuser -u postgres -- psql -qAt -d account -c "select count(*),min(next_at),max(next_at) from konto_i18n_queue where next_at>now()" -c "select count(distinct (hash,locale)) from konto_i18n_queue" -c "select left(last_error,60),max(next_at) from konto_i18n_queue where last_error is not null group by 1"
cat /proc/locks | grep -c FLOCK; fuser -v /srv/gh-runner/.ci-job.lock 2>&1 | head
