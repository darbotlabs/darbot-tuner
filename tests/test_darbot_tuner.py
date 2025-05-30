import sys
import unittest
import threading
from tests.stubs import bluetooth as bluetooth_stub
from tests.stubs import obd as obd_stub
from tests.stubs import requests as requests_stub
sys.modules['bluetooth'] = bluetooth_stub
sys.modules['obd'] = obd_stub
sys.modules['requests'] = requests_stub
from darbot_tuner import DarbotTuner
import requests
import time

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

    def _run_with_server(self, target, request_func):
        server_thread = threading.Thread(target=target)
        server_thread.daemon = True
        server_thread.start()
        time.sleep(0.5)
        try:
            return request_func()
        finally:
            server_thread.join(timeout=3)

    def test_start_web_server(self):
        response = self._run_with_server(
            self.tuner.start_web_server,
            lambda: requests.get('http://localhost:5000')
        )
        self.assertEqual(response.status_code, 200, "Failed to start web server")

    def test_api_command(self):
        response = self._run_with_server(
            self.tuner.start_web_server,
            lambda: requests.post('http://localhost:5000/api/command', json={'command': 'RPM'})
        )
        self.assertEqual(response.status_code, 200, "Failed to send command via web server")
        self.assertIn('response', response.json(), "Invalid response from web server")

    def test_api_connect(self):
        response = self._run_with_server(
            self.tuner.start_web_server,
            lambda: requests.post('http://localhost:5000/api/connect')
        )
        self.assertEqual(response.status_code, 200, "Failed to connect via web server")
        self.assertIn('response', response.json(), "Invalid response from web server")

    def test_api_read_data(self):
        response = self._run_with_server(
            self.tuner.start_web_server,
            lambda: requests.post('http://localhost:5000/api/read_data')
        )
        self.assertEqual(response.status_code, 200, "Failed to read data via web server")
        self.assertIn('response', response.json(), "Invalid response from web server")

    def test_api_disconnect(self):
        response = self._run_with_server(
            self.tuner.start_web_server,
            lambda: requests.post('http://localhost:5000/api/disconnect')
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json().get('response'), 'disconnected')

    def test_api_carinfo(self):
        def run_server():
            self.tuner.start_web_server()

        server_thread = threading.Thread(target=run_server)
        server_thread.daemon = True
        server_thread.start()

        response = requests.get('http://localhost:5000/api/carinfo')
        self.assertEqual(response.status_code, 200, "Failed to get car info via web server")
        self.assertIsInstance(response.json(), dict)

    def test_api_androbd(self):
        def run_server():
            self.tuner.start_web_server()

        server_thread = threading.Thread(target=run_server)
        server_thread.daemon = True
        server_thread.start()

        response = requests.post('http://localhost:5000/api/androbd', json={'args': '--version'})
        self.assertEqual(response.status_code, 200, "Failed to access AndrOBD endpoint")
        self.assertIn('response', response.json(), "Invalid AndrOBD endpoint response")

    def test_serve_web_app(self):
        response = self._run_with_server(
            self.tuner.serve_web_app,
            lambda: requests.get('http://localhost:5000')
        )
        self.assertEqual(response.status_code, 200, "Failed to serve web app")

    def test_web_app_interface(self):
        response = self._run_with_server(
            self.tuner.serve_web_app,
            lambda: requests.get('http://localhost:5000')
        )
        self.assertEqual(response.status_code, 200, "Failed to load web app interface")
        self.assertIn('<title>Darbot Tuner</title>', response.text, "Web app interface content mismatch")

    def test_web_app_script(self):
        response = self._run_with_server(
            self.tuner.serve_web_app,
            lambda: requests.get('http://localhost:5000/static/script.js')
        )
        self.assertEqual(response.status_code, 200, "Failed to load web app script")
        self.assertIn('document.addEventListener', response.text, "Web app script content mismatch")

    def test_canbus_reference_page(self):
        def run_server():
            self.tuner.serve_web_app()

        server_thread = threading.Thread(target=run_server)
        server_thread.daemon = True
        server_thread.start()

        response = requests.get('http://localhost:5000/reference/canbus')
        self.assertEqual(response.status_code, 200, "Failed to load CAN bus reference page")

    def test_canbus_data(self):
        def run_server():
            self.tuner.serve_web_app()

        server_thread = threading.Thread(target=run_server)
        server_thread.daemon = True
        server_thread.start()

        response = requests.get('http://localhost:5000/reference/canbus/data')
        self.assertEqual(response.status_code, 200)
        self.assertIsInstance(response.json(), dict)

    def test_api_obdinfo(self):
        def run_server():
            self.tuner.start_web_server()

        server_thread = threading.Thread(target=run_server)
        server_thread.daemon = True
        server_thread.start()

        response = requests.get('http://localhost:5000/api/obdinfo')
        self.assertEqual(response.status_code, 200)
        self.assertIn('output', response.json())

    def test_nav_tab_count(self):
        with open('darbot_tuner/web_app/index.html', 'r') as f:
            html = f.read()
        # Updated to reflect comprehensive functionality with all tool integrations
        self.assertEqual(html.count('data-page'), 12)

if __name__ == '__main__':
    unittest.main()
