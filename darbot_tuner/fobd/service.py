"""Native ``fobd`` operations over Darbot Tuner's shared adapter owner."""

from datetime import datetime, timezone
from typing import Iterable, Optional

from .models import (
    AccessClass,
    Capability,
    CapabilityState,
    ModuleDescriptor,
    RiskClass,
)
from .policy import FOBDPolicy


class FOBDService:
    """Expose honest Ford-diagnostic scope without opening another COM link."""

    SCHEMA_VERSION = "1.0"
    PROVIDER = "fobd"
    CURRENT_COVERAGE = "generic_obd2_powertrain_only"

    def __init__(self, tuner, policy: Optional[FOBDPolicy] = None):
        required = ("connection_info", "collect_obd_snapshot")
        missing = [
            name for name in required if not callable(getattr(tuner, name, None))
        ]
        if missing:
            raise TypeError(
                "FOBDService requires an existing DarbotTuner-compatible owner: "
                + ", ".join(missing)
            )
        self._tuner = tuner
        self.policy = policy or FOBDPolicy()

    @property
    def tuner(self):
        return self._tuner

    @staticmethod
    def _timestamp():
        return datetime.now(timezone.utc).isoformat()

    def _connection(self):
        value = self._tuner.connection_info()
        return dict(value) if isinstance(value, dict) else {"connected": False}

    @staticmethod
    def _capability_records():
        return (
            Capability(
                "generic_obd2_read",
                "Generic SAE OBD-II powertrain reads",
                CapabilityState.IMPLEMENTED,
                AccessClass.OBSERVE,
                RiskClass.READ_ONLY,
                "python-obd-shared-owner",
                "Reuses the validated connection; no second COM owner",
                ("SAE J1979", "emissions powertrain ECU", "read-only modes"),
            ),
            Capability(
                "generic_powertrain_dtcs",
                "Generic emissions DTC reads",
                CapabilityState.IMPLEMENTED,
                AccessClass.OBSERVE,
                RiskClass.READ_ONLY,
                "python-obd-shared-owner",
                "GET_DTC coverage is not an all-module Ford scan",
                ("powertrain/emissions DTCs",),
            ),
            Capability(
                "generic_powertrain_dtc_clear",
                "Generic emissions DTC clearing",
                CapabilityState.IMPLEMENTED,
                AccessClass.DIAGNOSE,
                RiskClass.VEHICLE_STATE,
                "python-obd-shared-owner",
                "Explicitly confirmed Mode 04 request; never automatic telemetry or an all-module Ford clear",
                ("generic emissions powertrain",),
            ),
            Capability(
                "ford_enhanced_modules",
                "Ford enhanced multi-module diagnostics",
                CapabilityState.UNAVAILABLE,
                AccessClass.OBSERVE,
                RiskClass.READ_ONLY,
                None,
                "No validated Ford module catalog, ISO-TP/UDS provider, or topology scanner is installed",
            ),
            Capability(
                "multi_bus",
                "HS-CAN and MS-CAN module access",
                CapabilityState.UNAVAILABLE,
                AccessClass.OBSERVE,
                RiskClass.READ_ONLY,
                None,
                "Adapter bus-switching capabilities have not been probed by the current provider",
            ),
            Capability(
                "j2534",
                "J2534 PassThru transport",
                CapabilityState.UNAVAILABLE,
                AccessClass.OBSERVE,
                RiskClass.READ_ONLY,
                None,
                "No J2534 provider is configured",
            ),
            Capability(
                "ford_obd1_eec_iv",
                "Ford EEC-IV / OBD-I diagnostics",
                CapabilityState.UNAVAILABLE,
                AccessClass.DIAGNOSE,
                RiskClass.VEHICLE_STATE,
                None,
                "Requires dedicated validated EEC-IV hardware and vehicle-specific workflows",
            ),
            Capability(
                "output_control",
                "Module output control",
                CapabilityState.UNAVAILABLE,
                AccessClass.CONTROL,
                RiskClass.ACTIVE,
                None,
                "No actuator-command provider is implemented; this is not a permanent policy prohibition",
            ),
            Capability(
                "service_procedures",
                "Guided service procedures",
                CapabilityState.UNAVAILABLE,
                AccessClass.SERVICE,
                RiskClass.VEHICLE_STATE,
                None,
                "No validated procedure definitions or precondition engine are installed",
            ),
            Capability(
                "module_configuration",
                "As-Built and module configuration writes",
                CapabilityState.UNAVAILABLE,
                AccessClass.CONFIGURE,
                RiskClass.CONFIGURATION,
                None,
                "No As-Built/configuration provider is implemented",
            ),
            Capability(
                "security_access",
                "PATS and protected security access",
                CapabilityState.UNAVAILABLE,
                AccessClass.SECURITY,
                RiskClass.SECURITY,
                None,
                "No PATS/security-access provider is implemented",
            ),
            Capability(
                "firmware_programming",
                "Module firmware programming",
                CapabilityState.UNAVAILABLE,
                AccessClass.FLASH,
                RiskClass.PROGRAMMING,
                None,
                "No firmware provider, recovery workflow, or validated calibration transport is implemented",
            ),
        )

    def capabilities(self):
        self.policy.require(AccessClass.OBSERVE)
        connection = self._connection()
        return {
            "schema_version": self.SCHEMA_VERSION,
            "provider": self.PROVIDER,
            "timestamp": self._timestamp(),
            "mode": "read_only_telemetry_with_confirmed_operations",
            "connected": bool(connection.get("connected")),
            "connection": connection,
            "coverage": self.CURRENT_COVERAGE,
            "capabilities": {
                item.key: item.as_dict() for item in self._capability_records()
            },
        }

    def topology(self):
        self.policy.require(AccessClass.OBSERVE)
        connection = self._connection()
        base = {
            "schema_version": self.SCHEMA_VERSION,
            "provider": self.PROVIDER,
            "timestamp": self._timestamp(),
            "coverage": self.CURRENT_COVERAGE,
            "adapter": connection,
        }
        if not connection.get("connected"):
            base.update(
                available=False,
                status="disconnected",
                reason=connection.get("error")
                or "No validated shared OBD-II connection",
                buses=[],
                modules=[],
            )
            return base

        module = ModuleDescriptor(
            key="obd2_powertrain",
            name="Generic OBD-II powertrain ECU",
            bus="obd2",
            protocol=connection.get("protocol"),
            provider="python-obd-shared-owner",
            coverage=self.CURRENT_COVERAGE,
            ford_enhanced=False,
        )
        base.update(
            available=True,
            status="connected",
            buses=[
                {
                    "key": "obd2",
                    "protocol": connection.get("protocol"),
                    "capability_source": "active python-OBD connection only",
                    "hs_can": "unprobed",
                    "ms_can": "unprobed",
                }
            ],
            modules=[module.as_dict()],
        )
        return base

    def snapshot(self, command_names: Optional[Iterable[str]] = None):
        self.policy.require(AccessClass.OBSERVE)
        if command_names is None:
            command_names = getattr(self._tuner, "LIVE_COMMANDS", ())
        requested = tuple(str(name).upper() for name in command_names)
        return self.snapshot_from_obd(self._tuner.collect_obd_snapshot(requested))

    def snapshot_from_obd(self, snapshot):
        """Project an already-collected shared OBD snapshot without querying again."""
        self.policy.require(AccessClass.OBSERVE)
        if not isinstance(snapshot, dict):
            raise TypeError("fobd requires an OBD snapshot object")
        connection = snapshot.get("connection", {})
        connected = bool(isinstance(connection, dict) and connection.get("connected"))
        if snapshot.get("available") is False or not connected:
            return {
                "schema_version": self.SCHEMA_VERSION,
                "provider": self.PROVIDER,
                "timestamp": snapshot.get("timestamp") or self._timestamp(),
                "available": False,
                "status": "unavailable",
                "mode": "read_only",
                "coverage": self.CURRENT_COVERAGE,
                "reason": (
                    snapshot.get("reason")
                    or (
                        connection.get("error")
                        if isinstance(connection, dict)
                        else None
                    )
                    or "Shared OBD snapshot is unavailable"
                ),
                "modules": {},
            }
        return {
            "schema_version": self.SCHEMA_VERSION,
            "provider": self.PROVIDER,
            "timestamp": snapshot.get("timestamp") or self._timestamp(),
            "available": True,
            "status": "connected",
            "mode": "read_only",
            "coverage": self.CURRENT_COVERAGE,
            "topology": {"module": "obd2_powertrain", "ford_enhanced": False},
            "modules": {
                "obd2_powertrain": {
                    "provider": snapshot.get("source", "python-obd"),
                    "protocol": connection.get("protocol"),
                    "samples": snapshot.get("samples", {}),
                    "errors": snapshot.get("errors", {}),
                    "supported_commands": snapshot.get("supported_commands", []),
                }
            },
        }

    def read_dtcs(self):
        self.policy.require(AccessClass.OBSERVE)
        snapshot = self._tuner.collect_obd_snapshot(("GET_DTC",))
        sample = snapshot.get("samples", {}).get("GET_DTC")
        return {
            "schema_version": self.SCHEMA_VERSION,
            "provider": self.PROVIDER,
            "timestamp": snapshot.get("timestamp") or self._timestamp(),
            "available": sample is not None,
            "status": "ok" if sample is not None else "unavailable",
            "coverage": "generic_emissions_powertrain_only",
            "module": "obd2_powertrain",
            "dtcs": sample.get("value", []) if sample else [],
            "error": snapshot.get("errors", {}).get("GET_DTC"),
        }

    def clear_dtcs(self, *, confirmed=False):
        self.policy.require(AccessClass.DIAGNOSE, mutating=True, confirmed=confirmed)
        result = self._tuner.clear_dtcs(confirmed=confirmed)
        return {
            "schema_version": self.SCHEMA_VERSION,
            "provider": self.PROVIDER,
            "timestamp": self._timestamp(),
            "coverage": "generic_emissions_powertrain_only",
            "module": "obd2_powertrain",
            **result,
            "verification": "Read DTCs again to verify the resulting state; a command response is not proof of repair",
        }
