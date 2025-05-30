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
        
        # Check if JAR file exists
        jar_path = Path(self.jar_path)
        if not jar_path.exists():
            return f"AndrOBD JAR not found at {self.jar_path}. Please build AndrOBD first or create a placeholder JAR file."
        
        cmd: List[str] = ["java", "-jar", self.jar_path]
        cmd.extend(list(args))
        try:
            proc = subprocess.run(cmd, capture_output=True, text=True)
            return proc.stdout.strip()
        except FileNotFoundError:
            return "Java not found. Please install Java to run AndrOBD."


def run_androbd(args: Iterable[str] | str = ("--help",)) -> str:
    """Convenience wrapper used by tests and CLI."""
    runner = AndrOBDRunner()
    return runner.run(args)
