#!/bin/bash
set -uo pipefail

BROKER="kafka:29092"
PARTITIONS=3
RETENTION_MS=86400000
RETENTION_BYTES=268435456
TOPICS=(market.trades.live market.trades.dlq market.trades.consumer.dlq)

until rpk cluster info -X brokers="$BROKER" >/dev/null 2>&1; do
  sleep 2
done

for topic in "${TOPICS[@]}"; do
  output=$(rpk topic create "$topic" -p "$PARTITIONS" -X brokers="$BROKER" 2>&1)
  echo "$output"
  grep -qE "OK|TOPIC_ALREADY_EXISTS" <<<"$output" || exit 1

  rpk topic alter-config "$topic" \
    --set retention.ms="$RETENTION_MS" \
    --set retention.bytes="$RETENTION_BYTES" \
    -X brokers="$BROKER" || exit 1
done
