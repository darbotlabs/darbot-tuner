"""CarHackingTools wrappers."""
import json
import subprocess
from pathlib import Path


ROOT_DIR = Path(__file__).resolve().parents[2]
SCRIPTS_DIR = ROOT_DIR / "CarHackingTools" / "MiscScipts"
CARINFO_SCRIPT = SCRIPTS_DIR / "CarInfo.py"
OBDINFO_SCRIPT = SCRIPTS_DIR / "obd_info.py"


def _run_script(script_path):
    """Execute a script and return its output or an error."""
    try:
        result = subprocess.run(
            ["python", str(script_path)],
            capture_output=True,
            text=True,
            timeout=5,
        )
        output = result.stdout.strip() + result.stderr.strip()
        return {"output": output, "returncode": result.returncode}
    except Exception as e:
        return {"error": str(e)}


def carinfo():
    """Run CarInfo.py and return its output."""
    return _run_script(CARINFO_SCRIPT)


def obdinfo():
    """Run obd_info.py and return its output."""
    return _run_script(OBDINFO_SCRIPT)


def car_info():
    """Alias for carinfo() used by tests and public API."""
    return carinfo()


def obd_info():
    """Alias for obdinfo() used by tests and public API."""
    return obdinfo()
