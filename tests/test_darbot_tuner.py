import unittest
from darbot_tuner import DarbotTuner
import threading
import requests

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


    def test_start_web_server(self):
        def run_server():
            self.tuner.start_web_server()

        server_thread = threading.Thread(target=run_server)
        server_thread.daemon = True
        server_thread.start()

        response = requests.get('http://localhost:5000')
        self.assertEqual(response.status_code, 200, "Failed to start web server")

    def test_api_command(self):
        def run_server():
            self.tuner.start_web_server()

        server_thread = threading.Thread(target=run_server)
        server_thread.daemon = True
        server_thread.start()

        response = requests.post('http://localhost:5000/api/command', json={'command': 'RPM'})
        self.assertEqual(response.status_code, 200, "Failed to send command via web server")
        self.assertIn('response', response.json(), "Invalid response from web server")

    def test_api_carinfo(self):
        def run_server():
            self.tuner.start_web_server()

        server_thread = threading.Thread(target=run_server)
        server_thread.daemon = True
        server_thread.start()

        response = requests.get('http://localhost:5000/api/carinfo')
        self.assertEqual(response.status_code, 200, "Failed to fetch car info via web server")
        self.assertIn('info', response.json(), "Invalid car info response")

    def test_api_obdinfo(self):
        def run_server():
            self.tuner.start_web_server()

        server_thread = threading.Thread(target=run_server)
        server_thread.daemon = True
        server_thread.start()

        response = requests.get('http://localhost:5000/api/obdinfo')
        self.assertEqual(response.status_code, 200, "Failed to fetch OBD info via web server")
        self.assertIn('info', response.json(), "Invalid OBD info response")

    def test_serve_web_app(self):
        def run_server():
            self.tuner.serve_web_app()

        server_thread = threading.Thread(target=run_server)
        server_thread.daemon = True
        server_thread.start()

        response = requests.get('http://localhost:5000')
        self.assertEqual(response.status_code, 200, "Failed to serve web app")

    def test_web_app_interface(self):
        def run_server():
            self.tuner.serve_web_app()

        server_thread = threading.Thread(target=run_server)
        server_thread.daemon = True
        server_thread.start()

        response = requests.get('http://localhost:5000')
        self.assertEqual(response.status_code, 200, "Failed to load web app interface")

        self.assertIn('<title>Darbot Tuner</title>', response.text, "Web app interface content mismatch")

    def test_web_app_script(self):
        def run_server():
            self.tuner.serve_web_app()

        server_thread = threading.Thread(target=run_server)
        server_thread.daemon = True
        server_thread.start()

        response = requests.get('http://localhost:5000/static/script.js')
        self.assertEqual(response.status_code, 200, "Failed to load web app script")

        self.assertIn('document.addEventListener', response.text, "Web app script content mismatch")

if __name__ == '__main__':
    unittest.main()
