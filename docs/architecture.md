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
- `apps/api`: NestJS (Express adapter). Runs in two modes from the same image via an env flag or CLI argument: `api` (HTTP) and `worker` (BullMQ processors only). One codebase, two deployables.
- `packages/shared`: DTO types, Zod schemas shared by web and api, tool result types, chart spec type.
- PostgreSQL 16+: app tables in schema `app`, sandbox fact tables in schema `sandbox` (ADR-0014).
- Redis 7+: BullMQ queues (`reports`), rate limiting counters, short-lived cache for `describeDataset`.

## 3. NestJS module map

```text
src/
  main.ts                       bootstrap: helmet, cors, pino, validation, swagger (non-prod), graceful shutdown
  app.module.ts
  common/                       filters (AppError -> envelope), interceptors (correlation id, logging), decorators (CurrentUser, Roles), guards (JwtAuthGuard, RolesGuard)
  config/                       env schema (Zod), typed ConfigService wrapper
  prisma/                       PrismaModule, PrismaService (connect/disconnect hooks)
  modules/
    health/                     /health, /health/ready
    auth/                       login, refresh, logout, me; access JWT; opaque refresh rotation
    users/                      admin user management
    datasets/                   dataset CRUD, lifecycle, active-dataset selection
    ingest/                     CSV parsing, validation, batched insert, import summary
    tools/                      allowlisted analytical tools: schema (Zod), SQL builder, executor, result shaping
    ai/                         LLM client abstraction, prompt assembly, tool-call loop, token accounting, budget guard
    chat/                       threads, messages, SSE controller, orchestration ai <-> tools
    reports/                    report requests, BullMQ queue + processor, Markdown rendering
    audit/                      ToolCallAudit and LlmCallAudit writers and admin query API
  worker.ts                     bootstrap for worker mode (imports only queue processors and their deps)
```

Dependency rules:

- `chat` and `reports` depend on `ai` and `tools`. `ai` never depends on `chat`.
- `tools` is the only module that builds SQL for the sandbox schema. It never imports `ai`.
- `ingest` is the only module that writes to sandbox tables.
- `audit` is written by `tools` and `ai` through an injected `AuditService`; read by an admin controller.
- Controllers stay thin: validate (DTO pipe), call service, return. Services hold logic. Prisma access lives in the owning module's repository or service; no cross-module raw Prisma on another module's tables.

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
  C->>S: send(threadId, text, user, datasetId)
  S->>DB: insert USER message
  S->>A: run(history, toolSchemas, budget)
  A->>L: messages + tools
  L-->>A: tool_call topSellers(args)
  A->>T: execute(topSellers, args, ctx{datasetId,userId})
  T->>T: Zod validate args, build parameterized SQL, inject datasetId
  T->>DB: SELECT ... WHERE dataset_id = $1 ... LIMIT n
  DB-->>T: rows
  T->>DB: insert ToolCallAudit
  T-->>A: capped rows + meta
  A->>L: tool result
  L-->>A: streamed narrative + chart spec
  A->>DB: insert LlmCallAudit
  A-->>S: stream
  S-->>W: SSE chunks (text, table, chart, computed-by)
  S->>DB: insert ASSISTANT message with parts
```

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
  U->>API: POST /reports {datasetId, weekStart}
  API->>DB: upsert Report QUEUED (unique datasetId+weekStart)
  API->>Q: add job(reportId) jobId = reportId
  WK->>DB: set RUNNING
  WK->>T: salesSummary, topSellers, decliningProducts, revenueByCategory, lowStock
  T->>DB: queries + audit
  WK->>A: narrative from KPIs only (no tools)
  A->>DB: LlmCallAudit
  WK->>DB: set DONE, contentMd, kpis
```

### 5.3 CSV import

Upload (multipart, size-limited) -> stream-parse CSV -> validate each row with Zod against the template -> resolve references (product/store externalId to id, cached in memory per import) -> batch insert 5,000 rows -> accumulate rejected rows with reasons (first 100 stored) -> update `ImportRun` and dataset `rowCounts`, `dateFrom`, `dateTo` -> set `READY` or `FAILED`.

`READY` requires at least one product, one store, and one sales line. Inventory is optional. The user's active dataset is `User.activeDatasetId` (ADR-0018).

## 6. AI layer design

- Provider abstraction: Vercel AI SDK core (`ai` + provider package) inside NestJS. Reason: typed tools with Zod schemas (continuity with the rest of the stack), streaming and tool-call loop handled, provider swap by config. Frontend uses the matching React hook against the Nest SSE endpoint. Alternative (raw OpenAI SDK) recorded in ADR.
- Prompting: a system prompt that states the dataset scope (from `describeDataset`), the rules (only use tools, state period and store scope, refuse forecasting), and the output format (narrative, optional chart spec). Few-shot examples for the reference questions.
- Tool loop guard: max 4 tool calls per question; max tokens per request; per-user daily request cap enforced in Redis.
- Result shaping: tools return `{ columns, rows (capped), meta { period, storeScope, rowCount, truncated, durationMs } }`. The narrative is generated from these; the UI renders tables from the raw tool output, not from the model text, so numbers in tables are never "hallucinated".
- Period presets resolve against the dataset `dateTo` (ADR-0019). SQL is `Prisma.sql` + `$queryRaw` with a per-query statement timeout and a hard `datasetId` filter.
- Evaluation: the seven reference questions in `use-cases.md` become a script in Phase 5 that runs them against the demo dataset and compares tool selection and key numbers. P4 covers the five tool-backed questions as SQL integration tests.

## 7. Deployment view (proposed; decision in `decisions.md` ADR-0006 and ADR-0007)

```text
Developer -> GitLab (primary) --push mirror--> GitHub (portfolio, read-only)
GitLab CI: quality -> test -> build images -> scan -> push (ECR) -> deploy (tag-triggered, manual approval)

Web:    Vercel (Next.js) with preview deployments per merge request
API:    AWS ECS Fargate service (api) behind ALB, HTTPS via ACM
Worker: AWS ECS Fargate service (worker), no public port
DB:     Neon PostgreSQL (pooled URL runtime, direct URL migrations); RDS swap is config-only
Redis:  Upstash Redis (v1) or ElastiCache Serverless; in-task Redis container acceptable for demo
IaC:    Terraform for ECR, ECS, ALB, IAM (OIDC trust for GitLab), secrets in AWS Secrets Manager
```

Local development: Docker Compose with Postgres and Redis; `pnpm dev` runs web, api, and worker on the host. Same as EIH's "Postgres in Docker, app on host" loop, plus Redis.

## 8. Cross-cutting

- Correlation id: generated per request, set on Pino child logger, passed into tool context and job data, stored on audit rows.
- Error envelope: `{ success: false, error: { code, message, details?, correlationId } }`. Success envelope: `{ success: true, data, meta? }`. Same shape as EIH so the frontend API client patterns carry over.
- Config: single Zod-validated env schema; app refuses to start on invalid config.
- Security headers: Helmet; CORS restricted to the web origin with credentials.
- Auth: `JwtAuthGuard` is global (default deny, `@Public()` opts out). `RolesGuard` enforces `@Roles()` when a route declares it. The refresh cookie is `httpOnly`, `sameSite=lax`, path `/api/v1/auth` (ADR-0010, ADR-0017).
