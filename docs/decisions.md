# OpsInsight: Architecture decisions

Append-only. Same style as EIH `docs/decisions.md`. Status values: Proposed, Accepted, Superseded.

## ADR-0001 NestJS (Express adapter) for the API

Status: Accepted

Decision: NestJS with the default Express adapter. No Fastify, microservices, CQRS, or GraphQL in v1.

Reason:

- EIH deliberately used plain Express (EIH ADR-0001) and deferred NestJS. This project is the planned step up, in the same TypeScript/Node family.
- The domain splits into clear modules (auth, datasets, ingest, tools, ai, chat, reports, audit); DI, guards, pipes, and interceptors map directly onto the real cross-cutting needs (auth, validation, audit, correlation id).
- `@nestjs/bullmq` gives first-class queue integration for report jobs.
- Express adapter keeps the knowledge from EIH (middleware, req/res, SSE) usable.

Consequences: a few days of Nest learning in Phase 0 and Phase 2; strict module boundaries documented in `architecture.md`.

## ADR-0002 PostgreSQL, not MongoDB

Status: Accepted

Decision: PostgreSQL for everything (app tables and sandbox fact tables). No MongoDB.

Reason:

- The workload is relational and analytical: sales lines join products, categories, stores, and dates; every tool is a `GROUP BY` / window / period comparison. That is SQL's home ground. MongoDB aggregation pipelines can express it, but they are harder to read, review, and index for this shape, and the LLM tool layer would have to generate or template pipelines instead of parameterized SQL.
- Safety story is simpler in SQL: parameterized statements, a read-only role with `SELECT` on one schema, `statement_timeout`, `LIMIT` enforcement, and later a validator for constrained SQL. Equivalent guardrails for generated Mongo pipelines are less mature and less legible to a reviewer.
- Integrity: foreign keys and unique constraints (`Product(datasetId, externalId)`, `Report(datasetId, weekStart)`) do real work during CSV import and job idempotency. Mongo pushes that into application code.
- Continuity: Prisma and Postgres knowledge from EIH transfers; the new learning budget goes to NestJS, LLM tooling, and queues, not to a second database paradigm.
- Where documents genuinely help (chat message parts, import rejected samples, KPI snapshots), Postgres `jsonb` covers it. `pgvector` is available later if RAG is added.

When MongoDB would have been the right call: document-centric data with no joins, schemaless ingestion of heterogeneous events, or a team already operating Mongo in production. None apply here.

## ADR-0003 Prisma as ORM; migrations with `migrate deploy` only outside local

Status: Accepted

Decision: Prisma (latest stable at Phase 0; if Prisma 7, use the driver adapter `@prisma/adapter-pg` and `prisma.config.ts`). Production and any shared environment run `prisma migrate deploy` only.

Reason: same reasoning as EIH ADR-0002 and its deployment doc; the adapter setup is a small, worthwhile increment over EIH's pinned Prisma 6.

## ADR-0004 Hosted Postgres: Neon for the demo environment, RDS remains a config swap

Status: Accepted (2026-12-09, confirmed for P8a; Neon project in AWS eu-central-1, see ADR-0033)

Refined by ADR-0040 (Neon region and database name as deployed).

Decision: Local development uses Postgres in Docker Compose (as in EIH). The deployed demo environment uses Neon. The application depends only on `DATABASE_URL` (pooled) and `DIRECT_URL` (migrations), so moving to Amazon RDS later is configuration, not code.

Trade-offs considered:

| Aspect                              | Docker locally + RDS (EIH way)                             | Neon                                                                                                                              |
| ----------------------------------- | ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Cost for a portfolio demo           | RDS smallest instance is a monthly bill even when idle     | Free tier, scale to zero                                                                                                          |
| Setup effort                        | VPC, subnets, security groups, parameter groups, snapshots | Minutes; connection strings                                                                                                       |
| Branching per feature or per CI run | Manual snapshots/restores                                  | Built-in database branches (useful for merge-request preview databases)                                                           |
| Cold start                          | None                                                       | Free tier suspends after inactivity; first query after idle is slower. Mitigate with pooled URL, a readiness ping, or a paid tier |
| Connection model                    | Direct                                                     | PgBouncer pooling; Prisma needs `?pgbouncer=true` on the runtime URL and a direct URL for migrations                              |
| Enterprise credibility              | Strong: VPC, IAM, backups, encryption story                | Serverless story; different but also relevant                                                                                     |
| Vendor lock-in                      | AWS                                                        | Neon (standard Postgres; migration is a dump/restore)                                                                             |
| Extensions                          | Full RDS list                                              | Common ones including `pgvector`                                                                                                  |

Reason for Neon in v1: cost and speed, plus learning a serverless Postgres and its pooling constraints, which is a different lesson than EIH taught. Reason for keeping RDS one config change away: enterprise interviews will ask about it, and EIH already proves you can run it.

## ADR-0005 Redis and BullMQ for background jobs

Status: Accepted

Decision: Redis 7 (Docker locally) with BullMQ via `@nestjs/bullmq`. One queue `reports` in v1. Worker runs from the same image in worker mode.

Reason: report generation calls the LLM and several queries; it should not block an HTTP request and needs retries and idempotency. BullMQ is the standard Node choice and teaches queue semantics (job ids, backoff, concurrency, graceful shutdown). Hosted Redis for the demo: Upstash (cheap) or ElastiCache Serverless; an in-task Redis container is acceptable for a demo because report jobs are idempotent and re-triggerable. Resolved 2026-12-09 by ADR-0033: ElastiCache Valkey (single node, `noeviction`) inside the Terraform stack.

## ADR-0006 GitLab as primary code host and CI, GitHub as push mirror

Status: Accepted (2026-09-16)

Decision: Create the repository on GitLab.com, run GitLab CI/CD, and configure a push mirror to a GitHub repository for portfolio visibility.

Reason:

- EIH already demonstrates GitHub Actions (CI, OIDC to AWS, environments, tag-triggered deploy). Repeating it teaches little.
- GitLab CI is common in enterprises, especially self-hosted. Its model is different enough to be worth learning: stages and `needs`, `rules`, `include` templates, environments and review apps, protected tags, built-in container registry, merge-request pipelines, OIDC `id_tokens` to AWS.
- A push mirror keeps the code on GitHub so recruiters find it; the README states that CI runs on GitLab and links the pipelines.

Trade-offs:

- Free tier compute minutes are limited (400 per month at the time of writing); keep jobs lean and cached.
- Fewer marketplace actions; more shell scripting in `.gitlab-ci.yml`. That is part of the lesson.
- Two remotes to understand: mirror is one-way, GitHub becomes read-only; open issues and MRs on GitLab.

Alternative rejected: stay on GitHub and vary only the deployment target. Kept as fallback if GitLab minutes or friction block progress.

## ADR-0007 Deployment target: containers on ECS Fargate with Terraform, web on Vercel

Status: Accepted (2026-09-16). Re-confirmed 2026-12-09; topology, cost, and sizing refined in ADR-0033.

Decision: API and worker run as two ECS Fargate services (images in ECR, secrets in AWS Secrets Manager) behind an ALB with ACM TLS. Infrastructure is defined in Terraform. Next.js runs on Vercel with preview deployments per merge request. Deploys are triggered from `vX.Y.Z` tags in GitLab CI with a manual approval step, authenticating to AWS via GitLab OIDC (no long-lived keys, same principle as EIH).

Reason:

- EIH covered the "one VM" shape: EC2, Docker Compose, NGINX, certbot, SSM. The next lesson is managed containers and infrastructure as code, which EIH lacks (its AWS setup was manual console work).
- Two services from one image (api, worker) is a natural fit for ECS task definitions and shows real operational thinking.
- Vercel for Next.js removes NGINX and TLS chores and adds preview environments, which pair well with Neon branches.
- Staying on AWS keeps the job-market story consistent while changing the architecture.

Trade-offs:

- Cost: ALB plus two small Fargate tasks is a real monthly bill (higher than EC2 t-class). Mitigation: scale worker to zero when idle, use the smallest task sizes, document the budget, tear down when not demoing (Terraform makes that safe).
- Learning load: Terraform plus ECS plus GitLab CI in one phase. Mitigation: Phase 8 is split into 8a (Terraform + ECR + ECS with a manual push) and 8b (GitLab pipeline automation).

Alternatives:

- PaaS (Fly.io, Render, Railway) for api and worker: cheapest and fastest, good fallback if Phase 8 runs long; weaker infrastructure story.
- Repeat the EIH EC2/Compose/NGINX shape: known, cheap, no new learning.
- Kubernetes (EKS): too much for a portfolio v1.

## ADR-0008 Vercel AI SDK core inside NestJS for LLM access

Status: Accepted

Decision: Use the Vercel AI SDK core (`ai` plus a provider package) as the LLM client in the `ai` module; the web app uses the matching React hook against the Nest SSE endpoint.

Reason: tools are declared with Zod schemas (already the validation library everywhere), streaming and the tool-call loop are handled, and switching providers or models is configuration. Alternative: the provider's raw SDK, which means writing the loop and stream protocol by hand; kept as fallback if the SDK's Express/Nest integration causes friction.

## ADR-0009 Tools only in v1; constrained free-form SQL deferred to v1.1

Status: Accepted

Decision: The LLM can call only allowlisted, parameterized tools in v1. A `runReadOnlySql` tool with a validator and a read-only DB role is a v1.1 item.

Reason: it keeps correctness and safety provable in the first release, and gives an honest interview talking point ("here is why I did not let the model write SQL first, and here is the plan to allow it safely").

## ADR-0010 Same-origin API through Next.js rewrites

Status: Accepted

Decision: The browser calls `/api/*` on the web origin; Next.js rewrites proxy to the API URL. The refresh cookie stays first-party, `sameSite=lax`, `httpOnly`, path-scoped to the auth routes.

Reason: preserves EIH's proven cookie design without NGINX in front of both apps, and works identically on Vercel and locally.

## ADR-0011 Request validation with `nestjs-zod` instead of a custom pipe or `class-validator`

Status: Accepted (P0)

Decision: `ZodValidationPipe` from `nestjs-zod` is registered as the global `APP_PIPE`. DTOs are created with `createZodDto(schema)` from Zod schemas that live in `packages/shared`. `cleanupOpenApiDoc` post-processes the Swagger document so the Zod-derived schemas render correctly.

Reason:

- Zod is already the validation library for env, tool arguments, CSV rows, and the web app. One schema language everywhere; no parallel `class-validator` decorators to keep in sync.
- Schemas in the shared package are consumed by both the API (validation) and the web (form validation, response typing). `class-validator` classes cannot be shared with a Next.js client without dragging in decorator metadata.
- `nestjs-zod` adds Swagger integration on top of the pipe. A hand-written pipe would have been 30 lines, but it would not produce OpenAPI schemas, and P0 requires Swagger.
- Failure mode is explicit: `ZodValidationException` is mapped to `VALIDATION_ERROR` (400) with the flattened issues by `AllExceptionsFilter`, so clients get field-level feedback inside the standard envelope.

Trade-off: another dependency whose major versions have historically tracked Zod major versions (Zod 4 required nestjs-zod 5). Pinned in `apps/api/package.json`; revisit only if it blocks a Zod upgrade.

## ADR-0012 Vitest (with SWC) as the single test runner, including the NestJS API

Status: Accepted (P0)

Decision: Vitest in all three packages. For `apps/api`, `unplugin-swc` transforms TypeScript with `decoratorMetadata: true` so Nest's dependency injection works under test. Test files are `*.test.ts` next to the code they test.

Reason:

- One runner, one config style, and one mental model across `packages/shared`, `apps/web`, and `apps/api`. Jest for the API plus Vitest for the web would mean two assertion libraries, two mocking APIs, and two coverage reports.
- Vitest is the runner the EIH client already used, so the experience carries over.
- The NestJS documentation describes exactly this setup (Vitest plus SWC) as the supported alternative to Jest; `@nestjs/testing` works unchanged. Verified in P0 by the health controller test, which builds a `TestingModule` with a mocked service.
- Vite's default esbuild transform drops decorator metadata, which is why SWC is required. This is the only non-default piece of configuration and it is documented in `apps/api/vitest.config.mts`.

Trade-off: Nest's CLI scaffolding (`nest generate`) still emits `*.spec.ts` files written for Jest. They are excluded from the build (`tsconfig.build.json`) and not matched by Vitest; delete them or rename to `*.test.ts` when generating code with the CLI.

## ADR-0013 Nest build runs without TypeScript incremental mode

Status: Accepted (P0)

Decision: `apps/api/tsconfig.build.json` sets `incremental: false`. `tsconfig.json` (used by `typecheck` and the editor) keeps `incremental: true`.

Reason: `nest-cli.json` has `deleteOutDir: true`, so every `nest start --watch` empties `dist/`. The incremental cache (`tsconfig.build.tsbuildinfo`) lives outside `dist/`, so TypeScript believed the output was current, reported "Found 0 errors", and emitted nothing. Node then failed with `Cannot find module 'dist/main'`. Disabling incremental mode for the build only removes the stale-cache path while keeping fast editor and typecheck feedback.

## ADR-0014 Sandbox facts live in Postgres schema `sandbox`, app tables in schema `app`

Status: Accepted (P1)

Decision: Application tables (`User` through `Report`) are in Postgres schema `app`. Fact tables (`Store`, `Category`, `Product`, `SalesLine`, `InventorySnapshot`) are in schema `sandbox`.

Alternative rejected: one schema and a table-name prefix. A prefix would not match the v1.1 read-only role, which is granted on a schema.

Reason: `docs/architecture.md` left this choice to Phase P1, and `docs/srs.md` section 5 says a later read-only database role will have `SELECT` only on the sandbox schema. `GRANT SELECT ON ALL TABLES IN SCHEMA sandbox` does that in one statement. A prefix such as `sandbox_sales_line` would mix facts with app tables in `public` and force the role grant to list tables. Prisma multi-schema support is generally available, so each model is marked `@@schema`.

Also recorded here because the ERD did not spell them out:

- `RefreshToken.tokenHash` is unique. Phase P2 looks up the hashed opaque token.
- `Category(datasetId, name)` is unique so the seed can upsert categories. The ERD has no other natural key.
- `ImportRun.status` is `RUNNING | SUCCEEDED | FAILED`. `LlmCallAudit.status` is `OK | ERROR`. The ERD named both columns without values.
- Foreign-key indexes were added on the relations the later modules filter by (refresh tokens by user, threads by user and dataset, messages by thread, and so on), in addition to the analytical indexes listed in the architecture.

## ADR-0015 Prisma 7: pooled URL at runtime, direct URL for the CLI

Status: Accepted (P1)

Decision: Prisma ORM 7 with `@prisma/adapter-pg`. `PrismaService` connects with `DATABASE_URL`. `prisma.config.ts` points the CLI (`migrate`, `studio`) at `DIRECT_URL`, falling back to `DATABASE_URL`. The generated client uses `moduleFormat = "cjs"` and is written to `apps/api/src/generated/prisma` (gitignored). `prisma generate` runs before lint, typecheck, test, and build so CI does not need a database to compile.

Reason: ADR-0003 required the driver adapter and `prisma.config.ts` if the project landed on Prisma 7. Prisma 7 removed `directUrl` from the schema; the CLI URL in `prisma.config.ts` is the direct connection, because Neon's pooled URL cannot run migrations. The API process keeps using the pooled URL. Nest compiles CommonJS, and Prisma infers ESM from `module: NodeNext` unless `moduleFormat` is set, which fails at runtime with `exports is not defined`.

`migrate dev` is local only. Every other environment uses `prisma migrate deploy` (ADR-0003, NFR-REL-4).

## ADR-0016 Demo seed upserts master data and replaces fact rows

Status: Accepted (P1)

Decision: `pnpm db:seed` upserts the admin user (by email), the demo dataset (fixed id), stores (by `datasetId + externalId`), categories (by `datasetId + name`), and products (by `datasetId + externalId`). It then deletes and reinserts `SalesLine` and `InventorySnapshot` rows for that dataset in batches of 5,000. Quantities come from pure functions and the fixed seed `20260106`.

Reason: Sales lines and inventory snapshots have no natural unique key, only a surrogate bigint. Upserting hundreds of thousands of them would require a key the ERD does not have. Replacing the fact rows makes a second run end in the same dataset. The password from `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` is bcrypt-hashed and is not required for the API process to boot.

## ADR-0017 Opaque refresh tokens, default-deny guards, in-memory login limit

Status: Accepted (P2)

Decision:

- The refresh token is 32 random bytes, base64url, stored only as a SHA-256 hex digest in `RefreshToken.tokenHash`. It is not a JWT. The cookie is `refresh_token`, `httpOnly`, `sameSite=lax`, `Secure` from `COOKIE_SECURE`, path `/api/v1/auth` (ADR-0010).
- Refresh rotates: the presented row is revoked and a new row is inserted in one transaction. A revoked token presented again revokes every still-live token for that user (reuse). An unknown or expired token is a plain `401` and does not revoke the rest of the family. The error is thrown after the transaction commits, so a reuse update is not rolled back.
- The access JWT carries `sub` and `role` and lasts `JWT_ACCESS_TTL` (default `15m`). `JwtAuthGuard` still loads the user and uses the database role, and it rejects a user who is inactive or soft-deleted. Deactivation therefore applies before the access token expires.
- `JwtAuthGuard` is global. A route is anonymous only with `@Public()`. `RolesGuard` runs after it. A route with no `@Roles()` allows every authenticated user; `@Roles('ADMIN')` narrows that. Missing or bad credentials are `401`. The wrong role is `403`.
- Login is limited to 10 requests per minute per client with `@nestjs/throttler` in memory, on the login route only. Health is not throttled. Redis-backed limits wait until chat rate limits need a shared store.
- Emails are stored lowercase. Passwords use bcrypt with 12 rounds, the same cost as the demo seed. Login failure is always `401` `Invalid email or password`, including an unknown email (a dummy bcrypt compare keeps the timing close).
- Admin create and password reset return a temporary password once. `passwordHash` is not on any response schema. Deactivate sets `isActive` to false. It refuses the caller and the last active admin. `deletedAt` is not an API operation in this phase. A user cannot change their own password yet (FR-AUTH-6).

Reason: This matches SRS 3.1 and the EIH cookie design already adopted in ADR-0010. The EIH ADR-0007 to ADR-0010 text is not copied into this repository; the behavior above is the local record. An in-memory login limit is enough for a single API process in v1 and adds no new environment variable. Reloading the user closes the window where a deactivated admin could keep calling admin routes until the JWT expired.

## ADR-0018 CSV import with csv-parse, and when a dataset is READY

Status: Accepted (P3)

Decision:

- CSV files are parsed with `csv-parse` in stream mode from a temp file. Papa Parse was the other option in the phase prompt; `csv-parse` is a Node transform stream and does not pull in a browser parser. The whole import runs in one Prisma transaction (3 minute timeout) so a crash rolls back the fact rows already inserted. The API then marks the `ImportRun` and the dataset `FAILED`. The client sees `IMPORT_FAILED` and a short message. Prisma error text is not returned; a Prisma code such as `P2002` is included when one exists.
- A dataset becomes `READY` only when it has at least one product, one store, and one sales line. Inventory does not count toward `READY`. Otherwise a successful import leaves the dataset `IMPORTING`. A header that does not match the template rejects the file with 400 and does not change a dataset that was already `READY`. Sales and inventory are refused with 409 until products and stores exist. Duplicate `externalId` values are rejected rows, not a crashed import. The first 100 rejection reasons are stored; the rejected count includes the rest.
- The active dataset is `User.activeDatasetId`, added in this phase because the ERD had no column for FR-DATA-5. It points at a `READY` dataset and is cleared when that dataset is archived, deleted, or no longer `READY`. `ImportRun.error` was added for the failure reason; the ERD named the run but not that column.
- `deletedAt` on `Dataset` stays unused. Delete is a hard delete of facts, threads, reports, and the dataset row, and it refuses `source = SEED`. There is no separate row-count cap; `UPLOAD_MAX_MB` (default 50) is the upload limit from NFR-SEC-6.

Reason: Streaming keeps a large sales file off the heap while Zod still checks every row. One transaction matches the "crash leaves a retryable dataset" rule without duplicate sales lines from a half-finished file. The READY rule matches the phase prompt: inventory is useful but a dataset without sales is not queryable. The two new columns are the smallest schema change that stores the active selection and the import error on the server.

## ADR-0019 Period presets against dataset dateTo; parameterized Prisma.sql for tools

Status: Accepted (P4)

Decision:

- Named period presets (`last_month`, `last_quarter`, `last_12_weeks`, `ytd`) resolve against the dataset's `dateTo`, never against the wall clock. Explicit `{ from, to }` ranges are accepted when they fall inside `[dateFrom, dateTo]`. That keeps the 2025 demo seed meaningful after the calendar moves on.
- Analytical SQL is built with `Prisma.sql` tagged templates and run through `$queryRaw` inside a transaction that sets `statement_timeout` with `SET LOCAL`. Every query filters by `datasetId` from the server context and applies a `LIMIT`. Rows returned to callers are capped (`TOOL_ROW_LIMIT_DEFAULT` / `TOOL_ROW_LIMIT_MAX`, default 50 / 200) with `meta.truncated` when the SQL returned one extra row. There is no free-form SQL tool in v1 (ADR-0009).
- `ToolsService.execute` is the only entry for tool runs. Unknown names are 404. Invalid Zod args write `ToolCallAudit` with `INVALID_ARGS`. Success writes `OK` with `rowCount` and `durationMs`. Exceptions write `ERROR` with a short sanitized message. Audit writes go through `AuditService` only (`ToolCallAudit` in this phase).
- `POST /tools/:name/execute` is ADMIN-only and refused in production. It uses the caller's active READY dataset so tools can be exercised without an LLM.

Reason: Presets anchored to `dateTo` match the phase prompt and avoid "empty last month" on a frozen demo year. `Prisma.sql` keeps parameters bound and the SQL reviewable in unit tests via `sql` / `values`, without introducing a query builder. A dedicated audit module keeps the write path ready for `LlmCallAudit` in P5 without letting tools touch Prisma audit tables directly.

## ADR-0020 Vercel AI SDK v7 tool loop (`stopWhen` + `stepCountIs` + `tool`)

Status: Accepted (P5)

Decision: Chat and narrative generation use the Vercel AI SDK core package `ai@7.0.164` with `@ai-sdk/openai@4.0.110` (or `@ai-sdk/openai-compatible@3.0.86` when `AI_BASE_URL` / `AI_PROVIDER=openai-compatible` is set). The tool-calling loop is `streamText({ tools, stopWhen: stepCountIs(AI_MAX_TOOL_CALLS + 1), maxOutputTokens, abortSignal })`. Allowlisted tools are registered with `tool({ description, inputSchema, execute })` where `inputSchema` is the existing Zod args schema from `ToolRegistry`. Unit tests use `MockLanguageModelV3` and `convertArrayToReadableStream` from `ai/test`.

Reason: ADR-0008 committed to the Vercel AI SDK for provider portability. Between majors the stop API moved from `maxSteps` to `stopWhen` / `stepCountIs`, and tool schemas moved from `parameters` to `inputSchema`. Recording the exact majors and API surface here avoids guessing when the next upgrade lands.

## ADR-0021 Project-owned SSE chat stream contract

Status: Accepted (P5)

Decision: `POST /chat/threads/:id/messages` streams Server-Sent Events whose `event` names and JSON payloads are owned by OpsInsight (`chatStreamEventSchema` in `packages/shared`): `message_start`, `text_delta`, `tool_call`, `tool_result`, `chart`, `computed_by`, `message_end`, `error`. The API does not expose the AI SDK UI message stream / data stream protocol to the web.

Reason: Tables and charts must render from allowlisted tool output, not from model markdown. Keeping a project-owned contract decouples the Next.js client from AI SDK major upgrades and lets ASSISTANT `parts` reuse the same shapes for live streaming and thread reload.

## ADR-0022 LlmCallAudit granularity and ASSISTANT parts (no TOOL role rows)

Status: Accepted (P5)

Decision:

- Exactly one `LlmCallAudit` row is written per `AiService.streamAnswer` (or `generateText`) call, with prompt/completion tokens aggregated across steps, model name, duration, `costEstimate` from `AI_INPUT_COST_PER_MTOK` / `AI_OUTPUT_COST_PER_MTOK`, status `OK` or `ERROR`, `correlationId`, and `messageId` (or later `reportId`).
- Tool calls and results for a turn are stored inside the ASSISTANT message `parts` JSON (`tool_call`, `tool_result`, `chart`, `computed_by`, `text`). The Prisma `ChatRole.TOOL` enum value stays reserved and is not used for persistence in v1.

Reason: One LLM audit row per user question keeps cost and volume readable without one row per multi-step generation. Embedding tool evidence in ASSISTANT parts keeps a single timeline for the UI and avoids inventing TOOL-role history that the model should not be resent on later turns (history is last-20 text only).

## ADR-0023 ASSISTANT-row-first persistence for chat messages

Status: Accepted (P5)

Decision: On `POST .../messages`, after the daily budget check, the API inserts the USER message, then inserts an ASSISTANT message with empty `content` / `parts` to obtain `messageId` before any tool or LLM work. `ToolCallAudit` and `LlmCallAudit` reference that id. When the stream finishes (or the client aborts / the provider errors), the ASSISTANT row is updated with the final narrative and ordered parts. On abort, a final text part records the disconnect.

Reason: Audit foreign keys need a stable `messageId` while tools run. Creating the ASSISTANT row first avoids orphaned audit rows and matches the sequence in `docs/architecture.md` §5.1.

## ADR-0024 Shared RedisModule and daily AI cap keys

Status: Accepted (P5)

Decision: `apps/api/src/redis/RedisModule` is `@Global()` and exports one shared `ioredis` client (`REDIS_CLIENT`) created from `REDIS_URL` with `lazyConnect`, a bounded `retryStrategy`, `enableOfflineQueue: false`, and `quit()` on module destroy. `HealthService` uses that client (still 2 s timeouts and sanitized reasons; readiness is `degraded` when Redis is down). The per-user daily AI request counter is Redis key `ai:daily:{userId}:{YYYY-MM-DD}` (UTC day): `INCR` then `EXPIRE` to end of that UTC day. Exceeding `AI_DAILY_REQUEST_CAP` returns HTTP 429 with code `AI_DAILY_CAP_EXCEEDED` and `details.resetAt`. `DescribeDatasetCache` uses `ai:describe:{datasetId}` with a 10-minute TTL.

Reason: A single client avoids competing reconnect loops between health and budget/cache. UTC day keys are simple to reason about and match the phase prompt. Health must not crash the process when Redis is unavailable.

## ADR-0025 BullMQ connection options and worker entrypoint

Status: Accepted (P6)

Decision:

- BullMQ is wired with `@nestjs/bullmq` and a dedicated connection built from `REDIS_URL` via `bullmqConnectionFromUrl` (`maxRetriesPerRequest: null`). The shared health/budget ioredis client (`enableOfflineQueue: false`) is not reused.
- One queue named `reports`. Default job options: `attempts` from `REPORTS_JOB_ATTEMPTS` (default 3), exponential backoff starting at 5 s, `removeOnComplete: 100`, `removeOnFail: 500`.
- Worker mode is a separate Nest entrypoint (`apps/api/src/worker.ts` → `WorkerModule`), not an env flag. The HTTP `AppModule` registers the queue producer (`ReportsModule`); the worker registers `ReportsProcessor` only (`ReportsWorkerModule`). Scripts: `dev:worker`, `start:worker`.
- Graceful shutdown: `ReportsProcessor.onModuleDestroy` closes the BullMQ Worker (force after 30 s) before Prisma disconnects via Nest lifecycle hooks.

Reason: BullMQ requires blocking reconnect semantics that conflict with the health client's fail-fast settings. Separate entrypoints keep the deployables explicit (same image, two processes) and match ADR-0005 without a mode switch that is easy to misconfigure.

## ADR-0026 Report jobId = reportId idempotency and regenerate

Status: Accepted (P6)

Decision:

- Each BullMQ job uses `jobId = reportId`. Enqueue removes any prior job with that id first so completed/failed leftovers do not block a re-queue.
- `Report` is unique on `(datasetId, weekStart)`. `POST /reports` returns an existing `DONE` row unchanged when `regenerate` is absent/false. Otherwise the row is set to `QUEUED` (clearing error/content/kpis) and enqueued.
- The processor re-reads the row and exits early if status is already `DONE` and `jobId` matches the current job (a late retry after success must not regenerate).
- `POST /reports/:id/retry` is allowed only for `FAILED`: remove the failed BullMQ job, set `QUEUED`, re-add with the same `jobId`.

Reason: Stable job ids give BullMQ-level dedupe and make retries safe. The regenerate flag preserves FR-REPORT cache behaviour for completed weeks while still allowing an intentional rebuild.

## ADR-0027 Report completion without AI_API_KEY

Status: Accepted (P6)

Decision: When `AI_API_KEY` is unset, the report worker still runs all allowlisted KPI tools, stores `Report.kpis`, and writes Markdown with a fixed Action items note (`AI_UNAVAILABLE_NARRATIVE`). Status is `DONE`. No `LlmCallAudit` row is written for the missing narrative. Chat remains 503 `AI_NOT_CONFIGURED` without a key (P5).

Reason: KPI sections are useful for demos and local smoke tests without a provider bill. Chat answers cannot be grounded the same way without a model, so the two surfaces degrade differently.

## ADR-0028 Web session restore and `(app)` route-group protection

Status: Accepted (P7a)

Decision:

- The access JWT is held only in memory (`AuthProvider` + `setAccessToken`). The refresh token stays in the httpOnly cookie (path `/api/v1/auth`, ADR-0017). Nothing auth-related is written to `localStorage`.
- On app load, `AuthProvider` restores the session by `POST /api/v1/auth/refresh` (credentials include) then `GET /api/v1/auth/me`. Failure → anonymous.
- The API client attaches `Authorization: Bearer <access>` and, on HTTP 401, runs a single shared refresh promise then retries the original request once (`skipAuthRefresh` on login/refresh/logout to avoid loops).
- Authenticated UI lives under the Next.js `(app)` route group. That group's client layout waits for restore, redirects to `/login` when anonymous, and otherwise renders `AppShell`. Public routes (`/login`, `/health`) sit outside the group. Role-aware nav hides Activity (and future user management) for non-ADMIN roles.

Reason: Same-origin rewrite (ADR-0010) + cookie refresh matches the API security model without exposing tokens to JS storage. A client layout gate is enough for v1 SPA-style pages; middleware JWT checks would need the access token in a cookie or a BFF session, which we deliberately avoid. Shared refresh coalescing prevents stampedes after expiry.

## ADR-0029 Chat SSE consumer: fetch + ReadableStream (not EventSource)

Status: Accepted (P7b)

Decision: The Ask client consumes `POST /chat/threads/:id/messages` with `apiFetch(..., { parseEnvelope: false })`, then reads `response.body` through a `ReadableStream` reader + `TextDecoder`. A pure `sse.ts` parser reassembles `event:` / `data:` frames across chunks (including CRLF). Payloads are validated with `chatStreamEventSchema.safeParse`; invalid frames are dropped (and `console.warn` in development). `EventSource` is not used.

Reason: The message route is an authenticated POST with a JSON body and an `Authorization` header. Browser `EventSource` only supports GET and cannot attach a Bearer token or request body. Same-origin rewrite keeps cookies available for refresh, but the access token still must travel on the request header.

## ADR-0030 Tool-backed tables/charts and Markdown-lite

Status: Accepted (P7b)

Decision:

- Tables and charts render only from `tool_result` / `chart` message parts. Chart series are joined to the matching `tool_result` by `callId`. Model text never supplies table numbers.
- Charts use Recharts (`bar` / `line`) driven by `ChartSpec`. No chart library beyond Recharts.
- ASSISTANT prose uses a tiny Markdown-lite renderer (paragraphs + inline `` `code` `` only). No Markdown library is added.

Reason: NFR/AI safety requires numbers and charts to come from allowlisted tool output. Keeping prose rendering minimal avoids XSS from raw HTML and avoids a heavy dependency for a surface that intentionally forbids markdown tables.

## ADR-0031 Audit read API shape (pagination meta, source, usage groupBy)

Status: Accepted (P7c)

Decision:

- Admin-only `GET /audit/tool-calls` and `GET /audit/llm-calls` return `{ success: true, data: rows, meta: { page, pageSize, total } }` (envelope already supports passthrough when `success` is present).
- Tool-call `source` is derived: `messageId` set → `chat`; else `reportId` set → `report`; else `debug`. Filters use the same predicates.
- Date filters `from`/`to` are inclusive UTC calendar days on `createdAt`. `pageSize` defaults to 25 and clamps at 100.
- `GET /audit/usage/daily` aggregates with SQL `date_trunc` on `app` audit tables and zero-fills missing days in the requested range (default last 30 UTC days).
- Shared Zod contracts live in `packages/shared/src/audit.ts` and drive both Nest DTOs and the Activity filter form.

Reason: Paginated admin lists need stable meta without inventing a second response shape. Deriving source from FK presence avoids a stored column. Zero-fill keeps charts continuous for empty days.

## ADR-0032 Client role gating is cosmetic

Status: Accepted (P7c)

Decision: The web hides Activity and Users nav (and shows empty states on those routes) for non-ADMIN roles. Authorization remains on the API via global `RolesGuard` + `@Roles('ADMIN')`. A VIEWER who types `/activity` or `/users` still receives HTTP 403 from the API if they call those endpoints.

Reason: SPA route guards improve UX but are not a security boundary. Keeping enforcement on the server matches ADR-0017 / the existing auth model and avoids duplicating permission logic.

## ADR-0033 Demo deployment topology for v1 (refines ADR-0007)

Status: Accepted (2026-12-09, P8 re-baseline). P8a and P8b record their own ADRs for anything that deviates while implementing.

Refined by ADR-0039 (GitLab OIDC trust by project ID) and ADR-0040 (Neon region as deployed).

Context: Hassan confirmed ECS Fargate for the API and worker, Vercel for Next.js, and Terraform for AWS. Before writing the P8a prompt, the remaining open choices (Redis host, network layout, where secrets live, who applies Terraform, how production web ships) needed to be fixed so the prompt does not invent them.

Decision:

- Region: one variable, default `eu-central-1`, with the Neon project in the same AWS region. Vercel's edge proxies the rewrite, so the web region is not pinned.
- One environment (`demo`), one Terraform root `infra/demo/` with files split by concern and no custom modules. A separate `infra/bootstrap/` creates the S3 state bucket. State locking uses S3-native `use_lockfile` (Terraform >= 1.10), not a DynamoDB table.
- Network: no NAT gateway. ECS tasks run in public subnets with public IPs and a security group that accepts traffic only from the ALB security group (the worker accepts nothing). ElastiCache sits in private subnets reachable only from the api and worker security groups.
- Redis: ElastiCache Valkey, one `cache.t4g.micro` node, TLS in transit, encrypted at rest, custom parameter group with `maxmemory-policy noeviction` because BullMQ must not lose keys. No AUTH token in v1; the security group is the boundary.
- Secrets: one Secrets Manager secret (JSON keys `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `AI_API_KEY`). Terraform creates the secret without a value; values are put with the AWS CLI, so they never appear in Terraform state, tfvars, or the repository. ECS injects keys with `valueFrom` through the execution role. The task role has no permissions.
- Tasks: one image, three task definitions (api, worker, migrate). Only the migrate task receives `DIRECT_URL`. Migrations run as a one-off ECS task before services update. The demo seed runs once from a developer machine against Neon's direct URL, so `tsx` stays out of the image.
- Ownership of task definitions: Terraform creates the first revision; deploy scripts register later revisions pinned to the image digest. Services use `ignore_changes = [task_definition]` so `terraform apply` does not roll back a release.
- Terraform runs from Hassan's machine in v1. CI only formats, validates, and lints it. CI gets two narrow OIDC roles: push to ECR (develop, main, tags) and deploy (tags only).
- Web: Vercel Git integration for merge-request previews only. Production web deploys from the GitLab tag pipeline with the Vercel CLI, so the API and web ship from the same tag, matching the "deploys from tags only" rule. Previews use the demo API.
- Proxy hops: production sets `TRUST_PROXY_HOPS=2` (Vercel edge, then ALB) so `req.ip` and the throttler see the client.
- Cost guard: AWS Budgets alert, desired counts can drop to 0, and `terraform destroy` is the documented teardown (Neon and the state bucket survive).

Rough monthly cost while running (verify with the AWS pricing calculator at P8a): ALB about $20, API task 0.5 vCPU / 1 GB about $18, worker 0.25 vCPU / 0.5 GB about $9, ElastiCache `t4g.micro` about $13, public IPv4 addresses about $15, Secrets Manager, ECR, and logs a few dollars. About $75 a month in total, close to zero when torn down. Neon free tier and Vercel Hobby are $0.

Trade-offs:

- Public-subnet tasks save about $35 a month in NAT cost but give tasks public IPs. Inbound is still closed by security groups; a production environment would use private subnets with NAT or VPC endpoints (backlog).
- No Redis AUTH relies on network isolation alone. Acceptable for a demo holding only queue state and counters; RBAC user is backlog.
- The Vercel CLI deploy needs a long-lived Vercel token (no inbound OIDC). It is a masked, protected GitLab variable usable only on protected tags, and is rotated on a schedule.
- Applying Terraform by hand is less automated than plan/apply in CI, but avoids giving CI an admin-level role in v1.
- The ALB is publicly reachable, so the API can be called without going through Vercel. Auth, CORS, and throttling still apply; an origin-verify header is backlog.

Alternatives rejected for v1: Upstash Redis (outside the AWS/Terraform story, and BullMQ polling burns per-command quotas), ElastiCache Serverless (cluster-mode endpoint requires BullMQ hash-tag prefixes), NAT gateway, Terraform workspaces for a second environment that does not exist yet, Vercel production on push to `main`.

## ADR-0034 Production API image and P8a deploy mechanics

Status: Accepted (P8a)

Decision:

- One multi-stage Dockerfile (`apps/api/Dockerfile`, context = repository root) builds a `linux/amd64` image from `node:24-bookworm-slim` (glibc) so `bcrypt` and Prisma engines load. Runtime user is `node`. No image `HEALTHCHECK` (ALB checks the API; ECS restarts a crashed worker).
- Build uses Corepack `pnpm@11.15.1`, `pnpm fetch`, offline filtered install, builds `@opsinsight/shared` then `@opsinsight/api`, then `pnpm --filter @opsinsight/api deploy --prod /out`. Workspace package injection uses `injectWorkspacePackages: true` in `pnpm-workspace.yaml` (not `--legacy`).
- `prisma` moves from `devDependencies` to `dependencies` so `./node_modules/.bin/prisma migrate deploy` works in the image. `tsx` stays dev-only; the demo seed runs from a laptop against Neon `DIRECT_URL`.
- `TRUST_PROXY_HOPS` (0..5, default 1) replaces the hard-coded Express trust-proxy value. ECS sets `2` (Vercel edge, then ALB) so `req.ip` and the throttler see the client.
- BullMQ connections enable `tls: {}` when `REDIS_URL` uses the `rediss:` scheme (ElastiCache transit encryption).
- Terraform matches ADR-0033. Practical choices recorded here:
  - Hassan’s demo applies in `ap-south-1` with domain `api.opsier.com` (Namecheap registration, Route 53 DNS hosting). The Terraform `region` default remains `eu-central-1`.
  - First apply keeps ECS desired counts at `0` until an image digest exists; deploy scripts register revisions and scale services up.
  - Migrate task command is `./node_modules/.bin/prisma migrate deploy` (path verified as the `pnpm deploy` CLI entry).
  - Neon URLs omit `pgbouncer=true` because Prisma 7 talks through `@prisma/adapter-pg`.

Reason: Keeps the production image minimal and reproducible, makes migrations a first-class container command, and closes the proxy-hop and TLS Redis gaps that would break throttling and BullMQ against the demo topology.

## ADR-0035 Vercel production from the tag pipeline via the CLI

Status: Accepted (P8b)

Decision:

- Production web deploys only from a protected `vX.Y.Z` tag, in the GitLab job `deploy-web`, after `deploy-api` succeeds: `vercel pull --environment=production`, `vercel build --prod`, `vercel deploy --prebuilt --prod` with a pinned CLI (`vercel@69.8.0`), then `web-smoke.sh`.
- `apps/web/vercel.json` sets `git.deploymentEnabled.main = false`, so a push to `main` does not create a production deployment. Merge requests keep Vercel Git preview deployments.
- `vercel.json` installs the whole pnpm workspace from the repository root (`cd ../.. && pnpm install --frozen-lockfile`) and builds `@opsinsight/shared` before `@opsinsight/web`. Vercel uses `pnpm@11.15.1` from `packageManager` through `ENABLE_EXPERIMENTAL_COREPACK=1`.
- `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` are masked, protected GitLab variables, so only protected refs see them. Both deploy jobs share `resource_group: production` so two releases never interleave.

Reason: API and web ship from the same tag and the same approval, matching "deploys trigger from tags only". Building in CI (`--prebuilt`) means the smoke-tested pipeline is what gets deployed.

Trade-offs: Vercel has no inbound OIDC, so a long-lived token is required; it is scoped, protected, and rotated. Production web builds count against the GitLab runner minutes rather than Vercel build minutes.

## ADR-0036 Trivy image policy

Status: Accepted (P8b)

Decision:

- Every API image build runs Trivy 0.76.x before push: `--scanners vuln --severity HIGH,CRITICAL --ignore-unfixed --exit-code 1 --ignorefile .trivyignore`. Fixable HIGH or CRITICAL findings fail the job.
- Order of fixes: upgrade the direct dependency; else a same-major `overrides` entry in `pnpm-workspace.yaml` for the transitive package (removed once the parent ships the fix); else a `.trivyignore` entry with package, reason, and a review date.
- The runtime image deletes the bundled `npm`, `npx`, and `corepack` CLIs. The container only runs `node` and the deployed Prisma CLI; the bundled npm carried its own vulnerable dependencies.
- Baseline at P8b: overrides for `body-parser`, `cross-spawn`, `effect`, `multer`, `mysql2`, `proxy-addr`, `undici`; one suppression, `deepmerge-ts` (reached only through `@prisma/config` when the CLI loads `prisma.config.ts`; the fix is a new major that Prisma 7.10 does not accept), review by 2027-03-31.
- The Trivy binary in CI is downloaded at a pinned version and verified against the release checksum file. The vulnerability DB is cached per Trivy version.

Reason: A blocking but fixable-only policy keeps the gate meaningful without failing on CVEs nobody can fix yet. Overrides are visible in one file and reviewed like code.

## ADR-0037 Image promotion by commit SHA under immutable tags

Status: Accepted (P8b)

Refined by ADR-0039 (the OIDC trust matches the GitLab project ID).

Decision:

- ECR tags stay `IMMUTABLE`. Each image is pushed once as `sha-<first 12 of commit>`. A release tag `vX.Y.Z` is added to the existing digest with `batch-get-image` + `put-image` (no rebuild). Reruns are idempotent: an existing `sha-` tag skips the build; an existing release tag on the same digest succeeds; on another digest the job fails.
- Merge requests and `develop` build and scan only (`PUSH=0`, no AWS role). `main` and protected `v*` tags push. The OIDC trust for the push role is `main` and `v*` tags; `develop` was removed. The deploy role trusts `v*` tags only and gains `ecr:DescribeImages` to resolve a tag's digest.
- Deploy resolves `IMAGE_DIGEST` from ECR by tag, so rollback is "re-run the older tag's deploy jobs" and does not depend on expired job artifacts.
- Lifecycle: untagged images expire after 7 days; keep the last 20 `v` images; keep the last 15 `sha-` images. Release images carry both tags but are claimed by the `v` rule first, so the `sha-` rule never expires them.

Reason: What was tested on `main` is byte-for-byte what deploys from the tag. No push credentials exist for unreviewed branches.

## ADR-0038 Production web domain `app.opsier.com`

Status: Accepted (P8b)

Decision: Production web is `https://app.opsier.com` on Vercel. Terraform (`infra/demo/dns.tf`) creates a Route 53 CNAME to `web_cname_target` (default `cname.vercel-dns.com`) when `create_route53` is on. `web_origin` (CORS) is `https://app.opsier.com`. The API stays at `api.opsier.com`.

Reason: Both hostnames live in the one Route 53 zone Terraform already manages, and the web host is a sibling of the API host. Browser traffic stays same-origin through the Next rewrite, and the refresh cookie is first-party on `app.opsier.com`.

## ADR-0039 GitLab OIDC trust by project ID

Status: Accepted (P9, recording a change made on 2026-12-27)

Context: The first `package-push` on `main` ([pipeline 3252776025](https://gitlab.com/hassan.abunaser10/opsinsight/-/pipelines/3252776025)) failed before it started with `id_token_burned_project_path`. GitLab refuses to issue ID tokens when the `sub` claim contains a project path that a different project used before, so that a new project cannot inherit an old project's cloud trust. The AWS trust policies written in P8a matched `project_path:<path>:ref_type:...`.

Decision:

- The GitLab project sets `ci_id_token_sub_claim_components` to `["project_id", "ref_type", "ref"]` through the Projects API (`PUT /projects/:id`). GitLab then issues `project_id:<id>:ref_type:<type>:ref:<ref>`.
- `infra/demo/oidc.tf` trusts `project_id:<gitlab_project_id>:ref_type:branch:ref:main` and `project_id:<gitlab_project_id>:ref_type:tag:ref:v*`. `gitlab_project_id` replaced `gitlab_project_path` in `bf36eb2` and `57b8593`. The push and deploy role split from ADR-0037 is unchanged.

Reason: This is GitLab's documented fix for a reused project path. A project ID is unique and never reused, so the trust cannot pass to another project that later takes the same path.

Trade-offs:

- The GitLab setting lives outside the repository and is API-only. A rebuilt or new GitLab project uses the default `project_path` subject until the setting is applied again, and AWS then rejects the role assumption. `docs/deployment.md` has the commands to set and check it.
- A numeric ID is harder to recognize in a trust policy than a path. `gitlab_project_id` is visible in `infra/demo/terraform.tfvars.example`; it is an identifier, not a credential.

## ADR-0040 Neon region and database name as deployed

Status: Accepted (P9, 2026-12-28)

Context: ADR-0033 planned Neon in the same AWS region as ECS. The deployed stack runs ECS in `ap-south-1`, while the Neon project is in `eu-central-1` and uses the default database `neondb` (migrate log of [`deploy-api` 19354356295](https://gitlab.com/hassan.abunaser10/opsinsight/-/jobs/19354356295)).

Measurement: `GET https://api.opsier.com/api/v1/health/ready` on 2026-12-28 at 12:23 UTC reported Postgres `SELECT 1` latency of 118 ms on three consecutive calls and Redis at 1 ms. The first call in that series, after idle, reported 1,431 ms. An earlier call recorded in the P9 prompt showed 120 ms and 2 ms. These are single readiness samples, not a load test.

Decision: Hassan chose on 2026-12-28 to keep Neon in `eu-central-1` with database `neondb` for v1. Moving Neon to `ap-south-1` is in the v1.1 backlog.

Reason: The demo works as deployed, and moving the database means a new Neon project, a data copy or re-seed, and new connection strings in Secrets Manager.

Trade-offs: Every database round trip from ECS pays roughly 120 ms. Requests that run several queries in sequence add that cost each time, and the first request after Neon scales to zero is slower. A production deployment would colocate the database and the API.

## ADR-0041 MIT license

Status: Accepted (P10, 2026-12-30)

Context: The public repository and the `v1.0.0` and `v1.0.1` releases were published without a license file. The README said "Portfolio project. All rights reserved." Without a license, other people have no clear permission to use, copy, or modify the code.

Decision: License the repository under the MIT License. The copyright line is `Copyright (c) 2026 Hassan Abu Naser`. The root, API, web, and shared `package.json` files set `"license": "MIT"` and keep `"private": true`. `private` only prevents publishing those packages to npm.

Reason: MIT is a short, widely recognized open source license. It lets others use, study, change, and share the code, including in closed projects, as long as they keep the copyright notice and the license text. That matches a public portfolio repository.

Alternatives considered:

- Apache-2.0 is also permissive. It adds an explicit patent grant and a NOTICE-file rule. This repository does not need those extra terms, and MIT is the shorter default for a project of this size.
- AGPL-3.0 requires anyone who runs a modified version as a network service to offer the corresponding source. That copyleft rule is stronger than this project needs. The goal is reuse and reading, not a requirement that hosted forks publish their changes.
- A noncommercial license is not an open source license. It restricts who may use the code and leaves ordinary reuse unclear.
- All rights reserved, or publishing with no license file, keeps every reuse right with the copyright holder. `v1.0.0` and `v1.0.1` were published in that state. From this change onward, the repository states the MIT terms.

Trade-offs: MIT does not require modified versions to stay open, and it does not include Apache-2.0's patent grant. Those limits are accepted for this repository.

## ADR-0042 AWS retired as the live host

Status: Accepted (P11, 2026-12-30)

Context: The AWS credits were used up. `app.opsier.com` and `api.opsier.com` had been served from Vercel and ECS in `ap-south-1`. Keeping the stack running was no longer affordable. Hassan accepted planned downtime until the next host in P12.

Decision: Retire AWS as the live host. Archive the `v1.0.0` and `v1.0.1` images to the GitLab container registry, then destroy the demo stack, the Route 53 zone, and the Terraform state bucket. Keep Neon, Vercel, the Namecheap registration, the GitLab project, and the non-secret GitLab AWS variables. Keep `infra/` and `docs/aws-restore.md` so the stack can be applied again. Do not close the AWS account: other projects share it, and a later restore can reuse it. New pipelines leave `DEPLOY_TARGET` off until a host is chosen. The `v1.0.0` and `v1.0.1` tag pipelines stay unchanged.

Reason: The images and the restore notes are enough to put the same releases back on AWS. Leaving the account open preserves both that restore path and the other projects in the account.

Trade-offs: The public demo stays down until P12. A restore has not been tested, and no restore time was measured. The bill after teardown has not been checked; charges can arrive late.

## ADR-0043 DNS hosting on Cloudflare

Status: Accepted (P11, 2026-12-30)

Context: Namecheap is the registrar. Route 53 hosted `opsier.com`. The Route 53 zone was created by hand and was not fully owned by Terraform, but Terraform did own the live `api` and `app` records. Deleting that zone while Namecheap still delegated to it would take the domain off the internet.

Decision: Move DNS hosting to Cloudflare before deleting the Route 53 zone. Keep registration at Namecheap. Point the name servers at Cloudflare, then delete the Route 53 zone only after public `NS` answers are the Cloudflare servers. On 2026-12-30 those answers were `huxley.ns.cloudflare.com` and `ziggy.ns.cloudflare.com`.

Reason: The domain has to keep resolving after Route 53 is gone. Cloudflare can host the records without an AWS hosted zone, including during the downtime before P12.

Trade-offs: At teardown, `api.opsier.com` and `app.opsier.com` still answered through the Cloudflare proxy. The planned records were DNS only. That proxy setting was not changed in this phase.
