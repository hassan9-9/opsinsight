# OpsInsight: Architecture (v1)

## 1. Context

```mermaid
flowchart LR
  user([Operations user])
  eih[EIH_REST_API]
  llm[LLM_provider]
  ops[OpsInsight]
  user -->|"browser HTTPS"| ops
  ops -->|"tool calling"| llm
  eih -.->|"later connector sync"| ops
```

OpsInsight is standalone. EIH is a possible future data source, never a runtime dependency.

## 2. Containers

```mermaid
flowchart TB
  web[Nextjs_web]
  api[NestJS_API]
  worker[NestJS_worker]
  pg[(PostgreSQL)]
  redis[(Redis)]
  llm[LLM_provider]
  web -->|"REST + SSE via same-origin rewrite"| api
  api --> pg
  api --> redis
  api --> llm
  worker --> redis
  worker --> pg
  worker --> llm
```

- `apps/web`: Next.js app router, TypeScript, Tailwind, shadcn/ui, TanStack Query, React Hook Form, Zod. Uses Next.js rewrites so `/api/*` is same-origin in the browser, which keeps the refresh cookie simple (mirrors EIH's NGINX same-origin choice without NGINX).
- `apps/api`: NestJS (Express adapter). Same image, two entrypoints: `main.ts` (HTTP API, queue producer) and `worker.ts` (BullMQ processors only, no HTTP). One codebase, two deployables (ADR-0025).
- `packages/shared`: DTO types, Zod schemas shared by web and api, tool result types, chart spec type.
- PostgreSQL 16+: app tables in schema `app`, sandbox fact tables in schema `sandbox` (ADR-0014).
- Redis 7+: BullMQ queues (`reports`), rate limiting counters, short-lived cache for `describeDataset`.

## 3. NestJS module map

Status markers: (done) is released in `v1.0.0`. P8a changed only `TRUST_PROXY_HOPS` in `config/` and `main.ts` and TLS for `rediss://` in `redis/`; the rest of P8 is outside `src/` (`apps/api/Dockerfile`, `infra/`, `scripts/deploy/`, `scripts/ci/`, `.gitlab-ci.yml`, `apps/web/vercel.json`).

```text
src/
  main.ts                       (done) bootstrap: helmet, cors, cookie-parser, pino, correlation id, swagger (non-prod), graceful shutdown
  worker.ts                     (done) Nest application context (no HTTP); imports WorkerModule + ReportsProcessor
  worker.module.ts              (done) Prisma, Redis, Config, Logger, Audit, Tools, Ai, ReportsWorkerModule
  app.module.ts                 (done) global pipe (nestjs-zod), envelope interceptor, exception filter, JwtAuthGuard + RolesGuard
  common/                       (done) correlation-id, dates, errors/AppException, filters, guards, interceptors/envelope,
                                       decorators: CurrentUser, Public, Roles, RawResponse (skip envelope: CSV download, SSE, Markdown download)
  config/                       (done) env.schema.ts (single Zod schema, fail fast), AppConfigService
  prisma/                       (done) PrismaModule, PrismaService (adapter-pg, pooled URL)
  redis/                        (done) RedisModule: shared ioredis + DescribeDatasetCache; bullmq-connection.ts for BullMQ options
  modules/
    health/                     (done) /health, /health/ready (Postgres, Redis, reports queue waiting/active/failed counts)
    auth/                       (done) login, refresh rotation, logout, me; password.ts, refresh-token.ts; ThrottlerModule hosts default + chat limits
    users/                      (done) admin user management, last-admin protection
    datasets/                   (done) list, detail with samples, create, rename, archive, delete, activate, active; invalidates describe cache on delete
    ingest/                     (done) csv-stream, csv-rows (Zod per file type), references, batch, rejections, csv-template; invalidates describe cache after success
    tools/                      (done) tool.types (AnalyticalTool, ToolContext), tool.registry (7 tools), tools.service (validate, run, audit),
                                       period.ts (presets vs dateTo), result.ts (row cap), sql/ (builders, fragments, query-runner with statement_timeout),
                                       tools/*.tool.ts, tools.controller (ADMIN debug, non-prod)
    audit/                      (done) AuditService writes; AuditQueryService + AuditController ADMIN reads
                                       (tool-calls, llm-calls, usage/daily, filters); shared audit.ts
    ai/                         (done) AiToolAdapter, PromptBuilder, BudgetGuard, ChartMapper, AiService.streamAnswer / generateText
    chat/                       (done) threads CRUD, POST messages as SSE (@RawResponse), USER then empty ASSISTANT persistence with parts
    reports/                    (done) ReportsQueueModule, ReportsModule (HTTP producer), ReportsWorkerModule (processor),
                                       week-start, kpi-assembly, markdown template, retry/download,
                                       GET /reports/suggested-week
  seed/                         (done) demo catalog, patterns, run.ts
  eval/                         (done) reference-questions.ts + eval:questions runner (not part of vitest or CI)
```

Dependency rules:

- `chat` and `reports` depend on `ai` and `tools`. `ai` never depends on `chat` or `reports`.
- `tools` is the only module that builds SQL for the sandbox schema. It never imports `ai`.
- `ingest` is the only module that writes to sandbox tables.
- `audit` is written by `tools` and `ai` through an injected `AuditService`; read by `AuditController` (ADMIN only).
- `redis/` is infrastructure, like `prisma/`: modules receive the client through DI and never create their own.
- Controllers stay thin: validate (DTO pipe), call service, return. Services hold logic. Prisma access lives in the owning module's repository or service; no cross-module raw Prisma on another module's tables.
- Exceptions are `AppException` with a stable `code`; the filter maps them to the envelope. New codes in P5: `AI_NOT_CONFIGURED` (503), `AI_DAILY_CAP_EXCEEDED` (429), `AI_PROVIDER_ERROR`, `AI_TIMEOUT` (stream `error` event, not HTTP status, because headers are already sent).

## 4. Data model

```mermaid
erDiagram
  User ||--o{ RefreshToken : has
  User ||--o{ ChatThread : owns
  User ||--o{ Report : requests
  Dataset ||--o{ ImportRun : has
  Dataset ||--o{ Store : contains
  Dataset ||--o{ Category : contains
  Dataset ||--o{ Product : contains
  Dataset ||--o{ SalesLine : contains
  Dataset ||--o{ InventorySnapshot : contains
  Dataset ||--o{ ChatThread : scopes
  Dataset ||--o{ Report : scopes
  Category ||--o{ Product : groups
  Store ||--o{ SalesLine : sold_at
  Product ||--o{ SalesLine : sold
  Store ||--o{ InventorySnapshot : holds
  Product ||--o{ InventorySnapshot : counted
  ChatThread ||--o{ ChatMessage : has
  ChatMessage ||--o{ ToolCallAudit : triggered
  ChatMessage ||--o{ LlmCallAudit : triggered
  Report ||--o{ ToolCallAudit : triggered
  Report ||--o{ LlmCallAudit : triggered

  User {
    uuid id PK
    string email UK
    string passwordHash
    enum role "ADMIN | VIEWER"
    bool isActive
    datetime createdAt
    datetime deletedAt
  }
  Dataset {
    uuid id PK
    string name
    enum source "SEED | CSV | EIH"
    enum status "IMPORTING | READY | FAILED | ARCHIVED"
    date dateFrom
    date dateTo
    json rowCounts
    uuid createdById FK
    datetime createdAt
  }
  ImportRun {
    uuid id PK
    uuid datasetId FK
    enum fileType "PRODUCTS | STORES | SALES | INVENTORY"
    int accepted
    int rejected
    json rejectedSamples
    enum status
    datetime startedAt
    datetime finishedAt
  }
  Store {
    uuid id PK
    uuid datasetId FK
    string externalId
    string name
  }
  Category {
    uuid id PK
    uuid datasetId FK
    string name
  }
  Product {
    uuid id PK
    uuid datasetId FK
    string externalId
    string name
    uuid categoryId FK
    decimal unitPrice
    decimal unitCost
  }
  SalesLine {
    bigint id PK
    uuid datasetId FK
    date businessDate
    uuid storeId FK
    uuid productId FK
    decimal quantity
    decimal netAmount
    decimal grossAmount
    string checkRef
  }
  InventorySnapshot {
    bigint id PK
    uuid datasetId FK
    date snapshotDate
    uuid storeId FK
    uuid productId FK
    decimal onHandQty
    decimal reorderLevel
  }
  ChatThread {
    uuid id PK
    uuid userId FK
    uuid datasetId FK
    string title
    datetime createdAt
  }
  ChatMessage {
    uuid id PK
    uuid threadId FK
    enum role "USER | ASSISTANT | TOOL"
    text content
    json parts
    datetime createdAt
  }
  ToolCallAudit {
    uuid id PK
    uuid userId FK
    uuid datasetId FK
    uuid messageId FK
    uuid reportId FK
    string toolName
    json args
    int rowCount
    int durationMs
    enum status "OK | INVALID_ARGS | ERROR"
    string error
    string correlationId
    datetime createdAt
  }
  LlmCallAudit {
    uuid id PK
    uuid userId FK
    uuid messageId FK
    uuid reportId FK
    string model
    int promptTokens
    int completionTokens
    int durationMs
    decimal costEstimate
    enum status
    string correlationId
    datetime createdAt
  }
  Report {
    uuid id PK
    uuid datasetId FK
    uuid requestedById FK
    date weekStart
    enum status "QUEUED | RUNNING | DONE | FAILED"
    text contentMd
    json kpis
    string jobId
    string error
    datetime createdAt
    datetime finishedAt
  }
```

Indexes that matter: `SalesLine(datasetId, businessDate)`, `SalesLine(datasetId, productId, businessDate)`, `SalesLine(datasetId, storeId, businessDate)`, `InventorySnapshot(datasetId, snapshotDate)`, `ToolCallAudit(createdAt)`, `ToolCallAudit(userId, createdAt)`. Unique: `Report(datasetId, weekStart)`, `Product(datasetId, externalId)`, `Store(datasetId, externalId)`.

## 5. Key sequences

### 5.1 Ask a question

```mermaid
sequenceDiagram
  actor U as User
  participant W as Nextjs
  participant C as ChatController
  participant S as ChatService
  participant A as AiService
  participant T as ToolsService
  participant DB as Postgres
  participant L as LLM
  U->>W: question
  W->>C: POST /chat/threads/:id/messages (SSE)
  C->>S: send(threadId, content, user)
  S->>S: thread owned by user? dataset READY? BudgetGuard daily cap (429 before any write)
  S->>DB: insert USER message
  S->>DB: insert ASSISTANT message (empty) to obtain messageId
  S-->>W: event message_start
  S->>A: streamAnswer(history, userMessage, ctx{datasetId,userId,messageId})
  A->>L: system prompt (describeDataset scope + rules) + history + tools
  L-->>A: tool_call topSellers(args)
  A->>T: execute(topSellers, args, source chat, messageId)
  T->>T: Zod validate args, build Prisma.sql, inject datasetId, statement_timeout
  T->>DB: SELECT ... WHERE dataset_id = $1 ... LIMIT n+1
  DB-->>T: rows
  T->>DB: insert ToolCallAudit
  T-->>A: ToolResult (capped rows + meta)
  A-->>W: events tool_call, tool_result, chart (ChartMapper, server-side)
  A->>L: tool result
  L-->>A: streamed narrative
  A-->>W: events text_delta ...
  A->>DB: insert LlmCallAudit (one row, aggregated tokens, cost)
  A-->>W: events computed_by, message_end
  S->>DB: update ASSISTANT message content + ordered parts
```

Route names and event names are the P5 contract (section 9). The ASSISTANT row is created before any tool runs so `ToolCallAudit.messageId` and `LlmCallAudit.messageId` can point at it.

### 5.2 Weekly report job

```mermaid
sequenceDiagram
  actor U as User
  participant API as ReportsController
  participant Q as BullMQ
  participant WK as Worker
  participant T as ToolsService
  participant A as AiService
  participant DB as Postgres
  U->>API: POST /reports {weekStart?, regenerate?}
  API->>API: active READY dataset; default weekStart = Monday of latest complete week <= dateTo
  alt DONE and not regenerate
    API-->>U: existing report (200)
  else
    API->>DB: upsert Report QUEUED (unique datasetId+weekStart)
    API->>Q: add job(reportId) jobId = reportId
    API-->>U: report summary (QUEUED)
  end
  WK->>DB: re-read; exit if already DONE for jobId
  WK->>DB: set RUNNING
  WK->>T: salesSummary (week + previous week), topSellers, decliningProducts, revenueByCategory, lowStock
  T->>DB: queries + ToolCallAudit (source report)
  WK->>WK: assemble Kpis JSON
  alt AI_API_KEY set
    WK->>A: generateText (KPIs JSON; no new numbers; 3-5 action items)
    A->>DB: LlmCallAudit
  else
    WK->>WK: fixed AI-unavailable narrative note
  end
  WK->>DB: set DONE, contentMd, kpis, finishedAt
```

### 5.3 CSV import

Upload (multipart, size-limited) -> stream-parse CSV -> validate each row with Zod against the template -> resolve references (product/store externalId to id, cached in memory per import) -> batch insert 5,000 rows -> accumulate rejected rows with reasons (first 100 stored) -> update `ImportRun` and dataset `rowCounts`, `dateFrom`, `dateTo` -> set `READY` or `FAILED`.

`READY` requires at least one product, one store, and one sales line. Inventory is optional. The user's active dataset is `User.activeDatasetId` (ADR-0018).

## 6. AI layer design

- Provider abstraction: Vercel AI SDK core (`ai` + `@ai-sdk/openai`, or `@ai-sdk/openai-compatible` when `AI_BASE_URL` is set) inside NestJS (ADR-0008). Typed tools come from the existing `AnalyticalTool.argsSchema` Zod schemas through an `AiToolAdapter`; execution is delegated to `ToolsService.execute` so the P4 validation, `datasetId` injection, row cap, and audit path are reused unchanged. The web consumes a project-owned SSE contract (section 9), not the SDK's UI stream, so the frontend does not track SDK majors.
- What the model sees: tool names, descriptions, argument schemas, and capped `ToolResult` payloads. It never sees `datasetId`, `userId`, SQL, connection details, or uncapped rows. Invalid arguments are returned to the model as a tool error once so it can correct them; the `INVALID_ARGS` audit row is still written by `ToolsService`.
- Prompting: the system prompt is built from `describeDataset` (name, date range, stores, categories, counts; cached in Redis per dataset for 10 minutes and invalidated on import or delete), the rules (answer only from tool results; always state period and store scope; presets are relative to the dataset's latest date; refuse forecasting and out-of-scope questions and say what can be answered; never invent numbers; no figures when no tool was called), output rules (short prose, no markdown tables because the UI renders tables from tool output), and two or three few-shot examples from the reference questions.
- Budgets (`BudgetGuard`): per-user daily request cap in Redis (`ai:daily:{userId}:{YYYY-MM-DD}`, `INCR` + `EXPIRE`, 429 `AI_DAILY_CAP_EXCEEDED` with `resetAt`), max tool calls per question (`AI_MAX_TOOL_CALLS`, default 4, ends with `finishReason: tool_limit`), max output tokens, request timeout via `AbortSignal`. Chat messages are also rate limited per user per minute with the throttler.
- Charts are deterministic and server-side (`ChartMapper`): a `ChartSpec` (type, title, xKey, yKeys, unit) is derived from the tool name and result columns. The model does not produce charts, so chart data cannot be fabricated.
- Result shaping: tools return `{ columns, rows (capped), meta { period, storeScope, rowCount, truncated, durationMs } }`. The narrative is generated from these; the UI renders tables and charts from the raw tool output, not from the model text.
- Audit: `ToolCallAudit` per tool execution (P4); `LlmCallAudit` one row per `streamAnswer` or `generateText` call with aggregated prompt/completion tokens across steps, model, duration, `costEstimate` from configured per-million-token prices, status, correlationId, messageId or reportId.
- Two entry points: `AiService.streamAnswer` for chat (tools, streaming) and `AiService.generateText` for report narratives (no tools, constrained to a KPI JSON supplied in the prompt, P6).
- Period presets resolve against the dataset `dateTo` (ADR-0019). SQL is `Prisma.sql` + `$queryRaw` with a per-query statement timeout and a hard `datasetId` filter.
- Evaluation: the seven reference questions in `use-cases.md` live in `src/eval/reference-questions.ts` with the expected tool per question. `pnpm --filter @opsinsight/api eval:questions` runs them against the demo dataset with a real provider and fails on a wrong tool choice or a refusal that still produced numbers. Not part of vitest or CI. P4 already covers the five tool-backed questions as SQL integration tests.
- Not configured: without `AI_API_KEY` the API boots in development and the message route returns 503 `AI_NOT_CONFIGURED`; production refuses to boot. Reports (P6) still complete with KPI sections and a fixed note instead of a narrative.

## 7. Deployment view (decided: ADR-0004, ADR-0006, ADR-0007, ADR-0033 to ADR-0043; built in P8a/P8b, AWS retired in P11)

```mermaid
flowchart LR
  browser([Browser])
  subgraph vercel [Vercel]
    web[Nextjs_web]
  end
  subgraph aws [AWS ap-south-1]
    alb[ALB_HTTPS_ACM]
    subgraph pub [Public subnets, inbound from ALB only]
      api[ECS_api]
      worker[ECS_worker]
      migrate[ECS_migrate_one_off]
    end
    subgraph priv [Private subnets]
      redis[(ElastiCache_Valkey)]
    end
    ecr[ECR]
    sm[Secrets_Manager]
    cw[CloudWatch_Logs]
  end
  neon[("Neon Postgres (eu-central-1)")]
  llm[LLM_provider]
  browser -->|"HTTPS, same-origin /api/*"| web
  web -->|"external rewrite, HTTPS"| alb
  alb --> api
  api --> redis
  worker --> redis
  api --> neon
  worker --> neon
  migrate -->|"DIRECT_URL"| neon
  api --> llm
  worker --> llm
```

```text
Developer -> GitLab (primary) --push mirror--> GitHub (portfolio, read-only)
GitLab CI (P8b): install -> quality (+ infra, shellcheck on path changes) -> test -> build
                 -> package: MR/develop build + Trivy only; main pushes sha-<12>; tag adds vX.Y.Z
                 -> deploy on vX.Y.Z tag: deploy-api (manual; migrate -> api + worker -> smoke)
                    -> deploy-web (Vercel CLI prebuilt prod -> web smoke); resource_group production
AWS from CI: GitLab OIDC only. push role: main + v* tags; deploy role: v* tags (ADR-0037)
             sub = project_id:<id>:ref_type:<type>:ref:<ref>, set on the GitLab project (ADR-0039)
Terraform: applied from the developer machine in v1; CI runs fmt/validate/tflint only

Status:  AWS is retired as the live host (ADR-0042). DNS for opsier.com is on Cloudflare
         (ADR-0043). The public demo stays down until the next host. The diagram below is the
         retired AWS shape, kept because infra/ and docs/aws-restore.md can apply it again.

Web:     Vercel at https://app.opsier.com (ADR-0038). DNS is on Cloudflare, not Route 53.
         Previews per merge request (Git integration); production only from the tag pipeline
         (main Git deploys off, ADR-0035). API_URL is the API domain; /api/* is an external
         rewrite (120 s to first byte, then streams).
API:     ECS Fargate service, 0.5 vCPU / 1 GB, ALB target /api/v1/health, idle timeout 120 s (SSE).
Worker:  ECS Fargate service, 0.25 vCPU / 0.5 GB, no load balancer, stopTimeout 120 s; desired 0..1.
Migrate: one-off ECS task from the same image, `prisma migrate deploy`; only task with DIRECT_URL.
DB:      Neon in eu-central-1, database neondb, about 120 ms per round trip from ap-south-1
         (ADR-0040). Pooled DATABASE_URL at runtime, direct DIRECT_URL for migrations and the
         one-time seed from a developer machine. No `pgbouncer=true` (Prisma 7 + adapter-pg).
         RDS swap stays config-only.
Redis:   ElastiCache Valkey, one t4g.micro node, TLS (rediss://), maxmemory-policy noeviction.
Secrets: one Secrets Manager JSON secret; values put by CLI, never in Terraform state.
Images:  ECR opsinsight-api, immutable tags sha-<12> and vX.Y.Z on the same digest; task definitions
         pin digests. Built linux/amd64 via apps/api/Dockerfile + pnpm deploy (ADR-0034); Trivy
         blocks fixable HIGH/CRITICAL (ADR-0036). Rollback = re-run an older tag's deploy jobs.
Network: no NAT; tasks in public subnets with public IPs, inbound only from the ALB security group.
Proxy:   TRUST_PROXY_HOPS=2 (Vercel edge, ALB) so req.ip and throttling see the client.
Cost:    about $80/month while running (ADR-0033); AWS Budgets alert; terraform destroy to tear down.
DNS:     Namecheap remains the registrar. Cloudflare hosts DNS (ADR-0043). The Route 53 zone
         was deleted after the name servers moved. An AWS restore puts ACM validation and the
         API name in Cloudflare, not in a new Route 53 zone.
```

Runbooks, Neon setup, OIDC setup, the cost table, secret rotation, CI variables, the release and rollback flow, troubleshooting, and the GitHub mirror live in [`deployment.md`](deployment.md).

Local development: Docker Compose with Postgres and Redis; `pnpm dev` runs web + API on the host, and `pnpm dev:worker` (or `pnpm dev:all`) runs the BullMQ worker. Same as EIH's "Postgres in Docker, app on host" loop, plus Redis.

## 8. Cross-cutting

- Correlation id: generated per request, set on Pino child logger, passed into tool context and job data, stored on audit rows.
- Error envelope: `{ success: false, error: { code, message, details?, correlationId } }`. Success envelope: `{ success: true, data, meta? }`. Same shape as EIH so the frontend API client patterns carry over.
- Config: single Zod-validated env schema; app refuses to start on invalid config.
- Security headers: Helmet; CORS restricted to the web origin with credentials.
- Auth: `JwtAuthGuard` is global (default deny, `@Public()` opts out). `RolesGuard` enforces `@Roles()` when a route declares it. The refresh cookie is `httpOnly`, `sameSite=lax`, path `/api/v1/auth` (ADR-0010, ADR-0017).

## 9. Chat stream contract (P5)

Routes (all authenticated; a user only sees their own threads, others are 404):

| Method | Path                                | Notes                                                               |
| ------ | ----------------------------------- | ------------------------------------------------------------------- |
| GET    | `/api/v1/chat/threads`              | Own threads, newest first, with `lastMessageAt` and dataset name    |
| POST   | `/api/v1/chat/threads`              | Binds to the caller's active READY dataset (409 if none); `title?`  |
| GET    | `/api/v1/chat/threads/:id`          | Thread plus ordered messages with `parts`                           |
| PATCH  | `/api/v1/chat/threads/:id`          | Rename                                                              |
| DELETE | `/api/v1/chat/threads/:id`          | Hard delete; messages cascade; audit rows keep a null `messageId`   |
| POST   | `/api/v1/chat/threads/:id/messages` | Body `{ content }`; response `text/event-stream` (`@RawResponse()`) |

Server-sent events (`event:` name, `data:` JSON validated by `chatStreamEventSchema` in `packages/shared`):

| Event           | Payload                                                                                  |
| --------------- | ---------------------------------------------------------------------------------------- |
| `message_start` | `{ messageId, threadId }`                                                                |
| `text_delta`    | `{ delta }`                                                                              |
| `tool_call`     | `{ callId, toolName, args }`                                                             |
| `tool_result`   | `{ callId, toolName, status: OK \| INVALID_ARGS \| ERROR, result?: ToolResult, error? }` |
| `chart`         | `{ callId, spec: ChartSpec }` (data is the referenced tool result)                       |
| `computed_by`   | `{ calls: [{ callId, toolName, args, rowCount, durationMs, status }] }`                  |
| `message_end`   | `{ messageId, usage: { promptTokens, completionTokens, model }, finishReason }`          |
| `error`         | `{ code, message }` with codes `AI_PROVIDER_ERROR`, `AI_TIMEOUT`, `AI_TOOL_LIMIT`        |

`finishReason` is `stop`, `length`, `tool_limit`, `refused`, or `error`.

Persistence: the USER row is written first, then an empty ASSISTANT row (its id is the `messageId` on audit rows), then the ASSISTANT row is updated with `content` (final narrative) and `parts` (ordered array of `text`, `tool_call`, `tool_result`, `chart`, `computed_by`). Tool calls and results are not stored as `TOOL`-role rows in v1; that enum value stays reserved. History sent to the model is the last 20 USER/ASSISTANT messages, text parts only.

Message parts and the stream events share payload schemas so the web renders a live stream and a reloaded thread with the same components.

## 10. Web feature map (P7a–P7c done)

```text
apps/web/src/
  app/
    login/                      (done) login form
    health/                     (done) API health probe via rewrite
    (app)/                      (done) auth gate + AppShell
      page.tsx                  (done) Home: active dataset, Ask CTA, recent threads → /ask/[id], reports → /reports/[id]
      data/                     (done) list + [id] detail/upload/rename/archive/delete
      ask/                      (done) thread list + [threadId] streaming conversation
      reports/                  (done) list + [id] detail/download/retry with polling
      activity/                 (done) tool calls / model calls / usage tabs (ADMIN)
      users/                    (done) ADMIN user management
  lib/
    api/                        (done) apiFetch, apiFetchWithMeta, refresh-once, ApiError, in-memory token
    query-keys.ts               (done) auth, datasets, chat, reports, audit, users keys
    format.ts                   (done) Money/Quantity/locale from NEXT_PUBLIC_*
  components/shared/            (done) DataTable (+ onRowClick), PageHeader, Section, Empty/Error/Loading, StatusBadge, DateRangeText, Money, Quantity
  features/
    auth/                       (done) AuthProvider, login form
    shell/                      (done) AppShell, nav (Activity + Users ADMIN-only), dataset switcher, user menu
    home/                       (done) Home with linked recent threads/reports
    datasets/                   (done) list, detail, create, upload, archive, delete, template download, activate
    chat/                       (done) SSE consumer, reduce-stream, message parts UI, Recharts, composer; Markdown-lite (+ headings/lists/tables)
    reports/                    (done) list, generate dialog, detail KPIs + narrative, download, retry, 3s polling
    audit/                      (done) Activity filters (URL), tables, usage chart
    users/                      (done) create / deactivate / reset-password (one-time temp password display)
```

### P7b client rules (SSE and tool-backed UI)

- Chat streaming uses `apiFetch(..., { parseEnvelope: false })` then a `ReadableStream` reader (ADR-0029). `EventSource` is not used: the message route is POST with a JSON body and a Bearer header.
- A pure `sse.ts` parser yields complete `event`/`data` frames across chunk boundaries; payloads are validated with `chatStreamEventSchema`.
- A pure `reduce-stream.ts` folds live events into the same `MessagePart[]` the API persists (`parts-from-events.ts`), so a live answer and a reloaded thread share one renderer.
- Tables and charts render only from `tool_result` parts (plus `chart` specs) (ADR-0030). Model text never supplies numbers for tables. Charts use Recharts (`bar` / `line`) with data joined by `callId`.
- Authenticated CSV template downloads fetch with `parseEnvelope: false` and `createObjectURL`. The access token is never placed in a URL.

### P7c client rules (reports, activity, users)

- Reports list and detail poll every 3 s while any visible report is `QUEUED` or `RUNNING`, then stop.
- Activity filters live in the URL search params (shareable) and map through Zod schemas in `packages/shared/src/audit.ts`.
- Client-side role gating (nav, route) is cosmetic (ADR-0032); the API enforces `@Roles('ADMIN')` on audit and users routes.
- Paginated audit lists use `apiFetchWithMeta` and the envelope `meta: { page, pageSize, total }` shape (ADR-0031).
