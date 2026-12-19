#!/usr/bin/env bash
set -euo pipefail
dnf install -y docker python3 git
systemctl enable --now docker amazon-ssm-agent
install -d -m 0755 /usr/local/lib/docker/cli-plugins
work=$(mktemp -d)
trap 'rm -f "$work/docker-compose-linux-x86_64" "$work/docker-compose-linux-x86_64.sha256"; rmdir "$work"' EXIT
cd "$work"
url=https://github.com/docker/compose/releases/download/v5.0.2
curl --fail --location --retry 3 "$url/docker-compose-linux-x86_64" -o docker-compose-linux-x86_64
curl --fail --location --retry 3 "$url/docker-compose-linux-x86_64.sha256" -o docker-compose-linux-x86_64.sha256
sha256sum --check docker-compose-linux-x86_64.sha256
install -m 0755 docker-compose-linux-x86_64 /usr/local/lib/docker/cli-plugins/docker-compose
install -d -m 0700 /opt/securetech/secrets
install -d -m 0755 /opt/securetech/releases
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile swap swap defaults 0 0' >> /etc/fstab
fi
docker compose version
