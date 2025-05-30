"""freediag wrapper."""
import os
import shlex
import subprocess
from pathlib import Path
from typing import Iterable, List, Union


def parse_output(text: str) -> Union[dict, List[str]]:
    """Parse scantool output into a structured form."""
    data = {}
    lines = []
    for line in text.splitlines():
        line = line.strip()
        if not line:
            continue
        if ':' in line:
            key, value = line.split(':', 1)
            data[key.strip()] = value.strip()
        else:
            lines.append(line)
    return data if data else lines


def run_scantool(args: Union[str, Iterable[str], None] = None, tool_path: str | None = None):
    """Run scantool/freediag and return parsed output."""
    if args is None:
        args_list: List[str] = []
    elif isinstance(args, str):
        args_list = shlex.split(args)
    else:
        args_list = list(args)

    executable = tool_path or os.environ.get("SCANTOOL_PATH", "freediag")
    cmd = [executable] + args_list
    try:
        result = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        if result.returncode != 0:
            raise RuntimeError(result.stderr.strip() or f"scantool failed with code {result.returncode}")
        return parse_output(result.stdout)
    except FileNotFoundError:
        raise RuntimeError(f"freediag/scantool executable not found at '{executable}'. Please build freediag or set SCANTOOL_PATH environment variable.")


def run_scan(args=None) -> str:
    """Run the freediag scantool_cli if available."""
    binary = Path(__file__).resolve().parents[2] / "freediag/scantool/scantool_cli"
    if not binary.exists():
        return f"freediag not built. Run 'cd freediag && cmake . && make' to build freediag first."
    
    cmd = [str(binary)]
    if args:
        cmd.extend(args)
    try:
        return subprocess.check_output(cmd, text=True)
    except Exception as e:
        return f"Error running freediag: {e}"
