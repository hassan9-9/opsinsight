#!/usr/bin/env bash
# Print the non-secret GitLab CI/CD variables derived from `terraform output` in infra/demo.
# Paste each KEY=value into GitLab (Settings > CI/CD > Variables) as a protected variable.
# Secrets (SMOKE_*, VERCEL_*) are not printed; set those by hand as masked + protected.
# Optional env: TF_DIR (default infra/demo), WEB_URL (default: the web_url output)
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
TF_DIR="${TF_DIR:-${ROOT_DIR}/infra/demo}"

out() {
  terraform -chdir="${TF_DIR}" output -raw "$1"
}

WEB_URL="${WEB_URL:-$(out web_url)}"
SUBNET_ID="$(terraform -chdir="${TF_DIR}" output -json public_subnet_ids | jq -r '.[0]')"

cat <<EOF
AWS_REGION=$(out region)
ECR_REPOSITORY_URL=$(out ecr_repository_url)
CI_PUSH_ROLE_ARN=$(out ci_push_role_arn)
CI_DEPLOY_ROLE_ARN=$(out ci_deploy_role_arn)
CLUSTER_NAME=$(out cluster_name)
API_SERVICE_NAME=$(out api_service_name)
WORKER_SERVICE_NAME=$(out worker_service_name)
API_TASK_FAMILY=$(out api_task_family)
WORKER_TASK_FAMILY=$(out worker_task_family)
MIGRATE_TASK_FAMILY=$(out migrate_task_family)
SUBNET_ID=${SUBNET_ID}
SECURITY_GROUP_ID=$(out api_security_group_id)
API_URL=$(out api_url)
WEB_URL=${WEB_URL}
EOF
