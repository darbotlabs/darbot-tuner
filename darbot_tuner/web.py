"""Single Flask application factory for the Darbot Tuner web/API surface."""

import json
from ipaddress import ip_address
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

from flask import Flask, jsonify, request

from .telemetry import TelemetryService


def create_app(tuner=None, telemetry=None, log_dir=None):
    from . import DarbotTuner

    web_dir = Path(__file__).resolve().parent / "web_app"
    app = Flask(__name__, static_folder=str(web_dir), static_url_path="")
    tuner = tuner or DarbotTuner()
    telemetry = telemetry or TelemetryService(
        tuner,
        can_manager=tuner.canbus_manager,
        fobd_provider=tuner.fobd,
        output_dir=log_dir,
    )
    app.extensions["darbot_tuner"] = tuner
    app.extensions["darbot_telemetry"] = telemetry
    tuner.comprehensive_obd.telemetry = telemetry

    local_state_routes = frozenset(
        {
            "/api/connect",
            "/api/disconnect",
            "/api/telemetry/log/start",
            "/api/telemetry/log/stop",
            "/api/canbus/monitor",
            "/api/command",
            "/api/dtc/clear",
            "/api/fobd/modules/obd2_powertrain/dtcs/clear",
            "/api/canbus/inject",
            "/api/holley/connect",
            "/api/holley/send",
            "/api/holley/disconnect",
            "/api/launch/androbd",
            "/api/launch/freediag",
            "/api/tools/launch",
            "/api/tools/car_info",
            "/api/tools/obd_info",
            "/api/tools/comprehensive_scan",
            "/api/androbd",
        }
    )

    def is_loopback(value):
        try:
            address = ip_address(str(value or "").split("%", 1)[0])
        except ValueError:
            return False
        mapped = getattr(address, "ipv4_mapped", None)
        return bool(address.is_loopback or (mapped and mapped.is_loopback))

    @app.before_request
    def protect_local_state_routes():
        if request.method != "POST" or request.path not in local_state_routes:
            return None
        if not is_loopback(request.remote_addr):
            return (
                jsonify(
                    {
                        "error": "Vehicle and capture state may only be changed from the local machine",
                        "type": "PermissionError",
                    }
                ),
                403,
            )
        host = urlsplit(request.host_url).hostname
        if host != "localhost" and not is_loopback(host):
            return jsonify(
                {
                    "error": "Vehicle operations require a loopback Host",
                    "type": "PermissionError",
                }
            ), 403
        origin = request.headers.get("Origin")
        expected_origin = request.host_url.rstrip("/")
        if origin and origin.rstrip("/") != expected_origin:
            return (
                jsonify(
                    {
                        "error": "Cross-origin vehicle state changes are not permitted",
                        "type": "PermissionError",
                    }
                ),
                403,
            )
        return None

    def payload():
        return request.get_json(silent=True) or {}

    def confirmed(data):
        if data.get("confirmed") is not True:
            raise PermissionError(
                "Confirm this requested operation with confirmed: true"
            )

    def launch_external(tool):
        from .tools.process_runner import arguments

        data = payload()
        confirmed(data)
        tool = str(tool or "").lower()
        capability_key = "car_info" if tool == "carhacking" else tool
        capabilities = tuner.external_tool_capabilities()
        if capability_key not in capabilities:
            raise ValueError(f"Unknown external tool {tool!r}")
        tool_args = arguments(data.get("args"))
        if "release_obd" in data and not isinstance(data["release_obd"], bool):
            raise ValueError("release_obd must be a JSON boolean")
        # The user can hand the adapter to an external owner without a second
        # process racing Darbot on the same COM port. Never reconnect implicitly.
        released = False
        if data.get("release_obd") and capabilities[capability_key].get("available"):
            telemetry.stop_logging()
            if tuner.connection is not None:
                tuner.disconnect()
                released = True
        result = tuner.run_external_tool(tool, tool_args)
        result = dict(result)
        result["darbot_connection_released"] = released
        if tuner.is_connected:
            result["adapter_ownership_note"] = (
                "Darbot still owns its selected port; an external tool must use another port or request release_obd"
            )
        failed = result.get("returncode") not in (None, 0) or result.get(
            "status"
        ) not in {"succeeded", "started"}
        return jsonify(result), (502 if failed else 200)

    @app.before_request
    def validate_json_payload():
        if request.method == "POST" and request.path.startswith("/api/"):
            if request.get_data() and not isinstance(
                request.get_json(silent=True), dict
            ):
                return error_response(ValueError("Request body must be a JSON object"))
        return None

    def error_response(exc, default_status=500):
        if isinstance(exc, PermissionError):
            status = 403
        elif isinstance(exc, TimeoutError):
            status = 504
        elif isinstance(exc, (ValueError, TypeError)):
            status = 400
        elif isinstance(exc, ConnectionError):
            status = 409
        elif isinstance(exc, FileNotFoundError):
            status = 404
        else:
            status = default_status
        return jsonify({"error": str(exc), "type": type(exc).__name__}), status

    @app.get("/")
    def index():
        return app.send_static_file("index.html")

    @app.get("/health")
    def health():
        connection = tuner.connection_info()
        return jsonify(
            {
                "status": "healthy",
                "service": "Darbot Tuner",
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "connection": connection,
            }
        )

    @app.get("/api/status")
    def api_status():
        return jsonify(tuner.connection_info())

    @app.get("/api/devices")
    def api_devices():
        return jsonify({"devices": tuner.discover_obd_devices(scan_nearby=False)})

    @app.post("/api/scan")
    def api_scan():
        nearby = payload().get("nearby", False)
        if not isinstance(nearby, bool):
            return error_response(ValueError("nearby must be a JSON boolean"))
        return jsonify({"devices": tuner.discover_obd_devices(scan_nearby=nearby)})

    @app.post("/api/connect")
    def api_connect():
        try:
            port = payload().get("port")
            return jsonify({"status": "connected", **tuner.connect(port)})
        except Exception as exc:
            return error_response(exc)

    @app.post("/api/disconnect")
    def api_disconnect():
        try:
            telemetry.stop_logging()
            tuner.disconnect()
            return jsonify({"status": "disconnected", **tuner.connection_info()})
        except Exception as exc:
            return error_response(exc)

    @app.post("/api/command")
    def api_command():
        data = payload()
        command = str(data.get("command") or "").strip().upper()
        if not command:
            return error_response(ValueError("An OBD command name is required"))
        try:
            return jsonify(
                tuner.send_command(
                    command, allow_write=data.get("confirmed") is True, details=True
                )
            )
        except Exception as exc:
            return error_response(exc)

    @app.post("/api/dtc/clear")
    @app.post("/api/fobd/modules/obd2_powertrain/dtcs/clear")
    def api_clear_dtcs():
        try:
            confirmed(payload())
            return jsonify(tuner.fobd.clear_dtcs(confirmed=True))
        except Exception as exc:
            return error_response(exc)

    @app.post("/api/read_data")
    def api_read_data():
        try:
            return jsonify({"response": tuner.send_command("RPM")})
        except Exception as exc:
            return error_response(exc)

    @app.get("/api/live-data")
    def api_live_data():
        try:
            snapshot = tuner.collect_obd_snapshot(tuner.LIVE_COMMANDS)
            return jsonify(
                {
                    "connected": bool(snapshot["connection"].get("connected")),
                    "connection": snapshot["connection"],
                    "timestamp": snapshot["timestamp"],
                    "sensors": snapshot["samples"],
                    "errors": snapshot["errors"],
                }
            )
        except Exception as exc:
            return error_response(exc)

    @app.get("/api/sensors")
    def api_sensors():
        try:
            snapshot = tuner.collect_obd_snapshot()
            return jsonify(
                {
                    "data": snapshot["samples"],
                    "count": len(snapshot["samples"]),
                    "errors": snapshot["errors"],
                    "supported_commands": snapshot["supported_commands"],
                    "excluded_commands": snapshot["excluded_commands"],
                }
            )
        except Exception as exc:
            return error_response(exc)

    @app.get("/api/vehicle-details")
    def api_vehicle_details():
        try:
            return jsonify(tuner.get_vehicle_details())
        except Exception as exc:
            return error_response(exc)

    @app.get("/api/telemetry/snapshot")
    def api_telemetry_snapshot():
        try:
            return jsonify(telemetry.snapshot(request.args.get("profile", "live")))
        except Exception as exc:
            return error_response(exc)

    @app.get("/api/fobd/capabilities")
    def api_fobd_capabilities():
        return jsonify(tuner.fobd.capabilities())

    @app.get("/api/fobd/topology")
    def api_fobd_topology():
        return jsonify(tuner.fobd.topology())

    @app.get("/api/fobd/modules")
    def api_fobd_modules():
        topology = tuner.fobd.topology()
        return jsonify(
            {
                "provider": "fobd",
                "available": topology.get("available", False),
                "status": topology.get("status"),
                "coverage": topology.get("coverage"),
                "modules": topology.get("modules", []),
                "reason": topology.get("reason"),
            }
        )

    @app.post("/api/fobd/snapshot")
    def api_fobd_snapshot():
        try:
            command_names = payload().get("commands")
            if command_names is not None and not isinstance(command_names, list):
                raise ValueError(
                    "commands must be a JSON list of read-only OBD command names"
                )
            return jsonify(tuner.fobd.snapshot(command_names))
        except Exception as exc:
            return error_response(exc)

    @app.get("/api/fobd/modules/<module_key>/dtcs")
    def api_fobd_module_dtcs(module_key):
        if module_key != "obd2_powertrain":
            return (
                jsonify(
                    {
                        "error": f"Module {module_key!r} is not available in current fobd coverage",
                        "coverage": tuner.fobd.CURRENT_COVERAGE,
                    }
                ),
                404,
            )
        try:
            return jsonify(tuner.fobd.read_dtcs())
        except Exception as exc:
            return error_response(exc)

    @app.post("/api/telemetry/log/start")
    def api_telemetry_start():
        try:
            data = payload()
            return jsonify(
                telemetry.start_logging(
                    interval=data.get("interval", 1.0),
                    profile=data.get("profile", "live"),
                )
            )
        except Exception as exc:
            return error_response(exc)

    @app.post("/api/telemetry/log/stop")
    def api_telemetry_stop():
        try:
            return jsonify(telemetry.stop_logging())
        except Exception as exc:
            return error_response(exc)

    @app.get("/api/telemetry/log/status")
    def api_telemetry_status():
        return jsonify(telemetry.status())

    @app.post("/api/launch/androbd")
    def api_launch_androbd():
        try:
            return launch_external("androbd")
        except Exception as exc:
            return error_response(exc)

    @app.post("/api/launch/freediag")
    def api_launch_freediag():
        try:
            return launch_external("freediag")
        except Exception as exc:
            return error_response(exc)

    @app.route("/api/tools/car_info", methods=["GET", "POST"])
    def api_car_info():
        try:
            if request.method == "GET":
                return jsonify(tuner.external_tool_capabilities()["car_info"])
            return launch_external("car_info")
        except Exception as exc:
            return error_response(exc)

    @app.route("/api/tools/obd_info", methods=["GET", "POST"])
    def api_obd_info():
        try:
            if request.method == "GET":
                return jsonify(tuner.external_tool_capabilities()["obd_info"])
            return launch_external("obd_info")
        except Exception as exc:
            return error_response(exc)

    @app.post("/api/tools/launch")
    def api_launch_tool():
        try:
            return launch_external(payload().get("tool"))
        except Exception as exc:
            return error_response(exc)

    @app.post("/api/tools/comprehensive_scan")
    def api_comprehensive_scan():
        try:
            data = payload()
            results = tuner.comprehensive_obd.run_comprehensive_scan(
                include_external=data.get("include_external", False),
                confirmed=data.get("confirmed", False),
                tool_args=data.get("tool_args"),
                release_obd=data.get("release_obd", False),
            )
            return jsonify({"results": results})
        except Exception as exc:
            return error_response(exc)

    @app.get("/api/tools/vehicle_info")
    def api_vehicle_info():
        try:
            return jsonify({"vehicle_info": tuner.get_vehicle_details()})
        except Exception as exc:
            return error_response(exc)

    @app.get("/api/tools/capabilities")
    def api_capabilities():
        return jsonify(
            {
                "capabilities": {
                    "obd2": tuner.connection_info(),
                    "fobd": tuner.fobd.capabilities(),
                    "canbus": tuner.canbus_manager.capabilities(),
                    "external": tuner.external_tool_capabilities(),
                }
            }
        )

    @app.post("/api/holley/connect")
    def api_holley_connect():
        try:
            data = payload()
            tuner.connect_sniper(data.get("address"), data.get("port", 1))
            return jsonify(tuner.sniper.status())
        except Exception as exc:
            return error_response(exc)

    @app.get("/api/holley/status")
    def api_holley_status():
        return jsonify(tuner.sniper.status())

    @app.post("/api/holley/send")
    def api_holley_send():
        try:
            data = payload()
            confirmed(data)
            message = data.get("message", "")
            if not isinstance(message, str) or not message:
                raise ValueError("A non-empty message string is required")
            encoding = data.get("encoding", "utf8")
            if encoding not in {"utf8", "hex"}:
                raise ValueError("encoding must be utf8 or hex")
            outgoing = (
                bytes.fromhex(message) if encoding == "hex" else message.encode("utf-8")
            )
            response = tuner.sniper_send(outgoing)
            return jsonify(
                {
                    "status": "response_received" if response else "no_response",
                    "response": response.decode("utf-8", errors="replace"),
                    "response_hex": response.hex(),
                    "protocol_validated": False,
                }
            )
        except Exception as exc:
            return error_response(exc)

    @app.post("/api/holley/disconnect")
    def api_holley_disconnect():
        try:
            tuner.disconnect_sniper()
            return jsonify(tuner.sniper.status())
        except Exception as exc:
            return error_response(exc)

    @app.post("/api/analysis/summary")
    def api_telemetry_summary():
        try:
            return jsonify(
                {
                    "provider": "darbot-native",
                    "kind": "observed_telemetry_summary",
                    "diagnostic_inference": False,
                    "summary": tuner.summarize_telemetry(payload().get("message", "")),
                }
            )
        except Exception as exc:
            return error_response(exc)

    @app.post("/api/nlweb/analyze")
    @app.post("/api/llm/analyze")
    def api_retired_scripted_analysis():
        return (
            jsonify(
                {
                    "error": "Scripted NLWeb/LLM analysis was removed because no validated model provider was configured",
                    "replacement": "/api/analysis/summary",
                }
            ),
            410,
        )

    @app.get("/api/nlweb/capabilities")
    def api_retired_nlweb_capabilities():
        return jsonify(
            {
                "available": False,
                "status": "retired",
                "reason": "The rule-based responder was not a validated AI or diagnostic provider",
                "replacement": "/api/analysis/summary",
            }
        )

    @app.post("/api/mcp/integrate")
    def api_mcp_manifest():
        try:
            path = Path(__file__).resolve().parent / "mcp.json"
            with path.open("r", encoding="utf-8") as stream:
                manifest = json.load(stream)
            return jsonify({"mcp_config": manifest, "status": "manifest_loaded"})
        except Exception as exc:
            return error_response(exc)

    @app.get("/api/canbus/scan")
    def api_can_scan():
        return jsonify({"interfaces": tuner.canbus_manager.scan_can_interfaces()})

    @app.post("/api/canbus/monitor")
    def api_can_monitor():
        try:
            data = payload()
            if data.get("action", "start") == "stop":
                result = tuner.canbus_manager.stop_monitoring()
            else:
                result = tuner.canbus_manager.start_monitoring(
                    interface=data.get("interface"),
                    backend=data.get("backend"),
                    bitrate=data.get("bitrate"),
                )
            return jsonify(result)
        except Exception as exc:
            return error_response(exc)

    @app.post("/api/canbus/inject")
    def api_can_inject():
        try:
            data = payload()
            confirmed(data)
            identifier = data.get("can_id")
            if isinstance(identifier, bool) or not isinstance(identifier, (int, str)):
                raise ValueError("can_id must be an integer or hexadecimal string")
            can_id = int(identifier, 0) if isinstance(identifier, str) else identifier
            frame = bytes.fromhex(data.get("data", ""))
            return jsonify(
                tuner.canbus_manager.inject_message(
                    data.get("interface"),
                    can_id,
                    frame,
                    backend=data.get("backend"),
                    bitrate=data.get("bitrate"),
                    is_extended_id=data.get("is_extended_id"),
                    is_fd=data.get("is_fd", False),
                    bitrate_switch=data.get("bitrate_switch", False),
                    timeout=data.get("timeout", 1.0),
                    allow_write=True,
                )
            )
        except Exception as exc:
            return error_response(exc)

    @app.get("/api/canbus/analyze")
    def api_can_analyze():
        try:
            return jsonify(
                tuner.canbus_manager.analyze_traffic(
                    int(request.args.get("duration", 10))
                )
            )
        except Exception as exc:
            return error_response(exc)

    @app.get("/api/canbus/tools")
    def api_can_tools():
        return jsonify(tuner.canbus_manager.get_awesome_canbus_tools())

    @app.get("/api/carinfo")
    def api_carinfo_compat():
        return api_car_info()

    @app.get("/api/obdinfo")
    def api_obdinfo_compat():
        return api_obd_info()

    @app.post("/api/androbd")
    def api_androbd_compat():
        return api_launch_androbd()

    @app.get("/reference/canbus")
    def reference_canbus():
        return app.send_static_file("reference/canbus.html")

    @app.get("/reference/canbus/data")
    def reference_canbus_data():
        path = web_dir / "reference" / "canbus.json"
        with path.open("r", encoding="utf-8") as stream:
            return jsonify(json.load(stream))

    return app
