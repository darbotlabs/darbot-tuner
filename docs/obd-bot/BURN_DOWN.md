# OBD Bot per-application burn-down

Status date: 2026-11-06.

This is the delivery ledger for [the native specification](SPECIFICATION.md).
The destination is a genuine Rust engine and Tauri application. Existing Python,
WinUI, Android/Java, C, installer, and catalog behavior is comparison evidence,
not proof that its native replacement exists.

Native Rust/Tauri source, desktop launch, and a scoped real generic OBD-II drive
have now been observed. They do not establish full AndrOBD, CarHackingTools,
awesome-canbus, or FORScan parity. A linked application, agreement on a DTO,
catalog entry, build, or working generic PID must not stand in for a missing
native feature. Earlier evidence remains below as history of its exact binary
and observation, not a description of the latest working tree.

**Release 0.4.0.9 (2026-11-23):** Dependency and security maintenance only (Tauri 2.12.7,
rusqlite 0.43, tower-http 0.7, clap 4.6.8, Tauri CLI 2.12.6); no feature row changes
status. Source passes 80 Rust library checks (one hardware check ignored), strict
Clippy/rustfmt, ESLint and nine Pester contracts. Clean signed 0.4.0.9 MSIX is
installed and launched; see `NATIVE-INSTALL-20261123-09`. No vehicle connection.

**Release preparation (2026-11-06):** The user requested commit/push of the
existing 0.4.0.8 release, updated framework/documentation and a prepared
documentation-only site, explicitly without Pages publication. No vehicle
connection or query is performed. Current source passes 80 Rust library checks
(one hardware check ignored), strict Clippy/rustfmt, ESLint, PowerShell analysis
and nine Pester contracts. MSIX/public certificate SHA-256 match the release
record, and SignTool verification reports zero warnings/errors. Native API
manifest paths, contributor ownership and schema-2 documentation are reconciled.
The docs-only page renders at 1440px and 390px without overflow, broken local
anchors, scripts or browser errors. GitHub publication/build outcome is separate
from these local checks; no new hardware qualification is claimed.

**Previous installation/logging (2026-11-03):** The user authorized installation including
the audit fixes and confirmed the Raptor is safely parked, ignition on, OBDLink
connected. Source fixes passed 75 Rust tests (one hardware test ignored), strict
Clippy, formatting, ESLint, PowerShell analysis and nine Pester contracts. The
preserved WinUI host now starts/bundles native OBD Bot, not Python, and compiled
with zero warnings/errors. Clean MSIX 0.4.0.7 is now installed and launched from
its registered Start menu identity; the installed executable hash matches the
build receipt. Earlier installed 0.4.0.5 connected through OBDLink MX+ outgoing
COM3, negotiated CAN 11-bit/500k and returned live RPM/speed, including separate
7E8/7E9 responses. Gear DID 1E12 returned ECU 7E8 NRC 31 (unsupported), not a gear
value. Cached speed conflicted with the parked confirmation; the user subsequently
reconfirmed safely parked and identified the vehicle as a 2017 Raptor. No VIN or
calibration qualification is inferred from that identification.
Live review found scalar DOM bindings dropping unit/quality metadata; 0.4.0.7
contains the corrected mph/stale bindings, explicit not-yet-read Ford messages,
and manual catalog-scoped Ford sensor read buttons. After installation, two
bounded connection attempts failed while opening COM3 with Windows semaphore
timeout; no Ford requests were dispatched by 0.4.0.7. Present-device enumeration
still lists OBDLink and COM3 as OK, which is not proof of a reachable wireless
link. The installed app correctly reported vehicle_connected false and unavailable
readings during those failures. Following the user's explicit "Start datalog"
request, a new native connection attempt succeeded at 16:16:22Z. Native recording
started at 16:16:44Z with a 1000 ms snapshot interval; its saved count advanced
from one to nine with no error and 26 live generic observations. The log is left
running. Cached speed was 103 km/h, so no new enhanced Ford/diagnostic requests
were issued; only the requested log of ongoing acquisition was started. No
shift-quality or full Ford/transmission qualification is claimed. Clean 0.4.0.6
was an intermediate build only and was not installed.
**Follow-up audit/build (2026-11-03):** The log subsequently stopped on lost
vehicle responses at 16:22:57Z, preserving 352 snapshots. Its enhanced query
counters were all zero, not proof of unsupported transmission/BCM sensors.
NRC 31 from the earlier gear read is only rejection of that ECU/route/request.
Native source now fixes request-start versus response-time double throttling,
adds opt-in per-channel Ford acquisition feeding the existing cache/cards/log,
scoped rejection semantics, cached status-question selection, and responder-aware
recording analysis. 80 library tests passed (one ignored), strict Clippy and
ESLint passed; production validation and nine Pester contracts passed. Clean
0.4.0.8 is installed/launched and its executable hash matches the receipt.
Installed native status and recording-analysis APIs passed scoped checks using
the preserved real log; zero adapter queries were issued. New continuous Ford
acquisition and improved live cadence await parked-vehicle acceptance, not just
software checks. Factory-gauge parity and full transmission/BCM qualification
are not claimed.
The older unavailable-vehicle statement below describes the previous review.

**Previous acceptance gate (2026-11-02):** MSIX 0.4.0.3 is installed and launched; its offline
CAN import and disconnected status paths were observed (`NATIVE-INSTALL-20261102-03`).
Continue the unresolved per-feature work and hardware qualification below.
The prior OBDLink MX+ outgoing COM3 session returned real generic telemetry
(`NATIVE-DRIVE-20261102`); it is not currently connected. The user confirmed the
Raptor is unavailable. No surviving native drive recording is available for
shift analysis, and no new adapter connection or vehicle query is authorized by
this disconnected review. Requested refresh intervals, twelve sourced Ford
definitions, and an implemented bounded offline CAN importer remain distinct from measured
vehicle cadence, qualified enhanced Ford reads, and live CAN capture. Source
and installation reviews may advance while hardware-dependent acceptance stays
open. Application/bin `obd-bot` and component prefix `obd-bot-*` remain the
assigned naming convention.

The user accepted the initial look, then requested all-tab full-viewport fit,
consistent OCR-A, and no scrollbar (`RESPONSIVE-FOLLOWUP-01`, `DISPLAY-023`).
That full review remains open at 1440 x 900, 1280 x 720, and 980 x 640. Preserve
the source handoff (`RESPONSIVE-SOURCE-02`) and require evidence from the actual
installed revision. Do not infer completion from source readiness or the first
release's horizontal-overflow result.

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
| Native review | `launch_partial` | A real launch exercised only an explicitly named subset, empty/error state, or regressed result; remaining acceptance is open. |
| Hardware | `hardware_unqualified` | No scoped real adapter/vehicle qualification. Compilation/disconnected review cannot advance it. |
| Hardware | `hardware_qualified` | A recorded operation/adapter/provider/protocol/vehicle/definition scope passed real read-only qualification. |
| Hardware | `not_applicable` | Pure offline/presentation/packaging behavior; still requires source/launch evidence as appropriate. |
| Hardware | `blocked_safety_design` | No vehicle-changing execution is authorized by this delivery. |

`not_implemented` can still have excellent source-baseline evidence.
`partial_source` for reused UI assets is not completion of their native host/API
binding. Missing licensed manufacturer definitions, hardware, driver/provider,
or protocol documentation are blockers, not permission to insert fake values.
`launch_observed` is scoped to the named observation, not every behavior in that
row or hardware parity; `launch_partial` prevents an empty list or disconnected
error from being counted as working nonempty recording or diagnostic data.

## Evidence register

| Evidence ID | Source and what it proves |
| --- | --- |
| `NATIVE-INSTALL-20261123-09` | Clean isolated MSIX `artifacts/tauri-msix/0.4.0.9-20261123-104930-3afaec4f/install-receipt.json` built from `c1a512d`: package SHA-256 `34BC67F2BFAF12F0B522B8FA12B23BE8DE1A1FEBB4A4D7517A8EF2B70C036DF7`, SignTool /pa one file verified with zero warnings/errors (locally signed, not timestamped). Installed over 0.4.0.8 as `DarbotTuner.OBDBot` 0.4.0.9, status Ok; Start-menu launch verified, native desktop PID 38084 from the WindowsApps path. Installed EXE SHA-256 `0286FC073C2E7FB5A546D5C3746E9C300F7F8560F8F62E253A642768D14E5586` matches receipt. `/health`: runtime rust, desktop tauri, mode desktop, status healthy, disconnected, version 0.4.0. No vehicle query. |
| `RELEASE-VALIDATE-20261106` | Existing 0.4.0.8 MSIX SHA-256 `1854D63122F096CBEECD1F7FA2ADC884A83A06407A8C3EF8A7EF3327858A0BC3` and public certificate hash rechecked. SignTool /pa verification: one file verified, zero warnings/errors; locally signed and not timestamped. Current source: 80 Rust library checks passed, one hardware inventory check ignored; strict Clippy/rustfmt and production validator passed all nine Pester contracts plus ESLint/PowerShell analysis. All eleven root capability-manifest endpoints match native source; release documentation links resolve locally. Docs-only preview rendered in installed Edge at 1440x1000 and 390x844 with zero overflow/broken anchors/browser errors and no scripts. No Pages deployment or vehicle access. |
| `NATIVE-INSTALL-20261103-08` | Clean isolated MSIX `artifacts/tauri-msix/0.4.0.8-20261103-084613-96d6ffe5/install-receipt.json`: installed true, Start-menu launch verified, native desktop PID 35944. Installed EXE SHA-256 `FA252AD23F19F1C68100CB34914DCFD29B84828097698954143AEA695ED07615` matches receipt. GET recorded-session analysis returned all 352 preserved snapshots, separate 7E8/7E9 RPM/speed statistics and zero transmission samples. POST cached status returned 13 transmission/BCM facts with explicit missing coverage and nlweb_protocol_implemented false. Ford acquisition list empty, disconnected, total native query count zero. No new vehicle query or full desktop visual/cadence qualification was performed. |
| `FOBD-ACQUISITION-20261103` | Source `ford_acquisition.rs`, `engine.rs`, `analysis.rs`, `crates/fobd/src/lib.rs` and native API/UI. Actual double rate-limit bug fixed with a request-start regression; selected Ford stream requests run through the existing serial owner after four generic turns, suspend individually on no reading, and clear on connection loss. NRC31 is `request_rejected`, not universal unsupported. `/api/v1/analysis/status` selects cached facts; no NLWeb/model claims. `/api/v1/recordings/{id}/analysis` preserves actual responder groups, deduplicates sample timestamps and reports cache age, not inferred shift quality. 80 Rust library tests passed, one ignored; strict Clippy/ESLint passed. Hardware cadence/continuous Ford reads remain unqualified pending parked vehicle validation. |
| `NATIVE-LOG-20261103-07` | On explicit "Start datalog" request, installed 0.4.0.7 reconnected through native `POST /api/v1/connection` to `serial:COM3`, CAN 11-bit/500k, at `2026-11-03T16:16:22.054876500Z`. `POST /api/v1/recordings` with interval_ms 1000 started session `9de65ee4-2bb3-4e1d-af67-3b54790030c1` at `2026-11-03T16:16:44.371286600Z`. Recording status/list both advanced from one to nine saved snapshots, recording true, error null. Cached live evidence: 26 generic observations, RPM 1697.25, speed 103 km/h, separate 7E8/7E9 raw responses. User identifies vehicle as 2017 Raptor; no VIN/calibration qualification. No enhanced Ford requests/control writes were issued; unavailable transmission channels are not filled or claimed logged as live. Recording remains running after handoff. |
| `NATIVE-INSTALL-20261103-07` | Clean isolated release build `artifacts/tauri-msix/0.4.0.7-20261103-080757-de628cdd/install-receipt.json`: installed true, Start-menu launch verified, responding process 21988 in WindowsApps 0.4.0.7. Installed executable SHA-256 `BE7EA341F2F744E8FC121EB58C75DB11AAF7988A9E2C1265A967742BE9F1463C` matches the build receipt; registered Start entry is Darbot Tuner. Same-service browser review returned 49 observation rows/cards, HTTP 200 cached summary, mph preference, unavailable scalar readings and disabled Ford read buttons while disconnected. Native desktop visual qualification remains unperformed because the desktop inspection helper failed. |
| `NATIVE-CONNECTION-20261103-07` | Initial two bounded `POST /api/v1/connection` requests for discovered `serial:COM3` failed with `io_failure` while opening the serial interface: Windows semaphore timeout. Second failure timestamp `2026-11-03T16:14:10.955489500Z`, state error, protocol null, vehicle_connected false. Windows present-device enumeration reports OBDLink MX+ 54742 and COM3 as OK; exactly one OBD Bot process was observed, but another non-Darbot serial owner was not ruled out. Paired/present metadata is not a successful Bluetooth link. No pairing changes or vehicle controls were made. A later user-requested logging connection succeeded; see `NATIVE-LOG-20261103-07`. |
| `NATIVE-INSTALL-20261103-05` | Clean build `artifacts/tauri-msix/0.4.0.5-20261103-075403-28b4e8b0/install-receipt.json`: installed true, Start-menu launch verified, process 18988 in WindowsApps 0.4.0.5; SHA-256 `51AD779AE0D0BD251AD445526BA7AB71E3485923BD8CD603C360F5123CA4729D` matches the running executable. Local dashboard rendered 49 observation rows, returned 49 native definition cards and HTTP 200 cached summary. Desktop inspection helper failed; browser review used the same installed native service, not a claim of desktop visual qualification. |
| `NATIVE-READ-20261103-05` | Installed 0.4.0.5 connected through `POST /api/v1/connection` to discovered `serial:COM3`, OBDLink MX+ 54742, `iso_15765_4_can_11bit_500k`. Real RPM changed from 768 to 1225.75; per-ECU responses retained. `POST /api/v1/fobd/query` for `fobd.transmission.current_gear` returned raw `7E8037F2231`, unsupported DID 1E12. Cached speed reported 6 then 15 km/h despite the earlier parked confirmation, so no further explicit Ford/diagnostic requests were issued. Vehicle identity is user-described Raptor, not VIN/calibration-qualified. |
| `SEMANTIC-FIXES-20261103` | Native CAN analysis now groups by interface/identifier kind/ID and subtracts exact timestamps before conversion. Mode 02 validates frame identity and causal-DTC responder, preserves per-module readings and exposes partial-read errors. PID 41 reserved fields stay absent. Generic telemetry and SQLite/replay/CSV retain all ECU responses. TCP owner waits/writes are bounded and resolution has one outstanding worker. Shared dashboard presentation rejects invalid/future timestamps and missing methods were replaced at their native consumers. Cached native summary and definition-card composition are wired into the UI. Relocation notes no longer claim full parity. 75 library tests passed, one ignored; strict Clippy/format/ESLint and production validation passed. Missing external launchers, Holley BLE, J2534, live CAN, DBC/J1939 and MCP remain explicit software gaps, not hardware-only gates. |
| `SEMANTIC-PACKAGES-20261102` | Canonical Rust contracts moved from core `models.rs` to `crates/vehicle-model`; Ford definitions/decoder moved from core `fobd.rs` to `crates/fobd`. Core consumes both packages; no parallel adapter owner. Definition-only cards use exact RFC 6901 pointers, preserve responder IDs, and compose ordered decks with explicitly non-detected view/mode context. Model/Ford/core checks: 62 tests passed, one ignored; Clippy for these three packages passed with warnings denied. The native card API test passed and verified snapshot-pointer resolution, disconnected state, stopped recording and zero vehicle queries. Whole-app validation was interrupted by concurrent dashboard/server migration edits (first route-status mismatch, then a transient removed-function reference); these package checks are not a clean release/install or finished widget-sharing claim. `purgatory/README.md` establishes the retirement gate; no module is retired merely by creating it. |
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
| `CORE-CHECK-01` | Historical first run: formatting/check passed; parser checks passed 8 of 9 cases. The ambiguous padded legacy/CAN DTC expectation was subsequently corrected using explicit negotiated-protocol decoding. Superseded by `CORE-VALIDATE-03`; no hardware result. |
| `HOST-VALIDATE-02` | Host owner reports `cargo test -p obd-bot --no-default-features --quiet` passed all 7 focused non-hardware boundary tests; `cargo check -p obd-bot --quiet` passed with the default Tauri desktop feature. Source includes frozen native routes, explicit legacy projections/policy outcomes, same-origin desktop/headless serving, structured errors, and Host/Origin/body/ID/quality boundaries. Actual executable build and integrated UI rebuild are separate; no server/window or hardware was launched. |
| `CORE-VALIDATE-03` | Historical core handoff before the dependency update: formatting/check, 14 parser/store cases, and strict all-target Clippy passed. Supersedes the failed initial parser run. One owner, bounded requests/drop, SQLite ownership/independent readers, UUID confinement and CSV were implemented. Current-dependency replacement evidence is `CORE-VALIDATE-04`; no hardware result. |
| `HOST-BUILD-03` | Host owner reports `cargo build -p obd-bot --quiet` passed with the default Tauri desktop feature; actual executable exists at `target\debug\obd-bot.exe` (ProductName Darbot Tuner, version 0.4.0, 24,115,200 bytes). This debug build predates the latest UI/core/dependency changes. The integration owner must rebuild embedded assets before review. No native launch or release-package/install result is established. |
| `UI-SOURCE-01` | UI-owner handoff under `darbot_tuner\web_app`: new `static\native-api.js`, `native-workflows.js`, `native-workflows.css`, and focused integration/assets documentation changes. All 102 captured baseline HTML IDs retained (160 total); `dashboard-catalog.js` and `telemetry-bindings.js` SHA-256 unchanged from baseline; 11 presets, six task layouts, four styles and presentation preferences retained. All current JS passed `node --check`; existing `npm run lint:js -- --quiet` and whitespace checks passed. Actual Python service returned HTTP 200 for health/root/new assets while disconnected; that is legacy asset-serving evidence only. Native UI implements actual v1 projection, diagnostic/error/capability views, stored-session seek/export, and live/replay isolation. No generated telemetry, new test files, package installs, native launch, or hardware attempt was reported. |
| `REFERENCE-FDG-BUILD-01` | Integration owner built preserved FreeDiag with existing MSVC 2019/CMake and no vendor-source edits. Reference executable: `artifacts\obd-bot-review\reference-builds\freediag\scantool\Release\freediag.exe`. This is a real reference C application build, not native Rust parity. Build handoff preceded the separate help-only launch below; no hardware operation occurred. |
| `REFERENCE-FDG-LAUNCH-02` | Integration owner safely launched the built FreeDiag executable with `-h`; it exited 0 before `do_init`, with no adapter calls. Actual stdout/stderr and binary SHA are retained in `artifacts\obd-bot-review\baseline\freediag-launch.json` and `artifacts\obd-bot-review\baseline\freediag-help.txt`. Help-only reference launch; not native FreeDiag parity, diagnostic execution, or vehicle coverage. |
| `BUILD-BLOCKER-01` | Resolved regression: host rebuild failed after `rusqlite` changed from 0.37 to 0.41.1 at unsigned SQL boundaries in core `recording.rs`. Checked signed `i64` conversion now preserves public `u64` DTOs; replacement core/host validation passed (`CORE-VALIDATE-04`, `HOST-VALIDATE-05`). Historical failure retained to avoid treating stale artifacts as current. |
| `HOST-VALIDATE-04` | Host owner confirms latest host CSP/borrow fix and bounded-drop version passed `cargo fmt -p obd-bot -- --check`, strict all-target Clippy, and all 7 GUI-free boundary tests; immediate test-data cleanup left no directory. This run preceded the `rusqlite` 0.41.1 change and does not resolve `BUILD-BLOCKER-01`. No host API/source mismatch reported. CSP is local-resource-only; no shell plugin, new IPC grants, or debugging configuration was introduced. |
| `UI-LIMITS-02` | UI owner reports no remaining source blockers for the frozen current contract. Explicit limits: numeric/single-scope projection only; manual stored-snapshot seek rather than timed autoplay; last-120 actual-observation history; startup-only runtime identification requiring reload after replacement/failure; local-name fonts with no bundled font files. Nonempty replay, actual CSV download/content, native screenshots and hardware still need integrated launched evidence. Python mode retains legacy behavior and marks native-only panels unavailable. |
| `CORE-VALIDATE-04` | Current-dependency handoff: `cargo fmt -p obd-bot-core`, `cargo check -p obd-bot-core`, `cargo test -p obd-bot-core` (14 passed, 0 failures), strict all-target Clippy, and scoped whitespace checks passed. Dependencies include bundled SQLite via `rusqlite` 0.41.1, `serialport` 4.10.1 and `winreg` 0.56.0. Checked signed SQL boundaries fixed the regression without public changes. Source is confined to `crates\obd-bot-core\Cargo.toml` and `src\{lib,models,signals,discovery,protocol,engine,diagnostics,recording}`. Actual generic service scope is specified in the specification; no physical legacy/CAN/UDS stack or manufacturer provider is claimed. No device was opened. |
| `HOST-VALIDATE-05` | Current-dependency handoff after SQL fix: `cargo fmt -p obd-bot -- --check`, GUI-free `cargo check`, warning-denied all-target Clippy, and `cargo test -p obd-bot --no-default-features --quiet` all passed (7 cases, 0 failures, 0.49 seconds). Immediate test-directory cleanup confirmed. No host source/API/build-check blocker reported. Native arrays/errors/projections, UUID confinement, unsafe-method Host/Origin checks, 64 KiB body/60-second request bounds, local CSP and explicit write denial are source-backed; no filesystem/process route, privileged IPC, or native launch was added. Parent still owns latest release embedding/build/launch. |
| `NAMING-01` | Host owner clarified the explicit application assignment is "Package/bin name obd-bot"; root scripts/CI and actual validation commands intentionally use `-p obd-bot`. The `obd-bot-*` rule applies to component crates. This is a documented application exception, not an implementation defect or instruction to rename another owner's files. |
| `NATIVE-RELEASE-01` | Integration owner built the first actual integrated release in 2 minutes 38 seconds on Rust 1.99.1 with locked dependencies, then launched the genuine Tauri desktop at `2026-11-02T03:12:51Z`, PID 29980, `http://127.0.0.1:5012`, using a dedicated ignored data directory. Executable SHA-256: `C28DCC5AA70D9A976EFA74810FD9A576B9194D088CCF1222FA783F2A6A86B5F4`. Actual `/health` identifies service Darbot Tuner, engine OBD Bot, version 0.4.0, runtime rust, desktop tauri, mode desktop, `desktop_enabled: true`, and vehicle disconnected. One local release/build/startup result, not installer, independent reproducibility, or hardware qualification. |
| `NATIVE-HTTP-01` | Actual report `artifacts\obd-bot-review\native\service-review.json`, reviewed at `2026-11-02T03:13:19.938Z`, records ten observations with no probe failures: nine frozen native routes plus the legacy snapshot projection. Inventory: 18 definitions, 18 null/unavailable observations with null acquisition/source/module/raw fields, zero supported IDs, 16 capabilities, two serial candidates, zero recordings, recorder stopped/count zero. Diagnostics returns HTTP 409 with `code: disconnected`, not false empty success. Snapshot/legacy projection reads do not constitute vehicle queries. Raw responses are stored alongside the report. |
| `NATIVE-WEBVIEW-01` | `artifacts\obd-bot-review\native\webview-review.json` records actual owned Tauri WebView2 target `556A00AD7667F87CCA45F5D7F3A589C9`, not a separate browser render. At 1440 x 900, actual `dashboard-1440x900.png`, `diagnostics-1440x900.png`, and `recordings-1440x900.png` under that native directory show disconnected/unknown state, structured diagnostic panels initially not requested, and an empty native recordings browser. All 11 presets were selected; no horizontal overflow, console errors, or external resources were reported. The integration owner compared these actual captures with saved legacy baseline images and noted explicit runtime/vehicle distinction, unavailable dashes, native workflow panels, removed accent rail, and local font stack. Numeric conversion, nonempty diagnostics/replay/CSV, other viewport sizes, and hardware are not established. |
| `DISCOVERY-REGRESSION-01` | Open first-release regression in `artifacts\obd-bot-review\native\adapters.json`: COM3 and COM4 both display `Standard Serial over Bluetooth link (...)`, `preferred: false`. Native metadata investigation identifies COM3's exact bound remote peer as OBDLink MX+ 54742, while COM4 is a zero-peer/local SPP binding. Core owns the native exact-identity fix; no port was opened. Do not hardcode a COM/name or treat a source fix/old screenshot as corrected acceptance. Fresh corrected release metadata/ranking review is required. |
| `DISCOVERY-FIX-SOURCE-02` | Core source fix and actual native metadata-only probe passed; no serial port, engine connection, or app rebuild/launch. Exact SPP/PnP peer binding, native Configuration Manager present-device/ancestor metadata, BTHENUM peer/container identity and BTHPORT cached names now resolve COM3 as `OBDLink MX+ 54742 — outgoing SPP (COM3)`, preferred true, and COM4 as `Standard Serial over Bluetooth link (COM4) — incoming SPP`, preferred false. Incoming/local SPP is excluded only from automatic selection; explicit ID behavior, generic/USB fallbacks and frozen fields/IDs remain. No arbitrary hex matching or phantom port assignments. Bounds: 4,096 registry nodes, 8 ancestors, 64 peer instances. Formatting/check/strict Clippy and 17 tests passed, with one metadata probe ignored by default; explicitly running that native inventory probe passed in 0.04 seconds. Source confined to core, adding native `windows-sys` 0.61 Configuration Manager support. Fresh release HTTP/UI acceptance remains open. |
| `RESPONSIVE-FOLLOWUP-01` | User accepted the first launched look and requested better scaling across all tabs, consistent OCR-A, and specifically no scrollbar. Target sizes: 1440 x 900, 1280 x 720, 980 x 640. UI owner is active in its same scope; parent audits actual Tauri tabs. Compact/reflow or relevant navigable full-viewport cards are allowed; global zoom or hidden/clipped content is not. Current source/review work is pending combined core/UI release rebuild and fresh acceptance evidence. |
| `UI-PROVENANCE-03` | UI owner reports drive-mode catalog/flipcard WIP already existed when the responsive follow-up inspected source; its origin is not established and it was not authored by the initial native UI handoff. It is preserved, not credited as native vehicle-mode/provider/control functionality. The follow-up moves/pages existing DOM and opens existing schema content with return/focus restoration; no alternate telemetry/schema model, firmware access, or new acquisition path is claimed. Final source validation and parent rebuilt review remain separate. |
| `RESPONSIVE-SOURCE-02` | UI source-ready handoff under `darbot_tuner\web_app`: new `viewport-cards.js`/`.css`, existing DOM/CSS/JS hooks, standalone CAN reference and assets documentation. Measured named view/content paging, all-section Full viewport/Exit, schema detail/return/Escape and focus behavior are implemented; inactive content remains reachable through visible navigation. Owner reports no auto/scroll/hidden overflow mask or global zoom. OCR A Extended/OCR-A is primary throughout, with installed-font fallbacks. Syntax checks for viewport-cards/script/live-views/native-workflows/canbus JS, existing ESLint and scoped whitespace checks pass. Baseline IDs 102/102 retained, current 160 with no duplicates/missing local assets; actual eleven presets/four styles retained. No native-api/telemetry-bindings/DTO/Rust/Python/root/firmware changes, test files, fixtures, build or launch. Recorded-dashboard navigation now explicitly opens Instruments. Fresh combined native audit is still required. |
| `WORKSPACE-VALIDATE-06` | Integration owner reports integrated formatting, strict workspace Clippy, workspace tests and headless check all passed after the Windows discovery fix: 24 tests (17 core plus 7 host), with one metadata probe ignored by default. This is actual local integrated validation, not a completed remote CI run or vehicle qualification. Combined latest release build was then started; its result/new runtime review has not yet been supplied. |
| `NATIVE-EXIT-02` | Integration owner reports the prior review desktop (`native-desktop-review`, first-release PID 29980) exited normally with exit code 0; no crash was reported. Normal disconnected shutdown only, not hardware disconnect/crash recovery or another release's acceptance. |
| `REFERENCE-AUDIT-20261102` | Read-only inspection of actual AndrOBD, CarHackingTools, awesome-canbus and native source, plus primary upstream README/license pages on 2026-11-02. These local reference trees are flattened copies without nested upstream revision metadata; Darbot import history is not an upstream pin. AndrOBD declares V2.6.14 and its required `:plugin` submodule remains absent. CarHackingTools is an eight-file Ubuntu installer/documentation baseline; awesome-canbus contains 221 URL lines / 218 unique URLs. The embedded CAN JSON contains 240 items (234 external links), with titles/URLs/descriptions but no per-project revision/license/qualification fields. No reference project was fetched, installed, built, launched, or connected for this audit. |
| `NATIVE-DRIVE-20261102` | Prior integration-owner observation in this chat: installed native MSIX 0.4.0.2, OBDLink MX+ outgoing SPP COM3, ISO 15765-4 11-bit CAN at 500 kbit/s, actual changing generic RPM/speed and other readings; 18 native definitions, 16 live, MAF and oil temperature unsupported by the observed support bitmap. Generic VIN read succeeded; a later calibration-response parse failed. Last connection state was error/NO DATA, updated `2026-11-03T00:07:04.560778700Z` (2026-11-02 local). Subsequent recordings listing was empty; retained cache is not a historical high-rate drive trace. This is owner-reported scoped prior-drive evidence, not a newly repeated hardware result, full transport lifecycle qualification, or transmission/BCM validation. User now confirms vehicle unavailable. |
| `NATIVE-SOURCE-20261102` | Current `crates/obd-bot-core/src/{polling,engine,models,protocol}.rs`, native `/api/v1/acquisition`, and shared `static/{script,live-views,native-api,native-workflows}.js`: RPM/speed requested at 200 ms with bounded background fairness, fixed post-response wait removed, actual query/sample timings separate from requested intervals; native cache polling 150 ms and expensive detail work 750 ms. Parser preserves CAN responder attribution and distinguishes prompt-complete decoding failures from transport failure. These are source-level changes, not measured improvement on the unavailable Raptor. Cached natural-language status selection in `compat/status_query.rs` is deterministic fact selection, not Microsoft NLWeb/MCP or diagnostic inference. |
| `FOBD-SOURCE-20261102` | `crates/obd-bot-core/src/fobd.rs`, `protocol.rs::query_ford`, `engine.rs::read_ford_signal`, and `/api/v1/fobd/{catalog,query}` implement twelve explicit catalog-scoped UDS service 22 reads, per-responder decoding and header restoration through the existing serial owner. Definitions/fixtures derive from OBDb/Ford-F-150 revision `4882e5919395fbe5d9791d66e031d127e89796ce`, with CC BY-SA 4.0 attribution in `docs/fobd/OBDB_ATTRIBUTION.md`. Expected PCM/TCM/BCM addresses are not discovered topology; 2017 F-150-family captures are not Raptor/10R80/calibration qualification. No continuous enhanced acquisition, unified enhanced recordings/flipcards, MS-CAN switching, or full BCM/shift/slip definitions are established. No new Ford query was sent to the vehicle. |
| `CAN-OFFLINE-PLAN-20261102` | Parent-owned native `can_trace.rs` candump import/inspection and API/UI integration are planned/in progress. Acceptance must separately prove bounded parsing, timestamps/IDs/flags/DLC/data preservation, rejection of malformed records, offline labeling and actual installed-app behavior. No source/build/launch completion or live CAN provider credit is assigned here; owner will append the resulting evidence after review. |
| `NATIVE-INSTALL-20261102-03` | Supersedes the importer plan for the bounded compact-log subset only. Native tests: 69 passed, one optional device-inventory check ignored; Clippy all targets with warnings denied, formatting and shared JavaScript ESLint passed. Signed MSIX `artifacts/tauri-msix/0.4.0.3-20261102-185145-482c28a0/DarbotTuner_0.4.0.3_x64.msix` installed as `DarbotTuner.OBDBot` 0.4.0.3, status Ok, then launched through registered Start-menu AUMID. WindowsApps process 33368 had a responding Darbot Tuner OBD Bot window; healthy native desktop API. Installed EXE SHA256 `7B188E85A23C09B3A3B683CC045B2B0153BBB7C00B45A7035A7D46EB0B39AA98` matched package receipt. Installed-origin browser import with explicitly synthetic parser-validation input displayed classical, extended FD with transmit direction, RTR length and one rejected line; a 1,025-line import reported its exact limit error. These fixtures are software checks, not captured vehicle evidence. No fixture is shipped or inserted into the live cache. Cached connection remained disconnected, acquisition query count zero. Ford catalog returned twelve unvalidated definitions; transmission status returned unavailable facts, no shift diagnosis. No vehicle operation was performed. |

Native evidence entries must identify actual files/revision, command/artifact or
observed request/action, process/origin, date, and failure/coverage limits.
Screenshot entries must use actual supplied artifact paths, not guessed names.
Hardware evidence must identify the operation and actual qualified scope rather
than a generic "connected" badge.

### Separate ignored artifact analysis

The integration owner's semantic-decimation target is
`artifacts\JR3T-14G381-AY\SyncMyRide`, not the frozen runtime DTOs.
Seven `.tar.gz` packages were read-only extracted/hash-verified into ignored
`artifacts\syncmyride-analysis`. Reported contents include QNX6 apps/voice/
Gracenote images, boot images, helpers, `Version.der`, and a 25-entry APIM DID
metadata XML. No helper/image was executed or flashed.

These are separate forensic outputs, not native feature, licensed catalog,
manufacturer-provider, or hardware credit. They do not change the layout
acceptance gate or authorize copying firmware data into the product. No runtime
registration, fixture ingestion, or public-contract pruning is established.

`CORE-VALIDATE-04` supersedes `CORE-VALIDATE-03` for unchanged initial core
outcomes below; `HOST-VALIDATE-05` supersedes earlier host-check evidence.
These are historical source/check results for those handoffs, not proof of the
latest working tree, launched revision, or hardware qualification.

## Audited baseline facts

### AndrOBD

- 411 audited files, including 104 Java files: an actual Android application and
  Java diagnostic library, not just a wrapper or screenshot collection.
- Gradle declares `:plugin`, but that module is missing from the inspected tree.
  Swing and VAG source are excluded from the normal library build. Source
  presence is not a successful build or an available Android VAG workflow.
- 431 field definitions, 146 distinct Mode 01 PID IDs, 90 conversions, and
  2,635 default DTC descriptions were counted. These are different kinds of
  records, not 431 independently hardware-qualified native PIDs.
- Mode 05/06 is unsupported in that baseline.
- Recordings use Java-serialized `.obd` data; CSV is a separate export.
- An experimental Ford Focus decoder has nine signals from six CAN IDs.
  It does not establish general Ford, Explorer, Raptor, or enhanced-module support.
- Rechecked on 2026-11-02: `androbd/build.gradle` declares V2.6.14 (20614);
  `settings.gradle` and the app dependency require `:plugin`, and `.gitmodules`
  points to `fr3ts0n/AndrOBD-libplugin`, but that local directory is absent.
  The flattened source does not establish an exact upstream commit, a successful
  Android build, or native plugin/GPS/MQTT/sensor parity.
- Local licensing is not summarized by the root Darbot license: AndrOBD's
  LICENSE is GPLv3, while inspected Java headers say GPLv2-or-later. Catalog,
  conversion, translation and code reuse require per-file provenance. Native
  fixed decoders do not reproduce all 431 fields or the customizable conversion
  engine. Mode 02 freeze frames, PID 41 drive-cycle readiness, TCP/Wi-Fi,
  DTC dictionaries/localization, mirrored HUD and plugin providers remain gaps.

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
- Rechecked on 2026-11-02: [CarHackingTools upstream](https://github.com/jgamblin/CarHackingTools)
  is an archived Ubuntu installer/script collection, licensed MIT for its own
  files. [awesome-canbus upstream](https://github.com/iDoka/awesome-canbus)
  is a CC0 reference collection with separate licensing for linked projects;
  its archive helper declares MIT. Neither local copy has an exact upstream
  revision pin. Darbot's initial import commit `6184c52` is not that pin.
- The local awesome-canbus `README.md` is absent; `archive.sh` expects it.
  The embedded `web_app/reference/canbus.json` and `static/canbus.js` implement
  a searchable reference page, not a CAN engine. They currently lack per-entry
  revision, license, native-capability and qualification metadata.
- Current native `/api/canbus/tools` explicitly reports `reference_only`;
  discovery/monitor/analysis routes report unavailable. The preserved Python
  `CANBusManager` and external script launchers do not provide native parity.
  Do not move/delete these reference trees before updating their path consumers.

### Existing Darbot

- Current presentation WIP has eleven presets, four styles, numeric/radial
  widgets, source/metric/US conversion, selected widgets/preferences, and
  120-point numeric history/observed min/max.
- These are actual presentation features but not manufacturer protocol coverage,
  durable recordings, lifetime statistics, or proof of changing live samples.
- Existing Python/WinUI and legacy-launch observations are migration baselines.
  Native MCP remains unimplemented. Cached native status-query compatibility
  routes now exist, but explicitly do not implement Microsoft NLWeb or MCP.
- Additional drive-mode catalog/flipcard WIP has unestablished provenance
  (`UI-PROVENANCE-03`). Preserve it, but do not infer an observed vehicle mode,
  manufacturer decoder, or vehicle-changing capability from its presence.

### Application build/launch availability

| Application/surface | Current measured state | Scope/blocker |
| --- | --- | --- |
| OBD Bot Rust/Tauri | Actual desktop launch plus later installed 0.4.0.2 generic drive observation (`NATIVE-RELEASE-01`, `NATIVE-DRIVE-20261102`) | Latest source changes require their own installed acceptance. Raptor unavailable; no surviving native drive recording, new cadence measurement, enhanced Ford qualification or native raw CAN capture. |
| Existing Darbot Python browser | Legacy launch captured (`LEGACY-LAUNCH-01`) | Healthy/disconnected baseline; no vehicle access. |
| Existing WinUI host | Preserved baseline source; no new launched-review evidence supplied | Do not infer a current installed/running window from project source. |
| AndrOBD Android/Java | V2.6.14 source inspected; no successful build or launch supplied | Required `:plugin` source is absent. Earlier environment audit did not find adb/Java/Gradle commands; that historical tool inventory was not re-run by the 2026-11-02 source-only audit. |
| FreeDiag C CLI/library | Actual reference build and help-only launch passed (`REFERENCE-FDG-BUILD-01`, `REFERENCE-FDG-LAUNCH-02`) | `-h` exited 0 before adapter initialization. No diagnostic/vehicle execution or native parity. |
| CarHackingTools | Installer/catalog and historical script evidence | Current tree is not a standalone diagnostic UI; linked tools have not been established as launched. |
| awesome-canbus | Catalog inspected | No linked application implementation/build/launch is established by its URLs. |
| Ford/Holley comparison products | Documented comparison sources | No launched vendor application, protocol qualification, or vehicle result supplied. |

## Shared native semantic engine

| Feature ID | Source baseline | Native outcome | Implementation | Native review | Hardware scope / blocker | Evidence / remaining acceptance |
| --- | --- | --- | --- | --- | --- | --- |
| `CORE-001` | Python canonical telemetry; Java/C models | Stable adapter/connection/vehicle/module and definition/observation/snapshot objects | `partial_source` | `launch_partial` | `not_applicable` | `SEMANTIC-PACKAGES-20261102`: reusable native model owns typed quality/state/provenance and canonical per-responder bindings; native core and separate FOBD package consume it. `CORE-VALIDATE-04`, `NATIVE-HTTP-01` remain earlier runtime evidence. Full multi-provider/vehicle-profile qualification remains open. |
| `CORE-002` | Existing connection ownership | One physical lease shared by all clients and `fobd` | `implemented_source` | `not_launched` | `hardware_unqualified`; exclusive-handle behavior needs qualification | `CORE-VALIDATE-03`; one serial owner/queue/cancellation path, no second `fobd` owner; no Ford provider credit. |
| `CORE-003` | Legacy adapter selection | Native discovery/ranking, OBDLink preferred, other paired serial devices selectable | `implemented_source` | `launch_partial` | `hardware_unqualified`; metadata is not vehicle communication | `DISCOVERY-REGRESSION-01`, `DISCOVERY-FIX-SOURCE-02`; first release labels/ranking regressed; corrected standalone native probe passes, fresh corrected release still required. |
| `CORE-004` | Legacy real connection/error semantics | Bounded native connect/disconnect and vehicle-response-derived state | `implemented_source` | `launch_partial` | `hardware_unqualified` for complete lifecycle/error matrix | `CORE-VALIDATE-03`, `NATIVE-DRIVE-20261102`; prior actual vehicle-response session and later NO DATA state observed. Current parser/error changes and reconnect/removal/shutdown paths need scoped qualification; no new connection attempted. |
| `CORE-005` | Legacy safe-query/cache behavior | One fair bounded scheduler, deduplication, per-definition cadence and cancellation | `partial_source` | `not_launched` | `hardware_unqualified`; revised timing/queue failure paths open | `NATIVE-SOURCE-20261102`; supported-PID deadlines prioritize requested 200 ms RPM/speed with bounded background turns; fixed 100 ms post-response gap removed. Acquisition timing DTO exists; achieved vehicle rates, queue/drop reporting and diagnostics-induced pauses remain acceptance work. |
| `CORE-006` | Canonical null/quality handling | Preserve zero/null, live/stale/no-data/error/recorded and actual timestamps | `implemented_source` | `launch_partial` | `hardware_unqualified` for live acquisition | `NATIVE-HTTP-01`, `NATIVE-WEBVIEW-01`; null/unavailable and missing acquisition time observed, not valid-zero/live/stale/recorded transitions. |
| `CORE-007` | Existing generic PID definitions | Stable IDs, actual `legacy_command` lookup, units and supported-session scope | `implemented_source` | `launch_observed` | `hardware_unqualified`; definition presence is not support | `NATIVE-HTTP-01`; 18 actual numeric definitions/zero supported IDs exposed, not support negotiation or the entire AndrOBD catalog. |
| `CORE-008` | Ford roadmap provenance | Definition revision/license/applicability/raw and request/bus provenance | `partial_source` | `not_launched` | `hardware_unqualified`; current DTO exposes only a subset | `FOBD-SOURCE-20261102`; twelve Ford definitions carry pinned attribution, request/responder/bus expectations and unverified applicability. Unified typed observation/recording provenance and qualified vehicle profiles remain open. |
| `CORE-009` | Legacy capabilities | Independent implementation, availability, access, and reason | `implemented_source` | `launch_observed` | `not_applicable` | `NATIVE-HTTP-01`; 16 descriptors observed; count is not 16 implemented manufacturer/protocol features. |
| `CORE-010` | Legacy health/status | Structured errors, bounded worker execution, shutdown/removal recovery | `implemented_source` | `launch_partial` | `hardware_unqualified` for removal/timeout paths | `CORE-VALIDATE-04`, `NATIVE-HTTP-01`; explicit disconnected error observed, not live transport loss/shutdown failure qualification. |
| `CORE-011` | JSONL logging | Real durable native session start/stop/list/read | `implemented_source` | `launch_partial` | `not_applicable`; real changing-data capture still unqualified | `NATIVE-HTTP-01`; empty list/stopped zero-count status only; start/stop/durable contents/recovery not exercised. |
| `CORE-012` | Target CSV/replay | Native CSV and explicit offline replay of persisted sessions | `implemented_source` | `not_launched` | `not_applicable` | `CORE-VALIDATE-03`; UUID-only/query-only reads, recorded/offline projection and limits; actual launched contents still pending. |
| `CORE-013` | Baseline diagnostics | Typed identity/readiness/DTC report with per-operation errors | `implemented_source` | `launch_partial` | `hardware_unqualified`; generic scope only initially | `NATIVE-HTTP-01`; actual HTTP 409/disconnected guard, no populated identity/readiness/DTC report or vehicle read. |
| `CORE-014` | No broad module-native baseline | Multi-source/module observations without ID collisions | `not_implemented` | `not_launched` | `hardware_unqualified`; catalog and map-model limitations | `FORD-BASE`; preserve scoped identity, coordinate additive schema. |
| `CORE-015` | Existing bounded UI history | Actual cadence/drop/quality statistics independent of UI refresh | `partial_source` | `not_launched` | `hardware_unqualified`; new cadence measurements need hardware | `NATIVE-SOURCE-20261102`; actual query count/duration, successful sample intervals and age exposed separately from requested cadence and UI poll rate. Drop accounting and measured Raptor performance remain open; no interpolation or duplicate-cache samples earn credit. |

## AndrOBD application, library, and extensions

These are functional replacement rows, not a promise to run the Android APK or
embed the GPL Java library. Desktop behavior and Android/mobile packaging have
separate acceptance scopes.

| Feature ID | Source baseline | Native outcome | Implementation | Native review | Hardware scope / blocker | Evidence / remaining acceptance |
| --- | --- | --- | --- | --- | --- | --- |
| `ADB-001` | Real Android application/navigation | Native app workflows for connection, data, diagnostics and files | `partial_source` | `launch_partial` | `not_applicable` | `NATIVE-WEBVIEW-01`; actual Tauri dashboard/diagnostics/empty-recordings navigation, not full AndrOBD or Android functional parity. |
| `ADB-002` | Java reusable library | Reusable native Rust engine/API without Android/UI/Python | `implemented_source` | `launch_partial` | `hardware_unqualified` for diagnostic operations | `CORE-VALIDATE-04`, `NATIVE-HTTP-01`; actual native host consumes core; vehicle/library catalog/plugin/protocol parity remains separate. |
| `ADB-003` | Bluetooth connection type | Qualified native paired serial/RFCOMM lifecycle | `partial_source` | `launch_partial` | `hardware_unqualified` for complete lifecycle/device matrix | `REFERENCE-AUDIT-20261102`, `NATIVE-DRIVE-20261102`; Windows paired SPP discovery and an actual OBDLink COM3 generic session exist. Reconnect/removal/platform matrix remains open; not direct BLE/Holley support. |
| `ADB-004` | USB connection type | Native USB serial discovery, permissions and removal behavior | `partial_source` | `not_launched` | `hardware_unqualified`; compatible USB device required | `REFERENCE-AUDIT-20261102`; native serial discovery/provider source supports USB candidates; USB connect/permissions/removal outcomes were not exercised by this audit. |
| `ADB-005` | Wi-Fi connection type | Configured native TCP ELM provider with bounded I/O | `not_implemented` | `not_launched` | `hardware_unqualified`; endpoint/device absent | `ADB-SRC`; no network-scan or socket-success parity claim. |
| `ADB-006` | Supported PID/field catalog | Native implemented definitions and actual support bitmap discovery | `partial_source` | `launch_partial` | `hardware_unqualified` for complete catalog/vehicle matrix; source counts are not coverage | `REFERENCE-AUDIT-20261102`, `NATIVE-DRIVE-20261102`; 18 native definitions and support negotiation exist, with 16 live and two unsupported in the prior session. Not the 431-field/146-PID AndrOBD catalog or universal PID support. |
| `ADB-007` | Live data reads | Real Mode 01 numeric decoding/scheduling/quality | `implemented_source` | `launch_partial` | `hardware_unqualified` for all definitions/transitions/revised cadence | `NATIVE-DRIVE-20261102`, `NATIVE-SOURCE-20261102`; prior real changing generic readings cover a bounded subset. New priority scheduler/timing changes still require vehicle measurement; unsupported channels remain unavailable. |
| `ADB-008` | Freeze-frame reads | Bounded Mode 02 snapshots with frame/source/time scope | `not_implemented` | `not_launched` | `hardware_unqualified`; ECU freeze-frame applicability | `ADB-SRC`; empty/not-supported distinct from all-zero frame. |
| `ADB-009` | Fault-code reads | Stored/pending/permanent category-aware read-only results | `implemented_source` | `not_launched` | `hardware_unqualified`; each service separately qualified | `CORE-VALIDATE-03`; partial DTC/error preservation checked, no inferred vehicle coverage. |
| `ADB-010` | Vehicle-information reads | Native actual VIN/CALID/CVN/ECU identity with partial errors | `implemented_source` | `launch_partial` | `hardware_unqualified` for full identity/service matrix | `CORE-VALIDATE-04`, `NATIVE-DRIVE-20261102`; prior VIN read succeeded, calibration read encountered a parser failure. Source handles advertised Mode 09 fields 02/04/06/0A, compliance/fuel type and ATI/ATRV; new responder-attribution fix is not yet vehicle-validated. |
| `ADB-011` | Readiness data | Actual monitor support/completion and MIL/count semantics | `partial_source` | `not_launched` | `hardware_unqualified` | `CORE-VALIDATE-03`, `REFERENCE-AUDIT-20261102`; native PID 01 generic readiness exists, but PID 41 drive-cycle readiness and full monitor coverage/semantics remain open. |
| `ADB-012` | Mode 05/06 unsupported | Independently implemented read-only monitor-result target | `not_implemented` | `not_launched` | `hardware_unqualified`; protocol/definition work required | `AUDIT-01`; not inherited source parity. |
| `ADB-013` | Fault-code clearing | Retain target scope; deny native Mode 04 dispatch | `blocked_safety_design` | `not_launched` | `blocked_safety_design` | `ADB-SRC`; separate authorization/verification design required. |
| `ADB-014` | PID data customization | Bounded native definition edit/import/export with applicability/provenance | `not_implemented` | `not_launched` | `hardware_unqualified` for custom requests | `ADB-SRC`; no arbitrary raw requests or `eval`. |
| `ADB-015` | 90 conversions | Restricted conversion engine with real units/ranges and license provenance | `partial_source` | `not_launched` | `hardware_unqualified` for full decoded-data matrix | `REFERENCE-AUDIT-20261102`; fixed Rust numeric decoders and shared quantity-aware display conversions exist. They are not AndrOBD formula/custom-catalog parity; counts do not license or validate reuse. |
| `ADB-016` | 2,635 default DTC descriptions | Licensed/versioned native descriptions with unknown-code fallback | `not_implemented` | `not_launched` | `not_applicable` | `AUDIT-01`; do not copy GPL data silently. |
| `ADB-017` | UI translations | Localized native dialogs/navigation with stable IDs and fallback | `not_implemented` | `not_launched` | `not_applicable` | `ADB-SRC`; no automatic language parity claim. |
| `ADB-018` | Localized PID/DTC descriptions | Versioned translated catalogs independent of machine IDs | `not_implemented` | `not_launched` | `not_applicable`; licensing/translation coverage open | `ADB-SRC`; human labels cannot become identifiers. |
| `ADB-019` | Data charts | Time-axis/selection/zoom analysis of actual live/recorded observations | `partial_source` | `not_launched` | `not_applicable`; live end-to-end remains unqualified | `UI-SOURCE-01`; preserved tile histories/replay seek are a subset, full chart analysis remains open. |
| `ADB-020` | Dashboard/day-night views | Native reusable gauges with day/night/accessibility states | `partial_source` | `launch_partial` | `not_applicable` | `NATIVE-WEBVIEW-01`; native unavailable gauges/style options observed, not complete day/night/accessibility review. |
| `ADB-021` | Head-up display | Explicit mirrored HUD and safe exit/state/contrast behavior | `not_implemented` | `not_launched` | `not_applicable` | `ADB-SRC`; expanded instrument view is not mirrored HUD. |
| `ADB-022` | Save/read recordings | Native durable session management and offline analysis | `partial_source` | `launch_partial` | `not_applicable` | `NATIVE-WEBVIEW-01`; empty session browser observed only; nonempty manual seek/export, timed playback/full analysis and `.obd` migration remain open. |
| `ADB-023` | CSV export | Native documented observation export and correct absence/escaping | `implemented_source` | `not_launched` | `not_applicable` | `CORE-VALIDATE-03`, `UI-SOURCE-01`; actual launched CSV contents still require review. |
| `ADB-024` | Java-serialized `.obd` | Safe bounded documented historical importer | `not_implemented` | `not_launched` | `not_applicable`; format/version/license work | `AUDIT-01`; not JSON, no Java deserialization subprocess. |
| `ADB-025` | Declared missing `:plugin` module | Actual native extension registration/lifecycle/permissions | `not_implemented` | `not_launched` | `not_applicable`; baseline plugin tree incomplete | `AUDIT-01`; manifest/interface alone is insufficient. |
| `ADB-026` | Referenced MQTT publisher | Native opt-in broker publication/authentication/backpressure | `not_implemented` | `not_launched` | `not_applicable`; actual broker validation required | `ADB-SRC`; linked plugin is not vendored implementation. |
| `ADB-027` | Referenced GPS provider | Native actual location/time/accuracy/source observations | `not_implemented` | `not_launched` | `hardware_unqualified`; real GPS/provider consent | `ADB-SRC`; no derived vehicle-speed substitution. |
| `ADB-028` | Referenced sensor provider | Native actual inertial/sensor source with units/calibration | `not_implemented` | `not_launched` | `hardware_unqualified`; real sensor/provider required | `ADB-SRC`; no synthetic accelerometer data. |
| `ADB-029` | Experimental Focus decoder | Narrow licensed nine-signal/six-ID decoder qualification | `not_implemented` | `not_launched` | `hardware_unqualified`; exact Focus/bus/definitions needed | `AUDIT-01`; not general Ford/module coverage. |
| `ADB-030` | Swing/VAG excluded from build | Preserve distinct UI/protocol scope and implement qualified native subset | `not_implemented` | `not_launched` | `hardware_unqualified`; no baseline normal-build VAG claim | `AUDIT-01`, `FDG-016`; excluded source does not prove availability. |
| `ADB-031` | Demo mode simulates data | Clearly recorded/offline demonstration using authorized real recordings | `partial_source` | `not_launched` | `not_applicable`; no fabricated runtime fixture permitted | `REFERENCE-AUDIT-20261102`; native stored-session replay keeps recorded observations separate from connection state. No surviving drive recording or demonstrated nonempty workflow is supplied; this is not a protocol simulator or Android demo-mode parity. |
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
| `CHT-001` | Historical real CarInfo script | Native actual basic vehicle identity/available parameter report | `partial_source` | `launch_partial` | `hardware_unqualified` for full report/vehicle matrix | `CHT-HIST`, `NATIVE-DRIVE-20261102`; native generic identity/telemetry source and prior VIN/readings exist. Complete report/partial-error acceptance remains open; current eight-file reference does not supply it. |
| `CHT-002` | Historical real obd_info script | Native bounded discovery/readout of actually supported OBD commands | `partial_source` | `launch_partial` | `hardware_unqualified` for full command/catalog matrix | `CHT-HIST`, `NATIVE-DRIVE-20261102`; actual support bitmaps and 18 approved decoders cover a subset, not every responding OBD command or a placeholder "all data" dump. |
| `CHT-003` | Current tool/adapter catalog | Provenance/license/platform/capability inventory with honest external labels | `partial_source` | `not_launched` | `not_applicable` | `REFERENCE-AUDIT-20261102`; native reference catalog and explicit non-native/external capability labels exist. Per-project pins/licenses/platform/acceptance inventory remains incomplete; entries grant no execution credit. |
| `CHT-004` | `toolinstall.sh` installs external packages | Documented native dependency/package provisioning and actual status | `partial_source` | `not_launched` | `not_applicable`; platform/package/licensing decisions | `TOOLCHAIN-01`, `REFERENCE-AUDIT-20261102`; pinned Cargo workspace and native MSIX build/install source exist, not a cross-platform dependency/provisioning matrix. Never execute the Ubuntu installer as the diagnostic engine. |
| `CHT-005` | `workstationinstall.sh` environment setup | Supported native developer/release setup with reproducible dependencies | `partial_source` | `not_launched` | `not_applicable` | `TOOLCHAIN-01`, `REFERENCE-AUDIT-20261102`; Rust toolchain/Cargo locks and native developer/build setup exist; independently reproducible supported-platform provisioning remains open. |
| `CHT-006` | can-utils/SavvyCAN/Kayak/Wireshark references | Actual native receive/capture/filter/analysis workbench | `not_implemented` | `not_launched` | `hardware_unqualified`; native CAN provider required | `CHT-SRC`, `CAN-003`; not third-party process launches. |
| `CHT-007` | Python-OBD/PyOBD/OBD-Monitor references | Actual native generic diagnostic reads/visualization | `partial_source` | `launch_partial` | `hardware_unqualified` for full referenced diagnostic scope | `NATIVE-DRIVE-20261102`, `ADB-007`; actual generic Rust reads/shared live gauges cover a subset, not all referenced tools' features. Catalog entries are not embedded engines. |
| `CHT-008` | ICSim/UDSim simulator references | Explicit offline replay/demonstration boundary | `partial_source` | `not_launched` | `not_applicable`; no fabricated production samples | `REFERENCE-AUDIT-20261102`; recorded-session replay is separate from live state. Simulator services/frames are not implemented, and nonempty replay still requires recorded evidence. |
| `CHT-009` | GNU Radio/TPM/RF references | Honest separate RF/auxiliary research/provider scope, no invented coverage | `not_implemented` | `not_launched` | `hardware_unqualified`; RF hardware/protocol/data absent | `CHT-SRC`; CAN/OBD support does not imply RF support. |
| `CHT-010` | Security/active tooling links | Retain blocked active-research/injection scope | `blocked_safety_design` | `not_launched` | `blocked_safety_design` | `CHT-SRC`; third-party install/run cannot bypass native read-only policy. |

## awesome-canbus categories and native CAN workbench

These rows translate catalog categories into bounded native outcomes. They do
not claim parity with every application behind the 218 URLs.

| Feature ID | Source baseline | Native outcome | Implementation | Native review | Hardware scope / blocker | Evidence / remaining acceptance |
| --- | --- | --- | --- | --- | --- | --- |
| `CAN-001` | 218-URL reference collection | Searchable provenance/license/category inventory | `partial_source` | `not_launched` | `not_applicable` | `REFERENCE-AUDIT-20261102`; embedded categorized search and explicit reference-only API exist. Per-entry source pins/licenses/native coverage and refreshed installed review remain open; no linked implementation credit. |
| `CAN-002` | SocketCAN/USB/vendor/provider categories | Real native interface/provider discovery and receive-only negotiation | `not_implemented` | `not_launched` | `hardware_unqualified`; no native CAN interface qualification | `CAN-CAT`; library/device existence alone insufficient. |
| `CAN-003` | Sniffer/monitor applications | Actual native frame receive/filter/search/rate/drop reporting | `not_implemented` | `not_launched` | `hardware_unqualified`; receive provider required | `CAN-CAT`; preserve ID/flags/DLC/bus/time. |
| `CAN-004` | CAN FD hardware/firmware links | Explicit qualified CAN FD receive/frame semantics | `not_implemented` | `not_launched` | `hardware_unqualified`; FD device/bus required | `CAN-CAT`; classical CAN does not imply FD. |
| `CAN-005` | Capture/log tools | Native durable raw frame recording and documented import/export formats | `partial_source` | `launch_partial` | `hardware_unqualified` for capture; offline formats separate | `NATIVE-INSTALL-20261102-03`; native 64 KiB/1,024-line can-utils compact import preserves original lines, exact recorded timestamps, ID width, classical/RTR/FD payload/flags and optional direction; explicit rejected-line report. Viewer filters and paginates imported records without persistence or vehicle I/O. Live raw capture/storage, export, ASC/PCAP/CSV and excluded log variants remain open. FD payload length is preserved, not presented as a physical DLC. |
| `CAN-006` | Replay/analysis frameworks | Offline time alignment, seek, comparison, bookmarks and plots | `partial_source` | `not_launched` | `not_applicable` | [Designer](DASH_DESIGNER.md) and `tests/dash-can.test.cjs` cover local timestamped classic CAN playback, interface selection and seek in the shared UI. Comparison, bookmarks, plots and vehicle playback remain outside this work. |
| `CAN-007` | DBC decoders/editors | Licensed native DBC parsing, scaling, signed/endian/multiplexed decoding | `partial_source` | `not_launched` | `hardware_unqualified` for vehicle definitions | [Designer](DASH_DESIGNER.md) uses a local DBC integer subset with scale, offset, signed values and both byte orders in the shared UI. No native Rust decoder, multiplexed messages, floating point, CAN FD or supplied vehicle definitions. |
| `CAN-008` | KCD/conversion/database tools | Native documented KCD/interchange with fidelity/validation report | `not_implemented` | `not_launched` | `not_applicable`; format/license work | `CAN-CAT`; URL/library name is not an importer. |
| `CAN-009` | ISO-TP stacks | Native bounded addressing/reassembly/flow control/timing | `not_implemented` | `not_launched` | `hardware_unqualified`; actual adapter/bus qualification | `CAN-CAT`; not inherited from raw CAN receive. |
| `CAN-010` | UDS frameworks | Allowlisted native read-only UDS/session/error behavior | `partial_source` | `not_launched` | `hardware_unqualified`; exact module/DID applicability needed | `FOBD-SOURCE-20261102`; twelve addressed Ford service 22 definitions/read paths are a narrow subset. General sessions/discovery/ISO-TP provider and full UDS semantics remain open; no security/routine/write execution. |
| `CAN-011` | J1939 projects | Native scoped PGN/SPN/address decoding and actual sources | `not_implemented` | `not_launched` | `hardware_unqualified`; catalog/vehicle/provider absent | `CAN-CAT`; not SAE J1979 parity. |
| `CAN-012` | Reverse engineering/statistical tools | Offline bounded change/frequency/correlation analysis of real traces | `not_implemented` | `not_launched` | `not_applicable` | `CAN-CAT`, `CAN-OFFLINE-PLAN-20261102`; per-ID counts/period/change inspection is planned/source pending. Correlation/decoding remains separate; statistics are not confirmed signal meanings. |
| `CAN-013` | Network/gateway/broker tools | Explicit opt-in authenticated read-only observation forwarding | `not_implemented` | `not_launched` | `hardware_unqualified`; provider/network validation | `CAN-CAT`; no default bus bridge or remote control. |
| `CAN-014` | C/C++/Python/C#/Go/Java libraries | Documented native SDK/interoperability, not source-language binary parity | `not_implemented` | `not_launched` | `not_applicable` | `CAN-CAT`, `SDK-001`; wrappers around those libraries do not count. |
| `CAN-015` | MCU/board/adapter firmware/hardware | Accurate provider/hardware compatibility inventory | `not_implemented` | `not_launched` | `hardware_unqualified`; each device/firmware scope | `CAN-CAT`; catalog does not implement electronics or firmware. |
| `CAN-016` | Emulator/simulator/bench links | Labeled offline inspection/replay without a fake live provider | `not_implemented` | `not_launched` | `not_applicable` | `CAN-CAT`; real sanitized captures only for this delivery. |
| `CAN-017` | Injection/fuzz/MITM/active research | Retain roadmap with denied native vehicle dispatch | `blocked_safety_design` | `not_launched` | `blocked_safety_design` | `CAN-CAT`; no external-tool bypass. |
| `CAN-018` | Bootloader/flasher links | Separate future authorized programming provider track | `blocked_safety_design` | `not_launched` | `blocked_safety_design`; calibration/recovery/HIL absent | `CAN-CAT`; not native programming support. |

## Existing Darbot browser and WinUI migration

`LEGACY-LAUNCH-01` is actual launched baseline evidence only. The separately
identified native window/review is `NATIVE-RELEASE-01`/`NATIVE-WEBVIEW-01`; the
next combined discovery/UI-fit release requires its own evidence.

| Feature ID | Source baseline | Native outcome | Implementation | Native review | Hardware scope / blocker | Evidence / remaining acceptance |
| --- | --- | --- | --- | --- | --- | --- |
| `WEB-001` | Flask dashboard/assets and canonical data | Native same-origin browser dashboard served by Rust | `implemented_source` | `launch_observed` | `not_applicable` | `NATIVE-RELEASE-01`, `NATIVE-WEBVIEW-01`; actual native-origin Tauri dashboard, disconnected scope. |
| `WEB-002` | Legacy health/status/adapters | Native service/adapter/vehicle status and actual discovery | `implemented_source` | `launch_partial` | `hardware_unqualified`; metadata is not vehicle communication | `NATIVE-HTTP-01`, `DISCOVERY-REGRESSION-01`, `DISCOVERY-FIX-SOURCE-02`; runtime/vehicle distinction passes; corrected released adapter labels/ranking still open. |
| `WEB-003` | Legacy telemetry schema bindings | Native schema-2 definition-driven bindings with preserved quality/zero; schema-1 layer retired | `implemented_source` | `launch_partial` | `hardware_unqualified` for latest live end-to-end | `NATIVE-INSTALL-20261103-07`, `NATIVE-INSTALL-20261103-08`; direct native observations and cards replace projections. Earlier projection evidence is historical, not current interface support. Latest live cadence remains unqualified. |
| `WEB-004` | Existing connection controls | Bounded native connect/disconnect UX with in-flight/error state | `implemented_source` | `not_launched` | `hardware_unqualified`; no connection attempt authorized | `CORE-VALIDATE-03`, `UI-SOURCE-01`; source wiring/guards, not ECU success. |
| `WEB-005` | Diagnostics page/legacy providers | Typed native identity/readiness/DTC/errors and capability scope | `implemented_source` | `launch_partial` | `hardware_unqualified` | `NATIVE-WEBVIEW-01`, `NATIVE-HTTP-01`; not-requested structured panels and separate 409/disconnected result, no populated report. |
| `WEB-006` | External tool/CAN/Holley/manual controls | Preserve understandable scope; native unsupported/denied states, no launcher credit | `implemented_source` | `launch_partial` | `hardware_unqualified`; active operations separately blocked | `NATIVE-WEBVIEW-01`; unavailable provider/policy presentation observed, underlying external/CAN/Holley functions remain unimplemented. |
| `WIN-001` | Real WinUI host for local service | Genuine Tauri window/lifecycle using the Rust service | `implemented_source` | `launch_observed` | `not_applicable` | `NATIVE-RELEASE-01`, `NATIVE-WEBVIEW-01`, `NATIVE-EXIT-02`; real desktop startup/owned WebView2 and normal exit 0, not hardware/crash-recovery qualification. |
| `WIN-002` | WinUI/browser shared WIP | Native asset embedding, deep reload/navigation and state persistence | `implemented_source` | `launch_partial` | `not_applicable` | `NATIVE-WEBVIEW-01`; latest integrated assets and three-page navigation observed; reload/preference recovery not separately exercised. |
| `WIN-003` | Windows desktop deployment | Native install/start/shutdown, DPI/resizing/accessibility and recovery | `partial_source` | `launch_partial` | `not_applicable` | `NATIVE-RELEASE-01`; actual release startup at one viewport, no installer/shutdown/recovery/DPI matrix qualification. |
| `WIN-004` | Legacy/native comparison request | Actual launched side-by-side screenshots and evidence-backed differences | `implemented_source` | `launch_observed` | `not_applicable`; both disconnected for review | `LEGACY-LAUNCH-01`, `NATIVE-WEBVIEW-01`; parent compared same-size actual saved baseline/native captures and reported concrete differences; no hardware claim. |

### Display presets and shared presentation

All eleven presets are presentation targets. First native-origin review at
1440 x 900 is recorded below; broader responsive/card acceptance remains open.
No row provides a Ford/Holley protocol decoder.

| Feature ID | Source baseline | Native outcome | Implementation | Native review | Hardware scope / blocker | Evidence / remaining acceptance |
| --- | --- | --- | --- | --- | --- | --- |
| `DISPLAY-001` | `fobd` live preset | Preserve preset/selection/bindings without enhanced Ford claim | `implemented_source` | `launch_observed` | `not_applicable`; actual Ford data depends on `FOBD-*` | `NATIVE-WEBVIEW-01`; selected at 1440 x 900, 0 live / 14 unavailable, generic source explicitly labeled. |
| `DISPLAY-002` | 2020 Explorer ST preset | Original layout with actual generic/enhanced source distinctions | `implemented_source` | `launch_observed` | `not_applicable`; no Explorer decoder qualification | `NATIVE-WEBVIEW-01`; selected at 1440 x 900, 0 live / 20 unavailable; not vehicle identity. |
| `DISPLAY-003` | 2017 Raptor preset | Preserve actual-source layout and honest missing enhanced channels | `implemented_source` | `launch_observed` | `not_applicable`; no Raptor decoder qualification | `NATIVE-WEBVIEW-01`; selected at 1440 x 900, 0 live / 23 unavailable; no fabricated gear/drive mode. |
| `DISPLAY-004` | Holley 553-108 compact 3.5-inch reference | Native original compact layout | `implemented_source` | `launch_observed` | `not_applicable`; no ECU tuning/transport credit | `NATIVE-WEBVIEW-01`; selected at 1440 x 900 with 14 unavailable readings, not all compact viewport sizes. |
| `DISPLAY-005` | Holley 553-200 5-inch reference | Native original layout with source-aware channels | `implemented_source` | `launch_observed` | `not_applicable`; product excludes Sniper 2 | `NATIVE-WEBVIEW-01`; 14 unavailable readings, no GPS/ECU claim. |
| `DISPLAY-006` | Holley 553-200X Sniper 2 5-inch reference | Native original Sniper 2-reference layout only | `implemented_source` | `launch_observed` | `not_applicable`; M8/BLE support independent | `NATIVE-WEBVIEW-01`; selected unavailable layout, not native Sniper 2 protocol. |
| `DISPLAY-007` | Holley 553-106 7-inch reference | Native 800 x 480 functional composition | `implemented_source` | `launch_observed` | `not_applicable`; product excludes Sniper 2 | `NATIVE-WEBVIEW-01`; composition selected at 1440 x 900; native 800 x 480 viewport/hardware not qualified. |
| `DISPLAY-008` | Holley 553-112 6.86-inch Pro reference | Native 1280 x 480 wide layout | `implemented_source` | `launch_observed` | `not_applicable`; physical LEDs/I/O not implemented | `NATIVE-WEBVIEW-01`; composition selected at 1440 x 900; reference-size/LED/log/alarms remain separate. |
| `DISPLAY-009` | Holley 553-112X M8 Pro reference | Native original wide Sniper 2-reference layout | `implemented_source` | `launch_observed` | `not_applicable`; no native M8 transport credit | `NATIVE-WEBVIEW-01`; selected with unavailable values and no horizontal overflow at 1440 x 900. |
| `DISPLAY-010` | Holley 553-111 12.3-inch Pro reference | Native original large wide layout | `implemented_source` | `launch_observed` | `not_applicable`; no HP/Dominator tuning | `NATIVE-WEBVIEW-01`; actual selected layout, not reference hardware or tuning equivalence. |
| `DISPLAY-011` | Holley 553-111X M8 Pro reference | Native original large Sniper 2-reference layout | `implemented_source` | `launch_observed` | `not_applicable`; vendor excludes wizard/tuning | `NATIVE-WEBVIEW-01`; actual unavailable layout, no protocol/odometer inference. |
| `DISPLAY-012` | Sport/Tech/Classic/Minimalist | Preserve all four style IDs/preferences/readability | `implemented_source` | `launch_partial` | `not_applicable` | `NATIVE-WEBVIEW-01`; all four options visible, default look accepted; every style/reload/accessibility not separately exercised. |
| `DISPLAY-013` | Numeric/radial widgets | Native-bound actual readings with valid zero and null em dash | `implemented_source` | `launch_partial` | `hardware_unqualified` for live/zero/stale end-to-end | `NATIVE-WEBVIEW-01`; actual unavailable dashes, not real live/zero/stale numeric values. |
| `DISPLAY-014` | Source/metric/US conversions | Preserve quantity-correct temperature/speed/pressure conversion | `implemented_source` | `not_launched` | `not_applicable`; live input qualification separate | `UI-SOURCE-01`; existing conversion/binding source preserved. |
| `DISPLAY-015` | Widget selection/discovered paths | Preserve visibility, stable IDs and persisted dynamic selections | `implemented_source` | `launch_partial` | `not_applicable` | `NATIVE-WEBVIEW-01`; definitions/inventory and preset switching seen; widget selection/reload persistence not separately exercised. |
| `DISPLAY-016` | 120-point history and min/max | Preserve real-observation bounded history and scoped reset | `implemented_source` | `not_launched` | `hardware_unqualified` for changing live samples | `UI-SOURCE-01`, `UI-LIMITS-02`; last-120 real observations, not lifetime statistics. |
| `DISPLAY-017` | Expanded instrument view | Full-viewport instrument sizing/card navigation/exit without host fullscreen dependency | `implemented_source` | `not_launched` | `not_applicable` | `RESPONSIVE-SOURCE-02`; generic expand/exit/schema focus source ready; no fresh expanded native acceptance yet. |
| `DISPLAY-018` | Missing/stale/disconnected states | Native source-aware freshness/quality/reason and no zero fill | `implemented_source` | `launch_partial` | `hardware_unqualified` for real transitions | `NATIVE-HTTP-01`, `NATIVE-WEBVIEW-01`; disconnected/unavailable only, not real stale/recorded/live transitions. |
| `DISPLAY-019` | Remaining chart/log requirements | Actual durable replay/time-axis/seek and offline graph workflow | `partial_source` | `launch_partial` | `not_applicable` | `NATIVE-WEBVIEW-01`; empty recordings browser only; nonempty seek/export, timed playback and full analysis remain open. |
| `DISPLAY-020` | Remaining warning/shift requirements | Configurable alarms/status/shift rules with unknown-source state | `partial_source` | `not_launched` | `hardware_unqualified` for actual threshold inputs | [Designer](DASH_DESIGNER.md) implements per-instrument visual thresholds, lamps, shift strips and missing readings. No qualified alarm rules or vehicle limits. |
| `DISPLAY-021` | Remaining gauge types/layout editing | Bargraphs/status/valid AFR comparison and position/size/import/export | `partial_source` | `not_launched` | `not_applicable`; valid source prerequisites retained | [Designer](DASH_DESIGNER.md) includes the gauge builder, six instrument types, custom artwork, layout editing, local cluster revisions, flipcards, limited INI import, file replay, PNG and JSON export. No qualified AFR comparison, device export or installed-app evidence. |
| `DISPLAY-022` | GPS/auxiliary/I/O references | Real qualified source presentation and identity | `not_implemented` | `not_launched` | `hardware_unqualified`; provider/device missing | `DISPLAY-BASE`, `ADB-027`, `ADB-028`; no derived fake channels. |
| `DISPLAY-023` | User follow-up after first native launch | Every tab fits 1440 x 900 / 1280 x 720 / 980 x 640 with consistent OCR-A and no scrollbar; compact/reflow or accessible relevant cards, never clipping/global zoom | `implemented_source` | `launch_partial` | `not_applicable` | `RESPONSIVE-SOURCE-02`; source/lint handoff ready, not fresh-runtime fit acceptance; all view/content/expanded/schema paths need combined-release review. |

## Ford `fobd`

Generic emissions results do not qualify Ford enhanced modules. All native Ford
rows need source and scoped hardware evidence independent of Python availability.

| Feature ID | Source baseline | Native outcome | Implementation | Native review | Hardware scope / blocker | Evidence / remaining acceptance |
| --- | --- | --- | --- | --- | --- | --- |
| `FOBD-001` | Python generic PCM/capability foundation | Honest native generic scope/topology/capabilities | `partial_source` | `launch_partial` | `hardware_unqualified` for enhanced topology | `NATIVE-HTTP-01`, `FOBD-SOURCE-20261102`; generic logical powertrain projection/capabilities exist. The new Ford catalog labels expected addresses rather than discovered modules; fresh installed review remains open. |
| `FOBD-002` | Planned Ford topology | Native bounded bus/module discovery and actual addressing | `not_implemented` | `not_launched` | `hardware_unqualified`; profiles/adapter/vehicle required | `FORD-BASE`; generic response is not a full topology scan. |
| `FOBD-003` | Planned enhanced PIDs/DIDs | Licensed native vehicle/strategy/module-specific decoding | `partial_source` | `launch_partial` | `hardware_unqualified`; Raptor/calibration applicability unverified | `FOBD-ACQUISITION-20261103`, `NATIVE-INSTALL-20261103-08`; twelve attributed F-150 candidate definitions, opt-in continuous acquisition and per-responder tile/recording paths implemented. Individual failed requests suspend without blanket unsupported claims. Installed disconnected status checked; live stream acceptance, converter slip/shaft/shift timing and full BCM definitions remain open. |
| `FOBD-004` | Generic DTC foundation; enhanced target | Actual per-module Ford DTC/status/description reads | `not_implemented` | `not_launched` | `hardware_unqualified`; Ford service/catalog work | `FORD-BASE`; generic categories do not establish all-module parity. |
| `FOBD-005` | Planned aggregation | Fair native multi-module/bus scheduler and achieved cadence | `not_implemented` | `not_launched` | `hardware_unqualified`; map/switch/provider constraints | `FORD-BASE`, `CORE-014`; no overwritten duplicate signals. |
| `FOBD-006` | Planned HS/MS support | Qualified automatic/command/manual switching facts and behavior | `not_implemented` | `not_launched` | `hardware_unqualified`; actual switch-capable hardware | `FORD-BASE`; device name alone insufficient. |
| `FOBD-007` | Planned ISO-TP/UDS | Qualified Ford read-only transport/session/application behavior | `partial_source` | `not_launched` | `hardware_unqualified`; exact bus/module/vehicle needed | `FOBD-SOURCE-20261102`; explicit scoped service 22 through ELM CAN 11-bit/500 kbit/s with address restoration and actual responder attribution. Not general ISO-TP flow control, diagnostic sessions or multi-bus qualification. |
| `FOBD-008` | Planned J2534 | Native Windows driver/device inspection and qualified bounded reads | `not_implemented` | `not_launched` | `hardware_unqualified`; driver/device/license absent | `FORD-BASE`; DLL listing is not a provider. |
| `FOBD-009` | Planned legacy Ford protocols | Qualified ISO9141/KWP/J1850/other explicitly supported reads | `not_implemented` | `not_launched` | `hardware_unqualified`; electrical/provider/vehicle scope | `FORD-BASE`, `FDG-008`; no inferred UBP support. |
| `FOBD-010` | Separate Ford OBD-I target | Actual EEC-IV/V hardware-qualified read-only scope | `not_implemented` | `not_launched` | `hardware_unqualified`; connector/electrical/procedure work | `FORD-BASE`; not supplied by normal Bluetooth OBD-II. |
| `FOBD-011` | Planned profiles | Native verified identity/module profile store/invalidation/import/export | `not_implemented` | `not_launched` | `hardware_unqualified` for identity acquisition | `FORD-BASE`; preserve original unknown/known identity. |
| `FOBD-012` | Planned configuration read/backup | Authorized read-only As-Built/configuration parse/checksum/backup/diff | `not_implemented` | `not_launched` | `hardware_unqualified`; licensed/user-authorized source missing | `FORD-BASE`; read/backup separate from writes. |
| `FOBD-013` | Planned catalog/status | Versioned licensed definitions/applicability/validation registry | `partial_source` | `not_launched` | `not_applicable`; vehicle applicability separately unqualified | `FOBD-SOURCE-20261102`; pinned CC BY-SA catalog/attribution and explicit unverified applicability flags exist. Full profile/strategy registry and qualified data coverage remain open; no private FORScan database reuse. |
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
| `HOLLEY-001` | Eight display references | Preserve layout-versus-protocol separation in capability/UI | `implemented_source` | `launch_observed` | `not_applicable` | `NATIVE-WEBVIEW-01`; eight actual reference layouts remain unavailable/provider-limited, not Holley protocol/ECU coverage. |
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
| `SDK-001` | Java library/libdiag/Python API baselines | Actual reusable `obd-bot-core` methods/models/errors/documented lifecycle | `implemented_source` | `launch_partial` | `hardware_unqualified` for vehicle methods | `NATIVE-HTTP-01`; native host uses frozen core/cache/error methods, not all SDK operations or full typed multi-source semantics. |
| `SDK-002` | FreeDiag/legacy CLI behavior | Native typed command groups, JSON/help/exit/cancel semantics | `not_implemented` | `not_launched` | `hardware_unqualified` for vehicle commands | `FDG-001`; `--headless` alone is not full diagnostic CLI. |
| `SDK-003` | Existing local HTTP | Actual frozen native route wiring, direct DTO arrays and structured errors | `implemented_source` | `launch_partial` | `hardware_unqualified` for real diagnostic route results | `NATIVE-HTTP-01`; ten actual observations (nine frozen routes plus legacy snapshot), not every route/recording lifecycle/vehicle read. |
| `SDK-004` | Legacy compatibility consumers | Explicit migration to native schema-2 API; old schema-1 interface retired | `partial_source` | `launch_partial` | `not_applicable`; hardware use separately qualified | `RELEASE-VALIDATE-20261106`, `NATIVE-INSTALL-20261103-08`; native app/manifest/docs migrated, external consumers must migrate. No schema-1 compatibility is shipped; original projection evidence is retained only as history. |
| `SDK-005` | Manifest-only MCP | Native MCP initialization/discovery/typed invocation/cancel/error transport | `not_implemented` | `not_launched` | `not_applicable`; actual server absent | `AUDIT-01`; manifests do not count as MCP implementation. |
| `SDK-006` | Requested bot behavior | Evidence-grounded read-only diagnostics/recording analysis/plans | `partial_source` | `launch_partial` | `hardware_unqualified` for actual live analysis | `FOBD-ACQUISITION-20261103`, `NATIVE-INSTALL-20261103-08`; installed native cached status and responder-aware analysis exercised against the preserved real log with zero vehicle queries. The old compatibility selector did not survive migration; this is its native replacement, not a restored NLWeb/model provider. Full bot analysis/plans, actual NLWeb and MCP remain unimplemented; no self-authorized vehicle commands. |
| `SDK-007` | Planned external/plugin interfaces | Versioned schema/docs/capabilities and restricted native extension contract | `not_implemented` | `not_launched` | `not_applicable` | `ADB-025`; no arbitrary subprocess/raw-write/filesystem bypass. |
| `SDK-008` | Canonical snapshots/polling | Bounded typed subscriptions/streaming if delivered | `not_implemented` | `not_launched` | `hardware_unqualified` for live cadence | `CORE-005`; not a frozen initial route, coordinate additions. |
| `SDK-009` | Ford API roadmap | Actual native `fobd` capability/topology/catalog/read tools | `partial_source` | `not_launched` | `hardware_unqualified`; Ford applicability/topology absent | `FOBD-SOURCE-20261102`; explicit catalog and single-signal query API exist. Full topology, ongoing enhanced streams, recording/flipcards and bot/MCP coverage remain open. |

## Packaging, launch review, and release

| Feature ID | Source baseline | Native outcome | Implementation | Native review | Hardware scope / blocker | Evidence / remaining acceptance |
| --- | --- | --- | --- | --- | --- | --- |
| `PKG-001` | New frozen Rust target | Locked/pinned `obd-bot-*` component workspace and assigned `obd-bot` app with reproducible native build | `partial_source` | `launch_observed` | `not_applicable` | `NATIVE-RELEASE-01`, `NAMING-01`; one locked-dependency release build/startup with recorded hash, not independent/byte-for-byte reproducibility or the newer combined fix. |
| `PKG-002` | WinUI Windows-host baseline | Genuine Windows Tauri artifact with documented WebView2/runtime prerequisites | `partial_source` | `launch_partial` | `not_applicable` | `NATIVE-RELEASE-01`; real release desktop executable runs locally without Python/.NET/Java engine; installer/prerequisite/distribution review remains open. |
| `PKG-003` | Flask service/browser assets | Embedded native headless API/assets and desktop same-origin lifecycle | `implemented_source` | `launch_observed` | `not_applicable` | `NATIVE-RELEASE-01`, `NATIVE-WEBVIEW-01`; real same-origin Tauri embedded assets/API startup, not headless launch or shutdown qualification. |
| `PKG-004` | User screenshot requirement | Actual native/legacy side-by-side review with console/network/API states | `implemented_source` | `launch_observed` | `not_applicable`; disconnected review is intentional | `LEGACY-LAUNCH-01`, `NATIVE-WEBVIEW-01`; parent compared actual baseline/native captures; native console/external-resource/probe results recorded, responsive follow-up still open. |
| `PKG-005` | Existing version declarations | Consistent Rust/product/Python/MCP/WinUI release declarations and notes | `not_implemented` | `not_launched` | `not_applicable` | Integration owner scope; no version bump inferred from source edits. |
| `PKG-006` | Release/distribution obligations | Native install/uninstall/update policy, hashes/notices/SBOM/signing decision | `not_implemented` | `not_launched` | `not_applicable` | `ADB-SRC`, `FDG-SRC`; resolve GPL/data provenance before reuse. |
| `PKG-007` | Existing user data/preferences | Per-user durable paths/migrations/privacy and WIP preservation | `partial_source` | `launch_partial` | `not_applicable` | `NATIVE-RELEASE-01`, `NATIVE-HTTP-01`; dedicated data directory/empty store startup observed, not nonempty legacy migration/preference recovery/privacy qualification. |
| `PKG-008` | Android and desktop baselines | Published actual OS/architecture/provider support matrix | `not_implemented` | `not_launched` | `hardware_unqualified` per provider/platform | `ADB-032`; Rust/Tauri portability is not tested platform parity. |
| `PKG-009` | Read-only product policy | Native default-deny across UI/HTTP/SDK/CLI/MCP/plugins | `partial_source` | `launch_partial` | `not_applicable`; no active vehicle dispatch authorized | `HOST-VALIDATE-05`, `NATIVE-WEBVIEW-01`; source guards/disabled native policy presentation, no vehicle write or full future automation-surface qualification. |
| `PKG-010` | Local service/security boundaries | Loopback/host/origin validation, restricted assets/files, privacy controls | `partial_source` | `launch_partial` | `not_applicable` | `HOST-VALIDATE-05`, `NATIVE-RELEASE-01`, `NATIVE-WEBVIEW-01`; loopback/local assets/no external resources observed; not complete adversarial exposure/privacy review. |

## Current review record and next evidence

### Historical legacy baseline received

- Actual Python dashboard and diagnostics captured as separate baseline views at
  1440 x 900 and later compared against actual native captures; use the two exact
  `LEGACY-LAUNCH-01` paths above.
- Service healthy; vehicle disconnected. COM3 OBDLink MX+ and COM4 serial
  discovery are legacy observations only.
- No vehicle connection/read, pairing, clearing, CAN transmission, or other
  vehicle-changing command was performed for this baseline.
- Shared UI implementation was authorized only after capture. Its native
  projection/recording/diagnostic source handoff and bounded first launched
  review are now recorded.

### Historical verified first native release

- The initial parser expectation and later unsigned-SQL regression are resolved;
  source/check handoffs retain exact historical and replacement evidence.
- The integration owner built the actual release in 2 minutes 38 seconds and
  launched PID 29980 on loopback 5012 with desktop enabled. The recorded SHA,
  timestamp and owned WebView2 target identify this particular binary, not a
  later source fix.
- Ten actual HTTP observations pass the bounded probe criteria. Diagnostics
  honestly returns 409/disconnected; all 18 observations remain null/unavailable,
  with zero supported IDs. No vehicle read was attempted.
- Actual native dashboard, diagnostics and empty-recordings screenshots exist at
  `artifacts\obd-bot-review\native\dashboard-1440x900.png`,
  `artifacts\obd-bot-review\native\diagnostics-1440x900.png`, and
  `artifacts\obd-bot-review\native\recordings-1440x900.png`.
- The owner compared these with the saved legacy baseline. All eleven presets
  were selected at 1440 x 900 without horizontal overflow; console errors and
  external resources were empty. This does not qualify every viewport, numeric
  value, scrollbar/card requirement, or nonempty diagnostic/recording workflow.
- Core/host source and tests provide ownership, cancellation, read-only policy
  and storage evidence. First launch does not exercise live transport loss,
  disk failure/recovery, shutdown recovery, or full policy/exposure boundaries.
- Prior desktop normal exit 0 and integrated 24-case workspace validation are
  recorded for that handoff. Its then-pending combined build is historical;
  source checks and normal exit do not substitute for later runtime acceptance.
- FreeDiag help-only reference launch is separately recorded. AndrOBD tooling/
  module blockers remain; no reference launcher earns native diagnostic credit.

### Current source audit and open acceptance (2026-11-02)

1. Rebuild/install/launch the next combined source revision and record its own
   package/process/hash/API/UI evidence. Prior 0.4.0.2 live telemetry does not
   validate the new scheduler, parser, Ford query or offline CAN work.
2. Preserve exact outgoing OBDLink identity/preference and incoming/local SPP
   non-preference/automatic exclusion in the installed API/UI. The prior COM3
   session is evidence for that observed generic route, not all Bluetooth/USB
   providers, lifecycle cases or the original first-release metadata artifact.
3. Audit every tab at 1440 x 900, 1280 x 720 and 980 x 640 for consistent OCR-A
   typography, no scrollbar, readable compact layout and reachable relevant
   cards. No global zoom or hidden/clipped content may substitute for fit.
4. Keep nonempty recordings/CSV/replay, full real-value/zero/stale transitions
   and hardware-specific outcomes open until actual scoped evidence exists.
   The prior drive has no surviving native recording; no retrospective shift
   quality or achieved-cadence claim can be made from retained cache. Manual
   snapshot seek is not timed playback, and numeric/single-scope snapshots are
   not full typed multi-source semantics.
5. Validate planned candump import and inspection offline without creating a
   live provider/connection or claiming DBC, CAN FD hardware, raw capture or
   full CAN tool parity. Add exact source/build/installed results to
   `CAN-OFFLINE-PLAN-20261102` only when supplied.
6. When the user makes the Raptor available, separately measure actual RPM/speed
   cadence and qualify each applicable Ford definition/responder. Do not connect
   or query hardware during the current unavailable period.
7. Treat parent changes to native CI fail-fast chains/all-workspace tests as
   source configuration, not an already completed CI execution.

### Responsive source review map

This is the UI owner's source handoff map, not evidence that these paths have
passed the new native audit. At each of the three target sizes, wait for
`body[data-viewports-ready="true"]`, traverse every view and every content page,
then verify expansion/exit and schema detail/return without losing content/focus.

Use the original primary `[data-page]` navigation or `#compact-page-select`
(compact at height <= 736 px or width <= 768 px). Per-tab view selectors are
`#<page>-view-select`; view Previous/Next and Full viewport controls use
`.viewport-previous-view`, `.viewport-next-view`, `.viewport-expand-view`.
Active sections are `#<page>-card-<value>` with `data-viewport-card`.
Their body exposes `data-content-page`/`data-content-pages`; content navigation
uses `.viewport-previous-content`, `.viewport-next-content`,
`.viewport-content-status`. Existing schema content opens in `.viewport-detail`
with Return/Escape. Only inactive cards/items may be hidden, with explicit
reachable navigation; do not accept clipped active content.

| Page | Source-ready native view values |
| --- | --- |
| `dashboard` | `instruments`, `instrument-setup`, `connection`, `task-layouts`, `recording`, `inventory`, `query`, `tools` |
| `live-data` | `instruments`, `instrument-setup`, `raw`, `semantic` |
| `diagnostics` | `identity`, `readiness`, `dtc`, `errors`, `response`, `write-policy`, `about` |
| `recordings` | `browser`, `observations`, `seek`, `about` |
| `external-tools` | `native`, `references`, `capability-response`, `action-response`, `arguments`, `about` |
| `holley` | `transport`, `message`, `response`, `about` |
| `fobd` | `instruments`, `instrument-setup`, `capabilities`, `about` |
| `commands` | `query`, `response` |
| `telemetry-summary` | `summary`, `about` |
| `settings` | `setting-0` through `setting-3` |
| `canbus` | `discovery`, `manual`, `send-response`, `monitor-response` |

The standalone `/reference/canbus` also has search, content paging and return
navigation. Legacy mode keeps relevant controls but omits unavailable native-only
views. Long actual reports, tables, inventories, widget choices and reference
entries must remain available across their content pages, not be abbreviated
into a new telemetry/schema representation. Existing drive-mode/flipcard WIP is
preserved with the provenance limitation above.

This ledger advances only the bounded outcomes actually observed. Source
implementation, partial/observed launch and hardware qualification remain
independent. New UI work and native metadata probes do not authorize a vehicle
operation or silently register external automotive/simulation artifacts.
Application naming is reconciled in `NAMING-01`: `obd-bot` is explicitly assigned
for the application/bin, while components use `obd-bot-*`. Do not rename those
packages or rewrite actual command evidence to force the application name into
the component naming pattern.

Absent real manufacturer definitions or authorized available hardware, retain
explicit blockers. Disconnected launch evidence may close an honest UI/state
workflow but cannot close real-value, transport, module, or decoder
qualification. Vehicle-changing rows remain `blocked_safety_design`; preserving
them here is deliberate scope retention, not silent removal or authorization.
