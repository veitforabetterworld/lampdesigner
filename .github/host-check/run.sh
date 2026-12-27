#!/bin/bash
# Stand des Übersetzers, nur lesend (.github/workflows/host-check.yml).
set -uo pipefail
h() { printf '\n== %s\n' "$1"; }
DB=$(sudo -u postgres psql -Atc "select datname from pg_database where not datistemplate" | while read -r d; do [ "$(sudo -u postgres psql -At -d "$d" -c "select to_regclass('konto_i18n_queue') is not null")" = t ] && echo "$d"; done | head -1)
q() { sudo -u postgres env PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=15000' psql -At -F' | ' -d "$DB" -c "$1"; }
h "Tabellen"; q "\d konto_i18n_queue"; q "\d konto_i18n_translations"
h "Warteschlange je App/Sprache"; q "select app, locale, count(*), min(attempts), max(attempts) from konto_i18n_queue group by 1,2 order by 1,2"
h "Fehler"; q "select left(last_error,140), count(*) from konto_i18n_queue group by 1 order by 2 desc limit 8"
h "Zuletzt geschrieben"; q "select app, locale, count(*), min(updated_at), max(updated_at) from konto_i18n_translations group by 1,2 order by 5 desc limit 12"
h "Container"; docker inspect veit-translate --format '{{.State.Status}} oom={{.State.OOMKilled}} exit={{.State.ExitCode}} start={{.State.StartedAt}} ende={{.State.FinishedAt}} mem={{.HostConfig.Memory}} {{.Config.Image}}'
docker logs --tail 25 veit-translate 2>&1 | cut -c1-200
du -sh /srv/veit/translate/data; find /srv/veit/translate/data -maxdepth 5 -type d -path '*packages/*' -printf '%f\n' | head -30
h "Dienste"; systemctl is-active veit-translate-proxy.socket veit-translate-proxy.service veit-translate.service docker
systemctl show veit-translate.service veit-translate-proxy.socket -p Id,Result,ActiveState,ConditionResult,ExecMainStatus
journalctl -u veit-translate.service -u veit-translate-proxy.service -u veit-translate-proxy.socket --no-pager --since 2026-12-14 -o short-iso | grep -v 'docker\[' | cut -c1-190 | tail -30
journalctl -k --no-pager --since 2026-12-14 -o short-iso | grep -iE 'oom|killed process' | cut -c1-200 | tail -6
h "Sperre"; ls -l /srv/gh-runner/.ci-job.lock; flock -n /srv/gh-runner/.ci-job.lock true && echo frei || echo belegt
h "account-api"; ls -la /root/.pm2/logs/account-api-*; tail -n 4000 /root/.pm2/logs/account-api-error.log | grep -i i18n | cut -c1-260 | tail -12
free -m | head -2; uptime
exit 0
