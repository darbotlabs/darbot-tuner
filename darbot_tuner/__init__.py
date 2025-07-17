import functools
import json
import logging
import os
import subprocess
import obd
from http.server import HTTPServer, SimpleHTTPRequestHandler

# Optional bluetooth import
try:
    import bluetooth
    HAS_BLUETOOTH = True
except ImportError:
    bluetooth = None
    HAS_BLUETOOTH = False

from .tools.androbd import AndrOBDRunner
from .tools.holley_sniper import HolleySniper
from .tools.comprehensive_obd import ComprehensiveOBDManager
from .tools.canbus import CANBusManager
from .tools.nlweb import MicrosoftNLWebIntegration
from .tools import freediag as freediag_tool
from .tools import car_info, obd_info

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
        self.comprehensive_obd = ComprehensiveOBDManager()
        self.canbus_manager = CANBusManager()
        self.nlweb = MicrosoftNLWebIntegration()
        self.llm_prompt_template = "Analyze the following vehicle sensor data and provide insights: {data}"
        self.bluetooth_devices = []

    def connect(self, port=None):
        try:
            # Try different parameter names for OBD library compatibility
            if port:
                self.connection = obd.OBD(port)
            else:
                self.connection = obd.OBD()
            self.logger.info(f"Connected to OBD-II device on {self.connection.port if hasattr(self.connection, 'port') else 'default port'}")
            return True
        except Exception as e:
            self.logger.error(f"Failed to connect to OBD-II device: {e}")
            raise

    def disconnect(self):
        try:
            if self.connection:
                # OBD library doesn't have an explicit disconnect method,
                # but we can close the connection's port
                if hasattr(self.connection, 'close'):
                    self.connection.close()
                elif hasattr(self.connection, '_port') and hasattr(self.connection._port, 'close'):
                    self.connection._port.close()
                self.connection = None
                self.logger.info("Disconnected from OBD-II device")
                return True
            return False
        except Exception as e:
            self.logger.error(f"Error during disconnect: {e}")
            raise

    def scan_bluetooth(self):
        """Scan for available Bluetooth devices."""
        devices = []
        try:
            if HAS_BLUETOOTH:
                self.logger.info("Scanning for Bluetooth devices...")
                nearby_devices = bluetooth.discover_devices(duration=8, lookup_names=True)
                for addr, name in nearby_devices:
                    device = {"address": addr, "name": name or "Unknown"}
                    devices.append(device)
                    self.logger.info(f"Found Bluetooth device: {name} ({addr})")
                self.bluetooth_devices = devices
            else:
                self.logger.warning("Bluetooth not available. Make sure pybluez is installed.")
        except Exception as e:
            self.logger.error(f"Error scanning for Bluetooth devices: {e}")
        return devices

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

    def get_all_sensor_data(self):
        """Get data from all available sensors."""
        if not self.connection:
            self.logger.error("No connection to OBD-II device")
            raise Exception("No connection to OBD-II device")
            
        results = {}
        for command in self.connection.supported_commands:
            try:
                response = self.connection.query(command)
                if response.value is not None:
                    results[command.name] = {
                        'value': str(response.value),
                        'unit': str(response.unit) if hasattr(response, 'unit') else None
                    }
            except Exception as e:
                self.logger.debug(f"Failed to query {command.name}: {e}")
                
        return results

    def analyze_with_llm(self, message, sensor_data=None):
        """Analyze vehicle data with LLM integration."""
        try:
            if not sensor_data and self.connection:
                sensor_data = self.get_all_sensor_data()
                
            # This is a simplified implementation. In a real app, you'd connect to an actual LLM API
            # For now, we'll just return a simulated response
            if not sensor_data:
                return "I don't have any sensor data to analyze. Please connect to your vehicle first."
                
            # Simple response generation based on the data available
            response = f"Based on your message: '{message}'\n\nHere's what I found in your vehicle data:\n"
            
            if sensor_data.get("RPM"):
                rpm = sensor_data["RPM"]["value"]
                response += f"- Engine RPM: {rpm}\n"
                
            if sensor_data.get("SPEED"):
                speed = sensor_data["SPEED"]["value"]
                response += f"- Vehicle speed: {speed}\n"
                
            if sensor_data.get("COOLANT_TEMP"):
                temp = sensor_data["COOLANT_TEMP"]["value"]
                response += f"- Coolant temperature: {temp}\n"
                
            return response
        except Exception as e:
            self.logger.error(f"LLM analysis failed: {e}")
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
            result = freediag_tool.run_scan(args)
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
                
            @app.route('/health')
            def health():
                """Health check endpoint for Docker and monitoring."""
                try:
                    # Simple health check - ensure the service is responding
                    status = {
                        'status': 'healthy',
                        'timestamp': str(os.times()),
                        'connection_status': 'connected' if self.connection else 'disconnected'
                    }
                    return jsonify(status)
                except Exception as e:
                    return jsonify({'status': 'unhealthy', 'error': str(e)}), 500
                
            @app.route('/api/connect', methods=['GET'])
            def api_connect():
                try:
                    self.connect()
                    return jsonify({'status': 'connected'})
                except Exception as e:
                    return jsonify({'error': str(e)}), 500
                    
            @app.route('/api/disconnect', methods=['GET'])
            def api_disconnect():
                try:
                    self.disconnect()
                    return jsonify({'status': 'disconnected'})
                except Exception as e:
                    return jsonify({'error': str(e)}), 500
                    
            @app.route('/api/scan', methods=['GET'])
            def api_scan():
                try:
                    devices = self.scan_bluetooth()
                    return jsonify({'devices': devices})
                except Exception as e:
                    return jsonify({'error': str(e)}), 500

            @app.route('/api/command', methods=['POST'])
            def api_command():
                command = request.json.get('command')
                try:
                    response = self.send_command(command)
                    return jsonify({'response': response})
                except Exception as e:
                    return jsonify({'error': str(e)}), 500
                    
            @app.route('/api/status', methods=['GET'])
            def api_status():
                connected = self.connection is not None
                return jsonify({
                    'connected': connected,
                    'device': str(self.connection.port) if connected else None
                })
                
            @app.route('/api/sensors', methods=['GET'])
            def api_sensors():
                try:
                    data = self.get_all_sensor_data()
                    return jsonify({'data': data})
                except Exception as e:
                    return jsonify({'error': str(e)}), 500
                    
            @app.route('/api/launch/androbd', methods=['POST'])
            def api_launch_androbd():
                try:
                    # Run in a new process so it doesn't block the server
                    subprocess.Popen(["python", "-m", "darbot_tuner.tools.androbd"])
                    return jsonify({'status': 'launched'})
                except Exception as e:
                    return jsonify({'error': str(e)}), 500
                    
            @app.route('/api/launch/freediag', methods=['POST'])
            def api_launch_freediag():
                try:
                    result = self.run_freediag_scan()
                    return jsonify({'output': result})
                except Exception as e:
                    return jsonify({'error': str(e)}), 500
                    
            @app.route('/api/tools/car_info', methods=['GET'])
            def api_car_info():
                try:
                    info = car_info()
                    return jsonify({'info': info})
                except Exception as e:
                    return jsonify({'error': str(e)}), 500
                    
            @app.route('/api/tools/obd_info', methods=['GET'])
            def api_obd_info():
                try:
                    info = obd_info()
                    return jsonify({'info': info})
                except Exception as e:
                    return jsonify({'error': str(e)}), 500
                    
            @app.route('/api/tools/launch', methods=['POST'])
            def api_launch_tool():
                tool = request.json.get('tool')
                try:
                    # This would integrate with specific tools based on selection
                    return jsonify({'status': f'Tool {tool} functionality not yet implemented'})
                except Exception as e:
                    return jsonify({'error': str(e)}), 500
                    
            @app.route('/api/tools/comprehensive_scan', methods=['GET'])
            def api_comprehensive_scan():
                try:
                    if not self.comprehensive_obd.connection:
                        self.comprehensive_obd.connect_obd()
                    results = self.comprehensive_obd.run_comprehensive_scan()
                    return jsonify({'results': results})
                except Exception as e:
                    return jsonify({'error': str(e)}), 500
                    
            @app.route('/api/tools/vehicle_info', methods=['GET'])
            def api_comprehensive_vehicle_info():
                try:
                    if not self.comprehensive_obd.connection:
                        self.comprehensive_obd.connect_obd()
                    info = self.comprehensive_obd.get_comprehensive_vehicle_info()
                    return jsonify({'vehicle_info': info})
                except Exception as e:
                    return jsonify({'error': str(e)}), 500
                    
            @app.route('/api/tools/capabilities', methods=['GET'])
            def api_tool_capabilities():
                try:
                    status = self.comprehensive_obd.get_tool_integration_status()
                    return jsonify({'capabilities': status})
                except Exception as e:
                    return jsonify({'error': str(e)}), 500
                    
            @app.route('/api/holley/connect', methods=['POST'])
            def api_holley_connect():
                data = request.json
                address = data.get('address')
                port = data.get('port', 1)
                try:
                    self.connect_sniper(address, port)
                    return jsonify({'status': 'connected', 'address': address})
                except Exception as e:
                    return jsonify({'error': str(e)}), 500
                    
            @app.route('/api/holley/send', methods=['POST'])
            def api_holley_send():
                data = request.json
                message = data.get('message', b'')
                if isinstance(message, str):
                    message = message.encode()
                try:
                    response = self.sniper_send(message)
                    return jsonify({'response': response.decode() if isinstance(response, bytes) else str(response)})
                except Exception as e:
                    return jsonify({'error': str(e)}), 500
                    
            @app.route('/api/holley/disconnect', methods=['POST'])
            def api_holley_disconnect():
                try:
                    self.disconnect_sniper()
                    return jsonify({'status': 'disconnected'})
                except Exception as e:
                    return jsonify({'error': str(e)}), 500

            @app.route('/api/nlweb/analyze', methods=['POST'])
            def api_nlweb_analyze():
                """Microsoft NLWeb integration for natural language processing."""
                data = request.json
                query = data.get('query', '')
                try:
                    # Get current vehicle data for context
                    vehicle_data = None
                    if self.connection:
                        vehicle_data = self.get_all_sensor_data()
                    
                    # Process with NLWeb
                    response = self.nlweb.process_query(query, vehicle_data)
                    return jsonify(response)
                except Exception as e:
                    return jsonify({'error': str(e)}), 500
                    
            @app.route('/api/llm/analyze', methods=['POST'])
            def api_llm_analyze():
                message = request.json.get('message')
                try:
                    response = self.analyze_with_llm(message)
                    return jsonify({'response': response})
                except Exception as e:
                    return jsonify({'error': str(e)}), 500
                    
            @app.route('/api/mcp/integrate', methods=['POST'])
            def api_mcp_integrate():
                """MCP (Model Context Protocol) integration."""
                try:
                    # Load MCP configuration
                    mcp_config_path = os.path.join(os.path.dirname(__file__), '..', 'mcp.json')
                    if os.path.exists(mcp_config_path):
                        with open(mcp_config_path, 'r') as f:
                            mcp_config = json.load(f)
                        return jsonify({'mcp_config': mcp_config, 'status': 'integrated'})
                    else:
                        return jsonify({'error': 'MCP configuration not found'}), 404
                except Exception as e:
                    return jsonify({'error': str(e)}), 500
                    
            @app.route('/api/canbus/scan', methods=['GET'])
            def api_canbus_scan():
                """Scan for available CAN interfaces."""
                try:
                    interfaces = self.canbus_manager.scan_can_interfaces()
                    return jsonify({'interfaces': interfaces})
                except Exception as e:
                    return jsonify({'error': str(e)}), 500
                    
            @app.route('/api/canbus/monitor', methods=['POST'])
            def api_canbus_monitor():
                """Start/stop CAN bus monitoring."""
                data = request.json
                action = data.get('action', 'start')
                interface = data.get('interface', 'vcan0')
                try:
                    if action == 'start':
                        result = self.canbus_manager.start_monitoring(interface)
                    else:
                        result = self.canbus_manager.stop_monitoring()
                    return jsonify(result)
                except Exception as e:
                    return jsonify({'error': str(e)}), 500
                    
            @app.route('/api/canbus/inject', methods=['POST'])
            def api_canbus_inject():
                """Inject CAN message."""
                data = request.json
                interface = data.get('interface', 'vcan0')
                can_id = int(data.get('can_id', '0x123'), 16)
                message_data = bytes.fromhex(data.get('data', '00'))
                try:
                    result = self.canbus_manager.inject_message(interface, can_id, message_data)
                    return jsonify(result)
                except Exception as e:
                    return jsonify({'error': str(e)}), 500
                    
            @app.route('/api/canbus/analyze', methods=['POST'])
            def api_canbus_analyze():
                """Analyze CAN traffic."""
                data = request.json
                duration = data.get('duration', 10)
                try:
                    result = self.canbus_manager.analyze_traffic(duration)
                    return jsonify(result)
                except Exception as e:
                    return jsonify({'error': str(e)}), 500
                    
            @app.route('/api/canbus/tools', methods=['GET'])
            def api_canbus_tools():
                """Get awesome-canbus tools information."""
                try:
                    tools = self.canbus_manager.get_awesome_canbus_tools()
                    return jsonify(tools)
                except Exception as e:
                    return jsonify({'error': str(e)}), 500
                    
            @app.route('/api/nlweb/capabilities', methods=['GET'])
            def api_nlweb_capabilities():
                """Get NLWeb integration capabilities."""
                try:
                    capabilities = self.nlweb.get_capabilities()
                    return jsonify(capabilities)
                except Exception as e:
                    return jsonify({'error': str(e)}), 500

            @app.route('/api/connect', methods=['POST'])
            def api_connect_post():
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
            def api_disconnect_post():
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

def main():
    """Main entry point for CLI usage."""
    import argparse
    
    parser = argparse.ArgumentParser(description='Darbot Tuner - Vehicle Diagnostics Tool')
    parser.add_argument('--web', action='store_true', help='Start the web application')
    parser.add_argument('--port', type=int, default=5000, help='Port for the web server (default: 5000)')
    parser.add_argument('--connect', action='store_true', help='Auto-connect to available OBD-II device')
    parser.add_argument('--scan', action='store_true', help='Scan for Bluetooth devices')
    parser.add_argument('--device', type=str, help='Bluetooth device address or serial port to connect to')
    parser.add_argument('--androbd', action='store_true', help='Launch AndrOBD integration')
    parser.add_argument('--freediag', action='store_true', help='Launch FreeDiag integration')
    parser.add_argument('--carhacking', action='store_true', help='Launch Car Hacking Tools')
    
    args = parser.parse_args()
    tuner = DarbotTuner()
    
    print('Darbot Tuner - Integrated Vehicle Diagnostics Platform')
    
    # Scan for devices if requested
    if args.scan:
        print('Scanning for Bluetooth devices...')
        devices = tuner.scan_bluetooth()
        if devices:
            print(f'Found {len(devices)} devices:')
            for device in devices:
                print(f"  - {device.get('name', 'Unknown')} ({device.get('address')})")
        else:
            print('No Bluetooth devices found')
    
    # Connect to device if requested
    if args.connect:
        try:
            if args.device:
                print(f'Connecting to device: {args.device}...')
                tuner.connect(args.device)
            else:
                print('Connecting to default OBD-II device...')
                tuner.connect()
            print('Connected successfully')
        except Exception as e:
            print(f'Connection error: {e}')
            if not args.web:  # If not running web, exit on connection failure
                return 1
    
    # Launch specific tools if requested
    if args.androbd:
        print('Launching AndrOBD integration...')
        try:
            result = tuner.run_androbd()
            print(f'AndrOBD result: {result}')
        except Exception as e:
            print(f'AndrOBD error: {e}')
    
    if args.freediag:
        print('Launching FreeDiag integration...')
        try:
            result = tuner.run_freediag_scan()
            print(f'FreeDiag result: {result}')
        except Exception as e:
            print(f'FreeDiag error: {e}')
    
    if args.carhacking:
        print('Launching Car Hacking Tools...')
        # This would implement car hacking tools functionality
        print('Car Hacking Tools launched')
    
    # Start web server if requested or no specific action was given
    if args.web or not any([args.scan, args.androbd, args.freediag, args.carhacking]) and not args.connect:
        print(f'Starting web server on port {args.port}...')
        print(f'Open your browser to http://localhost:{args.port}')
        try:
            tuner.serve_web_app()
        except KeyboardInterrupt:
            print('\nWeb server stopped')
        except Exception as e:
            print(f'Web server error: {e}')
            return 1
    
    return 0