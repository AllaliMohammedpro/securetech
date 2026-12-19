"""Verify a real scrape, provisioned dashboard and ingested 5W logs through Grafana."""
import base64
import json
import os
import time
import urllib.parse
import urllib.request


url = os.environ.get("GRAFANA_URL", "http://127.0.0.1:13000")
credentials = base64.b64encode(("admin:" + os.environ["GRAFANA_ADMIN_PASSWORD"]).encode()).decode()


def get(path):
    request = urllib.request.Request(url + path, headers={"Authorization": "Basic " + credentials})
    with urllib.request.urlopen(request, timeout=5) as response:
        return json.load(response)


last_error = None
for attempt in range(30):
    try:
        get("/api/dashboards/uid/securetech-v4")
        metrics = get("/api/datasources/proxy/uid/prometheus/api/v1/query?" + urllib.parse.urlencode({"query": 'up{job="securetech"}'}))
        if not any(item["value"][1] == "1" for item in metrics["data"]["result"]):
            raise ValueError("Backend metrics not scraped")
        logs = get("/api/datasources/proxy/uid/loki/loki/api/v1/query_range?" + urllib.parse.urlencode({"query": '{job="securetech-audit"} | json | event_kind="http_audit"', "limit": 10}))
        if not logs["data"]["result"]:
            raise ValueError("5W HTTP audit not ingested")
        print("Monitoring OK: dashboard, backend metrics and 5W events")
        break
    except (OSError, ValueError, KeyError) as error:
        last_error = error
        time.sleep(3)
else:
    raise SystemExit(f"Monitoring verification failed: {last_error}")
