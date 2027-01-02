# Darbot Dash Designer

Open **Dashboard → Design dash** in Darbot Tuner. Choose **Layouts → Pro Dash** for the 1280 × 480 carbon cluster. The editor starts on Tuner's current source. Choose **Sources → Simulation** to preview the example without a vehicle. At 42.5% the large instruments show 68 mph and 3400 rpm. The inset odometer has a fixed design value. Exit simulation to return to the current dashboard source.

## Design and save

1. Click a tile or drag it onto the board. Move an instrument by its center and resize it by a corner. Hold Alt to bypass snapping. Shift-click selects multiple items for alignment, distribution and matching size. The last selection supplies the reference size. The inspector uses center coordinates in design pixels. Use Layers to lock, hide or reorder items.
2. Choose **Gauge Builder** for the selection or **Build a gauge** for a new instrument. Dials and arcs support six outlines, three pointer styles, tick divisions and shape transitions. Use **Layers** to inspect the case, scale, indicator and readout in an exploded view. Apply commits the draft. Closing discards pending changes. A saved preset becomes an independent copy. Animation respects reduced motion.
3. Press **I** for flipcards or double-click a gauge to see the reverse side. Inspect its channel, scale, source, reading and availability. Edit returns to that instrument. The small-screen inspector also has **Flip to data**.
4. **Run sweep** animates the scales. **Channel simulation → Set** applies a test value to every instrument on that channel. Auto removes the override. Thresholds affect the artwork only. They are example settings and have no vehicle-specific qualification.
5. Use **P** for preview. **PNG** exports the visible cluster at 1280 × 480, including the readings. The source state appears in the filename. **Export gauge face** in the inspector saves a transparent 1024 × 1024 dial or arc case and scale. It excludes the pointer and reading. Escape exits preview.
6. **Save project** replaces the active local slot, including up to 24 personal gauge presets. **Clusters → Save a revision** keeps an independent named layout. Up to 24 revisions can be kept. Back up the library to JSON before changing browser profiles, machines or loopback origins. Restore checks all entries and capacity before merging. Storage availability varies by host.
7. **Export JSON** and **Open** move one portable layout. The `darbot.dash/v1` schema contains up to 48 instruments with design geometry, artwork and catalog keys, including hidden layers. The importer accepts up to 256 KiB. Readings, file paths, channel overrides, logs and personal preset collections stay outside the layout. Cluster backups use `darbot.clusters/v1`. Undo recovers the previous layout after a template or import.

## Work with exported files

**Sources → Import a datalog** reads delimited CSV, TSV and text MSL up to 16 MiB. Choose the source label, identify time and units, then verify the suggested channel mappings. Save a mapping to reuse it with a matching header. Darbot's native observation CSV also supports source and module identity. **Load recording** starts on the first frame. **Match gauges** builds a cluster from the mapped channels. Use the playback bar to seek or change speed. Close the file before simulating individual values.

Holley, FiTech, Edelbrock, MegaSquirt, Haltech, MoTeC, OBD-I, OBD-II, FORScan and openpilot labels identify the origin of compatible exports. A source label confers no protocol, device, firmware or file-format certification. Verify headers, units and channel meaning against the export. Proprietary binary logs, vendor tune images, direct writes and device deployment are outside these importers.

A synthetic fixture for checking empty cells and zero readings follows.

```csv
Time (s),Engine RPM,Speed (mph)
0,0,0
1,2200,42
2,,44
```

- **Clusters → Import INI** previews literal UTF-8 `[GaugeConfigurations]` entries up to 1 MiB. For example, `tach = rpm, "Engine Speed", "RPM", 0, 8000` defines a dial. The parser checks known channels and units, skips expressions and conditional alternatives, and never follows includes. Extra numeric fields do not supply warning limits. Confirm the resulting cluster before editing.
- **Sources → CAN** accepts a user-supplied DBC up to 4 MiB and a timestamped classic CAN candump log up to 16 MiB. Select the interface and signals, verify units and load the recording. Signed and unsigned integer scaling and both byte orders are supported. Multiplexed, floating-point and CAN FD data are excluded. No frame transmission or on-vehicle replay is available here.
- **Sources → openpilot** accepts local JSON arrays or JSON Lines up to 16 MiB with at most 100,000 events over seven days. Use increasing integer `logMonoTime` nanoseconds, quoted above the safe integer range. Both `valid` and `carState.canValid` must be true. Fields are `vEgo` in m/s, `steeringAngleDeg` in degrees, `aEgo` in m/s², `yawRate` in rad/s and boolean `brakePressed`. See the [CarState schema](https://github.com/commaai/opendbc/blob/master/opendbc/car/car.capnp). This path accepts decoded JSON only. It has no route archive decoder or driving controls.

```json
{"logMonoTime":"90071992547409920","valid":true,"carState":{"canValid":true,"vEgo":10,"brakePressed":false}}
```

**Tune tables** accepts a CSV, TSV or semicolon matrix, pasted text or a saved `darbot.table/v1` review, up to 1 MiB. The first row and first column contain strictly monotonic numeric axes of 2–64 breakpoints. Compare requires matching labels and axes. Select a cell, set a numeric value, inspect the changes, undo or restore. Save review preserves the original and working values. Export matrix writes the working values alone. Unsaved reviews are kept only in memory. The editor does not know a controller's valid ranges or enforce calibration constraints.

## Runtime contract

The existing Rust asset host embeds `darbot_tuner/web_app`. The designer runs in a shadow root and receives the same snapshot and presentation mode as the normal dashboard. There is no second adapter, new API route or editor polling loop. The 37 choices include channels reserved for files and simulation. Native readings require a matching catalog entry, identity, unit, quality and timestamp. Ford enhanced readings also require the specified responder. Recorded samples use their recording clock. Missing samples stay blank. Unknown, stale, unsupported, recorded and disconnected states are distinct.

The older application trees, reference collections and licenses remain in place. The [feature ledger](BURN_DOWN.md) tracks implementation, installed-app evidence and vehicle qualification separately.

## Build and verify

From the repository root with Node 24 and installed project dependencies, run the following commands. The portable build writes a new file and refuses to overwrite an existing one.

```powershell
node scripts/build-dash-studio.cjs
node --test "tests/dash-*.test.cjs" tests/tuner-telemetry.test.cjs
npm run lint:js
```

The resulting `artifacts/Darbot-Tuner-Studio.html` works offline with embedded assets, local files and simulation. It has no live vehicle service. With Playwright and Chromium installed, run the optional browser checks. The host check uses loopback fixtures and rejects unexpected requests. Set `CHROMIUM` to use an alternate browser executable.

```powershell
node tests/dash-host.check.cjs
node tests/dash-builder.check.cjs
node tests/dash-studio.check.cjs
```

Windows packaging, installed WebView export handling, adapter behavior and controller-specific validation require separate evidence.
