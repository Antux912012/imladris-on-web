#!/usr/bin/env sh
# SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
# SPDX-License-Identifier: Apache-2.0
set -eu

mkdir -p /data/db /data/workspaces

SECRETS_FILE="/data/.imladris-secrets.env"
if [ -f "$SECRETS_FILE" ]; then
  # shellcheck disable=SC1090
  . "$SECRETS_FILE"
fi

if [ -z "${JWT_SECRET:-}" ]; then
  JWT_SECRET="$(node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))")"
  export JWT_SECRET
fi
if [ -z "${RUNNER_SHARED_SECRET:-}" ]; then
  RUNNER_SHARED_SECRET="$(node -e "console.log(require('node:crypto').randomBytes(24).toString('hex'))")"
  export RUNNER_SHARED_SECRET
fi

if [ ! -f "$SECRETS_FILE" ]; then
  umask 077
  escaped_jwt=$(printf '%s' "$JWT_SECRET" | sed "s/'/'\\\\''/g")
  escaped_runner=$(printf '%s' "$RUNNER_SHARED_SECRET" | sed "s/'/'\\\\''/g")
  printf "export JWT_SECRET='%s'\nexport RUNNER_SHARED_SECRET='%s'\n" \
    "$escaped_jwt" "$escaped_runner" > "$SECRETS_FILE"
fi

export DATABASE_URL="${DATABASE_URL:-file:/data/db/imladris.sqlite}"
export WORKSPACES_ROOT="${WORKSPACES_ROOT:-/data/workspaces}"
export RUNNER_URL="${RUNNER_URL:-http://127.0.0.1:9000}"
export HOST="${HOST:-127.0.0.1}"
export PORT="${PORT:-3000}"

cleanup() {
  for p in ${RUNNER_PID:-} ${API_PID:-} ${NGINX_PID:-}; do
    kill "$p" 2>/dev/null || true
  done
  wait || true
}
trap cleanup INT TERM

(
  cd /app/runner
  exec /opt/runner-venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 9000
) &
RUNNER_PID=$!

(
  cd /repo/apps/api
  exec node dist/server.js
) &
API_PID=$!

nginx -c /app/nginx.conf -g "daemon off;" &
NGINX_PID=$!

while kill -0 "$RUNNER_PID" 2>/dev/null && kill -0 "$API_PID" 2>/dev/null && kill -0 "$NGINX_PID" 2>/dev/null; do
  sleep 2
done

cleanup
exit 1
