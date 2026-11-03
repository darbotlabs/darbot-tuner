# Darbot Tuner / OBD-BOT automotive integration

This additive pack belongs to Darbot Tuner, the OBD-BOT platform. It extends
contracts and offline tooling while the native Rust, Tauri host and shared UI
are implemented by their exclusive owners.

## Owned paths

- `schemas/automotive/`, `catalogs/automotive/`, `agentcards/automotive/`
- `tools/automotive/`, `tests/automotive/`, `docs/automotive/`
- `simulation/`, `tools/simulation/`, `tests/simulation/`, `docs/simulation/`
- `plugins/darbot-tuner-automotive/`

No changes to `crates/obd-bot-core`, `apps/obd-bot/src-tauri`, presentation assets,
the root Cargo workspace, or `docs/obd-bot/SPECIFICATION.md` are required by this pack.

## Native integration contract

Native cached telemetry uses `schema_version: "2.0"` and canonical IDs such as
`obd2.engine_speed`. This pack's observation contract is additive. The engine
remains the sole physical-adapter owner. Schemas and examples never open an adapter.

Offline scenarios and their data have separate synthetic provenance. The Node
simulation tools are development tools, not Python or Node production sidecars
for the native application. No automatic registration into live acquisition is
performed.

Each MXC worker declares up to 8 GiB of allocation. Admission checks must include
weights, state, scratch/workspace, buffers and headroom, and must prevent counting
shared buffers twice or forgetting their allocation entirely. A declaration is
not an implementation of GPU isolation, device allocation or direct DMA.

An execution backend must report its actual device, driver, allocator, readiness
fences, observed latency and drop counters before being labeled hardware-verified.
CPU/CUDA/ROCm/Metal/MLX/NPU names in a manifest are compatibility declarations.

## AC3 and AMP

The AC3 integration uses independently versioned automotive schemas and a valid
agent card. Existing closed AMP/AC3 root schemas are not silently extended.
Service modes and raw payload envelopes cover OBD structural contracts;
manufacturer-specific OBD-I and enhanced PID knowledge remains profile-specific.
This is not a claim of an exhaustive proprietary command database.

## Oasis and external simulation

`simulation/oasis/` contains an authored workshop/proving-ground blueprint. It
requires a real Oasis world, builder identity, current revision, palette and plot
budget before conversion to a platform proposal and validate/apply.

OpenUSD exports are static display geometry. Measured CAD, camera calibration,
tire/actuator models, simulator sensor rendering and physical validation are
separate prerequisites for a calibrated digital twin. Neither a voxel visual nor
a kinematic fixture proves real vehicle behavior.

Gemini and NVIDIA Omniverse were searched as providers during this task; no
connected tool was discovered. No remote model execution, Omniverse session,
rendered camera feed or measured OEM replica is asserted by this integration.
