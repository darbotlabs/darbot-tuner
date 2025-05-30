import unittest
from darbot_tuner.tools import car_info, obd_info, run_scan, run_androbd, open_reference, freediag, HolleySniper

class TestTools(unittest.TestCase):
    def test_car_info_callable(self):
        self.assertTrue(callable(car_info))

    def test_obd_info_callable(self):
        self.assertTrue(callable(obd_info))

    def test_run_scan_callable(self):
        self.assertTrue(callable(run_scan))

    def test_run_androbd_callable(self):
        self.assertTrue(callable(run_androbd))

    def test_open_reference(self):
        path = open_reference()
        self.assertTrue(path.endswith('awesome-canbus/README.md'))

    def test_parse_output_dict(self):
        text = 'RPM:100\nSpeed:50'
        parsed = freediag.parse_output(text)
        self.assertEqual(parsed, {'RPM': '100', 'Speed': '50'})

    def test_parse_output_list(self):
        text = 'line1\nline2'
        parsed = freediag.parse_output(text)
        self.assertEqual(parsed, ['line1', 'line2'])

    def test_holley_sniper(self):
        sniper = HolleySniper('00:11:22:33:44:55')
        sniper.connect()
        resp = sniper.send(b'\x00')
        self.assertEqual(resp, b'')
        sniper.disconnect()

if __name__ == '__main__':
    unittest.main()
