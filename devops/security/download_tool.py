"""Download a pinned official security tool and verify its SHA-256."""

import hashlib
import json
from pathlib import Path
import sys
import urllib.request


MANIFEST = json.loads(Path(__file__).with_name("tools.json").read_text(encoding="utf-8"))


def download(name, destination):
    tool = MANIFEST[name]
    destination = Path(destination)
    destination.parent.mkdir(parents=True, exist_ok=True)
    if destination.is_file():
        with destination.open("rb") as cached:
            if hashlib.file_digest(cached, "sha256").hexdigest() == tool["sha256"]:
                print(f"{name} {tool['version']}: verified cached archive", flush=True)
                return destination
    digest = hashlib.sha256()
    print(f"Downloading {name} {tool['version']}", flush=True)
    request = urllib.request.Request(tool["url"], headers={"User-Agent": "SecureTech-CI"})
    with urllib.request.urlopen(request, timeout=120) as response, destination.open("wb") as output:
        while chunk := response.read(1024 * 1024):
            output.write(chunk)
            digest.update(chunk)
    if digest.hexdigest() != tool["sha256"]:
        destination.unlink()
        raise ValueError(f"SHA-256 mismatch for {name}")
    print(f"{name}: SHA-256 OK", flush=True)
    return destination


if __name__ == "__main__":
    download(sys.argv[1], sys.argv[2])
