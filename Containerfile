# SPDX-FileCopyrightText: 2026 Antonio De Gaetano <antux912012@users.noreply.github.com>
# SPDX-License-Identifier: Apache-2.0
# Identical alias to ./Dockerfile for Podman-native workflows (`podman build .`)
# Compact all-in-one Imladris on Web image (Web UI + API/Collab + Python/SQL Runner)

FROM node:22-slim AS builder

RUN corepack enable && corepack prepare pnpm@10.0.0 --activate

WORKDIR /repo
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY packages/shared/package.json ./packages/shared/package.json
COPY apps/web/package.json ./apps/web/package.json
COPY apps/api/package.json ./apps/api/package.json

RUN pnpm install --frozen-lockfile --filter @imladris/shared --filter @imladris/web --filter @imladris/api

COPY packages/shared ./packages/shared
COPY apps/web ./apps/web
COPY apps/api ./apps/api

RUN pnpm --filter @imladris/shared build \
  && pnpm --filter @imladris/web build \
  && pnpm --filter @imladris/api build

FROM node:22-slim

ENV NODE_ENV=production \
    IMLADRIS_MODE=local \
    AUTH_MODE=team \
    REGISTRATION_MODE=invite \
    WORKSPACES_ROOT=/data/workspaces \
    DATABASE_URL=file:/data/db/imladris.sqlite \
    RUNNER_URL=http://127.0.0.1:9000

RUN apt-get update && apt-get install -y --no-install-recommends \
    nginx \
    pandoc \
    python3 \
    python3-pip \
    python3-venv \
    tini \
    && rm -rf /var/lib/apt/lists/*

RUN python3 -m venv /opt/runner-venv \
  && /opt/runner-venv/bin/pip install --no-cache-dir --upgrade pip

COPY services/runner/requirements.txt /app/runner/requirements.txt
RUN /opt/runner-venv/bin/pip install --no-cache-dir -r /app/runner/requirements.txt \
  && /opt/runner-venv/bin/pip install --no-cache-dir numpy pandas matplotlib

WORKDIR /repo
COPY --from=builder /repo/package.json /repo/pnpm-workspace.yaml ./
COPY --from=builder /repo/node_modules ./node_modules
COPY --from=builder /repo/packages/shared/package.json ./packages/shared/package.json
COPY --from=builder /repo/packages/shared/dist ./packages/shared/dist
COPY --from=builder /repo/apps/api/package.json ./apps/api/package.json
COPY --from=builder /repo/apps/api/dist ./apps/api/dist
COPY --from=builder /repo/apps/api/node_modules ./apps/api/node_modules
COPY --from=builder /repo/apps/web/dist /var/www/imladris

COPY services/runner/app /app/runner/app
COPY infra/compact/nginx.conf /app/nginx.conf
COPY infra/compact/entrypoint.sh /app/entrypoint.sh

RUN groupadd -g 10001 imladris && useradd -u 10001 -g 10001 -m imladris \
  && chmod +x /app/entrypoint.sh \
  && mkdir -p /data/db /data/workspaces \
  && chown -R root:root /repo /app /var/www/imladris \
  && chmod -R a+rX,go-w /repo /app /var/www/imladris \
  && chown -R 10001:10001 /data /var/log/nginx

USER 10001:10001
EXPOSE 8080
VOLUME ["/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:8080/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["/usr/bin/tini", "--", "/app/entrypoint.sh"]
