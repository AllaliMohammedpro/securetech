"""Fail closed on missing, unsuccessful or malformed mobile CI evidence."""

import argparse
import json
import os
from pathlib import Path
import re
import subprocess


JOBS = {
    "code-quality": (("npm-ci", "typescript", "eslint", "relays", "jest"), ("jest",)),
    "gitleaks": (("gitleaks",), ("gitleaks",)),
    "semgrep": (("sast",), ("sast",)),
    "sca": (("audit-preflight", "sca-all", "sca-runtime"), ("sca-all", "sca-runtime")),
}
PACKAGE_NAME = re.compile(r"(?:@[a-z0-9_.-]+/)?[a-z0-9_.-]+")
SEMGREP_RULES = {
    "mobile-no-dynamic-code", "mobile-preserve-tls-verification", "mobile-no-cleartext-fetch",
}
REPORT_ERRORS = (OSError, ValueError, KeyError, TypeError, AttributeError)
SEVERITIES = ("info", "low", "moderate", "high", "critical")


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def read_object(path):
    value = read_json(path)
    if not isinstance(value, dict):
        raise ValueError("expected a JSON object")
    return value


def exit_status(reports, check):
    return int((reports / f"{check}.exit").read_text(encoding="utf-8").strip())


def audit_counts(report):
    if report["auditReportVersion"] != 2 or "error" in report:
        raise ValueError("invalid npm audit format")
    rows = report["vulnerabilities"]
    if not isinstance(rows, dict):
        raise ValueError("invalid vulnerability list")
    counts = dict.fromkeys(SEVERITIES, 0)
    for row in rows.values():
        severity = row["severity"]
        counts[severity] += 1
    declared = report["metadata"]["vulnerabilities"]
    for severity, count in {**counts, "total": len(rows)}.items():
        if type(declared[severity]) is not int or declared[severity] != count:
            raise ValueError("inconsistent severity counts")
    return counts


def check_jest(reports):
    result = read_object(reports / "jest.json")
    passed = (result["numPassedTests"], result["numPassedTestSuites"])
    if (
        result["success"] is not True
        or result["numFailedTests"] != 0
        or result["numFailedTestSuites"] != 0
        or result["wasInterrupted"] is not False
        or any(type(count) is not int or count <= 0 for count in passed)
    ):
        raise ValueError("failed or empty Jest report")
    coverage = (reports / "coverage" / "lcov.info").read_text(encoding="utf-8").splitlines()
    files = [row for row in coverage if row.startswith("SF:")]
    found = [int(row[3:]) for row in coverage if row.startswith("LF:")]
    hit = [int(row[3:]) for row in coverage if row.startswith("LH:")]
    if (not files or coverage.count("end_of_record") != len(files)
            or len(files) != len(found) or len(found) != len(hit)
            or any(not 0 <= h <= f for h, f in zip(hit, found)) or sum(found) == 0):
        raise ValueError("empty or malformed LCOV report")
    return {"tests": passed[0], "suites": passed[1], "linesCovered": sum(hit), "linesTotal": sum(found)}


def check_gitleaks(reports):
    results = read_json(reports / "gitleaks.json")
    if not isinstance(results, list) or any(not isinstance(row["RuleID"], str) for row in results):
        raise ValueError("invalid Gitleaks findings")
    if exit_status(reports, "gitleaks") != (42 if results else 0):
        raise ValueError("Gitleaks exit status does not match report")
    return len(results)


def check_sast(reports):
    report = read_object(reports / "sast.json")
    paths = report["paths"]["scanned"]
    results = report["results"]
    if (report["version"] != "1.190.0" or report["errors"] != [] or not isinstance(results, list)
            or not isinstance(paths, list) or not any(path.endswith((".ts", ".tsx")) for path in paths)
            or any(not isinstance(row["check_id"], str) for row in results)):
        raise ValueError("invalid or incomplete Semgrep report")
    if exit_status(reports, "sast") != int(bool(results)):
        raise ValueError("Semgrep exit status does not match report")
    rules = dict.fromkeys(sorted(SEMGREP_RULES), 0)
    for row in results:
        rules[row["check_id"].rsplit(".", 1)[-1]] += 1
    return {"findings": len(results), "filesScanned": len(paths), "rules": rules}


def check_audit(reports, name):
    raw = read_object(reports / f"{name}.json")
    counts = audit_counts(raw)
    if exit_status(reports, name) != int(counts["critical"] > 0):
        raise ValueError("npm audit exit status does not match report")
    packages = {}
    for package, row in raw["vulnerabilities"].items():
        advisories = {item["source"] for item in row.get("via", [])
                      if isinstance(item, dict) and type(item.get("source")) is int}
        packages[package] = {"severity": row["severity"], "advisories": sorted(advisories)}
    return {"counts": counts, "packages": packages}


def collect(reports, job):
    """Validate raw reports locally and retain only allowlisted fields for upload."""
    checks, names = JOBS[job]
    statuses = {}
    results = {}
    for check in checks:
        try:
            statuses[check] = exit_status(reports, check)
        except (OSError, ValueError):
            statuses[check] = None
    for name in names:
        try:
            checker = {"jest": check_jest, "sast": check_sast, "gitleaks": check_gitleaks}.get(name)
            results[name] = checker(reports) if checker else check_audit(reports, name)
            validate_report(name, results[name])
        except REPORT_ERRORS:
            results[name] = None
    return {"checks": statuses, "reports": results}


def is_count(value):
    return type(value) is int and value >= 0


def validate_report(name, data):
    if name == "gitleaks":
        if not is_count(data):
            raise ValueError("invalid secret count")
        return
    if name == "jest":
        if (
            set(data) != {"tests", "suites", "linesCovered", "linesTotal"}
            or any(not is_count(count) for count in data.values())
            or not data["tests"] >= data["suites"] > 0
            or not 0 <= data["linesCovered"] <= data["linesTotal"]
            or not data["linesTotal"]
        ):
            raise ValueError("invalid test and coverage counts")
        return
    if name == "sast":
        if (
            set(data) != {"findings", "filesScanned", "rules"}
            or not is_count(data["findings"])
            or not is_count(data["filesScanned"]) or not data["filesScanned"]
            or set(data["rules"]) != SEMGREP_RULES
            or not all(is_count(count) for count in data["rules"].values())
            or sum(data["rules"].values()) != data["findings"]
        ):
            raise ValueError("invalid SAST counts")
        return

    if set(data) != {"counts", "packages"}:
        raise ValueError("invalid SCA report")
    counts = dict.fromkeys(SEVERITIES, 0)
    for package, row in data["packages"].items():
        if (
            not PACKAGE_NAME.fullmatch(package)
            or set(row) != {"severity", "advisories"}
            or not isinstance(row["advisories"], list)
            or not all(is_count(number) for number in row["advisories"])
        ):
            raise ValueError("invalid SCA package")
        counts[row["severity"]] += 1
    if not all(is_count(count) for count in data["counts"].values()) or counts != data["counts"]:
        raise ValueError("inconsistent SCA counts")


def evaluate_job(job, proof):
    checks, names = JOBS[job]
    if (
        not isinstance(proof["checks"], dict) or set(proof["checks"]) != set(checks)
        or not isinstance(proof["reports"], dict) or set(proof["reports"]) != set(names)
    ):
        raise ValueError("incomplete job evidence")
    failures = []
    reports = {}
    for check, status in proof["checks"].items():
        # Scan exit codes are checked against their reports below.
        if check not in ("gitleaks", "sast", "sca-all", "sca-runtime") and (
            type(status) is not int or status != 0
        ):
            failures.append(f"{check}: unsuccessful or missing status")
    for name, report in proof["reports"].items():
        try:
            validate_report(name, report)
            if name != "jest":
                expected = (
                    42 * bool(report) if name == "gitleaks"
                    else int(bool(report["findings"] if name == "sast" else report["counts"]["critical"]))
                )
                status = proof["checks"][name]
                if type(status) is not int or status != expected:
                    raise ValueError("inconsistent exit status")
            reports[name] = report
        except REPORT_ERRORS:
            failures.append(f"{name}: evidence missing, failed or invalid")
    if reports.get("gitleaks"):
        failures.append("gitleaks: secrets detected")
    if reports.get("sast", {}).get("findings"):
        failures.append("sast: blocking findings")
    for name in ("sca-all", "sca-runtime"):
        counts = reports.get(name, {}).get("counts", {})
        if counts.get("critical"):
            failures.append(f"{name}: critical vulnerabilities")
        if name == "sca-runtime" and counts.get("high"):
            failures.append(f"{name}: high vulnerabilities")
    return failures, reports


def current_context():
    revision = subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
    if os.environ.get("GITHUB_SHA", revision) != revision:
        raise ValueError("checkout does not match the workflow revision")
    return {
        "revision": revision,
        "run_id": os.environ.get("GITHUB_RUN_ID", "local"),
        "attempt": os.environ.get("GITHUB_RUN_ATTEMPT", "1"),
    }


def artifact_name(context, job):
    return f"mobile-evidence-{context['run_id']}-{context['attempt']}-{job}"


def aggregate(root, context, jobs, download_status, test_status):
    failures = []
    reports = {}
    for label, status in (("artifact download", download_status), ("gate unit tests", test_status)):
        if status != "success":
            failures.append(f"{label}: unsuccessful or missing status")
    for job in JOBS:
        status = jobs.get(job, {}).get("result")
        if status != "success":
            label = status if status in ("failure", "cancelled", "skipped") else "missing or invalid"
            failures.append(f"{job}: workflow job {label}")
        try:
            proof = read_object(root / artifact_name(context, job) / "evidence.json")
            if (
                set(proof) != {"schema", "context", "job", "checks", "reports"}
                or type(proof["schema"]) is not int or proof["schema"] != 1
                or proof["context"] != context or proof["job"] != job
            ):
                raise ValueError("artifact provenance mismatch")
            issues, results = evaluate_job(job, proof)
            failures.extend(issues)
            reports.update(results)
        except REPORT_ERRORS:
            failures.append(f"{job}: missing, invalid or mismatched artifact")
    return failures, reports


def write_summary(output, failures, reports, revision):
    verdict = "FAIL" if failures else "PASS"
    summary = ["# SecureTech Mobile Security", "", f"Revision: `{revision}`"]
    if "jest" in reports:
        jest = reports["jest"]
        summary.append(f'- Jest: {jest["tests"]} tests, {jest["suites"]} suites, '
                       f'{jest["linesCovered"]}/{jest["linesTotal"]} lines covered')
    if "gitleaks" in reports:
        summary.append(f'- Gitleaks: {reports["gitleaks"]} findings')
    if "sast" in reports:
        sast = reports["sast"]
        summary.append(f'- Semgrep: {sast["findings"]} findings in {sast["filesScanned"]} scanned files')
    for name in ("sca-all", "sca-runtime"):
        if name in reports:
            counts = reports[name]["counts"]
            summary.append(f"- {name}: " + ", ".join(f"{level}={counts[level]}" for level in SEVERITIES))
    if reports.get("sca-all", {}).get("counts", {}).get("high"):
        summary.append("- Review all high findings; runtime highs independently block this gate.")
    summary.extend(f"- {failure}" for failure in failures)
    summary.append(verdict)
    output.mkdir(parents=True, exist_ok=True)
    (output / "gate-summary.json").write_text(
        json.dumps({"revision": revision, "verdict": verdict, "failures": failures, "reports": reports},
                   indent=2) + "\n", encoding="utf-8",
    )
    markdown = "\n".join(summary) + "\n"
    (output / "gate-summary.md").write_text(markdown, encoding="utf-8")
    print(markdown, end="")
    return int(bool(failures))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="mode", required=True)
    record = commands.add_parser("record")
    record.add_argument("job", choices=JOBS)
    record.add_argument("raw", type=Path)
    record.add_argument("output", type=Path)
    gate = commands.add_parser("gate")
    gate.add_argument("artifacts", type=Path)
    gate.add_argument("output", type=Path)
    gate.add_argument("--download", required=True)
    gate.add_argument("--tests", required=True)
    artifact = commands.add_parser("artifact-name")
    artifact.add_argument("job", choices=JOBS)
    args = parser.parse_args()
    context = current_context()
    if args.mode == "artifact-name":
        print(artifact_name(context, args.job))
        return 0
    if args.mode == "record":
        proof = collect(args.raw, args.job)
        args.output.mkdir(parents=True)
        (args.output / "evidence.json").write_text(
            json.dumps({"schema": 1, "job": args.job, "context": context, **proof}, indent=2) + "\n",
            encoding="utf-8",
        )
        failures, reports = evaluate_job(args.job, proof)
        return write_summary(args.output, failures, reports, context["revision"])

    try:
        needs = json.loads(os.environ.get("MOBILE_CI_NEEDS", "{}"))
        jobs = {k: v for k, v in needs.items() if isinstance(v, dict)}
    except (ValueError, AttributeError):
        jobs = {}
    failures, reports = aggregate(args.artifacts, context, jobs, args.download, args.tests)
    return write_summary(args.output, failures, reports, context["revision"])


if __name__ == "__main__":
    raise SystemExit(main())
