# OpsInsight

[![pipeline status](https://gitlab.com/hassan.abunaser10/opsinsight/badges/main/pipeline.svg)](https://gitlab.com/hassan.abunaser10/opsinsight/-/pipelines)

An AI operations assistant for restaurant and retail teams. Load sales and inventory data, ask
questions in plain language, and get answers with tables, charts, and the exact queries behind
them. OpsInsight also writes a weekly management report.

![Home page with the demo dataset](docs/screenshots/home.png)

Most "chat with your data" demos let the model write SQL. OpsInsight does not. The model can only
call seven allowlisted, read-only analytical tools. The server validates every argument, scopes
every query to the user's dataset, and audits every call. Tables and charts are drawn from tool
results, and questions the tools cannot answer are refused.

## Live demo

The hosted demo is offline until the next host. `https://app.opsier.com` and
`https://api.opsier.com` are not a working deployment after the AWS teardown on 2026-12-30.
Run the app locally with the steps below. The restore path for the old AWS host is
[`docs/aws-restore.md`](docs/aws-restore.md).

## Architecture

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

The API answers questions by letting the model call tools, which run parameterized SQL against
the analytics schema. The worker runs report jobs from a BullMQ queue. Details are in
[`docs/architecture.md`](docs/architecture.md).

## Tech stack

| Layer    | Choice                                                                                     |
| -------- | ------------------------------------------------------------------------------------------ |
| API      | NestJS 11, TypeScript, Zod, Prisma 7, BullMQ, Pino, Helmet                                 |
| AI       | Vercel AI SDK with OpenAI or an OpenAI-compatible provider                                 |
| Web      | Next.js 16, React 19, Tailwind CSS 4, shadcn/ui, TanStack Query, React Hook Form, Recharts |
| Shared   | `packages/shared`: DTO types, Zod schemas, chat stream and chart contracts                 |
| Data     | PostgreSQL 16 and Redis 7 locally; Neon Postgres remains, the AWS cache was removed in P11 |
| Tooling  | pnpm workspaces, Node 24, ESLint, Prettier, Vitest                                         |
| Delivery | GitLab CI, Docker, Trivy, Terraform kept for an AWS restore, Vercel for the web app        |

## Repository layout

```text
apps/api/          NestJS API and reports worker
apps/web/          Next.js web app
packages/shared/   Types and Zod schemas shared by both apps
infra/             Terraform for the AWS demo environment
scripts/           Deploy and CI scripts
docs/              Requirements, architecture, decisions, runbooks
```

## Run locally

Prerequisites: Node.js 24, pnpm 11 (`corepack enable`), and Docker.

```bash
git clone https://gitlab.com/hassan.abunaser10/opsinsight.git
cd opsinsight
pnpm install

cp .env.example .env
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
```

In `apps/api/.env`, set `JWT_SECRET` and `SEED_ADMIN_PASSWORD`. Generate a secret with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

For Ask answers, also uncomment and set `AI_API_KEY`.

```bash
pnpm docker:up
pnpm db:generate
pnpm db:deploy
pnpm db:seed
pnpm --filter @opsinsight/shared build
pnpm dev:all
```

Open `http://localhost:3000` and sign in with `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD`.
`pnpm dev:all` starts the API, the reports worker, the web app, and the shared package watcher.
The API docs are at `http://localhost:4000/docs`.

If port 5432 is taken, set `POSTGRES_PORT` in `.env` and use the same port in `DATABASE_URL` and
`DIRECT_URL` in `apps/api/.env`. Stop the containers with `pnpm docker:down`.

| Command            | Description                                |
| ------------------ | ------------------------------------------ |
| `pnpm dev`         | API and web only                           |
| `pnpm dev:api`     | API only                                   |
| `pnpm dev:worker`  | Reports worker only                        |
| `pnpm dev:web`     | Web only                                   |
| `pnpm db:migrate`  | Create a migration locally (`migrate dev`) |
| `pnpm db:studio`   | Open Prisma Studio                         |
| `pnpm docker:logs` | Follow the Postgres and Redis logs         |

## Tests

```bash
pnpm --filter @opsinsight/shared build
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Unit tests cover tool schemas and SQL builders, auth guards, CSV validation, AI budgets, report
jobs, and the web client. To try the reference questions against a live model, set `AI_API_KEY`,
seed the database, and run:

```bash
pnpm --filter @opsinsight/api eval:questions
```

## Environment variables

The API validates its configuration at startup and refuses to boot on invalid values. Defaults
are in [`apps/api/.env.example`](apps/api/.env.example) and
[`apps/web/.env.example`](apps/web/.env.example).

| Variable                                                                            | Purpose                                                                      |
| ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `PORT`, `NODE_ENV`                                                                  | API port and mode (`development`, `test`, `production`)                      |
| `LOG_LEVEL`, `LOG_PRETTY`                                                           | Pino level; pretty output in development only                                |
| `CORS_ORIGIN`                                                                       | Browser origin allowed with credentials                                      |
| `TRUST_PROXY_HOPS`                                                                  | Proxies in front of the API, 0 to 5 (default 1; 2 behind Vercel and the ALB) |
| `DATABASE_URL`, `DIRECT_URL`                                                        | Postgres runtime (pooled) and migration URLs                                 |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`                                           | Demo admin for `pnpm db:seed` only                                           |
| `REDIS_URL`                                                                         | Redis for BullMQ, the daily AI cap, and cache                                |
| `JWT_SECRET`, `JWT_ACCESS_TTL`, `REFRESH_TTL_DAYS`, `COOKIE_SECURE`                 | Access JWT, refresh-cookie lifetime, Secure cookie flag                      |
| `UPLOAD_MAX_MB`, `IMPORT_BATCH_SIZE`                                                | CSV upload limit (default 50 MB) and insert batch size                       |
| `TOOL_ROW_LIMIT_DEFAULT`, `TOOL_ROW_LIMIT_MAX`, `TOOL_STATEMENT_TIMEOUT_MS`         | Analytical tool row caps and per-query timeout                               |
| `AI_PROVIDER`, `AI_MODEL`, `AI_API_KEY`, `AI_BASE_URL`                              | LLM provider (`openai` or `openai-compatible`); key optional in development  |
| `AI_MAX_TOOL_CALLS`, `AI_MAX_OUTPUT_TOKENS`, `AI_REQUEST_TIMEOUT_MS`                | Per-question tool, token, and timeout budgets                                |
| `AI_DAILY_REQUEST_CAP`, `AI_INPUT_COST_PER_MTOK`, `AI_OUTPUT_COST_PER_MTOK`         | Daily chat cap per user and cost estimate inputs                             |
| `CHAT_RATE_LIMIT_PER_MINUTE`                                                        | In-memory throttle on the chat message route                                 |
| `REPORTS_QUEUE_CONCURRENCY`, `REPORTS_JOB_ATTEMPTS`, `REPORTS_NARRATIVE_MAX_TOKENS` | BullMQ worker concurrency, job attempts, narrative token cap                 |
| `API_URL` (web, server-side)                                                        | Where Next.js proxies `/api/*`                                               |
| `NEXT_PUBLIC_LOCALE`, `NEXT_PUBLIC_CURRENCY` (web)                                  | Money, quantity, and date formatting (defaults `en-US`, `USD`)               |

## Deployment

CI runs on [GitLab](https://gitlab.com/hassan.abunaser10/opsinsight/-/pipelines). The
[GitHub repository](https://github.com/hassan9-9/opsinsight) is a read-only mirror. Every merge
request is linted, typechecked, tested, and built. AWS is no longer the live host. New pipelines
leave `DEPLOY_TARGET` off, so a push to `main` or a new tag does not call AWS. The `v1.0.0` and
`v1.0.1` tag pipelines still contain the old AWS jobs. Restore notes are in
[`docs/aws-restore.md`](docs/aws-restore.md). The previous AWS runbook is in
[`docs/deployment.md`](docs/deployment.md).

## Documentation

| Document                                                   | Content                                         |
| ---------------------------------------------------------- | ----------------------------------------------- |
| [`docs/demo-script.md`](docs/demo-script.md)               | Five-minute walkthrough and interview notes     |
| [`docs/srs.md`](docs/srs.md)                               | Requirements and v1 acceptance evidence         |
| [`docs/use-cases.md`](docs/use-cases.md)                   | Use cases and reference questions               |
| [`docs/architecture.md`](docs/architecture.md)             | Modules, data model, sequences, deployment view |
| [`docs/tools.md`](docs/tools.md)                           | Allowlisted analytical tools                    |
| [`docs/csv-templates.md`](docs/csv-templates.md)           | CSV columns for dataset import                  |
| [`docs/decisions.md`](docs/decisions.md)                   | Architecture decision records                   |
| [`docs/deployment.md`](docs/deployment.md)                 | AWS, GitLab, and Vercel runbook                 |
| [`docs/phases-and-prompts.md`](docs/phases-and-prompts.md) | Phase plan and v1.1 backlog                     |
| [`docs/progress.md`](docs/progress.md)                     | What shipped in each phase                      |
| [`CHANGELOG.md`](CHANGELOG.md)                             | Release notes                                   |

## Known limitations

- One organization per deployment. Data comes from the demo seed or CSV uploads only.
- No forecasting, free-form SQL, PDF export, or scheduled reports.
- CSV uploads are limited by file size only, and login throttling is in memory.
- Coverage and performance targets have not been measured.
- The demo database is in a different AWS region from the API, which adds about 120 ms per query.
- The Home page still labels recent reports with "Detail pages arrive in P7c." Report detail pages are available under Reports.

See the [SRS known gaps](docs/srs.md#known-gaps-in-v1) and the
[v1.1 backlog](docs/phases-and-prompts.md#v11-backlog).

## License

This project is licensed under the [MIT License](LICENSE).
