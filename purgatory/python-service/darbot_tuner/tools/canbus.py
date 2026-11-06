"""CAN capture and explicitly authorized transmission through python-can."""

import logging
import math
import os
import shutil
import subprocess
import threading
from collections import Counter, deque
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

try:
    import can

    HAS_PYTHON_CAN = True
except ImportError:
    can = None
    HAS_PYTHON_CAN = False


def open_reference() -> str:
    """Return the platform-native path to the bundled CAN reference."""
    reference = (
        Path(__file__).resolve().parents[1] / "web_app" / "reference" / "canbus.html"
    )
    if not reference.is_file():
        raise FileNotFoundError("The packaged CAN reference page is unavailable")
    return str(reference)


class CANBusManager:
    """Capture real CAN frames through python-can; never synthesize traffic."""

    def __init__(self, allow_write: bool = False, max_frames: int = 10000):
        if not isinstance(allow_write, bool):
            raise TypeError("allow_write must be a boolean")
        if (
            isinstance(max_frames, bool)
            or not isinstance(max_frames, int)
            or max_frames < 1
        ):
            raise ValueError("max_frames must be a positive integer")
        self.allow_write = allow_write
        self.max_frames = max_frames
        self.logger = logging.getLogger("DarbotCAN")
        self._frames = deque(maxlen=self.max_frames)
        self._lock = threading.RLock()
        # Keep send, receive and shutdown serialized even for backends that do
        # not support concurrent access to the same adapter handle.
        self._io_lock = threading.RLock()
        self._stop_event = threading.Event()
        self._thread = None
        self._bus = None
        self._interface = None
        self._last_error = None
        self._last_transmit_error = None
        self._transmitted_frames = 0

    @staticmethod
    def _configured_interface() -> Optional[Dict[str, Any]]:
        channel = os.environ.get("DARBOT_CAN_CHANNEL")
        backend = os.environ.get("DARBOT_CAN_BACKEND")
        if not channel or not backend:
            return None
        config = {
            "name": channel,
            "channel": channel,
            "type": backend,
            "interface": backend,
            "status": "configured",
        }
        bitrate = os.environ.get("DARBOT_CAN_BITRATE")
        if bitrate:
            config["bitrate"] = int(bitrate)
        return config

    def scan_can_interfaces(self) -> List[Dict[str, Any]]:
        """Return only interfaces found or explicitly configured on this host."""
        interfaces = []
        configured = self._configured_interface()
        if configured:
            interfaces.append(configured)

        if os.name != "nt" and shutil.which("ip"):
            try:
                result = subprocess.run(
                    ["ip", "-details", "link", "show", "type", "can"],
                    capture_output=True,
                    text=True,
                    timeout=5,
                    check=False,
                )
                if result.returncode == 0:
                    for line in result.stdout.splitlines():
                        if ": " not in line:
                            continue
                        prefix, remainder = line.split(": ", 1)
                        if not prefix.strip().isdigit():
                            continue
                        name = remainder.split(":", 1)[0].split("@", 1)[0].strip()
                        if name:
                            interfaces.append(
                                {
                                    "name": name,
                                    "channel": name,
                                    "type": "socketcan",
                                    "interface": "socketcan",
                                    "status": "detected",
                                }
                            )
            except (OSError, subprocess.SubprocessError) as exc:
                self.logger.debug("SocketCAN discovery failed: %s", exc)

        unique = {}
        for item in interfaces:
            key = (item.get("interface"), item.get("channel"))
            unique[key] = item
        return list(unique.values())

    def capabilities(self) -> Dict[str, Any]:
        interfaces = self.scan_can_interfaces()
        return {
            "provider": "python-can",
            "library_available": HAS_PYTHON_CAN,
            "interfaces": interfaces,
            "read_only": not self.allow_write,
            "transmission": {
                "supported": HAS_PYTHON_CAN,
                "available": bool(HAS_PYTHON_CAN and interfaces),
                "enabled_by_configuration": self.allow_write,
                "user_confirmation_required": True,
            },
            "available": bool(HAS_PYTHON_CAN and interfaces),
            "reason": (
                None
                if HAS_PYTHON_CAN and interfaces
                else (
                    "No real CAN interface is configured or detected"
                    if HAS_PYTHON_CAN
                    else "python-can is not installed"
                )
            ),
        }

    @staticmethod
    def _serialize_message(message) -> Dict[str, Any]:
        timestamp = getattr(message, "timestamp", None)
        if timestamp:
            timestamp = datetime.fromtimestamp(timestamp, timezone.utc).isoformat()
        else:
            timestamp = datetime.now(timezone.utc).isoformat()
        return {
            "timestamp": timestamp,
            "arbitration_id": int(message.arbitration_id),
            "arbitration_id_hex": f"0x{int(message.arbitration_id):X}",
            "is_extended_id": bool(message.is_extended_id),
            "is_remote_frame": bool(message.is_remote_frame),
            "is_error_frame": bool(message.is_error_frame),
            "dlc": int(message.dlc),
            "data_hex": bytes(message.data).hex().upper(),
            "channel": str(message.channel) if message.channel is not None else None,
        }

    def _receive_loop(self):
        try:
            while not self._stop_event.is_set():
                with self._io_lock:
                    message = self._bus.recv(timeout=0.5)
                if message is not None:
                    with self._lock:
                        self._frames.append(self._serialize_message(message))
        except Exception as exc:
            self.logger.exception("CAN receive loop stopped")
            self._last_error = str(exc)
        finally:
            with self._lock:
                bus = self._bus
                # Retain ownership until shutdown completes so a simultaneous
                # command cannot reopen the channel while this handle closes.
                if bus is not None:
                    try:
                        with self._io_lock:
                            bus.shutdown()
                    except Exception:
                        self.logger.debug("CAN shutdown failed", exc_info=True)
                self._bus = None
                self._thread = None

    def start_monitoring(
        self,
        interface: Optional[str] = None,
        backend: Optional[str] = None,
        bitrate: Optional[int] = None,
        is_fd: bool = False,
    ) -> Dict[str, Any]:
        if not HAS_PYTHON_CAN:
            raise RuntimeError("python-can is not installed")
        configured = self._configured_interface() or {}
        channel = interface if interface is not None else configured.get("channel")
        backend = backend if backend is not None else configured.get("interface")
        bitrate = bitrate if bitrate is not None else configured.get("bitrate")
        self._validate_interface(channel, backend, bitrate)
        if not isinstance(is_fd, bool):
            raise TypeError("is_fd must be a boolean")

        with self._lock:
            if self._thread and self._thread.is_alive():
                requested = {
                    "channel": channel,
                    "interface": backend,
                    "bitrate": bitrate,
                    "is_fd": is_fd,
                }
                if requested != self._interface:
                    raise RuntimeError(
                        "Stop the current CAN monitor before changing its interface"
                    )
                return self.monitoring_status()
            kwargs = self._bus_options(channel, backend, bitrate, is_fd)
            self._bus = can.Bus(**kwargs)
            self._interface = {
                "channel": channel,
                "interface": backend,
                "bitrate": bitrate,
                "is_fd": is_fd,
            }
            self._last_error = None
            self._stop_event.clear()
            self._thread = threading.Thread(
                target=self._receive_loop,
                name="darbot-can-monitor",
                daemon=True,
            )
            try:
                self._thread.start()
            except Exception:
                try:
                    self._bus.shutdown()
                finally:
                    self._bus = None
                    self._thread = None
                raise
            return self.monitoring_status()

    def stop_monitoring(self) -> Dict[str, Any]:
        with self._lock:
            thread = self._thread
        if thread is not None:
            self._stop_event.set()
            thread.join(timeout=5)
        return self.monitoring_status()

    def monitoring_status(self) -> Dict[str, Any]:
        with self._lock:
            return {
                "monitoring": bool(self._thread and self._thread.is_alive()),
                "interface": self._interface,
                "frames_buffered": len(self._frames),
                "last_error": self._last_error,
                "frames_transmitted": self._transmitted_frames,
                "last_transmit_error": self._last_transmit_error,
            }

    @staticmethod
    def _validate_interface(channel, backend, bitrate):
        if (
            isinstance(channel, bool)
            or not isinstance(channel, (str, int))
            or (isinstance(channel, str) and not channel.strip())
            or (isinstance(channel, int) and channel < 0)
        ):
            raise ValueError("An explicit CAN channel is required")
        if not isinstance(backend, str) or not backend.strip():
            raise ValueError("An explicit python-can backend is required")
        if backend not in can.VALID_INTERFACES:
            raise ValueError(f"Unknown python-can backend: {backend}")
        if bitrate is not None and (
            isinstance(bitrate, bool) or not isinstance(bitrate, int) or bitrate <= 0
        ):
            raise ValueError("bitrate must be a positive integer")

    @staticmethod
    def _bus_options(channel, backend, bitrate, is_fd=False):
        # Do not silently merge unrelated python-can global/environment config
        # into the interface the user selected for an explicit operation.
        options = {"channel": channel, "interface": backend, "ignore_config": True}
        if bitrate is not None:
            options["bitrate"] = bitrate
        if is_fd:
            options["fd"] = True
        return options

    def inject_message(
        self,
        interface: Optional[str],
        can_id: int,
        data: bytes,
        *,
        backend: Optional[str] = None,
        bitrate: Optional[int] = None,
        is_extended_id: Optional[bool] = None,
        is_fd: bool = False,
        bitrate_switch: bool = False,
        timeout: float = 1.0,
        allow_write: Optional[bool] = None,
    ) -> Dict[str, Any]:
        """Send one explicitly authorized frame, without claiming ECU acceptance.

        A call-level boolean overrides the constructor's opt-in. A one-shot
        opt-in never enables writes for subsequent calls or telemetry polling.
        The active monitor owns its handle; temporary handles are closed here.
        """
        if allow_write is not None and not isinstance(allow_write, bool):
            raise TypeError("allow_write must be a boolean or None")
        authorized = self.allow_write if allow_write is None else allow_write
        if not authorized:
            raise PermissionError(
                "CAN transmission requires explicit allow_write=True authorization"
            )
        if not HAS_PYTHON_CAN:
            raise RuntimeError("python-can is not installed")
        if isinstance(can_id, bool) or not isinstance(can_id, int):
            raise TypeError("can_id must be an integer")
        if is_extended_id is None:
            is_extended_id = can_id > 0x7FF
        if not all(
            isinstance(flag, bool) for flag in (is_extended_id, is_fd, bitrate_switch)
        ):
            raise TypeError("CAN frame flags must be booleans")
        if not 0 <= can_id <= (0x1FFFFFFF if is_extended_id else 0x7FF):
            raise ValueError("can_id is outside the selected CAN identifier range")
        if not isinstance(data, bytes):
            raise TypeError("data must be bytes")
        permitted_lengths = set(range(9)) | (
            {12, 16, 20, 24, 32, 48, 64} if is_fd else set()
        )
        if len(data) not in permitted_lengths:
            raise ValueError("Invalid payload length for the selected CAN frame format")
        if bitrate_switch and not is_fd:
            raise ValueError("bitrate_switch requires a CAN FD frame")
        if (
            isinstance(timeout, bool)
            or not isinstance(timeout, (int, float))
            or not math.isfinite(timeout)
            or timeout < 0
        ):
            raise ValueError("timeout must be a finite non-negative number of seconds")

        message = can.Message(
            arbitration_id=can_id,
            data=data,
            is_extended_id=is_extended_id,
            is_fd=is_fd,
            bitrate_switch=bitrate_switch,
            is_rx=False,
            check=True,
        )
        with self._lock:
            active = self._interface if self._bus is not None else None
            configured = self._configured_interface() or {}
            channel = (
                interface
                if interface is not None
                else (active["channel"] if active else configured.get("channel"))
            )
            same_channel = active is not None and channel == active["channel"]
            defaults = active if same_channel else configured
            backend = backend if backend is not None else defaults.get("interface")
            bitrate = bitrate if bitrate is not None else defaults.get("bitrate")
            self._validate_interface(channel, backend, bitrate)
            if same_channel and (
                backend != active["interface"]
                or bitrate != active["bitrate"]
                or (is_fd and not active.get("is_fd", False))
            ):
                raise ValueError(
                    "Transmit settings conflict with the active monitor on this channel"
                )
            if same_channel and self._stop_event.is_set():
                raise RuntimeError(
                    "The CAN monitor is stopping; retry after it has stopped"
                )

            bus = self._bus if same_channel else None
            temporary = bus is None
            cleanup_error = None
            try:
                if temporary:
                    bus = can.Bus(**self._bus_options(channel, backend, bitrate, is_fd))
                with self._io_lock:
                    bus.send(message, timeout=float(timeout))
                self._transmitted_frames += 1
                self._last_transmit_error = None
            except Exception as exc:
                self._last_transmit_error = str(exc)
                raise
            finally:
                if temporary and bus is not None:
                    try:
                        with self._io_lock:
                            bus.shutdown()
                    except Exception as exc:
                        cleanup_error = str(exc)
                        self.logger.warning(
                            "CAN transmit handle shutdown failed: %s", exc
                        )
            result = {
                "status": "sent",
                "frames_sent": 1,
                "channel": channel,
                "backend": backend,
                "arbitration_id": can_id,
                "is_extended_id": is_extended_id,
                "is_fd": is_fd,
                "bitrate_switch": bitrate_switch,
                "data_hex": data.hex().upper(),
                "confirmation": "python-can send completed; ECU acknowledgement is not verified",
                "used_monitor_bus": not temporary,
            }
            if cleanup_error:
                result["cleanup_error"] = cleanup_error
            return result

    def analyze_traffic(self, duration: int = 10) -> Dict[str, Any]:
        """Analyze frames that were actually captured by the active monitor."""
        with self._lock:
            frames = list(self._frames)
        if not frames:
            return {
                "duration": duration,
                "messages_captured": 0,
                "unique_ids": [],
                "counts_by_id": {},
                "reason": "No real CAN frames have been captured",
            }
        counts = Counter(frame["arbitration_id_hex"] for frame in frames)
        return {
            "duration": duration,
            "messages_captured": len(frames),
            "unique_ids": sorted(counts),
            "counts_by_id": dict(counts.most_common()),
        }

    def telemetry_snapshot(self) -> Dict[str, Any]:
        capabilities = self.capabilities()
        with self._lock:
            frames = list(self._frames)
        available = bool(capabilities["available"] or frames)
        return {
            "provider": "python-can",
            "available": available,
            "status": (
                "monitoring"
                if self.monitoring_status()["monitoring"]
                else ("available" if available else "unavailable")
            ),
            "reason": capabilities.get("reason") if not available else None,
            "interfaces": capabilities["interfaces"],
            "samples": {"frames": frames},
            "errors": {"monitor": self._last_error} if self._last_error else {},
            "read_only": not self.allow_write,
        }

    def get_awesome_canbus_tools(self) -> Dict[str, Any]:
        awesome_path = Path(__file__).resolve().parents[2] / "awesome-canbus"
        return {
            "repository": str(awesome_path),
            "reference": open_reference(),
            "runtime": self.capabilities(),
        }
