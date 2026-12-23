#!/usr/bin/env bash
# PostgreSQL gunluk yedegi: sikistirilmis (pg_dump -Fc) dosya + eski yedekleri silme.
#
# Kullanim (repo kokunden):  bash scripts/backup_postgres.sh
# Gunluk calistirma (host crontab, her gece 03:17):
#   17 3 * * * cd /path/to/Data_Platform && bash scripts/backup_postgres.sh >> backups/backup.log 2>&1
#
# Sifre: container icindeki /run/secrets/postgres_password dosyasindan okunur;
# host'ta komut satirina veya bu dosyaya yazilmaz.
set -euo pipefail
umask 077   # yedekleri sadece sahibi okuyabilsin

cd "$(dirname "$0")/.."
BACKUP_DIR="${BACKUP_DIR:-./backups}"   # host klasoru: 'docker compose down -v' silmez
KEEP_DAYS="${KEEP_DAYS:-7}"
CONTAINER="${CONTAINER:-dp-postgres}"

mkdir -p "$BACKUP_DIR"
file="$BACKUP_DIR/postgres_$(date -u +%Y%m%dT%H%M%SZ).dump"
tmp="$file.part"
cleanup() {
  rc=$?
  rm -f "$tmp"   # hata olursa yarim dosya kalmasin
  if [ "$rc" -ne 0 ]; then   # gece cron'da sessizce basarisiz olmasin: Alertmanager e-posta atar
    host=$(sed -n 's/^BIND_ADDR=//p' .env 2>/dev/null | tail -1); case "$host" in ""|0.0.0.0) host=127.0.0.1;; esac
    curl -s -m 10 -H 'Content-Type: application/json' "http://$host:9093/api/v2/alerts" -d \
      "[{\"labels\":{\"alertname\":\"BackupFailed\",\"severity\":\"critical\"},\"annotations\":{\"summary\":\"Postgres yedegi alinamadi\",\"description\":\"Sunucuda backups/backup.log dosyasina bak.\"},\"endsAt\":\"$(date -u -d '+12 hours' +%FT%TZ)\"}]" >/dev/null || true
  fi
}
trap cleanup EXIT

# Tek tirnak bilerek: $(cat ...) host'ta degil container icinde calisir.
docker exec "$CONTAINER" sh -c \
  'PGPASSWORD="$(cat /run/secrets/postgres_password)" pg_dump -h 127.0.0.1 -U postgres -d postgres -Fc' \
  > "$tmp"

# Arsiv okunabiliyor mu? Bozuksa kaydetme.
docker exec -i "$CONTAINER" pg_restore --list > /dev/null < "$tmp"
mv "$tmp" "$file"

# Eski yedekler ve onceki calismalardan kalmis yarim dosyalar
find "$BACKUP_DIR" -maxdepth 1 -name 'postgres_*.dump' -mmin +$((KEEP_DAYS * 1440)) -print -delete
find "$BACKUP_DIR" -maxdepth 1 -name 'postgres_*.dump.part' -print -delete

echo "$(date -u +%FT%TZ) yedek tamam: $file ($(du -h "$file" | cut -f1))"
