"""Compatibility facade over the tuner's shared, native vehicle providers.

Construction and capability inspection never open a transport or launch a tool.
External programs remain explicit operations, not evidence of vehicle telemetry.
"""

from ..telemetry import TelemetryService
from .process_runner import arguments, unavailable


class ComprehensiveOBDManager:
    """Reuse one tuner connection instead of owning a second python-OBD object."""

    EXTERNAL_TOOLS = ("freediag", "androbd", "car_info", "obd_info")

    def __init__(self, tuner, can_manager=None, *, telemetry_service=None):
        self.tuner = tuner
        self.can_manager = (
            can_manager if can_manager is not None else tuner.canbus_manager
        )
        self.telemetry = (
            telemetry_service
            if telemetry_service is not None
            else TelemetryService(
                tuner,
                can_manager=self.can_manager,
                fobd_provider=tuner.fobd,
            )
        )

    @property
    def connection(self):
        """Expose the shared connection for existing read-only consumers."""
        return self.tuner.connection

    def connect_obd(self, port=None):
        """Delegate an explicitly requested connection to the single owner."""
        return self.tuner.connect(port)

    def get_comprehensive_vehicle_info(self):
        """Query native identity/DTC data; never implicitly run external scripts."""
        details = self.tuner.get_vehicle_details()
        samples = details.get("samples", {})
        dtc_sample = samples.get("GET_DTC", {})
        return {
            "basic_info": details.get("connection", self.tuner.connection_info()),
            "obd_info": details,
            "vehicle_details": samples,
            "query_errors": details.get("errors", {}),
            "car_hacking_info": {
                "status": "not_requested",
                "reason": "External scripts require an explicit confirmed scan",
            },
            "supported_commands": details.get("supported_commands", []),
            "dtcs": dtc_sample.get("value"),
        }

    def get_tool_integration_status(self):
        """Return installed-tool metadata, not presumed device connectivity."""
        status = self.tuner.external_tool_capabilities()
        status["canbus"] = self.get_canbus_capabilities()
        return status

    def get_freediag_capabilities(self):
        from .freediag import capabilities

        return capabilities()

    def get_canbus_capabilities(self):
        return self.can_manager.capabilities()

    def _get_all_available_sensors(self):
        """Use the shared bounded query path and retain native sample semantics."""
        return self.tuner.get_all_sensor_data()

    def run_comprehensive_scan(
        self,
        include_external=False,
        *,
        confirmed=False,
        tool_args=None,
        release_obd=False,
    ):
        """Collect native telemetry and optionally run four confirmed tools.

        ``tool_args`` maps each tool name to its argument list (or command-line
        string). No scan flags, vehicle commands, or automatic reconnects are
        invented. External output remains a process result, not decoded sensor
        data. The native snapshot precedes any requested connection release.
        """
        if not isinstance(include_external, bool) or not isinstance(release_obd, bool):
            raise TypeError("include_external and release_obd must be booleans")
        if include_external and confirmed is not True:
            raise PermissionError("Confirm external tool execution explicitly")
        if tool_args is None:
            tool_args = {}
        if not isinstance(tool_args, dict):
            raise TypeError("tool_args must map tool names to argument lists")
        unknown = set(tool_args) - set(self.EXTERNAL_TOOLS)
        if unknown:
            raise ValueError(
                f"Unknown external tool names: {sorted(map(str, unknown))}"
            )
        # Validate every argument set before reading hardware or releasing OBD.
        prepared = {
            tool: arguments(tool_args.get(tool)) for tool in self.EXTERNAL_TOOLS
        }
        capabilities = self.tuner.external_tool_capabilities()
        telemetry = self.telemetry.snapshot("full")
        streams = telemetry["streams"]
        external = {tool: {"status": "not_requested"} for tool in self.EXTERNAL_TOOLS}
        results = {
            "telemetry": telemetry,
            "basic_obd": streams["obd2"].get("samples", {}),
            "canbus_analysis": streams["canbus"],
            "external": external,
            "capabilities": capabilities,
            "obd_released": False,
        }
        if include_external:
            available = [
                tool
                for tool in self.EXTERNAL_TOOLS
                if capabilities.get(tool, {}).get("available") is True
            ]
            if release_obd and available:
                self.telemetry.stop_logging()
                if self.tuner.connection is not None:
                    self.tuner.disconnect()
                    results["obd_released"] = True
            for tool in self.EXTERNAL_TOOLS:
                if tool not in available:
                    external[tool] = unavailable(
                        [],
                        capabilities.get(tool, {}).get("reason")
                        or "External tool is unavailable",
                    )
                    continue
                try:
                    # Preserve returncode/stdout/stderr/status without wrapping
                    # a failed process in a successful result object.
                    external[tool] = self.tuner.run_external_tool(tool, prepared[tool])
                except Exception as exc:
                    external[tool] = {
                        "command": None,
                        "returncode": None,
                        "stdout": "",
                        "stderr": "",
                        "status": "failed",
                        "error": str(exc),
                    }
        # Retain the historical direct tool keys as well as the explicit group.
        results.update(external)
        results["connection"] = self.tuner.connection_info()
        return results
