#!/usr/bin/env bash
set -euo pipefail

if [ "${1:-}" = "--down" ] || [ "${1:-}" = "-d" ]; then
  echo "Stopping ontos-demo stack and removing volumes..."
  docker compose down --volumes --remove-orphans
  exit 0
fi

PORT="${APP_PORT:-3000}"
URL="http://127.0.0.1:${PORT}"

echo "[1/3] Starting ontos-demo stack (MySQL 8.4 + open-ontologies + read-only app)..."
docker compose up --build -d

echo "[2/3] Waiting for database migration, Acme Corp workspace seed, and health check..."
READY=0
for _ in $(seq 1 90); do
  HEALTH="$(curl -fsS "${URL}/api/health" 2>/dev/null || true)"
  if echo "${HEALTH}" | grep -q '"status":"ok"' && echo "${HEALTH}" | grep -q '"database":"connected"' && echo "${HEALTH}" | grep -q '"status":"connected"'; then
    READY=1
    break
  fi
  sleep 2
done

if [ "${READY}" -ne 1 ]; then
  echo "Timed out waiting for ${URL}/api/health" >&2
  docker compose logs --no-color >&2 || true
  exit 1
fi

echo "[3/3] Ontos read-only demo is ready: ${URL}"
echo ""
echo "  Workspace : Acme Corp — Production (Read-Only Demo)"
echo "  Nodes     : 3,621 (3,482 domain + 139 digital twin)"
echo "  Edges     : 7,744 (7,357 domain + 387 digital twin)"
echo "  Twins     : 130 digital twins + 9 DTDL v3 TwinModel nodes"
echo "  Local URL : ${URL}"
echo ""
echo "To stop and remove volumes: ./demo.sh --down"
