# Python Flask service — preserved migration baseline

This is the complete Python Flask service that predates the native Rust/Tauri
implementation. It is preserved here as a reference baseline, not as a parallel
runtime or fallback service.

**Do not execute this service alongside the native Tauri app.** They share no
process; the native app owns the serial adapter exclusively.

## What is here

| Path | Purpose |
| --- | --- |
| `darbot_tuner/__init__.py` | Adapter discovery, OBD connection owner, safe queries, vehicle details |
| `darbot_tuner/telemetry.py` | Canonical telemetry schema and normalization |
| `darbot_tuner/web.py` | Flask API and local dashboard service |
| `darbot_tuner/fobd/` | Ford-oriented capability and read-only diagnostic surfaces |
| `darbot_tuner/tools/` | CAN bus manager, external tool launchers |
| `darbot_tuner.py` | CLI entry point |
| `Dockerfile` / `docker-compose.yml` | Containerised service (legacy) |
| `setup.py` / `MANIFEST.in` | Python packaging |
| `requirements.txt` | Python dependencies |
| `tests/` | Python contract tests |

## Native replacements

| Python module | Native owner | BURN_DOWN row(s) |
| --- | --- | --- |
| `__init__.py` (adapter discovery) | `crates/obd-bot-core/src/discovery.rs` | CORE-003 |
| `__init__.py` (OBD connection) | `crates/obd-bot-core/src/engine.rs` | CORE-002, CORE-004 |
| `telemetry.py` | `crates/vehicle-model/src/lib.rs` | CORE-001, CORE-006; partial semantic parity |
| `web.py` (Flask API) | `apps/obd-bot/src-tauri/src/api.rs` | WEB-001, SDK-003 |
| `fobd/` (Ford capabilities) | `crates/fobd/src/lib.rs` | FOBD-001, FOBD-003, FOBD-007; selected reads only |
| `tools/canbus.py` | `crates/obd-bot-core/src/can_trace.rs` | CAN-005 offline import only; no live capture replacement |
| Dashboard at `web_app/` | Stays in `darbot_tuner/web_app/` — embedded by Tauri assets | WIN-002 |

## Execution status

This relocated baseline is not a verified installable package. Its original
asset-relative paths do not point to the active shared web assets. Do not use it
as a fallback backend or claim that moving it proved native feature parity.

## Remaining software and hardware gaps

The following are not yet fully implemented natively and remain open in
`docs/obd-bot/BURN_DOWN.md`:

- FOBD-002 Ford topology discovery
- FOBD-004 per-module Ford DTC reads
- FOBD-005 multi-module/bus scheduler
- FOBD-006 HS/MS CAN switching
- CAN-002 live SocketCAN/USB raw receive
- CAN-003 live CAN monitor
- SDK-005 MCP server implementation

Native external process launchers, Holley BLE, J2534, DBC/J1939 decoding and
vehicle-changing workflows also require software implementation. Hardware access
alone does not close these gaps. Their preserved source has not been deleted.
