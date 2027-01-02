(function () {
    'use strict';
    const { channels, convert } = window.DarbotDashSources;
    const { validated, template, W, H } = window.DarbotDashLayout;
    const key = 'darbot.clusters.v1';
    const limit = 24;
    function load() {
        const raw = localStorage.getItem(key);
        if (!raw) return [];
        const rows = JSON.parse(raw);
        if (!Array.isArray(rows) || rows.length > limit) throw new Error('Invalid cluster library');
        return rows.map((row) => {
            if (!Number.isSafeInteger(row.time) || row.time < 0 || row.time > 8640000000000000)
                throw new Error('Invalid save time');
            return { time: row.time, model: validated(row.model) };
        });
    }
    // Each entry is an independent layout revision. Saving never deletes an older revision.
    function archive(model) {
        const rows = load(),
            project = validated(model);
        if (rows[0] && JSON.stringify(rows[0].model) === JSON.stringify(project)) return;
        if (rows.length >= limit) throw new Error('Library full. Export or remove a revision first.');
        rows.unshift({ time: Date.now(), model: project });
        localStorage.setItem(key, JSON.stringify(rows));
    }
    function panel(root, title, tag) {
        const d = document.createElement('dialog');
        d.className = 'dt-modal ' + tag;
        d.setAttribute('aria-label', title);
        d.innerHTML = `<div class="dt-head"><div><span>DARBOT TUNER</span><h2></h2></div>
            <button data-x aria-label="Close panel">×</button></div><div class="dt-body"></div>`;
        d.querySelector('h2').textContent = title;
        root.querySelector('#app').append(d);
        d.querySelector('[data-x]').onclick = () => d.close();
        d.addEventListener('close', () => d.remove(), { once: true });
        d.showModal();
        return { d, body: d.querySelector('.dt-body') };
    }
    function button(text, action, cls = '') {
        const el = document.createElement('button');
        el.textContent = text;
        el.type = 'button';
        el.className = cls;
        el.addEventListener('click', action);
        return el;
    }
    function label(node, tag, text) {
        const el = document.createElement(tag);
        el.textContent = text;
        node.append(el);
        return el;
    }
    function thumbnail(model) {
        const canvas = document.createElement('canvas');
        canvas.width = 640;
        canvas.height = 240;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = model.background === 'Black' ? '#000' : '#111318';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        const tmp = document.createElement('canvas');
        for (const g of model.items) {
            if (g.hidden) continue;
            tmp.width = Math.ceil(g.w);
            tmp.height = Math.ceil(g.h);
            window.DarbotDialArt.draw(
                tmp,
                g,
                { state: 'design', value: g.min + 0.425 * (g.max - g.min) },
                { motion: false }
            );
            ctx.drawImage(
                tmp,
                ((g.x - g.w / 2) * 640) / W,
                ((g.y - g.h / 2) * 240) / H,
                (g.w * 640) / W,
                (g.h * 240) / H
            );
        }
        return canvas;
    }
    function gallery({ root, model, templates, onOpen, onSave, download, presets, onPreset, onRemove }) {
        const { d, body } = panel(root, 'Darbot Gauge Cluster', 'dt-clusters');
        body.innerHTML = `<div class="dt-tools"><input maxlength="48" aria-label="Cluster name" placeholder="Name your cluster"><button class="accent" data-store>Save a revision</button><button data-ini>Import INI</button><input data-ini-file hidden type="file" accept=".ini,.txt"><button data-backup>Back up library</button><button data-restore>Restore backup</button><input data-pick hidden type="file" accept=".json"></div><p role="status"></p><h3>My clusters</h3><div class="dt-grid" data-versions></div><h3>Templates · simulated previews</h3><div class="dt-grid" data-gallery></div><h3>My gauges</h3><div class="dt-grid" data-gauges></div>`;
        const q = (s) => body.querySelector(s),
            status = q('[role=status]');
        const name = q('input');
        let request = 0;
        q('[data-ini]').onclick = () => q('[data-ini-file]').click();
        q('[data-ini-file]').onchange = async (e) => {
            const f = e.target.files[0];
            e.target.value = '';
            if (!f) return;
            const serial = ++request;
            try {
                if (f.size > 1048576) throw new Error('Choose an INI file up to 1 MiB.');
                const bytes = await f.arrayBuffer();
                if (!d.open || serial !== request) return;
                const { gauges, skipped } = window.DarbotGaugeIni.parse(
                    new TextDecoder('utf-8', { fatal: true }).decode(bytes)
                );
                if (!gauges.length) throw new Error('No supported literal gauges in [GaugeConfigurations].');
                const project = validated({
                    ...template('Blank canvas'),
                    name:
                        f.name
                            .replace(/\.ini$/i, '')
                            .trim()
                            .slice(0, 48) || 'INI gauges',
                    items: gauges
                });
                const review = panel(root, 'Review INI gauges', 'dt-review');
                label(
                    review.body,
                    'p',
                    gauges.length +
                        (gauges.length === 1 ? ' gauge · ' : ' gauges · ') +
                        skipped +
                        ' skipped. Check each channel and scale. Warnings and controller commands are excluded.'
                );
                const grid = label(review.body, 'div', '');
                grid.className = 'dt-grid';
                for (const g of gauges) {
                    const entry = label(grid, 'article', '');
                    label(entry, 'b', g.label);
                    label(entry, 'small', g.key + ' · ' + g.min + ' – ' + g.max + ' ' + g.unit);
                    label(entry, 'small', channels[g.key].nativePath || 'File or simulation only');
                }
                const bar = label(review.body, 'div', '');
                bar.className = 'dt-tools';
                bar.style.marginTop = '14px';
                bar.append(
                    button(
                        'Open as cluster',
                        () => {
                            onOpen(project);
                            review.d.close();
                            d.close();
                        },
                        'accent'
                    ),
                    button('Cancel', () => review.d.close())
                );
            } catch (error) {
                status.textContent = error.message || 'Unable to import this gauge definition file.';
            }
        };
        name.value = model.name;
        function card(project, container, row) {
            const entry = label(container, 'article', '');
            const preview = button(
                '',
                () => {
                    onOpen(structuredClone(project));
                    d.close();
                },
                'dt-thumb'
            );
            preview.append(thumbnail(project));
            preview.setAttribute('aria-label', 'Open ' + project.name);
            entry.append(preview);
            label(entry, 'b', project.name);
            label(
                entry,
                'small',
                project.items.length +
                    ' instruments · ' +
                    (row ? new Date(row.time).toLocaleString() : '1280 × 480')
            );
            const bar = label(entry, 'div', '');
            bar.append(
                button('Open', () => preview.click()),
                button('Export', () => download(project))
            );
            if (row)
                bar.append(
                    button('Remove', (e) => {
                        if (e.target.textContent !== 'Confirm') {
                            e.target.textContent = 'Confirm';
                            return;
                        }
                        try {
                            const rows = load(),
                                i = rows.findIndex(
                                    (r) =>
                                        r.time === row.time &&
                                        JSON.stringify(r.model) === JSON.stringify(row.model)
                                );
                            if (i < 0) throw new Error();
                            rows.splice(i, 1);
                            localStorage.setItem(key, JSON.stringify(rows));
                            refresh();
                        } catch {
                            status.textContent = 'The library changed. Reopen it to refresh.';
                        }
                    })
                );
        }
        function refresh() {
            const list = q('[data-versions]');
            list.replaceChildren();
            try {
                const rows = load();
                if (!rows.length) label(list, 'p', 'Save the open layout to start your collection.');
                for (const row of rows) card(row.model, list, row);
            } catch {
                status.textContent = 'Local library unavailable. Export your open layout to keep a copy.';
            }
        }
        q('[data-store]').onclick = () => {
            const title = name.value.replace(/\p{Cc}/gu, ' ').trim();
            if (!title) return void (status.textContent = 'Give this layout a name first.');
            try {
                const next = validated({ ...model, name: title });
                archive(next);
                onSave(next);
                refresh();
                status.textContent = 'Saved locally. Every preview uses simulated values.';
            } catch (e) {
                status.textContent = e.message || 'Could not save. Export a layout instead.';
            }
        };
        q('[data-backup]').onclick = () => {
            try {
                const rows = load();
                if (!rows.length) throw new Error('Save a revision before exporting your library.');
                file(root, { schema: 'darbot.clusters/v1', rows }, 'Darbot-Clusters.json');
            } catch (e) {
                status.textContent = e.message;
            }
        };
        q('[data-restore]').onclick = () => q('[data-pick]').click();
        q('[data-pick]').onchange = async (e) => {
            const f = e.target.files[0];
            e.target.value = '';
            if (!f) return;
            try {
                if (f.size > 8388608) throw new Error();
                const input = JSON.parse(await f.text());
                if (
                    input?.schema !== 'darbot.clusters/v1' ||
                    !Array.isArray(input.rows) ||
                    !input.rows.length ||
                    input.rows.length > limit
                )
                    throw new Error();
                const rows = load(),
                    count = rows.length;
                for (const v of input.rows) {
                    if (!Number.isSafeInteger(v.time) || v.time < 0 || v.time > 8640000000000000)
                        throw new Error();
                    const next = { time: v.time, model: validated(v.model) };
                    if (!rows.some((row) => JSON.stringify(row) === JSON.stringify(next))) rows.push(next);
                }
                if (rows.length > limit) throw new Error();
                rows.sort((a, b) => b.time - a.time);
                localStorage.setItem(key, JSON.stringify(rows));
                refresh();
                status.textContent = rows.length - count + ' revisions added. Existing revisions preserved.';
            } catch {
                status.textContent =
                    'Restore skipped. Check the backup and available storage. Maximum 24 revisions.';
            }
        };
        refresh();
        for (const t of templates) card(template(t), q('[data-gallery]'));
        function showGauges() {
            const list = q('[data-gauges]');
            list.replaceChildren();
            if (!presets.length)
                label(list, 'p', 'Use Save as preset in the inspector to collect reusable gauges.');
            presets.forEach((g, i) => {
                const item = label(list, 'article', '');
                const c = label(item, 'canvas', '');
                c.width = 270;
                c.height = Math.round((270 * g.h) / g.w);
                window.DarbotDialArt.draw(
                    c,
                    g,
                    { state: 'design', value: g.min + (g.max - g.min) * 0.425 },
                    { motion: false }
                );
                label(item, 'b', g.label);
                const bar = label(item, 'div', '');
                bar.append(
                    button('Add to canvas', () => {
                        d.close();
                        onPreset(i);
                    }),
                    button('Remove', (ev) => {
                        if (ev.target.textContent !== 'Confirm') {
                            ev.target.textContent = 'Confirm';
                            return;
                        }
                        onRemove(i);
                        showGauges();
                        status.textContent = 'Preset removed. Save project to keep changes.';
                    })
                );
            });
        }
        showGauges();
    }
    function flipcards({ root, model, displayData, onSelect, source, initial }) {
        const { d, body } = panel(root, 'Gauge flipcards', 'dt-flips');
        label(
            body,
            'p',
            'Flip any card to inspect the reading, channel and scale. Choose Edit to return to its position on the canvas.'
        );
        const grid = label(body, 'div', '');
        grid.className = 'dt-grid';
        const cards = model.items
            .filter((g) => !g.hidden)
            .map((g) => {
                const el = label(grid, 'article', '');
                el.className = 'dt-flip';
                el.innerHTML = `<button class="dt-face" aria-pressed="false"><span><span class="dt-front"><canvas></canvas></span><span class="dt-back"><b></b><code></code><small></small><em></em></span></span></button><div><strong></strong><button>Edit</button></div><output></output>`;
                const find = (s) => el.querySelector(s);
                find('strong').textContent = g.label;
                find('b').textContent = channels[g.key].name;
                find('code').textContent = g.key + ' · ' + (channels[g.key].nativePath || 'No native path');
                find('small').textContent =
                    g.min + ' – ' + g.max + ' ' + g.unit + ' · ' + g.kind + ' · ' + g.face;
                const face = find('button');
                face.setAttribute('aria-label', 'Flip ' + g.label);
                face.onclick = () => {
                    face.setAttribute('aria-pressed', String(face.getAttribute('aria-pressed') !== 'true'));
                };
                if (initial === g.id) face.click();
                find(':scope > div > button').onclick = () => {
                    d.close();
                    onSelect(g.id);
                };
                const c = find('canvas');
                c.width = 380;
                c.height = Math.round((380 * g.h) / g.w);
                return () => {
                    const r = displayData(g);
                    window.DarbotDialArt.draw(c, g, r);
                    const text =
                        r.value === null ? '—' : r.value.toFixed(channels[g.key].decimals) + ' ' + g.unit;
                    find('em').textContent = String(r.reason || '').slice(0, 300);
                    find('output').textContent =
                        text + ' · ' + r.state.replaceAll('_', ' ') + ' · ' + source();
                };
            });
        function refresh() {
            for (const draw of cards) draw();
        }
        if (!cards.length) label(grid, 'p', 'No visible gauges. Add one or show a hidden layer.');
        refresh();
        const timer = setInterval(refresh, 400);
        d.addEventListener('close', () => clearInterval(timer), { once: true });
        if (initial) body.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' });
    }
    function file(root, obj, name) {
        const a = document.createElement('a');
        const url = URL.createObjectURL(
            new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' })
        );
        a.download = name;
        a.href = url;
        root.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
    }
    // Decode explicit, local JSON objects only. No binary log decoder or device transport.
    function carStateLog(input, name) {
        if (typeof input !== 'string' || input.length > 16777216)
            throw new Error('Choose a JSON export up to 16 MiB.');
        const text = input.trim();
        const rows = text.startsWith('[')
            ? JSON.parse(text)
            : text
                  .split(/\r?\n/)
                  .filter((v) => v.trim())
                  .map((v) => JSON.parse(v));
        if (!Array.isArray(rows) || rows.length > 100000)
            throw new Error('Expected up to 100,000 event rows.');
        const times = [],
            frames = [],
            keys = new Set();
        let start;
        const fields = {
            SPEED: ['vEgo', 'm/s'],
            STEERING_ANGLE: ['steeringAngleDeg', '°'],
            ACCELERATION: ['aEgo', 'm/s²'],
            BRAKE_PRESSED: ['brakePressed', 'bool'],
            YAW_RATE: ['yawRate', 'rad/s']
        };
        for (const row of rows) {
            if (!row?.carState) continue;
            if (
                !['string', 'number'].includes(typeof row.logMonoTime) ||
                !/^\d{1,20}$/.test(String(row.logMonoTime)) ||
                (typeof row.logMonoTime === 'number' && !Number.isSafeInteger(row.logMonoTime))
            )
                throw new Error('Use integer nanoseconds, quoted when larger than a safe integer.');
            const ns = BigInt(row.logMonoTime);
            if (ns > 18446744073709551615n) throw new Error('Timestamp exceeds unsigned 64-bit range.');
            if (start === undefined) start = ns;
            const sec = Number(ns - start) / 1e9;
            if (sec < 0 || sec > 604800 || sec <= times.at(-1))
                throw new Error('CarState times must increase within a seven-day capture.');
            const values = {};
            const valid = row.valid === true && row.carState.canValid === true;
            for (const [key, [field]] of Object.entries(fields)) {
                const v = row.carState[field];
                if (key === 'BRAKE_PRESSED' ? typeof v === 'boolean' : Number.isFinite(v)) {
                    values[key] = Number(v);
                    if (valid) keys.add(key);
                }
            }
            frames.push({ values, valid });
            times.push(sec);
        }
        if (!frames.length || !keys.size || !frames.some((f) => f.valid))
            throw new Error(
                'No valid carState rows. Include valid, logMonoTime and carState.canValid in the export.'
            );
        return {
            name,
            provider: 'openpilot · JSON',
            duration: times.at(-1),
            times,
            channels: [...keys],
            sample(key, unit, index) {
                const f = frames[index],
                    v = f?.values[key];
                if (!f?.valid || !Number.isFinite(v))
                    return { state: 'unavailable', value: null, reason: 'No valid sample at this event' };
                const [field, from] = fields[key],
                    value = convert(v, from, unit);
                return {
                    value,
                    state: value === null ? 'unavailable' : 'recorded',
                    reason: 'carState.' + field + ' · ' + from + ' · event ' + (index + 1)
                };
            }
        };
    }
    function sources({ root, offline, mode, log, loadLog, onImport, onNative, onSweep }) {
        const { body, d } = panel(root, 'Data sources', 'dt-sources');
        label(body, 'p', 'Choose a source for this dashboard. Importing a file never requests vehicle data.');
        const list = label(body, 'div', '');
        list.className = 'dt-choices';
        function row(title, desc, action, disabled = false) {
            const el = button('', action);
            el.disabled = disabled;
            label(el, 'b', title);
            label(el, 'span', desc);
            list.append(el);
            return el;
        }
        row(
            mode === 'recorded' ? 'Tuner recording' : 'OBD Bot · dashboard source',
            offline
                ? 'Available in the embedded Tuner app.'
                : 'Return to Tuner’s current cache or its selected recording. No new connection.',
            () => {
                d.close();
                onNative();
            },
            offline
        );
        row(
            'Import a datalog',
            'Map CSV or TSV columns to gauges and replay by timestamp. Choose the source and units before loading.',
            () => {
                d.close();
                onImport();
            }
        );
        row(
            'CAN · DBC + candump',
            'Decode recorded frames using your local database and map the selected signals.',
            () => {
                d.close();
                window.DarbotCanReplay.open({ root, onLoad: loadLog });
            }
        );
        const inp = document.createElement('input');
        inp.type = 'file';
        inp.hidden = true;
        inp.accept = '.json,.jsonl,.ndjson';
        body.append(inp);
        row(
            'openpilot · carState',
            'Read a local JSON event array or JSON Lines export. Raw route archives and driving controls are unavailable.',
            () => inp.click()
        );
        row(
            'Simulation',
            'Explore instrument travel and color changes. These values stay out of your recordings.',
            () => {
                d.close();
                onSweep();
            }
        );
        const status = label(body, 'p', log ? 'Loaded locally · ' + log.name : '');
        status.setAttribute('role', 'status');
        inp.onchange = async () => {
            const f = inp.files[0];
            inp.value = '';
            if (!f) return;
            try {
                if (f.size > 16777216) throw new Error('File limit is 16 MiB.');
                const parsed = carStateLog(await f.text(), f.name);
                if (!d.open) return;
                d.close();
                loadLog(parsed);
            } catch (e) {
                status.textContent = e instanceof SyntaxError ? 'Invalid carState JSON.' : e.message;
            }
        };
        label(body, 'h3', 'Integration status');
        for (const [title, desc] of [
            [
                'OBD-II & Ford',
                'Native generic OBD-II signals and selected Ford responders. Ford applicability depends on the vehicle.'
            ],
            [
                'Holley · FiTech · Edelbrock · MegaSquirt · Haltech · MoTeC',
                'Map compatible tabular exports. Direct device protocols and calibration writes are unavailable.'
            ],
            [
                'OBD-I · FORScan · openpilot',
                'Map decoded columns. OBD-I needs a vehicle-specific profile for hardware. No FORScan control or openpilot actuation.'
            ],
            [
                'AndrOBD · FreeDiag · CarHackingTools · awesome-canbus',
                'Preserved references. Use exported readings in a supported format. These tools do not run inside the editor.'
            ]
        ]) {
            const r = label(body, 'p', '');
            label(r, 'b', title);
            r.append(document.createElement('br'), desc);
        }
    }
    window.DarbotStudio = { gallery, flipcards, sources, carStateLog, archive, panel, file };
})();
