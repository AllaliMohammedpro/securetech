"""Conformance check against the dedicated local SecureTech session lab."""

import argparse
import http.cookiejar
import json
import secrets
import ssl
import urllib.error
import urllib.parse
import urllib.request

SPRING = "http://127.0.0.1:18444"
FIRESTORE = "http://127.0.0.1:8086/v1/projects/demo-securetech-session/databases/(default)/documents"
RELAY = "https://127.0.0.1:18445"


def request(client, origin, path, expected, *, body=None, method="GET", headers=None, timeout=8):
    outgoing = {"Accept": "application/json", **(headers or {})}
    data = None
    if body is not None:
        data = json.dumps(body).encode()
        outgoing["Content-Type"] = "application/json"
    req = urllib.request.Request(origin + path, data=data, method=method, headers=outgoing)
    try:
        response = client.open(req, timeout=timeout)
    except urllib.error.HTTPError as exc:
        response = exc
    except TimeoutError as exc:
        raise AssertionError(f"Délai dépassé : {method} {path.split('?')[0]}") from exc
    with response:
        if expected is None:
            return response.status
        if response.status != expected:
            raise AssertionError(f"{method} {path.split('?')[0]} : attendu {expected}, reçu {response.status}")
        payload = response.read()
        return json.loads(payload) if payload and "json" in response.headers.get("Content-Type", "") else None


def refresh_cookie(jar):
    cookies = [cookie for cookie in jar if cookie.name == "refreshToken"]
    assert len(cookies) == 1, "Cookie de renouvellement absent"
    cookie = cookies[0]
    assert cookie.secure and cookie.has_nonstandard_attr("HttpOnly")
    assert cookie.get_nonstandard_attr("SameSite") == "Strict"
    assert cookie.path == "/" and cookie.expires is not None
    return cookie.value


def run(ca_file):
    failures = []

    def check_rejected(label, cookie):
        status = request(public, RELAY, "/api/auth/refresh", None, method="POST",
                         headers={"Cookie": "refreshToken=" + cookie})
        print(f"{'OK' if status == 401 else 'ÉCHEC'} | {label} : HTTP {status}, attendu 401")
        if status != 401:
            failures.append(label)
        return status == 401

    no_proxy = urllib.request.ProxyHandler({})
    jar = http.cookiejar.CookieJar()
    trusted = urllib.request.HTTPSHandler(context=ssl.create_default_context(cafile=ca_file))
    client = urllib.request.build_opener(no_proxy, trusted, urllib.request.HTTPCookieProcessor(jar))
    public = urllib.request.build_opener(no_proxy, trusted)
    seed = urllib.request.build_opener(no_proxy)
    untrusted = urllib.request.build_opener(no_proxy)
    try:
        request(untrusted, RELAY, "/api/status", 200)
    except urllib.error.URLError as exc:
        assert isinstance(exc.reason, ssl.SSLCertVerificationError)
        print("OK | autorité inconnue refusée par la validation TLS")
    else:
        raise AssertionError("L’autorité de test est déjà dans les autorités de confiance du système")
    assert request(public, RELAY, "/api/status", 200)["status"] == "UP"
    request(public, RELAY, "/api/admin/users", 404)
    request(public, RELAY, "/api/auth/register", 404, method="POST")
    request(public, RELAY, "/api/auth/login", 405)
    request(public, RELAY, "/api/users/profile", 401)
    request(public, RELAY, "/api/auth/refresh", 401, method="POST")
    request(public, RELAY, "/api/status", 403, headers={"Origin": "https://example.test"})
    print("OK | TLS de confiance, liste des routes, méthodes et profil protégé")

    email = "mobile-lab-" + secrets.token_hex(6) + "@example.test"
    password = "Aa7!" + secrets.token_urlsafe(22)
    account = {"email": email, "password": password}
    registration = request(seed, SPRING, "/api/auth/register", 201, method="POST",
                           body={**account, "firstName": "Mobile", "lastName": "Test"}, timeout=30)
    user_id = registration["user"]["id"]
    assert registration["user"]["emailVerified"] is False
    assert not registration.get("accessToken")
    request(seed, FIRESTORE, "/users/" + urllib.parse.quote(user_id, safe="") + "?updateMask.fieldPaths=emailVerified",
            200, method="PATCH", headers={"Authorization": "Bearer owner"},
            body={"fields": {"emailVerified": {"booleanValue": True}}})
    logged_in = request(client, RELAY, "/api/auth/login", 200, method="POST", body=account)
    previous = refresh_cookie(jar)
    assert logged_in["user"]["emailVerified"] is True
    assert logged_in["user"]["role"] == "ROLE_CLIENT" and logged_in["expiresInSeconds"] == 900
    profile = request(public, RELAY, "/api/users/profile", 200,
                      headers={"Authorization": "Bearer " + logged_in["accessToken"]})
    assert profile["id"] == user_id and profile["emailVerified"] is True
    print("OK | connexion du compte fictif confirmé dans l’émulateur")
    print("OK | cookie HttpOnly/Secure/SameSite Strict, profil authentifié")
    print("OK | inscription sans JWT et profil confirmé")

    refresh = request(client, RELAY, "/api/auth/refresh", 200, method="POST")
    current = refresh_cookie(jar)
    assert current != previous and refresh["user"]["emailVerified"] is True
    assert refresh["accessToken"] != logged_in["accessToken"]
    print("OK | nouveau JWT et nouveau cookie émis au refresh")
    if check_rejected("Rejet du refresh remplacé", previous):
        check_rejected("Révocation de la famille", current)
    else:
        print("NON VALIDÉ | révocation de la famille après rejet d’un ancien refresh")
    print("OK | emailVerified=true après renouvellement")

    new_login = request(client, RELAY, "/api/auth/login", 200, method="POST", body=account)
    issued = refresh_cookie(jar)
    request(client, RELAY, "/api/auth/logout", 204, method="POST")
    assert not any(cookie.name == "refreshToken" for cookie in jar)
    request(client, RELAY, "/api/auth/refresh", 401, method="POST")
    print("OK | logout 204, cookie supprimé et refresh sans cookie refusé")
    check_rejected("Révocation du refresh côté serveur après logout", issued)
    request(public, RELAY, "/api/users/profile", 200,
            headers={"Authorization": "Bearer " + new_login["accessToken"]})
    print("OBS | JWT encore accepté immédiatement après logout (durée annoncée : 900 s à l’émission)")
    return not failures


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--ca", required=True)
    options = parser.parse_args()
    try:
        passed = run(options.ca)
    except Exception as error:
        if isinstance(error, AssertionError):
            raise SystemExit(f"Échec du contrat : {error}") from None
        raise SystemExit(f"Échec du contrôle local : {type(error).__name__}") from None
    raise SystemExit(0 if passed else 1)
