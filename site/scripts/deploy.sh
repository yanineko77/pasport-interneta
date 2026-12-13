#!/usr/bin/env bash
# Deploy the static passport site to the local nginx root on the agent VPS.
# Run from anywhere; uses sudo install (never shell redirection into /srv).
set -euo pipefail

SRC="$(cd "$(dirname "$0")/.." && pwd)"
DST=/srv/passport-site

sudo install -d -m 755 "$DST/assets"
for f in index.html template-ru.html template-en.html; do
  sudo install -m 644 "$SRC/$f" "$DST/$f"
done
sudo install -m 644 "$SRC/assets/global.png" "$DST/assets/global.png"
sudo nginx -t
sudo systemctl reload nginx
echo "deployed: https://passport.87-251-76-226.sslip.io/"
