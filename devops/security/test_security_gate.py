"""Regression checks for the blocking final check."""

import unittest

from security_gate import REQUIRED_JOBS, evaluate


class SecurityGateTests(unittest.TestCase):
    def setUp(self):
        self.jobs = {name: {"result": "success"} for name in REQUIRED_JOBS}

    def test_all_success(self):
        self.assertTrue(evaluate(self.jobs))

    def test_each_failed_skipped_or_cancelled_job_blocks(self):
        for name in REQUIRED_JOBS:
            for result in ("failure", "skipped", "cancelled"):
                with self.subTest(job=name, result=result):
                    jobs = {key: dict(value) for key, value in self.jobs.items()}
                    jobs[name]["result"] = result
                    self.assertFalse(evaluate(jobs))

    def test_missing_required_job_blocks(self):
        for name in REQUIRED_JOBS:
            with self.subTest(job=name):
                self.assertFalse(evaluate({key: value for key, value in self.jobs.items() if key != name}))


if __name__ == "__main__":
    unittest.main()
