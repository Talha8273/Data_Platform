#!/usr/bin/env bash
# Calisan platformu bastan sona kontrol eder. Hicbir seyi degistirmez, sifre yazdirmaz.
# Kullanim (repo kokunden):  bash scripts/smoke_test.sh     Hata varsa cikis kodu 1.
# Saatlik cron icin:          bash scripts/smoke_test.sh --alert   (hata varsa Alertmanager'a da bildirir)
set -uo pipefail
cd "$(dirname "$0")/.."
fail=0; warn=0; first=""
# Arayuzler BIND_ADDR'da dinler; 0.0.0.0 ise yerel adresten sor
H=$(sed -n 's/^BIND_ADDR=//p' .env 2>/dev/null | tail -1); case "$H" in ""|0.0.0.0) H=127.0.0.1;; esac
ok()   { echo "OK     $1"; }
bad()  { echo "HATA   $1"; fail=$((fail + 1)); [ -n "$first" ] || first="$1"; }
note() { echo "UYARI  $1"; warn=$((warn + 1)); }
num()  { [[ "$1" =~ ^[0-9]+$ ]]; }
q()    { docker exec dp-postgres psql -U postgres -tAc "$1" 2>/dev/null; }
prom() { curl -s -m 10 "http://$H:9090/api/v1/$1"; }
http() { curl -s -m 10 -o /dev/null -w '%{http_code}' "$1"; }

echo "Surum: $(git log --oneline -1 2>/dev/null)"

echo "--- Servisler"
for s in kafka postgres redis ingestor consumer prometheus grafana alertmanager cadvisor airflow; do
  st=$(docker inspect -f '{{.State.Status}} {{if .State.Health}}{{.State.Health.Status}}{{end}} {{.RestartCount}} {{.State.OOMKilled}}' "dp-$s" 2>/dev/null) || { bad "$s: container yok"; continue; }
  read -r state rest <<<"$st"
  if [[ "$state" != running || "$rest" == unhealthy* ]]; then bad "$s: $st"
  elif [[ "$rest" == *true ]]; then bad "$s: bellek yetmedigi icin kapatilmis (OOM)"
  elif [[ "$rest" == starting* ]]; then note "$s: henuz aciliyor, 1-2 dk sonra tekrar dene"
  else ok "$s"; fi
done
for s in kafka-init postgres-init; do
  st=$(docker inspect -f '{{.State.Status}}{{.State.ExitCode}}' "dp-$s" 2>/dev/null)
  case "$st" in
    exited0) ok "$s tamamlandi" ;;
    "") note "$s container'i silinmis (docker prune?); isi bitmisti, sorun degil" ;;
    *) bad "$s basarisiz: docker logs dp-$s" ;;
  esac
done

echo "--- Veri akisi"
age=$(q "select coalesce(extract(epoch from now() - max(event_time))::int, 999999) from stock_ticks where symbol='BTCUSDT'")
if [[ "$age" =~ ^-[0-9]+$ ]] && [ "$age" -lt -5 ]; then bad "sunucu saati ${age#-} sn geri (veri akiyor ama mumlar gecikir): README -> Sunucu saati"
elif [[ "$age" =~ ^-?[0-9]+$ ]] && [ "$age" -lt 120 ]; then ok "Postgres'e canli veri geliyor (son BTCUSDT islemi ${age} sn once)"; else bad "Postgres'e yeni veri gelmiyor (son kayit: ${age:-okunamadi} sn)"; fi
age=$(q "select coalesce(extract(epoch from now() - max(bucket))::int, 999999) from candles_1m")
if num "$age" && [ "$age" -lt 900 ]; then ok "mumlar guncel (son mum ${age} sn once)"; else bad "mumlar guncel degil (${age:-okunamadi} sn); ilk kurulumda 10 dk bekle"; fi
gaps=$(q "select count(*) from (select bucket - lag(bucket) over (order by bucket) d from candles_1m where symbol='BTCUSDT' and bucket > now() - interval '6 hours') x where d > interval '1 minute'")
[ "$gaps" = 0 ] && ok "BTCUSDT mumlarinda son 6 saatte bosluk yok" || note "BTCUSDT mumlarinda son 6 saatte ${gaps:-?} bosluk var (sistem kapaliysa normal)"
n=$(docker exec dp-redis sh -c 'REDISCLI_AUTH=$(cat /run/secrets/redis_password) redis-cli hlen market:latest:prices' 2>/dev/null)
num "$n" && [ "$n" -gt 0 ] && ok "Redis'te son fiyat var ($n sembol)" || bad "Redis'te fiyat yok"

echo "--- Arayuzler ve izleme"
for p in "Grafana 3000/api/health" "Alertmanager 9093/-/ready" "Prometheus 9090/-/ready"; do
  c=$(http "http://$H:${p#* }"); [ "$c" = 200 ] && ok "${p%% *}" || bad "${p%% *} cevap vermiyor ($c)"
done
# Airflow, zamanlayici cokse bile 200 doner; govdeye bakmak gerekir
curl -s -m 10 "http://$H:8080/health" | grep -oE '"scheduler": *\{[^}]*' | grep -q '"healthy"' && ok "Airflow zamanlayici" || bad "Airflow zamanlayici calismiyor (mumlar ve eski veri silme durur)"
t=$(prom targets); n() { grep -o "\"health\":\"$1\"" <<<"$t" | wc -l; }
up=$(n up); down=$(n down); new=$(n unknown)
if [ "$down" -gt 0 ]; then bad "Prometheus: $up acik, $down kapali hedef"
elif [ "$up" -ge 4 ] && [ "$new" = 0 ]; then ok "Prometheus $up hedefi okuyor"
elif [ $(($(date +%s) - $(date -d "$(docker inspect -f '{{.State.StartedAt}}' dp-prometheus 2>/dev/null)" +%s))) -lt 60 ]; then note "Prometheus yeni acildi, hedefleri okuyor: 1 dk sonra tekrar dene"
else bad "Prometheus sadece $up hedef goruyor (4 olmali)"; fi
[ "${1:-}" = --alert ] && firing="" || firing=$(prom 'query?query=ALERTS%7Balertstate%3D%22firing%22%7D' | grep -oE '"(alertname|name|instance)":"[^"]*"' | cut -d'"' -f4 | tr '\n' ' ')
[ -z "$firing" ] && ok "calan alarm yok" || bad "calan alarmlar: $firing"
prom 'query?query=container_last_seen%7Bname%3D%22dp-airflow%22%7D' | grep -q dp-airflow && ok "cAdvisor container adlarini goruyor" || note "cAdvisor container adlarini goremiyor: RAM paneli ve AirflowDown alarmi calismaz"
if grep -qE '^ALERT_EMAIL_TO=.+' .env 2>/dev/null && ! grep -q '^[A-Z_]*=ornek@' .env; then ok "e-posta ayarlari dolu"
else note "e-posta ayarlari bos ya da ornek adres (ornek@gmail.com): alarmlar sana ulasmaz"; fi

echo "--- Guvenlik"
[ "$(q "select rolsuper from pg_roles where rolname='market_app'")" = f ] && ok "uygulama rolu superuser degil" || bad "market_app rolu yok ya da superuser"
open=$(docker ps -q --filter name=dp- | xargs -r docker inspect -f '{{.Name}}{{range .NetworkSettings.Ports}}{{range .}} {{.HostIp}}{{end}}{{end}}' | awk '{for (i = 2; i <= NF; i++) if ($i != "127.0.0.1" && $i != "::1") {print $1; next}}' | tr -d / | tr '\n' ' ')
[ -z "$open" ] && ok "portlar sadece sunucuya acik" || note "aga acik portlar: $open"
[ "$(stat -c %a .env 2>/dev/null)" = 600 ] && [ "$(stat -c %a secrets 2>/dev/null)" = 700 ] && ok ".env ve secrets izinleri" || bad "izinler: chmod 600 .env; chmod 700 secrets"
docker ps --format '{{.Names}}' | grep -q '^dp-portainer$' && note "Portainer acik: isin bitince kapat"

echo "--- Kaynaklar ve yedek"
use=$(df --output=pcent / | tail -1 | tr -dc 0-9); free=$(df -h --output=avail / | tail -1 | tr -d ' ')
if [ "$use" -ge 80 ]; then bad "disk %$use dolu ($free bos)"; else ok "disk %$use dolu ($free bos)"; fi
mem=$(free -m | awk '/^Mem:/{print $7}'); [ "$mem" -ge 500 ] && ok "bos RAM ${mem} MB" || note "bos RAM az: ${mem} MB"
if [ -n "$(find "${BACKUP_DIR:-backups}" -name 'postgres_*.dump' -mmin -1560 2>/dev/null | head -1)" ]; then ok "son 26 saatte yedek var"; elif ls "${BACKUP_DIR:-backups}"/postgres_*.dump >/dev/null 2>&1; then bad "yedekler var ama son 26 saatte yenisi alinmamis: cron'u kontrol et"
else note "hic yedek yok: bash scripts/backup_postgres.sh"; fi

echo; echo "SONUC: $fail hata, $warn uyari"
if [ "${1:-}" = --alert ] && [ "$fail" -gt 0 ]; then
  first=${first//[\"\\]/}
  curl -s -m 10 -H 'Content-Type: application/json' "http://$H:9093/api/v2/alerts" -d \
    "[{\"labels\":{\"alertname\":\"SmokeTestFailed\",\"severity\":\"critical\"},\"annotations\":{\"summary\":\"Saatlik kontrol: $fail hata\",\"description\":\"Ilk hata: $first\"},\"endsAt\":\"$(date -u -d '+75 minutes' +%FT%TZ)\"}]" >/dev/null || true
fi
[ "$fail" -eq 0 ]
