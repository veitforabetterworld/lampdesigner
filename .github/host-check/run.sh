for i in $(seq 60); do grep -q "^ENDE" /root/branch-weg.log && break; sleep 2; done
grep -v "one-time code" /root/branch-weg.log; systemctl is-active branch-weg; ls -d /root/.branch-weg 2>&1; ls /root/.config/gh 2>&1
# Sun Dec 27 19:53:37 UTC 2026
