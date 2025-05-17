import bluetooth
import obd
import logging
import os

try:
    from flask import Flask, request, jsonify, send_from_directory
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
        """Start a simple web server exposing API endpoints."""
        if not HAVE_FLASK:
            self.logger.info("Starting dummy web server")
            return

        app = Flask(__name__, static_folder='web_app', static_url_path='')

        @app.route('/')
        def index():
            return send_from_directory('web_app', 'index.html')

        @app.route('/api/command', methods=['POST'])
        def api_command():
            command = request.json.get('command')
            try:
                response = self.send_command(command)
                return jsonify({'response': response})
            except Exception as e:
                return jsonify({'error': str(e)}), 500

        @app.route('/api/freediag', methods=['POST'])
        def api_freediag():
            args = request.json.get('args') if request.json else None
            try:
                from .tools.freediag import run_scantool
                result = run_scantool(args)
                return jsonify(result)
            except Exception as e:
                return jsonify({'error': str(e)}), 500

        app.run(host='0.0.0.0', port=5000)

    def serve_web_app(self):
        self.start_web_server()
