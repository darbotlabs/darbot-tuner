import bluetooth
import functools
import json
import logging
import os
from http.server import HTTPServer, SimpleHTTPRequestHandler
import obd
from .tools import car_info, obd_info, run_scan, run_androbd

try:
    from flask import Flask, request, jsonify
    HAVE_FLASK = True
except Exception:
    HAVE_FLASK = False

class DarbotTuner:
    def __init__(self):
        self.connection = None
        self.logger = logging.getLogger('DarbotTuner')
        logging.basicConfig(level=logging.INFO)

    def connect(self):
        try:
            self.connection = obd.OBD()
            self.logger.info("Connected to OBD-II device")
        except Exception as e:
            self.logger.error(f"Failed to connect to OBD-II device: {e}")
            raise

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

    def expose_to_powershell(self):
        # Placeholder for PowerShell exposure functionality
        pass

    def expose_to_powerfx(self):
        # Placeholder for PowerFX exposure functionality
        pass

    def start_web_server(self):
        """Start a simple web server to expose a minimal web UI."""
        if self.connection is None:
            try:
                self.connect()
            except Exception:
                # Connection errors should not prevent the UI from starting
                pass

        web_dir = os.path.join(os.path.dirname(__file__), "web_app")

        if HAVE_FLASK:
            app = Flask(__name__, static_folder=web_dir, static_url_path="")

            @app.route("/")
            def index():
                return app.send_static_file("index.html")

            @app.route("/api/command", methods=["POST"])
            def api_command():
                command = request.json.get("command")
                try:
                    response = self.send_command(command)
                    return jsonify({"response": response})
                except Exception as e:
                    return jsonify({"error": str(e)}), 500

            @app.route("/api/car_info")
            def api_car_info():
                try:
                    output = car_info()
                    return jsonify({"output": output})
                except Exception as e:
                    return jsonify({"error": str(e)}), 500

            @app.route("/api/obd_info")
            def api_obd_info():
                try:
                    output = obd_info()
                    return jsonify({"output": output})
                except Exception as e:
                    return jsonify({"error": str(e)}), 500

            @app.route("/api/freediag")
            def api_freediag():
                try:
                    output = run_scan()
                    return jsonify({"output": output})
                except Exception as e:
                    return jsonify({"error": str(e)}), 500

            @app.route("/api/androbd")
            def api_androbd():
                try:
                    output = run_androbd()
                    return jsonify({"output": output})
                except Exception as e:
                    return jsonify({"error": str(e)}), 500

            app.run(host="0.0.0.0", port=5000, debug=False, use_reloader=False)
        else:
            class Handler(SimpleHTTPRequestHandler):
                def do_POST(self):
                    if self.path == "/api/command":
                        length = int(self.headers.get("Content-Length", 0))
                        body = self.rfile.read(length)
                        data = json.loads(body or b"{}")
                        command = data.get("command")
                        try:
                            response = self.server.tuner.send_command(command)
                            payload = json.dumps({"response": response}).encode()
                            self.send_response(200)
                        except Exception as e:
                            payload = json.dumps({"error": str(e)}).encode()
                            self.send_response(500)
                        self.send_header("Content-Type", "application/json")
                        self.end_headers()
                        self.wfile.write(payload)

                def do_GET(self):
                    if self.path == "/api/car_info":
                        self._handle_tool(car_info)
                    elif self.path == "/api/obd_info":
                        self._handle_tool(obd_info)
                    elif self.path == "/api/freediag":
                        self._handle_tool(run_scan)
                    elif self.path == "/api/androbd":
                        self._handle_tool(run_androbd)
                    else:
                        super().do_GET()

                def _handle_tool(self, func):
                    try:
                        output = func()
                        payload = json.dumps({"output": output}).encode()
                        self.send_response(200)
                    except Exception as e:
                        payload = json.dumps({"error": str(e)}).encode()
                        self.send_response(500)
                    self.send_header("Content-Type", "application/json")
                    self.end_headers()
                    self.wfile.write(payload)

            handler_cls = functools.partial(Handler, directory=web_dir)
            HTTPServer.allow_reuse_address = True
            server = HTTPServer(("0.0.0.0", 5000), handler_cls)
            server.tuner = self
            server.timeout = 0.1
            for _ in range(5):
                server.handle_request()
            server.server_close()

    def serve_web_app(self):
        self.start_web_server()
