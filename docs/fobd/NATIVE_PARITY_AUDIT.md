# Native FOBD coverage audit and remaining requirements

Audit started: 2026-11-02; rechecked 2026-11-03. Scope: the current Rust `obd-bot` / Tauri runtime,
the preserved Python baseline, Ford transmission and body status, and the
natural-language status request. This is an evidence ledger, not a release gate
or a claim of FORScan parity. A source implementation, a passing unit test,
and a successful read from one vehicle are different evidence classes.

## Answer to the parity question

**Darbot Tuner does not have full FORScan parity.** The native baseline has real
generic OBD-II reads, generic identity/readiness/DTC operations, recordings,
replay, display conversion, and schema-backed widgets. Those do not establish
Ford module discovery, transmission/BCM coverage, configuration/programming,
or a native NLWeb/MCP server.

The official [FORScan product description](https://forscan.org/home.html)
includes network discovery, module-specific diagnostics/data, tests, service
procedures, and Windows configuration/programming. The
[edition comparison](https://forscan.org/comparsion.html) distinguishes those
functions and transport support; it does not imply that every function exists
for every vehicle. The [module registry](https://forscan.org/modules_list.html)
includes BCM, TCM, APIM, door, lighting, instrument, transfer-case and other
module families. It is not a list of modules proven present on this Raptor.

The [documentation index](https://forscan.org/documentation.html) still describes
the version 2.x Windows manual as incomplete. Its linked 1.3.x guide is useful
historical UI/transport context, not evidence of current version-specific APIs.

## Source-backed baseline

The table below describes the initial audit, not the latest file layout.
The removed native compatibility status selector was not preserved by the later
asset/model migration. The 2026-11-03 increment restores cached status selection
in `crates/obd-bot-core/src/analysis.rs`, exposed by `/api/v1/analysis/status` and
connected to the status-question UI. It explicitly reports deterministic fact
selection, missing implementation/qualification, exact observation pointers and
no new vehicle queries. It is **not** Microsoft NLWeb, an LLM, or full module
translation. Older references to `compat/status_query.rs` below are history.

The same increment fixes an actual double-throttling defect: the scheduler used
request-start deadlines but `observe_owned` used response-completion freshness
as a second rate limiter, skipping due RPM/speed requests. Both now use request
start. UI cache polling also uses start-to-start timing, and unchanged native
definition indexes are reused. Requested 200 ms intervals remain targets, not
measured factory-gauge parity.

Opt-in enhanced acquisition is now implemented natively: selectable sourced
catalog IDs, one serial owner, generic-traffic fairness, suspension of individual
rejected/unanswered requests, automatic clearing on disconnect, and the existing
per-responder cache/widgets/recorder. No stream starts merely from selecting a
vehicle display. NRC 31 is a scoped `request_rejected`, not proof that all
transmission data is unsupported. Full module discovery and missing Ford
definitions remain open.

The preserved drive session `9de65ee4-2bb3-4e1d-af67-3b54790030c1` has 352 snapshots
from 08:16:44 to 08:22:57 Pacific on 2026-11-03. Logging stopped on loss of vehicle
responses. It contains 344 non-null RPM and 344 speed observations and no numeric
Ford transmission/BCM samples; all enhanced query counters were zero in that
installed revision. Median cached age at recording was RPM 181 ms / speed 189 ms;
95th percentile was 454 / 451 ms. These are cached ages, not complete sample-rate
or paint-latency measurements. Native responder-aware recording analysis is now
available at `/api/v1/recordings/{id}/analysis`; no shift-quality diagnosis can be
recovered from transmission samples that were never acquired.

| Requirement | Native evidence at audit start | Work and proof still required |
| --- | --- | --- |
| Responsive RPM/road-speed gauges | `obd-bot-core/src/signals.rs`, `engine.rs`, `protocol.rs`; frontend polling in `static/script.js` | Measure acquisition, serial round-trip, scheduling, snapshot-delivery and paint delays separately. Verify achieved cadence and bounded slower-signal fairness on real hardware; animation cannot create measurements. |
| Full transmission context | Generic RPM, speed, load and throttle exist; enhanced gear/temperature widget slots were unbound | Verified vehicle/strategy/module-specific definitions and addressing for actual/commanded gear, fluid temperature, converter state/slip, shaft speeds, shift event/timing/status and drive mode; raw replies and scoped hardware proof for each. |
| Shift-quality assessment | No implemented assessment or high-rate transmission event source | Sufficient synchronized real signals, explicitly defined event boundaries, observed sample resolution, uncertainty and qualified interpretation. Do not infer gear or healthy shifting from RPM/speed alone. |
| Actual module topology and vehicle profile | `compat.rs::fobd_topology_payload` exposes a clearly labeled generic logical powertrain projection; physical address is null | Physical module identity, request/response IDs, bus, strategy/calibration identity and bounded discovery evidence. Keep a logical projection distinct from discovered PCM/TCM/BCM. |
| Full BCM/body/chassis status | `compat/projections.rs` explicitly marks BCM and raw CAN providers unavailable | Qualified bus access, validated module definitions, door/lock/light/window/wiper/tire/status decoding, native enum/bitfield translation and real per-module readings. An unavailable-provider object is not module coverage. |
| All signals represented by flipcard live tiles | Shared live views expose reported paths, source timestamps/quality and schema backs; all-datastream view includes current generic observations | Add actual enhanced observations and provenance to the same pipeline; each missing provider must remain visible as missing. Tile presence does not implement a decoder. |
| Natural-language status | Historical fake model integration was retired; the implementation described below now selects cached facts natively | Verify deployed endpoint behavior; expand the bounded vocabulary and supported module facts as real definitions arrive. No diagnosis, full module status, or remote model is implied. |
| General ISO-TP/UDS, Ford HS/MS-CAN and J2534 | `Engine::capabilities()` declares these unimplemented at baseline; ELM response normalization is narrower than general transport | Native typed transport/session operations, measured timing, response-source identity, bus selection and adapter/vehicle qualification. Do not infer support from an OBDLink name. |
| Per-module DTCs and descriptions | Native generic Modes 03/07/0A only; no complete description dictionary | Module-specific reads/status semantics, applicable definitions and provenance. Generic codes are not an all-module scan. |
| Read-only configuration/As-Built, backup/diff | No native implementation at baseline | Authorized data source, exact module/strategy applicability, checksums, immutable originals and verified parser/diff. Configuration values are not live status PIDs. |
| DTC clear, output control, active tests/service procedures | Native dispatcher currently denies vehicle-changing operations; Python confirmed generic clearing is a different implementation | Preserve these as product requirements, not completed or deleted scope. Implement separately authorized native providers, preconditions, confirmation, cancellation, recovery and hardware verification before use. No such operation is authorized by this status audit. |
| Configuration writes, PATS/security, firmware programming | Not implemented in the native runtime | Exact lawful vehicle/provider scope, qualified data and hardware, backup/write/read-back/recovery design, and independent validation. Neither this audit nor a UI toggle enables these operations. |
| CLI/SDK/MCP and cross-platform delivery | Native local HTTP/Rust engine exists; Python `mcp.json` is explicitly manifest-only | Actual protocol initialization, discovery, typed invocation, cancellation/errors and lifecycle; separately test each OS/transport. A Tauri dependency is not cross-platform hardware parity. |

The existing [native specification](../obd-bot/SPECIFICATION.md),
[burn-down ledger](../obd-bot/BURN_DOWN.md), and
[Ford delivery plan](FEATURE_PARITY.md) retain the wider scope. Their older
implementation/hardware columns must be reconciled against new source/runtime
evidence, not copied as fresh test results.

## Natural-language implementation and history

Git history identifies the former implementation precisely:

- `81439d6` (2025-05-30), `Complete comprehensive OBD-II platform with full tool integration`,
  added `darbot_tuner/tools/nlweb.py`.
- `19d66f2ab47def7b401d275ca974b100bb68ae17` (2026-11-01),
  `Modernize read-only telemetry and native Windows host`, deleted that file.
  Its commit trailer names Copilot session `86454617-0f60-4294-a66d-2c88bf0657af`.

The old `MicrosoftNLWebIntegration` class used keyword matching and fixed
responses, not a Microsoft NLWeb client or model request. Its confidence value
was a keyword fraction. Its diagnostic branch assumed Fahrenheit and could
claim all major systems were functioning correctly merely because its few
rules found no issue. Restoring that file verbatim would not restore valid
vehicle diagnostics. The user's natural-language status requirement remains
valid and must be implemented truthfully.

The new `apps/obd-bot/src-tauri/src/compat/status_query.rs` implements a bounded,
deterministic selector over **cached native observations only**. It supports
whole-vehicle context, connection, module inventory evidence, transmission/body
scopes, and registered signal names/aliases. It returns:

- Explicit recognized, partially recognized, unrecognized or unsupported-operation status.
- Selected current facts, timestamp/age, quality, raw data, definition,
  source/module identity and source path; unavailable/stale data is not current.
- Capability gaps and an explicit distinction between cached module IDs and an
  exhaustive physical topology scan.
- No fake confidence score, diagnosis, repair advice, control operation,
  external data transmission or new vehicle request.

`/api/analysis/summary` remains the supported native endpoint. The legacy
`/api/nlweb/analyze` and `/api/llm/analyze` paths are compatibility aliases for
that same cached-status operation. `/api/nlweb/capabilities` explicitly declares
`nlweb_protocol_implemented: false` and `model_provider: null`. Those route names
do **not** establish Microsoft NLWeb, an LLM, or MCP protocol compliance.

The actual [NLWeb project](https://github.com/nlweb-ai/NLWeb) describes a
conversational website protocol and reference implementation using structured
web data and MCP. It is not an automotive bus or Ford diagnostic protocol.
Natural-language presentation depends on trustworthy native observations;
it cannot supply missing transmission/BCM data.

Focused Rust tests cover selection, unknown and write-like requests, missing
transmission/body coverage, source provenance, stale/disconnected observations,
partial vocabulary recognition and the engine-speed/vehicle-speed ambiguity.
They establish software behavior only, not hardware coverage or deployment.

## User-supplied Raptor reference

Requested article:
[My FORScan favorite tweaks to the 2017 Ford Raptor](https://2017-ford-raptor.blogspot.com/2018/01/my-forscan-favorite-tweaks-to-2017-ford.html).

The initial search fetch returned HTTP 429. The complete article was subsequently
retrieved through the browser on 2026-11-02. It lists five configuration/display
changes, not a transmission PID definition or a complete BCM status API:

| Article feature | Native implementation/evidence still required |
| --- | --- |
| Mirror folding behavior | Applicable door-module configuration reads, backup/diff and separately qualified write workflow; live mirror state needs a separate verified signal. |
| Exit-warning horn behavior | Applicable configuration field and read-back proof; no native change has been made. |
| Numerical coolant/transmission temperatures in the factory cluster | Darbot already displays real generic coolant readings; its sourced transmission-temperature decoder still needs Raptor validation. Changing the factory cluster requires a separate configuration operation. |
| Synthesized engine audio preference | The author marks this as undecided. Applicable audio/module configuration and verification remain absent. |
| Seat and steering-wheel climate controls on the SYNC screen | Applicable APIM/climate configuration and independent status/control definitions remain absent. Displaying an icon does not implement either operation. |

Neither an As-Built bit location nor another owner's successful configuration
change proves a live PID/DID, calibration applicability, or safe automatic
operation. None of these vehicle-changing actions has been performed.

## Current implementation increment (not completion)

- Native scheduling now prioritizes RPM/road speed at a requested 200 ms interval,
  removes unconditional post-response delay and reserves background turns.
  `/api/v1/acquisition` reports measured timings independently of those targets.
- Native dashboard cache polling is 150 ms; expensive detail rebuilding is
  throttled, without interpolation or changing observation timestamps.
- Prompt-complete decoder errors are distinct from transport failure. CAN
  response headers preserve ECU attribution for interleaved calibration replies.
- `fobd.rs` and `/api/v1/fobd/catalog` expose twelve pinned, attributed Ford
  definitions; `/api/v1/fobd/query` performs one explicit addressed UDS22 read
  through the existing exclusive owner and restores the functional header.
  This does not yet supply continuous Ford acquisition, unified recording,
  enhanced flipcard bindings, full module topology, or a validated Raptor profile.
- Missing converter-slip/shaft-speed/shift-event and full BCM definitions remain
  explicit research and hardware-validation requirements. Older-generation
  transmission CSVs were not substituted for 2017/10R80 evidence.
- No stored native recording was available from the earlier drive. The prior
  observations and retained cached state are not a high-rate shift trace.

## Architectural gaps to resolve upstream

At baseline, `SignalDefinition` used `mode: u8` and `pid: u8`, with a required
legacy command name. Full Ford DID/module support needs typed request metadata,
16-bit identifiers where applicable, address/bus/source identity, applicability,
decoder provenance, and scheduling costs. It should not be hidden in a command
string passed through the generic PID decoder.

The baseline observation model and public observation schema accept only numeric
values. Full BCM translation needs a versioned representation for boolean,
enumerated and state values that retains the raw code and translation provenance.
Native definition, observation, recording, replay, query and flipcard contracts
must evolve together rather than inventing numeric stand-ins for unknown states.

The baseline parser also joins multiple raw ELM lines with newlines, while the
observation schema allowed only contiguous uppercase hex bytes. Multi-responder
evidence must retain its boundaries/source identity and validate against an
accurate contract; concatenating replies to satisfy a regex would lose meaning.

## Completion evidence required

Keep the full goal open until each requested transmission/body signal and module
has a verified definition, native acquisition/decoding path, source-attributed
observation, recorded/replayed representation, live flipcard and scoped hardware
evidence. Record achieved refresh rates, failures and missing coverage. Independently
verify any later diagnostic interpretation or vehicle-changing functionality.
Do not declare full parity from generic telemetry, a catalog entry, a successful
build, or a passing narrow test suite.
