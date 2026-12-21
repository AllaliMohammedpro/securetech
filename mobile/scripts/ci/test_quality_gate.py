import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from quality_gate import CHECKS, SEVERITIES, evaluate


class MobileGateTest(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.reports = Path(directory.name)
        for check in CHECKS:
            self.write(f"{check}.exit", "0")
        self.write_json("jest.json", {
            "success": True,
            "wasInterrupted": False,
            "numPassedTests": 1,
            "numPassedTestSuites": 1,
            "numFailedTests": 0,
            "numFailedTestSuites": 0,
        })
        (self.reports / "coverage").mkdir()
        self.write("coverage/lcov.info", "SF:src/example.ts\nLF:1\nLH:1\nend_of_record\n")
        self.write_json("gitleaks.json", [])
        self.write("gitleaks.exit", "0")
        self.write_json("sast.json", {
            "version": "1.190.0", "errors": [], "results": [], "paths": {"scanned": ["src/example.ts"]},
        })
        self.write("sast.exit", "0")
        self.audit("all")
        self.audit("runtime")

    def write(self, name, value):
        (self.reports / name).write_text(value, encoding="utf-8")

    def write_json(self, name, value):
        self.write(name, json.dumps(value))

    def audit(self, scope, severity=None):
        rows = {"example": {"severity": severity}} if severity else {}
        counts = {level: int(level == severity) for level in SEVERITIES}
        self.write_json(f"sca-{scope}.json", {
            "auditReportVersion": 2,
            "vulnerabilities": rows,
            "metadata": {"vulnerabilities": {**counts, "total": len(rows)}},
        })
        self.write(f"sca-{scope}.exit", str(int(severity == "critical")))

    def test_success(self):
        self.assertEqual(evaluate(self.reports)[0], [])

    def test_test_failure(self):
        self.write("jest.exit", "1")
        self.assertIn("jest: unsuccessful", evaluate(self.reports)[0])

    def test_critical_vulnerability_blocks_each_scope(self):
        for scope in ("all", "runtime"):
            with self.subTest(scope=scope):
                self.audit(scope, "critical")
                self.assertIn(f"sca-{scope}: critical vulnerabilities", evaluate(self.reports)[0])
                self.audit(scope)

    def test_runtime_high_blocks_while_other_high_remains_visible(self):
        self.audit("all", "high")
        self.assertEqual(evaluate(self.reports)[0], [])
        self.audit("runtime", "high")
        failures, evidence = evaluate(self.reports)
        self.assertIn("sca-runtime: high vulnerabilities", failures)
        self.assertEqual(evidence["sca"]["runtime"]["high"], 1)

    def test_secret_blocks_without_echoing_the_finding(self):
        self.write_json("gitleaks.json", [{"RuleID": "synthetic", "Match": "synthetic private value"}])
        self.write("gitleaks.exit", "42")
        failures, evidence = evaluate(self.reports)
        self.assertIn("gitleaks: secrets detected", failures)
        self.assertEqual(evidence["gitleaks"], 1)
        self.assertNotIn("synthetic private value", str(evidence))

    def test_sast_finding_blocks(self):
        report = json.loads((self.reports / "sast.json").read_text())
        report["results"] = [{"check_id": "synthetic"}]
        self.write_json("sast.json", report)
        self.write("sast.exit", "1")
        self.assertIn("sast: blocking findings", evaluate(self.reports)[0])

    def test_empty_sast_coverage_fails(self):
        report = json.loads((self.reports / "sast.json").read_text())
        report["paths"]["scanned"] = []
        self.write_json("sast.json", report)
        self.assertIn("sast: evidence missing, failed or invalid", evaluate(self.reports)[0])

    def test_malformed_secret_report_fails(self):
        self.write_json("gitleaks.json", {"unexpected": "data"})
        self.assertIn("gitleaks: evidence missing, failed or invalid", evaluate(self.reports)[0])

    def test_missing_evidence(self):
        (self.reports / "sca-runtime.json").unlink()
        (self.reports / "coverage/lcov.info").unlink()
        failures, _ = evaluate(self.reports)
        self.assertIn("sca-runtime: missing, failed or invalid", failures)
        self.assertIn("jest: evidence missing, failed or invalid", failures)

    def test_malformed_reports(self):
        self.write("jest.json", "{")
        self.write_json("sca-all.json", {"error": {"code": "EAUDIT"}})
        failures, _ = evaluate(self.reports)
        self.assertIn("jest: evidence missing, failed or invalid", failures)
        self.assertIn("sca-all: missing, failed or invalid", failures)

    def test_inconsistent_exit_status(self):
        self.write("sca-all.exit", "2")
        self.assertIn("sca-all: missing, failed or invalid", evaluate(self.reports)[0])

    def test_inconsistent_severity_counts(self):
        self.audit("all", "critical")
        raw = json.loads((self.reports / "sca-all.json").read_text(encoding="utf-8"))
        raw["metadata"]["vulnerabilities"]["critical"] = 0
        self.write_json("sca-all.json", raw)
        self.assertIn("sca-all: missing, failed or invalid", evaluate(self.reports)[0])


if __name__ == "__main__":
    unittest.main()
