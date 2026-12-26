# syntax=docker/dockerfile:1
# Build context: repository root. One image for api, worker, and migrate (ADR-0034).
# Target platform: linux/amd64 (ECS Fargate X86_64).

FROM node:24-bookworm-slim AS build

WORKDIR /src

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates openssl \
  && rm -rf /var/lib/apt/lists/*

RUN corepack enable && corepack prepare pnpm@11.15.1 --activate

COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/

RUN pnpm fetch

COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/api apps/api

RUN pnpm install --offline --frozen-lockfile --filter @opsinsight/api...
RUN pnpm --filter @opsinsight/shared build
RUN pnpm --filter @opsinsight/api build

# Portable production tree: injectWorkspacePackages=true (pnpm-workspace.yaml).
RUN pnpm --filter @opsinsight/api deploy --prod /out \
  && mkdir -p /out/prisma \
  && cp -a apps/api/prisma/. /out/prisma/ \
  && cp apps/api/prisma.config.ts /out/prisma.config.ts \
  && test -f /out/dist/main.js \
  && test -f /out/dist/worker.js \
  && test -f /out/package.json \
  && test -f /out/prisma/schema.prisma \
  && test -e /out/node_modules/.bin/prisma

FROM node:24-bookworm-slim AS runtime

WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates openssl \
  && rm -rf /var/lib/apt/lists/*

# The runtime only runs `node` and the deployed Prisma CLI. The bundled npm/corepack CLIs are
# unused and carry their own vulnerable dependencies (Trivy policy, ADR-0036).
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
  /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack

ENV NODE_ENV=production

COPY --from=build --chown=node:node /out /app

USER node
EXPOSE 4000

# api:     node dist/main.js
# worker:  node dist/worker.js
# migrate: ./node_modules/.bin/prisma migrate deploy
CMD ["node", "dist/main.js"]
