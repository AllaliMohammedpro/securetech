"""Public origin validation does not perform DNS or external network requests."""
import importlib.util
import io
from pathlib import Path
import unittest
from unittest import mock

spec = importlib.util.spec_from_file_location("public_origin", Path(__file__).parents[1] / "aws" / "public_origin.py")
public_origin = importlib.util.module_from_spec(spec)
spec.loader.exec_module(public_origin)


class PublicOriginTests(unittest.TestCase):
    def test_public_ip_and_owned_dns_syntax(self):
        self.assertEqual("13.48.12.34", public_origin.normalize_public_host("13.48.12.34"))
        self.assertEqual("securetech.example.com", public_origin.normalize_public_host(" SecureTech.example.com. "))

    def test_private_addresses_urls_ports_and_shell_input_are_rejected(self):
        invalid = ["", "localhost", "127.0.0.1", "10.0.0.1", "169.254.169.254", "0.0.0.0",
                   "::1", "https://securetech.example.com", "13.48.12.34:443", "example.com/path",
                   "example.com;id", "$(id).example.com", "example.com\nID=x", "-bad.example.com",
                   "a..example.com", "127.0.0.999", "service.internal"]
        for host in invalid:
            with self.subTest(host=host), self.assertRaises(ValueError):
                public_origin.normalize_public_host(host)

    def test_metadata_uses_only_imdsv2_and_does_not_query_credentials(self):
        with mock.patch.object(public_origin.urllib.request, "urlopen",
                               side_effect=[io.BytesIO(b"metadata-test-token"), io.BytesIO(b"13.48.12.34")]) as open_url:
            self.assertEqual("13.48.12.34", public_origin.detect_public_ipv4())
        token_request, ip_request = [call.args[0] for call in open_url.call_args_list]
        self.assertEqual("PUT", token_request.get_method())
        self.assertEqual(public_origin.IMDS + "api/token", token_request.full_url)
        self.assertEqual(public_origin.IMDS + "meta-data/public-ipv4", ip_request.full_url)
        self.assertEqual("metadata-test-token", ip_request.get_header("X-aws-ec2-metadata-token"))


if __name__ == "__main__":
    unittest.main()
