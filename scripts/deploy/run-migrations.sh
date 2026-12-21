#!/usr/bin/env bash
# Run the migrate task definition once in a public subnet; fail on non-zero exit.
# Required env: AWS_REGION, CLUSTER_NAME, MIGRATE_TASK_DEFINITION,
#               SUBNET_ID, SECURITY_GROUP_ID
set -euo pipefail

: "${AWS_REGION:?AWS_REGION is required}"
: "${CLUSTER_NAME:?CLUSTER_NAME is required}"
: "${MIGRATE_TASK_DEFINITION:?MIGRATE_TASK_DEFINITION is required}"
: "${SUBNET_ID:?SUBNET_ID is required}"
: "${SECURITY_GROUP_ID:?SECURITY_GROUP_ID is required}"

LOG_GROUP="${LOG_GROUP:-/opsinsight/demo/migrate}"

echo "Starting migrate task ${MIGRATE_TASK_DEFINITION} on ${CLUSTER_NAME}"
TASK_ARN="$(aws ecs run-task \
  --region "${AWS_REGION}" \
  --cluster "${CLUSTER_NAME}" \
  --task-definition "${MIGRATE_TASK_DEFINITION}" \
  --launch-type FARGATE \
  --network-configuration "awsvpcConfiguration={subnets=[${SUBNET_ID}],securityGroups=[${SECURITY_GROUP_ID}],assignPublicIp=ENABLED}" \
  --query 'tasks[0].taskArn' \
  --output text)"

if [[ -z "${TASK_ARN}" || "${TASK_ARN}" == "None" ]]; then
  echo "run-task did not return a task ARN" >&2
  exit 1
fi

echo "Waiting for ${TASK_ARN} to stop"
aws ecs wait tasks-stopped \
  --region "${AWS_REGION}" \
  --cluster "${CLUSTER_NAME}" \
  --tasks "${TASK_ARN}"

EXIT_CODE="$(aws ecs describe-tasks \
  --region "${AWS_REGION}" \
  --cluster "${CLUSTER_NAME}" \
  --tasks "${TASK_ARN}" \
  --query 'tasks[0].containers[0].exitCode' \
  --output text)"

TASK_ID="${TASK_ARN##*/}"
STREAM_PREFIX="migrate/${TASK_ID}"

echo "Migrate container exit code: ${EXIT_CODE}"
echo "Recent migrate logs (best effort):"
STREAM_NAME="$(aws logs describe-log-streams \
  --region "${AWS_REGION}" \
  --log-group-name "${LOG_GROUP}" \
  --order-by LastEventTime \
  --descending \
  --max-items 20 \
  --query 'logStreams[*].logStreamName' \
  --output text 2>/dev/null \
  | tr '\t' '\n' \
  | grep "${TASK_ID}" \
  | head -n 1 || true)"

if [[ -n "${STREAM_NAME}" && "${STREAM_NAME}" != "None" ]]; then
  aws logs get-log-events \
    --region "${AWS_REGION}" \
    --log-group-name "${LOG_GROUP}" \
    --log-stream-name "${STREAM_NAME}" \
    --limit 50 \
    --query 'events[*].message' \
    --output text || true
else
  echo "(no log stream matched ${STREAM_PREFIX})"
fi

if [[ "${EXIT_CODE}" != "0" ]]; then
  echo "Migration task failed with exit code ${EXIT_CODE}" >&2
  exit 1
fi

echo "Migrations completed successfully"
