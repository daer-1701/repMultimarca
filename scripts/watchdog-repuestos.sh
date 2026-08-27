#!/bin/bash
# Watchdog: si Next no responde en :3010, reinicia PM2.
set -u
APP="/home/andres/htdocs/repuestosmultimarca.com"
PM2="$APP/node_modules/.bin/pm2"
LOG="/home/andres/tmp/watchdog-repuestos.log"
URL="http://127.0.0.1:3010/login"

mkdir -p /home/andres/tmp
cd "$APP" || exit 1

if [ ! -x "$PM2" ]; then
  echo "$(date -Is) ERROR: pm2 missing" >> "$LOG"
  exit 1
fi

if curl -sf --max-time 8 "$URL" >/dev/null; then
  exit 0
fi

echo "$(date -Is) DOWN: restarting pm2" >> "$LOG"

# Asegura daemon + proceso
"$PM2" describe repuestos >/dev/null 2>&1 || "$PM2" start "$APP/ecosystem.config.cjs"
"$PM2" resurrect >/dev/null 2>&1 || true
"$PM2" restart repuestos --update-env >/dev/null 2>&1 || "$PM2" start "$APP/ecosystem.config.cjs"
"$PM2" save >/dev/null 2>&1 || true

sleep 3
if curl -sf --max-time 8 "$URL" >/dev/null; then
  echo "$(date -Is) OK: recovered" >> "$LOG"
else
  echo "$(date -Is) FAIL: still down" >> "$LOG"
fi
