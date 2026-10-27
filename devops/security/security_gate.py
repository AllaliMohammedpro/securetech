"""Fail the final CI check unless every required job succeeded."""

import json
import os
from pathlib import Path
import sys


REQUIRED_JOBS = {"backend", "frontend", "gitleaks", "sonarqube", "dependency-check"}


def evaluate(jobs):
    return bool(REQUIRED_JOBS <= jobs.keys()) and all(
        jobs[name].get("result") == "success" for name in REQUIRED_JOBS
    )


def main():
    jobs = json.loads(os.environ["JOB_RESULTS"])
    rows = ["## Security Gate V2", "", "| Contrôle | Résultat |", "| --- | --- |"]
    for name in sorted(REQUIRED_JOBS):
        rows.append(f"| {name} | {jobs.get(name, {}).get('result', 'missing')} |")
    passed = evaluate(jobs)
    rows.extend(["", "PASS" if passed else "FAIL : un contrôle a échoué, a été annulé ou n'a pas été exécuté."])
    summary = "\n".join(rows) + "\n"
    print(summary)
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with Path(os.environ["GITHUB_STEP_SUMMARY"]).open("a", encoding="utf-8") as output:
            output.write(summary)
    return 0 if passed else 1


if __name__ == "__main__":
    sys.exit(main())
