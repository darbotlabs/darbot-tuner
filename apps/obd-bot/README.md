# OBD Bot native host

Darbot Tuner's Rust service and Tauri 2 desktop share one `ObdBot` engine and one
loopback HTTP origin. The dashboard assets in `darbot_tuner\web_app` are embedded
at build time, including in debug builds. Running the executable does not require
Python, a source checkout, a vendor application, ADB, or FreeDiag.

## Install from a complete MSIX

From the repository root in PowerShell 7:

```powershell
.\scripts\build-install-tauri.ps1 -TrustSigningCertificate
```

The native packaging manifest/assets live in `apps/obd-bot/msix`. The workflow
builds an optimized desktop executable, signs an x64 MSIX using the existing Darbot
signer, installs `DarbotTuner.OBDBot`, and launches its registered Start menu ID.
It then checks that the healthy Rust/Tauri process runs from WindowsApps. Package
revisions advance on subsequent runs; prior packages and user data are retained.
No .NET or Python runtime is included. See [installation prerequisites and signing
scope](../../INSTALL.md#install-the-windows-desktop-app-msix).

## Unpackaged development

From the repository root in PowerShell:

```powershell
$env:PATH = (Join-Path $env:USERPROFILE '.cargo\bin') + ';' + $env:PATH
cargo build -p obd-bot --release
.\target\release\obd-bot.exe --port 8766
```

Independent browser/SDK review uses the identical backend:

```powershell
.\target\release\obd-bot.exe --headless --port 0 --data-dir .\obd-bot-data
```

The JSON readiness line is emitted only after the actual bound server answers its
health request. It includes the assigned URL, process ID, version, runtime, and
desktop/headless mode. The service binds only `127.0.0.1`; there is no remote-host
option. The normal desktop requires the Windows WebView2 runtime.

A GUI-free build is available with
`cargo build -p obd-bot --release --no-default-features`. That executable always
serves headlessly and does not compile Tauri/WebView dependencies. Desktop is the
default Cargo feature. Do not have a legacy process and the native process
connect to the same adapter; launching this host never automatically connects.
Use distinct `--data-dir` directories for simultaneous native instances; the core
owns an exclusive recording-store lease as well as its adapter connection.
For desktop instances, an explicit `--data-dir` also isolates the WebView profile
in its `webview` subdirectory. This prevents separate builds from competing for
one browser profile. Launching without that option retains Tauri's existing
default profile. No profile or recording data is deleted during startup.

## Mode-adaptive dashboard

Dashboard and Live Data use the same embedded catalog and renderer: seven 2020
Explorer ST mode views, six 2017 Raptor mode views, FOBD live tiles, and the Holley
display references. Each tile flips to its schema, source binding, observation
quality, timestamp, units and vehicle/mode context. Native flipcards distinguish
schema 2.0 observation paths from the schema 1.0 presentation projection.

These are manually selected Darbot layouts, not a vehicle-mode control or a claim
of enhanced Ford telemetry support. Unbound enhanced channels stay unavailable.
Rebuild OBD Bot after changing the shared assets, including for debug verification;
an already running executable does not reload them from the source checkout.
Original isometric SUV/pickup illustrations and mode-specific environments are
also embedded. Background and Animation controls offer illustrated, grid or plain
views and a motion-off choice. System reduced motion is honored. The illustration
is decorative and never supplies vehicle-state observations or inferred motion.
See [display scope and verification](../../docs/dashboard/DISPLAY_PARITY.md).

## HTTP surface

`GET /health` identifies the healthy native service independently of vehicle
connectivity. `/api/v1` implements adapter discovery, connection GET/POST/DELETE,
signal definitions, cached snapshots, capabilities, bounded diagnostics, recording
list/start/stop/status/load, and ID-confined CSV export. Collection endpoints
return bare arrays; other native responses are direct core DTOs. Errors preserve
`code` and `message`, adding `error` and `status` compatibility aliases.
Missing recording resources return HTTP 404 while preserving the core's
`unavailable` error code. Partial diagnostic reports remain HTTP 200 with their
per-operation errors intact; unavailable DTC modes are never successful empty
scans.

| Method | Native route | Operation |
| --- | --- | --- |
| GET | `/health` | Service identity and separate vehicle state |
| GET | `/api/v1/adapters` | Actual serial adapter enumeration |
| GET, POST, DELETE | `/api/v1/connection` | Status, connect, disconnect |
| GET | `/api/v1/signals` | Core signal definitions |
| GET | `/api/v1/snapshot` | Cached semantic observations |
| GET | `/api/v1/capabilities` | Core implementation and availability |
| GET | `/api/v1/acquisition` | Measured query/sample timing, distinct from requested cadence |
| GET | `/api/v1/fobd/catalog` | Source-attributed Ford candidate definitions; not discovered modules |
| POST | `/api/v1/fobd/query` | Explicit catalog-scoped service-22 read on an already connected supported CAN route |
| POST | `/api/v1/can/trace/import` | Offline compact CAN log inspection; UTF-8 `text/plain` body, no adapter access |
| GET | `/api/v1/diagnostics` | Bounded read-only diagnostic report |
| GET, POST | `/api/v1/recordings` | List or start a recording |
| POST | `/api/v1/recordings/stop` | Stop the active recorder |
| GET | `/api/v1/recordings/status` | Cached recorder status |
| GET | `/api/v1/recordings/{id}` | ID-confined offline session |
| GET | `/api/v1/recordings/{id}/export.csv` | ID-confined offline CSV |

The schema-1 boundary supports the existing dashboard's connection, scan,
telemetry, sensor, logging, command, vehicle details, diagnostic, summary, tools
capability and `fobd` routes. Signal aliases come exclusively from the core's
`SignalDefinition.legacy_command`. Legacy VIN/readiness/DTC command aliases
project the typed diagnostic report rather than implementing a second decoder.
Both legacy telemetry profiles read the same native acquisition cache; neither
HTTP polling nor `fobd` projection starts another hardware polling loop.

Compatibility operations include `/api/status`, `/api/devices`, `/api/scan`,
`/api/connect`, `/api/disconnect`, `/api/command`, `/api/read_data`,
`/api/live-data`, `/api/sensors`, `/api/vehicle-details`,
`/api/telemetry/snapshot`, `/api/telemetry/log/{start,stop,status}`,
`/api/analysis/summary`, `/api/tools/vehicle_info`, `/api/tools/capabilities`,
`/api/fobd/{capabilities,topology,modules,snapshot}`, and
`/api/fobd/modules/obd2_powertrain/dtcs`.

Unavailable and stale samples have null dashboard values; retained stale values,
quality, provenance and original observation timestamps remain explicit.
Recording paths exposed to clients are API resource URLs, not local file paths.
Recorded sessions remain native schema 2; loading/exporting them performs no
vehicle I/O.

`fobd` exposes only a logical generic emissions-powertrain projection, **not**
enhanced Ford module discovery. Raw CAN, Holley, external process launchers,
MCP-server integration and comprehensive vendor scans are explicitly unavailable.
DTC clearing, CAN injection and vehicle-changing/raw vendor messages are blocked,
even with confirmation. CAN catalog entries are references only; the separate
offline log viewer on the reference page is an implemented native parsing workflow.

### Offline CAN log inspection

Open **CAN Bus -> Open offline CAN log viewer and reference**, choose a saved
log, and select **Inspect log**. `POST /api/v1/can/trace/import` accepts the log
contents as UTF-8 `text/plain`, not a filename. The Rust parser has no filesystem,
adapter, socket or engine access. Limits are 64 KiB and 1,024 physical lines;
oversized inputs are rejected wholesale. Other malformed lines produce explicit
line-numbered errors alongside accepted records.

Supported scope: timestamped can-utils compact classical CAN, 11/29-bit IDs,
remote requests, CAN FD and optional recorded R/T direction. The original line,
exact decimal timestamp, interface, ID width, flags and payload are preserved.
The epoch/clock basis and vehicle identity are unknown, not inferred. FD payload
byte count is not a claimed physical DLC. Error frames, CAN XL, raw-DLC suffixes,
dotted payloads, non-microsecond timestamps and other log formats remain explicit
unsupported input. There is no live capture, transmission, DBC decoding or
persistent trace store in this increment. Filter/pagination and the complete
JSON report operate only on the supplied import; leaving the page clears it.

Grammar reference: [linux-can/can-utils](https://github.com/linux-can/can-utils/blob/master/lib.h).
The parser is original Rust code; it does not launch or embed can-utils.

Unsafe HTTP methods validate the exact loopback Host/port and same request
Origin when present, including DELETE. Browser cross-site state requests are
rejected. There is no CORS grant, filesystem endpoint, shell plugin, or privileged
Tauri IPC capability. Requests are limited to 64 KiB and 60 seconds. Blocking
hardware/storage operations are concurrency-limited and run outside the HTTP
executor; cached core reads are also offloaded. Do not automatically retry
timed-out hardware requests.

## Validation

```powershell
cargo fmt -p obd-bot -- --check
cargo test -p obd-bot --no-default-features
cargo check -p obd-bot
cargo build -p obd-bot --release
```

These are compilation and non-hardware boundary checks, not hardware acceptance
or evidence of enhanced diagnostic parity. Desktop launches, side-by-side browser
review and read-only adapter validation require separate integration evidence.
