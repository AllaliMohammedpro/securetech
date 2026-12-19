#!/usr/bin/env bash
set -euo pipefail
: "${RELEASE_DIR:?Set the release directory}"
: "${RELEASE_SHA:?Set the release SHA}"
[[ "$RELEASE_SHA" =~ ^[a-f0-9]{40}$ ]] || exit 1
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
set -a
source /opt/securetech/secrets/runtime.env
set +a
export BACKEND_IMAGE="securetech-backend:$RELEASE_SHA"
export FRONTEND_IMAGE="securetech-frontend:$RELEASE_SHA"
docker load -i backend.tar >/dev/null
docker load -i frontend.tar >/dev/null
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
"${compose[@]}" config --quiet
"${compose[@]}" up -d
"${compose[@]}" exec -T frontend nginx -s reload
bash devops/scripts/check-staging.sh
python3 devops/scripts/check-monitoring.py
ln -sfn "$RELEASE_DIR" /opt/securetech/current
