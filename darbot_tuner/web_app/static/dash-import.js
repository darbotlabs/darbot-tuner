// Recorded telemetry only. No adapter, endpoint, ECU command or script evaluation.
(function () {
    'use strict';
    const { channels, convert } = window.DarbotDashSources;
    const providers = [
        'Other / generic',
        'Darbot Tuner',
        'Holley',
        'FiTech',
        'Edelbrock',
        'MegaSquirt',
        'Haltech',
        'MoTeC',
        'OBD-I',
        'OBD-II',
        'FORScan',
        'openpilot'
    ];
    const limits = {
        bytes: 16 * 1024 * 1024,
        rows: 150000,
        fields: 256,
        cells: 1500000,
        cellSize: 8192,
        previewLines: 64
    };
    const nativeHeader =
        'recording_id,snapshot_generated_at,signal_id,source_id,module_id,observed_at,value,unit,quality,reason,raw_hex,state_json,provenance_json'.split(
            ','
        );
    const nativeIds = new Map(
        Object.entries(channels)
            .filter(([, d]) => d.nativePath)
            .map(([k, d]) => [d.nativePath, k])
    );
    const timeUnits = ['s', 'ms', 'µs', 'ns', 'ISO 8601', 'hh:mm:ss'];
    const norm = (s) => s.trim().toLowerCase().replace(/[ _-]/g, '');
    const aliases = {
        TIME: [
            'time',
            'timestamp',
            'elapsed',
            'elapsed time',
            'time stamp',
            'log time',
            'logmonotime',
            'sample time',
            't',
            'time of day',
            'session time',
            'running time'
        ],
        RPM: ['rpm', 'engine rpm', 'engine speed', 'engine rotational speed', 'rev/min'],
        SPEED: ['speed', 'vehicle speed', 'vss', 'road speed', 'veh speed', 'vego'],
        GPS_SPEED: ['gps speed', 'gps ground speed'],
        COOLANT_TEMP: [
            'coolant temp',
            'coolant temperature',
            'engine coolant temperature',
            'engine coolant temp',
            'ect',
            'clt',
            'coolant',
            'water temp',
            'water temperature'
        ],
        FUEL_LEVEL: ['fuel level', 'fuel tank level', 'fuel level input'],
        CONTROL_MODULE_VOLTAGE: ['control module voltage', 'ecu voltage', 'module voltage', 'vPWR'],
        BATTERY: [
            'battery',
            'battery voltage',
            'batt v',
            'batt volts',
            'battery volts',
            'batteryv',
            'vbat',
            'batt'
        ],
        OIL_TEMP: ['oil temp', 'oil temperature', 'engine oil temperature', 'engine oil temp', 'eot'],
        ENGINE_LOAD: ['engine load', 'load pct', 'calculated engine load', 'calculated load'],
        THROTTLE_POS: [
            'throttle',
            'throttle position',
            'throttle pos',
            'tps',
            'throttle opening',
            'absolute throttle position'
        ],
        INTAKE_TEMP: [
            'intake air temperature',
            'intake air temp',
            'intake temp',
            'iat',
            'mat',
            'manifold air temperature'
        ],
        INTAKE_PRESSURE: [
            'map',
            'manifold absolute pressure',
            'intake manifold absolute pressure',
            'manifold abs pressure'
        ],
        TRANSMISSION_TEMP: [
            'transmission temp',
            'transmission temperature',
            'transmission fluid temperature',
            'tft',
            'trans temp'
        ],
        GEAR: ['gear', 'current gear', 'reported gear'],
        BOOST: ['boost', 'boost pressure'],
        OIL_PRESSURE: ['oil pressure', 'engine oil pressure', 'oil press'],
        FUEL_PRESSURE: ['fuel pressure', 'fuel press'],
        AFR: ['afr', 'air fuel ratio', 'air/fuel ratio', 'air-fuel ratio'],
        ODOMETER: ['odometer', 'odo'],
        MAF: ['maf', 'mass air flow'],
        AMBIANT_AIR_TEMP: ['ambient temperature', 'ambient air temperature', 'ambient temp', 'aat'],
        TIMING_ADVANCE: ['timing advance', 'ignition advance', 'spark advance'],
        SHORT_FUEL_TRIM_1: ['short term fuel trim bank 1', 'stft1'],
        COMMANDED_EQUIV_RATIO: ['commanded equivalence ratio'],
        FUEL_RAIL_PRESSURE_DIRECT: ['direct fuel rail pressure'],
        RUN_TIME: ['engine runtime', 'engine run time'],
        BAROMETRIC_PRESSURE: ['barometric pressure', 'baro'],
        STEERING_ANGLE: ['steering angle', 'steeringAngleDeg'],
        YAW_RATE: ['yaw rate', 'yawRate'],
        ACCELERATION: ['acceleration', 'aEgo'],
        PEDAL: ['accelerator pedal'],
        BRAKE_PRESSED: ['brake pressed', 'brakePressed'],
        CRUISE_SPEED: ['cruise speed', 'cruise set speed']
    };
    const names = new Map();
    for (const [key, list] of Object.entries(aliases))
        if (key === 'TIME' || Object.hasOwn(channels, key)) {
            for (const name of [key, ...list]) names.set(norm(name), key);
        }
    for (const k of Object.keys(channels)) names.set(norm(k), k);
    for (const [id, key] of nativeIds) names.set(norm(id), key);
    const units = {
        s: ['sec', 'secs', 'second', 'seconds'],
        ms: ['msec', 'millisecond', 'milliseconds'],
        µs: ['us', 'μs', 'microseconds'],
        ns: ['nanoseconds'],
        rpm: ['revolutions_per_minute', 'r/min', 'rev/min', '1/min', 'rpm'],
        mph: ['mile_per_hour', 'mi/h'],
        'km/h': ['kph', 'kmh', 'kilometer_per_hour'],
        'm/s': ['mps', 'meter_per_second'],
        '°C': ['c', 'degc', 'celsius', 'degree_Celsius'],
        '°F': ['f', 'degf', 'fahrenheit', 'degree_Fahrenheit'],
        '%': ['pct', 'percent'],
        kPa: ['kilopascal'],
        psi: ['lb/in²', 'lbf/in²'],
        bar: [],
        MPa: [],
        Pa: [],
        V: ['volt', 'volts'],
        mV: [],
        gear: [],
        AFR: ['a/f'],
        ratio: [],
        'g/s': ['gram_per_second'],
        '°': ['degree', 'deg'],
        '°/s': ['deg/s'],
        'rad/s': [],
        'm/s²': ['m/s2', 'm/s^2'],
        bool: ['boolean'],
        mi: ['mile', 'miles'],
        km: ['kilometer', 'kilometers']
    };
    const unitMap = new Map();
    for (const [key, variants] of Object.entries(units))
        for (const v of [key, ...variants]) unitMap.set(norm(v), key);
    function asUnit(s) {
        const name = String(s || '')
            .trim()
            .replace(/^\[(.*)\]$|^\((.*)\)$/, '$1$2');
        return unitMap.get(norm(name)) || '';
    }
    function accepts(key) {
        if (key === 'TIME') return timeUnits;
        if (!Object.hasOwn(channels, key)) return [];
        const values = channels[key].units;
        return values.concat(
            values.includes('kPa')
                ? ['bar', 'Pa', 'MPa']
                : values.includes('mph')
                  ? ['m/s']
                  : values.includes('V')
                    ? ['mV']
                    : []
        );
    }
    function transform(value, source, to) {
        const metric = {
            bar: ['kPa', 100],
            MPa: ['kPa', 1000],
            Pa: ['kPa', 0.001],
            'm/s': ['km/h', 3.6],
            mV: ['V', 0.001]
        };
        if (Object.hasOwn(metric, source)) {
            const [unit, factor] = metric[source];
            return convert(value * factor, unit, to);
        }
        return convert(value, source, to);
    }
    function describe(label, extra = '') {
        const plain = label.trim();
        const enclosed = plain.match(/^(.*?)\s*(?:\(([^()]*)\)|\[([^[\]]*)\])$/);
        const suffix = plain.match(/^(.*?)[ \t,_:/]+([^ ,_\t]+)$/);
        let key = names.get(norm(plain)) || '',
            unit = '';
        if (enclosed || (!key && suffix)) {
            const [, text, round, square] = enclosed || suffix;
            unit = asUnit(round || square);
            key = names.get(norm(text)) || '';
        } else if (['rpm', 'gear', 'afr'].includes(norm(plain))) unit = asUnit(plain);
        else if (key === 'RPM' && norm(plain).endsWith('rpm')) unit = 'rpm';
        const explicit = asUnit(extra);
        if (unit && explicit && unit !== explicit) return { key, unit: '', conflict: true };
        if (extra && !explicit) return { key, unit: '' };
        return { key, unit: explicit || unit };
    }
    function fail(reason) {
        throw new Error(reason);
    }
    function check(condition, reason) {
        if (!condition) fail(reason);
    }
    function numeric(text, comma = false) {
        if (typeof text !== 'string') return null;
        const plain = comma ? text.trim().replace(',', '.') : text.trim();
        if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(plain)) return null;
        const n = Number(plain);
        return Number.isFinite(n) ? n : null;
    }
    function instant(text) {
        const m = text.match(
            /^(\d{4})-(\d\d)-(\d\d)T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/i
        );
        if (
            !m ||
            +m[2] < 1 ||
            +m[2] > 12 ||
            +m[3] < 1 ||
            +m[3] > new Date(Date.UTC(+m[1], +m[2], 0)).getUTCDate()
        )
            return null;
        const epoch = Date.parse(text);
        return Number.isFinite(epoch) ? epoch : null;
    }
    function loggedNumber(text, unit, comma) {
        if (unit === 'bool') {
            if (/^(true|1)$/i.test(text)) return 1;
            if (/^(false|0)$/i.test(text)) return 0;
            return null;
        }
        return numeric(text, comma);
    }
    function clock(text) {
        const m = text.match(/^(\d{1,4}):([0-5]\d):([0-5]\d(?:\.\d+)?)$/);
        return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : null;
    }
    function elapsed(cells, unit, comma) {
        check(timeUnits.includes(unit), 'Choose the recorded clock unit.');
        const scale = { s: 1, ms: 1000, µs: 1000000, ns: 1000000000, 'ISO 8601': 1000, 'hh:mm:ss': 1 }[unit];
        const integerTicks =
            ['ms', 'µs', 'ns'].includes(unit) && cells.every((x) => /^[+-]?\d{1,24}$/.test(x));
        let origin, previous;
        return cells.map((cell, i) => {
            const value = integerTicks
                ? BigInt(cell)
                : unit === 'ISO 8601'
                  ? instant(cell)
                  : unit === 'hh:mm:ss'
                    ? clock(cell)
                    : numeric(cell, comma);
            check(value !== null, `Check the time value and unit for data row ${i + 1}.`);
            if (!i) origin = value;
            const seconds = Number(value - origin) / scale;
            check(
                Number.isFinite(seconds) && (!i || seconds > previous),
                `Times must increase strictly. Check data row ${i + 1}.`
            );
            previous = seconds;
            return seconds;
        });
    }

    // Parse delimited text once, preserving quoted separators, escaped quotes and multiline fields.
    function readRows(text, sep, limit) {
        const rows = [];
        let row = [],
            cell = '',
            quoted = false,
            closed = false,
            count = 0,
            line = 1,
            start = 1;
        function field() {
            check(cell.length <= limits.cellSize, 'A log field exceeds 8,192 characters.');
            check(
                ++count <= limits.cells && row.length < limits.fields,
                'Log exceeds the column or cell limit.'
            );
            row.push(cell.trim());
            cell = '';
            closed = false;
        }
        function record() {
            field();
            check(rows.length < limits.rows, 'Log exceeds 150,000 rows.');
            rows.push({ line: start, cells: row });
            row = [];
            start = line + 1;
        }
        for (let i = 0; i < text.length; i++) {
            const ch = text[i];
            if (ch === '\n') line++;
            if (cell.length > limits.cellSize) fail('A log field exceeds 8,192 characters.');
            if (quoted) {
                if (ch === '"') {
                    if (text[i + 1] === '"') {
                        cell += '"';
                        i++;
                    } else {
                        quoted = false;
                        closed = true;
                    }
                } else cell += ch;
            } else if (ch === sep) field();
            else if (ch === '\n') {
                record();
                start = line;
                if (rows.length >= limit) return rows;
            } else if (ch === '"' && !cell.trim() && !closed) {
                cell = '';
                quoted = true;
            } else if (closed) {
                check(ch.trim() === '', `Unexpected text after a closing quote at line ${line}.`);
            } else cell += ch;
        }
        check(!quoted, 'Unterminated quoted field.');
        if (row.length || cell || closed) record();
        return rows;
    }
    function detect(text, delimiter, header) {
        let best = null;
        for (const sep of delimiter ? [delimiter] : [',', '\t', ';']) {
            let records;
            try {
                records = readRows(text, sep, limits.previewLines + 1);
            } catch (err) {
                if (delimiter) throw err;
                continue;
            }
            for (let i = 0; i < records.length && i < limits.previewLines; i++) {
                const { line, cells } = records[i];
                if ((header && line !== header) || cells.length < 2 || !cells.some(Boolean)) continue;
                const next = records[i + 1]?.cells;
                if (cells.some((s) => s.length > 256)) continue;
                const ids = cells.map((s) => describe(s).key);
                const known = ids.filter(Boolean).length;
                const score =
                    (ids.includes('TIME') ? 16 : 0) +
                    known * 4 +
                    (next?.length === cells.length ? 8 : 0) +
                    Math.min(4, cells.length / 10) -
                    cells.filter((s) => numeric(s) !== null).length +
                    (cells.every((s, j) => s === nativeHeader[j]) && cells.length === nativeHeader.length
                        ? 5000
                        : 0) -
                    i / 1000;
                if (!best || score > best.score) best = { sep, score, line };
            }
        }
        check(best, 'Cannot find a header in the first 64 rows. Check the delimiter and header line.');
        return best;
    }
    // Pivot the native tall CSV by exact signal, source and responder. Never coalesce modules.
    function nativeTable(records, meta) {
        const fields = new Map(),
            frames = [],
            trackTimes = [];
        let previous, session;
        for (const { cells: r, line } of records) {
            const [id, stamp, signal, source, module, observed, raw, unit, quality, reason] = r;
            const t = instant(stamp);
            check(
                id && t !== null && (!session || session === id),
                `Invalid or mixed recording at line ${line}.`
            );
            session = id;
            if (previous !== t) {
                check(previous === undefined || previous < t, `Unordered native snapshots at line ${line}.`);
                previous = t;
                frames.push(new Map());
                trackTimes.push(stamp);
            }
            const key = nativeIds.get(signal);
            if (!key) continue;
            const unique = JSON.stringify([signal, source, module]);
            if (!fields.has(unique)) {
                check(fields.size < limits.fields - 1, 'Too many distinct responder channels.');
                const name = `${channels[key].name} · ${module || 'no module'} · ${source || 'no source'}`;
                fields.set(unique, { key, name, index: fields.size + 1, unit: '', native: true });
            }
            const f = fields.get(unique),
                frame = frames.at(-1);
            check(!frame.has(f.index), `Duplicate responder observation at line ${line}.`);
            let state = 'recorded',
                why = reason,
                reading = null;
            const u = asUnit(unit),
                o = instant(observed);
            if (signal.startsWith('fobd.') && module !== signal.split('/')[1]) {
                state = 'error';
                why = 'Responder identity mismatch';
            } else if (!['recorded', 'live'].includes(quality)) {
                state = quality === 'stale' ? 'stale' : quality === 'error' ? 'error' : 'unavailable';
                why = reason || quality || 'Unknown recording quality';
            } else if (o === null || o > t + 5000) {
                state = 'error';
                why = 'Missing or invalid observation timestamp';
            } else if (t - o > 30000) {
                state = 'stale';
                why = 'Reading older than 30 seconds at capture';
            } else if (!channels[key].units.includes(u) || numeric(raw) === null) {
                state = 'error';
                why = 'Invalid recorded value or unit';
            } else {
                check(
                    !f.unit || f.unit === u,
                    `Source units change within ${f.name}. Split the log before loading.`
                );
                f.unit = u;
                reading = numeric(raw);
            }
            frame.set(f.index, {
                value: reading,
                state,
                reason: why,
                quality,
                observedAt: observed,
                snapshotAt: stamp,
                sourceId: source,
                moduleId: module,
                signalId: signal,
                recordingId: id
            });
        }
        check(fields.size > 0, 'No compatible Darbot channel IDs in this recording.');
        check(
            [...fields.values()].some((f) => f.unit),
            'No usable native readings. Check responder identity, timestamps, quality and source units.'
        );
        const cols = [
            { key: 'TIME', name: 'Snapshot time', unit: 'ISO 8601', index: 0, native: true },
            ...fields.values()
        ];
        return {
            ...meta,
            native: true,
            cols,
            count: frames.length,
            at(i, j) {
                return j === 0 ? trackTimes[i] : frames[i].get(j)?.value?.toString() || '';
            },
            sample(i, j) {
                return frames[i]?.get(j);
            }
        };
    }
    function parse(text, { sep = '', header = 0, unitRow = 'auto', comma = false } = {}) {
        check(
            typeof text === 'string' &&
                text.length <= limits.bytes &&
                text.length > 0 &&
                !text.includes('\0'),
            'Choose a nonempty text log up to 16 MiB.'
        );
        check(
            ['', ',', '\t', ';'].includes(sep) && Number.isInteger(header) && header >= 0,
            'Invalid delimiter or header line.'
        );
        text = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
        const picked = detect(text, sep, header);
        const records = readRows(text, picked.sep, Infinity);
        const headerIndex = records.findIndex((row) => row.line === picked.line);
        const names = records[headerIndex].cells;
        check(
            names.every((s) => s.length <= 256),
            'Column names must be at most 256 characters.'
        );
        const rows = records.slice(headerIndex + 1).filter(({ cells }) => cells.length !== 1 || cells[0]);
        check(rows.length, 'No samples follow the header.');
        for (const row of rows)
            check(
                row.cells.length === names.length,
                `Line ${row.line} has ${row.cells.length} fields. Expected ${names.length}.`
            );
        const meta = { sep: picked.sep, header: picked.line, comma };
        if (
            names.includes('snapshot_generated_at') ||
            (names.includes('recording_id') && names.includes('signal_id'))
        ) {
            check(
                names.length === nativeHeader.length && names.every((s, i) => s === nativeHeader[i]),
                'Unrecognized Darbot export schema. Export the original recording CSV.'
            );
            return nativeTable(rows, { ...meta, comma: false });
        }
        const maybeUnits = rows[0].cells;
        const withUnits =
            unitRow === 'yes' ||
            (unitRow === 'auto' &&
                maybeUnits.some((s) => asUnit(s)) &&
                !maybeUnits.some(
                    (s) => numeric(s, comma) !== null || clock(s) !== null || instant(s) !== null
                ));
        const extra = withUnits ? rows.shift().cells : [];
        check(rows.length, 'No readings after the units row.');
        check(
            extra.every((s) => s.length <= 80),
            'Units row contains a field longer than 80 characters. Check file settings.'
        );
        const cols = names.map((name, index) => {
            const def = describe(name, extra[index]);
            const first = rows[0].cells[index];
            if (def.key === 'TIME' && !def.unit && !def.conflict) {
                if (clock(first) !== null) def.unit = 'hh:mm:ss';
                else if (instant(first) !== null) def.unit = 'ISO 8601';
            }
            return { ...def, index, name: name || 'Unnamed field', extra: extra[index] || '' };
        });
        return {
            ...meta,
            native: false,
            withUnits,
            cols,
            count: rows.length,
            at(i, j) {
                return rows[i].cells[j];
            }
        };
    }
    function suggest(table) {
        const pairs = [];
        for (const col of table.cols) {
            if (!col.key || table.cols.filter((c) => c.key === col.key).length !== 1) continue;
            pairs.push({
                key: col.key,
                index: col.index,
                unit: accepts(col.key).includes(col.unit) ? col.unit : ''
            });
        }
        return pairs;
    }
    // The exported accessor reads an exact frame only, never a prior value or interpolant.
    function compile(table, map, { name = 'Imported log', provider = 'Other / generic' } = {}) {
        check(
            Array.isArray(map) && map.length >= 2 && map.length <= Object.keys(channels).length + 1,
            'Select a clock and at least one signal.'
        );
        const byKey = new Map(),
            used = new Set();
        for (const { index, key, unit } of map) {
            const col = table.cols[index];
            check(
                typeof key === 'string' && Number.isInteger(index) && col && accepts(key).includes(unit),
                'Choose a source column and compatible units for every mapping.'
            );
            check(!used.has(index) && !byKey.has(key), 'Each column and each channel can be used once.');
            if (table.native)
                check(
                    col.key === key && unit === col.unit,
                    'Native responder columns have fixed identities and units.'
                );
            else
                check(
                    !col.conflict && (!col.unit || col.unit === unit),
                    'Mapped units conflict with the header or units row. Check file settings and remove conflicting mappings.'
                );
            used.add(index);
            byKey.set(key, { index, unit });
        }
        check(byKey.has('TIME'), 'Select the recorded clock column.');
        const t = byKey.get('TIME');
        byKey.delete('TIME');
        const times = elapsed(
            Array.from({ length: table.count }, (_, i) => table.at(i, t.index)),
            t.unit,
            table.comma
        );
        const tracks = new Map();
        for (const [key, { index, unit }] of byKey) {
            const values = new Float64Array(times.length);
            let valid = 0;
            for (let i = 0; i < values.length; i++) {
                const n = table.native
                    ? table.sample(i, index)?.value
                    : loggedNumber(table.at(i, index), unit, table.comma);
                values[i] = n ?? NaN;
                if (Number.isFinite(values[i])) valid++;
            }
            check(
                valid,
                `No usable samples for ${channels[key].name}. Remove the mapping or choose another column.`
            );
            tracks.set(key, { index, unit, values });
        }
        const native = table.native ? table.sample : null;
        const labels = table.cols.map((c) => c.name);
        function sample(key, to, index) {
            const track = tracks.get(key);
            if (!track || !Number.isInteger(index) || index < 0 || index >= times.length)
                return { value: null, state: 'unavailable', reason: 'No mapped reading at this time' };
            const raw = native?.(index, track.index);
            const n = track.values[index],
                label = labels[track.index];
            const meta = { column: label, sourceUnit: track.unit, recordedSeconds: times[index], ...raw };
            if (!Number.isFinite(n))
                return {
                    ...meta,
                    value: null,
                    state: raw?.state || 'unavailable',
                    reason: raw?.reason || 'Missing or invalid recorded value'
                };
            const value = channels[key].units.includes(to) ? transform(n, track.unit, to) : null;
            if (value === null || !Number.isFinite(value))
                return {
                    ...meta,
                    value: null,
                    state: 'error',
                    reason: 'Incompatible source and display units'
                };
            return {
                ...meta,
                value,
                state: 'recorded',
                reason: raw?.reason || `${label} · ${track.unit} · ${times[index].toFixed(3)} s`
            };
        }
        return Object.freeze({
            name,
            duration: times.at(-1),
            times: Object.freeze(times),
            provider: table.native ? 'Darbot Tuner' : provider,
            channels: Object.freeze([...tracks.keys()]),
            sample
        });
    }

    const profileKey = 'darbot.logMapping.v1';
    function signature(table, provider) {
        return JSON.stringify([
            provider,
            table.sep,
            table.comma,
            ...table.cols.map((c) => [c.name, c.extra])
        ]);
    }
    function profileList() {
        try {
            const data = JSON.parse(localStorage.getItem(profileKey) || '[]');
            return Array.isArray(data)
                ? data.slice(-12).filter((p) => p && typeof p.id === 'string' && Array.isArray(p.map))
                : [];
        } catch {
            return [];
        }
    }
    function open({ root, onLoad }) {
        if (root.querySelector('#dt-log-import')) return;
        const modal = document.createElement('dialog');
        modal.id = 'dt-log-import';
        modal.setAttribute('aria-labelledby', 'li-title');
        modal.innerHTML = `<div class="li-head"><div><small>RECORDED DATA</small><h2 id="li-title">Import telemetry</h2></div>
          <button type="button" data-li="close" aria-label="Close log importer">×</button></div>
          <div class="li-main">
            <label class="li-source">Source label<select data-li="provider"></select></label>
            <div class="li-drop" data-li="drop"><div><b data-li="filename">Drop a log here</b><p data-li="summary">CSV, TSV or delimited text MSL · up to 16 MiB</p></div>
            <button type="button" data-li="browse">Choose file</button><input type="file" data-li="file" hidden accept=".csv,.tsv,.txt,.msl,text/csv,text/tab-separated-values"></div>
            <div data-li="start"><p>Use a text export with a clock column and one column per signal. Darbot Tuner’s native observation CSV is also accepted. Select the source for your records and verify its units before replay.</p>
            <div class="li-example"><b>Example header</b><code>Time (s),Engine RPM,Coolant (°F),Speed (mph)</code></div>
            <details><summary>Supported log formats</summary>
              <p>Use UTF-8 or BOM-marked UTF-16. Delimit fields with commas, tabs or semicolons. Use one header within the first 64 rows. Put units in the header or on the next row. Numeric ticks may be seconds, milliseconds, microseconds or nanoseconds. ISO 8601 timestamps require a time zone. Elapsed hh:mm:ss may include fractions. Each frame must advance in time.</p>
              <p>Text limits are 150,000 rows, 256 fields per row, 1.5 million cells and 8,192 characters per field. For a native export, keep all original columns and choose one responder per signal. Use local mapping profiles only for generic delimited files.</p>
            </details>
            <p>All processing stays on this device. Source labels identify your file only. No proprietary binary decoding, ECU connection or vehicle writes.</p></div>
            <details data-li="options" hidden><summary>File settings</summary><div class="li-config">
            <label>Delimiter<select data-li="delimiter"></select></label>
            <label>Header line<input data-li="header" type="number" min="1" max="64" step="1" placeholder="Detect"></label>
            <label>Units row<select data-li="units"><option value="auto">Detect</option><option value="yes">After header</option><option value="no">None</option></select></label>
            <label>Decimal<select data-li="decimal"><option value=".">Point</option><option value=",">Comma</option></select></label>
            <button type="button" data-li="read">Read again</button></div></details>
            <div data-li="mapping" hidden>
              <div class="li-section"><strong>Channel mapping</strong><button type="button" data-li="add">+ Map channel</button></div>
              <p data-li="guide"></p>
              <div class="li-columns" data-li="rows"></div>
              <div class="li-profile" data-li="profiles">
                <button type="button" data-li="save">Save mapping</button><button type="button" data-li="restore">Restore</button><button type="button" data-li="forget">Forget</button>
                <span data-li="profile-info"></span>
              </div>
            </div>
          </div>
          <div class="li-foot"><span role="status" aria-live="polite" data-li="status">Offline replay only</span><button type="button" class="accent" data-li="apply" disabled>Load recording</button></div>`;
        (root.querySelector('#app') || root).append(modal);
        const q = (name) => modal.querySelector(`[data-li="${name}"]`);
        const setChoices = (el, values, selected) => {
            el.replaceChildren();
            for (const entry of values) {
                const [value, label] = Array.isArray(entry) ? entry : [entry, entry];
                el.add(new Option(label, value));
            }
            el.value = String(selected);
        };
        setChoices(q('provider'), providers, providers[0]);
        setChoices(
            q('delimiter'),
            [
                ['', 'Detect'],
                [',', 'Comma'],
                ['\t', 'Tab'],
                [';', 'Semicolon']
            ],
            ''
        );
        let filename = '',
            text = '',
            table = null,
            map = [],
            epoch = 0;
        function status(text, err = false) {
            q('status').textContent = text;
            q('status').classList.toggle('li-error', err);
        }
        function reset() {
            table = null;
            map = [];
            q('rows').replaceChildren();
            q('mapping').hidden = true;
            q('apply').disabled = true;
            q('provider').disabled = false;
        }
        function saved() {
            if (!table || table.native) return;
            const match = profileList().find((p) => p.id === signature(table, q('provider').value));
            q('restore').disabled = q('forget').disabled = !match;
            q('profile-info').textContent = match
                ? 'Saved for this source and header'
                : 'Optional · saves column names and units locally';
            return match;
        }
        function columnOptions(key) {
            const cols = table.cols.filter((c) => !table.native || (c.key === key && c.unit));
            return [
                ['-1', 'Choose field'],
                ...cols.map((c) => [
                    c.index,
                    `${c.index + 1} · ${c.name}${c.extra ? ' [' + c.extra + ']' : ''}`
                ])
            ];
        }
        function chooseUnit(item) {
            const col = table.cols[item.index];
            item.unit = col && accepts(item.key).includes(col.unit) ? col.unit : '';
        }
        function mappingRows() {
            q('rows').replaceChildren();
            const keys = Object.entries(channels)
                .filter(([k]) => !table.native || table.cols.some((c) => c.key === k && c.unit))
                .map(([k, c]) => [k, c.name]);
            const remaining = keys.filter(([k]) => !map.some((m) => m.key === k));
            q('add').disabled = remaining.length === 0 || map.length >= table.cols.length;
            for (const [pos, item] of map.entries()) {
                const isTime = item.key === 'TIME',
                    line = document.createElement('div');
                line.className = 'li-row';
                line.innerHTML = `<label>${isTime ? 'Timeline' : 'Dashboard channel'}<select></select></label>
                    <label>Source column<select></select></label><label>Source units<select></select></label>
                    <div><span>First samples</span><code></code></div><button type="button" aria-label="Remove channel">×</button>`;
                const [signal, col, unit] = line.querySelectorAll('select');
                const remove = line.querySelector('button'),
                    code = line.querySelector('code');
                setChoices(
                    signal,
                    isTime
                        ? [['TIME', 'Recording time']]
                        : keys.filter(([k]) => item.key === k || remaining.some(([v]) => v === k)),
                    item.key
                );
                signal.disabled = isTime;
                remove.hidden = isTime;
                setChoices(col, columnOptions(item.key), item.index);
                const sync = () => {
                    const c = table.cols[item.index];
                    const choices = accepts(item.key);
                    const declared = c && choices.includes(c.unit);
                    setChoices(unit, [['', 'Choose'], ...(declared ? [c.unit] : choices)], item.unit);
                    unit.disabled = table.native || declared;
                    line.classList.toggle('li-needed', !item.unit || !c || !!c.conflict);
                    const examples = c
                        ? Array.from(
                              { length: Math.min(3, table.count) },
                              (_, i) => table.at(i, item.index) || '—'
                          ).join(' · ')
                        : '—';
                    code.textContent = examples.slice(0, 100);
                    code.title = examples.slice(0, 320);
                    col.title = c?.name || 'Choose a field';
                };
                sync();
                signal.onchange = () => {
                    item.key = signal.value;
                    item.index = -1;
                    item.unit = '';
                    mappingRows();
                };
                col.onchange = () => {
                    item.index = Number(col.value);
                    chooseUnit(item);
                    sync();
                };
                unit.onchange = () => {
                    item.unit = unit.value;
                    sync();
                };
                remove.onclick = () => {
                    map.splice(pos, 1);
                    mappingRows();
                };
                q('rows').append(line);
            }
            q('add').onclick = () => {
                const key = remaining[0]?.[0];
                if (!key) return;
                const item = { key, index: -1, unit: '' };
                map.push(item);
                mappingRows();
                q('rows').lastElementChild.querySelector('select').focus();
            };
            q('mapping').hidden = false;
            q('profiles').hidden = table.native;
            q('apply').disabled = false;
            saved();
        }
        function inspect() {
            reset();
            if (!text) return;
            try {
                table = parse(text, {
                    sep: q('delimiter').value,
                    header: Number(q('header').value),
                    unitRow: q('units').value,
                    comma: q('decimal').value === ','
                });
                q('summary').textContent =
                    `${table.count.toLocaleString()} frames · ${table.cols.length} columns · Header line ${table.header} · ${table.native ? 'Native CSV' : table.sep === '\t' ? 'Tab' : table.sep === ',' ? 'Comma' : 'Semicolon'}${table.withUnits ? ' · Units row' : ''}`;
                if (table.native) q('provider').value = 'Darbot Tuner';
                q('provider').disabled = table.native;
                q('guide').textContent = table.native
                    ? 'Choose a single responder for each signal. Timestamps and quality follow the recording.'
                    : 'Confirm the source units. Choose a time unit if the header omits it. Unmapped fields stay out of replay.';
                map = suggest(table);
                const clock = map.find((m) => m.key === 'TIME') || { key: 'TIME', index: -1, unit: '' };
                const matches = map.filter((m) => m.key !== 'TIME' && (!table.native || m.unit));
                if (table.native) {
                    for (const key of new Set(
                        table.cols.filter((c) => c.unit && c.key !== 'TIME').map((c) => c.key)
                    )) {
                        if (!matches.some((m) => m.key === key)) matches.push({ key, index: -1, unit: '' });
                    }
                }
                map = [clock, ...matches];
                mappingRows();
                if (map.length === 1) q('add').click();
                status('Verify each mapping before loading.');
            } catch (err) {
                reset();
                q('summary').textContent = 'Check file settings';
                q('options').open = true;
                status(err.message, true);
            }
        }
        async function load(file) {
            if (!file) return;
            const active = ++epoch;
            reset();
            text = '';
            q('start').hidden = true;
            q('options').hidden = true;
            q('filename').textContent = filename = file.name;
            q('summary').textContent = 'Reading local data…';
            q('delimiter').value = '';
            q('header').value = '';
            q('units').value = 'auto';
            q('decimal').value = '.';
            try {
                check(file.size > 0 && file.size <= limits.bytes, 'Select a text log up to 16 MiB.');
                const bytes = new Uint8Array(await file.arrayBuffer());
                if (epoch !== active || !modal.open) return;
                const encoding =
                    bytes[0] === 255 && bytes[1] === 254
                        ? 'utf-16le'
                        : bytes[0] === 254 && bytes[1] === 255
                          ? 'utf-16be'
                          : 'utf-8';
                try {
                    text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
                } catch {
                    fail('Use UTF-8 or a UTF-16 file with a byte-order mark.');
                }
                q('options').hidden = false;
                inspect();
            } catch (err) {
                if (epoch === active) {
                    q('summary').textContent = 'Unable to read this file';
                    status(err.message, true);
                }
            }
        }
        const build = () => compile(table, map, { name: filename, provider: q('provider').value });
        q('save').onclick = () => {
            try {
                build();
                const id = signature(table, q('provider').value);
                const next = profileList().filter((p) => p.id !== id);
                next.push({ id, map });
                localStorage.setItem(profileKey, JSON.stringify(next.slice(-12)));
                saved();
                status('Mapping saved on this device. No samples were saved.');
            } catch (err) {
                status(err.message, true);
            }
        };
        q('restore').onclick = () => {
            try {
                const data = saved();
                if (!data) return;
                compile(table, data.map);
                map = data.map.map(({ key, index, unit }) => ({ key, index, unit }));
                mappingRows();
                status('Saved mapping restored.');
            } catch (err) {
                status(err.message, true);
            }
        };
        q('forget').onclick = () => {
            try {
                const id = signature(table, q('provider').value);
                localStorage.setItem(profileKey, JSON.stringify(profileList().filter((p) => p.id !== id)));
                saved();
                status('Saved mapping removed.');
            } catch (err) {
                status(err.message, true);
            }
        };
        q('provider').onchange = saved;
        q('read').onclick = inspect;
        for (const field of ['delimiter', 'header', 'units', 'decimal']) {
            q(field).oninput = () => {
                reset();
                status('Click Read again to apply the new file settings.');
            };
        }
        q('browse').onclick = () => q('file').click();
        q('file').onchange = () => {
            load(q('file').files[0]);
            q('file').value = '';
        };
        q('drop').ondragover = (e) => {
            e.preventDefault();
            q('drop').classList.add('li-over');
        };
        q('drop').ondragleave = () => q('drop').classList.remove('li-over');
        q('drop').ondrop = (e) => {
            e.preventDefault();
            q('drop').classList.remove('li-over');
            load(e.dataTransfer.files[0]);
        };
        q('apply').onclick = () => {
            try {
                const recording = build();
                onLoad(recording);
                modal.close();
            } catch (err) {
                status(err.message, true);
            }
        };
        q('close').onclick = () => modal.close();
        modal.onclose = () => {
            epoch++;
            modal.remove();
        };
        modal.addEventListener('keydown', (e) => e.stopPropagation());
        modal.addEventListener('click', (e) => e.stopPropagation());
        modal.showModal();
        q('browse').focus();
    }
    window.DarbotLogImport = Object.freeze({
        open,
        parse,
        suggest,
        compile,
        providers: Object.freeze(providers)
    });
})();
