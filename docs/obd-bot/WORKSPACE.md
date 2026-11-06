# Workspace ownership and migration map

This map describes the existing paths; it does not move or retire them. The
current tree mixes native product code, preserved implementations, reference
collections, user knowledge and generated artifacts. Full feature parity is not
yet achieved. The single feature ledger is [BURN_DOWN.md](BURN_DOWN.md).

## Authoritative product paths

| Role | Path | Contract / consumer |
| --- | --- | --- |
| Canonical semantic contracts | `crates/vehicle-model/src` | Native observations, typed states/provenance, exact observation pointers and definition-only agent card decks; no transport/UI dependencies |
| Ford-specific definitions and decoding | `crates/fobd/src` | Native Ford DID catalog and pure decoders; shared model dependency, no adapter owner |
| Native acquisition and recording owner | `crates/obd-bot-core/src` | Exclusive connection, polling, generic OBD decoding, recording and capabilities; consumes model and FOBD packages |
| Native desktop and HTTP host | `apps/obd-bot/src-tauri` | Tauri lifecycle and `/api/v1`; calls the same core owner |
| Shared embedded presentation | `darbot_tuner/web_app` | Embedded by `apps/obd-bot/src-tauri/src/assets.rs`; no Python subprocess in the native app |
| Installer source | `apps/obd-bot/msix`, `scripts/build-install-tauri.ps1` | Builds/signs/packages native output; not an alternate implementation |
| Automotive contracts | `schemas/automotive` | Explicit contracts and examples; broader schema coverage is not runtime implementation |
| Definition and knowledge inputs | `catalogs`, `manuals`, `docs/manuals`, `tools/manuals` | Provenance and bounded context; documents do not become executable providers |
| Agent/plugin descriptions | `agentcards`, `plugins` | Definition-only unless an actual host implementation is identified |
| Release and installation documentation | `docs/releases`, `README.md`, `INSTALL.md` | MSIX revision and core semver are distinct; exact validation and qualification scope |
| Prepared documentation site | `docs/site` | Static documentation only; publication disabled by user choice, no deployment workflow |
| Offline simulation | `simulation` | Distinct from live vehicle evidence; never establish connected status |
| Parity-verified retirement area | `purgatory` | Inert preserved modules, not compiled/served/auto-discovered; relocation evidence stays linked to the existing feature ledger |

Rust/Tauri is the sole runtime destination, not a companion to a permanent
legacy service. Retain baseline source only until its replacement is verified,
then move it to `purgatory` with its references and licenses accounted for.

The live path is adapter -> exclusive core owner -> timestamped observations ->
native API -> dashboard/recording. Offline CAN imports have a separate recorded
source and never enter the live owner. Current interfaces are described in the
[native specification](SPECIFICATION.md); runtime availability is reported by
`GET /api/v1/capabilities`, not inferred from folder names.

## Preserved implementations and references

| Path | Meaning | Native parity scope |
| --- | --- | --- |
| `purgatory/python-service` | Archived Python baseline and restored external integrations | Inert preserved source, not a fallback; relocation is not proof of full parity |
| `DarbotTuner.WinUI` | Preserved .NET desktop host now embedding native OBD Bot | Not the Tauri MSIX; no Python backend |
| `AndrOBD` | Vendored Android/Java implementation; local build declares 2.6.14, referenced plugin directory missing | `ADB-*` rows; top-level GPL-3.0 with GPL-2.0-or-later headers in examined Java files; retain per-source licensing, never silently copy into MIT native code |
| `CarHackingTools` | Ubuntu installation scripts and tool references, MIT | `CHT-*` rows; installing the linked tools is not Rust parity |
| `awesome-canbus` | CAN reference index, not a CAN runtime | `CAN-*` rows; each linked project has its own scope/license |
| `freediag` | Preserved C diagnostic implementation | `FDG-*` rows |

These vendored directories do not currently carry independent Git metadata.
Running Git inside them resolves to Darbot's checkout; that result is not their
upstream revision. Preserve known local version, source URLs and uncertain origin
separately. Upstream references: [AndrOBD](https://github.com/fr3ts0n/AndrOBD),
[CarHackingTools](https://github.com/jgamblin/CarHackingTools),
[awesome-canbus](https://github.com/iDoka/awesome-canbus). The latter catalog is
CC0, its archive script is MIT, and linked software has independent licensing.

## Generated and private data

`target`, `node_modules`, `build`, `dist`, `*.egg-info`, Python caches,
`.dotnet-sdk`, `.dotnet-cli-home`, `.nuget-packages` and `artifacts` are build,
dependency or retained artifact locations, not feature owners. `vehicle_logs`
and `vehicle_data_*.json` are potentially private evidence, not disposable build
outputs. Existing Git ignore rules exclude many of these; exclusion does not
authorize deletion. A release receipt proves exactly the fields it records:
`installed: false` is not installation evidence.

## Order of work

1. Reconcile existing ledger rows with source and scoped runtime evidence.
2. Implement missing behavior natively, keeping typed source/provenance and
   error semantics aligned across API, recording and widgets.
3. Validate disconnected/offline behavior and actual installed artifacts.
4. Qualify each adapter/vehicle/protocol operation when hardware is available.
5. Only then relocate or retire a baseline with an explicit migration map,
   preserved licenses/history and verified build/runtime paths. Do not remove
   working integrations to make parity easier to claim.
