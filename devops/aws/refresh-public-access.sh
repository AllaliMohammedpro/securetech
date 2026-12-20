#!/usr/bin/env bash
set -euo pipefail
# Refresh the dynamic public IPv4 and Compose environment after an EC2 restart.
[[ -f /opt/securetech/public-access.env ]] || exit 0
release=$(readlink -f /opt/securetech/current)
[[ "$release" =~ ^/opt/securetech/releases/[a-f0-9]{40}$ ]] || exit 1
cd "$release"
set -a
source /opt/securetech/secrets/runtime.env
source /opt/securetech/public-access.env
set +a
sha=${release##*/}
export BACKEND_IMAGE="securetech-backend:$sha" FRONTEND_IMAGE="securetech-frontend:$sha" EDGE_IMAGE="securetech-edge:$sha"
export FIREBASE_PROJECT_ID=securitetech FIREBASE_CREDENTIALS_FILE=/opt/securetech/secrets/firebase.json
PUBLIC_HOST=$(python3 devops/aws/public_origin.py "${PUBLIC_HOST_OVERRIDE:-}")
export PUBLIC_HOST PUBLIC_URL="https://$PUBLIC_HOST"
compose=(docker compose -p securetech -f compose.v4.yml -f compose.ec2.yml -f compose.public.yml)
"${compose[@]}" config --quiet
"${compose[@]}" up -d
"${compose[@]}" exec -T frontend nginx -s reload
bash devops/scripts/check-staging.sh
python3 devops/scripts/check-public.py "$PUBLIC_URL"
