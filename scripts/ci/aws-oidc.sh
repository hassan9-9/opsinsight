#!/bin/sh
# Configure AWS CLI v2 web-identity credentials from a GitLab id_tokens JWT.
# Source it so the exports reach the job shell (POSIX sh; Alpine job images run sh):
#   . scripts/ci/aws-oidc.sh "$CI_PUSH_ROLE_ARN"
# Required env: GITLAB_OIDC_TOKEN (job id_tokens, aud https://gitlab.com), AWS_REGION
# The token is written to a 0600 temp file and never printed. No long-lived keys are used.
# `return ... || exit` fails safely whether the file is sourced (normal) or executed by mistake.
# shellcheck disable=SC2317

aws_oidc_role_arn="${1:-${AWS_ROLE_ARN:-}}"

if [ -z "${aws_oidc_role_arn}" ]; then
  echo "aws-oidc: pass the role ARN as the first argument" >&2
  return 1 2>/dev/null || exit 1
fi
if [ -z "${GITLAB_OIDC_TOKEN:-}" ]; then
  echo "aws-oidc: GITLAB_OIDC_TOKEN is empty; add id_tokens to the job" >&2
  return 1 2>/dev/null || exit 1
fi
if [ -z "${AWS_REGION:-}" ]; then
  echo "aws-oidc: AWS_REGION is required" >&2
  return 1 2>/dev/null || exit 1
fi

aws_oidc_token_file="$(umask 077 && mktemp)"
printf '%s' "${GITLAB_OIDC_TOKEN}" >"${aws_oidc_token_file}"
chmod 600 "${aws_oidc_token_file}"

unset AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN AWS_PROFILE

AWS_ROLE_ARN="${aws_oidc_role_arn}"
AWS_WEB_IDENTITY_TOKEN_FILE="${aws_oidc_token_file}"
AWS_ROLE_SESSION_NAME="gitlab-${CI_PROJECT_ID:-local}-${CI_JOB_ID:-0}"
AWS_DEFAULT_REGION="${AWS_REGION}"
export AWS_ROLE_ARN AWS_WEB_IDENTITY_TOKEN_FILE AWS_ROLE_SESSION_NAME AWS_REGION AWS_DEFAULT_REGION

unset aws_oidc_role_arn aws_oidc_token_file

echo "aws-oidc: assumed $(aws sts get-caller-identity --query Arn --output text)"
