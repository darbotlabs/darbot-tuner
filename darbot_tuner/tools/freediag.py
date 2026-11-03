"""Execute FreeDiag's actual freediag executable, not a C source-file name."""

import os
from pathlib import Path

from .process_runner import arguments, executable_path, run_process, unavailable

ROOT_DIR = Path(__file__).resolve().parents[2]


def _executable(tool_path=None):
    configured = (
        tool_path or os.environ.get("SCANTOOL_PATH") or os.environ.get("FREEDIAG_PATH")
    )
    if configured:
        return executable_path(configured)
    suffix = ".exe" if os.name == "nt" else ""
    for directory in (
        "freediag/build/scantool/Release",
        "freediag/build/scantool",
        "freediag/scantool/Release",
        "freediag/scantool",
        "freediag/build",
    ):
        candidate = executable_path(ROOT_DIR / directory / ("freediag" + suffix))
        if candidate:
            return candidate
    return executable_path("freediag")


def capabilities(tool_path=None) -> dict:
    executable = _executable(tool_path)
    return {
        "available": executable is not None,
        "executable": executable,
        "reason": None
        if executable
        else "FreeDiag executable missing; build freediag or set SCANTOOL_PATH",
        "requires_confirmation": True,
        "read_only_guaranteed": False,
        "vehicle_connection_verified": False,
    }


def parse_output(text: str):
    """Legacy optional parser; raw stdout/stderr remain in process results."""
    data, lines = {}, []
    for line in text.splitlines():
        line = line.strip()
        if not line:
            continue
        if ":" in line:
            key, value = line.split(":", 1)
            data[key.strip()] = value.strip()
        else:
            lines.append(line)
    return data if data else lines


def run_scantool(args=None, tool_path=None, *, timeout=60) -> dict:
    """Pass explicit CLI arguments, e.g. -f command-file; never auto-scan."""
    supplied = arguments(args)
    capability = capabilities(tool_path)
    command = [capability["executable"] or str(tool_path or "freediag"), *supplied]
    if not capability["available"]:
        return unavailable(command, capability["reason"])
    return run_process(command, timeout=timeout)


def run_scan(args=None, tool_path=None, *, timeout=60) -> dict:
    """Compatibility entry; only the caller's arguments select any vehicle action."""
    return run_scantool(args, tool_path, timeout=timeout)
