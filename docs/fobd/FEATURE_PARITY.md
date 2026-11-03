# FOBD feature parity and delivery plan

Status date: 2026-11-01

Comparison baseline: FORScan for Windows 2.3.71 and Lite core 2.3.71, published 2026-05-08
Native product namespace: `fobd`

## Purpose and naming

`fobd` is Darbot Tuner's native Ford-family enhanced onboard-diagnostics subsystem. It is not a wrapper around FORScan and must not automate, scrape, depend on, or impersonate the FORScan application.

FORScan is named in this document only as the officially documented comparison product. Runtime packages, routes, telemetry namespaces, commands, tools, plugins, agents, and logs use `fobd`.

The name means **Ford-family enhanced onboard diagnostics**. It does not claim support for every Ford vehicle, every pre-1996 diagnostic system, or every Ford-specific operation.

This is a measured capability matrix and implementation plan, not a parity claim. A feature is not implemented merely because a route, button, adapter name, or definition exists. It needs a real provider, an honest capability result, deterministic tests, and validation appropriate to its risk.

## Evidence boundary

This comparison uses public, first-party material from the official FORScan website and official FORScan forum posts. The Windows manual is incomplete, so the official comparison page, release history, supported-module registry, and first-party guides are also necessary.

No official public FORScan REST API, SDK, CLI, plugin API, MCP server, or embeddable diagnostic engine was found in the documentation reviewed on 2026-11-01. This is an absence-of-evidence result, not a claim about private interfaces. J2534 is a hardware Pass-Thru API, not a FORScan application API.

Parity must therefore be implemented independently from standards, licensed or publicly reusable data, and user-authorized vehicle access. Darbot Tuner must not copy private FORScan databases, proprietary procedure definitions, security algorithms, calibration files, or vehicle-validation results.

## Current Darbot Tuner baseline

The repository currently provides these relevant foundations:

- A single validated `python-OBD` owner for the physical serial adapter.
- Windows serial-port discovery and adapter ranking, with OBDLink preferred while compatible ELM/STN readers remain selectable.
- Generic SAE J1979/OBD-II reads and explicitly confirmed manual commands through `python-OBD`, including generic Mode 04 DTC clearing.
- A canonical telemetry envelope with distinct `obd2`, `canbus`, and unavailable-provider semantics.
- JSONL telemetry logging.
- Optional CAN observation and explicitly confirmed manual transmission through a real `python-can` provider.
- Restored external AndrOBD, FreeDiag, CarHackingTools and Holley integration entry points, with actual dependency/transport status.
- A local Flask HTTP surface and a manifest-only MCP description.

That baseline does **not** establish Ford multi-module discovery, ISO-TP/UDS sessions, Ford enhanced PID/DID definitions, HS-CAN/MS-CAN scheduling, J2534, EEC-IV workflows, As-Built configuration, PATS, service procedures, or module programming.

The adapter must remain single-owner. `fobd` may use the established vehicle connection or a future exclusive connection broker; it must never open a competing second connection to the same COM port.

## Measured parity matrix

Status terms:

- **Available**: implemented and backed by a real provider.
- **Foundation**: a safe narrow contract exists; broad coverage is not claimed.
- **Planned**: a target with no availability claim.
- **Restricted**: requires explicit user authorization and capability-specific validation; this is not a permanent feature prohibition.
- **Unavailable**: a required implementation, dependency, or validated provider is missing; the feature is not retired from the product goal.

| Domain | Official comparison behavior | `fobd` status | Required proof before parity is claimed |
|---|---|---|---|
| Adapter/vehicle connection | Adapter detection, VIN, vehicle network, and module scan | **Foundation**: generic serial discovery and validated J1979 connection | Adapter identity/firmware probe, bus/protocol capability negotiation, precise failure reasons |
| Generic OBD-II | Generic emissions PIDs and DTCs | **Available** through `python-OBD` | Supported-command query, real-value tests, honest disconnect/error semantics |
| Ford module topology | Detects modules across supported networks | **Planned** | Bounded discovery, physical/functional addressing, HS/MS coverage, replay and vehicle validation |
| Ford enhanced live data | Module-specific PIDs/DIDs and multiple visualizations | **Planned** | Versioned definitions, scaling/unit tests, provenance, module/bus metadata, quality/timestamps |
| Multi-module aggregation | Combines PIDs while switching modules, buses, and protocols | **Planned** | Scheduler fairness, switching-cost accounting, dropped-sample reporting, manual-switch restrictions |
| DTC read | Reads generic and manufacturer DTCs per/all modules | **Foundation** for generic PCM/emissions DTCs only | Ford DTC services, status masks, definitions, negative-response handling |
| DTC clear | Clears DTCs per/all modules | **Implemented generic Mode 04 with explicit confirmation**; Ford all-module clearing remains **Planned** | Verify the actual response and resulting DTC state; no all-module claim |
| Raw CAN observation | Observes transport/bus traffic | **Available only with a configured real `python-can` provider** | Provider identity, receive-only proof, bus/bitrate metadata, loss counters |
| On-board tests | Runs module-specific automated or interactive tests | Read-only discovery **Planned**; active tests **Restricted** | Typed procedure registry, applicability, preconditions, timeout and abort semantics |
| Output control | Temporarily controls actuators/outputs | **Restricted** | Parked/stopped and voltage checks, deadman release, disconnect recovery, confirmation |
| Service procedures | Guided model/module-specific workflows | **Restricted** | Licensed/provenanced definitions, prerequisites, progress, safe cancellation, audit |
| Vehicle profiles | Caches vehicle/module identity and original information | **Planned** | Versioned profile, invalidation rules, original identity preservation, import/export tests |
| Logging/playback | Native logs, CSV export, offline playback and graphs | **Foundation**: JSONL telemetry exists | Stable schema, CSV export, trace correlation, replay transport, version tests |
| Configuration read/backup | Reads human-readable, raw As-Built, and central configuration | **Planned**, read/backup first | Authorized data source, checksums, provenance, immutable backup, round-trip parser |
| Configuration write | Writes configuration and performs follow-up initialization | **Restricted** | Validated layout, backup, power/adapter qualification, confirmation, read-back, recovery |
| PATS/key programming | Model-specific protected security procedures | **Restricted provider contract only** | Lawful authorization, licensed provider, supported vehicle matrix, strong audit |
| Firmware/module flashing | Historical 2.4 beta programming workflow | **Unavailable / separate development track** | Qualified provider, calibration/recovery workflow and hardware validation; no implementation claimed |
| Ford OBD-I | Official support includes only some 1994-95 vehicles | **Separate planned hardware-qualified track**, not universal | EEC-IV/V provider, connector/electrical validation, KOEO/KOER traces, vehicle matrix |

## Platform and user experience

The official comparison describes these product tiers:

- Windows Standard: discovery, DTC read/reset, live PIDs, output control, tests, and ordinary service procedures.
- Windows Extended: Standard plus configuration/programming and protected procedures.
- Android/iOS Lite: vehicle information, DTCs, live data, tests, and selected safer procedures; not Windows-level output-control or configuration/programming parity.
- Transport support differs by platform; Windows includes J2534 while mobile editions do not.

`fobd` should keep one diagnostic core independent of the UI. CLI, local HTTP, MCP manifests, and future desktop/mobile shells must report the same underlying capability facts. A UI must never infer support from platform, adapter name, button presence, or a generic connected flag.

Required native experiences are:

1. Adapter and vehicle identity with a transparent protocol/bus capability report.
2. Module topology by bus and diagnostic protocol.
3. Per-module and aggregated telemetry with timestamp, quality, raw/decoded provenance, and errors.
4. Per-module DTC state with explicit read-versus-clear separation.
5. Reproducible logs, CSV export, and offline trace playback.
6. Procedure plans that disclose risk, preconditions, affected modules, duration, and recovery before an active operation can be enabled.

## Protocol and transport scope

Physical/link, transport, and application capabilities must remain separate.

| Capability | `fobd` treatment |
|---|---|
| SAE J1979 generic OBD-II | Passive telemetry and explicitly confirmed manual diagnostics through `python-OBD` |
| Ford HS-CAN | Planned; support must be probed, not inferred |
| Ford MS-CAN | Planned; automatic, command-driven, and manual switching must be distinguished |
| ISO 15765 / ISO-TP | Planned multiframe CAN transport |
| UDS / ISO 14229 | Planned application protocol; CAN support never implies UDS support |
| ISO 9141 / Ford ISO | Planned legacy provider subject to adapter/vehicle qualification |
| SAE J1850 PWM / Ford SCP | Planned legacy provider subject to adapter/vehicle qualification |
| KWP2000 / ISO 14230 | Planned only where validated profiles establish applicability |
| Ford UBP | Unsupported unless a validated UBP hardware provider is present |
| J2534-1 / J2534-2 | Planned Windows provider with library/device inspection |
| FEPS programming voltage | Reported only as a hardware fact; it does not enable flashing |
| Ford EEC-IV/V OBD-I | Separate provider/hardware track; never implied by Bluetooth ELM support |

ISO-TP, UDS, raw CAN, SAE OBD-II PIDs, BCM values, and Ford enhanced module PIDs are different layers and data products. No API may label one as another or claim a single query returns “all OBD2, CAN, BCM, etc.” data.

## Adapter support policy

OBDLink remains the preferred default, not the only supported brand. Official material also discusses vLinker, ELS27, ELM327-compatible devices, Ford VCM II, Scanmatik, OpenPort, UCDS, and J2534 devices with materially different coverage.

An adapter capability record must include:

- Identity, chipset/dialect, firmware, serial port, and provider.
- Physical protocols and buses.
- Full ISO 15765/multiframe behavior.
- Automatic, command-driven, manual, or unavailable HS/MS switching.
- Maximum payload and timing/keep-alive features.
- Hardware filters and periodic-message support.
- J2534 version and optional programming-voltage support.
- A validated reliability grade such as `observe`, `control`, `configure`, or `flash`.

An adapter model string is not proof. Generic/counterfeit ELM devices must be reported honestly and may be limited to observation. A manual HS/MS switch may make multi-module aggregation impractical and must not be presented as automatic multi-bus support.

## Data and catalog dependency

Protocol code alone cannot deliver parity. The comparison product maintains vehicle-specific databases for identification, module addresses, PID formulas, DTCs, configuration layouts, service procedures, firmware compatibility, and security coverage.

The native catalog needs versioned, provenance-aware records for:

- Vehicle platform/model-year/strategy applicability.
- Network, bus, module acronym, addresses, and protocol.
- PID/DID identifier, raw layout, scaling, units, enums, and valid ranges.
- DTC definitions and status interpretation.
- Sessions, routines, prerequisites, timeouts, and safe-stop behavior.
- As-Built blocks, checksums, configuration layouts, and follow-up procedures.
- Source/supplier, license, revision, content hash, and validation status.

Permitted inputs include open standards, publicly reusable data, separately licensed bundles, user-authorized Motorcraft As-Built data, and user-imported definitions with provenance. Private FORScan databases and proprietary security material are out of bounds.

Decoders must use a restricted equation model, never arbitrary `eval`. Every decoded sample should retain module, bus, protocol, raw bytes, definition version, wall-clock and monotonic timestamps, request correlation, and quality/error state.

## Ford OBD-I nonclaim

The official policy covers Ford/Lincoln/Mercury primarily from 1996 through 2024, plus only **some** 1994-95 models. It does not establish universal pre-1996 Ford support.

Ford OBD-I is not a single Bluetooth serial protocol. EEC-IV self tests, older connectors, signaling, and KOEO/KOER workflows require compatible electrical hardware and vehicle-specific validation. A normal Bluetooth OBD-II reader cannot be advertised as Ford OBD-I hardware.

Accordingly:

- `fobd` does not claim full Ford OBD-I support.
- EEC-IV/V is a distinct provider and validation track.
- Reports must name the required connector/provider and tested vehicle/procedure matrix.
- KOEO, KOER, continuous-memory, and related workflows require replay/emulator, hardware-in-loop, and vehicle tests.

## Safety and authorization

Operations use increasing risk classes:

1. `observe`: identity, topology, telemetry, DTC read, logging.
2. `diagnose`: read-only or non-actuating tests.
3. `control`: temporary output/actuator control.
4. `service`: bounded service procedures.
5. `configure`: configuration or As-Built writes.
6. `security`: PATS/key/security-access procedures.
7. `flash`: firmware or bootloader transfer.

Automatic telemetry uses observation operations only. Manual supported operations require explicit per-operation confirmation. Missing implementations are reported unavailable; operation classes are not permanently prohibited.

Classes 3-7 require an exclusive adapter lease, exact applicability, ignition/vehicle-state checks, stable battery voltage, compatible adapter grade, a dry-run plan, explicit human confirmation, bounded timeout, append-only audit, and post-operation verification. Control requires deadman release on timeout, disconnect, cancellation, or error.

Tools and agents may inspect capabilities, analyze telemetry/logs, and propose plans. Permission to develop or test the application does not authorize sending vehicle-changing commands. Executing such an operation requires a separate explicit user request for that operation; restoration verification does not exercise vehicle writes.

### PATS and security

PATS is model- and procedure-specific. Official documentation distinguishes timed and coded security access and notes that newer coded systems depend on supported calculation/server coverage.

`fobd` must not embed, infer, scrape, or expose seed/key bypass algorithms. Any future PATS/security operation must use a separate licensed and authorized provider, verify lawful user/vehicle authorization, limit the supported matrix, and maintain a strong audit trail. “Connected” never means “PATS supported.”

### Firmware programming needs its own implementation and validation

On 2026-04-20, the FORScan team officially discontinued the 2.4 firmware-update beta. Its stated reasons included inability to ensure safe/stable flashing, restricted data access preventing complete PMI, unavoidable ECU/firmware failures, inability to verify operator readiness, recovery limitations, and unsustainable support cost.

That other product's discontinuation does not authorize removing firmware programming from Darbot's requested product scope. Darbot currently has no implemented flashing provider. A genuine implementation needs a separate program covering authorized calibration/SBL data, qualified hardware, stable power, compatibility validation, power-loss recovery, hardware-in-loop testing, and incident support. Neither a renamed capability nor a UI button establishes completion.

## Native API and telemetry contract

Telemetry and discovery APIs remain read-only. Implemented generic clearing is a separate confirmed action; additional entries below remain roadmap contracts unless an actual route/provider exists:

```text
GET  /api/fobd/capabilities
GET  /api/fobd/topology
GET  /api/fobd/modules
GET  /api/fobd/modules/{module}/identity
GET  /api/fobd/modules/{module}/dtcs
GET  /api/fobd/modules/{module}/parameters
POST /api/fobd/snapshot
POST /api/fobd/modules/obd2_powertrain/dtcs/clear
GET  /api/fobd/catalog/status
```

`POST /api/fobd/snapshot` is read-only: its body selects modules/parameters without changing vehicle state. It must reject raw frames, write services, routines, and unknown identifiers.

Telemetry extends the existing schema additively:

```json
{
  "streams": {
    "obd2": {},
    "canbus": {},
    "bcm": {},
    "fobd": {
      "available": false,
      "status": "unavailable",
      "reason": "No Ford module provider is configured",
      "session": {"mode": "read_only"},
      "modules": {}
    }
  }
}
```

Raw frames remain under `streams.canbus`. Decoded Ford samples belong under `streams.fobd.modules.<MODULE>`. A BCM value appears there only when a real BCM provider and qualified decoder produced it; otherwise the stream remains unavailable with a reason.

Confirmed raw CAN and Holley transport operations are retained as manual diagnostic tools, with accurate transport results. They do not substitute for validated named service procedures. Higher-level procedures should add explicit scope, confirmation, audit and post-operation verification rather than removing these integration paths.

## Phased delivery

### Phase 0: contracts and honesty

- Establish `darbot_tuner.fobd`, typed capabilities/risk classes, and default-deny policy.
- Preserve single-owner connection semantics.
- Add deterministic replay fixtures and an emulator boundary.
- Expose capability/catalog status with precise unavailable reasons.
- Ensure UI never substitutes zero, “connected,” or canned success for missing data.

### Phase 1: current-adapter read-only diagnostics

- Reuse the validated OBD-II connection for PCM/emissions data without opening a second port.
- Report a narrow PCM topology and generic-DTC scope honestly.
- Add module/bus/protocol metadata and `streams.fobd` without claiming enhanced Ford coverage.
- Add CSV export and replay for supported read-only data.

### Phase 2: Ford CAN discovery and telemetry

- Implement ISO-TP and UDS segmentation, flow control, timing, and response handling.
- Implement adapter-qualified HS/MS switching.
- Add bounded module discovery, addressing profiles, and a bus-aware scheduler.
- Ship only PID/DID definitions with provenance and vehicle/strategy applicability.

### Phase 3: professional and legacy transports

- Add Windows J2534-1/J2534-2 discovery and qualification.
- Add ISO 9141/KWP2000/J1850 PWM where validated profiles require them.
- Build a separate EEC-IV/V provider, emulator, and hardware matrix.

### Phase 4: diagnostic depth

- Add Ford module DTC/status coverage, supported tests, graphing, log replay, and profiles.
- Add read-only As-Built retrieval, parsing, checksum validation, backup, and diff.
- Publish measured vehicle/module/adapter coverage instead of a single “full parity” flag.

### Phase 5: controlled service/configuration

- Introduce the declarative procedure engine and safety transaction model.
- Enable narrowly validated output controls and procedures one at a time.
- Keep configuration writes disabled until backup, checksum, read-back, recovery, and hardware-in-loop tests pass.

### Separate provider-development tracks

- PATS/security: an authorized provider and supported-vehicle matrix are required; not currently implemented.
- Firmware flashing: not currently implemented; no product-scope retirement is implied.

## Validation gates

Every claimed capability needs:

- Adapter identification/capability fixtures.
- Tests proving one physical-port owner and deterministic session restoration.
- ISO-TP/UDS/KWP/J1850 positive, negative, timing, and failure tests where applicable.
- Golden sanitized trace replay for discovery and decoded samples.
- Decoder range, unit, enum, and provenance tests.
- Policy tests proving read-only paths cannot transmit mutating services.
- API tests for disconnected, unsupported, timeout, partial, and connected states.
- Hardware-in-loop tests kept separate from unit tests.
- A published vehicle/module/adapter coverage record.

Active/configuration procedures additionally need voltage and power-loss scenarios, cancellation/deadman behavior, backup/read-back tests, and a documented recovery path.

## Official sources

All sources below were reviewed on 2026-11-01.

- [Documentation index](https://forscan.org/documentation.html)
- [Product overview and vehicle/adapter policy](https://forscan.org/home.html)
- [Current downloads and versions](https://forscan.org/download.html)
- [Platform/edition comparison](https://forscan.org/comparsion.html)
- [Windows documentation](https://forscan.org/documentation_13.html)
- [Android documentation](https://forscan.org/documentation_Android.html)
- [iOS documentation](https://forscan.org/documentation_iOS.html)
- [Official HowTo index](https://forscan.org/howto.html)
- [Change history](https://forscan.org/changes_history.html)
- [Supported module registry](https://forscan.org/modules_list.html)
- [Adapter compatibility matrix](https://forum.forscan.org/viewtopic.php?t=26219)
- [Adapter and protocol guide](https://forum.forscan.org/viewtopic.php?t=6142)
- [Vehicle profile guide](https://forum.forscan.org/viewtopic.php?t=9196)
- [Module configuration and As-Built guide](https://forum.forscan.org/viewtopic.php?t=17208)
- [Central Configuration guide](https://forum.forscan.org/viewtopic.php?t=1932)
- [License and protected-feature guide](https://forum.forscan.org/viewtopic.php?t=18697)
- [PATS programming Q&A](https://forum.forscan.org/viewtopic.php?t=17250)
- [Official discontinuation of the 2.4 firmware-update beta, 2026-04-20](https://forum.forscan.org/viewtopic.php?t=23971)
- [Motorcraft As-Built data service](https://www.motorcraftservice.com/AsBuilt)

## Claim discipline

Darbot Tuner may claim native `fobd` parity only per tested capability, vehicle/module scope, adapter/provider, and risk class. It must not claim:

- universal Ford or universal Ford OBD-I support;
- that Bluetooth pairing proves diagnostic compatibility;
- that CAN implies ISO-TP, UDS, MS-CAN, BCM, or enhanced PID support;
- access to a public FORScan API or reusable FORScan database;
- PATS/security without a licensed authorized provider;
- firmware flashing parity;
- “all data” when a bus, module, decoder, or provider is absent;
- success, connection, or a numeric value not returned by the real provider.

The top-level status is a capability matrix with evidence and unavailable reasons, never a single `supported` or `connected` boolean.
