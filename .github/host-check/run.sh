# Nur lesen: Hat ein normales Konto auf dem Host eingerichteten Git-Zugang?
for u in $(awk -F: '$3==0||($3>=1000&&$3<60000){print $1}' /etc/passwd); do
  h=$(getent passwd "$u" | cut -d: -f6); [ -d "$h" ] || continue
  echo "== $u"
  runuser -u "$u" -- env HOME="$h" sh -c 'cd "$HOME" 2>/dev/null || cd /; command -v gh >/dev/null && gh auth status 2>&1 | grep -v -i "token:" ; echo "helper: $(git config --global --get-all credential.helper 2>/dev/null | sed "s/ .*//")"; GIT_TERMINAL_PROMPT=0 timeout 10 git ls-remote --heads https://github.com/veitforabetterworld/veit-konto.git deploy >/dev/null 2>&1 && echo "https: Zugriff" || echo "https: kein Zugriff"; timeout 10 ssh -o BatchMode=yes -o StrictHostKeyChecking=yes -T git@github.com 2>&1 | head -2'
done
# Sun Dec 27 19:45:16 UTC 2026
