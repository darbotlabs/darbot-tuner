# OBD Bot per-application burn-down

Status date: 2026-11-01.

This is the delivery ledger for [the native specification](SPECIFICATION.md).
The destination is a genuine Rust engine and Tauri application. Existing Python,
WinUI, Android/Java, C, installer, and catalog behavior is comparison evidence,
not proof that its native replacement exists.

Initial integration work is in progress. Native source/build/launch evidence will
be added when the responsible owners deliver it. Do not interpret an unreviewed
work-in-progress file, an agreed DTO, an installed Rust compiler, a linked
application, or a healthy legacy service as native parity.

## Status and evidence rules

Every row has independent implementation, native launched-review, and hardware
scope columns. IDs are stable; shared dependencies may satisfy several rows only
when the evidence explicitly covers each outcome. Row counts are not a weighted
percentage of product parity.

| Axis | Value | Meaning |
| --- | --- | --- |
| Implementation | `not_implemented` | No delivered native implementation evidence for this outcome. |
| Implementation | `partial_source` | A specifically described subset/reusable presentation source exists; the full native outcome remains open. |
| Implementation | `implemented_source` | Delivered source performs the stated bounded outcome; no launch/hardware qualification is implied. |
| Implementation | `blocked_safety_design` | Vehicle-changing scope is retained but dispatch remains denied pending a separately authorized design and implementation. |
| Native review | `not_launched` | No supplied launched native review of this outcome. Legacy launch evidence is separately labeled. |
| Native review | `launch_observed` | A real native process/UI/API outcome was observed with identified evidence and limitations. |
| Hardware | `hardware_unqualified` | No scoped real adapter/vehicle qualification. Compilation/disconnected review cannot advance it. |
| Hardware | `hardware_qualified` | A recorded operation/adapter/provider/protocol/vehicle/definition scope passed real read-only qualification. |
| Hardware | `not_applicable` | Pure offline/presentation/packaging behavior; still requires source/launch evidence as appropriate. |
| Hardware | `blocked_safety_design` | No vehicle-changing execution is authorized by this delivery. |

`not_implemented` can still have excellent source-baseline evidence.
`partial_source` for reused UI assets is not completion of their native host/API
binding. Missing licensed manufacturer definitions, hardware, driver/provider,
or protocol documentation are blockers, not permission to insert fake values.

## Evidence register

| Evidence ID | Source and what it proves |
| --- | --- |
| `AUDIT-01` | Prior source audit supplied for this delivery, 2026-11-01: inventory/counts and source limitations summarized below. Counts describe the audited source snapshot, not tested native functions. |
| `ADB-SRC` | `AndrOBD\README.md`, `settings.gradle`, `androbd\`, `library\`, resource definitions/conversions/translations, and Gradle build exclusions. Real Android/Java baseline; not a native Rust implementation or a reproducible successful build of the incomplete tree. |
| `FDG-SRC` | `freediag\README.md`, `scantool\diag*.{c,h}`, CLI/Volvo/dyno source, `doc\`, and plaintext simulator data. Real C baseline with explicit unavailable/null paths. |
| `CHT-SRC` | `CarHackingTools\README.md`, `toolinstall.sh`, `workstationinstall.sh`, and current eight-file tree. Installer/catalog behavior only; linked tools are not included implementations. |
| `CHT-HIST` | Repository history: `6184c52` contains real simple CarInfo/obd_info OBD scripts; `89620af` replaced them with placeholders; `19d66f2` removed those placeholders. Historical behavior is retained as a target, not claimed as current source. |
| `CAN-CAT` | `awesome-canbus\README.url` and accompanying catalog/license files; 218 unique URLs. Proves references, not linked source availability or native feature delivery. |
| `FORD-BASE` | [Ford comparison and delivery plan](..\fobd\FEATURE_PARITY.md). Its Python/external/manual-operation statuses are baseline statements, not native coverage or authorization. |
| `DISPLAY-BASE` | [Display references and parity ledger](..\dashboard\DISPLAY_PARITY.md), plus existing shared dashboard WIP. Eleven presets/four styles and bounded presentation history are not Ford/Holley protocol coverage. |
| `LEGACY-LAUNCH-01` | Integration-owner capture of actual Python service `http://127.0.0.1:5001`, 1440 x 900: `artifacts\obd-bot-review\baseline\dashboard-1440x900.png` and `artifacts\obd-bot-review\baseline\diagnostics-1440x900.png`, accompanying actual health/connection/snapshot responses and asset copy. Service healthy, vehicle disconnected. COM3 OBDLink MX+ and COM4 paired serial discovered. No connection or vehicle request was performed. Legacy launch only; not native/hardware parity. |
| `TOOLCHAIN-01` | Integration owner installed official checksum-verified Rust/cargo 1.99.1, pinned Rust/rustfmt/Clippy, aligned workspace rust-version, and added native scripts/CI/development setup. Root docs distinguish native target from preserved baselines; the Dockerfile remains explicitly legacy Python. Proves tooling/configuration source, not a native build, launch, or vehicle result. |
| `CONTRACT-01` | [Frozen Rust/DTO/routes contract](SPECIFICATION.md#shared-implementation-contract), with core/host/UI coordination of initial scalar/enums/nested diagnostic shapes. Agreement is not runtime implementation evidence. |
| `HOST-CHECK-01` | Host-owner working-tree validation under `apps\obd-bot`: `cargo check -p obd-bot --no-default-features` passed in 32.69 seconds against the actual core facade, with no errors/warnings or API mismatches. Formatting completed. This is GUI-free compilation only; boundary checks, desktop build, UI-complete embedding/rebuild, launch, and hardware evidence remain separate. |
| `CORE-CHECK-01` | Core owner reports first formatting/check passed on Rust 1.99.1. Initial parser checks passed 8 of 9 cases; one case failed and its ambiguous padded legacy/CAN DTC expectation is being revised using explicit negotiated-protocol decoding. A successful rerun has not yet been supplied. Lifecycle/recording races and OS-backed data-directory ownership are still under review. No hardware attempt occurred. |
| `HOST-VALIDATE-02` | Host owner reports `cargo test -p obd-bot --no-default-features --quiet` passed all 7 focused non-hardware boundary tests; `cargo check -p obd-bot --quiet` passed with the default Tauri desktop feature. Source includes frozen native routes, explicit legacy projections/policy outcomes, same-origin desktop/headless serving, structured errors, and Host/Origin/body/ID/quality boundaries. Actual executable build and integrated UI rebuild are separate; no server/window or hardware was launched. |
| `CORE-VALIDATE-03` | Core-owner source handoff: formatting/check passed; current `cargo test -p obd-bot-core` passed 14/14, including partial DTC preservation, and all-target Clippy passed with `-D warnings`. Supersedes the failed initial `CORE-CHECK-01` run. Actual source implements frozen exports/facade, 18 numeric definitions, native serial discovery/owner/read parsing, bounded requests/cancellation/cache, partial generic diagnostics, SQLite migrations/WAL/FULL with exclusive data-directory lease, independent query-only transactional replay/export readers, UUID confinement, CSV, and 10,000-snapshot/64 MiB limits. Last-owner drop waits a bounded one second; blocked calls retain their owner/lease rather than permit competing handles. No device was opened and no hardware acceptance is claimed. |
| `HOST-BUILD-03` | Host owner reports `cargo build -p obd-bot --quiet` passed with the default Tauri desktop feature; actual executable exists at `target\debug\obd-bot.exe`. This debug build predates the latest UI handoff. The integration owner must rebuild embedded assets before review. No native launch or release-package/install result is established. |
| `UI-SOURCE-01` | UI-owner handoff under `darbot_tuner\web_app`: new `static\native-api.js`, `native-workflows.js`, `native-workflows.css`, and focused integration/assets documentation changes. All 102 captured baseline HTML IDs retained (160 total); `dashboard-catalog.js` and `telemetry-bindings.js` SHA-256 unchanged from baseline; 11 presets, six task layouts, four styles and presentation preferences retained. All current JS passed `node --check`; existing `npm run lint:js -- --quiet` and whitespace checks passed. Actual Python service returned HTTP 200 for health/root/new assets while disconnected; that is legacy asset-serving evidence only. Native UI implements actual v1 projection, diagnostic/error/capability views, stored-session seek/export, and live/replay isolation. No generated telemetry, new test files, package installs, native launch, or hardware attempt was reported. |
| `REFERENCE-FDG-BUILD-01` | Integration owner built preserved FreeDiag with existing MSVC 2019/CMake and no vendor-source edits. Reference executable: `artifacts\obd-bot-review\reference-builds\freediag\scantool\Release\freediag.exe`. This is a real reference C application build, not native Rust parity. No application launch or hardware operation has yet been reported. |

Native evidence entries must identify actual files/revision, command/artifact or
observed request/action, process/origin, date, and failure/coverage limits.
Screenshot entries must use actual supplied artifact paths, not guessed names.
Hardware evidence must identify the operation and actual qualified scope rather
than a generic "connected" badge.

## Audited baseline facts

### AndrOBD

- 411 audited files, including 104 Java files: an actual Android application and
  Java diagnostic library, not just a wrapper or screenshot collection.
- Gradle declares `:plugin`, but that module is missing from the inspected tree.
  Swing and VAG source are excluded from the normal library build. Source
  presence is not a successful build or an available Android VAG workflow.
- 431 field definitions, 146 distinct Mode 01/02 PID IDs, 90 conversions, and
  2,635 default DTC descriptions were counted. These are different kinds of
  records, not 431 independently hardware-qualified native PIDs.
- Mode 05/06 is unsupported in that baseline.
- Recordings use Java-serialized `.obd` data; CSV is a separate export.
- An experimental Ford Focus decoder has nine signals from six CAN IDs.
  It does not establish general Ford, Explorer, Raptor, or enhanced-module support.

### FreeDiag

- 227 audited files, including 49 C files: a real layered diagnostic engine,
  standalone CLI/public library behavior, and Volvo tables.
- The CAN callback table is `NULL`; generic CAN support cannot be inferred from
  the presence of CAN source/constants.
- VAG CLI behavior is help-only despite underlying protocol source.
- Nineteen plaintext simulator `.db` fixtures are not a SQL database or
  real vehicle captures.

### CarHackingTools and awesome-canbus

- The current CarHackingTools tree has eight files and primarily installs or
  catalogs other tools. The historical CarInfo/obd_info scripts did real simple
  OBD work before placeholder replacement/removal at the revisions above.
- awesome-canbus has 218 unique URLs and no linked project implementations in
  the inspected catalog. A URL list cannot supply native CAN/UDS/DBC/firmware
  functionality or licensing permission.

### Existing Darbot

- Current presentation WIP has eleven presets, four styles, numeric/radial
  widgets, source/metric/US conversion, selected widgets/preferences, and
  120-point numeric history/observed min/max.
- These are actual presentation features but not manufacturer protocol coverage,
  durable recordings, lifetime statistics, or proof of changing live samples.
- Existing Python/WinUI and legacy-launch observations are migration baselines.
  MCP is currently manifest-only.

### Reference build/launch availability

| Reference application | Current measured state | Scope/blocker |
| --- | --- | --- |
| Existing Darbot Python browser | Legacy launch captured (`LEGACY-LAUNCH-01`) | Healthy/disconnected baseline; no vehicle access. |
| Existing WinUI host | Preserved baseline source; no new launched-review evidence supplied | Do not infer a current installed/running window from project source. |
| AndrOBD Android/Java | Source inspected; no successful build or launch supplied | `adb`, Java, and Gradle commands were not found in the reviewed environment; required `:plugin` source is absent. |
| FreeDiag C CLI/library | Actual reference build passed (`REFERENCE-FDG-BUILD-01`) | Reference executable exists; help-only startup review/launch still pending. No vehicle access. |
| CarHackingTools | Installer/catalog and historical script evidence | Current tree is not a standalone diagnostic UI; linked tools have not been established as launched. |
| awesome-canbus | Catalog inspected | No linked application implementation/build/launch is established by its URLs. |
| Ford/Holley comparison products | Documented comparison sources | No launched vendor application, protocol qualification, or vehicle result supplied. |

## Shared native semantic engine

| Feature ID | Source baseline | Native outcome | Implementation | Native review | Hardware scope / blocker | Evidence / remaining acceptance |
| --- | --- | --- | --- | --- | --- | --- |
| `CORE-001` | Python canonical telemetry; Java/C models | Stable adapter/connection/vehicle/module and definition/observation/snapshot objects | `partial_source` | `not_launched` | `not_applicable` | `CORE-VALIDATE-03`; frozen numeric/single-scope DTOs implemented, full typed multi-source semantic model remains open. |
| `CORE-002` | Existing connection ownership | One physical lease shared by all clients and `fobd` | `implemented_source` | `not_launched` | `hardware_unqualified`; exclusive-handle behavior needs qualification | `CORE-VALIDATE-03`; one serial owner/queue/cancellation path, no second `fobd` owner; no Ford provider credit. |
| `CORE-003` | Legacy adapter selection | Native discovery/ranking, OBDLink preferred, other paired serial devices selectable | `implemented_source` | `not_launched` | `hardware_unqualified`; only legacy discovery observed | `CORE-VALIDATE-03`; native serial discovery source delivered, runtime discovery still pending. |
| `CORE-004` | Legacy real connection/error semantics | Bounded native connect/disconnect and vehicle-response-derived state | `implemented_source` | `not_launched` | `hardware_unqualified`; no vehicle connection authorized for this work | `CORE-VALIDATE-03`; actual parser/owner path with finite deadlines, not a port/prompt success flag. |
| `CORE-005` | Legacy safe-query/cache behavior | One fair bounded scheduler, deduplication, per-definition cadence and cancellation | `partial_source` | `not_launched` | `hardware_unqualified`; timing/queue failure paths open | `CORE-VALIDATE-03`; 16-request owner/cancellation/cache delivered; full fairness/deduplication/cadence accounting not separately evidenced. |
| `CORE-006` | Canonical null/quality handling | Preserve zero/null, live/stale/no-data/error/recorded and actual timestamps | `implemented_source` | `not_launched` | `hardware_unqualified` for live acquisition | `CORE-VALIDATE-03`, `HOST-VALIDATE-02`; live transport/zero/stale transitions still require scoped review. |
| `CORE-007` | Existing generic PID definitions | Stable IDs, actual `legacy_command` lookup, units and supported-session scope | `implemented_source` | `not_launched` | `hardware_unqualified`; definition presence is not support | `CORE-VALIDATE-03`; 18 actual numeric definitions, not the entire AndrOBD catalog. |
| `CORE-008` | Ford roadmap provenance | Definition revision/license/applicability/raw and request/bus provenance | `partial_source` | `not_launched` | `hardware_unqualified`; current DTO exposes only a subset | `CORE-VALIDATE-03`; frozen raw/time/source fields exist, rich provenance extension remains open. |
| `CORE-009` | Legacy capabilities | Independent implementation, availability, access, and reason | `implemented_source` | `not_launched` | `not_applicable` | `CORE-VALIDATE-03`; actual native capability dimensions, not manufacturer implementation credit. |
| `CORE-010` | Legacy health/status | Structured errors, bounded worker execution, shutdown/removal recovery | `implemented_source` | `not_launched` | `hardware_unqualified` for removal/timeout paths | `CORE-VALIDATE-03`; finite cancellation/drop/loss paths implemented, real failure qualification still open. |
| `CORE-011` | JSONL logging | Real durable native session start/stop/list/read | `implemented_source` | `not_launched` | `not_applicable`; real changing-data capture still unqualified | `CORE-VALIDATE-03`; SQLite migrations/WAL/FULL/lease/read transactions; no disk-failure or changing-vehicle qualification inferred. |
| `CORE-012` | Target CSV/replay | Native CSV and explicit offline replay of persisted sessions | `implemented_source` | `not_launched` | `not_applicable` | `CORE-VALIDATE-03`; UUID-only/query-only reads, recorded/offline projection and limits; actual launched contents still pending. |
| `CORE-013` | Baseline diagnostics | Typed identity/readiness/DTC report with per-operation errors | `implemented_source` | `not_launched` | `hardware_unqualified`; generic scope only initially | `CORE-VALIDATE-03`; real partial generic read paths, not all-module/manufacturer coverage. |
| `CORE-014` | No broad module-native baseline | Multi-source/module observations without ID collisions | `not_implemented` | `not_launched` | `hardware_unqualified`; catalog and map-model limitations | `FORD-BASE`; preserve scoped identity, coordinate additive schema. |
| `CORE-015` | Existing bounded UI history | Actual cadence/drop/quality statistics independent of UI refresh | `not_implemented` | `not_launched` | `hardware_unqualified` | `DISPLAY-BASE`; no synthetic interpolation or repeated cached samples. |

## AndrOBD application, library, and extensions

These are functional replacement rows, not a promise to run the Android APK or
embed the GPL Java library. Desktop behavior and Android/mobile packaging have
separate acceptance scopes.

| Feature ID | Source baseline | Native outcome | Implementation | Native review | Hardware scope / blocker | Evidence / remaining acceptance |
| --- | --- | --- | --- | --- | --- | --- |
| `ADB-001` | Real Android application/navigation | Native app workflows for connection, data, diagnostics and files | `not_implemented` | `not_launched` | `not_applicable` | `ADB-SRC`; a Tauri scaffold alone is incomplete. |
| `ADB-002` | Java reusable library | Reusable native Rust engine/API without Android/UI/Python | `implemented_source` | `not_launched` | `hardware_unqualified` for diagnostic operations | `CORE-VALIDATE-03`; frozen callable SDK exists; catalog/plugin/protocol parity remains separate. |
| `ADB-003` | Bluetooth connection type | Qualified native paired serial/RFCOMM lifecycle | `not_implemented` | `not_launched` | `hardware_unqualified`; selected real transport required | `ADB-SRC`, `CORE-003`; not BLE/Holley coverage. |
| `ADB-004` | USB connection type | Native USB serial discovery, permissions and removal behavior | `not_implemented` | `not_launched` | `hardware_unqualified`; compatible USB device required | `ADB-SRC`; USB identity is not OBD support. |
| `ADB-005` | Wi-Fi connection type | Configured native TCP ELM provider with bounded I/O | `not_implemented` | `not_launched` | `hardware_unqualified`; endpoint/device absent | `ADB-SRC`; no network-scan or socket-success parity claim. |
| `ADB-006` | Supported PID/field catalog | Native implemented definitions and actual support bitmap discovery | `partial_source` | `not_launched` | `hardware_unqualified`; 431 fields / 146 PID IDs are source counts | `CORE-VALIDATE-03`; native set is 18 numeric definitions, not source-catalog parity. |
| `ADB-007` | Live data reads | Real Mode 01 numeric decoding/scheduling/quality | `implemented_source` | `not_launched` | `hardware_unqualified` | `CORE-VALIDATE-03`; scoped to 18 native definitions, no real changing-value result supplied. |
| `ADB-008` | Freeze-frame reads | Bounded Mode 02 snapshots with frame/source/time scope | `not_implemented` | `not_launched` | `hardware_unqualified`; ECU freeze-frame applicability | `ADB-SRC`; empty/not-supported distinct from all-zero frame. |
| `ADB-009` | Fault-code reads | Stored/pending/permanent category-aware read-only results | `implemented_source` | `not_launched` | `hardware_unqualified`; each service separately qualified | `CORE-VALIDATE-03`; partial DTC/error preservation checked, no inferred vehicle coverage. |
| `ADB-010` | Vehicle-information reads | Native actual VIN/CALID/CVN/ECU identity with partial errors | `partial_source` | `not_launched` | `hardware_unqualified` | `CORE-VALIDATE-03`; generic identity read paths exist; exact field/multiframe scope remains bounded, not full Mode 09 parity. |
| `ADB-011` | Readiness data | Actual monitor support/completion and MIL/count semantics | `partial_source` | `not_launched` | `hardware_unqualified` | `CORE-VALIDATE-03`; typed partial generic readiness exists, monitor coverage/semantics still require explicit scope. |
| `ADB-012` | Mode 05/06 unsupported | Independently implemented read-only monitor-result target | `not_implemented` | `not_launched` | `hardware_unqualified`; protocol/definition work required | `AUDIT-01`; not inherited source parity. |
| `ADB-013` | Fault-code clearing | Retain target scope; deny native Mode 04 dispatch | `blocked_safety_design` | `not_launched` | `blocked_safety_design` | `ADB-SRC`; separate authorization/verification design required. |
| `ADB-014` | PID data customization | Bounded native definition edit/import/export with applicability/provenance | `not_implemented` | `not_launched` | `hardware_unqualified` for custom requests | `ADB-SRC`; no arbitrary raw requests or `eval`. |
| `ADB-015` | 90 conversions | Restricted conversion engine with real units/ranges and license provenance | `not_implemented` | `not_launched` | `hardware_unqualified` for decoded data | `AUDIT-01`; count does not license or validate reuse. |
| `ADB-016` | 2,635 default DTC descriptions | Licensed/versioned native descriptions with unknown-code fallback | `not_implemented` | `not_launched` | `not_applicable` | `AUDIT-01`; do not copy GPL data silently. |
| `ADB-017` | UI translations | Localized native dialogs/navigation with stable IDs and fallback | `not_implemented` | `not_launched` | `not_applicable` | `ADB-SRC`; no automatic language parity claim. |
| `ADB-018` | Localized PID/DTC descriptions | Versioned translated catalogs independent of machine IDs | `not_implemented` | `not_launched` | `not_applicable`; licensing/translation coverage open | `ADB-SRC`; human labels cannot become identifiers. |
| `ADB-019` | Data charts | Time-axis/selection/zoom analysis of actual live/recorded observations | `partial_source` | `not_launched` | `not_applicable`; live end-to-end remains unqualified | `UI-SOURCE-01`; preserved tile histories/replay seek are a subset, full chart analysis remains open. |
| `ADB-020` | Dashboard/day-night views | Native reusable gauges with day/night/accessibility states | `partial_source` | `not_launched` | `not_applicable` | `DISPLAY-BASE`; existing shared renderer, native review pending. |
| `ADB-021` | Head-up display | Explicit mirrored HUD and safe exit/state/contrast behavior | `not_implemented` | `not_launched` | `not_applicable` | `ADB-SRC`; expanded instrument view is not mirrored HUD. |
| `ADB-022` | Save/read recordings | Native durable session management and offline analysis | `implemented_source` | `not_launched` | `not_applicable` | `CORE-VALIDATE-03`, `UI-SOURCE-01`; native storage/seek workflow, no `.obd` compatibility or full graph-analysis claim. |
| `ADB-023` | CSV export | Native documented observation export and correct absence/escaping | `implemented_source` | `not_launched` | `not_applicable` | `CORE-VALIDATE-03`, `UI-SOURCE-01`; actual launched CSV contents still require review. |
| `ADB-024` | Java-serialized `.obd` | Safe bounded documented historical importer | `not_implemented` | `not_launched` | `not_applicable`; format/version/license work | `AUDIT-01`; not JSON, no Java deserialization subprocess. |
| `ADB-025` | Declared missing `:plugin` module | Actual native extension registration/lifecycle/permissions | `not_implemented` | `not_launched` | `not_applicable`; baseline plugin tree incomplete | `AUDIT-01`; manifest/interface alone is insufficient. |
| `ADB-026` | Referenced MQTT publisher | Native opt-in broker publication/authentication/backpressure | `not_implemented` | `not_launched` | `not_applicable`; actual broker validation required | `ADB-SRC`; linked plugin is not vendored implementation. |
| `ADB-027` | Referenced GPS provider | Native actual location/time/accuracy/source observations | `not_implemented` | `not_launched` | `hardware_unqualified`; real GPS/provider consent | `ADB-SRC`; no derived vehicle-speed substitution. |
| `ADB-028` | Referenced sensor provider | Native actual inertial/sensor source with units/calibration | `not_implemented` | `not_launched` | `hardware_unqualified`; real sensor/provider required | `ADB-SRC`; no synthetic accelerometer data. |
| `ADB-029` | Experimental Focus decoder | Narrow licensed nine-signal/six-ID decoder qualification | `not_implemented` | `not_launched` | `hardware_unqualified`; exact Focus/bus/definitions needed | `AUDIT-01`; not general Ford/module coverage. |
| `ADB-030` | Swing/VAG excluded from build | Preserve distinct UI/protocol scope and implement qualified native subset | `not_implemented` | `not_launched` | `hardware_unqualified`; no baseline normal-build VAG claim | `AUDIT-01`, `FDG-016`; excluded source does not prove availability. |
| `ADB-031` | Demo mode simulates data | Clearly recorded/offline demonstration using authorized real recordings | `not_implemented` | `not_launched` | `not_applicable`; no fabricated runtime fixture permitted | `ADB-SRC`; never impersonates a connected live vehicle. |
| `ADB-032` | Android platform delivery | Native mobile packaging/provider/UI qualification if shipped | `not_implemented` | `not_launched` | `hardware_unqualified`; Android build/device work absent | `ADB-SRC`, `PKG-008`; desktop Tauri is not Android parity. |

## FreeDiag application, protocols, and public library

Rust semantic replacements do not promise drop-in C ABI compatibility or claim
that a CLI help page is an implemented diagnostic workflow.

| Feature ID | Source baseline | Native outcome | Implementation | Native review | Hardware scope / blocker | Evidence / remaining acceptance |
| --- | --- | --- | --- | --- | --- | --- |
| `FDG-001` | Real interactive scantool CLI | Native bounded diagnostic command workflows and honest failures | `not_implemented` | `not_launched` | `hardware_unqualified` for vehicle reads | `FDG-SRC`, `SDK-002`; no external `scantool` launch. |
| `FDG-002` | Public L0 device API | Native allocate/config/open/close/reuse lifecycle semantics | `not_implemented` | `not_launched` | `hardware_unqualified`; provider lifecycle required | `scantool\diag_l0.h`; preserve explicit resource ownership/errors. |
| `FDG-003` | Public L1 transport/flags | Native link capabilities/framing/provider flags | `not_implemented` | `not_launched` | `hardware_unqualified` | `FDG-SRC`; constants are not implementations. |
| `FDG-004` | Public L2 connections/timing | Native addressed sessions, initialization, timeouts/keepalive/cancel | `not_implemented` | `not_launched` | `hardware_unqualified`; qualified legacy hardware | `scantool\diag_l2.h`; no unbounded legacy timing loop. |
| `FDG-005` | L3 SAE J1979 engine | Native generic read-only diagnostics independent of CLI | `not_implemented` | `not_launched` | `hardware_unqualified` | `FDG-SRC`, `CORE-013`; source-compilation alone insufficient. |
| `FDG-006` | AIF/libdiag messages/callbacks | Documented safe Rust result/buffer/error/lifecycle contracts | `not_implemented` | `not_launched` | `not_applicable` | `FDG-SRC`; do not claim C binary compatibility. |
| `FDG-007` | OS serial/interface providers | Native configured discovery and real bounded device I/O | `not_implemented` | `not_launched` | `hardware_unqualified`; each driver/device scope | `FDG-SRC`; no subprocess or privileged scheduling substitute. |
| `FDG-008` | ISO 9141 source | Qualified native read-only initialization/framing/timing | `not_implemented` | `not_launched` | `hardware_unqualified`; K-line hardware/vehicle required | `FDG-SRC`; ELM protocol labels alone insufficient. |
| `FDG-009` | ISO 14230/KWP2000 source | Native bounded read-only KWP sessions and negative-response handling | `not_implemented` | `not_launched` | `hardware_unqualified`; applicable hardware/vehicle | `FDG-SRC`; fast/slow initialization qualified separately. |
| `FDG-010` | SAE J1850 PWM source | Qualified native PWM reads and protocol reporting | `not_implemented` | `not_launched` | `hardware_unqualified`; PWM-capable hardware/vehicle | `FDG-SRC`; Ford SCP not inferred from generic CAN. |
| `FDG-011` | SAE J1850 VPW source | Qualified native VPW reads and protocol reporting | `not_implemented` | `not_launched` | `hardware_unqualified`; VPW-capable hardware/vehicle | `FDG-SRC`; separate from PWM qualification. |
| `FDG-012` | CAN callback table `NULL` | Actual native CAN provider/engine, not inherited support | `not_implemented` | `not_launched` | `hardware_unqualified`; provider/interface absent | `AUDIT-01`, `CAN-002`; source symbol gives no CAN credit. |
| `FDG-013` | Generic DTC/readiness/identity work | Typed native read-only results and partial errors | `not_implemented` | `not_launched` | `hardware_unqualified` | `FDG-SRC`, `CORE-013`; per-service scope required. |
| `FDG-014` | Volvo diagnostic source/tables | Licensed native applicable Volvo read-only decoders | `not_implemented` | `not_launched` | `hardware_unqualified`; definitions/provider/vehicle missing | `AUDIT-01`; Volvo tables are not Ford coverage. |
| `FDG-015` | Volvo-specific scantool workflows | Native module/read-only workflow with actual addressing/results | `not_implemented` | `not_launched` | `hardware_unqualified`; exact Volvo/module matrix needed | `scantool\scantool_850`; no generic all-Volvo claim. |
| `FDG-016` | VAG CLI help-only; protocol source exists | Real qualified native read-only VAG workflow | `not_implemented` | `not_launched` | `hardware_unqualified`; protocol/applicability work | `AUDIT-01`; help/source presence is not an implemented CLI path. |
| `FDG-017` | Legacy/raw protocol interfaces | Typed provider extensibility preserving message/timing ownership | `not_implemented` | `not_launched` | `hardware_unqualified`; each protocol separate | `FDG-SRC`; extensibility is not automatic protocol coverage. |
| `FDG-018` | Dyno analysis source | Explicit read-only/offline estimates with assumptions/uncertainty | `not_implemented` | `not_launched` | `hardware_unqualified` for measured input accuracy | `scantool\dyno.*`; no generated power/torque or unsafe road procedure. |
| `FDG-019` | Protocol/CLI logging | Native structured raw/decoded correlation, capture and inspection | `not_implemented` | `not_launched` | `not_applicable`; actual vehicle trace coverage separate | `FDG-SRC`, `CORE-011`; telemetry logs are not complete raw protocol logs. |
| `FDG-020` | Config/interface settings | Validated native configuration/help/persistence with safe defaults | `not_implemented` | `not_launched` | `not_applicable` | `FDG-SRC`; no arbitrary IOCTL/raw-command bypass. |
| `FDG-021` | 19 plaintext simulator `.db` files | Bounded labeled offline fixture-format inspection if supported | `not_implemented` | `not_launched` | `not_applicable`; no real-capture qualification | `AUDIT-01`; not SQL, no production fake vehicle/simulator provider. |
| `FDG-022` | Clear/raw-send command scope | Preserve roadmap but deny vehicle-changing/raw dispatch | `blocked_safety_design` | `not_launched` | `blocked_safety_design` | `FDG-SRC`; request typing and operation-specific safety design required. |

## CarHackingTools history, installer, and catalog

Installing/cataloging an application is a management feature. It must not be
counted as implementation of that application's diagnostic, simulator, RF,
analysis, or CAN capabilities.

| Feature ID | Source baseline | Native outcome | Implementation | Native review | Hardware scope / blocker | Evidence / remaining acceptance |
| --- | --- | --- | --- | --- | --- | --- |
| `CHT-001` | Historical real CarInfo script | Native actual basic vehicle identity/available parameter report | `not_implemented` | `not_launched` | `hardware_unqualified`; real OBD reads required | `CHT-HIST` at `6184c52`; not current eight-file implementation. |
| `CHT-002` | Historical real obd_info script | Native bounded discovery/readout of actually supported OBD commands | `not_implemented` | `not_launched` | `hardware_unqualified` | `CHT-HIST`; no placeholder "all data" dump. |
| `CHT-003` | Current tool/adapter catalog | Provenance/license/platform/capability inventory with honest external labels | `not_implemented` | `not_launched` | `not_applicable` | `CHT-SRC`; entries do not grant native feature credit. |
| `CHT-004` | `toolinstall.sh` installs external packages | Documented native dependency/package provisioning and actual status | `not_implemented` | `not_launched` | `not_applicable`; platform/package/licensing decisions | `CHT-SRC`; never execute its Linux shell installer as the diagnostic engine. |
| `CHT-005` | `workstationinstall.sh` environment setup | Supported native developer/release setup with reproducible dependencies | `not_implemented` | `not_launched` | `not_applicable` | `CHT-SRC`, `TOOLCHAIN-01`; Rust installed is only one prerequisite. |
| `CHT-006` | can-utils/SavvyCAN/Kayak/Wireshark references | Actual native receive/capture/filter/analysis workbench | `not_implemented` | `not_launched` | `hardware_unqualified`; native CAN provider required | `CHT-SRC`, `CAN-003`; not third-party process launches. |
| `CHT-007` | Python-OBD/PyOBD/OBD-Monitor references | Actual native generic diagnostic reads/visualization | `not_implemented` | `not_launched` | `hardware_unqualified` | `CHT-SRC`, `ADB-007`; catalog entries are not embedded engines. |
| `CHT-008` | ICSim/UDSim simulator references | Explicit offline replay/demonstration boundary | `not_implemented` | `not_launched` | `not_applicable`; no fabricated production samples | `CHT-SRC`; simulator binaries are not included/native or real captures. |
| `CHT-009` | GNU Radio/TPM/RF references | Honest separate RF/auxiliary research/provider scope, no invented coverage | `not_implemented` | `not_launched` | `hardware_unqualified`; RF hardware/protocol/data absent | `CHT-SRC`; CAN/OBD support does not imply RF support. |
| `CHT-010` | Security/active tooling links | Retain blocked active-research/injection scope | `blocked_safety_design` | `not_launched` | `blocked_safety_design` | `CHT-SRC`; third-party install/run cannot bypass native read-only policy. |

## awesome-canbus categories and native CAN workbench

These rows translate catalog categories into bounded native outcomes. They do
not claim parity with every application behind the 218 URLs.

| Feature ID | Source baseline | Native outcome | Implementation | Native review | Hardware scope / blocker | Evidence / remaining acceptance |
| --- | --- | --- | --- | --- | --- | --- |
| `CAN-001` | 218-URL reference collection | Searchable provenance/license/category inventory | `not_implemented` | `not_launched` | `not_applicable` | `CAN-CAT`; no linked implementation credit. |
| `CAN-002` | SocketCAN/USB/vendor/provider categories | Real native interface/provider discovery and receive-only negotiation | `not_implemented` | `not_launched` | `hardware_unqualified`; no native CAN interface qualification | `CAN-CAT`; library/device existence alone insufficient. |
| `CAN-003` | Sniffer/monitor applications | Actual native frame receive/filter/search/rate/drop reporting | `not_implemented` | `not_launched` | `hardware_unqualified`; receive provider required | `CAN-CAT`; preserve ID/flags/DLC/bus/time. |
| `CAN-004` | CAN FD hardware/firmware links | Explicit qualified CAN FD receive/frame semantics | `not_implemented` | `not_launched` | `hardware_unqualified`; FD device/bus required | `CAN-CAT`; classical CAN does not imply FD. |
| `CAN-005` | Capture/log tools | Native durable raw frame recording and documented import/export formats | `not_implemented` | `not_launched` | `hardware_unqualified` for capture; offline formats separate | `CAN-CAT`; candump/CSV/ASC/PCAP each needs real implementation. |
| `CAN-006` | Replay/analysis frameworks | Offline time alignment, seek, comparison, bookmarks and plots | `not_implemented` | `not_launched` | `not_applicable` | `CAN-CAT`; no on-vehicle replay and no generated frames. |
| `CAN-007` | DBC decoders/editors | Licensed native DBC parsing, scaling, signed/endian/multiplexed decoding | `not_implemented` | `not_launched` | `hardware_unqualified` for vehicle definitions | `CAN-CAT`; real input/provenance and unsupported constructs required. |
| `CAN-008` | KCD/conversion/database tools | Native documented KCD/interchange with fidelity/validation report | `not_implemented` | `not_launched` | `not_applicable`; format/license work | `CAN-CAT`; URL/library name is not an importer. |
| `CAN-009` | ISO-TP stacks | Native bounded addressing/reassembly/flow control/timing | `not_implemented` | `not_launched` | `hardware_unqualified`; actual adapter/bus qualification | `CAN-CAT`; not inherited from raw CAN receive. |
| `CAN-010` | UDS frameworks | Allowlisted native read-only UDS/session/error behavior | `not_implemented` | `not_launched` | `hardware_unqualified`; module/DID definitions needed | `CAN-CAT`; security/routines/writes not enabled. |
| `CAN-011` | J1939 projects | Native scoped PGN/SPN/address decoding and actual sources | `not_implemented` | `not_launched` | `hardware_unqualified`; catalog/vehicle/provider absent | `CAN-CAT`; not SAE J1979 parity. |
| `CAN-012` | Reverse engineering/statistical tools | Offline bounded change/frequency/correlation analysis of real traces | `not_implemented` | `not_launched` | `not_applicable` | `CAN-CAT`; analysis labels hypotheses, not confirmed signal meanings. |
| `CAN-013` | Network/gateway/broker tools | Explicit opt-in authenticated read-only observation forwarding | `not_implemented` | `not_launched` | `hardware_unqualified`; provider/network validation | `CAN-CAT`; no default bus bridge or remote control. |
| `CAN-014` | C/C++/Python/C#/Go/Java libraries | Documented native SDK/interoperability, not source-language binary parity | `not_implemented` | `not_launched` | `not_applicable` | `CAN-CAT`, `SDK-001`; wrappers around those libraries do not count. |
| `CAN-015` | MCU/board/adapter firmware/hardware | Accurate provider/hardware compatibility inventory | `not_implemented` | `not_launched` | `hardware_unqualified`; each device/firmware scope | `CAN-CAT`; catalog does not implement electronics or firmware. |
| `CAN-016` | Emulator/simulator/bench links | Labeled offline inspection/replay without a fake live provider | `not_implemented` | `not_launched` | `not_applicable` | `CAN-CAT`; real sanitized captures only for this delivery. |
| `CAN-017` | Injection/fuzz/MITM/active research | Retain roadmap with denied native vehicle dispatch | `blocked_safety_design` | `not_launched` | `blocked_safety_design` | `CAN-CAT`; no external-tool bypass. |
| `CAN-018` | Bootloader/flasher links | Separate future authorized programming provider track | `blocked_safety_design` | `not_launched` | `blocked_safety_design`; calibration/recovery/HIL absent | `CAN-CAT`; not native programming support. |

## Existing Darbot browser and WinUI migration

`LEGACY-LAUNCH-01` is actual launched baseline evidence only. A matching native
window must still be launched, reviewed, and identified separately.

| Feature ID | Source baseline | Native outcome | Implementation | Native review | Hardware scope / blocker | Evidence / remaining acceptance |
| --- | --- | --- | --- | --- | --- | --- |
| `WEB-001` | Flask dashboard/assets and canonical data | Native same-origin browser dashboard served by Rust | `partial_source` | `not_launched` | `not_applicable` | `LEGACY-LAUNCH-01`; existing assets only, native host pending. |
| `WEB-002` | Legacy health/status/adapters | Native service/adapter/vehicle status and actual discovery | `not_implemented` | `not_launched` | `hardware_unqualified`; no native discovery evidence yet | `LEGACY-LAUNCH-01`, `CORE-003`; healthy is not connected. |
| `WEB-003` | Legacy telemetry schema bindings | Definition-driven v2-to-v1 compatibility with preserved quality/zero | `partial_source` | `not_launched` | `hardware_unqualified` for live end-to-end | `DISPLAY-BASE`, `CONTRACT-01`; no guessed command names. |
| `WEB-004` | Existing connection controls | Bounded native connect/disconnect UX with in-flight/error state | `partial_source` | `not_launched` | `hardware_unqualified`; no connection attempt authorized | `DISPLAY-BASE`; service request success cannot imply ECU success. |
| `WEB-005` | Diagnostics page/legacy providers | Typed native identity/readiness/DTC/errors and capability scope | `not_implemented` | `not_launched` | `hardware_unqualified` | `LEGACY-LAUNCH-01`; baseline screenshot is not native diagnostic data. |
| `WEB-006` | External tool/CAN/Holley/manual controls | Preserve understandable scope; native unsupported/denied states, no launcher credit | `not_implemented` | `not_launched` | `hardware_unqualified`; active operations separately blocked | `FORD-BASE`, `CHT-SRC`; no canned native success. |
| `WIN-001` | Real WinUI host for local service | Genuine Tauri window/lifecycle using the Rust service | `implemented_source` | `not_launched` | `not_applicable` | `HOST-VALIDATE-02`; default Tauri source checks, actual window/lifecycle review still pending. |
| `WIN-002` | WinUI/browser shared WIP | Native asset embedding, deep reload/navigation and state persistence | `partial_source` | `not_launched` | `not_applicable` | `DISPLAY-BASE`; existing shared assets need actual host review. |
| `WIN-003` | Windows desktop deployment | Native install/start/shutdown, DPI/resizing/accessibility and recovery | `not_implemented` | `not_launched` | `not_applicable` | `PKG-002`; no dependency on a legacy .NET/Python host. |
| `WIN-004` | Legacy/native comparison request | Actual launched side-by-side screenshots and evidence-backed differences | `not_implemented` | `not_launched` | `not_applicable`; both remain disconnected for review | `LEGACY-LAUNCH-01`; native screenshots not yet supplied. |

### Display presets and shared presentation

All eleven presets are presentation targets. Every row still needs native-origin
launch review; no row provides a Ford/Holley protocol decoder.

| Feature ID | Source baseline | Native outcome | Implementation | Native review | Hardware scope / blocker | Evidence / remaining acceptance |
| --- | --- | --- | --- | --- | --- | --- |
| `DISPLAY-001` | `fobd` live preset | Preserve preset/selection/bindings without enhanced Ford claim | `partial_source` | `not_launched` | `not_applicable`; actual Ford data depends on `FOBD-*` | `DISPLAY-BASE`; existing renderer only. |
| `DISPLAY-002` | 2020 Explorer ST preset | Original layout with actual generic/enhanced source distinctions | `partial_source` | `not_launched` | `not_applicable`; no Explorer decoder qualification | `DISPLAY-BASE`; preset is not vehicle identity. |
| `DISPLAY-003` | 2017 Raptor preset | Preserve actual-source layout and honest missing enhanced channels | `partial_source` | `not_launched` | `not_applicable`; no Raptor decoder qualification | `DISPLAY-BASE`; no fabricated gear/drive mode. |
| `DISPLAY-004` | Holley 553-108 compact 3.5-inch reference | Native original compact layout | `partial_source` | `not_launched` | `not_applicable`; no ECU tuning/transport credit | `DISPLAY-BASE`; viewport/layout review pending. |
| `DISPLAY-005` | Holley 553-200 5-inch reference | Native original layout with source-aware channels | `partial_source` | `not_launched` | `not_applicable`; product excludes Sniper 2 | `DISPLAY-BASE`; GPS needs actual GPS source. |
| `DISPLAY-006` | Holley 553-200X Sniper 2 5-inch reference | Native original Sniper 2-reference layout only | `partial_source` | `not_launched` | `not_applicable`; M8/BLE support independent | `DISPLAY-BASE`, `HOLLEY-003`. |
| `DISPLAY-007` | Holley 553-106 7-inch reference | Native 800 x 480 functional composition | `partial_source` | `not_launched` | `not_applicable`; product excludes Sniper 2 | `DISPLAY-BASE`; no copied artwork/firmware. |
| `DISPLAY-008` | Holley 553-112 6.86-inch Pro reference | Native 1280 x 480 wide layout | `partial_source` | `not_launched` | `not_applicable`; physical LEDs/I/O not implemented | `DISPLAY-BASE`; log playback/alarms separate. |
| `DISPLAY-009` | Holley 553-112X M8 Pro reference | Native original wide Sniper 2-reference layout | `partial_source` | `not_launched` | `not_applicable`; no native M8 transport credit | `DISPLAY-BASE`. |
| `DISPLAY-010` | Holley 553-111 12.3-inch Pro reference | Native original large wide layout | `partial_source` | `not_launched` | `not_applicable`; no HP/Dominator tuning | `DISPLAY-BASE`; reference resolution is not hardware equivalence. |
| `DISPLAY-011` | Holley 553-111X M8 Pro reference | Native original large Sniper 2-reference layout | `partial_source` | `not_launched` | `not_applicable`; vendor excludes wizard/tuning | `DISPLAY-BASE`; no protocol/odometer inference. |
| `DISPLAY-012` | Sport/Tech/Classic/Minimalist | Preserve all four style IDs/preferences/readability | `partial_source` | `not_launched` | `not_applicable` | `DISPLAY-BASE`, `LEGACY-LAUNCH-01`; native selection/reload pending. |
| `DISPLAY-013` | Numeric/radial widgets | Native-bound actual readings with valid zero and null em dash | `partial_source` | `not_launched` | `hardware_unqualified` for live/zero/stale end-to-end | `DISPLAY-BASE`; disconnected rendering only is limited evidence. |
| `DISPLAY-014` | Source/metric/US conversions | Preserve quantity-correct temperature/speed/pressure conversion | `partial_source` | `not_launched` | `not_applicable`; live input qualification separate | `DISPLAY-BASE`; unknown units retain source semantics. |
| `DISPLAY-015` | Widget selection/discovered paths | Preserve visibility, stable IDs and persisted dynamic selections | `partial_source` | `not_launched` | `not_applicable` | `DISPLAY-BASE`; native definitions/projection review pending. |
| `DISPLAY-016` | 120-point history and min/max | Preserve real-observation bounded history and scoped reset | `partial_source` | `not_launched` | `hardware_unqualified` for changing live samples | `DISPLAY-BASE`; not durable logging or lifetime counters. |
| `DISPLAY-017` | Expanded instrument view | Native instrument sizing/scroll/exit without host fullscreen dependency | `partial_source` | `not_launched` | `not_applicable` | `DISPLAY-BASE`; compact/wide native viewport review pending. |
| `DISPLAY-018` | Missing/stale/disconnected states | Native source-aware freshness/quality/reason and no zero fill | `partial_source` | `not_launched` | `hardware_unqualified` for real transitions | `DISPLAY-BASE`; replay and live state cannot mix. |
| `DISPLAY-019` | Remaining chart/log requirements | Actual durable replay/time-axis/seek and offline graph workflow | `not_implemented` | `not_launched` | `not_applicable` | `DISPLAY-BASE`, `CORE-012`; no history-as-playback substitution. |
| `DISPLAY-020` | Remaining warning/shift requirements | Configurable alarms/status/shift rules with unknown-source state | `not_implemented` | `not_launched` | `hardware_unqualified` for actual threshold inputs | `DISPLAY-BASE`; display scales are not vehicle limits. |
| `DISPLAY-021` | Remaining gauge types/layout editing | Bargraphs/status/valid AFR comparison and position/size/import/export | `not_implemented` | `not_launched` | `not_applicable`; valid source prerequisites retained | `DISPLAY-BASE`; radial/numeric alone is a subset. |
| `DISPLAY-022` | GPS/auxiliary/I/O references | Real qualified source presentation and identity | `not_implemented` | `not_launched` | `hardware_unqualified`; provider/device missing | `DISPLAY-BASE`, `ADB-027`, `ADB-028`; no derived fake channels. |

## Ford `fobd`

Generic emissions results do not qualify Ford enhanced modules. All native Ford
rows need source and scoped hardware evidence independent of Python availability.

| Feature ID | Source baseline | Native outcome | Implementation | Native review | Hardware scope / blocker | Evidence / remaining acceptance |
| --- | --- | --- | --- | --- | --- | --- |
| `FOBD-001` | Python generic PCM/capability foundation | Honest native generic scope/topology/capabilities | `not_implemented` | `not_launched` | `hardware_unqualified`; no enhanced module claim | `FORD-BASE`, `CORE-009`; no invented module identities. |
| `FOBD-002` | Planned Ford topology | Native bounded bus/module discovery and actual addressing | `not_implemented` | `not_launched` | `hardware_unqualified`; profiles/adapter/vehicle required | `FORD-BASE`; generic response is not a full topology scan. |
| `FOBD-003` | Planned enhanced PIDs/DIDs | Licensed native vehicle/strategy/module-specific decoding | `not_implemented` | `not_launched` | `hardware_unqualified`; manufacturer definitions missing | `FORD-BASE`; no universal Ford/BCM claims. |
| `FOBD-004` | Generic DTC foundation; enhanced target | Actual per-module Ford DTC/status/description reads | `not_implemented` | `not_launched` | `hardware_unqualified`; Ford service/catalog work | `FORD-BASE`; generic categories do not establish all-module parity. |
| `FOBD-005` | Planned aggregation | Fair native multi-module/bus scheduler and achieved cadence | `not_implemented` | `not_launched` | `hardware_unqualified`; map/switch/provider constraints | `FORD-BASE`, `CORE-014`; no overwritten duplicate signals. |
| `FOBD-006` | Planned HS/MS support | Qualified automatic/command/manual switching facts and behavior | `not_implemented` | `not_launched` | `hardware_unqualified`; actual switch-capable hardware | `FORD-BASE`; device name alone insufficient. |
| `FOBD-007` | Planned ISO-TP/UDS | Qualified Ford read-only transport/session/application behavior | `not_implemented` | `not_launched` | `hardware_unqualified`; protocols/DIDs/vehicle needed | `FORD-BASE`, `CAN-009`, `CAN-010`. |
| `FOBD-008` | Planned J2534 | Native Windows driver/device inspection and qualified bounded reads | `not_implemented` | `not_launched` | `hardware_unqualified`; driver/device/license absent | `FORD-BASE`; DLL listing is not a provider. |
| `FOBD-009` | Planned legacy Ford protocols | Qualified ISO9141/KWP/J1850/other explicitly supported reads | `not_implemented` | `not_launched` | `hardware_unqualified`; electrical/provider/vehicle scope | `FORD-BASE`, `FDG-008`; no inferred UBP support. |
| `FOBD-010` | Separate Ford OBD-I target | Actual EEC-IV/V hardware-qualified read-only scope | `not_implemented` | `not_launched` | `hardware_unqualified`; connector/electrical/procedure work | `FORD-BASE`; not supplied by normal Bluetooth OBD-II. |
| `FOBD-011` | Planned profiles | Native verified identity/module profile store/invalidation/import/export | `not_implemented` | `not_launched` | `hardware_unqualified` for identity acquisition | `FORD-BASE`; preserve original unknown/known identity. |
| `FOBD-012` | Planned configuration read/backup | Authorized read-only As-Built/configuration parse/checksum/backup/diff | `not_implemented` | `not_launched` | `hardware_unqualified`; licensed/user-authorized source missing | `FORD-BASE`; read/backup separate from writes. |
| `FOBD-013` | Planned catalog/status | Versioned licensed definitions/applicability/validation registry | `not_implemented` | `not_launched` | `not_applicable`; actual reusable data missing | `FORD-BASE`; no private FORScan database reuse. |
| `FOBD-014` | Planned on-board tests | Only explicitly proven non-actuating read-only monitor/test results | `not_implemented` | `not_launched` | `hardware_unqualified`; semantics/applicability review | `FORD-BASE`; unknown routines remain denied. |
| `FOBD-015` | Generic clear baseline/enhanced clear target | Retain scope; deny all native clear-DTC dispatch | `blocked_safety_design` | `not_launched` | `blocked_safety_design` | `FORD-BASE`; prior Python confirmation is not native authorization. |
| `FOBD-016` | Output-control target | Separately authorized/qualified output provider and deadman design | `blocked_safety_design` | `not_launched` | `blocked_safety_design` | `FORD-BASE`; no actuator command during this work. |
| `FOBD-017` | Service-procedure target | Typed applicable procedures with safe cancellation/recovery | `blocked_safety_design` | `not_launched` | `blocked_safety_design` | `FORD-BASE`; remains product scope, not implementation. |
| `FOBD-018` | Configuration-write target | Qualified backup/write/read-back/recovery transaction | `blocked_safety_design` | `not_launched` | `blocked_safety_design` | `FORD-BASE`; separate power/hardware/data program. |
| `FOBD-019` | PATS/security target | Lawfully authorized licensed provider and exact vehicle matrix | `blocked_safety_design` | `not_launched` | `blocked_safety_design`; provider absent | `FORD-BASE`; no seed/key bypass or inferred support. |
| `FOBD-020` | Firmware/programming target | Separate qualified calibration/flash/recovery implementation | `blocked_safety_design` | `not_launched` | `blocked_safety_design`; provider/data/HIL absent | `FORD-BASE`; another product's discontinuation does not delete scope. |

## Holley transport, decoding, and device functions

| Feature ID | Source baseline | Native outcome | Implementation | Native review | Hardware scope / blocker | Evidence / remaining acceptance |
| --- | --- | --- | --- | --- | --- | --- |
| `HOLLEY-001` | Eight display references | Preserve layout-versus-protocol separation in capability/UI | `partial_source` | `not_launched` | `not_applicable` | `DISPLAY-BASE`; no protocol credit from a preset. |
| `HOLLEY-002` | Legacy Bluetooth Classic/RFCOMM path | Actual native Classic transport status without BLE/ECU claim | `not_implemented` | `not_launched` | `hardware_unqualified`; device/protocol needed | `DISPLAY-BASE`; socket success is not Sniper telemetry. |
| `HOLLEY-003` | 558-498 documented BLE module | Actual authorized BLE discovery/session/notification provider | `not_implemented` | `not_launched` | `hardware_unqualified`; UUID/session definitions and hardware missing | `DISPLAY-BASE`; do not invent protocol constants. |
| `HOLLEY-004` | Documented CAN 1 M8 physical path | Qualified native Holley CAN/M8 read provider and exact ECU compatibility | `not_implemented` | `not_launched` | `hardware_unqualified`; interface/protocol/data required | `DISPLAY-BASE`; CAN 2 behavior and SKU generations not assumed. |
| `HOLLEY-005` | Monitoring/logging product behavior | Licensed native telemetry definitions/units/provenance/recording | `not_implemented` | `not_launched` | `hardware_unqualified`; decoder/license/device missing | `DISPLAY-BASE`; generic OBD data is not Holley ECU data. |
| `HOLLEY-006` | GPS/odometer/display references | Actual sourced GPS/trip/odometer semantics and persistence | `not_implemented` | `not_launched` | `hardware_unqualified`; real GPS/ECU source needed | `DISPLAY-BASE`; display counter is not vehicle lifetime mileage. |
| `HOLLEY-007` | Generation/SKU compatibility differences | Versioned actual device/ECU capability matrix | `not_implemented` | `not_launched` | `hardware_unqualified`; no qualified Holley matrix | `DISPLAY-BASE`; Sniper 1/2/HP/Dominator/Terminator not interchangeable. |
| `HOLLEY-008` | Vendor tuning/wizard/control scope | Retain scoped target; deny native vehicle-changing operations | `blocked_safety_design` | `not_launched` | `blocked_safety_design`; protocol/license/safety design absent | `DISPLAY-BASE`; some referenced SKUs explicitly exclude tuning. |

## Native SDK, bot, and automation surfaces

| Feature ID | Source baseline | Native outcome | Implementation | Native review | Hardware scope / blocker | Evidence / remaining acceptance |
| --- | --- | --- | --- | --- | --- | --- |
| `SDK-001` | Java library/libdiag/Python API baselines | Actual reusable `obd-bot-core` methods/models/errors/documented lifecycle | `implemented_source` | `not_launched` | `hardware_unqualified` for vehicle methods | `CORE-VALIDATE-03`; frozen initial numeric/single-scope contract only, not the full semantic target. |
| `SDK-002` | FreeDiag/legacy CLI behavior | Native typed command groups, JSON/help/exit/cancel semantics | `not_implemented` | `not_launched` | `hardware_unqualified` for vehicle commands | `FDG-001`; `--headless` alone is not full diagnostic CLI. |
| `SDK-003` | Existing local HTTP | Actual frozen native route wiring, direct DTO arrays and structured errors | `implemented_source` | `not_launched` | `hardware_unqualified` for real diagnostic route results | `HOST-VALIDATE-02`; compiled core wiring/boundary checks, launched endpoint outcomes still pending. |
| `SDK-004` | Legacy compatibility consumers | Explicit native schema-1 projection from definitions/cache | `implemented_source` | `not_launched` | `not_applicable`; live projection qualification separate | `HOST-VALIDATE-02`; null/zero/stale/timestamp boundaries checked without hardware. |
| `SDK-005` | Manifest-only MCP | Native MCP initialization/discovery/typed invocation/cancel/error transport | `not_implemented` | `not_launched` | `not_applicable`; actual server absent | `AUDIT-01`; manifests do not count as MCP implementation. |
| `SDK-006` | Requested bot behavior | Evidence-grounded read-only diagnostics/recording analysis/plans | `not_implemented` | `not_launched` | `hardware_unqualified` for actual live analysis | `SPECIFICATION.md`; no hallucinated PIDs or self-authorized commands. |
| `SDK-007` | Planned external/plugin interfaces | Versioned schema/docs/capabilities and restricted native extension contract | `not_implemented` | `not_launched` | `not_applicable` | `ADB-025`; no arbitrary subprocess/raw-write/filesystem bypass. |
| `SDK-008` | Canonical snapshots/polling | Bounded typed subscriptions/streaming if delivered | `not_implemented` | `not_launched` | `hardware_unqualified` for live cadence | `CORE-005`; not a frozen initial route, coordinate additions. |
| `SDK-009` | Ford API roadmap | Actual native `fobd` capability/topology/catalog/read tools | `not_implemented` | `not_launched` | `hardware_unqualified`; Ford providers/data absent | `FORD-BASE`; generic HTTP/MCP wrapper does not supply Ford coverage. |

## Packaging, launch review, and release

| Feature ID | Source baseline | Native outcome | Implementation | Native review | Hardware scope / blocker | Evidence / remaining acceptance |
| --- | --- | --- | --- | --- | --- | --- |
| `PKG-001` | New frozen Rust target | Locked/pinned `obd-bot-*` workspace with reproducible native build | `partial_source` | `not_launched` | `not_applicable` | `TOOLCHAIN-01`, `HOST-BUILD-03`; actual desktop debug build passed, integrated release/package/reproducibility evidence pending. |
| `PKG-002` | WinUI Windows-host baseline | Genuine Windows Tauri artifact with documented WebView2/runtime prerequisites | `partial_source` | `not_launched` | `not_applicable` | `HOST-BUILD-03`; debug executable exists without Python/.NET/Java engine; release/install/prerequisite review remains open. |
| `PKG-003` | Flask service/browser assets | Embedded native headless API/assets and desktop same-origin lifecycle | `implemented_source` | `not_launched` | `not_applicable` | `HOST-VALIDATE-02`; actual launch and UI-complete asset rebuild remain open. |
| `PKG-004` | User screenshot requirement | Actual native/legacy side-by-side review with console/network/API states | `not_implemented` | `not_launched` | `not_applicable`; disconnected review is intentional | `LEGACY-LAUNCH-01`; only legacy screenshots supplied so far. |
| `PKG-005` | Existing version declarations | Consistent Rust/product/Python/MCP/WinUI release declarations and notes | `not_implemented` | `not_launched` | `not_applicable` | Integration owner scope; no version bump inferred from source edits. |
| `PKG-006` | Release/distribution obligations | Native install/uninstall/update policy, hashes/notices/SBOM/signing decision | `not_implemented` | `not_launched` | `not_applicable` | `ADB-SRC`, `FDG-SRC`; resolve GPL/data provenance before reuse. |
| `PKG-007` | Existing user data/preferences | Per-user durable paths/migrations/privacy and WIP preservation | `partial_source` | `not_launched` | `not_applicable` | `CORE-VALIDATE-03`, `UI-SOURCE-01`; SQLite migration/lease and preserved preferences exist; broad legacy-data migration/privacy review remains open. |
| `PKG-008` | Android and desktop baselines | Published actual OS/architecture/provider support matrix | `not_implemented` | `not_launched` | `hardware_unqualified` per provider/platform | `ADB-032`; Rust/Tauri portability is not tested platform parity. |
| `PKG-009` | Read-only product policy | Native default-deny across UI/HTTP/SDK/CLI/MCP/plugins | `partial_source` | `not_launched` | `not_applicable`; no active vehicle dispatch authorized | `HOST-VALIDATE-02`; HTTP unsupported/write boundaries checked; full surface/core/UI handoff still open. |
| `PKG-010` | Local service/security boundaries | Loopback/host/origin validation, restricted assets/files, privacy controls | `partial_source` | `not_launched` | `not_applicable` | `HOST-VALIDATE-02`; Host/Origin/body/ID boundaries checked; full launched/privacy review remains open. |

## Current review record and next evidence

### Legacy baseline received

- Actual Python dashboard and diagnostics captured as separate baseline views at
  1440 x 900 for later side-by-side comparison; use the two exact
  `LEGACY-LAUNCH-01` paths above.
- Service healthy; vehicle disconnected. COM3 OBDLink MX+ and COM4 serial
  discovery are legacy observations only.
- No vehicle connection/read, pairing, clearing, CAN transmission, or other
  vehicle-changing command was performed for this baseline.
- Shared UI implementation was authorized only after capture. Its native
  projection/recording/diagnostic changes still require delivered source and
  launched native review before the corresponding rows advance.

### Native integration check received

- The host's GUI-free compilation passed against the actual core facade with no
  API mismatch (`HOST-CHECK-01`).
- Host boundary validation subsequently passed all seven focused cases, and the
  full default-feature Tauri source check passed (`HOST-VALIDATE-02`). This
  advances bounded host source outcomes, not launched or hardware outcomes.
- All frozen native routes and explicit legacy projections/policy outcomes are
  written and wired to the native core. Missing recordings return HTTP 404 with
  the core `unavailable` code preserved; partial diagnostics remain HTTP 200 with
  their actual errors. Unsupported DTC categories remain unavailable rather than
  being projected as a false empty success.
- The desktop executable target is `target\debug\obd-bot.exe`; its desktop
  executable build/launch is not established by compilation checks.
- Shared assets are embedded at build time. An integrated rebuild after UI
  completion is required before screenshot review; an earlier executable cannot
  establish review of later asset changes.
- No native server/window, adapter query, or vehicle operation was launched by
  the host owner for this compilation check.
- Core formatting/check was reported successful, but its initial parser run had
  one unresolved failure (`CORE-CHECK-01`). Do not report the complete validation
  suite as passed until a successful rerun and completed handoff are supplied.
- Recording-store ownership/lifecycle work is still in progress. The target
  requires exclusive mutation ownership so a second core cannot finalize an
  active core's sessions.

### Required completion handoff

The core, host, and UI owners provide their actual implemented scope, files,
build/lint commands and outcomes, known unsupported behavior, and any limits.
The integration owner supplies native build/package results, launch identity,
HTTP observations, and exact screenshot paths. This ledger then advances only
the rows those facts cover.

Absent real manufacturer definitions or authorized available hardware, retain
explicit blockers. Disconnected launch evidence may close an honest UI/state
workflow but cannot close real-value, transport, module, or decoder
qualification. Vehicle-changing rows remain `blocked_safety_design`; preserving
them here is deliberate scope retention, not silent removal or authorization.
