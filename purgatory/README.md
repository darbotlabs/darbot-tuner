# Preserved migration baselines

This directory preserves relocated implementations, including incomplete migrations. It is not a runtime provider,
build input, plugin search path, or fallback service. Rust/Tauri is the sole
product destination; legacy services are not a parallel architecture target.

Move a module here only after its bounded native replacement passes its parity
checks. Record the original path, native owner, existing BURN_DOWN feature IDs,
verification evidence, and remaining hardware limitations in the retirement
table below. Update runtime, build, packaging and documentation references in
the same change. Preserve licenses and history; do not move catalogs, recordings,
or integrations just to reduce the apparent feature backlog.

The authoritative task ledger remains `docs/obd-bot/BURN_DOWN.md`. This is a
relocation map, not a second parity checklist. Archived code must never be used
to imply that its native replacement supports more than the verified scope.

| Original path | Preserved path | Native replacement | Parity evidence |
| --- | --- | --- | --- |
| `darbot_tuner/__init__.py` `telemetry.py` `web.py` `fobd/` `tools/` | `purgatory/python-service/` | `crates/vehicle-model/`, `crates/fobd/`, `crates/obd-bot-core/`, native API | Partial migration, not full parity acceptance. Generic acquisition/recording and selected Ford reads exist. Live CAN, native external launchers, Holley BLE, MCP and other ledger capabilities remain unimplemented or partial. Shared dashboard assets remain at `darbot_tuner/web_app/`. |

No legacy module is claimed retired merely by creating this directory. Native
source extraction into `crates/vehicle-model` and `crates/fobd` is active product
code, not retirement, and therefore does not belong here.
