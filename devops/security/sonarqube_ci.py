"""Run an isolated SonarQube Community analysis on a Linux CI runner.

The server and its H2 database are disposable. No account or token is persisted.
"""

import base64
from datetime import datetime, timedelta, timezone
import json
import os
from pathlib import Path
import secrets
import stat
import subprocess
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile

from download_tool import MANIFEST, download


SERVER_URL = "http://127.0.0.1:9000"
PROJECT_KEY = "securetech"
GATE_NAME = "SecureTech V2"


def token_expiration(now=None):
    # Sonar takes a date, not a duration: tomorrow can be just seconds away.
    # The disposable server is destroyed after the job; keep its token valid across UTC midnight.
    now = now or datetime.now(timezone.utc)
    return (now.astimezone(timezone.utc).date() + timedelta(days=2)).isoformat()


def api(path, password=None, data=None, **params):
    url = SERVER_URL + "/api/" + path
    if params:
        url += "?" + urllib.parse.urlencode(params)
    headers = {}
    if password is not None:
        credentials = base64.b64encode(f"admin:{password}".encode()).decode()
        headers["Authorization"] = "Basic " + credentials
    body = None if data is None else urllib.parse.urlencode(data).encode()
    request = urllib.request.Request(url, data=body, headers=headers)
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            result = response.read()
    except urllib.error.HTTPError as error:
        detail = error.read().decode("utf-8", errors="replace")
        for value in (password, (data or {}).get("password"), (data or {}).get("previousPassword")):
            if value:
                detail = detail.replace(value, "[REDACTED]")
        raise RuntimeError(f"SonarQube {path}: HTTP {error.code}: {detail}") from None
    return json.loads(result) if result else {}


def extract_zip(archive, directory):
    with zipfile.ZipFile(archive) as package:
        for info in package.infolist():
            target = (directory / info.filename).resolve()
            if not target.is_relative_to(directory.resolve()):
                raise ValueError("Unsafe archive path")
            package.extract(info, directory)
            # Python's ZIP extraction does not restore Unix executable permissions.
            mode = info.external_attr >> 16
            if mode & stat.S_IXUSR:
                target.chmod(target.stat().st_mode | stat.S_IXUSR)


def wait_for_server(timeout=300):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            if api("system/status").get("status") == "UP":
                return
        except (urllib.error.URLError, TimeoutError):
            pass
        time.sleep(3)
    raise TimeoutError("SonarQube did not become ready within 5 minutes")


def configure_gate(password):
    api("projects/create", password, data={
        "project": PROJECT_KEY, "name": "SecureTech", "visibility": "private",
    })
    api("qualitygates/create", password, data={"name": GATE_NAME})
    metrics = api("metrics/search", password, ps=500)["metrics"]
    available = {metric["key"] for metric in metrics}
    security = "security_rating" if "security_rating" in available else "software_quality_security_rating"
    conditions = [
        (security, "GT", "1"),
    ]
    for metric, operator, threshold in conditions:
        api("qualitygates/create_condition", password, data={
            "gateName": GATE_NAME, "metric": metric, "op": operator, "error": threshold,
        })
    api("qualitygates/set_as_default", password, data={"name": GATE_NAME})
    try:
        api("qualitygates/select", password, data={"project": PROJECT_KEY, "gateName": GATE_NAME})
    except Exception:
        pass
    try:
        api("qualitygates/select", password, data={"projectKey": PROJECT_KEY, "gateName": GATE_NAME})
    except Exception:
        pass


def export_reports(password, reports):
    endpoints = {
        "quality-gate.json": ("qualitygates/project_status", {"projectKey": PROJECT_KEY}),
        "metrics.json": ("measures/component", {
            "component": PROJECT_KEY,
            "metricKeys": "ncloc,coverage,duplicated_lines_density,security_hotspots_reviewed",
        }),
        "issues.json": ("issues/search", {"componentKeys": PROJECT_KEY, "ps": 500}),
    }
    for filename, (endpoint, params) in endpoints.items():
        result = api(endpoint, password, **params)
        (reports / filename).write_text(json.dumps(result, indent=2), encoding="utf-8")
    gate = json.loads((reports / "quality-gate.json").read_text(encoding="utf-8"))
    status = gate["projectStatus"]["status"]
    print(f"SonarQube Quality Gate: {status}", flush=True)
    conditions = gate.get("projectStatus", {}).get("conditions", [])
    for cond in conditions:
        print(f"  Condition {cond.get('metricKey')}: status={cond.get('status')} actual={cond.get('actualValue')} threshold={cond.get('errorThreshold')}", flush=True)
    issues_path = reports / "issues.json"
    if issues_path.is_file():
        issues_data = json.loads(issues_path.read_text(encoding="utf-8"))
        issues = issues_data.get("issues", [])
        print(f"SonarQube Issues Count: {len(issues)}", flush=True)
        for issue in issues[:40]:
            print(f"  [{issue.get('severity')}] [{issue.get('type')}] rule={issue.get('rule')} impacts={issue.get('impacts')} at {issue.get('component')}:{issue.get('line')} - {issue.get('message')}", flush=True)
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with Path(os.environ["GITHUB_STEP_SUMMARY"]).open("a", encoding="utf-8") as summary:
            summary.write(f"## SonarQube\n\nQuality Gate : **{status}**\n\n")
            summary.write("Les résultats détaillés sont dans l'artefact `sonarqube-reports`.\n")
    return status == "OK"


def main():
    root = Path.cwd()
    work = Path(os.environ["RUNNER_TEMP"]) / "securetech-sonarqube"
    work.mkdir(parents=True, exist_ok=True)
    reports = root / "reports" / "sonarqube"
    reports.mkdir(parents=True, exist_ok=True)
    for name in ("sonarqube", "sonar-scanner"):
        archive = download(name, work / (name + ".zip"))
        extract_zip(archive, work)
    server = work / ("sonarqube-" + MANIFEST["sonarqube"]["version"])
    scanner = work / ("sonar-scanner-" + MANIFEST["sonar-scanner"]["version"]) / "bin" / "sonar-scanner"
    server_script = server / "bin" / "linux-x86-64" / "sonar.sh"
    with (server / "conf" / "sonar.properties").open("a", encoding="utf-8") as config:
        config.write("\nsonar.web.host=127.0.0.1\nsonar.search.host=127.0.0.1\n")
        config.write("sonar.web.port=9000\nsonar.telemetry.enable=false\n")
    jars = list((root / "backend" / "target").glob("securetech-*.jar"))
    if len(jars) != 1:
        raise ValueError("Expected exactly one compiled backend JAR")
    libraries = work / "java-libraries"
    libraries.mkdir(exist_ok=True)
    with zipfile.ZipFile(jars[0]) as package:
        for name in package.namelist():
            if name.startswith("BOOT-INF/lib/") and name.endswith(".jar"):
                (libraries / Path(name).name).write_bytes(package.read(name))
    if not list(libraries.glob("*.jar")):
        raise ValueError("Backend runtime libraries are missing")
    password = secrets.token_urlsafe(32) + "!Aa1@"
    print("::add-mask::" + password, flush=True)
    try:
        subprocess.run(["bash", str(server_script), "start"], check=True)
        wait_for_server()
        # The documented initial admin/admin credentials apply only to this new local server.
        api("users/change_password", "admin", data={
            "login": "admin", "previousPassword": "admin", "password": password,
        })
        configure_gate(password)
        token = api("user_tokens/generate", password, data={
            "name": "ci-analysis", "type": "PROJECT_ANALYSIS_TOKEN", "projectKey": PROJECT_KEY,
            "expirationDate": token_expiration(),
        })["token"]
        print("::add-mask::" + token, flush=True)
        scanner_env = os.environ.copy()
        # Each disposable Community instance scans a complete snapshot on its main branch.
        # Community has no PR/branch analysis; suppress only scanner CI auto-detection.
        for key in list(scanner_env):
            if key.startswith("GITHUB_"):
                del scanner_env[key]
        scanner_env.update(SONAR_TOKEN=token, SONAR_HOST_URL=SERVER_URL, CI="false")
        result = subprocess.run([
            str(scanner), "-Dsonar.scanner.skipJreProvisioning=true",
            f"-Dsonar.java.libraries={libraries}/*.jar",
            f"-Dsonar.scm.revision={os.environ['GITHUB_SHA']}",
        ], env=scanner_env)
        gate_passed = export_reports(password, reports)
        return 0 if result.returncode == 0 and gate_passed else 1
    finally:
        subprocess.run(["bash", str(server_script), "stop"], check=False)
        # Keep diagnostics, but never the server configuration, database or generated token.
        for log_name in ("sonar.log", "web.log", "ce.log", "es.log"):
            log_path = server / "logs" / log_name
            if log_path.is_file():
                text = log_path.read_text(encoding="utf-8", errors="replace").replace(password, "[REDACTED]")
                if "token" in locals():
                    text = text.replace(token, "[REDACTED]")
                (reports / log_name).write_text(text, encoding="utf-8")


if __name__ == "__main__":
    raise SystemExit(main())
