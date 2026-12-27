# Darbot Tuner

Native Rust vehicle diagnostics, a Tauri desktop application, and one shared
semantic model for dashboards, recordings, and OBD Bot integrations.

**Windows package revision: 0.4.0.11.** Core/application version: 0.4.0.
[Release notes](docs/releases/0.4.0.11.md) · [Install](INSTALL.md) ·
[Native framework](apps/obd-bot/README.md) · [Implementation ledger](docs/obd-bot/BURN_DOWN.md)

![Darbot Tuner desktop dashboard](docs/screenshots/darbot-tuner.png)

## Implemented in this release

- Native paired-serial adapter discovery; OBDLink is preferred, not hardcoded.
- One acquisition owner for generic OBD-II and selected Ford service-22 reads.
- Timestamped per-responder observations with distinct live, stale, unavailable,
  unsupported, no-data, error, and recorded states. Missing readings are not zero.
- RPM/speed scheduling fixes, mph by default, adaptive layouts and native-schema
  flipcards. Selected layouts are not detected or commanded vehicle drive modes.
- Twelve sourced Ford candidate definitions with opt-in continuous acquisition,
  individual failed-channel suspension, and the same widget/recording pipeline.
- Generic diagnostics, freeze-frame/readiness handling, SQLite recording,
  responder-aware recording analysis, replay and CSV export.
- Offline compact CAN log analysis, cached status questions, and shareable
  definition-only schema cards; none opens another vehicle connection.

**This is not full FORScan, AndrOBD, or CarHackingTools parity.** Ford definitions
remain vehicle/calibration-unqualified. Converter slip, shaft speeds, shift
timing, full body status, detected drive mode, physical module discovery, MS-CAN,
J2534, live raw CAN, Holley BLE, native external launchers, full NLWeb/MCP and
vehicle-changing workflows remain incomplete. Catalog entries are not providers.

## Install and run

Use the signed MSIX and public certificate from the
[published release](https://github.com/darbotlabs/darbot-tuner/releases/tag/v0.4.0.9)
or build revision 0.4.0.11 locally below. Repository access is required. Read [signing and trust scope](INSTALL.md):
this is a locally signed package, not a Microsoft Store release.

Clean local build, install and Start-menu launch from PowerShell 7:

```powershell
.\scripts\build-install-tauri.ps1 -CleanBuild -RestartRunningApp
```

The script requires the pinned Rust toolchain, Windows C++/SDK tools, WebView2,
cached locked dependencies and an existing signing certificate. It refuses to
interrupt an active recording. Signing trust is never silently added.

Development/headless service:

```powershell
cargo build --locked --release --package obd-bot
.\target\release\obd-bot.exe --headless --port 8766
```

Open `http://127.0.0.1:8766`. Select the actual discovered adapter; launch alone
does not establish a vehicle connection. Do not open a competing adapter owner.

## Persistent datalogs

Native recordings are stored in `%USERPROFILE%\Documents\DarbotTuner\Datalogs\obd-bot.sqlite3`.
The first launch copies an existing native database from the previous LocalAppData
location without deleting it or overwriting an existing Documents database.
The checkout-relative `vehicle_logs` and `vehicle_data_*.json` are private legacy
evidence, not native SQLite sessions; keep them separately when cleaning a checkout.
Use `--data-dir` to explicitly select a different native directory.

## Native framework

| Owner | Responsibility |
| --- | --- |
| `crates/vehicle-model` | Canonical schema, states, provenance and definition cards |
| `crates/fobd` | Attributed Ford definitions and pure response decoding |
| `crates/obd-bot-core` | Exclusive acquisition, diagnostics, recording and analysis |
| `apps/obd-bot/src-tauri` | Tauri lifecycle and loopback `/api/v1` host |
| `darbot_tuner/web_app` | Embedded presentation; no Python process or schema-1 projection |

The [workspace map](docs/obd-bot/WORKSPACE.md) and
[specification](docs/obd-bot/SPECIFICATION.md) define ownership and schema paths.
Root [mcp.json](mcp.json) describes native HTTP capabilities; it is **not an MCP
server**. Cached status questions select actual facts, not LLM diagnoses.

Python and its external integrations remain in
[purgatory/python-service](purgatory/python-service/README.md), an inert migration
baseline, not an installable fallback. The preserved WinUI host embeds native
OBD Bot. Moving source does not establish native feature parity.

## Validate and contribute

```powershell
cargo fmt --all -- --check
cargo clippy --locked --offline --workspace --all-targets -- -D warnings
cargo test --locked --offline --workspace --lib
npm ci --ignore-scripts --no-audit --no-fund
npm run lint:js
pwsh -NoProfile -File scripts/validate-production.ps1
```

0.4.0.9 acceptance recorded 80 passing Rust tests, one ignored hardware check,
nine passing Pester contracts, clean static checks, signed MSIX installation and
native endpoint verification. Hardware qualification is separate; enhanced Ford
acquisition and improved live cadence still require vehicle acceptance.

Read [AGENTS.md](AGENTS.md) before editing. Preserve recordings, reference code,
licenses and user catalogs. Never fabricate telemetry or silently retire features.

## Privacy and licensing

Recordings, private device identifiers, signing private keys and build directories
are not release source or Pages content. The prepared documentation site is
isolated in `docs/site`, never the application dashboard or vehicle data.
Publication is disabled by user choice; no Pages deployment is configured.
Source and installers remain subject to repository access.

Original code is MIT. Adapted Ford definitions/captures retain CC BY-SA 4.0;
see [FOBD attribution](docs/fobd/OBDB_ATTRIBUTION.md). Preserved third-party projects
retain their licenses and are not linked into the native runtime.
