import subprocess
from typing import List, Dict


def parse_output(output: str) -> Dict[str, List[str]]:
    """Parse scantool output into a dictionary.

    Currently this simply splits the output into non-empty lines, but
    more sophisticated parsing can be added later.
    """
    lines = [line.strip() for line in output.splitlines() if line.strip()]
    return {"lines": lines}


def run_scantool(args: List[str] | None = None, executable: str = "freediag") -> Dict[str, List[str]]:
    """Run the freediag scantool and return parsed output."""
    cmd = [executable]
    if args:
        cmd.extend(args)
    proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, check=False)
    return parse_output(proc.stdout)
