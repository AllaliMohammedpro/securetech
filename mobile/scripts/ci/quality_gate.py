"""Fail closed on missing, unsuccessful or malformed mobile CI evidence."""

import argparse
import json
from pathlib import Path


CHECKS = ("npm-ci", "gate-tests", "typescript", "eslint", "relays", "jest", "audit-preflight")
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
    return {"findings": len(results), "filesScanned": len(paths)}


def evaluate(reports):
    failures = []
    evidence = {"sca": {}}
    for check in CHECKS:
        try:
            if exit_status(reports, check) != 0:
                failures.append(f"{check}: unsuccessful")
        except (OSError, ValueError):
            failures.append(f"{check}: missing or invalid status")
    for name, checker in (
        ("jest", check_jest), ("gitleaks", check_gitleaks), ("sast", check_sast),
    ):
        try:
            evidence[name] = checker(reports)
        except (OSError, ValueError, KeyError, TypeError, AttributeError):
            failures.append(f"{name}: evidence missing, failed or invalid")
    if evidence.get("gitleaks"):
        failures.append("gitleaks: secrets detected")
    if evidence.get("sast", {}).get("findings"):
        failures.append("sast: blocking findings")
    for scope in ("all", "runtime"):
        check = f"sca-{scope}"
        try:
            counts = audit_counts(read_object(reports / f"{check}.json"))
            status = exit_status(reports, check)
            if status != int(counts["critical"] > 0):
                raise ValueError("npm audit exit status does not match report")
            evidence["sca"][scope] = counts
            if counts["critical"]:
                failures.append(f"{check}: critical vulnerabilities")
            if scope == "runtime" and counts["high"]:
                failures.append(f"{check}: high vulnerabilities")
        except (OSError, ValueError, KeyError, TypeError, AttributeError):
            failures.append(f"{check}: missing, failed or invalid")
    return failures, evidence


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("reports", type=Path)
    reports = parser.parse_args().reports
    failures, evidence = evaluate(reports)
    verdict = "FAIL" if failures else "PASS"
    summary = ["# SecureTech Mobile Security"]
    if "jest" in evidence:
        jest = evidence["jest"]
        summary.append(f'- Jest: {jest["tests"]} tests, {jest["suites"]} suites, '
                       f'{jest["linesCovered"]}/{jest["linesTotal"]} lines covered')
    if "gitleaks" in evidence:
        summary.append(f'- Gitleaks: {evidence["gitleaks"]} findings')
    if "sast" in evidence:
        sast = evidence["sast"]
        summary.append(f'- Semgrep: {sast["findings"]} findings in {sast["filesScanned"]} scanned files')
    for scope, counts in evidence["sca"].items():
        totals = ", ".join(f"{level}={count}" for level, count in counts.items())
        summary.append(f"- SCA {scope}: {totals}")
    if evidence["sca"].get("all", {}).get("high"):
        summary.append("- Review all high findings; runtime highs independently block this gate.")
    summary.extend(f"- {failure}" for failure in failures)
    summary.append(verdict)
    (reports / "gate-summary.json").write_text(
        json.dumps({"verdict": verdict, "failures": failures, **evidence}, indent=2) + "\n",
        encoding="utf-8",
    )
    output = "\n".join(summary) + "\n"
    (reports / "gate-summary.md").write_text(output, encoding="utf-8")
    print(output, end="")
    return int(bool(failures))


if __name__ == "__main__":
    raise SystemExit(main())
