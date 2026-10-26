# OpsInsight: Progress

Updated at the end of every phase. The phase table mirrors `docs/phases-and-prompts.md`; this file records what actually shipped and what is still open.

## Phase status

| Phase | Branch                             | Status      | Notes                                                  |
| ----- | ---------------------------------- | ----------- | ------------------------------------------------------ |
| P0    | `feature/project-foundation`       | In review   | Scaffold complete; awaiting review, commit, first push |
| P1    | `feature/prisma-schema-and-seed`   | In review   | Schema, migration, demo seed                           |
| P2    | `feature/authentication`           | In review   | Login, refresh rotation, users, guards                 |
| P3    | `feature/datasets-and-csv-ingest`  | Not started |                                                        |
| P4    | `feature/analytical-tools`         | Not started |                                                        |
| P5    | `feature/chat-and-ai`              | Not started | Prompt still an outline                                |
| P6    | `feature/reports-and-jobs`         | Not started | Prompt still an outline                                |
| P7a   | `feature/web-foundation`           | Not started | Prompt still an outline                                |
| P7b   | `feature/web-data-and-ask`         | Not started | Prompt still an outline                                |
| P7c   | `feature/web-reports-and-activity` | Not started | Prompt still an outline                                |
| P8a   | `chore/infra-terraform`            | Not started | Prompt still an outline                                |
| P8b   | `ci/gitlab-pipeline`               | Not started | Prompt still an outline                                |
| P9    | `docs/v1-release`                  | Not started | Prompt still an outline                                |

## P0: Project foundation

### What shipped

- pnpm workspace with `apps/api` (NestJS 11, Express adapter), `apps/web` (Next.js 16, app router, Tailwind 4, shadcn/ui), `packages/shared` (tsc-built library consumed by both apps). Node 24 pinned in `.nvmrc`, pnpm 11.15.1 in `packageManager`.
- API bootstrap: Helmet, CORS with credentials from `CORS_ORIGIN`, global prefix `/api/v1`, graceful shutdown hooks, `trust proxy`. Swagger at `/docs` outside production.
- Cross-cutting: Zod-validated env schema that fails fast at startup; `nestjs-pino` with a correlation id (reuses a safe incoming `X-Request-Id` or generates one, echoed in the response header, redacts auth/cookie headers); global `ZodValidationPipe` (nestjs-zod); `EnvelopeInterceptor` wrapping handler results in `{ success: true, data }`; `AllExceptionsFilter` producing `{ success: false, error: { code, message, details?, correlationId } }` and never leaking 500 details.
- Health module: `GET /api/v1/health` (liveness) and `GET /api/v1/health/ready` (Postgres `SELECT 1` through a one-connection `pg` pool, Redis `PING` through ioredis, 2 s timeouts, sanitized failure reasons). Reports `degraded` instead of crashing when infrastructure is down.
- Web: minimal layout, `/health` page calling the API through the `/api/*` rewrite (same-origin, ADR-0010), shadcn Button used once, shared envelope types and `isApiSuccess` guard.
- Shared package: `ApiSuccess`, `ApiFailure`, `ApiResponse`, `isApiSuccess`, and the health DTOs (`Liveness`, `Readiness`, `DependencyCheck`) with a Zod schema.
- Docker Compose: `postgres:16-alpine` and `redis:7-alpine` with named volumes and healthchecks. `.env.example` at the root and in both apps.
- Quality: ESLint flat config and Prettier at the root, `typecheck` per package, Vitest in every package (API tests run through SWC so Nest decorator metadata and DI work). 17 tests pass.
- CI skeleton: `.gitlab-ci.yml` with `install`, `quality` (format, lint, typecheck), `test`, `build`; pnpm store cached by lockfile. No deploy.
- Docs: SRS, use cases, architecture, decisions (ADR-0001 to ADR-0013), phases and prompts, engineering workflow rules, this file, README. Project rules in `.cursor/rules/`.

### Manual verification performed

- `pnpm docker:up` then `pnpm dev`: API listening on `http://localhost:4000/api/v1`, Swagger on `/docs`, web on `http://localhost:3000`.
- `GET /api/v1/health` returns the liveness envelope; `GET /api/v1/health/ready` returns `ready` with both checks `up` while Compose is running, `degraded` when Redis is stopped.
- `http://localhost:3000/health` renders both envelopes with the correlation id echoed from the API.
- `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` pass.

### Decisions recorded

ADR-0011 (nestjs-zod as the validation pipe), ADR-0012 (Vitest with SWC for the API), ADR-0013 (Nest build without TypeScript incremental mode).

### Open items

- First commit and push still to be done by the repository owner. Remotes per ADR-0006: GitLab primary, GitHub push mirror.
- `docs/engineering-workflow-rules.md` and `.cursor/rules/*` reference `docs/progress.md`; keep this file updated at every phase.
- `db:*` scripts run Prisma. Local development uses `pnpm db:migrate`; other environments use `pnpm db:deploy`.
- Hydration warnings on `/health` in development come from browser extensions injecting attributes on `<body>`; not an application defect.

## P1: Prisma schema and demo seed

### What shipped

- Prisma 7 schema in `apps/api/prisma/schema.prisma`. App tables in Postgres schema `app`, fact tables in schema `sandbox` (ADR-0014). UUID keys, bigint ids on `SalesLine` and `InventorySnapshot`, `decimal(18,4)` for money and quantities, `date` for `businessDate`, `snapshotDate`, and `weekStart`. `deletedAt` on `User` and `Dataset` only.
- First migration `prisma/migrations/20261007092007_init`, created with `prisma migrate dev`.
- `PrismaModule` / `PrismaService`: runtime uses `DATABASE_URL` through `@prisma/adapter-pg`; the CLI uses `DIRECT_URL` (ADR-0015). Connect failure does not crash the process.
- Readiness checks Postgres with `SELECT 1` through Prisma.
- `pnpm db:seed` loads an idempotent demo dataset for calendar year 2025: admin user, "Demo Restaurant Group", 4 stores, 8 categories, 90 products, daily sales with weekday, seasonal, trend, and promotion patterns, weekly inventory with 6 products below reorder on the latest snapshot. Fixed seed `20260106`. Fact rows are replaced on re-run (ADR-0016).
- Unit tests for the pattern functions, batching, catalog shape, line-count band, and low-stock rule.

### Manual verification performed

- `pnpm db:migrate` applied `20261007092007_init` to local Postgres.
- `pnpm db:seed` twice. Both runs printed `2025-01-01 .. 2025-12-31`, 4 stores, 8 categories, 90 products, 387,812 sales lines, and 18,720 inventory snapshots. The dataset row stores the same `rowCounts` and date range. The latest snapshot has 6 products below reorder.
- `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` pass.
- `GET /api/v1/health/ready` returned HTTP 200 with postgres and redis both `up`. Postgres is checked with `SELECT 1` through Prisma.

### Decisions recorded

ADR-0014 (schemas `app` and `sandbox`), ADR-0015 (Prisma 7 pooled vs direct URL), ADR-0016 (seed upsert plus fact replace).

### Open items

- This machine already had a Postgres process on ports 5432 and 5433, so the local Compose mapping is `POSTGRES_PORT=5434` in the gitignored root `.env`, and `apps/api/.env` points at that port. Committed defaults stay on 5432.
- The local role password was aligned with `apps/api/.env` after the Docker volume rejected the documented password.

## P2: Authentication and users

### What shipped

- `auth` module: `POST /api/v1/auth/login`, `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me`. Login returns `{ accessToken, user }` and sets an `httpOnly`, `sameSite=lax` refresh cookie on `/api/v1/auth`. Refresh revokes the presented token and issues a new opaque token (SHA-256 at rest). Logout revokes and clears the cookie. The access token is a JWT with `sub` and `role`, default 15 minutes.
- Global `JwtAuthGuard` (default deny, `@Public()` on health, login, refresh, and logout) and `RolesGuard` (`@Roles('ADMIN')`, `@CurrentUser()`). The guard reloads the user so a deactivated account loses access before the JWT expires.
- `users` module, admin only: list, create (temporary password once), deactivate (not self, not the last active admin), reset password (temporary password once). `deletedAt` is not exposed. `passwordHash` is not on any response.
- Shared Zod schemas for login, user create, and user responses. Login is rate-limited to 10 requests per minute. Swagger documents every new route, including the refresh cookie.
- Unit tests for token hashing and rotation, guards, and last-admin protection.

### Manual verification performed

- `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm --filter @opsinsight/api build` pass. API tests: 44. Shared tests: 5.
- With the API running and Docker stopped, `GET /api/v1/health` returned 200 with no token, `GET /api/v1/auth/me` with no token returned 401, and `POST /api/v1/auth/logout` returned 200 and cleared the refresh cookie (`httpOnly`, `sameSite=lax`, path `/api/v1/auth`). `POST /api/v1/auth/login` returned 500 because Postgres refused the connection (`ECONNREFUSED`). The login, refresh, me, and viewer 403 curls still need a running database.

### Decisions recorded

ADR-0017 (opaque refresh rotation, default-deny guards, in-memory login limit).

### Open items

- FR-AUTH-6 (a user changing their own password) is out of this phase.
- Login throttling is in-memory. A shared Redis limit belongs with the later chat rate limits.
- This machine's Postgres is on port 5434 (see the P1 open item). Committed defaults stay on 5432.
