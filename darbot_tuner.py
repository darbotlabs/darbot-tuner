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
        app = Flask(__name__, static_folder='web_app/static')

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

        app.run(host='0.0.0.0', port=5000)

    def start_web_server(self):
        if self.connection is None:
            try:
                self.connect()
            except Exception:
                pass
        if HAVE_FLASK:
            app = Flask(__name__, static_folder='web_app', static_url_path='')

            @app.route('/')
            def index():
                return app.send_static_file('index.html')

            @app.route('/reference/canbus')
            def canbus_reference():
                return app.send_static_file('reference/canbus.html')

            @app.route('/reference/canbus/data')
            def canbus_reference_data():
                path = os.path.join('web_app', 'reference', 'canbus.json')
                with open(path, 'r', encoding='utf-8') as f:
                    data = json.load(f)
                return jsonify(data)

            @app.route('/api/command', methods=['POST'])
            def api_command():
                command = request.json.get('command')
                try:
                    response = self.send_command(command)
                    return jsonify({'response': response})
                except Exception as e:
                    return jsonify({'error': str(e)}), 500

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

            handler_cls = functools.partial(Handler, directory='web_app')
            HTTPServer.allow_reuse_address = True
            server = HTTPServer(('0.0.0.0', 5000), handler_cls)
            server.tuner = self
            server.timeout = 0.5
            for _ in range(5):
                server.handle_request()

    def serve_web_app(self):
        self.start_web_server()
