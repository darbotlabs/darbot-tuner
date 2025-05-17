"""freediag wrapper."""
import subprocess
from pathlib import Path

def run_scan(args=None) -> str:
    """Run the freediag scantool_cli if available."""
    binary = Path(__file__).resolve().parents[2] / "freediag/scantool/scantool_cli"
    cmd = [str(binary)]
    if args:
        cmd.extend(args)
    try:
        return subprocess.check_output(cmd, text=True)
    except Exception as e:
        return f"Error running freediag: {e}"
