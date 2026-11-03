# Darbot Tuner 0.4.0

Darbot Tuner targets **OBD Bot**, a native Rust diagnostic runtime and Tauri
application. The browser, desktop, and API consume the same semantic objects and
owned adapter connection. Python and WinUI remain preserved migration baselines,
not the destination architecture.

## Native OBD Bot

Start with the [workspace ownership map](docs/obd-bot/WORKSPACE.md) to distinguish
native runtime code, shared presentation, preserved integrations, reference
projects, user knowledge and generated output. No folder listing establishes parity.

The [native specification](docs/obd-bot/SPECIFICATION.md) defines the semantic
objects, naming rules, API, and full parity target. The
[per-application burn-down](docs/obd-bot/BURN_DOWN.md) distinguishes source
implementation, launched observations, and hardware coverage. Full parity is not
claimed from an application launcher, a display preset, or an empty interface.

The native workspace is `crates\obd-bot-core` and `apps\obd-bot\src-tauri`.
It does not execute Python, AndrOBD, FreeDiag, or diagnostic-script sidecars.
Shared web assets remain in `darbot_tuner\web_app` during migration.

```powershell
cargo build --locked --release --package obd-bot
.\target\release\obd-bot.exe --port 5012
```

For a native browser/API service without the desktop window:

```powershell
cargo run --locked --package obd-bot --no-default-features -- --headless --port 5012
```

See [INSTALL.md](INSTALL.md) for Rust, C++ build tools, and WebView2 prerequisites.
Do not connect the native and legacy services to the same serial adapter at the
same time. Native vehicle-changing operations remain blocked pending a separately
authorized safety design.

## Preserved Python / WinUI baseline

The legacy implementation owns one `python-obd` connection shared by its
dashboard, telemetry logger, and `fobd` diagnostic facade. Its existing manual
operations and external integrations are not native Rust parity.

### Existing baseline functionality

- Real Windows/Linux serial-port discovery for paired Bluetooth OBD-II readers.
- OBDLink adapters are preferred when present; Vgate, Veepeak, ELM327/STN, and other serial readers can be selected.
- Validated connection state with adapter port and negotiated protocol.
- Live SAE J1979 telemetry through one shared `python-obd` owner.
- Bounded PID queries: a stalled adapter read cannot block the dashboard indefinitely.
- Full telemetry profiles sample the bounded live PID set and include the complete supported-command inventory; they do not query every PID.
- Vehicle identity, calibration/CVN, fuel type, compliance, voltage, and generic DTC reads when supported.
- Namespaced telemetry schema for OBD-II, native `fobd`, CAN-provider status, and BCM-provider status.
- Self-contained x64 WinUI host with an embedded local dashboard.
- Read-only CAN interface discovery/monitoring when a real `python-can` backend is configured.
- Native `fobd` capability and topology APIs.

### Legacy safety and scope

Automatic sampling never clears DTCs or transmits arbitrary frames. Manual operations are available with explicit per-operation confirmation:

- Generic OBD-II DTC clearing: dashboard Diagnostics, `POST /api/dtc/clear` with `{"confirmed": true}`, or `--clear-dtc --confirm-write` on the CLI.
- Registered python-OBD commands: `POST /api/command`; non-read commands require `confirmed: true`. The CLI exposes `--command` and `--confirm-write`.
- CAN transmission: `POST /api/canbus/inject` with an explicit interface/backend, frame and `confirmed: true`. A completed send is not an ECU acknowledgement.
- AndrOBD, FreeDiag, CarHackingTools and Holley launchers are restored in the legacy Python package, API, CLI and External Tools dashboard. They report real executable/script availability and actual process outcomes.
- Holley RFCOMM connect/send/disconnect is restored separately from launching the Holley application. A Bluetooth socket is not proof of a Holley protocol handshake.
- Vehicle-changing HTTP operations are restricted to same-origin local requests. Confirmation is per request, not an irreversible feature ban.
- Actuator controls, module configuration, PATS/security access and firmware programming require actual provider implementations; these are reported unavailable, not permanently retired by policy.
- Generic OBD-II support does not imply Ford enhanced multi-module, HS-CAN/MS-CAN, J2534, or EEC-IV support.

### External tool setup

Inspect actual availability with `python -m darbot_tuner --tools` or the dashboard's External Tools panel. Missing tools are not replaced by placeholder binaries or success messages.

- AndrOBD: the real Android application is launched through `adb`; configure `ADB_PATH` and optional `ANDROID_SERIAL`. An explicitly supplied `ANDROBD_JAR_PATH` is accepted only if it is a runnable JAR, not a library or text placeholder.
- FreeDiag: build/install its `freediag` executable, or configure `FREEDIAG_PATH` / `SCANTOOL_PATH`.
- CarHackingTools: configure real `CARINFO_SCRIPT` and `OBDINFO_SCRIPT` files, plus optional `CARHACKING_PYTHON`. External scripts are not presumed read-only.
- Holley desktop application: configure `HOLLEY_APP_PATH` / `HOLLEY_SNIPER_PATH` if it cannot be discovered. Raw RFCOMM requires an installed Bluetooth backend and an explicit device address/channel.

The dashboard asks before handing the OBD adapter to an external tool: it stops logging and releases Darbot's connection only after availability checks. Reconnect Darbot manually afterward. A launched process is reported as started, not as a verified vehicle connection.

See [docs/fobd/FEATURE_PARITY.md](docs/fobd/FEATURE_PARITY.md) for the evidence-based Ford feature matrix and roadmap.

## Legacy requirements

- Python 3.10 or newer.
- A paired Bluetooth OBD-II adapter that exposes a serial port (for example, `COM3` on Windows or `/dev/rfcomm0` on Linux).
- For the Windows host: .NET 10 SDK to build; the published app is self-contained.

## Run the legacy Python service

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install --upgrade pip
.venv\Scripts\python -m pip install -e .
.venv\Scripts\python -m darbot_tuner --scan
.venv\Scripts\python -m darbot_tuner --web --host 127.0.0.1 --port 5000
```

Open <http://127.0.0.1:5000>. Select a discovered device or leave automatic selection enabled, then connect.

Useful read-only CLI probes:

```powershell
python -m darbot_tuner --scan
python -m darbot_tuner --connect --device COM3 --status
python -m darbot_tuner --connect --device COM3 --snapshot live
python -m darbot_tuner --connect --device COM3 --vehicle-details
```

## Build the legacy WinUI host

```powershell
dotnet publish DarbotTuner.WinUI\DarbotTuner.WinUI.csproj -c Release -r win-x64 -p:Platform=x64
```

The self-contained executable is written below:

```text
DarbotTuner.WinUI\bin\x64\Release\net10.0-windows10.0.19041.0\win-x64\publish\DarbotTuner.WinUI.exe
```

The host verifies that `/health` identifies itself as Darbot Tuner before it shows the embedded dashboard. Its green service indicator means the local service is healthy; vehicle connection state remains sourced from the dashboard/API.

## Legacy local HTTP API

Core read-only endpoints:

- `GET /health`
- `GET /api/status`
- `GET /api/devices`
- `POST /api/scan`
- `POST /api/connect`
- `POST /api/disconnect`
- `GET /api/vehicle-details`
- `GET /api/telemetry/snapshot?profile=live`
- `GET /api/fobd/capabilities`
- `GET /api/fobd/topology`
- `GET /api/fobd/modules`
- `GET /api/fobd/modules/<module>/dtcs`

`mcp.json` is an honest capability manifest for these local HTTP endpoints. This repository does not yet ship an MCP protocol server.

## Legacy Python Docker image

```powershell
docker build -t darbot-tuner:0.4.0 .
docker run --rm -p 5000:5000 darbot-tuner:0.4.0
```

This Dockerfile currently packages the legacy Python service, not the native
Rust/Tauri application. It binds to `0.0.0.0:5000`. Real adapter access additionally
requires an operating-system-supported serial-device mapping; Docker does not
create Bluetooth pairing or a COM/rfcomm device for you.

## Privacy

Vehicle logs and `vehicle_data_*.json` captures are ignored by Git and excluded from Docker build contexts. Treat VINs and telemetry captures as sensitive vehicle data.

## License

MIT. Third-party reference repositories retain their own licenses and are not executed by the native runtime.
