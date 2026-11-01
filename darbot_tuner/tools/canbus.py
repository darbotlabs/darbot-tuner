"""Read-only CAN provider integration and awesome-canbus reference access."""

import logging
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
        if allow_write:
            raise PermissionError(
                "CAN transmission is not supported by Darbot Tuner's read-only provider"
            )
        self.allow_write = False
        self.max_frames = int(max_frames)
        self.logger = logging.getLogger("DarbotCAN")
        self._frames = deque(maxlen=self.max_frames)
        self._lock = threading.RLock()
        self._stop_event = threading.Event()
        self._thread = None
        self._bus = None
        self._interface = None
        self._last_error = None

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
                self._bus = None
                self._thread = None
            if bus is not None:
                try:
                    bus.shutdown()
                except Exception:
                    self.logger.debug("CAN shutdown failed", exc_info=True)

    def start_monitoring(
        self,
        interface: Optional[str] = None,
        backend: Optional[str] = None,
        bitrate: Optional[int] = None,
    ) -> Dict[str, Any]:
        if not HAS_PYTHON_CAN:
            raise RuntimeError("python-can is not installed")
        configured = self._configured_interface() or {}
        channel = interface or configured.get("channel")
        backend = backend or configured.get("interface")
        bitrate = bitrate or configured.get("bitrate")
        if not channel or not backend:
            raise RuntimeError(
                "A real CAN channel and python-can backend must be configured"
            )

        with self._lock:
            if self._thread and self._thread.is_alive():
                return self.monitoring_status()
            kwargs = {"channel": channel, "interface": backend}
            if bitrate:
                kwargs["bitrate"] = int(bitrate)
            self._bus = can.Bus(**kwargs)
            self._interface = {
                "channel": channel,
                "interface": backend,
                "bitrate": bitrate,
            }
            self._last_error = None
            self._stop_event.clear()
            self._thread = threading.Thread(
                target=self._receive_loop,
                name="darbot-can-monitor",
                daemon=True,
            )
            self._thread.start()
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
            }

    def inject_message(
        self, interface: str, can_id: int, data: bytes
    ) -> Dict[str, Any]:
        raise PermissionError(
            "CAN transmission is disabled; Darbot Tuner is running read-only"
        )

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
