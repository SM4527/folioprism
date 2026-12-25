#!/usr/bin/env bash
# Start the quickstart stack from a given image, check that the sample data answers, then remove it.
# Usage: scripts/smoke-image.sh <image>
set -euo pipefail
cd "$(dirname "$0")/.."
export FOLIOPRISM_IMAGE="${1:?image name}"
export MARKET_DATA_MODE=mock  # no Yahoo calls from CI
compose=(docker compose -f docker/compose.quickstart.yml)
cleanup() {
  local status=$?
  if [ "$status" -ne 0 ]; then "${compose[@]}" logs || true; fi
  "${compose[@]}" down -v
}
trap cleanup EXIT

"${compose[@]}" up -d --wait --wait-timeout 180
base=http://127.0.0.1:8420
curl -fsS "$base/api/holdings" | jq -e 'length > 0'
curl -fsS "$base/api/analysis" | jq -e '.intersection.rows | length > 0'
curl -fsS -o /dev/null "$base/"
echo "smoke ok: $FOLIOPRISM_IMAGE"
