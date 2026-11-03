# Dashboard display references and parity ledger

Updated: 2026-11-01

## Scope and status

Darbot Tuner is vehicle-agnostic. A display preset is a presentation choice, not proof of vehicle identification, adapter compatibility, enhanced telemetry decoding, or functional equivalence to the referenced product.

Presentation functionality lives in shared assets used by the legacy web application, WinUI host, and the Rust-native OBD Bot/Tauri application in `apps/obd-bot/src-tauri`. Tauri embeds these assets at build time; changing the browser preview alone does not update an existing executable. This UI work does not implement a Sniper 2 BLE protocol or establish Ford enhanced-module coverage. Existing integrations remain in place.

## Current change checklist

### UI delivery scope

These are implemented in source. Browser checks below distinguish UI verification from real-hardware validation and release installation.

- [x] Reusable renderer bound to canonical telemetry schema paths.
- [x] FOBD, 2020 Explorer ST, and 2017 Raptor live-tile presets.
- [x] Eight Holley-referenced SKU presets across five display-size families.
- [x] Sport, Tech, Classic, and Minimalist themes.
- [x] Numeric and radial sensor tiles using actual samples only.
- [x] Thirteen vehicle-specific driving-mode compositions with numeric, radial and bar widgets.
- [x] Individual flipcard backs exposing binding, observation quality, freshness, units, vehicle/mode context and catalog provenance.
- [x] Per-vehicle/per-mode widget preferences; choosing a layout does not change the vehicle's driving mode.
- [x] Per-view widget visibility and selection of discovered schema channels.
- [x] Source, metric, and US conversion for recognized temperature, speed and pressure units; other units retain their source labels.
- [x] Expanded, full-window instrument mode with its own exit control, independent of host fullscreen support.
- [x] Up to 120 real numeric samples per path for history and observed minimum/maximum; no generated history or interpolation.
- [x] Persisted presentation preferences without changing vehicle or adapter configuration.
- [x] Missing, stale, disconnected, and unsupported readings distinguished from valid zero in source; no zero-fill fallback.

Vehicle presets must not claim that the connected vehicle is an Explorer ST or Raptor. Generic OBD-II powertrain readings can populate corresponding tiles when available. Transmission, body, chassis, tire-pressure, drive-mode, and other enhanced readings require a provider and validated signal definitions.

### Verification and release boundaries

- [x] Review source bindings and unit conversions for every preset.
- [x] Verify Dashboard and Live Data selection and rendering in the running application.
- [x] Verify disconnected/unavailable states and persistence without inserting synthetic telemetry into the running app.
- [x] Verify browser console and source lint/syntax results.
- [ ] Verify real-vehicle channels with the selected adapter; record identity, protocol, timestamps, and failures.
- [ ] Build, install, and verify a release package containing these assets.

No real-hardware validation or new installed release is established by this document. A UI or syntax check is not evidence of ECU communication. Short on-screen history is separate from OBD Bot's persistent recording/replay workflow. A bounded displayed minimum/maximum is not a vehicle lifetime statistic.

## Adaptive driving-mode catalog

The executable presentation catalog is `darbot_tuner/web_app/static/dashboard-catalog.js`; the renderer is `live-views.js`, with mode-specific compositions in `drive-mode-views.css`. The same renderer is mounted in Dashboard and Live Data. Existing user-added catalogs and manuals are preserved.

| Vehicle | Mode views |
| --- | --- |
| 2020 Explorer ST | Normal, Eco, Sport, Tow/Haul, Slippery, Trail, Deep Snow/Sand |
| 2017 Raptor | Normal, Sport, Weather, Mud/Sand, Baja, Rock Crawl |

Names and functional priorities follow Ford's [2020 Explorer manual](https://www.fordservicecontent.com/Ford_Content/Catalog/owner_information/2020-Ford-Explorer-Owners-Manual-version-1_om_EN-US_03_2019.pdf), [2017 Raptor terrain card](https://www.fordservicecontent.com/Ford_Content/Catalog/owner_information/2017-F150-Raptor-Card-Version-2_rq_EN-US_12_2016.pdf), and [Raptor supplement](https://www.fordservicecontent.com/Ford_Content/Catalog/owner_information/2017-Ford-F-150-Raptor-Supplement-version-1_su_EN-US-EN-US_10_2016.pdf). These are original Darbot layouts, not verified pixel replicas of factory clusters. The local base F-150 manual manifest explicitly excludes the Raptor supplement; it must not substitute for trim-specific evidence.

Mode selection is currently manual presentation only: there is no verified vehicle-reported mode binding. Unsupported enhanced channels keep null bindings and explicit reasons. Pitch, roll, gear, transfer-case, traction and differential states are not inferred from the selected layout. Flipcards never manufacture addresses, observations, defaults or timestamps for these slots.

All thirteen layouts were selected in the running application, checked for tile overlaps at the normal browser size and horizontal overflow at 800 x 480. Additional tiles remain scrollable on compact displays. Schema backs remain accessible with keyboard controls; Escape returns to the reading. No synthetic telemetry was inserted.

### Native integration verification

The locked/offline Windows desktop debug build completed without compiler warnings or errors. A separate OBD Bot instance served the embedded mode styles and returned `runtime: rust`, `desktop: tauri` and schema 2.0 observations. Its actual RPM flipcard exposed `observations["obd2.engine_speed"]`, the separate presentation path `streams.obd2.samples.RPM`, source mode 1/PID 12, and unavailable quality with null value/timestamp while disconnected. This was a read-only cache/UI check, not a vehicle connection test.

Launching a second desktop build exposed a WebView2 shared-profile startup failure. Native startup now places the browser profile under an explicitly chosen `--data-dir`; launches without that option retain the existing default profile. No existing profile, recording or running release instance was removed. The debug verification does not establish a newly installed production release.

After that fix, the desktop build and headless compilation check passed with no compiler warnings/errors. Windows listed the separate rebuilt Tauri window. Its native-served page verified Explorer Tow/Haul in Dashboard, Raptor Baja in Live Data, and the native RPM schema flipcard. Direct native-window inspection timed out awaiting app access; browser verification against the same desktop process is not represented as completed native-window automation.

## Original isometric mode scenes

`static/mode-scenes.js` generates original SUV and pickup illustrations from small SVG primitives. `static/mode-scenes.css` supplies road, sport, eco, towing, rain, trail, snow, sand, Baja and rock environments. All thirteen vehicle/mode views select an environment. No vendor artwork, external image download, 3D runtime, JavaScript animation loop or additional vehicle request is required.

Background choices are Mode illustration, Night grid and Plain. Animation choices are Subtle mode transition and Off; system reduced-motion preferences also disable movement. Preferences are stored per viewport. The one-shot entrance removes its trigger when complete so the viewport pager and telemetry refresh cannot continuously replay it. The pager keeps the illustration and caption together, with compact sizing for short displays. Existing viewport controls and schema-card navigation are preserved.

These scenes are explicitly decorative. Their renderer accepts only the selected vehicle-view and mode-view identifiers, never sensor values. Wheels, suspension, pitch, roll, traction and drivetrain states are not animated as if they were observed. The towing illustration does not assert that a trailer is connected. Actual telemetry retains its independent quality, source, timestamp and unavailable state.

The final locked/offline native desktop debug build passed with no compiler warnings/errors and its executable was checked for the exact current scene/viewport asset bytes. Browser checks against that Rust desktop process verified all thirteen mode/environment mappings, grid/plain hiding the illustration, background/motion persistence after reload, a completed one-shot reveal, and reduced-motion suppression. All six Raptor Baja content pages fit an 800 x 480 viewport without horizontal or vertical overflow. Temporary browser motion/size emulation was reset. The native health response remained healthy with `vehicle_connected: false`; no connection or control request was made. This is debug-build verification, not a new release installer.

### Local SYNC package probe

The user-supplied `artifacts/JR3T-14G381-AY/SyncMyRide` folder was inspected read-only. All seven outer archives were listed; no update script, installer, firmware or vehicle operation was executed, and no package was extracted into the application.

- `JR3T-14G381-AY.tar.gz` contains `Version.der`, `apps.tar.gz` containing `apps.img`, `QNX-IFS`, and `MLO`. Its application manifest identifies `SYNCGen3.0_3.0.23219_PRODUCT`; the enclosing `autoinstall.lst` label instead names 3.0.20204.
- `apps.img`, the voice package's `voice_new.img`, and the Gracenote package's `gracenotes_new.img` expose QNX6 filesystem headers. They are not established to be encrypted blobs.
- A bounded 16 MiB in-memory application-image probe did not reach the root-directory block at byte 891,904,000. Internal HMI assets remain unenumerated, not proven absent. No factory animation was verified by this probe.
- The accessible `HB5T-14G386-TCC.tar.gz!error_msg_{enu,frc,spm}.png` images are 800 x 480 update-failure screens, not gauge backgrounds.
- PKCS#7 signed-package structure was found in the manifests. This is not signature verification or a redistribution license. No firmware artwork, fonts or branding was copied into Darbot.

This is a SYNC 3 infotainment update reference, not verified evidence of the Explorer ST or Raptor instrument-cluster animations. Further internal-HMI asset research is distinct from the original Darbot implementation above.

After that fix, the desktop debug build and headless compilation check both passed with no warnings/errors. The rebuilt desktop process stayed running and Windows listed its separate Tauri window. Its native-served page verified Explorer Tow/Haul in Dashboard, Raptor Baja in Live Data, and the native RPM schema flipcard with no browser console warnings/errors. Direct native-window inspection timed out awaiting app access; visual verification was performed in a browser against that same desktop process, not claimed as completed native-window automation. The pre-existing release executable/process remained unchanged.

### Verification observations, 2026-11-01

All eleven presets were selected in the actual application at `http://127.0.0.1:5001/`. Their readings remained unavailable against the disconnected service. A selected CAN frame widget, style and units survived reload. The 800 x 480 and 1280 x 480 reference sizes were inspected; the expanded view keeps primary gauges visible while additional tiles can scroll. No synthetic telemetry was inserted into the running application. ESLint, Node syntax, Ruff, Flake8 and Git whitespace checks passed for the affected source scopes.

A single read-only UI connection attempt selected the discovered `COM3 - OBDLink MX+ 54742` device. `/api/status` returned `connected: false`, no port/protocol, and `Unable to connect to an OBD-II vehicle; COM3: COM3 did not establish a vehicle connection (status: Not Connected)`. This verifies discovery and a failed attempt, not live ECU communication. No Bluetooth pairing, DTC clearing, CAN transmission or other control command was performed. The local development service was then restarted to load the connection-status schema fix; this is not an installed production release.

Review fixes preserve connection errors in canonical disconnected snapshots, keep connection controls disabled during an in-flight connection, prevent cached CAN frames from appearing fresh, and restore dynamic widget selections when channels are discovered after reload. On-screen history and valid live/zero/stale behavior still require real vehicle readings for end-to-end hardware validation.

## Carobotor and Faraday references

The original cluster composition follows the functional hierarchy in Carobotor's F-PRO images: auxiliary readings, left RPM arc, right speed arc, central summary and additional vehicle/drivetrain tiles. Its product is advertised for 2015-2020 F-150/Raptor, not Explorer. Darbot's Explorer ST selection is its own presentation preset, not a compatibility claim. No vendor artwork or firmware is copied. [F-PRO product and readings](https://carobotor.ca/product/f150/)

Faraday provides a useful Rust workspace and layered transport/protocol reference, but its specification targets a 2017 Fusion SEL and explicitly excludes other models, GUI and firmware flashing. Its inspected link module exports `vlinker`; it is not proof of universal Bluetooth/BLE or Ford coverage. Its enhanced DIDs and security implementation need hardware validation. No Faraday code was copied in this change. Any later reuse must preserve the applicable MIT or Apache-2.0 licensing obligations. [Workspace](https://github.com/r1cm3d/faraday/blob/main/Cargo.toml), [Specification](https://github.com/r1cm3d/faraday/blob/main/docs/SPEC.md), [Link abstraction](https://github.com/r1cm3d/faraday/blob/main/crates/faraday-core/src/link/mod.rs)

## Sniper 2 Bluetooth module: 558-498

Holley's installation sheet identifies 558-498 as a **Bluetooth Low Energy (BLE)** module. It connects through CAN 1's M8 connector; the sheet warns that CAN 2 may not work correctly. Initial pairing uses the module's button and Holley's mobile app. The LED states distinguish waiting for pairing, ready to connect to a paired device, and connection to the mobile app. [Official installation sheet, FRM37054](https://documents.holley.com/0737b7ebf4381d19763c5f8e04da80df3eb525d6.pdf)

Darbot's restored Bluetooth Classic/RFCOMM transport is a separate capability. Its presence does **not** establish 558-498 support. A socket connection must not be reported as verified Sniper telemetry or vehicle communication.

The product page advertises iOS and Android smartphones and excludes tablets, while Holley's current App Store listing includes iPadOS support; these sources are not fully consistent. The applications advertise monitoring, logging, and tuning. [558-498 product](https://www.holley.com/products/fuel_systems/fuel_injection/sniper_efi/ignition_and_fuel_systems/bluetooth_module/parts/558-498), [Holley iOS app](https://apps.apple.com/us/app/holley-sniper-efi/id6449716415), [Holley Android app](https://play.google.com/store/apps/details?id=com.holley.efi.sniper)

The inspected public product, installation, and app sources did not provide a third-party SDK, BLE characteristic/service definitions, session protocol, or telemetry decoder. This is a bounded finding, not proof that documentation cannot be obtained. BLE discovery alone would not supply those definitions. Do not invent UUIDs, handshakes, message formats, or compatibility claims.

## Holley display catalog

The supplied category lists eight SKUs across five sizes. Connector and ECU compatibility are separate from screen layout. [Official category](https://www.holley.com/products/fuel_systems/fuel_injection/sniper_efi/ignition_and_fuel_systems/digital_dashes/)

| Family | Reference SKU | Documented capability | Boundary |
| --- | --- | --- | --- |
| Compact 3.5-inch | [553-108](https://www.holley.com/products/fuel_systems/fuel_injection/sniper_efi/ignition_and_fuel_systems/digital_dashes/parts/553-108) | Configurable multi-gauge/monitor screens; logging and tuning menus. | A compact viewport does not implement its ECU-management functions. |
| 5-inch | [553-200](https://www.holley.com/products/fuel_systems/fuel_injection/sniper_efi/ignition_and_fuel_systems/digital_dashes/parts/553-200) | Three layouts, configurable channels/warnings, GPS speed. | Dominator, HP, Sniper 1, Terminator X/X Max; excludes Sniper 2. |
| Sniper 2 5-inch | [553-200X](https://www.holley.com/products/fuel_systems/fuel_injection/sniper_efi/ignition_and_fuel_systems/digital_dashes/parts/553-200X) | Three layouts and configurable monitor channels. | Sniper 2 M8 connection; GPS speed requires a real GPS source. |
| 7-inch | [553-106](https://www.holley.com/products/gauges_and_gauge_accessories/digital_displays_and_touchscreens/parts/553-106) | 800 x 480; ten customizable screens, warnings, shift display, log playback. | Explicitly not compatible with Sniper 2. |
| Wide 6.86-inch Pro | [553-112](https://www.holley.com/products/fuel_systems/fuel_injection/sniper_efi/ignition_and_fuel_systems/digital_dashes/parts/553-112) | 1280 x 480; ten backgrounds; ten shift LEDs and four warning LEDs; GPS/log playback. | Excludes Sniper 2. Physical indicators and auxiliary I/O are hardware features. |
| Sniper 2 6.86-inch M8 Pro | [553-112X](https://www.holley.com/products/fuel_systems/fuel_injection/sniper_efi/ignition_and_fuel_systems/digital_dashes/parts/553-112X) | Sniper 2 M8 version in the supplied catalog. | Catalog presence does not establish Darbot adapter support. |
| Wide 12.3-inch Pro | [553-111](https://www.holley.com/products/fuel_systems/fuel_injection/sniper_efi/ignition_and_fuel_systems/digital_dashes/parts/553-111) | 1280 x 480; sixteen backgrounds, custom layouts, warnings, GPS/log playback. | Excludes Sniper 2; real-time tuning is limited to HP/Dominator. |
| Sniper 2 12.3-inch M8 Pro | [553-111X](https://www.holley.com/products/fuel_systems/fuel_injection/sniper_efi/ignition_and_fuel_systems/digital_dashes/parts/553-111X) | Sixteen backgrounds, custom layouts/screens and GPS/odometer. | Product explicitly excludes wizard and tuning functions from this Sniper 2 display. |

The 5-inch products list throttle position, manifold air pressure, AFR, battery voltage, coolant temperature, RPM and GPS speed. Their manual describes three monitor layouts and channel scaling. [Official 5-inch manual](https://documents.holley.com/83206bb6e2dba4de46ae26156c410a448b554239.pdf)

Darbot presets are original layouts informed by these functional references, not vendor artwork, firmware, or an assertion of vendor endorsement.

## Remaining feature parity

The Pro Dash manual describes needle gauges, two bargraph types, digital meters, sweeping rings, AFR target/current indicators, status indicators, graphs and ten-segment RPM bars. Customization includes channels, ranges, alarms, peaks, sweep angles, precision, units, position, refresh rate and layout import/export. [Official Pro Dash manual, pages 25-42](https://documents.holley.com/445046a886b1e990e651d643894224d0192a8975.pdf)

These are remaining work, not capabilities being removed from the product's intended scope:

- [ ] Validated Sniper 2 BLE discovery, session negotiation and telemetry decoding.
- [ ] Validated Ford enhanced providers and model-specific signal definitions.
- [ ] Configurable threshold alarms, warning behavior and shift-light rules.
- [x] Numeric, radial and bargraph presentations in the mode catalog.
- [ ] Additional gauges: verified status indicators and measured/target AFR comparison.
- [ ] Drag-and-drop positioning, resizing and complete layout import/export.
- [x] Native recording/replay integration keeps recorded observations separate from live vehicle status.
- [ ] Validate native persistent recording/replay end-to-end with real vehicle observations.
- [ ] GPS/inertial channels from actual sources and auxiliary sensor/I/O integration.
- [ ] Hardware-specific tuning/control with real protocol support and operation-specific confirmation.

Sensor meaning must be preserved:

- Commanded equivalence ratio is not measured AFR. AFR conversion also needs the correct source signal and justified fuel stoichiometric ratio.
- Manifold absolute pressure is not boost. Gauge-pressure computation needs an appropriate atmospheric reference and valid synchronized samples.
- GPS speed, vehicle-reported speed and wheel speed are different channels; retain source identity.
- Display ranges are presentation scales, not engine redlines, safe thresholds, or vehicle calibrations.
- Missing samples must not become zero, interpolated measurements, default warning states, or fabricated gear/drive-mode values.

## Rust/Tauri implementation and future boundaries

The current workspace implements `crates/obd-bot-core` and `apps/obd-bot/src-tauri`. OBD Bot owns the native runtime and schema 2.0 observations; its presentation client projects those observations for the shared renderer without launching Python. The Tauri build embeds the web assets and watches their source directory for rebuilds. The legacy Python/WinUI surfaces remain separate. Migrating frameworks does not supply undocumented ECU or Bluetooth protocols.

The following finer-grained crate split remains a possible future boundary, not a claim that these named crates exist:

| Proposed Cargo crate | Responsibility |
| --- | --- |
| `darbot-telemetry` | Provider-neutral samples, units, timestamps, quality/freshness, identity and capabilities. |
| `darbot-transports` | Serial, Bluetooth Classic, BLE and CAN lifecycle without invented vehicle semantics. |
| `darbot-obd` | Standards-based OBD scheduling and decoding against actual transport responses. |
| `darbot-fobd` | Ford module discovery and definitions with explicit vehicle/protocol coverage. |
| `darbot-holley` | Independently validated Holley sessions, protocol and telemetry decoding. |
| `darbot-logging` | Timestamped recording, metadata, storage and replay separation. |
| `darbot-desktop` | Tauri commands/events and desktop lifecycle using the reusable presentation schema. |

Preserve each existing provider and integration until its replacement is verified against real hardware and failure states. Crates are implementation boundaries, not substitutes for missing protocol work. Release claims must identify the provider, hardware, vehicle, operation and build actually verified.
