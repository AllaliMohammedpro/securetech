#!/usr/bin/env bash
set -euo pipefail
umask 077
if [[ $# -ne 3 || ! "$2" =~ ^[a-f0-9]{64}$ ]]; then
  echo 'Usage: bash run-mobsf-audit.sh APK SHA256 NEW_PRIVATE_DIRECTORY' >&2
  exit 2
fi
ci=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
apk=$(realpath -- "$1")
expected=$2
mkdir -- "$3"
out=$(realpath -- "$3")
started=$SECONDS
image=$(PYTHONPATH="$ci" python3 -c 'from mobsf_evidence import IMAGE; print(IMAGE)')
container=
trap 'rm -f -- "$out/mobsf.env"; if [[ -n "$container" ]]; then docker rm -fv "$container" >/dev/null; fi' EXIT

printf '%s  %s\n' "$expected" "$apk" | sha256sum -c -
# Reuse only the exact pinned image. A fresh runner pulls that same digest if needed.
format='{{.Id}} {{.Os}}/{{.Architecture}}'
if ! image_metadata=$(docker image inspect "$image" --format "$format" 2>/dev/null); then
  docker pull --platform linux/amd64 "$image"
  image_metadata=$(docker image inspect "$image" --format "$format")
fi
if [[ ! "$image_metadata" =~ ^(sha256:[a-f0-9]{64})\ linux/amd64$ ]]; then
  echo 'The pinned MobSF image must be present for linux/amd64.' >&2
  exit 1
fi
expected_image=${BASH_REMATCH[1]}
printf 'MOBSF_API_KEY=%s\n' "$(openssl rand -hex 32)" > "$out/mobsf.env"
container=$(docker run -d --pull never --platform linux/amd64 --network none \
  --cap-drop ALL --security-opt no-new-privileges=true --env-file "$out/mobsf.env" \
  -e MOBSF_VT_ENABLED=0 -e MOBSF_VT_UPLOAD=0 -e MOBSF_DOMAIN_MALWARE_SCAN=0 "$image")
rm -f -- "$out/mobsf.env"
[[ $(docker inspect --format '{{.HostConfig.NetworkMode}} {{.Image}}' "$container") == "none $expected_image" ]]
docker exec -i "$container" sh -c 'umask 077; cat > /tmp/SecureTech-audit.apk' < "$apk"
docker exec -i "$container" python - "$expected" < "$ci/mobsf-in-container.py"
docker exec "$container" cat /tmp/mobsf-report.json > "$out/mobsf-report.json"
docker exec "$container" cat /tmp/mobsf-report.pdf > "$out/mobsf-report.pdf"
printf '%s\n' "$((SECONDS - started))" > "$out/duration-seconds"
printf 'none\n%s\n' "$image" > "$out/isolation.txt"
