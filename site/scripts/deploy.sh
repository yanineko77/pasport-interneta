#!/usr/bin/env bash
# Deploy the static passport site to the local nginx root on the agent VPS.
# Run from anywhere; uses sudo install (never shell redirection into /srv).
set -euo pipefail

SRC="$(cd "$(dirname "$0")/.." && pwd)"
DST=/srv/passport-site
URL="https://pasport-interneta.87-251-76-226.sslip.io/"
# --beta: staging-каталог на пути /beta/ (P6). Прод при этом не трогается;
# откат беты — просто не деплоить, откат прода — передеплой без флага.
if [ "${1:-}" = "--beta" ]; then
  DST=/srv/passport-site-beta
  URL="https://pasport-interneta.87-251-76-226.sslip.io/beta/"
fi

# Приложение — один самодостаточный файл: движок, данные и оба макета вшиты телом.
# Никаких шаблонов и ассетов рядом не нужно, запросов при выдаче паспорта нет.
sudo install -d -m 755 "$DST"
sudo install -m 644 "$SRC/dist/index.html" "$DST/index.html"
sudo nginx -t
sudo systemctl reload nginx
echo "deployed: $URL"
