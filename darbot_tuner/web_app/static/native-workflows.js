(function () {
    'use strict';

    const client = window.DarbotNativeApi;
    const bindings = window.DarbotTelemetryBindings;
    const liveViews = window.DarbotLiveViews;
    let hooks = {};
    let signalDefinitions = [];
    let acquisition = null;
    let loadedSession = null;
    let displayedStoredSnapshot = null;
    let sampleIndex = 0;
    let replayActive = false;
    let recordingBusy = false;
    let exportBusy = false;
    let recordingDescriptors = [];
    let diagnosticsBusy = false;
    let fordReadBusy = false;
    let fordStatusInFlight = false;

    function byId(id) { return document.getElementById(id); }
    function text(id, value) {
        const node = byId(id);
        if (node) node.textContent = value == null ? bindings.UNAVAILABLE : String(value);
    }
    function node(tag, className, value) {
        const element = document.createElement(tag);
        if (className) element.className = className;
        if (value !== undefined) element.textContent = value == null ? bindings.UNAVAILABLE : String(value);
        return element;
    }
    function listen(id, event, handler) {
        const element = byId(id);
        if (element) element.addEventListener(event, handler);
    }
    function timestamp(value) {
        const time = liveViews.timestampMs(value);
        return Number.isFinite(time) ? new Date(time).toLocaleString() : bindings.UNAVAILABLE;
    }
    function readable(value) {
        if (value === null || value === undefined || value === '') return bindings.UNAVAILABLE;
        if (Array.isArray(value)) return value.length ? value.join(', ') : 'Not reported';
        return String(value);
    }
    function failure(error) {
        return (error.code ? error.code + ': ' : '') + client.errorMessage(error);
    }
    function facts(id, entries) {
        const target = byId(id);
        target.textContent = '';
        entries.forEach(function ([label, value]) {
            target.append(node('dt', '', label), node('dd', '', readable(value)));
        });
    }
    function emptyRow(body, columns, message) {
        body.textContent = '';
        const row = node('tr');
        const cell = node('td', '', message);
        cell.colSpan = columns;
        row.appendChild(cell);
        body.appendChild(row);
    }
    function disable(id, reason, descriptionId) {
        const element = byId(id);
        if (!element) return;
        element.disabled = true;
        element.dataset.nativeBlocked = 'true';
        element.setAttribute('aria-disabled', 'true');
        element.title = reason;
        if (descriptionId) element.setAttribute('aria-describedby', descriptionId);
    }

    function applyNativePolicy() {
        const externalReason = 'External applications are reference baselines, not native OBD Bot providers. Native process launching is not implemented.';
        document.querySelectorAll('[data-external-tool]').forEach(function (button) {
            disable(button.id, externalReason, 'external-tools-policy');
            text('tool-status-' + button.dataset.externalTool, 'Reference baseline / native launcher: not implemented.');
        });
        disable('external-tool-args', externalReason, 'external-tools-policy');
        text('external-tools-heading', 'Native providers & reference applications');
        text('external-tools-description', 'OBD Bot runs in Rust inside the native Tauri architecture. Reference applications remain visible for comparison; installing or launching one does not implement its capabilities in OBD Bot.');
        text('external-tools-policy', externalReason);
        text('tools-refresh', 'Refresh native capabilities');
        text('tools-output', 'External launch actions are unavailable in the native runtime. No external process has been started.');
        document.querySelectorAll('[data-page="external-tools"]').forEach(function (item) {
            item.textContent = 'Providers & references';
        });
        const quickReference = document.querySelector('[data-tool="external-tools"] h4');
        if (quickReference) quickReference.textContent = 'Providers & references';

        const holleyReason = 'The native runtime has no verified Holley BLE or RFCOMM provider. Display presets are presentation only; raw vehicle messages are blocked.';
        ['holley-connect', 'holley-disconnect', 'holley-refresh', 'holley-send',
            'holley-address', 'holley-port', 'holley-message', 'holley-encoding'].forEach(function (id) {
            disable(id, holleyReason, 'holley-status');
        });
        text('holley-runtime-description', 'This is a preserved legacy transport baseline, not a native OBD Bot capability. No Holley connection is established by choosing a display preset.');
        text('holley-status', holleyReason);
        text('holley-output', 'Native Holley transport unavailable. No Bluetooth message has been sent.');
        text('holley-send-warning', 'Native raw-message transmission is blocked. No arbitrary vehicle writes are enabled.');

        const canReason = 'Native CAN discovery and monitoring are not implemented. Arbitrary frame transmission remains policy-denied.';
        ['canbus-scan', 'canbus-monitor', 'canbus-inject'].forEach(function (id) {
            disable(id, canReason, 'canbus-description');
        });
        document.querySelectorAll('#canbus-send-form input, #canbus-send-form select, #canbus-send-form textarea')
            .forEach(function (element) { disable(element.id, canReason, 'canbus-description'); });
        text('canbus-description', canReason + ' The offline CAN log viewer is available through the link below. Imported recordings never establish a live connection. The transmit form is a preserved legacy reference.');
        text('canbus-send-warning', 'Vehicle-changing CAN transmission is blocked in OBD Bot.');
        text('canbus-output', 'No native CAN interface provider is available.');

        const writeReason = 'Clear-DTC is policy-denied in OBD Bot. It changes vehicle state and may erase diagnostic evidence or reset readiness monitors.';
        disable('clear-codes', writeReason, 'clear-codes-reason');
        text('clear-codes-reason', writeReason);
        disable('logging-profile', 'Native recording stores cached schema 2.0 snapshots; legacy coverage profiles do not apply.', 'logging-description');
        text('logging-description', 'Records real native schema 2.0 snapshots on this computer. Recording is read-only and does not add a second adapter query loop.');
        text('inventory-description', 'Signal definitions, supported IDs, observed values, and provider errors are separate. Native refresh reads the cache and definition inventory; it does not dispatch extra adapter queries.');
        text('full-snapshot-btn', 'Refresh cached observations & definitions');
        text('commands-description', 'Request an implemented read-only signal by the compatibility command in its returned definition. Unknown commands and vehicle-changing operations are blocked; stable signal IDs are shown in Live Data.');
        text('connection-settings-description', 'OBD Bot owns one adapter connection. An adapter state is distinct from a verified vehicle response; OBDLink is preferred during discovery.');
        text('fobd-description', 'Ford layouts are presentation presets over explicitly labeled generic OBD-II observations. Native enhanced-module coverage, security access, programming, and service procedures are not implied. The capability report below is the implementation evidence.');
        text('read-codes', 'Read native diagnostics');
        text('diagnostics-native-availability', 'Structured identity, readiness, and categorized trouble codes use OBD Bot. Disconnected, unsupported, and partial outcomes remain explicit.');
        text('diagnostic-response-heading', 'Native report / exact response');
        text('recordings-availability', 'Native recording browser available. A recording is stored data, not a live vehicle connection.');
    }

    async function loadCapabilities() {
        if (!client.isNative()) return [];
        const button = byId('tools-refresh');
        button.disabled = true;
        text('native-capabilities-status', 'Reading native implementation and availability descriptors...');
        const body = byId('native-capabilities-table').querySelector('tbody');
        try {
            const capabilities = await client.capabilities();
            body.textContent = '';
            capabilities.forEach(function (capability) {
                const row = node('tr');
                const identity = node('td');
                identity.append(node('strong', '', capability.label), node('code', 'native-id', capability.id));
                row.appendChild(identity);
                ['implementation', 'availability', 'access', 'reason'].forEach(function (field) {
                    row.appendChild(node('td', '', readable(capability[field])));
                });
                body.appendChild(row);
            });
            if (!capabilities.length) emptyRow(body, 5, 'No native capability descriptors were returned. No implementation is inferred.');
            text('native-capabilities-status', capabilities.length + ' native capability descriptors. Hardware availability does not imply implementation parity.');
            text('tools-capabilities', JSON.stringify(capabilities, null, 2));
            return capabilities;
        } catch (error) {
            emptyRow(body, 5, 'Native capability request unavailable: ' + failure(error));
            text('native-capabilities-status', 'Capability request failed: ' + failure(error));
            text('tools-capabilities', JSON.stringify(error.payload || { code: error.code || null, message: error.message }, null, 2));
            return null;
        } finally {
            button.disabled = false;
        }
    }

    async function loadFordCapabilities() {
        const capabilities = await loadCapabilities();
        if (!capabilities) {
            text('fobd-output', 'Native Ford capability request failed. No implementation or availability is inferred.');
            return;
        }
        const fordCapabilities = capabilities.filter(function (capability) {
            return /fobd|ford/i.test(capability.id || '') || /ford/i.test(capability.label || '');
        });
        text('fobd-output', fordCapabilities.length ? JSON.stringify(fordCapabilities, null, 2) :
            'No native Ford-specific provider descriptor was returned. Generic OBD-II presentation does not establish enhanced Ford coverage.');
    }

    function renderDiagnosticErrors(errors) {
        const target = byId('diagnostics-errors');
        target.textContent = '';
        if (!errors.length) {
            target.appendChild(node('p', '', 'No query errors were reported.'));
            return;
        }
        const list = node('ul', 'diagnostic-error-list');
        errors.forEach(function (error) {
            const item = node('li');
            item.append(node('code', '', readable(error.target) + ' / ' + readable(error.code)),
                node('span', '', readable(error.message)));
            list.appendChild(item);
        });
        target.appendChild(list);
    }

    function renderDtcCategories(report) {
        const target = byId('diagnostics-dtc-categories');
        target.textContent = '';
        ['stored', 'pending', 'permanent'].forEach(function (category) {
            const codes = (report.trouble_codes || []).filter(function (code) { return code.status === category; });
            const errors = (report.errors || []).filter(function (error) { return error.target === category + '_dtc'; });
            const card = node('section', 'native-panel native-dtc-category');
            card.dataset.category = category;
            card.dataset.state = errors.length ? 'error' : codes.length ? 'available' : 'empty';
            card.appendChild(node('h3', '', category[0].toUpperCase() + category.slice(1) + ' trouble codes'));
            if (errors.length) errors.forEach(function (error) {
                card.appendChild(node('p', 'diagnostic-query-error', failure(error)));
            });
            if (codes.length) {
                const list = node('ul', 'diagnostic-code-list');
                codes.forEach(function (code) {
                    const item = node('li');
                    item.append(node('strong', '', code.code),
                        node('span', '', code.description || 'Description not reported'),
                        node('small', '', 'Module: ' + readable(code.module_id)));
                    list.appendChild(item);
                });
                card.appendChild(list);
            } else card.appendChild(node('p', '', errors.length ?
                'Query did not establish that this category is clear.' :
                'No ' + category + ' trouble codes returned.'));
            target.appendChild(card);
        });
        const unknown = (report.trouble_codes || []).filter(function (code) {
            return !['stored', 'pending', 'permanent'].includes(code.status);
        });
        if (unknown.length) {
            const card = node('section', 'native-panel');
            card.append(node('h3', '', 'Unrecognized trouble-code categories'),
                node('pre', 'operation-output', JSON.stringify(unknown, null, 2)));
            target.appendChild(card);
        }
    }

    function renderDiagnostics(report) {
        const vehicle = report.vehicle || {};
        const readiness = report.readiness || {};
        const connection = report.connection || {};
        const errors = Array.isArray(report.errors) ? report.errors : [];
        text('diagnostics-status', 'Report observed ' + timestamp(report.observed_at) +
            ' / ' + errors.length + ' query error' + (errors.length === 1 ? '' : 's') + '. Partial results are retained.');
        text('diagnostics-connection', 'Adapter state: ' + readable(connection.state) +
            ' / vehicle response: ' + (client.isVehicleConnected(connection) ? 'verified' : 'not verified') +
            ' / protocol: ' + readable(connection.protocol) +
            (connection.error ? ' / ' + client.errorMessage(connection.error) : ''));
        facts('diagnostics-vehicle', [
            ['VIN', vehicle.vin], ['ECU name', vehicle.ecu_name],
            ['Calibration IDs', vehicle.calibration_ids],
            ['Calibration verification numbers', vehicle.calibration_verification_numbers],
            ['OBD compliance identifier', vehicle.obd_compliance], ['Fuel type identifier', vehicle.fuel_type],
            ['Adapter description', vehicle.adapter_description],
            ['Adapter voltage', bindings.formatSample({ value: vehicle.adapter_voltage, unit: 'volt' }, 2, true)]
        ]);
        text('diagnostics-readiness-state', readiness.available === true ?
            'Readiness response available; individual monitor states are listed below.' :
            'Readiness unavailable. Missing monitor data does not mean complete.');
        facts('diagnostics-readiness', [
            ['Malfunction indicator', readiness.mil_on === true ? 'On' : readiness.mil_on === false ? 'Off' : null],
            ['Stored DTC count', readiness.stored_dtc_count],
            ['Ignition type', readiness.ignition_type]
        ]);
        const monitors = byId('diagnostics-monitors');
        monitors.textContent = '';
        const monitorList = Array.isArray(readiness.monitors) ? readiness.monitors : [];
        if (!monitorList.length) monitors.appendChild(node('p', '', 'No readiness monitor fields were reported.'));
        else {
            const list = node('ul', 'readiness-monitor-list');
            monitorList.forEach(function (monitor) {
                const item = node('li');
                const state = monitor.supported === false ? 'Unsupported' :
                    monitor.supported !== true ? 'Support unknown' : monitor.complete === true ? 'Complete' :
                        monitor.complete === false ? 'Not complete' : 'Completion unavailable';
                item.append(node('span', '', monitor.label || monitor.id), node('strong', '', state));
                item.dataset.state = state.toLowerCase().replaceAll(' ', '-');
                list.appendChild(item);
            });
            monitors.appendChild(list);
        }
        renderDtcCategories(report);
        renderDiagnosticErrors(errors);
        text('dtc-output', JSON.stringify(report, null, 2));
    }

    async function readDiagnostics() {
        if (diagnosticsBusy || !client.isNative() || hooks.canReadLive && !hooks.canReadLive()) return;
        diagnosticsBusy = true;
        const button = byId('read-codes');
        button.disabled = true;
        text('diagnostics-status', 'Reading bounded native diagnostics. Any previous report below has not yet been refreshed.');
        try {
            const report = await client.diagnostics();
            if (hooks.canReadLive && !hooks.canReadLive()) {
                text('diagnostics-status', 'The live diagnostic request completed after entering recorded mode; it was not presented as recorded data.');
                return;
            }
            if (!report.vehicle || !report.readiness || !Array.isArray(report.trouble_codes) || !Array.isArray(report.errors)) {
                throw new Error('The service did not return a structured native diagnostic report.');
            }
            renderDiagnostics(report);
        } catch (error) {
            text('diagnostics-status', 'Native diagnostic request failed: ' + failure(error) + '. No current report is available.');
            text('diagnostics-connection', 'Current diagnostic connection and vehicle state are unavailable.');
            facts('diagnostics-vehicle', [['Vehicle identity', null]]);
            facts('diagnostics-readiness', [['Readiness fields', null]]);
            text('diagnostics-readiness-state', 'Readiness unavailable; the diagnostic report could not be read.');
            text('diagnostics-monitors', 'Monitor completeness has not been established.');
            const categories = byId('diagnostics-dtc-categories');
            categories.textContent = '';
            ['Stored', 'Pending', 'Permanent'].forEach(function (category) {
                const card = node('section', 'native-panel');
                card.append(node('h3', '', category + ' trouble codes'),
                    node('p', '', 'No current category response; the diagnostic report request failed.'));
                categories.appendChild(card);
            });
            renderDiagnosticErrors([{ target: 'diagnostic_report', code: error.code || 'request_failed', message: error.message }]);
            text('dtc-output', JSON.stringify(error.payload || { code: error.code || null, message: error.message }, null, 2));
        } finally {
            diagnosticsBusy = false;
            button.disabled = Boolean(hooks.canReadLive && !hooks.canReadLive());
        }
    }

    function qualityLabel(sample, observation) {
        if (!observation) return 'No observation';
        return sample.state + (observation.quality && observation.quality !== sample.state ?
            ' (original: ' + observation.quality + ')' : '');
    }

    function renderSnapshot(semanticSnapshot, recorded) {
        if (!client.isNative()) return;
        if (byId('fobd-stream-apply')) byId('fobd-stream-apply').disabled = recorded ||
            !semanticSnapshot || !client.isVehicleConnected(semanticSnapshot.connection);
        if (byId('fobd-signal-read')) byId('fobd-signal-read').disabled = fordReadBusy || recorded ||
            !semanticSnapshot || !client.isVehicleConnected(semanticSnapshot.connection);
        const body = byId('native-observations-table').querySelector('tbody');
        if (!semanticSnapshot) {
            emptyRow(body, 5, recorded ? 'This recorded selection contains no usable schema 2.0 snapshot.' : 'No native observations available.');
            text('native-observations-status', recorded ? 'Recorded mode / no stored snapshot available.' : 'Native snapshot unavailable.');
            return;
        }
        const observations = semanticSnapshot.observations || {};
        const supported = new Set(semanticSnapshot.supported_signal_ids || []);
        const definitionMap = new Map(signalDefinitions.map(function (definition) { return [definition.id, definition]; }));
        const ids = [...new Set([...definitionMap.keys(), ...Object.keys(observations)])].sort();
        body.textContent = '';
        ids.forEach(function (id) {
            const definition = definitionMap.get(id);
            const observation = observations[id];
            const row = node('tr');
            const identity = node('td');
            identity.append(node('strong', '', definition && definition.label || 'Definition not returned'),
                node('code', 'native-id', id),
                node('small', '', 'Compatibility command: ' + readable(definition && definition.legacy_command)));
            if (definition) identity.appendChild(node('small', '', 'Mode: ' + readable(definition.mode) +
                ' / PID: ' + readable(definition.pid) + ' / definition unit: ' + readable(definition.unit) +
                ' / minimum interval: ' + readable(definition.minimum_interval_ms) + ' ms'));
            if (definition?.request?.kind === 'ford_did' && Number.isInteger(definition.request.did) &&
                Number.isInteger(definition.request.response_can_id)) {
                identity.appendChild(node('small', '', 'Ford DID 0x' + definition.request.did.toString(16).toUpperCase() +
                    ' / expected responder ' + definition.request.response_can_id.toString(16).toUpperCase() +
                    ' / vehicle applicability unverified'));
            }
            row.appendChild(identity);
            const valueCell = node('td');
            const state = bindings.nativeReading(semanticSnapshot, id, recorded ? 'recorded' : 'live');
            valueCell.textContent = bindings.formatSample(state, 2, true);
            if (state.value !== null && observation.state) valueCell.appendChild(node('small', '',
                observation.state.kind === 'enumeration' ? observation.state.label || 'Unknown enumeration code' : String(observation.state.value)));
            const timing = !recorded && semanticSnapshot.connection && semanticSnapshot.connection.vehicle_connected === true &&
                acquisition && acquisition.vehicle_connected === true && acquisition.signals && acquisition.signals[id];
            if (timing) {
                const duration = function (value) {
                    return typeof value === 'number' && Number.isFinite(value) && value >= 0
                        ? value.toFixed(0) + ' ms' : 'not measured';
                };
                valueCell.appendChild(node('small', '', 'Requested minimum: ' + duration(timing.requested_interval_ms) +
                    ' (not guaranteed) / measured sample interval: ' + duration(timing.last_sample_interval_ms) +
                    ' / last query: ' + duration(timing.last_query_duration_ms)));
            }
            const statusCell = node('td');
            statusCell.append(node('strong', '', qualityLabel(state, observation)),
            node('small', '', supported.has(id) ? 'Signal reported supported' : 'Signal not in supported ID inventory'));
            if (state && state.reason) statusCell.appendChild(node('small', '', state.reason));
            const sourceCell = node('td');
            sourceCell.append(node('code', 'native-id', readable(observation && observation.source_id)),
                node('small', '', 'Module: ' + readable(observation && observation.module_id)),
                node('small', '', 'Raw hex: ' + readable(observation && observation.raw_hex)));
            row.append(valueCell, statusCell, node('td', '', timestamp(observation && observation.observed_at)), sourceCell);
            body.appendChild(row);
        });
        if (!ids.length) emptyRow(body, 5, 'No signal definitions or observations were returned.');
        text('native-observations-status', (recorded ? 'Recorded snapshot' : 'Live cached snapshot') +
            ' / schema ' + semanticSnapshot.schema_version + ' / generated ' + timestamp(semanticSnapshot.generated_at) +
            ' / ' + Object.keys(observations).length + ' observations, ' + signalDefinitions.length + ' definitions.');
    }

    function renderDescriptor(descriptor) {
        facts('recording-details', descriptor ? [
            ['Recording ID', descriptor.id], ['Started', timestamp(descriptor.started_at)],
            ['Ended', descriptor.ended_at == null ? 'Not ended / end time not recorded' : timestamp(descriptor.ended_at)],
            ['Stored sample count', descriptor.sample_count]
        ] : []);
    }

    function updateBrowserControls() {
        const selected = Boolean(byId('recording-session').value);
        byId('recording-session').disabled = recordingBusy || !recordingDescriptors.length;
        byId('recordings-refresh').disabled = recordingBusy;
        byId('recordings-load').disabled = recordingBusy || !selected;
        byId('recordings-export').disabled = recordingBusy || exportBusy || !selected;
    }

    async function refreshRecordings() {
        if (!client.isNative() || recordingBusy) return;
        recordingBusy = true;
        updateBrowserControls();
        text('recordings-status', 'Reading stored recording descriptors...');
        const select = byId('recording-session');
        const previousId = select.value;
        try {
            recordingDescriptors = await client.recordings();
            select.textContent = '';
            const placeholder = node('option', '', recordingDescriptors.length ? 'Select a recording' : 'No recordings stored');
            placeholder.value = '';
            select.appendChild(placeholder);
            recordingDescriptors.forEach(function (descriptor) {
                const option = node('option', '', timestamp(descriptor.started_at) + ' / ' +
                    readable(descriptor.sample_count) + ' samples / ' + descriptor.id);
                option.value = descriptor.id;
                select.appendChild(option);
            });
            select.value = recordingDescriptors.some(function (item) { return item.id === previousId; }) ? previousId : '';
            text('recordings-status', recordingDescriptors.length ?
                recordingDescriptors.length + ' stored recording' + (recordingDescriptors.length === 1 ? '' : 's') + '. Select a session to load or export.' :
                'No recordings are stored. Use the existing live logging controls to record actual observations; no demo data is supplied.');
            renderDescriptor(recordingDescriptors.find(function (item) { return item.id === select.value; }));
        } catch (error) {
            text('recordings-status', 'Recording list unavailable: ' + failure(error) + '. Any existing selection has not been revalidated.');
        } finally {
            recordingBusy = false;
            updateBrowserControls();
        }
    }

    function localDateTime(value) {
        const time = liveViews.timestampMs(value);
        if (!Number.isFinite(time)) return '';
        const date = new Date(time);
        const pad = function (number, width) { return String(number).padStart(width || 2, '0'); };
        return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) +
            'T' + pad(date.getHours()) + ':' + pad(date.getMinutes()) + ':' + pad(date.getSeconds()) + '.' + pad(date.getMilliseconds(), 3);
    }

    function renderStoredObservations(semanticSnapshot) {
        displayedStoredSnapshot = semanticSnapshot;
        const body = byId('recording-observations').querySelector('tbody');
        body.textContent = '';
        const entries = Object.entries(semanticSnapshot && semanticSnapshot.observations || {});
        entries.forEach(function ([id, observation]) {
            const state = bindings.nativeReading(semanticSnapshot, id, 'recorded');
            const row = node('tr');
            [id, bindings.formatSample(state, 2, true),
                qualityLabel(state, observation), timestamp(observation?.observed_at), state.reason || bindings.UNAVAILABLE]
                .forEach(function (value) { row.appendChild(node('td', '', value)); });
            body.appendChild(row);
        });
        if (!entries.length) emptyRow(body, 5, 'No stored observations at this selection.');
    }

    window.addEventListener('darbot-speed-unit-change', function () {
        if (loadedSession) renderStoredObservations(displayedStoredSnapshot);
    });

    function seek(index) {
        if (!loadedSession) return;
        const snapshots = loadedSession.snapshots;
        const count = snapshots.length;
        const requested = Number(index);
        if (!Number.isInteger(requested) || requested < 0 || !count && requested !== 0 || count && requested >= count) {
            text('recording-replay-status', 'Select a whole sample number within this session.');
            return;
        }
        sampleIndex = requested;
        const semanticSnapshot = count ? snapshots[sampleIndex] : null;
        let dashboardSnapshot = null;
        let historySnapshots = [];
        let projectionError = null;
        try {
            if (semanticSnapshot) {
                // Native schema-2: pass the snapshot directly without projection.
                dashboardSnapshot = semanticSnapshot;
                historySnapshots = snapshots.slice(Math.max(0, sampleIndex - 119), sampleIndex + 1)
                    .filter(function (snapshot) { return snapshot && snapshot.schema_version === '2.0'; });
            }
        } catch (error) { projectionError = error; }
        replayActive = true;
        byId('recording-sample').max = String(Math.max(0, count - 1));
        byId('recording-sample').value = String(sampleIndex);
        byId('recording-sample').disabled = !count;
        byId('recording-sample-number').max = String(Math.max(1, count));
        byId('recording-sample-number').value = String(sampleIndex + 1);
        byId('recording-sample-number').disabled = !count;
        byId('recording-time').value = semanticSnapshot ? localDateTime(semanticSnapshot.generated_at) : '';
        byId('recording-time').disabled = !count;
        byId('recording-previous').disabled = !count || sampleIndex === 0;
        byId('recording-next').disabled = !count || sampleIndex >= count - 1;
        byId('recording-show-dashboard').disabled = false;
        text('recording-replay-status', projectionError ? 'Stored sample unavailable: ' + failure(projectionError) :
            count ? 'RECORDED / sample ' + (sampleIndex + 1) + ' of ' + count + ' / snapshot ' +
                timestamp(semanticSnapshot.generated_at) + '. Only stored observations are shown; no vehicle requests.' :
                'RECORDED / this session contains no stored snapshots. There is nothing to replay; no values are generated.');
        renderStoredObservations(projectionError ? null : semanticSnapshot);
        if (hooks.onReplay) hooks.onReplay({
            sessionId: loadedSession.descriptor.id,
            sampleIndex: sampleIndex,
            sampleCount: count,
            nativeSnapshot: projectionError ? null : semanticSnapshot,
            snapshot: dashboardSnapshot,
            historySnapshots: historySnapshots
        });
    }

    async function loadRecording() {
        const id = byId('recording-session').value;
        if (!id || recordingBusy) return;
        recordingBusy = true;
        updateBrowserControls();
        text('recordings-status', 'Loading stored session ' + id + '...');
        try {
            const results = await Promise.all([client.recording(id), client.signals()]);
            const session = results[0];
            if (!session || !session.descriptor || session.descriptor.id !== id || !Array.isArray(session.snapshots)) {
                throw new Error('The service did not return the requested recording descriptor and snapshot array.');
            }
            // Validate the full envelope before replacing the current selection.
            // A damaged late frame must not leave a partially loaded session.
            for (const frame of session.snapshots) {
                client.validateSnapshot(frame);
                if (!Number.isFinite(bindings.nativeTime(frame.generated_at))) {
                    throw new Error('Stored snapshot has an invalid recording clock.');
                }
            }
            signalDefinitions = results[1];
            if (liveViews && liveViews.setSignalDefinitions) liveViews.setSignalDefinitions(results[1]);
            loadedSession = session;
            renderDescriptor(session.descriptor);
            text('recordings-status', 'Loaded ' + id + ' / ' + session.snapshots.length +
                ' stored snapshots. Live telemetry polling is suspended during recorded presentation.');
            seek(0);
        } catch (error) {
            text('recordings-status', 'Recording could not be loaded: ' + failure(error) + '. The current presentation is unchanged.');
        } finally {
            recordingBusy = false;
            updateBrowserControls();
        }
    }

    function seekTime() {
        if (!loadedSession || !byId('recording-time').value) return;
        const requested = Date.parse(byId('recording-time').value);
        if (!Number.isFinite(requested)) return;
        let closest = -1;
        let distance = Infinity;
        loadedSession.snapshots.forEach(function (snapshot, index) {
            const time = liveViews.timestampMs(snapshot && snapshot.generated_at);
            if (!Number.isFinite(time)) return;
            const candidateDistance = Math.abs(time - requested);
            if (candidateDistance < distance) {
                distance = candidateDistance;
                closest = index;
            }
        });
        if (closest < 0) text('recording-replay-status', 'No valid stored snapshot timestamps exist in this session.');
        else seek(closest);
    }

    async function exportRecording() {
        const id = byId('recording-session').value;
        if (!id || exportBusy || recordingBusy) return;
        exportBusy = true;
        updateBrowserControls();
        text('recordings-status', 'Exporting stored observations for ' + id + '...');
        try {
            const csv = await client.exportCsv(id);
            const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
            const link = node('a');
            link.href = url;
            link.download = 'obd-bot-recording-' + id.replace(/[^a-z0-9._-]/gi, '_') + '.csv';
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
            text('recordings-status', 'CSV download requested for ' + id + ' (' + csv.length +
                ' characters). Export uses stored observations only.');
        } catch (error) {
            text('recordings-status', 'CSV export unavailable: ' + failure(error));
        } finally {
            exportBusy = false;
            updateBrowserControls();
        }
    }

    async function initialize(options) {
        hooks = options || {};
        const pendingControls = [...document.querySelectorAll('.vehicle-write, [data-external-tool], #holley-connect, #holley-disconnect, #holley-refresh')];
        const previousDisabled = pendingControls.map(function (element) { return element.disabled; });
        pendingControls.forEach(function (element) {
            element.disabled = true;
            element.title = 'Runtime identification pending; no vehicle-changing action is enabled.';
        });
        listen('recordings-refresh', 'click', refreshRecordings);
        listen('recordings-load', 'click', loadRecording);
        listen('recordings-export', 'click', exportRecording);
        listen('recording-session', 'change', function () {
            renderDescriptor(recordingDescriptors.find(function (descriptor) {
                return descriptor.id === byId('recording-session').value;
            }));
            updateBrowserControls();
        });
        listen('recording-sample', 'input', function (event) { seek(Number(event.target.value)); });
        listen('recording-sample-number', 'change', function (event) { seek(Number(event.target.value) - 1); });
        listen('recording-time', 'change', seekTime);
        listen('recording-previous', 'click', function () { seek(sampleIndex - 1); });
        listen('recording-next', 'click', function () { seek(sampleIndex + 1); });
        listen('recording-show-dashboard', 'click', function () {
            if (!replayActive) seek(sampleIndex);
            if (hooks.showPage) hooks.showPage('dashboard', 'instruments');
        });
        listen('return-to-live', 'click', function () {
            replayActive = false;
            text('recording-replay-status', 'Live presentation resumed. The session remains loaded; selecting a stored sample explicitly returns to recorded mode.');
            if (hooks.onReturnToLive) hooks.onReturnToLive();
        });
        const runtime = await client.identify();
        document.body.dataset.runtime = runtime.native ? 'native' : runtime.error ? 'unverified' : 'legacy';
        document.querySelectorAll('[data-native-only]').forEach(function (element) { element.hidden = !runtime.native; });
        if (!runtime.native) {
            if (!runtime.error) pendingControls.forEach(function (element, index) {
                element.disabled = previousDisabled[index];
                element.removeAttribute('title');
            });
            else pendingControls.forEach(function (element) {
                element.title = 'Runtime identity is unavailable. Reload after the service recovers; vehicle-changing actions remain disabled.';
            });
            text('runtime-status', runtime.error ?
                'Runtime unverified / ' + runtime.error.message :
                'Legacy API mode / OBD Bot native runtime not confirmed');
            text('recordings-availability', 'Native recording browsing, stored-snapshot replay, and CSV export require the OBD Bot Rust/Tauri service. Legacy live logging remains available on the Dashboard.');
            text('diagnostics-native-availability', 'Native structured identity, readiness, and categorized DTC reports are unavailable in this API mode. Legacy trouble-code queries are preserved.');
            return runtime;
        }
        text('runtime-status', 'OBD Bot / Rust / ' +
            (runtime.health.desktop_enabled === true ? 'Tauri desktop host' : 'headless host (Tauri architecture)') +
            ' / service: ' + readable(runtime.health.status));
        applyNativePolicy();
        if (hooks.onNativeReady) hooks.onNativeReady();
        try {
            signalDefinitions = await client.signals();
            liveViews.setSignalDefinitions(signalDefinitions);
            liveViews.setSignalCards(await client.cards(), client.composeCards);
        }
        catch (error) { text('native-observations-status', 'Signal definitions unavailable: ' + failure(error)); }
        const fordSelect = byId('fobd-signal-select');
        if (fordSelect) {
            const catalogIds = new Set();
            const streamChannels = byId('fobd-stream-channels');
            byId('fobd-signal-query').hidden = false;
            signalDefinitions.filter(function (definition) {
                return definition.request && definition.request.kind === 'ford_did';
            }).forEach(function (definition) {
                const option = node('option', '', definition.label);
                option.value = definition.id;
                fordSelect.appendChild(option);
                if (streamChannels && !catalogIds.has(definition.request.catalog_id)) {
                    catalogIds.add(definition.request.catalog_id);
                    const label = node('label', '');
                    const checkbox = node('input', '');
                    checkbox.type = 'checkbox';
                    checkbox.value = definition.request.catalog_id;
                    label.append(checkbox, document.createTextNode(' ' + definition.label));
                    streamChannels.appendChild(label);
                }
            });
            listen('fobd-signal-read', 'click', async function () {
                if (fordReadBusy || replayActive || hooks.canReadLive && !hooks.canReadLive()) return;
                fordReadBusy = true;
                byId('fobd-signal-read').disabled = true;
                text('fobd-signal-status', 'Requesting one read; waiting for an actual ECU response...');
                try {
                    const observation = await client.querySignal(fordSelect.value);
                    text('fobd-signal-status', observation.signal_id + ': ' + observation.quality +
                        (observation.reason ? ' / ' + observation.reason : ''));
                } catch (error) {
                    text('fobd-signal-status', failure(error));
                } finally { fordReadBusy = false; }
            });
            async function updateStreams(ids) {
                try {
                    const status = await client.configureFordAcquisition(ids);
                    text('fobd-stream-status', JSON.stringify(status, null, 2));
                } catch (error) { text('fobd-stream-status', failure(error)); }
            }
            listen('fobd-stream-apply', 'click', function () {
                if (replayActive || hooks.canReadLive && !hooks.canReadLive()) return;
                updateStreams(Array.from(streamChannels.querySelectorAll('input:checked')).map(function (input) { return input.value; }));
            });
            listen('fobd-stream-stop', 'click', function () { updateStreams([]); });
            window.setInterval(async function () {
                if (fordStatusInFlight) return;
                fordStatusInFlight = true;
                try { text('fobd-stream-status', JSON.stringify(await client.fordAcquisition(), null, 2)); }
                catch (error) { text('fobd-stream-status', failure(error)); }
                finally { fordStatusInFlight = false; }
            }, 2000);
        }
        await Promise.all([loadCapabilities(), refreshRecordings()]);
        return runtime;
    }

    window.DarbotNativeWorkflows = {
        initialize: initialize,
        readDiagnostics: readDiagnostics,
        loadCapabilities: loadCapabilities,
        loadFordCapabilities: loadFordCapabilities,
        refreshRecordings: refreshRecordings,
        renderSnapshot: renderSnapshot,
        setAcquisition: function (metrics) { acquisition = metrics; },
        setSignalDefinitions: function (definitions) { signalDefinitions = definitions; }
    };
}());
