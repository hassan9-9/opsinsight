# OpsInsight: Phases and prompts

How this file is used:

- Each phase is one prompt given to Cursor, one git branch created by Hassan, one review.
- "Fixed" prompts are complete and ready. "Outline" prompts are finalized at the start of their phase, after the previous phases have shaped the code. Edits to any prompt are made here first, with a one-line note in the change log at the bottom.
- Every prompt implicitly includes the project rules in `.cursor/rules/`. The prompt text below does not repeat them.
- Estimated effort assumes evenings and weekends. Adjust freely.

## Phase table

| Phase | Branch                             | Deliverable                                                                                                                                                                          | Prompt state | Status                     |
| ----- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------ | -------------------------- |
| P0    | `feature/project-foundation`       | Monorepo, NestJS app skeleton, Next.js skeleton, shared package, Docker Compose (Postgres, Redis), lint/format/typecheck/test scripts, health endpoints, docs copied in, CI skeleton | Fixed        | Done (merged to `develop`) |
| P1    | `feature/prisma-schema-and-seed`   | Prisma schema (app + sandbox), migrations, demo dataset seed generator                                                                                                               | Fixed        | Done (merged to `develop`) |
| P2    | `feature/authentication`           | Auth module (login, refresh rotation, logout, me), users module (admin), guards, decorators                                                                                          | Fixed        | Done (merged to `develop`) |
| P3    | `feature/datasets-and-csv-ingest`  | Datasets module, CSV templates, streaming import with validation and summary, active dataset selection                                                                               | Fixed        | Done (merged to `develop`) |
| P4    | `feature/analytical-tools`         | Tools module: 7 allowlisted tools with Zod schemas, SQL builders, executor, result shaping, audit writer, unit tests, internal debug endpoint                                        | Fixed        | Done (merged to `develop`) |
| P5    | `feature/chat-and-ai`              | Redis module, AI module (LLM client, prompt, tool loop, budgets, LlmCallAudit), chat module (threads, messages, SSE), shared stream contract, eval script                            | Fixed        | Done (merged to `develop`) |
| P6    | `feature/reports-and-jobs`         | BullMQ setup, worker mode, reports module, KPI assembly, Markdown rendering, status and retry                                                                                        | Fixed        | Done (merged to `develop`) |
| P7a   | `feature/web-foundation`           | Next.js app shell, auth flow, API client, TanStack Query, shared components, rewrites                                                                                                | Fixed        | Done (merged to `develop`) |
| P7b   | `feature/web-data-and-ask`         | Data list/detail/upload, Ask threads with SSE streaming, tool-result tables and charts, computed-by panel                                                                            | Fixed        | Next                       |
| P7c   | `feature/web-reports-and-activity` | Audit read API, Reports list/detail/download/retry, Activity (tool calls, model calls, usage), Users admin page, polish                                                              | Fixed        | Not started                |
| P8a   | `chore/infra-terraform`            | Terraform for ECR, ECS Fargate (api, worker), ALB, IAM, Secrets; Neon and Redis provisioning notes; manual first deploy                                                              | Outline      | Not started                |
| P8b   | `ci/gitlab-pipeline`               | `.gitlab-ci.yml`: quality, test, build, scan, push, tag-triggered deploy with approval, OIDC to AWS; Vercel project for web; GitHub push mirror                                      | Outline      | Not started                |
| P9    | `docs/v1-release`                  | README, deployment.md, demo script, screenshots, v1.0.0 tag                                                                                                                          | Outline      | Not started                |

v1.1 backlog (not scheduled): `runReadOnlySql` tool with validator and read-only role, PDF export, scheduled reports with email, EIH connector, Prometheus metrics, API integration test suite, dark mode, Redis-backed login throttling, FR-AUTH-6 (self-service password change), un-archive dataset.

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

## P5: Chat and AI (fixed)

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

## P6: Reports and jobs (fixed)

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

## P7a: Web foundation (fixed)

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

## P7b: Web data and ask (fixed)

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

## P7c: Web reports, activity, users (fixed)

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

## P8a: Infrastructure (outline; finalize when P7c is merged; ADR-0004 and ADR-0007 accepted)

Before writing the prompt, re-check ADR-0007 cost assumptions and decide hosted Redis (Upstash vs ElastiCache Serverless) and whether the web goes to Vercel as planned.

Scope: `infra/` Terraform with remote state (S3 + DynamoDB lock) and two workspaces (`demo`, later `prod`): ECR repository (one image for api and worker, lifecycle policy keeps last 10), ECS cluster, two task definitions from the same image with different commands (`node dist/main.js`, `node dist/worker.js`), two services (api behind an ALB target group with health check `/api/v1/health`, desired 1; worker without a load balancer, desired 1, can be scaled to 0), ALB + ACM certificate (DNS validation on a Route 53 zone or external DNS) + HTTPS listener with HTTP redirect, security groups (ALB 443 in; api from ALB only; worker egress only), IAM (task execution role; task role with Secrets Manager read on the app prefix), CloudWatch log groups with 14-day retention, GitLab OIDC identity provider and a deploy role scoped to the project path with least privilege (ECR push, ECS update-service, run-task for migrations, PassRole), Secrets Manager entries for `DATABASE_URL`, `DIRECT_URL`, `REDIS_URL`, `JWT_SECRET`, `AI_API_KEY`, `CORS_ORIGIN`. Provisioning notes for Neon (pooled URL with `pgbouncer=true` for `DATABASE_URL`, direct URL for `DIRECT_URL`) and Redis. Production Dockerfile for `apps/api` (multi-stage: pnpm fetch, build shared and api, `prisma generate`, `pnpm deploy --prod`, distroless or `node:24-slim` non-root, `HEALTHCHECK` not needed on ECS). `.dockerignore`. `COOKIE_SECURE=true` and `LOG_PRETTY=false` in task env. First deploy done manually: build and push locally, `terraform apply`, run `prisma migrate deploy` as a one-off ECS task, `db:seed` once, verify `/api/v1/health/ready`. `docs/deployment.md` with the budget estimate and the teardown procedure (`terraform destroy` keeps Neon and Redis). Tests: `terraform validate` and `tflint` in CI; a smoke script that curls health and login.

## P8b: GitLab pipeline and web hosting (outline; finalize when P8a is merged)

`.gitlab-ci.yml` extended with stages `package` and `deploy`: build the api image tagged `sha-<commit>` with BuildKit cache, Trivy scan (CRITICAL/HIGH with available fix fails), push to ECR via OIDC `id_tokens` (no stored AWS keys), deploy job only on `v*.*.*` tags with `when: manual`, `environment: production`, and `resource_group: production` so one deploy runs at a time; the deploy runs `prisma migrate deploy` as a one-off ECS task and waits for it, updates both services to the new image digest (never `:latest`), waits for service stability, then verifies `/api/v1/health/ready` and the login page over the public URL. Rollback documented as re-running the deploy job for the previous tag. Vercel project for `apps/web` connected to the GitHub mirror (or GitLab integration), `API_URL` per environment pointing at the ALB hostname, preview deployments per merge request, production on `main`. Push mirror from GitLab to GitHub configured; README states where CI runs and links the pipeline. Terraform `plan` on merge requests and `apply` manual on `main` as a separate pipeline file under `infra/`.

## P9: Release (outline; finalize when P8b is merged)

README final (what, stack, architecture diagram, run locally, deploy pointers, CI badge), `docs/deployment.md` final, `CHANGELOG.md` from v0.1.0 to v1.0.0 by phase, demo script (5 minutes: login, demo dataset, three questions, report, activity), screenshots in `docs/screenshots/`, a short architecture walkthrough section for interviews (why tools-only, why Postgres, why NestJS, what EIH is), SRS acceptance checklist (section 7) ticked with evidence, tag `v1.0.0` by the owner.

---

## Change log

- 2026-09-16: initial version written before scaffold (pre-P0).
- 2026-11-07: P0 to P4 marked done (merged to `develop`). P5 finalized against the merged code: adds a shared Redis module, a project-owned SSE event contract in `packages/shared`, server-side chart mapping, `AiService.generateText` for P6, and the eval script layout. P6 and P7a promoted from outline to fixed. P7c now also carries the audit read API. Backlog extended with items deferred during P2 and P3.
- 2026-11-18: P5, P6, P7a marked done (merged to `develop`). P7b and P7c finalized against the merged web foundation and API contracts: P7b owns the SSE consumer (fetch + ReadableStream), stream-to-parts reducer, tool-result tables and Recharts charts, Data upload flow; P7c owns the audit read API (paginated, filtered, daily usage), Reports UI with polling, Activity tabs, Users admin page, and the polish pass. P8a, P8b, P9 outlines expanded with concrete scope (remote state, OIDC deploy role, resource groups, Vercel wiring, release checklist).
