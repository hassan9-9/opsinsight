# OpsInsight deployment (demo)

This document is the runbook for the **demo** environment built in P8a (ADR-0007, ADR-0033, ADR-0034).
GitLab CI and Vercel production ship in P8b; this phase deploys the API and worker by hand.

## Picture

```text
Browser (local Next.js in P8a)
  -> http://localhost:3000/api/*  (Next rewrite, API_URL=https://api.opsier.com)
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

## Local web against the deployed API (P8a)

```bash
# apps/web/.env.local
API_URL=https://api.opsier.com
```

```bash
pnpm dev:web
```

Sign in, stream an Ask answer, upload a small CSV, generate a report to `DONE`. Scale the worker to 0, confirm a new report stays `QUEUED`, scale back to 1, confirm `DONE`.

CORS: demo Terraform sets `CORS_ORIGIN` from `web_origin` (default `http://localhost:3000` for this phase).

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
