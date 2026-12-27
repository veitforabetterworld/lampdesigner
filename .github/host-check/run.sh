#!/bin/bash
# Speicherplatz des Hosts, nur lesend (.github/workflows/host-check.yml).
set -uo pipefail
h() { printf '\n== %s\n' "$1"; }
P="nice -n 19 ionice -c3"
h "Platz"; df -h /
h "Ordner ab 2 GB"; timeout 110 $P du -xh --threshold=2G --max-depth=5 / 2>/dev/null | sort -rh | head -50
h "Dateien ab 1 GB"; timeout 50 $P find / -xdev -type f -size +1G -printf '%s\t%TY-%Tm-%Td %TH:%TM\t%p\n' 2>/dev/null | sort -rn | head -30 | numfmt --field=1 --to=iec
h "Gelöscht, aber noch offen"; timeout 15 find /proc/[0-9]*/fd -lname '*(deleted)' -size +100M -printf '%p %l\n' 2>/dev/null | head
exit 0
