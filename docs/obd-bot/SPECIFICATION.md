# OBD Bot native specification

Status date: 2026-11-06. Current Windows release: 0.4.0.8; core version: 0.4.0.

Status: target specification and frozen initial integration contract; full parity
is not implemented or hardware-qualified. Requirements below are not completion
claims. See [the per-application burn-down](BURN_DOWN.md) for measured delivery.

## Architecture decision

Darbot Tuner's target is a native Rust diagnostic engine and a Tauri application.
Python and WinUI are migration baselines, not the destination architecture.
Existing working functionality is preserved while native implementations replace
it with explicit, evidence-backed capability claims. Native production execution
must not invoke Python, AndrOBD, FreeDiag, or toolbox subprocesses.

The product name is **Darbot Tuner**. Its diagnostic runtime is **OBD Bot**.
Rust component package names use `obd-bot-*`; the explicitly assigned application
package/binary is `obd-bot`. Rust module names use `snake_case`.
The existing `fobd` namespace remains the Ford-specific domain.

## Current implementation ownership

- `crates/vehicle-model` (`darbot-vehicle-model`): shared semantic contracts,
  typed requests/states/provenance and definition-only cards.
- `crates/fobd` (`fobd`): attributed Ford definitions and pure decoders.
- `crates/obd-bot-core`: exclusive acquisition, scheduling, generic OBD decoding,
  diagnostics, recording and cached/offline analysis; re-exports model types.
- `apps/obd-bot/src-tauri`: native Tauri host and Rust HTTP API. No Python sidecar
  or schema-1 compatibility routes.
- `darbot_tuner/web_app`: shared presentation assets during migration. Their
  directory location does not imply a Python runtime dependency.
- `docs/obd-bot`: specification, per-application burn-down, and evidence links.
- Root Cargo/tooling/configuration: integration owner.

## Shared implementation contract

This section is the initial cross-agent contract. Change public method names or
object fields only after coordinating with the engine and application owners.

The `obd-bot-core` package exports `ObdBot` and its public model types. Construction
uses `ObdBot::new(data_dir: PathBuf) -> Result<ObdBot, EngineError>`. The application
shares it through `Arc<ObdBot>`. Blocking hardware operations run outside the HTTP
executor. Snapshot reads are cache reads, not independent adapter query loops.

Public operations:

| Rust operation | Result |
| --- | --- |
| `discover_adapters(&self)` | `Result<Vec<AdapterDescriptor>, EngineError>` |
| `connection_status(&self)` | `ConnectionStatus` |
| `connect(&self, adapter_id: Option<String>)` | `Result<ConnectionStatus, EngineError>` |
| `disconnect(&self)` | `Result<ConnectionStatus, EngineError>` |
| `snapshot(&self)` | `TelemetrySnapshot` |
| `signal_definitions(&self)` | `Vec<SignalDefinition>` |
| `request_observation(&self, signal_id: &str)` | `Result<SignalObservation, EngineError>` |
| `read_diagnostics(&self)` | `Result<DiagnosticReport, EngineError>` |
| `capabilities(&self)` | `Vec<CapabilityDescriptor>` |
| `recording_status(&self)` | `RecordingStatus` |
| `start_recording(&self, interval_ms: u64)` | `Result<RecordingStatus, EngineError>` |
| `stop_recording(&self)` | `Result<RecordingStatus, EngineError>` |
| `recordings(&self)` | `Result<Vec<RecordingDescriptor>, EngineError>` |
| `recording(&self, id: &str)` | `Result<RecordedSession, EngineError>` |
| `export_csv(&self, id: &str)` | `Result<String, EngineError>` |

All public objects serialize using `snake_case` field names and enum values.
`EngineError` exposes `code` and `message`; it implements `std::error::Error`.
Unsupported, unavailable, invalid input, disconnected, timeout, and policy-denied
operations must remain distinguishable.

Required common object fields:

| Object | Fields and meaning |
| --- | --- |
| `AdapterDescriptor` | `id`, `display_name`, `transport`, `port_name`, `preferred`; an adapter is not a vehicle |
| `ConnectionStatus` | `state`, `adapter_id`, `protocol`, `vehicle_connected`, `error`, `updated_at`; only an actual valid vehicle response establishes vehicle connectivity |
| `SignalDefinition` | `id`, `label`, optional `legacy_command`, `mode`, `pid`, typed `request`, optional `provenance`, `unit`, `minimum_interval_ms`; Ford requests carry catalog/DID/address fields rather than fabricated generic PIDs |
| `SignalObservation` | `signal_id`, `source_id`, `module_id`, `observed_at`, `value`, `unit`, `quality`, `reason`, `raw_hex`, optional typed `state` and `provenance`; missing values are null, not zero |
| `TelemetrySnapshot` | `schema_version`, `generated_at`, `connection`, `observations`, `module_observations`, `supported_signal_ids`; `observations` is a dashboard selection keyed by signal ID. Additive `module_observations` retains every generic response per signal, including attributed decode failures; absent in older recordings means an empty map. CSV exports responders without duplicating the dashboard selection. |
| `DiagnosticReport` | `observed_at`, `connection`, `vehicle`, `readiness`, `trouble_codes`, `errors`; unimplemented identity or monitor fields are explicit, never generated |
| `RecordingStatus` | `recording`, `session_id`, `started_at`, `sample_count`, `interval_ms`, `error` |
| `RecordingDescriptor` | `id`, `started_at`, `ended_at`, `sample_count`; IDs are not caller-controlled filesystem paths |
| `RecordedSession` | `descriptor`, `snapshots`; replay is explicitly recorded and never invokes vehicle I/O |
| `CapabilityDescriptor` | `id`, `label`, `implementation`, `availability`, `access`, `reason`; implementation and hardware availability are different dimensions |

### Agreed initial wire refinements

The core, host, and presentation owners agreed these refinements without
replacing the required object fields or methods:

- `SignalObservation.value` is `Option<f64>`; non-finite results cannot become
  JSON numbers or valid samples. `observed_at` is an optional UTC timestamp.
  `source_id`, `module_id`, and `unit` may be null when unknown/unavailable.
- Connection states are `disconnected`, `connecting`, `connected`,
  `disconnecting`, and `error`.
- Observation qualities are `live`, `stale`, `unavailable`, `unsupported`,
  `no_data`, `error`, and `recorded`.
- Public error codes are `invalid_input`, `unavailable`, `unsupported`,
  `disconnected`, `timeout`, `policy_denied`, `io_failure`, `decode_failure`,
  and `request_rejected`, serialized as
  snake-case strings.
- Capability implementation values are `implemented`, `partial`,
  `not_implemented`, and `blocked`; availability values are `available`,
  `unavailable`, and `requires_connection`; access values are `read_only` and
  `blocked`. These wire values are distinct from delivery-ledger evidence states.
- `AdapterTransport` values are `bluetooth_serial`, `usb_serial`, `serial` and
  `tcp_elm`. BLE, native CAN and J2534 providers remain separate target work.
- `SignalDefinition.mode` and `.pid` are `Option<u8>`; `.unit` is
  `Option<String>`. The tagged `request` is `obd_pid` or `ford_did` and is the
  authoritative dispatch contract. `SignalState` is an explicit enumeration or
  boolean state; raw numeric values are not invented by the presentation.
- Native collection routes return bare arrays. HTTP errors preserve `code` and
  `message`, with optional compatible `error`/`status` aliases.

The nested diagnostic objects are:

| Object | Agreed fields |
| --- | --- |
| `VehicleIdentity` | `vin: Option<String>`, `ecu_name: Option<String>`, `calibration_ids: Vec<String>`, `calibration_verification_numbers: Vec<String>`, `obd_compliance: Option<u8>`, `fuel_type: Option<u8>`, `adapter_description: Option<String>`, `adapter_voltage: Option<f64>` |
| `ReadinessReport` | `available: bool`, `mil_on: Option<bool>`, `stored_dtc_count: Option<u8>`, `ignition_type: Option<String>`, `monitors: Vec<ReadinessMonitor>` |
| `ReadinessMonitor` | `id: String`, `label: String`, `supported: bool`, `complete: Option<bool>` |
| `TroubleCode` | `code: String`, `status: DtcStatus`, `description: Option<String>`, `module_id: Option<String>` |
| `DiagnosticError` | `target: String`, `code: ErrorCode`, `message: String` |

`DiagnosticReport.vehicle` is `VehicleIdentity`, `.readiness` is
`ReadinessReport`, `.trouble_codes` is `Vec<TroubleCode>`, and `.errors` is
`Vec<DiagnosticError>`. `DtcStatus` is `stored`, `pending`, or `permanent`.
Failed category targets are `stored_dtc`, `pending_dtc`, and `permanent_dtc`.
An empty category without its error means an actual successful no-code response;
with an error it cannot be displayed as "no codes." `available: false` readiness
never means all monitors are complete. Unknown scalar values serialize as null.
`adapter_voltage` must not be relabeled as an independently measured battery value.

`schema_version` for native semantic snapshots is `2.0`. Observations use canonical
stable IDs such as `obd2.engine_speed`, not display labels. The actual definition
list, including `legacy_command`, is the only mapping to legacy uppercase PID
names. Unit identifiers remain the existing machine-readable identifiers, such as
`revolutions_per_minute`, `degree_Celsius`, and `kilopascal`, during compatibility.

The current presentation reads native schema-2 observations directly. Legacy
schema-1 routes/projections were retired; clients must use the native routes
below. `legacy_command` remains definition metadata, not an active command API.

## Native API contract

| Route | Operation |
| --- | --- |
| `GET /health` | Identifies Darbot Tuner, native Rust runtime, version, and service health; not vehicle health |
| `GET /api/v1/adapters` | Native adapter discovery |
| `GET /api/v1/connection` | Current connection object |
| `POST /api/v1/connection` | Connect with optional `adapter_id` |
| `DELETE /api/v1/connection` | Disconnect the owned connection |
| `GET /api/v1/signals` | Signal definitions |
| `GET /api/v1/cards` | Definition-only cards with exact native observation pointers |
| `POST /api/v1/cards/compose` | Compose definition-only context decks; no vehicle I/O |
| `POST /api/v1/signals/query` | Explicit typed catalog-scoped read through the one owner |
| `GET /api/v1/snapshot` | Cached semantic snapshot |
| `GET /api/v1/analysis/summary` | Cached factual summary; no vehicle I/O |
| `GET /api/v1/acquisition` | Measured request/sample timing, not guaranteed rates |
| `GET /api/v1/fobd/catalog` | Sourced Ford definitions, not discovered modules |
| `POST /api/v1/fobd/query` | Bounded explicit sourced Ford service-22 read |
| `POST /api/v1/can/trace/import` | Offline compact CAN text import |
| `POST /api/v1/can/trace/analyze` | Offline CAN grouping/timing; no live owner access |
| `GET /api/v1/capabilities` | Actual implementation and availability |
| `GET /api/v1/diagnostics` | Bounded read-only diagnostic report |
| `GET /api/v1/diagnostics/freeze-frame/{frame}` | Bounded mode-02 frame read with responder-matched causal DTC |
| `GET /api/v1/recordings` | Recording descriptors |
| `POST /api/v1/recordings` | Start recording with `interval_ms` |
| `POST /api/v1/recordings/stop` | Stop recording |
| `GET /api/v1/recordings/status` | Recorder state |
| `GET /api/v1/recordings/{id}` | Recorded session for explicit offline replay |
| `GET /api/v1/recordings/{id}/export.csv` | Export recorded observations |
| `GET /api/v1/recordings/{id}/analysis` | Native per-responder recorded coverage, distinct samples and cached-age statistics; not inferred shift quality |
| `POST /api/v1/analysis/status` | Bounded cached-fact selection from `message`; exact schema pointers and missing coverage, no vehicle I/O or NLWeb/model claim |
| `GET /api/v1/fobd/acquisition` | Selected enhanced channels and individual waiting/active/suspended status |
| `POST /api/v1/fobd/acquisition` | Replace connection-scoped `signal_ids` using sourced catalog IDs only; empty list stops enhanced acquisition; no automatic bus changes |

The local native HTTP server binds loopback, validates state-changing request
origins/hosts, and does not expose unrestricted process or filesystem execution.
The Tauri window renders the shared assets from that same native service origin.
It does not require a fetch monkey patch or a Python process. A `--headless` mode
serves the identical Rust API and assets for browser/SDK clients.

## Non-negotiable implementation boundaries

- One active owner per physical serial interface; no competing legacy/native
  connection to the same adapter.
- No automatic vehicle-changing operations. Clear-DTC, output control, arbitrary
  CAN transmission, configuration, security access, and firmware operations remain
  blocked until a separate authorized safety design exists.
- Live, stale, unavailable, unsupported, error, and recorded observations must
  remain distinguishable.
- No simulator fixtures or generated vehicle data in runtime acquisition.
- No feature credit for a launcher, empty interface, catalog link, successful HTTP
  request, or presentation preset.
- Unqualified Ford, Holley BLE, J2534, ISO-TP/UDS, and legacy-protocol capabilities
  remain explicitly incomplete in the burn-down.
- Preserve source/license provenance. Do not silently copy GPL or proprietary
  code/data into MIT implementations.
- Preserve existing WIP; do not remove a legacy capability before its native
  replacement has an evidence-backed outcome.

## Reading this specification

The shared implementation and native API contracts above remain authoritative
for the first integrated Rust build. The following sections expand the target;
they do not rename a public method, replace a required field, silently add an
endpoint, or declare an implementation complete. Changes to that contract require
agreement from both the core and application owners and an explicit schema or
compatibility decision. The presentation owner must receive any wire-format
change before implementation.

`Must` identifies an acceptance requirement. `Target` identifies work that can
remain incomplete with an honest capability result. An unavailable provider is a
valid runtime outcome, but not implementation of that provider. A usable catalog
entry, process launcher, empty abstraction, build result, and disconnected
screenshot are not interchangeable with native diagnostic functionality.

The comparison sources are separate applications with different scopes:

- AndrOBD: Android application, reusable Java library, transports, definitions,
  user customization, localization, presentation, recording, and extensions.
- FreeDiag: native layered diagnostic library and CLI, legacy protocols,
  manufacturer-specific source, analysis, and logging.
- CarHackingTools: current installer/catalog collection and historical small OBD
  scripts; not an embedded diagnostic engine.
- awesome-canbus: a reference catalog of independent projects, not those
  projects' implementations.
- Existing Darbot browser and WinUI applications: working migration baselines,
  including the current shared dashboard presentation WIP.
- Ford and Holley comparison products: independently specified, licensed, and
  hardware-qualified capabilities, not capabilities supplied by matching layouts.

Feature identities and all outstanding work remain in the burn-down even when
execution is blocked by safety policy, missing definitions, licensing, or absent
hardware. There is no single blanket "full parity" flag.

## Semantic vocabulary and naming

| Term | Required meaning |
| --- | --- |
| Adapter | A physical interface and its discoverable identity; serial enumeration does not establish a vehicle connection. |
| Transport | How bytes/frames reach an adapter or bus: serial, Bluetooth Classic, BLE, TCP, native CAN, or Pass-Thru. |
| Connection | The owned, bounded lifecycle of a selected transport and negotiated diagnostic protocol. |
| Vehicle | An actually identified responding vehicle; unknown identity is not inferred from a selected preset. |
| Bus/network | A separately identified physical/logical network, with actual protocol, bitrate, and switching limitations when known. |
| Module | An addressed ECU on an identified bus/protocol; a generic emissions responder is not every vehicle module. |
| Signal definition | A stable semantic quantity, request/decoder definition, unit, applicability, and version; not a current reading. |
| Observation | A particular acquisition outcome for a definition, including provenance, time, quality, value or absence, and reason. |
| Snapshot | A cached, time-stamped view of observations; not a synchronous request for every possible PID. |
| Capability | A named implemented operation with separate runtime availability, access policy, scope, and reason. |
| Diagnostic operation | A typed vehicle/protocol operation with applicability, deadlines, and a verified result; not a process launch. |
| Diagnostic report | A bounded aggregation of actual identity, readiness, DTC, and error results with partial coverage preserved. |
| Recording | Durable ordered observations/snapshots and session metadata, independent of short UI history. |
| Replay | Explicit offline presentation/analysis of a recording; never an implicit live provider. |
| Live | A recently acquired real response on the current owned connection, within the definition's freshness budget. |
| Stale | A formerly acquired observation that no longer meets its freshness/connection requirements. |
| Recorded | An explicitly historical observation from a persisted session, not a current ECU response. |
| Implementation | Whether the native provider/decoder/operation actually exists and performs its promised work. |
| Availability | Whether that implementation can operate with the current adapter, vehicle, data, permissions, and policy. |
| Display preset | A presentation configuration; not vehicle identification, a decoder, a protocol, or a calibration. |
| Integration/catalog | A description or interoperability boundary; only its own implemented behavior earns credit. |

### Stable identifiers

- Product-facing name: **Darbot Tuner**. Diagnostic runtime: **OBD Bot**.
  Component Cargo packages begin `obd-bot-`; the explicitly assigned application/
  CLI package and binary are `obd-bot`. Rust modules use `snake_case`. No new
  component family may silently substitute `darbot-*` for the agreed prefix.
- Ford objects, catalogs, modules, capabilities, and future API/tool namespaces
  retain `fobd`. `fobd` is not a renamed FORScan executable or database.
- Feature IDs in the burn-down are permanent acceptance identities. Do not
  recycle one ID for unrelated work or silently mark a broad row complete after
  implementing one narrow subset.
- Signal IDs use an owning namespace and semantic quantity, such as the frozen
  `obd2.engine_speed`. Human labels, translated labels, PID bytes, and legacy
  uppercase commands are not signal IDs.
- `legacy_command` is an explicit compatibility lookup. Never construct IDs by
  lowercasing UI labels or guessing an uppercase python-OBD command.
- Adapter IDs are opaque and distinguish physical resources. A COM port is a
  selectable transport path, not a stable vehicle identity. Discovery must handle
  re-enumeration without connecting to a different device under an old identity.
- Serial enumeration can expose only a transport candidate, not a verified OBD
  adapter. Unknown peer/brand remains unknown. Distinguish a known outgoing
  Bluetooth peer from a local/incoming SPP listener; two ports must not inherit
  one device's name. Resolve friendly identity/preference from exact native
  PnP/registry peer/container associations, not arbitrary hex substrings,
  hardcoded COM numbers, or another application's cached label. OS metadata
  does not establish protocol/vehicle communication.
- Module identity includes bus, protocol, addressing, and known identity data.
  `PCM`, `BCM`, or a response address alone is not globally unique.
- Vehicle identity is unknown until read. VINs and user profile names are private
  data; labels/presets must never manufacture VIN, year, model, or module presence.
- Recording IDs are generated by the service and resolve only within its managed
  data store. User strings cannot become paths, executable names, or URLs.
- Preserve existing preset/style preference IDs during migration. The definition
  catalog, not visible captions, controls channel selection and persisted names.

### Values, units, and provenance

The first implementation uses numeric `SignalObservation.value` values or null.
Text/enum/bitfield values require an explicitly versioned additive design, not
numeric encodings invented by a UI. Identity strings and DTC codes belong in the
typed diagnostic report.

### Initial projection versus full target observation model

The following table preserves the initial integration baseline, not the current
field inventory. Current additive changes include typed requests, enum/boolean
states, provenance, per-responder generic `module_observations`, and exact native
card pointers. These do **not** complete the full target model or establish
vehicle/calibration qualification. See the current contracts above.

| Dimension | Initial frozen projection | Full target, still separate work |
| --- | --- | --- |
| Value type | `Option<f64>` for signal observations; separate typed diagnostic report | Explicitly typed numeric, boolean, enum/bitfield, text, and applicable structured results with definition-driven semantics; no guessed numeric encodings. |
| Simultaneous scope | One observation per signal ID in the snapshot map | Concurrent observations indexed by actual signal/source/module/bus scope without silent overwrites or loss of responder identity. |
| Identity | Nullable source/module IDs; initial generic headers-off path cannot identify responders | Qualified provider, bus, addressing, module, vehicle/session identity and applicability, with unknown states preserved. |
| Provenance | Frozen raw/time/unit/quality/reason fields | Definition/license revision, request correlation, raw framing, bus/protocol/addressing, timing/cadence/drop information, and derivation chain. |
| Snapshot meaning | Cached selected numeric view, schema `2.0` | A versioned multi-source typed view plus explicit compatibility projections; the version label alone supplies none of the richer semantics. |

The full target requires an agreed additive/versioned representation and real
providers/definitions. It is not satisfied by populating missing fields with
defaults, renaming labels, wrapping another service, or returning one module at a
time under the same key. `CORE-001`, `CORE-008`, and `CORE-014` in the burn-down
retain this distinction; broad semantic parity remains open.

### Definition and observation provenance

Definitions retain source/licensor, revision, applicability, decoder/formula,
unit, expected range where justified, and validation status. Observations must
be traceable to adapter/provider, module/bus/protocol, raw response, definition
revision, and acquisition request. The current frozen DTO exposes only part of
this target metadata; retain available details internally and in documented
recording metadata until an agreed public extension exists.

Unit identifiers are machine-readable, case-sensitive contracts. Retain the
existing identifiers during compatibility, including `degree_Celsius`,
`revolutions_per_minute`, and `kilopascal`. The stored native value/unit are not
rewritten when a user selects metric, US, or source presentation. Display
conversion is explicit, reversible where applicable, and unavailable when the
input unit or quantity is unknown.

Do not conflate:

- commanded equivalence ratio, measured lambda, and measured AFR;
- manifold absolute pressure and boost/gauge pressure;
- GPS, wheel, and vehicle-reported speed;
- adapter supply voltage and independently measured battery voltage;
- sensor values, calculated estimates, display scales, and safe operating limits;
- observed trip/recording statistics and lifetime vehicle counters.

AFR needs a justified fuel stoichiometric ratio and appropriate measured source.
Gauge pressure needs an appropriate atmospheric reference and synchronized valid
samples. Estimates must retain their method, required inputs, uncertainty, and
derived status. An invalid prerequisite produces absence, not a guessed value.

### Time and quality

- Public wall-clock timestamps use UTC RFC 3339 with an explicit zone. Preserve
  acquisition time separately from snapshot generation and export/replay time.
- Scheduling, timeouts, ordering, and elapsed durations use monotonic time
  internally. A changed system clock must not extend an adapter lease or timeout.
- `observed_at` is null when no observation has ever been acquired. Discovery,
  refresh, polling HTTP, and generating a snapshot do not create acquisition time.
- The agreed observation qualities are `live`, `stale`, `unavailable`,
  `unsupported`, `no_data`, `error`, and `recorded`. They are not synonyms.
  Unsupported means the applicable vehicle/definition does not support a request;
  unavailable means the required provider/resource is absent; no-data is an
  actual acquisition with no usable value; an error carries a failure reason.
- Null is the only numeric absence. Zero, negative valid readings, and false
  boolean diagnostic states remain real values. Unavailable does not mean zero,
  and missing readiness is not "ready."
- A stale value may remain visible with its original acquisition time and
  explicit stale state; otherwise show an em dash. Never make it fresh by copying
  it into a newer snapshot.
- Invalid frames, timeouts, disconnects, decoder failures, and dropped samples
  remain observable. They cannot silently reuse the previous live reading.
- UI history appends new real observations, not the same cached timestamp on
  every refresh. Recorded values and observations from a different vehicle/session
  cannot enter current live history.

### Capability and evidence dimensions

`CapabilityDescriptor.implementation` and `.availability` remain independent.
An implemented generic decoder can be unavailable with no adapter; an adapter
visible in discovery can have no implemented enhanced decoder.
`access` identifies read-only operation or policy denial, not a UI permission
obtained from a connected flag. `reason` names the actual missing prerequisite.

The delivery ledger separately records `implemented_source`, `launch_observed`,
and `hardware_qualified` evidence. None implies another. A library may be
implemented in source yet unlaunched; a launch may show only disconnected states;
a hardware-qualified generic PID does not qualify every PID, module, or protocol.

## Native engine and ownership

The reusable Rust engine owns transport discovery, connection, scheduling,
decoding, capabilities, diagnostic reads, and durable storage. The Tauri host,
HTTP server, SDK, future CLI, and future MCP server consume that engine; they do
not implement competing acquisition loops or independent parsers.

Target internal boundaries are semantic models/catalogs, transport providers,
protocol sessions, read-only acquisition scheduling, diagnostics, recording, and
presentation/automation adapters. These may initially live in `obd-bot-core`.
Creating empty crates does not complete them. Any later split retains
`obd-bot-*` naming and a single authority for definitions and error semantics.

Native production execution must not shell out to Python, Java, AndrOBD,
FreeDiag, PowerShell diagnostic scripts, toolbox executables, or a legacy web
service for its vehicle capabilities. A Rust HTTP client pointed at Python is
still a wrapper. An in-process, licensed, qualified J2534 driver boundary is a
distinct future hardware provider, not an external application integration.

### One physical owner

1. Canonicalize a selected physical interface and acquire an exclusive lease
   before opening it. The OS handle/lock and process policy must reject a second
   owner rather than race two command streams.
2. The owner multiplexes all approved telemetry and diagnostic requests.
   `fobd`, UI clients, recording, CLI, SDK, and MCP share this owner.
3. Multiple application windows/clients may share a service. Multiple services
   may not independently connect to the same adapter. Side-by-side legacy/native
   review keeps one disconnected or uses distinct qualified devices.
4. Connection, protocol negotiation, individual requests, cancellation, close,
   snapshot assembly, and shutdown have finite deadlines. Blocked native I/O
   must not monopolize HTTP/Tauri executors.
5. Disconnect cancels queued work, invalidates live freshness/support state as
   appropriate, releases handles, and preserves actionable errors and recordings.
   Reconnecting is not proof of the former vehicle's identity or support bitmap.
6. Adapter disappearance, Bluetooth loss, a manual bus switch, system suspend,
   and process restart cannot leave the application reporting live ECU access.

`state: connected` and `vehicle_connected: true` require a valid actual vehicle
response with identified active adapter/port/protocol state. Merely opening a
port, receiving an ELM prompt, creating an engine object, loading settings, or
answering `/health` is insufficient.

### Acquisition scheduling

- Snapshot operations are bounded cache reads. UI refresh rate is independent of
  acquisition rate.
- `request_observation` enqueues one typed, allowed definition through the owner.
  It never opens a second connection or accepts raw request text.
- Enforce `minimum_interval_ms`, deduplicate concurrent subscriptions, and bound
  queue length, retries, outstanding requests, response size, and per-client work.
- Use fair scheduling and explicit priorities; diagnostic reads cannot starve
  live acquisition indefinitely, and telemetry cannot prevent bounded diagnostics.
- Serialize protocols that require request/response matching. Preserve responder
  identity, request correlation, negative responses, response-pending deadlines,
  and multiframe boundaries.
- Account for bus/module/protocol switching cost. A manual HS/MS switch requires
  an explicit operator state and cannot be advertised as automatic aggregation.
- Record achieved cadence, delayed/dropped acquisitions, and reason. Never
  synthesize samples to satisfy a requested chart/recording frequency.
- Do not allow arbitrary equations, scripts, plugins, or custom PIDs to bypass
  request allowlists, deadlines, ownership, or operation safety policy.

The initial core reports one persistent serial worker with a bounded 16-request
queue, cancellation epochs, 100 ms serial-read slices, and finite budgets of
30 seconds for connection, 1.5 seconds per PID, and 23 seconds for diagnostics.
These are initial implementation limits, not new public method arguments or proof
of hardware timing qualification. Fairness, subscriber deduplication, achieved
cadence, and drop statistics remain separately measured target requirements.

## Native transports and protocols

Physical/link transport, message transport, application protocol, and decoded
signal support are separate capability facts.

| Target | Required actual behavior and boundary |
| --- | --- |
| Serial ELM/STN | Native port discovery/open/read/write/close, bounded initialization and parsing, adapter identity/dialect/protocol probe; OBDLink preferred but other compatible paired serial adapters remain selectable. |
| Bluetooth Classic serial | Use the actual paired serial endpoint or a separately qualified native RFCOMM provider; no hardcoded COM port, automatic pairing, or claim that socket connection is vehicle connection. |
| USB serial | Native OS enumeration, identity, configuration, permissions, removal/reconnect handling; USB branding alone is not protocol support. |
| Wi-Fi/TCP ELM | Explicit user-selected/configured endpoint, finite connect/read limits, response parsing, local-network privacy policy; no unbounded network scan. |
| BLE | Native discovery, selected-device authorization, qualified service/characteristic/session protocol, notifications and disconnect handling; advertising does not establish telemetry support. |
| Native CAN | Real OS/device provider, bus identity, bitrate/FD capability, listen-only capability, timestamps, error/loss reporting; no implicit bridge or transmission. |
| Windows J2534 | Explicit compatible driver/device inspection, in-process typed API, version/capability negotiation, exclusive resource ownership, bounded I/O and cleanup; presence of a DLL is not qualification. |
| Legacy electrical interfaces | Native qualified K-line/J1850/other provider with required timing and electrical hardware; Bluetooth compatibility is not electrical compatibility. |

ELM initialization and protocol selection may configure the adapter to perform
approved reads. They do not authorize arbitrary raw serial commands. Report
adapter errors, `NO DATA`, `STOPPED`, bus errors, malformed lengths, unexpected
responders, and protocol-negotiation failures accurately.

### Generic OBD-II

The native target includes supported-PID discovery and licensed/independently
implemented read decoding for SAE J1979 live data, freeze frames, readiness,
identity, and DTC reads. Mode 01/02 definitions, conversion formulas, bytes, valid
ranges, and responder scope are explicit catalog records, not uppercase string
guesses. A supported bitmap does not create a decoder; a decoder does not prove a
vehicle supports it.

Stored, pending, and permanent DTCs retain their service/type and originating
responder. Descriptions have independent provenance/version and may be absent.
Unknown codes remain codes, not invented descriptions. VIN/CALID/CVN and other
vehicle-information fields require actual validated responses; partial/multiframe
responses cannot produce a complete identity claim.

Read-only Mode 05/06 monitor results are target work with their own scaling,
limits, applicability, and completion semantics. They were unsupported in the
audited AndrOBD baseline and are not inherited merely by matching its other
functions. Mode 04 clearing and Mode 08 controls remain policy-blocked.

#### Initial implemented generic source scope

The current core handoff implements 18 numeric Mode 01 definitions, supported
pages `00`/`20`/`40`, and connection validation requiring an actual positive
supported-PID response plus negotiated `ATDPN` protocol. Additive definitions
include `obd2.engine_runtime` (`RUN_TIME`, `second`, time since engine start) and
`obd2.barometric_pressure` (`BAROMETRIC_PRESSURE`, `kilopascal`, absolute
barometric pressure). The source definition list remains authoritative.

Actual diagnostic read paths are Mode 01/PID 01 readiness; Mode 03 stored,
07 pending, and 0A permanent DTCs; advertised Mode 09/PID 02 VIN, 04 calibration
IDs, 06 CVNs, and 0A ECU name after support discovery; Mode 01/PID 1C compliance
and 51 fuel type; and actual `ATI` adapter description/`ATRV` adapter voltage.
Unsupported/failed advertised reads remain partial results with errors.
DTC text descriptions remain null; no description dictionary has been copied.

ELM/STN protocol codes 1 through 9 are negotiated and delegated to the adapter's
firmware. This is native Rust serial/OBD acquisition, **not** a native J1850,
K-line, CAN physical stack, arbitrary ISO-TP stack, or UDS implementation.
Normal operation disables headers, so responder/module identity is normally
unknown. Parser support for optional headers/numbered frames/partial responses
does not qualify multi-module topology. No Mode 02/05/06, manufacturer-enhanced,
or real-hardware acceptance follows from this bounded source scope.

### Legacy and manufacturer diagnostics

FreeDiag's real layered L0/L1/L2/L3 engine and public library behavior are
comparison requirements: device lifecycle, transport flags, connection/session
timing, callback/result ownership, errors, message framing, read-only requests,
and bounded cancellation. Native Rust interfaces need semantic coverage, not an
unsupported claim of C ABI compatibility or a subprocess AIF wrapper.

ISO 9141, ISO 14230/KWP2000, J1850 PWM, and J1850 VPW need individually qualified
providers and vehicle coverage. Volvo tables/protocols and VAG source need their
own licensed definitions and real read-only implementation. VAG CLI help is not
a functioning VAG workflow. FreeDiag's null CAN callback table supplies no native
CAN implementation.

Dyno/road analysis is an explicitly estimated offline/read-only feature. It must
name measured inputs, mass/drag/grade assumptions, units, uncertainty, and the
limits of OBD sample cadence. It must not prescribe or automatically trigger an
unsafe road test or invent torque/power when prerequisites are missing.

### CAN workbench

The native target is an actual read-only CAN workbench, not buttons that launch
cataloged tools:

- Discover actual providers/interfaces and distinguish classical CAN and CAN FD,
  bus state, timestamps, receive-only capability, frame flags, and drop counters.
- Receive/filter/search frames with bounded buffers, rates, retention, and loss
  accounting. Preserve bus/channel, arbitration ID, standard/extended ID, DLC,
  payload length, flags, and original timing.
- Capture and inspect documented native formats plus explicitly implemented
  candump/CSV/ASC/PCAP interoperability. A format name is not a working importer.
- Provide offline synchronization, log comparison, frame-rate/change analysis,
  signal plotting, and source-linked bookmarks without changing original data.
- Import licensed/user-authorized DBC/KCD definitions with byte order, signedness,
  scaling, multiplexing, ranges, units, and provenance. Never execute embedded
  arbitrary code or silently discard unsupported definition semantics.
- Implement bounded ISO-TP reassembly/addressing/flow control and read-only UDS
  services separately from raw CAN receive. A CAN adapter alone implies neither.
- Treat J1939 PGN/SPN decoding/address semantics as a separate qualified catalog
  and transport capability, not generic OBD-II.
- Keep MCU boards, firmware, physical gateways, RF tools, and third-party language
  libraries in a truthful reference/provider inventory. Catalog membership cannot
  claim their functionality in Darbot.

Passive frame reception emits no application frames. Approved diagnostic reads
may transmit only the protocol-defined, allowlisted requests and necessary
transport control frames. Arbitrary frame injection, on-bus replay, fuzzing,
man-in-the-middle forwarding, actuator control, and flashing remain blocked.
Offline replay of a recording is not replay onto a vehicle bus.

## `fobd` Ford scope

The detailed comparison remains [the Ford delivery plan](..\fobd\FEATURE_PARITY.md).
Its Python availability statements and historical manual-write behavior do not
establish native implementation or authorize writes in this Rust target.

The native read-only target includes:

1. Honest generic PCM/emissions capability, identity, topology, and DTC scope.
2. Qualified bus/module discovery with physical/functional addressing,
   HS-CAN/MS-CAN switching facts, transport timing, and bounded module scans.
3. Versioned Ford PID/DID/DTC definitions with platform/year/strategy/module
   applicability, raw/scaled provenance, and per-module availability.
4. Multi-module scheduling, actual achieved cadence, errors, and explicit
   unavailable BCM/body/chassis channels when no provider/definition exists.
5. Read-only profile creation, cache invalidation, authorized configuration
   read/backup/diff, and original-identity preservation.
6. Separately qualified ISO-TP/UDS, J2534, K-line/J1850, and any Ford OBD-I track.

An audited experimental Focus decoder covers nine signals from six CAN IDs.
It is not general Ford coverage and does not qualify Explorer ST, Raptor, BCM,
HS/MS switching, or arbitrary Ford enhanced PIDs. EEC-IV/V OBD-I needs distinct
connectors, electrical/provider qualification, and a tested vehicle/procedure
matrix; ordinary Bluetooth ELM support does not supply it.

Read-only tests/monitor reads need individually reviewed non-actuating semantics.
DTC clearing, output control, service procedures that alter vehicle state,
configuration writes, PATS/security access, and firmware programming remain
visible roadmap scope but blocked pending a separately authorized safety design.
Private FORScan catalogs, protected security algorithms, or calibration data may
not be copied, inferred as available, or accessed through application automation.

## Holley scope

The reference SKUs and source boundaries remain
[the display parity ledger](..\dashboard\DISPLAY_PARITY.md).
Eight Holley-referenced layouts and an RFCOMM connection are not a Holley decoder.

The 558-498 Sniper 2 module is BLE and connects through the documented CAN 1 M8
path. Native support requires an actual device, a lawful/reusable protocol
source, service/characteristic definitions, session behavior, message decoding,
units/provenance, failure handling, and read-only hardware qualification.
Do not invent UUIDs, handshakes, frame IDs, or test telemetry.

CAN/M8 product compatibility, BLE support, serial Bluetooth support, and individual
ECU generations remain separate facts. GPS speed needs a real GPS source.
Sniper 1, Sniper 2, HP, Dominator, and Terminator families cannot inherit coverage
from one another or from matching display dimensions. Tuning/wizard/configuration
and other vehicle-changing functions are separately blocked target work, not
implicitly implemented or silently removed from scope.

## Durable recording, export, and replay

The frozen recording methods must perform real native storage work:

- Persist versioned session metadata and ordered snapshots in a documented
  machine-readable format. SQLite, JSON, or JSONL storage can satisfy the initial
  contract; the implementation must publish its actual schema/format version,
  transaction/durability behavior, and migration rules.
- Use service-generated IDs, controlled per-user directories, safe filenames, and
  bounded file/session/query sizes. Reject traversal, unexpected paths, symlink
  escapes, and malformed/incompatible recording input.
- Acquire an OS-backed mutation lease for the managed recording data directory.
  A second independent core must not write/finalize the first core's sessions or
  run crash recovery against an active owner. Multiple clients share the owning
  service; separate development instances need distinct managed data directories.
- Convert public unsigned counts/intervals through checked signed SQLite integer
  boundaries. Reject overflow and corrupt negative stored counts; never wrap,
  silently truncate, or change the frozen `u64` DTO contract to satisfy a driver.
- Starting succeeds only when the session is established in the store. Stopping
  flushes/closes durable state and reports failure instead of unconditional success.
  `sample_count` is the documented count of persisted snapshots, not a generated
  number of expected samples.
- Preserve original snapshot/acquisition times, values/nulls, units, quality,
  provider/module identity, supported scope, errors, and known definition revision.
  A disconnected snapshot may be recorded honestly; recording does not make it
  measured vehicle telemetry.
- Bound intervals and resource use. A requested frequency cannot manufacture new
  acquisitions. Distinguish recorder cadence from actual signal acquisition.
- Handle disk-full, permissions, interruption, truncated/corrupt input, and crash
  recovery with explicit session state and recoverable data. Do not overwrite
  previous sessions or silently claim that buffered data reached disk.
- Reading/listing/exporting sessions never opens a transport. Large sessions need
  bounded access/export; the initial vector/string-returning API must enforce
  documented limits until a coordinated streaming extension exists.

The initial store uses canonical lowercase UUID v4 recording IDs; clients treat
them as opaque. Malformed IDs are invalid input. A well-formed absent ID returns
HTTP 404 with the agreed core `unavailable` error and a recording-specific
message, not a silently introduced `not_found` enum. The current core owns
recorder termination on explicit disconnect or transport loss; the host must not
create another recorder or independent shutdown path.

The current source store uses SQLite migrations, WAL, `FULL` synchronous mode,
and independent query-only readers in consistent read transactions for offline
list/load/export. Reported bounds are 10,000 snapshots or 64 MiB per session and
10,000 descriptors. Unchanged cached observations are deduplicated, including
clock rollback; no nominal interval creates new vehicle samples. These are source
implementation facts, not disk-failure/recovery or real-vehicle qualification.

CSV export has a documented schema containing session/signal identity,
acquisition time, source/module, value, unit, quality, and reason, with raw
provenance when stored. Use deterministic column ordering, UTF-8, proper quoting,
invariant numeric formatting, and empty values for absence. Neutralize
spreadsheet-formula interpretation in user-controlled text without corrupting
numeric values or exported measurement semantics.

Replay is visibly recorded/offline, supports actual stored time order and time
axis, and never starts or reuses live polling. A replay projection may mark an
actual historical sample `recorded` while retaining its captured quality in the
record. Missing/error samples must not become valid recorded numbers. Seeking,
pause, speed, and graph navigation do not rewrite original timestamps or mix
samples with a live session.

AndrOBD `.obd` files are Java-serialized recordings, not JSON or a native recording
format. Any future migration importer must document supported versions, licensing,
bounded parsing, and fidelity; unsafe arbitrary Java object deserialization or
launching AndrOBD earns no native importer credit. FreeDiag's 19 plaintext
simulator `.db` files are protocol fixtures, not a SQL database or real vehicle
captures; label any compatible offline inspection accordingly.

## Diagnostic report behavior

`read_diagnostics` runs only approved bounded reads through the existing owner.
It reports independently obtained identity, readiness, and stored/pending/
permanent DTC scope. A partial failure does not erase successful results and does
not imply unsupported modules were scanned.

Required behavior:

- Distinguish no connection, unsupported service, no data, decode error, timeout,
  partial response, and an actual empty DTC result.
- Preserve responder/module and service/category for each code/result; a generic
  emissions response is not an all-module report.
- Readiness has explicit monitor applicability, support, completion, ignition/
  cycle scope when available, and unknown states. Unknown is never "pass."
- Vehicle information contains only actually read identity plus explicit missing
  field reasons. A manufacturer label inferred from a preset is not diagnostic
  identity.
- Errors identify the failed read/scope without exposing sensitive raw logs by
  default. Keep report time distinct from individual acquisition times.
- A UI never replaces typed partial results with "diagnostics successful" merely
  because the HTTP request returned 200.

The initial nested diagnostic DTO is the agreed wire refinement above. Future
per-module reports, freeze-frame/monitor detail, and arbitrary text signal values
are additive contracts, not reasons to guess JSON fields.

## Desktop, browser, and display behavior

The native destination is Tauri with the native Rust service. The browser uses
the identical native-origin assets/API. WinUI and Flask remain migration
baselines, not hidden runtime dependencies or the new architecture.

Preserve and then qualify the existing presentation WIP:

- Eleven presets: `fobd`, 2020 Explorer ST, 2017 Raptor, and eight referenced
  Holley SKU layouts across five size families.
- Sport, Tech, Classic, and Minimalist styles.
- Numeric/radial widgets, discovered-channel selection/visibility, metric/US/
  source units, preference persistence, and expanded instrument view.
- Bounded 120-point real-observation history and observed minimum/maximum;
  these are neither durable recording nor lifetime vehicle statistics.
- Canonical `data-sensor-path` bindings and the explicit definition-driven legacy
  projection; no hardcoded sample values or synthetic running-app injection.
- Distinct service, adapter, vehicle, stream, signal, and recorder state. A
  successful service request cannot turn the vehicle indicator green.

Complete target UI parity also requires:

- Adapter/provider selection, actionable connection progress/errors, explicit
  transport/protocol scope, and recovery after removal/disconnect.
- Signal search, applicability/units/raw provenance, selected-source identity,
  freshness, and supported-versus-unavailable distinctions.
- Read-only diagnostic pages for identity, readiness, freeze frames, monitor
  results, per-category DTCs, and partial errors.
- Durable recording management, CSV export, explicit replay/seek/time axes, and
  side-by-side graph analysis using actual recordings.
- Additional chart/gauge types, configurable warning thresholds/shift
  indications, status indicators, measured/target comparisons only with valid
  source semantics, and documented peak/reset scope.
- Editable layouts/position/size/ranges/precision, safe import/export, and
  persistence independent of vehicle/adapter settings. A display range is not a
  vehicle limit; alarms must show unknown when their source is unknown.
- Day/night behavior, an explicitly mirrored HUD mode, keyboard/navigation
  accessibility, readable focus/contrast, DPI/resizing/compact viewport behavior,
  and graceful missing-font/asset/locale handling.
- Full-viewport fit across every native tab at the current acceptance sizes
  1440 x 900, 1280 x 720, and 980 x 640, with consistent OCR-A-oriented local
  typography. No page or panel scrollbar is the requested outcome. Compact and
  reflow content where appropriate; move additional relevant content to
  navigable full-viewport cards when necessary. Do not satisfy this by global
  zoom/scaling, offscreen controls, or hiding/clipping information. All content
  and actions remain reachable, including keyboard-accessible card navigation,
  after tab/preset changes and resize. Legacy scrolling is baseline behavior,
  not completion of this new native fit requirement.
- Localized UI strings, signal descriptions, DTC descriptions, number formatting,
  and fallback behavior with stable untranslated machine identifiers/units.
- Real GPS/inertial/auxiliary inputs only through qualified providers. Device
  discovery or a plugin manifest is not a working sensor.

Reference vendor artwork, firmware, and proprietary visual assets must not be
copied. Screenshots compare original functional layouts, not vendor endorsement.
Android/native-mobile delivery is a separate packaging/provider qualification
track; a desktop Tauri build does not automatically replace AndrOBD's Android app.

### Initial UI implementation limits

The delivered presentation source supports the frozen numeric/single-scope
projection, not the full typed multi-source target above. Nullable module/source
fields remain unknown; no enhanced Ford/Holley binding or cross-source fusion is
created by a preset.

Initial replay is manual stored-snapshot selection by range, sample number, or
nearest stored timestamp. It is not timed autoplay or interpolation. History is
rebuilt only from actual stored observations through the selected index, bounded
to the existing 120-sample view. Full playback speed/pause automation and chart
analysis remain open target work.

Runtime identification uses a startup `/health` check. After a service/runtime
replacement or an initial health-check failure, reload the page to identify the
runtime again. The first release's local font stack included ClippyFlow and
OCR-A. The responsive follow-up makes OCR A Extended/OCR-A primary across
controls, reports, tables, code and SVG, with local monospace fallbacks. No font
files are bundled, so the chosen face depends on installed fonts; the new stack
still requires fresh native review.

There is no active Python mode. Its baseline source is inert under
`purgatory/python-service`. Native manual reads use returned typed definitions
through `/api/v1/signals/query` or `/api/v1/fobd/query`. Unimplemented
CAN/Holley/external-launch/vehicle-changing actions retain explicit capability
reasons; a visible control does not establish functionality.

## CLI, HTTP, Rust SDK, and MCP

All interfaces share semantic objects, capabilities, safety policy, and the same
owner. They must not acquire more vehicle access than the desktop UI.

### CLI

The target is a native Rust command surface for adapter listing, connection
information, capabilities, definitions, snapshot/explicit observation, diagnostic
reads, recording start/stop/list/show/export, and offline replay inspection.
Commands provide machine-readable JSON as well as readable output, meaningful
nonzero failures, finite execution, cancellation, and no fabricated defaults.

The frozen startup contract includes `--headless`; the current host integration
also reserves `--port` for side-by-side/local-service use. Additional command
spelling/help is published with implementation rather than invented in SDK
documentation. Either an in-process core or an explicit authenticated local
service client is valid; spawning an external diagnostic application is not.
Inspection commands cannot silently create a second owner.

### HTTP

The current native route table above is authoritative. Collections return direct arrays of
core DTOs, not inconsistent route-specific wrappers. Successful model responses
use the agreed snake-case schema. HTTP failure bodies preserve top-level
`code` and `message`; compatible `error`/`status` aliases may be additive.

The host documents actual status-code mappings and limits. Clients inspect the
structured code, not human error text. Invalid input, policy denial, disconnection,
unsupported scope, missing provider, timeout, and I/O failure remain distinguishable.
Partial diagnostic reports remain HTTP 200 with explicit per-operation errors;
that response is not a declaration that all diagnostic reads succeeded.
Unknown routes and identifiers cannot fall through to success or return the UI
HTML as if it were a valid JSON diagnostic response.

Schema-1 routes are no longer served. Native clients preserve quality, valid
zero, missing data, provenance and connection errors. No uppercase PID-name
guessing, second decoder, fetch monkey patch or independent legacy polling loop.
`/health` concerns native service health, with vehicle state separately named.

The HTTP API path version `v1` is not the snapshot schema version `2.0`.
`request_observation` is exposed through `POST /api/v1/signals/query` with a
`signal_id`. Only catalog-defined reads are accepted. Additional topology,
protocol streaming or replay-control routes require coordinated additions and
documented limits; they must not be inferred from the HTTP manifest.

### Rust SDK and extensions

`obd-bot-core` re-exports `ObdBot` and public model types. Rust applications can
perform real operations without a UI or Python runtime. Published documentation
must state blocking behavior, sharing/thread-safety, ownership, serialization,
error codes, timeouts, cancellation, and lifecycle/drop semantics.

The current error-code vocabulary is `invalid_input`, `unavailable`,
`unsupported`, `disconnected`, `timeout`, `policy_denied`, and `io_failure`.
Changes to that public vocabulary follow the same compatibility review as DTO
changes. Expose actual supported operations and versioned definitions, not an
interface whose only implementation returns canned unavailable/success results.

Custom PID/definition import and future plugins use a restricted declarative
conversion model with validated bounds, byte extraction, units, applicability,
license, and operation class. No arbitrary `eval`, unrestricted executable
plugin, raw write bypass, unrestricted filesystem/network access, or second
serial owner. MQTT publication, GPS, and inertial extensions need actual native
provider behavior plus explicit consent/configuration and security limits.

### MCP and bot

The current MCP description is manifest-only; it is not a server implementation.
Native completion requires an actual MCP transport and lifecycle, initialization,
tool discovery, typed schemas, tool invocation, cancellation/timeouts, structured
errors, and end-to-end execution against the same Rust engine.

Target tools cover read-only capabilities, adapter/connection information,
definitions/snapshots, diagnostic reads, recording/export/analysis, and explicit
offline replay. Future Ford tools retain the `fobd` domain. Tool names/versions
are published with the implementation, not inferred from package or route names.

A bot may summarize supported data, explain failures, inspect recordings, and
propose diagnostic plans with evidence. It may not hallucinate unavailable PIDs,
declare diagnosis from missing data, expand its own permissions, or infer vehicle
write authorization from a chat/development request. Prompts, imported logs, and
definition text are untrusted data and cannot authorize commands.

## Failure, safety, and privacy

### Failure semantics

| Condition | Required result |
| --- | --- |
| No discovered adapter | Empty discovery plus honest availability reason; no fake adapter or hardcoded port. |
| Port visible but no vehicle response | Not vehicle-connected; retain adapter/protocol attempt and actionable failure. |
| Another owner holds the interface | Bounded refusal; no force-close of another application or competing connection. |
| Unknown signal/recording or malformed input | Structured invalid-input/not-found behavior; no path interpretation or default data. |
| Implemented request unsupported by vehicle | Explicit unsupported observation/result; distinguish from missing native implementation. |
| Empty/negative/malformed response | Preserve actual no-data/protocol/decode error; no reuse as fresh telemetry. |
| Adapter timeout/disappearance | Finite failure, invalidate freshness, cancel queued work, retain error/recoverable state. |
| Partial diagnostic read | Preserve available scoped results and per-operation errors; no all-module completion claim. |
| Recording/storage/export failure | Explicit state/error and persisted count; never announce a missing or incomplete export as success. |
| Missing manufacturer catalog/provider | Explicit unavailable/blocker; do not extrapolate generic values into enhanced channels. |
| Forbidden operation | `policy_denied` before transport dispatch, including imported/plugin/bot requests. |
| Corrupt/incompatible replay | Bounded parse error and no vehicle I/O; no fabricated recovery samples. |

Logs are structured and actionable, with bounded rate/size, request correlation,
provider/operation identifiers, and redaction. Source exceptions, byte dumps,
tokens, VINs, device addresses, and user filesystem paths are not automatically
included in public errors. Logging itself must not hang acquisition.

### Read-only policy

Read-only means no vehicle-changing action, not "no bytes ever transmitted."
Standard allowed read requests, protocol initialization, and required flow
control may transmit only their reviewed protocol traffic. A raw `send` button
or user custom formula is not a read-only operation.

Block DTC clearing, actuator/output control, configuration writes, security/key
operations, firmware/calibration transfer, arbitrary CAN injection, on-bus replay,
fuzzing, and vehicle-changing service/test routines at every dispatch boundary.
Keeping those features in the roadmap is not permission to execute them.

A future safety design must be separately authorized and capability-specific.
It needs legal/user/vehicle authorization, exact applicability, qualified
hardware, exclusive lease, preconditions and power/vehicle-state checks, a
reviewable plan, per-operation human confirmation, bounded cancellation/deadman
behavior, immutable audit, verification/read-back, and recovery where applicable.
Security and flashing require distinct licensed-provider/data and hardware-in-loop
programs. A development request, installed driver, connected vehicle, or generic
confirmation cannot bypass this gate.

### Local service and data privacy

- Bind loopback by default. Validate hosts/origins and local authorization for
  connection, recording, and other state-changing service operations. Rate-limit
  I/O-triggering reads as well as writes to application state.
- Do not enable wildcard cross-origin access, arbitrary remote access, shell/
  process execution, or unrestricted file-serving/import/export paths.
- Tauri loads the native service origin with a restrictive permission/content
  policy; remote pages cannot obtain native filesystem or adapter privileges.
- Any future remote access/MQTT upload is explicit opt-in with authentication,
  transport protection, least privilege, and a documented exposure model.
- Store recordings/profiles per user, document retention/delete/export controls,
  and protect identity, location, VIN, Bluetooth identifiers, and raw traces.
- No automatic cloud upload, analytics, dependency downloads, Bluetooth pairing,
  or third-party diagnostic invocation during normal acquisition.
- Importers and extensions treat all strings, archives, paths, formulas, and
  recorded content as untrusted. Enforce size/version limits and avoid unsafe
  deserialization and spreadsheet injection.

## Licensing, packaging, and migration

AndrOBD and FreeDiag include GPL code/data. A source comparison is not permission
to copy that material into a differently licensed native implementation.
Record per-source license/revision and any required notices/distribution terms.
Choose independent standards-based implementation or an explicitly approved
compatible licensing path; do not silently link/copy GPL components or proprietary
definitions. User-imported data retains its own provenance/license.

The reference catalog's 218 unique URLs do not provide those projects' sources,
licenses, runtimes, hardware, or vehicle qualification. Tool installation and
process execution are separate application-management operations; neither earns
native CAN/diagnostic credit. Preserve acknowledgments without embedding vendor
databases, logos/artwork, firmware, or private calibration/security material.

### Separate offline firmware analysis

The semantic-decimation artifact target is
`artifacts\JR3T-14G381-AY\SyncMyRide`, with ignored analysis output under
`artifacts\syncmyride-analysis`. This is a separate read-only extraction,
classification and hash-verification exercise, not a request to prune the public
runtime contract or change telemetry semantics for layout.

Extracted QNX images, boot images, helpers, version material and APIM DID metadata
are not native providers, qualified definitions, or reusable product assets merely
because they can be inspected. Do not copy firmware data into the product, execute
helpers/images, flash a module, register an integration, or infer vehicle coverage
from this analysis. Hash verification is not license, safety, or hardware
qualification. Any future lawful reusable definition/provider path needs its own
provenance, authorization, implementation and scoped validation.

Packaging targets:

1. Reproducible locked Rust workspace with `obd-bot-*` component packages, the
   assigned `obd-bot` application/binary, a native reusable core, native headless
   service, and genuine Tauri desktop host.
2. Primary Windows native release with explicit OS/architecture, WebView2/runtime
   prerequisites or supported bundling, serial/driver permissions, and verified
   install/start/stop/uninstall behavior. Tauri does not require the WinUI/.NET
   host or Python at runtime.
3. Embedded/shared versioned assets served from the native origin in desktop and
   headless mode, without relying on a developer checkout or npm dev server.
4. Consistent product/build/API/schema versions, release notes, artifact hashes,
   provenance/notices/SBOM, and documented signature/update policy. Coordinate
   existing Python/MCP/WinUI version declarations when publishing a shared release.
5. Managed per-user data directories and migrations that preserve previous
   recordings/preferences and never silently delete WIP or overwrite unrelated
   application data.
6. Explicit platform matrix. Linux/macOS, Android/mobile, BLE, CAN, J2534, and
   device-driver availability require their own builds/launches/qualification;
   a portable Rust type or Tauri dependency is not cross-platform parity.

Bring existing implementations and assets forward without stashing/discarding
working changes. Baseline external integrations may be documented during
migration, but must not be rebranded as the native runtime or used to satisfy
missing implementation rows. Deprecation/removal follows a measured native
replacement or an explicitly documented unresolved scope decision.

## Validation and release evidence

Use the smallest relevant existing build/lint checks and genuine launch probes.
Do not add fabricated telemetry fixtures, scripted vehicle behavior, or new test
files as implementation evidence for this delivery. Compilation validates source
integration; it cannot establish protocol correctness or hardware compatibility.
Future decoder/transport validation can use licensed, sanitized real traces with
documented provenance and separate hardware-in-loop records.

Every claimed native outcome needs:

- A feature ID, source revision/files, actual implemented scope, limitations, and
  reproducible command/build artifact where relevant.
- A launched native process/service identity, version/revision, origin, observed
  request/response or UI action, time, and honest connection state.
- For UI review, actual screenshots of the launched applications side by side at
  comparable viewport/theme/state, with filenames/paths recorded in the ledger.
  A design mockup, vendor image, disconnected screenshot, and live capture are
  labeled differently.
- For hardware qualification, exact adapter/provider/firmware, bus/protocol,
  vehicle/year/module where authorized, definition version, operation, times,
  actual changing observations/raw correlation, failures, and safety scope.
- Explicit negative/missing-data behavior and a clear statement of what was not
  exercised. Failure to connect is evidence of a failed attempt, not ECU coverage.

The integration owner performs launches/screenshots and supplies evidence for the
burn-down. Concurrent legacy/native windows must not concurrently open the same
physical interface. Screenshot review validates composition, bindings, persistence,
states, and workflow, not manufacturer protocol coverage. No row advances to
`hardware_qualified` without the scoped real-hardware record.

### First integrated release review boundary

The integration owner launched the actual Rust/Tauri release on
2026-11-02T03:12:51Z and reviewed its owned WebView2 target and ten real HTTP
observations. The dashboard, diagnostics, and empty recordings views plus all
eleven presets were observed at 1440 x 900, with no reported horizontal overflow,
console errors, or external resources. Saved native captures were compared with
the actual legacy baseline; exact artifact/process/hash evidence is in the
burn-down.

This verifies a genuine native launch and disconnected presentation/API behavior,
not vehicle reads or nonempty replay. All 18 observations were null/unavailable,
supported IDs were empty, diagnostics returned explicit HTTP 409/disconnected,
and no recordings existed. Native adapter enumeration returned two generic
Bluetooth serial labels with neither preferred, losing the legacy-observed
OBDLink identity. That discovery/ranking acceptance remains open until an exact
native metadata fix is rebuilt and observed in a fresh release. The first
release's screenshots/hash cannot qualify a later unlaunched fix.

The subsequent native metadata fix and actual standalone discovery probe passed
without opening a port. That is source/metadata evidence, not proof the running
release is corrected. The user accepted the initial look and then requested
all-tab responsive fit/card navigation with no scrollbar; first-release
horizontal-overflow checks do not qualify that stronger requirement. The combined
core/UI release must be rebuilt and reviewed at all three acceptance sizes.

The viewport-card source handoff is ready with syntax/lint and baseline-ID checks.
It moves existing DOM into named views and content pages, with generic expand/
exit, schema detail/return and focus restoration. It does not change signal
definitions, DTOs, bindings, or acquisition. New source readiness does not replace
the fresh all-view/all-content/expanded/schema runtime audit.

## Known initial contract limits and coordination risks

1. The frozen numeric observation cannot represent text/enums or every monitor
   structure. Do not guess encodings; agree an additive/versioned value model.
2. A snapshot map keyed only by signal ID can hold one selected observation per
   signal, not several simultaneous module/source instances with the same ID.
   Preserve the internal `(signal_id, source_id, module_id)` identity; design a
   compatible multi-source projection before broad aggregation. Do not silently
   overwrite one module with another or rename existing canonical signals.
3. The required DTOs do not yet expose all target definition revisions, monotonic
   timing, bus/addressing, request correlation, achieved cadence, and provenance.
   Requirements remain open until an agreed public/storage extension covers them.
4. Diagnostic nested types, error-envelope aliases, and enum spellings require
   explicit core/host/UI agreement. Missing details must not be invented by the UI.
5. `supported_signal_ids` means support actually established for the current
   session/scope, not every compiled definition or a restored bitmap from a
   different vehicle.
6. `RecordedSession`/CSV return whole values in the initial API. Bound memory and
   file size now; coordinate streaming/pagination without silently changing it.
7. Observation/replay controls, CLI command groups, MCP, manufacturer catalogs,
   CAN/legacy providers, and mobile packaging are not supplied by the initial
   method/route list. Their absence remains visible in the burn-down.
8. Earlier Python/manual-operation comparison documents are historical baseline
   evidence, not current native authorization or native availability proof.
9. Missing reusable manufacturer definitions and absent hardware are real
   blockers. No amount of framework work, linking, code compilation, or layout
   polish may be used to replace them with invented data.
10. The initial generic ELM path uses headers-off responses. Without an actual
    responder address, `module_id` remains null; do not infer PCM/module identity
    or claim per-responder aggregation from a merged generic response. Header/
    addressing retention is required before that scope can be qualified.
11. Distinguish application and component naming: the host owner's explicit
    assignment requires package/bin `obd-bot`; component crates use `obd-bot-*`.
    This documented application exception is not an implementation defect.
    Any future rename must be coordinated with root scripts/CI; historical
    validation commands must remain accurate.
