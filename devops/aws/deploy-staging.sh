#!/usr/bin/env bash
set -euo pipefail
# Run from the checked-out release root on the EC2 staging host after GHCR login.
: "${RELEASE_SHA:?Set the validated develop-final commit SHA}"
: "${GITHUB_REPOSITORY:?Set owner/repository}"
: "${STAGING_JWT_SECRET:?Provide a staging key outside Git}"
: "${GRAFANA_ADMIN_PASSWORD:?Provide a Grafana password outside Git}"
[[ "$RELEASE_SHA" =~ ^[0-9a-f]{40}$ ]] || { echo 'Invalid release SHA' >&2; exit 1; }
[[ "$(git rev-parse HEAD)" == "$RELEASE_SHA" ]] || { echo 'Checkout must match the release image SHA' >&2; exit 1; }
repository=${GITHUB_REPOSITORY,,}
export BACKEND_IMAGE="ghcr.io/$repository/backend:$RELEASE_SHA"
export FRONTEND_IMAGE="ghcr.io/$repository/frontend:$RELEASE_SHA"
unset FIRESTORE_EMULATOR_HOST
compose=(docker compose -p securetech -f compose.v4.yml -f compose.ec2.yml)
"${compose[@]}" config --quiet
"${compose[@]}" pull
"${compose[@]}" up -d
"${compose[@]}" exec -T frontend nginx -s reload
bash devops/scripts/check-staging.sh
python3 devops/scripts/check-monitoring.py
