"""Reject missing/invalid ZAP output and High alerts; retain lower risks in reports."""
import json
from pathlib import Path
import sys


def blocking_alerts(report):
    sites = report.get("site")
    if not isinstance(sites, list) or not sites:
        raise ValueError("ZAP did not report a scanned site")
    alerts = []
    for site in sites:
        for alert in site.get("alerts", []):
            if int(alert["riskcode"]) >= 3:
                alerts.append(alert)
    return alerts


if __name__ == "__main__":
    found = blocking_alerts(json.loads(Path(sys.argv[1]).read_text(encoding="utf-8")))
    for item in found:
        print(f"BLOCK: {item['riskcode']} {item['alert']}")
    raise SystemExit(1 if found else 0)
