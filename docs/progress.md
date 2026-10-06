# OpsInsight: Progress

Updated at the end of every phase. The phase table mirrors `docs/phases-and-prompts.md`; this file records what actually shipped and what is still open.

## Phase status

| Phase | Branch                             | Status      | Notes                                                  |
| ----- | ---------------------------------- | ----------- | ------------------------------------------------------ |
| P0    | `feature/project-foundation`       | In review   | Scaffold complete; awaiting review, commit, first push |
| P1    | `feature/prisma-schema-and-seed`   | Not started |                                                        |
| P2    | `feature/authentication`           | Not started |                                                        |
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
- `db:*` scripts are placeholders until P1 introduces Prisma.
- Hydration warnings on `/health` in development come from browser extensions injecting attributes on `<body>`; not an application defect.
