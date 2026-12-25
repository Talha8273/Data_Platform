#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
source scripts/lib/common.sh

BACKUP_DIR="${BACKUP_DIR:-./backups}"
KEEP_DAYS="${KEEP_DAYS:-7}"
CONTAINER="${CONTAINER:-dp-postgres}"
DUE_AFTER_MINUTES=1200

LOCK_WAIT_SECONDS="${LOCK_WAIT_SECONDS:-900}"

mkdir -p "$BACKUP_DIR"
exec 8> "$BACKUP_DIR/backup.lock"

if [ "${1:-}" = "--if-due" ]; then
  flock -n 8 || exit 0
  recent=$(find "$BACKUP_DIR" -maxdepth 1 -name 'postgres_*.dump' -mmin "-$DUE_AFTER_MINUTES")
  [ -z "$recent" ] || exit 0
elif ! flock -w "$LOCK_WAIT_SECONDS" 8; then
  echo "başka bir yedek sürüyor" >&2
  exit 1
fi

target="$BACKUP_DIR/postgres_$(date -u +%Y%m%dT%H%M%SZ).dump"
partial="$target.part"

on_exit() {
  local status=$?
  rm -f "$partial"
  if [ "$status" -ne 0 ]; then
    send_alert BackupFailed "PostgreSQL yedeği alınamadı" "backups/backup.log dosyasını inceleyin." "30 minutes"
  fi
}
trap on_exit EXIT

docker exec "$CONTAINER" sh -c \
  'PGPASSWORD="$(cat /run/secrets/postgres_password)" pg_dump -h 127.0.0.1 -U postgres -d postgres -Fc' \
  > "$partial"
docker exec -i "$CONTAINER" pg_restore -f /dev/null < "$partial"
mv "$partial" "$target"

find "$BACKUP_DIR" -maxdepth 1 -name 'postgres_*.dump' -mmin +$((KEEP_DAYS * 1440)) -print -delete
find "$BACKUP_DIR" -maxdepth 1 -name 'postgres_*.dump.part' -print -delete

echo "$(date -u +%FT%TZ) yedek tamamlandı: $target ($(du -h "$target" | cut -f1))"
