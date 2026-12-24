#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

ACCEPTED=(PYSEC-2026-4403 PYSEC-2026-4404 PYSEC-2026-4405 PYSEC-2026-4406)

for requirements in services/*/requirements.txt; do
  pip-audit "${ACCEPTED[@]/#/--ignore-vuln=}" -r "$requirements"
done
