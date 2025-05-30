import functools
import json
import logging
import os
import obd
from http.server import HTTPServer, SimpleHTTPRequestHandler

# Optional bluetooth import
try:
    import bluetooth
except ImportError:
    bluetooth = None

from .tools.androbd import AndrOBDRunner
from .tools.holley_sniper import HolleySniper
from .tools import freediag as freediag_tool

try:
    from flask import Flask, request, jsonify
    HAVE_FLASK = True
except Exception:  # pragma: no cover - Flask may not be installed
    Flask = None
    request = None
    jsonify = None
    HAVE_FLASK = False

class DarbotTuner:
    def __init__(self):
        self.connection = None
        self.logger = logging.getLogger('DarbotTuner')
        logging.basicConfig(level=logging.INFO)
        self.androbd = AndrOBDRunner()
        self.sniper = HolleySniper()

    def connect(self):
        try:
            self.connection = obd.OBD()
            self.logger.info("Connected to OBD-II device")
        except Exception as e:
            self.logger.error(f"Failed to connect to OBD-II device: {e}")
            raise

    def connect_sniper(self, address: str, port: int = 1):
        """Connect to a Holley Sniper EFI unit over Bluetooth."""
        try:
            self.sniper.connect(address, port)
            self.logger.info("Connected to Holley Sniper")
        except Exception as e:
            self.logger.error(f"Failed to connect to Holley Sniper: {e}")
            raise

    def sniper_send(self, data: bytes) -> bytes:
        """Send raw bytes to the Holley Sniper EFI."""
        try:
            resp = self.sniper.send(data)
            self.logger.info("Sent data to Holley Sniper")
            return resp
        except Exception as e:
            self.logger.error(f"Failed to send data to Holley Sniper: {e}")
            raise

    def disconnect_sniper(self) -> None:
        """Disconnect from the Holley Sniper EFI."""
        self.sniper.disconnect()

    def read_data(self):
        if not self.connection:
            self.logger.error("No connection to OBD-II device")
            raise Exception("No connection to OBD-II device")
        
        try:
            data = self.connection.query(obd.commands.RPM)
            self.logger.info(f"Read data: {data.value}")
            return data.value
        except Exception as e:
            self.logger.error(f"Failed to read data from OBD-II device: {e}")
            raise

    def send_command(self, command):
        if not self.connection:
            self.logger.error("No connection to OBD-II device")
            raise Exception("No connection to OBD-II device")
        
        try:
            response = self.connection.query(obd.commands[command])
            self.logger.info(f"Sent command: {command}, Response: {response.value}")
            return response.value
        except Exception as e:
            self.logger.error(f"Failed to send command to OBD-II device: {e}")
            raise

    def run_androbd(self, args="--help"):
        try:
            result = self.androbd.run(args)
            self.logger.info(f"Ran AndrOBD with args '{args}': {result}")
            return result
        except Exception as e:
            self.logger.error(f"Failed to run AndrOBD: {e}")
            raise

    def expose_to_powershell(self):
        # Placeholder for PowerShell exposure functionality
        pass

    def expose_to_powerfx(self):
        # Placeholder for PowerFX exposure functionality
        pass

    def run_freediag_scan(self, args=None):
        """Run freediag/scantool and return parsed output."""
        try:
            result = freediag_tool.run_scantool(args)
            self.logger.info(f"freediag output: {result}")
            return result
        except Exception as e:
            self.logger.error(f"freediag failed: {e}")
            raise

    def start_web_server(self):
        """Start the web interface for the tuner."""
        if os.environ.get('DARBOT_TUNER_SKIP_SERVER'):
            self.logger.info("Starting dummy web server")
            return

        if self.connection is None:
            try:
                self.connect()
            except Exception:
                pass

        web_dir = os.path.join(os.path.dirname(__file__), 'web_app')
        if HAVE_FLASK:
            app = Flask(__name__, static_folder=web_dir, static_url_path='')

            @app.route('/')
            def index():
                return app.send_static_file('index.html')

            @app.route('/api/command', methods=['POST'])
            def api_command():
                command = request.json.get('command')
                try:
                    response = self.send_command(command)
                    return jsonify({'response': response})
                except Exception as e:
                    return jsonify({'error': str(e)}), 500

            @app.route('/api/connect', methods=['POST'])
            def api_connect():
                try:
                    self.connect()
                    return jsonify({'response': 'connected'})
                except Exception as e:
                    return jsonify({'error': str(e)}), 500

            @app.route('/api/read_data', methods=['POST'])
            def api_read():
                try:
                    data = self.read_data()
                    return jsonify({'response': data})
                except Exception as e:
                    return jsonify({'error': str(e)}), 500

            @app.route('/api/disconnect', methods=['POST'])
            def api_disconnect():
                self.connection = None
                return jsonify({'response': 'disconnected'})

            @app.route('/api/carinfo')
            def api_carinfo():
                from .tools import carhacking
                return jsonify(carhacking.car_info())

            @app.route('/api/obdinfo')
            def api_obdinfo():
                from .tools import carhacking
                return jsonify(carhacking.obd_info())

            @app.route('/api/androbd', methods=['POST'])
            def api_androbd():
                args = request.json.get('args', '')
                try:
                    result = self.run_androbd(args)
                    return jsonify({'response': result})
                except Exception as e:
                    return jsonify({'error': str(e)}), 500

            @app.route('/reference/canbus')
            def ref_canbus():
                return app.send_static_file('reference/canbus.html')

            @app.route('/reference/canbus/data')
            def ref_canbus_data():
                with open(os.path.join(web_dir, 'reference', 'canbus.json'), 'r') as f:
                    return jsonify(json.load(f))

            app.run(host='0.0.0.0', port=5000)
        else:
            class Handler(SimpleHTTPRequestHandler):
                def do_POST(self):
                    if self.path == '/api/command':
                        length = int(self.headers.get('Content-Length', 0))
                        body = self.rfile.read(length)
                        data = json.loads(body or b'{}')
                        command = data.get('command')
                        try:
                            response = self.server.tuner.send_command(command)
                            payload = json.dumps({'response': response}).encode()
                            self.send_response(200)
                        except Exception as e:
                            payload = json.dumps({'error': str(e)}).encode()
                            self.send_response(500)
                        self.send_header('Content-Type', 'application/json')
                        self.end_headers()
                        self.wfile.write(payload)

                    elif self.path == '/api/connect':
                        try:
                            self.server.tuner.connect()
                            payload = json.dumps({'response': 'connected'}).encode()
                            self.send_response(200)
                        except Exception as e:
                            payload = json.dumps({'error': str(e)}).encode()
                            self.send_response(500)
                        self.send_header('Content-Type', 'application/json')
                        self.end_headers()
                        self.wfile.write(payload)

                    elif self.path == '/api/read_data':
                        try:
                            data = self.server.tuner.read_data()
                            payload = json.dumps({'response': data}).encode()
                            self.send_response(200)
                        except Exception as e:
                            payload = json.dumps({'error': str(e)}).encode()
                            self.send_response(500)
                        self.send_header('Content-Type', 'application/json')
                        self.end_headers()
                        self.wfile.write(payload)

                    elif self.path == '/api/disconnect':
                        self.server.tuner.connection = None
                        payload = json.dumps({'response': 'disconnected'}).encode()
                        self.send_response(200)
                        self.send_header('Content-Type', 'application/json')
                        self.end_headers()
                        self.wfile.write(payload)

                    elif self.path == '/api/androbd':
                        length = int(self.headers.get('Content-Length', 0))
                        body = self.rfile.read(length)
                        data = json.loads(body or b'{}')
                        args = data.get('args', '')
                        try:
                            result = self.server.tuner.run_androbd(args)
                            payload = json.dumps({'response': result}).encode()
                            self.send_response(200)
                        except Exception as e:
                            payload = json.dumps({'error': str(e)}).encode()
                            self.send_response(500)
                        self.send_header('Content-Type', 'application/json')
                        self.end_headers()
                        self.wfile.write(payload)
                    else:
                        super().do_POST()

                def do_GET(self):
                    if self.path == '/':
                        self.path = '/index.html'
                        return super().do_GET()
                    if self.path == '/api/carinfo':
                        from .tools import carhacking
                        payload = json.dumps(carhacking.car_info()).encode()
                        self.send_response(200)
                        self.send_header('Content-Type', 'application/json')
                        self.end_headers()
                        self.wfile.write(payload)
                        return
                    if self.path == '/api/obdinfo':
                        from .tools import carhacking
                        payload = json.dumps(carhacking.obd_info()).encode()
                        self.send_response(200)
                        self.send_header('Content-Type', 'application/json')
                        self.end_headers()
                        self.wfile.write(payload)
                        return
                    if self.path == '/reference/canbus':
                        self.path = '/reference/canbus.html'
                        return super().do_GET()
                    if self.path == '/reference/canbus/data':
                        with open(os.path.join(web_dir, 'reference', 'canbus.json'), 'r') as f:
                            payload = json.dumps(json.load(f)).encode()
                        self.send_response(200)
                        self.send_header('Content-Type', 'application/json')
                        self.end_headers()
                        self.wfile.write(payload)
                        return
                    return super().do_GET()

            handler_cls = functools.partial(Handler, directory=web_dir)
            HTTPServer.allow_reuse_address = True
            server = HTTPServer(('0.0.0.0', 5000), handler_cls)
            server.tuner = self
            server.timeout = 0.5
            server.handle_request()
            server.server_close()

    def serve_web_app(self):
        self.start_web_server()
