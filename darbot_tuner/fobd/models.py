"""Typed, JSON-friendly contracts for the native ``fobd`` subsystem."""

from dataclasses import asdict, dataclass
from enum import Enum
from typing import Any, Dict, Optional, Tuple


class AccessClass(str, Enum):
    OBSERVE = "observe"
    DIAGNOSE = "diagnose"
    CONTROL = "control"
    SERVICE = "service"
    CONFIGURE = "configure"
    SECURITY = "security"
    FLASH = "flash"


class RiskClass(str, Enum):
    READ_ONLY = "read_only"
    ACTIVE = "active"
    VEHICLE_STATE = "vehicle_state"
    CONFIGURATION = "configuration"
    SECURITY = "security"
    PROGRAMMING = "programming"


class CapabilityState(str, Enum):
    IMPLEMENTED = "implemented"
    PARTIAL = "partial"
    UNAVAILABLE = "unavailable"
    DISABLED = "disabled"
    RETIRED = "retired"


@dataclass(frozen=True)
class Capability:
    key: str
    label: str
    state: CapabilityState
    access: AccessClass
    risk: RiskClass
    provider: Optional[str]
    reason: str
    coverage: Tuple[str, ...] = ()

    def as_dict(self) -> Dict[str, Any]:
        payload = asdict(self)
        payload.update(
            state=self.state.value,
            access=self.access.value,
            risk=self.risk.value,
            coverage=list(self.coverage),
        )
        return payload


@dataclass(frozen=True)
class ModuleDescriptor:
    key: str
    name: str
    bus: str
    protocol: Optional[str]
    provider: str
    coverage: str
    ford_enhanced: bool = False

    def as_dict(self) -> Dict[str, Any]:
        return asdict(self)
