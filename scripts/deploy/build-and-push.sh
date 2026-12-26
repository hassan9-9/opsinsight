#!/usr/bin/env bash
# Build the OpsInsight API image (linux/amd64), scan it with Trivy, and push it to ECR.
# Idempotent per commit: ECR tags are IMMUTABLE, so an existing sha-<sha> image is reused.
#
# Env:
#   PUSH             1 (default): push to ECR. 0: build + Trivy scan only, no AWS calls.
#   AWS_REGION       required when PUSH=1
#   ECR_REPOSITORY_URL required when PUSH=1 (optional local image name when PUSH=0)
#   GIT_SHA          defaults to `git rev-parse HEAD`
#   RELEASE_TAG      PUSH=1 only: add this tag (vX.Y.Z) to the existing sha-<sha> manifest
#   SKIP_TRIVY       1 skips the scan (local use; CI always scans)
#   OUTPUT_ENV_FILE  append IMAGE_URI / IMAGE_TAG / IMAGE_DIGEST (dotenv) to this file
set -euo pipefail

PUSH="${PUSH:-1}"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "${ROOT_DIR}"

# shellcheck source=scripts/deploy/lib.sh
source "${ROOT_DIR}/scripts/deploy/lib.sh"

GIT_SHA="${GIT_SHA:-$(git rev-parse HEAD)}"
SHORT_SHA="$(printf '%s' "${GIT_SHA}" | cut -c1-12)"
IMAGE_TAG="sha-${SHORT_SHA}"

case "${PUSH}" in
  1)
    : "${AWS_REGION:?AWS_REGION is required when PUSH=1}"
    : "${ECR_REPOSITORY_URL:?ECR_REPOSITORY_URL is required when PUSH=1}"
    REPOSITORY_NAME="${ECR_REPOSITORY_URL##*/}"
    LOCAL_IMAGE="${ECR_REPOSITORY_URL}:${IMAGE_TAG}"
    ;;
  0)
    LOCAL_IMAGE="${ECR_REPOSITORY_URL:-opsinsight-api}:${IMAGE_TAG}"
    ;;
  *)
    echo "PUSH must be 0 or 1 (got '${PUSH}')" >&2
    exit 1
    ;;
esac

TMP_FILES=()
cleanup() {
  if [[ ${#TMP_FILES[@]} -gt 0 ]]; then
    rm -f "${TMP_FILES[@]}"
  fi
}
trap cleanup EXIT

AWS_ERR_FILE="$(mktemp)"
TMP_FILES+=("${AWS_ERR_FILE}")

# Native jq.exe on Windows rewrites LF as CRLF unless --binary is set; manifests must stay byte-exact.
JQ_RAW_FLAGS=(-j)
case "$(uname -s)" in
  MINGW* | MSYS* | CYGWIN*) JQ_RAW_FLAGS=(-j -b) ;;
esac

# Prints the digest that TAG points to, or nothing when the tag does not exist.
ecr_digest_for_tag() {
  local tag="$1"
  local digest
  if digest="$(aws ecr describe-images \
    --region "${AWS_REGION}" \
    --repository-name "${REPOSITORY_NAME}" \
    --image-ids "imageTag=${tag}" \
    --query 'imageDetails[0].imageDigest' \
    --output text 2>"${AWS_ERR_FILE}")"; then
    printf '%s\n' "${digest}"
    return 0
  fi
  if grep -q 'ImageNotFoundException' "${AWS_ERR_FILE}"; then
    return 0
  fi
  cat "${AWS_ERR_FILE}" >&2
  return 1
}

build_and_scan() {
  echo "Building ${LOCAL_IMAGE} (linux/amd64)"
  docker buildx build \
    --platform linux/amd64 \
    --provenance=false \
    -f apps/api/Dockerfile \
    -t "${LOCAL_IMAGE}" \
    --load \
    .

  if [[ "${SKIP_TRIVY:-0}" == "1" ]]; then
    echo "SKIP_TRIVY=1: skipping the Trivy scan"
    return 0
  fi
  if ! command -v trivy >/dev/null 2>&1; then
    echo "trivy is not installed (set SKIP_TRIVY=1 to skip the scan locally)" >&2
    exit 1
  fi

  echo "Trivy: failing on fixable HIGH/CRITICAL vulnerabilities"
  trivy image \
    --scanners vuln \
    --severity HIGH,CRITICAL \
    --ignore-unfixed \
    --exit-code 1 \
    --no-progress \
    --ignorefile "${ROOT_DIR}/.trivyignore" \
    "${LOCAL_IMAGE}"
}

add_release_tag() {
  local digest="$1"
  local existing
  existing="$(ecr_digest_for_tag "${RELEASE_TAG}")"

  if [[ -n "${existing}" && "${existing}" != "None" ]]; then
    if [[ "${existing}" == "${digest}" ]]; then
      echo "${RELEASE_TAG} already points to ${digest}"
      return 0
    fi
    echo "${RELEASE_TAG} already exists with a different digest (${existing})" >&2
    exit 1
  fi

  local response manifest media_type
  response="$(mktemp)"
  manifest="$(mktemp)"
  TMP_FILES+=("${response}" "${manifest}")

  aws ecr batch-get-image \
    --region "${AWS_REGION}" \
    --repository-name "${REPOSITORY_NAME}" \
    --image-ids "imageTag=${IMAGE_TAG}" \
    --accepted-media-types \
    application/vnd.docker.distribution.manifest.v2+json \
    application/vnd.docker.distribution.manifest.list.v2+json \
    application/vnd.oci.image.manifest.v1+json \
    application/vnd.oci.image.index.v1+json \
    --output json \
    >"${response}"

  if [[ "$(jq '.images | length' "${response}")" != "1" ]]; then
    echo "batch-get-image did not return ${IMAGE_TAG}" >&2
    jq '.failures' "${response}" >&2 || true
    exit 1
  fi

  jq "${JQ_RAW_FLAGS[@]}" '.images[0].imageManifest' "${response}" >"${manifest}"
  media_type="$(jq -r '.images[0].imageManifestMediaType' "${response}")"

  echo "Tagging ${IMAGE_TAG} as ${RELEASE_TAG} (no rebuild)"
  aws ecr put-image \
    --region "${AWS_REGION}" \
    --repository-name "${REPOSITORY_NAME}" \
    --image-tag "${RELEASE_TAG}" \
    --image-digest "${digest}" \
    --image-manifest-media-type "${media_type}" \
    --image-manifest "file://$(to_aws_cli_path "${manifest}")" \
    >/dev/null
}

if [[ "${PUSH}" == "0" ]]; then
  build_and_scan
  echo "IMAGE_TAG=${IMAGE_TAG}"
  echo "LOCAL_IMAGE=${LOCAL_IMAGE}"
  write_output_env IMAGE_TAG "${IMAGE_TAG}"
  exit 0
fi

DIGEST="$(ecr_digest_for_tag "${IMAGE_TAG}")"
if [[ -n "${DIGEST}" && "${DIGEST}" != "None" ]]; then
  echo "${IMAGE_TAG} already exists in ECR (${DIGEST}); skipping build and push"
else
  build_and_scan

  REGISTRY="${ECR_REPOSITORY_URL%%/*}"
  echo "Logging in to ECR registry ${REGISTRY}"
  aws ecr get-login-password --region "${AWS_REGION}" \
    | docker login --username AWS --password-stdin "${REGISTRY}"

  docker push "${LOCAL_IMAGE}"

  DIGEST="$(ecr_digest_for_tag "${IMAGE_TAG}")"
  if [[ -z "${DIGEST}" || "${DIGEST}" == "None" ]]; then
    echo "Pushed ${IMAGE_TAG} but ECR did not report a digest" >&2
    exit 1
  fi
fi

if [[ -n "${RELEASE_TAG:-}" ]]; then
  add_release_tag "${DIGEST}"
fi

echo "IMAGE_URI=${ECR_REPOSITORY_URL}@${DIGEST}"
echo "IMAGE_TAG=${IMAGE_TAG}"
echo "IMAGE_DIGEST=${DIGEST}"
write_output_env IMAGE_URI "${ECR_REPOSITORY_URL}@${DIGEST}"
write_output_env IMAGE_TAG "${IMAGE_TAG}"
write_output_env IMAGE_DIGEST "${DIGEST}"
