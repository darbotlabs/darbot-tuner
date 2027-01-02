(function () {
    'use strict';

    // Offline IDs describe the layout only. In Tuner the installed catalog owns every binding.
    const catalog = window.DarbotDashboardCatalog;
    const bindings = window.DarbotTelemetryBindings;
    function channel(key, name, short, min, max, units, decimals, offlineId) {
        const nativePath = catalog ? catalog.sensors?.[key]?.nativePath : offlineId;
        return [
            key,
            Object.freeze({
                name,
                short,
                min,
                max,
                unit: units[0],
                decimals,
                units: Object.freeze(units),
                nativePath: nativePath || null
            })
        ];
    }
    const channels = Object.freeze(
        Object.fromEntries([
            channel('RPM', 'Engine RPM', 'RPM', 0, 8000, ['rpm'], 0, 'obd2.engine_speed'),
            channel('SPEED', 'Vehicle speed', 'SPEED', 0, 160, ['mph', 'km/h'], 0, 'obd2.vehicle_speed'),
            channel(
                'COOLANT_TEMP',
                'Coolant temp',
                'COOLANT',
                100,
                260,
                ['°F', '°C'],
                0,
                'obd2.coolant_temperature'
            ),
            channel('FUEL_LEVEL', 'Fuel level', 'FUEL', 0, 100, ['%'], 0, 'obd2.fuel_level'),
            channel(
                'CONTROL_MODULE_VOLTAGE',
                'ECU voltage',
                'ECU',
                8,
                18,
                ['V'],
                1,
                'obd2.control_module_voltage'
            ),
            channel('OIL_TEMP', 'Oil temp', 'OIL TEMP', 100, 300, ['°F', '°C'], 0, 'obd2.oil_temperature'),
            channel('ENGINE_LOAD', 'Engine load', 'LOAD', 0, 100, ['%'], 0, 'obd2.engine_load'),
            channel('THROTTLE_POS', 'Throttle', 'THROTTLE', 0, 100, ['%'], 0, 'obd2.throttle_position'),
            channel(
                'INTAKE_TEMP',
                'Intake temp',
                'INTAKE',
                -40,
                200,
                ['°F', '°C'],
                0,
                'obd2.intake_air_temperature'
            ),
            channel(
                'INTAKE_PRESSURE',
                'Manifold absolute pressure',
                'MAP',
                0,
                300,
                ['kPa', 'psi'],
                1,
                'obd2.intake_manifold_pressure'
            ),
            channel(
                'TRANSMISSION_TEMP',
                'Transmission temp',
                'TRANS',
                100,
                300,
                ['°F', '°C'],
                0,
                'fobd.transmission.fluid_temperature/7E8'
            ),
            channel(
                'GEAR',
                'Reported gear',
                'GEAR',
                0,
                10,
                ['gear'],
                0,
                'fobd.transmission.current_gear/7E8'
            ),
            channel('BOOST', 'Boost pressure', 'BOOST', -15, 30, ['psi', 'kPa'], 1, null),
            channel('OIL_PRESSURE', 'Oil pressure', 'OIL', 0, 100, ['psi', 'kPa'], 0, null),
            channel('FUEL_PRESSURE', 'Fuel pressure', 'FUEL', 0, 100, ['psi', 'kPa'], 0, null),
            channel('AFR', 'Air / fuel ratio', 'AFR', 8, 20, ['AFR'], 2, null),
            channel('BATTERY', 'Battery', 'BATTERY', 8, 20, ['V'], 1, null),
            channel('ODOMETER', 'Odometer', 'ODO', 0, 999999, ['mi', 'km'], 1, null),
            channel('GPS_SPEED', 'GPS speed', 'GPS', 0, 160, ['mph', 'km/h'], 0, null),
            channel('MAF', 'Mass air flow', 'MAF', 0, 500, ['g/s'], 2, 'obd2.mass_air_flow'),
            channel(
                'AMBIANT_AIR_TEMP',
                'Ambient temperature',
                'AIR',
                -40,
                150,
                ['°F', '°C'],
                0,
                'obd2.ambient_air_temperature'
            ),
            channel('TIMING_ADVANCE', 'Ignition advance', 'SPARK', -64, 64, ['°'], 1, 'obd2.timing_advance'),
            channel(
                'SHORT_FUEL_TRIM_1',
                'Short fuel trim 1',
                'STFT 1',
                -100,
                100,
                ['%'],
                1,
                'obd2.short_term_fuel_trim_bank_1'
            ),
            channel(
                'COMMANDED_EQUIV_RATIO',
                'Commanded equivalence ratio',
                'EQR',
                0,
                2,
                ['ratio'],
                3,
                'obd2.commanded_equivalence_ratio'
            ),
            channel(
                'FUEL_RAIL_PRESSURE_DIRECT',
                'Direct fuel rail pressure',
                'RAIL',
                0,
                50000,
                ['kPa', 'psi'],
                1,
                'obd2.fuel_rail_pressure'
            ),
            channel('RUN_TIME', 'Engine run time', 'TIME', 0, 65535, ['s'], 0, 'obd2.engine_runtime'),
            channel(
                'BAROMETRIC_PRESSURE',
                'Barometric pressure',
                'BARO',
                0,
                150,
                ['kPa', 'psi'],
                1,
                'obd2.barometric_pressure'
            ),
            ...['FL', 'FR', 'RL', 'RR'].map((k) =>
                channel(
                    'TPMS_' + k,
                    'Tire pressure ' + k,
                    'TIRE ' + k,
                    0,
                    80,
                    ['psi', 'kPa'],
                    1,
                    'fobd.bcm.tire_pressure_' +
                        { FL: 'front_left', FR: 'front_right', RL: 'rear_left', RR: 'rear_right' }[k] +
                        '/72E'
                )
            ),
            channel('STEERING_ANGLE', 'Steering angle', 'STEER', -540, 540, ['°'], 1, null),
            channel('YAW_RATE', 'Yaw rate', 'YAW', -120, 120, ['°/s', 'rad/s'], 2, null),
            channel('ACCELERATION', 'Acceleration', 'ACCEL', -12, 12, ['m/s²'], 2, null),
            channel('PEDAL', 'Accelerator pedal', 'PEDAL', 0, 100, ['%'], 1, null),
            channel('BRAKE_PRESSED', 'Brake pressed', 'BRAKE', 0, 1, ['bool'], 0, null),
            channel('CRUISE_SPEED', 'Cruise set speed', 'SET', 0, 160, ['mph', 'km/h'], 0, null)
        ])
    );

    // A gauge owns its scale. Never relabel a raw value, clamp it or write it to the cache.
    function convert(value, from, to) {
        if (!Number.isFinite(value)) return null;
        if (from === to) return value;
        let result;
        switch (from + '/' + to) {
            case 'm/s/mph':
                result = (value * 3.6) / 1.609344;
                break;
            case 'm/s/km/h':
                result = value * 3.6;
                break;
            case 'km/mi':
            case 'km/h/mph':
                result = value / 1.609344;
                break;
            case 'rad/s/°/s':
                result = (value * 180) / Math.PI;
                break;
            case '°/s/rad/s':
                result = (value * Math.PI) / 180;
                break;
            case 'mi/km':
            case 'mph/km/h':
                result = value * 1.609344;
                break;
            case '°C/°F':
                result = (value * 9) / 5 + 32;
                break;
            case '°F/°C':
                result = ((value - 32) * 5) / 9;
                break;
            case 'kPa/psi':
                result = value / 6.894757293168;
                break;
            case 'psi/kPa':
                result = value * 6.894757293168;
                break;
            default:
                return null;
        }
        return Number.isFinite(result) ? result : null;
    }

    function empty(state, reason) {
        return { value: null, state, reason };
    }

    function read(key, unit, snapshot, mode) {
        const channel = Object.hasOwn(channels, key) ? channels[key] : null;
        const id = channel?.nativePath;
        if (!id) return empty('unsupported', 'No verified binding for this channel');
        if (!snapshot) return empty('disconnected', 'No snapshot supplied');
        if (!catalog || !bindings || !['live', 'recorded'].includes(mode)) {
            return empty('unavailable', 'Native presentation context unavailable');
        }
        const observation = snapshot.observations?.[id];
        if (observation && observation.signal_id !== id) {
            return empty('unavailable', 'Observation identity does not match the channel');
        }
        const connection = snapshot.connection;
        if (mode === 'live') {
            if (observation?.quality === 'recorded') return empty('unavailable', 'Recording outside replay');
            if (connection?.state === 'disconnected' || connection?.state === 'disconnecting') {
                return empty('disconnected', 'Vehicle disconnected');
            }
            if (connection?.state === 'error') return empty('error', connection.error || 'Connection failed');
            if (observation?.source_id && connection?.adapter_id !== observation.source_id) {
                return empty('unavailable', 'Observation belongs to a different adapter');
            }
        }
        const sample = bindings.observationPresentation(observation, snapshot, mode, Date.now());
        if (sample.value === null) return empty(sample.state, sample.reason);
        if (id.startsWith('fobd.') && observation.module_id !== id.split('/')[1]) {
            return empty('unavailable', 'Ford responder does not match the channel');
        }
        const sourceUnit =
            typeof sample.unit === 'string'
                ? { second: 's', seconds: 's' }[sample.unit] || bindings.displayUnit(sample.unit)
                : null;
        const value =
            channel.units.includes(unit) && channel.units.includes(sourceUnit)
                ? convert(sample.value, sourceUnit, unit)
                : null;
        if (value === null) return empty('unavailable', 'Incompatible or missing units');
        return { value, state: sample.state, reason: sample.reason };
    }

    window.DarbotDashSources = Object.freeze({ channels, convert, read });
})();
