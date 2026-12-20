"""Resolve only a public IPv4 or DNS host; never accept a URL or shell expression."""
import ipaddress
import re
import sys
import urllib.request

IMDS = "http://169.254.169.254/latest/"
LABEL = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$")


def normalize_public_host(value):
    host = value.strip().lower().rstrip(".")
    if not host or len(host) > 253:
        raise ValueError("A public IPv4 or owned DNS hostname is required")
    try:
        address = ipaddress.ip_address(host)
    except ValueError:
        labels = host.split(".")
        if (len(labels) < 2 or labels[-1].isdigit()
                or labels[-1] in {"local", "localhost", "internal", "invalid", "test"}
                or any(not LABEL.fullmatch(label) for label in labels)):
            raise ValueError("Invalid public hostname; do not provide a URL or port") from None
        return host
    if address.version != 4 or not address.is_global:
        raise ValueError("The first public deployment requires a globally routable IPv4")
    return str(address)


def detect_public_ipv4():
    request = urllib.request.Request(IMDS + "api/token", method="PUT",
                                     headers={"X-aws-ec2-metadata-token-ttl-seconds": "60"})
    with urllib.request.urlopen(request, timeout=5) as response:
        token = response.read().decode("ascii").strip()
    request = urllib.request.Request(IMDS + "meta-data/public-ipv4",
                                     headers={"X-aws-ec2-metadata-token": token})
    with urllib.request.urlopen(request, timeout=5) as response:
        host = response.read().decode("ascii").strip()
    return normalize_public_host(host)


if __name__ == "__main__":
    supplied = sys.argv[1] if len(sys.argv) > 1 else ""
    print(normalize_public_host(supplied) if supplied else detect_public_ipv4())
