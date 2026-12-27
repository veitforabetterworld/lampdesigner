#!/bin/bash
# Ablauf vor einem Absturz und Datenmengen, nur lesend (.github/workflows/host-check.yml).
set -uo pipefail
h() { printf '\n== %s\n' "$1"; }
L=/root/.pm2/logs/hochwasserdienst-ingestion
h "Abstürze seit dem Start"; grep -a 'ingestion.*SIGABRT' /root/.pm2/pm2.log | tail -5; grep -a FATAL $L-error-8.log | tail; date
h "Ausgabe vor dem letzten Absturz"
grep -a '^2026-12-27T13:4' $L-out-8.log | grep -vE 'DatabaseError|ECONNREFUSED' | sed -E 's/"stack":"[^"]*"//; s/"service":"ingestion",?//; s/"level":[0-9]+,"time":[0-9]+,//' | cut -c1-210 | tail -90
h "Abstürze je Tag"; for f in $L-error-8.log*; do case "$f" in *.gz) zcat "$f";; *) cat "$f";; esac; done | grep -a FATAL | cut -c1-10 | sort | uniq -c
h "Speicher jetzt"; for i in 1 2 3; do P=$(pm2 pid hochwasserdienst-ingestion); echo "$P $(ps -o etimes=,rss= -p "$P")"; sleep 8; done
h "Datenmenge (nur lesend)"
U="$(sed -n 's/^DATABASE_URL=//p' /etc/veit/hochwasserdienst/instance.env | tr -d "\"'")"
PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=40000' psql "$U" -X -P pager=off <<'SQL'
SELECT relname, reltuples::bigint, pg_size_pretty(pg_total_relation_size(oid)) FROM pg_class WHERE relkind='r' AND relname ~ 'measurement|rating|station' ORDER BY pg_total_relation_size(oid) DESC LIMIT 14;
SELECT count(*) AS stationen, count(*) FILTER (WHERE has_discharge) AS mit_q FROM stations;
SQL
exit 0
