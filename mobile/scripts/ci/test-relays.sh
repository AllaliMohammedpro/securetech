#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname -- "${BASH_SOURCE[0]}")/../.."

tls_dir="$(mktemp -d)"
trap 'rm -rf -- "$tls_dir"' EXIT

openssl req -x509 -newkey rsa:2048 -noenc -days 1 -subj '/CN=SecureTech CI test CA' \
  -addext 'basicConstraints=critical,CA:TRUE' -addext 'keyUsage=critical,keyCertSign' \
  -keyout "$tls_dir/ca.key" -out "$tls_dir/ca.pem" 2>"$tls_dir/openssl.log" ||
  { echo "Could not create the ephemeral test CA." >&2; exit 1; }

openssl req -new -newkey rsa:2048 -noenc -subj '/CN=127.0.0.1' \
  -addext 'subjectAltName=IP:127.0.0.1' -addext 'extendedKeyUsage=serverAuth' \
  -keyout "$tls_dir/server.key" -out "$tls_dir/server.csr" 2>"$tls_dir/openssl.log" ||
  { echo "Could not create the ephemeral server key." >&2; exit 1; }

openssl x509 -req -in "$tls_dir/server.csr" -CA "$tls_dir/ca.pem" -CAkey "$tls_dir/ca.key" \
  -CAcreateserial -days 1 -copy_extensions copy -out "$tls_dir/server.pem" 2>"$tls_dir/openssl.log" ||
  { echo "Could not sign the ephemeral server certificate." >&2; exit 1; }

SECURETECH_TLS_DIR="$tls_dir" node --test scripts/status-relay.test.mjs scripts/session-https-relay.test.mjs
