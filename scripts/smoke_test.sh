#!/usr/bin/env bash
set -uo pipefail
cd "$(dirname "$0")/.."
source scripts/lib/common.sh

SERVICES=(postgres redis kafka ingestor consumer airflow prometheus alertmanager grafana cadvisor)
INIT_SERVICES=(kafka-init postgres-init)
REFERENCE_SYMBOL="BTCUSDT"
EXPECTED_TARGETS=4
MAX_TICK_AGE=120
MAX_CLOCK_SKEW=5
MAX_CANDLE_AGE=900
MAX_BACKUP_AGE_MINUTES=1560
MAX_TICK_HISTORY_DAYS=9
MAX_DISK_PERCENT=80
BINANCE_URL="https://stream.binance.com:9443/"
WARMUP_SECONDS=900
MIN_FREE_MEMORY_MB=500
BACKUP_DIR="${BACKUP_DIR:-./backups}"

ALERT_MODE=false
[ "${1:-}" = "--alert" ] && ALERT_MODE=true

if [ "$ALERT_MODE" = true ]; then
  uptime_seconds=$(cut -d. -f1 /proc/uptime)
  if [ "$uptime_seconds" -lt "$WARMUP_SECONDS" ]; then
    echo "Sunucu yeni açıldı ($uptime_seconds sn); kontrol atlandı"
    exit 0
  fi
  if ! flock -n "$BACKUP_DIR/update.lock" true; then
    echo "Güncelleme sürüyor; kontrol atlandı"
    exit 0
  fi
fi

HOST=$(ui_host)
errors=0
warnings=0
first_error=""

section() { printf '\n%s\n' "$1"; }
pass() { echo "OK     $1"; }
warn() { echo "UYARI  $1"; warnings=$((warnings + 1)); }
fail() {
  echo "HATA   $1"
  errors=$((errors + 1))
  first_error=${first_error:-$1}
}

is_integer() { [[ "$1" =~ ^-?[0-9]+$ ]]; }
query_db() { docker exec dp-postgres psql -U postgres -tAc "$1" 2>/dev/null; }
query_prometheus() { curl -s -m 10 -G "http://127.0.0.1:9090/api/v1/query" --data-urlencode "query=$1"; }
http_status() { curl -s -m 10 -o /dev/null -w '%{http_code}' "http://$1"; }
container_state() { docker inspect -f "$1" "dp-$2" 2>/dev/null; }

check_version() {
  local version
  version=$(sed -n 's/^APP_VERSION=//p' .env 2>/dev/null | tail -1)
  [[ "$version" == v* ]] || return 0
  if [ "$(git rev-parse --quiet --verify "refs/tags/$version^{commit}")" = "$(git rev-parse HEAD)" ]; then
    pass "kod ve imajlar aynı sürümde ($version)"
  else
    fail "kod $version sürümünde değil: docs/yayinlama.md, Elle geri dönüş"
  fi
}

check_services() {
  local service status health oom exit_code
  for service in "${SERVICES[@]}"; do
    status=$(container_state '{{.State.Status}}' "$service")
    health=$(container_state '{{if .State.Health}}{{.State.Health.Status}}{{end}}' "$service")
    oom=$(container_state '{{.State.OOMKilled}}' "$service")
    if [ -z "$status" ]; then
      fail "$service: container bulunamadı"
    elif [ "$status" != running ] || [ "$health" = unhealthy ]; then
      fail "$service: $status $health"
    elif [ "$oom" = true ]; then
      fail "$service: bellek yetersizliği nedeniyle sonlandırılmış"
    elif [ "$health" = starting ]; then
      warn "$service: henüz açılıyor"
    else
      pass "$service"
    fi
  done

  for service in "${INIT_SERVICES[@]}"; do
    exit_code=$(container_state '{{.State.Status}} {{.State.ExitCode}}' "$service")
    case "$exit_code" in
      "exited 0") pass "$service tamamlandı" ;;
      "") warn "$service container'ı silinmiş; görevi daha önce tamamlanmış olabilir" ;;
      *) fail "$service tamamlanamadı: docker logs dp-$service" ;;
    esac
  done
}

flow_just_started() {
  [ "$(query_db "SELECT count(*) FROM stock_ticks WHERE symbol = '$REFERENCE_SYMBOL'
                 AND event_time BETWEEN now() - interval '25 minutes' AND now() - interval '15 minutes'")" = 0 ]
}

binance_reachable() {
  [ "$(curl -s -m 10 -o /dev/null -w '%{http_code}' "$BINANCE_URL")" != 000 ]
}

check_ticks() {
  local age
  age=$(query_db "SELECT coalesce(extract(epoch FROM now() - max(event_time))::int, 999999)
                  FROM stock_ticks WHERE symbol = '$REFERENCE_SYMBOL'")
  if ! is_integer "$age"; then
    fail "PostgreSQL sorgulanamadı"
  elif [ "$age" -lt "-$MAX_CLOCK_SKEW" ]; then
    fail "sunucu saati ${age#-} sn geri: docs/isletim.md, Sunucu saati"
  elif [ "$age" -lt "$MAX_TICK_AGE" ]; then
    pass "canlı veri geliyor (son $REFERENCE_SYMBOL işlemi ${age#-} sn önce)"
  elif ! binance_reachable; then
    fail "Binance'e ulaşılamıyor, ağ engelliyor olabilir (son işlem $age sn önce): docs/isletim.md, Ağ engeli"
  else
    fail "yeni veri gelmiyor (son $REFERENCE_SYMBOL işlemi $age sn önce)"
  fi
}

check_candles() {
  local age gaps
  age=$(query_db "SELECT coalesce(extract(epoch FROM now() - max(bucket))::int, 999999) FROM candles_1m")
  if is_integer "$age" && [ "$age" -lt "$MAX_CANDLE_AGE" ]; then
    pass "mumlar güncel (son mum $age sn önce)"
  elif flow_just_started; then
    warn "veri akışı yeni başladı; mumlar birkaç dakika içinde üretilir"
  else
    fail "mumlar güncel değil (son mum: ${age:-okunamadı} sn önce)"
  fi

  gaps=$(query_db "SELECT count(*) FROM (
                     SELECT bucket - lag(bucket) OVER (ORDER BY bucket) AS step
                     FROM candles_1m
                     WHERE symbol = '$REFERENCE_SYMBOL' AND bucket > now() - interval '6 hours'
                   ) steps WHERE step > interval '1 minute'")
  if [ "$gaps" = 0 ]; then
    pass "son 6 saatte mum boşluğu yok"
  else
    warn "son 6 saatte ${gaps:-?} mum boşluğu var"
  fi
}

check_retention() {
  local days
  days=$(query_db "SELECT coalesce(extract(epoch FROM least(now(), max(event_time)) - min(event_time))::int / 86400, 0)
                   FROM stock_ticks")
  if is_integer "$days" && [ "$days" -lt "$MAX_TICK_HISTORY_DAYS" ]; then
    pass "eski veri siliniyor ($days günlük işlem var)"
  else
    fail "eski veri silinmiyor (${days:-?} günlük işlem var): Airflow, market_retention"
  fi
}

check_redis() {
  local count
  count=$(docker exec dp-redis sh -c \
    'REDISCLI_AUTH=$(cat /run/secrets/redis_password) redis-cli hlen market:latest:prices' 2>/dev/null)
  if is_integer "$count" && [ "$count" -gt 0 ]; then
    pass "Redis son fiyatları tutuyor ($count sembol)"
  else
    fail "Redis'te fiyat yok"
  fi
}

check_interfaces() {
  local entry name status
  for entry in \
    "Grafana|$HOST:3000/api/health" "Alertmanager|127.0.0.1:9093/-/ready" "Prometheus|127.0.0.1:9090/-/ready"; do
    name=${entry%%|*}
    status=$(http_status "${entry#*|}")
    if [ "$status" = 200 ]; then pass "$name"; else fail "$name yanıt vermiyor ($status)"; fi
  done

  if curl -s -m 10 "http://$HOST:8080/api/v2/monitor/health" | grep -oE '"scheduler": *\{[^}]*' | grep -q '"healthy"'; then
    pass "Airflow zamanlayıcısı"
  else
    fail "Airflow zamanlayıcısı çalışmıyor"
  fi
}

check_monitoring() {
  local targets up down started firing
  targets=$(curl -s -m 10 "http://127.0.0.1:9090/api/v1/targets")
  up=$(grep -o '"health":"up"' <<<"$targets" | wc -l)
  down=$(grep -o '"health":"down"' <<<"$targets" | wc -l)
  started=$(date -d "$(container_state '{{.State.StartedAt}}' prometheus)" +%s 2>/dev/null || echo 0)
  if [ "$down" -eq 0 ] && [ "$up" -ge "$EXPECTED_TARGETS" ]; then
    pass "Prometheus $up hedefi okuyor"
  elif [ "$down" -eq 0 ] && [ $(($(date +%s) - started)) -lt 60 ]; then
    warn "Prometheus yeni açıldı; hedefler henüz okunmadı"
  else
    fail "Prometheus hedefleri: $up açık, $down kapalı ($EXPECTED_TARGETS olmalı)"
  fi

  if [ "$ALERT_MODE" = false ]; then
    firing=$(query_prometheus 'ALERTS{alertstate="firing"}' \
      | grep -oE '"(alertname|name|instance|symbol)":"[^"]*"' | cut -d'"' -f4 | tr '\n' ' ')
    if [ -z "$firing" ]; then pass "etkin alarm yok"; else fail "etkin alarmlar: $firing"; fi
  fi

  if query_prometheus 'container_last_seen{name="dp-airflow"}' | grep -q dp-airflow; then
    pass "cAdvisor container adlarını okuyor"
  else
    warn "cAdvisor container adlarını okuyamıyor; bellek alarmları çalışmaz"
  fi

  if grep -qE '^ALERT_EMAIL_TO=.+' .env 2>/dev/null && ! grep -qE '^ALERT_EMAIL_TO=ornek@' .env; then
    pass "e-posta alarmları ayarlı"
  else
    warn "e-posta alarmları ayarlı değil"
  fi
}

check_security() {
  local exposed
  if [ "$(query_db "SELECT rolsuper FROM pg_roles WHERE rolname = 'market_app'")" = f ]; then
    pass "uygulama rolü sınırlı yetkili"
  else
    fail "market_app rolü yok veya superuser"
  fi

  if [ "$(query_db "SELECT has_table_privilege('grafana_reader', 'stock_ticks', 'INSERT')")" = f ]; then
    pass "Grafana rolü yalnızca okuyabiliyor"
  else
    fail "grafana_reader rolü yok veya yazma yetkisi var"
  fi

  exposed=$(docker ps -q --filter name=dp- \
    | xargs -r docker inspect -f '{{.Name}}{{range .NetworkSettings.Ports}}{{range .}} {{.HostIp}}{{end}}{{end}}' \
    | awk '{for (i = 2; i <= NF; i++) if ($i != "127.0.0.1" && $i != "::1") {print substr($1, 2); next}}' \
    | tr '\n' ' ')
  if [ -z "$exposed" ]; then pass "portlar yalnızca yerel adreste"; else warn "ağa açık portlar: $exposed"; fi

  if [ "$(stat -c %a .env 2>/dev/null)" = 600 ] && [ "$(stat -c %a secrets 2>/dev/null)" = 700 ]; then
    pass "gizli dosya izinleri"
  else
    fail "gizli dosya izinleri: chmod 600 .env && chmod 700 secrets"
  fi
}

check_resources() {
  local disk_percent disk_free memory_free
  disk_percent=$(df --output=pcent / | tail -1 | tr -dc 0-9)
  disk_free=$(df -h --output=avail / | tail -1 | tr -d ' ')
  if [ "$disk_percent" -lt "$MAX_DISK_PERCENT" ]; then
    pass "disk kullanımı %$disk_percent ($disk_free boş)"
  else
    fail "disk kullanımı %$disk_percent ($disk_free boş)"
  fi

  memory_free=$(free -m | awk '/^Mem:/ {print $7}')
  if [ "$memory_free" -ge "$MIN_FREE_MEMORY_MB" ]; then
    pass "kullanılabilir bellek $memory_free MB"
  else
    warn "kullanılabilir bellek $memory_free MB"
  fi

  if [ -n "$(find "$BACKUP_DIR" -name 'postgres_*.dump' -mmin "-$MAX_BACKUP_AGE_MINUTES" 2>/dev/null | head -1)" ]; then
    pass "güncel yedek var"
  elif compgen -G "$BACKUP_DIR/postgres_*.dump" >/dev/null; then
    fail "son 26 saatte yedek alınmamış"
  else
    warn "henüz yedek alınmamış: bash scripts/backup_postgres.sh"
  fi
}

echo "Sürüm: $(git log --oneline -1 2>/dev/null)"
check_version
section "Servisler"
check_services
section "Veri akışı"
check_ticks
check_candles
check_retention
check_redis
section "Arayüzler ve izleme"
check_interfaces
check_monitoring
section "Güvenlik"
check_security
section "Kaynaklar ve yedek"
check_resources

printf '\nSonuç: %d hata, %d uyarı\n' "$errors" "$warnings"

if [ "$ALERT_MODE" = true ] && [ "$errors" -gt 0 ]; then
  send_alert SmokeTestFailed "Saatlik kontrol: $errors hata" "$first_error" "75 minutes"
fi
[ "$errors" -eq 0 ]
