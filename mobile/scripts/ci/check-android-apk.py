"""Check the manifest, signing and bundle of the offline Android audit APK."""

import argparse
from hashlib import file_digest
import json
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory
from xml.etree.ElementTree import Element, SubElement
from zipfile import BadZipFile, ZipFile


ANDROID_NS = "http://schemas.android.com/apk/res/android:"
COMPONENTS = {"activity", "activity-alias", "provider", "receiver", "service"}
BACKUP_DOMAINS = {
    "root", "file", "database", "sharedpref", "external",
    "device_root", "device_file", "device_database", "device_sharedpref",
}
BUNDLE = "assets/index.android.bundle"
LAB_MARKERS = re.compile(
    rb"EXPO_PUBLIC_(?:HTTPS_PROBE_URL|API_URL|AUTH_API_ORIGIN|AUTH_WEB_ORIGIN)|SecureTech-CA-test|"
    rb"https?://(?:localhost:[0-9]+|(?:127|10)\.[0-9.]+|192\.168\.[0-9.]+|"
    rb"172\.(?:1[6-9]|2[0-9]|3[01])\.[0-9.]+|169\.254\.[0-9.]+|\[::1\])(?::[0-9]+)?",
    re.IGNORECASE,
)


def require(condition, message):
    if not condition:
        raise ValueError(message)


def tool(*args):
    return subprocess.run(args, check=True, encoding="utf-8", capture_output=True).stdout


def xml_tree(dump):
    stack = [(-1, Element("document"))]
    for line in dump.splitlines():
        field = line.lstrip()
        depth = len(line) - len(field)
        if field.startswith("E: "):
            while stack[-1][0] >= depth:
                stack.pop()
            name = field[3:].split()[0]
            stack.append((depth, SubElement(stack[-1][1], name)))
        elif field.startswith("A: "):
            name, value = field[3:].split("=", 1)
            name = name.split("(", 1)[0].removeprefix(ANDROID_NS)
            match = re.match(r'"([^"]*)"', value)
            stack[-1][1].set(name, match[1] if match else value)
    require(len(stack[0][1]) == 1, "AAPT2 output has no single XML root")
    return stack[0][1][0]


def inspect_manifest(manifest, package, min_sdk, target_sdk):
    require(manifest.tag == "manifest" and manifest.get("package") == package, "unexpected package")
    sdk = manifest.find("uses-sdk")
    require(sdk is not None and sdk.get("minSdkVersion") == str(min_sdk)
            and sdk.get("targetSdkVersion") == str(target_sdk), "unexpected SDK targets")

    internal = f"{package}.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION"
    allowed = {"android.permission.INTERNET", "android.permission.VIBRATE", internal}
    permissions = {row.get("name") for row in manifest if row.tag.startswith("uses-permission")}
    require(permissions == allowed, "unexpected permissions")
    declaration = manifest.find(f"permission[@name='{internal}']")
    require(declaration is not None and int(declaration.get("protectionLevel", "0"), 0) == 2,
            "internal permission is not restricted to the signing certificate")

    application = manifest.find("application")
    require(application is not None, "application element missing")
    require(application.get("debuggable", "false") == "false", "debuggable APK")
    for setting in ("allowBackup", "fullBackupContent", "usesCleartextTraffic"):
        require(application.get(setting) == "false", f"{setting} is not explicitly disabled")

    exports = {
        (element.tag, element.get("name"), element.get("permission"))
        for element in application
        if element.tag in COMPONENTS and element.get("exported") == "true"
    }
    require(exports == {
        ("activity", f"{package}.MainActivity", None),
        ("receiver", "androidx.profileinstaller.ProfileInstallReceiver", "android.permission.DUMP"),
    }, "unexpected exported components")
    return application


def resource_path(resources, reference):
    require(reference and re.fullmatch(r"@0x[0-9a-f]+", reference), "missing XML resource reference")
    sections = re.split(r"(?m)^\s+resource ", resources)
    block = next((section for section in sections if section.startswith(reference[1:] + " ")), "")
    files = re.findall(r"\(file\) (res/\S+\.xml) type=XML", block)
    require(len(files) == 1, "expected one XML resource without configuration variants")
    return files[0]


def inspect_network(network):
    require(network.tag == "network-security-config" and len(network) == 1,
            "unexpected network overrides")
    base = network.find("base-config")
    anchors = network.findall("base-config/trust-anchors/certificates")
    require(base is not None and base.get("cleartextTrafficPermitted") == "false"
            and len(anchors) == 1 and anchors[0].attrib == {"src": "system"},
            "network policy must reject cleartext and trust only system CAs")


def inspect_backup(backup):
    require(backup.tag == "data-extraction-rules" and len(backup) == 2,
            "unexpected backup configuration")
    for rule in ("cloud-backup", "device-transfer"):
        node = backup.find(rule)
        require(node is not None and all(row.tag == "exclude" and row.get("path") == "." for row in node)
                and {row.get("domain") for row in node} == BACKUP_DOMAINS, f"incomplete {rule} exclusions")


def check_apk(args):
    aapt = args.build_tools / "aapt2"
    signature = tool(args.build_tools / "apksigner", "verify", "--verbose", "--print-certs", args.apk)
    certs = re.findall(r"(?im)^.*Signer[^:\n]*:?.*?certificate SHA-256 digest: ([0-9a-f]{64})$", signature)
    require(certs == [args.cert_sha256.lower()] and "Number of signers: 1" in signature,
            "unexpected signing certificate or number of signers")
    require(
        "Verified using v3 scheme (APK Signature Scheme v3): true" in signature
        or "Verified using v3.1 scheme (APK Signature Scheme v3.1): true" in signature,
        "expected APK signature v3 or v3.1",
    )
    tool(args.build_tools / "zipalign", "-c", "-P", "16", "4", args.apk)

    def dump_xml(path):
        return tool(aapt, "dump", "xmltree", "--file", path, args.apk)

    manifest = dump_xml("AndroidManifest.xml")
    application = inspect_manifest(xml_tree(manifest), args.package, args.min_sdk, args.target_sdk)
    resources = tool(aapt, "dump", "resources", args.apk)
    network = dump_xml(resource_path(resources, application.get("networkSecurityConfig")))
    backup = dump_xml(resource_path(resources, application.get("dataExtractionRules")))
    inspect_network(xml_tree(network))
    inspect_backup(xml_tree(backup))

    with ZipFile(args.apk) as archive:
        entries = archive.namelist()
        require(entries.count(BUNDLE) == 1, "missing or duplicate JavaScript bundle")
        require(not any(re.search(r"(^|/)\.env(?:[./]|$)|\.(?:key|pem|cer|crt|p12|pfx|jks|keystore)$", name, re.I)
                        for name in entries), "unexpected environment, certificate or key file")
        bundle = archive.read(BUNDLE)
    require(bundle.startswith(bytes.fromhex("c61fbc03c103191f")), "expected an embedded Hermes bundle")
    markers = set(LAB_MARKERS.findall(bundle))
    router_fallback = b"http://localhost:8081"
    require(not (markers - {router_fallback}), "laboratory URL or configuration marker in bundle")

    with TemporaryDirectory(prefix="securetech-apk-check-") as temporary:
        extracted = Path(temporary)
        raw = extracted / "bundle.hbc"
        raw.write_bytes(bundle)
        strings = tool("strings", "-a", raw)
        raw.unlink()
        (extracted / "bundle-strings.txt").write_text(strings, encoding="utf-8")
        (extracted / "policy.txt").write_text(manifest + network + backup, encoding="utf-8")
        subprocess.run(
            [args.gitleaks, "dir", "--redact=100", "--no-banner", extracted],
            check=True, capture_output=True,
        )

    with args.apk.open("rb") as source:
        return {"result": "pass", "sha256": file_digest(source, "sha256").hexdigest(),
                "bytes": args.apk.stat().st_size, "package": args.package,
                "minSdk": args.min_sdk, "targetSdk": args.target_sdk,
                "signature": "verified-v3-or-newer", "debuggable": False, "cleartext": False,
                "backup": False, "trustAnchors": "system-only", "bundle": "hermes-embedded",
                "permissions": "allowlist-verified", "exports": "allowlist-verified",
                "bundleSecrets": "gitleaks-pass", "laboratoryMarkers": "verified",
                "knownExpoRouterLoopbackLiteral": router_fallback in markers}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("apk", type=Path)
    parser.add_argument("--build-tools", type=Path, required=True)
    parser.add_argument("--gitleaks", type=Path, required=True)
    parser.add_argument("--package", required=True)
    parser.add_argument("--cert-sha256", required=True, help="approved public signing certificate digest")
    parser.add_argument("--min-sdk", type=int, default=34)
    parser.add_argument("--target-sdk", type=int, default=36)
    args = parser.parse_args()
    try:
        require(re.fullmatch(r"[0-9a-fA-F]{64}", args.cert_sha256), "invalid public certificate digest")
        result = check_apk(args)
    except subprocess.CalledProcessError as error:
        tool_name = Path(error.cmd[0]).name
        parser.exit(1, f"APK: FAIL ({tool_name} returned {error.returncode})\n")
    except (OSError, ValueError, BadZipFile) as error:
        parser.exit(1, f"APK: FAIL ({error})\n")
    print(json.dumps(result, sort_keys=True))


if __name__ == "__main__":
    main()
