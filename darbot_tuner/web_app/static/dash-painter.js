// Original dial artwork. Each instrument has a cached static face and a separate reading pass.
(function () {
    'use strict';
    const TAU = Math.PI * 2;
    const rad = (a) => (a * Math.PI) / 180;
    const cache = new WeakMap();
    const clamp = (v) => Math.max(0, Math.min(1, v));
    function disk(c, r, fill, y = 0) {
        c.beginPath();
        c.arc(0, y, r, 0, TAU);
        c.fillStyle = fill;
        c.fill();
    }
    function box(c, x, y, w, h, r, fill) {
        c.beginPath();
        c.roundRect(x, y, w, h, r);
        c.fillStyle = fill;
        c.fill();
    }
    function ring(c, r, a, b, w, ink) {
        c.beginPath();
        c.arc(0, 0, r, rad(a - 90), rad(b - 90));
        c.lineWidth = w;
        c.strokeStyle = ink;
        c.stroke();
    }
    function gradient(brush, stops) {
        stops.forEach((color, i) => brush.addColorStop(i / (stops.length - 1), color));
        return brush;
    }
    function lettering(c, text, y, size, ink, width, slant = false, weight = 700, stretch = 1) {
        c.save();
        c.translate(0, y);
        c.transform(stretch, 0, slant ? -0.16 : 0, 1, 0, 0);
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillStyle = ink;
        c.font = weight + ' ' + size + 'px Arial, sans-serif';
        c.fillText(String(text), 0, 0, width / stretch);
        c.restore();
    }
    function brand(c, y) {
        c.save();
        c.translate(-4, y);
        c.transform(1, 0, -0.26, 1, 0, 0);
        ['#ff541f', '#ff763d', '#ffa165'].forEach((ink, i) => {
            c.fillStyle = ink;
            c.fillRect(-24 + i * 3.4, -3, 2.3, 6);
        });
        c.translate(7, 0);
        lettering(c, 'DARBOT', 0.4, 7.7, '#e1e4e8', 37, false, 900, 1.1);
        c.restore();
    }

    // Only the bezel changes shape. A circular, calibrated scale remains readable at every point.
    const profiles = new Map();
    const vertices = 192;
    function profile(name) {
        if (profiles.has(name)) return profiles.get(name);
        const shape = Array.from({ length: vertices }, (_, i) => {
            const t = (i * TAU) / vertices,
                x = Math.cos(t),
                y = Math.sin(t);
            let r = 1;
            if (name === 'squircle') r = 1 / Math.pow(x ** 4 + y ** 4, 0.25);
            if (name === 'octagon')
                r = 1 / Math.max(Math.abs(x), Math.abs(y), (Math.abs(x) + Math.abs(y)) * Math.SQRT1_2);
            if (name === 'shield' && y < 0) r = 1 / Math.pow(x ** 6 + y ** 6, 1 / 6);
            if (name === 'square') r = 1 / Math.pow(x ** 12 + y ** 12, 1 / 12);
            if (name === 'capsule' && x < 0) r = 1 / Math.pow(x ** 8 + y ** 8, 1 / 8);
            return [x * r, y * r];
        });
        profiles.set(name, shape);
        return shape;
    }
    function contour(art, phase) {
        const shape = art.shape || 'round';
        const target = art.morph && art.morph !== 'none' ? art.morph : shape;
        if (shape === 'round' && target === 'round') return null;
        const a = profile(shape),
            b = profile(target);
        const path = new Path2D();
        for (let i = 0; i < vertices; i++) {
            const x = a[i][0] + (b[i][0] - a[i][0]) * phase;
            const y = a[i][1] + (b[i][1] - a[i][1]) * phase;
            if (!i) path.moveTo(x, y);
            else path.lineTo(x, y);
        }
        path.closePath();
        return path;
    }
    function dialCase(c, g, path) {
        const art = g.art || {},
            light = g.face === 'Ivory',
            stealth = g.face === 'Stealth',
            pro = art.pro;
        const metallic = gradient(c.createConicGradient(-1.8, 0, 0), [
            '#202228',
            '#74777b',
            '#2d2f34',
            '#0b0d10',
            '#66686c',
            '#b4b6b8',
            '#37393d',
            '#15161a',
            '#08090c',
            '#323337',
            '#97999b',
            '#393b3e',
            '#202228'
        ]);
        function fill(r, ink) {
            if (!path) return disk(c, r, ink);
            c.save();
            c.scale(r, r);
            c.fillStyle = ink;
            c.fill(path);
            c.restore();
        }
        fill(99.95, '#030406');
        fill(99, art.rimColor || (stealth ? '#282c32' : metallic));
        fill(
            pro ? 96.5 : 97.1,
            gradient(c.createLinearGradient(-20, -99, 20, 99), ['#4b4b4e', '#18191c', '#08090b', '#19191e'])
        );
        fill(93.5, stealth ? '#14171b' : '#090a0b');
        fill(pro ? 92.9 : 93.1, art.rimColor || (stealth ? '#383b3e' : metallic));
        const face = gradient(
            c.createRadialGradient(0, 0, 0, 0, 0, 91.2),
            light
                ? ['#fff4dd', '#f7ebd5', '#ece1c9', '#dbcdb4', '#b4a88e']
                : stealth
                  ? ['#0e1217', '#0e1217', '#0e1216', '#090b0f', '#030508']
                  : ['#25262a', '#222328', '#1c1d21', '#16171b', '#08090c']
        );
        fill(pro ? 90.9 : 91.1, art.faceColor || face);
    }
    function divisionCount(g) {
        const art = g.art || {},
            pro = art.pro,
            compact = g.w < 290;
        return (
            art.divisions ||
            (g.key === 'GEAR'
                ? 10
                : pro && compact && ['FUEL_PRESSURE', 'OIL_PRESSURE'].includes(g.key)
                  ? 10
                  : pro && compact && g.key === 'COOLANT_TEMP'
                    ? 7
                    : pro && compact && g.key === 'BOOST'
                      ? 9
                      : ['SPEED', 'RPM', 'COOLANT_TEMP'].includes(g.key)
                        ? 8
                        : 5)
        );
    }
    function scaleMarks(c, g, compact) {
        const art = g.art || {};
        const light = g.face === 'Ivory',
            pro = art.pro;
        const ink = art.textColor || (light ? '#242228' : '#f7f7f8');
        const tick = art.tickColor || (light ? '#5b5246' : pro ? '#e4e5ea' : '#c3c7cb');
        const span = g.max - g.min,
            sweep = g.end - g.start;
        const rpm = g.key === 'RPM' && span >= 2000;
        const divisions = divisionCount(g);
        const minor = art.minor || (pro && compact ? 4 : 5);
        const arc = g.kind === 'arc';
        const threshold = clamp((g.warn - g.min) / span);
        const red = art.zoneColor || '#ff5240';
        const warn = threshold < 1;
        const showNumbers = art.numbers !== false;
        // Thin labels only if the requested sector is too short to fit them all.
        const stride = Math.max(1, Math.ceil((divisions * (span > 100 && !rpm ? 26 : 19)) / sweep));
        if (arc) ring(c, 80, g.start, g.end, 10, light ? '#b7b0a7' : '#414247');
        else {
            if (!pro) ring(c, 87.7, g.start, g.end, 0.55, light ? '#aea898' : '#71737a');
            if (warn) ring(c, 87.7, g.start + sweep * threshold, g.end, 1.9, red);
        }
        for (let i = 0; i <= divisions * minor; i++) {
            const t = i / (divisions * minor),
                major = i % minor === 0;
            const angle = g.start + t * sweep;
            const inZone = warn && t >= threshold;
            c.save();
            c.rotate(rad(angle));
            const thick = major ? (compact ? 3.25 : 2.65) : compact ? 1.68 : 1.22;
            const color = inZone ? red : major ? art.tickColor || ink : tick;
            c.fillStyle = color;
            if (art.markers === 'dots') disk(c, major ? 2.1 : 1.1, color, arc ? -70 : -82);
            else if (art.markers !== 'major' || major)
                c.fillRect(-thick / 2, arc ? -72 : -85, thick, arc ? (major ? 5 : 2) : major ? 10 : 5.5);
            c.restore();
            if (!major || !showNumbers) continue;
            const index = i / minor;
            if (index !== 0 && index !== divisions && (index % stride !== 0 || divisions - index < stride))
                continue;
            const n = (g.min + span * t) / (rpm ? 1000 : 1);
            const label = +n.toFixed(Number.isInteger(n) ? 0 : 1);
            const radius = arc ? 56 : compact ? 60 : span >= 100 && !rpm ? 60 : 63;
            c.save();
            c.translate(Math.sin(rad(angle)) * radius, -Math.cos(rad(angle)) * radius);
            lettering(
                c,
                label,
                0,
                ((compact ? 11.5 : rpm ? 14.7 : 11.85) * (art.numberSize || 100)) / 100,
                inZone && !light ? red : ink,
                divisions >= 8 ? 26 : 34,
                true,
                800,
                pro ? 1.26 : 1.15
            );
            c.restore();
        }
        const d = window.DarbotDashSources.channels[g.key];
        if (!compact || pro) {
            if (g.label === d.name || (pro && compact)) brand(c, -34);
            else lettering(c, g.label.toUpperCase(), -33, 7.5, ink, 77, true);
        } else
            lettering(
                c,
                g.label === d.name ? d.short : g.label.toUpperCase(),
                -29,
                9.4,
                ink,
                79,
                true,
                700,
                1.04
            );
    }
    function pointer(c, g, reading, fraction) {
        const art = g.art || {},
            arc = g.kind === 'arc';
        const angle = g.start + (g.end - g.start) * fraction;
        if (reading.value !== null) {
            if (arc) ring(c, 80, g.start, angle, 10, g.color);
            else {
                c.save();
                c.rotate(rad(angle));
                c.scale((art.width || 100) / 100, (art.length || 100) / 100);
                c.shadowColor = 'rgba(0,0,0,.82)';
                c.shadowOffsetY = 2;
                c.shadowBlur = 4;
                c.fillStyle = g.color;
                if (art.pointer === 'pin') box(c, -1.2, -85, 2.4, 97, 1.2, g.color);
                else if (art.pointer === 'arrow') {
                    c.beginPath();
                    c.moveTo(0, -85);
                    c.lineTo(5, -71);
                    c.lineTo(1.5, -72);
                    c.lineTo(2.1, 15);
                    c.lineTo(-2.1, 15);
                    c.lineTo(-1.5, -72);
                    c.lineTo(-5, -71);
                    c.closePath();
                    c.fill();
                } else {
                    c.beginPath();
                    c.moveTo(-0.55, -84);
                    c.lineTo(0.55, -84);
                    c.lineTo(2.7, 15);
                    c.lineTo(-2.7, 15);
                    c.closePath();
                    c.fill();
                    c.shadowBlur = 0;
                    c.shadowOffsetY = 0;
                    c.beginPath();
                    c.moveTo(0, -83);
                    c.lineTo(0.45, -83);
                    c.lineTo(1.9, 14);
                    c.lineTo(0, 14);
                    c.fillStyle = 'rgba(255,255,255,.22)';
                    c.fill();
                }
                c.restore();
            }
        }
        if (!arc) {
            disk(c, 8.3, '#050507', 0.8);
            disk(
                c,
                7.9,
                gradient(c.createLinearGradient(-3, -8, 3, 8), ['#a5a7aa', '#52545a', '#202125', '#5d5f62'])
            );
            disk(c, 6.65, gradient(c.createLinearGradient(2, -6, -2, 6), ['#28292f', '#101114']));
        }
    }
    function readout(c, g, reading, compact, formatted) {
        const art = g.art || {},
            pro = art.pro,
            light = g.face === 'Ivory',
            arc = g.kind === 'arc',
            missing = reading.value === null;
        const ink = art.textColor || (light ? '#191a1b' : '#fff'),
            units = art.textColor || (light ? '#4e4f53' : '#dbdee3');
        const unit = g.unit.toUpperCase(),
            rpm = g.key === 'RPM' && g.max - g.min >= 2000;
        const speedLCD = pro && g.key === 'SPEED' && g.kind === 'dial';
        const d = window.DarbotDashSources.channels[g.key];
        if (compact && pro && !arc) {
            const title =
                g.label === d.name
                    ? { BOOST: 'BOOST', COOLANT_TEMP: 'WATER', OIL_PRESSURE: 'OIL', FUEL_PRESSURE: 'FUEL' }[
                          g.key
                      ] || d.short
                    : g.label;
            lettering(c, formatted, 26, 17, ink, 63, false, 700);
            c.save();
            const shifted = g.start <= -150 && g.end <= 97;
            if (shifted) c.translate(45, -22);
            lettering(c, title.toUpperCase(), 40, 10.5, ink, shifted ? 52 : 71, true, 800, 1.14);
            lettering(c, unit, 51, 8.3, units, shifted ? 48 : 64, true);
            c.restore();
        } else {
            const y = arc ? 4 : speedLCD ? 26 : compact ? 32 : 30;
            lettering(
                c,
                formatted,
                y,
                compact ? 19.5 : arc ? 26 : 19.5,
                ink,
                arc ? 82 : 76,
                false,
                700,
                1.02
            );
            if (rpm) lettering(c, '× 1000', pro ? y + 22 : arc ? -42 : -46, 6.4, units, 48, true, 600);
            lettering(
                c,
                unit,
                speedLCD ? 78 : y + (compact ? 16 : 15),
                compact ? 10 : 7.2,
                units,
                70,
                true,
                700,
                1.09
            );
        }
        if (missing || reading.outside)
            lettering(
                c,
                missing ? reading.state.toUpperCase().replaceAll('_', ' ') : 'OFF SCALE',
                arc ? 33 : speedLCD ? 37 : g.start <= -150 && g.end <= 97 ? 46 : 67,
                compact ? 8.8 : speedLCD ? 6 : 7.5,
                light ? '#933700' : '#ffae79',
                82,
                false,
                700
            );
    }
    function moduleLayer(c, g, reading, fraction, formatted, layer) {
        const ratio = (g.h / g.w) * 200;
        const art = g.art || {},
            missing = reading.value === null,
            led = g.kind === 'shift',
            bar = g.kind === 'bar';
        const lcd = g.key === 'ODOMETER' && g.kind === 'digital';
        const pod = g.kind === 'lamp' && art.pro;
        const mark = missing
            ? reading.state.toUpperCase().replaceAll('_', ' ')
            : formatted + (g.unit === 'gear' ? '' : ' ' + g.unit);
        if (layer === 'case') {
            if (pod) {
                disk(c, ratio * 0.49, art.rimColor || '#19191a');
                disk(c, ratio * 0.465, art.faceColor || '#49494a');
                return;
            }
            box(c, -99, -ratio / 2 + 1, 198, ratio - 2, Math.min(10, ratio / 4), '#060709');
            box(
                c,
                -98,
                -ratio / 2 + 2,
                196,
                ratio - 4,
                Math.min(9, ratio / 4),
                art.rimColor || (lcd ? '#7e8b54' : '#55575b')
            );
            box(
                c,
                -97,
                -ratio / 2 + 3,
                194,
                ratio - 6,
                Math.min(8, ratio / 5),
                art.faceColor || (lcd ? '#a6ba77' : '#101115')
            );
            return;
        }
        if (led || bar) {
            const count = art.segments || (led ? 16 : 24),
                step = 180 / count,
                h = led ? ratio * 0.44 : ratio * 0.25;
            if (layer === 'scale' || layer === 'needle') {
                for (let i = 0; i < count; i++) {
                    const active = !missing && fraction >= (i + 1) / count - 1e-8;
                    if (layer === 'needle' && !active) continue;
                    const color =
                        (i + 1) / count >= (g.warn - g.min) / (g.max - g.min)
                            ? art.zoneColor || '#ff3d2c'
                            : g.color;
                    box(
                        c,
                        -90 + i * step,
                        led ? -h / 2 : ratio * 0.055,
                        step - 1.6,
                        h,
                        1.2,
                        layer === 'needle' ? color : art.tickColor || '#33363b'
                    );
                }
            }
            if (led && missing && layer === 'readout') {
                box(c, -45, -ratio * 0.31, 90, ratio * 0.62, 1, '#101115');
                lettering(c, mark, 0, ratio * 0.38, '#fabe8b', 84);
            }
            if (bar && layer === 'readout')
                lettering(
                    c,
                    g.label.toUpperCase() + '   ' + mark,
                    -ratio * 0.19,
                    ratio * 0.23,
                    art.textColor || '#fff',
                    170
                );
        } else if (g.kind === 'lamp') {
            if (layer === 'needle')
                disk(
                    c,
                    ratio * (pod ? 0.44 : 0.23),
                    missing ? '#59595c' : reading.value >= g.warn ? g.color : pod ? '#414143' : '#292b30',
                    pod ? 0 : -ratio * 0.12
                );
            if (layer === 'readout' && (!pod || missing))
                lettering(
                    c,
                    missing ? mark : g.label.toUpperCase(),
                    pod ? 0 : ratio * 0.26,
                    ratio * 0.14,
                    art.textColor || '#fff',
                    pod ? 114 : 158
                );
        } else if (lcd) {
            if (layer === 'scale') {
                box(c, -96, -1, 192, 2, 0, art.tickColor || '#7f945d');
                lettering(
                    c,
                    g.label.toUpperCase(),
                    -ratio * 0.2,
                    ratio * 0.17,
                    art.textColor || '#304025',
                    165
                );
            }
            if (layer === 'readout')
                lettering(c, mark, ratio * 0.2, ratio * 0.29, art.textColor || '#25301a', 171);
        } else {
            if (layer === 'scale')
                lettering(
                    c,
                    g.label.toUpperCase(),
                    -ratio * 0.21,
                    ratio * 0.21,
                    art.textColor || '#c4c9d1',
                    172
                );
            if (layer === 'readout')
                lettering(c, mark, ratio * 0.12, ratio * 0.38, missing ? '#fabe8b' : g.color, 166);
        }
    }
    const passes = ['case', 'scale', 'needle', 'readout'];
    // Layers use independent canvases in the assembly viewer. Reading coordinates always come
    // directly from the current sample. Phase controls decorative effects exclusively.
    function draw(canvas, g, reading, options = {}) {
        const c = canvas.getContext('2d'),
            d = window.DarbotDashSources.channels[g.key],
            art = g.art || {};
        const layer = options.layer || 'all',
            all = layer === 'all',
            compact = g.w < 290;
        const dial = g.kind === 'dial' || g.kind === 'arc';
        if (!Number.isFinite(reading?.value))
            reading = { value: null, state: reading?.state || 'unavailable' };
        const missing = reading.value === null;
        const fraction = missing ? 0 : clamp((reading.value - g.min) / (g.max - g.min));
        const formatted = missing ? '—' : reading.value.toFixed(d.decimals);
        const motion = options.motion ?? window.DarbotGaugeBuilder?.needsFrame(g);
        const phase = motion
            ? (1 - Math.cos((TAU * (options.timeMs ?? performance.now())) / ((art.period || 4) * 1000))) / 2
            : 0;
        const morph = motion && dial && art.morph && art.morph !== 'none' && art.morph !== art.shape;
        c.resetTransform();
        c.clearRect(0, 0, canvas.width, canvas.height);
        c.translate(canvas.width / 2, canvas.height / 2);
        c.scale(canvas.width / 200, canvas.width / 200);
        const path = dial ? contour(art, phase) : null;
        // A translucent guide identifies each separate physical plane in assembly view.
        if (!all && layer !== 'case' && options.guide) {
            const plate = { scale: '#94caff', needle: g.color, readout: '#bac9df' }[layer];
            c.save();
            c.lineWidth = 0.72;
            c.strokeStyle = plate + 'cc';
            c.fillStyle = plate + '10';
            if (dial && path) {
                c.scale(98, 98);
                c.lineWidth = 0.72 / 98;
                c.fill(path);
                c.stroke(path);
            } else {
                c.beginPath();
                const h = (g.h / g.w) * 200;
                if (dial) c.arc(0, 0, 98, 0, TAU);
                else if (g.kind === 'lamp' && art.pro) c.arc(0, 0, h * 0.49, 0, TAU);
                else c.roundRect(-98, -h / 2 + 2, 196, h - 4, 5);
                c.fill();
                c.stroke();
            }
            c.restore();
        }
        if (dial && (all || layer === 'case') && morph) dialCase(c, g, path);
        if (dial && (all || layer === 'scale' || (layer === 'case' && !morph))) {
            const stamp = JSON.stringify([
                canvas.width,
                layer,
                g.kind,
                g.key,
                g.label,
                g.start,
                g.end,
                g.min,
                g.max,
                g.face,
                g.warn,
                compact,
                art,
                !!morph
            ]);
            let entry = cache.get(canvas);
            if (!entry || entry.stamp !== stamp) {
                const face = document.createElement('canvas');
                face.width = face.height = canvas.width;
                const ctx = face.getContext('2d');
                ctx.translate(face.width / 2, face.height / 2);
                ctx.scale(face.width / 200, face.width / 200);
                if (!morph && layer !== 'scale') dialCase(ctx, g, path);
                if (layer !== 'case') scaleMarks(ctx, g, compact);
                entry = { face, stamp };
                cache.set(canvas, entry);
            }
            c.drawImage(entry.face, -100, -100, 200, 200);
        }
        if (!dial)
            for (const part of all ? passes : [layer]) moduleLayer(c, g, reading, fraction, formatted, part);
        if (dial && (all || layer === 'needle')) pointer(c, g, reading, fraction);
        if (dial && (all || layer === 'readout'))
            readout(
                c,
                g,
                { ...reading, outside: !missing && (reading.value < g.min || reading.value > g.max) },
                compact,
                formatted
            );
        if ((all || layer === 'needle') && art.effect === 'pulse' && !missing) {
            c.save();
            c.globalAlpha = 0.14 + 0.65 * phase;
            c.strokeStyle = g.color;
            if (dial) {
                if (path) {
                    c.scale(95, 95);
                    c.lineWidth = 1.9 / 95;
                    c.stroke(path);
                } else ring(c, 95, 0, 360, 1.9, g.color);
            } else {
                const ratio = (g.h / g.w) * 200;
                c.lineWidth = 1.8;
                c.beginPath();
                if (g.kind === 'lamp' && art.pro) c.arc(0, 0, ratio * 0.475, 0, TAU);
                else c.roundRect(-96, -ratio / 2 + 4, 192, ratio - 8, 6);
                c.stroke();
            }
            c.restore();
        }
    }
    // A 2x2 twill tile, rendered at sub-pixel scale on the instrument panel.
    function weave(tile = false) {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 64;
        const c = canvas.getContext('2d');
        for (let y = 0; y < 8; y++)
            for (let x = 0; x < 8; x++) {
                const n = (x + y) % 4,
                    warp = n < 2;
                c.save();
                c.translate(8 * x + 4, 8 * y + 4);
                if (!warp) c.rotate(-Math.PI / 2);
                const stops = warp
                    ? ['#1e1f21', '#444547', '#5b5c5e', '#393a3c', '#2b2c2f']
                    : ['#161718', '#25262a', '#303134', '#292a2d', '#18191a'];
                c.fillStyle = gradient(c.createLinearGradient(-4, 0, 4, 0), stops);
                c.fillRect(-4, -4, 8, 8);
                c.fillStyle = 'rgba(0,0,0,.24)';
                for (let i = -4; i < 4; i += 2) c.fillRect(i, -4, 1, 8);
                const shadow = c.createLinearGradient(0, -4, 0, 4);
                shadow.addColorStop(n % 2 ? 1 : 0, 'rgba(0,0,0,.50)');
                shadow.addColorStop(n % 2 ? 0 : 1, 'rgba(0,0,0,0)');
                c.fillStyle = shadow;
                c.fillRect(-4, -4, 8, 8);
                c.restore();
            }
        return tile ? canvas : canvas.toDataURL();
    }
    window.DarbotDialArt = { draw, weave, divisions: divisionCount };
})();
