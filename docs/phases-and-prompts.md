# OpsInsight: Phases and prompts

How this file is used:

- Each phase is one prompt given to Cursor, one git branch created by Hassan, one review.
- "Fixed" prompts are complete and ready. "Outline" prompts are finalized at the start of their phase, after the previous phases have shaped the code. Edits to any prompt are made here first, with a one-line note in the change log at the bottom.
- Every prompt implicitly includes the project rules in `.cursor/rules/`. The prompt text below does not repeat them.
- Estimated effort assumes evenings and weekends. Adjust freely.

## Phase table

| Phase | Branch                             | Deliverable                                                                                                                                                                                                                         | Prompt state | Status                            |
| ----- | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | --------------------------------- |
| P0    | `feature/project-foundation`       | Monorepo, NestJS app skeleton, Next.js skeleton, shared package, Docker Compose (Postgres, Redis), lint/format/typecheck/test scripts, health endpoints, docs copied in, CI skeleton                                                | Fixed        | Done (merged to `develop`)        |
| P1    | `feature/prisma-schema-and-seed`   | Prisma schema (app + sandbox), migrations, demo dataset seed generator                                                                                                                                                              | Fixed        | Done (merged to `develop`)        |
| P2    | `feature/authentication`           | Auth module (login, refresh rotation, logout, me), users module (admin), guards, decorators                                                                                                                                         | Fixed        | Done (merged to `develop`)        |
| P3    | `feature/datasets-and-csv-ingest`  | Datasets module, CSV templates, streaming import with validation and summary, active dataset selection                                                                                                                              | Fixed        | Done (merged to `develop`)        |
| P4    | `feature/analytical-tools`         | Tools module: 7 allowlisted tools with Zod schemas, SQL builders, executor, result shaping, audit writer, unit tests, internal debug endpoint                                                                                       | Fixed        | Done (merged to `develop`)        |
| P5    | `feature/chat-and-ai`              | Redis module, AI module (LLM client, prompt, tool loop, budgets, LlmCallAudit), chat module (threads, messages, SSE), shared stream contract, eval script                                                                           | Fixed        | Done (merged to `develop`)        |
| P6    | `feature/reports-and-jobs`         | BullMQ setup, worker mode, reports module, KPI assembly, Markdown rendering, status and retry                                                                                                                                       | Fixed        | Done (merged to `develop`)        |
| P7a   | `feature/web-foundation`           | Next.js app shell, auth flow, API client, TanStack Query, shared components, rewrites                                                                                                                                               | Fixed        | Done (merged to `develop`)        |
| P7b   | `feature/web-data-and-ask`         | Data list/detail/upload, Ask threads with SSE streaming, tool-result tables and charts, computed-by panel                                                                                                                           | Fixed        | Done (merged to `develop`)        |
| P7c   | `feature/web-reports-and-activity` | Audit read API, Reports list/detail/download/retry, Activity (tool calls, model calls, usage), Users admin page, polish                                                                                                             | Fixed        | Done (merged to `develop`)        |
| P8a   | `chore/infra-terraform`            | Production Dockerfile; Terraform (VPC, ECR, ECS Fargate api + worker + migrate task, ALB + ACM, ElastiCache Valkey, IAM incl. GitLab OIDC role, Secrets Manager, logs, budget); Neon; manual first deploy; deploy scripts           | Fixed        | Done (merged to `develop`)        |
| P8b   | `ci/gitlab-pipeline`               | `.gitlab-ci.yml`: infra + shellcheck, image build + Trivy scan (push on `main` and `v*` tags via OIDC), tag-triggered manual deploy (migrate, api, worker, Vercel prod at `app.opsier.com`), Vercel MR previews, GitHub push mirror | Fixed        | Done (merged to `main`, `v1.0.0`) |
| P9    | `docs/v1-release`                  | Docs match production (OIDC, Neon, status), README final, CHANGELOG, SRS acceptance evidence, demo script, screenshots, secret scan, `v1.0.1` release and rollback rehearsal                                                        | Fixed        | Done (merged to `main`, `v1.0.1`) |
| P10   | `docs/license`                     | MIT license: `LICENSE`, README section, `license` fields, ADR                                                                                                                                                                       | Fixed        | Done (on `docs/license`)          |
| P11   | `chore/aws-teardown`               | Archive the `v1.0.x` images, move DNS off Route 53, `docs/aws-restore.md`, remove everything from AWS. Planned downtime until P12. No live release.                                                                                 | Fixed        | Next                              |
| P12   | `chore/railway-hosting`            | Host the API, worker, and Valkey on Railway, image in the GitLab registry, point `opsier.com` at the new host, release `v1.1.0`                                                                                                     | Fixed        | Not started                       |

## v1.1 backlog

Not scheduled. Collected from the [SRS known gaps](srs.md#known-gaps-in-v1) and the open items in [`progress.md`](progress.md).

Quality and evidence:

- Measure line coverage of `tools` and `ingest` against the 80 percent target (NFR-MAINT-3).
- Measure NFR-PERF-1 to NFR-PERF-4 and record the results.
- Fix `pnpm --filter @opsinsight/api test:integration`, which finds no tests because `apps/api/vitest.config.mts` excludes `*.integration.test.ts`.
- Run integration tests in CI against a seeded database, and add an API integration test suite.
- Verify the five reference answers against independent SQL, and run `eval:questions` in CI.
- Scan CI job logs for secrets.

Data and ingest:

- Add an upload row cap (NFR-SEC-6).
- Recover an `ImportRun` left `RUNNING` after a hard kill.
- Neutralize CSV formulas when a CSV data export is added (NFR-SEC-6).
- Un-archive a dataset.
- Protect the seeded demo dataset from CSV imports.
- EIH connector (FR-DATA-8).

Auth and security:

- FR-AUTH-6: self-service password change.
- Redis-backed login throttling.
- Show `createdAt` on users (needs an API field).

AI, chat, and reports:

- `runReadOnlySql` tool with a validator and a read-only database role (FR-CHAT-8).
- Persist `finishReason` on chat messages so the refusal tag survives a reload.
- Cap report generation and regeneration, which currently bypass the daily AI cap.
- Compute average ticket from distinct `checkRef` values (FR-REPORT-3).
- PDF export (FR-REPORT-6) and scheduled reports with email (FR-REPORT-7).
- Carry the request correlation id into report jobs (NFR-OBS-1).
- Prometheus metrics (NFR-OBS-3).

Web:

- Dark mode.

Infrastructure:

- Move Neon to `ap-south-1`, next to ECS (ADR-0040).
- Terraform plan/apply from CI with a separate infra role.
- Neon branch per merge request for Vercel previews.
- Origin-verify header so only Vercel can reach the ALB.
- ElastiCache AUTH/RBAC user.
- Graviton (ARM64) tasks.
- Private subnets with NAT or VPC endpoints for a production environment.
- Remove the `.trivyignore` `deepmerge-ts` suppression and the `pnpm-workspace.yaml` overrides once upstream ships fixes (review by 2027-03-31).
- Scope protected CI secrets so `develop` pipelines do not receive them.
- Automate rotation of the Vercel token.

---

## P0: Project foundation (fixed, done)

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

## P1: Prisma schema and demo seed (fixed, done)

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

## P2: Authentication and users (fixed, done)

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

## P3: Datasets and CSV ingest (fixed, done)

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

## P4: Analytical tools (fixed, done)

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

## P5: Chat and AI (fixed, done)

Finalized 2026-11-07 against the merged P4 code. Facts the prompt relies on (verify them first, do not re-derive):

- `apps/api/src/modules/tools/tool.types.ts`: `AnalyticalTool { name, description, argsSchema: ZodType, execute(args, ctx) }`; `ToolRegistry.list()` and `.get(name)`.
- `ToolsService.execute({ name, rawArgs, userId, datasetId, correlationId, source, messageId?, reportId? })` returns `ToolResult` and throws `AppException` (`VALIDATION_ERROR` for bad args, `NOT_FOUND` for unknown tool, `TOOL_ERROR` otherwise) after writing `ToolCallAudit`.
- `AuditService.recordToolCall(...)` exists; `LlmCallAudit` has no writer yet. Prisma enums: `ChatRole = USER | ASSISTANT | TOOL`, `LlmCallStatus = OK | ERROR`.
- `DatasetsService.active(userId)` returns `{ dataset }` (a READY dataset or null). `@CurrentUser()`, `getCorrelationId(req)`, `@RawResponse()` (skips the JSON envelope), `AppException` factories, `AppConfigService.get(key)` and `.isProduction`.
- `HealthService` creates its own ioredis client. There is no shared Redis provider yet.
- `packages/shared/src/tools.ts` exports every tool args schema, `toolResultSchema`, `toolSourceSchema`.
- Env is a single Zod schema in `apps/api/src/config/env.schema.ts`; new variables go there and in every `.env.example`.

```text
Implement Phase P5 only. Read docs/srs.md 3.3 and 3.5 (FR-CHAT-1..7, FR-AUDIT-1..2), section 4.2
(NFR-SEC-2..4, NFR-SEC-7), docs/use-cases.md UC-06 and UC-07 plus the reference questions,
docs/architecture.md sections 3, 5.1, 6 and 9, and docs/decisions.md ADR-0008, ADR-0009,
ADR-0019. Then inspect apps/api/src/modules/tools, modules/audit, modules/datasets, common/, and
config/ as they exist. The repository is the source of truth; the facts listed above
docs/phases-and-prompts.md P5 must match what you find.

Goal: a signed-in user can open a thread on their active dataset, ask a question, and receive a
streamed answer whose tables and charts come only from allowlisted tool results, with every tool
call and model call audited and budget-capped.

Deliverables:

1. Redis infrastructure module (apps/api/src/redis/): RedisModule exporting one shared ioredis
   client created from REDIS_URL with lazyConnect, a bounded retryStrategy, and quit() on module
   destroy. HealthService switches to the shared client (keep its 2 s timeout and sanitized
   reasons; health must still report degraded, not crash, when Redis is down).

2. Shared contracts (packages/shared/src/chat.ts, exported from index.ts), Zod first:
   - chatThreadSchema { id, datasetId, title, createdAt, updatedAt?, lastMessageAt? },
     createThreadRequestSchema { title? }, renameThreadRequestSchema { title },
     sendMessageRequestSchema { content: 1..4000 chars }.
   - chartSpecSchema: { type: 'bar' | 'line', title, xKey, yKeys: string[], unit?: 'currency' |
     'quantity' | 'count' }. No data inside the spec; the chart renders the referenced tool
     result rows.
   - messagePartSchema (discriminated union on `type`): text { text }, tool_call { callId,
     toolName, args }, tool_result { callId, toolName, status: 'OK' | 'INVALID_ARGS' | 'ERROR',
     result?: ToolResult, error? }, chart { callId, spec: ChartSpec }, computed_by { calls: [{
     callId, toolName, args, rowCount, durationMs, status }] }.
   - chatMessageSchema { id, threadId, role: 'USER' | 'ASSISTANT', content, parts:
     MessagePart[], createdAt }.
   - chatStreamEventSchema (discriminated union on `event`): message_start { messageId,
     threadId }, text_delta { delta }, tool_call, tool_result, chart, computed_by (same payloads
     as the parts), message_end { messageId, usage: { promptTokens, completionTokens, model },
     finishReason: 'stop' | 'length' | 'tool_limit' | 'refused' | 'error' }, error { code,
     message }. This is the project-owned SSE contract (see ADR requirement below).

3. ai module (apps/api/src/modules/ai/):
   - LLM access through the Vercel AI SDK core (`ai` plus the `@ai-sdk/openai` provider, or
     `@ai-sdk/openai-compatible` when AI_BASE_URL is set) per ADR-0008. Use the current stable
     major of these packages and record the exact versions and the stop-condition / tool-call
     API you used in the ADR, because the SDK renamed these between majors.
   - AiToolAdapter: builds the SDK tool map from ToolRegistry.list() using each tool's name,
     description, and argsSchema. Tool execution is delegated to ToolsService.execute with
     source 'chat', the server-side datasetId/userId/correlationId/messageId. The model never
     receives a datasetId argument and cannot choose one. An AppException with code
     VALIDATION_ERROR is converted into a tool error result returned to the model (so it may
     correct its arguments once); any other failure also returns a tool error result and the
     loop continues or ends per the step budget. Nothing from the database reaches the model
     except the capped ToolResult.
   - PromptBuilder: system prompt assembled from describeDataset (dataset name, date range,
     stores, categories, counts), the rules (answer only from tool results; always state the
     period and store scope; use named presets relative to the dataset's latest date, never
     "today"; refuse forecasting and anything outside the dataset and say what you can answer;
     never invent numbers; if no tool was needed, do not state figures), the output rules (plain
     prose, short, no markdown tables because the UI renders tables from tool results), and
     two or three few-shot examples drawn from the reference questions. describeDataset output
     used for the prompt is cached in Redis per datasetId for 10 minutes and invalidated by the
     ingest module when a dataset changes (expose a small invalidate(datasetId) on the cache,
     call it from IngestService after a successful import and from DatasetsService on delete).
   - BudgetGuard: per-user daily request cap in Redis (key ai:daily:{userId}:{YYYY-MM-DD},
     INCR + EXPIRE to end of UTC day), returning 429 with code AI_DAILY_CAP_EXCEEDED and
     resetAt in details when exceeded. Max tool calls per question from env (stop the loop and
     finish with finishReason 'tool_limit'). Max output tokens from env. Request timeout from
     env via AbortSignal.
   - ChartMapper: deterministic, server-side, no model involvement: salesSummary grouped by
     day/week/month -> line; salesSummary by store, topSellers, revenueByCategory,
     decliningProducts, lowStock -> bar; productTrend -> line; describeDataset -> none.
     Produces a ChartSpec referencing the tool result columns.
   - AiService.streamAnswer({ thread, history, userMessage, ctx }): returns an async iterable of
     ChatStreamEvent. It runs the tool loop, emits tool_call / tool_result / chart as tools
     complete, streams text_delta, ends with computed_by and message_end. It writes exactly one
     LlmCallAudit row per streamAnswer call with aggregated prompt/completion tokens across
     steps, model name, duration, costEstimate from AI_INPUT_COST_PER_MTOK /
     AI_OUTPUT_COST_PER_MTOK, status OK or ERROR, correlationId, messageId.
   - AiService.generateText({ system, prompt, ctx }): non-streaming, no tools, same audit row,
     used by P6 for report narratives. Keep it small; do not build P6 here.
   - AuditService.recordLlmCall(...) added in the audit module. ai never touches Prisma audit
     tables directly.
   - Provider errors and timeouts are mapped to an `error` stream event with a safe code
     (AI_PROVIDER_ERROR, AI_TIMEOUT) and message; the audit row records ERROR; nothing is
     half-persisted (see 4).

4. chat module (apps/api/src/modules/chat/): all routes require a signed-in user; a user sees
   only their own threads (404 for others, not 403).
   - GET /chat/threads (own threads, newest first, with lastMessageAt and dataset name),
     POST /chat/threads (binds to the caller's active READY dataset; 409 if none; optional
     title), GET /chat/threads/:id (thread plus messages in order, parts included),
     PATCH /chat/threads/:id (rename), DELETE /chat/threads/:id (hard delete, cascades
     messages; audit rows keep their nullable messageId).
   - POST /chat/threads/:id/messages: body { content }, responds as text/event-stream using
     @RawResponse(). Flow: check the thread's dataset is still READY (409 otherwise); run
     BudgetGuard (429 before any write); insert the USER message; create the ASSISTANT message
     row first with empty content so its id is available as messageId for ToolCallAudit and
     LlmCallAudit; stream events from AiService; on completion update the ASSISTANT row with the
     final text as content and the ordered parts as JSON; on client disconnect abort the model
     call and persist what was produced with a final parts entry recording the abort; on provider
     error persist the error part so the thread shows what happened. Set the thread title from
     the first user message (first 80 characters) when the thread has no explicit title.
   - History passed to the model: the last 20 USER/ASSISTANT messages of the thread, text parts
     only; tool results from earlier turns are not resent.
   - Per-user message rate limit on this route with @nestjs/throttler (in memory, same approach
     as login; record the limit in .env.example as CHAT_RATE_LIMIT_PER_MINUTE, default 20).
   - Swagger: document the SSE route with the event names and an example of each event.

5. Environment (env.schema.ts and all .env.example files): AI_PROVIDER ('openai' |
   'openai-compatible', default openai), AI_MODEL, AI_API_KEY (secret, never logged),
   AI_BASE_URL (optional), AI_MAX_TOOL_CALLS (default 4), AI_MAX_OUTPUT_TOKENS (default 800),
   AI_REQUEST_TIMEOUT_MS (default 30000), AI_DAILY_REQUEST_CAP (default 200),
   AI_INPUT_COST_PER_MTOK and AI_OUTPUT_COST_PER_MTOK (decimal USD per million tokens, default
   0), CHAT_RATE_LIMIT_PER_MINUTE (default 20). The API must boot with AI_API_KEY unset in
   development and return a clear 503 AI_NOT_CONFIGURED from the message route; it must refuse
   to boot without it in production.

6. Eval script: pnpm --filter @opsinsight/api eval:questions (tsx, excluded from vitest and
   CI). It signs in as the seed admin through the service layer or a local HTTP call, ensures
   the demo dataset is active, runs the seven reference questions from docs/use-cases.md, and
   prints per question: tools chosen with args, row counts, finishReason, first 200 characters
   of the answer, tokens and cost. It exits non-zero if the expected tool for questions 1 to 5 was
   not among the calls or if question 6 was answered with a tool call or numbers. Store the
   expectations in apps/api/src/eval/reference-questions.ts so P7 and later evals reuse them.

7. Unit tests (Vitest, SWC, as in P4): PromptBuilder output contains the dataset scope and
   rules; BudgetGuard allows below cap, blocks at cap, computes resetAt (Redis mocked);
   ChartMapper for every tool; AiToolAdapter hides datasetId from the model and converts
   VALIDATION_ERROR to a tool error result; the tool loop with the AI SDK's mock language model
   (from the `ai/test` entry point) covering: one tool call then text, invalid args corrected on
   the second call, tool_limit reached, refusal with zero tool calls, provider error; SSE
   encoder emits well-formed `event:`/`data:` frames; cost estimate; chat service persists
   USER then ASSISTANT rows and updates parts (Prisma mocked); thread ownership returns 404.

8. ADRs to append (continue numbering from ADR-0019): the AI SDK version and the exact
   stop-condition/tool API used; the project-owned SSE event contract instead of the SDK's UI
   message stream, with the reason (tables and charts render from tool output, web stays
   decoupled from SDK majors); LlmCallAudit granularity (one row per streamAnswer, aggregated
   steps) and the decision to store tool calls and results inside ASSISTANT message parts
   rather than TOOL-role rows (TOOL stays reserved); the ASSISTANT-row-first persistence order;
   the shared Redis module and the daily-cap key design. Update docs/architecture.md section 3
   (module map now includes redis/ and ai/ internals), section 5.1 if the route or event names
   differ, and section 9 (stream contract). Update docs/tools.md if any tool description
   changed for the model. Update docs/progress.md, README (new env vars, how to run the eval),
   and .env.example files.

Manual verification to provide: curl for create thread, a curl -N against the SSE route showing
the event sequence for "What were our top 10 selling products last month by revenue?", the
refusal for "Predict next month's sales.", a 429 after lowering AI_DAILY_REQUEST_CAP to 1, and
the ToolCallAudit and LlmCallAudit rows for one message (SQL or Prisma Studio).

Constraints: follow .cursor/rules, especially the AI safety rules. No BullMQ, no reports, no
web UI in this phase. Do not add free-form SQL (ADR-0009).
Stop after P5 and report per the workflow rule.
```

## P6: Reports and jobs (fixed, done)

Depends on P5's `AiService.generateText` and `AuditService.recordLlmCall`. Verify both exist before starting; if P5 changed their names, update this prompt first and note it in the change log.

```text
Implement Phase P6 only. Read docs/srs.md 3.4 (FR-REPORT-1..5), 4.3 (NFR-REL-1..3),
docs/use-cases.md UC-08 and UC-09, docs/architecture.md sections 2, 3, 5.2, and
docs/decisions.md ADR-0005. Inspect apps/api/src/modules/tools, ai, audit, redis, and
prisma/schema.prisma (Report model: unique (datasetId, weekStart), status QUEUED | RUNNING |
DONE | FAILED, contentMd, kpis, jobId, error, finishedAt).

Goal: a user requests a weekly management report for their active dataset; a BullMQ worker
computes KPIs through the allowlisted tools, asks the model for a short narrative constrained to
those numbers, and stores Markdown; the user watches the status and downloads the result.

Deliverables:

1. Queue infrastructure: @nestjs/bullmq with BullMQ, connection from the shared RedisModule
   (BullMQ needs its own connection options: build them from REDIS_URL with
   maxRetriesPerRequest null as BullMQ requires; do not reuse the ioredis instance that has
   enableOfflineQueue false). One queue named `reports`. Default job options: attempts 3,
   exponential backoff starting at 5 s, removeOnComplete 100, removeOnFail 500.

2. Worker mode from the same image: apps/api/src/worker.ts bootstraps a Nest application
   context (no HTTP listener) that imports only PrismaModule, RedisModule, ConfigModule, Logger,
   AuditModule, ToolsModule, AiModule, and the ReportsModule processor. Script
   `pnpm --filter @opsinsight/api start:worker` (dist/worker.js) and `dev:worker` (watch). The
   HTTP app registers the queue producer only; the worker registers the processor only. A
   single env flag is not used; the entrypoint file decides. Graceful shutdown: the worker
   closes the BullMQ Worker (waits for the active job up to 30 s) before Prisma disconnects.

3. reports module:
   - POST /reports { weekStart?: YYYY-MM-DD (a Monday) } for the caller's active READY dataset
     (409 if none). Default weekStart: the Monday of the latest complete week on or before
     dataset dateTo. Upsert Report by (datasetId, weekStart): if DONE and no `regenerate: true`
     in the body return the existing report (200); otherwise set QUEUED, clear error, and enqueue
     a job with jobId = reportId so BullMQ deduplicates. Response: the report summary.
   - GET /reports (own dataset-scoped list: the caller sees reports for datasets they can see;
     v1 has one org so all READY datasets; newest first), GET /reports/:id (summary plus kpis
     and contentMd), GET /reports/:id/download (text/markdown attachment via @RawResponse(),
     filename opsinsight-<dataset>-<weekStart>.md), POST /reports/:id/retry (only when FAILED;
     re-enqueues with the same jobId after removing the failed job).
   - Processor: set RUNNING; compute KPIs with ToolsService.execute (source 'report', reportId
     set so ToolCallAudit links): salesSummary for the week grouped by day and for the previous
     week (week-over-week), topSellers (limit 10, netRevenue), decliningProducts (current week
     vs previous 4 weeks, minBaseline from a constant), revenueByCategory for the week, lowStock
     with reorderLevel true. Assemble a typed Kpis object (store it in Report.kpis). Call
     AiService.generateText with a system prompt that forbids any number not present in the
     supplied KPIs JSON and asks for 3 to 5 action items; cap output tokens. Render Markdown
     with a template: headline KPIs table, week-over-week change, top and declining products,
     category mix, low stock, action items, footer with generation time and model. Set DONE,
     contentMd, finishedAt. On any failure set FAILED with a sanitized error, rethrow so BullMQ
     retries; the final attempt leaves FAILED.
   - Idempotency: the processor re-reads the Report row and exits early if it is already DONE
     for that jobId (a retry after a late success must not regenerate).
   - If AI is not configured (no AI_API_KEY) the report still completes with the KPI sections and
     a fixed note in place of the narrative; status DONE. Record this in the ADR.

4. Readiness: GET /health/ready additionally reports the `reports` queue (counts of waiting,
   active, failed) when Redis is up; the worker exposes no HTTP, so its liveness is the BullMQ
   worker heartbeat described in docs/deployment notes for P8a.

5. Environment: REPORTS_QUEUE_CONCURRENCY (default 2), REPORTS_JOB_ATTEMPTS (default 3),
   REPORTS_NARRATIVE_MAX_TOKENS (default 600). Add to env.schema.ts and .env.example files.

6. Shared contracts (packages/shared/src/reports.ts): report status enum, report summary and
   detail schemas, create and retry request schemas, Kpis schema.

7. Unit tests: default weekStart computation (Monday, latest complete week, dateTo on a
   Wednesday and on a Sunday); upsert and dedupe logic (existing DONE without regenerate returns
   it; FAILED re-queues); processor early exit when already DONE; KPI assembly from mocked tool
   results; Markdown rendering snapshot; failure path sets FAILED and rethrows; narrative prompt
   contains the KPIs JSON and the no-new-numbers rule.

8. ADRs: BullMQ connection and worker-entrypoint decisions; jobId = reportId idempotency and the
   regenerate flag; AI-unavailable fallback. Update docs/architecture.md section 5.2 if the flow
   differs, docs/progress.md, README (how to run the worker locally: `pnpm dev` for api and
   `pnpm dev:worker` in a second terminal, or a root `dev:all`), .env.example files.

Manual verification to provide: start Redis, API, and worker; POST /reports; poll GET /reports/:id
until DONE; download the Markdown; stop the worker, POST a report for another week and show it
stays QUEUED, start the worker and show it completes; force a failure (temporarily invalid
AI_BASE_URL) and show FAILED then a successful retry.

Constraints: follow .cursor/rules. No scheduling/cron, no email, no PDF (v1.1). No web UI.
Stop after P6 and report per the workflow rule.
```

## P7a: Web foundation (fixed, done)

```text
Implement Phase P7a only. Read docs/srs.md 4.7 (NFR-USE-1..3), docs/architecture.md sections 2
and 8, docs/decisions.md ADR-0010 and ADR-0017, and the auth and datasets contracts in
packages/shared. Inspect apps/web as it exists (Next.js 16 app router, Tailwind 4, shadcn/ui,
the /health page and the /api/* rewrite) and the API routes in apps/api/src/modules/auth and
datasets. Reuse patterns from the EIH client (features/ folder, TanStack Query, API client
with envelope parsing) where they fit, without copying code that depends on EIH's domain.

Goal: a signed-in shell with navigation, working login and session refresh, and the shared
building blocks the Data, Ask, Reports, and Activity pages will use in P7b and P7c.

Deliverables:

1. API client (apps/web/src/lib/api/): fetch wrapper that parses the envelope from
   @opsinsight/shared, throws a typed ApiError { code, message, details, correlationId, status },
   attaches the in-memory access token, and on 401 performs one refresh (POST /api/auth/refresh
   with credentials: 'include') then retries once; concurrent 401s share a single refresh
   promise. No token in localStorage. Same-origin through the existing rewrite.
2. Auth: login page (/login) with React Hook Form and the shared login schema; AuthProvider that
   holds the access token and user in memory, restores the session on load by calling refresh
   then /auth/me, and exposes signOut (POST /auth/logout). Route protection: an (app) route
   group whose layout redirects to /login when unauthenticated and renders the shell otherwise.
   Role-aware navigation (Activity and user management only for ADMIN).
3. Shell: sidebar with Home, Data, Ask, Reports, Activity; header with the active dataset name
   (from GET /api/datasets/active) and a dataset switcher that calls POST
   /api/datasets/:id/activate; user menu with sign out. Responsive: sidebar collapses on
   tablet. Keyboard accessible.
4. TanStack Query provider with sensible defaults (retry 1, staleTime 30 s) and query key
   helpers per feature. Toast/notification primitive from shadcn for errors.
5. Shared components: DataTable (columns, rows, loading, empty, error, pagination props),
   PageHeader, EmptyState, ErrorState, LoadingState, Section, StatusBadge (dataset, report, and
   audit statuses), DateRangeText (renders a PeriodRange), Money and Quantity formatters driven
   by one formatting config (locale and currency code from NEXT_PUBLIC_LOCALE and
   NEXT_PUBLIC_CURRENCY with defaults).
6. Home page: active dataset card, "Ask" call to action, placeholders for last questions and
   last report that P7b/P7c will fill (use the thread and report list endpoints if present,
   otherwise a static empty state).
7. Tests (Vitest, as in P0): API client envelope parsing and the 401 refresh-once behavior
   (fetch mocked); formatters; AuthProvider restore flow (mocked client).
8. Docs: docs/progress.md, README (web env vars), and an ADR for the session restore approach
   and the route-group protection.

Manual verification: login with the seed admin, reload keeps the session, sign out clears it,
switch active dataset from the header, Activity entry hidden for a VIEWER user.

Constraints: follow .cursor/rules. No Ask, Data upload, Reports, or Activity pages yet.
Stop after P7a and report per the workflow rule.
```

## P7b: Web data and ask (fixed, done)

Finalized 2026-11-18 against the merged P7a code. Facts the prompt relies on (verify them, do not re-derive):

- `apps/web/src/lib/api/client.ts`: `apiFetch<T>(path, { parseEnvelope?, skipAuthRefresh?, ...RequestInit })`; `parseEnvelope: false` returns the raw `Response` after the 401 refresh-once handling, which is the hook for SSE and file downloads. `apiFetchWithMeta` returns `{ data, meta }`. `ApiError { code, message, status, details?, correlationId? }`.
- `apps/web/src/components/shared/`: `DataTable<T>` (`columns: { id, header, cell(row), className? }[]`, `rows`, `getRowId`, `loading`, `error`, `emptyTitle`, `onRetry`, `pagination`), `PageHeader`, `Section`, `EmptyState`, `ErrorState`, `LoadingState`, `StatusBadge`, `DateRangeText`, `Money`, `Quantity`. `lib/query-keys.ts` already defines `datasets`, `chat`, `reports`, `audit` keys. `features/<area>/api.ts` is the fetch layer per feature; `features/chat/api.ts` and `features/datasets/api.ts` exist with list calls only.
- Placeholder routes exist: `app/(app)/data/page.tsx`, `app/(app)/ask/page.tsx`. The `(app)` layout already gates auth and renders `AppShell`. Toasts are Sonner. UI primitives are shadcn (`@base-ui/react` based): badge, button, card, input, label.
- Shared contracts: `packages/shared/src/datasets.ts` (`DatasetSummary`, `DatasetDetail` with `imports[]` and `sample`, `ImportSummary`, `importFileTypeSchema`, `createDatasetRequestSchema`, `updateDatasetRequestSchema` `{ name?, archive?: true }`), `packages/shared/src/chat.ts` (`ChatThread`, `ChatThreadDetail`, `ChatMessage`, `MessagePart` union, `ChartSpec`, `chatStreamEventSchema`, `FinishReason`).
- API routes: `GET /datasets`, `GET /datasets/:id`, `POST /datasets` (ADMIN), `PATCH /datasets/:id` (ADMIN), `DELETE /datasets/:id` (ADMIN, refuses SEED), `POST /datasets/:id/activate`, `GET /datasets/active`, `GET /datasets/templates/:fileType` (raw CSV), `POST /datasets/:id/imports?fileType=` (ADMIN, multipart field `file`, returns `ImportSummary`). `GET /chat/threads`, `POST /chat/threads` `{ title? }` (409 `CONFLICT` without an active READY dataset), `GET /chat/threads/:id`, `PATCH /chat/threads/:id`, `DELETE /chat/threads/:id`, `POST /chat/threads/:id/messages` `{ content }` responding `text/event-stream` with `event:`/`data:` frames per `docs/architecture.md` section 9. Errors before the stream starts are normal JSON envelopes: 429 `AI_DAILY_CAP_EXCEEDED` (details `resetAt`), 429 throttler, 503 `AI_NOT_CONFIGURED`, 409 dataset not READY.

```text
Implement Phase P7b only. Read docs/srs.md 3.2, 3.3 and 4.7, docs/use-cases.md UC-03 to UC-07,
docs/architecture.md sections 9 and 10, docs/decisions.md ADR-0021 and ADR-0028. Then inspect
apps/web/src (lib/api, components/shared, features/*, app/(app)), packages/shared/src/datasets.ts
and chat.ts, and the API controllers in apps/api/src/modules/datasets, ingest, and chat. The
repository is the source of truth; the facts listed above docs/phases-and-prompts.md P7b must
match what you find. If the API lacks something a screen needs, report the gap; do not invent
endpoints or client-side workarounds.

Goal: the Data and Ask pages work end to end against the running API: a user can browse and
upload datasets, open a thread, ask a question, watch the answer stream, see tables and charts
built from tool results, and expand how the answer was computed.

Deliverables:

1. Data feature (features/datasets/):
   - api.ts: add fetchDataset(id), createDataset, updateDataset (rename, archive), deleteDataset,
     uploadImport(id, fileType, file) using FormData (multipart field `file`, query `fileType`;
     do not set Content-Type by hand), and downloadTemplate(fileType) that fetches with
     parseEnvelope false then createObjectURL / temporary anchor click (the route is
     authenticated; never put the access token in a URL).
   - /data: DataTable of datasets (name, source, StatusBadge, date range via DateRangeText, row
     counts: products / sales lines, created). Row click opens /data/[id]. ADMIN sees "New
     dataset" (dialog: name) and per-row Activate (READY only). Non-READY rows show why they
     cannot be activated.
   - /data/[id]: header with name, source, status, date range, rowCounts cards; "Set active"
     button; sample tables (products, stores, sales lines) from detail.sample; import history
     table from detail.imports (fileType, status, accepted, rejected, started, finished) with an
     expandable rejected-samples list (row number and reason) and the import error when FAILED.
     ADMIN only: Upload panel with the four file types in the order PRODUCTS, STORES, SALES,
     INVENTORY, each with a template download link and a file input; after upload show the
     ImportSummary inline (accepted, rejected, first rejected rows) and invalidate the detail and
     list queries; Rename (inline or dialog); Archive (confirm); Delete (confirm; hidden for
     SEED). Show a hint that SALES and INVENTORY need products and stores first (the API answers
     409 otherwise; surface its message).
   - Query keys from lib/query-keys.ts. Mutations invalidate datasets.list, datasets.detail(id),
     and datasets.active when activation may have changed.

2. Ask feature (features/chat/):
   - api.ts: fetchThread(id), createThread({ title? }), renameThread, deleteThread, and
     sendMessageStream(threadId, content, { signal, onEvent }) built on apiFetch with
     parseEnvelope false: POST JSON, read response.body with a ReadableStream reader and a
     TextDecoder, split on blank lines, parse `event:` and `data:` lines, validate each payload
     with chatStreamEventSchema.safeParse and drop (and console.warn in development) anything
     that fails validation. Resolve when message_end or error arrives or the stream closes.
     Pre-stream HTTP errors are thrown as ApiError (the client already parses the envelope when
     response.ok is false).
   - A pure sse.ts module: frame parser that accepts chunks and yields complete events,
     handling frames split across chunks and CRLF line endings. Unit-tested.
   - A pure reduce-stream.ts: folds ChatStreamEvent[] into the same MessagePart[] shape the API
     persists (text parts concatenated from text_delta, tool_call, tool_result, chart,
     computed_by in arrival order) so a live stream and a reloaded thread render identically.
     Unit-tested with a recorded event sequence.
   - /ask: two-pane layout. Left: thread list (title, dataset name, lastMessageAt), New thread
     button (disabled with a tooltip when no active READY dataset), rename and delete via a
     small menu. Right: /ask/[threadId] shows the message list and a composer (textarea, Enter
     sends, Shift+Enter newline, max 4000 characters with a counter, disabled while streaming,
     Stop button aborts the AbortController). Navigating away aborts. New thread with no
     messages shows the seven reference questions from docs/use-cases.md as clickable starters.
   - Message rendering (features/chat/components/): MessageBubble for USER and ASSISTANT; the
     ASSISTANT body maps parts to components: text (Markdown-lite: paragraphs and inline code
     only, no raw HTML), tool_result OK -> ToolResultTable (DataTable from result.columns with
     Money for number columns whose key contains "revenue", "amount" or "sales", Quantity for
     "quantity", DateRangeText in a caption from meta.period and meta.storeScope, "showing N of
     more" when meta.truncated), tool_result INVALID_ARGS or ERROR -> compact inline notice,
     chart -> ToolChart (Recharts: bar and line per ChartSpec.type, xKey and yKeys from the spec,
     data from the tool_result with the same callId, unit formatting from spec.unit),
     computed_by -> collapsible "How this was computed" listing each call (tool name, args as
     formatted JSON, row count, duration, status). Streaming shows a typing indicator until the
     first text_delta.
   - Finish and error states: finishReason refused -> subtle "Not answerable from this dataset"
     tag; tool_limit -> "Stopped after the tool-call limit"; length -> "Answer was cut off";
     stream error event -> inline error with code; pre-stream 429 AI_DAILY_CAP_EXCEEDED -> toast
     and banner with resetAt formatted in the user's locale; 503 AI_NOT_CONFIGURED -> banner
     explaining the server has no AI provider configured; 409 -> prompt to activate a dataset.
   - After message_end, invalidate chat.thread(id) and chat.threads() so the persisted parts
     and lastMessageAt replace the live state.

3. Home: replace the recent-threads and recent-reports placeholders with real lists linking into
   /ask/[id] and /reports/[id] (reports detail page arrives in P7c; link to /reports until then).

4. Dependencies: add recharts (current major). Do not add a Markdown library; the text part
   renderer is intentionally minimal. Record the choice in an ADR.

5. Tests (Vitest + Testing Library, jsdom, as in P7a): sse.ts parser (split frames, CRLF,
   multiple events per chunk, invalid JSON dropped); reduce-stream.ts; ToolResultTable column
   formatting choice; ToolChart data adapter (callId join, missing result -> no chart); Ask
   composer behavior (Enter vs Shift+Enter, disabled while streaming, Stop aborts) with
   sendMessageStream mocked; Data upload shows ImportSummary and invalidates queries (api
   mocked); template download does not put the token in the URL.

6. Docs: ADR for the SSE consumer (fetch + ReadableStream instead of EventSource, reason: POST
   body and Authorization header) and for rendering tables and charts only from tool_result
   parts. Update docs/architecture.md section 10 (web feature map) and docs/progress.md.
   README: how to run web against the API and the demo flow for Data and Ask.

Manual verification to provide: sign in as seed admin, open /data, open the demo dataset and
confirm samples and counts; create a CSV dataset, upload products then stores then a sales file
with two bad rows, confirm the summary and the READY badge; open /ask, create a thread, send
"What were our top 10 selling products last month by revenue?" and confirm the sequence table,
chart, narrative, computed-by; send "Predict next month's sales." and confirm the refusal tag;
reload the thread and confirm it renders the same; set AI_DAILY_REQUEST_CAP=1 and confirm the
429 banner.

Constraints: follow .cursor/rules. No Reports detail, Activity, or Users pages (P7c). Do not
change the API in this phase; report gaps instead.
Stop after P7b and report per the workflow rule.
```

## P7c: Web reports, activity, users (fixed, done)

Finalized 2026-11-18. This phase has an API half (audit read API) and a web half. Facts (verify):

- `AuditService` only writes (`recordToolCall`, `recordLlmCall`). `ToolCallAudit` has `userId, datasetId, messageId?, reportId?, toolName, args, rowCount, durationMs, status, error?, correlationId, createdAt` with indexes on `createdAt` and `(userId, createdAt)`. `LlmCallAudit` has `userId, messageId?, reportId?, model, promptTokens, completionTokens, durationMs, costEstimate (Decimal 18,4), status, correlationId, createdAt` indexed on `(userId, createdAt)`.
- Reports API: `GET /reports` (READY datasets, newest first), `POST /reports` `{ weekStart?, regenerate? }` for the caller's active dataset (200 existing DONE or newly queued), `GET /reports/:id` (`ReportDetail` with `kpis` and `contentMd`), `GET /reports/:id/download` (raw `text/markdown`), `POST /reports/:id/retry` (FAILED only). Shared contracts in `packages/shared/src/reports.ts` (`ReportSummary`, `ReportDetail`, `Kpis`, `createReportRequestSchema` requires a Monday).
- Users API (ADMIN): `GET /users`, `POST /users` `{ email, role }` returns `TemporaryPasswordResponse`, `POST /users/:id/deactivate`, `POST /users/:id/reset-password`. Shared schemas in `packages/shared/src/auth.ts`.
- Web: `lib/query-keys.ts` already has `audit.toolCalls(filters)`, `audit.llmCalls(filters)`, `audit.usageDaily()`. `apiFetchWithMeta` exists for paginated envelopes. Placeholder routes `app/(app)/reports/page.tsx` and `app/(app)/activity/page.tsx` exist. `nav-items.ts` hides Activity from VIEWER; there is no Users entry yet.
- Envelope: `{ success, data, meta? }`. Existing list endpoints return arrays without pagination meta.

```text
Implement Phase P7c only. Read docs/srs.md 3.4, 3.5 (FR-AUDIT-1..4), 3.1 (FR-AUTH-5), 4.7,
docs/use-cases.md UC-02, UC-08, UC-09, UC-10, docs/architecture.md sections 3, 8, 10, and
docs/decisions.md ADR-0026, ADR-0028, plus the P7b ADRs. Inspect apps/api/src/modules/audit,
reports, users and apps/web/src as they exist. The repository is the source of truth.

Goal: Reports and Activity pages work end to end, admins can manage users from the web, and the
audit tables become readable through a paginated, filtered admin API.

Part A: API (apps/api)

1. audit module read side (ADMIN only, @Roles('ADMIN') on the controller):
   - GET /audit/tool-calls with query: userId?, datasetId?, toolName?, status?, source?
     (derive: messageId set -> chat, reportId set -> report, neither -> debug), from?, to?
     (ISO dates, inclusive on createdAt in UTC), page (default 1), pageSize (default 25, max
     100), sort createdAt desc. Response rows: id, createdAt, user { id, email }, dataset { id,
     name }, toolName, args, rowCount, durationMs, status, error, correlationId, messageId,
     reportId, threadId (joined through message). Envelope meta: { page, pageSize, total }.
   - GET /audit/llm-calls with query: userId?, status?, model?, from?, to?, page, pageSize.
     Rows: id, createdAt, user, model, promptTokens, completionTokens, durationMs, costEstimate
     (number), status, correlationId, messageId, reportId, threadId.
   - GET /audit/usage/daily?from=&to= (default last 30 days ending at today UTC): one row per
     day with requests, promptTokens, completionTokens, costEstimate, toolCalls, errors
     (LlmCallAudit ERROR + ToolCallAudit ERROR). Grouped in SQL (Prisma groupBy or $queryRaw on
     app tables, not the sandbox), filled with zero rows for days without activity.
   - GET /audit/filters: distinct toolName values, models, and the users and datasets lists
     needed to populate filter dropdowns (small, no pagination).
   - Query DTOs as Zod in packages/shared/src/audit.ts (shared with the web filter form),
     including the response row schemas and a paginatedMetaSchema. nestjs-zod DTOs in the API.
   - Keep AuditService as the only Prisma access to the audit tables; add the read methods there
     or in an AuditQueryService inside the same module. No cross-module Prisma.
   - Unit tests: filter-to-Prisma-where mapping (dates inclusive, source derivation, pageSize
     clamp), daily usage zero-fill, forbidden for VIEWER (guard test).

2. Reports API additions only if the web needs them: a `GET /reports/suggested-week` returning
   the default Monday the service already computes for the active dataset so the UI can show
   "Generate for week of ..." before posting. Reuse the existing week-start helper; add a test.

Part B: Web (apps/web)

3. Reports feature (features/reports/):
   - api.ts: fetchReport(id), createReport({ weekStart?, regenerate? }), retryReport(id),
     downloadReport(id) (fetch with parseEnvelope false, createObjectURL, filename from the
     Content-Disposition header), fetchSuggestedWeek().
   - /reports: DataTable (dataset, week of, StatusBadge, created, finished, actions). "Generate
     report" button opens a dialog pre-filled with the suggested Monday, a date input constrained
     to Mondays (validate with createReportRequestSchema), and a Regenerate checkbox when a DONE
     report already exists for that week. While any row is QUEUED or RUNNING, the list query uses
     refetchInterval 3000; otherwise no polling. FAILED rows show the error and a Retry action.
   - /reports/[id]: header (dataset, week, status, timing), KPI section rendered from
     detail.kpis with the shared components (headline cards with Money and percentage change,
     daily chart with Recharts from kpis.daily, tables for topSellers, decliningProducts,
     categories, lowStock), then the narrative: render contentMd with the minimal Markdown
     renderer from P7b extended to headings, lists, and tables (still no raw HTML). Download
     button. Retry when FAILED. Poll detail every 3000 ms while QUEUED or RUNNING.

4. Activity feature (features/audit/, ADMIN only; route guarded client-side by role and the API
   returns 403 anyway):
   - /activity with three tabs: Tool calls, Model calls, Usage.
   - Tool calls: filter bar (user, dataset, tool, status, source, date range) bound to URL search
     params so a filtered view is shareable; DataTable with pagination from envelope meta; row
     expand shows args as formatted JSON, error, correlationId, and links to the thread
     (/ask/[threadId]) or report (/reports/[reportId]).
   - Model calls: filter bar (user, model, status, date range); table with tokens, duration, cost
     (Money with 4 decimals), status; same links.
   - Usage: date range (default 30 days); summary cards (requests, tokens, cost, tool calls,
     errors) and a Recharts bar chart of cost per day with a line for requests; table below.
   - A pure filters.ts: URL search params <-> typed filter object (Zod from shared audit.ts),
     unit-tested both directions.

5. Users feature (features/users/, ADMIN only): add a Users nav item with roles ['ADMIN'];
   /users lists users (email, role, active, created) with Create (dialog: email, role; show the
   temporary password once in a copyable field with a warning that it will not be shown again),
   Deactivate (confirm; disabled for self and shows the API's last-admin error), Reset password
   (confirm; same one-time display).

6. Polish pass across all pages: consistent PageHeader usage, loading skeletons for lists and
   detail pages, EmptyState copy per page, ErrorState with correlationId and retry, focus moves
   to dialog titles on open and returns on close, keyboard navigation for tabs and menus, table
   overflow on tablet widths, document titles per route.

7. Tests: audit filters URL mapping; reports polling turns off when nothing is QUEUED/RUNNING
   (mocked timers); Markdown renderer headings/lists/tables and HTML escaping; users create
   dialog shows the temporary password once; API tests from Part A.

8. Docs: ADR for the audit read API shape (pagination meta, source derivation, groupBy for
   usage) and for client-side role gating being cosmetic (API enforces). Update
   docs/architecture.md sections 3 and 10, docs/progress.md, README (Activity and Users).

Manual verification to provide: generate a report from /reports and watch the status move to
DONE; open it, confirm KPI cards and narrative; download the Markdown; stop the worker and
confirm a new report stays QUEUED with polling visible in the network tab, start the worker and
confirm DONE; open /activity, filter tool calls to the thread used in P7b and follow the link
back to the thread; check Usage for today; as ADMIN create a VIEWER user, sign in as that user
in a private window and confirm /activity and /users are not in the nav and return 403 if typed.

Constraints: follow .cursor/rules. No scheduling, email, or PDF. No infrastructure changes.
Stop after P7c and report per the workflow rule.
```

## P8a: Infrastructure and first deploy (fixed, done)

Finalized 2026-12-09 against `develop` at `ff29cd2` (P7c merged). Deployment shape confirmed by Hassan: API and worker on ECS Fargate, web on Vercel, AWS resources in Terraform (ADR-0007, refined by ADR-0033). Postgres on Neon (ADR-0004). Redis on ElastiCache Valkey inside the Terraform stack.

Inputs Hassan provides before starting (not code): an AWS account with an admin CLI profile for Terraform, a domain or subdomain for the API (Route 53 hosted zone, or any DNS where a CNAME can be added), a Neon account, an AI provider key with a provider-side spending limit, and an email for budget alerts.

Facts (verify):

- There is no `Dockerfile`, `.dockerignore`, `infra/`, or `scripts/` yet. `.gitignore` already ignores `infra/**/.terraform/` and `infra/**/*.tfstate*`. A header-only curl jar `cookies.txt` is tracked at the root.
- `nest build` emits `dist/main.js` and `dist/worker.js`. `prebuild` runs `prisma generate` into `src/generated/prisma`, which is compiled into `dist`. `APP_VERSION` reads `../package.json` relative to `dist`.
- `prisma` (CLI) and `tsx` are devDependencies. `prisma.config.ts` imports `dotenv/config` and uses `DIRECT_URL ?? DATABASE_URL`. The seed (`src/seed/run.ts`) runs through `tsx` and prefers `DIRECT_URL`.
- Env schema: `CORS_ORIGIN`, `DATABASE_URL`, `REDIS_URL` (must start with `redis`, so `rediss://` is accepted), `JWT_SECRET` (>= 32 chars), `AI_API_KEY` required when `NODE_ENV=production`, `COOKIE_SECURE`, `LOG_PRETTY`. Swagger is off in production.
- `main.ts` hard-codes `trust proxy` to 1. `ThrottlerGuard` (login, chat) uses the default tracker (`req.ip`). In production the chain is browser → Vercel edge → ALB → task, so one hop yields the Vercel edge IP and every user shares one throttle bucket.
- Refresh cookie: `httpOnly`, `sameSite=lax`, path `/api/v1/auth`, no `Domain`, so through the rewrite it is host-only on the web origin.
- Health: `/api/v1/health` is liveness without dependencies; `/api/v1/health/ready` checks Postgres, Redis, and reports queue counts.
- `next.config.ts` rewrites `/api/:path*` to `API_URL`. On Vercel this is an external rewrite: the origin must send its first byte within 120 s and may stream longer while bytes keep flowing. The request-body limit for external rewrites is not documented like the 4.5 MB Function limit; P8b verifies a > 5 MB CSV upload through the Vercel URL.

```text
Implement Phase P8a only. Read docs/decisions.md ADR-0003, ADR-0004, ADR-0005, ADR-0007,
ADR-0010, ADR-0015, ADR-0025, ADR-0033, docs/architecture.md sections 2 and 7, and
docs/srs.md 4.2 (security) and 4.3 (reliability). Inspect apps/api (package.json, src/main.ts,
src/worker.ts, src/config/env.schema.ts, prisma.config.ts, src/seed/run.ts),
apps/web/next.config.ts, .gitlab-ci.yml, and .gitignore as they exist. The repository is the
source of truth.

Goal: the API and the reports worker run on ECS Fargate (region variable, default
eu-central-1) from one image, behind an HTTPS ALB, against Neon Postgres and ElastiCache
Valkey. Every AWS resource is in Terraform. The first deploy is done by hand with scripts that
P8b reuses. The web stays local in this phase and points at the deployed API through API_URL
to prove the rewrite path.

Part A: application changes (small, tested)

1. Add TRUST_PROXY_HOPS (int 0..5, default 1) to env.schema.ts and both .env.example files;
   main.ts uses it instead of the literal 1. ECS sets 2 (Vercel edge, then ALB) so req.ip and
   the throttler see the client IP. Unit-test the default and the bounds.
2. Move `prisma` from devDependencies to dependencies of @opsinsight/api so
   `prisma migrate deploy` runs inside the production image. Keep `tsx` dev-only; the demo
   seed runs from a developer machine against Neon's direct URL.
3. Add `cookies*.txt` to .gitignore and suggest `git rm --cached cookies.txt` (suggestion
   only; Hassan runs git).

Part B: container image

4. apps/api/Dockerfile (build context is the repository root) and a root .dockerignore
   (node_modules, .git, **/.env*, !**/.env.example, **/dist, apps/web, infra, docs, coverage,
   *.log, cookies*.txt).
   - Stage `build` from node:24-bookworm-slim: corepack with pnpm@11.15.1; copy the lockfile,
     pnpm-workspace.yaml, root package.json, and the package manifests first; `pnpm fetch`;
     copy packages/shared and apps/api sources; `pnpm install --offline --frozen-lockfile
     --filter @opsinsight/api...`; build shared, then api (prebuild runs prisma generate);
     `pnpm --filter @opsinsight/api deploy --prod /out` (pnpm 10+ requires
     inject-workspace-packages=true in pnpm-workspace.yaml or `--legacy`: pick one and record
     it in the ADR), then make sure /out has dist/, prisma/, prisma.config.ts, package.json.
   - Stage `runtime` from node:24-bookworm-slim: NODE_ENV=production, WORKDIR /app, copy /out
     with --chown=node:node, USER node, EXPOSE 4000, CMD ["node", "dist/main.js"]. No
     HEALTHCHECK (the ALB checks the API; ECS restarts the worker when it exits).
   - One image, three commands: api `node dist/main.js`, worker `node dist/worker.js`,
     migrate `prisma migrate deploy` through the CLI path that `pnpm deploy` produces (verify
     inside the image and use the exact path in the task definition).
   - Built for linux/amd64. Verify locally: build, run against Compose Postgres/Redis with an
     env file, hit /api/v1/health/ready, run the worker command, run the migrate command.
     Record the image size; bcrypt must load (glibc prebuild).

Part C: Terraform (infra/)

5. Layout, no custom modules, one environment (ADR-0033):
   - infra/bootstrap/: local state; S3 bucket for remote state (versioning, SSE-S3, public
     access block, policy denying non-TLS access). Applied once by hand.
   - infra/demo/: backend "s3" with use_lockfile = true (S3-native locking, no DynamoDB
     table; Terraform >= 1.10). Files split by concern: versions.tf (pin Terraform and the aws
     provider ~> 6), providers.tf (default_tags Project=opsinsight, Environment=demo,
     ManagedBy=terraform), variables.tf, network.tf, ecr.tf, alb.tf, dns.tf, redis.tf,
     secrets.tf, iam.tf, oidc.tf, ecs.tf, logs.tf, budget.tf, outputs.tf, and
     terraform.tfvars.example (no secrets).
   - Variables: region (eu-central-1), api_domain_name, route53_zone_id (optional),
     web_origin (Vercel production URL, becomes CORS_ORIGIN; localhost allowed for now),
     image_tag, api_cpu/api_memory (512/1024), worker_cpu/worker_memory (256/512),
     api_desired_count (1), worker_desired_count (1, 0 allowed), gitlab_project_path
     (hassan.abunaser10/opsinsight), budget_limit_usd, budget_email, ai_model, AI cost and
     cap knobs (ai_daily_request_cap lower than local for a public demo).
6. network.tf: VPC 10.40.0.0/16; two public subnets (ALB and tasks) and two private subnets
   (ElastiCache only) across two AZs; internet gateway; public route table. No NAT gateway:
   tasks run in public subnets with a public IP, and their security group allows inbound only
   from the ALB security group (ADR-0033). Security groups: alb (80 and 443 from anywhere),
   api (4000 from alb only), worker (no inbound), redis (6379 from api and worker only).
7. ecr.tf: repository opsinsight-api, IMMUTABLE tags, scan on push, lifecycle policy keeping
   the last 10 tagged images and expiring untagged images after 7 days.
8. alb.tf and dns.tf: ALB with idle_timeout 120 (SSE gaps); target group type ip, port 4000,
   health check /api/v1/health (matcher 200, interval 30, healthy 2, unhealthy 3),
   deregistration_delay 30; HTTPS listener with ELBSecurityPolicy-TLS13-1-2-2021-06 and the
   ACM certificate; HTTP listener redirecting to HTTPS. ACM certificate with DNS validation:
   Route 53 records and validation when route53_zone_id is set; otherwise output the
   validation CNAME (apply waits on aws_acm_certificate_validation until Hassan adds it) and
   the ALB DNS name for the API CNAME.
9. redis.tf: ElastiCache Valkey replication group with one cache.t4g.micro node in the
   private subnets, transit and at-rest encryption on, custom parameter group with
   maxmemory-policy noeviction (BullMQ requirement). No AUTH token in v1; access is limited by
   security group (ADR-0033). Output REDIS_URL as rediss://<primary endpoint>:6379.
10. secrets.tf: one Secrets Manager secret opsinsight/demo/app created without a value. Its
    JSON keys DATABASE_URL, DIRECT_URL, JWT_SECRET, AI_API_KEY are set with
    `aws secretsmanager put-secret-value --secret-string file://...` from an uncommitted file,
    so secret values never enter Terraform state or tfvars.
11. iam.tf: task execution role (AmazonECSTaskExecutionRolePolicy plus
    secretsmanager:GetSecretValue on that one secret ARN). Task role with no policies (the app
    makes no AWS calls); adding permissions later needs an ADR.
12. ecs.tf and logs.tf: cluster (Container Insights off for cost); log groups
    /opsinsight/demo/api, /worker, /migrate with 14-day retention; three Fargate task
    definitions from the same image (X86_64, awsvpc):
    - api: port 4000, command node dist/main.js, stopTimeout 30.
    - worker: command node dist/worker.js, stopTimeout 120 so an active report can finish.
    - migrate: the migrate command; secrets DATABASE_URL and DIRECT_URL only.
    Plain environment from Terraform: NODE_ENV=production, PORT=4000, LOG_LEVEL=info,
    LOG_PRETTY=false, COOKIE_SECURE=true, TRUST_PROXY_HOPS=2, CORS_ORIGIN, REDIS_URL, AI_*
    knobs. Secrets through valueFrom "<secret arn>:<KEY>::". api and worker never receive
    DIRECT_URL. Services: api (ALB target group, deployment circuit breaker with rollback,
    minimum healthy 100 / maximum 200, health check grace period 60), worker (no load
    balancer). Both services set lifecycle ignore_changes = [task_definition] so revisions
    registered by the deploy scripts are not reverted; Terraform owns the first revision.
13. oidc.tf: GitLab OIDC identity provider (https://gitlab.com, audience https://gitlab.com)
    and two roles used in P8b. opsinsight-ci-push: trusted for
    project_path:<gitlab_project_path>:ref_type:branch:ref:develop and :main and
    ref_type:tag:ref:v*; ECR auth plus push to the one repository. opsinsight-ci-deploy:
    trusted for ref_type:tag:ref:v* only; ecs Describe/Register task definition,
    UpdateService, DescribeServices, RunTask, DescribeTasks scoped to this cluster and
    families; iam:PassRole on the execution and task roles only; logs:GetLogEvents on the
    migrate log group.
14. budget.tf: monthly AWS Budgets cost budget with email alerts at 80% actual and 100%
    forecasted.
15. outputs.tf: ecr_repository_url, alb_dns_name, api_url, cluster_name, service names, task
    definition families, public subnet ids and the api security group id (for run-task),
    secret_arn, redis_url, ci role ARNs, ACM validation records.

Part D: deploy scripts (bash; P8b reuses them; runnable from Git Bash on Windows)

16. scripts/deploy/, each with set -euo pipefail, inputs from env vars, never echoing secrets,
    shellcheck clean:
    - build-and-push.sh: ECR login, docker buildx build --platform linux/amd64 -f
      apps/api/Dockerfile, tag sha-<short sha> (plus the release tag when given), push, print
      the image digest.
    - register-task-defs.sh: for api, worker, and migrate, describe the current task
      definition, set the image to <repository>@<digest> with jq, strip read-only fields,
      register, print the new ARNs.
    - run-migrations.sh: run-task with the migrate revision in a public subnet with the api
      security group and a public IP; wait tasks-stopped; fail on a non-zero exit code and
      print the tail of its log stream.
    - update-services.sh: update api and worker to the new revisions; wait services-stable.
    - smoke.sh: https://API/api/v1/health returns 200, /health/ready reports ready, and
      POST /auth/login with SMOKE_EMAIL and SMOKE_PASSWORD (from env, never printed)
      returns 200.

Part E: docs and checks

17. docs/deployment.md (new): picture of the demo deployment; prerequisites (Terraform >= 1.10,
    AWS CLI v2, Docker with buildx, jq, Git Bash on Windows); Neon setup (project in AWS
    eu-central-1, database opsinsight, pooled connection string for DATABASE_URL, direct one
    for DIRECT_URL, sslmode=require; no pgbouncer=true flag because Prisma 7 runs through
    adapter-pg; confirm a tool query with statement_timeout works through the pooler);
    bootstrap then demo apply order; putting secret values; first-deploy runbook
    (build-and-push, register-task-defs, run-migrations, seed from the laptop with
    DIRECT_URL, update-services, smoke); local web against the deployed API; monthly cost
    table; scale-down (desired counts to 0) and teardown (terraform destroy; Neon and the
    state bucket survive); rotating JWT_SECRET and AI_API_KEY (put-secret-value, then
    force-new-deployment).
18. terraform fmt -check -recursive, terraform validate in both roots, and tflint with the aws
    ruleset pass. Document the commands; add root package scripts only if they work on
    Windows and in CI.
19. ADRs: the image build (pnpm deploy mode, prisma as a runtime dependency, amd64,
    TRUST_PROXY_HOPS) and any deviation from ADR-0033 found while implementing. Update
    docs/architecture.md section 7 if the shape changed, docs/progress.md, and the
    .env.example files.

Manual verification to provide: apply bootstrap, then demo; the ACM certificate is issued;
secret values are put; the image is pushed; the migrate task exits 0 and its log lists the two
migrations; the seed from the laptop prints the usual counts against Neon; the api target is
healthy; https://API/api/v1/health/ready returns ready with postgres and redis up; the worker
log shows "reports worker started"; local `pnpm dev:web` with API_URL=https://API signs in,
streams an Ask answer, uploads a small CSV, and generates a report that reaches DONE; with the
worker scaled to 0 a new report stays QUEUED, and it completes after scaling back to 1;
smoke.sh passes; the budget alert subscription is confirmed.

Constraints: follow .cursor/rules. No GitLab CI changes and no Vercel project (P8b). No
secret values in Terraform, tfvars, scripts, logs, or docs. Do not run terraform apply, push
images, or change AWS yourself; provide the commands. Stop after P8a and report per the
workflow rule.
```

## P8b: GitLab pipeline and web hosting (fixed, done)

Finalized 2026-12-21 against `develop` at `7e6c82e` (P8a merged). Confirmed choices: production web lives at `https://app.opsier.com` (Route 53 CNAME to Vercel, managed in Terraform); API image builds push to ECR on `main` and `v*` tags only (merge requests and `develop` build and Trivy-scan without pushing).

Inputs Hassan provides before starting (not code):

- GitLab: protected tags `v*`; masked, protected CI/CD variables `SMOKE_EMAIL`, `SMOKE_PASSWORD`, `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`; plain protected variables from `terraform output` (`AWS_REGION`, `ECR_REPOSITORY_URL`, `CI_PUSH_ROLE_ARN`, `CI_DEPLOY_ROLE_ARN`, `CLUSTER_NAME`, `API_SERVICE_NAME`, `WORKER_SERVICE_NAME`, `API_TASK_FAMILY`, `WORKER_TASK_FAMILY`, `MIGRATE_TASK_FAMILY`, `SUBNET_ID`, `SECURITY_GROUP_ID`, `API_URL`, `WEB_URL`).
- Vercel: Hobby project linked to the GitLab repository (`hassan.abunaser10/opsinsight`), root directory `apps/web`, custom domain `app.opsier.com` added in the Vercel dashboard (Route 53 CNAME created by Terraform).
- GitHub: an empty repository plus a fine-grained token (`contents: write` on that one repo) configured as a GitLab push mirror.

Facts (verify against merged P8a at `7e6c82e`; do not re-derive):

- `.gitlab-ci.yml` has stages `install`, `quality`, `test`, `build`. Its `workflow:rules` do not include tags. `default.before_script` runs `corepack` + `pnpm`, so non-Node jobs must override `before_script: []`.
- `scripts/deploy/build-and-push.sh` always builds and pushes `sha-<12-char-sha>` via `docker buildx build --push` and prints `IMAGE_URI`, `IMAGE_TAG`, `IMAGE_DIGEST`. Because ECR tags are `IMMUTABLE`, re-running on the same commit fails.
- `scripts/deploy/register-task-defs.sh` prints `<family>=<arn>` lines and has a stray `echo "$ECR_REPOSITORY_URL"` concatenated on line 9.
- `scripts/deploy/run-migrations.sh`, `update-services.sh`, and `smoke.sh` read all inputs from env vars and are ready to reuse.
- `infra/demo/oidc.tf`: `ci_push` trusts `develop`, `main`, and `v*` with ECR auth + push on the one repo; `ci_deploy` trusts `v*` only and has ECS/IAM/CloudWatch permissions, but no `ecr:DescribeImages`.
- `infra/demo/ecr.tf`: `IMMUTABLE` tags; lifecycle policy keeps the last 10 tagged (`any`) images, which can expire release `v*` images.
- `infra/demo/variables.tf` defaults `web_origin` to `http://localhost:3000`. `apps/web/next.config.ts` rewrites `/api/:path*` to `${API_URL}/api/:path*`. `apps/web/src/lib/api/client.ts` uses `API_BASE = "/api/v1"`, matching the refresh cookie path `/api/v1/auth`.
- `@opsinsight/web` depends on `@opsinsight/shared` (`workspace:*`), which must be built before `next build`.

```text
Implement Phase P8b only. Read docs/decisions.md ADR-0006, ADR-0007, ADR-0033, ADR-0034,
docs/architecture.md section 7, and docs/deployment.md. Inspect .gitlab-ci.yml,
scripts/deploy/*.sh, infra/demo/{oidc.tf,ecr.tf,dns.tf,variables.tf,terraform.tfvars.example},
apps/web/{next.config.ts,package.json,.env.example}, and README.md as they exist. The
repository is the source of truth; the facts listed above docs/phases-and-prompts.md P8b must
match what you find.

Goal: GitLab CI validates infra and scripts, builds and Trivy-scans the API image (pushing to
ECR on main and v* tags via OIDC), and deploys both the API/worker and the Vercel production
web app (https://app.opsier.com) from a protected vX.Y.Z tag with manual approval. Merge
requests get Vercel previews, and GitHub receives a push mirror.

Deliverables:

1. Pipeline structure (.gitlab-ci.yml):
   - Add `- if: $CI_COMMIT_TAG =~ /^v\d+\.\d+\.\d+$/` to `workflow:rules`.
   - Stages: `install`, `quality`, `test`, `build`, `package`, `deploy`.
   - Keep existing `install`, `format`, `lint`, `typecheck`, `test`, `build` jobs working on
     MRs, `develop`, `main`, and `v*.*.*` tags.
   - Non-Node jobs override `before_script: []`.

2. `infra` and `shellcheck` jobs (stage `quality`):
   - `infra`: runs on MRs and branches when `infra/**` changes. Uses a pinned Terraform image
     (>= 1.10) and `tflint`; runs `terraform fmt -check -recursive`, `terraform init
     -backend=false`, `terraform validate` in both `infra/bootstrap` and `infra/demo`, and
     `tflint --init && tflint`. No AWS credentials.
   - `shellcheck`: runs on MRs and branches when `scripts/**` changes; runs `shellcheck` on
     `scripts/**/*.sh`. No AWS credentials.

3. Deploy script updates (scripts/deploy/):
   - `build-and-push.sh`: make idempotent and scan-first.
     - Support `PUSH=0` (build + Trivy scan only, no ECR login or push).
     - When `PUSH=1` (default): if `sha-<12-char-sha>` already exists in ECR, skip the build
       and reuse its digest; otherwise build with `docker buildx build --platform linux/amd64
       --load`, run Trivy on the local image (when `SKIP_TRIVY!=1`), then push.
     - When `RELEASE_TAG` is set: retag the existing `sha-<sha>` manifest in ECR via
       `aws ecr batch-get-image` + `aws ecr put-image` (no rebuild). If `RELEASE_TAG` already
       exists with the same digest, succeed without failing; if it exists with a different
       digest, exit non-zero.
     - Support optional `OUTPUT_ENV_FILE` writing `IMAGE_URI=...`, `IMAGE_TAG=...`,
       `IMAGE_DIGEST=...` (dotenv format) for CI artifacts.
   - `register-task-defs.sh`: remove the stray `echo "$ECR_REPOSITORY_URL"` on line 9 and
     support optional `OUTPUT_ENV_FILE` writing `API_TASK_DEFINITION=...`,
     `WORKER_TASK_DEFINITION=...`, `MIGRATE_TASK_DEFINITION=...`.
   - Keep all scripts `shellcheck`-clean and runnable from Git Bash on Windows.

4. `package` jobs (stage `package`):
   - `package-scan` (MRs and `develop` when `apps/api/**`, `packages/shared/**`,
     `apps/api/Dockerfile`, `.dockerignore`, `pnpm-lock.yaml`, or `pnpm-workspace.yaml`
     change): Docker-in-Docker with pinned versions, `PUSH=0`, builds and runs Trivy without
     assuming an AWS role.
   - `package-push` (`main` and `v*.*.*` tags): assumes `opsinsight-ci-push` via OIDC, runs
     `build-and-push.sh` (passing `RELEASE_TAG=$CI_COMMIT_TAG` on tags), caches the Trivy DB.
   - Trivy policy: fail on `CRITICAL` or `HIGH` vulnerabilities that have an available fix
     (`--ignore-unfixed`, `--exit-code 1`). Any temporary suppressions go in a root
     `.trivyignore` with a comment stating the reason and review date.

5. AWS OIDC helper (scripts/ci/aws-oidc.sh):
   - Jobs needing AWS request a GitLab `id_tokens` JWT (`GITLAB_OIDC_TOKEN`, `aud:
     https://gitlab.com`).
   - `scripts/ci/aws-oidc.sh` writes `$GITLAB_OIDC_TOKEN` to a temp file (`chmod 600`) and
     exports `AWS_ROLE_ARN` and `AWS_WEB_IDENTITY_TOKEN_FILE` (plus `AWS_REGION`). Never
     echoes the token. No long-lived AWS keys in GitLab.

6. `deploy-api` job (stage `deploy`, `v*.*.*` tags only):
   - `when: manual`, `resource_group: production`, `environment: { name: production-api, url:
     $API_URL }`.
   - Assumes `opsinsight-ci-deploy` via OIDC.
   - Resolves `IMAGE_DIGEST` directly from ECR by tag `$CI_COMMIT_TAG` (`aws ecr
     describe-images`), so rollback by re-running an older tag's deploy job does not depend on
     expired job artifacts.
   - Runs `register-task-defs.sh`, `run-migrations.sh`, `update-services.sh`, and `smoke.sh`
     (using masked, protected `SMOKE_EMAIL` / `SMOKE_PASSWORD`).

7. `deploy-web` job (stage `deploy`, `v*.*.*` tags only):
   - `needs: ["deploy-api"]`, `resource_group: production`, `environment: { name: production,
     url: https://app.opsier.com }`.
   - Uses a pinned `vercel` CLI version (`npx --yes vercel@<version>` or installed in the job)
     with masked, protected `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`:
     `vercel pull --yes --environment=production`, `vercel build --prod`,
     `vercel deploy --prebuilt --prod`.
   - Post-deploy web smoke check: `GET https://app.opsier.com/login` returns 200 and
     `GET https://app.opsier.com/api/v1/health` returns 200 through the Vercel rewrite.

8. Vercel project configuration (apps/web/vercel.json):
   - Configure workspace install from repo root and build command that builds
     `@opsinsight/shared` before `@opsinsight/web`.
   - Set `git.deploymentEnabled: { main: false }` so Vercel's Git integration creates preview
     deployments on MRs/branches only, and production ships exclusively from the tag pipeline.
   - Document required Vercel env vars (`API_URL=https://api.opsier.com`, `NEXT_PUBLIC_LOCALE`,
     `NEXT_PUBLIC_CURRENCY` for Production and Preview; previews share the demo API).

9. Terraform updates (infra/demo/; Hassan runs `terraform apply`):
   - `oidc.tf`: remove `develop` from `ci_push` trust (`main` and `v*` only); add
     `ecr:DescribeImages` on `aws_ecr_repository.api.arn` to `ci_deploy`.
   - `ecr.tf`: update lifecycle policy rules in priority order: (1) expire untagged images
     after 7 days, (2) keep the last 20 `v`-prefixed images, (3) keep the last 15 `sha-`
     images. Verify ECR rule priority semantics so `v*` release images are never expired by
     the `sha-` rule.
   - `variables.tf` + `dns.tf`: add `web_domain_name` (default `app.opsier.com`) and, when
     `route53_zone_id` is set, create the Route 53 CNAME pointing `app.opsier.com` to Vercel
     (document the exact target Vercel gives or `cname.vercel-dns.com`).
   - `terraform.tfvars.example`: set `web_origin = "https://app.opsier.com"` and
     `web_domain_name = "app.opsier.com"`.
   - Optional helper `scripts/deploy/print-ci-variables.sh` that reads `terraform output` and
     prints the non-secret `KEY=value` pairs to paste into GitLab CI/CD variables.

10. GitHub push mirror and README:
    - Document the GitLab -> GitHub push mirror setup (fine-grained GitHub token with
      `contents: write` on that one repository).
    - Update `README.md` to state that CI runs on GitLab and add the GitLab pipeline badge and
      link.

11. Production verification through https://app.opsier.com:
    - Refresh cookie survives a page reload (same-origin `/api/v1/auth` through Vercel rewrite).
    - Ask streams token by token (not buffered).
    - A CSV upload larger than 5 MB succeeds through the Vercel rewrite. If Vercel rejects it,
      stop and record the finding, then choose with Hassan between lowering `UPLOAD_MAX_MB` or
      adding a direct-to-API upload path (ADR either way).
    - Login throttling sees the client IP (`TRUST_PROXY_HOPS=2`).

12. Docs and ADRs:
    - Update `docs/deployment.md`: add CI/CD variables table (names only, never values),
      protected tags setup, Vercel project setup, tag release flow, rollback procedure (re-run
      the previous tag's `deploy-api` + `deploy-web` jobs), backward-compatible migrations rule
      (expand, then contract), and GitHub push mirror. Remove the "P8a local web" caveats.
    - Append ADRs to `docs/decisions.md` (continue from ADR-0034): Vercel production from tag
      via CLI with a scoped, protected token; Trivy severity/ignore-unfixed policy; image
      promotion by commit SHA under immutable ECR tags (MRs/`develop` scan-only, `main`/tags
      push); `app.opsier.com` as the production web domain.
    - Update `docs/architecture.md` section 7 (CI pushes on `main` and tags; web at
      `app.opsier.com`) and `docs/progress.md`.

Manual verification to provide:
- Open an MR touching `infra/` -> `infra` and `shellcheck` jobs pass.
- Open an MR touching `apps/api/` -> `package-scan` builds and Trivy-scans without pushing.
- Merge to `main` -> `package-push` pushes `sha-<commit>` to ECR.
- Push a pre-v1 rehearsal tag (e.g. `v0.8.0`) -> `package-push` reuses the `sha-<commit>`
  image and adds the `v0.8.0` tag; trigger manual `deploy-api` -> migrate, service updates,
  and API smoke pass -> `deploy-web` deploys Vercel production and web smoke passes.
- Through `https://app.opsier.com`: sign in, reload (session persists), stream an Ask answer,
  upload a >5 MB CSV, generate a weekly report to `DONE`.
- Rehearse rollback by re-running an earlier tag's deploy jobs.
- Confirm the GitHub mirror shows the latest commits.

Constraints: follow .cursor/rules. No application code changes outside scripts/CI/infra/web
config. Do not run `terraform apply`, push images, or mutate AWS/GitLab/Vercel yourself;
provide the commands and checklist. No secrets in YAML, scripts, logs, or docs.
`pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` must still pass.
Stop after P8b and report per the workflow rule.
```

## P9: v1 release documentation (fixed)

Finalized 2026-12-28 against `main` at `1b91648` (tag `v1.0.0`, P8b merged and deployed). `v1.0.0` already exists, is deployed, and is mirrored to GitHub, so P9 does not create or move it. P9 closes the documentation gaps and ships as **`v1.0.1`**, which also gives the project its first rollback target.

Inputs Hassan provides before starting (not code):

- Neon region decision: keep Neon in `eu-central-1` for v1 and document the latency (default), or move it to `ap-south-1` as a separate `chore/` task before P9.
- Demo access policy: a VIEWER account for visitors, and whether its credentials are published in the README or given on request (default: on request). Confirmation that the seed admin password was rotated after seeding production.
- Results of the P8b checks that leave no public evidence: session survives a reload, Ask streams token by token, a CSV larger than 5 MB uploads through `https://app.opsier.com`, login throttling is per client IP, a production report reaches `DONE`.
- How GitLab was configured to issue `project_id:` subjects (see the first fact), AWS cost to date from Cost Explorer, and a signed-in browser session for screenshots.

Facts (observed 2026-12-28; verify, do not re-derive):

- OIDC trust changed after P8b was written. `package-push` on `main` failed with `id_token_burned_project_path` (pipeline 3252776025). Commits `bf36eb2` and `57b8593` replaced `gitlab_project_path` with `gitlab_project_id` (`87315921`), so the trusted subjects are `project_id:<id>:ref_type:...`. No document or ADR mentions this. GitLab's default subject starts with `project_path:`, so a rebuild from the docs alone would fail to assume the roles.
- Neon runs in `eu-central-1` and the database is `neondb` (migrate log of `deploy-api`). ECS runs in `ap-south-1`. `docs/deployment.md` says database `opsinsight` and prefers the same region. One readiness call reported Postgres at 120 ms and Redis at 2 ms.
- The first `v1.0.0` `deploy-api` run failed in the migrate task with Prisma `P1001` (cannot reach the Neon host). A retry about ten minutes later passed with no pending migrations. The cause is not established.
- Pipeline 3255062683 (`v1.0.0`) is green including `deploy-api` and `deploy-web`. API health, readiness, web login, and health through the Vercel rewrite return 200; `/docs` returns 404 in production. The GitHub mirror (`hassan9-9/opsinsight`) has `main`, `develop`, and `v1.0.0`. There is no GitLab release.
- `v1.0.0` is the only tag, so rollback to an older tag has never been possible or rehearsed.
- Stale text: README status line (still P8b on a branch) and "from P1/P6", "from P7" stack notes; README env table lacks `TRUST_PROXY_HOPS`; `docs/srs.md` is "draft for review, 0.1" and says the CSV templates doc is "to be written"; `docs/architecture.md` section 3 status note stops at P7c/P8a; `docs/deployment.md` release example uses `v0.8.0` and says "(later) Vercel Hobby".
- SRS claims the code does not meet or prove: NFR-SEC-6 upload row cap (only the file size limit exists); `organizationId` "nullable-ready" (not in the schema); NFR-MAINT-3 80 percent coverage (never measured); NFR-PERF-1 to 4 (no recorded measurements). Average ticket is net sales divided by quantity, not by checks. No CSV data export exists, so CSV injection on export does not apply yet.
- All four `package.json` files say `0.1.0`. There is no `CHANGELOG.md` and no `docs/screenshots/`.
- The API env schema and `apps/api/.env.example` match (`SEED_*` are seed-only). `cookies.txt` is no longer tracked but exists in history (header-only). A pattern search of history found no provider keys, but no dedicated secret scanner has been run.
- The repository and its job logs are public. They show the AWS account ID, the Neon host and project ID, and a personal email. None is a credential.

```text
Implement Phase P9 only. Read docs/srs.md, docs/use-cases.md, docs/deployment.md,
docs/progress.md, docs/architecture.md sections 3 and 7, docs/decisions.md ADR-0004, ADR-0033
to ADR-0038, and README.md. Inspect infra/demo/{oidc.tf,variables.tf,terraform.tfvars.example},
.gitlab-ci.yml, scripts/deploy/, and the package.json files as they exist. The repository is the
source of truth; the facts listed above docs/phases-and-prompts.md P9 must match what you find.
If a required input above is missing, ask for it before writing the section that needs it.

Goal: every document describes what is really deployed, each v1 acceptance criterion has
evidence or an honest gap, and a visitor can understand, run, and demo the project from the
README. The result ships as v1.0.1.

Evidence rule: never write that something was tested, measured, or passed without a link, a
command output, or Hassan's explicit confirmation. Otherwise write "not verified" or "not
measured".

Deliverables:

1. Correct the documents that disagree with production:
   - docs/decisions.md: add ADR-0039, GitLab OIDC trust by project ID (the
     id_token_burned_project_path failure, the project_id subject, the GitLab setting that
     produces it, trade-offs). Add ADR-0040, Neon region and database name as deployed, with the
     measured latency and Hassan's decision. Add a one-line "refined by" note to ADR-0004,
     ADR-0033, and ADR-0037; do not rewrite accepted ADRs.
   - docs/deployment.md: OIDC setup including the GitLab subject-claim setting and how to check
     it; real Neon region and database name; current release examples; Vercel no longer "later";
     how each setting maps to terraform.tfvars.
   - docs/deployment.md, new Troubleshooting section: OIDC subject mismatch, migrate task P1001
     (what was seen, that a retry passed, cause unknown, what to check: Neon status and compute
     state, DIRECT_URL, task egress), ECR tag conflict, ACM validation waiting.
   - docs/architecture.md: section 3 status note, and section 7 for the OIDC subject and the
     Neon region.
   - Replace the AWS account ID, Neon project ID, and personal email in docs and
     terraform.tfvars.example with placeholders. State that they remain in git history and
     public job logs and are not credentials.

2. docs/srs.md becomes version 1.0, status "Released":
   - Section 7: a checklist table with criterion, result (met / partly met / not verified), and
     evidence (pipeline link, test file, screenshot, or "confirmed by Hassan, <date>").
   - Fix the stale statements listed in the facts. Do not weaken a requirement to make it pass:
     record the upload row cap, coverage, and performance targets as known gaps.
   - Extend the traceability table with the P7 and P8 phases that implement each group.

3. README.md final: what it is and why, live demo link and the agreed access policy, one
   screenshot near the top, Mermaid architecture diagram consistent with architecture.md, final
   stack table without phase notes, run locally, tests, deployment summary linking to
   docs/deployment.md, documentation index, known limitations. Add TRUST_PROXY_HOPS to the env
   table. Move detail that duplicates docs/ out of the README. Every command must exist.

4. CHANGELOG.md (Keep a Changelog format): 1.0.1 (this phase) and 1.0.0 (features grouped by
   area, with the phases that built them). Only v1.0.0 was tagged before this; do not invent
   earlier versions or dates.

5. docs/demo-script.md: a five-minute walkthrough (sign in, demo dataset, three reference
   questions including the refusal, a weekly report, Activity as ADMIN), a pre-demo checklist
   (services scaled up, readiness green, warm-up request, daily AI cap not exhausted), a
   fallback if the AI provider is down, and a short interview section (tools-only AI, Postgres,
   NestJS, ECS + Terraform + Vercel, how it differs from EIH). Note that visitors sharing one
   VIEWER account share its threads and its daily AI cap.

6. docs/screenshots/: Home, Ask with table and chart, a refusal, report detail, Activity, and
   the green tag pipeline. Demo data only; no tokens, real emails, or browser profile details.
   Hassan signs in; never ask for or type his password. If capture is not possible, list the
   exact shots and leave no broken image links.

7. Release hygiene:
   - Set the version to 1.0.1 in the root, api, web, and shared package.json files. Check what
     reads APP_VERSION and that tests do not pin 0.1.0.
   - Provide the command for a full-history secret scan (gitleaks through Docker) and record the
     result. If it finds a real secret, stop and report: rotation comes first.
   - Check that every relative link and image in README.md and docs/ resolves.
   - Format terraform.tfvars.example consistently.

8. docs/progress.md: P9 status, what shipped, open items. Collect every remaining gap in one
   v1.1 backlog in docs/phases-and-prompts.md, including: upload row cap, coverage
   measurement, performance measurements, integration tests in CI, ImportRun left RUNNING after
   a hard kill, CSV formula neutralization when an export is added, and the Neon region move if
   it was not done.

Release steps to provide for Hassan (do not run them):
1. Merge docs/v1-release into develop, then develop into main, both through MRs. Wait for the
   main pipeline to push sha-<12>.
2. Create the annotated tag v1.0.1 on main and push it. Never move or delete v1.0.0.
3. Run deploy-api, wait for deploy-web, and check both smoke tests.
4. Rehearse the rollback: re-run deploy-api and deploy-web from the v1.0.0 pipeline, confirm
   health, then re-run them from v1.0.1. Confirm which commit Vercel production serves after
   each step and record the result in docs/deployment.md.
5. Create the GitLab releases for v1.0.0 and v1.0.1 from CHANGELOG.md. Confirm the GitHub
   mirror has the new tag.
6. When not demoing, scale down or tear down per docs/deployment.md.
The rollback result is only known after the tag, so it is recorded in a small docs follow-up on
develop; it does not need another release.

Manual verification to provide: follow the README from a clean clone to a running local app;
open every README link while signed out; run the demo script against https://app.opsier.com;
compare the SRS evidence links with what they claim; check that GitHub renders the README,
diagram, and images.

Constraints: follow .cursor/rules. Documentation, version numbers, and example files only: no
feature work, no API or web behavior changes, no Terraform resource changes. If a gap needs
code, record it in the backlog. Do not run git mutations, terraform apply, deployments, or
change AWS, GitLab, Vercel, Neon, or GitHub settings. No secrets or demo passwords in docs unless
Hassan explicitly chose to publish the VIEWER login. pnpm format:check, lint, typecheck, and test
must pass. Stop after P9 and report per the workflow rule.
```

## P10: License (fixed)

Written 2026-12-29 against `main` at `748c455` (`v1.0.1`). Input from Hassan: confirm MIT and the copyright name (default: `Hassan Abu Naser`, from the git history). P10 needs no release of its own; it ships in `v1.1.0`.

```text
Implement Phase P10 only. Read README.md, CHANGELOG.md, the four package.json files, and the end
of docs/decisions.md.

Goal: the repository has a clear open source license instead of "All rights reserved".

Deliverables:
1. LICENSE at the repository root: the unmodified MIT text, "Copyright (c) 2026 <confirmed name>".
2. README.md: replace the License section with one line that links to LICENSE.
3. "license": "MIT" in the root, api, web, and shared package.json files. Keep "private": true;
   it only prevents publishing to npm.
4. ADR-0041: why MIT, and why not Apache-2.0, AGPL-3.0, a noncommercial license, or all rights
   reserved. State that v1.0.0 and v1.0.1 were published without a license file.
5. CHANGELOG.md: an Unreleased section. docs/progress.md: P10 status.

Manual verification to provide: GitLab and GitHub both detect the license as MIT after the merge.

Constraints: follow .cursor/rules. No other changes. No git mutations. pnpm format:check, lint,
typecheck, and test must pass. Stop after P10 and report per the workflow rule.
```

## P11: Remove AWS and document the way back (fixed)

Written 2026-12-30. Replaces the 2026-12-29 order, which hosted on Railway before the teardown. Hassan accepted planned downtime: `app.opsier.com` and `api.opsier.com` may stay down until P12. Start after P10 is merged. Neon, Vercel, and the domain registration stay. Do not create a Railway account in this phase.

Answers this phase relies on:

- **Existing tags stay usable.** `v1.0.0` and `v1.0.1` are git tags, so nothing in AWS can delete them. Their built images exist only in ECR and are lost with it unless they are copied first.
- **They can run on AWS again.** Their pipelines know only AWS. With the stack restored, a new pipeline on the tag rebuilds or reuses the image and deploys it. A rebuilt image has a different digest, and the Trivy gate may fail on vulnerabilities published since then. Restore also needs live DNS off AWS, so P12 or a temporary DNS host must point `api` and `app` at the restored stack.
- **They may also run on Railway later,** because the image has no AWS dependency and is configured by environment variables. The database schema must still suit them. This is not tested.

Facts (verify, do not re-derive):

- `docs/deployment.md` is enough to build the stack from nothing, but not to tear it down or restore it quickly. Gaps: no DNS host after Route 53 is gone, no warning that `terraform destroy` also deletes the `app.opsier.com` record, nothing on the non-empty ECR repository, no complete list of what survives, and no short restore path.
- `opsier.com` is registered at Namecheap. Its name servers are Route 53. Deleting that hosted zone while Namecheap still delegates to it takes the domain off the internet until the name servers change. Move DNS first, even though downtime is accepted.
- Terraform's `aws_route53_record.web_cname` is the live `app.opsier.com` record. Destroying `infra/demo` removes it. Recreate every record in the new DNS host before that destroy, including any record that is not about OpsInsight. The MX lookup on 2026-12-29 returned no mail records; still export the zone, do not assume it is empty.
- `aws_ecr_repository.api` has no `force_delete`, so `terraform destroy` fails while it contains images. The setting works only after it has been applied, before the destroy.
- The state bucket has `prevent_destroy` and versioning, so it needs separate steps and must go last. The bootstrap state is a local file.
- The Route 53 zone was created by hand and is not in Terraform. Task definition revisions registered by the deploy scripts are not in Terraform either.
- With `route53_zone_id = ""`, Terraform waits for ACM validation before it prints the records that validation needs. Create the certificate first with a targeted apply, or read the record from ACM.
- `infra/demo/terraform.tfvars`, `backend.hcl`, `secrets.demo.json`, and the bootstrap state exist only on Hassan's `D:` drive, which has logged repeated disconnects and lost writes.
- `package-push` and `deploy-api` need AWS. After the teardown, a push to `main` or a new tag will fail those jobs unless CI skips them. Leave the `v1.0.x` tag pipelines unchanged: they are the AWS restore path.
- No inventory of the AWS account was possible on 2026-12-29 (no CLI credentials). Whether other projects, such as EIH, share the account is unknown.
- Copying with `docker pull` and `docker push` can change the digest. Prefer `skopeo copy --all --preserve-digests` when `skopeo` is available, and compare digests either way.

```text
Implement Phase P11 only. Read docs/deployment.md, infra/, scripts/, .gitlab-ci.yml, README.md,
docs/architecture.md section 7, and docs/decisions.md ADR-0033 to ADR-0041. The repository is the
source of truth; the facts above docs/phases-and-prompts.md P11 must match what you find.
Check current Cloudflare and GitLab documentation before relying on their behavior.

Goal: AWS holds nothing that costs money, opsier.com DNS no longer depends on Route 53, and
docs/aws-restore.md is the shortest tested-as-far-as-possible path to bring OpsInsight back on
AWS. The public demo may stay down until P12.

Part A: before the teardown

1. Archive: a script that copies v1.0.0 and v1.0.1 from ECR to the GitLab registry without
   rebuilding, and compares digests. Hassan runs it. Stop if a digest differs. Do not print
   registry passwords.
2. Backup checklist: terraform.tfvars, backend.hcl, secrets.demo.json, the bootstrap state, and
   a full export of the Route 53 records go to a password manager or encrypted storage that is
   not the D: drive. Never to git. Never print their contents.
3. Terraform: force_delete on the ECR repository, with a comment explaining the apply-then-destroy
   order. Keep all other infra code so that it can be applied again.
4. DNS, as a runbook for Hassan (he creates the Cloudflare account and changes Namecheap):
   - Recreate every exported record in Cloudflare as DNS only (no proxy). Keep the Vercel CNAME
     for app.opsier.com. Keep the ACM validation CNAME. The api record may keep pointing at the
     ALB until the ALB is destroyed.
   - Change the name servers at Namecheap, then confirm NS for opsier.com are the Cloudflare
     servers. The sites may already fail after this if AWS is already gone; that is accepted.
   - Only after that confirmation, delete the Route 53 hosted zone.
5. GitLab CI on this branch: after AWS is gone, package-push and deploy-api must not fail a push
   to main or a new tag. Keep the current AWS jobs behind DEPLOY_TARGET=aws. Default for new
   pipelines is off, so a main merge during the downtime does not call AWS. Do not change the
   v1.0.0 or v1.0.1 tags. P12 will set the default to railway and push images to the GitLab
   registry.
6. docs/aws-restore.md:
   - What is needed: account, credentials, backups, and a DNS login.
   - Same account and new account as separate paths, with a table of what changes. In the same
     account only SUBNET_ID and SECURITY_GROUP_ID should change; verify this.
   - Steps: bootstrap; certificate and its validation record in Cloudflare; full apply; put the
     secret values; update GitLab variables from print-ci-variables.sh; copy the archived image
     to ECR; set DEPLOY_TARGET=aws; deploy the tag; smoke test on the ALB; then point api and
     app at the restored stack. Route 53 is not needed.
   - Running v1.0.0 or v1.0.1 again, including the Trivy case and SKIP_TRIVY.
   - Returning to AWS after P12, monthly cost while running, and this teardown again.
   - Mark every step that has not been tested. Do not state a restore time that was not measured.

Part B: teardown runbook (Hassan runs every command)

7. Read-only inventory of every region first: compute, load balancers, databases, caches, disks,
   snapshots, addresses, registries, buckets, secrets, logs, certificates, hosted zones, IAM.
   Mark each item as OpsInsight or other. Hassan approves the list before anything is deleted.
   Never delete an item that belongs to another project.
8. Order: confirm live DNS no longer uses Route 53; apply force_delete; terraform plan -destroy
   and review it; terraform destroy in infra/demo; leftover task definitions, log groups, and
   access keys; the Route 53 zone; the state bucket last.
9. Proof: repeat the inventory, and check the bill after 24 to 48 hours and at the end of the
   month, because charges arrive late. Explain closing the account as a separate choice, with
   its effect on a later restore. Both public sites are expected to be down.

Part C: afterwards

10. ADR-0042 (AWS retired as the live host, planned downtime until P12, restore kept possible).
    ADR-0043 (DNS on Cloudflare, chosen so deleting Route 53 does not drop the domain). Update
    README: the live demo is offline until the next host. Update deployment.md, architecture
    section 7, CHANGELOG Unreleased, and progress.md. Do not bump package versions and do not
    create a tag: this phase has no live deploy. Keep the GitLab AWS variables that are not
    secret, because the v1.0.x pipelines use them.

Constraints: follow .cursor/rules. Never run terraform apply or destroy, or any AWS command that
changes something. No git mutations. No secrets in the repository. pnpm format:check, lint,
typecheck, and test must pass, and the infra and shellcheck jobs must be green. Stop after Part A
and wait for Hassan's confirmation before Part B, and again before Part C.
```

## P12: Host on Railway (fixed)

Written 2026-12-30 against the P11 teardown-first order. Start only after P11 is done: AWS is gone, `opsier.com` DNS is on Cloudflare, and the `v1.0.x` images are in the GitLab registry. The web app stays on Vercel and Postgres stays on Neon, both on free plans. Prices below were read on 2026-12-29.

| Option                             | Approx. monthly cost        | Verdict                                                                                               |
| ---------------------------------- | --------------------------- | ----------------------------------------------------------------------------------------------------- |
| **Railway Hobby**                  | $5 minimum, estimated $5-7  | **Chosen.** Runs the existing image, no server to maintain, TLS and custom domain included, Amsterdam |
| Small VPS (OVHcloud VPS-1, netcup) | about EUR 4.50-8 before VAT | Fallback. Fixed price, but Hassan patches and secures the server. EIH already shows this shape        |
| Render                             | $7 (API sleeps) or $14      | No free worker. The free API sleeps after 15 minutes and takes about a minute to wake                 |
| Oracle Cloud Always Free           | $0                          | ARM image needed, capacity is often unavailable, and idle servers can be reclaimed                    |
| Hetzner CX23                       | EUR 5.99 before VAT         | Listed as not available on 2026-12-29                                                                 |

Railway bills memory at $10 per GB and CPU at $20 per vCPU per month. The estimate assumes the three services together use about 0.4 to 0.6 GB. **That is not measured**; deliverable 1 measures it before anything depends on it.

Inputs Hassan provides before starting (not code): a Railway account on the Hobby plan with a usage alert and hard limit (the minimum hard limit is $10), the Cloudflare account from P11, and the current production secrets.

Facts (verify, do not re-derive):

- The application makes no AWS calls. It needs a container host, `DATABASE_URL`, `REDIS_URL`, and the variables in `infra/demo/ecs.tf`. One image runs `node dist/main.js`, `node dist/worker.js`, and `./node_modules/.bin/prisma migrate deploy`.
- Neon is in `eu-central-1` (Frankfurt), so Railway in Amsterdam should be much closer than ECS in `ap-south-1` was (about 120 ms).
- Neon Free allows 100 CU-hours, 1 GB storage, and 5 GB of transfer per project each month. `/health/ready` queries Postgres, so a frequent monitor on it would keep Neon awake. Platform health checks must use `/api/v1/health`.
- Railway Hobby pulls only public registry images. The GitLab project is public, so its registry is public by default.
- New Railway environments resolve private hostnames to IPv4 and IPv6. Older ones are IPv6 only, and then ioredis needs `family: 0`. `redis.module.ts` and `bullmq-connection.ts` do not set it, and the BullMQ helper ignores query parameters in `REDIS_URL`.
- Railway documents `X-Real-IP` but not how it treats `X-Forwarded-For`. The right `TRUST_PROXY_HOPS` behind Vercel is unknown until tested.
- Railway requests may stream for up to 15 minutes, and uploads must finish within 5 minutes.
- The Railway CLI may not be able to change an image tag. Community reports use the GraphQL API: `serviceInstanceUpdate`, then `serviceInstanceDeployV2`. `serviceInstanceRedeploy` reuses the old image.
- After P11, `opsier.com` DNS is on Cloudflare and AWS is gone. `package-push` must push to the GitLab registry, not ECR. `DEPLOY_TARGET` already exists: P11 defaulted it to off; this phase sets the default to `railway`. AWS jobs stay available for a later restore.

```text
Implement Phase P12 only. Read docs/deployment.md, docs/aws-restore.md, docs/architecture.md
sections 2 and 7, docs/decisions.md ADR-0033 to ADR-0043, .gitlab-ci.yml, scripts/,
infra/demo/ecs.tf, apps/api/Dockerfile, apps/api/src/redis/, and apps/api/src/config/env.schema.ts.
The repository is the source of truth; the facts above docs/phases-and-prompts.md P12 must match
what you find. Check current Railway, Cloudflare, and GitLab documentation before relying on
their behavior.

Goal: https://app.opsier.com and https://api.opsier.com run without AWS for about $5 to $7 a
month, deployed from a vX.Y.Z tag. AWS remains an optional restore target, documented in
docs/aws-restore.md.

Deliverables:

1. Go or no-go check, before other work: measure idle and busy memory of the api, worker, and
   Valkey containers locally with docker stats (sign in, one Ask, one report, one CSV import).
   Report the projected Railway cost. If it is above $8 a month, stop and let Hassan choose
   between Railway and the VPS fallback.

2. Railway setup, documented step by step for Hassan in docs/deployment.md:
   - One project, one production environment, region EU West (Amsterdam), three services:
     api (public, health check /api/v1/health), worker (no domain), valkey (private, password,
     maxmemory-policy noeviction, small volume).
   - api and worker use the same image with different start commands. Never let them sleep: the
     worker has to keep polling the queue.
   - Migrations run as the api pre-deploy command. A failed migration must stop the deploy.
   - A table of every variable by service: name, secret or plain, source. No values. Say in the
     ADR if DIRECT_URL is now visible to the api service, which was not the case on ECS.
   - Usage alert and hard limit, and what happens when the limit is reached (services stop).

3. Application changes only if a test proves they are needed: dual-stack Redis lookup, and
   TRUST_PROXY_HOPS. Prove the client IP through Vercel and through api.opsier.com directly, and
   check that a forged X-Forwarded-For cannot bypass login throttling. Add unit tests for any
   change.

4. GitLab CI:
   - Build once, scan with Trivy, and push to the GitLab Container Registry with the built-in job
     token: sha-<12> on main, and vX.Y.Z on the same digest for tags. Refuse to move an existing
     version tag.
   - DEPLOY_TARGET default becomes railway. The AWS jobs and scripts stay and run only for aws.
     No AWS job may run or fail on the default path.
   - deploy-api for Railway (tags, manual, resource_group production): set the exact version on
     api and worker, wait for both deployments to finish, fail on a failed deployment, then run
     smoke.sh. Check /api/v1/health reports the released version.
   - deploy-web stays as it is.
   - The Railway token is a project token for this environment, masked and protected.
   - Rollback is still "re-run the older tag's deploy jobs" for v1.1.0 and later.

5. DNS, as a runbook for Hassan. DNS is already on Cloudflare after P11:
   - Add api.opsier.com as a Railway custom domain (CNAME and TXT). Keep app.opsier.com on
     Vercel.
   - Confirm both names resolve to the new targets. The sites stay down until this step.

6. Security: rotate the seed admin password and JWT_SECRET during the move, and use a separate
   VIEWER account for the smoke test. Do not put any value in docs or logs.

7. Docs: ADR-0044 (Railway, with the options table and trade-offs). Update architecture
   section 7, README (live demo back, deployment and limitations), the demo script, CHANGELOG
   1.1.0, progress.md, and docs/aws-restore.md so a later AWS restore points DNS from Railway
   back to the ALB. Set the package versions to 1.1.0. Keep the AWS instructions, clearly
   marked as the optional target.

Manual verification to provide: the production checklist in docs/deployment.md on the new host
(session after reload, token streaming, CSV over 5 MB, per-client login throttling, a report
reaching DONE); readiness latency after the move; a report stays QUEUED while the worker is
stopped and completes after; the Railway usage page after 24 hours.

Constraints: follow .cursor/rules. No product features. Do not create accounts, change DNS, deploy,
run git mutations, or touch AWS; provide the steps. No secrets in the repository. pnpm
format:check, lint, typecheck, and test must pass. Stop after P12 and report per the workflow rule.
```

---

## Change log

- 2026-09-16: initial version written before scaffold (pre-P0).
- 2026-11-07: P0 to P4 marked done (merged to `develop`). P5 finalized against the merged code: adds a shared Redis module, a project-owned SSE event contract in `packages/shared`, server-side chart mapping, `AiService.generateText` for P6, and the eval script layout. P6 and P7a promoted from outline to fixed. P7c now also carries the audit read API. Backlog extended with items deferred during P2 and P3.
- 2026-11-18: P5, P6, P7a marked done (merged to `develop`). P7b and P7c finalized against the merged web foundation and API contracts: P7b owns the SSE consumer (fetch + ReadableStream), stream-to-parts reducer, tool-result tables and Recharts charts, Data upload flow; P7c owns the audit read API (paginated, filtered, daily usage), Reports UI with polling, Activity tabs, Users admin page, and the polish pass. P8a, P8b, P9 outlines expanded with concrete scope (remote state, OIDC deploy role, resource groups, Vercel wiring, release checklist).
- 2026-12-09: P7b and P7c marked done (merged to `develop` at `465f075` and `ff29cd2`). P8a finalized as a fixed prompt for the confirmed shape (ECS Fargate api + worker, Vercel web, Terraform; ADR-0033): production Dockerfile with `prisma` as a runtime dependency, `TRUST_PROXY_HOPS`, S3-native Terraform state locking, no NAT (public-subnet tasks locked to the ALB), ElastiCache Valkey with `noeviction`, secret values kept out of Terraform state, separate migrate task definition, GitLab OIDC push/deploy roles, budget alert, and bash deploy scripts reused by P8b. P8b outline now ships Vercel production from the tag via the CLI, keeps Terraform apply manual in v1, and verifies uploads and SSE through Vercel rewrites. P9 outline adds the release flow and a secret scan. Backlog extended with infrastructure follow-ups.
- 2026-12-21: P8a marked done (merged to `develop` at `7e6c82e`). P8b finalized as a fixed prompt grounded in the merged P8a scripts, OIDC roles, ECR lifecycle policy, and `.gitlab-ci.yml`: web at `https://app.opsier.com` (Route 53 CNAME in Terraform), image push on `main` and `v*` tags only (MRs and `develop` build + Trivy-scan without pushing), idempotent/scan-first `build-and-push.sh`, `register-task-defs.sh` cleanup, `ecr:DescribeImages` on `ci_deploy`, separate `v*`/`sha-` ECR lifecycle rules, Vercel production from tag via CLI, and GitHub push mirror.
- 2026-12-28: P8b marked done (merged to `main` at `1b91648`, tagged and deployed as `v1.0.0`). P9 finalized as a fixed prompt. Because `v1.0.0` already exists, P9 ships as `v1.0.1` and adds a rollback rehearsal. Scope now includes the drift found in production: OIDC trust by GitLab project ID, Neon in `eu-central-1` with database `neondb`, the migrate `P1001` failure and retry, and SRS claims without evidence. "Real numbers from the first month" became cost to date, since the stack has not run for a month.
- 2026-12-28: P9 in review. The v1.1 backlog is now a single grouped list that includes the SRS known gaps and the open items from `progress.md`.
- 2026-12-29: P9 marked done (`v1.0.1` tagged, released, and live). P10 (MIT license), P11 (hosting from AWS to Railway, DNS to Cloudflare, `v1.1.0`), and P12 (AWS teardown and restore runbook, `v1.1.1`) added as fixed prompts, because the AWS credits are used up.
- 2026-12-30: P10 implemented on `docs/license`. Hassan accepted planned downtime, so P11 is now the AWS teardown (DNS off Route 53 first, no live tag) and P12 is Railway hosting (`v1.1.0`). The old P11 and P12 prompts assumed the site stayed up during the move.
