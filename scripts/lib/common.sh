APP_SERVICES=(ingestor consumer)

app_image() {
  docker compose config --images "$1" | grep -- "-$1"
}

ui_host() {
  local host
  host=$(sed -n 's/^BIND_ADDR=//p' .env 2>/dev/null | tail -1)
  case "$host" in
    "" | 0.0.0.0) echo 127.0.0.1 ;;
    *) echo "$host" ;;
  esac
}

send_alert() {
  local name=$1 summary=$2 description=${3//[\"\\]/} duration=$4
  local ends_at
  ends_at=$(date -u -d "+$duration" +%FT%TZ)
  curl -s -m 10 -o /dev/null -H 'Content-Type: application/json' \
    "http://$(ui_host):9093/api/v2/alerts" \
    -d @- <<JSON || true
[{
  "labels": {"alertname": "$name", "severity": "critical"},
  "annotations": {"summary": "$summary", "description": "$description"},
  "endsAt": "$ends_at"
}]
JSON
}
