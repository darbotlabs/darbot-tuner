"""Unified, read-only vehicle telemetry collection and JSONL logging."""

import json
import logging
import math
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict


SCHEMA_VERSION = "1.0"


class TelemetryService:
    """Collect namespaced telemetry without pretending unavailable buses exist."""

    def __init__(
        self,
        tuner,
        can_manager=None,
        bcm_provider=None,
        fobd_provider=None,
        output_dir=None,
    ):
        self.tuner = tuner
        self.can_manager = can_manager
        self.bcm_provider = bcm_provider
        self.fobd_provider = fobd_provider
        self.output_dir = Path(output_dir or (Path.cwd() / "vehicle_logs")).resolve()
        self.logger = logging.getLogger("DarbotTelemetry")
        self._state_lock = threading.RLock()
        self._stop_event = threading.Event()
        self._thread = None
        self._log_path = None
        self._records_written = 0
        self._last_error = None
        self._profile = "live"
        self._interval = 1.0

    @staticmethod
    def _unavailable(reason, provider=None):
        payload = {
            "available": False,
            "status": "unavailable",
            "reason": reason,
            "samples": {},
            "errors": {},
        }
        if provider:
            payload["provider"] = provider
        return payload

    def _obd_snapshot(self, profile):
        if not self.tuner.is_connected:
            connection = self.tuner.connection_info()
            payload = self._unavailable(
                connection.get("error") or "No validated python-OBD vehicle connection",
                provider="python-obd",
            )
            payload["connection"] = connection
            return payload
        # A full profile reports the complete supported-command inventory while
        # sampling the bounded live set. Querying every PID in one request can
        # overrun an adapter and turn discovery into a transport reset.
        command_names = self.tuner.LIVE_COMMANDS
        payload = self.tuner.collect_obd_snapshot(command_names)
        connection = payload.get("connection") if isinstance(payload, dict) else None
        connected = bool(isinstance(connection, dict) and connection.get("connected"))
        payload.update(
            {
                "available": connected,
                "status": "connected" if connected else "disconnected",
                "provider": "python-obd",
                "query_scope": (
                    "live_commands_with_supported_metadata"
                    if profile == "full"
                    else "live_commands"
                ),
            }
        )
        if not connected:
            payload["reason"] = (
                (connection or {}).get("error")
                or getattr(self.tuner, "last_connection_error", None)
                or "The OBD connection was lost while collecting telemetry"
            )
        return payload

    def _can_snapshot(self):
        if self.can_manager is None:
            return self._unavailable(
                "No CAN provider is configured",
                provider="canbus",
            )
        try:
            return self.can_manager.telemetry_snapshot()
        except Exception as exc:
            return self._unavailable(str(exc), provider="canbus")

    def _bcm_snapshot(self):
        if self.bcm_provider is None:
            return self._unavailable(
                "BCM data is manufacturer-specific and requires a configured CAN/J2534 provider and decoder",
                provider="bcm",
            )
        try:
            payload = self.bcm_provider.snapshot()
            if not isinstance(payload, dict):
                raise TypeError("BCM provider returned a non-object payload")
            payload.setdefault("available", True)
            payload.setdefault("status", "connected")
            payload.setdefault("samples", {})
            payload.setdefault("errors", {})
            return payload
        except Exception as exc:
            return self._unavailable(str(exc), provider="bcm")

    def _fobd_snapshot(self, obd_snapshot):
        if self.fobd_provider is None:
            return self._unavailable(
                "No native fobd provider is configured",
                provider="fobd",
            )
        if not obd_snapshot.get("available"):
            return self._unavailable(
                obd_snapshot.get("reason")
                or "No validated shared OBD-II vehicle connection",
                provider="fobd",
            )
        try:
            return self.fobd_provider.snapshot_from_obd(obd_snapshot)
        except Exception as exc:
            return self._unavailable(str(exc), provider="fobd")

    def snapshot(self, profile="live"):
        if profile not in {"live", "full"}:
            raise ValueError("Telemetry profile must be 'live' or 'full'")
        obd_snapshot = self._obd_snapshot(profile)
        return {
            "schema_version": SCHEMA_VERSION,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "profile": profile,
            "streams": {
                "obd2": obd_snapshot,
                "fobd": self._fobd_snapshot(obd_snapshot),
                "canbus": self._can_snapshot(),
                "bcm": self._bcm_snapshot(),
            },
        }

    def _write_record(self, record):
        with self._state_lock:
            path = self._log_path
        if path is None:
            raise RuntimeError("Telemetry log path is not initialized")
        with path.open("a", encoding="utf-8", newline="\n") as stream:
            stream.write(json.dumps(record, ensure_ascii=False, default=str))
            stream.write("\n")
        with self._state_lock:
            self._records_written += 1

    def _logging_loop(self):
        try:
            # Record immediately using the requested bounded profile. Supported
            # command metadata is already present in every OBD snapshot.
            self._write_record(self.snapshot(self._profile))
            while not self._stop_event.wait(self._interval):
                self._write_record(self.snapshot(self._profile))
        except Exception as exc:
            self.logger.exception("Telemetry logging stopped after an error")
            with self._state_lock:
                self._last_error = str(exc)
        finally:
            with self._state_lock:
                self._thread = None

    def start_logging(self, interval=1.0, profile="live"):
        interval = float(interval)
        if not math.isfinite(interval) or interval < 0.2:
            raise ValueError(
                "Telemetry interval must be finite and at least 0.2 seconds"
            )
        if profile not in {"live", "full"}:
            raise ValueError("Telemetry profile must be 'live' or 'full'")
        if not self.tuner.is_connected:
            raise ConnectionError(
                "Connect to a validated OBD-II vehicle before logging"
            )

        with self._state_lock:
            if self._thread and self._thread.is_alive():
                return self.status()
            self.output_dir.mkdir(parents=True, exist_ok=True)
            stamp = datetime.now().strftime("%Y%m%d_%H%M%S_%f")
            self._log_path = self.output_dir / f"darbot_telemetry_{stamp}.jsonl"
            self._records_written = 0
            self._last_error = None
            self._profile = profile
            self._interval = interval
            self._stop_event.clear()
            self._thread = threading.Thread(
                target=self._logging_loop,
                name="darbot-telemetry-logger",
                daemon=True,
            )
            self._thread.start()
            return self.status()

    def stop_logging(self, timeout=10.0):
        with self._state_lock:
            thread = self._thread
        if thread is not None:
            self._stop_event.set()
            thread.join(timeout=timeout)
        return self.status()

    def status(self) -> Dict[str, Any]:
        with self._state_lock:
            running = bool(self._thread and self._thread.is_alive())
            return {
                "running": running,
                "path": str(self._log_path) if self._log_path else None,
                "records_written": self._records_written,
                "last_error": self._last_error,
                "profile": self._profile,
                "interval_seconds": self._interval,
            }
