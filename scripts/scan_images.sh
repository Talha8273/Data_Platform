#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/lib/common.sh

TRIVY="aquasec/trivy:0.77.0@sha256:6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36"

failed=0
for service in "${APP_SERVICES[@]}"; do
  docker run --rm \
    -v /var/run/docker.sock:/var/run/docker.sock:ro \
    -v trivy_cache:/root/.cache/trivy \
    "$TRIVY" image --scanners vuln --severity HIGH,CRITICAL --ignore-unfixed \
    --no-progress --table-mode detailed --exit-code 1 "$(app_image "$service")" || failed=1
done
exit "$failed"
