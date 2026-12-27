#!/bin/bash
# Verlauf des Übersetzers, nur lesend (.github/workflows/host-check.yml).
set -uo pipefail
h() { printf '\n== %s\n' "$1"; }
J="journalctl --no-pager -o short-iso --since 2026-12-14"
h "Starts/Stopps ohne Ablehnungen"; $J -u veit-translate.service -u veit-translate-proxy.service -u veit-translate-proxy.socket _PID=1 | cut -c1-200 | tail -45
h "Ablehnungen je Tag"; $J -u veit-translate-proxy.service | grep 'Connection refused' | cut -c1-10 | sort | uniq -c
h "Units"; systemctl cat veit-translate.service veit-translate-proxy.service | grep -vE '^#'
systemctl show veit-translate-proxy.service -p ActiveEnterTimestamp,NRestarts; systemctl --version | head -1
h "CI-Hook"; grep -rn -i 'translate' /srv/gh-runner/*.sh /srv/gh-runner/hooks /usr/local/bin/veit-gh* /etc/sudoers.d 2>/dev/null | cut -c1-240 | head
h "Tempo"
DB=$(sudo -u postgres psql -Atc "select datname from pg_database where not datistemplate" | while read -r d; do [ "$(sudo -u postgres psql -At -d "$d" -c "select to_regclass('konto_i18n_queue') is not null")" = t ] && echo "$d"; done | head -1)
q() { sudo -u postgres env PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=15000' psql -At -F' | ' -d "$DB" -c "$1"; }
q "select date_trunc('second',updated_at), locale, count(*), sum(length(text)) from konto_i18n_translations where origin='machine' group by 1,2 order by 1"
q "select count(*), sum(length(k.en)) from konto_i18n_queue q join konto_i18n_keys k using (app,key)"
exit 0
