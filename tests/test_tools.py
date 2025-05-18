import unittest
from darbot_tuner.tools import car_info, obd_info, run_scan, run_androbd, open_reference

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

if __name__ == '__main__':
    unittest.main()
