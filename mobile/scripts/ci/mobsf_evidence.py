"""Reduce a private MobSF 4.7.1 scan to validated, allowlisted evidence."""
import hashlib
import json
import re
import subprocess
from collections import Counter
from pathlib import Path

IMAGE = "opensecurity/mobile-security-framework-mobsf@sha256:76298df5a4fbd78e24a098e083249b92b90866ed4612941fa34cd3a830188b9c"
PACKAGE = "com.securetech.audit.f3"
VERSION = "v4.7.1"
LEVELS = ("high", "warning", "info", "secure", "hotspot")
ACTIONABLE = {"critical", "high", "warning"}
SEVERITIES = ACTIONABLE | {"info", "secure", "good", "hotspot"}
RULE = r"[a-z][a-z0-9_]{0,100}"
NATIVE = r"lib/(?:arm64-v8a|x86_64)/[A-Za-z0-9_+.-]+\.so"
NATIVE_CHECKS = ("nx", "pie", "stack_canary", "relocation_readonly", "rpath", "runpath", "fortify", "symbol")
MAX_REPORT_BYTES = 150 * 1024**2


def require(condition, message):
    if not condition:
        raise ValueError(message)


def sha256(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def digest(value):
    return isinstance(value, str) and bool(re.fullmatch("[0-9a-f]{64}", value))


def read_json(path, size=MAX_REPORT_BYTES):
    require(0 < path.stat().st_size <= size, "invalid JSON file size")
    return json.loads(path.read_text())


def save_json(path, data):
    path.write_text(json.dumps(data, indent=2, sort_keys=True) + "\n")


def fingerprint(text):
    require(isinstance(text, str) and bool(text), "invalid finding descriptor")
    return hashlib.sha256(text.encode()).hexdigest()


def findings(report):
    counts = Counter()

    def add(key, severity, count=1):
        require(severity in SEVERITIES and type(count) is int and count > 0, "invalid MobSF finding")
        if severity in ACTIONABLE:
            counts[f"{severity}:{key}"] += count

    def add_rule(section, rule, severity, count=1):
        require(bool(re.fullmatch(RULE, rule)), "unexpected MobSF rule identifier")
        add(f"{section}:{rule}", severity, count)

    for row in report["manifest_analysis"]["manifest_findings"]:
        # Include the component in the comparison, without publishing it.
        add_rule("manifest", row["rule"], row["severity"])
        add(f'manifest-component:{fingerprint(row["rule"] + "|" + str(row["component"]))}', row["severity"])
    for section in ("code_analysis", "js_analysis"):
        for rule, row in report[section]["findings"].items():
            require(isinstance(row["files"], dict), "invalid MobSF source locations")
            add_rule(section, rule, row["metadata"]["severity"], max(1, len(row["files"])))
    for row in report["certificate_analysis"]["certificate_findings"]:
        require(isinstance(row, list) and len(row) == 3, "invalid certificate finding")
        add(f"certificate:{fingerprint(row[1])}", row[0])
    for row in report["network_security"]["network_findings"]:
        add(f'network:{fingerprint(json.dumps(row["scope"], sort_keys=True))}', row["severity"])

    libraries = report["binary_analysis"]
    require(isinstance(libraries, list) and bool(libraries), "missing native analysis")
    seen = set()
    for library in libraries:
        name = library["name"]
        require(bool(re.fullmatch(NATIVE, name)) and name not in seen, "invalid native library identifier")
        seen.add(name)
        for check in NATIVE_CHECKS:
            add(f"native:{name}:{check}", library[check]["severity"])

    for level in ("high", "warning", "hotspot"):
        for row in report["appsec"][level]:
            # Use a fingerprint of stable finding labels. Descriptions and snippets remain private.
            counts[f'appsec:{level}:{fingerprint(row["section"] + "|" + row["title"])}'] += 1
    if "critical" in report["appsec"]:
        for row in report["appsec"]["critical"]:
            counts[f'critical:appsec:{fingerprint(row["section"] + "|" + row["title"])}'] += 1
    apkid = report["apkid"]
    require(isinstance(apkid, dict) and bool(apkid), "missing APKID analysis")
    for member, labels in apkid.items():
        require(bool(re.fullmatch(r"[0-9a-f]{32}\.apk|classes[0-9]*\.dex", member))
                and isinstance(labels, dict), "invalid APKID result")
        category = "apk" if member.endswith(".apk") else member
        for rule, entries in labels.items():
            require(bool(re.fullmatch(RULE, rule)) and isinstance(entries, list), "invalid APKID rule")
            for entry in entries:
                counts[f"apkid:{category}:{rule}:{fingerprint(entry)}"] += 1
    return dict(sorted(counts.items()))


def pdf_metadata(path, apk_hash):
    require(0 < path.stat().st_size <= MAX_REPORT_BYTES, "invalid PDF file size")
    with path.open("rb") as pdf:
        require(pdf.read(5) == b"%PDF-", "invalid PDF header")
    info = subprocess.check_output(["pdfinfo", path], text=True, stderr=subprocess.DEVNULL, timeout=40)
    pages = re.search(r"(?m)^Pages:\s+([1-9]\d*)\s*$", info)
    require(pages is not None, "invalid PDF page count")
    front = subprocess.check_output(["pdftotext", "-f", "1", "-l", "2", path, "-"],
                                    text=True, stderr=subprocess.DEVNULL, timeout=40)
    require(apk_hash in front, "PDF does not identify the expected APK")
    grade = re.search(r"(?mi)^Grade:\s*([A-F][+\-]?)\s*$", front)
    require(grade is not None, "PDF grade unavailable")
    return {"sha256": sha256(path), "pages": int(pages[1])}, grade[1]


def summarize(json_path, pdf_path, apk_hash):
    report = read_json(json_path)
    require(digest(apk_hash) and report["sha256"] == apk_hash and report["version"] == VERSION
            and report["package_name"] == PACKAGE and str(report["min_sdk"]) == "34"
            and str(report["target_sdk"]) == "36", "MobSF report does not identify the expected APK")
    hermes = report["js_analysis"]["hermes"]
    require(hermes["detected"] is True and hermes["decompiled"] is True, "MobSF Hermes analysis incomplete")
    appsec = report["appsec"]
    require(all(isinstance(appsec[level], list) for level in LEVELS), "invalid MobSF severity lists")
    score = appsec["security_score"]
    trackers = report["trackers"]["detected_trackers"]
    secrets = report["secrets"]
    require(type(score) is int and 0 <= score <= 100 and type(trackers) is int and trackers >= 0
            and isinstance(secrets, list), "invalid MobSF overview")
    pdf, grade = pdf_metadata(pdf_path, apk_hash)
    return {
        "version": VERSION, "apkSha256": apk_hash, "jsonSha256": sha256(json_path), "pdf": pdf,
        "score": score, "grade": grade, "counts": {level: len(appsec[level]) for level in LEVELS},
        "nativeLibraries": len(report["binary_analysis"]), "secretCandidates": len(secrets),
        "trackers": trackers, "hermesDecompiled": True, "findings": findings(report),
    }
