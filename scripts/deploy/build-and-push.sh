#!/usr/bin/env bash
# Build the OpsInsight API image for linux/amd64 and push to ECR.
# Required env: AWS_REGION, ECR_REPOSITORY_URL
# Optional env: RELEASE_TAG (also tags and pushes vX.Y.Z when set), GIT_SHA
set -euo pipefail

: "${AWS_REGION:?AWS_REGION is required}"
: "${ECR_REPOSITORY_URL:?ECR_REPOSITORY_URL is required}"

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "${ROOT_DIR}"

GIT_SHA="${GIT_SHA:-$(git rev-parse HEAD)}"
SHORT_SHA="$(printf '%s' "${GIT_SHA}" | cut -c1-12)"
IMAGE_TAG="sha-${SHORT_SHA}"

REGISTRY="${ECR_REPOSITORY_URL%%/*}"

echo "Logging in to ECR registry ${REGISTRY} in ${AWS_REGION}"
aws ecr get-login-password --region "${AWS_REGION}" \
  | docker login --username AWS --password-stdin "${REGISTRY}"

echo "Building ${ECR_REPOSITORY_URL}:${IMAGE_TAG} (linux/amd64)"
docker buildx build \
  --platform linux/amd64 \
  -f apps/api/Dockerfile \
  -t "${ECR_REPOSITORY_URL}:${IMAGE_TAG}" \
  --push \
  .

if [[ -n "${RELEASE_TAG:-}" ]]; then
  echo "Tagging release ${RELEASE_TAG}"
  docker buildx imagetools create \
    --tag "${ECR_REPOSITORY_URL}:${RELEASE_TAG}" \
    "${ECR_REPOSITORY_URL}:${IMAGE_TAG}"
fi

DIGEST="$(aws ecr describe-images \
  --region "${AWS_REGION}" \
  --repository-name "${ECR_REPOSITORY_URL##*/}" \
  --image-ids "imageTag=${IMAGE_TAG}" \
  --query 'imageDetails[0].imageDigest' \
  --output text)"

echo "IMAGE_URI=${ECR_REPOSITORY_URL}@${DIGEST}"
echo "IMAGE_TAG=${IMAGE_TAG}"
echo "IMAGE_DIGEST=${DIGEST}"
