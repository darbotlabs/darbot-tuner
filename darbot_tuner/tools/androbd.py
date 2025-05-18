"""AndrOBD wrapper."""
import subprocess
from pathlib import Path
from typing import Iterable, List

class AndrOBDRunner:
    """Simple wrapper to launch AndrOBD headless JAR."""

    def __init__(self, jar_path: str | None = None):
        if jar_path is None:
            jar_path = (
                Path(__file__).resolve().parents[2]
                / "AndrOBD" / "library" / "build" / "libs" / "androbd-headless.jar"
            )
        self.jar_path = str(jar_path)

    def run(self, args: Iterable[str] | str = ("--help",)) -> str:
        if isinstance(args, str):
            args = args.split()
        cmd: List[str] = ["java", "-jar", self.jar_path]
        cmd.extend(list(args))
        proc = subprocess.run(cmd, capture_output=True, text=True)
        return proc.stdout.strip()


def run_androbd(args: Iterable[str] | str = ("--help",)) -> str:
    """Convenience wrapper used by tests and CLI."""
    runner = AndrOBDRunner()
    return runner.run(args)
