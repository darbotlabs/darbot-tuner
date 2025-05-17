import os
import subprocess
from pathlib import Path

class AndrOBDWrapper:
    """Run AndrOBD headless JAR commands."""

    def __init__(self, jar_path: str | None = None):
        if jar_path is None:
            jar_path = os.getenv("ANDROBD_JAR")
            if jar_path is None:
                # default jar relative to repo root
                jar_path = str(Path(__file__).resolve().parents[2] / "AndrOBD-headless.jar")
        self.jar_path = jar_path

    def run(self, *args: str, timeout: int = 10) -> str:
        """Run the AndrOBD JAR with given arguments."""
        jar_file = Path(self.jar_path)
        if not jar_file.is_file():
            # Simulate execution when JAR is missing
            return f"Simulated {' '.join(args)}"
        cmd = ["java", "-jar", str(jar_file)] + list(args)
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
        if result.returncode != 0:
            raise RuntimeError(result.stderr.strip() or "AndrOBD execution failed")
        return result.stdout.strip()
