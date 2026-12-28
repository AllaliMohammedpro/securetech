#!/usr/bin/env bash
set -euo pipefail
umask 077

if [[ $# -lt 1 || $# -gt 2 ]]; then
  echo "Usage: bash mobile/scripts/ci/run-checks.sh NEW_REPORT_DIRECTORY [code-quality|gitleaks|semgrep|sca]" >&2
  exit 2
fi

mkdir -- "$1"
reports="$(realpath -- "$1")"
script="$(realpath -- "${BASH_SOURCE[0]}")"
cd "$(dirname -- "$script")/../.."
export CI=true
root="$(git rev-parse --show-toplevel)"
job="${2:-all}"

if [[ "$job" == all ]]; then
  # Preserve the single-command local entry point. Each control runs in a fresh directory.
  export GITHUB_RUN_ID="local-$$" GITHUB_RUN_ATTEMPT=1
  states=()
  artifacts="$reports/artifacts"
  mkdir "$artifacts"
  for kind in code-quality gitleaks semgrep sca; do
    result=success
    bash "$script" "$reports/$kind" "$kind" || result=failure
    states+=("$kind" "$result")
    name=$(python3 scripts/ci/quality_gate.py artifact-name "$kind")
    if [[ -d "$reports/$kind/artifact" ]]; then
      cp -R "$reports/$kind/artifact" "$artifacts/$name"
    fi
  done
  tests=success
  python3 -m unittest discover -s scripts/ci -p 'test_*.py' || tests=failure
  MOBILE_CI_NEEDS=$(python3 -c 'import json, sys; print(json.dumps({
      job: {"result": status} for job, status in zip(sys.argv[1::2], sys.argv[2::2])
  }))' "${states[@]}") python3 scripts/ci/quality_gate.py gate "$artifacts" "$reports" --download success --tests "$tests"
  exit
fi

artifact="$reports/artifact"
if [[ "$job" == code-quality || "$job" == sca ]]; then
  if [[ "$(node -p 'process.versions.node.split(".")[0]')" != 24 ]]; then
    echo "Mobile CI requires Node.js 24." >&2
    exit 2
  fi
fi

run_check() {
  local name="$1" started="$SECONDS" status=0
  shift
  "$@" >"$reports/$name.log" 2>&1 || status=$?
  printf '%s\n' "$status" >"$reports/$name.exit"
  printf '%s: exit=%s, duration=%ss\n' "$name" "$status" "$((SECONDS - started))"
}

run_report() {
  local name="$1" started="$SECONDS" status=0
  shift
  "$@" >"$reports/$name.json" 2>"$reports/$name.log" || status=$?
  printf '%s\n' "$status" >"$reports/$name.exit"
  printf '%s: exit=%s, duration=%ss\n' "$name" "$status" "$((SECONDS - started))"
}

case "$job" in
  code-quality)
    run_check npm-ci npm ci --include=dev --no-audit --no-fund
    if [[ "$(<"$reports/npm-ci.exit")" == 0 ]]; then
      run_check typescript npm run typecheck
      run_check eslint npm run lint
      run_check relays bash scripts/ci/test-relays.sh
      run_check jest npm test -- --ci --coverage --coverageReporters=lcov --coverageReporters=text-summary \
        '--collectCoverageFrom={app,src}/**/*.{ts,tsx}' --coverageDirectory="$reports/coverage" \
        --json --outputFile="$reports/jest.json"
    fi
    ;;
  gitleaks)
    run_check gitleaks "${MOBILE_CI_GITLEAKS:-gitleaks}" git "$root" \
      --log-opts='HEAD -- mobile/ .github/workflows/mobile-security.yml' --redact=100 --no-banner \
      --report-format=json --report-path="$reports/gitleaks.json" --exit-code=42
    ;;
  semgrep)
    run_report sast bash scripts/ci/run-sast.sh
    ;;
  sca)
    if [[ -n "${MOBILE_CI_AUDIT_REGISTRY:-}" ]]; then
      mkdir "$reports/npm-input"
      cp package.json package-lock.json "$reports/npm-input/"
      run_check audit-preflight python3 scripts/ci/verify-npm-audit.py "$reports/npm-input" "$MOBILE_CI_AUDIT_REGISTRY"
      if [[ "$(<"$reports/audit-preflight.exit")" == 0 ]]; then
        (
          cd "$reports/npm-input"
          touch "$PWD/user.npmrc" "$PWD/global.npmrc"
          for scope in all runtime; do
            flags=(--include=dev)
            if [[ "$scope" == runtime ]]; then
              flags=(--omit=dev)
            fi
            run_report "sca-$scope" env -i PATH="$PATH" CI=true npm audit --json \
              --audit-level=critical --strict-ssl=true --userconfig="$PWD/user.npmrc" --globalconfig="$PWD/global.npmrc" \
              --cache="$reports/npm-cache" --registry="$MOBILE_CI_AUDIT_REGISTRY" "${flags[@]}"
          done
        )
      fi
    else
      echo "SCA not run: team-approved MOBILE_CI_AUDIT_REGISTRY is absent."
    fi
    ;;
  *)
    echo "Unknown mobile CI job." >&2
    exit 2
    ;;
esac

python3 scripts/ci/quality_gate.py record "$job" "$reports" "$artifact"
