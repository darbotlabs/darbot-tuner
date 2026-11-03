"""Darbot Tuner diagnostics: passive telemetry and explicit user operations."""

import json
import logging
import os
import re
import threading
import time
from contextlib import contextmanager
from datetime import datetime, timezone

import obd

try:
    from serial.tools import list_ports

    HAS_SERIAL = True
except ImportError:
    list_ports = None
    HAS_SERIAL = False

try:
    import bluetooth

    HAS_BLUETOOTH = True
except ImportError:
    bluetooth = None
    HAS_BLUETOOTH = False

from .tools.canbus import CANBusManager
from .tools.comprehensive_obd import ComprehensiveOBDManager
from .fobd import FOBDService


class DarbotTuner:
    """Own the single python-OBD connection used by every Darbot component."""

    LIVE_COMMANDS = (
        "RPM",
        "SPEED",
        "COOLANT_TEMP",
        "ENGINE_LOAD",
        "THROTTLE_POS",
        "MAF",
        "FUEL_LEVEL",
        "INTAKE_TEMP",
        "INTAKE_PRESSURE",
        "CONTROL_MODULE_VOLTAGE",
        "TIMING_ADVANCE",
        "SHORT_FUEL_TRIM_1",
        "COMMANDED_EQUIV_RATIO",
        "FUEL_RAIL_PRESSURE_DIRECT",
        "AMBIANT_AIR_TEMP",
        "OIL_TEMP",
    )
    VEHICLE_DETAIL_COMMANDS = (
        "VIN",
        "ECU_NAME",
        "CALIBRATION_ID",
        "CVN",
        "OBD_COMPLIANCE",
        "FUEL_TYPE",
        "ELM_VERSION",
        "ELM_VOLTAGE",
        "GET_DTC",
    )
    # Mutating commands must never be part of automatic telemetry polling.
    TELEMETRY_EXCLUDED_COMMAND_NAMES = frozenset({"CLEAR_DTC"})
    QUERY_TIMEOUT_SECONDS = 2.5
    SNAPSHOT_TIMEOUT_SECONDS = 12.0
    CONNECT_TIMEOUT_SECONDS = 30.0
    CLOSE_TIMEOUT_SECONDS = 1.0

    def __init__(self):
        self.connection = None
        self.connection_port = None
        self.last_connection_error = None
        self.bluetooth_devices = []
        self._connection_lock = threading.RLock()
        self.logger = logging.getLogger("DarbotTuner")
        self.canbus_manager = CANBusManager(allow_write=False)
        self.fobd = FOBDService(self)
        self.comprehensive_obd = ComprehensiveOBDManager(self, self.canbus_manager)

    @staticmethod
    def _normalize_port(port):
        return str(port or "").strip().upper()

    @classmethod
    def _close_connection(cls, connection):
        if connection is None:
            return
        completed = threading.Event()

        def close_worker():
            try:
                close = getattr(connection, "close", None)
                if callable(close):
                    close()
                elif hasattr(connection, "_port") and hasattr(
                    connection._port, "close"
                ):
                    connection._port.close()
            except Exception:
                logging.getLogger("DarbotTuner").debug(
                    "Failed to close OBD connection cleanly", exc_info=True
                )
            finally:
                completed.set()

        threading.Thread(
            target=close_worker,
            name="darbot-obd-close",
            daemon=True,
        ).start()
        if not completed.wait(cls.CLOSE_TIMEOUT_SECONDS):
            cls._abort_connection(connection)

    @staticmethod
    def _abort_connection(connection):
        """Interrupt a stalled serial read without sending reset/header commands."""
        try:
            interface = getattr(connection, "interface", None)
            port = getattr(interface, "_ELM327__port", None)
            if port is None:
                return
            cancel_read = getattr(port, "cancel_read", None)
            if callable(cancel_read):
                cancel_read()
            port.close()
        except Exception:
            logging.getLogger("DarbotTuner").debug(
                "Failed to abort stalled OBD transport", exc_info=True
            )

    def _query_with_timeout(self, connection, command, timeout):
        completed = threading.Event()
        outcome = {}

        def query_worker():
            try:
                outcome["response"] = connection.query(command)
            except Exception as exc:
                outcome["error"] = exc
            finally:
                completed.set()

        worker = threading.Thread(
            target=query_worker,
            name=f"darbot-obd-{getattr(command, 'name', 'query')}",
            daemon=True,
        )
        worker.start()
        if not completed.wait(timeout):
            raise TimeoutError(f"OBD query timed out after {timeout:.1f} seconds")
        if "error" in outcome:
            raise outcome["error"]
        return outcome.get("response")

    def _open_connection_with_timeout(self, candidate, timeout=None):
        timeout = self.CONNECT_TIMEOUT_SECONDS if timeout is None else timeout
        completed = threading.Event()
        guard = threading.Lock()
        state = {"abandoned": False}

        def connect_worker():
            connection = None
            error = None
            try:
                connection = (
                    obd.OBD(candidate, timeout=0.5)
                    if candidate
                    else obd.OBD(timeout=0.5)
                )
            except Exception as exc:
                error = exc

            abort = False
            with guard:
                if state["abandoned"]:
                    abort = connection is not None
                elif error is not None:
                    state["error"] = error
                else:
                    state["connection"] = connection
            if abort:
                self._abort_connection(connection)
            completed.set()

        threading.Thread(
            target=connect_worker,
            name="darbot-obd-connect",
            daemon=True,
        ).start()
        if not completed.wait(timeout):
            with guard:
                state["abandoned"] = True
                connection = state.pop("connection", None)
            if connection is not None:
                self._abort_connection(connection)
            raise TimeoutError(f"OBD connection attempt exceeded {timeout:.1f} seconds")
        if "error" in state:
            raise state["error"]
        return state.get("connection")

    @staticmethod
    def _connection_value(connection, attribute, fallback=None):
        try:
            value = getattr(connection, attribute, None)
            value = value() if callable(value) else value
            return value if value not in (None, "") else fallback
        except Exception:
            return fallback

    def _connection_is_ready(self, connection=None):
        connection = self.connection if connection is None else connection
        if connection is None:
            return False
        try:
            is_connected = getattr(connection, "is_connected", None)
            ready = False
            if callable(is_connected):
                ready = bool(is_connected())
            status = getattr(connection, "status", None)
            if not callable(is_connected) and callable(status):
                current = status()
                car_connected = getattr(
                    getattr(obd, "OBDStatus", None), "CAR_CONNECTED", None
                )
                ready = (
                    current == car_connected
                    if car_connected is not None
                    else ("CAR_CONNECTED" in str(current).upper())
                )
            interface = getattr(connection, "interface", None)
            serial_port = getattr(interface, "_ELM327__port", None)
            return bool(
                ready
                and serial_port is not None
                and serial_port.is_open
                and self._connection_value(connection, "port_name")
                and self._connection_value(connection, "protocol_name")
            )
        except Exception as exc:
            self.logger.debug("Unable to inspect OBD state: %s", exc)
            return False

    @property
    def is_connected(self):
        return self._connection_is_ready()

    def connection_info(self):
        connected = self.is_connected
        connection = self.connection
        port = self.connection_port
        protocol = None
        adapter_status = "Not Connected"
        if connection is not None:
            port = self._connection_value(
                connection,
                "port_name",
                self._connection_value(connection, "port", port),
            )
            adapter_status = str(
                self._connection_value(connection, "status", adapter_status)
            )
            if connected:
                protocol = self._connection_value(connection, "protocol_name")
        device = next(
            (
                item
                for item in self.bluetooth_devices
                if self._normalize_port(item.get("port")) == self._normalize_port(port)
            ),
            None,
        )
        return {
            "connected": connected,
            "port": port if connected else None,
            "protocol": protocol,
            "adapter_status": adapter_status,
            "device": device,
            "error": None if connected else self.last_connection_error,
        }

    @staticmethod
    def _windows_bluetooth_name(hardware_id):
        if os.name != "nt" or not hardware_id:
            return None
        addresses = [
            item.lower()
            for item in re.findall(r"(?i)([0-9a-f]{12})", hardware_id)
            if item != "000000000000"
        ]
        if not addresses:
            return None
        try:
            import winreg

            for address in reversed(addresses):
                path = (
                    "SYSTEM\\CurrentControlSet\\Services\\BTHPORT\\Parameters\\Devices\\"
                    + address
                )
                try:
                    with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, path) as key:
                        value, _ = winreg.QueryValueEx(key, "Name")
                    if isinstance(value, bytes):
                        value = value.decode("utf-8", errors="replace").rstrip("\x00")
                    if value:
                        return str(value)
                except OSError:
                    continue
        except (ImportError, OSError):
            return None
        return None

    @staticmethod
    def _serial_device_score(device):
        details = " ".join(
            str(device.get(key) or "")
            for key in ("port", "name", "description", "hardware_id")
        ).lower()
        score = 0
        if "obdlink" in details:
            score += 200
        if any(token in details for token in ("elm327", "stn", "obd-ii", "obd2")):
            score += 100
        if any(token in details for token in ("bluetooth", "bthenum", "rfcomm")):
            score += 50
        if "000000000000" in details:
            score -= 25
        return score

    def discover_obd_devices(self, scan_nearby=False):
        """Discover real serial transports suitable for python-OBD.

        Already-paired Bluetooth readers appear as COM/rfcomm/tty ports. Nearby
        MAC-only devices are reported as non-connectable because python-OBD
        requires a serial transport.
        """
        devices = []
        seen_ports = set()
        if HAS_SERIAL:
            try:
                for info in list_ports.comports():
                    port = str(getattr(info, "device", "") or "").strip()
                    normalized = self._normalize_port(port)
                    if not port or normalized in seen_ports:
                        continue
                    seen_ports.add(normalized)
                    description = str(
                        getattr(info, "description", None)
                        or getattr(info, "name", None)
                        or port
                    )
                    hardware_id = str(getattr(info, "hwid", "") or "")
                    bluetooth_name = self._windows_bluetooth_name(hardware_id)
                    if bluetooth_name:
                        description = bluetooth_name
                    details = f"{description} {hardware_id} {port}".lower()
                    transport = (
                        "bluetooth"
                        if any(
                            token in details
                            for token in ("bluetooth", "bthenum", "rfcomm")
                        )
                        else "serial"
                    )
                    item = {
                        "address": port,
                        "port": port,
                        "name": f"{description} [{port}]",
                        "description": description,
                        "hardware_id": hardware_id,
                        "transport": transport,
                        "connectable": True,
                    }
                    item["_score"] = self._serial_device_score(item)
                    devices.append(item)
            except Exception as exc:
                self.logger.warning("Serial discovery failed: %s", exc)

        if scan_nearby and HAS_BLUETOOTH:
            try:
                for address, name in bluetooth.discover_devices(
                    duration=4, lookup_names=True
                ):
                    devices.append(
                        {
                            "address": address,
                            "port": None,
                            "name": name or address or "Unknown Bluetooth device",
                            "description": "Pair in the operating system to create a serial port",
                            "hardware_id": address,
                            "transport": "bluetooth-nearby",
                            "connectable": False,
                            "_score": -100,
                        }
                    )
            except Exception as exc:
                self.logger.warning("Nearby Bluetooth discovery failed: %s", exc)

        devices.sort(
            key=lambda item: (
                -item.get("_score", 0),
                item.get("port") or item.get("name") or "",
            )
        )
        default_assigned = False
        for item in devices:
            item.pop("_score", None)
            item["is_default"] = bool(item.get("connectable") and not default_assigned)
            default_assigned = default_assigned or item["is_default"]
        self.bluetooth_devices = devices
        return devices

    def scan_bluetooth(self):
        return self.discover_obd_devices(scan_nearby=True)

    def _connection_candidates(self, requested_port=None):
        if requested_port:
            return [str(requested_port).strip()]
        ports = [
            item["port"]
            for item in self.discover_obd_devices(scan_nearby=False)
            if item.get("connectable") and item.get("port")
        ]
        return ports or [None]

    @contextmanager
    def _locked_connection(self):
        if not self._connection_lock.acquire(timeout=self.SNAPSHOT_TIMEOUT_SECONDS):
            raise TimeoutError(
                "The OBD connection is busy; retry after the current read"
            )
        try:
            yield
        finally:
            self._connection_lock.release()

    def connect(self, port=None):
        """Connect and validate before publishing a new active connection."""
        with self._locked_connection():
            current_info = self.connection_info()
            requested = self._normalize_port(port)
            current = self._normalize_port(current_info.get("port"))
            if current_info["connected"] and (not requested or requested == current):
                return current_info

            old_connection = self.connection
            if old_connection is not None and not self._connection_is_ready(
                old_connection
            ):
                self._close_connection(old_connection)
                self.connection = None
                self.connection_port = None
                old_connection = None

            errors = []
            deadline = time.monotonic() + self.CONNECT_TIMEOUT_SECONDS
            for candidate in self._connection_candidates(port):
                connection = None
                label = candidate or "auto-detect"
                try:
                    remaining = deadline - time.monotonic()
                    if remaining <= 0:
                        errors.append("Automatic connection deadline exceeded")
                        break
                    connection = self._open_connection_with_timeout(
                        candidate, remaining
                    )
                    if not self._connection_is_ready(connection):
                        status = self._connection_value(
                            connection, "status", "not connected"
                        )
                        raise ConnectionError(
                            f"{label} did not establish a vehicle connection (status: {status})"
                        )
                    resolved_port = self._connection_value(
                        connection,
                        "port_name",
                        self._connection_value(connection, "port", candidate),
                    )
                    self.connection = connection
                    self.connection_port = resolved_port or candidate
                    self.last_connection_error = None
                    if old_connection is not None and old_connection is not connection:
                        self._close_connection(old_connection)
                    info = self.connection_info()
                    self.logger.info(
                        "Connected to OBD-II device on %s using %s",
                        info.get("port") or label,
                        info.get("protocol") or "an auto-detected protocol",
                    )
                    return info
                except Exception as exc:
                    self._close_connection(connection)
                    errors.append(f"{label}: {exc}")
                    self.logger.warning(
                        "Connection attempt failed on %s: %s", label, exc
                    )

            message = "Unable to connect to an OBD-II vehicle"
            if errors:
                message += "; " + " | ".join(errors)
            self.last_connection_error = message
            raise ConnectionError(message)

    def disconnect(self):
        with self._locked_connection():
            connection = self.connection
            self.connection = None
            self.connection_port = None
            self.last_connection_error = None
            self._close_connection(connection)
            return connection is not None

    @staticmethod
    def _json_value(value):
        value = getattr(value, "magnitude", value)
        if isinstance(value, (bytes, bytearray)):
            return bytes(value).decode("ascii", errors="replace").strip("\x00")
        if isinstance(value, (tuple, list)):
            return [DarbotTuner._json_value(item) for item in value]
        if isinstance(value, dict):
            return {
                str(key): DarbotTuner._json_value(item) for key, item in value.items()
            }
        if isinstance(value, (str, int, float, bool)) or value is None:
            return value
        return str(value)

    @classmethod
    def _response_payload(cls, response):
        value = getattr(response, "value", None)
        if value is None:
            return None
        unit = getattr(response, "unit", None) or getattr(value, "units", None)
        payload = {
            "value": cls._json_value(value),
            "unit": str(unit) if unit is not None else None,
        }
        timestamp = getattr(response, "time", None)
        if timestamp is not None:
            payload["timestamp"] = (
                timestamp.isoformat()
                if hasattr(timestamp, "isoformat")
                else str(timestamp)
            )
        return payload

    @classmethod
    def _command_is_read_only(cls, command):
        name = str(getattr(command, "name", "") or "").upper()
        mode = getattr(command, "mode", None)
        try:
            mode = int(mode) if mode is not None else None
        except (TypeError, ValueError):
            pass
        return name not in cls.TELEMETRY_EXCLUDED_COMMAND_NAMES and (
            mode in {1, 2, 3, 5, 6, 7, 9, 10}
            or (mode is None and name in {"ELM_VERSION", "ELM_VOLTAGE"})
        )

    def supported_read_only_commands(self):
        if not self.is_connected:
            return []
        return [
            command
            for command in getattr(self.connection, "supported_commands", ())
            if self._command_is_read_only(command)
        ]

    def collect_obd_snapshot(self, command_names=None):
        if not self.is_connected:
            raise ConnectionError("Not connected to an OBD-II vehicle")
        requested = (
            {str(name).upper() for name in command_names}
            if command_names is not None
            else None
        )
        with self._locked_connection():
            connection = self.connection
            snapshot_started = time.monotonic()
            commands = self.supported_read_only_commands()
            available_names = {
                str(getattr(command, "name", "UNKNOWN")).upper() for command in commands
            }
            errors = {}
            if requested is not None:
                for name in sorted(requested - available_names):
                    errors[name] = "unsupported"
                commands = [
                    command
                    for command in commands
                    if str(getattr(command, "name", "")).upper() in requested
                ]

            samples = {}
            for command in commands:
                name = str(getattr(command, "name", "UNKNOWN"))
                try:
                    remaining = self.SNAPSHOT_TIMEOUT_SECONDS - (
                        time.monotonic() - snapshot_started
                    )
                    if remaining <= 0:
                        raise TimeoutError(
                            f"Snapshot exceeded {self.SNAPSHOT_TIMEOUT_SECONDS:.1f} seconds"
                        )
                    response = self._query_with_timeout(
                        connection,
                        command,
                        min(self.QUERY_TIMEOUT_SECONDS, remaining),
                    )
                    payload = self._response_payload(response)
                    if payload is None:
                        errors[name] = "no_data"
                    else:
                        payload["mode"] = self._json_value(
                            getattr(command, "mode", None)
                        )
                        payload["pid"] = self._json_value(getattr(command, "pid", None))
                        samples[name] = payload
                except TimeoutError as exc:
                    message = f"{exc}; serial connection reset"
                    errors[name] = message
                    self.last_connection_error = f"{name}: {message}"
                    self.connection = None
                    self.connection_port = None
                    self._abort_connection(connection)
                    break
                except Exception as exc:
                    errors[name] = str(exc)

            return {
                "source": "python-obd",
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "connection": self.connection_info(),
                "supported_commands": sorted(available_names),
                "excluded_commands": sorted(self.TELEMETRY_EXCLUDED_COMMAND_NAMES),
                "samples": samples,
                "errors": errors,
            }

    def get_sensor_snapshot(self, command_names):
        return self.collect_obd_snapshot(command_names)["samples"]

    def get_all_sensor_data(self):
        return self.collect_obd_snapshot()["samples"]

    def get_vehicle_details(self):
        return self.collect_obd_snapshot(self.VEHICLE_DETAIL_COMMANDS)

    def read_data(self):
        return self.send_command("RPM")

    def send_command(self, command, *, allow_write=False, details=False):
        """Execute a requested OBD command; writes require per-operation consent.

        This policy applies to manual operations, not the telemetry inventory.
        A non-null transport response does not prove a repair or state change.
        """
        if not self.is_connected:
            raise ConnectionError("Not connected to an OBD-II vehicle")
        command = str(command or "").strip().upper()
        try:
            obd_command = obd.commands[command]
        except (KeyError, AttributeError) as exc:
            raise ValueError(f"Unknown OBD command {command!r}") from exc
        if not self._command_is_read_only(obd_command) and allow_write is not True:
            raise PermissionError(
                f"OBD command {command!r} changes vehicle state; confirm this operation explicitly"
            )
        supported = {
            str(getattr(item, "name", "")).upper()
            for item in getattr(self.connection, "supported_commands", ())
        }
        if command not in supported:
            raise ValueError(
                f"OBD command {command!r} is not supported by this vehicle"
            )
        with self._locked_connection():
            connection = self.connection
            if not self._connection_is_ready(connection):
                raise ConnectionError(
                    "The OBD-II vehicle connection is no longer ready"
                )
            try:
                response = self._query_with_timeout(
                    connection,
                    obd_command,
                    self.QUERY_TIMEOUT_SECONDS,
                )
            except TimeoutError as exc:
                message = f"{exc}; serial connection reset"
                self.last_connection_error = f"{command}: {message}"
                if self.connection is connection:
                    self.connection = None
                    self.connection_port = None
                self._abort_connection(connection)
                raise TimeoutError(message) from exc
            payload = self._response_payload(response)
        if details:
            return {
                "command": command,
                "response": payload["value"] if payload else None,
                "response_received": bool(getattr(response, "messages", ())),
                "status": (
                    "response_received"
                    if getattr(response, "messages", ())
                    else "no_response"
                ),
            }
        return payload["value"] if payload else None

    def clear_dtcs(self, *, confirmed=False):
        """Request generic Mode 04; never run from a snapshot or background job."""
        return self.send_command("CLEAR_DTC", allow_write=confirmed, details=True)

    def external_tool_capabilities(self):
        from .tools.androbd import AndrOBDRunner
        from .tools import carhacking, freediag, holley_sniper

        return {
            "androbd": AndrOBDRunner().capabilities(),
            "freediag": freediag.capabilities(),
            **carhacking.capabilities(),
            "holley": holley_sniper.capabilities(),
        }

    def run_androbd(self, args=None):
        from .tools.androbd import AndrOBDRunner

        return AndrOBDRunner().run(args)

    def run_freediag_scan(self, args=None):
        from .tools.freediag import run_scan

        return run_scan(args)

    def run_external_tool(self, tool, args=None):
        from .tools import carhacking, holley_sniper

        actions = {
            "androbd": self.run_androbd,
            "freediag": self.run_freediag_scan,
            "car_info": carhacking.car_info,
            "carhacking": carhacking.car_info,
            "obd_info": carhacking.obd_info,
            "holley": holley_sniper.launch,
        }
        action = actions.get(str(tool or "").lower())
        if action is None:
            raise ValueError(f"Unknown external tool {tool!r}")
        return action(args)

    @property
    def sniper(self):
        if not hasattr(self, "_sniper"):
            from .tools.holley_sniper import HolleySniper

            self._sniper = HolleySniper()
        return self._sniper

    def connect_sniper(self, address, port=1):
        return self.sniper.connect(address, port)

    def sniper_send(self, data):
        return self.sniper.send(data)

    def disconnect_sniper(self):
        return self.sniper.disconnect()

    def summarize_telemetry(self, message, sensor_data=None):
        """Return observed facts only; never invent a diagnosis or connection state."""
        sensor_data = sensor_data or (
            self.get_all_sensor_data() if self.is_connected else None
        )
        if not sensor_data:
            return "No validated vehicle telemetry is available. Connect to a vehicle first."
        keys = ("RPM", "SPEED", "COOLANT_TEMP", "ENGINE_LOAD", "FUEL_LEVEL")
        facts = [
            f"{key}: {sensor_data[key].get('value')} {sensor_data[key].get('unit') or ''}".strip()
            for key in keys
            if key in sensor_data
        ]
        return (
            f"Request: {message}\nObserved telemetry:\n"
            + "\n".join(f"- {fact}" for fact in facts)
            + "\nNo diagnostic inference was made."
        )

    def start_web_server(self, host="127.0.0.1", port=5000, debug=False):
        if os.environ.get("DARBOT_TUNER_SKIP_SERVER"):
            return None
        from .web import create_app

        app = create_app(self)
        app.run(
            host=host,
            port=int(port),
            debug=bool(debug),
            threaded=True,
            use_reloader=False,
        )
        return None

    def serve_web_app(self, host="127.0.0.1", port=5000, debug=False):
        return self.start_web_server(host=host, port=port, debug=debug)


def main():
    import argparse

    parser = argparse.ArgumentParser(description="Darbot Tuner vehicle diagnostics")
    parser.add_argument("--web", action="store_true", help="Start the web service")
    parser.add_argument("--host", default="127.0.0.1", help="Web bind address")
    parser.add_argument("--port", type=int, default=5000, help="Web port")
    parser.add_argument("--connect", action="store_true", help="Connect to a vehicle")
    parser.add_argument(
        "--scan", action="store_true", help="List serial/Bluetooth adapters"
    )
    parser.add_argument(
        "--nearby", action="store_true", help="Also scan nearby Bluetooth devices"
    )
    parser.add_argument("--device", help="Serial port, such as COM3 or /dev/rfcomm0")
    parser.add_argument("--status", action="store_true", help="Print connection status")
    parser.add_argument(
        "--vehicle-details", action="store_true", help="Read VIN and ECU details"
    )
    parser.add_argument("--snapshot", choices=("live", "full"), help="Read telemetry")
    parser.add_argument("--command", help="Execute a registered python-OBD command")
    parser.add_argument(
        "--clear-dtc", action="store_true", help="Request generic DTC clearing"
    )
    parser.add_argument(
        "--confirm-write",
        action="store_true",
        help="Confirm the requested vehicle-state change",
    )
    parser.add_argument(
        "--androbd",
        action="store_true",
        help="Launch the configured AndrOBD entry point",
    )
    parser.add_argument(
        "--freediag", action="store_true", help="Run the installed FreeDiag executable"
    )
    parser.add_argument(
        "--carhacking", action="store_true", help="Run the configured CarInfo script"
    )
    parser.add_argument(
        "--holley", action="store_true", help="Launch the installed Holley application"
    )
    parser.add_argument(
        "--tool-args",
        default="[]",
        help="External tool arguments as a JSON string array",
    )
    parser.add_argument(
        "--tools",
        action="store_true",
        help="Inspect external tool availability without launching",
    )
    args = parser.parse_args()

    if args.clear_dtc and not args.confirm_write:
        parser.error(
            "--clear-dtc requires --confirm-write; no vehicle connection was attempted"
        )
    if args.command:
        try:
            selected_command = obd.commands[args.command.strip().upper()]
        except (KeyError, AttributeError):
            parser.error(f"Unknown OBD command: {args.command}")
        if (
            not DarbotTuner._command_is_read_only(selected_command)
            and not args.confirm_write
        ):
            parser.error(
                "This command requires --confirm-write; no vehicle connection was attempted"
            )

    tuner = DarbotTuner()
    action_requested = any(
        (
            args.scan,
            args.connect,
            args.status,
            args.vehicle_details,
            args.snapshot,
            args.command,
            args.clear_dtc,
            args.androbd,
            args.freediag,
            args.carhacking,
            args.holley,
            args.tools,
        )
    )
    try:
        if args.scan:
            print(json.dumps(tuner.discover_obd_devices(args.nearby), indent=2))
        if (
            args.connect
            or args.vehicle_details
            or args.snapshot
            or args.command
            or args.clear_dtc
        ):
            print(json.dumps(tuner.connect(args.device), indent=2, default=str))
        if args.status:
            print(json.dumps(tuner.connection_info(), indent=2, default=str))
        if args.vehicle_details:
            print(json.dumps(tuner.get_vehicle_details(), indent=2, default=str))
        if args.snapshot:
            names = tuner.LIVE_COMMANDS if args.snapshot == "live" else None
            print(json.dumps(tuner.collect_obd_snapshot(names), indent=2, default=str))
        if args.command:
            print(
                json.dumps(
                    tuner.send_command(
                        args.command, allow_write=args.confirm_write, details=True
                    ),
                    indent=2,
                    default=str,
                )
            )
        if args.clear_dtc:
            print(
                json.dumps(
                    tuner.clear_dtcs(confirmed=args.confirm_write),
                    indent=2,
                    default=str,
                )
            )
        if args.tools:
            print(json.dumps(tuner.external_tool_capabilities(), indent=2, default=str))
        for tool in ("androbd", "freediag", "carhacking", "holley"):
            if getattr(args, tool):
                tool_args = json.loads(args.tool_args)
                if not isinstance(tool_args, list) or not all(
                    isinstance(item, str) for item in tool_args
                ):
                    raise ValueError("--tool-args must be a JSON string array")
                key = "car_info" if tool == "carhacking" else tool
                available = tuner.external_tool_capabilities()[key].get("available")
                released = False
                if available and tuner.connection is not None:
                    tuner.disconnect()
                    released = True
                result = tuner.run_external_tool(tool, tool_args)
                result["darbot_connection_released"] = released
                print(json.dumps(result, indent=2, default=str))
                if result.get("returncode") not in (None, 0) or result.get(
                    "status"
                ) not in {"succeeded", "started"}:
                    return 1
        if args.web or not action_requested:
            tuner.serve_web_app(host=args.host, port=args.port)
        return 0
    except KeyboardInterrupt:
        return 0
    except Exception as exc:
        print(f"Error: {exc}")
        return 1
    finally:
        if not args.web and tuner.connection is not None:
            tuner.disconnect()
