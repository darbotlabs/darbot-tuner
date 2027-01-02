// Offline classic CAN only. DBC files describe data fields and cannot run code.
(function () {
    'use strict';
    const { channels, convert } = window.DarbotDashSources;
    const MiB = 1024 * 1024,
        DBC_LIMIT = 4 * MiB,
        LOG_LIMIT = 16 * MiB;
    const guard = (ok, text) => {
        if (!ok) throw new Error(text);
    };
    const number = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
    const finite = (s) => (number.test(s.trim()) ? Number(s) : NaN);
    const frameId = (n) =>
        Number.isInteger(n) && ((n >= 0 && n <= 0x7ff) || (n >= 0x80000000 && n <= 0x9fffffff));
    const hex = (n) =>
        (n & 0x1fffffff)
            .toString(16)
            .toUpperCase()
            .padStart(n > 0x7ff ? 8 : 3, '0');
    function lines(text, limit) {
        guard(
            typeof text === 'string' && text.length <= limit && !text.includes('\0'),
            'Invalid text or oversized file.'
        );
        return text.matchAll(/[^\r\n]+/g);
    }
    function parseDbc(text) {
        const messages = new Map(),
            exclude = new Set();
        let current = null,
            skipped = 0,
            count = 0;
        for (const [source] of lines(text, DBC_LIMIT)) {
            const line = source.trim();
            guard(line.length <= 8192, 'DBC line exceeds 8 KiB.');
            const unsupported = line.match(/^(SIG_VALTYPE_|SG_MUL_VAL_)\s+(\d+)\b/);
            if (unsupported) {
                const integer = /^SIG_VALTYPE_\s+\d+\s+\w+\s*:\s*0\s*;$/.test(line);
                if (!integer) exclude.add(Number(unsupported[2]));
                continue;
            }
            if (/^BO_\b/.test(line)) {
                current = null;
                const m = line.match(/^BO_\s+(\d+)\s+(\w+)\s*:\s*(\d+)\s+\w+$/);
                if (!m) {
                    skipped++;
                    continue;
                }
                const id = Number(m[1]),
                    length = Number(m[3]);
                guard(!messages.has(id), 'Duplicate DBC message ID ' + m[1] + '.');
                if (!frameId(id) || length < 1 || length > 8) {
                    skipped++;
                    continue;
                }
                current = { id, name: m[2], length, signals: [], occupied: new Set() };
                messages.set(id, current);
                continue;
            }
            if (!current || !/^SG_\b/.test(line)) continue;
            guard(++count <= 20000, 'Too many signal definitions.');
            if (exclude.has(current.id)) continue;
            const m = line.match(
                /^SG_\s+(\w+)\s*:\s*(\d+)\|(\d+)@([01])([+-])\s*\(([^,]+),([^)]+)\)\s*\[([^|]+)\|([^\]]+)\]\s*"([^"]*)"[\w,\s]*$/
            );
            // Skip the whole message on mixed multiplexing or ambiguous layouts.
            if (!m) {
                exclude.add(current.id);
                continue;
            }
            const [, name, start, bits, order, sign, a, b, lo, hi, unit] = m;
            const width = Number(bits),
                little = order === '1',
                scale = finite(a),
                offset = finite(b),
                min = finite(lo),
                max = finite(hi);
            if (
                width < 1 ||
                width > 64 ||
                !scale ||
                ![scale, offset, min, max].every(Number.isFinite) ||
                min > max ||
                unit.length > 40 ||
                name.length > 160 ||
                current.name.length > 160 ||
                current.signals.some((s) => s.name === name)
            ) {
                exclude.add(current.id);
                continue;
            }
            // Store bit locations in MSB-first extraction order. Motorola descends
            // inside each byte, then resumes at bit 7 of the next byte.
            const positions = [];
            let pos = Number(start);
            for (let i = 0; i < width; i++) {
                if (pos >= current.length * 8 || current.occupied.has(pos)) {
                    exclude.add(current.id);
                    break;
                }
                positions.push(pos);
                current.occupied.add(pos);
                pos = little ? pos + 1 : pos % 8 === 0 ? pos + 15 : pos - 1;
            }
            if (little) positions.reverse();
            current.signals.push({
                id: current.id,
                message: current.name,
                length: current.length,
                name,
                positions,
                signed: sign === '-',
                scale,
                offset,
                unit: unit.trim(),
                min,
                max
            });
        }
        const signals = [];
        for (const msg of messages.values()) {
            if (exclude.has(msg.id) || !msg.signals.length) {
                skipped++;
                continue;
            }
            for (const s of msg.signals) signals.push(s);
        }
        guard(signals.length, 'No supported classic CAN integer signals found in this DBC.');
        return { signals, skipped };
    }

    function parseCandump(text) {
        const buses = new Map();
        let skipped = 0,
            count = 0;
        for (const [source] of lines(text, LOG_LIMIT)) {
            const line = source.trim();
            if (!line || line.startsWith(';') || line.startsWith('//')) continue;
            const m = line.match(
                /^\((\d{1,12})(?:\.(\d{1,9}))?\)\s+([\w.:-]{1,32})\s+([a-fA-F0-9]{3}|[a-fA-F0-9]{8})#((?:[a-fA-F0-9]{2}){0,8})(?:\s+[TR])?$/
            );
            if (!m) {
                skipped++;
                continue;
            }
            const [, seconds, frac = '', bus, code, body] = m;
            const id = parseInt(code, 16) + (code.length === 8 ? 0x80000000 : 0);
            if (!frameId(id)) {
                skipped++;
                continue;
            }
            guard(++count <= 150000, 'Limit is 150,000 classic CAN frames. Split the log before loading.');
            const ns = BigInt(seconds) * 1000000000n + BigInt(frac.padEnd(9, '0'));
            if (!buses.has(bus)) buses.set(bus, { frames: [], base: ns, last: ns, seen: new Map() });
            guard(buses.size <= 64, 'Too many CAN interfaces in this log.');
            const bucket = buses.get(bus);
            guard(ns >= bucket.last, 'Timestamps must not go backwards on ' + bus + '.');
            bucket.last = ns;
            const bytes = Uint8Array.from(body.match(/../g) || [], (v) => parseInt(v, 16));
            const frame = { id, bytes, t: Number(ns - bucket.base) / 1e9 };
            bucket.frames.push(frame);
            const tag = id + '/' + bytes.length;
            if (!bucket.seen.has(tag)) bucket.seen.set(tag, frame);
        }
        guard(count, 'No timestamped classic candump frames. Expected (seconds) can0 123#0102.');
        return { buses, skipped };
    }
    function decode(signal, frame) {
        if (frame?.id !== signal.id || frame.bytes.length !== signal.length) return null;
        let raw = 0n;
        for (const bit of signal.positions)
            raw = (raw << 1n) | BigInt((frame.bytes[bit >> 3] >> (bit & 7)) & 1);
        if (signal.signed) raw = BigInt.asIntN(signal.positions.length, raw);
        const value = Number(raw);
        if (!Number.isSafeInteger(value)) return null;
        const physical = value * signal.scale + signal.offset;
        return Number.isFinite(physical) ? physical : null;
    }

    const extras = {
        bar: ['kPa', 100],
        MPa: ['kPa', 1000],
        Pa: ['kPa', 0.001],
        mV: ['V', 0.001],
        'm/s': ['km/h', 3.6]
    };
    const aliases = new Map([
        ['1/min', 'rpm'],
        ['r/min', 'rpm'],
        ['rev/min', 'rpm'],
        ['kph', 'km/h'],
        ['kmh', 'km/h'],
        ['degc', '°C'],
        ['degf', '°F'],
        ['deg', '°'],
        ['percent', '%'],
        ['deg/s', '°/s'],
        ['m/s^2', 'm/s²']
    ]);
    const known = [
        ...new Set([...Object.values(channels).flatMap((ch) => ch.units), ...Object.keys(extras)])
    ];
    function unitsFor(key, signal) {
        if (!Object.hasOwn(channels, key) || !signal) return [];
        const text = signal.unit.toLowerCase();
        const unit = aliases.get(text) || known.find((u) => u.toLowerCase() === text);
        const valid = known.filter((u) =>
            channels[key].units.includes(Object.hasOwn(extras, u) ? extras[u][0] : u)
        );
        return !signal.unit ? valid : valid.filter((u) => u === unit);
    }
    function compile(dbc, dump, bus, maps, name = 'CAN recording') {
        const bucket = dump.buses.get(bus);
        guard(bucket, 'Select a recorded interface.');
        guard(
            Array.isArray(maps) && maps.length && maps.length <= Object.keys(channels).length,
            'Map at least one signal.'
        );
        const tracks = new Map(),
            used = new Set();
        for (const { key, index, unit } of maps) {
            const signal = Number.isInteger(index) && dbc.signals[index];
            guard(
                signal && unitsFor(key, signal).includes(unit),
                'Choose a matching signal, channel and unit.'
            );
            guard(
                !tracks.has(key) && !used.has(index),
                'Each signal and each channel may be used only once.'
            );
            guard(
                bucket.seen.has(signal.id + '/' + signal.length),
                'No matching frames with the required payload length.'
            );
            used.add(index);
            tracks.set(key, { signal, unit });
        }
        const frames = bucket.frames,
            times = Object.freeze(frames.map((f) => f.t));
        function sample(key, to, index) {
            const track = tracks.get(key),
                frame = Number.isInteger(index) && frames[index];
            if (!track || !frame || frame.id !== track.signal.id)
                return {
                    state: 'unavailable',
                    value: null,
                    reason: 'No mapped signal on this recorded frame'
                };
            const { signal, unit } = track,
                raw = decode(signal, frame);
            const column = bus + ' · ' + hex(frame.id) + ' · ' + signal.message + '.' + signal.name;
            const meta = { column, recordedSeconds: frame.t, sourceUnit: unit };
            if (raw === null)
                return {
                    ...meta,
                    state: 'error',
                    value: null,
                    reason: 'Invalid length, scaling or numeric precision'
                };
            const [from, mult] = Object.hasOwn(extras, unit) ? extras[unit] : [unit, 1];
            const value = channels[key].units.includes(to) ? convert(raw * mult, from, to) : null;
            if (!Number.isFinite(value))
                return { ...meta, state: 'error', value: null, reason: 'Incompatible display unit' };
            return { ...meta, state: 'recorded', value, reason: column + ' · ' + frame.t.toFixed(6) + ' s' };
        }
        return Object.freeze({
            name,
            provider: 'DBC / candump',
            channels: Object.freeze([...tracks.keys()]),
            times,
            duration: times.at(-1),
            sample
        });
    }

    function open({ root, onLoad }) {
        if (root.querySelector('.dc-modal')) return;
        const modal = document.createElement('dialog');
        modal.className = 'dc-modal';
        modal.setAttribute('aria-labelledby', 'dc-title');
        modal.innerHTML =
            '<div class="dc-head"><h2 id="dc-title">Replay CAN recording</h2><button data-dc="close" aria-label="Close CAN replay">×</button></div>' +
            '<div class="dc-content"><p>Select your DBC definition and a timestamped candump log. Decoding stays local. No device is contacted.</p>' +
            '<div class="dc-pair"><label>1. DBC definition · 4 MiB<input type="file" data-dc="dbc" accept=".dbc,.txt"></label>' +
            '<label>2. Candump recording · 16 MiB<input type="file" data-dc="dump" accept=".log,.txt,.can,.candump"></label></div>' +
            '<p>Classic CAN integer fields only. Multiplexed messages, floating-point messages, CAN FD and remote frames are skipped.</p>' +
            '<div data-dc="config" hidden><label>Recorded interface<select data-dc="bus"></select></label>' +
            '<p data-dc="summary"></p><div data-dc="rows"></div><button data-dc="add">+ Map another signal</button></div></div>' +
            '<div class="dc-head"><span data-dc="status" role="status">Waiting for two local files</span><button class="accent" data-dc="load" disabled>Load recording</button></div>';
        (root.querySelector('#app') || root).append(modal);
        const q = (k) => modal.querySelector('[data-dc="' + k + '"]');
        let epoch = 0,
            dbc,
            dump,
            match = [],
            mappings = [];
        function status(text, error = false) {
            q('status').textContent = text;
            q('status').classList.toggle('dc-error', error);
        }
        async function contents(file, limit) {
            guard(file.size <= limit, 'File exceeds size limit.');
            const bytes = await file.arrayBuffer();
            try {
                return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
            } catch {
                if (limit === DBC_LIMIT) return new TextDecoder('windows-1252').decode(bytes);
                throw new Error('Use a UTF-8 candump log.');
            }
        }
        function add() {
            if (!match.length || mappings.length >= Math.min(Object.keys(channels).length, match.length))
                return;
            const row = document.createElement('div');
            row.className = 'dc-row';
            row.innerHTML =
                '<label>DBC signal<select></select></label><label>Gauge channel<select></select></label>' +
                '<label>Source unit<select></select></label><button aria-label="Remove mapping">×</button><small></small>';
            const [signal, key, unit] = row.querySelectorAll('select');
            const map = {};
            mappings.push(map);
            signal.add(new Option('Choose signal', ''));
            for (const i of match) {
                const s = dbc.signals[i];
                signal.add(
                    new Option(
                        hex(s.id) + ' · ' + s.message + '.' + s.name + (s.unit ? ' [' + s.unit + ']' : ''),
                        String(i)
                    )
                );
            }
            function sync() {
                Object.assign(map, {
                    index: signal.value === '' ? -1 : Number(signal.value),
                    key: key.value,
                    unit: unit.value
                });
                const s = dbc.signals[map.index];
                const sample = s
                    ? decode(s, dump.buses.get(q('bus').value).seen.get(s.id + '/' + s.length))
                    : null;
                row.querySelector('small').textContent = !s
                    ? 'Choose an observed signal.'
                    : key.options.length === 1
                      ? 'No compatible unit. Choose another field.'
                      : 'First matching frame · ' +
                        (sample ?? 'unavailable') +
                        ' ' +
                        (s.unit || unit.value || '· specify source unit');
                validate();
            }
            signal.onchange = () => {
                key.replaceChildren(new Option('Choose channel', ''));
                const s = signal.value === '' ? null : dbc.signals[Number(signal.value)];
                for (const [k, v] of Object.entries(channels))
                    if (unitsFor(k, s).length) key.add(new Option(v.name, k));
                key.onchange();
            };
            key.onchange = () => {
                const s = dbc.signals[Number(signal.value)];
                unit.replaceChildren(new Option('Unit', ''));
                for (const u of unitsFor(key.value, s)) unit.add(new Option(u, u));
                if (s?.unit && unit.options.length === 2) unit.selectedIndex = 1;
                sync();
            };
            unit.onchange = sync;
            signal.onchange();
            row.querySelector('button').onclick = () => {
                row.remove();
                mappings = mappings.filter((x) => x !== map);
                validate();
            };
            q('rows').append(row);
        }
        function validate() {
            q('add').disabled = mappings.length >= Math.min(match.length, Object.keys(channels).length);
            const count = mappings.length;
            const valid =
                count > 0 &&
                mappings.every((m) => m.key && m.unit && m.index >= 0) &&
                new Set(mappings.map((m) => m.key)).size === count &&
                new Set(mappings.map((m) => m.index)).size === count;
            q('load').disabled = !valid;
            status(
                valid
                    ? count + ' mapped · missing frames stay blank'
                    : 'Select distinct signals, channels and source units.'
            );
        }
        q('bus').onchange = () => {
            const bucket = dump.buses.get(q('bus').value);
            match = [];
            mappings = [];
            q('rows').replaceChildren();
            for (const [i, s] of dbc.signals.entries())
                if (bucket?.seen.has(s.id + '/' + s.length)) match.push(i);
            q('summary').textContent =
                (bucket?.frames.length || 0) +
                ' frames · ' +
                match.length +
                ' matching signals · ' +
                dbc.skipped +
                ' DBC messages and ' +
                dump.skipped +
                ' log lines skipped';
            validate();
            if (match.length > 2500) {
                match = [];
                validate();
                status('Narrow the DBC to at most 2,500 matching signals.', true);
            } else if (match.length) add();
            else
                status(
                    bucket
                        ? 'No matching classic CAN identifiers and lengths.'
                        : 'Choose a recorded interface.',
                    !!bucket
                );
        };
        async function read() {
            const id = ++epoch;
            q('config').hidden = true;
            q('load').disabled = true;
            const a = q('dbc').files[0],
                b = q('dump').files[0];
            if (!a || !b) {
                status('Waiting for two local files');
                return;
            }
            try {
                status('Reading files…');
                const [x, y] = await Promise.all([contents(a, DBC_LIMIT), contents(b, LOG_LIMIT)]);
                if (id !== epoch || !modal.open) return;
                dbc = parseDbc(x);
                dump = parseCandump(y);
                q('bus').replaceChildren(new Option('Choose interface', ''));
                for (const bus of dump.buses.keys()) q('bus').add(new Option(bus, bus));
                if (dump.buses.size === 1) q('bus').selectedIndex = 1;
                q('config').hidden = false;
                q('bus').onchange();
            } catch (e) {
                if (id === epoch) status(e.message, true);
            }
        }
        q('dbc').onchange = q('dump').onchange = read;
        q('add').onclick = add;
        q('load').onclick = () => {
            try {
                const log = compile(dbc, dump, q('bus').value, mappings, q('dump').files[0].name);
                onLoad(log);
                modal.close();
            } catch (e) {
                status(e.message, true);
            }
        };
        q('close').onclick = () => modal.close();
        modal.onclose = () => {
            epoch++;
            modal.remove();
        };
        modal.showModal();
    }
    window.DarbotCanReplay = Object.freeze({ open, parseDbc, parseCandump, decode, compile });
})();
