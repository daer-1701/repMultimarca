#!/bin/bash
# Respaldo MySQL de repuestos (self-host Marte).
# Lee credenciales desde .env del proyecto. Comprime con gzip y rota backups viejos.
#
# Uso manual:
#   bash scripts/backup-mysql.sh
#
# Cron cada 2 semanas (días 1 y 15, 03:15):
#   15 3 1,15 * * /bin/bash /home/andres/htdocs/repuestosmultimarca.com/scripts/backup-mysql.sh >> /home/andres/tmp/backup-mysql.log 2>&1
#
set -euo pipefail

APP="${REPUESTOS_APP_DIR:-/home/andres/htdocs/repuestosmultimarca.com}"
BACKUP_DIR="${REPUESTOS_BACKUP_DIR:-/home/andres/backups/repuestos-mysql}"
KEEP="${REPUESTOS_BACKUP_KEEP:-2}"  # staging breve; la copia definitiva va a tu PC
LOG="${REPUESTOS_BACKUP_LOG:-/home/andres/tmp/backup-mysql.log}"

ENV_FILE=""
for candidate in "$APP/.env.local" "$APP/.env.production" "$APP/.env"; do
  if [ -f "$candidate" ]; then
    ENV_FILE="$candidate"
    break
  fi
done

log() {
  echo "$(date -Is) $*"
}

if [ -z "$ENV_FILE" ]; then
  log "ERROR: no se encontró .env.local, .env.production ni .env en $APP"
  exit 1
fi

# shellcheck disable=SC1090
set -a
source "$ENV_FILE"
set +a

: "${DATABASE_HOST:?Falta DATABASE_HOST en .env}"
: "${DATABASE_USER:?Falta DATABASE_USER en .env}"
: "${DATABASE_PASSWORD:?Falta DATABASE_PASSWORD en .env}"
: "${DATABASE_NAME:?Falta DATABASE_NAME en .env}"

DB_PORT="${DATABASE_PORT:-3306}"
MYSQL=(mysql -h "$DATABASE_HOST" -P "$DB_PORT" -u "$DATABASE_USER" "-p${DATABASE_PASSWORD}")
DUMP=(mysqldump -h "$DATABASE_HOST" -P "$DB_PORT" -u "$DATABASE_USER" "-p${DATABASE_PASSWORD}"
  --single-transaction
  --no-tablespaces
  --routines
  --triggers
  --events
  --hex-blob
  --default-character-set=utf8mb4
  "$DATABASE_NAME")

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR" 2>/dev/null || true

STAMP="$(date +%Y-%m-%d_%H%M)"
OUT="$BACKUP_DIR/repuestos_${STAMP}.sql.gz"

log "Inicio backup -> $OUT"

if ! "${MYSQL[@]}" -e "SELECT 1" >/dev/null 2>&1; then
  log "ERROR: no se pudo conectar a MySQL"
  exit 1
fi

if ! "${DUMP[@]}" | gzip -9 > "$OUT"; then
  log "ERROR: mysqldump falló"
  rm -f "$OUT"
  exit 1
fi

SIZE="$(du -h "$OUT" | awk '{print $1}')"
log "OK: $OUT ($SIZE)"

# Rotación: conservar los KEEP más recientes
mapfile -t OLD < <(ls -1t "$BACKUP_DIR"/repuestos_*.sql.gz 2>/dev/null || true)
if [ "${#OLD[@]}" -gt "$KEEP" ]; then
  for f in "${OLD[@]:$KEEP}"; do
    rm -f "$f"
    log "Rotado: $f"
  done
fi

log "Fin backup (${#OLD[@]} archivos en total)"
