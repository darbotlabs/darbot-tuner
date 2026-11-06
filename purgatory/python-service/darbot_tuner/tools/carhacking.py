"""Explicit launchers for genuine installed CarHackingTools scripts."""

import os
import sys
from pathlib import Path

from .process_runner import arguments, executable_path, run_process, unavailable

ROOT_DIR = Path(__file__).resolve().parents[2]
SCRIPTS_DIR = ROOT_DIR / "CarHackingTools" / "MiscScipts"
CARINFO_SCRIPT = SCRIPTS_DIR / "CarInfo.py"
OBDINFO_SCRIPT = SCRIPTS_DIR / "obd_info.py"


def _script_capability(name, default):
    script = Path(os.environ.get(name, str(default)))
    interpreter = executable_path(os.environ.get("CARHACKING_PYTHON", sys.executable))
    reason = None
    if not script.is_file():
        reason = f"CarHackingTools script missing: {script}"
    elif not interpreter:
        reason = "Configured Python interpreter was not found"
    return {
        "available": reason is None,
        "reason": reason,
        "script": str(script.resolve()),
        "executable": interpreter,
        "requires_confirmation": True,
        "read_only_guaranteed": False,
        "vehicle_connection_verified": False,
        "warning": "External scripts may query or change vehicle state; inspect the selected script before execution",
    }


def capabilities() -> dict:
    return {
        "car_info": _script_capability("CARINFO_SCRIPT", CARINFO_SCRIPT),
        "obd_info": _script_capability("OBDINFO_SCRIPT", OBDINFO_SCRIPT),
    }


def _run_script(capability, args=None, *, timeout=60):
    command = [
        capability["executable"] or sys.executable,
        capability["script"],
        *arguments(args),
    ]
    if not capability["available"]:
        return unavailable(command, capability["reason"])
    return run_process(
        command, timeout=timeout, cwd=str(Path(capability["script"]).parent)
    )


def car_info(args=None, *, timeout=60):
    return _run_script(capabilities()["car_info"], args, timeout=timeout)


def obd_info(args=None, *, timeout=60):
    return _run_script(capabilities()["obd_info"], args, timeout=timeout)


def carinfo(args=None, *, timeout=60):
    return car_info(args, timeout=timeout)


def obdinfo(args=None, *, timeout=60):
    return obd_info(args, timeout=timeout)
