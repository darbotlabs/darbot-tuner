import os
import subprocess
import sys
from pathlib import Path

# Paths to the original CarHackingTools scripts
_BASE_DIR = Path(__file__).resolve().parents[2]
_SCRIPTS_DIR = _BASE_DIR / 'CarHackingTools' / 'MiscScipts'

_CARINFO = _SCRIPTS_DIR / 'CarInfo.py'
_OBDINFO = _SCRIPTS_DIR / 'obd_info.py'


def _run_script(script_path: Path, timeout: int = 5) -> str:
    """Execute a helper script and return its output.

    If execution fails or times out, any captured output is returned
    to aid debugging.
    """
    if not script_path.exists():
        return ''

    try:
        result = subprocess.run(
            [sys.executable, str(script_path)],
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            timeout=timeout,
        )
        return result.stdout
    except subprocess.TimeoutExpired as exc:
        return (exc.stdout or '')
    except Exception as exc:  # pragma: no cover - best effort
        return str(exc)


def car_info() -> str:
    """Return output from CarInfo.py."""
    return _run_script(_CARINFO)


def obd_info() -> str:
    """Return output from obd_info.py."""
    return _run_script(_OBDINFO)
