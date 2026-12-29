#!/usr/bin/env bash
set -euo pipefail
umask 077

if [[ $# -lt 2 || $# -gt 3 ]]; then
  echo "Usage: bash build-audit-apk.sh {prepare|compile|sign|verify} PRIVATE_DIRECTORY [GITLEAKS]" >&2
  exit 2
fi
phase=$1
ci=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
root=$(git -C "$ci" rev-parse --show-toplevel)
if [[ "$phase" == prepare ]]; then mkdir -- "$2"; fi
output=$(realpath -e -- "$2")
work="$output/project"

: "${ANDROID_HOME:?Set ANDROID_HOME to the Android SDK directory}"
: "${JAVA_HOME:?Set JAVA_HOME to a Java 17 JDK}"
export PATH="$JAVA_HOME/bin:$PATH"
tools="$ANDROID_HOME/build-tools/37.0.0"

for name in "${!EXPO_PUBLIC_@}"; do unset "$name"; done
export CI=1 EXPO_NO_DOTENV=1 EXPO_OFFLINE=1 EXPO_NO_TELEMETRY=1

cd "$root"
if [[ "$phase" != prepare ]]; then
  test "$(cat "$output/revision")" = "$(git rev-parse HEAD)"
  cmp "$root/mobile/package-lock.json" "$work/package-lock.json"
fi

case "$phase" in
  prepare)
    [[ $(node -p 'process.versions.node') == 24.24.0 ]]
    [[ $(java -version 2>&1) == *'"17.'* ]]
    for path in platforms/android-37.0 build-tools/37.0.0 ndk/27.1.12297006 cmake/3.22.1; do
      if [[ ! -r "$ANDROID_HOME/$path/source.properties" ]]; then
        echo "Android SDK package missing: $path" >&2
        exit 1
      fi
    done

    if [[ "${GITHUB_ACTIONS:-}" == true ]] && ! git diff --quiet HEAD -- mobile/package-lock.json; then
      echo 'The mobile lockfile differs from the workflow revision.' >&2
      exit 1
    fi
    date +%s > "$output/started"
    mkdir "$work"
    git archive HEAD mobile | tar -x --exclude='mobile/package-lock.json' --strip-components=1 -C "$work"
    cp -- mobile/package-lock.json "$work/package-lock.json"
    cd "$work"
    npm ci --include=dev --no-audit --no-fund
    template="$output/expo-template.tgz"
    if [[ -n "${MOBILE_AUDIT_EXPO_TEMPLATE:-}" ]]; then
      cp -- "$MOBILE_AUDIT_EXPO_TEMPLATE" "$template"
    else
      curl --proto '=https' --proto-redir '=https' --fail --silent --show-error --location --retry 2 \
        'https://registry.npmjs.org/expo-template-bare-minimum/-/expo-template-bare-minimum-58.0.40.tgz' \
        --output "$template"
    fi
    printf '%s  %s\n' ae6ee819dd6d59016ff37668b2f393603691959b5063184e76a82883a84e0d56 "$template" | sha256sum -c -
    python3 "$ci/prepare-audit-android.py" "$work" expo
    node node_modules/expo/bin/cli prebuild --platform android --no-install --template "$template"
    python3 "$ci/prepare-audit-android.py" "$work" native
    git -C "$root" rev-parse HEAD > "$output/revision"
    ;;

  compile)
    cd "$work/android"
    printf '%s  %s\n' b3a875ddc1f044746e1b1a55f645584505f4a10438c1afea9f15e92a7c42ec13 \
      gradle/wrapper/gradle-wrapper.jar | sha256sum -c -
    gradle_options=()
    if [[ "${MOBILE_AUDIT_GRADLE_OFFLINE:-0}" == 1 ]]; then gradle_options+=(--offline); fi
    ./gradlew "${gradle_options[@]}" --no-daemon --no-parallel --max-workers=2 --console=plain \
      -Pandroid.minSdkVersion=34 -PreactNativeArchitectures=x86_64,arm64-v8a :app:assembleRelease </dev/null
    ;;

  sign)
    pass="$output/signing.pass"
    key="$output/audit-signing.p12"
    trap 'rm -f -- "$pass" "$key" "$output/aligned.apk"' EXIT
    openssl rand -hex 32 > "$pass"
    keytool -genkeypair -noprompt -storetype PKCS12 -keystore "$key" -storepass:file "$pass" \
      -alias securetech-ci-audit -keyalg RSA -keysize 3072 -sigalg SHA256withRSA \
      -validity 365 -dname 'CN=SecureTech CI Audit'
    cert=$(keytool -exportcert -storetype PKCS12 -keystore "$key" -storepass:file "$pass" \
      -alias securetech-ci-audit | sha256sum)
    "$tools/zipalign" -f -P 16 4 "$work/android/app/build/outputs/apk/release/app-release-unsigned.apk" "$output/aligned.apk"
    "$tools/apksigner" sign --ks "$key" --ks-key-alias securetech-ci-audit --ks-pass "file:$pass" \
      --v4-signing-enabled false --out "$output/SecureTech-audit.apk" "$output/aligned.apk"
    printf '%s\n' "${cert%% *}" > "$output/certificate.sha256"
    ;;

  verify)
    gitleaks=$(realpath -e -- "${3:?Pass the verified Gitleaks executable}")
    test -x "$gitleaks"
    cert=$(cat "$output/certificate.sha256")
    python3 "$ci/check-android-apk.py" "$output/SecureTech-audit.apk" \
      --build-tools "$tools" --gitleaks "$gitleaks" --package com.securetech.audit.f3 \
      --cert-sha256 "$cert" --min-sdk 34 --target-sdk 36 > "$output/apk-policy.json"
    python3 - "$output/apk-policy.json" "$cert" "$(( $(date +%s) - $(cat "$output/started") ))" <<'PY'
import json
import sys
from pathlib import Path

path = Path(sys.argv[1])
evidence = json.loads(path.read_text())
evidence.update(certificateSha256=sys.argv[2], durationSeconds=int(sys.argv[3]))
path.write_text(json.dumps(evidence, indent=2, sort_keys=True) + "\n")
print(f"APK verified, SHA-256 {evidence['sha256']}, {evidence['bytes']} bytes.")
PY
    ;;

  *)
    echo 'Unknown audit build phase.' >&2
    exit 2
    ;;
esac
