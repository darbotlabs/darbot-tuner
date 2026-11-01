# Darbot Tuner contributor instructions

## Product scope

Darbot Tuner is a read-only vehicle telemetry application. The Python backend owns the single `python-obd` connection, the web dashboard consumes its canonical telemetry schema, and the WinUI 3 host presents that same local service. OBDLink is the preferred adapter, while other paired serial Bluetooth ELM327-compatible adapters may be selected.

The native Ford-specific namespace is `fobd`. It currently exposes honest capability, topology, snapshot, and DTC surfaces on top of the shared OBD connection. Do not claim FORScan feature parity, Ford enhanced-module coverage, security access, programming, bidirectional controls, or service procedures until those capabilities are implemented and verified on hardware.

## Active architecture

- `darbot_tuner/__init__.py`: adapter discovery, the single OBD connection owner, safe queries, and vehicle details.
- `darbot_tuner/telemetry.py`: canonical telemetry schema and normalization.
- `darbot_tuner/web.py`: Flask API and local dashboard service.
- `darbot_tuner/fobd/`: native Ford-oriented capability and read-only diagnostic surfaces.
- `darbot_tuner/tools/canbus.py`: read-only CAN interface discovery and monitoring.
- `darbot_tuner/web_app/`: dashboard bound to canonical sensor paths.
- `DarbotTuner.WinUI/`: .NET 10 WinUI 3 host for the local service.
- `docs/fobd/FEATURE_PARITY.md`: verified scope and roadmap.

Retired third-party wrapper launchers, installer scripts, fake status responses, test stubs, and scripted vehicle behavior are not part of the runtime. Do not reintroduce subprocess wrappers or a second owner of the OBD serial port.

## Safety and connection rules

- Keep vehicle access read-only by default.
- Never report `connected` from configuration, a Python object, or a successful HTTP request alone. Derive it from the live adapter, port, and protocol state.
- Preserve real zero values; represent unsupported or unavailable samples as null and render them as an em dash.
- Prefer OBDLink during automatic selection, but discover other paired serial Bluetooth adapters without hardcoded COM ports.
- Use the existing `DarbotTuner` connection for OBD-II and `fobd` queries. Do not open a competing serial connection.
- Block clear-DTC, output-control, configuration, security, firmware, CAN injection, and other vehicle-changing operations unless a future explicitly authorized safety design enables them.
- Bound connection, close, snapshot, and individual PID queries so a failed adapter cannot hang the service.
- Return explicit unavailable, unsupported, or error states. Never create placeholder telemetry or success responses.

## Development standards

- Support Python 3.10 or newer and follow PEP 8.
- Use structured logging and actionable error messages.
- Keep API responses consistent with the canonical telemetry schema.
- Bind dashboard values with `data-sensor-path` rather than hardcoded examples.
- Keep the WinUI host self-contained, unpackaged, and pinned to the supported Windows App SDK declared in its project file.
- Update version declarations together in `setup.py`, MCP manifests, the WinUI project, and its manifest.

## Validation

There is intentionally no scripted vehicle test suite. Validate proportionately with:

1. `python -m compileall -q darbot_tuner`
2. `node --check darbot_tuner/web_app/static/script.js`
3. `node --check darbot_tuner/web_app/static/telemetry-bindings.js`
4. A clean self-contained WinUI publish.
5. Real local service health, adapter discovery, connection information, vehicle details, and changing telemetry when hardware is available.

Keep tests and fixtures out of runtime distributions. Hardware validation must remain read-only and must accurately report unsupported PIDs and missing CAN interfaces.
