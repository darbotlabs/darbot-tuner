"""CarHackingTools wrappers."""
import subprocess
from pathlib import Path

def _script_path(name: str) -> str:
    return str(Path(__file__).resolve().parents[2] / f"CarHackingTools/MiscScipts/{name}")

def car_info() -> str:
    """Run CarInfo.py and return output."""
    script = _script_path("CarInfo.py")
    try:
        return subprocess.check_output(["python", script], text=True)
    except Exception as e:
        return f"Error running CarInfo.py: {e}"

def obd_info() -> str:
    """Run obd_info.py and return output."""
    script = _script_path("obd_info.py")
    try:
        return subprocess.check_output(["python", script], text=True)
    except Exception as e:
        return f"Error running obd_info.py: {e}"
