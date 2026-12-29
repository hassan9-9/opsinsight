# OpsInsight: Software Requirements Specification (v1)

Status: Released. Version 1.0. Owner: Hassan.

Requirements below are the original v1 targets. Where the release does not meet or prove one, the
requirement stays as written and the difference is listed under [Known gaps](#known-gaps-in-v1).

## 1. Introduction

### 1.1 Purpose

OpsInsight lets restaurant and retail operations staff load sales and inventory data, ask questions in plain language, receive explained answers with tables and charts, and generate a weekly management report. It is a standalone application. It complements the Enterprise Integration Hub (EIH), which owns live SQL Server connectivity.

### 1.2 Scope

In scope for v1:

- Authentication with two roles (Admin, Viewer) inside a single organization.
- Datasets: seeded demo dataset and CSV upload (products, stores, sales lines, inventory snapshots).
- Conversational questions answered through allowlisted, parameterized analytical tools.
- Answers with narrative, tabular data, chart payload, and a transparent "how this was computed" section.
- Weekly management report generation as a background job, viewable and downloadable as Markdown (PDF optional).
- Audit trail of every question and tool execution.

Out of scope for v1 (recorded so nobody re-argues them mid-build): live SQL Server access, live EIH API querying per question, demand forecasting, RAG over documents, multi-tenant organizations, billing, notifications, mobile app, free-form SQL generation (v1.1 candidate), Syrve or other POS live sync.

### 1.3 Definitions

- Dataset: a self-contained set of fact tables loaded from seed, CSV, or (later) an EIH connector. All analytics run inside exactly one dataset.
- Tool: a server-side, allowlisted, parameterized analytical function the LLM may call (for example `topSellers`). Tools run against the sandbox schema only.
- Sandbox schema: the fact tables the tools may read. Never the auth, chat, or audit tables.
- Thread: a chat conversation bound to one user and one dataset.
- Report: a generated weekly summary for a dataset and date range.

### 1.4 References

- Enterprise Integration Hub (EIH) repository: auth design (EIH ADR-0007 to ADR-0010), ADR style, deployment docs.
- [`architecture.md`](architecture.md), [`use-cases.md`](use-cases.md), [`decisions.md`](decisions.md), [`phases-and-prompts.md`](phases-and-prompts.md), [`deployment.md`](deployment.md).

## 2. Overall description

### 2.1 Product perspective

```text
Seed / CSV  ->  Datasets (Postgres sandbox schema)
                       |
User  ->  Next.js  ->  NestJS API  ->  LLM (tool calling)  ->  Tools  ->  Postgres
                       |
                       +->  BullMQ worker  ->  Reports
                       +->  Audit log
```

EIH is upstream data, not a dependency: v1 works with zero EIH involvement. A later connector may sync EIH REST data into a dataset.

### 2.2 Actors

- Admin: manages users and datasets, uploads CSVs, asks questions, generates reports, views audit.
- Viewer: asks questions on active datasets, views reports. Cannot upload, delete, or manage users.
- LLM provider (external system): receives the question, tool schemas, and tool results; returns tool calls and narrative.
- Scheduler/worker (internal system): executes report jobs.

### 2.3 Assumptions and dependencies

- One organization per deployment in v1. The schema has no `organizationId` column; multi-tenancy would need a migration.
- LLM provider is OpenAI-compatible and configured by environment variables. The application must work with a different provider by changing configuration, not code.
- CSV inputs follow documented templates; malformed rows are reported, not silently dropped.
- Deployment target has PostgreSQL 16+ and Redis 7+.

### 2.4 Constraints

- Stack: Next.js (app router), NestJS with Express adapter, TypeScript strict, Prisma, PostgreSQL, Redis + BullMQ, Zod, Pino, Docker, pnpm monorepo, Node 24 LTS.
- No raw database access for the model. Tools only.
- Dataset isolation is enforced server-side; the model cannot choose a dataset.
- Cost caps on LLM usage are mandatory (per-request token cap, per-day request cap).

## 3. Functional requirements

Priority: M = must (v1), S = should (v1 if time allows), C = could (v1.1+).

### 3.1 Authentication and authorization (AUTH)

- FR-AUTH-1 (M): Users sign in with email and password. Passwords stored with bcrypt.
- FR-AUTH-2 (M): Access token (short-lived JWT, in response body) plus refresh token (opaque, hashed at rest, `httpOnly` cookie scoped to the auth path, rotated on every refresh). Same design as EIH ADR-0007 to ADR-0010.
- FR-AUTH-3 (M): Roles `ADMIN` and `VIEWER` enforced by NestJS guards on every protected route.
- FR-AUTH-4 (M): `GET /auth/me` returns the current user and role.
- FR-AUTH-5 (S): Admin can create, deactivate, and reset password for users.
- FR-AUTH-6 (C): Password change by the user.

### 3.2 Datasets (DATA)

- FR-DATA-1 (M): A seeded demo dataset (restaurant domain, 12 months, 3 to 5 stores, 60 to 120 products) is created by `db:seed` and marked `source = SEED`.
- FR-DATA-2 (M): Admin uploads CSV files for products, stores, sales lines, inventory snapshots into a new or existing dataset. Templates are downloadable from the UI.
- FR-DATA-3 (M): Upload validates headers, types, referential integrity (sales line refers to existing product and store), and date formats. The result is an import summary: rows accepted, rows rejected with reasons (first 100), totals.
- FR-DATA-4 (M): Datasets have a lifecycle: `IMPORTING`, `READY`, `FAILED`, `ARCHIVED`. Only `READY` datasets can be queried.
- FR-DATA-5 (M): Exactly one dataset is "active" per user session for Ask and Reports; the user can switch.
- FR-DATA-6 (M): Dataset detail page shows row counts per table, date range covered, and a sample of rows.
- FR-DATA-7 (S): Admin can archive or delete a dataset; deletion removes its facts, threads, and reports.
- FR-DATA-8 (C): EIH connector: pull sales, master data, and inventory from EIH REST endpoints into a dataset (`source = EIH`).

### 3.3 Ask (CHAT)

- FR-CHAT-1 (M): User creates a thread bound to the active dataset and sends a natural-language question.
- FR-CHAT-2 (M): The API sends the question, conversation history, and tool schemas to the LLM. The LLM may call one or more tools. The API executes tools, returns results to the LLM, and streams the final answer to the client (SSE).
- FR-CHAT-3 (M): Allowlisted tools in v1 (all scoped to the active dataset, all parameterized, all read-only):
  - `topSellers(period, storeIds?, limit)` by quantity or net revenue
  - `revenueByCategory(period, storeIds?)`
  - `productTrend(productId | productName, granularity, period)`
  - `decliningProducts(currentPeriod, comparisonPeriod, minBaseline, limit)`
  - `lowStock(asOfDate?, storeIds?, threshold | reorderLevel)`
  - `salesSummary(period, storeIds?, groupBy: day | week | month | store)`
  - `describeDataset()` returns date range, stores, categories, counts (used for grounding)
- FR-CHAT-4 (M): Each answer includes: narrative text, zero or more result tables, an optional chart spec (type, x, y, series), and a "how this was computed" block listing tools called with their arguments and row counts.
- FR-CHAT-5 (M): If the question cannot be answered with the available tools, the assistant says so and suggests what it can answer. It must not fabricate numbers.
- FR-CHAT-6 (M): Thread history is persisted and listable per user.
- FR-CHAT-7 (S): User can rename and delete threads.
- FR-CHAT-8 (C): `runReadOnlySql(sql)` tool with a strict validator: single `SELECT`, allowlisted tables/views, forced `datasetId` predicate, `LIMIT` cap, statement timeout, read-only transaction, read-only DB role.

### 3.4 Reports (REPORT)

- FR-REPORT-1 (M): Admin or Viewer requests a weekly management report for the active dataset and a week (defaults to the latest complete week in the data).
- FR-REPORT-2 (M): Report generation runs as a BullMQ job: compute KPIs with the same tools, ask the LLM for the narrative from those numbers only, store Markdown.
- FR-REPORT-3 (M): Report content: headline KPIs (net sales, checks or lines, average ticket), week-over-week change, top and declining products, category mix, low stock items, three to five action items. In v1 the headline shows quantity sold, and average ticket is net sales divided by quantity, not by checks.
- FR-REPORT-4 (M): Report status is visible (`QUEUED`, `RUNNING`, `DONE`, `FAILED`) with error reason on failure; user can retry.
- FR-REPORT-5 (M): Reports are listable and downloadable as Markdown.
- FR-REPORT-6 (S): PDF export.
- FR-REPORT-7 (C): Scheduled weekly generation (cron) with email delivery.

### 3.5 Activity and audit (AUDIT)

- FR-AUDIT-1 (M): Every tool execution is recorded: user, dataset, thread or report, tool name, arguments, row count, duration, status, error (sanitized).
- FR-AUDIT-2 (M): Every LLM call records model, prompt tokens, completion tokens, latency, and cost estimate. No raw prompt bodies stored beyond the message table.
- FR-AUDIT-3 (M): Admin can browse and filter the audit log (by user, dataset, tool, date, status).
- FR-AUDIT-4 (S): Daily usage summary (requests, tokens, estimated cost) on the Activity page.

### 3.6 Platform (PLAT)

- FR-PLAT-1 (M): `GET /health` (liveness) and `GET /health/ready` (checks Postgres and Redis).
- FR-PLAT-2 (M): OpenAPI document generated from the NestJS controllers and served at `/docs` in non-production.
- FR-PLAT-3 (M): Consistent API envelope and error shape (`code`, `message`, `details`, `correlationId`).

## 4. Non-functional requirements

### 4.1 Performance

- NFR-PERF-1: Tool queries return in p95 under 2 s on a dataset of 1,000,000 sales lines (indexes on `datasetId + businessDate`, `datasetId + productId`, `datasetId + storeId`).
- NFR-PERF-2: First streamed token of an answer arrives within 3 s p95 (excluding LLM provider outages).
- NFR-PERF-3: CSV import of 500,000 sales lines completes within 2 minutes using batched inserts (`COPY` or batched `createMany`).
- NFR-PERF-4: Report job completes within 60 s for the demo dataset.

### 4.2 Security

- NFR-SEC-1: All protected routes require a valid access token and pass a role guard. Default deny.
- NFR-SEC-2: Dataset isolation: tools receive `datasetId` from the server session context, never from the model or the client body.
- NFR-SEC-3: The model has no database connection, filesystem, or network tool. Tool arguments are validated with Zod before execution.
- NFR-SEC-4: Result rows sent to the LLM are capped (default 50 rows per tool call) and contain aggregates or product/store names only. No customer PII columns are ever part of the fact schema.
- NFR-SEC-5: Secrets only via environment variables; validated at startup; never logged. `.env` is git-ignored.
- NFR-SEC-6: Upload limits: file size (default 50 MB), MIME and extension checks, row cap, CSV injection neutralized on export.
- NFR-SEC-7: Rate limiting on auth and chat endpoints. LLM budget caps: max tokens per request, max requests per user per day (configurable).
- NFR-SEC-8: Helmet, strict CORS with credentials, `sameSite` cookies, HTTPS in production.
- NFR-SEC-9: Dependency and container vulnerability scanning in CI (Trivy or equivalent), failing on CRITICAL/HIGH with a fix available.

### 4.3 Reliability

- NFR-REL-1: Report jobs are idempotent per (dataset, week); retried 3 times with exponential backoff; failures visible to the user.
- NFR-REL-2: LLM provider errors and timeouts degrade gracefully: the user gets a clear message, the audit row records the failure, and nothing is half-written.
- NFR-REL-3: Graceful shutdown: in-flight requests complete, workers stop taking new jobs.
- NFR-REL-4: Database migrations run with `prisma migrate deploy` before the new version serves traffic. `migrate dev` is never used outside local development.

### 4.4 Observability

- NFR-OBS-1: Structured JSON logs (Pino) with a correlation id propagated from the HTTP request to tool executions and job runs.
- NFR-OBS-2: Health endpoints usable by the platform (container orchestrator) and by a public uptime check.
- NFR-OBS-3: Basic metrics available: request count and latency per route, tool duration, job durations and failures, LLM tokens per day. Exposed via logs in v1; Prometheus endpoint is a v1.1 option.

### 4.5 Maintainability

- NFR-MAINT-1: NestJS module per bounded area (`auth`, `users`, `datasets`, `ingest`, `chat`, `ai`, `tools`, `reports`, `audit`, `health`). Controllers thin, services hold logic, Prisma only in repositories/services of the owning module.
- NFR-MAINT-2: Every non-obvious decision is an ADR in `docs/decisions.md`.
- NFR-MAINT-3: Unit tests for tool argument schemas, tool SQL builders, auth guards, upload validators, and job idempotency. Coverage target for the `tools` and `ingest` modules: 80 percent lines.
- NFR-MAINT-4: CI gates: format, lint, typecheck, tests, build, image build and scan.

### 4.6 Portability

- NFR-PORT-1: Twelve-factor configuration. The same images run locally (Docker Compose), in CI, and in the cloud target.
- NFR-PORT-2: PostgreSQL provider is swappable by `DATABASE_URL` (local Docker, Neon, RDS) without code changes. Prisma uses a direct URL for migrations and a pooled URL for runtime when the provider requires it.
- NFR-PORT-3: LLM provider swappable by configuration.

### 4.7 Usability

- NFR-USE-1: Responsive layout for desktop and tablet. Keyboard-accessible chat input and tables. Loading, empty, and error states on every data view.
- NFR-USE-2: Every numeric answer shows the period and store scope it applies to.
- NFR-USE-3: Currency and date formatting from a single configuration (locale, currency code).

### 4.8 Cost

- NFR-COST-1: Demo deployment target runs under a defined monthly budget (recorded in `deployment.md`), with LLM spend capped by configuration.

## 5. Data requirements (summary; ERD in `architecture.md`)

App tables: `User`, `RefreshToken`, `Dataset`, `ImportRun`, `ChatThread`, `ChatMessage`, `ToolCallAudit`, `LlmCallAudit`, `Report`.

Sandbox (fact) tables, all keyed by `datasetId`: `Store`, `Category`, `Product`, `SalesLine`, `InventorySnapshot`.

Rule: tools may read only sandbox tables. Enforced in code (tool SQL builders) and, in v1.1, by a read-only database role that has `SELECT` only on the sandbox schema.

## 6. External interfaces

- HTTP REST API under `/api/v1`, JSON, OpenAPI documented.
- SSE stream for chat answers (`text/event-stream`).
- CSV templates (UTF-8, comma-separated, header row) documented in [`csv-templates.md`](csv-templates.md).
- LLM provider: OpenAI-compatible chat completions with tool calling.

## 7. Acceptance criteria (v1 exit)

| #   | Criterion                                                                                                                                                                                                                | Result     | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                        |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | A new user can log in, pick the demo dataset, ask the five reference questions (top sellers, declining products, revenue by category, low stock, monthly trend) and receive correct answers verified against direct SQL. | Partly met | Tool SQL builders are unit tested in [`builders.test.ts`](../apps/api/src/modules/tools/sql/builders.test.ts). [`tools.integration.test.ts`](../apps/api/src/modules/tools/tools.integration.test.ts) only checks for non-empty rows and is not run in CI. Comparison of the five answers against independent SQL: not verified.                                                                                                |
| 2   | A CSV upload with two deliberately broken rows produces an import summary that lists both rows and still imports the rest.                                                                                               | Met        | Recorded in [`progress.md` P3](progress.md#p3-datasets-and-csv-ingest): a sales file with two bad rows and one good row accepted 1 and rejected 2. Row validation in [`csv-rows.test.ts`](../apps/api/src/modules/ingest/csv-rows.test.ts).                                                                                                                                                                                     |
| 3   | Asking an unsupported question ("predict next month's sales") yields a refusal with suggestions, not numbers.                                                                                                            | Partly met | On 2026-12-29 the production app answered "Predict next month's sales." with a refusal and no numbers, and suggested sales summaries ([`refusal.png`](screenshots/refusal.png)). Refusal handling is unit tested in [`ai.service.test.ts`](../apps/api/src/modules/ai/ai.service.test.ts). After reload, the "Not answerable from this dataset" label was absent because the stored sentence did not match the badge heuristic. |
| 4   | A weekly report generates as a job, appears with status transitions, and downloads as Markdown.                                                                                                                          | Partly met | A production report reached `DONE` (confirmed by Hassan, 2026-12-28). Processor and Markdown in [`reports.processor.test.ts`](../apps/api/src/modules/reports/reports.processor.test.ts) and [`markdown.test.ts`](../apps/api/src/modules/reports/markdown.test.ts). Status transitions and download in production: not verified.                                                                                               |
| 5   | The Activity page shows every tool call from steps 1 and 4 with arguments and durations.                                                                                                                                 | Partly met | Audit writes in [`tools.service.test.ts`](../apps/api/src/modules/tools/tools.service.test.ts) and reads in [`audit-query.test.ts`](../apps/api/src/modules/audit/audit-query.test.ts). Checking every call from steps 1 and 4 on the page: not verified.                                                                                                                                                                       |
| 6   | CI is green: format, lint, typecheck, unit tests, build, image scan.                                                                                                                                                     | Met        | [`main` pipeline 3253181826](https://gitlab.com/hassan.abunaser10/opsinsight/-/pipelines/3253181826) built and scanned the image; [`v1.0.0` pipeline 3255062683](https://gitlab.com/hassan.abunaser10/opsinsight/-/pipelines/3255062683) re-ran the gates and promoted that image.                                                                                                                                              |
| 7   | The application is deployed with HTTPS, health checks pass, and secrets are not in the repository or CI logs.                                                                                                            | Partly met | [`deploy-api`](https://gitlab.com/hassan.abunaser10/opsinsight/-/jobs/19354356295) and [`deploy-web`](https://gitlab.com/hassan.abunaser10/opsinsight/-/jobs/19354129237) smoke tests passed over HTTPS. The [gitleaks scan](deployment.md#secret-scan) found no real secret in git history. A full scan of CI logs: not verified.                                                                                              |
| 8   | `docs/` contains SRS, use cases, architecture, ADRs, phases and prompts, progress, deployment.                                                                                                                           | Met        | [`srs.md`](srs.md), [`use-cases.md`](use-cases.md), [`architecture.md`](architecture.md), [`decisions.md`](decisions.md), [`phases-and-prompts.md`](phases-and-prompts.md), [`progress.md`](progress.md), [`deployment.md`](deployment.md).                                                                                                                                                                                     |

### Known gaps in v1

These requirements are unchanged. Follow-up work is in the [v1.1 backlog](phases-and-prompts.md#v11-backlog).

| Requirement | Gap                                                                                                                                                  |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| NFR-SEC-6   | File size, MIME, and extension checks exist. There is no upload row cap. There is no CSV data export, so CSV injection on export does not apply yet. |
| NFR-MAINT-3 | The listed unit tests exist. Coverage of `tools` and `ingest` is not measured.                                                                       |
| NFR-PERF-1  | The indexes exist. Query latency on 1,000,000 sales lines is not measured.                                                                           |
| NFR-PERF-2  | Time to first streamed token is not measured.                                                                                                        |
| NFR-PERF-3  | Imports use batched `createMany`. Time for 500,000 sales lines is not measured.                                                                      |
| NFR-PERF-4  | Report job duration is not measured.                                                                                                                 |
| FR-REPORT-3 | Average ticket is net sales divided by quantity sold. Checks are not counted.                                                                        |
| NFR-SEC-7   | The daily AI cap applies to chat messages. Report generation is not capped.                                                                          |
| NFR-OBS-1   | Report jobs use their own `report:<id>` correlation id instead of the id of the request that queued them.                                            |
| FR-REPORT-6 | PDF export is not implemented.                                                                                                                       |

## 8. Traceability

| Requirement group | Use cases           | API phases  | Web phases | Delivery phases |
| ----------------- | ------------------- | ----------- | ---------- | --------------- |
| AUTH              | UC-01, UC-02        | P2          | P7a, P7c   | P8a, P8b        |
| DATA              | UC-03, UC-04, UC-05 | P1, P3      | P7a, P7b   | P8a, P8b        |
| CHAT              | UC-06, UC-07        | P4, P5      | P7b        | P8a, P8b        |
| REPORT            | UC-08, UC-09        | P6, P7c     | P7c        | P8a, P8b        |
| AUDIT             | UC-10               | P4, P5, P7c | P7c        | P8a             |
| PLAT, SEC, OBS    | all                 | P0, P2, P5  | P7a        | P8a, P8b        |

## 9. Risks

| Risk                                          | Impact         | Mitigation                                                                                              |
| --------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------- |
| LLM invents numbers                           | Trust loss     | Tools only, results echoed in "how computed", refusal path (FR-CHAT-5), eval set of reference questions |
| LLM cost spike                                | Budget         | Token and daily caps, small model for tool selection, cache `describeDataset`                           |
| CSV garbage in                                | Wrong insights | Strict validation with import summary, referential checks, templates                                    |
| Learning curve: NestJS + LLM + BullMQ at once | Schedule       | Phase order: Nest foundation and auth first, tools without LLM next, LLM after, queues last             |
| Provider cold starts (serverless Postgres)    | Latency        | Pooled connection string, keep-alive health check, upgrade tier if needed                               |
| Scope creep toward "inventory SaaS"           | Never ships    | Out-of-scope list in 1.2, v1 exit criteria in 7                                                         |
