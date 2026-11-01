# Darbot Tuner 0.4.0

Darbot Tuner is a local, read-only OBD-II telemetry service and Windows dashboard. It owns one `python-obd` connection and shares that connection with the dashboard, telemetry logger, and native `fobd` Ford diagnostics foundation.

## Implemented now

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

## Safety and scope

Darbot Tuner 0.4.0 is read-only by default and in the shipped web/API surface:

- CAN injection is disabled.
- DTC clearing is blocked.
- Arbitrary vehicle writes, actuator controls, module configuration, PATS/security access, and firmware flashing are not exposed.
- External AndrOBD, FreeDiag, CarHackingTools, and Holley wrapper launchers have been removed.
- Generic OBD-II support does not imply Ford enhanced multi-module, HS-CAN/MS-CAN, J2534, or EEC-IV support.

See [docs/fobd/FEATURE_PARITY.md](docs/fobd/FEATURE_PARITY.md) for the evidence-based Ford feature matrix and roadmap.

## Requirements

- Python 3.10 or newer.
- A paired Bluetooth OBD-II adapter that exposes a serial port (for example, `COM3` on Windows or `/dev/rfcomm0` on Linux).
- For the Windows host: .NET 10 SDK to build; the published app is self-contained.

## Install and run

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

## Build the Windows host

```powershell
dotnet publish DarbotTuner.WinUI\DarbotTuner.WinUI.csproj -c Release -r win-x64 -p:Platform=x64
```

The self-contained executable is written below:

```text
DarbotTuner.WinUI\bin\x64\Release\net10.0-windows10.0.19041.0\win-x64\publish\DarbotTuner.WinUI.exe
```

The host verifies that `/health` identifies itself as Darbot Tuner before it shows the embedded dashboard. Its green service indicator means the local service is healthy; vehicle connection state remains sourced from the dashboard/API.

## Local HTTP API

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

## Docker

```powershell
docker build -t darbot-tuner:0.4.0 .
docker run --rm -p 5000:5000 darbot-tuner:0.4.0
```

The container binds to `0.0.0.0:5000`. Real adapter access additionally requires an operating-system-supported serial-device mapping; Docker does not create Bluetooth pairing or a COM/rfcomm device for you.

## Privacy

Vehicle logs and `vehicle_data_*.json` captures are ignored by Git and excluded from Docker build contexts. Treat VINs and telemetry captures as sensitive vehicle data.

## License

MIT. Third-party reference repositories retain their own licenses and are not executed by the native runtime.
