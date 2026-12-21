#!/usr/bin/env bash
# Register new api/worker/migrate task definition revisions pinned to an image digest.
# Required env: AWS_REGION, ECR_REPOSITORY_URL, IMAGE_DIGEST
# Optional env: API_TASK_FAMILY, WORKER_TASK_FAMILY, MIGRATE_TASK_FAMILY
set -euo pipefail

: "${AWS_REGION:?AWS_REGION is required}"
: "${ECR_REPOSITORY_URL:?ECR_REPOSITORY_URL is required}"
: "${IMAGE_DIGEST:?IMAGE_DIGEST is required}"echo "$ECR_REPOSITORY_URL"

API_TASK_FAMILY="${API_TASK_FAMILY:-opsinsight-demo-api}"
WORKER_TASK_FAMILY="${WORKER_TASK_FAMILY:-opsinsight-demo-worker}"
MIGRATE_TASK_FAMILY="${MIGRATE_TASK_FAMILY:-opsinsight-demo-migrate}"
IMAGE_URI="${ECR_REPOSITORY_URL}@${IMAGE_DIGEST}"

TMP_FILES=()
cleanup() {
  if [[ ${#TMP_FILES[@]} -gt 0 ]]; then
    rm -f "${TMP_FILES[@]}"
  fi
}
trap cleanup EXIT

to_aws_cli_path() {
  local path="$1"
  case "$(uname -s)" in
    MINGW* | MSYS* | CYGWIN*)
      if command -v cygpath >/dev/null 2>&1; then
        cygpath -w "${path}"
        return
      fi
      ;;
  esac
  printf '%s\n' "${path}"
}

register_family() {
  local family="$1"
  local tmp new_tmp cli_path
  tmp="$(mktemp)"
  new_tmp="${tmp}.new"
  TMP_FILES+=("${tmp}" "${new_tmp}")

  aws ecs describe-task-definition \
    --region "${AWS_REGION}" \
    --task-definition "${family}" \
    --query 'taskDefinition' \
    --output json \
    > "${tmp}"

  jq --arg image "${IMAGE_URI}" '
    .containerDefinitions |= map(.image = $image)
    | del(
        .taskDefinitionArn,
        .revision,
        .status,
        .requiresAttributes,
        .compatibilities,
        .registeredAt,
        .registeredBy,
        .deregisteredAt
      )
  ' "${tmp}" > "${new_tmp}"

  if [[ ! -s "${new_tmp}" ]]; then
    echo "Failed to generate task definition JSON for ${family}" >&2
    exit 1
  fi
  jq empty "${new_tmp}"

  cli_path="$(to_aws_cli_path "${new_tmp}")"

  local arn
  arn="$(aws ecs register-task-definition \
    --region "${AWS_REGION}" \
    --cli-input-json "file://${cli_path}" \
    --query 'taskDefinition.taskDefinitionArn' \
    --output text)"

  rm -f "${tmp}" "${new_tmp}"
  echo "${family}=${arn}"
}

register_family "${API_TASK_FAMILY}"
register_family "${WORKER_TASK_FAMILY}"
register_family "${MIGRATE_TASK_FAMILY}"
