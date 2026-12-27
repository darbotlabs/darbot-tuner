# OBD Bot native host

Darbot Tuner's Rust service and Tauri desktop share one `ObdBot` engine and one
loopback HTTP origin. Presentation assets in `darbot_tuner/web_app` are embedded
at build time. Python, ADB, FreeDiag and vendor apps are not runtime dependencies.

Windows package **0.4.0.10** uses core/application version **0.4.0**.
See [release notes](../../docs/releases/0.4.0.10.md), [installation and signing
scope](../../INSTALL.md) and the [implementation ledger](../../docs/obd-bot/BURN_DOWN.md).

## Build and run

From the repository root in PowerShell 7:

```powershell
.\scripts\build-install-tauri.ps1 -CleanBuild -RestartRunningApp
```

This builds, signs, installs and launches the registered Start-menu app, then
checks its native identity and WindowsApps executable path. An active recording
prevents upgrade. Signing trust is a separate explicit choice; see INSTALL.md.

Unpackaged desktop:

```powershell
cargo build --locked --release --package obd-bot
.\target\release\obd-bot.exe --port 8766
```

The same backend without a window:

```powershell
.\target\release\obd-bot.exe --headless --port 0 --data-dir .\obd-bot-data
```

A GUI-free build uses `--no-default-features`. The service binds only
`127.0.0.1`. Its readiness line includes the actual bound URL, process ID,
version and mode after health succeeds. Service health is not vehicle health.
Launching never automatically connects.

Separate instances require distinct `--data-dir` directories; storage and
adapter ownership are exclusive. An explicit data directory also isolates the
desktop WebView profile. Startup does not delete profiles or recordings.
Rebuild after changing embedded assets, including in debug mode.

The default recording directory is `%USERPROFILE%\Documents\DarbotTuner\Datalogs`.
An existing native database is copied from the previous LocalAppData location
only when the Documents database does not yet exist. The previous store remains
available. Legacy checkout-relative `vehicle_logs` and `vehicle_data_*.json`
are separate private evidence and are not imported as native recordings.

## Native model and live tiles

`darbot-vehicle-model` owns schema `2.0`, typed generic/Ford requests, provenance
and cards. `fobd` owns pure Ford decoding; `obd-bot-core` owns transport and
acquisition. JavaScript renders these contracts, not a schema-1 projection.

Dashboard and Live Data share the adaptive catalog: seven Explorer ST and six
Raptor mode layouts, FOBD tiles and Holley display references. These are manually
selected layouts, not vehicle-mode detection, control or proof of vendor parity.
A card exposes the native observation pointer, request, quality, timestamp, units
and context. Missing values remain unavailable; real zero values are preserved.

Per-responder generic observations are retained in `module_observations`.
The scalar `observations` map is the dashboard selection, not the complete ECU
set. Recordings/export preserve responders. Stale retained values never become
fresh dashboard measurements.

Original illustrated backgrounds are decorative, honor reduced motion, and
never supply vehicle observations. See [display scope](../../docs/dashboard/DISPLAY_PARITY.md).

## Native HTTP surface

The table distinguishes cached/offline operations from actual read-only vehicle
I/O. All routes below are implemented; availability still depends on connection,
supported definition, vehicle response or an existing recording.

| Method | Route | Scope |
| --- | --- | --- |
| GET | `/health` | Native service identity; separate vehicle state |
| GET | `/api/v1/adapters` | OS serial enumeration, not a vehicle query |
| GET | `/api/v1/connection` | Cached connection status |
| POST, DELETE | `/api/v1/connection` | Connect/disconnect the exclusive owner |
| GET | `/api/v1/signals` | Native definitions |
| GET | `/api/v1/cards` | Definition-only signal cards |
| POST | `/api/v1/cards/compose` | Definition-only deck; no vehicle I/O |
| POST | `/api/v1/signals/query` | Explicit catalog-scoped vehicle read |
| GET | `/api/v1/snapshot` | Cached schema-2 snapshot |
| GET | `/api/v1/analysis/summary` | Cached factual summary |
| POST | `/api/v1/analysis/status` | Cached keyword-selected facts; no model/NLWeb |
| GET | `/api/v1/acquisition` | Actual timing versus requested cadence |
| GET | `/api/v1/fobd/catalog` | Attributed Ford candidates, not discovered modules |
| POST | `/api/v1/fobd/query` | Explicit catalog-scoped service-22 read |
| GET, POST | `/api/v1/fobd/acquisition` | Inspect/configure opt-in Ford polling |
| POST | `/api/v1/can/trace/import` | Offline compact CAN text import |
| POST | `/api/v1/can/trace/analyze` | Offline grouping/timing analysis |
| GET | `/api/v1/capabilities` | Implementation and availability |
| GET | `/api/v1/diagnostics` | Bounded read-only vehicle diagnostics |
| GET | `/api/v1/diagnostics/freeze-frame/{frame}` | Read-only vehicle mode-02 frame |
| GET, POST | `/api/v1/recordings` | List/start local recording of the cache |
| GET | `/api/v1/recordings/status` | Cached recording state |
| POST | `/api/v1/recordings/stop` | Stop local recorder |
| GET | `/api/v1/recordings/{id}` | Stored session; no vehicle I/O |
| GET | `/api/v1/recordings/{id}/export.csv` | Stored responder-aware CSV |
| GET | `/api/v1/recordings/{id}/analysis` | Stored sample/cadence analysis, not shift diagnosis |

Collections return bare arrays; other responses are direct DTOs. Errors preserve
`code` and `message`, with compatible `error`/`status` aliases. Partial
diagnostic reports keep per-operation errors. A failed DTC query is not an empty
successful scan. Missing recordings return 404; IDs are not filesystem paths.

Legacy `/api/status`, `/api/live-data`, schema-1 telemetry, Python topology and
command aliases are no longer served. Root `mcp.json` describes native HTTP,
not an MCP server. Consumers must migrate to the routes above.

## Ford acquisition and scope

Twelve sourced Ford candidate definitions are unqualified for the connected
vehicle/calibration. Opt-in selected channels share the generic acquisition
owner; one enhanced turn follows four generic turns. Failed channels suspend
individually, and disconnect clears selections. A request rejection remains
scoped to its ECU/route/request. Values flow through the same cards and log.

Full transmission/BCM coverage, converter slip, shaft speeds, shift timing,
physical module discovery, MS-CAN, J2534, Holley BLE, live raw CAN, native external
launchers, MCP/NLWeb and vehicle-changing workflows are not implemented.
Layout/catalog presence is not provider support.

## Offline CAN inspection

Open **CAN Bus > Open offline CAN log viewer and reference**. Import accepts
UTF-8 `text/plain` contents, never a filename, with 64 KiB / 1,024 physical-line
limits. Oversized input is rejected; malformed lines retain line-numbered errors.

Supported input is timestamped can-utils compact classical CAN, 11/29-bit IDs,
remote requests, CAN FD and optional recorded R/T direction. Exact timestamp,
interface, ID width, flags, payload and raw line are preserved. Analysis groups
by interface, ID width and ID; timestamp subtraction uses integer microseconds.

Clock basis and vehicle identity are not inferred. CAN FD byte length is not a
claimed physical DLC. CAN XL, error frames and other unsupported input remain
explicit. There is no live capture, transmission, DBC decoding or persistent trace
store. Imports stay separate from live snapshots.
[Grammar source](https://github.com/linux-can/can-utils/blob/master/lib.h).

## Boundaries and validation

State-changing HTTP methods validate exact loopback Host/port and request Origin
when present. There is no CORS grant, shell plugin, filesystem route or privileged
Tauri IPC capability. Requests are bounded to 64 KiB / 60 seconds; blocking
operations run outside the HTTP executor. Do not automatically retry timed-out
hardware requests.

Run the root README validation commands. Release 0.4.0.9 has installed-artifact
and offline API evidence; continuous Ford acquisition and improved live cadence
still require vehicle acceptance. No current vehicle connection is implied.
