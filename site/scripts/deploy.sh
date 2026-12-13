#!/usr/bin/env bash
# Deploy the static passport site to the local nginx root on the agent VPS.
# Run from anywhere; uses sudo install (never shell redirection into /srv).
set -euo pipefail

SRC="$(cd "$(dirname "$0")/.." && pwd)"
DST=/srv/passport-site

# Приложение — один самодостаточный файл: движок, данные и оба макета вшиты телом.
# Никаких шаблонов и ассетов рядом не нужно, запросов при выдаче паспорта нет.
sudo install -d -m 755 "$DST"
sudo install -m 644 "$SRC/dist/index.html" "$DST/index.html"
sudo nginx -t
sudo systemctl reload nginx
echo "deployed: https://passport.87-251-76-226.sslip.io/"
