"""awesome-canbus reference access."""
from pathlib import Path


def open_reference() -> str:
    """Return path to the README for manual browsing."""
    return str(Path(__file__).resolve().parents[2] / "awesome-canbus/README.md")
