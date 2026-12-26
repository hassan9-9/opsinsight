# OpsInsight

[![pipeline status](https://gitlab.com/hassan.abunaser10/opsinsight/badges/main/pipeline.svg)](https://gitlab.com/hassan.abunaser10/opsinsight/-/pipelines)

CI runs on [GitLab](https://gitlab.com/hassan.abunaser10/opsinsight/-/pipelines); a GitHub copy
of this repository is a read-only push mirror.

Standalone AI operations assistant for restaurant and retail operations. Load sales and inventory
data (seeded demo or CSV), ask questions in plain language, get explained answers with tables and
charts, and generate a weekly management report. The model never touches the database directly:
it can only call allowlisted, parameterized analytical tools, and every call is audited.

OpsInsight complements the [Enterprise Integration Hub](https://github.com/hassan9-9/enterprise-integration-hub),
which owns live SQL Server connectivity. OpsInsight owns the question layer. The two do not share
a database; an EIH connector is a post-v1 item.

Status: **Phase P8b (GitLab CI/CD + Vercel production) on `ci/gitlab-pipeline`**. Production web: `https://app.opsier.com`, API: `https://api.opsier.com`. See [`docs/progress.md`](docs/progress.md) and [`docs/deployment.md`](docs/deployment.md).

## Tech stack

| Layer   | Choice                                                                                                                                  |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| API     | NestJS 11 (Express adapter), TypeScript strict, Zod (`nestjs-zod`), Pino (`nestjs-pino`), Helmet, Swagger. Prisma and BullMQ from P1/P6 |
| Web     | Next.js 16 (app router), React 19, Tailwind CSS 4, shadcn/ui. TanStack Query and React Hook Form from P7                                |
| Shared  | `packages/shared`: API envelope types, DTO Zod schemas                                                                                  |
| Data    | PostgreSQL 16, Redis 7 (local via Docker Compose)                                                                                       |
| Tooling | pnpm workspaces, Node 24, ESLint (flat config), Prettier, Vitest                                                                        |
| CI      | GitLab CI (`.gitlab-ci.yml`); GitHub is a push mirror (ADR-0006)                                                                        |

Architecture, requirements, and decisions live in [`docs/`](docs/).

## Repository layout

```text
apps/
  api/            NestJS API (Dockerfile, src/modules/<area>, src/common, src/config)
  web/            Next.js app (src/app, src/features, src/components/ui)
packages/
  shared/         Types and Zod schemas shared by api and web
infra/
  bootstrap/      S3 remote-state bucket (apply once)
  demo/           ECS/ALB/ECR/Valkey/IAM/OIDC (demo environment)
scripts/deploy/   Deploy scripts (run by CI on tags; usable by hand)
scripts/ci/       CI helpers (GitLab OIDC -> AWS web identity)
docs/             SRS, architecture, ADRs, deployment, phases, progress
.cursor/rules/    Project rules for the AI pair programmer
docker-compose.yml  Local Postgres and Redis
.gitlab-ci.yml    CI/CD (install, quality, test, build, package, deploy on vX.Y.Z tags)
```

Request flow inside the API:

```text
Controller (thin) -> Service (logic) -> Repository / Prisma (data)
```

Every response uses one envelope: `{ success: true, data, meta? }` or
`{ success: false, error: { code, message, details?, correlationId } }`. The correlation id is
also returned in the `x-request-id` header.

## Prerequisites

- Node.js 24 (`.nvmrc`)
- pnpm 11 (`corepack enable` picks the version from `package.json`)
- Docker Desktop (Postgres and Redis for local development)

## Getting started

```bash
# 1. Install
pnpm install

# 2. Configure environment
cp .env.example .env                    # Docker Compose credentials
cp apps/api/.env.example apps/api/.env  # API configuration (set a real JWT_SECRET)
cp apps/web/.env.example apps/web/.env.local

# 3. Start infrastructure
pnpm docker:up

# 4. Run apps (shared lib watch, API watch, Next.js dev)
pnpm dev

# 5. In a second terminal, run the reports worker (BullMQ)
pnpm dev:worker

# Or API + worker + web together:
# pnpm dev:all
```

Generate a `JWT_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Then open:

| URL                                       | What                                 |
| ----------------------------------------- | ------------------------------------ |
| http://localhost:3000                     | Web app (login → shell)              |
| http://localhost:3000/data                | Datasets list / upload               |
| http://localhost:3000/ask                 | Ask threads + streaming answers      |
| http://localhost:3000/reports             | Weekly reports (generate / detail)   |
| http://localhost:3000/activity            | Audit activity (ADMIN)               |
| http://localhost:3000/users               | User management (ADMIN)              |
| http://localhost:3000/health              | Web page calling the API via rewrite |
| http://localhost:4000/api/v1/health       | API liveness                         |
| http://localhost:4000/api/v1/health/ready | API readiness (Postgres, Redis)      |
| http://localhost:4000/docs                | Swagger UI (non-production only)     |

### Web against the API (Data + Ask demo)

1. `pnpm docker:up`, configure `apps/api/.env` and `apps/web/.env.local` (`API_URL=http://localhost:4000`), then `pnpm db:deploy` / `pnpm db:seed` as needed.
2. Run `pnpm dev:api` and `pnpm dev:web` (or `pnpm dev`). Set `AI_API_KEY` on the API for real Ask answers.
3. Sign in with the seed admin. Open **Data**, open **Demo Restaurant Group**, confirm samples and counts.
4. Optionally create a CSV dataset and upload **PRODUCTS → STORES → SALES/INVENTORY** (templates download from the detail page). SALES/INVENTORY need products and stores first.
5. Activate a READY dataset (header switcher or Data). Open **Ask**, create a thread, try a reference question such as “What were our top 10 selling products last month by revenue?” — expect table, chart, narrative, and “How this was computed”. Try “Predict next month's sales.” for a refusal.
6. Start `pnpm dev:worker`. Open **Reports**, generate for the suggested week, wait until DONE, open the detail (KPI cards + narrative), and download the Markdown.
7. As ADMIN open **Activity** (filter tool calls / usage) and **Users** (create a VIEWER; confirm the temporary password is shown once).

Readiness reports `degraded` with per-dependency reasons when Postgres or Redis is unreachable; the
process stays up so the failure is visible instead of a crash loop. The Postgres check runs
`SELECT 1` through Prisma.

## Database

`pnpm db:migrate` is for local development (`prisma migrate dev`). Every other environment applies
the committed migrations with `pnpm db:deploy` (`prisma migrate deploy`). Do not run `migrate dev`
outside a local database.

```bash
pnpm docker:up
pnpm db:migrate
pnpm db:seed
```

The seed upserts the admin user, the "Demo Restaurant Group" dataset, 4 stores, 8 categories, and
about 90 products, then reloads about 300k-500k sales lines and weekly inventory snapshots. Running
it again prints the same date range and row counts. Set `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD`
in `apps/api/.env` before seeding.

If port 5432 is already taken on the machine, set `POSTGRES_PORT` in the root `.env` and use that
same port in `DATABASE_URL` and `DIRECT_URL`.

## Authentication

`POST /api/v1/auth/login` checks email and password and returns `{ accessToken, user }`. It also sets
an `httpOnly`, `sameSite=lax` cookie named `refresh_token` on path `/api/v1/auth`. The access token
is a JWT (`sub`, `role`) that lasts `JWT_ACCESS_TTL` (default 15 minutes). The refresh token is an
opaque random value; the database stores only its SHA-256 hash. `POST /api/v1/auth/refresh` revokes
the presented token and issues a new one. `POST /api/v1/auth/logout` revokes it and clears the cookie.
`GET /api/v1/auth/me` requires the access token.

Every route requires that token unless it is marked public (health, login, refresh, logout).
`/api/v1/users` is admin-only: list, create, deactivate, and reset password. A temporary password is
returned once from create and from reset. Login is limited to 10 attempts per minute per client.
A failed login always answers `401` with `Invalid email or password`.

The seed admin is `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` from `apps/api/.env`.

## Datasets and CSV import

Any signed-in user can list datasets, open a detail (latest import per file type, plus sample rows), and select one `READY` dataset as their active dataset. Admins can create a dataset (`IMPORTING`), rename it, archive it, or hard-delete it. Seeded datasets cannot be deleted.

CSV templates are `GET /api/v1/datasets/templates/{PRODUCTS|STORES|SALES|INVENTORY}`. Import with `POST /api/v1/datasets/:id/imports?fileType=PRODUCTS` and a multipart field named `file`. Products and stores must exist before sales or inventory. A dataset becomes `READY` when it has products, stores, and at least one sales line. Inventory is optional. Column definitions are in [`docs/csv-templates.md`](docs/csv-templates.md).

## Analytical tools

Seven allowlisted tools query the sandbox schema only: `describeDataset`, `salesSummary`,
`topSellers`, `revenueByCategory`, `productTrend`, `decliningProducts`, and `lowStock`. Arguments
are Zod-validated; every query is filtered by the server `datasetId` and capped. Period presets
resolve against the dataset's `dateTo`. See [`docs/tools.md`](docs/tools.md).

In non-production, an ADMIN can `POST /api/v1/tools/:name/execute` with `{ "args": { ... } }` against
their active READY dataset (no LLM). Tool calls are written to `ToolCallAudit`.

## Scripts

Root (run across the workspace):

| Command             | Description                                          |
| ------------------- | ---------------------------------------------------- |
| `pnpm dev`          | Run api and web in watch mode                        |
| `pnpm dev:api`      | API only                                             |
| `pnpm dev:worker`   | BullMQ reports worker (watch)                        |
| `pnpm dev:all`      | API + worker + web + shared watch                    |
| `pnpm dev:web`      | Web only                                             |
| `pnpm build`        | Build shared, api, web                               |
| `pnpm lint`         | ESLint in every package                              |
| `pnpm format`       | Prettier write                                       |
| `pnpm format:check` | Prettier check (CI gate)                             |
| `pnpm typecheck`    | `tsc --noEmit` in every package                      |
| `pnpm test`         | Vitest in every package                              |
| `pnpm db:generate`  | Generate the Prisma client                           |
| `pnpm db:migrate`   | Create and apply a migration locally (`migrate dev`) |
| `pnpm db:deploy`    | Apply committed migrations (`migrate deploy`)        |
| `pnpm db:seed`      | Load the idempotent demo dataset                     |
| `pnpm db:studio`    | Open Prisma Studio                                   |
| `pnpm docker:up`    | Start Postgres and Redis                             |
| `pnpm docker:down`  | Stop them (volumes kept)                             |
| `pnpm docker:logs`  | Follow container logs                                |

Demo deploy (Git Bash; see [`docs/deployment.md`](docs/deployment.md)):

| Script                                   | Description                                                      |
| ---------------------------------------- | ---------------------------------------------------------------- |
| `./scripts/deploy/build-and-push.sh`     | Build amd64 image, Trivy scan, push to ECR (`PUSH=0`: scan only) |
| `./scripts/deploy/register-task-defs.sh` | Pin task defs to an image digest                                 |
| `./scripts/deploy/run-migrations.sh`     | One-off ECS migrate task                                         |
| `./scripts/deploy/update-services.sh`    | Roll api + worker services                                       |
| `./scripts/deploy/smoke.sh`              | Health + login smoke against API_URL                             |
| `./scripts/deploy/web-smoke.sh`          | `/login` + `/api/v1/health` via WEB_URL                          |
| `./scripts/deploy/print-ci-variables.sh` | Print GitLab CI variable values from Terraform outputs           |

Run the CI gates locally before pushing:

```bash
pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

## Environment variables

Every API variable is validated at startup by `apps/api/src/config/env.schema.ts`; the process
refuses to boot on missing or invalid values. See `apps/api/.env.example` for the full list and
defaults. Never commit `.env` files; only `.env.example` files are tracked.

| Variable                                                                            | Purpose                                                                     |
| ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `PORT`, `NODE_ENV`                                                                  | API port and mode (`development`, `test`, `production`)                     |
| `LOG_LEVEL`, `LOG_PRETTY`                                                           | Pino level; pretty output in development only                               |
| `CORS_ORIGIN`                                                                       | Browser origin allowed with credentials                                     |
| `DATABASE_URL`, `DIRECT_URL`                                                        | Postgres runtime (pooled) and migration URLs                                |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`                                           | Demo admin for `pnpm db:seed` only (bcrypt at rest)                         |
| `REDIS_URL`                                                                         | Redis for BullMQ, rate limits, cache                                        |
| `JWT_SECRET`, `JWT_ACCESS_TTL`, `REFRESH_TTL_DAYS`, `COOKIE_SECURE`                 | Access JWT, refresh-cookie lifetime, Secure cookie flag                     |
| `UPLOAD_MAX_MB`, `IMPORT_BATCH_SIZE`                                                | CSV upload limit (default 50 MB) and insert batch size                      |
| `TOOL_ROW_LIMIT_DEFAULT`, `TOOL_ROW_LIMIT_MAX`, `TOOL_STATEMENT_TIMEOUT_MS`         | Analytical tool row caps and per-query timeout                              |
| `AI_PROVIDER`, `AI_MODEL`, `AI_API_KEY`, `AI_BASE_URL`                              | LLM provider (`openai` or `openai-compatible`); key optional in development |
| `AI_MAX_TOOL_CALLS`, `AI_MAX_OUTPUT_TOKENS`, `AI_REQUEST_TIMEOUT_MS`                | Per-question tool/token/timeout budgets                                     |
| `AI_DAILY_REQUEST_CAP`, `AI_INPUT_COST_PER_MTOK`, `AI_OUTPUT_COST_PER_MTOK`         | Daily Redis cap and cost estimate inputs                                    |
| `CHAT_RATE_LIMIT_PER_MINUTE`                                                        | Per-user in-memory throttle on the SSE message route                        |
| `REPORTS_QUEUE_CONCURRENCY`, `REPORTS_JOB_ATTEMPTS`, `REPORTS_NARRATIVE_MAX_TOKENS` | BullMQ worker concurrency, job retries, narrative token cap                 |
| `API_URL` (web, server-side)                                                        | Where Next.js proxies `/api/*`                                              |
| `NEXT_PUBLIC_LOCALE`, `NEXT_PUBLIC_CURRENCY` (web)                                  | Money / quantity / date formatting (defaults `en-US`, `USD`)                |

### Chat eval (local, needs a provider key)

```bash
# apps/api/.env must include AI_API_KEY and a seeded demo dataset
pnpm --filter @opsinsight/api eval:questions
```

This is excluded from vitest and CI. It prints tools, row counts, finishReason, answer preview, tokens, and cost for the seven reference questions in `docs/use-cases.md`.

## Development workflow

Work is done phase by phase from [`docs/phases-and-prompts.md`](docs/phases-and-prompts.md).
One phase = one prompt = one branch = one review. Branch names use `feature/`, `fix/`, `chore/`,
`ci/`, `docs/`; commits follow Conventional Commits; releases are `vX.Y.Z` tags. Non-obvious
decisions are ADRs in [`docs/decisions.md`](docs/decisions.md). Full rules:
[`docs/engineering-workflow-rules.md`](docs/engineering-workflow-rules.md).

## Documentation

| Document                                                   | Content                                                      |
| ---------------------------------------------------------- | ------------------------------------------------------------ |
| [`docs/srs.md`](docs/srs.md)                               | Functional and non-functional requirements, v1 exit criteria |
| [`docs/use-cases.md`](docs/use-cases.md)                   | Use cases and reference questions                            |
| [`docs/architecture.md`](docs/architecture.md)             | Context, containers, module map, ERD, sequences              |
| [`docs/decisions.md`](docs/decisions.md)                   | Architecture decision records                                |
| [`docs/phases-and-prompts.md`](docs/phases-and-prompts.md) | Phase plan and prompts                                       |
| [`docs/progress.md`](docs/progress.md)                     | What shipped per phase, open items                           |
| [`docs/csv-templates.md`](docs/csv-templates.md)           | CSV column definitions for dataset import                    |
| [`docs/tools.md`](docs/tools.md)                           | Allowlisted analytical tools and argument shapes             |

## License

Private portfolio project. All rights reserved.
