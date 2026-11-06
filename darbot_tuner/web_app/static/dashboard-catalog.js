(function (root, factory) {
    const catalog = factory();
    if (typeof module === 'object' && module.exports) module.exports = catalog;
    else root.DarbotDashboardCatalog = catalog;
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    // Presentation metadata, not vehicle identification or a PID support claim.
    const obd = 'streams.obd2.samples.';
    const ford = 'streams.fobd.modules.obd2_powertrain.samples.';
    // Native schema-2 signal IDs for OBD-II PIDs and Ford observation keys.
    const NATIVE_IDS = {
        RPM: 'obd2.engine_speed', SPEED: 'obd2.vehicle_speed',
        COOLANT_TEMP: 'obd2.coolant_temperature', FUEL_LEVEL: 'obd2.fuel_level',
        CONTROL_MODULE_VOLTAGE: 'obd2.control_module_voltage', OIL_TEMP: 'obd2.oil_temperature',
        ENGINE_LOAD: 'obd2.engine_load', THROTTLE_POS: 'obd2.throttle_position',
        INTAKE_TEMP: 'obd2.intake_air_temperature', INTAKE_PRESSURE: 'obd2.intake_manifold_pressure',
        MAF: 'obd2.mass_air_flow', AMBIANT_AIR_TEMP: 'obd2.ambient_air_temperature',
        TIMING_ADVANCE: 'obd2.timing_advance', SHORT_FUEL_TRIM_1: 'obd2.short_term_fuel_trim_bank_1',
        COMMANDED_EQUIV_RATIO: 'obd2.commanded_equivalence_ratio',
        FUEL_RAIL_PRESSURE_DIRECT: 'obd2.fuel_rail_pressure',
        RUN_TIME: 'obd2.engine_runtime', BAROMETRIC_PRESSURE: 'obd2.barometric_pressure',
        // Ford enhanced: native observation ID = catalog_id/response_id_hex
        GEAR: 'fobd.transmission.current_gear/7E8',
        TRANSMISSION_TEMP: 'fobd.transmission.fluid_temperature/7E8',
        TPMS_FL: 'fobd.bcm.tire_pressure_front_left/72E',
        TPMS_FR: 'fobd.bcm.tire_pressure_front_right/72E',
        TPMS_RL: 'fobd.bcm.tire_pressure_rear_left/72E',
        TPMS_RR: 'fobd.bcm.tire_pressure_rear_right/72E'
    };
    const sensors = {};
    function pid(key, label, decimals) {
        sensors[key] = { key: key, label: label, decimals: decimals || 0,
            path: obd + key, fordPath: ford + key, nativePath: NATIVE_IDS[key] || null };
    }
    pid('RPM', 'Engine speed');
    pid('SPEED', 'Vehicle speed');
    pid('COOLANT_TEMP', 'Coolant temperature');
    pid('FUEL_LEVEL', 'Fuel level', 1);
    pid('CONTROL_MODULE_VOLTAGE', 'ECU voltage', 2);
    pid('OIL_TEMP', 'Engine oil temperature');
    pid('ENGINE_LOAD', 'Calculated engine load', 1);
    pid('THROTTLE_POS', 'Throttle position', 1);
    pid('INTAKE_TEMP', 'Intake air temperature');
    pid('INTAKE_PRESSURE', 'Manifold absolute pressure', 1);
    pid('MAF', 'Mass air flow', 2);
    pid('AMBIANT_AIR_TEMP', 'Ambient temperature');
    pid('TIMING_ADVANCE', 'Ignition advance', 1);
    pid('SHORT_FUEL_TRIM_1', 'Short fuel trim, bank 1', 1);
    pid('COMMANDED_EQUIV_RATIO', 'Commanded equivalence ratio', 3);
    pid('FUEL_RAIL_PRESSURE_DIRECT', 'Direct fuel rail pressure', 1);
    pid('RUN_TIME', 'Engine run time');
    pid('BAROMETRIC_PRESSURE', 'Barometric pressure', 1);

    // No fabricated Ford DIDs, CAN signals, Holley packets or substitute PIDs.
    // These slots acquire a binding only when a real provider is implemented.
    const enhanced = {
        OIL_PRESSURE: 'Engine oil pressure', TRANSMISSION_TEMP: 'Transmission temperature',
        BOOST: 'Boost pressure', GEAR: 'Selected gear', OIL_LIFE: 'Oil life',
        ODOMETER: 'Odometer', COMPASS: 'Compass', DRIVE_MODE: 'Drive mode',
        TRANSFER_CASE: 'Transfer case', DIFFERENTIAL: 'Differential state',
        STEERING_ANGLE: 'Steering angle', PITCH: 'Pitch', ROLL: 'Roll',
        TPMS_FL: 'Front left tire pressure', TPMS_FR: 'Front right tire pressure',
        TPMS_RL: 'Rear left tire pressure', TPMS_RR: 'Rear right tire pressure',
        POWER_DISTRIBUTION: 'Axle power distribution', HILL_DESCENT: 'Hill descent status',
        ADVANCETRAC: 'AdvanceTrac status', STEERING_EFFORT: 'Steering effort mode'
    };
    Object.entries(enhanced).forEach(function ([key, label]) {
        sensors[key] = { key: key, label: label, decimals: 1, path: null, nativePath: null,
            reason: 'Requires a verified vehicle-specific provider and signal binding' };
    });
    // Source-attributed native candidates: binding is not vehicle qualification.
    const fordBindings = {
        GEAR: 'streams.fobd.samples.fobd_transmission_current_gear_7E8',
        TRANSMISSION_TEMP: 'streams.fobd.samples.fobd_transmission_fluid_temperature_7E8',
        TPMS_FL: 'streams.bcm.samples.fobd_bcm_tire_pressure_front_left_72E',
        TPMS_FR: 'streams.bcm.samples.fobd_bcm_tire_pressure_front_right_72E',
        TPMS_RL: 'streams.bcm.samples.fobd_bcm_tire_pressure_rear_left_72E',
        TPMS_RR: 'streams.bcm.samples.fobd_bcm_tire_pressure_rear_right_72E'
    };
    Object.entries(fordBindings).forEach(function ([key, path]) {
        sensors[key].path = path;
        sensors[key].nativePath = NATIVE_IDS[key] || null;
        sensors[key].reason = 'Awaiting an actual response to an explicit Ford read; vehicle applicability is unverified';
    });
    sensors.GEAR.label = 'Reported gear / CAN 7E8';
    sensors.TRANSMISSION_TEMP.label = 'Transmission temperature / CAN 7E8';
    ['AFR', 'TARGET_AFR', 'GPS_SPEED', 'FUEL_PRESSURE', 'LEARN', 'CLOSED_LOOP'].forEach(function (key) {
        const labels = { AFR: 'Measured air / fuel ratio', TARGET_AFR: 'Target air / fuel ratio',
            GPS_SPEED: 'GPS speed', FUEL_PRESSURE: 'Fuel supply pressure',
            LEARN: 'EFI learn status', CLOSED_LOOP: 'EFI closed-loop status' };
        sensors[key] = { key: key, label: labels[key], decimals: 2, path: null,
            reason: 'No verified Holley or equivalent signal provider is configured' };
    });

    const common = ['COOLANT_TEMP', 'FUEL_LEVEL', 'CONTROL_MODULE_VOLTAGE', 'OIL_TEMP',
        'ENGINE_LOAD', 'THROTTLE_POS', 'INTAKE_PRESSURE', 'AMBIANT_AIR_TEMP'];
    const cluster = ['COOLANT_TEMP', 'OIL_PRESSURE', 'FUEL_LEVEL', 'CONTROL_MODULE_VOLTAGE',
        'GEAR', 'TRANSMISSION_TEMP', 'BOOST', 'OIL_LIFE', 'ODOMETER', 'COMPASS',
        'TPMS_FL', 'TPMS_FR', 'TPMS_RL', 'TPMS_RR', 'AMBIANT_AIR_TEMP', 'DRIVE_MODE'];
    const holley = ['THROTTLE_POS', 'INTAKE_PRESSURE', 'AFR', 'TARGET_AFR',
        'CONTROL_MODULE_VOLTAGE', 'COOLANT_TEMP', 'FUEL_PRESSURE', 'OIL_PRESSURE',
        'GPS_SPEED', 'LEARN', 'CLOSED_LOOP', 'TIMING_ADVANCE'];
    const presets = [
        { id: 'all-streams', label: 'All datastreams', group: 'Darbot / Sensors', layout: 'tiles',
            source: 'obd2', tiles: [], allStreams: true,
            description: 'A schema flipcard for every reported sample path, across all providers. Newly reported channels appear automatically. Unsupported and unavailable readings stay labeled; no extra vehicle queries are sent.' },
        { id: 'transmission-context', label: 'Transmission context', group: 'Darbot / Sensors', layout: 'tiles',
            source: 'obd2', tiles: ['GEAR', 'TRANSMISSION_TEMP', 'THROTTLE_POS', 'ENGINE_LOAD', 'COOLANT_TEMP', 'CONTROL_MODULE_VOLTAGE'],
            note: 'Context only: gear, transmission temperature and slip require verified transmission signals. Shift quality is not assessed.',
            description: 'Observed engine speed, road speed, throttle and load alongside clearly labeled transmission-signal gaps. No inferred gear, shift timing or transmission-health score.' },
        { id: 'fobd', label: 'FOBD live tiles', group: 'Darbot / Ford', layout: 'cluster',
            source: 'fobd', tiles: common.concat(['GEAR', 'TRANSMISSION_TEMP', 'OIL_PRESSURE', 'BOOST']),
            description: 'Ford workspace over the shared OBD-II powertrain source. Enhanced Ford signals require their own verified provider.' },
        { id: 'explorer-st-2020', label: '2020 Explorer ST', group: 'Darbot / Ford', layout: 'cluster',
            source: 'fobd', tiles: cluster.concat(['ENGINE_LOAD', 'INTAKE_TEMP']),
            description: 'Darbot Explorer ST layout preset. Selecting this view does not identify the connected vehicle or enable enhanced Ford decoding.' },
        { id: 'raptor-2017', label: '2017 Raptor', group: 'Darbot / Ford', layout: 'cluster',
            source: 'fobd', tiles: cluster.concat(['TRANSFER_CASE', 'DIFFERENTIAL', 'STEERING_ANGLE', 'PITCH', 'ROLL']),
            description: 'Darbot Raptor layout preset with drivetrain and off-road slots. Unbound signals remain unavailable, never inferred.' }
    ];
    [
        ['553-108', '3.5', 'compact'], ['553-200', '5', 'tiles'],
        ['553-200X', '5', 'tiles'], ['553-106', '7', 'cluster'],
        ['553-112', '6.86', 'strip'], ['553-112X', '6.86', 'strip'],
        ['553-111', '12.3', 'cluster'], ['553-111X', '12.3', 'cluster']
    ].forEach(function ([sku, size, layout]) {
        presets.push({ id: 'holley-' + sku.toLowerCase(),
            label: 'Holley ' + size + '-inch reference (' + sku + ')', group: 'Holley-inspired views',
            layout: layout, source: 'obd2', referenceSku: sku, tiles: holley,
            description: 'Original Darbot viewport inspired by the ' + size + '-inch display. Current readings use the labeled OBD-II source, not a Holley connection. 558-498 BLE telemetry is not yet implemented.' });
    });

    // Original layouts with factory mode names, not factory artwork or CAN decoding.
    // This is the executable presentation catalog shared by the native and web hosts.
    const references = {
        explorer: {
            source: 'Ford 2020 Explorer Owner Manual, ST p20; Drive Control pp269-270',
            url: 'https://www.fordservicecontent.com/Ford_Content/Catalog/owner_information/2020-Ford-Explorer-Owners-Manual-version-1_om_EN-US_03_2019.pdf'
        },
        raptor: {
            source: 'Ford 2017 Raptor Off-Road Overview, second printing',
            url: 'https://www.fordservicecontent.com/Ford_Content/Catalog/owner_information/2017-F150-Raptor-Card-Version-2_rq_EN-US_12_2016.pdf',
            supplement: 'https://www.fordservicecontent.com/Ford_Content/Catalog/owner_information/2017-Ford-F-150-Raptor-Supplement-version-1_su_EN-US-EN-US_10_2016.pdf',
            localBaseManual: 'manuals/sources/ford-f150-2017-en-us-first-printing.json',
            scopeNote: 'The local base F-150 manual excludes the Raptor supplement.'
        }
    };
    function widget(key, kind, slot) { return { key: key, kind: kind || 'numeric', slot: slot || 'support' }; }
    function supporting(keys) { return keys.map(function (key) { return widget(key); }); }
    function wheels() { return ['FL', 'FR', 'RL', 'RR'].map(function (corner) {
        return widget('TPMS_' + corner, 'numeric', 'wheel-' + corner.toLowerCase());
    }); }
    function mode(id, label, layout, description, widgets) {
        return { id: id, label: label, layout: layout, description: description, widgets: widgets,
            adaptation: 'manual_presentation_only', vehicleModeBinding: null };
    }
    const modes = {
        'explorer-st-2020': [
            mode('normal', 'Normal', 'st-normal', 'Road cockpit / speed-led, with a compact tachometer and essential fluid readings.', [
                widget('SPEED', 'radial', 'hero'), widget('RPM', 'radial', 'secondary'),
                ...supporting(['FUEL_LEVEL', 'COOLANT_TEMP', 'CONTROL_MODULE_VOLTAGE', 'AMBIANT_AIR_TEMP', 'GEAR', 'ODOMETER'])]),
            mode('eco', 'Eco', 'st-eco', 'Efficiency workspace / speed beside load, throttle and fuel trends. No invented efficiency score.', [
                widget('SPEED', 'numeric', 'hero'), widget('ENGINE_LOAD', 'bar', 'secondary'),
                widget('FUEL_LEVEL', 'bar'), widget('THROTTLE_POS', 'bar'),
                ...supporting(['RPM', 'MAF', 'COOLANT_TEMP', 'SHORT_FUEL_TRIM_1'])]),
            mode('sport', 'Sport', 'st-sport', 'ST performance / broad tachometer ribbon, digital speed and a powertrain-focused lower deck.', [
                widget('RPM', 'bar', 'hero'), widget('SPEED', 'numeric', 'secondary'),
                ...supporting(['GEAR', 'BOOST', 'OIL_TEMP', 'COOLANT_TEMP']),
                widget('THROTTLE_POS', 'bar'), widget('ENGINE_LOAD', 'bar')]),
            mode('tow-haul', 'Tow/Haul', 'st-tow', 'Thermal command center / coolant and transmission temperature lead, with load and towing-support readings.', [
                widget('COOLANT_TEMP', 'numeric', 'hero'), widget('TRANSMISSION_TEMP', 'numeric', 'secondary'),
                widget('ENGINE_LOAD', 'bar'), widget('RPM', 'bar'),
                ...supporting(['SPEED', 'OIL_TEMP', 'GEAR', 'CONTROL_MODULE_VOLTAGE', 'FUEL_LEVEL', 'INTAKE_TEMP'])]),
            mode('slippery', 'Slippery', 'st-slippery', 'Low-traction view / speed, steering and four-corner tire readings; traction states require actual telemetry.', [
                widget('SPEED', 'numeric', 'hero'), widget('STEERING_ANGLE', 'numeric', 'secondary'),
                ...wheels(), widget('ADVANCETRAC', 'numeric', 'terrain'),
                ...supporting(['GEAR', 'AMBIANT_AIR_TEMP', 'THROTTLE_POS'])]),
            mode('trail', 'Trail', 'st-trail', 'Trail navigator / pitch and roll frame steering, axle distribution and low-speed observations.', [
                widget('PITCH', 'numeric', 'hero'), widget('ROLL', 'numeric', 'secondary'),
                widget('STEERING_ANGLE', 'numeric', 'terrain'), widget('POWER_DISTRIBUTION', 'numeric', 'terrain'),
                ...supporting(['SPEED', 'GEAR', 'RPM', 'HILL_DESCENT', 'COOLANT_TEMP', 'FUEL_LEVEL'])]),
            mode('deep-snow-sand', 'Deep Snow/Sand', 'st-snow', 'Traction workspace / engine and throttle ribbons above wheel, drivetrain and temperature channels.', [
                widget('RPM', 'bar', 'hero'), widget('THROTTLE_POS', 'bar', 'secondary'),
                ...wheels(), widget('POWER_DISTRIBUTION', 'numeric', 'terrain'),
                ...supporting(['SPEED', 'GEAR', 'ENGINE_LOAD', 'COOLANT_TEMP'])])
        ],
        'raptor-2017': [
            mode('normal', 'Normal', 'raptor-normal', 'Raptor road cluster / paired engine and road instruments with an auxiliary truck-status rail.', [
                widget('RPM', 'radial', 'hero'), widget('SPEED', 'radial', 'secondary'),
                ...supporting(['COOLANT_TEMP', 'OIL_PRESSURE', 'FUEL_LEVEL', 'CONTROL_MODULE_VOLTAGE', 'GEAR', 'TRANSFER_CASE'])]),
            mode('sport', 'Sport', 'raptor-sport', 'Street performance / tachometer across the horizon, a speed dial and compact boost, gear and thermal tiles.', [
                widget('RPM', 'bar', 'hero'), widget('SPEED', 'radial', 'secondary'),
                ...supporting(['BOOST', 'GEAR', 'OIL_TEMP', 'COOLANT_TEMP']), widget('THROTTLE_POS', 'bar')]),
            mode('weather', 'Weather', 'raptor-weather', 'Weather cockpit / road speed between tire corners, with transfer-case and stability observations.', [
                widget('SPEED', 'numeric', 'hero'), widget('TRANSFER_CASE', 'numeric', 'secondary'),
                ...wheels(), widget('ADVANCETRAC', 'numeric', 'terrain'),
                ...supporting(['AMBIANT_AIR_TEMP', 'GEAR', 'STEERING_ANGLE'])]),
            mode('mud-sand', 'Mud/Sand', 'raptor-sand', 'Loose-surface cockpit / attitude towers, drivetrain center and wheel-pressure corners.', [
                widget('PITCH', 'numeric', 'hero'), widget('ROLL', 'numeric', 'secondary'),
                ...wheels(), widget('TRANSFER_CASE', 'numeric', 'terrain'), widget('DIFFERENTIAL', 'numeric', 'terrain'),
                ...supporting(['SPEED', 'RPM', 'STEERING_ANGLE', 'GEAR'])]),
            mode('baja', 'Baja', 'raptor-baja', 'Desert performance / dominant tachometer, speed block and engine, oil and transmission heat channels.', [
                widget('RPM', 'radial', 'hero'), widget('SPEED', 'numeric', 'secondary'),
                ...supporting(['COOLANT_TEMP', 'OIL_TEMP', 'TRANSMISSION_TEMP', 'BOOST', 'GEAR']),
                widget('ENGINE_LOAD', 'bar'), widget('PITCH', 'numeric', 'terrain'), widget('ROLL', 'numeric', 'terrain')]),
            mode('rock-crawl', 'Rock Crawl', 'raptor-rock', 'Precision terrain / enlarged pitch and roll, steering and low-speed drivetrain readings.', [
                widget('PITCH', 'numeric', 'hero'), widget('ROLL', 'numeric', 'secondary'),
                widget('STEERING_ANGLE', 'numeric', 'terrain'), widget('TRANSFER_CASE', 'numeric', 'terrain'),
                ...supporting(['SPEED', 'GEAR', 'DIFFERENTIAL', 'HILL_DESCENT', 'POWER_DISTRIBUTION', 'STEERING_EFFORT'])])
        ]
    };
    // Reverse index: nativePath -> sensor for native schema-2 lookup.
    const nativeIndex = {};
    Object.values(sensors).forEach(function (sensor) {
        if (sensor.nativePath) nativeIndex[sensor.nativePath] = sensor;
    });
    return { version: 2, sensors: sensors, nativeIndex: nativeIndex, presets: presets,
        modes: modes, references: references, staleAfterMs: 30000, historyLimit: 120 };
}));
