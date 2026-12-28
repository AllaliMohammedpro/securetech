import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from quality_gate import JOBS, SEVERITIES, aggregate, artifact_name, collect, evaluate_job


class MobileGateTest(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.reports = Path(directory.name)
        for checks, _ in JOBS.values():
            for check in checks:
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

    def evaluate(self):
        failures = []
        results = {}
        for job in JOBS:
            issues, reports = evaluate_job(job, collect(self.reports, job))
            failures.extend(issues)
            results.update(reports)
        return failures, results

    def prepare_artifacts(self):
        self.context = {"revision": "a" * 40, "run_id": "42", "attempt": "1"}
        self.jobs = {job: {"result": "success"} for job in JOBS}
        self.artifacts = self.reports / "artifacts"
        for job in JOBS:
            target = self.artifacts / artifact_name(self.context, job)
            target.mkdir(parents=True)
            proof = {"schema": 1, "context": self.context, "job": job, **collect(self.reports, job)}
            (target / "evidence.json").write_text(json.dumps(proof))

    def run_gate(self, **changes):
        return aggregate(self.artifacts, self.context, self.jobs,
                         changes.get("download", "success"), changes.get("tests", "success"))

    def proof_path(self, job):
        return self.artifacts / artifact_name(self.context, job) / "evidence.json"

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
        self.assertEqual(self.evaluate()[0], [])

    def test_test_failure(self):
        self.write("jest.exit", "1")
        self.assertIn("jest: unsuccessful or missing status", self.evaluate()[0])

    def test_critical_vulnerability_blocks_each_scope(self):
        for scope in ("all", "runtime"):
            with self.subTest(scope=scope):
                self.audit(scope, "critical")
                self.assertIn(f"sca-{scope}: critical vulnerabilities", self.evaluate()[0])
                self.audit(scope)

    def test_runtime_high_blocks_while_other_high_remains_visible(self):
        self.audit("all", "high")
        self.assertEqual(self.evaluate()[0], [])
        self.audit("runtime", "high")
        failures, evidence = self.evaluate()
        self.assertIn("sca-runtime: high vulnerabilities", failures)
        self.assertEqual(evidence["sca-runtime"]["counts"]["high"], 1)

    def test_secret_blocks_without_echoing_the_finding(self):
        self.write_json("gitleaks.json", [{"RuleID": "synthetic", "Match": "synthetic private value"}])
        self.write("gitleaks.exit", "42")
        failures, evidence = self.evaluate()
        self.assertIn("gitleaks: secrets detected", failures)
        self.assertEqual(evidence["gitleaks"], 1)
        self.assertNotIn("synthetic private value", str(evidence))

    def test_sast_finding_blocks(self):
        report = json.loads((self.reports / "sast.json").read_text())
        report["results"] = [{"check_id": "scripts.ci.mobile-no-dynamic-code"}]
        self.write_json("sast.json", report)
        self.write("sast.exit", "1")
        self.assertIn("sast: blocking findings", self.evaluate()[0])

    def test_empty_sast_coverage_fails(self):
        report = json.loads((self.reports / "sast.json").read_text())
        report["paths"]["scanned"] = []
        self.write_json("sast.json", report)
        self.assertIn("sast: evidence missing, failed or invalid", self.evaluate()[0])

    def test_malformed_secret_report_fails(self):
        self.write_json("gitleaks.json", {"unexpected": "data"})
        self.assertIn("gitleaks: evidence missing, failed or invalid", self.evaluate()[0])

    def test_missing_evidence(self):
        (self.reports / "sca-runtime.json").unlink()
        (self.reports / "coverage/lcov.info").unlink()
        failures, _ = self.evaluate()
        self.assertIn("sca-runtime: evidence missing, failed or invalid", failures)
        self.assertIn("jest: evidence missing, failed or invalid", failures)

    def test_malformed_reports(self):
        self.write("jest.json", "{")
        self.write_json("sca-all.json", {"error": {"code": "EAUDIT"}})
        failures, _ = self.evaluate()
        self.assertIn("jest: evidence missing, failed or invalid", failures)
        self.assertIn("sca-all: evidence missing, failed or invalid", failures)

    def test_inconsistent_exit_status(self):
        self.write("sca-all.exit", "2")
        self.assertIn("sca-all: evidence missing, failed or invalid", self.evaluate()[0])

    def test_inconsistent_severity_counts(self):
        self.audit("all", "critical")
        raw = json.loads((self.reports / "sca-all.json").read_text(encoding="utf-8"))
        raw["metadata"]["vulnerabilities"]["critical"] = 0
        self.write_json("sca-all.json", raw)
        self.assertIn("sca-all: evidence missing, failed or invalid", self.evaluate()[0])

    def test_full_gate_accepts_four_valid_proofs(self):
        self.prepare_artifacts()
        self.assertEqual(self.run_gate()[0], [])

    def test_full_gate_rejects_old_revision_run_attempt_and_wrong_producer(self):
        self.prepare_artifacts()
        path = self.proof_path("semgrep")
        correct = json.loads(path.read_text())
        for field, value in (("revision", "b" * 40), ("run_id", "41"), ("attempt", "2")):
            with self.subTest(field=field):
                proof = {**correct, "context": {**self.context, field: value}}
                path.write_text(json.dumps(proof))
                self.assertIn("semgrep: missing, invalid or mismatched artifact", self.run_gate()[0])
        path.write_text(json.dumps({**correct, "job": "gitleaks"}))
        self.assertIn("semgrep: missing, invalid or mismatched artifact", self.run_gate()[0])

    def test_missing_and_corrupt_artifacts_fail_and_keep_other_proofs(self):
        self.prepare_artifacts()
        self.proof_path("code-quality").unlink()
        self.proof_path("sca").write_text("{")
        failures, reports = self.run_gate()
        self.assertIn("code-quality: missing, invalid or mismatched artifact", failures)
        self.assertIn("sca: missing, invalid or mismatched artifact", failures)
        self.assertEqual(set(reports), {"gitleaks", "sast"})

    def test_failed_skipped_cancelled_or_missing_job_blocks_even_with_valid_proof(self):
        self.prepare_artifacts()
        for result in ("failure", "skipped", "cancelled"):
            with self.subTest(result=result):
                self.jobs["gitleaks"] = {"result": result}
                self.assertIn(f"gitleaks: workflow job {result}", self.run_gate()[0])
        del self.jobs["gitleaks"]
        self.assertIn("gitleaks: workflow job missing or invalid", self.run_gate()[0])

    def test_download_and_test_failures_block_even_with_proofs(self):
        self.prepare_artifacts()
        failures, _ = self.run_gate(download="failure", tests="failure")
        self.assertIn("artifact download: unsuccessful or missing status", failures)
        self.assertIn("gate unit tests: unsuccessful or missing status", failures)

    def test_clean_metadata_cannot_override_inconsistent_sca_count(self):
        self.audit("runtime", "high")
        self.prepare_artifacts()
        target = self.proof_path("sca")
        proof = json.loads(target.read_text())
        proof["reports"]["sca-runtime"]["counts"]["high"] = 0
        target.write_text(json.dumps(proof))
        self.assertIn("sca-runtime: evidence missing, failed or invalid", self.run_gate()[0])

    def test_sca_proof_retains_advisories_without_arbitrary_text(self):
        self.audit("all", "moderate")
        report = json.loads((self.reports / "sca-all.json").read_text())
        report["vulnerabilities"]["example"]["via"] = [{"source": 123, "title": "synthetic private value"}]
        self.write_json("sca-all.json", report)
        self.prepare_artifacts()
        failures, evidence = self.run_gate()
        self.assertEqual(failures, [])
        self.assertEqual(evidence["sca-all"]["packages"]["example"]["advisories"], [123])
        self.assertNotIn("synthetic private value", str(evidence))


if __name__ == "__main__":
    unittest.main()
