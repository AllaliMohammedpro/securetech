"""Regression: a date-only Sonar token expiry must survive a scan across midnight."""
from datetime import datetime, timedelta, timezone
import unittest

from sonarqube_ci import token_expiration


class SonarTokenExpirationTests(unittest.TestCase):
    def test_scan_crossing_midnight_keeps_valid_authentication(self):
        start = datetime(2026, 12, 19, 23, 59, 30, tzinfo=timezone.utc)
        expiration = datetime.fromisoformat(token_expiration(start)).replace(tzinfo=timezone.utc)
        self.assertGreater(expiration, start + timedelta(minutes=20))
        self.assertGreaterEqual(expiration - start, timedelta(days=1))
        self.assertLessEqual(expiration - start, timedelta(days=2))

    def test_expiry_is_based_on_utc_even_across_year_and_timezone_boundaries(self):
        start = datetime(2027, 1, 1, 0, 15, tzinfo=timezone(timedelta(hours=2)))
        self.assertEqual("2027-01-02", token_expiration(start))


if __name__ == "__main__":
    unittest.main()
