(function () {
    'use strict';
    const { channels, read, convert } = window.DarbotDashSources;
    const { W, H, styles, backgrounds, types, make, fit, bind, clamp, template, validated, round } =
        window.DarbotDashLayout;
    const { draw, weave } = window.DarbotDialArt;
    const offline = !!document.getElementById('standalone-dash');
    const icons = {
        undo: 'M8 4 3 9l5 5M3 9h11a6 6 0 0 1 0 12h-3',
        redo: 'M16 4l5 5-5 5m5-5H10a6 6 0 0 0 0 12h3',
        folder: 'M2 18V5a1 1 0 0 1 1-1h6l3 3h8a1 1 0 0 1 1 1v2M2 20l3-10h18l-3 10Z',
        save: 'M3 3h14l4 4v14H3ZM7 3v6h9V3M7 21v-8h10v8',
        export: 'M12 3v13m-5-5 5 5 5-5M4 15v6h16v-6',
        layout: 'M2 4h20v16H2ZM9 4v16m0-9h13',
        bg: 'M3 4h18v16H3ZM3 18l6-6 4 4 3-3 5 5M16 8a1.5 1.5 0 1 0 .01 0',
        eye: 'M1.5 12q10.5-16 21 0-10.5 16-21 0ZM15.5 12a3.5 3.5 0 1 0-7 0 3.5 3.5 0 1 0 7 0',
        hide: 'M3 3l18 18M10 5c5-1 10 3 12 7l-3 4M5 8l-3 4q5 9 14 6',
        lock: 'M5 10h14v11H5ZM8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
        unlock: 'M5 10h14v11H5ZM8 10V7a4 4 0 0 1 8 0m-4 7v3',
        plus: 'M5 12h14M12 5v14',
        minus: 'M5 12h14',
        close: 'M6 6l12 12M18 6 6 18',
        fit: 'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',
        snap: 'M4 4v10a8 8 0 0 0 16 0V4h-5v10a3 3 0 0 1-6 0V4ZM4 9h5m6 0h5',
        align: 'M4 3v18m4-15h12v4H8ZM8 14h7v4H8Z',
        duplicate: 'M8 8h13v13H8ZM4 16H3V3h13v1',
        trash: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7',
        dial: 'M3.9 18a10 10 0 1 1 16.2 0ZM12 13l5-6M6 12h1M8 7l.7 1M12 5v1M17 12h1',
        digital: 'M2 5h20v14H2ZM6 10l1-1v6M11 9h3v3h-3v3h3M18 9v6',
        arc: 'M4 18A10 10 0 1 1 20 18M7 16a6.5 6.5 0 0 1 8-10M12 13l4-5',
        bar: 'M3 19v-5h3v5ZM10.5 19V9h3v10ZM18 19V4h3v15Z',
        lamp: 'M9 17h6l1-3a7 7 0 1 0-8 0ZM10 21h4M12 13V9',
        shift: 'M2 7h20v10H2ZM6 10v4m4-4v4m4-4v4m4-4v4',
        layers: 'm2 8 10-5 10 5-10 5ZM2 12l10 5 10-5M2 16l10 5 10-5',
        up: 'm6 15 6-6 6 6',
        down: 'm6 9 6 6 6-6',
        back: 'M20 12H4m6-6-6 6 6 6',
        tune: 'M4 7h5m4 0h7M4 17h8m4 0h4M9 4h4v6H9Zm3 10h4v6h-4z',
        play: 'M7 4l12 8-12 8Z',
        pause: 'M7 5v14M17 5v14',
        edit: 'M4 16 16 4l4 4L8 20H4ZM14 6l4 4',
        reset: 'M4 11a8 8 0 1 1 1 6M4 5v6h6',
        bookmark: 'M6 3h12v18l-6-4-6 4Z',
        check: 'M4 12l5 5L20 6',
        grid: 'M4 4h6v6H4Zm10 0h6v6h-6ZM4 14h6v6H4Zm10 0h6v6h-6Z',
        help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2l-2 2v1m0 3v.1'
    };
    const ic = (k) =>
        `<svg viewBox="0 0 24 24" fill="${k === 'play' ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${icons[k]}"/></svg>`;
    const esc = (s) =>
        String(s).replace(
            /[&<>"']/g,
            (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]
        );
    const btn = (action, icon, label = '', title = '', cls = '') =>
        `<button type="button" class="${cls}" data-action="${action}" title="${esc(title || label)}" aria-label="${esc(title || label)}">${icon ? ic(icon) : ''}${label ? `<span>${esc(label)}</span>` : ''}</button>`;
    const options = (arr, val) =>
        arr
            .map((x) => {
                const [v, t] = Array.isArray(x) ? x : [x, x];
                return `<option value="${esc(v)}" ${val === v ? 'selected' : ''}>${esc(t)}</option>`;
            })
            .join('');
    const menu = (id, icon, name, values) =>
        `<label class="menu">${ic(icon)}<span>${name}</span>${ic('down')}<select id="${id}" aria-label="${name}"><option value="" disabled selected>${name}</option>${options(values)}</select></label>`;
    const templates = [
        'Pro Dash',
        'Carbon twin',
        'OBD essentials',
        'Raptor trail',
        'Track digital',
        'Wheel & transmission',
        'Dynamics',
        'Blank canvas'
    ];
    const colors = ['#ff4e24', '#ffac36', '#f3f5fa', '#41c8ff', '#8492ff', '#ed567e'];
    const storageKey = 'darbot.dashDesigner.v1';
    const probes = new Map();
    let model = template(templates[0]),
        selection = ['rpm'],
        library = 'library',
        face = 'Carbon',
        seq = 0;
    const selected = () => selection.map((id) => model.items.find((g) => g.id === id)).filter(Boolean);
    const focus = () => selected().at(-1);
    const editable = () => selected().filter((g) => !g.locked && !g.hidden);
    const idFor = () => {
        let id;
        do {
            id = 'g' + ++seq;
        } while (model.items.some((g) => g.id === id));
        return id;
    };
    const history = [],
        redo = [],
        presets = [];
    let dialog,
        root,
        stage,
        board,
        sim = offline,
        playing = false,
        phase = 0.425,
        frame = 0,
        snapshot = null,
        mode = 'live',
        noticeTimer;
    let zoom = 1,
        scale = 1,
        pan = { x: 0, y: 0 },
        drag = null,
        space = false,
        preview = false,
        snap = 8,
        dirty = false;
    const $ = (s) => root.querySelector(s);
    const $$ = (s) => Array.from(root.querySelectorAll(s));
    const by = (a) => $('[data-action="' + a + '"]');
    function markup() {
        return `<main id="app">
        <header>
            <div class="brand"><svg class="logo" viewBox="0 0 38 28" aria-hidden="true"><path fill="#ff6b32" d="M0 25 10 3h5L5 25ZM8 25 18 3h10Q46 5 29 22Q25 25 18 25h-5l3-6h5q6 0 8-7 1-3-4-3h-4L14 25Z"/></svg><b>Darbot Tuner</b></div>
            <span class="heading">Dash Designer</span>
            <div id="project">${ic('edit')}<input id="name" aria-label="Project name" value="Carbon twin" maxlength="48"><i id="modified"></i></div>
            <div class="spacer"></div>
            <div class="actions">
            ${btn('clusters', 'layers', 'Clusters', 'Darbot Gauge Cluster')}
            ${btn('builder', 'dial', 'Gauge Builder', 'Darbot Gauge Builder')}
            ${btn('sources', 'bar', 'Sources', 'Data sources and log import')}
            ${btn('tables', 'grid', 'Tune tables', 'Offline calibration tables')}
            <i class="divider"></i>
            ${menu('layouts', 'layout', 'Layouts', templates)}
            ${menu('backgrounds', 'bg', 'Background', backgrounds)}
            <i class="divider"></i>
            ${btn('open', 'folder', 'Open', 'Open layout JSON')}
            ${btn('save', 'save', 'Save project', 'Save project locally (Ctrl+S)')}
            ${btn('export', 'export', 'Export JSON', 'Export layout JSON', 'accent')}
            ${offline ? '' : btn('close', 'close', '', 'Return to Tuner')}
            </div>
            <input id="file" hidden type="file" accept=".json,application/json">
        </header>
        <aside id="left" class="side">
            <nav>${btn('library', 'grid', 'Library')}${btn('layers', 'layers', 'Layers')}${btn('hideRails', 'close', '', 'Close library', 'mobile')}</nav>
            <div class="scroll" id="catalog"></div>
        </aside>
        <section id="center">
            <div id="tools">
                ${btn('showLibrary', 'grid', '', 'Instrument library', 'mobile')}
                ${btn('undo', 'undo', '', 'Undo (Ctrl+Z)')}${btn('redo', 'redo', '', 'Redo (Ctrl+Y)')}
                <i class="divider"></i>
                ${menu('arrange', 'align', 'Arrange', [
                    ['left', 'Align left'],
                    ['center', 'Center horizontally'],
                    ['right', 'Align right'],
                    ['top', 'Align top'],
                    ['middle', 'Center vertically'],
                    ['bottom', 'Align bottom'],
                    ['match', 'Match size'],
                    ['row', 'Distribute horizontally'],
                    ['col', 'Distribute vertically'],
                    ['front', 'Bring to front'],
                    ['back', 'Send to back']
                ])}
                ${btn('snap', 'snap', 'Snap', 'Toggle snapping (G)')}
                <select aria-label="Grid interval" id="step">${options(
                    [4, 8, 16, 32].map((v) => [v, v + ' px']),
                    8
                )}</select>
                <div class="spacer"></div>
                ${btn('minus', 'minus', '', 'Zoom out')}<button data-action="zoom" id="zoom" title="Reset to 100%"></button>${btn('plus', 'plus', '', 'Zoom in')}${btn('fit', 'fit', 'Fit', 'Fit dashboard (F)')}
                <i class="divider"></i>
                ${btn('flipcards', 'layers', 'Flipcards', 'Inspect gauge flipcards (I)')}
                ${btn('preview', 'eye', 'Preview', 'Preview dashboard (P)', 'outline')}
                ${btn('showInspector', 'tune', '', 'Gauge inspector', 'mobile')}
            </div>
            <div id="work">
                <div class="caption top"><span>SCREEN 01</span><span>1280 × 480 PX</span></div>
                <div id="board" role="group" aria-label="Dashboard canvas"></div>
                <div class="caption bottom"><span id="count"></span><span id="hint">Shift + click to multi-select &nbsp; · &nbsp; Space + drag to pan</span></div>
                <div id="previewBar">${btn('preview', 'back', 'Edit layout')}<span id="previewState"></span>${btn('exportImage', 'export', 'PNG', 'Save visible readings as a dashboard PNG')}</div>
                <div class="toast" role="status" aria-live="polite" hidden></div>
            </div>
            <footer id="simbar">
                <button data-action="simulation" id="sourceStatus" aria-label="Toggle simulated readings"></button>
                <i class="divider"></i>
                ${btn('play', 'play', 'Run sweep')}
                <input id="sweep" type="range" min="0" max="1000" value="425" step="1" aria-label="Simulated scale percentage">
                <output id="percent"></output>
                ${btn('reset', 'reset', '', 'Reset sweep to 42.5%')}
                ${btn('help', 'help', '', 'Keyboard shortcuts')}
            </footer>
            <footer hidden id="replay">
                <b id="logTitle"></b>
                ${btn('matchLog', 'layout', 'Match gauges', 'Create a dashboard from file channels')}
                ${btn('toggleLog', 'play', '', 'Play recording')}
                <input id="seek" aria-label="Recorded sample" min="0" step="1" value="0" type="range">
                <output id="stamp"></output><select id="rate" aria-label="Playback rate">${options(
                    [0.25, 0.5, 1, 2, 4].map((v) => [v, v + '×']),
                    1
                )}</select>
                ${btn('clearLog', 'close', '', 'Close file and restore dashboard source')}
            </footer>
        </section>
        <aside id="right" class="side">
            <nav><strong>Inspector</strong><div class="spacer"></div>${btn('hideRails', 'close', '', 'Close inspector', 'mobile')}</nav>
            <div class="scroll" id="props"></div>
            <div id="commands">${btn('duplicate', 'duplicate', 'Duplicate', 'Duplicate (Ctrl+D)')}${btn('delete', 'trash', 'Delete', 'Delete selected')}</div>
        </aside>
        <dialog id="help"><h2>Designer shortcuts</h2>
            ${[
                ['Shift + click', 'Select multiple gauges'],
                ['Drag a corner', 'Resize an instrument'],
                ['Arrows / Shift', 'Nudge 1 px / one grid step'],
                ['Space + drag', 'Pan the canvas'],
                ['Wheel / F', 'Zoom / fit screen'],
                ['G / P', 'Toggle snapping / preview'],
                ['Ctrl + D', 'Duplicate'],
                ['Ctrl + Z / Y', 'Undo / redo'],
                ['Ctrl + S', 'Save locally'],
                ['Escape', 'Exit preview or editor']
            ]
                .map(([k, v]) => `<p><kbd>${k}</kbd> ${v}</p>`)
                .join('')}
            <p>Simulation previews scale travel. JSON contains the layout and channel settings. Preview PNG includes visible readings.</p>
            ${btn('dismiss', null, 'Got it', '', 'accent')}</dialog>
        </main>`;
    }
    function notify(message) {
        const box = $('.toast');
        box.hidden = false;
        box.textContent = message;
        clearTimeout(noticeTimer);
        noticeTimer = setTimeout(() => {
            box.hidden = true;
        }, 2800);
    }
    function mark(value) {
        dirty = value;
        $('#modified').textContent = value ? '•' : '';
        by('undo').disabled = !history.length;
        by('redo').disabled = !redo.length;
        by('snap').setAttribute('aria-pressed', String(!!snap));
    }
    function capture() {
        return JSON.stringify({ model, selection });
    }
    function commit(before, refresh = true) {
        if (before !== capture()) {
            history.push(before);
            if (history.length > 80) history.shift();
            redo.length = 0;
            mark(true);
        }
        if (refresh) render();
    }
    function change(fn) {
        const before = capture();
        fn();
        commit(before);
    }
    function rewind(from, to) {
        if (!from.length) return;
        to.push(capture());
        ({ model, selection } = JSON.parse(from.pop()));
        mark(true);
        render();
    }
    function restore() {
        try {
            const raw = localStorage.getItem(storageKey);
            if (!raw) return;
            const data = JSON.parse(raw);
            const next = validated(data.project);
            const saved = validated({ ...next, items: data.presets }).items;
            model = next;
            presets.push(...saved);
            selection = [model.items.find((g) => g.id === 'rpm') || model.items[0]]
                .filter(Boolean)
                .map((g) => g.id);
        } catch {
            notify('Saved layout unavailable. Open an exported JSON file to restore it.');
        }
    }
    function save() {
        try {
            const project = validated(model);
            localStorage.setItem(storageKey, JSON.stringify({ project, presets }));
            mark(false);
            notify('Project and presets saved on this device.');
        } catch {
            notify('Local save failed. Use Export JSON to keep your layout.');
        }
    }
    function download(layout = model) {
        let project;
        try {
            project = validated(layout);
        } catch {
            notify('Invalid layout. Undo the last change and try again.');
            return;
        }
        const url = URL.createObjectURL(
            new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' })
        );
        const a = document.createElement('a');
        a.href = url;
        a.download = (project.name.replace(/[^a-z0-9_-]+/gi, '-') || 'dashboard') + '.darbot.json';
        root.append(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 5000);
    }
    // Export visible pixels only. A face contains no needle or source value.
    function exportImage(gauge) {
        const out = document.createElement('canvas');
        out.width = gauge ? 1024 : W;
        out.height = gauge ? 1024 : H;
        const ctx = out.getContext('2d');
        if (gauge) {
            const layer = document.createElement('canvas');
            layer.width = layer.height = out.width;
            for (const part of ['case', 'scale']) {
                draw(layer, gauge, { state: 'design', value: null }, { layer: part, motion: false });
                ctx.drawImage(layer, 0, 0);
            }
        } else {
            ctx.fillStyle = { Graphite: '#191a1f', 'Night grid': '#0d1117' }[model.background] || '#000';
            ctx.fillRect(0, 0, W, H);
            if (model.background === 'Carbon fiber') {
                const tile = ctx.createPattern(weave(true), 'repeat');
                tile.setTransform(new DOMMatrix().scale((W * 0.02) / 64));
                ctx.fillStyle = tile;
                ctx.fillRect(0, 0, W, H);
                ctx.fillStyle = '#bbb9b71b';
                ctx.fillRect(0, 0, W, H);
            } else if (model.background === 'Night grid') {
                ctx.fillStyle = '#192631';
                for (let x = 0; x < W; x += 32) ctx.fillRect(x, 0, 1, H);
                for (let y = 0; y < H; y += 32) ctx.fillRect(0, y, W, 1);
            }
            for (const g of model.items) {
                if (g.hidden) continue;
                const canvas = board.querySelector('[data-id="' + g.id + '"] canvas');
                if (canvas) ctx.drawImage(canvas, g.x - g.w / 2, g.y - g.h / 2, g.w, g.h);
            }
        }
        const stem = (
            gauge ? gauge.label + '-face' : model.name + '-' + $('#previewState').textContent
        ).replace(/[^a-z0-9_-]+/gi, '-');
        out.toBlob((blob) => {
            if (!blob) return notify('Unable to encode PNG.');
            const url = URL.createObjectURL(blob),
                a = document.createElement('a');
            a.href = url;
            a.download = stem + '.png';
            root.append(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 5000);
        }, 'image/png');
    }
    function switchProject(next) {
        probes.clear();
        lastFocus = '';
        $('.toast').hidden = true;
        change(() => {
            model = next;
            const first =
                model.items.find((g) => g.key === 'RPM' && !g.hidden && g.kind !== 'shift') || model.items[0];
            selection = first ? [first.id] : [];
        });
        resetView();
    }
    async function openFile(input) {
        const file = input.files[0];
        input.value = '';
        if (!file) return;
        try {
            if (file.size > 262144) throw new Error();
            const next = validated(await file.text());
            switchProject(next);
            notify('Layout opened. Undo returns to the previous design.');
        } catch {
            notify('Cannot open file. Choose a valid Darbot v1 layout under 256 KB.');
        }
    }

    const quick = ['RPM', 'GPS_SPEED', 'OIL_PRESSURE', 'COOLANT_TEMP', 'BATTERY', 'FUEL_LEVEL'];
    function renderLibrary() {
        const panel = $('#catalog'),
            old = panel.scrollTop;
        by('library').classList.toggle('active', library === 'library');
        by('layers').classList.toggle('active', library === 'layers');
        if (library === 'layers') {
            panel.innerHTML =
                `<h3>Stack order <span>${model.items.length}</span></h3>` +
                [...model.items]
                    .reverse()
                    .map(
                        (g) =>
                            `<div class="layer ${selection.includes(g.id) ? 'current' : ''}" data-layer="${g.id}">
                ${btn('pick', g.kind, g.label)}${btn('toggleLock', g.locked ? 'lock' : 'unlock', '', g.locked ? 'Unlock' : 'Lock')}
                ${btn('toggleHide', g.hidden ? 'hide' : 'eye', '', g.hidden ? 'Show' : 'Hide')}</div>`
                    )
                    .join('') +
                `<div class="pair">${btn('front', 'up', 'To front')}${btn('back', 'down', 'To back')}</div>`;
        } else {
            const previews = quick
                .map((key, i) => make('p' + i, key, 0, 0, 210, 'dial', face))
                .concat(presets);
            panel.innerHTML = `<h3>Instruments</h3>
                <div class="kinds">${Object.entries(types)
                    .map(([k, v]) => btn('add-' + k, k, v, 'Add ' + v))
                    .join('')}</div>
                ${btn('newGauge', 'plus', 'Build a gauge', 'Create a new instrument', 'build-new')}
                <div class="line"></div><h3>Quick presets</h3>
                <select id="face" aria-label="Preset style">${options(styles, face)}</select>
                <div class="cards">${previews.map((g, i) => `${i === quick.length ? '<h3>My presets</h3>' : ''}<button data-action="preset-${i}" aria-label="Add ${esc(g.label)}"><canvas width="180" height="180"></canvas><span>${esc(g.label)}</span></button>`).join('')}</div>`;
            $$('.cards canvas').forEach((c, i) => {
                const g = previews[i];
                c.height = Math.round((c.width * g.h) / g.w);
                draw(c, g, {
                    value: g.min + (g.max - g.min) * [0.61, 0.41, 0.52, 0.32, 0.7, 0.54][i % 6],
                    state: 'design'
                });
            });
            $$('.cards button,.kinds button').forEach((el) => {
                el.draggable = true;
            });
        }
        panel.scrollTop = old;
    }
    function displayFields(g) {
        const d = channels[g.key];
        const field = (k, t, type = 'number') =>
            `<label>${t}<input data-field="${k}" type="${type}" ${type === 'number' ? 'step="any"' : 'maxlength="32"'} value="${esc(g[k])}"></label>`;
        const choice = (k, t, arr) =>
            `<label>${t}<select data-field="${k}" ${arr.length < 2 ? 'disabled' : ''}>${options(arr, g[k])}</select></label>`;
        const dial = ['dial', 'arc'].includes(g.kind);
        return `<div class="identity">
            <div class="kind">${ic(g.kind)}</div>
            <div class="what"><b>${esc(g.label)}</b><div id="readout"></div></div>
            ${btn('lock', g.locked ? 'lock' : 'unlock', '', g.locked ? 'Unlock' : 'Lock')}${btn('hide', g.hidden ? 'hide' : 'eye', '', g.hidden ? 'Show' : 'Hide')}
            </div>
            <fieldset ${g.locked ? 'disabled' : ''}>
            <h3>Channel</h3>
            <select data-field="key" aria-label="Channel">${options(
                Object.entries(channels).map(([k, v]) => [k, v.name + (v.nativePath ? '' : ' · file')]),
                g.key
            )}</select>
            <div class="signal">${esc(d.nativePath || 'File or simulation only')}</div>
            ${field('label', 'Name', 'text')}
            <div class="line"></div>
            <h3>Position &amp; size</h3>
            <div class="pair">${field('x', 'Pivot X') + field('y', 'Pivot Y') + field('w', dial ? 'Diameter' : 'Width') + choice('unit', 'Units', d.units)}</div>
            <div class="line"></div>
            <h3>Scale</h3>
            <div class="pair">${field('min', 'Minimum') + field('max', 'Maximum')}
            ${dial ? field('start', 'Start °') + field('end', 'End °') : ''}</div>
            <div class="line"></div>
            <h3>Appearance</h3>
            ${dial ? choice('face', 'Face style', styles) : ''}
            <label>${g.kind === 'dial' ? 'Needle color' : 'Accent color'}</label>
            <div class="swatches">${colors.map((v) => `<button aria-label="Use ${v}" class="swatch ${v === g.color ? 'chosen' : ''}" data-color="${v}" style="background:${v}"></button>`).join('')}
            <input type="color" aria-label="Custom color" data-field="color" value="${g.color}"></div>
            ${g.kind === 'digital' ? '' : field('warn', g.kind === 'lamp' ? 'Light on at' : 'Red zone start')}
            </fieldset>
            <div class="line"></div>
            ${btn('editGauge', 'tune', 'Open Gauge Builder', 'Edit instrument artwork', 'build-new')}
            ${btn('inspectCard', 'layers', 'Flip to data', 'Inspect selected gauge', 'build-new')}
            ${dial ? btn('facePng', 'export', 'Export gauge face', 'Save case and scale as a transparent PNG', 'build-new') : ''}
            <div class="line"></div><h3>Channel simulation</h3>
            <div class="manual"><input aria-label="Simulated channel value" id="probe" type="number" step="any" placeholder="${esc(g.unit)}" value="${probes.has(g.key) ? round(convert(probes.get(g.key), d.unit, g.unit)) : ''}">${btn('setValue', null, 'Set')}${btn('clearValue', null, 'Auto')}</div>
            <p class="small">Shared by all instruments on this channel during simulation.</p>
            ${btn('preset', 'bookmark', 'Save as preset')}`;
    }
    let lastFocus = '';
    function renderInspector() {
        const panel = $('#props'),
            g = focus(),
            old = panel.scrollTop;
        if (!g)
            panel.innerHTML =
                '<div class="empty">' +
                ic('tune') +
                '<b>No selection</b><p>Select an instrument on the canvas or add one from the library.</p></div>';
        else if (selection.length > 1)
            panel.innerHTML = `<div class="multi"><b>${selection.length} selected</b>
            <p>Align to the selection edges or match the last selected instrument’s size. Locked and hidden layers stay in place.</p>
            <div class="pair">${[
                ['left', 'Left'],
                ['right', 'Right'],
                ['top', 'Top'],
                ['bottom', 'Bottom'],
                ['center', 'Center X'],
                ['middle', 'Center Y'],
                ['match', 'Match size'],
                ['row', 'Space X'],
                ['col', 'Space Y']
            ]
                .map(([v, s]) => btn('align-' + v, null, s))
                .join('')}</div></div>`;
        else panel.innerHTML = displayFields(g);
        panel.scrollTop = lastFocus === g?.id ? old : 0;
        lastFocus = g?.id;
        by('delete').disabled = !selected().some((o) => !o.locked);
        by('duplicate').disabled = !g;
    }
    function updateField(input) {
        const g = focus(),
            key = input.dataset.field;
        if (!g || g.locked || selection.length !== 1) return;
        const v = input.value.trim();
        const before = capture();
        try {
            if (key === 'key') bind(g, v);
            else if (key === 'unit') {
                for (const name of ['min', 'max', 'warn']) g[name] = round(convert(g[name], g.unit, v));
                g.unit = v;
            } else {
                if (!v) throw new Error();
                g[key] = input.type === 'number' ? Number(v) : v;
                if (key === 'min' || key === 'max') g.warn = clamp(g.warn, g.min, g.max);
            }
            fit(g);
            validated(model);
        } catch {
            model = JSON.parse(before).model;
            input.value = focus()[key];
            paint();
            notify('Check the range, angles and label. Previous value restored.');
            return;
        }
        // Keep pending pointer clicks and Tab focus alive when a field commits on blur.
        commit(before, false);
        const gauge = board.querySelector('[data-id="' + g.id + '"]');
        if (gauge) position(g, gauge);
        if (key === 'key' || key === 'unit') renderInspector();
        else {
            for (const node of $$('[data-field]')) node.value = g[node.dataset.field];
            $('.what b').textContent = g.label;
            for (const swatch of $$('.swatch'))
                swatch.classList.toggle('chosen', swatch.dataset.color === g.color);
        }
        const layer = $('[data-layer="' + g.id + '"] [data-action="pick"]');
        if (layer) {
            layer.querySelector('span').textContent = g.label;
            layer.title = g.label;
            layer.setAttribute('aria-label', g.label);
        }
        paint();
    }
    function displayData(g) {
        if (log && !sim) return log.sample(g.key, g.unit, index);
        if (sim && probes.has(g.key))
            return {
                value: convert(probes.get(g.key), channels[g.key].unit, g.unit),
                state: 'simulated',
                reason: 'Manual channel simulation'
            };
        return sim
            ? {
                  value:
                      g.key === 'ODOMETER' && g.art?.pro && g.max === 999999
                          ? convert(126132, 'mi', g.unit)
                          : g.min + phase * (g.max - g.min),
                  state: 'simulated',
                  reason: 'Previewing scale position only'
              }
            : read(g.key, g.unit, snapshot, mode);
    }
    function drawOne(g, el) {
        const r = displayData(g);
        const value = r.value === null ? '—' : r.value.toFixed(channels[g.key].decimals) + ' ' + g.unit;
        const state = r.state.replace('_', ' ');
        const caption = g.label + ' · ' + value + ' · ' + state;
        if (el.getAttribute('aria-label') !== caption) el.setAttribute('aria-label', caption);
        el.title = caption + ' — ' + r.reason;
        if (g.id === selection.at(-1) && $('#readout')) {
            const out = $('#readout');
            out.textContent = r.value === null ? state : value + (sim && probes.has(g.key) ? ' · set' : '');
            out.title = r.reason;
        }
        const canvas = el.querySelector('canvas');
        const width = Math.min(
            model.items.length > 20 ? 640 : 1280,
            Math.ceil(g.w * Math.min(2.75, Math.max(1.4, scale * devicePixelRatio)))
        );
        const height = Math.round((width * g.h) / g.w);
        if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
        }
        draw(canvas, g, r);
        return r.state;
    }
    function paint() {
        if (!dialog?.open) return;
        if (focus()?.hidden && $('#readout')) $('#readout').textContent = 'Hidden';
        let live = 0;
        for (const el of board.children) {
            const g = model.items.find((g) => g.id === el.dataset.id);
            if (!g || g.hidden) continue;
            if (drawOne(g, el) === 'live') live++;
        }
        const active =
            log && !sim
                ? 'Recorded file'
                : sim
                  ? 'Simulation'
                  : mode === 'recorded'
                    ? 'Recorded'
                    : live
                      ? 'Live · ' + live
                      : snapshot?.connection?.vehicle_connected
                        ? 'No readings'
                        : snapshot?.connection?.state === 'error'
                          ? 'Error'
                          : 'Disconnected';
        const source = $('#sourceStatus');
        if (source.textContent !== active) source.textContent = active;
        source.title = sim
            ? 'Exit simulation and show the current Tuner source'
            : 'Preview with simulated readings';
        source.classList.toggle('sim', sim);
        source.setAttribute('aria-pressed', String(sim));
        $('#previewState').textContent = active;
        $('#percent').textContent = sim ? (phase * 100).toFixed(1) + '%' : '—';
        const slider = $('#sweep');
        slider.value = Math.round(phase * 1000);
        slider.style.setProperty('--fill', (sim ? phase * 100 : 0) + '%');
        if (by('play').dataset.run !== String(playing)) {
            by('play').innerHTML =
                ic(playing ? 'pause' : 'play') + '<span>' + (playing ? 'Pause' : 'Run sweep') + '</span>';
            by('play').dataset.run = playing;
            by('play').setAttribute('aria-label', playing ? 'Pause sweep' : 'Run sweep');
            by('play').title = playing ? 'Pause sweep' : 'Run a simulated sweep';
        }
    }
    function position(g, el) {
        Object.assign(el.style, {
            left: ((g.x - g.w / 2) / W) * 100 + '%',
            top: ((g.y - g.h / 2) / H) * 100 + '%',
            width: (g.w / W) * 100 + '%',
            height: (g.h / H) * 100 + '%'
        });
        el.classList.toggle('selected', selection.includes(g.id));
        el.classList.toggle('locked', g.locked);
    }
    function showSelection() {
        for (const el of board.children) el.classList.toggle('selected', selection.includes(el.dataset.id));
        $('#count').textContent = model.items.length + ' INSTRUMENTS  /  ' + selection.length + ' SELECTED';
    }
    function render() {
        $('#name').value = model.name;
        $('#backgrounds').title = model.background;
        board.dataset.bg = backgrounds.indexOf(model.background);
        board.replaceChildren();
        for (const g of model.items) {
            if (g.hidden) continue;
            const el = document.createElement('div');
            el.className = 'gauge ' + g.kind;
            if ((g.art?.shape && g.art.shape !== 'round') || (g.art?.morph && g.art.morph !== 'none'))
                el.classList.add('custom-shape');
            el.dataset.id = g.id;
            el.setAttribute('role', 'img');
            el.innerHTML =
                '<canvas></canvas>' +
                ['nw', 'ne', 'se', 'sw'].map((k) => `<i class="${k}" data-handle="${k}"></i>`).join('');
            position(g, el);
            board.append(el);
        }
        renderLibrary();
        renderInspector();
        showSelection();
        paint();
        animateArt();
    }
    function place() {
        if (!stage.clientWidth || !stage.clientHeight) return;
        const gap = preview ? 0 : stage.clientWidth < 600 ? 12 : 20;
        const fitScale = Math.min(
            (stage.clientWidth - gap * 2) / W,
            (stage.clientHeight - (preview ? 8 : 75)) / H
        );
        const next = Math.max(0.05, fitScale) * (preview ? 1 : zoom);
        const update = scale !== next;
        scale = next;
        board.style.width = W * scale + 'px';
        board.style.height = H * scale + 'px';
        const px = clamp(
            pan.x,
            -(stage.clientWidth + W * scale) / 2 + 56,
            (stage.clientWidth + W * scale) / 2 - 56
        );
        const py = clamp(
            pan.y,
            -(stage.clientHeight + H * scale) / 2 + 56,
            (stage.clientHeight + H * scale) / 2 - 56
        );
        if (!preview) pan = { x: px, y: py };
        board.style.left = 'calc(50% + ' + (preview ? 0 : px) + 'px)';
        board.style.top = 'calc(50% + ' + (preview ? 0 : py) + 'px)';
        $('#zoom').textContent = Math.round(zoom * 100) + '%';
        if (update) paint();
    }
    function resetView() {
        pan = { x: 0, y: 0 };
        zoom = 1;
        place();
    }
    function magnify(factor, dx = 0, dy = 0) {
        const prev = zoom;
        zoom = clamp(zoom * factor, 0.35, 5);
        pan.x = dx + ((pan.x - dx) * zoom) / prev;
        pan.y = dy + ((pan.y - dy) * zoom) / prev;
        place();
    }
    function choose(id, toggle = false) {
        if (!id) selection = [];
        else if (!toggle) selection = [id];
        else if (selection.includes(id)) selection = selection.filter((k) => k !== id);
        else selection.push(id);
        showSelection();
        renderInspector();
        if (library === 'layers') renderLibrary();
        paint();
    }
    function moveGroup(items, dx, dy, grid = 0, source = items[0]) {
        if (!items.length) return;
        if (grid) {
            dx = Math.round((source.x + dx) / grid) * grid - source.x;
            dy = Math.round((source.y + dy) / grid) * grid - source.y;
        }
        dx = clamp(
            dx,
            Math.max(...items.map((g) => g.w / 2 - g.x)),
            Math.min(...items.map((g) => W - g.w / 2 - g.x))
        );
        dy = clamp(
            dy,
            Math.max(...items.map((g) => g.h / 2 - g.y)),
            Math.min(...items.map((g) => H - g.h / 2 - g.y))
        );
        for (const start of items) {
            const g = model.items.find((v) => v.id === start.id);
            g.x = round(start.x + dx);
            g.y = round(start.y + dy);
            fit(g);
        }
    }
    function arrange(action) {
        const items = editable();
        if (!items.length) return notify('Select an unlocked instrument first.');
        if (['col', 'row'].includes(action) && items.length < 3)
            return notify('Select three or more instruments to distribute.');
        change(() => {
            if (['front', 'back'].includes(action)) {
                const rest = model.items.filter((g) => !items.includes(g));
                const chosen = model.items.filter((g) => items.includes(g));
                model.items = action === 'front' ? rest.concat(chosen) : chosen.concat(rest);
                return;
            }
            const horizontal = ['left', 'right', 'center', 'row'].includes(action);
            const pos = horizontal ? 'x' : 'y',
                size = horizontal ? 'w' : 'h';
            const a = items.length === 1 ? 0 : Math.min(...items.map((g) => g[pos] - g[size] / 2));
            const b =
                items.length === 1
                    ? horizontal
                        ? W
                        : H
                    : Math.max(...items.map((g) => g[pos] + g[size] / 2));
            if (['row', 'col'].includes(action)) {
                items.sort((u, v) => u[pos] - v[pos]);
                const gap = (b - a - items.reduce((sum, g) => sum + g[size], 0)) / (items.length - 1);
                let start = a;
                for (const g of items) {
                    g[pos] = start + g[size] / 2;
                    start += g[size] + gap;
                    fit(g);
                }
                return;
            }
            const width = items.at(-1).w;
            for (const g of items) {
                if (action === 'match') g.w = width;
                else
                    g[pos] = ['top', 'left'].includes(action)
                        ? a + g[size] / 2
                        : ['right', 'bottom'].includes(action)
                          ? b - g[size] / 2
                          : (a + b) / 2;
                fit(g);
            }
        });
    }
    function add(tool, x = W / 2, y = H / 2) {
        if (model.items.length >= 48) return notify('This screen holds up to 48 instruments.');
        const [type, key] = tool.split('-');
        let g;
        if (type === 'preset') {
            const i = Number(key);
            if (i < quick.length) g = make(idFor(), quick[i], x, y, 196, 'dial', face);
            else if (presets[i - quick.length])
                g = fit({ ...presets[i - quick.length], id: idFor(), x, y, locked: false, hidden: false });
        } else if (type === 'add' && Object.hasOwn(types, key)) {
            const k =
                key === 'shift'
                    ? 'RPM'
                    : key === 'digital'
                      ? 'CONTROL_MODULE_VOLTAGE'
                      : key === 'lamp'
                        ? 'COOLANT_TEMP'
                        : key === 'bar'
                          ? 'ENGINE_LOAD'
                          : focus()?.key || 'RPM';
            g = make(idFor(), k, x, y, key === 'shift' ? 262 : key === 'lamp' ? 116 : 200, key, face);
            if (key === 'lamp') g.warn = 230;
        }
        if (!g) return;
        if (snap) moveToGrid(g);
        change(() => {
            model.items.push(g);
            selection = [g.id];
        });
        $('#app').removeAttribute('data-rail');
    }
    function moveToGrid(g) {
        g.x = Math.round(g.x / snap) * snap;
        g.y = Math.round(g.y / snap) * snap;
        fit(g);
    }
    function duplicate() {
        const items = selected();
        if (model.items.length + items.length > 48) return notify('This screen holds up to 48 instruments.');
        change(() => {
            const copies = items.map((g) =>
                fit({ ...g, id: idFor(), locked: false, hidden: false, x: g.x + 24, y: g.y + 24 })
            );
            model.items.push(...copies);
            selection = copies.map((g) => g.id);
        });
    }
    function remove() {
        change(() => {
            model.items = model.items.filter((g) => g.locked || !selection.includes(g.id));
            selection = selected().map((g) => g.id);
        });
    }
    function pause() {
        playing = false;
        cancelAnimationFrame(frame);
    }
    function clearProbes() {
        probes.clear();
        if ($('#probe')) $('#probe').value = '';
    }
    function sweep() {
        if (playing) {
            pause();
            paint();
            return;
        }
        clearProbes();
        sim = true;
        playing = true;
        let t = performance.now();
        let progress = phase;
        const advance = (now) => {
            if (!playing) return;
            progress = (progress + Math.min(Math.max(now - t, 0), 80) / 3600) % 2;
            t = now;
            phase = 1 - Math.abs(1 - progress);
            paint();
            frame = requestAnimationFrame(advance);
        };
        frame = requestAnimationFrame(advance);
    }

    const studio = window.DarbotStudio;
    let log = null,
        index = 0,
        replayFrame = 0,
        effectFrame = 0;
    const sourceName = () =>
        sim ? 'Simulation' : log ? log.provider : mode === 'recorded' ? 'Tuner recording' : 'OBD Bot';
    function stopReplay() {
        cancelAnimationFrame(replayFrame);
        replayFrame = 0;
    }
    function detachLog() {
        stopReplay();
        log = null;
        index = 0;
        $('#replay').hidden = true;
        $('#simbar').hidden = false;
        $('#logTitle').textContent = '';
        $('#app').classList.remove('with-log');
    }
    function seek(next) {
        if (!log) return;
        index = clamp(next, 0, log.times.length - 1);
        $('#seek').value = index;
        $('#stamp').textContent = log.times[index].toFixed(2) + ' s';
        $('#seek').setAttribute('aria-valuetext', log.times[index].toFixed(3) + ' seconds');
        paint();
    }
    function logControls() {
        const el = by('toggleLog');
        el.innerHTML = ic(replayFrame ? 'pause' : 'play');
        el.title = replayFrame ? 'Pause recording' : 'Play recording';
        el.setAttribute('aria-label', el.title);
        el.disabled = !!log && log.times.length <= 1;
    }
    function toggleLog() {
        if (!log) return;
        if (replayFrame) {
            stopReplay();
            logControls();
            return;
        }
        if (index === log.times.length - 1) seek(0);
        const start = performance.now(),
            base = log.times[index];
        const rate = Number($('#rate').value);
        function tick(now) {
            if (!log) return;
            const t = base + ((now - start) / 1000) * rate;
            let i = index;
            while (i + 1 < log.times.length && log.times[i + 1] <= t) i++;
            if (i !== index) seek(i);
            if (i === log.times.length - 1) {
                stopReplay();
                logControls();
                return;
            }
            replayFrame = requestAnimationFrame(tick);
        }
        replayFrame = requestAnimationFrame(tick);
        logControls();
    }
    function useLog(next) {
        if (!next?.times?.length || typeof next.sample !== 'function')
            return notify('No replayable log rows.');
        pause();
        detachLog();
        clearProbes();
        sim = false;
        log = next;
        $('#app').classList.add('with-log');
        $('#replay').hidden = false;
        $('#simbar').hidden = true;
        $('#logTitle').textContent = 'Recorded · ' + next.name;
        $('#logTitle').title = next.provider + ' · ' + next.name;
        $('#seek').max = next.times.length - 1;
        seek(0);
        logControls();
        notify('Recorded file loaded. Use Match gauges to create a cluster from mapped channels.');
    }
    function matchLog() {
        const keys = [...new Set(log.channels)].filter((k) => Object.hasOwn(channels, k)).slice(0, 48);
        if (!keys.length) return notify('No recognized channels.');
        const next = template('Blank canvas');
        next.name = 'Recorded channels';
        const cols = Math.min(8, Math.max(2, Math.ceil(Math.sqrt(keys.length * 1.6))));
        const rows = Math.ceil(keys.length / cols),
            w = Math.floor(W / cols),
            h = H / rows;
        next.items = keys.map((k, i) =>
            make(
                'log' + i,
                k,
                w * ((i % cols) + 0.5),
                h * (Math.floor(i / cols) + 0.5),
                Math.min(w - 14, Math.floor((h - 8) / 0.39)),
                'digital'
            )
        );
        switchProject(next);
    }
    function openSources() {
        pause();
        stopReplay();
        logControls();
        paint();
        studio.sources({
            root,
            offline,
            mode,
            log,
            loadLog: useLog,
            onImport: () => window.DarbotLogImport.open({ root, onLoad: useLog }),
            onNative: () => {
                detachLog();
                clearProbes();
                sim = false;
                paint();
            },
            onSweep: () => {
                detachLog();
                clearProbes();
                sim = true;
                paint();
            }
        });
    }
    function storePreset(g) {
        if (presets.length >= 24) {
            notify('The preset library is full. Remove one in Gauge Cluster.');
            return false;
        }
        const item = validated({ ...model, items: [g] }).items[0];
        presets.push({ ...item, id: 'saved' + presets.length, locked: false, hidden: false });
        library = 'library';
        renderLibrary();
        $('#catalog').scrollTop = $('#catalog').scrollHeight;
        mark(true);
        notify('Added to My presets. Save project to keep it.');
    }
    function buildGauge(existing) {
        if (existing?.locked) return notify('Unlock this layer before editing.');
        pause();
        stopReplay();
        logControls();
        paint();
        const original = existing?.id;
        window.DarbotGaugeBuilder.open({
            root,
            gauge: existing ? structuredClone(existing) : undefined,
            onApply: (next) => {
                const g = fit({
                    ...next,
                    id: original || idFor(),
                    hidden: existing?.hidden || false,
                    locked: false
                });
                const candidate = validated({ ...model, items: [g] }).items[0];
                if (!original && model.items.length >= 48) {
                    notify('Maximum 48 gauges. Save as a preset instead.');
                    return false;
                }
                change(() => {
                    if (original) model.items[model.items.findIndex((o) => o.id === original)] = candidate;
                    else model.items.push(candidate);
                    selection = [candidate.id];
                });
                $('#app').removeAttribute('data-rail');
            },
            onSave: (next) => storePreset(fit({ ...next, id: 'preset' }))
        });
    }
    function clusters() {
        studio.gallery({
            root,
            model,
            templates,
            onOpen: switchProject,
            onSave: (next) => {
                change(() => {
                    model = next;
                });
                save();
            },
            download,
            presets,
            onPreset: (i) => add('preset-' + (quick.length + i)),
            onRemove: (i) => {
                presets.splice(i, 1);
                presets.forEach((g, j) => (g.id = 'saved' + j));
                mark(true);
                renderLibrary();
            }
        });
    }
    function cards(initial) {
        if (focus()?.hidden && initial) return notify('Show the gauge first.');
        studio.flipcards({
            root,
            model,
            displayData,
            initial,
            source: sourceName,
            onSelect: (id) => {
                choose(id);
                if (window.innerWidth <= 915) $('#app').dataset.rail = 'showInspector';
            }
        });
    }
    function animateArt() {
        cancelAnimationFrame(effectFrame);
        effectFrame = 0;
        if (!dialog.open || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const animated = model.items.filter((g) => !g.hidden && window.DarbotGaugeBuilder?.needsFrame(g));
        if (!animated.length) return;
        let last = -Infinity;
        const tick = (now) => {
            if (!dialog.open) return;
            if (
                !document.hidden &&
                !playing &&
                !replayFrame &&
                now - last >= 32 &&
                !root.querySelector('dialog[open]')
            ) {
                for (const g of animated) {
                    const el = board.querySelector('[data-id="' + g.id + '"]');
                    if (el) drawOne(g, el);
                }
                last = now;
            }
            effectFrame = requestAnimationFrame(tick);
        };
        effectFrame = requestAnimationFrame(tick);
    }

    function doAction(a, button, e) {
        const layer = button.closest('[data-layer]')?.dataset.layer;
        const g = layer ? model.items.find((o) => o.id === layer) : focus();
        if (a.startsWith('preset-') || a.startsWith('add-')) return add(a);
        if (a.startsWith('align-')) return arrange(a.slice(6));
        switch (a) {
            case 'clusters':
                clusters();
                break;
            case 'builder':
                buildGauge(g);
                break;
            case 'newGauge':
                buildGauge();
                break;
            case 'editGauge':
                buildGauge(g);
                break;
            case 'flipcards':
                cards();
                break;
            case 'inspectCard':
                cards(g?.id);
                break;
            case 'tables':
                pause();
                stopReplay();
                logControls();
                paint();
                window.DarbotTables.open(root);
                break;
            case 'sources':
                openSources();
                break;
            case 'matchLog':
                matchLog();
                break;
            case 'toggleLog':
                toggleLog();
                break;
            case 'clearLog':
                detachLog();
                sim = offline;
                paint();
                break;
            case 'library':
            case 'layers':
                library = a;
                renderLibrary();
                $('#catalog').scrollTop = 0;
                break;
            case 'showLibrary':
            case 'showInspector':
                $('#app').dataset.rail = a;
                break;
            case 'hideRails':
                $('#app').removeAttribute('data-rail');
                break;
            case 'undo':
                rewind(history, redo);
                break;
            case 'redo':
                rewind(redo, history);
                break;
            case 'open':
                $('#file').click();
                break;
            case 'save':
                save();
                break;
            case 'facePng':
                exportImage(g);
                break;
            case 'exportImage':
                exportImage();
                break;
            case 'export':
                download();
                break;
            case 'close':
                close();
                break;
            case 'pick':
                choose(g.id, e.shiftKey);
                break;
            case 'lock':
            case 'toggleLock':
                change(() => {
                    g.locked = !g.locked;
                });
                break;
            case 'hide':
            case 'toggleHide':
                change(() => {
                    g.hidden = !g.hidden;
                });
                break;
            case 'front':
            case 'back':
                arrange(a);
                break;
            case 'duplicate':
                duplicate();
                break;
            case 'delete':
                remove();
                break;
            case 'preset':
                storePreset(g);
                break;
            case 'snap':
                snap = snap ? 0 : Number($('#step').value);
                mark(dirty);
                break;
            case 'minus':
                magnify(0.8);
                break;
            case 'plus':
                magnify(1.25);
                break;
            case 'fit':
            case 'zoom':
                resetView();
                break;
            case 'preview':
                preview = !preview;
                $('#app').classList.toggle('preview', preview);
                $('#app').removeAttribute('data-rail');
                place();
                break;
            case 'simulation':
                pause();
                clearProbes();
                sim = !sim;
                paint();
                if (offline && !sim)
                    notify('Offline example · no vehicle source. Click Disconnected to restore simulation.');
                break;
            case 'setValue': {
                if (log) return notify('Close the recorded file before simulating a channel.');
                const input = $('#probe'),
                    v = input.valueAsNumber;
                if (!Number.isFinite(v) || Math.abs(v) > 1000000)
                    return notify('Enter a finite test value within ±1,000,000.');
                pause();
                sim = true;
                probes.set(g.key, convert(v, g.unit, channels[g.key].unit));
                paint();
                notify(g.label + ' · simulation only');
                break;
            }
            case 'clearValue':
                probes.delete(g.key);
                $('#probe').value = '';
                paint();
                break;
            case 'play':
                sweep();
                break;
            case 'reset':
                pause();
                clearProbes();
                sim = true;
                phase = 0.425;
                paint();
                break;
            case 'help':
                $('#help').showModal();
                break;
            case 'dismiss':
                $('#help').close();
                break;
        }
    }
    function down(e) {
        if (preview || drag || e.button > 1) return;
        const el = e.target.closest('.gauge');
        const panning = space || e.button === 1;
        root.activeElement?.blur();
        if (!panning && !el) {
            choose(null);
            $('#app').removeAttribute('data-rail');
            return;
        }
        e.preventDefault();
        if (!panning) {
            const id = el.dataset.id;
            if (e.shiftKey) {
                choose(id, true);
                return;
            }
            if (!selection.includes(id)) choose(id);
            if (el.classList.contains('locked')) return;
        }
        const handle = e.target.dataset.handle;
        stage.setPointerCapture(e.pointerId);
        drag = {
            panning,
            pointerId: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            pan: { ...pan },
            handle,
            start: structuredClone(editable()),
            id: el?.dataset.id,
            before: capture()
        };
        stage.classList.toggle('moving', panning);
    }
    function move(e) {
        if (!drag || drag.pointerId !== e.pointerId) return;
        const dx = e.clientX - drag.startX,
            dy = e.clientY - drag.startY;
        if (drag.panning) {
            pan.x = drag.pan.x + dx;
            pan.y = drag.pan.y + dy;
            place();
            return;
        }
        if (!drag.moved && Math.hypot(dx, dy) < 2) return;
        drag.moved = true;
        const start = drag.start.find((v) => v.id === drag.id);
        const grid = e.altKey ? 0 : snap;
        if (!drag.handle) moveGroup(drag.start, dx / scale, dy / scale, grid, start);
        else {
            const sx = drag.handle.endsWith('e') ? 1 : -1,
                sy = drag.handle.startsWith('s') ? 1 : -1;
            const ratio = start.h / start.w;
            const g = model.items.find((o) => o.id === drag.id);
            const w = start.w + (dx * sx + dy * sy * ratio) / (1 + ratio * ratio) / scale;
            g.w = grid ? Math.round(w / grid) * grid : w;
            fit(g);
            g.x = start.x + (sx * (g.w - start.w)) / 2;
            g.y = start.y + (sy * (g.h - start.h)) / 2;
            fit(g);
        }
        for (const g of editable()) {
            const el = board.querySelector('[data-id="' + g.id + '"]');
            position(g, el);
            if (drag.handle) drawOne(g, el);
        }
        const g = focus();
        for (const field of ['x', 'y', 'w']) {
            const input = $('[data-field="' + field + '"]');
            if (input) input.value = g[field];
        }
    }
    function finish(e, cancel = false) {
        if (!drag || e.pointerId !== drag.pointerId) return;
        const d = drag;
        drag = null;
        if (stage.hasPointerCapture(e.pointerId)) stage.releasePointerCapture(e.pointerId);
        stage.classList.remove('moving');
        if (d.panning) return;
        if (cancel) {
            model = JSON.parse(d.before).model;
            render();
        } else if (d.moved) commit(d.before);
        else if (selection.length > 1) choose(d.id);
        if (e.pointerType === 'touch' && !d.moved && selection.length === 1)
            $('#app').dataset.rail = 'showInspector';
    }
    function keydown(e) {
        if (!dialog.open || root.querySelector('dialog[open]')) return;
        const k = e.key.toLowerCase(),
            mod = e.ctrlKey || e.metaKey;
        const field = root.activeElement?.matches('input,select,textarea');
        if (k === 'escape') {
            e.preventDefault();
            e.stopPropagation();
            if (drag) finish(drag, true);
            else if (preview) by('preview').click();
            else if ($('#app').dataset.rail) $('#app').removeAttribute('data-rail');
            else if (!offline) close();
            else choose(null);
            return;
        }
        if (field && !mod && k === 'enter') {
            if (root.activeElement.id === 'probe') by('setValue').click();
            else root.activeElement.blur();
            return;
        }
        if (field && !(mod && k === 's')) return;
        if (drag) return;
        const actions = mod
            ? { z: e.shiftKey ? 'redo' : 'undo', y: 'redo', s: 'save', d: 'duplicate' }
            : {
                  delete: 'delete',
                  backspace: 'delete',
                  g: 'snap',
                  p: 'preview',
                  i: 'flipcards',
                  f: 'fit',
                  '+': 'plus',
                  '-': 'minus',
                  '?': 'help'
              };
        const found = Object.hasOwn(actions, k) ? actions[k] : null;
        if (preview && found !== 'preview') return;
        if (found) {
            e.preventDefault();
            if (mod && k === 's') root.activeElement?.blur();
            by(found).click();
            return;
        }
        if (k === ' ' && root.activeElement?.matches('button:focus-visible')) return;
        if (k === ' ') {
            space = true;
            stage.classList.add('space');
            e.preventDefault();
        }
        if (!k.startsWith('arrow') || !editable().length) return;
        e.preventDefault();
        const amount = e.shiftKey ? Number($('#step').value) : 1;
        change(() =>
            moveGroup(
                editable(),
                amount * ((k === 'arrowright') - (k === 'arrowleft')),
                amount * ((k === 'arrowdown') - (k === 'arrowup'))
            )
        );
    }
    function release() {
        space = false;
        stage.classList.remove('space');
    }
    function events() {
        root.addEventListener('click', (e) => {
            if (e.target.closest('dialog')) return;
            const button = e.target.closest('button');
            if (!button || button.disabled) return;
            if (button.dataset.color) {
                change(() => {
                    focus().color = button.dataset.color;
                });
                return;
            }
            if (button.dataset.action) doAction(button.dataset.action, button, e);
        });
        root.addEventListener('change', (e) => {
            const el = e.target;
            if (el.closest('dialog')) return;
            if (el.dataset.field) return updateField(el);
            switch (el.id) {
                case 'name': {
                    const previous = capture();
                    model.name =
                        el.value
                            .replace(/\p{Cc}/gu, ' ')
                            .trim()
                            .slice(0, 48) || model.name;
                    el.value = model.name;
                    commit(previous, false);
                    break;
                }
                case 'layouts':
                    switchProject(template(el.value));
                    el.value = '';
                    break;
                case 'backgrounds':
                    change(() => {
                        model.background = el.value;
                    });
                    el.value = '';
                    break;
                case 'arrange':
                    arrange(el.value);
                    el.value = '';
                    break;
                case 'file':
                    openFile(el);
                    break;
                case 'face':
                    face = el.value;
                    renderLibrary();
                    break;
                case 'step':
                    snap = Number(el.value);
                    mark(dirty);
                    break;
            }
        });
        $('#help [data-action="dismiss"]').onclick = () => $('#help').close();
        $('#seek').oninput = (e) => {
            stopReplay();
            logControls();
            seek(Number(e.target.value));
        };
        $('#rate').onchange = () => {
            if (replayFrame) {
                stopReplay();
                toggleLog();
            }
        };
        board.ondblclick = (e) => {
            const g = e.target.closest('.gauge');
            if (g && !preview) cards(g.dataset.id);
        };
        matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', animateArt);
        $('#sweep').addEventListener('input', (e) => {
            pause();
            clearProbes();
            sim = true;
            phase = Number(e.target.value) / 1000;
            paint();
        });
        stage.addEventListener('pointerdown', down);
        stage.addEventListener('pointermove', move);
        stage.addEventListener('pointerup', (e) => finish(e));
        stage.addEventListener('pointercancel', (e) => finish(e, true));
        stage.addEventListener('lostpointercapture', (e) => finish(e, true));
        stage.addEventListener(
            'wheel',
            (e) => {
                if (preview || drag) return;
                e.preventDefault();
                const r = stage.getBoundingClientRect();
                magnify(
                    Math.exp(-e.deltaY * 0.001),
                    e.clientX - r.left - r.width / 2,
                    e.clientY - r.top - r.height / 2
                );
            },
            { passive: false }
        );
        $('#catalog').addEventListener('dragstart', (e) => {
            const action = e.target.closest('button')?.dataset.action;
            if (action) e.dataTransfer.setData('application/x-darbot-gauge', action);
        });
        board.addEventListener('dragover', (e) => {
            if (!preview) e.preventDefault();
        });
        board.addEventListener('drop', (e) => {
            e.preventDefault();
            if (preview) return;
            const tool = e.dataTransfer.getData('application/x-darbot-gauge');
            if (!/^(add-(dial|digital|arc|bar|lamp|shift)|preset-\d{1,2})$/.test(tool)) return;
            const r = board.getBoundingClientRect();
            add(tool, (e.clientX - r.left) / scale, (e.clientY - r.top) / scale);
        });
        window.addEventListener('keydown', keydown);
        window.addEventListener('keyup', (e) => {
            if (e.key === ' ') release();
        });
        window.addEventListener('blur', release);
        dialog.addEventListener('cancel', (e) => {
            e.preventDefault();
            if (!offline) close();
        });
        new ResizeObserver(place).observe(stage);
    }
    function init() {
        dialog = document.createElement('dialog');
        dialog.id = 'darbot-designer';
        dialog.setAttribute('aria-label', 'Darbot Tuner dashboard designer');
        dialog.style.cssText =
            'position:fixed;inset:0;margin:0;padding:0;border:0;max-width:none;max-height:none;width:100vw;height:100dvh;background:#101115;overflow:hidden';
        const host = document.createElement('div');
        host.id = 'dash-root';
        host.style.cssText = 'display:block;height:100%;width:100%;';
        dialog.append(host);
        document.body.append(dialog);
        root = host.attachShadow({ mode: 'open' });
        const inline = document.getElementById('designer-css');
        root.innerHTML =
            (inline
                ? '<style>' + inline.textContent + '</style>'
                : ['designer', 'studio', 'tables', 'builder', 'import', 'can']
                      .map((k) => '<link rel="stylesheet" href="/static/dash-' + k + '.css">')
                      .join('')) + markup();
        stage = $('#work');
        board = $('#board');
        board.style.setProperty('--fiber', 'url(' + weave() + ')');
        events();
        restore();
        mark(false);
    }
    function open() {
        if (!dialog) init();
        if (dialog.open) return;
        if (!offline) {
            sim = false;
            clearProbes();
        }
        dialog.showModal();
        render();
        place();
        paint();
        dialog.focus({ preventScroll: true });
    }
    function close() {
        if (drag) finish(drag, true);
        pause();
        detachLog();
        cancelAnimationFrame(effectFrame);
        preview = false;
        $('#app').classList.remove('preview');
        $('#app').removeAttribute('data-rail');
        dialog.close();
    }
    function update(data, context) {
        snapshot = context?.native ? data : null;
        mode = context?.mode === 'recorded' ? 'recorded' : 'live';
        if (dialog?.open && !sim && !log) paint();
    }
    window.DarbotDesigner = {
        open,
        update,
        refresh() {
            if (dialog?.open && !sim && !log) paint();
        }
    };
    if (offline) open();
})();
