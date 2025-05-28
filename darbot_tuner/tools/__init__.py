"""Wrappers for external tools exposed as MCP capabilities."""
from .carhacking import car_info, obd_info
from .freediag import run_scan
from .androbd import run_androbd
from .canbus import open_reference
from .holley_sniper import HolleySniper
__all__ = [
    "car_info",
    "obd_info",
    "run_scan",
    "run_androbd",
    "open_reference",
    "HolleySniper",
]
