// Data-only import of a literal gauge subset. No INI evaluation or controller protocol.
(function () {
    'use strict';
    const { channels } = window.DarbotDashSources;
    const { make, template, validated, W, H } = window.DarbotDashLayout;
    const sources = new Map();
    function allow(key, ids) {
        if (Object.hasOwn(channels, key)) for (const id of [key, ...ids]) sources.set(id.toLowerCase(), key);
    }
    allow('RPM', ['engineRPM', 'engineSpeed']);
    allow('SPEED', ['vss', 'vss1', 'vehicleSpeed']);
    allow('GPS_SPEED', ['gpsSpeed']);
    allow('COOLANT_TEMP', ['clt', 'ect', 'coolant', 'coolantTemp']);
    allow('INTAKE_TEMP', ['mat', 'iat', 'intakeTemp']);
    allow('INTAKE_PRESSURE', ['map', 'manifoldAbsolutePressure']);
    allow('BAROMETRIC_PRESSURE', ['barometer', 'baro']);
    allow('BOOST', ['boostPressure']);
    allow('OIL_TEMP', ['oilTemp']);
    allow('OIL_PRESSURE', ['oilPressure', 'oilPress']);
    allow('FUEL_PRESSURE', ['fuelPressure', 'fuelPress']);
    allow('FUEL_LEVEL', ['fuelLevel']);
    allow('THROTTLE_POS', ['tps', 'throttlePosition']);
    allow('ENGINE_LOAD', ['engineLoad']);
    allow('TRANSMISSION_TEMP', ['transTemp', 'transmissionTemp']);
    allow('GEAR', ['currentGear']);
    allow('BATTERY', ['batt', 'batteryVoltage', 'batteryV', 'vBatt']);
    allow('CONTROL_MODULE_VOLTAGE', ['ecuVoltage']);
    allow('TIMING_ADVANCE', ['advance', 'advdeg', 'sparkAdvance']);
    allow('AFR', ['airFuelRatio']);
    allow('MAF', ['massAirFlow']);
    allow('RUN_TIME', ['engineRuntime']);
    allow('ODOMETER', ['odo']);
    const units = new Map();
    for (const [unit, spellings] of Object.entries({
        rpm: ['rev/min', 'r/min'],
        '°C': ['c', 'degc', 'deg c'],
        '°F': ['f', 'degf', 'deg f'],
        '°': ['deg', 'degrees'],
        'km/h': ['kph', 'kmh'],
        mph: ['mi/h'],
        '%': ['pct', 'percent'],
        V: ['volt', 'volts'],
        'g/s': [],
        psi: [],
        kPa: [],
        gear: [],
        AFR: ['a/f'],
        mi: ['miles'],
        km: [],
        s: ['sec', 'seconds']
    }))
        for (const name of [unit, ...spellings]) units.set(name.toLowerCase(), unit);

    // name = source, "label", "unit", minimum, maximum [, up to eight numeric literals]
    // Optional numeric fields are validated and discarded. Their meanings vary by controller.
    const definition =
        /^([A-Za-z][A-Za-z0-9_]{0,63})\s*=\s*([A-Za-z][A-Za-z0-9_]{0,63})\s*,\s*"([^"]{1,32})"\s*,\s*"([^"]{1,24})"\s*,([^;]*)(?:;.*)?$/;
    const number = /^[+-]?(?:\d{1,10}(?:\.\d{0,10})?|\.\d{1,10})$/;
    function literal(line) {
        const fields = definition.exec(line);
        if (!fields) return null;
        const [, id, source, title, unitName, tail] = fields;
        const key = sources.get(source.toLowerCase());
        const unit = units.get(unitName.trim().toLowerCase());
        if (!key || !unit || !channels[key].units.includes(unit)) return null;
        const label = title.trim();
        if (!label || !/^[\p{L}\p{M}\p{N} .,:;()/%°+_-]+$/u.test(label)) return null;
        const values = tail.split(',').map((s) => s.trim());
        if (
            values.length < 2 ||
            values.length > 10 ||
            !values.every((s) => number.test(s) && Math.abs(Number(s)) <= 1000000)
        )
            return null;
        const [min, max] = values.map(Number);
        return min < max ? { id: id.toLowerCase(), key, label, unit, min, max } : null;
    }

    function parse(text) {
        if (typeof text !== 'string' || text.length > 1048576 || text.includes('\0'))
            throw new Error('Choose a text INI up to 1 MiB.');
        const lines = text.replace(/^\uFEFF/, '').split(/\r\n?|\n/);
        if (lines.length > 16384) throw new Error('INI exceeds 16,384 lines.');
        const records = new Map();
        let active = false,
            depth = 0,
            skipped = 0;
        for (const raw of lines) {
            const line = raw.trim();
            if (!line || line.startsWith(';')) continue;
            // Never follow includes or select between conditional alternatives.
            if (line.startsWith('#')) {
                if (/^#\s*(?:if|ifdef|ifndef)\b/i.test(line)) depth++;
                else if (/^#\s*endif\b/i.test(line) && depth) depth--;
                continue;
            }
            if (depth) {
                if (active && line.includes('=')) skipped++;
                continue;
            }
            if (line.startsWith('[')) {
                active = /^\[GaugeConfigurations\]\s*(?:;.*)?$/i.test(line);
                continue;
            }
            if (!active) continue;
            const item = line.length <= 2048 ? literal(line) : null;
            if (!item) {
                skipped++;
                continue;
            }
            // Ambiguous duplicate names must not silently replace an earlier scale.
            if (records.has(item.id)) {
                skipped += records.get(item.id) ? 2 : 1;
                records.set(item.id, null);
            } else records.set(item.id, item);
        }
        const accepted = [...records.values()].filter(Boolean);
        skipped += Math.max(0, accepted.length - 48);
        const batch = accepted.slice(0, 48);
        if (!batch.length) return { gauges: [], skipped };
        const cols = Math.min(batch.length, Math.ceil(Math.sqrt((batch.length * W) / H)));
        const rows = Math.ceil(batch.length / cols),
            w = W / cols,
            h = H / rows;
        const diameter = Math.floor(Math.min(w, h) - 14);
        const layout = template('Blank canvas');
        layout.items = batch.map(({ key, label, unit, min, max }, i) => {
            const row = Math.floor(i / cols),
                rowCount = Math.min(cols, batch.length - row * cols);
            const x = (W - w * rowCount) / 2 + w * ((i % cols) + 0.5),
                y = h * (row + 0.5);
            const gauge = make('ini' + (i + 1), key, x, y, diameter);
            // At the upper scale endpoint the dial painter renders no warning band.
            return { ...gauge, label, unit, min, max, warn: max };
        });
        return { gauges: validated(layout).items, skipped };
    }
    window.DarbotGaugeIni = Object.freeze({ parse });
})();
