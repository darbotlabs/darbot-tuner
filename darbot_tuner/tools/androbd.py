"""AndrOBD wrapper."""
import subprocess
from pathlib import Path

def run_androbd(args=None) -> str:
    """Execute AndrOBD jar if present."""
    jar = Path(__file__).resolve().parents[2] / "AndrOBD/build/libs/AndrOBD.jar"
    cmd = ["java", "-jar", str(jar)]
    if args:
        cmd.extend(args)
    try:
        return subprocess.check_output(cmd, text=True)
    except Exception as e:
        return f"Error running AndrOBD: {e}"
