# Installing Darbot Tuner 0.4.0

Darbot Tuner's target application is **OBD Bot**, implemented in Rust and Tauri.
The Python/WinUI instructions below preserve the migration baseline; installing
Python does not install the native application.

## Native Rust / Tauri application

### Install the Windows desktop app (MSIX)

From PowerShell 7 at the repository root:

```powershell
.\scripts\build-install-tauri.ps1 -TrustSigningCertificate
```

This builds the optimized Rust/Tauri desktop executable, creates and signs a full
x64 MSIX, installs it for the current Windows account, and launches the registered
**Darbot Tuner** Start menu entry. It verifies the installed executable path and
native service process ID. It does not launch a development executable or install
the legacy WinUI/Python host. Release desktop builds do not open a console window.

Build prerequisites are the pinned Rust toolchain, C++ Build Tools, Windows SDK
MakeAppx/SignTool, PowerShell 7, and a valid `CN=DarbotTuner` code-signing certificate
with its private key in `CurrentUser\My`. WebView2 must be installed on the target.
The script uses locked, offline dependencies; restore them first with Cargo if
building on a new machine. Signing identity is never silently generated.

`-TrustSigningCertificate` requests Windows elevation only if the existing signer
is not trusted in `LocalMachine\TrustedPeople`. It does not add a root CA, bypass
package signatures, or disable security settings. This local signing workflow is
not a Microsoft Store or publicly trusted publisher release.

Packages, their public signing certificate, and an installation receipt are saved
under `artifacts\tauri-msix\<version>-<build-id>`. Previous artifacts and user data
are retained. Subsequent runs increment the installed package revision by default;
`-PackageVersion` may specify a four-part version explicitly. `-SkipInstall` only
builds/signs, while `-SkipLaunch` installs without activation.

Package identity: `DarbotTuner.OBDBot`; Start menu name: **Darbot Tuner**.
The installed app runs from WindowsApps and uses its AppData storage, not the repo.
Windows Settings > Apps provides normal uninstall. Launching does not connect to
a vehicle automatically.

### Run an unpackaged build for development

On Windows, install Rust through Rustup, Microsoft C++ Build Tools with the desktop
C++ workload, and the Microsoft Edge WebView2 runtime. The repository pins its Rust
toolchain in `rust-toolchain.toml`. Rustup installs the requested formatter and
Clippy components when the workspace is used.

```powershell
cargo build --locked --release --package obd-bot
.\target\release\obd-bot.exe --port 5012
```

The native executable embeds the shared dashboard and runs its Rust service.
It does not start Python or require installed AndrOBD/FreeDiag applications.
Native support and remaining parity work are recorded in
`docs\obd-bot\BURN_DOWN.md`; a build alone does not establish vehicle support.

For browser/API access without a desktop window:

```powershell
cargo run --locked --package obd-bot --no-default-features -- --headless --port 5012
```

The service binds loopback. Use a separate port from a running legacy service and
release the legacy adapter connection before connecting OBD Bot. Do not run both
owners on the same serial interface.

Node.js 24 and `npm ci --ignore-scripts --no-audit --no-fund` provide shared UI
linting and the pinned Tauri CLI. `npm run native:dev` runs Tauri development.
The explicit PowerShell MSIX workflow above is the Windows installation path;
running a Cargo/Tauri build alone does not register an installed application.

The devcontainer configures Rust and Node for the native headless service. It does
not provide a Windows desktop, Android runtime, Bluetooth pairing, or hardware
passthrough. Use the `--no-default-features -- --headless` command there; desktop
and vehicle coverage remain separate from container configuration.

## Legacy Python service

Python 3.10+ is required.

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install --upgrade pip
.venv\Scripts\python -m pip install -e .
```

Optional CAN-provider support (monitoring and explicitly confirmed manual transmission):

```powershell
.venv\Scripts\python -m pip install -e ".[full]"
```

Optional nearby Bluetooth MAC discovery is separate from paired serial-port discovery:

```powershell
.venv\Scripts\python -m pip install -e ".[nearby-bluetooth]"
```

Darbot can connect to paired serial readers without the nearby-Bluetooth extra.

## Legacy external integrations

The legacy launcher modules and dashboard controls are preserved. Run `python -m darbot_tuner --tools` to inspect real availability without launching software. See README's External tool setup for Android ADB, FreeDiag, CarHackingTools script and Holley application paths. They are not Rust implementations. An unavailable dependency is not replaced with a placeholder executable or a fabricated successful launch.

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

## Legacy WinUI host

Install the .NET 10 SDK, then publish:

```powershell
dotnet publish DarbotTuner.WinUI\DarbotTuner.WinUI.csproj -c Release -r win-x64 -p:Platform=x64
```

Run the self-contained executable from the `publish` directory. The host locates the repository backend, validates the Darbot health response, and embeds the local dashboard.

## Legacy Python Docker image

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
