#!/usr/bin/env bash
# Shared helpers for scripts/deploy/*.sh. Source it; do not execute it.

# Native Windows AWS CLI (called from Git Bash) cannot read MSYS paths such as /tmp/x.json.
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

# Append KEY=value to OUTPUT_ENV_FILE (dotenv) when it is set. Values must not be secrets.
write_output_env() {
  local key="$1"
  local value="$2"
  if [[ -n "${OUTPUT_ENV_FILE:-}" ]]; then
    printf '%s=%s\n' "${key}" "${value}" >>"${OUTPUT_ENV_FILE}"
  fi
}
