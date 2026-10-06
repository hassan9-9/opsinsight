# OpsInsight: Phases and prompts

How this file is used:

- Each phase is one prompt given to Cursor, one git branch created by Hassan, one review.
- "Fixed" prompts are complete and ready. "Outline" prompts are finalized at the start of their phase, after the previous phases have shaped the code. Edits to any prompt are made here first, with a one-line note in the change log at the bottom.
- Every prompt implicitly includes the project rules in `.cursor/rules/`. The prompt text below does not repeat them.
- Estimated effort assumes evenings and weekends. Adjust freely.

## Phase table

| Phase | Branch                             | Deliverable                                                                                                                                                                          | Prompt state | Est.      |
| ----- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------ | --------- |
| P0    | `feature/project-foundation`       | Monorepo, NestJS app skeleton, Next.js skeleton, shared package, Docker Compose (Postgres, Redis), lint/format/typecheck/test scripts, health endpoints, docs copied in, CI skeleton | Fixed        | 1 week    |
| P1    | `feature/prisma-schema-and-seed`   | Prisma schema (app + sandbox), migrations, demo dataset seed generator                                                                                                               | Fixed        | 3-4 days  |
| P2    | `feature/authentication`           | Auth module (login, refresh rotation, logout, me), users module (admin), guards, decorators                                                                                          | Fixed        | 1 week    |
| P3    | `feature/datasets-and-csv-ingest`  | Datasets module, CSV templates, streaming import with validation and summary, active dataset selection                                                                               | Fixed        | 1 week    |
| P4    | `feature/analytical-tools`         | Tools module: 7 allowlisted tools with Zod schemas, SQL builders, executor, result shaping, audit writer, unit tests, internal debug endpoint                                        | Fixed        | 1 week    |
| P5    | `feature/chat-and-ai`              | AI module (LLM client, prompt, tool loop, budgets), chat module (threads, messages, SSE), eval script for reference questions                                                        | Outline      | 1-2 weeks |
| P6    | `feature/reports-and-jobs`         | BullMQ setup, worker mode, reports module, Markdown rendering, status and retry                                                                                                      | Outline      | 1 week    |
| P7a   | `feature/web-foundation`           | Next.js layout, auth flow, API client, TanStack Query, shared components, rewrites                                                                                                   | Outline      | 1 week    |
| P7b   | `feature/web-data-and-ask`         | Data pages, Ask page with streaming, computed-by panel, charts                                                                                                                       | Outline      | 1-2 weeks |
| P7c   | `feature/web-reports-and-activity` | Reports pages, Activity page, polish, empty/loading/error states                                                                                                                     | Outline      | 1 week    |
| P8a   | `chore/infra-terraform`            | Terraform for ECR, ECS Fargate (api, worker), ALB, IAM, Secrets; Neon and Redis provisioning notes; manual first deploy                                                              | Outline      | 1-2 weeks |
| P8b   | `ci/gitlab-pipeline`               | `.gitlab-ci.yml`: quality, test, build, scan, push, tag-triggered deploy with approval, OIDC to AWS; Vercel project for web; GitHub push mirror                                      | Outline      | 1 week    |
| P9    | `docs/v1-release`                  | README, deployment.md, demo script, screenshots, v1.0.0 tag                                                                                                                          | Outline      | 2-3 days  |

v1.1 backlog (not scheduled): `runReadOnlySql` tool with validator and read-only role, PDF export, scheduled reports with email, EIH connector, Prometheus metrics, API integration test suite, dark mode.

---

## P0: Project foundation (fixed)

```text
You are working in the OpsInsight repository (empty except docs/ and .cursor/rules/). Read
docs/srs.md, docs/architecture.md, docs/decisions.md, and docs/phases-and-prompts.md before
doing anything. Implement Phase P0 only.

Goal: a pnpm monorepo that boots an empty NestJS API, an empty Next.js app, a shared package, and
local infrastructure, with all quality gates wired.

Deliverables:
1. pnpm workspace: apps/api (NestJS, Express adapter), apps/web (Next.js app router, TypeScript,
   Tailwind, shadcn/ui initialized), packages/shared (TypeScript library, built with tsc, consumed
   by both apps). Root package.json scripts: dev, build, lint, format, format:check, typecheck,
   test, db:* placeholders, docker:up, docker:down. .nvmrc with Node 24 and packageManager field
   with the pnpm version.
2. apps/api: NestJS bootstrap with helmet, CORS (origin from env, credentials true), global
   validation pipe using Zod (nestjs-zod or a small custom pipe; justify the choice in an ADR),
   nestjs-pino logging with a correlation id per request (accept X-Request-Id or generate),
   global exception filter producing the envelope from docs/architecture.md section 8, graceful
   shutdown hooks. Config module: a Zod schema for env (NODE_ENV, PORT, DATABASE_URL, DIRECT_URL,
   REDIS_URL, CORS_ORIGIN, JWT placeholders) validated at startup; fail fast. Health module:
   GET /health (liveness) and GET /health/ready (checks a Postgres connection and a Redis PING;
   both are optional dependencies for now behind a simple check so the app runs before Prisma
   exists). Swagger at /docs when NODE_ENV != production. API prefix /api/v1.
3. apps/web: Next.js with a minimal layout, a /health page that calls the API through a
   next.config rewrite (/api/* -> API_URL), Tailwind, shadcn/ui installed with a Button used once.
4. packages/shared: exports the API envelope types and a sample Zod schema used by both apps to
   prove the wiring.
5. Docker Compose: postgres:16 and redis:7 with named volumes and healthchecks; .env.example at
   root and per app. Do not containerize the apps yet.
6. Quality: ESLint (flat config) and Prettier at the root, typecheck per package, a unit test
   runner (choose Vitest or Jest; the API is NestJS, so justify the choice in an ADR and make sure
   Nest DI testing works) with one trivial test per package.
7. CI skeleton: .gitlab-ci.yml with stages install, quality (format:check, lint, typecheck),
   test, build. No deploy yet. Use pnpm caching.
8. Docs: create docs/progress.md with the phase table from docs/phases-and-prompts.md and mark
   P0 in progress. Append ADRs for the choices above to docs/decisions.md (continue numbering).
   Write README.md with stack, prerequisites, how to run.

Constraints: follow .cursor/rules. No auth, no Prisma models, no business modules in this phase.
Stop after P0 and report per the workflow rule.
```

## P1: Prisma schema and demo seed (fixed)

```text
Implement Phase P1 only. Read docs/architecture.md section 4 (data model) and docs/srs.md section
3.2 and 5 first, then inspect apps/api as it exists.

Deliverables:
1. Prisma setup in apps/api: schema with all app tables (User, RefreshToken, Dataset, ImportRun,
   ChatThread, ChatMessage, ToolCallAudit, LlmCallAudit, Report) and sandbox tables (Store,
   Category, Product, SalesLine, InventorySnapshot) exactly as described, with the indexes and
   unique constraints listed. UUID primary keys, bigint for SalesLine and InventorySnapshot ids,
   decimal(18,4) for money and quantities, date (not timestamp) for businessDate, snapshotDate,
   weekStart. Soft-delete column deletedAt on User and Dataset only. Decide and record in an ADR
   whether sandbox tables use a separate Postgres schema or a table prefix.
2. PrismaModule and PrismaService with connect/disconnect lifecycle hooks; DATABASE_URL (pooled)
   for runtime and DIRECT_URL for migrations.
3. First migration created with prisma migrate dev locally; document that all other environments
   use prisma migrate deploy.
4. Seed script (pnpm db:seed), idempotent via upserts:
   - default admin user from SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD (bcrypt),
   - one Dataset "Demo Restaurant Group" (source SEED, status READY),
   - 4 stores, 8 categories, about 90 products with realistic names, prices, costs,
   - 12 months of daily SalesLine rows with weekday and seasonal patterns, a few products that
     clearly decline in the last quarter, a few that grow, occasional promotions (quantity spikes),
   - weekly InventorySnapshot rows with a handful of products intentionally below reorder level in
     the latest snapshot.
   Use a fixed random seed so the data is reproducible. Target 300k to 500k SalesLine rows,
   inserted in batches. Print row counts and the date range at the end and store them on the
   Dataset (rowCounts, dateFrom, dateTo).
5. Unit tests for the generator's pure functions (pattern functions, batching).
6. Update health/ready to really check Prisma. Update .env.example, README, docs/progress.md,
   docs/decisions.md.

Stop after P1 and report per the workflow rule.
```

## P2: Authentication and users (fixed)

```text
Implement Phase P2 only. Read docs/srs.md 3.1, docs/architecture.md sections 3 and 8, and EIH's
ADR-0007 to ADR-0010 summarized in docs/decisions.md if present. Inspect apps/api as it exists.

Deliverables:
1. auth module: POST /auth/login (email, password) returns { accessToken, user } and sets an
   httpOnly, sameSite=lax refresh cookie scoped to /api/v1/auth; POST /auth/refresh rotates the
   refresh token (revoke old, issue new; hash at rest with SHA-256; opaque random token, not a
   JWT); POST /auth/logout revokes and clears the cookie; GET /auth/me returns the current user.
   Access token: short-lived JWT (15 minutes default) with sub and role. Rate limit login
   (@nestjs/throttler). Generic 401 on failure.
2. Guards and decorators: JwtAuthGuard (global by default with a @Public() decorator to opt out),
   RolesGuard with @Roles('ADMIN') and a @CurrentUser() param decorator. Default deny.
3. users module (ADMIN only): list, create (email, role, temporary password returned once),
   deactivate (cannot deactivate self or the last active admin), reset password (new temporary
   password returned once). Soft delete via deletedAt is not exposed yet.
4. Zod DTOs shared in packages/shared for login, user create, user responses (no passwordHash
   ever leaves the API).
5. Unit tests: token hashing and rotation logic, guards (public route passes, missing token
   fails, wrong role fails), last-admin protection.
6. Swagger annotations for all endpoints. Update .env.example (JWT_SECRET, JWT_ACCESS_TTL,
   REFRESH_TTL_DAYS, COOKIE_SECURE), README, docs/progress.md, docs/decisions.md.

Manual verification: provide curl examples for login, refresh with cookie jar, me, logout, and an
ADMIN-only call as VIEWER returning 403.

Stop after P2 and report per the workflow rule.
```

## P3: Datasets and CSV ingest (fixed)

```text
Implement Phase P3 only. Read docs/srs.md 3.2, docs/use-cases.md UC-03 to UC-05, and
docs/architecture.md 5.3. Inspect apps/api and the Prisma schema as they exist.

Deliverables:
1. datasets module: GET /datasets (list with source, status, rowCounts, date range),
   GET /datasets/:id (detail plus latest ImportRuns and sample rows: 10 products, 5 stores,
   20 sales lines), POST /datasets (ADMIN, name only, status IMPORTING), PATCH /datasets/:id
   (ADMIN, rename, archive), DELETE /datasets/:id (ADMIN, hard delete of facts, threads,
   reports in a transaction; refuse for source SEED), POST /datasets/:id/activate and
   GET /datasets/active (per-user active selection stored server side; only READY datasets).
2. ingest module: POST /datasets/:id/imports (ADMIN, multipart, fileType in
   PRODUCTS | STORES | SALES | INVENTORY, size limit from env, CSV only). Stream-parse (csv-parse
   or papaparse in stream mode), validate each row with a Zod template schema, resolve
   externalIds to ids with an in-memory map built once per import, insert in batches of 5,000
   using createMany, collect rejected rows with reasons (store first 100 on ImportRun), update
   Dataset rowCounts/dateFrom/dateTo, set READY when at least products, stores, and sales exist,
   otherwise stay IMPORTING; FAILED with error on crash. Referential rules: SALES requires
   PRODUCTS and STORES already imported; INVENTORY likewise.
3. GET /datasets/templates/:fileType returns the CSV template with header row and two example
   rows. Document the templates in docs/csv-templates.md.
4. Unit tests: row validators (good and bad rows for each file type), batching helper,
   referential resolution, rejection sampling cap.
5. Swagger, .env.example (UPLOAD_MAX_MB, IMPORT_BATCH_SIZE), README, docs/progress.md,
   docs/decisions.md (record the CSV library choice and the READY rule).

Manual verification: curl multipart upload of the four template files into a new dataset, a
second upload with two broken rows, expected import summaries, and the dataset detail response.

Stop after P3 and report per the workflow rule.
```

## P4: Analytical tools (fixed)

```text
Implement Phase P4 only. Read docs/srs.md FR-CHAT-3 and section 4.2, docs/architecture.md
sections 3 and 6, and docs/decisions.md ADR-0009. Inspect apps/api and the Prisma schema.
No LLM in this phase.

Deliverables:
1. tools module with a ToolRegistry. Each tool is a class implementing { name, description (for
   the model), argsSchema (Zod), execute(args, ctx) } where ctx = { datasetId, userId,
   correlationId, source: 'chat' | 'report' | 'debug', messageId?, reportId? }. Tools:
   describeDataset, salesSummary, topSellers, revenueByCategory, productTrend,
   decliningProducts, lowStock, with the argument shapes from the SRS. Periods accept ISO dates
   or named presets (last_month, last_quarter, last_12_weeks, ytd) resolved against the dataset's
   dateTo, never against today's date, so demo data stays meaningful.
2. SQL builders: parameterized SQL via Prisma $queryRaw with tagged templates (or Prisma.sql),
   always filtered by datasetId from ctx, always with a LIMIT (default and max from config), and
   a per-query statement timeout. Row cap applied to what is returned (default 50) with
   meta.truncated. Result shape: { columns: [{ key, label, type }], rows, meta: { period,
   storeScope, rowCount, truncated, durationMs } }.
3. ToolsService.execute(name, rawArgs, ctx): unknown tool -> error; validate args -> on failure
   audit INVALID_ARGS and throw a typed error; on success run, audit OK with rowCount and
   durationMs, on exception audit ERROR with a sanitized message. Audit writes go through
   AuditService in a new audit module (ToolCallAudit only for now).
4. Debug endpoint (ADMIN, non-production only): POST /tools/:name/execute with raw args using the
   active dataset, to test tools without an LLM.
5. Unit tests: each tool's args schema (valid, invalid, preset resolution), each SQL builder's
   generated SQL and parameters (snapshot or string assertions), executor audit behavior for the
   three outcomes, row cap and truncation. Integration test against the seeded database for the
   five reference questions expressed as tool calls, asserting sane shapes and non-empty results.
6. Docs: docs/tools.md listing each tool, arguments, and an example result. Update
   docs/progress.md and docs/decisions.md (period preset rule, raw SQL approach).

Stop after P4 and report per the workflow rule.
```

## P5: Chat and AI (outline; finalize when P4 is merged)

Scope to finalize: ai module (Vercel AI SDK core; provider and model from env; system prompt built from describeDataset; tool loop with max 4 calls; token caps; per-user daily cap in Redis; LlmCallAudit), chat module (threads CRUD, POST message with SSE streaming of text, tool-result tables, chart spec, computed-by parts; ASSISTANT message persisted with parts), refusal behavior, error handling for provider timeouts, eval script `pnpm eval:questions` running the reference questions and printing tool choices and key numbers. Tests: prompt assembly, budget guard, tool loop with a mocked model.

## P6: Reports and jobs (outline; finalize when P5 is merged)

Scope to finalize: `@nestjs/bullmq` setup, worker bootstrap (`pnpm start:worker`, same image), `reports` queue, processor computing KPIs via tools then LLM narrative constrained to KPIs, idempotency by (datasetId, weekStart) and jobId = reportId, retries with backoff, status transitions, Markdown template, GET/POST/retry endpoints, graceful shutdown of worker. Tests: idempotency, KPI assembly, Markdown rendering.

## P7a-P7c: Web (outline; finalize per sub-phase)

P7a: layout, sidebar (Home, Data, Ask, Reports, Activity), login flow with in-memory access token and refresh handling, API client with envelope parsing and error normalization, TanStack Query setup, shared table/filters/states components, rewrites. P7b: Data list/detail/upload with import summary, Ask page with streaming, computed-by panel, table and chart renderers (Recharts). P7c: Reports list/detail/download, Activity filters, polish. Reuse patterns from EIH's client where they fit.

## P8a: Infrastructure (outline; confirm ADR-0004, ADR-0007 first)

Terraform: ECR repos, ECS cluster, task definitions (api, worker) from one image with different commands, ALB + ACM certificate + HTTPS listener, security groups, IAM roles (task execution, task role with Secrets Manager read), GitLab OIDC provider and deploy role, Secrets Manager entries. Provisioning notes for Neon (pooled and direct URLs) and Redis. First deploy done manually from a local build to validate the infrastructure.

## P8b: GitLab pipeline (outline)

`.gitlab-ci.yml` extended: build images with the commit SHA tag, Trivy scan, push to ECR via OIDC, deploy job on `v*.*.*` tags with a manual approval and an `environment: production`, run `prisma migrate deploy` as a one-off ECS task before updating services, health verification. Vercel project for `apps/web` with preview deployments. GitHub push mirror configured; README notes where CI lives.

## P9: Release (outline)

README final, docs/deployment.md, demo script (5 minutes: login, demo dataset, three questions, report, activity), screenshots, CHANGELOG, tag v1.0.0.

---

## Change log

- 2026-09-16: initial version written before scaffold (pre-P0).
