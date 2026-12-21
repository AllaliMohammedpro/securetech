#!/usr/bin/env bash
set -euo pipefail
umask 077

if [[ $# -ne 1 ]]; then
  echo "Usage: bash mobile/scripts/ci/run-checks.sh NEW_REPORT_DIRECTORY" >&2
  exit 2
fi

mkdir -- "$1"
reports="$(realpath -- "$1")"
cd "$(dirname -- "${BASH_SOURCE[0]}")/../.."
export CI=true
root="$(git rev-parse --show-toplevel)"

if [[ "$(node -p 'process.versions.node.split(".")[0]')" != 24 ]]; then
  echo "Mobile CI requires Node.js 24." >&2
  exit 2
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

run_check gitleaks "${MOBILE_CI_GITLEAKS:-gitleaks}" git "$root" \
  --log-opts='HEAD -- mobile/ .github/workflows/mobile-security.yml' --redact=100 --no-banner \
  --report-format=json --report-path="$reports/gitleaks.json" --exit-code=42
run_report sast bash scripts/ci/run-sast.sh
run_check npm-ci npm ci --include=dev --no-audit --no-fund
run_check gate-tests python3 -m unittest discover -s scripts/ci -p 'test_*.py'

if [[ "$(<"$reports/npm-ci.exit")" == 0 ]]; then
  run_check typescript npm run typecheck
  run_check eslint npm run lint
  run_check relays bash scripts/ci/test-relays.sh
  run_check jest npm test -- --ci --coverage --coverageReporters=lcov --coverageReporters=text-summary \
    '--collectCoverageFrom={app,src}/**/*.{ts,tsx}' --coverageDirectory="$reports/coverage" \
    --json --outputFile="$reports/jest.json"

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
fi

python3 scripts/ci/quality_gate.py "$reports"
