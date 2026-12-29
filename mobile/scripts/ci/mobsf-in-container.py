"""Send the audit APK to the internal MobSF API inside a networkless container."""
import hashlib
import os
import re
import sys
import time
from pathlib import Path

import requests

base = "http://127.0.0.1:8000"
upload = Path("/tmp/SecureTech-audit.apk")
expected = sys.argv[1]
with upload.open("rb") as stream:
    if hashlib.file_digest(stream, "sha256").hexdigest() != expected:
        sys.exit("APK digest mismatch inside MobSF container.")

client = requests.Session()
client.trust_env = False
client.headers["Authorization"] = os.environ["MOBSF_API_KEY"]
for _ in range(90):
    try:
        if client.get(f"{base}/", timeout=3).ok:
            break
    except requests.RequestException:
        pass
    time.sleep(2)
else:
    sys.exit("MobSF loopback API did not start.")


def api(name, **kwargs):
    try:
        response = client.post(f"{base}/api/v1/{name}", timeout=(5, 1500), **kwargs)
        if response.ok:
            return response
    except requests.RequestException:
        pass
    sys.exit(f"MobSF step failed: {name}.")


with upload.open("rb") as stream:
    metadata = api("upload", files={"file": (upload.name, stream, "application/vnd.android.package-archive")}).json()
handle = metadata.get("hash", "")
if not re.fullmatch(r"[0-9a-f]{32}", handle):
    sys.exit("Invalid upload handle from MobSF.")
params = {"hash": handle}
api("scan", data=params)
report = api("report_json", data=params)
if report.json().get("sha256") != expected:
    sys.exit("MobSF JSON returned an unexpected APK digest.")
Path("/tmp/mobsf-report.json").write_bytes(report.content)
pdf = api("download_pdf", data=params)
if not pdf.content.startswith(b"%PDF-"):
    sys.exit("MobSF did not return a PDF.")
Path("/tmp/mobsf-report.pdf").write_bytes(pdf.content)
