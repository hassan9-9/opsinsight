# OpsInsight deployment (demo)

This document is the runbook for the **demo** environment (ADR-0007, ADR-0033 to ADR-0043).
P8a built the AWS stack and the bash deploy scripts. P8b ran them from GitLab CI.

**Current status (2026-12-30):** AWS is no longer the live host (ADR-0042). The demo stack,
the Route 53 zone, and the Terraform state bucket were removed. DNS for `opsier.com` is on
Cloudflare (ADR-0043). Neon and Vercel remain. The hosted demo stays down until the next
host. New pipelines leave `DEPLOY_TARGET` off. To put the AWS stack back, use
[`aws-restore.md`](aws-restore.md). The steps below describe the retired AWS deployment.

The first release, `v1.0.0`, was deployed on 2026-12-28 by
[pipeline 3255062683](https://gitlab.com/hassan.abunaser10/opsinsight/-/pipelines/3255062683).

## Picture

```text
Browser
  -> https://app.opsier.com  (Vercel production; DNS is on Cloudflare)
  -> /api/*  (Next external rewrite, API_URL=https://api.opsier.com)
  -> ALB HTTPS (ACM) in AWS ap-south-1
  -> ECS Fargate api (public subnet, inbound from ALB only)
  -> Neon Postgres in eu-central-1, database neondb (pooled DATABASE_URL)
  -> ElastiCache Valkey (private subnets, rediss://, noeviction)

ECS Fargate worker (same image, no LB) drains the BullMQ reports queue.
One-off ECS migrate task runs `prisma migrate deploy` with DIRECT_URL.
```

Environment inputs and where each one is configured:

| Input          | Value                                                              | Configured in                                            |
| -------------- | ------------------------------------------------------------------ | -------------------------------------------------------- |
| AWS account    | `<aws-account-id>`                                                 | AWS CLI profile used for Terraform                       |
| AWS region     | `ap-south-1` (ADR-0033 default remains `eu-central-1`)             | `region` in `terraform.tfvars` and `backend.hcl`         |
| Domain         | `opsier.com` (Namecheap registration; DNS hosting on Cloudflare)   | Cloudflare DNS; `route53_zone_id` stays empty on restore |
| API hostname   | `api.opsier.com`                                                   | `api_domain_name` in `terraform.tfvars`                  |
| Web hostname   | `app.opsier.com` (Vercel Hobby project, root directory `apps/web`) | `web_domain_name`, `web_origin`, `web_cname_target`      |
| Neon project   | `<neon-project-id>` (`eu-central-1`, database `neondb`)            | `DATABASE_URL` and `DIRECT_URL` in Secrets Manager       |
| Budget email   | `<budget-email>`                                                   | `budget_email` in `terraform.tfvars`                     |
| GitLab project | `hassan.abunaser10/opsinsight` (ID `87315921`)                     | `gitlab_project_id` in `terraform.tfvars`                |

The real AWS account ID, Neon project ID, and budget email are replaced by placeholders here and
in the example files. They remain in git history, and the AWS account ID and Neon host appear in
public GitLab job logs. None of them is a credential.

## Prerequisites

- Terraform **>= 1.10** (S3-native state locking via `use_lockfile`)
- AWS CLI v2 configured for account `<aws-account-id>`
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

The deployed database is `neondb` in a Neon project in `eu-central-1`, while ECS runs in
`ap-south-1`. Readiness samples on 2026-12-28 showed about 118 ms for a Postgres `SELECT 1`
(1,431 ms on the first call after idle) against 1 ms for Redis. This is accepted for v1
(ADR-0040). A new environment should create Neon in the same region as ECS.

1. Use database `neondb` in the Neon project, or create your own database and use its name in both URLs below.
2. Copy the **pooled** connection string → Secrets Manager key `DATABASE_URL`.
3. Copy the **direct** connection string → Secrets Manager key `DIRECT_URL`.
4. Both URLs must include `sslmode=require` (or Neon's equivalent SSL query params).
5. Do **not** append `pgbouncer=true`. Prisma 7 uses `@prisma/adapter-pg`; that flag is for Prisma's old query engine path (ADR-0015 / ADR-0034).
6. Confirm a sandbox tool query that sets `statement_timeout` still works through the pooler after the API is up.

Seed always runs from a developer laptop against `DIRECT_URL` (`pnpm db:seed`). `tsx` is not in the production image.
The seed sets the admin password to `SEED_ADMIN_PASSWORD` on every run, so use a unique value for
production and keep it out of the repository.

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
# edit route53_zone_id and budget_email; keep desired counts at 0 until an image exists
terraform init -backend-config=backend.hcl
terraform fmt -check -recursive
terraform validate
tflint --init && tflint
terraform apply
```

Run Terraform from inside `infra/bootstrap` or `infra/demo`, or use `terraform -chdir=infra/demo`.
The repository root has no Terraform configuration.

#### `terraform.tfvars` mapping

`infra/demo/terraform.tfvars` (gitignored) holds the values for this environment.
`infra/demo/variables.tf` only declares them and their defaults. Copy
`infra/demo/terraform.tfvars.example` to start.

| tfvars key                                    | Effect in AWS                                                               |
| --------------------------------------------- | --------------------------------------------------------------------------- |
| `region`                                      | Region of every demo resource                                               |
| `api_domain_name`                             | ACM certificate and Route 53 alias for the ALB                              |
| `route53_zone_id`                             | Enables the ACM validation, API alias, and web CNAME records                |
| `web_origin`                                  | `CORS_ORIGIN` on the api and worker tasks                                   |
| `web_domain_name`, `web_cname_target`         | Route 53 CNAME for the Vercel domain                                        |
| `image_tag`                                   | Image on the task definition revision Terraform creates                     |
| `api_desired_count`, `worker_desired_count`   | ECS service desired counts, re-applied on every `terraform apply`           |
| `gitlab_project_id`                           | Project ID in the OIDC trust of both CI roles                               |
| `budget_limit_usd`, `budget_email`            | AWS Budgets monthly limit and alert recipient                               |
| `ai_model`, `ai_daily_request_cap`            | `AI_MODEL` and `AI_DAILY_REQUEST_CAP` on the api and worker tasks           |
| `api_cpu`, `api_memory`, `worker_*` sizing    | Fargate task size (defaults in `variables.tf`)                              |
| Other `ai_*` and `chat_rate_limit_per_minute` | Matching `AI_*` and `CHAT_RATE_LIMIT_PER_MINUTE` task environment variables |

A change to a task environment variable creates a new task definition revision, but the running
services keep their current revision (`ignore_changes = [task_definition]`). The next `deploy-api`
copies the newest revision, so re-run it to pick up the change. After the first deploy, set both
desired counts to `1` in `terraform.tfvars`, or a later apply scales the services to `0`.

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
  "DATABASE_URL": "postgresql://...pooled.../neondb?sslmode=require",
  "DIRECT_URL": "postgresql://...direct.../neondb?sslmode=require",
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

Confirm the ACM certificate is issued, the ALB target is healthy, `https://api.opsier.com/api/v1/health/ready` reports postgres and redis up, and the worker log shows `OpsInsight reports worker <version> started`.

Confirm the AWS Budgets email subscription for `<budget-email>`.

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
dependency, then by a same-major `overrides` entry in `pnpm-workspace.yaml`. Only when
neither is possible, add the CVE to `.trivyignore` with the package, the reason, and a review date.
Run the same check locally:

```bash
PUSH=0 ./scripts/deploy/build-and-push.sh   # needs Docker buildx and trivy 0.76.x
```

### GitLab CI/CD variables (names only)

Set under **Settings > CI/CD > Variables**. Mark all of them **Protected** so they exist only on
protected refs. `main`, `develop`, and `v*` tags are protected, so `develop` pipelines also receive
these variables. Mark the secrets **Masked** (and hidden where available).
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
variable overrides it on protected refs, so it must exist there.

```bash
./scripts/deploy/print-ci-variables.sh            # reads infra/demo outputs, prints no secrets
```

### Protected refs

- **Settings > Repository > Protected tags**: protect `v*`, allowed to create: Maintainers.
- **Settings > Repository > Protected branches**: `main` and `develop`, push: no one (merge via MR).
- The OIDC trust in `infra/demo/oidc.tf` accepts only `ref_type:branch:ref:main` (push role) and
  `ref_type:tag:ref:v*` (push and deploy roles). `develop` gets no AWS role (ADR-0037).

### GitLab OIDC (ADR-0039)

`package-push` and `deploy-api` request an ID token named `GITLAB_OIDC_TOKEN` with audience
`https://gitlab.com`. `scripts/ci/aws-oidc.sh` hands it to the AWS CLI, which assumes the role
named in `CI_PUSH_ROLE_ARN` or `CI_DEPLOY_ROLE_ARN`.

AWS trusts these `sub` values, built from `gitlab_project_id` in `terraform.tfvars`:

```text
project_id:87315921:ref_type:branch:ref:main   (opsinsight-ci-push)
project_id:87315921:ref_type:tag:ref:v*        (opsinsight-ci-push and opsinsight-ci-deploy)
```

GitLab's default subject starts with `project_path:`. The project must be switched to
`project_id` through the Projects API. This setting is not stored in the repository, so repeat it
for any new or rebuilt GitLab project.

Create a personal access token with the `api` scope, then run in Git Bash. Do not commit the
token, and revoke it afterwards.

```bash
read -rs GITLAB_TOKEN   # paste the token; it is not echoed

curl -sS --request PUT \
  --header "PRIVATE-TOKEN: ${GITLAB_TOKEN}" \
  --header "Content-Type: application/json" \
  --data '{"ci_id_token_sub_claim_components":["project_id","ref_type","ref"]}' \
  https://gitlab.com/api/v4/projects/87315921 | jq .ci_id_token_sub_claim_components
```

Check the current value:

```bash
curl -sS --header "PRIVATE-TOKEN: ${GITLAB_TOKEN}" \
  https://gitlab.com/api/v4/projects/87315921 | jq .ci_id_token_sub_claim_components
unset GITLAB_TOKEN
```

Expected: `["project_id", "ref_type", "ref"]`. An anonymous request does not return this field.
A working setup shows `aws-oidc: assumed arn:aws:sts::<aws-account-id>:assumed-role/...` in the
`package-push` and `deploy-api` logs.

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

Do not mark these as sensitive. `deploy-web` builds in GitLab from the values returned by
`vercel pull`, and Vercel does not return sensitive values. The `v1.0.0`
[`deploy-web` log](https://gitlab.com/hassan.abunaser10/opsinsight/-/jobs/19354129237) warns that
one sensitive value could not be pulled; which variable it was is not verified.

Previews call the demo API. CORS is not involved (same-origin rewrite), and the refresh cookie is
first-party on the Vercel host.

Domain: add `app.opsier.com` under **Settings > Domains**. Terraform creates the Route 53 CNAME
from `web_domain_name` to `web_cname_target`. The default `cname.vercel-dns.com` is Vercel's
generic target. This project was given a project-specific target (`*.vercel-dns-017.com`), which
is set in the local `terraform.tfvars`. Check it with `nslookup -type=CNAME app.opsier.com`.

## Release flow (tag)

1. Merge `develop` into `main` through an MR. The `main` pipeline pushes `sha-<12>` to ECR.
2. Tag the same commit and push the tag:

   ```bash
   git checkout main && git pull
   git tag -a v1.0.1 -m "v1.0.1"
   git push origin v1.0.1
   ```

3. The tag pipeline re-runs the gates; `package-push` finds `sha-<12>` and only adds `v1.0.1`.
4. Start **deploy-api** (manual). It migrates, rolls api and worker, and smoke-tests the API.
5. **deploy-web** runs automatically after it and smoke-tests `https://app.opsier.com`.
6. Create a GitLab release for the tag from [`CHANGELOG.md`](../CHANGELOG.md).

Never move or delete a released tag. ECR tags are immutable, so the same version cannot point at
a different image.

## Rollback

Re-run the older tag's jobs. Open the pipeline of the older tag (for example `v1.0.0`), retry
**deploy-api**, wait for it to pass, then retry **deploy-web**. Retrying `deploy-api` does not
re-run a `deploy-web` job that already finished, so retry that one yourself. The digest is
resolved from ECR by tag, so old job artifacts are not needed. ECR keeps the last 20 `v` images
(lifecycle rule 2).

If GitLab refuses to retry an older deployment job, check the project's
[deployment safety settings](https://docs.gitlab.com/ci/environments/deployment_safety/)
(**Allow job retries for rollback deployments**), or use **Rollback environment** under
**Operate > Environments**.

Confirm what is live after each step:

- API: `curl -s https://api.opsier.com/api/v1/health`. `data.version` is the `apps/api/package.json`
  version of that release (`0.1.0` for `v1.0.0`, `1.0.1` for `v1.0.1`).
- Web: open the Vercel project's production deployment and compare its URL with the
  `Production` URL printed by the `deploy-web` job you ran.

Rollback rehearsal result: not verified. It is rehearsed after `v1.0.1` is deployed and recorded
here in a follow-up on `develop`.

Rollback does not reverse database migrations. That is why migrations follow expand/contract:

- A release may only **add** (new tables, nullable columns, new indexes, backfills).
- Destructive changes (drop or rename a column, add `NOT NULL` without default) ship in a **later**
  release, after no deployed version reads the old shape.
- So the previous image always runs against the current schema, and rollback is a redeploy.

## GitHub push mirror

GitLab is primary; [`hassan9-9/opsinsight`](https://github.com/hassan9-9/opsinsight) on GitHub is a
read-only mirror. To set it up again, start from an empty GitHub repository:

1. On GitHub create a **fine-grained token** limited to that one repository with
   **Contents: Read and write** and an expiry.
2. On GitLab: **Settings > Repository > Mirroring repositories**: URL
   `https://github.com/hassan9-9/opsinsight.git`, direction **Push**, authentication
   method **Username and Password**, username = GitHub username, password = the token.
   Enable **Mirror only protected branches** (and tags).
3. Click **Update now**; confirm `main` and the tags appear on GitHub. Do not push to GitHub
   directly; rotate the token before it expires.

## CORS and proxy hops

Demo Terraform sets `CORS_ORIGIN` from `web_origin` (`https://app.opsier.com` in tfvars). Browser
calls are same-origin through the rewrite, so CORS only matters for direct calls to the API domain.
ECS sets `TRUST_PROXY_HOPS=2` (Vercel edge, then ALB) so throttling sees the client IP.

## Production verification checklist

Run on `https://app.opsier.com` after a tagged deploy. All five checks passed on `v1.0.0`
(confirmed by Hassan, 2026-12-28).

1. Sign in, reload the page: still signed in (refresh cookie survives through the rewrite).
2. Ask a question: the answer streams token by token (no buffering until the end).
3. Upload a CSV larger than 5 MB (sales). If the rewrite rejects it (413 or a body limit), stop
   and record an ADR before changing the upload path.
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

Neon free tier and Vercel Hobby are $0. Tear down drops AWS spend near zero. The AWS Budgets
alert is set by `budget_limit_usd` (default 100 USD).

AWS cost to date from Cost Explorer: not measured.

## Scale-down and teardown

Scale to zero without destroying:

```bash
aws ecs update-service --region ap-south-1 --cluster opsinsight-demo \
  --service opsinsight-demo-api --desired-count 0
aws ecs update-service --region ap-south-1 --cluster opsinsight-demo \
  --service opsinsight-demo-worker --desired-count 0
```

The ALB, ElastiCache, and public IPv4 addresses keep billing while the services are at zero.
Scale back up with `--desired-count 1` on both services.

The 2026-12-30 teardown already destroyed `infra/demo`, the Route 53 zone, and the state
bucket. Neon, Vercel, and the other projects in the AWS account were kept. The order, the
inventory, and the later bill check are in [`aws-restore.md`](aws-restore.md).

A future teardown of a restored stack follows that same document. Do not delete resources
that belong to another project. Do not close the AWS account as part of an OpsInsight
teardown.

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

## Secret scan

Scan the full git history with gitleaks. `--redact` keeps any match out of the output.

```bash
docker run --rm -v "$PWD:/repo" zricethezav/gitleaks:v8.30.1 \
  git /repo --redact --log-opts="--all" -v
```

Result on 2026-12-28: 18 non-merge commits scanned, one finding. It is a false positive: the
`generic-api-key` rule matched the variable name `route53_zone_id` in `docs/phases-and-prompts.md`
(commit `1934b29`). No real secret was found. The `cookies.txt` file in history contains only the
curl header comments.

## Troubleshooting

### OIDC subject mismatch

- `id_token_burned_project_path` or "ID token issuance is disabled in CI": GitLab still uses a
  `project_path` subject. Set `ci_id_token_sub_claim_components` as described under
  [GitLab OIDC](#gitlab-oidc-adr-0039).
- `AccessDenied` from `sts:AssumeRoleWithWebIdentity`: the token subject does not match the trust
  policy. Check that `ci_id_token_sub_claim_components` is `["project_id", "ref_type", "ref"]`,
  that `gitlab_project_id` matches the GitLab project ID, and that `terraform apply` ran after the
  last `oidc.tf` change. The deploy role only accepts `v*` tags.

### Migrate task fails with Prisma P1001

Seen once: the first `v1.0.0` `deploy-api` run
([job 19354129236](https://gitlab.com/hassan.abunaser10/opsinsight/-/jobs/19354129236)) failed with
`P1001: Can't reach database server`. A retry about ten minutes later
([job 19354356295](https://gitlab.com/hassan.abunaser10/opsinsight/-/jobs/19354356295)) passed with
no pending migrations. The cause is unknown.

If it happens again, check:

1. [Neon status](https://neonstatus.com) and the project's compute state in the Neon console.
2. `DIRECT_URL` in Secrets Manager: the direct host (no `-pooler`), the right database, and
   `sslmode=require`. Neon IP allow lists would also block ECS tasks, whose public IPs change.
3. Task egress: `SUBNET_ID` must be a public subnet and `SECURITY_GROUP_ID` the API security group,
   which allows outbound traffic. The task needs its public IP because there is no NAT.

Then retry `deploy-api`. The services are not updated when the migration fails.

### ECR tag conflict

`vX.Y.Z already exists with a different digest` means that release tag is already bound to another
image. ECR tags are immutable. Check which commit the git tag points to and release under a new
version number. Do not delete the existing image to reuse the tag.

### ACM validation waiting

`terraform apply` waits on `aws_acm_certificate_validation.api` until the DNS validation record
resolves. Check that `opsier.com` is delegated to the Route 53 name servers
(`nslookup -type=NS opsier.com`) and that `route53_zone_id` is the zone those servers belong to.
Without `route53_zone_id`, add the `acm_validation_records` CNAMEs at the current DNS host.

### Vercel domain shows invalid configuration

Set `web_cname_target` in `terraform.tfvars` to the exact value Vercel shows under
**Settings > Domains** and run `terraform apply`.
