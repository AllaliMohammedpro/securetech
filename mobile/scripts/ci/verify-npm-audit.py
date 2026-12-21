"""Allow npm audit only for locked artifacts publicly readable without credentials."""

from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPException, HTTPSConnection
import json
from pathlib import Path
import re
import sys
from urllib.parse import unquote, urlsplit


REGISTRY = "https://registry.npmjs.org/"
HOST = urlsplit(REGISTRY).hostname
NAME = re.compile(r"(?:@[a-z0-9_.-]+/)?[a-z0-9_.-]+")
VERSION = re.compile(r"[0-9]+\.[0-9]+\.[0-9]+(?:[-+][a-zA-Z0-9.+-]+)?")


def public_paths(directory):
    manifest = json.loads((directory / "package.json").read_text())
    lock = json.loads((directory / "package-lock.json").read_text())
    if "workspaces" in manifest or lock.get("lockfileVersion") != 3:
        raise ValueError("unsupported project or lockfile layout")
    paths = set()
    for location, entry in lock["packages"].items():
        if not location:
            continue  # npm Bulk Advisory excludes the root package.
        if not location.startswith("node_modules/"):
            raise ValueError("a dependency is outside the registry package layout")
        name = entry.get("name", location.rsplit("node_modules/", 1)[-1])
        version = entry.get("version", "")
        url = urlsplit(entry.get("resolved", ""))
        if (
            not NAME.fullmatch(name) or not VERSION.fullmatch(version)
            or entry.get("link") or entry.get("private") or not entry.get("integrity")
            or url.scheme != "https" or url.netloc != HOST or url.query or url.fragment
            or unquote(url.path) != f'/{name}/-/{name.split("/")[-1]}-{version}.tgz'
        ):
            raise ValueError("unverified registry dependency or noncanonical tarball")
        paths.add(url.path)
    if not paths:
        raise ValueError("no registry artifacts found")
    return sorted(paths)


def count_unavailable(paths):
    connection = HTTPSConnection(HOST, timeout=10)
    missing = 0
    try:
        for path in paths:
            try:
                connection.request("HEAD", path)
                with connection.getresponse() as response:
                    missing += response.status != 200
            except (HTTPException, OSError):
                connection.close()
                missing += 1
    finally:
        connection.close()
    return missing


def main():
    try:
        if sys.argv[2].rstrip("/") + "/" != REGISTRY:
            raise ValueError("the supplied endpoint is not the approved npm registry")
        paths = public_paths(Path(sys.argv[1]))
        with ThreadPoolExecutor(max_workers=12) as executor:
            missing = sum(executor.map(count_unavailable, (paths[i::12] for i in range(12))))
        if missing:
            raise ValueError(f"{missing} tarballs could not be anonymously verified")
        print(f"Preflight: {len(paths)} unique public tarballs verified without credentials")
    except (KeyError, TypeError, ValueError, OSError) as error:
        if isinstance(error, json.JSONDecodeError):
            error = "invalid package manifest or lockfile"
        sys.exit(f"Audit preflight failed: {error}")


if __name__ == "__main__":
    main()
