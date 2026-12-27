grep -aA30 "== repack" /root/tl-bench.log | grep -aE "^==|prompt/s|^anon|MemAv|^FERTIG" | head -14; systemctl is-active tl-bench2; free -m; systemctl status veit-translate --no-pager | head -5
# Sun Dec 27 14:50:35 UTC 2026
