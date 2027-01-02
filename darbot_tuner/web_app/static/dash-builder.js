// Gauge Builder works on a private copy. Only Apply or Save preset can leave the dialog.
(function () {
    'use strict';
    const shapes = {
        round: 'Round',
        squircle: 'Soft square',
        octagon: 'Octagon',
        shield: 'Shield',
        square: 'Square',
        capsule: 'D-shape'
    };
    const pointers = { blade: 'Blade', pin: 'Pin', arrow: 'Arrow' };
    const markers = { line: 'Lines', dots: 'Dots', major: 'Majors only' };
    const effects = { none: 'Off', pulse: 'Pulse bezel' };
    const enums = {
        shape: shapes,
        morph: { none: 'None', ...shapes },
        pointer: pointers,
        markers,
        effect: effects
    };
    const ranges = {
        width: [50, 200],
        length: [55, 102],
        divisions: [2, 16],
        minor: [1, 10],
        segments: [4, 48],
        numberSize: [65, 125],
        period: [2, 12]
    };
    const colors = ['faceColor', 'textColor', 'tickColor', 'rimColor', 'zoneColor'];
    const isDial = (g) => g.kind === 'dial' || g.kind === 'arc';
    const isColor = (s) => typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s);
    const reduced = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    function validateArt(raw) {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw))
            throw new Error('Expected a gauge appearance object.');
        const clean = {};
        for (const [key, value] of Object.entries(raw)) {
            const valid = Object.hasOwn(enums, key)
                ? typeof value === 'string' && Object.hasOwn(enums[key], value)
                : Object.hasOwn(ranges, key)
                  ? Number.isInteger(value) && value >= ranges[key][0] && value <= ranges[key][1]
                  : colors.includes(key)
                    ? isColor(value)
                    : ['pro', 'numbers'].includes(key)
                      ? typeof value === 'boolean'
                      : false;
            if (!valid) throw new Error('Unsupported gauge style or out-of-range setting.');
            clean[key] = value;
        }
        return clean;
    }
    function needsFrame(g) {
        const a = g?.art;
        return Boolean(
            a &&
                (a.effect === 'pulse' ||
                    (isDial(g) && a.morph && a.morph !== 'none' && a.morph !== (a.shape || 'round'))) &&
                !reduced()
        );
    }
    const icons = {
        dial: 'M4 18A10 10 0 1 1 20 18ZM12 13l5-6M6 12h1M8 7l.7 1M12 5v1M17 12h1',
        layers: 'm2 7 10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5',
        flip: 'M2 6h9v12H2zM15 6h7v12h-7M5 3h14l-2-2M19 21H5l2 2',
        undo: 'M8 4 3 9l5 5M3 9h11a6 6 0 0 1 0 12h-3',
        redo: 'M16 4l5 5-5 5m5-5H10a6 6 0 0 0 0 12h3',
        reset: 'M4 11a8 8 0 1 1 1 6M4 5v6h6',
        close: 'M6 6l12 12M18 6 6 18',
        play: 'M7 4l12 8-12 8Z',
        pause: 'M8 4v16M16 4v16',
        save: 'M6 3h12v18l-6-4-6 4Z',
        apply: 'M4 12l5 5L20 6'
    };
    function icon(id) {
        return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${icons[id]}"/></svg>`;
    }
    const escape = (value) =>
        String(value).replace(
            /[&<>"']/g,
            (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
        );
    const button = (name, label, symbol = '', iconOnly = false) =>
        `<button type="button" data-gb="${name}" title="${label}" aria-label="${label}">${symbol ? icon(symbol) : ''}${iconOnly ? '' : `<span>${label}</span>`}</button>`;
    const choice = (
        key,
        label,
        values,
        current
    ) => `<label>${label}<select data-gb-field="${key}" ${Object.keys(values).length === 1 ? 'disabled' : ''}>
        ${Object.entries(values)
            .map(
                ([k, v]) =>
                    `<option value="${escape(k)}" ${current === k ? 'selected' : ''}>${escape(v)}</option>`
            )
            .join('')}</select></label>`;
    const range = (
        key,
        label,
        value,
        unit = ''
    ) => `<label class="gb-range">${label}<output>${value}${unit}</output>
        <input type="range" data-gb-field="${key}" data-suffix="${unit}" min="${ranges[key][0]}" max="${ranges[key][1]}" value="${value}"></label>`;
    const color = (key, label, value) =>
        `<label>${label}<input type="color" data-gb-field="${key}" value="${value}"></label>`;
    const field = (key, label, value) =>
        `<label>${label}<input data-gb-field="${key}" type="${key === 'label' ? 'text' : 'number'}" ${key === 'label' ? 'maxlength="32"' : 'step="any"'} value="${escape(value)}"></label>`;
    const themes = [
        ['Carbon', 'Carbon', '#ff4e24', {}],
        [
            'Ice',
            'Stealth',
            '#4ae2ff',
            {
                faceColor: '#0c1723',
                rimColor: '#497388',
                tickColor: '#54d5ff',
                textColor: '#ddf9ff',
                pointer: 'pin'
            }
        ],
        [
            'Heritage',
            'Ivory',
            '#b2371f',
            {
                faceColor: '#efe1bf',
                textColor: '#28201b',
                tickColor: '#643e1c',
                rimColor: '#a47b48',
                pointer: 'arrow'
            }
        ],
        [
            'Circuit',
            'Stealth',
            '#f5ac3b',
            {
                faceColor: '#15171a',
                tickColor: '#ffb740',
                zoneColor: '#ff583b',
                shape: 'octagon',
                markers: 'dots'
            }
        ]
    ];
    function open({ root, gauge, onApply, onSave }) {
        if (root.querySelector('.gb-modal[open]')) return;
        const { make, bind, fit, styles, types, clamp, round } = window.DarbotDashLayout;
        const { channels, convert } = window.DarbotDashSources;
        const { draw } = window.DarbotDialArt;
        const initial = structuredClone(gauge || make('new', 'RPM', 640, 240, 368));
        if (initial.art) initial.art = validateArt(initial.art);
        let draft = structuredClone(initial),
            tab = 'face',
            mode = 'preview',
            value = 0.425,
            playing = false,
            animation = 0,
            tickTime = 0,
            angle = 0,
            clock = 0,
            paused = false;
        let history = [],
            redo = [],
            pending = null,
            toastTimer;
        const modal = document.createElement('dialog');
        modal.className = 'gb-modal';
        modal.setAttribute('aria-label', 'Darbot Gauge Builder');
        modal.innerHTML = `<div class="gb-heading"><b>Darbot Gauge Builder</b><div class="gb-space"></div>
            ${button('undo', 'Undo', 'undo', true)}${button('redo', 'Redo', 'redo', true)}${button('reset', 'Reset', 'reset')}
            ${button('close', 'Close builder', 'close', true)}</div>
          <div class="gb-stage">
            <div class="gb-tools"><div class="gb-switch">${button('preview', 'Preview', 'dial')}${button('layers', 'Layers', 'layers')}${button('flip', 'Flip card', 'flip')}</div>
                <strong>Simulation</strong></div>
            <div class="gb-studio"><div class="gb-assembly">
            <canvas data-gb-plane="all" role="img"></canvas>
            ${['case', 'scale', 'needle', 'readout'].map((part, i) => `<canvas aria-hidden="true" data-gb-plane="${part}" style="--depth:${i - 1.5}"></canvas>`).join('')}
            </div>
            <div class="gb-info" hidden><b></b><dl></dl></div>
            <div class="gb-depth" hidden><label>Separation <input type="range" min="0" max="100" value="85" data-gb-separate></label>
                <label>Orbit <input type="range" min="-70" max="70" value="-30" data-gb-orbit></label></div>
            <div class="gb-layer-keys" hidden></div>
            </div>
            <div class="gb-sweep">${button('sweep', 'Run sweep', 'play')}<input data-gb-sweep type="range" aria-label="Simulated scale position" min="0" max="1000" value="425"><output></output></div>
            <div class="gb-themes">${themes.map(([title], i) => `<button type="button" data-gb="theme-${i}" title="Apply ${title} colors"><canvas width="96" height="96"></canvas>${title}</button>`).join('')}</div>
          </div>
          <div class="gb-sidebar"><div class="gb-tabs">${button('face', 'Face')}${button('scale', 'Scale')}${button('motion', 'Motion')}</div><div class="gb-fields"></div></div>
          <div class="gb-footer"><span class="gb-status" role="status"></span><div class="gb-space"></div>${button('save', 'Save preset', 'save')}${button('apply', gauge ? 'Apply gauge' : 'Add gauge', 'apply')}</div>`;
        root.appendChild(modal);
        const $ = (s) => modal.querySelector(s),
            $$ = (s) => Array.from(modal.querySelectorAll(s)),
            by = (id) => $('[data-gb="' + id + '"]');
        const area = $('.gb-studio'),
            assembly = $('.gb-assembly'),
            panel = $('.gb-fields');
        function status(msg) {
            clearTimeout(toastTimer);
            $('.gb-status').textContent = msg || '';
            if (msg) toastTimer = setTimeout(() => status(''), 3500);
        }
        function displayFields() {
            const g = draft,
                a = g.art || {},
                d = channels[g.key],
                dial = isDial(g);
            const fields = (keys) => keys.map(([key, label]) => field(key, label, g[key])).join('');
            for (const t of ['face', 'scale', 'motion'])
                by(t).setAttribute('aria-pressed', String(t === tab));
            if (tab === 'face') {
                panel.innerHTML = `<div class="gb-pair">${choice('kind', 'Instrument', types, g.kind)}${choice('key', 'Channel', Object.fromEntries(Object.entries(channels).map(([k, v]) => [k, v.name])), g.key)}</div>
                    ${field('label', 'Name', g.label)}
                    ${
                        dial
                            ? `<hr><div class="gb-pair">${choice('shape', 'Outline', shapes, a.shape || 'round')}
                    ${choice('face', 'Face finish', Object.fromEntries(styles.map((s) => [s, s])), g.face)}</div>`
                            : ''
                    }
                    <div class="gb-colors">${color('color', g.kind === 'dial' ? 'Needle' : 'Accent', g.color)}
                    ${color('faceColor', 'Face', a.faceColor || (g.face === 'Ivory' ? '#efe1bf' : '#1c1d21'))}
                    ${color('rimColor', 'Bezel', a.rimColor || '#56585d')}
                    ${color('textColor', 'Text', a.textColor || (g.face === 'Ivory' ? '#242228' : '#f7f7f8'))}
                    ${dial || ['shift', 'bar'].includes(g.kind) ? color('tickColor', 'Ticks', a.tickColor || '#c3c7cb') : ''}</div>
                    ${button('colors', 'Reset face colors', 'reset')}
                    ${g.kind === 'dial' ? `<hr>${choice('pointer', 'Needle profile', pointers, a.pointer || 'blade')}${range('width', 'Needle width', a.width || 100, '%')}${range('length', 'Needle length', a.length || 100, '%')}` : ''}`;
            } else if (tab === 'scale') {
                panel.innerHTML = `<div class="gb-pair">${choice('unit', 'Display unit', Object.fromEntries(d.units.map((u) => [u, u])), g.unit)}${field('w', dial ? 'Diameter · px' : 'Width · px', g.w)}
                    ${fields([
                        ['min', 'Minimum'],
                        ['max', 'Maximum']
                    ])}
                    ${
                        dial
                            ? fields([
                                  ['start', 'Start angle · °'],
                                  ['end', 'End angle · °']
                              ])
                            : ''
                    }</div>
                    ${
                        g.kind === 'digital'
                            ? ''
                            : `<div class="gb-pair">${field('warn', g.kind === 'lamp' ? 'Light on at' : 'Red zone start', g.warn)}
                    ${g.kind === 'lamp' ? color('color', 'Light color', g.color) : color('zoneColor', 'Red zone color', a.zoneColor || '#ff5240')}</div>`
                    }
                    ${
                        dial
                            ? `<hr><div class="gb-pair">${choice('markers', 'Tick style', markers, a.markers || 'line')}
                    ${choice('numbers', 'Numerals', { yes: 'Show', no: 'Hide' }, a.numbers === false ? 'no' : 'yes')}</div>
                    ${range('divisions', 'Major divisions', a.divisions || window.DarbotDialArt.divisions(g))}
                    ${range('minor', 'Minor divisions', a.minor || (a.pro && g.w < 290 ? 4 : 5))}${range('numberSize', 'Numeral size', a.numberSize || 100, '%')}`
                            : ''
                    }
                    ${['bar', 'shift'].includes(g.kind) ? range('segments', 'Segments', a.segments || (g.kind === 'bar' ? 24 : 16)) : ''}
                    <p>All thresholds apply to the display only. Changes do not control vehicle systems.</p>`;
            } else {
                panel.innerHTML = `<h3>Appearance in motion</h3>${choice('effect', 'Accent animation', effects, a.effect || 'none')}
                    ${dial ? choice('morph', 'Morph outline to', enums.morph, a.morph || 'none') : ''}
                    ${range('period', 'Cycle duration', a.period || 4, ' s')}
                    ${button('pauseArt', paused ? 'Resume effects' : 'Pause effects', paused ? 'play' : 'pause')}
                    <p>${reduced() ? 'Reduced motion is enabled on this device. Decorative animation is paused.' : 'Motion changes the bezel only. Each reading keeps its original value.'}</p>
                    <hr><h3>Assembly</h3><p>Separate the case, scale, indicator and readout. Adjust the layer distance and orbit in the preview.</p>
                    ${button('assembly', mode === 'layers' ? 'Return to face' : 'Show layers', 'layers')}`;
                by('pauseArt').disabled = reduced();
            }
        }
        function withTheme(index) {
            const [, face, color, style] = themes[index];
            const art = { ...draft.art };
            for (const name of colors) delete art[name];
            return { ...draft, face, color, art: { ...art, ...style } };
        }
        function thumbnails() {
            $$('.gb-themes canvas').forEach((c, i) => {
                const g = withTheme(i);
                const dial = {
                    ...g,
                    kind: 'dial',
                    key: 'RPM',
                    label: channels.RPM.name,
                    w: 224,
                    h: 224,
                    unit: 'rpm',
                    min: 0,
                    max: 8000,
                    warn: 6500
                };
                draw(c, dial, { value: 4600, state: 'simulated' }, { motion: false });
            });
        }
        function flipCard() {
            const g = draft,
                d = channels[g.key],
                a = g.art || {};
            $('.gb-info b').textContent = g.label;
            const fields = [
                ['Instrument', types[g.kind]],
                ['Channel', g.key],
                ['Native binding', d.nativePath || 'No verified binding'],
                ['Display range', g.min + ' – ' + g.max + ' ' + g.unit],
                ['Dimensions', g.w + ' × ' + g.h + ' px'],
                ['Outline', isDial(g) ? shapes[a.shape || 'round'] : 'Panel'],
                ['Threshold', g.warn + ' ' + g.unit],
                ['Preview', 'Simulation only']
            ];
            $('.gb-info dl').innerHTML = fields
                .map(([k, v]) => `<dt>${k}</dt><dd>${escape(v)}</dd>`)
                .join('');
        }
        function sizePreview() {
            const layers = mode === 'layers',
                ratio = draft.h / draft.w;
            const h = area.clientHeight - (layers ? 52 : 0),
                w = area.clientWidth;
            const width = layers
                ? Math.min(w * 0.67, (h * 0.68) / Math.max(0.65, ratio))
                : Math.min(w * 0.83, (h * 0.89) / ratio);
            assembly.style.width = Math.max(1, width) + 'px';
            assembly.style.height = Math.max(1, width * ratio) + 'px';
            const pixels = clamp(Math.ceil(width * (window.devicePixelRatio || 1) * 1.5), 120, 1200);
            for (const canvas of $$('[data-gb-plane]')) {
                const visible = layers ? canvas.dataset.gbPlane !== 'all' : canvas.dataset.gbPlane === 'all';
                if (!visible) continue;
                if (canvas.width !== pixels) canvas.width = pixels;
                if (canvas.height !== Math.round(pixels * ratio)) canvas.height = Math.round(pixels * ratio);
            }
            const depth = (Number($('[data-gb-separate]').value) * Math.min(w, h)) / 555;
            assembly.style.setProperty('--gb-distance', depth + 'px');
            assembly.style.setProperty('--gb-orbit', $('[data-gb-orbit]').value + 'deg');
        }
        function render() {
            const g = draft,
                d = channels[g.key];
            const sample = { value: g.min + value * (g.max - g.min), state: 'simulated' };
            const mark = sample.value.toFixed(d.decimals) + ' ' + g.unit;
            $('.gb-sweep output').textContent = mark;
            $('[data-gb-sweep]').value = Math.round(value * 1000);
            const options = { motion: needsFrame(g), timeMs: clock, guide: mode === 'layers' };
            if (mode !== 'flip') {
                for (const c of $$('canvas[data-gb-plane]')) {
                    const layer = c.dataset.gbPlane;
                    if ((mode === 'preview') !== (layer === 'all')) continue;
                    c.setAttribute('aria-label', g.label + ' · ' + mark + ' · simulation');
                    draw(c, g, sample, { ...options, layer });
                }
            }
            if (!animation && (playing || (options.motion && !paused && mode !== 'flip')))
                animation = requestAnimationFrame(tick);
        }
        function tick(now) {
            animation = 0;
            if (!modal.open || !modal.isConnected) return;
            const delta = Math.min(80, Math.max(0, now - tickTime));
            tickTime = now;
            if (!paused) clock += delta;
            if (playing) {
                angle = (angle + delta / 3600) % 2;
                value = 1 - Math.abs(1 - angle);
            }
            render();
        }
        function show(next) {
            mode = next;
            modal.dataset.gbMode = next;
            for (const k of ['preview', 'layers', 'flip'])
                by(k).setAttribute('aria-pressed', String(next === k));
            $('.gb-info').hidden = next !== 'flip';
            $('.gb-depth').hidden = next !== 'layers';
            $('.gb-layer-keys').hidden = next !== 'layers';
            if (next === 'layers') layerControls();
            if (next === 'flip') flipCard();
            if (tab === 'motion') displayFields();
            sizePreview();
            render();
        }
        function layerControls() {
            const group = $('.gb-layer-keys');
            const labels = { readout: 'Readout', needle: 'Indicator', scale: 'Scale', case: 'Housing' };
            const shown = {
                readout: draft.kind !== 'shift',
                needle: draft.kind !== 'digital',
                scale: draft.kind !== 'lamp',
                case: true
            };
            group.replaceChildren();
            for (const [id, title] of Object.entries(labels)) {
                const target = $('[data-gb-plane="' + id + '"]');
                target.hidden = !shown[id];
                if (!shown[id]) continue;
                const control = document.createElement('button');
                control.type = 'button';
                control.setAttribute('aria-pressed', 'true');
                control.textContent = title;
                control.addEventListener('click', () => {
                    target.hidden = !target.hidden;
                    control.setAttribute('aria-pressed', String(!target.hidden));
                });
                group.append(control);
            }
        }
        function refresh() {
            if (mode === 'layers') layerControls();
            const scroll = panel.scrollTop;
            displayFields();
            panel.scrollTop = scroll;
            by('undo').disabled = !history.length;
            by('redo').disabled = !redo.length;
            if (mode === 'flip') flipCard();
            sizePreview();
            render();
            thumbnails();
        }
        function remember(before) {
            if (JSON.stringify(before) === JSON.stringify(draft)) return;
            history.push(before);
            if (history.length > 60) history.shift();
            redo.length = 0;
            by('undo').disabled = false;
            by('redo').disabled = true;
        }
        function applyEdit(el) {
            const key = el.dataset.gbField,
                v = el.value.trim(),
                g = draft;
            if (key === 'key') {
                bind(g, v);
                if (g.art) delete g.art.divisions;
            } else if (key === 'unit') {
                for (const k of ['min', 'max', 'warn']) {
                    const x = convert(g[k], g.unit, v);
                    if (!Number.isFinite(x)) throw new Error('Incompatible units.');
                    g[k] = round(x);
                }
                g.unit = v;
            } else if (['label', 'kind', 'face', 'color'].includes(key)) {
                if (!v || v.length > 32 || /\p{Cc}/u.test(v))
                    throw new Error('Use a label from 1 to 32 characters.');
                g[key] = v;
                if (key === 'face' && g.art) delete g.art.faceColor;
            } else if (['w', 'min', 'max', 'warn', 'start', 'end'].includes(key)) {
                const n = Number(v);
                if (!v || !Number.isFinite(n) || Math.abs(n) > 1000000)
                    throw new Error('Enter a finite value within ±1,000,000.');
                g[key] = n;
                if (key === 'min' || key === 'max') g.warn = clamp(g.warn, g.min, g.max);
            } else {
                const next = Object.hasOwn(ranges, key) ? Number(v) : key === 'numbers' ? v === 'yes' : v;
                g.art = validateArt({ ...g.art, [key]: next });
            }
            if (g.min >= g.max || g.warn < g.min || g.warn > g.max)
                throw new Error('Check the range and threshold.');
            if (g.start < -165 || g.end > 165 || g.end - g.start < 45)
                throw new Error('Use a sweep ≥ 45° inside ±165°.');
            if (g.w <= 0) throw new Error('Enter a positive width.');
            fit(g);
        }
        function handle(el, final) {
            const before = pending || structuredClone(draft);
            try {
                applyEdit(el);
                status('');
                if (el.type === 'range')
                    el.parentElement.querySelector('output').textContent = el.value + el.dataset.suffix;
                if (!final) {
                    pending = before;
                    render();
                    if (mode === 'flip') flipCard();
                    return;
                }
                pending = null;
                remember(before);
                if (['key', 'kind', 'unit', 'face'].includes(el.dataset.gbField)) refresh();
                else {
                    if (el.type === 'number' || el.type === 'text') el.value = draft[el.dataset.gbField];
                    const warn = $('[data-gb-field="warn"]');
                    if (warn) warn.value = draft.warn;
                    sizePreview();
                    render();
                    if (mode === 'flip') flipCard();
                    thumbnails();
                }
            } catch (err) {
                pending = null;
                draft = before;
                refresh();
                status(err.message);
            }
        }
        function stopSweep() {
            playing = false;
            by('sweep').innerHTML = icon('play') + '<span>Run sweep</span>';
            by('sweep').setAttribute('aria-label', 'Run sweep');
            by('sweep').title = 'Run sweep';
        }
        function close() {
            cancelAnimationFrame(animation);
            clearTimeout(toastTimer);
            observer.disconnect();
            modal.close();
            modal.remove();
        }
        modal.addEventListener('keydown', (e) => {
            e.stopPropagation();
            const k = e.key.toLowerCase();
            if (k === 'escape') {
                e.preventDefault();
                close();
                return;
            }
            if (k === 'enter' && e.target.matches('input')) {
                e.preventDefault();
                e.target.blur();
            }
            if ((e.ctrlKey || e.metaKey) && k === 's') {
                e.preventDefault();
                e.target.blur();
                by('save').click();
            }
        });
        modal.addEventListener('cancel', (e) => {
            e.preventDefault();
            close();
        });
        modal.addEventListener('input', (e) => {
            const el = e.target;
            if (el.hasAttribute('data-gb-sweep')) {
                stopSweep();
                value = Number(el.value) / 1000;
                render();
            } else if (el.hasAttribute('data-gb-separate') || el.hasAttribute('data-gb-orbit')) sizePreview();
            else if (el.dataset.gbField && ['range', 'color'].includes(el.type)) handle(el, false);
        });
        modal.addEventListener('change', (e) => {
            e.stopPropagation();
            if (e.target.dataset.gbField) handle(e.target, true);
        });
        modal.addEventListener('click', (e) => {
            e.stopPropagation();
            const action = e.target.closest('button')?.dataset.gb;
            if (!action) return;
            if (action === 'close') return close();
            if (action === 'save' || action === 'apply') {
                const fn = action === 'save' ? onSave : onApply;
                try {
                    const result = fn(structuredClone(draft));
                    if (result === false) {
                        status('No space available. Remove an item first.');
                        return;
                    }
                    if (action === 'apply') close();
                    else status('Saved to presets.');
                } catch {
                    status('Unable to save. Check the gauge settings.');
                }
                return;
            }
            if (action === 'undo' || action === 'redo') {
                const [from, to] = action === 'undo' ? [history, redo] : [redo, history];
                if (from.length) {
                    to.push(draft);
                    draft = from.pop();
                    refresh();
                }
                return;
            }
            if (['preview', 'layers', 'flip'].includes(action)) return show(action);
            if (['face', 'scale', 'motion'].includes(action)) {
                tab = action;
                displayFields();
                panel.scrollTop = 0;
                return;
            }
            if (action === 'assembly') return show(mode === 'layers' ? 'preview' : 'layers');
            if (action === 'pauseArt') {
                paused = !paused;
                displayFields();
                render();
                return;
            }
            if (action === 'sweep') {
                if (playing) {
                    stopSweep();
                    return;
                }
                angle = value;
                playing = true;
                tickTime = performance.now();
                by('sweep').innerHTML = icon('pause') + '<span>Pause</span>';
                by('sweep').setAttribute('aria-label', 'Pause sweep');
                by('sweep').title = 'Pause sweep';
                render();
                return;
            }
            const before = structuredClone(draft);
            if (action === 'reset') {
                draft = structuredClone(initial);
                clock = 0;
                stopSweep();
                value = 0.425;
            }
            if (action === 'colors' && draft.art) for (const key of colors) delete draft.art[key];
            if (action.startsWith('theme-')) draft = withTheme(Number(action.slice(6)));
            remember(before);
            refresh();
        });
        const observer = new ResizeObserver(() => {
            if (modal.open) {
                sizePreview();
                render();
            }
        });
        by('save').disabled = typeof onSave !== 'function';
        by('apply').disabled = typeof onApply !== 'function';
        modal.showModal();
        observer.observe(area);
        show('preview');
        refresh();
        by('preview').focus({ preventScroll: true });
    }
    window.DarbotGaugeBuilder = Object.freeze({ open, validateArt, needsFrame });
})();
