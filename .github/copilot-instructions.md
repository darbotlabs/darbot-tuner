# Darbot Tuner contributor instructions

Read `AGENTS.md` and `docs/obd-bot/WORKSPACE.md` before editing. The product is
Darbot Tuner; OBD Bot is its native diagnostic runtime. Tauri is the desktop
destination, with no Python sidecar or diagnostic-app subprocess dependency.

## Ownership and contracts

- `crates/vehicle-model`: shared schema, typed requests/states, provenance,
  observations, exact JSON pointers and definition-only signal cards.
- `crates/fobd`: Ford-specific attributed definitions and pure response decoders;
  no transport or second adapter owner.
- `crates/obd-bot-core`: exclusive serial/TCP acquisition, generic OBD decoding,
  diagnostics, SQLite recording, offline CAN and cached analysis.
- `apps/obd-bot/src-tauri`: native HTTP API and Tauri lifecycle.
- `darbot_tuner/web_app`: embedded presentation source, rebuilt with the host.
- `docs/obd-bot/SPECIFICATION.md`: current contracts and explicitly labeled targets.
- `docs/obd-bot/BURN_DOWN.md`: the single stable feature/evidence ledger.

The snapshot schema is `2.0`; the HTTP route prefix is `/api/v1`. These are
different versions. The presentation consumes native observations directly.
There is no active schema-1 adapter or legacy HTTP service. Use stable signal
IDs, never labels or guessed uppercase aliases. Definitions carry a typed
`request`; Ford DIDs must not be squeezed into generic byte-sized PID fields.
A flipcard is a definition/context object, not proof of a live provider.

The root `mcp.json` is an HTTP capability manifest, not an MCP server.
`agentcards` and `plugins` describe contracts, not installed execution engines.
Cached status questions select recorded facts; they are not NLWeb, an LLM
diagnosis, module discovery or automatic vehicle control.

## Evidence and preservation

Keep implementation, installed-app observation and hardware qualification
separate. No full FORScan/AndrOBD/CarHackingTools parity is claimed.
A sourced definition is not vehicle/calibration qualification; a rejected
request is not proof that a sensor does not exist.

The Python service and restored external integrations are preserved under
`purgatory/python-service`, not shipped as a runtime fallback. The preserved
WinUI host embeds native OBD Bot. Retain reference applications, licenses,
catalogs, recordings and known migration gaps. Do not delete integrations to
make parity easier to claim. See the ledger before retiring any module.

## Acquisition and presentation

- Use one adapter owner for generic OBD and selected Ford reads. Cache reads,
  replay, card composition and offline imports perform no vehicle I/O.
- Prefer discovered OBDLink devices without hardcoding COM ports. Other
  compatible paired serial ELM/STN adapters remain selectable.
- An open port, configuration object or healthy HTTP server is not a connected
  vehicle. Require actual adapter/protocol/vehicle evidence.
- Preserve valid zero and original timestamps/raw responses. Unknown, no-data,
  unsupported, stale and recorded are different states. Never synthesize values.
- Preserve per-responder observations alongside the dashboard selection.
- NRC 31 is scoped `request_rejected`; do not relabel it universal unsupported.
- Keep vehicle access read-only by default. Vehicle-changing workflows remain
  separately tracked implementation/design work, not silently removed features.
- Bound hardware operations and handle failures individually. Do not retry
  requests automatically after a timeout or open competing connections.
- UI drive-mode selections are layouts, not detected or commanded vehicle modes.
- No emojis or decorative colored vertical rails. Retain OCR-A with fallbacks.

## Release and validation

Keep core versions aligned in Cargo/npm/Tauri, root capability metadata and
WinUI metadata. Four-part MSIX revisions are separate from core semver.
Use the existing `scripts/build-install-tauri.ps1` for clean packaging,
installation and registered Start-menu activation. Never interrupt a recording
to upgrade. Never publish signing private keys or vehicle recordings.

After each terminal command, inspect its result before choosing the next.
Run the pinned checks:

```powershell
cargo fmt --all -- --check
cargo clippy --locked --offline --workspace --all-targets -- -D warnings
cargo test --locked --offline --workspace --lib
npm run lint:js
pwsh -NoProfile -File scripts/validate-production.ps1
```

Unit fixtures stay out of live acquisition and runtime distributions. A passing
build is not hardware acceptance. Hardware validation requires an available,
safely parked vehicle and scope-specific evidence.

The documentation-only site source is `docs/site`. Publication is disabled by
user choice. Do not enable Pages, add automatic deployment, change repository
visibility or copy private logs, build receipts or application assets into it.
