"""Verify same-attempt Android build and MobSF evidence and decide the release verdict."""
import argparse
import json
import os
import re
import subprocess
import sys
from pathlib import Path

from mobsf_evidence import (IMAGE, LEVELS, PACKAGE, VERSION, digest, read_json,
                            require, save_json, sha256, summarize)
from quality_gate import current_context

BASELINE = Path(__file__).with_name("mobsf-f3-baseline.json")
LOCKFILE = BASELINE.parents[2] / "package-lock.json"
JOBS = ("mobile-security", "android-audit")
SCHEMA = 2
APK_METADATA = ("sha256", "bytes", "certificateSha256", "durationSeconds", "knownExpoRouterLoopbackLiteral")
REQUIRED_POLICY = {
    "result": "pass", "package": PACKAGE, "minSdk": 34, "targetSdk": 36,
    "signature": "verified-v3-or-newer", "debuggable": False, "cleartext": False,
    "backup": False, "trustAnchors": "system-only", "bundle": "hermes-embedded",
    "permissions": "allowlist-verified", "exports": "allowlist-verified",
    "bundleSecrets": "gitleaks-pass", "laboratoryMarkers": "verified",
}
FINDING_ID = re.compile(r"[A-Za-z0-9_+./:-]{1,240}")
MAX_EVIDENCE_BYTES = 1024 * 1024


def load(path):
    return read_json(path, MAX_EVIDENCE_BYTES)


def verify_amount(value, minimum=0):
    return type(value) is int and value >= minimum


def validate_policy(policy):
    for key, expected in REQUIRED_POLICY.items():
        actual = policy[key]
        require(type(actual) is type(expected) and actual == expected, f"APK check failed: {key}")
    require(digest(policy["sha256"]) and digest(policy["certificateSha256"])
            and verify_amount(policy["bytes"], 1) and verify_amount(policy["durationSeconds"])
            and type(policy["knownExpoRouterLoopbackLiteral"]) is bool, "invalid APK metadata")


def validate_build(evidence, context):
    require(evidence["context"] == context, "build belongs to a different revision or attempt")
    require(type(evidence["schema"]) is int and evidence["schema"] == SCHEMA and evidence["lockfileSha256"] == sha256(LOCKFILE),
            "invalid build schema or mobile lockfile digest")
    validate_policy(evidence["apk"])


def validate_report(report):
    require(report["version"] == VERSION and digest(report["apkSha256"]) and digest(report["jsonSha256"])
            and digest(report["pdf"]["sha256"]) and verify_amount(report["pdf"]["pages"], 1),
            "invalid MobSF report metadata")
    require(verify_amount(report["score"]) and report["score"] <= 100
            and bool(re.fullmatch(r"[A-F][+\-]?", report["grade"]))
            and set(report["counts"]) == set(LEVELS)
            and all(verify_amount(count) for count in report["counts"].values())
            and verify_amount(report["nativeLibraries"], 1) and verify_amount(report["trackers"])
            and verify_amount(report["secretCandidates"]) and report["hermesDecompiled"] is True,
            "invalid MobSF overview")
    rules = report["findings"]
    require(isinstance(rules, dict) and all(isinstance(key, str) and FINDING_ID.fullmatch(key)
                                           and verify_amount(count, 1) for key, count in rules.items()),
            "invalid MobSF findings")
    for level in ("high", "warning", "hotspot"):
        count = sum(count for key, count in rules.items() if key.startswith(f"appsec:{level}:"))
        require(count == report["counts"][level], "inconsistent MobSF findings summary")


def compare(report, baseline):
    validate_report(baseline)
    require(baseline["image"] == IMAGE, "invalid F3 baseline image")
    old = baseline["findings"]
    current = report["findings"]
    changes = {
        "newOrIncreased": {key: count - old.get(key, 0) for key, count in current.items() if count > old.get(key, 0)},
        "removedOrLowered": {key: count - current.get(key, 0) for key, count in old.items() if count > current.get(key, 0)},
        "unchanged": {key: count for key, count in current.items() if count == old.get(key)},
    }
    failures = []
    if report["counts"]["high"] > 0:
        failures.append("MobSF reports a high-severity application finding.")
    if changes["newOrIncreased"]:
        failures.append("New or increased MobSF findings require human review.")
    if any(report["counts"][level] > baseline["counts"][level] for level in ("warning", "hotspot")):
        failures.append("MobSF warning or hotspot count increased.")
    for key in ("secretCandidates", "trackers"):
        if report[key] > baseline[key]:
            failures.append(f"MobSF {key} increased and require review.")
    if report["nativeLibraries"] < baseline["nativeLibraries"]:
        failures.append("MobSF analyzed fewer native libraries than the F3 baseline.")
    return changes, failures


def compare_scan(build, scan, context, baseline):
    validate_build(build, context)
    require(type(scan["schema"]) is int and scan["schema"] == SCHEMA and scan["context"] == context,
            "scan belongs to a different revision or attempt")
    require(scan["image"] == IMAGE and scan["network"] == "none"
            and verify_amount(scan["durationSeconds"]), "invalid scan isolation evidence")
    report = scan["report"]
    validate_report(report)
    require(scan["inputSha256"] == build["apk"]["sha256"] == report["apkSha256"],
            "build, scan and report APK digests differ")
    changes, failures = compare(report, baseline)
    return {"schema": SCHEMA, "context": context, "apkSha256": report["apkSha256"],
            "baselineSha256": baseline["apkSha256"], "changes": changes, "failures": failures}


def verify(mobile, build, scan, comparison, needs, context, baseline):
    failures = [f"Required job {job} did not succeed." for job in JOBS
                if needs.get(job, {}).get("result") != "success"]
    mobile_verdict = mobile["verdict"]
    mobile_failures = mobile["failures"]
    require(mobile["revision"] == context["revision"] and mobile_verdict in ("PASS", "FAIL")
            and isinstance(mobile_failures, list) and all(isinstance(item, str) and item for item in mobile_failures)
            and (mobile_verdict == "PASS") == (not mobile_failures),
            "invalid Mobile Security Gate proof or revision")
    if mobile_verdict == "FAIL":
        failures.append("Mobile Security Gate reported FAIL.")
    expected = compare_scan(build, scan, context, baseline)
    require(json.dumps(comparison, sort_keys=True) == json.dumps(expected, sort_keys=True),
            "published F3 comparison differs from the release gate calculation")
    return failures + expected["failures"], expected["changes"]


def write_verdict(output, context, failures, comparison=None, scan=None, build=None):
    output.mkdir(parents=True, exist_ok=True)
    verdict = "FAIL" if failures else "PASS"
    result = {"context": context, "verdict": verdict, "failures": failures}
    markdown = ["# Release Security Gate", "", f"**{verdict}**"]
    if failures:
        markdown.extend(["", *[f"- {item}" for item in failures]])
    if comparison is not None:
        report = scan["report"]
        baseline = load(BASELINE)
        result.update(sha256=build["apk"]["sha256"], certificateSha256=build["apk"]["certificateSha256"],
                      lockfileSha256=build["lockfileSha256"],
                      mobSF={"baselineScore": baseline["score"], "score": report["score"],
                             "baselineGrade": baseline["grade"], "grade": report["grade"],
                             "baselineCounts": baseline["counts"], "counts": report["counts"],
                             "changes": comparison})
        markdown.extend(["", f"APK SHA-256: `{result['sha256']}`",
                         f"MobSF score: {baseline['score']} → {report['score']} / 100",
                         f"Grade: {baseline['grade']} → {report['grade']}",
                         f"High: {baseline['counts']['high']} → {report['counts']['high']}",
                         f"Warning: {baseline['counts']['warning']} → {report['counts']['warning']}",
                         "", "Changed finding identifiers are available in the sanitized JSON."])
        markdown.extend(f"- {label}: {len(items)}" for label, items in comparison.items())
    save_json(output / "release-summary.json", result)
    (output / "release-summary.md").write_text("\n".join(markdown) + "\n")
    print(f"Release Security Gate: {verdict}")
    return int(bool(failures))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    for command, names in {
        "build-evidence": ("policy", "apk", "output"),
        "scan-evidence": ("build", "apk", "raw", "output"),
        "compare-f3": ("build", "scan", "output"),
        "gate": ("mobile", "build", "scan", "comparison", "output"),
    }.items():
        cli = commands.add_parser(command)
        for name in names:
            cli.add_argument(name, type=Path)
    args = parser.parse_args()
    context = {}
    failures = []
    try:
        context = current_context()
        if args.command == "build-evidence":
            policy = load(args.policy)
            validate_policy(policy)
            require(sha256(args.apk) == policy["sha256"] and args.apk.stat().st_size == policy["bytes"],
                    "APK differs from verified build output")
            apk_policy = {key: policy[key] for key in (*REQUIRED_POLICY, *APK_METADATA)}
            save_json(args.output, {"schema": SCHEMA, "context": context, "apk": apk_policy,
                                    "lockfileSha256": sha256(LOCKFILE)})
        elif args.command == "scan-evidence":
            build = load(args.build)
            validate_build(build, context)
            isolation = (args.raw / "isolation.txt").read_text().splitlines()
            require(isolation == ["none", IMAGE], "missing offline container evidence")
            apk_hash = sha256(args.apk)
            require(apk_hash == build["apk"]["sha256"] and args.apk.stat().st_size == build["apk"]["bytes"],
                    "the scanned APK differs from the verified build output")
            report = summarize(args.raw / "mobsf-report.json", args.raw / "mobsf-report.pdf", apk_hash)
            save_json(args.output, {"schema": SCHEMA, "context": context, "image": IMAGE, "network": "none",
                                    "inputSha256": apk_hash, "report": report,
                                    "durationSeconds": int((args.raw / "duration-seconds").read_text())})
        elif args.command == "compare-f3":
            build, scan = (load(path) for path in (args.build, args.scan))
            baseline = load(BASELINE)
            comparison = compare_scan(build, scan, context, baseline)
            save_json(args.output, comparison)
            print(f"MobSF F3 baseline: {baseline['score']} → {scan['report']['score']} / 100")
            for label, findings in comparison["changes"].items():
                print(f"{label}: {len(findings)}")
        else:
            needs = json.loads(os.environ.get("MOBILE_RELEASE_NEEDS", "{}"))
            failures = [f"Required job {job} did not succeed." for job in JOBS
                        if needs.get(job, {}).get("result") != "success"]
            if os.environ.get("MOBILE_RELEASE_GATE_TESTS") != "success":
                failures.append("Release Security Gate tests did not succeed.")
            if os.environ.get("MOBILE_RELEASE_DOWNLOADS") != "success success":
                return write_verdict(args.output, context, failures + ["A required evidence download did not succeed."])
            mobile, build, scan, supplied = (load(path) for path in
                                              (args.mobile, args.build, args.scan, args.comparison))
            verdict_failures, comparison = verify(mobile, build, scan, supplied, needs, context, load(BASELINE))
            return write_verdict(args.output, context, list(dict.fromkeys(failures + verdict_failures)),
                                 comparison, scan, build)
    except (ValueError, KeyError, OSError, TypeError, AttributeError, subprocess.SubprocessError):
        # Error strings from parsed input and third-party tools may contain raw report contents.
        message = "Evidence is missing, invalid or inconsistent. Check the producing job."
        if args.command == "gate":
            return write_verdict(args.output, context, failures + [message])
        print(message, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
