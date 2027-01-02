(function () {
    'use strict';
    const { channels } = window.DarbotDashSources;
    const W = 1280,
        H = 480;
    const styles = ['Carbon', 'Stealth', 'Ivory'];
    const backgrounds = ['Carbon fiber', 'Graphite', 'Night grid', 'Black'];
    const sizes = { dial: 1, arc: 1, digital: 0.39, shift: 0.145, lamp: 0.72, bar: 0.29 };
    const types = {
        dial: 'Dial',
        digital: 'Digital',
        bar: 'Bar graph',
        arc: 'Arc',
        lamp: 'Lamp',
        shift: 'Shift lights'
    };
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const round = (v) => Math.round(v * 100) / 100;
    function fit(g) {
        const ratio = sizes[g.kind];
        g.w = clamp(
            Math.round(g.w),
            g.kind === 'shift' ? 120 : g.kind === 'lamp' ? 48 : 80,
            Math.min(800, Math.floor(H / ratio))
        );
        g.h = round(g.w * ratio);
        g.x = clamp(round(g.x), g.w / 2, W - g.w / 2);
        // Round inward to keep the same center on repeated validation of odd-height strips.
        const margin = Math.ceil(g.h * 50 - 1e-8) / 100;
        g.y = clamp(round(g.y), margin, round(H - margin));
        return g;
    }
    function bind(g, key) {
        const d = channels[key];
        const warn = key === 'RPM' ? 6500 : d.max;
        return Object.assign(g, { key, label: d.name, unit: d.unit, min: d.min, max: d.max, warn });
    }
    function make(id, key, x, y, w, kind = 'dial', face = 'Carbon') {
        const color = kind === 'digital' ? '#f3f5fa' : kind === 'shift' ? '#ff813d' : '#ff4e24';
        return fit(
            bind({ id, kind, x, y, w, start: -125, end: 125, face, color, hidden: false, locked: false }, key)
        );
    }
    function template(name) {
        const project = {
            schema: 'darbot.dash/v1',
            width: W,
            height: H,
            name,
            background: backgrounds[0],
            items: []
        };
        if (name === 'Blank canvas') return project;
        const g = make;
        if (name === 'Pro Dash') {
            const main = g('speed', 'SPEED', 440, 237.5, 375);
            project.items = [
                g('boost', 'BOOST', 125, 121, 228),
                g('fuel', 'FUEL_PRESSURE', 125, 359, 228),
                { ...g('cool', 'COOLANT_TEMP', 1155, 121, 228), min: 120, max: 260, warn: 260 },
                g('oil', 'OIL_PRESSURE', 1155, 359, 228),
                main,
                { ...g('rpm', 'RPM', 842.5, 237.5, 375), warn: 8000 },
                g('battery', 'BATTERY', 640, 452, 118, 'digital'),
                g('odo', 'ODOMETER', main.x, main.y + main.w * 0.28, 109, 'digital'),
                { ...g('alertL', 'COOLANT_TEMP', 265, 30, 64, 'lamp'), color: '#4b4d51' },
                { ...g('alertR', 'OIL_TEMP', 1015, 30, 64, 'lamp'), color: '#4b4d51' }
            ].map((o, i) => ({
                ...o,
                start: i < 4 ? -165 : -120,
                end: i < 4 ? 90 : 120,
                art: { pro: true }
            }));
        } else if (name === 'OBD essentials') {
            project.items = [
                'RPM',
                'SPEED',
                'ENGINE_LOAD',
                'COOLANT_TEMP',
                'THROTTLE_POS',
                'INTAKE_TEMP',
                'FUEL_LEVEL',
                'CONTROL_MODULE_VOLTAGE'
            ].map((k, i) =>
                g(
                    'pid' + i,
                    k,
                    160 + (i % 4) * 320,
                    122 + Math.floor(i / 4) * 236,
                    222,
                    i < 4 ? 'dial' : 'arc',
                    'Stealth'
                )
            );
        } else if (name === 'Wheel & transmission') {
            project.items = ['TPMS_FL', 'GEAR', 'TPMS_FR', 'TPMS_RL', 'TRANSMISSION_TEMP', 'TPMS_RR'].map(
                (k, i) =>
                    g('wheel' + i, k, 220 + (i % 3) * 420, 125 + Math.floor(i / 3) * 230, 390, 'digital')
            );
        } else if (name === 'Dynamics') {
            project.background = 'Night grid';
            project.items = [
                g('steer', 'STEERING_ANGLE', 228, 240, 424),
                g('speed', 'SPEED', 640, 136, 340, 'digital'),
                g('accel', 'ACCELERATION', 640, 275, 340, 'bar'),
                g('brake', 'BRAKE_PRESSED', 640, 389, 126, 'lamp'),
                g('yaw', 'YAW_RATE', 1052, 240, 424)
            ];
        } else if (name === 'Track digital') {
            project.background = 'Night grid';
            project.items = [
                g('rpm', 'RPM', 640, 253, 399, 'arc', 'Stealth'),
                g('speed', 'SPEED', 230, 150, 380, 'digital'),
                g('temp', 'COOLANT_TEMP', 230, 306, 368, 'bar'),
                g('load', 'ENGINE_LOAD', 230, 410, 368, 'bar'),
                g('shift', 'RPM', 640, 29, 256, 'shift'),
                g('gear', 'GEAR', 1050, 150, 380, 'digital'),
                g('fuel', 'FUEL_LEVEL', 1050, 306, 368, 'bar'),
                g('oil', 'OIL_TEMP', 1050, 410, 368, 'bar')
            ];
        } else if (name === 'Raptor trail') {
            project.background = 'Graphite';
            project.items = [
                g('speed', 'SPEED', 231, 242, 438),
                g('rpm', 'RPM', 1049, 242, 438),
                g('gear', 'GEAR', 640, 107, 315, 'digital'),
                g('trans', 'TRANSMISSION_TEMP', 640, 242, 315, 'bar'),
                g('cool', 'COOLANT_TEMP', 640, 349, 315, 'bar'),
                g('shift', 'RPM', 640, 429, 262, 'shift')
            ];
        } else {
            project.items = [
                g('load', 'ENGINE_LOAD', 124, 123, 216),
                g('fuel', 'FUEL_LEVEL', 124, 357, 216),
                g('cool', 'COOLANT_TEMP', 1156, 123, 216),
                g('oil', 'OIL_TEMP', 1156, 357, 216),
                g('speed', 'SPEED', 440, 234, 384),
                g('rpm', 'RPM', 840, 234, 384),
                g('volts', 'CONTROL_MODULE_VOLTAGE', 640, 453, 126, 'digital'),
                g('shift', 'RPM', 640, 19, 196, 'shift')
            ];
        }
        return project;
    }
    // Parse external JSON as data only. Never import executable expressions, samples or source paths.
    function check(ok) {
        if (!ok) throw new Error('Invalid layout or out-of-range control.');
    }
    function nameOK(v, n) {
        return typeof v === 'string' && v.trim().length > 0 && v.length <= n && !/[\p{Cc}]/u.test(v);
    }
    function validated(input) {
        const data = typeof input === 'string' ? JSON.parse(input) : input;
        check(
            data?.schema === 'darbot.dash/v1' &&
                data.width === W &&
                data.height === H &&
                nameOK(data.name, 48)
        );
        check(Array.isArray(data.items) && data.items.length <= 48 && backgrounds.includes(data.background));
        const ids = new Set();
        const items = data.items.map((g) => {
            check(typeof g?.id === 'string' && /^[a-z][a-z0-9_-]{0,35}$/i.test(g.id) && !ids.has(g.id));
            ids.add(g.id);
            check(
                typeof g.key === 'string' &&
                    Object.hasOwn(channels, g.key) &&
                    channels[g.key].units.includes(g.unit)
            );
            check(
                typeof g.kind === 'string' &&
                    Object.hasOwn(sizes, g.kind) &&
                    nameOK(g.label, 32) &&
                    styles.includes(g.face)
            );
            check(typeof g.color === 'string' && /^#[0-9a-f]{6}$/i.test(g.color));
            check(typeof g.hidden === 'boolean' && typeof g.locked === 'boolean');
            check(
                ['min', 'max', 'warn', 'x', 'y', 'w', 'h', 'start', 'end'].every(
                    (k) => Number.isFinite(g[k]) && Math.abs(g[k]) <= 1000000
                )
            );
            check(
                g.min < g.max &&
                    g.warn >= g.min &&
                    g.warn <= g.max &&
                    g.start >= -165 &&
                    g.end <= 165 &&
                    g.end - g.start >= 45
            );
            const fitted = fit({ ...g });
            check(['x', 'y', 'w', 'h'].every((k) => Math.abs(g[k] - fitted[k]) < 0.00001));
            const clean = make(g.id, g.key, g.x, g.y, g.w, g.kind);
            for (const key of Object.keys(clean)) clean[key] = g[key];
            if (Object.hasOwn(g, 'art')) clean.art = window.DarbotGaugeBuilder.validateArt(g.art);
            return clean;
        });
        return {
            schema: data.schema,
            width: W,
            height: H,
            name: data.name,
            background: data.background,
            items
        };
    }
    window.DarbotDashLayout = {
        W,
        H,
        styles,
        backgrounds,
        types,
        make,
        fit,
        bind,
        clamp,
        validated,
        template,
        round
    };
})();
