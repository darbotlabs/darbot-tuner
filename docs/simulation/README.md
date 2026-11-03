# Darbot Tuner / OBD-BOT — offline simulation assets

This additive package is independent of the native diagnostics core, Tauri host,
and shared dashboard. It never connects to a vehicle, calls the native live
snapshot API, or runs a Python sidecar. Node is used only for offline asset and
fixture generation; it is not a dependency of native acquisition.

## fobd Darbot Test Planet / Reasoning Ranch Montana

For the user's 1:1 time requirement, use the separate wall-clock runner:

```powershell
node tools/simulation/run-realtime.mjs --out artifacts/simulation/ranch-realtime --vehicle raptor --duration 60 --hz 20 --timescale 1 --environment-ref reasoning-ranch-montana
node --test tests/simulation/realtime.test.mjs
```

This runner uses the monotonic clock, permits only timescale 1, and separates
each dispatch by at least one configured source period. It never bursts delayed
samples to catch up. It stops explicitly if accumulated dispatch lateness exceeds
the configured `--max-lateness-ms` budget (default at least one period), or if the
wall-time window expires before all observations can be emitted. A stopped run
returns exit code 2, records its cause, and counts all non-emitted samples.
Successful runs wait for the full configured wall duration. This is software
pacing with measured lateness, not a hard-realtime scheduling guarantee.

`events-realtime.ndjson` wraps each synthetic model event with source elapsed
time, actual monotonic dispatch elapsed time, lateness, source cadence and budget.
`run-realtime.json` records emitted/dropped counts, maximum lateness, sink wait,
the stopping condition and SHA-256 recording hash. Sink writes await bounded
stream readiness. The model state can lag wall time within the recorded budget;
the runner does not conceal that drift or accelerate to remove it.
`simulation/realtime-event.schema.json` validates this wrapper and references the
automotive pack's separate synthetic-event schema. Its AC3 URI is a schema
identifier, not evidence that the schema has already been published to AC3.one.

`reasoning-ranch-montana` is currently an environment label reference. This tool
does not provision an Oasis world or assume a surveyed ranch position, measured
Montana weather, physical road friction, rendered cameras or real sensors. All
environment and vehicle fidelity limits below still apply. No cellular/network
or real vehicle integration is enabled.

The original `run.mjs` command below remains an **unpaced development-fixture
generator**. It is not the 1:1 Test Planet runner. Keeping the commands separate
prevents an accelerated fixture from being presented as a wall-clock run.

## Run

From the repository root after copying the package's four additive directories:

```powershell
node --test tests/simulation/engine.test.mjs
node tools/simulation/run.mjs --out artifacts/simulation/raptor-dropout --vehicle raptor --duration 90 --hz 100 --scenario dropout
node tools/simulation/run.mjs --out artifacts/simulation/explorer-braking --vehicle explorer --duration 30 --hz 100 --scenario emergency-brake
```

The parent output directory must exist. A run directory must be new: the command
refuses to overwrite an existing run. Use `--help` for all arguments. Generation
is unpaced offline work. `--hz` defines the synthetic sample clock, not a measured
hardware sample rate or proof of realtime throughput. The generator writes with
filesystem backpressure rather than accumulating the entire recording in RAM.

Outputs:

- `events.ndjson`: ordered, timestamped events with synthetic observations,
  independent model ground truth, one-second constant-curvature predictions, and
  scenario events. Predictions are an explicit mathematical baseline, not AI.
- `samples.bin` and `sample-layout.json`: a versioned 64-byte header followed by
  fixed-stride 96-byte little-endian records. The header contains `OBDBSIM` magic,
  version, header/record sizes, synthetic flag, expected sample count/rate and
  epoch. Layout metadata supplies offsets, types, units and unavailable flags. Offline replay can
  consume numeric buffers without JSON parsing. This is an explicit interchange
  example, not a live acquisition ABI or proof of zero-copy GPU execution.
- `run.json`: completion status, sample count, simulated timing, fidelity,
  scenario, backend execution facts, and SHA-256 hashes of generated artifacts.
- `vehicle.voxels.json`: integer cell indices, meter-based centers, colors and
  grid resolution. Vehicle profiles use 0.125 m cells.
- `scene.usda`: a static OpenUSD ASCII scene with voxel vehicle, route centerline,
  and workshop shell. Import it into an OpenUSD-capable application.
- `preview.svg`: a standalone route/shop plan with all fidelity labels.

## Fidelity and precision

The vehicle shapes are **stylized procedural display models** for a 2017 Raptor
and 2020 Explorer ST. Their names identify the intended display subject. Their
dimensions, wheelbase and performance parameters are deliberately labeled
**unverified design assumptions**. Exact grid placement is not evidence of a
dimensionally accurate vehicle. No OEM CAD, measured sensor calibration,
manufacturer endorsement or real VIN is included.

Dynamics use a planar kinematic bicycle approximation: steering determines
curvature, speed follows a bounded acceleration controller, and the pose follows
the resulting arc. A friction-based target speed limit is illustrative only.
This does not model tire slip, suspension, road contact, collisions, transmission
control, turbo behavior, sensor electronics or actual vehicle safety behavior.
`ground_truth` means truth **within this reference model**, not physical truth.

The track has launch straight, sweeper, slalom, brake zone, skidpad circle and
return straight sections. It is an open route, not a geometrically closed racing
circuit. Traversal restarts reset position and emit an explicit `route_reset`
event. Distance is cumulative and timestamps never reset.

## Native integration boundary

Events use `darbot-tuner.simulation-event/1.0`, not native snapshot schema `2.0`.
Signal identifiers start with `simulation.` and sources with `simulation:`.
Available generated observations use `quality: simulated`; injected dropouts
use `quality: unavailable`, `value: null`, and an explicit reason. Their shape
mirrors useful native observation fields without impersonating live samples.

An offline replay or test-track viewer can consume these events separately.
Synthetic observations must never enter the physical adapter owner's acquisition
loop or `/api/v1/snapshot`. Vehicle write commands are not emitted. A future
native simulator can reimplement this contract without depending on Node.

## Omniverse, Gemini and richer simulators

`simulation/omniverse-bridge.json` truthfully describes the provided bridge:
static USDA export, no running provider connection. Generating these files does
not run Omniverse, Gemini, CUDA, TensorRT, sensor rendering or learned inference.
The USD file has been generated and structurally tested, not validated by an
installed Omniverse application. Use an installed OpenUSD parser/application for
an additional import check before a production asset pipeline consumes it.

A measured vehicle model needs licensed CAD or scans, verified dimensions,
mass/inertia and tire/actuator characterization. A synthetic camera model also
needs lens intrinsics/distortion, exposure timing, rolling-shutter behavior,
extrinsics and appropriate renderer/sensor plugins. Record each model and
calibration revision and retain the distinction between rendered, measured and
inferred data.

Relevant platform references:

- OpenUSD stage units/up-axis: https://openusd.org/release/api/group___usd_geom_up_axis__group.html
- NVIDIA Omniverse simulation: https://docs.omniverse.nvidia.com/
- Kinematic bicycle derivation: https://thomasfermi.github.io/Algorithms-for-Automated-Driving/Control/BicycleModel.html

## Reproducibility

Default epoch is fixed (`2026-01-01T00:00:00.000Z`). No random numbers or wall
clock times influence samples. Identical assets, arguments and code produce
identical NDJSON. Configured rates are 20–1000 Hz, duration at most 600 seconds.
Ten tests exercise analytic integration, 1000 Hz timestamps, deterministic output,
dropout semantics, braking bounds, route traversal/reset, invalid inputs,
voxel-grid precision, binary timestamp/validity encoding, export metadata, and CLI artifact integrity/overwrite
protection. No measured-GPU or realtime performance claim is made.
