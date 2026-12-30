# AWS restore and the path off Route 53

This is the runbook for leaving AWS without losing the `v1.0.x` images or the `opsier.com`
domain, and for bringing the AWS stack back later. Restore steps are **not tested**. No
restore time has been measured. The teardown ran on 2026-12-30.

Do not commit `terraform.tfvars`, `backend.hcl`, `secrets.demo.json`, the bootstrap state, or
a Route 53 export. Do not paste their contents into chat, tickets, or logs. The local
bootstrap state file is still on the `D:` drive. The remote state bucket was deleted.

The public sites may stay down until the next host is ready. Neon, Vercel, and the Namecheap
registration stay.

## What is needed

- The AWS account that owns the demo, or a new AWS account.
- AWS CLI credentials for that account.
- The backups listed below.
- A login for the DNS host. After the move, that host is Cloudflare. Namecheap stays the
  registrar.
- GitLab access that can push to the container registry, and later set CI variables.
- The archived images `v1.0.0` and `v1.0.1` in
  `registry.gitlab.com/hassan.abunaser10/opsinsight`.

## Backup checklist

Copy these off the `D:` drive into a password manager or encrypted storage. The `D:` drive
has disconnected and lost writes before.

| Item                                | Where it lives now              | Why it is required                                                                                 |
| ----------------------------------- | ------------------------------- | -------------------------------------------------------------------------------------------------- |
| `infra/demo/terraform.tfvars`       | `D:` drive, gitignored          | Region, names, zone id, sizing                                                                     |
| `infra/demo/backend.hcl`            | `D:` drive, gitignored          | State bucket and key                                                                               |
| `secrets.demo.json`                 | `D:` drive, gitignored          | `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `AI_API_KEY`                                           |
| `infra/bootstrap/terraform.tfstate` | `D:` drive, gitignored          | Bootstrap state is local                                                                           |
| Full Route 53 record export         | Export it before any DNS change | The zone was created by hand. Recreate every record, including records that are not for OpsInsight |

Export the zone with read-only calls. Write the file outside the repository.

```bash
aws route53 list-hosted-zones-by-name --dns-name opsier.com --max-items 1
aws route53 list-resource-record-sets --hosted-zone-id ZONE_ID --output json > opsier.com-route53.json
```

An MX lookup on 2026-12-29 returned no mail records. Export the zone anyway. Do not assume
it is empty.

## Archive the release images

Run this while ECR still exists. The script copies `v1.0.0` and `v1.0.1` without rebuilding,
also copies the `sha-<12>` tag on the same digest, and stops if a destination digest differs.
It does not print the registry password.

```bash
export AWS_REGION=ap-south-1
export ECR_REPOSITORY_URL="<account>.dkr.ecr.ap-south-1.amazonaws.com/opsinsight-api"
export GITLAB_REGISTRY_USER="<gitlab-username>"
# Read the token without putting it in the shell history.
read -rs GITLAB_REGISTRY_PASSWORD
export GITLAB_REGISTRY_PASSWORD
bash scripts/deploy/archive-release-images.sh
unset GITLAB_REGISTRY_PASSWORD
```

Prefer `skopeo`. `docker pull` and `docker push` can change the digest. The script compares
digests in both cases.

On this Windows machine, Docker Desktop stores registry logins in the Windows credential
store, and that store rejects the long ECR token. `jq` also ends text lines with a carriage
return, which Docker rejects in an image tag. The successful copy used a temporary Docker
config with `credsStore` removed, and the script now strips that carriage return.

The copy ran on 2026-12-30 and printed `Archived v1.0.0 and v1.0.1 with matching digests`.

| Tag                             | Digest                                                                    |
| ------------------------------- | ------------------------------------------------------------------------- |
| `v1.0.0` and `sha-1b916481192e` | `sha256:c1368998c8e531cc3f3f7cd63e75c02f5223456836270ab374947af8b08fcb4e` |
| `v1.0.1` and `sha-748c45574a5b` | `sha256:cd1794cd05ff8414109d8c2e910d2eccff53cc7cb630be92e1259007ebd04b6f` |

## Move DNS to Cloudflare

Do this before `terraform destroy`. Destroying `infra/demo` deletes the Route 53 records
Terraform owns, including `app.opsier.com`. Namecheap still delegates `opsier.com` to Route
53 until the name servers change. Deleting the hosted zone before that change takes the
domain off the internet.

1. Create a Cloudflare account if needed, and add `opsier.com`.
2. Recreate every record from the export. Set each `A`, `AAAA`, and `CNAME` record to
   **DNS only** (gray cloud). Cloudflare proxies those records by default, and a proxied
   record breaks Vercel and ACM validation.
3. Keep the Vercel `CNAME` for `app.opsier.com`, using the same target as the export.
4. Keep the ACM validation `CNAME`.
5. `api.opsier.com` is a Route 53 alias `A` record, not a `CNAME`. In Cloudflare, create a
   DNS-only `CNAME` from `api` to the alias target, which is the ALB DNS name. That name
   may stay until the ALB is destroyed.
6. At Namecheap, replace the Route 53 name servers with the two Cloudflare name servers.
   Turn DNSSEC off at the registrar first if it is on. Cloudflare documents that a
   nameserver change can take up to 24 hours.
7. Confirm the delegation:

   ```bash
   nslookup -type=NS opsier.com 1.1.1.1
   ```

   The answer must be the Cloudflare name servers.

8. Leave the Route 53 hosted zone in place until the teardown section below. Delete the zone
   only after `terraform destroy` and only after the NS check above.

The sites may already fail after the nameserver change if AWS is already gone. That downtime
is accepted.

## Restore on AWS

Route 53 is not required. DNS stays on Cloudflare.

### Same account and new account

GitLab CI reads the non-secret values printed by `scripts/deploy/print-ci-variables.sh`.
Those names come from `name_prefix`, the region, and the account id.

| GitLab variable                              | Same account                                                    | New account                                   |
| -------------------------------------------- | --------------------------------------------------------------- | --------------------------------------------- |
| `AWS_REGION`                                 | Unchanged                                                       | Set to the new region                         |
| `ECR_REPOSITORY_URL`                         | Unchanged. The URL is account, region, and repository name      | Changes with the account id                   |
| `CI_PUSH_ROLE_ARN`, `CI_DEPLOY_ROLE_ARN`     | Unchanged. Role names are fixed                                 | Changes with the account id                   |
| `CLUSTER_NAME`, service names, task families | Unchanged. Names are fixed                                      | Unchanged if `name_prefix` stays `opsinsight` |
| `SUBNET_ID`, `SECURITY_GROUP_ID`             | Change. Terraform creates a new VPC, subnet, and security group | Change                                        |
| `API_URL`, `WEB_URL`                         | Unchanged                                                       | Unchanged                                     |

In the same account, the GitLab variables that should change are `SUBNET_ID` and
`SECURITY_GROUP_ID`. That follows from the Terraform names and from
`print-ci-variables.sh`. It has **not been tested** by recreating the stack.

The ALB DNS name also changes. It is not a GitLab variable. Update the Cloudflare `CNAME`
for `api.opsier.com` after the apply.

### Steps

1. **Bootstrap.** If the state bucket still exists, reuse it. If it was deleted, recreate
   it from `infra/bootstrap`. The bootstrap state file is local. **Not tested.**
2. **Certificate.** Set `route53_zone_id = ""` in `infra/demo/terraform.tfvars`, because DNS
   is no longer on Route 53. With an empty zone id, a full apply waits for ACM validation
   and does not create the validation record. Create the certificate first:

   ```bash
   terraform -chdir=infra/demo apply -target=aws_acm_certificate.api
   terraform -chdir=infra/demo output -json acm_validation_records
   ```

   Add that `CNAME` in Cloudflare as DNS only. Wait until the ACM certificate is `ISSUED`.
   **Not tested.**

3. **Full apply.** Keep `route53_zone_id` empty so Terraform does not write Route 53
   records. Apply `infra/demo`. Set desired counts to `0` until an image exists. **Not
   tested.**
4. **Secrets.** Put the backed-up values into Secrets Manager. Do not print them.

   ```bash
   aws secretsmanager put-secret-value --secret-id opsinsight/demo/app --secret-string file://secrets.demo.json
   ```

   **Not tested.**

5. **GitLab variables.** Run `scripts/deploy/print-ci-variables.sh` and update the
   non-secret variables. Keep the existing non-secret AWS variables until this update. They
   are what the `v1.0.x` pipelines read. Set `DEPLOY_TARGET=aws` only when a new pipeline
   from this branch or later should call AWS. **Not tested.**
6. **Copy the archived image back to ECR.** Push the same digest, and tag it with both the
   release tag and the `sha-<12>` tag. `package-push` reuses an existing `sha-<12>` tag and
   does not rebuild. **Not tested.**
7. **Deploy the tag.** For `v1.0.0` or `v1.0.1`, open that tag's pipeline and run
   `package-push`, then `deploy-api`, then `deploy-web`. Those tag pipelines still contain
   the AWS jobs from the tag commit. A pipeline created from a commit after this change
   runs the AWS jobs only when `DEPLOY_TARGET=aws`. **Not tested.**
8. **Smoke test on the ALB** before DNS points at it. Use the API health URL on the restored
   host. **Not tested.**
9. **Point DNS at the restored stack.** In Cloudflare, set `api` to the new ALB DNS name and
   set `app` to the Vercel target, both DNS only. **Not tested.**

### Running `v1.0.0` or `v1.0.1` again

The git tags stay. Their original images exist only if the archive copy succeeded.

If `package-push` finds the `sha-<12>` tag in ECR, it reuses that digest and does not
rebuild. If the tag is missing, the job rebuilds. A rebuilt image has a different digest.
The Trivy gate can fail on vulnerabilities published after the original release.

`SKIP_TRIVY=1` skips the scan in `scripts/deploy/build-and-push.sh` on both tags. The tag
pipeline does not set that variable. Setting `SKIP_TRIVY=1` as a CI variable would skip the
gate for that pipeline. Prefer restoring the archived digest over skipping the scan. A
Trivy failure on a rebuild has **not been tested**.

The database schema must still match the old release. A later migration can make `v1.0.x`
unable to run. That compatibility has **not been tested**.

### After a later host, and cost

Returning to AWS means restoring the stack, copying an image to ECR, deploying, and pointing
the Cloudflare `api` and `app` records at the ALB and Vercel. The same teardown can be run
again afterwards.

The deployment runbook estimates about 80 USD a month while the AWS demo is running. That
figure is an estimate, not a measured bill. Scale-to-zero leaves the load balancer, cache,
and public IPv4 addresses billing.

## Teardown

The teardown ran on 2026-12-30 after the inventory below. Items marked **other** or
**unconfirmed** were kept.

The read-only inventory ran on 2026-12-30 across every enabled region. The account is shared.
OpsInsight is not the only project in it.

### What stays outside AWS

Neon, Vercel, the GitLab project, the archived images, and the Namecheap registration stay.
Keep the non-secret GitLab AWS variables. The `v1.0.0` and `v1.0.1` pipelines still read them.

### Inventory

Enabled regions checked: `ap-northeast-1`, `ap-northeast-2`, `ap-northeast-3`, `ap-south-1`,
`ap-southeast-1`, `ap-southeast-2`, `ca-central-1`, `eu-central-1`, `eu-north-1`,
`eu-west-1`, `eu-west-2`, `eu-west-3`, `sa-east-1`, `us-east-1`, `us-east-2`, `us-west-1`,
`us-west-2`.

Every region except `ap-south-1` had no OpsInsight compute, load balancer, database, cache,
disk, snapshot, address, registry, secret, log group, or certificate. Each of those regions
still has the AWS default VPC. Leave every default VPC in place.

`ap-south-1` is the only region with OpsInsight resources.

| Item                                                                                                                | Owner                                                                      | Action                                                                                 |
| ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| ECS cluster `opsinsight-demo`, services `opsinsight-demo-api` and `opsinsight-demo-worker`                          | OpsInsight                                                                 | Removed by `terraform destroy` in `infra/demo`                                         |
| Task definition families `opsinsight-demo-api`, `opsinsight-demo-worker`, `opsinsight-demo-migrate`                 | OpsInsight                                                                 | Destroy removes the revisions Terraform knows. Deregister any revision left afterwards |
| Load balancer `opsinsight-demo-api`                                                                                 | OpsInsight                                                                 | Removed by destroy                                                                     |
| Elastic IPs `13.127.158.160` and `13.202.107.85`, attached to that load balancer                                    | OpsInsight                                                                 | Released with the load balancer                                                        |
| ElastiCache `opsinsight-demo` / `opsinsight-demo-001`                                                               | OpsInsight                                                                 | Removed by destroy                                                                     |
| VPC `opsinsight-demo` (`10.40.0.0/16`)                                                                              | OpsInsight                                                                 | Removed by destroy                                                                     |
| ECR repository `opsinsight-api`                                                                                     | OpsInsight                                                                 | Removed by destroy only after `force_delete` has been applied                          |
| Secret `opsinsight/demo/app`                                                                                        | OpsInsight                                                                 | Removed by destroy. Recovery window is 0 days                                          |
| Log groups `/opsinsight/demo/api`, `/opsinsight/demo/worker`, `/opsinsight/demo/migrate`                            | OpsInsight                                                                 | Removed by destroy. Delete any group left afterwards                                   |
| ACM certificate for `api.opsier.com`                                                                                | OpsInsight                                                                 | Removed by destroy                                                                     |
| IAM roles `opsinsight-ci-deploy`, `opsinsight-ci-push`, `opsinsight-demo-ecs-execution`, `opsinsight-demo-ecs-task` | OpsInsight                                                                 | Removed by destroy                                                                     |
| GitLab OIDC provider `gitlab.com`                                                                                   | OpsInsight                                                                 | Removed by destroy                                                                     |
| Budget `opsinsight-demo-monthly`                                                                                    | OpsInsight                                                                 | Removed by destroy                                                                     |
| Route 53 zone `opsier.com`                                                                                          | OpsInsight DNS, created by hand                                            | Delete only after destroy, and only after public NS are Cloudflare                     |
| S3 bucket `opsinsight-tfstate-<aws-account-id>-ap-south-1`                                                          | OpsInsight state                                                           | Delete last. Versioning is on, and the bucket has `prevent_destroy`                    |
| Secret `prod/opsinsight`                                                                                            | Unconfirmed. The name matches OpsInsight, and Terraform does not create it | Do not delete until Hassan confirms it                                                 |
| EC2 `eih-prod`, stopped, and its 30 GB volume                                                                       | other, EIH                                                                 | Keep                                                                                   |
| Elastic IP `35.154.38.173`, attached to `eih-prod`                                                                  | other, EIH                                                                 | Keep                                                                                   |
| RDS `eih-prod`, stopped                                                                                             | other, EIH                                                                 | Keep                                                                                   |
| VPC `eih-prod-vpc`                                                                                                  | other, EIH                                                                 | Keep                                                                                   |
| ECR `eih-server` and `eih-client`                                                                                   | other, EIH                                                                 | Keep                                                                                   |
| Secret `eih/prod/app`                                                                                               | other, EIH                                                                 | Keep                                                                                   |
| Log group `/eih/prod/docker`                                                                                        | other, EIH                                                                 | Keep                                                                                   |
| IAM roles `eih-ec2-instance`, `eih-github-deploy`, `rds-monitoring-role`                                            | other, EIH                                                                 | Keep                                                                                   |
| GitHub OIDC provider                                                                                                | other, EIH                                                                 | Keep                                                                                   |
| Log group `RDSOSMetrics`                                                                                            | other, RDS monitoring                                                      | Keep                                                                                   |
| EC2 `ec2-inventorymanagement-backend`, stopped, and its 8 GB volume                                                 | other, inventory management                                                | Keep                                                                                   |
| VPC `10.0.0.0/16` with no name, which holds that instance                                                           | other, inventory management                                                | Keep                                                                                   |
| Amplify app `Inventory-Management-Dashboard` and log group `/aws/amplify/d1ufk9t5wked8u`                            | other, inventory management                                                | Keep                                                                                   |
| IAM role `AmplifySSRLoggingRole-acf39710-5fd4-4ced-8436-16dbaa307ba4`                                               | other, Amplify                                                             | Keep                                                                                   |
| S3 buckets `ai-chatpdf-y` and `s3-inventorymanagement-dashboard`                                                    | other                                                                      | Keep                                                                                   |
| IAM user `ai-chatpdf-s3-user` and its active access key                                                             | other                                                                      | Keep                                                                                   |
| Budget `My Zero-Spend Budget`                                                                                       | other, account-wide                                                        | Keep                                                                                   |
| IAM Identity Center roles and AWS service-linked roles                                                              | account                                                                    | Keep                                                                                   |

No EC2 snapshot, NAT gateway, or RDS instance belonging to OpsInsight was found. The only
IAM access key found belongs to `ai-chatpdf-s3-user`. OpsInsight CI uses roles, not access
keys.

The Route 53 zone contained five records: the zone `NS` and `SOA`, the `api.opsier.com`
alias, the `app.opsier.com` CNAME, and the ACM validation CNAME. No mail record was present.

### DNS check on 2026-12-30

Public `NS` answers from `1.1.1.1` were `huxley.ns.cloudflare.com` and
`ziggy.ns.cloudflare.com`. Live DNS no longer uses Route 53.

`api.opsier.com` and `app.opsier.com` both resolved to Cloudflare addresses, and both HTTPS
responses included `Server: cloudflare`. Those records were proxied. Before the destroy,
`GET https://api.opsier.com/api/v1/health` returned 200 and version `1.0.1`, and
`https://app.opsier.com/` returned 200. The Cloudflare login was not available in the
teardown session, so the records were not switched to DNS only. After the destroy,
`https://api.opsier.com/api/v1/health` timed out and `https://app.opsier.com/` still returned 200. Set both records to **DNS only** when the next host is ready.

### Destroy order

This order was run on 2026-12-30. A later teardown of a restored stack uses the same order.
Stop if public NS are not the Cloudflare servers.

1. Apply `force_delete`. A full `terraform plan` also wanted to scale the API and worker
   from 1 to 0 and to refresh the CI role policies, because the desired counts in the local
   variables are 0 while the deploy scripts had set the services to 1. Only the ECR
   repository was applied:

   ```bash
   terraform -chdir=infra/demo apply "-target=aws_ecr_repository.api"
   ```

   That apply changed `opsinsight-api` in place and set `force_delete`. It did not delete
   images. A later restore should read a full plan before applying it:

   ```bash
   terraform -chdir=infra/demo plan
   terraform -chdir=infra/demo apply
   ```

   Read the plan. It should update the ECR repository. Do not apply a plan that changes or
   replaces anything else until that difference is understood.

2. Review the destroy plan. On 2026-12-30 the plan was 47 destroys, all in the OpsInsight
   demo stack. Confirm every resource in a later plan belongs to OpsInsight.

   ```bash
   terraform -chdir=infra/demo plan -destroy
   ```

3. Destroy the demo stack. On 2026-12-30 this printed `Destroy complete! Resources: 47 destroyed.`

   ```bash
   terraform -chdir=infra/demo destroy
   ```

   This removes the load balancer, cache, VPC, ECR images, secret, certificate, log groups,
   budget, GitLab OIDC provider, and the `opsinsight-*` roles. It does not delete the Route 53
   zone or the state bucket. `api.opsier.com` is expected to fail after the load balancer is
   gone. `app.opsier.com` stays on Vercel if its Cloudflare record still points there, and
   sign-in, Ask, and reports fail without the API. Both sites staying unusable is accepted
   until the next host.

4. Remove leftovers. Deploy scripts registered task definition revisions outside Terraform.

   ```bash
   aws ecs list-task-definitions --region ap-south-1 --family-prefix opsinsight-demo
   aws logs describe-log-groups --region ap-south-1 --log-group-name-prefix /opsinsight
   aws iam list-roles --query "Roles[?starts_with(RoleName, 'opsinsight')].RoleName"
   aws iam list-users --query "Users[].UserName"
   ```

   Deregister each remaining `opsinsight-demo` task definition. Delete a leftover
   `/opsinsight/` log group. Do not delete `ai-chatpdf-s3-user` or its access key. After the
   2026-12-30 destroy, no `opsinsight-demo` task definition, `/opsinsight/` log group, or
   `opsinsight` IAM role remained.

5. Delete the Route 53 zone only after public NS are still the Cloudflare servers and the
   demo destroy has finished. The zone is not in Terraform.

   ```bash
   nslookup -type=NS opsier.com 1.1.1.1
   aws route53 list-hosted-zones-by-name --dns-name opsier.com --max-items 1
   aws route53 list-resource-record-sets --hosted-zone-id ZONE_ID --output json
   ```

   Delete the `api`, `app`, and ACM validation records if they are still in the zone. Leave
   the zone `NS` and `SOA` records. Then delete the hosted zone. Do this only for
   `opsier.com`. On 2026-12-30 the zone contained only `NS` and `SOA`, public NS were still
   the Cloudflare servers, and the zone was deleted.

6. Delete the state bucket last. `terraform destroy` in `infra/bootstrap` fails while
   `prevent_destroy` is set. Empty every object version, then delete the bucket. Use the
   bucket name from the bootstrap output or from `aws s3api list-buckets`. Delete only the
   bucket whose name starts with `opsinsight-tfstate-`.

   ```bash
   aws s3api list-object-versions --bucket BUCKET
   ```

   Keep the copied bootstrap state. A later restore needs it, or a new bootstrap. On
   2026-12-30 every version in the `opsinsight-tfstate-` bucket was deleted, then the bucket
   was deleted. The other buckets in the account were left in place.

### Proof

The 2026-12-30 proof check found no OpsInsight ECS cluster, load balancer, cache, VPC,
ECR repository, ACM certificate, `/opsinsight/` log group, or `opsinsight` IAM role. The
GitLab OIDC provider was gone. The GitHub OIDC provider remained. `eih-prod`,
`ec2-inventorymanagement-backend`, RDS `eih-prod`, the EIH Elastic IP, the EIH and inventory
VPCs, ECR `eih-server` and `eih-client`, secrets `eih/prod/app` and `prod/opsinsight`, the
Amplify app, `ai-chatpdf-s3-user`, and the two non-OpsInsight buckets were still present.
`My Zero-Spend Budget` remained. `opsinsight-demo-monthly` was gone. Public NS were still
the Cloudflare servers.

A later teardown repeats the inventory. The OpsInsight rows should be gone. Every **other**
and **unconfirmed** row should still be present, unless `prod/opsinsight` has been confirmed
and deliberately deleted.

Check the bill after 24 to 48 hours, and again at the end of the month. Charges arrive late.
The bill has **not been checked**.

### Closing the account

Closing the AWS account is a separate choice. Do not close it as part of this teardown. The
same account still holds EIH, the inventory-management resources, the chat PDF bucket, and
the Amplify app. Closing the account deletes those too, and a later OpsInsight restore then
needs a new AWS account. Leaving the account open keeps that restore path and the other
projects.
