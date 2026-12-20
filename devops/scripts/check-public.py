"""Check public HTTPS with normal certificate verification; never bypass TLS errors."""
import json
import os
import ssl
import sys
import time
import urllib.error
import urllib.request


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, request, response, code, message, headers, new_url):
        return None


def verify(origin):
    origin = origin.rstrip("/")
    if not origin.startswith("https://"):
        raise ValueError("A verified HTTPS origin is required")
    context = ssl.create_default_context()
    for path in ("/", "/login"):
        with urllib.request.urlopen(origin + path, context=context, timeout=15) as response:
            if '<div id="root">' not in response.read().decode("utf-8"):
                raise ValueError("React page not served over HTTPS")
    with urllib.request.urlopen(origin + "/api/public/ping", context=context, timeout=15) as response:
        data = json.load(response)
        if data.get("status") != "UP" or data.get("service") != "securetech-backend":
            raise ValueError("Unexpected backend response")
    http_origin = "http://" + origin[len("https://"):]
    try:
        urllib.request.build_opener(NoRedirect()).open(http_origin + "/login", timeout=10)
    except urllib.error.HTTPError as response:
        if response.code not in (301, 302, 307, 308) or response.headers.get("Location") != origin + "/login":
            raise ValueError("HTTP must redirect to the public HTTPS origin") from None
    else:
        raise ValueError("HTTP did not redirect to HTTPS")
    print("Public HTTPS verified: trusted certificate, React, API and HTTP redirect")


if __name__ == "__main__":
    origin = sys.argv[1] if len(sys.argv) > 1 else os.environ["PUBLIC_URL"]
    last_error = None
    for attempt in range(36):
        try:
            verify(origin)
            break
        except (OSError, ValueError) as error:
            last_error = error
            time.sleep(5)
    else:
        raise SystemExit("Public HTTPS verification failed: " + str(last_error))
