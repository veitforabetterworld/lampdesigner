#!/bin/bash
# Absturzabbilder dauerhaft abschalten, die zwei ausgewerteten löschen (.github/workflows/host-check.yml).
set -uo pipefail
F=/etc/sysctl.d/90-veit-no-coredumps.conf
[ -e "$F" ] && { echo "$F gibt es schon:"; cat "$F"; } || printf '%s\n' \
  '# Keine Absturzabbilder: eine Neustartschleife hat damit im Dezember 2026 die Platte gefüllt (PostgreSQL stand).' \
  '# Zum Untersuchen eines Absturzes vorübergehend: sysctl -w kernel.core_pattern=core' \
  'kernel.core_pattern=|/bin/false' > "$F"
chmod 644 "$F"; sysctl -p "$F"; echo "aktiv: $(cat /proc/sys/kernel/core_pattern)"
grep -rn core_pattern /etc/sysctl.conf /etc/sysctl.d /usr/lib/sysctl.d /run/sysctl.d 2>/dev/null
D=/srv/veit/hochwasserdienst/releases/81dd7c4d9a2079eeae439e3bfb472f1ee1680218
for f in "$D/core.3992" "$D/core.1851260"; do [ -f "$f" ] && rm -- "$f" && echo "gelöscht: ${f##*/}"; done
echo "weitere Abbilder:"; timeout 60 find /srv/veit /root -xdev -type f -regextype posix-extended -regex '.*/core\.[0-9]+' -size +1M -printf '%s %p\n' 2>/dev/null | head
df -h / | tail -1
exit 0
