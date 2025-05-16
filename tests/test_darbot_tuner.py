import unittest
from darbot_tuner import DarbotTuner

class TestDarbotTuner(unittest.TestCase):

    def setUp(self):
        self.tuner = DarbotTuner()

    def test_connect(self):
        try:
            self.tuner.connect()
        except Exception as e:
            self.fail(f"Connection failed with exception: {e}")

    def test_read_data(self):
        self.tuner.connect()
        data = self.tuner.read_data()
        self.assertIsNotNone(data, "Failed to read data from OBD-II device")

    def test_send_command(self):
        self.tuner.connect()
        response = self.tuner.send_command('RPM')
        self.assertIsNotNone(response, "Failed to send command to OBD-II device")

    def test_no_connection_error(self):
        with self.assertRaises(Exception):
            self.tuner.read_data()

        with self.assertRaises(Exception):
            self.tuner.send_command('RPM')

    def test_logging(self):
        with self.assertLogs('DarbotTuner', level='INFO') as cm:
            self.tuner.connect()
            self.assertIn('Connected to OBD-II device', cm.output[0])

if __name__ == '__main__':
    unittest.main()
