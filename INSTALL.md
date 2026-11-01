# Installing Darbot Tuner 0.4.0

Darbot Tuner uses the normal Python package workflow. The old external-tool installer and PowerShell clone script were removed because they were unpinned, failure-blind, and not part of the native runtime.

## Python service

Python 3.10+ is required.

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install --upgrade pip
.venv\Scripts\python -m pip install -e .
```

Optional read-only CAN-provider support:

```powershell
.venv\Scripts\python -m pip install -e ".[full]"
```

Optional nearby Bluetooth MAC discovery is separate from paired serial-port discovery:

```powershell
.venv\Scripts\python -m pip install -e ".[nearby-bluetooth]"
```

Darbot can connect to paired serial readers without the nearby-Bluetooth extra.

## Discover and connect

```powershell
.venv\Scripts\python -m darbot_tuner --scan
.venv\Scripts\python -m darbot_tuner --connect --device COM3 --snapshot live
```

Replace `COM3` with a device returned by `--scan`. OBDLink is preferred automatically, but other serial ELM327/STN-compatible readers are selectable.

## Web service

```powershell
.venv\Scripts\python -m darbot_tuner --web --host 127.0.0.1 --port 5000
```

Open <http://127.0.0.1:5000>.

## WinUI host

Install the .NET 10 SDK, then publish:

```powershell
dotnet publish DarbotTuner.WinUI\DarbotTuner.WinUI.csproj -c Release -r win-x64 -p:Platform=x64
```

Run the self-contained executable from the `publish` directory. The host locates the repository backend, validates the Darbot health response, and embeds the local dashboard.

## Docker

```powershell
docker compose up --build
```

The service is reachable on port 5000. Hardware access requires explicit serial-device mapping supported by the host/container platform.

## Troubleshooting

- No devices: pair the adapter in the operating system and confirm that a serial port was created.
- Connected adapter but no vehicle: check ignition state and the OBD-II connector; Darbot will not fake a vehicle-connected status.
- Unsupported PID: the UI shows `—` and the API reports `unsupported`; it does not substitute zero.
- Stalled read: Darbot aborts the serial read, clears connection state, and names the timed-out PID.
- Enhanced Ford modules unavailable: this is expected in the current generic-powertrain-only `fobd` foundation. See `docs/fobd/FEATURE_PARITY.md`.
