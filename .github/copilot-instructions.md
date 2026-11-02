# Darbot Tuner contributor instructions

## Product scope

Darbot Tuner targets a native Rust diagnostic runtime named OBD Bot and a Tauri
application. Implement native functionality rather than expanding Python as the
destination architecture. The existing Python/WinUI implementation is a migration
baseline; preserve its working source and behavior until replacements have
evidence-backed coverage. OBDLink is preferred, while other paired serial
Bluetooth ELM327-compatible adapters may be selected.

The native Ford-specific namespace is `fobd`. It currently exposes honest capability, topology, snapshot, and DTC surfaces on top of the shared OBD connection. Do not claim FORScan feature parity, Ford enhanced-module coverage, security access, programming, bidirectional controls, or service procedures until those capabilities are implemented and verified on hardware.

## Target architecture

- `crates/obd-bot-core/`: native semantic objects, serial ownership, scheduling,
  read-only OBD decoding, diagnostics, and recording.
- `apps/obd-bot/src-tauri/`: Tauri desktop host and native Rust HTTP API.
- `darbot_tuner/web_app/`: shared presentation assets during migration; their
  location does not create a Python runtime dependency.
- `docs/obd-bot/SPECIFICATION.md`: canonical native object, naming, API, and
  capability contract.
- `docs/obd-bot/BURN_DOWN.md`: per-application implementation and evidence ledger.

Use `obd-bot-*` for Rust package names, `snake_case` for Rust modules and serialized
fields, and stable semantic signal IDs independent of labels or legacy PID names.
Keep schema-1 compatibility in explicit adapters to the native schema-2 model.

## Preserved migration baseline

- `darbot_tuner/__init__.py`: adapter discovery, the single OBD connection owner, safe queries, and vehicle details.
- `darbot_tuner/telemetry.py`: canonical telemetry schema and normalization.
- `darbot_tuner/web.py`: Flask API and local dashboard service.
- `darbot_tuner/fobd/`: native Ford-oriented capability and read-only diagnostic surfaces.
- `darbot_tuner/tools/canbus.py`: read-only CAN interface discovery and monitoring.
- `darbot_tuner/web_app/`: dashboard bound to canonical sensor paths.
- `DarbotTuner.WinUI/`: .NET 10 WinUI 3 host for the local service.
- `docs/fobd/FEATURE_PARITY.md`: verified scope and roadmap.

Existing external launcher WIP remains a legacy integration, not a native
capability. The Rust runtime must not invoke Python or third-party diagnostic
applications. Do not remove baseline functionality merely to make parity claims
easier. Never fabricate telemetry or claim an empty interface is implemented.

## Safety and connection rules

- Keep vehicle access read-only by default.
- Never report vehicle connectivity from configuration, an object, an open socket, or a successful HTTP request alone. Require actual adapter/protocol/vehicle evidence.
- Preserve real zero values; represent unsupported or unavailable samples as null and render them as an em dash.
- Prefer OBDLink during automatic selection, but discover other paired serial Bluetooth adapters without hardcoded COM ports.
- Use one native owner for OBD-II and `fobd` requests. The legacy `DarbotTuner` owner must release its interface before native ownership; never open competing connections.
- Block clear-DTC, output-control, configuration, security, firmware, CAN injection, and other vehicle-changing operations unless a future explicitly authorized safety design enables them.
- Bound connection, close, snapshot, and individual PID queries so a failed adapter cannot hang the service.
- Return explicit unavailable, unsupported, or error states. Never create placeholder telemetry or success responses.

## Development standards

- Use the pinned Rust toolchain, rustfmt, and warning-free Clippy checks for native work. Preserve Python 3.10+ / PEP 8 compatibility in legacy files.
- Use structured logging and actionable error messages.
- Keep native API responses consistent with the canonical semantic model and versioned compatibility projections.
- Bind dashboard values with `data-sensor-path` rather than hardcoded examples.
- Keep the WinUI host self-contained, unpackaged, and pinned to the supported Windows App SDK declared in its project file.
- Update version declarations together in Cargo/npm/Tauri metadata, `setup.py`, MCP manifests, the WinUI project, and its manifest.
- Use ClippyFlow and OCR-A typography, with fallbacks, for shared presentation. No decorative colored vertical accent rails or emojis.

## Validation

Do not add a scripted vehicle fixture suite to the runtime. Native validation includes:

1. `cargo fmt --all -- --check`
2. `cargo clippy --workspace --all-targets -- -D warnings`
3. `cargo test --package obd-bot-core` for pure parser/model checks, not vehicle support claims.
4. A native build and launched Tauri/browser comparison with retained snapshots.
5. Read-only hardware evidence for each claimed adapter, vehicle, module, and protocol.

Preserve proportionate migration-baseline checks:

1. `python -m compileall -q darbot_tuner`
2. `node --check darbot_tuner/web_app/static/script.js`
3. `node --check darbot_tuner/web_app/static/telemetry-bindings.js`
4. A clean self-contained WinUI publish.
5. Real local service health, adapter discovery, connection information, vehicle details, and changing telemetry when hardware is available.

Keep tests and fixtures out of runtime distributions. Hardware validation must remain read-only and must accurately report unsupported PIDs and missing CAN interfaces.
