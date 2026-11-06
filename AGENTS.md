# Darbot Tuner workspace entry point

Read `docs/obd-bot/WORKSPACE.md` before choosing a component. The native destination
is Rust OBD Bot plus Tauri; preserved reference applications are not runtime dependencies.

- Own shared semantic contracts/cards in `crates/vehicle-model` and pure Ford
  definitions/decoding in `crates/fobd`; neither owns a transport.
- Implement acquisition, generic decoding and recording in `crates/obd-bot-core`.
- Implement native API/application lifecycle in `apps/obd-bot/src-tauri`.
- The embedded presentation source is currently `darbot_tuner/web_app`. Its path
  does not mean the native app runs Python. Change that source, not generated MSIX files.
- Keep implementation, installed-app observation and hardware qualification separate.
  Update existing stable feature IDs in `docs/obd-bot/BURN_DOWN.md`; do not create
  another competing parity checklist or count wrappers/catalog links as native support.
- Preserve reference code, integrations, licenses, user catalogs and recordings.
  No deletion or relocation solely to make the tree appear cleaner. Before any
  relocation, map runtime/build/package/documentation references and verify them.
- Use one adapter owner. Cached reads, offline imports and replay must never
  establish a live vehicle connection or silently issue vehicle commands.
- No fabricated sensor values, inferred healthy status or interpolated samples.
  Unknown, unsupported, stale, recorded and disconnected are different states.
- After each terminal command, inspect its result before choosing the next action.
  Report failures and changed scope. Do not describe an unrun validation as passing.
- Review licenses before deriving catalogs or copying third-party implementations.

Validation uses the pinned toolchain: `cargo fmt --all -- --check`,
`cargo test --locked --offline --workspace --lib`,
`cargo clippy --locked --offline --workspace --all-targets -- -D warnings`, and
`npm run lint:js`. Hardware checks require an available, safely parked vehicle;
offline tests are not hardware qualification.
