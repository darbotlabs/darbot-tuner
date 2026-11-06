"""Configured Holley app launch and explicit raw Bluetooth RFCOMM transport.

RFCOMM establishment is not a Holley protocol handshake or vehicle validation.
"""

import importlib
import importlib.util
import math
import os
import re
import socket
import stat
import threading
from pathlib import Path

from .process_runner import arguments, executable_path, run_process, unavailable


def _transport_backend():
    if importlib.util.find_spec("bluetooth") is not None:
        return "pybluez"
    if hasattr(socket, "AF_BLUETOOTH") and hasattr(socket, "BTPROTO_RFCOMM"):
        return "stdlib_rfcomm"
    return None


def _application_executable(value):
    """Accept an existing app binary, not an uninstall or maintenance command."""
    if not value:
        return None
    path = Path(value)
    if path.suffix.lower() != ".exe" or re.search(
        r"unins|uninstall|setup|install|updat|crash|redist", path.name, re.IGNORECASE
    ):
        return None
    return executable_path(path)


def _folder_executables(directory, *, max_depth=3):
    """Bounded inspection of a product-specific folder; never follow junctions."""
    found, pending, inspected = [], [(Path(directory), 0)], 0
    while pending and inspected < 1000:
        folder, depth = pending.pop()
        try:
            info = folder.lstat()
            if info.st_file_attributes & stat.FILE_ATTRIBUTE_REPARSE_POINT:
                continue
            children = sorted(folder.iterdir(), key=lambda item: item.name.lower())
        except (OSError, AttributeError):
            continue
        for child in children:
            inspected += 1
            if inspected > 1000:
                break
            try:
                info = child.lstat()
                if info.st_file_attributes & stat.FILE_ATTRIBUTE_REPARSE_POINT:
                    continue
                if child.is_dir() and depth < max_depth:
                    pending.append((child, depth + 1))
                elif child.is_file() and re.search(
                    r"holley|sniper|terminator|efi", child.stem, re.I
                ):
                    executable = _application_executable(child)
                    if executable:
                        found.append(executable)
            except (OSError, AttributeError):
                continue
    return found


def installed_applications() -> list[dict]:
    """Discover Holley app binaries without running installers or executables."""
    if os.name != "nt":
        return []
    import winreg

    candidates = {}

    def add(path, display_name, source):
        executable = _application_executable(path)
        if executable:
            candidates.setdefault(
                os.path.normcase(executable),
                {
                    "executable": executable,
                    "display_name": display_name,
                    "source": source,
                },
            )

    registry_path = r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall"
    for hive in (winreg.HKEY_LOCAL_MACHINE, winreg.HKEY_CURRENT_USER):
        for view in (winreg.KEY_WOW64_64KEY, winreg.KEY_WOW64_32KEY):
            try:
                registry = winreg.OpenKey(
                    hive, registry_path, 0, winreg.KEY_READ | view
                )
            except OSError:
                continue
            with registry:
                for index in range(winreg.QueryInfoKey(registry)[0]):
                    try:
                        name = winreg.EnumKey(registry, index)
                        entry = winreg.OpenKey(registry, name)
                    except OSError:
                        continue
                    with entry:

                        def value(field):
                            try:
                                data = winreg.QueryValueEx(entry, field)[0]
                                return (
                                    os.path.expandvars(data)
                                    if isinstance(data, str)
                                    else ""
                                )
                            except OSError:
                                return ""

                        display_name, publisher = (
                            value("DisplayName"),
                            value("Publisher"),
                        )
                        if not re.search(
                            r"holley|sniper\s+efi", display_name + " " + publisher, re.I
                        ):
                            continue
                        # Never inspect or execute UninstallString.
                        icon = value("DisplayIcon").strip()
                        match = re.fullmatch(
                            r'"([^"]+\.exe)"(?:,\s*-?\d+)?', icon, re.I
                        )
                        icon_path = (
                            match.group(1) if match else re.sub(r",\s*-?\d+$", "", icon)
                        )
                        add(
                            icon_path, display_name, "Windows installed-app DisplayIcon"
                        )
                        location = value("InstallLocation")
                        if location:
                            path = Path(location)
                            # A broken installer record must not cause a broad drive scan.
                            product_folder = path.name.lower()
                            if path.is_absolute() and re.search(
                                r"holley|sniper|terminator|efi", product_folder
                            ):
                                for executable in _folder_executables(path):
                                    add(
                                        executable,
                                        display_name,
                                        "Windows installed-app InstallLocation",
                                    )
    for base in (os.environ.get("ProgramFiles"), os.environ.get("ProgramFiles(x86)")):
        if base:
            for folder in ("Holley", "Holley EFI", "Holley Sniper EFI", "Sniper EFI"):
                for executable in _folder_executables(Path(base) / folder):
                    add(executable, folder, "Standard Holley installation folder")
    return sorted(candidates.values(), key=lambda item: item["executable"].lower())


def capabilities(executable=None) -> dict:
    configured = (
        executable
        or os.environ.get("HOLLEY_SNIPER_PATH")
        or os.environ.get("HOLLEY_APP_PATH")
    )
    candidates = [] if configured else installed_applications()
    app = (
        executable_path(configured)
        if configured
        else (candidates[0]["executable"] if len(candidates) == 1 else None)
    )
    reason = None
    if not app:
        reason = (
            "Multiple Holley applications found; select an executable"
            if len(candidates) > 1
            else "Holley executable not found; select its installed path or set HOLLEY_SNIPER_PATH"
        )
    backend = _transport_backend()
    return {
        "available": app is not None,
        "executable": app,
        "reason": reason,
        "installed_candidates": candidates,
        "requires_confirmation": True,
        "read_only_guaranteed": False,
        "transport_available": backend is not None,
        "transport_backend": backend,
        "transport_reason": None
        if backend
        else "No Python RFCOMM backend is installed",
        "protocol_verified": False,
        "vehicle_connection_verified": False,
    }


def launch(args=None, executable=None, *, timeout=60, wait=False) -> dict:
    """Launch only a configured real executable; started does not mean ready."""
    capability = capabilities(executable)
    command = [
        capability["executable"] or str(executable or "Holley application"),
        *arguments(args),
    ]
    if not capability["available"]:
        return unavailable(command, capability["reason"])
    return run_process(command, timeout=timeout, wait=wait)


class HolleySniper:
    """Raw RFCOMM session; no implicit commands, retries, discovery or pairing."""

    def __init__(self, address=None, port=1, *, timeout=10):
        if isinstance(timeout, bool) or not isinstance(timeout, (int, float)):
            raise ValueError("Timeout must be a positive finite number")
        if not math.isfinite(timeout) or timeout <= 0:
            raise ValueError("Timeout must be a positive finite number")
        self.address, self.port, self.timeout = address, port, timeout
        self.socket = None
        self._lock = threading.RLock()

    def capabilities(self):
        return capabilities()

    def status(self):
        with self._lock:
            return {
                "connected": self.socket is not None,
                "transport_connected": self.socket is not None,
                "connection_scope": "rfcomm_transport_only",
                "status_semantics": "last successful socket connect; peer liveness is not polled",
                "vehicle_connected": None,
                "protocol_verified": False,
                "vehicle_connection_verified": False,
                "address": self.address,
                "port": self.port,
            }

    def connect(self, address=None, port=None):
        with self._lock:
            target = address if address is not None else self.address
            channel = port if port is not None else self.port
            if not isinstance(target, str) or not re.fullmatch(
                r"(?:[0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}", target
            ):
                raise ValueError(
                    "A Bluetooth address in AA:BB:CC:DD:EE:FF format is required"
                )
            if type(channel) is not int or not 1 <= channel <= 30:
                raise ValueError("RFCOMM channel must be an integer from 1 to 30")
            if self.socket is not None:
                raise ConnectionError(
                    "Disconnect the existing RFCOMM session before reconnecting"
                )
            backend = _transport_backend()
            if backend == "pybluez":
                bluetooth = importlib.import_module("bluetooth")
                connection = bluetooth.BluetoothSocket(bluetooth.RFCOMM)
            elif backend == "stdlib_rfcomm":
                connection = socket.socket(
                    socket.AF_BLUETOOTH, socket.SOCK_STREAM, socket.BTPROTO_RFCOMM
                )
            else:
                raise ImportError(
                    "No RFCOMM backend available; install a supported Bluetooth backend"
                )
            try:
                connection.settimeout(self.timeout)
                connection.connect((target, channel))
            except BaseException as exc:
                try:
                    connection.close()
                except Exception as close_error:
                    exc.add_note(f"Socket cleanup also failed: {close_error}")
                raise
            self.socket, self.address, self.port = connection, target, channel
            return self.status()

    def disconnect(self):
        with self._lock:
            connection, self.socket = self.socket, None
            if connection is not None:
                connection.close()
            return self.status()

    def send(self, data: bytes) -> bytes:
        """Send caller-supplied bytes once; return a raw response, never telemetry."""
        if not isinstance(data, bytes) or not data:
            raise ValueError("A nonempty bytes payload is required")
        with self._lock:
            if self.socket is None:
                raise ConnectionError("RFCOMM transport is not connected")
            try:
                self.socket.sendall(data)
                response = self.socket.recv(1024)
                if not response:
                    raise ConnectionError(
                        "RFCOMM peer closed without returning a response"
                    )
                return response
            except BaseException as exc:
                try:
                    self.disconnect()
                except Exception as close_error:
                    exc.add_note(f"Socket cleanup also failed: {close_error}")
                raise
