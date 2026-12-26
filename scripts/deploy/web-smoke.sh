#!/usr/bin/env bash
# Smoke-check the production web app and its same-origin /api rewrite to the API.
# Required env: WEB_URL (e.g. https://app.opsier.com)
set -euo pipefail

: "${WEB_URL:?WEB_URL is required}"

WEB_URL="${WEB_URL%/}"

check() {
  local url="$1"
  local code
  code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 30 "${url}")"
  if [[ "${code}" != "200" ]]; then
    echo "GET ${url} returned HTTP ${code}" >&2
    exit 1
  fi
  echo "GET ${url} -> 200"
}

check "${WEB_URL}/login"
check "${WEB_URL}/api/v1/health"

echo "Web smoke checks passed"
