/* global require */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory(require('./dashboard-catalog.js'), require('./telemetry-bindings.js'));
    } else root.DarbotLiveViews = factory(root.DarbotDashboardCatalog, root.DarbotTelemetryBindings);
}(typeof globalThis !== 'undefined' ? globalThis : this, function (catalog, bindings) {
    'use strict';
    const instances = [];
    const channels = new Map();
    const histories = new Map();
    const EMPTY_HISTORY = Object.freeze([]);
    const SCHEMA_RENDER_DELAY_MS = 750;
    let snapshot = null;
    let acquisition = null;
    let signalDefinitionIndex = new Map(); // id → SignalDefinition, for native schema detail
    let signalDefinitionSource = null;
    let signalCardIndex = new Map();
    let cardComposer = null;
    let freshnessTimer = null;
    let historyConnectionKey = null;
    let expandedView = null;
    let presentation = { mode: 'live', native: false };
    const STORE = 'darbot.liveViews.v1';
    const SVG = 'http://www.w3.org/2000/svg';
    const missing = bindings.UNAVAILABLE;

    function timestampMs(value) {
        if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return NaN;
        const numeric = Number(value);
        if (Number.isFinite(numeric)) return numeric < 1e12 ? numeric * 1000 : numeric;
        return Date.parse(value);
    }

    function numericValue(value) {
        if (typeof value !== 'number' && typeof value !== 'string') return null;
        if (typeof value === 'string' && !value.trim()) return null;
        const number = Number(value);
        return Number.isFinite(number) ? number : null;
    }

    function convert(value, unit, system) {
        if (unit === 'kilometer_per_hour' || unit === 'mile_per_hour') {
            const displayed = bindings.displaySample({ value: value, unit: unit });
            return { value: displayed.value, unit: displayed.unit };
        }
        const number = numericValue(value);
        if (number === null || system === 'source') return { value: value, unit: unit };
        const conversions = {
            degree_Celsius: ['degree_Fahrenheit', number * 9 / 5 + 32, 'us'],
            degree_Fahrenheit: ['degree_Celsius', (number - 32) * 5 / 9, 'metric'],
            kilopascal: ['psi', number / 6.894757293168, 'us'],
            psi: ['kilopascal', number * 6.894757293168, 'metric']
        };
        const rule = Object.hasOwn(conversions, unit) ? conversions[unit] : null;
        return rule && rule[2] === system
            ? { value: rule[1], unit: rule[0] } : { value: value, unit: unit };
    }

    function pathFor(definition, preset) {
        if (presentation.native) {
            return definition.nativePath || definition.path;
        }
        return preset.source === 'fobd' && definition.fordPath
            ? definition.fordPath : definition.path;
    }

    function sourceFor(preset) {
        return presentation.native && preset.source === 'fobd' ? 'obd2' : preset.source;
    }

    // Human-readable provider label derived from the native signal ID prefix.
    function nativeProvider(signalId) {
        if (!signalId) return 'OBD Bot';
        if (signalId.startsWith('fobd.bcm.'))  return 'OBD Bot / BCM (source-attributed Ford reads)';
        if (signalId.startsWith('fobd.'))       return 'OBD Bot / powertrain (source-attributed Ford reads)';
        if (signalId.startsWith('obd2.'))       return 'OBD Bot / generic OBD-II';
        return 'OBD Bot';
    }

    // Resolve a native schema-2 observation by signal ID (the flat map key).
    function resolveNative(data, signalId, now, recorded) {
        return bindings.nativeReading(data, signalId, recorded ? 'recorded' : 'live', now);
    }

    function resolve(data, path, now, context) {
        if (!path) return { state: 'unavailable', reason: 'No verified signal binding', value: null };
        const recorded = (context && context.mode || data && data.presentation && data.presentation.mode) === 'recorded';
        // Native schema-2: path is a signal ID resolved from the flat observations map.
        if (context?.native ?? presentation.native) {
            return path.startsWith('streams.')
                ? { state: 'unavailable', reason: 'No native signal binding', value: null }
                : resolveNative(data, path, now, recorded);
        }
        // Legacy schema-1: path is streams.{stream}.samples.{command}
        const parts = path.split('.');
        const stream = bindings.getPath(data, parts.slice(0, 2).join('.'));
        const parentPath = path.substring(0, path.lastIndexOf('.samples.'));
        const parent = bindings.getPath(data, parentPath);
        if (!stream || stream.available !== true || parent && parent.available === false) {
            return { state: 'unavailable', reason: stream && stream.reason || 'Provider unavailable', value: null };
        }
        const name = parts[parts.length - 1];
        const sample = bindings.getPath(data, path);
        const quality = sample && sample.quality;
        if (['unavailable', 'unsupported', 'no_data', 'error', 'stale'].includes(quality)) {
            return { state: quality, reason: quality.replaceAll('_', ' ') +
                (sample.reason ? ': ' + sample.reason : ''), value: null, time: timestampMs(sample.timestamp) };
        }
        const error = parent && parent.errors && parent.errors[name];
        if (error) return { state: 'unavailable', reason: String(error), value: null };
        const normalized = bindings.normalizeSample(sample);
        if (!normalized.available || typeof normalized.value === 'number' && !Number.isFinite(normalized.value)
            || typeof normalized.value === 'string' && !normalized.value.trim()) {
            return { state: 'unavailable', reason: 'No current sample', value: null };
        }
        let time = timestampMs((sample && sample.timestamp) ?? (parent && parent.timestamp) ?? stream.timestamp);
        const referenceTime = recorded ? timestampMs(data && data.timestamp) : now;
        if (path === 'streams.canbus.samples.frames' && Array.isArray(normalized.value)) {
            if (stream.status !== 'monitoring' || !normalized.value.length) {
                return { state: 'unavailable', reason: stream.status !== 'monitoring'
                    ? 'CAN monitor inactive; retained frames are not live' : 'No captured CAN frames', value: null };
            }
            const times = normalized.value.map(function (frame) { return timestampMs(frame.timestamp); }).filter(Number.isFinite);
            time = times.length ? Math.max(...times) : NaN;
        }
        if (!Number.isFinite(time) || !Number.isFinite(referenceTime) || time > referenceTime + 5000) {
            return { state: 'unavailable', reason: 'Missing or invalid observation time', value: null };
        }
        if (referenceTime - time > catalog.staleAfterMs) {
            return { state: 'stale', reason: 'Sample older than 30 seconds', value: null, time: time };
        }
        const state = recorded || quality === 'recorded' ? 'recorded' : 'live';
        return { state: state, value: normalized.value, unit: normalized.unit, time: time,
            reason: (state === 'recorded' ? 'Recorded observation ' : 'Observed ') +
                new Date(time).toLocaleString() };
    }

    function discover(data) {
        // Native schema-2: iterate the flat observations map directly.
        if (presentation.native) {
            Object.entries(data?.observations || {}).forEach(function ([signalId, obs]) {
                if (!channels.has(signalId)) {
                    const sensor = Object.hasOwn(catalog.nativeIndex, signalId) && catalog.nativeIndex[signalId];
                    const label = sensor ? sensor.label
                        : (obs && obs.label) || signalId.split('/')[0].replace(/\./g, ' / ').replace(/_/g, ' ');
                    const sourceLabel = signalId.startsWith('fobd.bcm.') ? 'BCM'
                        : signalId.startsWith('fobd.') ? 'Ford enhanced' : 'OBD-II';
                    channels.set(signalId, {
                        key: signalId, path: signalId,
                        label: label,
                        decimals: sensor ? sensor.decimals : 2,
                        sourceLabel: sourceLabel
                    });
                }
            });
            return;
        }
        // Legacy schema-1: walk streams.{name}.samples tree.
        function visit(node, path) {
            if (!node || typeof node !== 'object' || Array.isArray(node)) return;
            if (node.samples && typeof node.samples === 'object') {
                const supported = Array.isArray(node.supported_commands) ? node.supported_commands : [];
                const names = new Set(Object.keys(node.samples).concat(Object.keys(node.errors || {}), supported));
                names.forEach(function (name) {
                    if (typeof name !== 'string' || !name) return;
                    const channelPath = path + '.samples.' + name;
                    const named = catalog.sensors[name];
                    if (!channels.has(channelPath)) channels.set(channelPath, {
                        key: channelPath, path: channelPath,
                        label: named ? named.label : node.samples[name] && node.samples[name].label || name.replaceAll('_', ' '),
                        decimals: named ? named.decimals : 2,
                        sourceLabel: path.replace(/^streams\./, '').replaceAll('.', ' / ')
                    });
                });
            }
            Object.entries(node).forEach(function ([name, value]) {
                if (name !== 'samples' && name !== 'errors' && name !== 'connection') visit(value, path + '.' + name);
            });
        }
        Object.entries(data && data.streams || {}).forEach(function ([name, stream]) {
            visit(stream, 'streams.' + name);
        });
    }

    function collectHistory(data, context) {
        channels.forEach(function (definition, path) {
            const sample = resolve(data, path, Date.now(), context);
            const number = numericValue(sample.value);
            if (!['live', 'recorded'].includes(sample.state) || number === null) {
                histories.delete(path);
                return;
            }
            // Generic PIDs can switch responders within one adapter session.
            // Never draw a trend across modules, missing intervals or a reversed clock.
            const obs = context?.native && data?.observations?.[path];
            const source = obs ? JSON.stringify([obs.source_id, obs.module_id]) : null;
            let points = histories.get(path) || [];
            const last = points.at(-1);
            if (last && (last.unit !== sample.unit || last.source !== source || sample.time < last.time ||
                sample.time - last.time > catalog.staleAfterMs)) points = [];
            if (!points.length || points[points.length - 1].time !== sample.time) {
                points.push({ value: number, unit: sample.unit, time: sample.time, source: source });
                histories.set(path, points.slice(-catalog.historyLimit));
            }
        });
    }

    function element(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    function svgElement(tag, attributes) {
        const node = document.createElementNS(SVG, tag);
        Object.entries(attributes).forEach(function ([key, value]) { node.setAttribute(key, String(value)); });
        return node;
    }

    function savedPreferences(id) {
        try {
            const value = JSON.parse(localStorage.getItem(STORE) || '{}');
            return value && value[id] || {};
        } catch { return {}; }
    }

    function savePreferences(view) {
        try {
            const saved = JSON.parse(localStorage.getItem(STORE) || '{}');
            const all = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
            all[view.id] = view.preferences;
            localStorage.setItem(STORE, JSON.stringify(all));
        } catch { view.notice.textContent = 'Layout could not be saved in this browser; it still works for this session.'; }
    }

    function selectControl(toolbar, id, label, options, value, onChange) {
        const wrapper = element('label', 'live-view-control', label);
        wrapper.htmlFor = id;
        const select = element('select');
        select.id = id;
        options.forEach(function (item) {
            const option = element('option', '', item.label);
            option.value = item.value;
            select.appendChild(option);
        });
        select.value = value;
        select.addEventListener('change', function () { onChange(select.value); });
        wrapper.appendChild(select);
        toolbar.appendChild(wrapper);
        return select;
    }

    function definitionFor(key) { return Object.hasOwn(catalog.sensors, key) ? catalog.sensors[key] : channels.get(key); }

    function selectedMode(view) {
        const available = catalog.modes[view.preset.id] || [];
        return available.find(function (mode) { return mode.id === view.preferences.modes[view.preset.id]; }) || available[0] || null;
    }

    function preferenceKey(view) {
        const mode = selectedMode(view);
        return view.preset.id + (mode ? '/' + mode.id : '');
    }

    function defaultWidgets(view) {
        if (view.preset.allStreams) return [...channels.keys()].sort();
        const mode = selectedMode(view);
        return mode ? mode.widgets.map(function (item) { return item.key; }) : view.preset.tiles;
    }

    function bindingKey(view, definition) {
        return pathFor(definition, view.preset) || 'unbound:' + definition.key;
    }

    function uniqueWidgets(view, keys) {
        const seen = new Set();
        return keys.filter(function (key) {
            const definition = definitionFor(key);
            if (!definition) return false;
            const binding = bindingKey(view, definition);
            if (seen.has(binding)) return false;
            seen.add(binding);
            return true;
        });
    }

    function createReading(view, definition, gauge, specification) {
        const kind = specification && specification.kind || (gauge ? 'radial' : 'numeric');
        const card = element('article', (kind === 'numeric' ? 'live-tile' : 'live-gauge') + ' live-flipcard');
        card.dataset.state = 'unavailable';
        card.dataset.widget = definition.key;
        card.dataset.kind = kind;
        card.dataset.slot = specification && specification.slot || 'support';
        card.setAttribute('aria-label', definition.label + ' widget');
        const inner = element('div', 'live-flip-inner');
        const front = element('section', 'live-card-front');
        const back = element('section', 'live-card-back');
        const flip = element('button', 'live-card-flip', 'Schema');
        const returnButton = element('button', 'live-card-return', 'Reading');
        flip.type = returnButton.type = 'button';
        flip.setAttribute('aria-label', 'Show schema for ' + definition.label);
        returnButton.setAttribute('aria-label', 'Show reading for ' + definition.label);
        back.id = view.id + '-schema-' + encodeURIComponent(definition.key);
        flip.setAttribute('aria-controls', back.id);
        front.append(flip, element('div', kind === 'numeric' ? 'live-tile-label' : 'live-gauge-label', definition.label));
        let fill = null;
        let endLabel = null;
        const face = kind !== 'numeric' ? element('div', 'live-gauge-face') : front;
        if (kind !== 'numeric') {
            const isBar = kind === 'bar';
            const dial = svgElement('svg', { viewBox: isBar ? '0 0 240 80' : '0 0 240 160', class: 'live-gauge-dial', 'aria-hidden': 'true' });
            const shape = isBar ? 'M15 55 H225' : 'M20 130 A100 100 0 0 1 220 130';
            dial.appendChild(svgElement('path', { d: shape, class: 'gauge-track' }));
            fill = svgElement('path', { d: shape, class: 'gauge-fill', pathLength: 100, visibility: 'hidden' });
            dial.appendChild(fill);
            for (let index = 0; index <= 8; index += 1) {
                const angle = Math.PI + index * Math.PI / 8;
                dial.appendChild(svgElement('line', {
                    x1: isBar ? 15 + index * 210 / 8 : 120 + Math.cos(angle) * 88,
                    y1: isBar ? 42 : 130 + Math.sin(angle) * 88,
                    x2: isBar ? 15 + index * 210 / 8 : 120 + Math.cos(angle) * 94,
                    y2: isBar ? 48 : 130 + Math.sin(angle) * 94, class: 'gauge-tick'
                }));
            }
            const start = svgElement('text', { x: isBar ? 15 : 25, y: isBar ? 76 : 152, class: 'gauge-scale' });
            start.textContent = '0';
            endLabel = svgElement('text', { x: 225, y: isBar ? 76 : 152, class: 'gauge-scale', 'text-anchor': 'end' });
            dial.append(start, endLabel);
            face.appendChild(dial);
        }
        const reading = element('div', kind !== 'numeric' ? 'live-gauge-reading' : 'live-tile-reading');
        const value = element('strong', 'live-value', missing);
        const unit = element('span', 'live-unit', '');
        reading.append(value, unit);
        const status = element('small', 'live-sample-status', 'Waiting for a sample');
        face.appendChild(reading);
        if (kind !== 'numeric') front.appendChild(face);
        front.appendChild(status);
        if (definition.sourceLabel) front.appendChild(element('small', 'live-channel-source', 'Source: ' + definition.sourceLabel));
        const history = element('div', 'live-history');
        front.appendChild(history);
        const path = pathFor(definition, view.preset);
        const read = element('button', 'btn btn-secondary', 'Read Ford sensor');
        read.type = 'button';
        read.hidden = true;
        read.addEventListener('click', async function () {
            const signal = signalDefinitionIndex.get(path);
            if (read.disabled || presentation.mode !== 'live' || signal?.request?.kind !== 'ford_did') return;
            read.disabled = true;
            read.dataset.busy = 'true';
            try {
                await window.DarbotNativeApi.readFordSignal(signal.request.catalog_id);
            } catch (error) { status.textContent = error.message; }
            finally { delete read.dataset.busy; }
        });
        front.appendChild(read);
        const schema = element('pre', 'live-schema-json');
        schema.tabIndex = 0;
        schema.setAttribute('aria-label', definition.label + ' schema and provenance');
        const share = element('button', 'btn btn-secondary', 'Copy native definition card');
        share.type = 'button';
        share.disabled = true;
        share.addEventListener('click', async function () {
            if (!cardComposer || !signalCardIndex.has(path)) return;
            try {
                const mode = selectedMode(view);
                const deck = await cardComposer([path], { vehicle_view: view.preset.label,
                    drive_mode_view: mode && mode.label || null });
                await navigator.clipboard.writeText(JSON.stringify(deck, null, 2));
                share.textContent = 'Definition copied (no vehicle readings)';
            } catch (error) {
                share.textContent = 'Could not copy definition';
                share.title = error.message;
            }
        });
        back.append(returnButton, element('h5', 'live-schema-title', definition.label),
            element('p', 'live-schema-context', 'Binding, observation quality and presentation context. Null means not supplied.'), share, schema);
        inner.append(front, back);
        card.appendChild(inner);
        const flipKey = preferenceKey(view) + '/' + definition.key;
        function showBack(flipped, focus) {
            card.dataset.flipped = String(flipped);
            front.inert = flipped;
            back.inert = !flipped;
            back.hidden = !flipped;
            front.setAttribute('aria-hidden', String(flipped));
            back.setAttribute('aria-hidden', String(!flipped));
            flip.setAttribute('aria-expanded', String(flipped));
            if (flipped) view.flipped.add(flipKey);
            else view.flipped.delete(flipKey);
            if (focus) (flipped ? returnButton : flip).focus({ preventScroll: true });
        }
        flip.addEventListener('click', function () {
            // A newly opened schema must reflect the current cached observation immediately.
            renderReadings(view);
            const viewport = window.DarbotViewportCards;
            if (viewport && viewport.isReady()) {
                showBack(true, false);
                viewport.openSchema(card, back, definition.label, function () { showBack(false, true); });
            } else showBack(true, true);
        });
        returnButton.addEventListener('click', function () { showBack(false, true); });
        card.addEventListener('keydown', function (event) {
            if (event.key === 'Escape' && card.dataset.flipped === 'true') {
                event.stopPropagation();
                showBack(false, true);
            }
        });
        showBack(view.flipped.has(flipKey), false);
        return { card: card, value: value, unit: unit, status: status, history: history,
            fill: fill, endLabel: endLabel, definition: definition, path: path, schema: schema, share: share, read: read };
    }

    function rebuildStage(view) {
        view.stage.textContent = '';
        view.stage.dataset.layout = view.preset.layout;
        view.stage.dataset.theme = view.preferences.theme;
        view.stage.dataset.background = view.preferences.background;
        view.stage.dataset.motion = view.preferences.motion;
        view.heading.textContent = (presentation.mode === 'recorded' ? 'Recorded / ' : '') + view.preset.label;
        view.description.textContent = view.preset.description;
        view.readings = [];
        view.channelKey = [...channels.keys()].sort().join('|');
        const mode = selectedMode(view);
        view.stage.dataset.vehicle = view.preset.id;
        view.stage.dataset.driveMode = mode ? mode.id : 'overview';
        if (view.preset.allStreams) {
            view.centerStatus = element('p', 'live-stream-summary');
            const grid = element('div', 'live-view-tiles');
            const key = preferenceKey(view);
            const hidden = view.preferences.hidden[key] || [];
            const keys = uniqueWidgets(view, defaultWidgets(view).concat(view.preferences.extras[key] || [])
                .filter(function (widget) { return !hidden.includes(widget); }));
            keys.forEach(function (widget) {
                const reading = createReading(view, definitionFor(widget), false);
                grid.appendChild(reading.card);
                view.readings.push(reading);
            });
            view.stage.append(view.centerStatus, grid);
            if (!keys.length) grid.appendChild(element('p', '', 'No sample paths have been reported yet. Connect an adapter or open a recording.'));
            renderReadings(view);
            return;
        }
        if (mode) {
            const banner = element('div', 'drive-mode-banner');
            view.sourceHeading = element('div', 'drive-mode-kicker', view.preset.label + ' / ' +
                (presentation.mode === 'recorded' ? 'RECORDED OBSERVATIONS' : 'LIVE OBSERVATIONS'));
            banner.append(view.sourceHeading, element('h4', 'drive-mode-title', mode.label),
                element('p', 'drive-mode-description', mode.description),
                element('small', 'drive-mode-truth', 'Manual layout selection. Vehicle-reported drive mode is unavailable. No vehicle settings are changed.'));
            view.centerStatus = element('p', 'drive-mode-data-status');
            banner.appendChild(view.centerStatus);
            if (window.DarbotModeScenes) {
                banner.appendChild(window.DarbotModeScenes.create({
                    vehicleId: view.preset.id, modeId: mode.id
                }));
            }
            const board = element('div', 'mode-board');
            board.dataset.modeLayout = mode.layout;
            const key = preferenceKey(view);
            const hidden = view.preferences.hidden[key] || [];
            const extras = view.preferences.extras[key] || [];
            const widgets = mode.widgets.concat(extras.filter(function (extra) {
                return !mode.widgets.some(function (item) { return item.key === extra; });
            }).map(function (extra) { return { key: extra, kind: 'numeric', slot: 'support' }; }));
            const seenBindings = new Set();
            widgets.forEach(function (specification) {
                if (hidden.includes(specification.key)) return;
                const definition = definitionFor(specification.key);
                if (!definition) return;
                const binding = bindingKey(view, definition);
                if (seenBindings.has(binding)) return;
                seenBindings.add(binding);
                const reading = createReading(view, definition, specification.kind !== 'numeric', specification);
                board.appendChild(reading.card);
                view.readings.push(reading);
            });
            view.stage.append(banner, board);
            renderReadings(view);
            return;
        }
        const gauges = element('div', 'live-view-gauges');
        const left = createReading(view, catalog.sensors.RPM, true);
        const right = createReading(view, catalog.sensors.SPEED, true);
        const center = element('div', 'live-view-center');
        view.sourceHeading = element('small', '', presentation.mode === 'recorded' ?
            'DARBOT / RECORDED OBSERVATIONS' : 'DARBOT / LIVE OBSERVATIONS');
        center.appendChild(view.sourceHeading);
        center.appendChild(element('h4', '', view.preset.label));
        view.centerStatus = element('p', '', 'Waiting for provider');
        center.appendChild(view.centerStatus);
        center.appendChild(element('small', '', 'View preset - not vehicle identification'));
        if (view.preset.note) center.appendChild(element('p', 'live-stream-summary', view.preset.note));
        gauges.append(left.card, center, right.card);
        view.stage.appendChild(gauges);
        view.readings.push(left, right);
        const auxiliary = element('div', 'live-view-tiles live-view-auxiliary');
        const grid = element('div', 'live-view-tiles');
        const hidden = view.preferences.hidden[preferenceKey(view)] || [];
        const extras = view.preferences.extras[preferenceKey(view)] || [];
        const keys = uniqueWidgets(view, view.preset.tiles.concat(extras).filter(function (key) {
            const definition = definitionFor(key);
            return !hidden.includes(key) && definition && ![pathFor(catalog.sensors.RPM, view.preset), pathFor(catalog.sensors.SPEED, view.preset)]
                .includes(pathFor(definition, view.preset));
        }));
        let tileIndex = 0;
        keys.forEach(function (key) {
            if (hidden.includes(key)) return;
            const definition = definitionFor(key);
            if (!definition) return;
            const reading = createReading(view, definition, false);
            const target = view.preset.layout === 'cluster' && tileIndex < 4 ? auxiliary : grid;
            target.appendChild(reading.card);
            tileIndex += 1;
            view.readings.push(reading);
        });
        if (auxiliary.childElementCount) view.stage.prepend(auxiliary);
        view.stage.appendChild(grid);
        renderReadings(view);
    }

    function rebuildPicker(view) {
        const key = preferenceKey(view) + ':' + [...channels.keys()].sort().join('|') + ':' + presentation.native;
        if (view.pickerKey === key) return;
        view.pickerKey = key;
        view.options.textContent = '';
        const defaults = new Set(defaultWidgets(view));
        const hidden = view.preferences.hidden[preferenceKey(view)] || [];
        const extras = view.preferences.extras[preferenceKey(view)] || [];
        const catalogKeys = Object.keys(catalog.sensors);
        const keys = view.preset.allStreams ? [...channels.keys(), ...catalogKeys] : [...catalogKeys, ...channels.keys()];
        const definitions = uniqueWidgets(view, keys).map(definitionFor);
        const selectedBindings = new Set([...defaults, ...extras].filter(function (widget) {
            return !hidden.includes(widget) && definitionFor(widget);
        }).map(function (widget) { return bindingKey(view, definitionFor(widget)); }));
        definitions.filter(function (definition) {
            return view.preset.allStreams || selectedMode(view) ||
                ![pathFor(catalog.sensors.RPM, view.preset), pathFor(catalog.sensors.SPEED, view.preset)]
                    .includes(pathFor(definition, view.preset));
        }).forEach(function (definition) {
            const label = element('label');
            const checkbox = element('input');
            checkbox.type = 'checkbox';
            const binding = bindingKey(view, definition);
            checkbox.checked = selectedBindings.has(binding);
            checkbox.addEventListener('change', function () {
                const removed = new Set(view.preferences.hidden[preferenceKey(view)] || []);
                const added = new Set(view.preferences.extras[preferenceKey(view)] || []);
                const aliases = keys.filter(function (widget) { return bindingKey(view, definitionFor(widget)) === binding; });
                aliases.forEach(function (alias) {
                    added.delete(alias);
                    if (checkbox.checked) removed.delete(alias);
                    else removed.add(alias);
                });
                if (checkbox.checked && !aliases.some(function (alias) { return defaults.has(alias); })) added.add(definition.key);
                view.preferences.hidden[preferenceKey(view)] = [...removed];
                view.preferences.extras[preferenceKey(view)] = [...added];
                savePreferences(view);
                rebuildStage(view);
            });
            label.append(checkbox, element('span', '', definition.label));
            const path = pathFor(definition, view.preset);
            label.appendChild(element('small', '', path || 'Provider binding required'));
            view.options.appendChild(label);
        });
    }

    function renderHistory(reading, system, state) {
        const points = histories.get(reading.path) || EMPTY_HISTORY;
        const speedUnit = bindings.getSpeedUnit();
        if (reading.historyPoints === points && reading.historySystem === system &&
            reading.historyState === state && reading.historySpeedUnit === speedUnit) return;
        reading.historyPoints = points;
        reading.historySystem = system;
        reading.historyState = state;
        reading.historySpeedUnit = speedUnit;
        reading.history.textContent = '';
        if (!['live', 'recorded'].includes(state) || points.length < 2) return;
        const values = points.map(function (point) { return convert(point.value, point.unit, system).value; });
        if (!values.every(Number.isFinite)) return;
        const low = Math.min(...values);
        const high = Math.max(...values);
        const firstTime = points[0].time;
        const span = Math.max(1, points[points.length - 1].time - firstTime);
        const line = values.map(function (value, index) {
            return ((points[index].time - firstTime) / span * 140).toFixed(2) + ',' +
                (high === low ? 15 : 28 - (value - low) / (high - low) * 26).toFixed(2);
        }).join(' ');
        const graph = svgElement('svg', { viewBox: '0 0 140 30', role: 'img',
            'aria-label': state === 'recorded' ? 'Stored observations through the selected snapshot' : 'Recent observed samples' });
        graph.appendChild(svgElement('polyline', { points: line, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5 }));
        reading.history.appendChild(graph);
        reading.history.appendChild(element('small', '', (state === 'recorded' ? 'Recorded' : 'Observed') + ' min / max: ' +
            low.toFixed(reading.definition.decimals) + ' / ' + high.toFixed(reading.definition.decimals)));
    }

    function renderSchema(view, reading, sample, converted, deferDetails) {
        const now = Date.now();
        if (deferDetails && reading.card.dataset.flipped !== 'true' &&
            reading.schemaRenderedAt !== undefined && now - reading.schemaRenderedAt < SCHEMA_RENDER_DELAY_MS) return;
        reading.schemaRenderedAt = now;
        // Native schema-2: observations is a flat map keyed by signal ID.
        const raw = reading.path
            ? (presentation.native
                ? (snapshot && snapshot.observations && snapshot.observations[reading.path] || {})
                : (bindings.getPath(snapshot, reading.path) || {}))
            : {};
        // For native mode, connection is at snapshot.connection; legacy uses native_connection.
        const nativeConn = presentation.native ? snapshot && snapshot.connection : snapshot && snapshot.native_connection;
        const sigDef = presentation.native ? signalDefinitionIndex.get(reading.path) : null;
        const nativeCard = presentation.native ? signalCardIndex.get(reading.path) : null;
        reading.share.disabled = !nativeCard || !cardComposer;
        const timing = presentation.native && presentation.mode === 'live' &&
            nativeConn && nativeConn.vehicle_connected === true &&
            acquisition && acquisition.vehicle_connected === true && acquisition.signals && acquisition.signals[raw.signal_id];
        const mode = selectedMode(view);
        const reference = view.preset.id === 'explorer-st-2020' ? catalog.references.explorer
            : view.preset.id === 'raptor-2017' ? catalog.references.raptor : null;
        const stream = presentation.native ? null : (reading.path ? bindings.getPath(snapshot, reading.path.split('.').slice(0, 2).join('.')) : null);
        const provider = presentation.native ? nativeProvider(reading.path) : (stream && stream.provider || null);
        const complex = sample.value !== null && typeof sample.value === 'object';
        const display = {
            value: complex ? null : converted.value,
            collection_length: Array.isArray(sample.value) ? sample.value.length : null,
            unit: converted.unit || null, unit_system: view.preferences.units,
            speed_unit: bindings.getSpeedUnit(),
            widget_kind: reading.card.dataset.kind,
            range_is_vehicle_limit: false
        };
        const schemaText = JSON.stringify({
            native_definition_card: nativeCard || null,
            contract: {
                observation: presentation.native ? 'schemas/automotive/observation.schema.json' : 'telemetry snapshot 1.0 sample',
                snapshot_schema: snapshot && snapshot.schema_version || null,
                source_path: presentation.native ? (nativeCard && nativeCard.binding.observation_pointer || null) : (raw.source_path || null),
                field: reading.definition.key,
                path: reading.path || null,
                binding_configured: Boolean(reading.path)
            },
            context: {
                vehicle_view: view.preset.label,
                drive_mode_view: mode && mode.label || null,
                drive_mode_selection: 'manual presentation only',
                vehicle_reported_mode: null,
                presentation: presentation.mode,
                recording_id: presentation.sessionId || null,
                background: view.preferences.background,
                motion_preference: view.preferences.motion,
                illustration: 'Decorative mode artwork; never a vehicle-state observation'
            },
            observation: {
                signal_id: raw.signal_id || null,
                source_id: raw.source_id || null,
                module_id: raw.module_id || null,
                provider: provider,
                observed_at: raw.observed_at ?? raw.timestamp ?? null,
                source_unit: raw.unit || null,
                quality: raw.quality || null,
                effective_quality: sample.state,
                reason: reading.status.textContent,
                raw_hex: raw.raw_hex || null,
                obd_mode: sigDef ? (sigDef.mode ?? null) : (raw.mode ?? null),
                obd_pid: sigDef ? (sigDef.pid ?? null) : (raw.pid ?? null),
                request: sigDef ? (sigDef.request || null) : (raw.request || null),
                decoded_state: raw.state || null,
                provenance: raw.provenance || (sigDef && sigDef.provenance) || null
            },
            display: display,
            acquisition_timing: timing ? {
                requested_interval_ms: timing.requested_interval_ms,
                measured_last_sample_interval_ms: timing.last_sample_interval_ms,
                measured_longest_sample_interval_ms: timing.longest_sample_interval_ms,
                last_query_duration_ms: timing.last_query_duration_ms,
                last_query_finished_at: timing.last_query_finished_at,
                query_count: timing.query_count,
                successful_sample_count: timing.successful_sample_count,
                sample_age_ms_at_metrics_read: timing.sample_age_ms,
                requested_rates_are_guarantees: acquisition.requested_rates_are_guarantees
            } : null,
            freshness_limit_ms: catalog.staleAfterMs,
            catalog_reference: reference,
            layout_provenance: 'Original Darbot design; factory mode names, not a factory pixel replica'
        }, null, 2);
        if (reading.schema.textContent !== schemaText) reading.schema.textContent = schemaText;
    }

    function renderReadings(view, options) {
        view.container.dataset.presentationMode = presentation.mode;
        view.container.setAttribute('aria-label', (presentation.mode === 'recorded' ? 'Recorded' : 'Live') +
            ' telemetry viewport / ' + view.preset.label);
        const counts = { live: 0, recorded: 0, stale: 0, unsupported: 0, no_data: 0, error: 0, unavailable: 0 };
        view.readings.forEach(function (reading) {
            const sample = resolve(snapshot, reading.path, Date.now(), presentation);
            const signal = signalDefinitionIndex.get(reading.path);
            reading.read.hidden = !presentation.native || signal?.request?.kind !== 'ford_did';
            reading.read.disabled = reading.read.dataset.busy === 'true' || presentation.mode !== 'live' ||
                !snapshot || !snapshot.connection || snapshot.connection.vehicle_connected !== true;
            const converted = convert(sample.value, sample.unit, view.preferences.units);
            const value = converted.value;
            const usable = sample.state === 'live' || sample.state === 'recorded';
            // Native schema-2: raw observation is keyed by signal ID in observations map.
            const raw = reading.path
                ? (presentation.native
                    ? (snapshot && snapshot.observations && snapshot.observations[reading.path])
                    : bindings.getPath(snapshot, reading.path))
                : null;
            const decoded = raw && raw.state;
            const stateLabel = decoded && decoded.kind === 'enumeration' ? decoded.label
                : decoded && decoded.kind === 'boolean' ? String(decoded.value) : null;
            reading.card.dataset.state = sample.state;
            counts[sample.state] = (counts[sample.state] || 0) + 1;
            reading.value.textContent = !usable ? missing
                : stateLabel !== null && stateLabel !== undefined ? stateLabel
                : Array.isArray(value) ? value.length + ' items'
                    : value && typeof value === 'object' ? 'Structured data'
                        : bindings.formatSample({ value: value }, reading.definition.decimals, false);
            reading.unit.textContent = usable ? bindings.displayUnit(converted.unit) || '' : '';
            reading.status.textContent = !reading.path ? reading.definition.reason : sample.reason;
            reading.card.title = reading.status.textContent;
            if (reading.fill) {
                const rpm = reading.definition.key === 'RPM';
                const speed = reading.definition.key === 'SPEED';
                const percentage = ['FUEL_LEVEL', 'ENGINE_LOAD', 'THROTTLE_POS'].includes(reading.definition.key);
                const max = rpm ? 8000 : percentage ? 100 : converted.unit === 'mile_per_hour' ? 160 : 240;
                const number = numericValue(value);
                const expectedUnit = rpm ? converted.unit === 'revolutions_per_minute' || converted.unit === 'rpm'
                    : speed ? converted.unit === 'kilometer_per_hour' || converted.unit === 'mile_per_hour'
                        : percentage && (converted.unit === 'percent' || converted.unit === '%');
                reading.fill.setAttribute('visibility', usable && number !== null && expectedUnit ? 'visible' : 'hidden');
                reading.fill.style.strokeDasharray = '100';
                reading.fill.style.strokeDashoffset = String(100 - Math.max(0, Math.min(1, (number || 0) / max)) * 100);
                reading.endLabel.textContent = rpm ? '8,000 rpm' : expectedUnit ? max + ' ' + bindings.displayUnit(converted.unit) : 'Units pending';
            }
            renderHistory(reading, view.preferences.units, sample.state);
            renderSchema(view, reading, sample, converted, Boolean(options && options.deferDetails));
        });
        const summary = presentation.native || presentation.mode === 'recorded' ?
            Object.entries(counts).filter(function ([state, count]) {
                return count || state === (presentation.mode === 'recorded' ? 'recorded' : 'live');
            }).map(function ([state, count]) { return count + ' ' + state.replaceAll('_', ' '); }).join(' / ') :
            counts.live + ' live / ' + counts.stale + ' stale / ' + (view.readings.length - counts.live - counts.stale) + ' unavailable';
        view.health.textContent = summary;
        view.health.dataset.state = presentation.mode === 'recorded' ? 'recorded' : counts.live ? 'live' : 'unavailable';
        view.centerStatus.textContent = counts.live || counts.recorded ? summary :
            presentation.mode === 'recorded' ? 'No available observations at this stored selection' : 'No fresh readings for this view';
        const stream = presentation.native ? null : bindings.getPath(snapshot, 'streams.' + sourceFor(view.preset));
        let sourceLabel;
        if (presentation.native) {
            if (view.preset.allStreams) {
                const ns = [...new Set(view.readings.map(function (r) {
                    return r.path && r.path.split('.')[0];
                }).filter(Boolean))].join(', ');
                sourceLabel = 'Reported namespaces: ' + (ns || 'none');
            } else {
                sourceLabel = 'Source: ' + nativeProvider(view.preset.source === 'fobd' ? 'fobd.' : 'obd2.');
            }
        } else {
            sourceLabel = view.preset.allStreams
                ? 'Reported streams: ' + ([...new Set(view.readings.map(function (reading) {
                    return reading.path && reading.path.split('.')[1];
                }).filter(Boolean))].join(', ') || 'none')
                : 'Source: ' + (stream && stream.provider || sourceFor(view.preset));
        }
        view.footer.textContent = (presentation.mode === 'recorded' ? 'Recorded session: ' + presentation.sessionId + ' | ' : '') +
            sourceLabel +
            (!presentation.native && !view.preset.allStreams && stream && stream.coverage ? ' | ' + stream.coverage : '') +
            (presentation.mode === 'recorded' ? ' | Quality is evaluated at stored snapshot time; no live vehicle requests.' :
                ' | Samples expire after 30 seconds. No data is generated by this view.') +
            (presentation.native ? ' Ford and Holley presets do not establish native provider capability.' : '');
    }

    function refreshModeControl(view) {
        const modes = catalog.modes[view.preset.id] || [];
        const select = view.modeSelect;
        select.textContent = '';
        modes.forEach(function (mode) {
            const option = element('option', '', mode.label);
            option.value = mode.id;
            select.appendChild(option);
        });
        select.parentElement.hidden = !modes.length;
        select.disabled = !modes.length;
        const mode = selectedMode(view);
        if (mode) {
            select.value = mode.id;
            view.preferences.modes[view.preset.id] = mode.id;
        }
    }

    function mount(container, defaultPreset) {
        if (!container) return null;
        const saved = savedPreferences(container.id);
        const preset = catalog.presets.find(function (item) { return item.id === saved.preset; }) ||
            catalog.presets.find(function (item) { return item.id === defaultPreset; }) || catalog.presets[0];
        const preferences = {
            preset: preset.id,
            theme: ['sport', 'tech', 'classic', 'minimalist'].includes(saved.theme) ? saved.theme : 'sport',
            units: ['source', 'metric', 'us'].includes(saved.units) ? saved.units : 'source',
            background: ['scene', 'grid', 'plain'].includes(saved.background) ? saved.background : 'scene',
            motion: ['subtle', 'off'].includes(saved.motion) ? saved.motion : 'subtle',
            hidden: saved.hidden && typeof saved.hidden === 'object' ? saved.hidden : {},
            extras: saved.extras && typeof saved.extras === 'object' ? saved.extras : {},
            modes: saved.modes && typeof saved.modes === 'object' && !Array.isArray(saved.modes) ? saved.modes : {}
        };
        // Local preference corruption must never stop telemetry rendering.
        ['hidden', 'extras'].forEach(function (key) {
            Object.keys(preferences[key]).forEach(function (id) {
                if (!Array.isArray(preferences[key][id])) delete preferences[key][id];
            });
        });
        container.classList.add('live-view-shell');
        const view = { id: container.id, container: container, preset: preset, preferences: preferences, flipped: new Set() };
        const toolbar = element('div', 'live-view-toolbar');
        const heading = element('div', 'live-view-heading');
        view.heading = element('h3');
        view.description = element('p');
        heading.append(view.heading, view.description);
        view.health = element('p', 'live-view-health');
        view.health.setAttribute('role', 'status');
        view.stage = element('div', 'live-view-stage');
        view.notice = element('p', 'live-view-notice');
        view.footer = element('p', 'live-view-footer');
        selectControl(toolbar, view.id + '-preset', 'Viewport', catalog.presets.map(function (item) {
            return { value: item.id, label: item.label };
        }), preset.id, function (value) {
            view.preset = catalog.presets.find(function (item) { return item.id === value; });
            view.preferences.preset = value;
            refreshModeControl(view);
            savePreferences(view);
            rebuildStage(view);
            rebuildPicker(view);
        });
        view.modeSelect = selectControl(toolbar, view.id + '-mode', 'Drive mode view', [], '', function (value) {
            view.preferences.modes[view.preset.id] = value;
            savePreferences(view);
            rebuildStage(view);
            rebuildPicker(view);
        });
        view.modeSelect.parentElement.classList.add('drive-mode-select');
        refreshModeControl(view);
        selectControl(toolbar, view.id + '-theme', 'Style', ['sport', 'tech', 'classic', 'minimalist'].map(function (name) {
            return { value: name, label: name[0].toUpperCase() + name.slice(1) };
        }), preferences.theme, function (value) {
            view.preferences.theme = value;
            view.stage.dataset.theme = value;
            savePreferences(view);
        });
        view.speedUnitSelect = selectControl(toolbar, view.id + '-speed-units', 'Speed units (all views)', [
            { value: 'mile_per_hour', label: 'MPH' }, { value: 'kilometer_per_hour', label: 'km/h' }
        ], bindings.getSpeedUnit(), function (value) {
            view.notice.textContent = bindings.setSpeedUnit(value) ? '' : 'Speed units changed for this session; the preference could not be saved.';
        });
        window.addEventListener('darbot-speed-unit-change', function () {
            view.speedUnitSelect.value = bindings.getSpeedUnit();
            renderReadings(view);
        });
        selectControl(toolbar, view.id + '-units', 'Other display units', [
            { value: 'source', label: 'Source units' }, { value: 'metric', label: 'Metric' }, { value: 'us', label: 'US' }
        ], preferences.units, function (value) {
            view.preferences.units = value;
            savePreferences(view);
            renderReadings(view);
        });
        selectControl(toolbar, view.id + '-background', 'Background', [
            { value: 'scene', label: 'Mode illustration' },
            { value: 'grid', label: 'Night grid' },
            { value: 'plain', label: 'Plain' }
        ], preferences.background, function (value) {
            view.preferences.background = value;
            view.stage.dataset.background = value;
            savePreferences(view);
            renderReadings(view);
        });
        selectControl(toolbar, view.id + '-motion', 'Animation', [
            { value: 'subtle', label: 'Subtle mode transition' },
            { value: 'off', label: 'Off' }
        ], preferences.motion, function (value) {
            view.preferences.motion = value;
            view.stage.dataset.motion = value;
            savePreferences(view);
            renderReadings(view);
        });
        const fullscreen = element('button', '', 'Expand viewport');
        fullscreen.type = 'button';
        fullscreen.setAttribute('aria-pressed', 'false');
        function collapse() {
            container.classList.remove('is-expanded');
            fullscreen.textContent = 'Expand viewport';
            fullscreen.setAttribute('aria-pressed', 'false');
            expandedView = null;
        }
        fullscreen.addEventListener('click', function () {
            if (window.DarbotViewportCards && window.DarbotViewportCards.isReady()) {
                window.DarbotViewportCards.toggleExpanded(container, fullscreen);
                return;
            }
            if (container.classList.contains('is-expanded')) collapse();
            else {
                if (expandedView) expandedView();
                container.classList.add('is-expanded');
                fullscreen.textContent = 'Exit expanded view';
                fullscreen.setAttribute('aria-pressed', 'true');
                expandedView = collapse;
            }
        });
        container.addEventListener('keydown', function (event) {
            if (event.key === 'Escape' && container.classList.contains('is-expanded')) collapse();
        });
        toolbar.appendChild(fullscreen);
        const picker = element('details', 'live-widget-picker');
        picker.appendChild(element('summary', '', 'Choose widgets and observed datastreams'));
        picker.appendChild(element('p', '', 'Select named widgets or any sample path reported by a provider. No additional vehicle queries are sent. Unbound slots need a verified provider; they are not substitute readings.'));
        view.options = element('div', 'live-widget-options');
        picker.appendChild(view.options);
        const addReported = element('button', '', 'Add all reported signals to this layout');
        addReported.type = 'button';
        addReported.addEventListener('click', function () {
            const key = preferenceKey(view);
            const defaults = new Set(defaultWidgets(view));
            const reported = new Set(channels.keys());
            if (!reported.size) {
                view.notice.textContent = 'No sample paths have been reported yet. No vehicle queries were sent.';
                return;
            }
            view.preferences.hidden[key] = (view.preferences.hidden[key] || []).filter(function (widget) {
                const definition = definitionFor(widget);
                return !definition || !reported.has(pathFor(definition, view.preset));
            });
            view.preferences.extras[key] = uniqueWidgets(view,
                [...defaults, ...(view.preferences.extras[key] || []), ...reported])
                .filter(function (widget) { return !defaults.has(widget); });
            savePreferences(view);
            view.pickerKey = null;
            rebuildStage(view);
            rebuildPicker(view);
            view.notice.textContent = 'Added reported sample paths. Unsupported readings remain labeled; no new vehicle queries were sent.';
        });
        picker.appendChild(addReported);
        const reset = element('button', '', 'Reset observed history');
        reset.type = 'button';
        reset.addEventListener('click', function () {
            histories.clear();
            instances.forEach(renderReadings);
        });
        picker.appendChild(reset);
        container.append(toolbar, heading, view.health, view.stage, picker, view.notice, view.footer);
        instances.push(view);
        rebuildStage(view);
        rebuildPicker(view);
        if (!freshnessTimer) freshnessTimer = window.setInterval(function () {
            instances.forEach(renderReadings);
            window.DarbotDesigner?.refresh();
        }, 1000);
        return view;
    }

    function update(data, context) {
        const previousPresentation = presentation;
        const isNativeCtx = context && typeof context.native === 'boolean' ? context.native
            : Boolean(data && data.presentation && data.presentation.runtime === 'rust');
        presentation = Object.assign({
            mode: data && data.presentation && data.presentation.mode || 'live',
            native: isNativeCtx
        }, context || {});
        // Native schema-2 uses 'connection' at top level; legacy schema-1 uses streams.obd2.connection.
        const connection = presentation.native
            ? (data && data.connection || {})
            : (bindings.getPath(data, 'streams.obd2.connection') || {});
        const connectedKey = presentation.native ? connection.vehicle_connected : connection.connected;
        const portKey = presentation.native ? connection.adapter_id : connection.port;
        const connectionKey = JSON.stringify([presentation.mode, presentation.native,
            presentation.mode === 'recorded' ? presentation.sessionId : connectedKey,
            presentation.mode === 'recorded' ? null : portKey, connection.protocol]);
        if (connectionKey !== historyConnectionKey) histories.clear();
        historyConnectionKey = connectionKey;
        snapshot = data;
        discover(data);
        if (presentation.mode === 'recorded' && Array.isArray(presentation.historySnapshots)) {
            histories.clear();
            presentation.historySnapshots.forEach(function (storedSnapshot) {
                discover(storedSnapshot);
                collectHistory(storedSnapshot, presentation);
            });
        } else collectHistory(data, presentation);
        instances.forEach(function (view) {
            if (previousPresentation.native !== presentation.native || previousPresentation.mode !== presentation.mode ||
                view.preset.allStreams && view.channelKey !== [...channels.keys()].sort().join('|')) {
                rebuildStage(view);
            }
            const extras = view.preferences.extras[preferenceKey(view)] || [];
            const hidden = view.preferences.hidden[preferenceKey(view)] || [];
            const newExtra = extras.some(function (key) {
                return definitionFor(key) && !hidden.includes(key) && !view.readings.some(function (reading) {
                    return bindingKey(view, reading.definition) === bindingKey(view, definitionFor(key));
                });
            });
            if (newExtra) rebuildStage(view);
            rebuildPicker(view);
            renderReadings(view, { deferDetails: presentation.native && presentation.mode === 'live' && presentation.cachedPoll });
        });
    }

    return { mount: mount, update: update, resolve: resolve, timestampMs: timestampMs, convert: convert,
        setAcquisition: function (metrics) { acquisition = metrics; },
        setSignalCards: function (cards, compose) {
            signalCardIndex = new Map((cards || []).filter(function (card) {
                return typeof card?.binding?.signal_id === 'string';
            }).map(function (card) { return [card.binding.signal_id, card]; }));
            cardComposer = compose;
        },
        setSignalDefinitions: function (definitions) {
            if (definitions === signalDefinitionSource) return;
            signalDefinitionSource = definitions;
            bindings.setSignalDefinitions(definitions);
            signalDefinitionIndex = new Map((definitions || []).map(function (d) { return [d.id, d]; }));
        }
    };
}));
