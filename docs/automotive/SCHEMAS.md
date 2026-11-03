# Darbot Tuner automotive contracts

Darbot Tuner is the product; **OBD-BOT** is the platform identity. This additive
pack is a schema and build-time validation layer. It does not open adapters,
install drivers, allocate VRAM, run AI models, or transmit vehicle commands.
It can be copied unchanged into Darbot Tuner and AC3.one repositories.

## Coverage and limits

| Contract | Coverage |
| --- | --- |
| `obd1-profile` | Manufacturer/controller-specific framing, connector provenance, model years, commands, decoder references and availability |
| `obd1-exchange` | Raw serial bytes or measured pulse widths, status/reason and optional decoded payload, bound to an explicit manufacturer profile |
| `obd2-profile` | Generic service inventory, discovered PID bitmaps, calibration/controller IDs and separately namespaced enhanced definitions |
| `obd2-exchange` | All ten generic SAE J1979 service identifiers `01`–`0A`, raw unknown payloads, freeze-frame identity, supported PID masks, readiness and DTCs |
| `dtc` | SAE two-byte P/C/B/U representation with raw bit consistency; manufacturer-defined codes with their own namespace |
| `observation` | Existing native snapshot `2.0` observation field names; unavailable values are null with reasons |
| `simulation-observation` / `simulation-event` | Separate synthetic namespaces and quality values for offline track output; never accepted as native live observations |
| `stream-manifest` | Parallel MXC container budgets, source rates, timestamp/layout metadata, owned/shared buffers, graph dependencies, bounded queues and authority |
| `agent-card` | Automotive companion metadata linked to AMP and AC3 without modifying their closed root schemas |

**Structural coverage is not a complete PID/DTC dictionary or a validated
decoder.** OBD-I is manufacturer-specific; the EEC-IV example is expressly
unverified and supplies no electrical procedure or executable command. The
OBD-II schema preserves unknown bytes rather than inventing their interpretation.
The service catalog contains identifier labels and access classifications, not
copied SAE tables, copyrighted descriptions, or proprietary manufacturer PIDs.
UDS/OBDonUDS, security access, firmware flashing, bus framing and ISO-TP
reassembly require their own providers; they are not implemented by this pack.

`raw_hex` uses uppercase, unspaced byte pairs. In an OBD-II exchange it denotes
the reassembled diagnostic message, not an unprocessed CAN/serial frame;
`payload_hex` is the uninterpreted data after the diagnostic response header.
For these normalized envelopes the header is the declared service, followed by
the declared one-byte PID and frame index when present. `parameters_hex` excludes
those request header bytes; optional `request.raw_hex` must equal that header
plus the parameters. Nonempty response bytes require a declared response service,
and `response.raw_hex` must equal its declared header plus `payload_hex`.
For example, freeze-frame `020C00` pairs with header `420C00`; an unsupported
negative reply can be preserved as service `7F`, raw `7F0111`, payload `0111`.
Failed exchanges cannot carry decoded values, readiness, supported-PID semantics,
or DTCs. Unknown `decoded` payloads are null. A valid descriptor does not establish that
the bytes came from a real vehicle. Provenance and actual capability availability
must accompany runtime data. The examples are explicit fixtures/definitions.

## Runtime integration

The native `ObdBot` owner continues to acquire data once and publish cached
snapshot `2.0` observations. These contracts add optional configuration and
discovery artifacts, not a second acquisition loop. Simulators remain offline
and must not populate the live vehicle acquisition namespace. No Python process
is required by the production Rust/Tauri runtime; the Python utility below is a
development/CI validator only.

Native observation validation rejects simulated provenance and a `simulation:`
source regardless of a caller's `quality` label. Offline simulation observations
use their own schema; relabeling them as live is not a supported projection.
The native numeric observation shape follows `crates/obd-bot-core/src/models.rs`:
`source_id`, `module_id`, `observed_at` and `value` are nullable, and `no_data` is
a distinct quality. Missing values require reasons. A `live` observation requires
a non-null source, timestamp and numeric value; a disconnected or `no_data`
observation can retain null source/time instead of inventing a measurement.

`agentcards/automotive/darbot-tuner.agent-card.json` is a real AC3
`CopilotStudioAgentCard` 3.1 descriptor using its existing `requires` and
string-valued `metadata` fields. It declares no available tools. A compatible
host must implement the declared capabilities before executing it.
The independent automotive companion points to the AMP identity instead of
injecting fields into AMP's `additionalProperties: false` root.

## Admission and zero-copy semantics

The profile defines **8 GiB = 8,589,934,592 bytes** as the maximum allocation
per MXC container. This is a policy ceiling, not evidence that a particular GPU,
driver, OS or runtime can reserve/enforce that memory. Admission requires:

1. Sum of container reservations plus device headroom fits declared available
   VRAM. The example uses two 8 GiB containers on a declared 18 GiB device,
   leaving 2 GiB headroom; it is not a hardware discovery result.
2. Each container's weights, workspace, persistent state and owned GPU input
   buffers fit its reservation. Shared input is charged to its owner once.
3. Cross-container readers are immutable and use an explicitly exportable handle
   kind. A descriptor cannot prove CUDA IPC/DMABUF compatibility or completion
   synchronization; the implementation must validate both before use.
4. Requested rates do not exceed either known exported or native source rate;
   a null exported rate does not remove a known native upper bound. Unknown
   rates remain null; polling cannot create additional source measurements.
5. Buffer slots fit the declared layout and shape/stride span; graph inputs,
   owners and dependencies exist; dependencies form a DAG; backends are declared.
6. Artifact references and SHA-256 digests are paired. Artifacts in the example
   are absent, and inference capability is `definition_only`/`unknown`.

This first contract selects and warms a plan at startup. It does not support
live memory reallocation or arbitrary runtime fallback. Queue overflow and missed
deadlines are explicit events. Observation and diagnosis are separate from
`vehicle_control`, which requires an explicit control-gateway reference. A
reference is still only a declaration; host authorization and provider validation
remain necessary.

Timestamps follow an RFC3339 subset with an explicit timezone and seconds
`00`–`59`; leap seconds require separate clock-policy handling. High-rate
synchronization uses the declared nanosecond timebase and source-clock metadata,
not wall-clock strings as the scheduling clock.

## Validation

From the repository root, with the development dependency `jsonschema` installed:

```sh
python tools/automotive/validate_schemas.py
python -m unittest discover -s tests/automotive -v
```

Validate a supplied manifest:

```sh
python tools/automotive/validate_schemas.py path/to/manifest.json --schema stream-manifest.schema.json
python tools/automotive/validate_schemas.py path/to/events.ndjson --schema simulation-event.schema.json --ndjson
```

Optionally validate the AC3 integration card against an original AC3 checkout:

```sh
python tools/automotive/validate_schemas.py --ac3-schema path/to/agent-card.schema.json
```

The validator preloads schema resources locally and never fetches schema IDs.
`https://ac3.one/schemas/automotive/1.0/` is an identifier namespace; this pack
does not claim that these files are hosted there. Applications using JSON Schema
alone must additionally port the cross-field checks in `validate_schemas.py`,
including allocation arithmetic, DTC bits, PID masks and graph validation.
The validator is admission tooling, not a hard-real-time scheduler or physical
GPU memory allocator.

## Sources and provenance

First-party schema text and code were authored for this integration; no decoder
code or proprietary PID database was imported. Standards pointers are references,
not reproduced normative text:

- [SAE J1979 E/E Diagnostic Test Modes](https://saemobilus.sae.org/standards/j1979_202505-e-e-diagnostic-test-modes)
- [SAE J2012 Diagnostic Trouble Code Definitions](https://saemobilus.sae.org/standards/j2012_202509-diagnostic-trouble-code-definitions)
- [ASAM XCP measurement and DAQ](https://www.asam.net/standards/detail/mcd-1-xcp/wiki/)
- [AMP scope and closed manifest schema](https://github.com/swe-swarm/amp)
- [AC3 AgentCard schema](https://github.com/DarbotLM/ac3.1/tree/main/agentcards/copilot-studio)
- [JSON Schema draft 2020-12](https://json-schema.org/draft/2020-12)

The AC3 baseline used for the integration check was provided by the conductor
from repository blob SHA `586e487bc88a8c17ed678d9b3c63ffd99f899cc5`.

## Further implementation

Native owners can port the semantic validator and expose descriptor discovery in
a separate API namespace. Add actual decoders, providers and acceleration
backends only with tests and capability evidence. Extending an OBD-I family or
manufacturer PID requires source/license provenance and verified controller
compatibility. A successful schema check is not feature parity or measured
vehicle behavior.

The build-time validator checks normalized headers and declared bit fields; it is
not a complete decoder of every `decoded` object, readiness monitor bit, sensor
layout convention, or manufacturer protocol. Physical source identity, actual
timestamp accuracy, measured deadlines, electrical framing/checksums, device
memory access and model correctness require implementation evidence beyond these
descriptors.
