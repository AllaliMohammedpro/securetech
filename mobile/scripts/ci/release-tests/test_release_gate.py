"""Regression tests for the final gate, using sanitized F3 evidence as the policy baseline."""
import copy
import json
import os
import subprocess
import tempfile
import unittest
from pathlib import Path

from release_gate import (BASELINE, IMAGE, JOBS, LOCKFILE, REQUIRED_POLICY, SCHEMA, compare_scan,
                          current_context, load, save_json, sha256, verify)


class ReleaseGateTest(unittest.TestCase):
    def setUp(self):
        self.context = {"revision": "a" * 40, "run_id": "123", "attempt": "2"}
        self.baseline = load(BASELINE)
        self.mobile = {"revision": self.context["revision"], "verdict": "PASS", "failures": []}
        self.build = {
            "schema": SCHEMA, "context": self.context.copy(), "lockfileSha256": sha256(LOCKFILE),
            "apk": {**REQUIRED_POLICY, "sha256": "c" * 64, "certificateSha256": "d" * 64,
                    "bytes": 300, "durationSeconds": 4, "knownExpoRouterLoopbackLiteral": True},
        }
        self.scan = {
            "schema": SCHEMA, "context": self.context.copy(), "network": "none", "image": IMAGE,
            "inputSha256": "c" * 64,
            "durationSeconds": 4, "report": {**copy.deepcopy(self.baseline), "apkSha256": "c" * 64},
        }
        self.needs = {job: {"result": "success"} for job in JOBS}

    def evaluate(self, comparison=None):
        if comparison is None:
            comparison = compare_scan(self.build, self.scan, self.context, self.baseline)
        return verify(self.mobile, self.build, self.scan, comparison, self.needs, self.context, self.baseline)

    def test_matching_evidence_passes_with_known_findings_visible(self):
        failures, changes = self.evaluate()
        self.assertEqual(failures, [])
        self.assertEqual(changes["unchanged"], self.baseline["findings"])
        self.assertEqual(changes["newOrIncreased"], {})

    def test_missing_or_failed_jobs_fail_with_valid_evidence(self):
        for result in ("failure", "skipped", "cancelled"):
            self.needs["android-audit"]["result"] = result
            self.assertTrue(self.evaluate()[0])
        del self.needs["android-audit"]
        self.assertEqual(len(self.evaluate()[0]), 1)

    def test_failed_mobile_gate_blocks_release_and_keeps_scan_comparison(self):
        self.mobile["verdict"] = "FAIL"
        self.mobile["failures"] = ["sca-runtime: high vulnerabilities"]
        self.needs["mobile-security"]["result"] = "failure"
        failures, changes = self.evaluate()
        self.assertIn("Mobile Security Gate reported FAIL.", failures)
        self.assertIn("Required job mobile-security did not succeed.", failures)
        self.assertEqual(changes["unchanged"], self.baseline["findings"])

    def test_inconsistent_mobile_gate_report_is_rejected(self):
        self.mobile["verdict"] = "FAIL"
        with self.assertRaises(ValueError):
            self.evaluate()

    def test_reject_old_revision_run_and_attempt_for_both_producers(self):
        for producer in (self.build, self.scan):
            for identity in self.context:
                with self.subTest(producer=producer is self.build, identity=identity):
                    producer["context"][identity] = "9"
                    with self.assertRaises(ValueError):
                        self.evaluate()
                    producer["context"][identity] = self.context[identity]

    def test_reject_replaced_apk_or_lockfile(self):
        for evidence, field in ((self.scan, "inputSha256"), (self.scan["report"], "apkSha256"),
                                (self.build["apk"], "sha256"), (self.build, "lockfileSha256")):
            before = evidence[field]
            evidence[field] = "1" * 64
            with self.assertRaises(ValueError):
                self.evaluate()
            evidence[field] = before

    def test_reject_unsafe_manifest_or_missing_signature(self):
        for flag in ("debuggable", "backup", "cleartext", "signature", "minSdk", "laboratoryMarkers"):
            original = self.build["apk"][flag]
            self.build["apk"][flag] = not original
            with self.assertRaises(ValueError):
                self.evaluate()
            self.build["apk"][flag] = original

    def test_reject_incomplete_pdf_or_wrong_isolation(self):
        self.scan["report"]["pdf"]["pages"] = 0
        with self.assertRaises(ValueError):
            self.evaluate()
        self.scan["report"]["pdf"]["pages"] = 1
        self.scan["network"] = "bridge"
        with self.assertRaises(ValueError):
            self.evaluate()

    def test_reject_new_alert_even_with_better_score(self):
        self.scan["report"]["score"] = 100
        for level in ("critical", "high", "warning"):
            key = f"{level}:code_analysis:new_rule"
            self.scan["report"]["findings"][key] = 1
            failures, changes = self.evaluate()
            self.assertTrue(failures)
            self.assertIn(key, changes["newOrIncreased"])
            del self.scan["report"]["findings"][key]

    def test_detect_higher_severity_or_more_occurrences(self):
        key = next(key for key in self.baseline["findings"] if key.startswith("warning:"))
        self.scan["report"]["findings"][key] += 1
        self.assertTrue(self.evaluate()[0])
        self.scan["report"]["findings"][key] -= 1
        changed_level = key.replace("warning:", "high:", 1)
        self.scan["report"]["findings"][changed_level] = self.scan["report"]["findings"].pop(key)
        self.assertTrue(self.evaluate()[0])

    def test_allow_removed_findings_and_keep_them_in_comparison(self):
        key = next(iter(self.scan["report"]["findings"]))
        del self.scan["report"]["findings"][key]
        failures, changes = self.evaluate()
        self.assertFalse(failures)
        self.assertIn(key, changes["removedOrLowered"])

    def test_reject_comparison_from_another_attempt_or_altered_findings(self):
        comparison = compare_scan(self.build, self.scan, self.context, self.baseline)
        comparison["context"] = {**self.context, "attempt": "1"}
        with self.assertRaises(ValueError):
            self.evaluate(comparison)
        comparison["context"] = self.context.copy()
        comparison["changes"]["newOrIncreased"]["high:code_analysis:unknown_rule"] = 1
        with self.assertRaises(ValueError):
            self.evaluate(comparison)

    def test_fail_closed_in_cli_for_absent_and_malformed_reports(self):
        cli = Path(__file__).resolve().parents[1] / "release_gate.py"
        context = current_context()
        self.build["context"] = self.scan["context"] = context
        self.mobile["revision"] = context["revision"]
        comparison = compare_scan(self.build, self.scan, context, self.baseline)
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            files = [root / name for name in ("mobile.json", "build.json", "scan.json", "comparison.json")]
            reports = dict(zip(files, (self.mobile, self.build, self.scan, comparison)))
            output = root / "result"
            script = ["python3", str(cli), "gate", *map(str, files), str(output)]
            env = {**os.environ, "MOBILE_RELEASE_NEEDS": json.dumps(self.needs),
                   "MOBILE_RELEASE_DOWNLOADS": "success success", "MOBILE_RELEASE_GATE_TESTS": "success"}
            for path, report in reports.items():
                save_json(path, report)
            successful = subprocess.run(script, env=env, check=False, capture_output=True)
            self.assertEqual(successful.returncode, 0, successful.stdout)
            for path, report in reports.items():
                for contents in (None, '{"schema":', '{"schema": 9}'):
                    with self.subTest(file=path.name, contents=contents):
                        if contents is None:
                            path.unlink()
                        else:
                            path.write_text(contents)
                        result = subprocess.run(script, env=env, check=False, capture_output=True)
                        self.assertEqual(result.returncode, 1)
                        self.assertEqual(load(output / "release-summary.json")["verdict"], "FAIL")
                        save_json(path, report)
            env["MOBILE_RELEASE_DOWNLOADS"] = "success skipped"
            result = subprocess.run(script, env=env, check=False, capture_output=True)
            self.assertEqual(result.returncode, 1)
            summary = load(output / "release-summary.json")
            self.assertTrue(any("download" in message for message in summary["failures"]))
