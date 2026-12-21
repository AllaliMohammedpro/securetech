#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname -- "${BASH_SOURCE[0]}")/../.."

flags=(scan --oss-only --config scripts/ci/semgrep.yml --metrics=off --disable-version-check
  --no-git-ignore --disable-nosem --strict --error --jobs 2 --json
  app src scripts/status-relay.mjs scripts/session-https-relay.mjs)
if [[ -n "${MOBILE_CI_SEMGREP:-}" ]]; then
  # Local binary for verification without access to the Docker daemon.
  settings="$(mktemp -d)"
  trap 'rm -rf -- "$settings"' EXIT
  env -u SEMGREP_APP_TOKEN SEMGREP_SETTINGS_FILE="$settings/settings.yml" SEMGREP_LOG_FILE="$settings/semgrep.log" "$MOBILE_CI_SEMGREP" "${flags[@]}"
  exit
fi

image='docker.io/semgrep/semgrep:1.190.0@sha256:7addb2e70ff1a67e571b3b5ace219c6148b3cb0ba533008a6e1cf5d6ef164402'
docker pull "$image" >&2
exec docker run --rm --network none --cap-drop ALL --security-opt no-new-privileges \
  --mount "type=bind,source=$PWD,target=/workspace,readonly" --workdir /workspace \
  "$image" semgrep "${flags[@]}"
