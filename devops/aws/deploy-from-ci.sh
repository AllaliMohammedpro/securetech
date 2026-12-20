#!/usr/bin/env bash
set -euo pipefail
: "${AWS_STAGING_BUCKET:?Configure the private deployment bucket}"
: "${AWS_INSTANCE_ID:?Configure the dedicated EC2 ID}"
: "${GITHUB_SHA:?Missing release SHA}"
[[ "$GITHUB_SHA" =~ ^[a-f0-9]{40}$ ]] || exit 1
[[ "$AWS_INSTANCE_ID" =~ ^i-[a-f0-9]+$ ]] || exit 1
[[ "$AWS_STAGING_BUCKET" =~ ^[a-z0-9.-]+$ ]] || exit 1
[[ "${STAGING_MODE:-offline}" =~ ^(offline|cloud)$ ]] || exit 1
[[ "${PUBLIC_ACCESS:-false}" =~ ^(true|false)$ ]] || exit 1
git archive --format=tar -o images/source.tar HEAD compose.v4.yml compose.ec2.yml compose.public.yml devops
tar -czf release.tgz -C images backend.tar frontend.tar edge.tar source.tar
export RELEASE_DIGEST
RELEASE_DIGEST=$(sha256sum release.tgz | cut -d ' ' -f 1)
aws s3 cp release.tgz "s3://$AWS_STAGING_BUCKET/previews/$GITHUB_SHA/bundle.tgz" --only-show-errors
python3 - <<'PY'
import json
import os
import shlex
from pathlib import Path
sha = os.environ['GITHUB_SHA']
bucket = os.environ['AWS_STAGING_BUCKET']
release = '/opt/securetech/releases/' + sha
commands = [
    'set -eu', 'cloud-init status --wait', f'mkdir -p {release}', f'cd {release}',
    f'aws s3 cp s3://{bucket}/previews/{sha}/bundle.tgz bundle.tgz --only-show-errors',
    f'echo "{os.environ["RELEASE_DIGEST"]}  bundle.tgz" | sha256sum -c -',
    'tar -xzf bundle.tgz', 'tar -xf source.tar',
    f'RELEASE_DIR={release} RELEASE_SHA={sha} STAGING_MODE={os.environ.get("STAGING_MODE", "offline")} '
    'FIREBASE_PROJECT_ID=securitetech FIREBASE_CREDENTIALS_FILE=/opt/securetech/secrets/firebase.json '
    f'PUBLIC_ACCESS={os.environ.get("PUBLIC_ACCESS", "false")} '
    f'PUBLIC_HOST={shlex.quote(os.environ.get("PUBLIC_HOST", ""))} '
    'PUBLIC_URL=http://127.0.0.1:18080 bash devops/aws/apply-release.sh',
]
Path('ssm-parameters.json').write_text(json.dumps({'commands': commands, 'executionTimeout': ['1200']}))
PY
command_id=$(aws ssm send-command --instance-ids "$AWS_INSTANCE_ID" --document-name AWS-RunShellScript \
  --parameters file://ssm-parameters.json --comment "SecureTech release $GITHUB_SHA" --query Command.CommandId --output text)
for ((attempt=1; attempt<=90; attempt++)); do
  if ! status=$(aws ssm get-command-invocation --command-id "$command_id" --instance-id "$AWS_INSTANCE_ID" --query Status --output text); then
    sleep 10
    continue
  fi
  case "$status" in
    Success) echo "EC2 deployment verified ($STAGING_MODE)."; exit 0 ;;
    Failed|Cancelled|TimedOut|Cancelling) echo "::error::EC2 deployment $status. Inspect SSM command $command_id."; exit 1 ;;
  esac
  sleep 10
done
echo '::error::EC2 verification timed out.'
exit 1
