# OpsInsight: Progress

Updated at the end of every phase. The phase table mirrors `docs/phases-and-prompts.md`; this file records what actually shipped and what is still open.

## Phase status

| Phase | Branch                             | Status      | Notes                                              |
| ----- | ---------------------------------- | ----------- | -------------------------------------------------- |
| P0    | `feature/project-foundation`       | Done        | Merged to `develop` (`07acdd4`)                    |
| P1    | `feature/prisma-schema-and-seed`   | Done        | Merged to `develop` (`29769c7`)                    |
| P2    | `feature/authentication`           | Done        | Merged to `develop` (`842b558`)                    |
| P3    | `feature/datasets-and-csv-ingest`  | Done        | Merged to `develop` (`7cd5c85`)                    |
| P4    | `feature/analytical-tools`         | Done        | Merged to `develop` (`6adc654`)                    |
| P5    | `feature/chat-and-ai`              | Done        | Merged to `develop` (`271a597`)                    |
| P6    | `feature/reports-and-jobs`         | Done        | Merged to `develop` (`0f10b08`)                    |
| P7a   | `feature/web-foundation`           | Done        | Merged to `develop` (`aea8b8d`)                    |
| P7b   | `feature/web-data-and-ask`         | Done        | Merged to `develop` (`465f075`)                    |
| P7c   | `feature/web-reports-and-activity` | Done        | Merged to `develop` (`ff29cd2`)                    |
| P8a   | `chore/infra-terraform`            | Done        | Merged to `develop` (`7e6c82e`)                    |
| P8b   | `ci/gitlab-pipeline`               | Done        | Merged to `main` (`1b91648`), deployed as `v1.0.0` |
| P9    | `docs/v1-release`                  | Done        | Merged to `main` (`748c455`), deployed as `v1.0.1` |
| P10   | `docs/license`                     | Done        | MIT license on `docs/license`; ships with `v1.1.0` |
| P11   | `chore/aws-teardown`               | Done        | AWS demo removed; DNS on Cloudflare; no live tag   |
| P12   | `chore/railway-hosting`            | Not started | Prompt fixed; after P11; `v1.1.0`                  |

## P11: AWS teardown

### What shipped

- `v1.0.0` and `v1.0.1`, plus their `sha-` tags, were copied from ECR to the GitLab registry. The script reported matching digests.
- `opsier.com` name servers are `huxley.ns.cloudflare.com` and `ziggy.ns.cloudflare.com`. The Route 53 zone was deleted after that check.
- The demo stack was destroyed: 47 Terraform resources. The state bucket was emptied and deleted. Other projects in the AWS account were kept, including the unconfirmed secret `prod/opsinsight`.
- `infra/demo/ecr.tf` sets `force_delete = true`. New pipelines default `DEPLOY_TARGET` to `off`.
- `docs/aws-restore.md`, ADR-0042, and ADR-0043. The README says the hosted demo is offline until the next host.

### Open items

- After the destroy, `https://api.opsier.com/api/v1/health` timed out and `https://app.opsier.com/` still returned 200. Both names were still proxied by Cloudflare.
- The AWS bill has not been checked. Check it after 24 to 48 hours and at the end of the month.
- The AWS restore path has not been tested. No restore time was measured.
- `prod/opsinsight` was left in place because Terraform does not create it.
- P11 is not committed yet. The phase table in `docs/phases-and-prompts.md` still says Next.

## P10: MIT license

### What shipped

- `LICENSE` with the MIT text and `Copyright (c) 2026 Hassan Abu Naser`.
- README License section links to `LICENSE`.
- `"license": "MIT"` in the root, API, web, and shared `package.json` files. `"private": true` is unchanged.
- ADR-0041. `CHANGELOG.md` has an Unreleased section. `v1.0.0` and `v1.0.1` were published without a license file.

### Open items

- GitLab and GitHub license detection as MIT is checked after the merge.

## Checkpoint 2026-12-30 (after P11)

- P11 removed the AWS demo. DNS for `opsier.com` is on Cloudflare. The hosted demo stays down until P12.
- Next: host on Railway (P12) and release `v1.1.0`. Do not create a Railway account until that phase starts.
- Still open from P9: the seed admin password is recorded as not rotated, and no rollback rehearsal result is recorded.
- Still open from P11: Cloudflare proxy mode, the delayed AWS bill check, and the untested restore.

## P9: v1 release documentation

### What shipped

- README rewritten for a visitor: live demo, shared VIEWER login, local run steps, tests, environment table, deployment summary, and known limitations. Home screenshot at the top.
- `CHANGELOG.md`, `docs/demo-script.md`, and `docs/screenshots/` (Home, Ask table, Ask chart, refusal, report, Activity, v1.0.0 pipeline).
- SRS set to version 1.0 with an acceptance table. Deployment and architecture docs describe the live OIDC subject, Neon `neondb` in `eu-central-1`, and the `v1.0.0` pipeline.
- ADR-0039 and ADR-0040. Package versions set to `1.0.1`. Example Terraform files use placeholders.
- On 2026-12-29 a production Ask of "Predict next month's sales." returned a refusal with no numbers. The stored answer did not keep the refusal label.

### Open items

- The seed admin password was not rotated. The repository is public. Rotate it before treating the demo as shared, and update GitLab `SMOKE_PASSWORD` if that job signs in as the seed admin.
- AWS cost to date: not measured.
- Rollback to `v1.0.0` has not been rehearsed. Record the result on `develop` after the `v1.0.1` tag.
- Production `/api/v1/health` still reports version `0.1.0` until `v1.0.1` is deployed.
- Home still shows "Detail pages arrive in P7c."
- After reload, a refusal whose text does not match the badge heuristic loses "Not answerable from this dataset".

## Checkpoint 2026-12-28 (after P8b)

- `main` is at `1b91648`, tagged `v1.0.0`. The [tag pipeline](https://gitlab.com/hassan.abunaser10/opsinsight/-/pipelines/3255062683) is green including `deploy-api` and `deploy-web`. The API, readiness, web login, and health through the Vercel rewrite all return 200. The GitHub mirror has `main`, `develop`, and `v1.0.0`.
- Hassan reports P8b as tested. Checks without public evidence (CSV larger than 5 MB, token streaming, per-IP throttling) are confirmed one by one in P9.
- Differences between the docs and production, corrected in P9:
  1. GitLab OIDC trust uses `project_id:87315921`, not the project path (`bf36eb2`, `57b8593`), after `package-push` failed with `id_token_burned_project_path`. Not documented yet.
  2. Neon runs in `eu-central-1` with database `neondb`; the docs say `opsinsight`, preferably in the same region as ECS (`ap-south-1`). One readiness call showed Postgres at 120 ms.
  3. The first `v1.0.0` `deploy-api` run failed in the migrate task with Prisma `P1001`; a retry passed. Cause not established.
  4. README, SRS, and architecture still contain pre-release status text.
- Rollback has not been rehearsed: `v1.0.0` is the only tag. `v1.0.1` makes it possible.
- P9 needs from Hassan: Neon region decision, demo access policy, the unconfirmed P8b results, the GitLab subject-claim setting, AWS cost to date, and a signed-in session for screenshots.

## Checkpoint 2026-12-21 (after P8a)

- `develop` carries P0 through P8a (`7e6c82e`). The demo API and worker are deployed by hand at `https://api.opsier.com` (`ap-south-1`, Neon Postgres, ElastiCache Valkey).
- P8b prompt fixed against the merged P8a code. Five P8a gaps that P8b closes:
  1. `.gitlab-ci.yml` `workflow:rules` does not trigger on `v*.*.*` tags.
  2. `scripts/deploy/build-and-push.sh` always builds and pushes `sha-<commit>`, which fails on reruns under ECR `IMMUTABLE` tags.
  3. `infra/demo/ecr.tf` keeps the last 10 tagged (`any`) images, which can expire release `v*` images.
  4. `infra/demo/oidc.tf` `ci_deploy` lacks `ecr:DescribeImages` needed to resolve a tag's digest during deploy/rollback.
  5. `scripts/deploy/register-task-defs.sh` has a stray `echo "$ECR_REPOSITORY_URL"` concatenated on line 9.
- Confirmed P8b choices: production web at `https://app.opsier.com` (Route 53 CNAME in Terraform); ECR image push on `main` and `v*` tags only (MRs and `develop` build and Trivy-scan without pushing).
- Inputs Hassan prepares before starting P8b: GitLab protected tags (`v*`) and CI/CD variables (masked/protected `SMOKE_EMAIL`, `SMOKE_PASSWORD`, `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, plus plain protected outputs from `terraform output`), a Vercel Hobby project linked to GitLab for `apps/web` with custom domain `app.opsier.com`, and an empty GitHub repo + fine-grained token for the push mirror.

## P8b: GitLab CI/CD and Vercel production

### What shipped

- `.gitlab-ci.yml`: `workflow:rules` triggers on `vX.Y.Z` tags; stages `install, quality, test, build, package, deploy`. New jobs:
  - `infra` (Terraform 1.17.3 fmt/init -backend=false/validate + tflint v0.66.0, both roots) and `shellcheck` (v0.11.0), run when `infra/**` / `scripts/**` change, no AWS credentials.
  - `package-scan` (MRs, `develop`; Docker-in-Docker 29.1; `PUSH=0`) and `package-push` (`main`, tags; OIDC push role; Trivy DB cached; checksum-verified Trivy 0.76.2).
  - `deploy-api` (tags, manual, `resource_group: production`, env `production-api`) and `deploy-web` (after deploy-api, env `production` at `https://app.opsier.com`, Vercel CLI 69.8.0 prebuilt deploy + web smoke).
- Scripts: `build-and-push.sh` (`PUSH=0`, idempotent `sha-<12>`, `--load` → Trivy → push, release tag via `batch-get-image`/`put-image` with same-digest check, `OUTPUT_ENV_FILE`); `register-task-defs.sh` (stray echo removed, `OUTPUT_ENV_FILE`); new `lib.sh`, `web-smoke.sh`, `print-ci-variables.sh`, `scripts/ci/aws-oidc.sh` (POSIX; token in a 0600 file, never printed).
- Image security: Trivy policy (fixable HIGH/CRITICAL blocks), same-major `overrides` in `pnpm-workspace.yaml` (lockfile updated), runtime image drops npm/npx/corepack, `.trivyignore` with one dated suppression (`deepmerge-ts` via `@prisma/config`). Local scan of the image exits 0.
- Web: `apps/web/vercel.json` (workspace install from root, shared built first, `main` Git deploys off). `.vercel/` and `.trivycache/` gitignored; `apps/web/.gitignore` keeps `.env.example` trackable.
- Terraform: OIDC push trust is `main` + `v*` tags (develop removed); deploy role gets `ecr:DescribeImages`; ECR lifecycle untagged 7 days → keep 20 `v` → keep 15 `sha-`; `web_domain_name` / `web_cname_target` + Route 53 CNAME; outputs `web_domain_name`, `web_url`; tfvars example `web_origin = "https://app.opsier.com"`; tflint AWS ruleset 0.50.0; bootstrap lock file gained the linux_amd64 `h1:` hash.
- Docs: `deployment.md` (CI variables by name, protected refs, Vercel setup, release flow, rollback, expand/contract migrations, GitHub mirror, production checklist; P8a local-web caveats removed), ADR-0035 to ADR-0038, architecture §7, README badge.

### Manual verification to perform

1. MR touching `infra/`: `infra` job passes; no AWS variables visible to it.
2. MR touching `apps/api/`: `package-scan` builds and scans, pushes nothing (ECR unchanged).
3. Merge to `main`: `package-push` pushes `sha-<12>`; rerunning the job skips the build.
4. Tag `v0.8.0` on that commit: `package-push` adds `v0.8.0` to the same digest; run `deploy-api` (migrate → services → smoke), `deploy-web` follows and passes web smoke.
5. `https://app.opsier.com`: sign-in survives reload; Ask streams; CSV > 5 MB uploads through the rewrite; 11 bad logins → 429 only for your IP.
6. Rollback rehearsal: re-run `deploy-api` of the previous tag (or `v0.8.0` again); services return to that digest.
7. GitHub mirror: **Update now** shows `main` and tags on GitHub.

### Decisions recorded

ADR-0035 (Vercel production from tag via CLI), ADR-0036 (Trivy policy), ADR-0037 (promotion by SHA under immutable tags), ADR-0038 (`app.opsier.com`).

### Open items / gaps

- Not run from the agent: any pipeline, `terraform apply` (oidc, ecr, dns changes), image push, Vercel deploy, GitLab/Vercel/GitHub settings.
- CSV > 5 MB through the Vercel rewrite is unverified; if it fails, decide with Hassan and record an ADR.
- `.trivyignore` `deepmerge-ts` suppression reviews on 2027-03-31; drop overrides when parents ship fixes.
- Vercel token rotation schedule is manual.

## P8a: Infrastructure and first deploy

### What shipped

- App: `TRUST_PROXY_HOPS` (0..5, default 1; ECS sets 2); `prisma` is a runtime dependency; BullMQ enables TLS for `rediss://`; `cookies*.txt` gitignored.
- Image: `apps/api/Dockerfile` + root `.dockerignore`; `injectWorkspacePackages: true`; one image for api / worker / `./node_modules/.bin/prisma migrate deploy`.
- Terraform: `infra/bootstrap` (S3 state bucket) and `infra/demo` (VPC without NAT, ECR, ALB+ACM, Route 53 optional, ElastiCache Valkey, Secrets Manager shell, IAM, GitLab OIDC push/deploy roles, ECS api+worker+migrate, logs, budget).
- Scripts: `scripts/deploy/{build-and-push,register-task-defs,run-migrations,update-services,smoke}.sh`.
- Docs: `docs/deployment.md`, ADR-0034; architecture §7 updated for demo region/DNS notes.

### Manual verification to perform

1. Apply bootstrap, then demo (`ap-south-1`); finish ACM (Route 53 zone for `opsier.com` or manual CNAMEs); put secret values.
2. `build-and-push` → `register-task-defs` → `run-migrations` (two migrations in logs) → laptop `pnpm db:seed` against Neon → `update-services` → `smoke.sh`.
3. Local `pnpm dev:web` with `API_URL=https://api.opsier.com`: sign-in, Ask stream, CSV upload, report to DONE; worker 0 keeps QUEUED; worker 1 completes.
4. Confirm budget alert email subscription.

### Decisions recorded

ADR-0034 (production image + P8a deploy mechanics).

### Open items / gaps

- Docker / Terraform / tflint / shellcheck were not available in the agent environment; Hassan runs local image build verify, `terraform fmt/validate`, and `tflint`.
- Suggested only: `git rm --cached cookies.txt` if still tracked.
- P8b: GitLab CI + Vercel.

## Checkpoint 2026-12-09 (after P7c)

- `develop` carries P0 to P7c; v1 features are complete locally. `main` still lags; no `v*` tag; nothing deployed yet.
- Deployment shape confirmed: ECS Fargate (api, worker, one-off migrate task) behind an HTTPS ALB, Next.js on Vercel, AWS in Terraform, Neon Postgres, ElastiCache Valkey. Recorded in ADR-0033; ADR-0004 accepted; `docs/architecture.md` section 7 rewritten.
- P8a prompt fixed. Gaps found in the code that P8a closes: `prisma` CLI is a devDependency (the image could not run migrations), `trust proxy` is hard-coded to 1 (behind Vercel and the ALB every user would share the Vercel edge IP for login and chat throttling), no Dockerfile or `infra/`, and a header-only `cookies.txt` is tracked at the root.
- To verify in P8b through the Vercel URL: CSV uploads larger than 5 MB pass the external rewrite, and Ask streams without buffering.
- Inputs Hassan provides at P8a start: AWS admin profile, a domain for the API, Neon account, AI key with a provider spending limit, budget alert email.

## Checkpoint 2026-11-18 (after P7a)

- `develop` carries P0 to P7a (GitLab MRs). `main` still lags; no `v*` tag yet. Origin: `https://gitlab.com/hassan.abunaser10/opsinsight.git`.
- Shipped through P7a: NestJS API with auth, datasets/CSV, seven tools, chat SSE + AI tool loop, BullMQ weekly reports + worker, Next.js shell with session restore and shared UI.
- Decisions through ADR-0028. Docs re-baselined: P7b and P7c prompts are fixed; `docs/architecture.md` section 10 is the web feature map.
- Known local quirks unchanged: Postgres on host port 5434 (committed defaults stay 5432); API on 4001 when the EIH container holds 4000.
- Carried-over backlog (v1.1 unless pulled in): Redis-backed login throttle, FR-AUTH-6, un-archive dataset, CSV formula neutralization on export, `ImportRun` left `RUNNING` after a hard kill, integration tests in CI with a seeded database, live `eval:questions` in CI.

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

## P3: Datasets and CSV ingest

### What shipped

- `datasets` module: list, detail (latest import per file type, 10 products, 5 stores, 20 sales lines), create (`IMPORTING`, source `CSV`), rename, archive, hard delete (refuses `SEED`), activate, and the signed-in user's active dataset. Active selection is `User.activeDatasetId` and only a `READY` dataset can be selected.
- `ingest` module: `POST /api/v1/datasets/:id/imports` streams a CSV with `csv-parse`, validates each row, resolves external ids from one in-memory map, and inserts with `createMany` in batches of `IMPORT_BATCH_SIZE` (default 5,000). The first 100 rejected rows are stored. Sales and inventory require products and stores. The dataset becomes `READY` when products, stores, and sales all exist; otherwise it stays `IMPORTING`. A write failure marks the dataset `FAILED` and rolls back that import's fact rows.
- `GET /api/v1/datasets/templates/:fileType` returns the header and two example rows. Column definitions are in `docs/csv-templates.md`.
- Unit tests for row validators, the batch helper, external-id resolution, the rejection cap, and the READY rule.

### Manual verification performed

- `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm --filter @opsinsight/api build` pass. API tests: 56. Shared tests: 7.
- Migration `20261026103633_dataset_active_and_import_error` applied on local Postgres (port 5434).
- Against the API on port 4001 (port 4000 is the EIH container): template downloads returned CSV with 3 lines; products and stores stayed `IMPORTING`; sales flipped the dataset to `READY`; inventory added 2 snapshots; a second sales file with two bad rows and one good row accepted 1 and rejected 2; detail showed date range `2025-06-02` .. `2025-06-03` and those counts. The verification dataset was then deleted.

### Decisions recorded

ADR-0018 (`csv-parse`, the READY rule, active-dataset column, import error column).

### Open items

- There is no un-archive. Archiving clears the active pointer.
- CSV formula neutralization applies to later exports (NFR-SEC-6), not to values stored from an upload.
- A crashed import that is killed mid-transaction can leave the `ImportRun` in `RUNNING` until another import is recorded. The fact rows roll back with the transaction.
- Importing extra rows into the seeded demo dataset is allowed and will change its counts. Delete of that dataset stays refused.

## P4: Analytical tools

### What shipped

- `tools` module with a `ToolRegistry` and seven allowlisted tools: `describeDataset`, `salesSummary`, `topSellers`, `revenueByCategory`, `productTrend`, `decliningProducts`, `lowStock`. Each tool has a Zod args schema, a model-facing description, and an `execute` method. Period presets resolve against the dataset `dateTo` (ADR-0019).
- SQL builders emit `Prisma.sql` tagged templates, always filtered by `datasetId`, with a `LIMIT` and a per-query `statement_timeout`. Results use `{ columns, rows, meta }` with a row cap and `meta.truncated`.
- `ToolsService.execute` validates args, runs the tool, and writes `ToolCallAudit` through a new `audit` module for `INVALID_ARGS`, `OK`, and `ERROR`.
- Debug endpoint `POST /api/v1/tools/:name/execute` (ADMIN, refused in production) runs a tool against the caller's active READY dataset.
- Unit tests for period presets, SQL builders, executor audit outcomes, and truncation. Integration test via `pnpm --filter @opsinsight/api test:integration` with `RUN_TOOL_INTEGRATION=1` runs the five reference questions as tool SQL against the seeded demo dataset (excluded from the default `pnpm test` suite).
- `docs/tools.md` lists each tool, arguments, and an example result shape.

### Manual verification performed

- `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm --filter @opsinsight/api build` pass. API unit tests: 75. Shared tests: 11.
- Seeded integration is `pnpm --filter @opsinsight/api test:integration` with `RUN_TOOL_INTEGRATION=1`. It needs Docker Postgres on the local `DATABASE_URL` port. Docker Desktop was stopped in this session, so that run was not completed here.

### Decisions recorded

ADR-0019 (period presets against `dateTo`, `Prisma.sql` + statement timeout, audit through `AuditService`).

### Open items

- Free-form `runReadOnlySql` stays deferred (ADR-0009).
- Integration tests are skipped in CI unless `RUN_TOOL_INTEGRATION=1` and a seeded database are present.

## P5: Chat and AI

### What shipped

- Shared Redis module (`apps/api/src/redis/`): one ioredis client, `DescribeDatasetCache`, health switched to the shared client.
- Shared chat contracts in `packages/shared/src/chat.ts` (threads, message parts, `ChartSpec`, project-owned SSE events).
- `ai` module: Vercel AI SDK `ai@7` + `@ai-sdk/openai` / `@ai-sdk/openai-compatible`, `AiToolAdapter`, `PromptBuilder`, `BudgetGuard`, `ChartMapper`, `AiService.streamAnswer` / `generateText`, `AuditService.recordLlmCall`.
- `chat` module: thread CRUD (own threads only, 404 otherwise) and `POST /chat/threads/:id/messages` as SSE (`@RawResponse()`). USER then empty ASSISTANT persistence; parts rebuilt from stream events; history is last 20 text-only messages.
- Env: `AI_*` and `CHAT_RATE_LIMIT_PER_MINUTE`. Boots without `AI_API_KEY` in development (503 `AI_NOT_CONFIGURED` on messages); production refuses to boot without the key.
- Eval: `pnpm --filter @opsinsight/api eval:questions` (tsx; not in vitest/CI) with expectations in `src/eval/reference-questions.ts`.
- Unit tests for prompt rules, budget cap, chart mapping, tool adapter (`datasetId` server-side, VALIDATION_ERROR → tool error), SDK mock tool loop, SSE frames, cost estimate, chat persistence/ownership.

### Manual verification to perform

1. Sign in, activate the demo dataset, create a thread, then `curl -N` the SSE message route for a top-sellers question and a forecasting refusal.
2. Lower `AI_DAILY_REQUEST_CAP` to 1 and confirm the second message is 429 `AI_DAILY_CAP_EXCEEDED`.
3. Inspect `ToolCallAudit` and `LlmCallAudit` for one completed message (Prisma Studio or SQL).
4. Optional: set `AI_API_KEY` and run `pnpm --filter @opsinsight/api eval:questions`.

### Decisions recorded

ADR-0020 (AI SDK v7 stop/tool API), ADR-0021 (project-owned SSE), ADR-0022 (LlmCallAudit + ASSISTANT parts), ADR-0023 (ASSISTANT-row-first), ADR-0024 (shared Redis + daily cap keys).

### Open items

- Live provider eval is manual/local; not gated in CI.
- Web Ask UI is P7b (consumes the SSE contract).

## P6: Reports and jobs

### What shipped

- BullMQ `reports` queue via `@nestjs/bullmq` with connection options from `REDIS_URL` (`maxRetriesPerRequest: null`); shared ioredis not reused (ADR-0025).
- Worker entrypoint `apps/api/src/worker.ts` / `WorkerModule`; scripts `dev:worker` and `start:worker`. HTTP app is producer-only.
- `reports` module: POST/GET/download/retry; default weekStart; upsert + `jobId = reportId`; processor KPI tools + Markdown; AI-unavailable fallback still `DONE` (ADR-0026, ADR-0027).
- Readiness includes `reportsQueue` waiting/active/failed counts when Redis is up.
- Shared `packages/shared/src/reports.ts` contracts. Env: `REPORTS_QUEUE_CONCURRENCY`, `REPORTS_JOB_ATTEMPTS`, `REPORTS_NARRATIVE_MAX_TOKENS`.
- Unit tests for weekStart, upsert/dedupe, processor early exit and failure, KPI assembly, Markdown snapshot, narrative prompt rules.

### Manual verification to perform

1. Start Redis, API (`pnpm dev:api`), and worker (`pnpm dev:worker`).
2. Activate demo dataset; `POST /api/v1/reports`; poll `GET /api/v1/reports/:id` until `DONE`; `GET .../download`.
3. Stop the worker; `POST /reports` for another Monday; confirm `QUEUED`; start worker; confirm completion.
4. Point `AI_BASE_URL` at an invalid host (with a key) to force `FAILED`, then `POST /reports/:id/retry` and confirm success (or use AI-unavailable path without a key for KPI-only DONE).

### Decisions recorded

ADR-0025 (BullMQ connection + worker entrypoint), ADR-0026 (jobId idempotency + regenerate), ADR-0027 (AI-unavailable report fallback).

### Open items

- Scheduling/cron and email/PDF remain v1.1 (FR-REPORT-6/7).
- Web Reports UI is P7c. Optional `GET /reports/suggested-week` may be added in P7c for the generate dialog.

## P7a: Web foundation

### What shipped

- API client under `apps/web/src/lib/api/`: envelope parse, typed `ApiError`, in-memory Bearer token, 401 → shared refresh once → retry; same-origin `/api/v1` via rewrite.
- Auth: `/login` (RHF + `loginRequestSchema`), `AuthProvider` (refresh then `/auth/me`), `(app)` layout gate + `AppShell`, ADMIN-only Activity nav.
- Shell: sidebar (collapses below `md`), header dataset switcher (`GET/POST` datasets active/activate), user menu sign-out.
- TanStack Query provider (retry 1, staleTime 30s), `queryKeys`, Sonner toasts.
- Shared components: DataTable, PageHeader, Empty/Error/Loading, Section, StatusBadge, DateRangeText, Money, Quantity; formatters from `NEXT_PUBLIC_LOCALE` / `NEXT_PUBLIC_CURRENCY`.
- Home: active dataset card, Ask CTA, recent threads/reports from existing list endpoints (or empty states). Placeholder routes for Data/Ask/Reports/Activity (no feature UIs yet).
- Vitest: client envelope + 401 refresh-once, formatters, AuthProvider restore.

### Manual verification to perform

1. `pnpm docker:up`, API + seed, `pnpm dev:web` (and API). Sign in with seed admin; reload keeps the session; sign out clears it.
2. Switch active dataset from the header; confirm the name updates.
3. Sign in as a VIEWER (create via API if needed); confirm Activity is hidden in the sidebar.

### Decisions recorded

ADR-0028 (session restore + `(app)` route-group protection).

### Open items

- Reports detail + Activity audit UI + Users admin page: P7c (prompt fixed; includes audit read API).

## P7b: Web data and ask

### What shipped

- Data: list + detail (`/data`, `/data/[id]`), create/rename/archive/delete (ADMIN), activate, CSV upload with ImportSummary, authenticated template download via Bearer (no token in URL).
- Ask: two-pane `/ask` + `/ask/[threadId]`; `sendMessageStream` (fetch + ReadableStream); `sse.ts` + `reduce-stream.ts` matching API part order; MessageBubble with Markdown-lite, ToolResultTable, ToolChart (Recharts), computed_by panel; composer Enter/Shift+Enter/Stop; starters from use-cases; 429/503/409 banners.
- Home links recent threads to `/ask/[id]` and reports to `/reports`.
- Vitest: SSE parser, reduce-stream, column format, chart join, composer, upload summary + query invalidation, template download URL safety, stream pre-HTTP errors.

### Manual verification to perform

1. Sign in as seed admin; open `/data`, open Demo Restaurant Group; confirm samples and row counts.
2. Create a CSV dataset; upload PRODUCTS → STORES → SALES (with two bad rows); confirm ImportSummary and READY.
3. Open `/ask`, new thread; ask top-10 last month by revenue; confirm table, chart, narrative, computed-by. Ask “Predict next month's sales.”; confirm refusal tag. Reload thread; confirm same render.
4. Set `AI_DAILY_REQUEST_CAP=1`, send a second question; confirm 429 toast/banner with resetAt.

### Decisions recorded

ADR-0029 (SSE via fetch + ReadableStream), ADR-0030 (tool-backed tables/charts + Markdown-lite).

### Open items / gaps

- `ChatMessage` does not persist `finishReason`; after reload the refusal tag is inferred from narrative text when no tools ran. Live streams still show the tag from `message_end`.

## P7c: Web reports, activity, users

### What shipped

- API: ADMIN audit read (`GET /audit/tool-calls`, `/llm-calls`, `/usage/daily`, `/filters`) with shared `packages/shared/src/audit.ts`, pagination meta, source derivation, usage zero-fill. `GET /reports/suggested-week`.
- Web Reports: list with 3s polling while QUEUED/RUNNING, generate dialog (Monday + regenerate), detail KPIs + Markdown narrative, download, retry.
- Web Activity (ADMIN): Tool / Model / Usage tabs; URL-bound filters; expandable tool-call details with thread/report links; usage cards + composed chart.
- Web Users (ADMIN): list, create (one-time temp password banner), deactivate, reset password. Nav item ADMIN-only.
- Markdown-lite extended for headings, lists, tables (still no raw HTML).
- Vitest: audit filter URL mapping, reports polling helpers, Markdown renderer, users create password display; API audit-query + suggestedWeek + VIEWER forbidden.

### Manual verification to perform

1. `/reports` → Generate → watch QUEUED/RUNNING → DONE; open detail (KPI cards + narrative); Download Markdown.
2. Stop worker; generate another week; confirm stays QUEUED with network polling every 3s; start worker → DONE.
3. `/activity` → filter tool calls to a P7b thread; follow link back to `/ask/[threadId]`; check Usage for today.
4. As ADMIN create a VIEWER; private window as VIEWER: Activity/Users hidden; typing `/activity` or `/users` yields empty/admin-required UI and API 403 on audit/users calls.

### Decisions recorded

ADR-0031 (audit read API shape), ADR-0032 (client role gating is cosmetic).

### Open items / gaps

- `UserResponse` has no `createdAt`; Users table shows email/role/active only (API would need a field add to show Created).
- No scheduling, email, or PDF (v1.1).
