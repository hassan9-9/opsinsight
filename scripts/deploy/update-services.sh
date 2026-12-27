#!/usr/bin/env bash
# Point api and worker services at newly registered task definition revisions.
# Required env: AWS_REGION, CLUSTER_NAME, API_SERVICE_NAME, WORKER_SERVICE_NAME,
#               API_TASK_DEFINITION, WORKER_TASK_DEFINITION
set -euo pipefail

: "${AWS_REGION:?AWS_REGION is required}"
: "${CLUSTER_NAME:?CLUSTER_NAME is required}"
: "${API_SERVICE_NAME:?API_SERVICE_NAME is required}"
: "${WORKER_SERVICE_NAME:?WORKER_SERVICE_NAME is required}"
: "${API_TASK_DEFINITION:?API_TASK_DEFINITION is required}"
: "${WORKER_TASK_DEFINITION:?WORKER_TASK_DEFINITION is required}"

echo "Updating ${API_SERVICE_NAME} -> ${API_TASK_DEFINITION}"
aws ecs update-service \
  --region "${AWS_REGION}" \
  --cluster "${CLUSTER_NAME}" \
  --service "${API_SERVICE_NAME}" \
  --task-definition "${API_TASK_DEFINITION}" \
  --desired-count "${API_DESIRED_COUNT:-1}" \
  --force-new-deployment \
  >/dev/null

echo "Updating ${WORKER_SERVICE_NAME} -> ${WORKER_TASK_DEFINITION}"
aws ecs update-service \
  --region "${AWS_REGION}" \
  --cluster "${CLUSTER_NAME}" \
  --service "${WORKER_SERVICE_NAME}" \
  --task-definition "${WORKER_TASK_DEFINITION}" \
  --desired-count "${WORKER_DESIRED_COUNT:-1}" \
  --force-new-deployment \
  >/dev/null

echo "Waiting for services to stabilize"
aws ecs wait services-stable \
  --region "${AWS_REGION}" \
  --cluster "${CLUSTER_NAME}" \
  --services "${API_SERVICE_NAME}" "${WORKER_SERVICE_NAME}"

echo "Services are stable"
