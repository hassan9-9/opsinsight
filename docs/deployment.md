# OpsInsight deployment (demo)

This document is the runbook for the **demo** environment (ADR-0007, ADR-0033 to ADR-0038).
P8a built the AWS stack and the bash deploy scripts. P8b runs them from GitLab CI: every
`vX.Y.Z` tag can deploy the API and worker to ECS and the web app to Vercel production.

## Picture

```text
Browser
  -> https://app.opsier.com  (Vercel production; Route 53 CNAME -> cname.vercel-dns.com)
  -> /api/*  (Next external rewrite, API_URL=https://api.opsier.com)
  -> ALB HTTPS (ACM) in AWS
  -> ECS Fargate api (public subnet, inbound from ALB only)
  -> Neon Postgres (pooled DATABASE_URL)
  -> ElastiCache Valkey (private subnets, rediss://, noeviction)

ECS Fargate worker (same image, no LB) drains the BullMQ reports queue.
One-off ECS migrate task runs `prisma migrate deploy` with DIRECT_URL.
```

Hassan's confirmed inputs for this environment:

| Input          | Value                                                                 |
| -------------- | --------------------------------------------------------------------- |
| AWS account    | `099579547317`                                                        |
| AWS region     | `ap-south-1` (Terraform variable; ADR default remains `eu-central-1`) |
| Domain         | `opsier.com` (Namecheap registration; DNS hosting on Route 53)        |
| API hostname   | `api.opsier.com`                                                      |
| Web hostname   | `app.opsier.com` (Vercel Hobby project, root directory `apps/web`)    |
| Neon project   | `OPSINSIGHT` (`rapid-surf-95844883`)                                  |
| Budget email   | `hassan.abunaser10@gmail.com`                                         |
| GitLab project | `hassan.abunaser10/opsinsight`                                        |

## Prerequisites

- Terraform **>= 1.10** (S3-native state locking via `use_lockfile`)
- AWS CLI v2 configured for account `099579547317`
- Docker with **buildx** (linux/amd64 builds)
- `jq`
- Git Bash on Windows (deploy scripts are bash)
- Optional: `tflint` with the AWS ruleset, `shellcheck`

## DNS: Namecheap → Route 53

Chosen approach: keep registration at Namecheap; move **DNS hosting** to Route 53.

1. In AWS Route 53, create a **public hosted zone** for `opsier.com`.
2. Copy the four NS records Route 53 assigns.
3. At Namecheap, set custom nameservers to those NS values.
4. Wait for delegation. Put the hosted zone ID into `infra/demo/terraform.tfvars` as `route53_zone_id`.
5. Re-apply so Terraform creates the ACM validation records and the `api.opsier.com` alias to the ALB.

If the zone ID is empty on first apply, Terraform still requests the ACM certificate and **waits** on validation. Add the printed `acm_validation_records` CNAMEs at the current DNS host (or finish the Route 53 cutover) until the certificate becomes `ISSUED`.

## Neon

1. Create database `opsinsight` in the Neon project (prefer the **same AWS region** as Terraform, `ap-south-1` when possible).
2. Copy the **pooled** connection string → Secrets Manager key `DATABASE_URL`.
3. Copy the **direct** connection string → Secrets Manager key `DIRECT_URL`.
4. Both URLs must include `sslmode=require` (or Neon's equivalent SSL query params).
5. Do **not** append `pgbouncer=true`. Prisma 7 uses `@prisma/adapter-pg`; that flag is for Prisma's old query engine path (ADR-0015 / ADR-0034).
6. Confirm a sandbox tool query that sets `statement_timeout` still works through the pooler after the API is up.

Seed always runs from a developer laptop against `DIRECT_URL` (`pnpm db:seed`). `tsx` is not in the production image.

## Terraform order

### 1. Bootstrap (local state, once)

```bash
cd infra/bootstrap
cp terraform.tfvars.example terraform.tfvars
# edit state_bucket_name / region
terraform init
terraform fmt -check -recursive
terraform validate
tflint --init && tflint
terraform apply
```

### 2. Demo root (remote state)

```bash
cd infra/demo
cp backend.hcl.example backend.hcl
cp terraform.tfvars.example terraform.tfvars
# edit route53_zone_id when ready; keep desired counts at 0 until an image exists
terraform init -backend-config=backend.hcl
terraform fmt -check -recursive
terraform validate
tflint --init && tflint
terraform apply
```

Validation commands (both roots):

```bash
terraform fmt -check -recursive
terraform validate
tflint --init && tflint
```

### 3. Put secret values (never in Terraform)

Create an uncommitted file `secrets.demo.json` at the repo root (gitignored):

```json
{
  "DATABASE_URL": "postgresql://...pooled.../opsinsight?sslmode=require",
  "DIRECT_URL": "postgresql://...direct.../opsinsight?sslmode=require",
  "JWT_SECRET": "<at-least-32-chars>",
  "AI_API_KEY": "<provider-key>"
}
```

```bash
aws secretsmanager put-secret-value \
  --region ap-south-1 \
  --secret-id opsinsight/demo/app \
  --secret-string file://secrets.demo.json
```

Generate a JWT secret locally if needed:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

## First deploy runbook

Export outputs (adjust names from `terraform output`):

```bash
export AWS_REGION=ap-south-1
export ECR_REPOSITORY_URL="$(terraform -chdir=infra/demo output -raw ecr_repository_url)"
export CLUSTER_NAME="$(terraform -chdir=infra/demo output -raw cluster_name)"
export API_SERVICE_NAME="$(terraform -chdir=infra/demo output -raw api_service_name)"
export WORKER_SERVICE_NAME="$(terraform -chdir=infra/demo output -raw worker_service_name)"
export API_TASK_FAMILY="$(terraform -chdir=infra/demo output -raw api_task_family)"
export WORKER_TASK_FAMILY="$(terraform -chdir=infra/demo output -raw worker_task_family)"
export MIGRATE_TASK_FAMILY="$(terraform -chdir=infra/demo output -raw migrate_task_family)"
export SUBNET_ID="$(terraform -chdir=infra/demo output -json public_subnet_ids | jq -r '.[0]')"
export SECURITY_GROUP_ID="$(terraform -chdir=infra/demo output -raw api_security_group_id)"
export API_URL="$(terraform -chdir=infra/demo output -raw api_url)"
```

1. **Build and push** (Git Bash):

```bash
./scripts/deploy/build-and-push.sh
# note IMAGE_DIGEST from the script output
export IMAGE_DIGEST=sha256:...
```

2. **Register task definitions** pinned to the digest:

```bash
./scripts/deploy/register-task-defs.sh
# export API_TASK_DEFINITION / WORKER_TASK_DEFINITION / MIGRATE_TASK_DEFINITION from the printed ARNs
```

3. **Migrate**:

```bash
./scripts/deploy/run-migrations.sh
```

Expect exit 0 and CloudWatch `/opsinsight/demo/migrate` to list the two Prisma migrations.

4. **Seed from the laptop** (direct URL only):

```bash
# apps/api/.env with DIRECT_URL (and DATABASE_URL) pointing at Neon
pnpm db:seed
```

5. **Update services** (scales desired count to 1 by default):

```bash
./scripts/deploy/update-services.sh
```

6. **Smoke**:

```bash
export SMOKE_EMAIL='...'
export SMOKE_PASSWORD='...'
./scripts/deploy/smoke.sh
```

Confirm the ACM certificate is issued, the ALB target is healthy, `https://api.opsier.com/api/v1/health/ready` reports postgres and redis up, and the worker log shows `reports worker started`.

Confirm the AWS Budgets email subscription for `hassan.abunaser10@gmail.com`.

The manual runbook above stays valid for the first deploy and for break-glass use. From P8b on,
releases go through the tag pipeline below. With `OUTPUT_ENV_FILE=out.env` the scripts also write
their results (`IMAGE_DIGEST`, `*_TASK_DEFINITION`) as `KEY=value` lines you can `source`.

## CI/CD (GitLab, P8b)

CI runs on GitLab (`hassan.abunaser10/opsinsight`). GitHub is a read-only push mirror.

| Pipeline                 | What runs                                                                                                   |
| ------------------------ | ----------------------------------------------------------------------------------------------------------- |
| Merge request            | install, format, lint, typecheck, test, build; `infra` / `shellcheck` / `package-scan` when paths change    |
| Push to `develop`        | Same as a merge request                                                                                     |
| Push to `main`           | Node gates, then `package-push`: build, Trivy scan, push `sha-<12>` to ECR                                  |
| Tag `vX.Y.Z` (protected) | Node gates, `package-push` adds the `vX.Y.Z` tag to the same digest, manual `deploy-api`, then `deploy-web` |

- `infra` (quality, no AWS credentials): Terraform 1.17.3 `fmt -check -recursive`, `init -backend=false`, `validate` in both roots, then tflint v0.66.0 with the AWS ruleset.
- `shellcheck` (quality): `shellcheck -x` on every `scripts/**/*.sh`.
- `package-scan` (MRs and `develop`, when the API image inputs change): `PUSH=0 build-and-push.sh` in Docker-in-Docker. No AWS role.
- `package-push` (`main`, tags): assumes `opsinsight-ci-push` through GitLab OIDC. Reruns are idempotent: an existing `sha-` tag is not rebuilt; a release tag is added with `batch-get-image` + `put-image` and refused if it already points at another digest.
- `deploy-api` (tags, **manual**, `resource_group: production`, environment `production-api`): assumes `opsinsight-ci-deploy`, resolves the digest of `$CI_COMMIT_TAG` with `ecr describe-images`, registers task definitions, runs migrations, updates api and worker, runs `smoke.sh`.
- `deploy-web` (tags, after `deploy-api`, environment `production`): `vercel pull` / `vercel build --prod` / `vercel deploy --prebuilt --prod` with the pinned CLI, then `web-smoke.sh` (`/login` and `/api/v1/health` return 200 through the Vercel rewrite).

### Trivy policy (ADR-0036)

The image fails the pipeline on fixable `HIGH` or `CRITICAL` vulnerabilities
(`--severity HIGH,CRITICAL --ignore-unfixed --exit-code 1`). Fix by upgrading the direct
dependency, then by a same-major `pnpm.overrides` entry in `pnpm-workspace.yaml`. Only when
neither is possible, add the CVE to `.trivyignore` with the package, the reason, and a review date.
Run the same check locally:

```bash
PUSH=0 ./scripts/deploy/build-and-push.sh   # needs Docker buildx and trivy 0.76.x
```

### GitLab CI/CD variables (names only)

Set under **Settings > CI/CD > Variables**. Mark all of them **Protected** so they exist only on
`main` and protected tags. Mark the secrets **Masked** (and hidden where available).
`print-ci-variables.sh` prints the plain values from Terraform outputs.

| Variable              | Kind   | Used by                   | Source                                          |
| --------------------- | ------ | ------------------------- | ----------------------------------------------- |
| `AWS_REGION`          | Plain  | package-push, deploy-api  | `ap-south-1`                                    |
| `ECR_REPOSITORY_URL`  | Plain  | package-push, deploy-api  | `terraform output ecr_repository_url`           |
| `CI_PUSH_ROLE_ARN`    | Plain  | package-push              | `terraform output ci_push_role_arn`             |
| `CI_DEPLOY_ROLE_ARN`  | Plain  | deploy-api                | `terraform output ci_deploy_role_arn`           |
| `CLUSTER_NAME`        | Plain  | deploy-api                | `terraform output cluster_name`                 |
| `API_SERVICE_NAME`    | Plain  | deploy-api                | `terraform output api_service_name`             |
| `WORKER_SERVICE_NAME` | Plain  | deploy-api                | `terraform output worker_service_name`          |
| `API_TASK_FAMILY`     | Plain  | deploy-api                | `terraform output api_task_family`              |
| `WORKER_TASK_FAMILY`  | Plain  | deploy-api                | `terraform output worker_task_family`           |
| `MIGRATE_TASK_FAMILY` | Plain  | deploy-api                | `terraform output migrate_task_family`          |
| `SUBNET_ID`           | Plain  | deploy-api (migrate task) | first of `terraform output public_subnet_ids`   |
| `SECURITY_GROUP_ID`   | Plain  | deploy-api (migrate task) | `terraform output api_security_group_id`        |
| `API_URL`             | Plain  | deploy-api, build         | `https://api.opsier.com`                        |
| `WEB_URL`             | Plain  | deploy-web                | `https://app.opsier.com`                        |
| `SMOKE_EMAIL`         | Secret | deploy-api                | Demo smoke user                                 |
| `SMOKE_PASSWORD`      | Secret | deploy-api                | Demo smoke user                                 |
| `VERCEL_TOKEN`        | Secret | deploy-web                | Vercel account token scoped to the team, expiry |
| `VERCEL_ORG_ID`       | Secret | deploy-web                | `apps/web/.vercel/project.json` (`orgId`)       |
| `VERCEL_PROJECT_ID`   | Secret | deploy-web                | `apps/web/.vercel/project.json` (`projectId`)   |

`API_URL` in `.gitlab-ci.yml` is a placeholder for merge request builds. The protected project
variable overrides it on `main` and tags, so it must exist there.

```bash
./scripts/deploy/print-ci-variables.sh            # reads infra/demo outputs, prints no secrets
```

### Protected refs

- **Settings > Repository > Protected tags**: protect `v*`, allowed to create: Maintainers.
- **Settings > Repository > Protected branches**: `main` and `develop`, push: no one (merge via MR).
- The OIDC trust in `infra/demo/oidc.tf` accepts only `ref_type:branch:ref:main` (push role) and
  `ref_type:tag:ref:v*` (push and deploy roles). `develop` gets no AWS role (ADR-0037).

## Vercel (web)

Project: Vercel Hobby, linked to the GitLab repository, **root directory `apps/web`**, framework
Next.js. `apps/web/vercel.json` installs the whole workspace from the repository root and builds
`@opsinsight/shared` before `@opsinsight/web`. Git deployments for `main` are disabled there, so
production comes only from the tag pipeline; merge requests still get preview deployments (ADR-0035).

Project environment variables (**Settings > Environment Variables**):

| Name                           | Production               | Preview                  | Notes                                      |
| ------------------------------ | ------------------------ | ------------------------ | ------------------------------------------ |
| `API_URL`                      | `https://api.opsier.com` | `https://api.opsier.com` | Read at build time by the `/api/*` rewrite |
| `NEXT_PUBLIC_LOCALE`           | e.g. `en-US`             | same                     | Formatting only                            |
| `NEXT_PUBLIC_CURRENCY`         | e.g. `USD`               | same                     | Formatting only                            |
| `ENABLE_EXPERIMENTAL_COREPACK` | `1`                      | `1`                      | Use `packageManager` (`pnpm@11.15.1`)      |

Previews call the demo API. CORS is not involved (same-origin rewrite), and the refresh cookie is
first-party on the Vercel host.

Domain: add `app.opsier.com` under **Settings > Domains**. Terraform creates the Route 53 CNAME
`app.opsier.com -> cname.vercel-dns.com` (`web_domain_name`, `web_cname_target`). If Vercel shows
a different target for the project, set `web_cname_target` in `terraform.tfvars` and re-apply.

## Release flow (tag)

1. Merge `develop` into `main` through an MR. The `main` pipeline pushes `sha-<12>` to ECR.
2. Tag the same commit and push the tag:

   ```bash
   git checkout main && git pull
   git tag -a v0.8.0 -m "v0.8.0"
   git push origin v0.8.0
   ```

3. The tag pipeline re-runs the gates; `package-push` finds `sha-<12>` and only adds `v0.8.0`.
4. Start **deploy-api** (manual). It migrates, rolls api and worker, and smoke-tests the API.
5. **deploy-web** runs automatically after it and smoke-tests `https://app.opsier.com`.

## Rollback

Re-run the older tag's jobs: open the pipeline of tag `vX.Y.(Z-1)`, run **deploy-api**, then let
**deploy-web** follow. The digest is resolved from ECR by tag, so old job artifacts are not needed.
ECR keeps the last 20 `v` images (lifecycle rule 2).

Rollback does not reverse database migrations. That is why migrations follow expand/contract:

- A release may only **add** (new tables, nullable columns, new indexes, backfills).
- Destructive changes (drop or rename a column, add `NOT NULL` without default) ship in a **later**
  release, after no deployed version reads the old shape.
- So the previous image always runs against the current schema, and rollback is a redeploy.

## GitHub push mirror

GitLab is primary; an empty GitHub repository (`<github-user>/opsinsight`) is a read-only mirror.

1. On GitHub create a **fine-grained token** limited to that one repository with
   **Contents: Read and write** and an expiry.
2. On GitLab: **Settings > Repository > Mirroring repositories**: URL
   `https://github.com/<github-user>/opsinsight.git`, direction **Push**, authentication
   method **Username and Password**, username = GitHub username, password = the token.
   Enable **Mirror only protected branches** (and tags).
3. Click **Update now**; confirm `main` and the tags appear on GitHub. Do not push to GitHub
   directly; rotate the token before it expires.

## CORS and proxy hops

Demo Terraform sets `CORS_ORIGIN` from `web_origin` (`https://app.opsier.com` in tfvars). Browser
calls are same-origin through the rewrite, so CORS only matters for direct calls to the API domain.
ECS sets `TRUST_PROXY_HOPS=2` (Vercel edge, then ALB) so throttling sees the client IP.

## Production verification checklist (P8b)

Run on `https://app.opsier.com` after the first tagged deploy:

1. Sign in, reload the page: still signed in (refresh cookie survives through the rewrite).
2. Ask a question: the answer streams token by token (no buffering until the end).
3. Upload a CSV larger than 5 MB (sales). If the rewrite rejects it (413 or a body limit), stop:
   decide with Hassan (direct upload to the API domain with CORS, or a smaller limit) and record
   an ADR before changing anything.
4. Throttling sees the client: 11 failed logins within a minute from your machine return 429,
   while another network can still log in. CloudWatch API logs show your public IP as the client.
5. Generate a weekly report and watch it reach `DONE`.

## Image notes

- Dockerfile: `apps/api/Dockerfile`, context = repository root, platform `linux/amd64`.
- One image, three commands:
  - api: `node dist/main.js`
  - worker: `node dist/worker.js`
  - migrate: `./node_modules/.bin/prisma migrate deploy`
- `pnpm deploy --prod` uses `injectWorkspacePackages: true` (ADR-0034).
- `prisma` is a runtime dependency so migrate works in the image; `tsx` stays dev-only.
- Local verify (when Docker is available): build, run against Compose Postgres/Redis, hit `/api/v1/health/ready`, run worker and migrate commands, confirm bcrypt loads (glibc bookworm image), record image size.

## Monthly cost (approx while running)

| Item                          | Rough USD / month |
| ----------------------------- | ----------------: |
| ALB                           |                20 |
| API Fargate 0.5 vCPU / 1 GB   |                18 |
| Worker 0.25 vCPU / 0.5 GB     |                 9 |
| ElastiCache `cache.t4g.micro` |                13 |
| Public IPv4 addresses         |                15 |
| Secrets Manager, ECR, logs    |                ~5 |
| **Total**                     |           **~80** |

Neon free tier and (later) Vercel Hobby are $0. Tear down drops AWS spend near zero.

## Scale-down and teardown

Scale to zero without destroying:

```bash
aws ecs update-service --region ap-south-1 --cluster opsinsight-demo \
  --service opsinsight-demo-api --desired-count 0
aws ecs update-service --region ap-south-1 --cluster opsinsight-demo \
  --service opsinsight-demo-worker --desired-count 0
```

Full AWS teardown (Neon and the state bucket survive):

```bash
cd infra/demo
terraform destroy
```

Do **not** destroy `infra/bootstrap` unless you intend to retire remote state.

## Rotating secrets

1. Edit `secrets.demo.json` with the new `JWT_SECRET` and/or `AI_API_KEY`.
2. `aws secretsmanager put-secret-value --secret-id opsinsight/demo/app --secret-string file://secrets.demo.json`
3. Force new deployments so tasks pick up the new values:

```bash
aws ecs update-service --region ap-south-1 --cluster opsinsight-demo \
  --service opsinsight-demo-api --force-new-deployment
aws ecs update-service --region ap-south-1 --cluster opsinsight-demo \
  --service opsinsight-demo-worker --force-new-deployment
```

Rotating `JWT_SECRET` invalidates existing access tokens; users sign in again. Refresh tokens remain valid until expiry unless you also clear `RefreshToken` rows.
