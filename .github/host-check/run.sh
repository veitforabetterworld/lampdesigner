date; cat /root/tl-test.log; systemctl is-active tl-test veit-translate; journalctl -u veit-translate --since -20min --no-pager | grep -E "systemd\[" | tail -12 | cut -c1-150
cd /; runuser -u postgres -- psql -qAt -d account -c "select count(*),count(*) filter (where failed_at is not null) from konto_i18n_queue" -c "select app,locale,count(*) from konto_i18n_translations where origin='machine' group by 1,2"
# Sun Dec 27 17:11:15 UTC 2026
