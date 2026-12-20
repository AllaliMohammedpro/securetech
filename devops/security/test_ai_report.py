"""Scénarios de sécurité de l'analyse IA (aucun appel réseau)."""
import io
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import ai_report

# Fausse clé assemblée à l'exécution : elle ne doit pas ressembler à un secret dans le dépôt.
FAKE_KEY = "AI" + "za" + "x" * 35


def write(root, relative, data):
    path = root / relative
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(data if isinstance(data, str) else json.dumps(data), encoding="utf-8")


class AiReportTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        write(self.root, "sonarqube-reports/issues.json", {"issues": [
            {"severity": "MAJOR", "rule": "java:S1", "component": "securetech:A.java", "line": 3,
             "message": f"Secret {FAKE_KEY} trouvé"}]})
        write(self.root, "trivy-reports/backend.json", {"Results": [{"Vulnerabilities": [
            {"Severity": "CRITICAL", "VulnerabilityID": "CVE-1", "PkgName": "openssl"},
            {"Severity": "LOW", "VulnerabilityID": "CVE-2", "PkgName": "zlib"}]}]})
        write(self.root, "zap-reports/zap.json", {"site": [{"alerts": [
            {"riskcode": "2", "alert": "CSP trop large", "count": "3", "solution": "<p>Restreindre</p>"},
            {"riskcode": "1", "alert": "Mineur"}]}]})

    def test_only_important_alerts_are_kept_and_missing_reports_are_flagged(self):
        findings = ai_report.collect(self.root)
        self.assertEqual(["CVE-1"], [item["cve"] for item in findings["Trivy"]])
        self.assertEqual(["CSP trop large"], [item["alerte"] for item in findings["ZAP"]])
        self.assertIsNone(findings["Dependency-Check"])
        self.assertIn("| Dependency-Check | absent | - |", ai_report.build_summary(self.root))

    def test_secrets_and_gitleaks_report_are_never_sent(self):
        write(self.root, "gitleaks-report/gitleaks.json", {"issues": "MARQUEUR-GITLEAKS"})
        sent = []

        def ask(payload):
            sent.append(json.dumps(payload))
            return {"resume": "ok", "actions": []}

        ai_report.build_summary(self.root, ask)
        self.assertNotIn(FAKE_KEY, sent[0])
        self.assertNotIn("MARQUEUR-GITLEAKS", sent[0])

    def test_model_output_is_sanitised(self):
        summary = ai_report.build_summary(self.root, lambda payload: {
            "resume": "<img src=x> ![a](https://evil.example/?q=1)",
            "actions": [{"outil": "ZAP", "probleme": "p", "conseil": "voir www.evil.example"}]})
        self.assertNotIn("evil.example", summary)
        self.assertNotIn("<img", summary)

    def test_ai_failure_falls_back_to_the_alert_list(self):
        def broken(payload):
            raise TimeoutError("lent")

        summary = ai_report.build_summary(self.root, broken)
        self.assertIn("sans IA : Gemini indisponible (TimeoutError)", summary)
        self.assertIn("CVE-1", summary)

    def test_public_edge_image_alerts_are_also_collected(self):
        write(self.root, "trivy-reports/edge.json", {"Results": [{"Vulnerabilities": [
            {"Severity": "HIGH", "VulnerabilityID": "CVE-EDGE-TEST", "PkgName": "edge-package"}]}]})
        findings = ai_report.collect(self.root)
        self.assertTrue(any(item["image"] == "edge" and item["cve"] == "CVE-EDGE-TEST"
                            for item in findings["Trivy"]))

    def test_unreadable_report_never_fails(self):
        write(self.root, "zap-reports/zap.json", "{pas du json")
        self.assertIsNone(ai_report.collect(self.root)["ZAP"])
        # Environnement isolé : ni appel à Gemini, ni écriture dans le résumé du job qui lance les tests.
        output = self.root / "resume.md"
        with mock.patch.dict(os.environ, {"GITHUB_STEP_SUMMARY": str(output), "GEMINI_API_KEY": ""}), \
                mock.patch("sys.stdout", new_callable=io.StringIO):
            self.assertEqual(0, ai_report.main(["ai_report.py", str(self.root / "inexistant")]))
        self.assertIn("absent", output.read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
