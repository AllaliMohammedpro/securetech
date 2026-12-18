import unittest
from zap_gate import blocking_alerts


class ZapGateTests(unittest.TestCase):
    def test_missing_scan_is_rejected(self):
        with self.assertRaises(ValueError):
            blocking_alerts({"site": []})

    def test_high_blocks_while_lower_risks_remain_advisory(self):
        alerts = [{"riskcode": str(code)} for code in range(4)]
        self.assertEqual(alerts[3:], blocking_alerts({"site": [{"alerts": alerts}]}))
