#!/usr/bin/env bash
# Smoke-check the deployed API. Credentials come from env and are never printed.
# Required env: API_URL, SMOKE_EMAIL, SMOKE_PASSWORD
set -euo pipefail

: "${API_URL:?API_URL is required}"
: "${SMOKE_EMAIL:?SMOKE_EMAIL is required}"
: "${SMOKE_PASSWORD:?SMOKE_PASSWORD is required}"

API_URL="${API_URL%/}"

echo "GET ${API_URL}/api/v1/health"
HTTP_HEALTH="$(curl -sS -o /tmp/opsinsight-smoke-health.json -w '%{http_code}' \
  "${API_URL}/api/v1/health")"
if [[ "${HTTP_HEALTH}" != "200" ]]; then
  echo "health returned HTTP ${HTTP_HEALTH}" >&2
  cat /tmp/opsinsight-smoke-health.json >&2 || true
  exit 1
fi

echo "GET ${API_URL}/api/v1/health/ready"
HTTP_READY="$(curl -sS -o /tmp/opsinsight-smoke-ready.json -w '%{http_code}' \
  "${API_URL}/api/v1/health/ready")"
if [[ "${HTTP_READY}" != "200" ]]; then
  echo "ready returned HTTP ${HTTP_READY}" >&2
  cat /tmp/opsinsight-smoke-ready.json >&2 || true
  exit 1
fi

READY_STATUS="$(jq -r '.data.status // .status // empty' /tmp/opsinsight-smoke-ready.json)"
if [[ "${READY_STATUS}" != "ready" ]]; then
  echo "ready payload status was '${READY_STATUS}', expected ready" >&2
  cat /tmp/opsinsight-smoke-ready.json >&2 || true
  exit 1
fi

echo "POST ${API_URL}/api/v1/auth/login"
HTTP_LOGIN="$(curl -sS -o /tmp/opsinsight-smoke-login.json -w '%{http_code}' \
  -X POST "${API_URL}/api/v1/auth/login" \
  -H 'content-type: application/json' \
  --data "{\"email\":\"${SMOKE_EMAIL}\",\"password\":\"${SMOKE_PASSWORD}\"}")"
if [[ "${HTTP_LOGIN}" != "200" ]]; then
  echo "login returned HTTP ${HTTP_LOGIN}" >&2
  exit 1
fi

echo "Smoke checks passed"
