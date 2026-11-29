# Install Darbot Tuner

Windows desktop package **0.4.0.9**, Rust/Tauri application version **0.4.0**.
The native app has no Python runtime or service dependency.

## Install the Windows desktop app (MSIX)

Download `DarbotTuner_0.4.0.9_x64.msix`, `DarbotTuner.cer`, and `SHA256SUMS.txt`
from the [release](https://github.com/darbotlabs/darbot-tuner/releases/tag/v0.4.0.9).
Repository access, Windows x64, and Microsoft Edge WebView2 are required.

Verify the file using `Get-FileHash -Algorithm SHA256` against the checksum file.
The signer is `CN=DarbotTuner`, certificate thumbprint
`7126A079746F3FE926591C108BD73A7406D39B17`. Only its public certificate is distributed.

This is a locally signed developer distribution, not a Microsoft Store or
publicly trusted publisher. If you choose to trust this publisher, use elevated
PowerShell to import its certificate into **TrustedPeople**:

```powershell
Import-Certificate -FilePath .\DarbotTuner.cer -CertStoreLocation Cert:\LocalMachine\TrustedPeople
```

Do not add a root certificate authority or disable signature checks. Then, as
the Windows user who will run the application:

```powershell
Add-AppxPackage -Path .\DarbotTuner_0.4.0.9_x64.msix
Start-Process explorer.exe 'shell:AppsFolder\DarbotTuner.OBDBot_rn9rw8fqstr78!App'
```

The Start menu entry is **Darbot Tuner**; package identity is `DarbotTuner.OBDBot`.
Launching does not connect automatically. Windows Settings > Apps provides
normal uninstall. Do not delete recordings as an upgrade step.

## Clean build, install and launch

From the repository root in PowerShell 7:

```powershell
.\scripts\build-install-tauri.ps1 -CleanBuild -RestartRunningApp
```

Prerequisites:

- The Rust toolchain pinned in `rust-toolchain.toml`, rustfmt and Clippy.
- Microsoft C++ Build Tools and Windows SDK MakeAppx/SignTool.
- WebView2, PowerShell 7, and an existing valid `CN=DarbotTuner` signing
  certificate with its private key in `CurrentUser\My`.
- Dependencies fetched for `Cargo.lock`; production builds offline without
  updating dependencies. Prepare a new machine with `cargo fetch --locked`
  when network access is authorized.

`-CleanBuild` uses a fresh target directory rather than compiled caches.
`-RestartRunningApp` permits an installed-app upgrade but refuses to interrupt
an active recording. `-TrustSigningCertificate` separately requests elevation
only if TrustedPeople trust is needed. No signing identity is generated.

`-PackageVersion` sets a four-part Windows version; otherwise the installed
revision increments. `-SkipInstall -SkipLaunch` packages without installation.
Outputs and receipts live under `artifacts/tauri-msix`; old artifacts and data
are retained. Signing, registration, Start-menu activation, native identity and
the WindowsApps executable path are verified.

## Development and headless mode

```powershell
cargo build --locked --release --package obd-bot
.\target\release\obd-bot.exe --port 8766
```

GUI-free build and service:

```powershell
cargo run --locked --package obd-bot --no-default-features -- --headless --port 8766
```

The server binds loopback only. `--port 0` reports an available bound URL.
Use distinct `--data-dir` directories for separate offline instances; never
open two owners on one adapter. Assets are embedded and require a rebuild.

Node.js 24 and `npm ci --ignore-scripts --no-audit --no-fund` provide UI tooling.
The devcontainer supports headless development, not Windows installation or
automatic Bluetooth passthrough.

## Connect, select Ford streams and log

1. Pair a supported serial Bluetooth adapter in the operating system. Darbot does
   not change pairings. OBDLink is preferred; compatible generic ELM/STN serial
   readers remain selectable.
2. With the vehicle safely parked and ignition on, select the discovered adapter
   and connect. Service health is not vehicle connectivity.
3. Supported generic PIDs acquire automatically. In the Ford tab, select sourced
   channels and apply the stream selection. Failed channels suspend separately;
   selections clear on disconnect.
4. Start logging with an explicit snapshot interval. The UI accepts 0.2 seconds
   and above, not a guarantee of fresh measurements at that rate. Connection loss
   stops recording while preserving saved samples.

Ford definitions remain vehicle/calibration-unqualified. A rejected request is
not proof that the vehicle lacks a sensor. Full transmission/BCM support,
shift-health assessment, detected drive mode and FORScan parity are not claimed.

## Preserved baselines

Python, Docker and external-launcher source is retained under
`purgatory/python-service`, not shipped as a fallback runtime. Root-level
`pip install -e .`, `python -m darbot_tuner` and Docker startup are no longer
installation instructions for this tree.

The preserved WinUI host embeds native OBD Bot. It requires the native release
executable before .NET publish; it is not the Tauri MSIX distribution.

## Troubleshooting

- No adapters: confirm OS pairing and an actual serial endpoint. Pairing alone
  does not prove a reachable wireless link.
- Port timeout/busy: check power/range and competing applications. Do not repeatedly
  reconnect, re-pair or reset modules automatically.
- Missing reading: inspect quality, timestamp, raw response and reason on the card.
  `request_rejected`, `unsupported`, `no_data` and `stale` are different states.
- Slow updates: inspect `/api/v1/acquisition`; requested rates, round-trips and
  measured sample cadence are separate.
- Missing advanced capability: consult [the ledger](docs/obd-bot/BURN_DOWN.md).
  A widget, catalog or successful build is not hardware qualification.
