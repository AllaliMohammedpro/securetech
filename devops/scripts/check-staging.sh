#!/usr/bin/env bash
set -euo pipefail

url="http://127.0.0.1:${STAGING_PORT:-18080}"
python=python3
if ! command -v "$python" >/dev/null; then
  python=python
  command -v "$python" >/dev/null || { echo 'Python requis pour vérifier le JSON.' >&2; exit 1; }
fi
for ((attempt=1; attempt<=30; attempt++)); do
  if payload=$(curl --fail --silent --max-time 3 "$url/api/public/ping") &&
    "$python" -c 'import json,sys; data=json.load(sys.stdin); sys.exit(not (data.get("status") == "UP" and data.get("service") == "securetech-backend"))' <<< "$payload"; then
    for path in / /login; do
      page=$(curl --fail --silent --show-error --max-time 5 "$url$path")
      [[ "$page" == *'<div id="root">'* ]] || { echo "Page React absente : $path" >&2; exit 1; }
    done
    echo 'Staging OK : page React, navigation directe et API via Nginx.'
    exit 0
  fi
  sleep 2
done
echo 'Le backend ne répond pas correctement à travers Nginx.' >&2
exit 1
