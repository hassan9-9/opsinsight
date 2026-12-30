#!/usr/bin/env bash
# Copy the v1.0.0 and v1.0.1 images from ECR to the GitLab container registry.
# Does not rebuild. Stops if the destination digest differs from the ECR digest.
# Also copies the sha-<12> tag that points at the same digest, so a later AWS
# restore can reuse the image instead of rebuilding it.
#
# Required env:
#   AWS_REGION
#   ECR_REPOSITORY_URL
#   GITLAB_REGISTRY_USER
#   GITLAB_REGISTRY_PASSWORD   personal access token or deploy token; never printed
# Optional env:
#   GITLAB_REGISTRY            default registry.gitlab.com
#   GITLAB_IMAGE               default registry.gitlab.com/hassan.abunaser10/opsinsight
#
# Prefers skopeo copy --all --preserve-digests. Falls back to docker pull and push,
# which can change the digest; the digest check still runs and fails on a mismatch.
set -euo pipefail

: "${AWS_REGION:?AWS_REGION is required}"
: "${ECR_REPOSITORY_URL:?ECR_REPOSITORY_URL is required}"
: "${GITLAB_REGISTRY_USER:?GITLAB_REGISTRY_USER is required}"
: "${GITLAB_REGISTRY_PASSWORD:?GITLAB_REGISTRY_PASSWORD is required}"

GITLAB_REGISTRY="${GITLAB_REGISTRY:-registry.gitlab.com}"
GITLAB_IMAGE="${GITLAB_IMAGE:-registry.gitlab.com/hassan.abunaser10/opsinsight}"
REPOSITORY_NAME="${ECR_REPOSITORY_URL##*/}"
ECR_REGISTRY="${ECR_REPOSITORY_URL%%/*}"
RELEASE_TAGS=(v1.0.0 v1.0.1)

for command_name in aws jq; do
  if ! command -v "${command_name}" >/dev/null 2>&1; then
    echo "${command_name} is required" >&2
    exit 1
  fi
done

USE_SKOPEO=0
if command -v skopeo >/dev/null 2>&1; then
  USE_SKOPEO=1
elif ! command -v docker >/dev/null 2>&1; then
  echo "Install skopeo, or docker if skopeo is unavailable" >&2
  exit 1
fi

ecr_image_json() {
  local tag="$1"
  aws ecr describe-images \
    --region "${AWS_REGION}" \
    --repository-name "${REPOSITORY_NAME}" \
    --image-ids "imageTag=${tag}" \
    --output json
}

# Windows builds of jq and the AWS CLI end text lines with CRLF. Command
# substitution keeps the CR, and docker rejects a tag that still contains it.
strip_cr() {
  printf '%s' "${1//$'\r'/}"
}

digest_of() {
  local image_ref="$1"
  local digest
  if [[ "${USE_SKOPEO}" == "1" ]]; then
    digest="$(skopeo inspect --format '{{.Digest}}' "docker://${image_ref}")"
  else
    digest="$(docker buildx imagetools inspect "${image_ref}" --format '{{.Manifest.Digest}}')"
  fi
  strip_cr "${digest}"
}

copy_tag() {
  local source_ref="$1"
  local dest_ref="$2"
  if [[ "${USE_SKOPEO}" == "1" ]]; then
    skopeo copy --all --preserve-digests "docker://${source_ref}" "docker://${dest_ref}"
    return
  fi
  docker pull "${source_ref}"
  docker tag "${source_ref}" "${dest_ref}"
  docker push "${dest_ref}"
}

registry_login() {
  local registry="$1"
  local username="$2"
  local password="$3"
  if [[ "${USE_SKOPEO}" == "1" ]]; then
    printf '%s' "${password}" \
      | skopeo login --username "${username}" --password-stdin "${registry}" >/dev/null
    return
  fi
  printf '%s' "${password}" \
    | docker login --username "${username}" --password-stdin "${registry}" >/dev/null
}

echo "Logging in to ECR registry ${ECR_REGISTRY}"
registry_login "${ECR_REGISTRY}" "AWS" "$(aws ecr get-login-password --region "${AWS_REGION}")"

echo "Logging in to GitLab registry ${GITLAB_REGISTRY}"
registry_login "${GITLAB_REGISTRY}" "${GITLAB_REGISTRY_USER}" "${GITLAB_REGISTRY_PASSWORD}"

for release_tag in "${RELEASE_TAGS[@]}"; do
  image_json="$(ecr_image_json "${release_tag}")"
  source_digest="$(strip_cr "$(printf '%s' "${image_json}" | jq -r '.imageDetails[0].imageDigest')")"
  if [[ -z "${source_digest}" || "${source_digest}" == "null" ]]; then
    echo "ECR has no image tagged ${release_tag}" >&2
    exit 1
  fi

  tags_to_copy=("${release_tag}")
  while IFS= read -r extra_tag; do
    extra_tag="$(strip_cr "${extra_tag}")"
    if [[ "${extra_tag}" == sha-* && "${extra_tag}" != "${release_tag}" ]]; then
      tags_to_copy+=("${extra_tag}")
    fi
  done < <(printf '%s' "${image_json}" | jq -r '.imageDetails[0].imageTags[]?')

  for tag in "${tags_to_copy[@]}"; do
    source_ref="${ECR_REPOSITORY_URL}:${tag}"
    dest_ref="${GITLAB_IMAGE}:${tag}"
    echo "Copying ${source_ref} (${source_digest}) to ${dest_ref}"
    copy_tag "${source_ref}" "${dest_ref}"
    dest_digest="$(digest_of "${dest_ref}")"
    if [[ "${dest_digest}" != "${source_digest}" ]]; then
      echo "Digest mismatch for ${tag}: ECR ${source_digest}, GitLab ${dest_digest}" >&2
      exit 1
    fi
    echo "Digest matches for ${tag}: ${dest_digest}"
  done
done

echo "Archived v1.0.0 and v1.0.1 with matching digests"
