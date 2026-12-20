#!/usr/bin/env bash
set -euo pipefail
: "${RELEASE_DIR:?Set the release directory}"
: "${RELEASE_SHA:?Set the release SHA}"
[[ "$RELEASE_SHA" =~ ^[a-f0-9]{40}$ ]] || exit 1
[[ "${PUBLIC_ACCESS:-false}" =~ ^(true|false)$ ]] || exit 1
cd "$RELEASE_DIR"
umask 077
if [[ ! -f /opt/securetech/secrets/runtime.env ]]; then
  python3 - <<'PY'
from pathlib import Path
import secrets
Path('/opt/securetech/secrets/runtime.env').write_text(
    'STAGING_JWT_SECRET=' + secrets.token_urlsafe(64) + '\n' +
    'GRAFANA_ADMIN_PASSWORD=' + secrets.token_urlsafe(32) + '\n', encoding='utf-8')
PY
fi
python3 - <<'PY'
from pathlib import Path
import secrets
path = Path('/opt/securetech/secrets/runtime.env')
if not any(line.startswith('PAYMENT_SIMULATION_SECRET=') for line in path.read_text(encoding='utf-8').splitlines()):
    with path.open('a', encoding='utf-8') as output:
        output.write('PAYMENT_SIMULATION_SECRET=' + secrets.token_urlsafe(64) + '\n')
PY
set -a
source /opt/securetech/secrets/runtime.env
set +a
export BACKEND_IMAGE="securetech-backend:$RELEASE_SHA"
export FRONTEND_IMAGE="securetech-frontend:$RELEASE_SHA"
export EDGE_IMAGE="securetech-edge:$RELEASE_SHA"
docker load -i backend.tar >/dev/null
docker load -i frontend.tar >/dev/null
if [[ -f edge.tar ]]; then docker load -i edge.tar >/dev/null; fi
compose=(docker compose -p securetech -f compose.v4.yml)
case "${STAGING_MODE:-cloud}" in
  offline)
    echo 'Starting isolated offline preview; Firestore business persistence is not enabled.'
    ;;
  cloud)
    unset FIRESTORE_EMULATOR_HOST
    : "${FIREBASE_CREDENTIALS_FILE:?Provide the Firebase file path}"
    : "${FIREBASE_PROJECT_ID:?Provide the Firebase staging project}"
    : "${PUBLIC_URL:?Provide the URL used by the browser through the tunnel}"
    compose+=(-f compose.ec2.yml)
    ;;
  *) echo 'Unknown staging mode' >&2; exit 1 ;;
esac
if [[ "${PUBLIC_ACCESS:-false}" == true ]]; then
  [[ "${STAGING_MODE:-cloud}" == cloud ]] || { echo 'Public access requires the cloud profile.' >&2; exit 1; }
  [[ -f edge.tar ]] || { echo 'The validated HTTPS image is missing.' >&2; exit 1; }
  PUBLIC_HOST_OVERRIDE=${PUBLIC_HOST:-}
  if [[ -n "$PUBLIC_HOST_OVERRIDE" ]]; then
    PUBLIC_HOST_OVERRIDE=$(python3 devops/aws/public_origin.py "$PUBLIC_HOST_OVERRIDE")
  fi
  PUBLIC_HOST=$(python3 devops/aws/public_origin.py "$PUBLIC_HOST_OVERRIDE")
  export PUBLIC_HOST PUBLIC_URL="https://$PUBLIC_HOST"
  compose+=(-f compose.public.yml)
else
  edge=$(docker ps -q --filter label=com.docker.compose.project=securetech --filter label=com.docker.compose.service=edge)
  if [[ -n "$edge" ]]; then docker stop "$edge" >/dev/null; fi
  if [[ -f /etc/systemd/system/securetech-public-access.service ]]; then
    systemctl disable --now securetech-public-access.service
  fi
  rm -f /opt/securetech/public-access.env
fi
"${compose[@]}" config --quiet
"${compose[@]}" up -d
"${compose[@]}" exec -T frontend nginx -s reload
bash devops/scripts/check-staging.sh
python3 devops/scripts/check-monitoring.py
if [[ "${PUBLIC_ACCESS:-false}" == true ]]; then
  python3 devops/scripts/check-public.py "$PUBLIC_URL"
fi
ln -sfn "$RELEASE_DIR" /opt/securetech/current
if [[ "${PUBLIC_ACCESS:-false}" == true ]]; then
  printf 'PUBLIC_HOST_OVERRIDE=%s\n' "$PUBLIC_HOST_OVERRIDE" > /opt/securetech/public-access.env
  install -m 0644 devops/aws/securetech-public-access.service /etc/systemd/system/securetech-public-access.service
  systemctl daemon-reload
  systemctl enable securetech-public-access.service
  echo "Public application available at $PUBLIC_URL"
fi
