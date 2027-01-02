(function () {
    'use strict';

    const bindings = window.DarbotTelemetryBindings;
    const liveViews = window.DarbotLiveViews;
    const nativeClient = window.DarbotNativeApi;
    const nativeWorkflows = window.DarbotNativeWorkflows;
    if (!bindings) {
        throw new Error('Darbot telemetry binding helper did not load');
    }

    const POLL_DELAY_MS = 750;
    const NATIVE_POLL_DELAY_MS = 150;
    const DETAIL_RENDER_DELAY_MS = 750;
    const ACQUISITION_DELAY_MS = 1000;
    const LOG_STATUS_DELAY_MS = 2500;
    const API_TIMEOUT_MS = 15000;
    const EXTERNAL_TOOLS = {
        androbd: { label: 'AndrOBD', endpoint: '/api/launch/androbd' },
        freediag: { label: 'FreeDiag', endpoint: '/api/launch/freediag' },
        car_info: { label: 'Car information', endpoint: '/api/tools/car_info' },
        obd_info: { label: 'OBD information', endpoint: '/api/tools/obd_info' },
        holley: { label: 'Holley application', endpoint: '/api/tools/launch' }
    };
    const HOLLEY_ACTION_IDS = ['holley-connect', 'holley-disconnect', 'holley-refresh', 'holley-send'];
    const SENSOR_DEFINITIONS = {
        RPM: { label: 'Engine speed', decimals: 0 },
        SPEED: { label: 'Vehicle speed', decimals: 0 },
        COOLANT_TEMP: { label: 'Coolant temperature', decimals: 0 },
        ENGINE_LOAD: { label: 'Calculated engine load', decimals: 1 },
        THROTTLE_POS: { label: 'Throttle position', decimals: 1 },
        MAF: { label: 'Mass air flow', decimals: 2 },
        FUEL_LEVEL: { label: 'Fuel level', decimals: 1 },
        INTAKE_TEMP: { label: 'Intake air temperature', decimals: 0 },
        INTAKE_PRESSURE: { label: 'Intake manifold pressure', decimals: 1 },
        CONTROL_MODULE_VOLTAGE: { label: 'Control module voltage', decimals: 2 },
        TIMING_ADVANCE: { label: 'Timing advance', decimals: 1 },
        SHORT_FUEL_TRIM_1: { label: 'Short fuel trim bank 1', decimals: 1 },
        COMMANDED_EQUIV_RATIO: { label: 'Commanded equivalence ratio', decimals: 3 },
        FUEL_RAIL_PRESSURE_DIRECT: { label: 'Direct fuel rail pressure', decimals: 1 },
        AMBIANT_AIR_TEMP: { label: 'Ambient air temperature', decimals: 0 },
        OIL_TEMP: { label: 'Engine oil temperature', decimals: 0 }
    };
    // Legacy command name → native schema-2 signal ID, for native-mode profile widgets.
    const SENSOR_TO_NATIVE = {
        RPM: 'obd2.engine_speed', SPEED: 'obd2.vehicle_speed',
        COOLANT_TEMP: 'obd2.coolant_temperature', ENGINE_LOAD: 'obd2.engine_load',
        THROTTLE_POS: 'obd2.throttle_position', MAF: 'obd2.mass_air_flow',
        FUEL_LEVEL: 'obd2.fuel_level', INTAKE_TEMP: 'obd2.intake_air_temperature',
        INTAKE_PRESSURE: 'obd2.intake_manifold_pressure',
        CONTROL_MODULE_VOLTAGE: 'obd2.control_module_voltage',
        TIMING_ADVANCE: 'obd2.timing_advance',
        SHORT_FUEL_TRIM_1: 'obd2.short_term_fuel_trim_bank_1',
        COMMANDED_EQUIV_RATIO: 'obd2.commanded_equivalence_ratio',
        FUEL_RAIL_PRESSURE_DIRECT: 'obd2.fuel_rail_pressure',
        AMBIANT_AIR_TEMP: 'obd2.ambient_air_temperature',
        OIL_TEMP: 'obd2.oil_temperature'
    };
    const PROFILE_DEFINITIONS = {
        daily: {
            description: 'Core road, engine temperature, fuel, load, and electrical readings for everyday driving.',
            sensors: ['SPEED', 'RPM', 'COOLANT_TEMP', 'FUEL_LEVEL', 'ENGINE_LOAD', 'CONTROL_MODULE_VOLTAGE']
        },
        dyno: {
            description: 'Power-run inputs and supporting air, fuel, timing, and load observations. No control commands are sent.',
            sensors: ['RPM', 'ENGINE_LOAD', 'THROTTLE_POS', 'MAF', 'TIMING_ADVANCE', 'SHORT_FUEL_TRIM_1', 'COMMANDED_EQUIV_RATIO', 'FUEL_RAIL_PRESSURE_DIRECT', 'INTAKE_TEMP']
        },
        'data-logging': {
            description: 'The validated live sensor set alongside the active runtime\'s read-only recording controls.',
            sensors: Object.keys(SENSOR_DEFINITIONS)
        },
        racing: {
            description: 'Large, glanceable speed, engine, temperature, throttle, load, and voltage readings for closed-course observation.',
            sensors: ['RPM', 'SPEED', 'THROTTLE_POS', 'ENGINE_LOAD', 'COOLANT_TEMP', 'OIL_TEMP', 'INTAKE_TEMP', 'CONTROL_MODULE_VOLTAGE']
        },
        towing: {
            description: 'Thermal, load, speed, fuel, and electrical readings commonly watched while towing.',
            sensors: ['COOLANT_TEMP', 'OIL_TEMP', 'ENGINE_LOAD', 'RPM', 'SPEED', 'INTAKE_TEMP', 'AMBIANT_AIR_TEMP', 'CONTROL_MODULE_VOLTAGE', 'FUEL_LEVEL']
        },
        baja: {
            description: 'Off-road view emphasizing engine load, throttle, temperatures, fuel, speed, and system voltage.',
            sensors: ['RPM', 'SPEED', 'ENGINE_LOAD', 'THROTTLE_POS', 'COOLANT_TEMP', 'OIL_TEMP', 'INTAKE_TEMP', 'AMBIANT_AIR_TEMP', 'CONTROL_MODULE_VOLTAGE', 'FUEL_LEVEL']
        }
    };
    let pollTimer = null;
    let pollInFlight = false;
    let fullSnapshotInFlight = false;
    let logStatusInFlight = false;
    let nextLogStatusAt = 0;
    let currentSnapshot = null;
    let currentSemanticSnapshot = null;
    let lastDetailRenderAt = 0;
    let acquisitionInFlight = false;
    let nextAcquisitionAt = 0;
    let acquisitionConnectionKey = null;
    let canMonitoring = false;
    let manualCommandInFlight = false;
    let connectionOperation = null;
    let activeDashboardProfile = 'daily';
    let presentationMode = 'live';
    let pollEpoch = 0;
    let snapshotGeneration = 0;
    let nativeAdapters = [];
    let lastConnection = null;
    let lastLoggingStatus = null;
    let runtimeReady = false;
    let loggingOperationInFlight = false;
    let loggingEpoch = 0;
    const inventoryRecords = new Map();

    function byId(id) {
        return document.getElementById(id);
    }

    function listen(id, eventName, handler) {
        const element = byId(id);
        if (element) element.addEventListener(eventName, handler);
        return element;
    }

    function text(id, value) {
        const element = byId(id);
        if (element) element.textContent = value == null ? '' : String(value);
    }

    async function api(path, options) {
        const requestOptions = Object.assign({}, options || {});
        const configuredTimeout = Number(requestOptions.timeoutMs);
        const timeoutMs = Number.isFinite(configuredTimeout) && configuredTimeout > 0
            ? configuredTimeout
            : API_TIMEOUT_MS;
        delete requestOptions.timeoutMs;
        const controller = new AbortController();
        const init = Object.assign({
            headers: { 'Content-Type': 'application/json' }
        }, requestOptions, { signal: controller.signal });
        const timeout = window.setTimeout(function () {
            controller.abort();
        }, timeoutMs);
        try {
            const response = await fetch(path, init);
            let payload = null;
            try {
                payload = await response.json();
            } catch {
                payload = null;
            }
            if (!response.ok) {
                const message = payload && payload.error
                    ? payload.error
                    : 'Request failed with HTTP ' + response.status;
                const error = new Error(message);
                error.status = response.status;
                error.payload = payload;
                throw error;
            }
            return payload || {};
        } catch (error) {
            if (controller.signal.aborted) {
                throw new Error(
                    'Request timed out after ' + Math.round(timeoutMs / 1000) + ' seconds',
                    { cause: error }
                );
            }
            throw error;
        } finally {
            window.clearTimeout(timeout);
        }
    }

    function connectionLabel(connection) {
        if (!connection) return '';
        const port = connection.port || connection.connection_port || '';
        const protocol = connection.protocol || '';
        if (port && protocol) return port + ' (' + protocol + ')';
        return port || protocol;
    }

    function renderConnection(connection, fallbackMessage) {
        lastConnection = connection;
        const connected = Boolean(connection && connection.connected === true);
        const label = connectionLabel(connection);
        const recorded = presentationMode === 'recorded';
        const detail = recorded ? 'Recorded session / live adapter state is not being polled' :
            connectionOperation || (connected
            ? 'Vehicle connected' + (label ? ' through ' + label : '')
            : (fallbackMessage || (connection && connection.error) || 'Disconnected'));
        text('connection-status', detail);
        text('status', detail);
        const status = byId('status');
        if (status) {
            status.dataset.connected = !recorded && connected ? 'true' : 'false';
            status.classList.toggle('connected', !recorded && connected);
            status.classList.toggle('disconnected', !recorded && !connected);
        }
        const connectButton = byId('connect-btn');
        const disconnectButton = byId('disconnect-btn');
        if (connectButton) connectButton.disabled = !runtimeReady || recorded || Boolean(connectionOperation) || connected;
        if (disconnectButton) disconnectButton.disabled = !runtimeReady || recorded || Boolean(connectionOperation) || !connected;
        if (byId('cmd-connect-btn')) byId('cmd-connect-btn').disabled = !runtimeReady || recorded || Boolean(connectionOperation) || connected;
        if (byId('cmd-disconnect-btn')) byId('cmd-disconnect-btn').disabled = !runtimeReady || recorded || Boolean(connectionOperation) || !connected;
    }

    function renderNativeConnection(connection) {
        lastConnection = connection;
        const state = connection && connection.state || 'unavailable';
        const connected = nativeClient.isVehicleConnected(connection);
        const adapter = nativeAdapters.find(function (item) { return item.id === (connection && connection.adapter_id); });
        const adapterLabel = adapter ? [adapter.display_name, adapter.port_name].filter(Boolean).join(' / ') :
            connection && connection.adapter_id;
        const recorded = presentationMode === 'recorded';
        const detail = recorded ? 'Recorded session / live adapter state is not being polled' :
            connectionOperation || 'Adapter: ' + state +
            (adapterLabel ? ' / ' + adapterLabel : '') +
            ' / vehicle: ' + (connected ? 'verified' : 'not verified') +
            (connection && connection.protocol ? ' / protocol: ' + connection.protocol : '') +
            (connection && connection.error ? ' / ' + nativeClient.errorMessage(connection.error) : '');
        text('connection-status', detail);
        text('status', detail);
        const status = byId('status');
        if (status) {
            status.dataset.connected = !recorded && connected ? 'true' : 'false';
            status.classList.toggle('connected', !recorded && connected);
            status.classList.toggle('disconnected', !recorded && !connected);
        }
        const ownedAdapter = Boolean(connection && connection.adapter_id) ||
            ['connected', 'connecting', 'disconnecting'].includes(state);
        const busy = !runtimeReady || recorded || Boolean(connectionOperation) || ['connecting', 'disconnecting'].includes(state);
        ['connect-btn', 'cmd-connect-btn'].forEach(function (id) {
            if (byId(id)) byId(id).disabled = busy || ownedAdapter;
        });
        ['disconnect-btn', 'cmd-disconnect-btn'].forEach(function (id) {
            if (byId(id)) byId(id).disabled = busy || !ownedAdapter;
        });
    }

    function refreshPresentationControls() {
        const recorded = presentationMode === 'recorded';
        ['scan-btn', 'bluetooth-devices', 'quick-command', 'send-command-btn',
            'command-input', 'command-submit', 'read-codes', 'full-snapshot-btn'].forEach(function (id) {
            const element = byId(id);
            if (!element || element.dataset.nativeBlocked === 'true') return;
            element.disabled = !runtimeReady || recorded || id === 'full-snapshot-btn' && fullSnapshotInFlight;
            if (recorded) element.title = 'Return to live before requesting current vehicle observations.';
            else element.removeAttribute('title');
        });
        byId('return-to-live').hidden = !recorded;
        byId('presentation-context').dataset.mode = presentationMode;
        if (nativeClient.isNative()) {
            renderNativeConnection(lastConnection);
            renderNativeLoggingStatus(lastLoggingStatus);
        } else renderConnection(lastConnection);
    }

    function presentRecordedSelection(selection) {
        presentationMode = 'recorded';
        pollEpoch += 1;
        window.clearTimeout(pollTimer);
        text('presentation-mode', 'Recorded observations');
        text('raw-samples-heading', 'Recorded OBD-II observations');
        document.querySelectorAll('#nav-pane [data-page="live-data"]').forEach(function (item) { item.textContent = 'Recorded Data'; });
        text('presentation-detail', selection.sessionId + ' / ' + (selection.sampleCount ?
            'stored sample ' + (selection.sampleIndex + 1) + ' of ' + selection.sampleCount :
            'no stored snapshots') + '. Live polling is suspended; seeking never queries the adapter.');
        text('diagnostics-status', 'Recorded presentation is active. Return to live to read diagnostics; any prior live report is not part of this recording.');
        renderSnapshot(selection.snapshot, {
            native: true, mode: 'recorded', sessionId: selection.sessionId,
            sampleIndex: selection.sampleIndex, historySnapshots: selection.historySnapshots
        }, selection.nativeSnapshot);
        refreshPresentationControls();
    }

    function returnToLive() {
        presentationMode = 'live';
        pollEpoch += 1;
        text('presentation-mode', 'Live observations');
        text('raw-samples-heading', 'OBD-II observations (display units)');
        document.querySelectorAll('#nav-pane [data-page="live-data"]').forEach(function (item) { item.textContent = 'Live Data'; });
        text('presentation-detail', 'Reading the current service cache. Adapter state and vehicle response remain separate.');
        text('diagnostics-status', 'Live presentation resumed. Request a new diagnostic report to refresh previous diagnostic results.');
        lastConnection = null;
        renderSnapshot(null, { native: nativeClient.isNative(), mode: 'live' }, null);
        refreshPresentationControls();
        pollTelemetry();
    }

    function isObject(value) {
        return value !== null && typeof value === 'object' && !Array.isArray(value);
    }

    function createElement(tagName, className, value) {
        const element = document.createElement(tagName);
        if (className) element.className = className;
        if (value !== undefined && value !== null) element.textContent = String(value);
        return element;
    }

    function sensorDefinition(name) {
        return SENSOR_DEFINITIONS[name] || {
            label: String(name || 'Unknown').replaceAll('_', ' ').toLowerCase(),
            decimals: 2
        };
    }

    function formatTimestamp(value) {
        if (value === null || value === undefined || value === '') return bindings.UNAVAILABLE;
        const date = new Date(liveViews.timestampMs(value));
        return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleTimeString();
    }

    function formatObservedSample(sample, decimals) {
        const normalized = bindings.normalizeSample(sample);
        if (Array.isArray(normalized.value)) {
            return normalized.value.length + (normalized.value.length === 1 ? ' item' : ' items');
        }
        return bindings.formatSample(sample, decimals, false);
    }

    function observationTimestamp(sample, snapshot) {
        if (!isObject(sample)) return null;
        // Native schema-2 observations use 'observed_at'; legacy projections use 'timestamp'.
        const ts = sample.observed_at || sample.timestamp || null;
        return nativeClient.isNative() ? ts : ts ?? (snapshot && snapshot.timestamp);
    }

    function renderProfileWidgets(snapshot) {
        const grid = byId('profile-sensor-grid');
        if (!grid) return;
        grid.textContent = '';
        const profile = PROFILE_DEFINITIONS[activeDashboardProfile] || PROFILE_DEFINITIONS.daily;
        text('dashboard-profile-description', profile.description);
        const native = nativeClient.isNative();
        const obdStream = native ? null : (bindings.getPath(snapshot, 'streams.obd2') || {});
        const samples = native ? null : (isObject(obdStream.samples) ? obdStream.samples : {});
        const errors = native ? null : (isObject(obdStream.errors) ? obdStream.errors : {});

        profile.sensors.forEach(function (name, index) {
            const definition = sensorDefinition(name);
            const signalId = native ? (SENSOR_TO_NATIVE[name] || null) : null;
            const sample = native ? bindings.nativeReading(snapshot, signalId, presentationMode) : (samples ? samples[name] : null);
            const error = native ? null : (errors ? errors[name] : null);
            const normalized = bindings.normalizeSample(sample);
            const card = createElement('article', 'sensor-widget');
            card.dataset.available = normalized.available ? 'true' : 'false';
            if (index < 2) card.dataset.emphasis = 'primary';

            const header = createElement('div', 'sensor-widget-header');
            header.appendChild(createElement('span', 'sensor-widget-label', definition.label));
            const command = createElement('code', 'sensor-widget-pid', native ? (signalId || name) : name);
            command.title = native ? 'Native signal ID' : 'Compatibility command; signal identity is reported separately';
            header.appendChild(command);
            card.appendChild(header);

            const reading = createElement('div', 'sensor-widget-reading');
            const valueElement = createElement(
                'strong',
                'sensor-widget-value',
                formatObservedSample(sample, definition.decimals)
            );
            // Use native observations path for applyBindings(); legacy uses streams path.
            if (native && signalId) {
                valueElement.dataset.sensorPath = 'observations.' + signalId + '.value';
            } else if (!native) {
                valueElement.dataset.sensorPath = 'streams.obd2.samples.' + name;
            }
            valueElement.dataset.decimals = String(definition.decimals);
            reading.appendChild(valueElement);
            const unit = createElement('span', 'sensor-widget-unit', bindings.unitLabel(sample));
            if (native && signalId) unit.dataset.unitPath = 'observations.' + signalId + '.unit';
            reading.appendChild(unit);
            card.appendChild(reading);

            let detail = 'No current sample';
            if (native) detail = sample.reason;
            else if (error) detail = String(error);
            else if (isObject(sample) && sample.quality && !normalized.available) {
                detail = sample.quality.replaceAll('_', ' ') + (sample.reason ? ': ' + sample.reason : '');
            } else if (normalized.available) detail = (presentationMode === 'recorded' ? 'Recorded observation ' : 'Observed ') + formatTimestamp(
                observationTimestamp(sample, snapshot)
            );
            else if (!native && obdStream && obdStream.reason) detail = String(obdStream.reason);
            card.appendChild(createElement('small', 'sensor-widget-status', detail));
            if (signalId || (isObject(sample) && sample.signal_id)) {
                card.appendChild(createElement('code', 'inventory-path', signalId || sample.signal_id));
            }
            grid.appendChild(card);
        });
    }

    function updateInventory(snapshot) {
        inventoryRecords.clear();
        if (nativeClient.isNative() && snapshot && snapshot.observations) {
            // Native schema-2: iterate the flat observations map directly.
            Object.entries(snapshot.observations).forEach(function ([id, obs]) {
                if (!obs) return;
                const display = bindings.nativeReading(snapshot, id, presentationMode);
                const path = 'observations.' + id;
                inventoryRecords.set(path, {
                    path: path,
                    stream: id.startsWith('fobd.bcm.') ? 'bcm' : id.startsWith('fobd.') ? 'fobd' : 'obd2',
                    name: id,
                    provider: obs.source_id || 'OBD Bot',
                    sample: display,
                    error: display.value === null ? display.reason : null,
                    signalId: id,
                    moduleId: obs.module_id || null,
                    quality: display.state,
                    originalQuality: obs.quality,
                    timestamp: obs.observed_at
                });
            });
            return;
        }
        // Legacy schema-1: walk streams tree.
        const streams = snapshot && isObject(snapshot.streams) ? snapshot.streams : {};
        Object.keys(streams).forEach(function (streamName) {
            const stream = streams[streamName];
            if (!isObject(stream)) return;
            const provider = stream.provider || stream.source || streamName;

            function walk(node, path) {
                if (!isObject(node)) return;
                const samples = isObject(node.samples) ? node.samples : {};
                const errors = isObject(node.errors) ? node.errors : {};

                Object.keys(samples).forEach(function (name) {
                    const sample = samples[name];
                    const schemaPath = path + '.samples.' + name;
                    inventoryRecords.set(schemaPath, {
                        path: schemaPath,
                        stream: streamName,
                        name: name,
                        provider: isObject(sample) && sample.source_id || node.provider || provider,
                        sample: sample,
                        error: errors[name] || null,
                        signalId: isObject(sample) ? sample.signal_id : null,
                        moduleId: isObject(sample) ? sample.module_id : null,
                        quality: isObject(sample) ? sample.quality : null,
                        timestamp: observationTimestamp(sample, snapshot)
                    });
                });

                Object.keys(errors).forEach(function (name) {
                    if (Object.prototype.hasOwnProperty.call(samples, name)) return;
                    const errorPath = path + '.errors.' + name;
                    inventoryRecords.set(errorPath, {
                        path: errorPath,
                        stream: streamName,
                        name: name,
                        provider: node.provider || provider,
                        sample: null,
                        error: errors[name],
                        timestamp: nativeClient.isNative() ? null : snapshot.timestamp ?? null
                    });
                });

                const supportedCommands = Array.isArray(node.supported_commands)
                    ? node.supported_commands
                    : [];
                supportedCommands.forEach(function (name) {
                    if (Object.prototype.hasOwnProperty.call(samples, name) ||
                            Object.prototype.hasOwnProperty.call(errors, name)) return;
                    const supportedPath = path + '.samples.' + name;
                    inventoryRecords.set(supportedPath, {
                        path: supportedPath,
                        stream: streamName,
                        name: name,
                        provider: node.provider || provider,
                        sample: null,
                        error: null,
                        note: 'Reported supported by the current connection; no observation exists in this snapshot.',
                        timestamp: nativeClient.isNative() ? null : snapshot.timestamp ?? null
                    });
                });

                Object.keys(node).forEach(function (key) {
                    if (key === 'samples' || key === 'errors') return;
                    if (isObject(node[key])) walk(node[key], path + '.' + key);
                });
            }

            walk(stream, 'streams.' + streamName);
        });
    }

    function renderStreamStatus(snapshot) {
        const grid = byId('stream-status-grid');
        if (!grid) return;
        grid.textContent = '';
        if (nativeClient.isNative()) {
            // Native schema-2: status is in snapshot.connection, not streams.
            const connection = snapshot && snapshot.connection || {};
            const recorded = presentationMode === 'recorded';
            const connected = !recorded && nativeClient.isVehicleConnected(connection);
            const providerState = recorded ? 'recorded' : connected ? 'connected' :
                connection.state === 'connected' ? 'unverified' : connection.state || 'unavailable';
            [
                { name: 'OBD-II', available: connected, status: providerState,
                  provider: 'OBD Bot / generic OBD-II', reason: recorded ? 'Stored session only' :
                      connection.error ? nativeClient.errorMessage(connection.error) : null },
                { name: 'Ford enhanced', available: false, status: recorded ? 'recorded' : 'unavailable',
                  provider: 'OBD Bot / source-attributed Ford reads',
                  reason: recorded ? 'Stored session only' : 'Requires negotiated 11-bit 500 kbit CAN and an explicit Ford read' }
            ].forEach(function (stream) {
                const card = createElement('article', 'stream-status-card');
                card.dataset.available = stream.available ? 'true' : 'false';
                card.appendChild(createElement('strong', '', stream.name));
                card.appendChild(createElement('span', 'stream-state', stream.status));
                card.appendChild(createElement('small', '', stream.provider));
                if (stream.reason) card.appendChild(createElement('small', 'stream-reason', stream.reason));
                grid.appendChild(card);
            });
            return;
        }
        // Legacy schema-1: use streams map.
        const streams = snapshot && isObject(snapshot.streams) ? snapshot.streams : {};
        ['obd2', 'fobd', 'canbus', 'bcm'].forEach(function (name) {
            const stream = isObject(streams[name]) ? streams[name] : {};
            const available = stream.available === true;
            const card = createElement('article', 'stream-status-card');
            card.dataset.available = available ? 'true' : 'false';
            card.appendChild(createElement('strong', '', name.toUpperCase()));
            card.appendChild(createElement('span', 'stream-state', stream.status || 'unavailable'));
            card.appendChild(createElement(
                'small',
                '',
                stream.provider || stream.source || stream.reason || 'No provider data'
            ));
            if (stream.reason && (stream.provider || stream.source)) {
                card.appendChild(createElement('small', 'stream-reason', stream.reason));
            }
            grid.appendChild(card);
        });
    }

    function renderSensorInventory() {
        const grid = byId('all-sensor-grid');
        if (!grid) return;
        grid.textContent = '';
        const streamFilter = (byId('sensor-stream-filter') || {}).value || 'all';
        const query = ((byId('sensor-search') || {}).value || '').trim().toLowerCase();
        const records = Array.from(inventoryRecords.values()).filter(function (record) {
            if (streamFilter !== 'all' && record.stream !== streamFilter) return false;
            if (!query) return true;
            return [record.name, record.path, record.signalId, record.moduleId, record.provider, record.error, record.quality]
                .filter(Boolean)
                .join(' ')
                .toLowerCase()
                .includes(query);
        }).sort(function (left, right) {
            return left.path.localeCompare(right.path);
        });

        records.forEach(function (record) {
            const definition = sensorDefinition(record.name);
            const normalized = bindings.normalizeSample(record.sample);
            const card = createElement('article', 'sensor-inventory-card');
            card.dataset.available = normalized.available ? 'true' : 'false';
            const heading = createElement('div', 'inventory-card-heading');
            heading.appendChild(createElement('strong', '', definition.label));
            heading.appendChild(createElement('span', 'stream-badge', record.stream));
            card.appendChild(heading);
            const value = createElement('div', 'inventory-value');
            value.appendChild(createElement(
                'span',
                '',
                formatObservedSample(record.sample, definition.decimals)
            ));
            value.appendChild(createElement(
                'small',
                '',
                normalized.unit ? bindings.unitLabel(record.sample) : ''
            ));
            card.appendChild(value);
            if (record.signalId) card.appendChild(createElement('code', 'inventory-path', 'Signal: ' + record.signalId));
            card.appendChild(createElement('code', 'inventory-path', record.path));
            card.appendChild(createElement(
                'small',
                'inventory-meta',
                (record.provider || 'unknown provider') + ' | ' + formatTimestamp(record.timestamp)
            ));
            if (record.quality) card.appendChild(createElement('small', 'inventory-meta',
                'Quality: ' + record.quality + (record.originalQuality && record.originalQuality !== record.quality ?
                    ' (original: ' + record.originalQuality + ')' : '') +
                ' / module: ' + (record.moduleId || bindings.UNAVAILABLE)));
            if (record.error) card.appendChild(createElement('small', 'inventory-error', record.error));
            else if (record.note) card.appendChild(createElement('small', 'inventory-meta', record.note));
            grid.appendChild(card);
        });

        if (!records.length) {
            grid.appendChild(createElement(
                'p',
                'inventory-empty',
                inventoryRecords.size
                    ? 'No sensor paths match the current filters.'
                    : 'No samples have been observed yet.'
            ));
        }
    }

    function renderLiveTable(stream) {
        const table = byId('live-data-grid');
        const body = table && table.querySelector('tbody');
        if (!body) return;
        body.textContent = '';
        if (nativeClient.isNative() && currentSnapshot && currentSnapshot.observations) {
            // Native schema-2: render observations directly without schema-1 projection.
            const observations = currentSnapshot.observations;
            const ids = Object.keys(observations).sort();
            ids.forEach(function (id) {
                const obs = observations[id];
                if (!obs) return;
                const row = document.createElement('tr');
                const displayed = bindings.nativeReading(currentSnapshot, id, presentationMode);
                [id, bindings.formatSample(displayed, 2, false), bindings.unitLabel(displayed),
                    formatTimestamp(obs.observed_at)].forEach(function (value) {
                    const cell = document.createElement('td');
                    cell.textContent = value;
                    row.appendChild(cell);
                });
                body.appendChild(row);
            });
            if (!ids.length) {
                const row = document.createElement('tr');
                const cell = document.createElement('td');
                cell.colSpan = 4;
                const conn = currentSnapshot.connection;
                cell.textContent = presentationMode === 'recorded' ? 'No observations at this recorded selection.' :
                    nativeClient.isVehicleConnected(conn) ? 'No observations available.' : 'No vehicle connection is active.';
                row.appendChild(cell);
                body.appendChild(row);
            }
            return;
        }
        // Legacy schema-1: use stream.samples.
        const samples = stream && stream.samples ? stream.samples : {};
        const names = Object.keys(samples).sort();
        names.forEach(function (name) {
            const row = document.createElement('tr');
            const values = [
                name,
                bindings.formatSample(samples[name], 2, false),
                bindings.unitLabel(samples[name]),
                formatTimestamp(observationTimestamp(samples[name], currentSnapshot))
            ];
            values.forEach(function (value) {
                const cell = document.createElement('td');
                cell.textContent = value;
                row.appendChild(cell);
            });
            body.appendChild(row);
        });
        if (!names.length) {
            const row = document.createElement('tr');
            const cell = document.createElement('td');
            cell.colSpan = 4;
            cell.textContent = presentationMode === 'recorded' ? 'No observations stored at this selected snapshot.' : stream && stream.reason
                ? stream.reason
                : 'No vehicle telemetry is available.';
            row.appendChild(cell);
            body.appendChild(row);
        }
    }

    function renderSnapshotDetails() {
        lastDetailRenderAt = Date.now();
        updateInventory(currentSnapshot);
        renderProfileWidgets(currentSnapshot);
        renderStreamStatus(currentSnapshot);
        renderSensorInventory();
        // Native mode iterates observations directly; legacy uses the obd2 stream.
        renderLiveTable(nativeClient.isNative() ? null : (bindings.getPath(currentSnapshot, 'streams.obd2') || {}));
        if (nativeClient.isNative()) {
            nativeWorkflows.renderSnapshot(currentSemanticSnapshot, presentationMode === 'recorded');
        }
    }

    function publishAcquisition(metrics) {
        liveViews.setAcquisition(metrics);
        nativeWorkflows.setAcquisition(metrics);
    }

    async function refreshAcquisition() {
        if (acquisitionInFlight || presentationMode !== 'live' || !nativeClient.isNative()) return;
        acquisitionInFlight = true;
        nextAcquisitionAt = Date.now() + ACQUISITION_DELAY_MS;
        const epoch = pollEpoch;
        const connectionKey = acquisitionConnectionKey;
        try {
            const metrics = await nativeClient.acquisition();
            if (presentationMode === 'live' && epoch === pollEpoch && connectionKey === acquisitionConnectionKey) {
                publishAcquisition(metrics);
            }
        } catch {
            // Timing is optional cached metadata. Its endpoint must never interrupt telemetry.
            if (presentationMode === 'live' && epoch === pollEpoch && connectionKey === acquisitionConnectionKey) {
                publishAcquisition(null);
            }
        } finally {
            acquisitionInFlight = false;
            nextAcquisitionAt = Date.now() + ACQUISITION_DELAY_MS;
        }
    }

    function renderSnapshot(snapshot, context, semanticSnapshot) {
        currentSnapshot = snapshot;
        currentSemanticSnapshot = semanticSnapshot;
        const native = nativeClient.isNative();
        // Native schema-2: connection is at snapshot.connection; legacy uses native_connection.
        const connection = native ? (snapshot && snapshot.connection) : (snapshot && snapshot.native_connection);
        const stream = native ? null : (bindings.getPath(snapshot, 'streams.obd2') || {});
        const connectionKey = presentationMode === 'live' && connection
            ? JSON.stringify([connection.state, connection.vehicle_connected, connection.adapter_id, connection.protocol]) : null;
        const sourceChanged = connectionKey !== acquisitionConnectionKey;
        if (sourceChanged) {
            acquisitionConnectionKey = connectionKey;
            nextAcquisitionAt = 0;
            publishAcquisition(null);
        }
        liveViews.update(snapshot, Object.assign({
            mode: presentationMode, native: native
        }, context || {}));
        // A failing optional custom layout must not abort polling or mark the adapter unavailable.
        try {
            window.DarbotDesigner?.update(snapshot, { mode: presentationMode, native: native });
        } catch (error) {
            text('presentation-detail', 'Dash Designer could not render this snapshot: ' + error.message);
        }
        // Fast path updates existing readings. Rebuilding inventories and detail tables is slower.
        bindings.applyBindings(document, snapshot, presentationMode);
        if (sourceChanged || !context || !context.cachedPoll || presentationMode !== 'live' ||
            Date.now() - lastDetailRenderAt >= DETAIL_RENDER_DELAY_MS) renderSnapshotDetails();
        if (native) {
            if (presentationMode === 'live' && snapshot) {
                renderNativeConnection(connection || { state: 'unavailable', vehicle_connected: false });
            }
        } else if (stream && stream.connection) {
            renderConnection(stream.connection, stream.reason);
        } else if (stream && !stream.available) {
            renderConnection({ connected: false }, stream.reason || 'Disconnected');
        }
        if (native && presentationMode === 'live' && Date.now() >= nextAcquisitionAt) {
            refreshAcquisition();
        }
        if (presentationMode === 'live' && Date.now() >= nextLogStatusAt) refreshLoggingStatus();
    }

    function schedulePoll(startedAt) {
        window.clearTimeout(pollTimer);
        if (presentationMode === 'live') {
            const interval = nativeClient.isNative() ? NATIVE_POLL_DELAY_MS : POLL_DELAY_MS;
            const elapsed = Number.isFinite(startedAt) ? performance.now() - startedAt : 0;
            pollTimer = window.setTimeout(pollTelemetry, Math.max(0, interval - elapsed));
        }
    }

    async function pollTelemetry() {
        if (presentationMode !== 'live') return;
        if (pollInFlight || fullSnapshotInFlight) {
            schedulePoll();
            return;
        }
        const epoch = pollEpoch;
        const generation = snapshotGeneration;
        const stillCurrent = () => presentationMode === 'live' && epoch === pollEpoch && generation === snapshotGeneration;
        pollInFlight = true;
        const startedAt = performance.now();
        try {
            if (nativeClient.isNative()) {
                const results = await Promise.all([nativeClient.snapshot(), nativeClient.signals()]);
                if (!stillCurrent()) return;
                nativeWorkflows.setSignalDefinitions(results[1]);
                liveViews.setSignalDefinitions(results[1]);
                renderSnapshot(results[0], { mode: 'live', native: true, cachedPoll: true }, results[0]);
            } else {
                const snapshot = await api('/api/telemetry/snapshot?profile=live');
                if (stillCurrent()) renderSnapshot(snapshot);
            }
        } catch (error) {
            if (!stillCurrent()) return;
            renderSnapshot({
                streams: {
                    obd2: {
                        available: false,
                        status: 'unavailable',
                        reason: 'Service unavailable: ' + error.message,
                        samples: {},
                        errors: {}
                    }
                }
            });
        } finally {
            pollInFlight = false;
            schedulePoll(startedAt);
        }
    }

    function renderLoggingStatus(status) {
        lastLoggingStatus = status;
        const running = Boolean(status && status.running);
        const startButton = byId('logging-start');
        const stopButton = byId('logging-stop');
        if (startButton) startButton.disabled = loggingOperationInFlight || running;
        if (stopButton) stopButton.disabled = loggingOperationInFlight || !running;
        if (!status) {
            text('logging-status', 'Logger status is unavailable.');
            return;
        }
        const parts = [running ? 'Recording' : 'Stopped'];
        if (status.records_written !== undefined) parts.push(status.records_written + ' records');
        if (status.profile) parts.push(status.profile + ' coverage');
        if (status.interval_seconds !== undefined) parts.push(status.interval_seconds + ' s interval');
        if (status.path) parts.push(status.path);
        if (status.last_error) parts.push('Error: ' + status.last_error);
        text('logging-status', parts.join(' | '));
    }

    function renderNativeLoggingStatus(status) {
        lastLoggingStatus = status;
        const recording = Boolean(status && status.recording === true);
        byId('logging-start').disabled = loggingOperationInFlight || !status || recording || presentationMode !== 'live';
        byId('logging-stop').disabled = loggingOperationInFlight || !status || !recording;
        if (!status) {
            text('logging-status', 'Native recorder state unavailable; no recording state is inferred.');
            return;
        }
        const parts = [recording ? 'Recording live observations' : 'Recorder stopped'];
        if (status.session_id) parts.push('session ' + status.session_id);
        if (status.sample_count !== null && status.sample_count !== undefined) parts.push(status.sample_count + ' stored samples');
        if (status.interval_ms !== null && status.interval_ms !== undefined) parts.push(status.interval_ms + ' ms interval');
        if (status.started_at) parts.push('started ' + formatTimestamp(status.started_at));
        if (status.error) parts.push('Error: ' + nativeClient.errorMessage(status.error));
        if (presentationMode === 'recorded') parts.push('Viewing a stored session; this is the live recorder state');
        text('logging-status', parts.join(' | '));
    }

    async function refreshLoggingStatus() {
        if (logStatusInFlight || loggingOperationInFlight) return;
        logStatusInFlight = true;
        const epoch = loggingEpoch;
        nextLogStatusAt = Date.now() + LOG_STATUS_DELAY_MS;
        try {
            const status = nativeClient.isNative() ? await nativeClient.recordingStatus() :
                await api('/api/telemetry/log/status');
            if (epoch !== loggingEpoch) return;
            if (nativeClient.isNative()) renderNativeLoggingStatus(status);
            else renderLoggingStatus(status);
        } catch (error) {
            if (epoch !== loggingEpoch) return;
            if (nativeClient.isNative()) renderNativeLoggingStatus(null);
            text('logging-status', 'Logger status unavailable: ' + error.message);
        } finally {
            logStatusInFlight = false;
        }
    }

    async function startTelemetryLogging() {
        if (loggingOperationInFlight) return;
        if (!runtimeReady) {
            text('logging-status', 'Wait for runtime identification before starting a recording.');
            return;
        }
        if (presentationMode !== 'live') {
            text('logging-status', 'Return to live before starting a recording of current observations.');
            return;
        }
        const intervalInput = byId('logging-interval');
        const profileInput = byId('logging-profile');
        const interval = Number(intervalInput && intervalInput.value);
        if (!Number.isFinite(interval) || interval < 0.2) {
            text('logging-status', 'Interval must be at least 0.2 seconds.');
            return;
        }
        loggingOperationInFlight = true;
        loggingEpoch += 1;
        byId('logging-start').disabled = true;
        byId('logging-stop').disabled = true;
        text('logging-status', 'Starting read-only telemetry logging...');
        try {
            if (nativeClient.isNative()) {
                renderNativeLoggingStatus(await nativeClient.startRecording(Math.round(interval * 1000)));
                await nativeWorkflows.refreshRecordings();
                return;
            }
            const status = await api('/api/telemetry/log/start', {
                method: 'POST',
                body: JSON.stringify({
                    interval: interval,
                    profile: (profileInput && profileInput.value) || 'live'
                })
            });
            renderLoggingStatus(status);
        } catch (error) {
            text('logging-status', 'Logging could not start: ' + error.message);
        } finally {
            loggingOperationInFlight = false;
            updateLoggingControls();
        }
    }

    async function stopTelemetryLogging() {
        if (loggingOperationInFlight || !runtimeReady) return;
        loggingOperationInFlight = true;
        loggingEpoch += 1;
        byId('logging-start').disabled = true;
        byId('logging-stop').disabled = true;
        text('logging-status', 'Stopping telemetry logging...');
        try {
            if (nativeClient.isNative()) {
                renderNativeLoggingStatus(await nativeClient.stopRecording());
                await nativeWorkflows.refreshRecordings();
                return;
            }
            renderLoggingStatus(await api('/api/telemetry/log/stop', {
                method: 'POST',
                body: JSON.stringify({})
            }));
        } catch (error) {
            text('logging-status', 'Logging could not stop: ' + error.message);
        } finally {
            loggingOperationInFlight = false;
            updateLoggingControls();
        }
    }

    function updateLoggingControls() {
        if (nativeClient.isNative()) {
            const recording = lastLoggingStatus && lastLoggingStatus.recording === true;
            byId('logging-start').disabled = !lastLoggingStatus || recording || presentationMode !== 'live';
            byId('logging-stop').disabled = !lastLoggingStatus || !recording;
        } else {
            const running = lastLoggingStatus && lastLoggingStatus.running === true;
            byId('logging-start').disabled = Boolean(running);
            byId('logging-stop').disabled = !running;
        }
    }

    async function refreshFullSnapshot() {
        if (fullSnapshotInFlight || presentationMode !== 'live') return;
        // A previous, slower cache request must not overwrite this explicit refresh.
        const epoch = pollEpoch;
        snapshotGeneration += 1;
        fullSnapshotInFlight = true;
        window.clearTimeout(pollTimer);
        const button = byId('full-snapshot-btn');
        if (button) button.disabled = true;
        text('full-snapshot-status', 'Refreshing live readings and the complete supported-command inventory...');
        try {
            if (nativeClient.isNative()) {
                text('full-snapshot-status', 'Refreshing cached native observations and signal definitions. No extra adapter queries are dispatched.');
                const results = await Promise.all([nativeClient.snapshot(), nativeClient.signals(true)]);
                if (presentationMode !== 'live' || epoch !== pollEpoch) return;
                nativeWorkflows.setSignalDefinitions(results[1]);
                liveViews.setSignalDefinitions(results[1]);
                renderSnapshot(results[0], { mode: 'live', native: true }, results[0]);
                text('full-snapshot-status', 'Cached native snapshot and ' + results[1].length +
                    ' signal definitions refreshed at ' + formatTimestamp(results[0].generated_at) + '.');
                return;
            }
            const snapshot = await api('/api/telemetry/snapshot?profile=full', {
                timeoutMs: 20000
            });
            if (presentationMode !== 'live' || epoch !== pollEpoch) return;
            renderSnapshot(snapshot);
            text(
                'full-snapshot-status',
                'Read-only sensor inventory refreshed at ' + formatTimestamp(snapshot.timestamp) +
                    '. Live polling has resumed.'
            );
        } catch (error) {
            if (epoch === pollEpoch) text('full-snapshot-status', 'Full snapshot failed: ' + error.message);
        } finally {
            fullSnapshotInFlight = false;
            if (button) button.disabled = presentationMode !== 'live';
            schedulePoll();
        }
    }

    function deviceName(device) {
        const port = device.port || '';
        const description = device.description || device.name || device.device || '';
        const transport = device.transport || '';
        return [port, description, transport].filter(Boolean).join(' - ');
    }

    function renderDevices(devices) {
        const select = byId('bluetooth-devices');
        if (!select) return;
        select.textContent = '';
        const automatic = document.createElement('option');
        automatic.value = '';
        automatic.textContent = devices.length
            ? 'Automatic (prefer OBDLink)'
            : 'No serial OBD-II adapters found';
        select.appendChild(automatic);
        devices.forEach(function (device) {
            if (!device.port) return;
            const option = document.createElement('option');
            option.value = String(device.port);
            option.textContent = deviceName(device);
            option.dataset.transport = device.transport || '';
            select.appendChild(option);
        });
    }

    function renderNativeAdapters(adapters) {
        nativeAdapters = adapters;
        const select = byId('bluetooth-devices');
        const previousId = select.value;
        select.textContent = '';
        const automatic = createElement('option', '', adapters.length ?
            'Automatic adapter selection (prefer OBDLink)' : 'No serial OBD-II adapters discovered');
        automatic.value = '';
        select.appendChild(automatic);
        adapters.forEach(function (adapter) {
            const option = createElement('option', '', [adapter.display_name, adapter.port_name,
                adapter.transport, adapter.preferred === true ? 'preferred' : null].filter(Boolean).join(' / '));
            option.value = adapter.id;
            select.appendChild(option);
        });
        if (adapters.some(function (adapter) { return adapter.id === previousId; })) select.value = previousId;
    }

    async function scanDevices() {
        if (presentationMode !== 'live') return;
        const button = byId('scan-btn');
        if (button) button.disabled = true;
        try {
            if (nativeClient.isNative()) {
                renderNativeAdapters(await nativeClient.adapters());
                if (presentationMode === 'live') renderNativeConnection(lastConnection);
                return;
            }
            const result = await api('/api/scan', {
                method: 'POST',
                body: JSON.stringify({ nearby: false })
            });
            renderDevices(Array.isArray(result.devices) ? result.devices : []);
        } catch (error) {
            if (nativeClient.isNative()) {
                renderNativeAdapters([]);
                text('connection-status', 'Adapter discovery failed: ' + error.message + '. Vehicle state is not inferred.');
            } else {
                renderDevices([]);
                renderConnection({ connected: false }, 'Device scan failed: ' + error.message);
            }
        } finally {
            if (button) button.disabled = presentationMode !== 'live';
        }
    }

    function selectedPort() {
        const select = byId('bluetooth-devices');
        const configured = byId('com-port');
        return (select && select.value) || (configured && configured.value.trim()) || null;
    }

    async function connectVehicle() {
        if (!runtimeReady || connectionOperation || presentationMode !== 'live') return;
        if (nativeClient.isNative()) {
            connectionOperation = 'Opening the adapter and verifying a vehicle response...';
            renderNativeConnection(lastConnection);
            try {
                renderNativeConnection(await nativeClient.connect(byId('bluetooth-devices').value || null));
            } catch (error) {
                renderNativeConnection({ state: 'error', vehicle_connected: false, error: error.message });
            } finally {
                connectionOperation = null;
                renderNativeConnection(lastConnection);
            }
            if (presentationMode === 'live') await pollTelemetry();
            return;
        }
        connectionOperation = 'Connecting...';
        let result = { connected: false };
        renderConnection(result);
        try {
            result = await api('/api/connect', {
                method: 'POST',
                body: JSON.stringify({ port: selectedPort() }),
                timeoutMs: 45000
            });
        } catch (error) {
            result = { connected: false, error: 'Connection failed: ' + error.message };
        } finally {
            connectionOperation = null;
            renderConnection(result);
        }
        if (result.connected) await pollTelemetry();
    }

    async function disconnectVehicle() {
        if (!runtimeReady || connectionOperation || presentationMode !== 'live') return;
        if (nativeClient.isNative()) {
            connectionOperation = 'Releasing the native adapter connection...';
            renderNativeConnection(lastConnection);
            try {
                renderNativeConnection(await nativeClient.disconnect());
            } catch (error) {
                renderNativeConnection({ state: 'error', vehicle_connected: false, error: error.message });
            } finally {
                connectionOperation = null;
                renderNativeConnection(lastConnection);
            }
            if (presentationMode === 'live') await pollTelemetry();
            return;
        }
        const button = byId('disconnect-btn');
        if (button) button.disabled = true;
        try {
            const result = await api('/api/disconnect', {
                method: 'POST',
                body: JSON.stringify({})
            });
            renderConnection(result);
            renderSnapshot({
                timestamp: new Date().toISOString(),
                streams: {
                    obd2: {
                        available: false,
                        status: 'unavailable',
                        reason: 'Disconnected',
                        samples: {},
                        errors: {}
                    }
                }
            });
        } catch (error) {
            renderConnection({ connected: false }, 'Disconnect failed: ' + error.message);
        } finally {
            if (button) button.disabled = false;
        }
    }

    async function sendObdCommand(command, outputId, allowConfirmation) {
        const normalized = String(command || '').trim().toUpperCase();
        if (!normalized || manualCommandInFlight) return;
        if (!runtimeReady) {
            text(outputId, 'Runtime identity is unavailable or still being checked. No vehicle request was dispatched.');
            return;
        }
        if (presentationMode !== 'live') {
            text(outputId, 'Recorded presentation is active. Return to live before requesting a vehicle observation.');
            return;
        }
        const epoch = pollEpoch;
        manualCommandInFlight = true;
        text(outputId, 'Requesting ' + normalized + '...');
        try {
            if (nativeClient.isNative()) {
                const definitions = await nativeClient.signals();
                const definition = nativeClient.readDefinition(definitions, normalized);
                if (!definition) {
                    text(outputId, JSON.stringify({
                        code: 'policy_denied',
                        message: 'OBD Bot accepts only implemented read-only signal definitions. Unknown commands and vehicle-changing operations are blocked.',
                        compatibility_command: normalized
                    }, null, 2));
                    return;
                }
                if (presentationMode !== 'live' || epoch !== pollEpoch) {
                    text(outputId, 'The presentation changed. No read was dispatched.');
                    return;
                }
                const observation = await nativeClient.querySignal(definition.id);
                text(outputId, presentationMode === 'live' && epoch === pollEpoch ?
                    JSON.stringify(observation, null, 2) : 'The previous live query completed outside this presentation.');
                return;
            }
            let result;
            try {
                result = await api('/api/command', {
                    method: 'POST',
                    body: JSON.stringify({ command: normalized })
                });
            } catch (error) {
                const confirmationRequired = error.status === 403 && error.message ===
                    "OBD command '" + normalized + "' changes vehicle state; confirm this operation explicitly";
                if (nativeClient.isNative() || !allowConfirmation || !confirmationRequired) throw error;
                // This specific backend rejection happens before command dispatch.
                // Never retry timeouts, transport errors, or other permission failures.
                if (!window.confirm(
                    'Send ' + normalized + ' to the connected vehicle?\n\n' +
                    error.message + '\n\nThis may erase diagnostic evidence, reset readiness monitors, ' +
                    'or otherwise change vehicle state. Continue only while safely parked and when ' +
                    'you understand this command. A response does not prove the intended effect.'
                )) {
                    text(outputId, JSON.stringify({
                        status: 'cancelled', command: normalized, reason: error.message
                    }, null, 2));
                    return;
                }
                result = await api('/api/command', {
                    method: 'POST',
                    body: JSON.stringify({ command: normalized, confirmed: true })
                });
            }
            if (presentationMode === 'live' && epoch === pollEpoch) text(outputId, JSON.stringify(result, null, 2));
            else text(outputId, 'The previous live query completed. Its response is not a recorded-session observation.');
        } catch (error) {
            showOperationError(outputId, error);
        } finally {
            manualCommandInFlight = false;
        }
    }

    function showPage(pageName, cardId) {
        const focusWithinPage = document.activeElement && document.activeElement.closest('.page');
        document.querySelectorAll('.page').forEach(function (page) {
            page.classList.toggle('active', page.id === pageName);
        });
        document.querySelectorAll('#nav-pane [data-page]').forEach(function (item) {
            item.classList.toggle('active', item.dataset.page === pageName);
            item.setAttribute('aria-current', item.dataset.page === pageName ? 'page' : 'false');
        });
        if (window.DarbotViewportCards) window.DarbotViewportCards.showPage(pageName, cardId, Boolean(focusWithinPage));
        if (currentSnapshot) renderSnapshotDetails();
    }

    function wireNavigation() {
        document.querySelectorAll('#nav-pane [data-page]').forEach(function (item) {
            item.tabIndex = 0;
            item.setAttribute('role', 'link');
            item.addEventListener('click', function () {
                showPage(item.dataset.page);
            });
            item.addEventListener('keydown', function (event) {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    showPage(item.dataset.page);
                }
            });
        });
        document.querySelectorAll('.tool-card[data-tool]').forEach(function (button) {
            button.addEventListener('click', function () {
                showPage(button.dataset.tool);
            });
        });
    }

    async function scanCan() {
        if (nativeClient.isNative()) {
            text('canbus-output', 'Native CAN discovery is not implemented. No request was dispatched.');
            return;
        }
        text('canbus-output', 'Scanning host CAN interfaces...');
        try {
            text('canbus-output', JSON.stringify(await api('/api/canbus/scan'), null, 2));
        } catch (error) {
            text('canbus-output', 'CAN scan failed: ' + error.message);
        }
    }

    async function toggleCanMonitor() {
        if (nativeClient.isNative()) {
            text('canbus-output', 'Native CAN monitoring is not implemented. No request was dispatched.');
            return;
        }
        const action = canMonitoring ? 'stop' : 'start';
        try {
            const result = await api('/api/canbus/monitor', {
                method: 'POST',
                body: JSON.stringify({ action: action })
            });
            canMonitoring = result.monitoring === true;
            text('canbus-output', JSON.stringify(result, null, 2));
            text('canbus-monitor', canMonitoring ? 'Stop Monitoring' : 'Start Monitoring');
        } catch (error) {
            canMonitoring = false;
            text('canbus-monitor', 'Start Monitoring');
            text('canbus-output', 'CAN monitor failed: ' + error.message);
        }
    }

    async function sendCanFrame(event) {
        event.preventDefault();
        if (!runtimeReady) return;
        if (nativeClient.isNative()) {
            text('canbus-send-output', 'policy_denied: native arbitrary CAN transmission is blocked.');
            return;
        }
        const button = byId('canbus-inject');
        if (button.disabled) return;
        let request;
        try {
            const channel = byId('canbus-channel').value.trim();
            const indexedChannel = byId('canbus-channel-type').value === 'index';
            const backend = byId('canbus-backend').value.trim();
            const identifier = byId('canbus-id').value.trim();
            const bitrate = byId('canbus-bitrate').value.trim();
            const format = byId('canbus-extended').value;
            const isFd = byId('canbus-frame-format').value === 'fd';
            const bitrateSwitch = byId('canbus-bitrate-switch').value === 'on';
            const data = byId('canbus-data').value.replace(/\s/g, '').toUpperCase();
            if (!channel || !backend) throw new Error('Provide a CAN channel and python-can backend.');
            if (indexedChannel && (!/^\d+$/.test(channel) || !Number.isSafeInteger(Number(channel)))) {
                throw new Error('A channel index must be a non-negative integer.');
            }
            if (!/^(?:0x[0-9a-f]+|\d+)$/i.test(identifier)) {
                throw new Error('Enter the CAN ID as decimal digits or 0x-prefixed hexadecimal.');
            }
            const canId = Number(identifier);
            const extended = format === 'auto' ? null : format === 'extended';
            const maximumId = extended === false ? 0x7FF : 0x1FFFFFFF;
            if (!Number.isSafeInteger(canId) || canId < 0 || canId > maximumId) {
                throw new Error('The CAN ID is outside the selected identifier range.');
            }
            if (!/^(?:[0-9a-f]{2})*$/i.test(data)) {
                throw new Error('Data must contain complete hexadecimal byte pairs.');
            }
            const byteCount = data.length / 2;
            if (byteCount > 8 && (!isFd || ![12, 16, 20, 24, 32, 48, 64].includes(byteCount))) {
                throw new Error('Use 0-8 bytes for Classical CAN, or a valid CAN FD length: 12, 16, 20, 24, 32, 48, or 64 bytes.');
            }
            if (bitrateSwitch && !isFd) throw new Error('Bitrate switching requires CAN FD.');
            if (bitrate && (!/^\d+$/.test(bitrate) || !Number.isSafeInteger(Number(bitrate)) || Number(bitrate) <= 0)) {
                throw new Error('Bitrate must be a positive integer.');
            }
            request = {
                interface: indexedChannel ? Number(channel) : channel,
                backend: backend,
                bitrate: bitrate ? Number(bitrate) : null,
                can_id: canId,
                data: data,
                is_extended_id: extended,
                is_fd: isFd,
                bitrate_switch: bitrateSwitch,
                confirmed: true
            };
        } catch (error) {
            showOperationError('canbus-send-output', error);
            return;
        }
        if (!window.confirm(
            'Send exactly one CAN frame with these settings?\n\n' + JSON.stringify(request, null, 2) +
            '\n\nThis may change vehicle state. Confirm only while safely parked and when you ' +
            'understand the frame. A successful send does not verify ECU acceptance or effect.'
        )) return;
        button.disabled = true;
        text('canbus-send-output', 'Submitting one CAN frame...');
        try {
            const result = await api('/api/canbus/inject', {
                method: 'POST',
                body: JSON.stringify(request)
            });
            text('canbus-send-output', JSON.stringify(result, null, 2));
        } catch (error) {
            showOperationError('canbus-send-output', error);
        } finally {
            button.disabled = false;
        }
    }

    async function summarizeTelemetry() {
        const input = byId('summary-input');
        const container = byId('summary-chat');
        if (!container) return;
        if (presentationMode === 'recorded') {
            const native = nativeClient.isNative();
            let observed;
            if (native && currentSnapshot && currentSnapshot.observations) {
                observed = Object.keys(currentSnapshot.observations).flatMap(function (id) {
                    const sample = bindings.nativeReading(currentSnapshot, id, 'recorded');
                    return sample.state !== 'recorded' ? [] : [
                        id.replace(/[._]/g, ' ') + ': ' + bindings.formatSample(sample, 2, true)
                    ];
                });
            } else {
                const samples = bindings.getPath(currentSnapshot, 'streams.obd2.samples') || {};
                observed = Object.entries(samples).filter(function ([, sample]) {
                    return bindings.normalizeSample(sample).available;
                }).map(function ([name, sample]) {
                    return sensorDefinition(name).label + ': ' + bindings.formatSample(sample, 2, true);
                });
            }
            const snapshotTime = native ? (currentSnapshot && currentSnapshot.generated_at)
                : (currentSnapshot && currentSnapshot.timestamp);
            const message = createElement('div', 'message system', 'RECORDED observations / ' +
                (snapshotTime ? formatTimestamp(snapshotTime) : 'no stored snapshot') + '\n' +
                (observed.length ? observed.join('\n') : 'No available observations at this stored selection.') +
                '\nNo diagnosis or live vehicle request was made.');
            container.appendChild(message);
            return;
        }
        const epoch = pollEpoch;
        try {
            const result = nativeClient.isNative() ? await nativeClient.statusQuery(input ? input.value : '') : await api('/api/analysis/summary', {
                method: 'POST',
                body: JSON.stringify({ message: input ? input.value : '' })
            });
            if (presentationMode !== 'live' || epoch !== pollEpoch) return;
            const message = document.createElement('div');
            message.className = 'message system';
            message.textContent = result.summary || 'No telemetry summary was returned.';
            container.appendChild(message);
        } catch (error) {
            if (presentationMode !== 'live' || epoch !== pollEpoch) return;
            const message = document.createElement('div');
            message.className = 'message system error';
            message.textContent = 'Summary unavailable: ' + error.message;
            container.appendChild(message);
        }
    }

    async function loadFobdStatus() {
        if (nativeClient.isNative()) {
            await nativeWorkflows.loadFordCapabilities();
            return;
        }
        text('fobd-output', 'Loading fobd provider capability status...');
        try {
            const results = await Promise.all([
                api('/api/fobd/capabilities'),
                api('/api/fobd/topology')
            ]);
            text('fobd-output', JSON.stringify({
                capabilities: results[0],
                topology: results[1]
            }, null, 2));
        } catch (error) {
            text('fobd-output', 'fobd status unavailable: ' + error.message);
        }
    }

    function showOperationError(outputId, error) {
        text(outputId, JSON.stringify({
            error: error.message,
            http_status: error.status || null,
            response: error.payload || null
        }, null, 2));
    }

    async function refreshExternalTools() {
        if (nativeClient.isNative()) {
            await nativeWorkflows.loadCapabilities();
            return;
        }
        const button = byId('tools-refresh');
        if (button) button.disabled = true;
        try {
            const result = await api('/api/tools/capabilities');
            const external = bindings.getPath(result, 'capabilities.external') || {};
            Object.keys(EXTERNAL_TOOLS).forEach(function (name) {
                const capability = external[name];
                if (!isObject(capability)) {
                    text('tool-status-' + name, 'The service did not return availability for this tool.');
                    return;
                }
                const state = capability.available === true
                    ? 'Available'
                    : (capability.available === false ? 'Not available' : 'Availability unknown');
                text('tool-status-' + name, [state, capability.executable || capability.path,
                    capability.script || capability.jar_path, capability.reason]
                    .filter(Boolean).join(' - '));
            });
            text('tools-capabilities', JSON.stringify(result, null, 2));
        } catch (error) {
            Object.keys(EXTERNAL_TOOLS).forEach(function (name) {
                text('tool-status-' + name, 'Availability check failed: ' + error.message);
            });
            showOperationError('tools-capabilities', error);
        } finally {
            if (button) button.disabled = false;
        }
    }

    async function launchExternalTool(event) {
        if (!runtimeReady) return;
        if (nativeClient.isNative()) {
            text('tools-output', 'Native external process launching is not implemented. Reference applications are not native providers.');
            return;
        }
        const button = event.currentTarget;
        const definition = EXTERNAL_TOOLS[button.dataset.externalTool];
        if (!definition || button.disabled) return;
        let args;
        try {
            args = JSON.parse(byId('external-tool-args').value || '[]');
            if (!Array.isArray(args) || args.some(function (arg) { return typeof arg !== 'string'; })) {
                throw new Error('Arguments must be a JSON array containing only strings.');
            }
        } catch (error) {
            showOperationError('tools-output', error);
            return;
        }
        if (!window.confirm(
            'Launch or run ' + definition.label + ' with these arguments?\n' +
            JSON.stringify(args) + '\n\nThis will stop Darbot telemetry logging and release its OBD adapter ' +
            'connection so the external program can use it. The external program may send vehicle commands. ' +
            'Reconnect manually from the Dashboard after the external program is finished. ' +
            'A process starting does not verify vehicle connectivity.'
        )) return;
        const buttons = document.querySelectorAll('[data-external-tool]');
        buttons.forEach(function (item) { item.disabled = true; });
        text('tools-output', 'Requesting ' + definition.label + '...');
        try {
            const result = await api(definition.endpoint, {
                method: 'POST',
                body: JSON.stringify({
                    tool: button.dataset.externalTool,
                    args: args,
                    confirmed: true,
                    release_obd: true
                }),
                timeoutMs: 75000
            });
            text('tools-output', JSON.stringify(result, null, 2));
        } catch (error) {
            showOperationError('tools-output', error);
        } finally {
            buttons.forEach(function (item) { item.disabled = false; });
        }
    }

    function renderHolleyStatus(result) {
        if (result.transport_connected === true || result.connected === true ||
                result.status === 'transport_connected') {
            text('holley-status', 'Bluetooth transport open. ECU protocol and vehicle telemetry are not verified.');
        } else if (result.transport_connected === false || result.connected === false ||
                result.status === 'disconnected') {
            text('holley-status', 'Bluetooth transport disconnected.');
        } else {
            text('holley-status', 'Transport status: ' + (result.status || 'not returned by the service') +
                '. No vehicle connection is inferred.');
        }
    }

    async function holleyRequest(path, body) {
        if (!runtimeReady) return;
        if (nativeClient.isNative()) {
            text('holley-output', 'Native Holley transport is not implemented. No Bluetooth action was dispatched.');
            return;
        }
        if (HOLLEY_ACTION_IDS.some(function (id) { return byId(id).disabled; })) return;
        HOLLEY_ACTION_IDS.forEach(function (id) { byId(id).disabled = true; });
        text('holley-output', 'Waiting for the transport service...');
        try {
            const result = await api(path, body === undefined ? undefined : {
                method: 'POST',
                body: JSON.stringify(body),
                timeoutMs: 30000
            });
            text('holley-output', JSON.stringify(result, null, 2));
            if (path !== '/api/holley/send') renderHolleyStatus(result);
        } catch (error) {
            showOperationError('holley-output', error);
            text('holley-status', 'Transport state is unverified after the failed request. Refresh status before retrying.');
        } finally {
            HOLLEY_ACTION_IDS.forEach(function (id) { byId(id).disabled = false; });
        }
    }

    async function connectHolley(event) {
        event.preventDefault();
        const address = byId('holley-address').value.trim();
        const port = Number(byId('holley-port').value);
        if (!address || !Number.isInteger(port) || port < 1 || port > 30) {
            text('holley-output', 'Provide a Bluetooth address and an RFCOMM channel from 1 to 30.');
            return;
        }
        await holleyRequest('/api/holley/connect', { address: address, port: port });
    }

    async function sendHolleyMessage(event) {
        event.preventDefault();
        if (!runtimeReady) return;
        if (nativeClient.isNative()) {
            text('holley-output', 'policy_denied: raw vehicle messages are blocked in OBD Bot.');
            return;
        }
        const message = byId('holley-message').value;
        const encoding = byId('holley-encoding').value;
        if (!message.trim()) return;
        if (encoding === 'hex') {
            const hex = message.replace(/\s/g, '');
            if (!/^[0-9a-f]+$/i.test(hex) || hex.length % 2 !== 0) {
                text('holley-output', 'Hexadecimal messages must contain complete byte pairs, optionally separated by spaces.');
                return;
            }
        }
        if (!window.confirm(
            'Send this raw ' + encoding + ' message to the open Bluetooth transport?\n\n' +
            message + '\n\nThis may change vehicle state. Confirm only if the vehicle is safely parked ' +
            'and you understand the command. The message is not validated as a Holley protocol command.'
        )) return;
        await holleyRequest('/api/holley/send', { message: message, encoding: encoding, confirmed: true });
    }

    async function clearTroubleCodes() {
        if (!runtimeReady) return;
        if (nativeClient.isNative()) {
            text('dtc-output', 'policy_denied: native clear-DTC is blocked; it changes vehicle state.');
            return;
        }
        const button = byId('clear-codes');
        if (button.disabled || !window.confirm(
            'Clear diagnostic trouble codes on the connected vehicle? This changes ECU state and may ' +
            'erase diagnostic evidence and reset emissions readiness monitors. Save the current codes first. ' +
            'Continue only while safely parked.'
        )) return;
        button.disabled = true;
        text('dtc-output', 'Requesting trouble-code clearing...');
        try {
            const result = await api('/api/dtc/clear', {
                method: 'POST',
                body: JSON.stringify({ confirmed: true })
            });
            text('dtc-output', JSON.stringify(result, null, 2));
        } catch (error) {
            showOperationError('dtc-output', error);
        } finally {
            button.disabled = false;
        }
    }

    function disableUnavailableControls() {
        const analytics = byId('analytics-toggle');
        if (analytics) {
            analytics.checked = false;
            analytics.disabled = true;
            analytics.title = 'No analytics provider is configured; no usage data is sent.';
            const description = analytics.closest('.setting');
            const paragraph = description && description.querySelector('.setting-description');
            if (paragraph) paragraph.textContent = 'No analytics provider is configured; no usage data is sent.';
        }
    }

    function wireDisplaySettings() {
        const speedUnits = byId('units');
        if (speedUnits) speedUnits.value = bindings.getSpeedUnit();
        listen('units', 'change', function (event) {
            text('speed-units-status', bindings.setSpeedUnit(event.target.value)
                ? 'Applies to every view. Source data and recordings keep their original units.'
                : 'Changed for this session; the preference could not be saved.');
        });
        window.addEventListener('darbot-speed-unit-change', function () {
            if (speedUnits) speedUnits.value = bindings.getSpeedUnit();
            if (!currentSnapshot) return;
            bindings.applyBindings(document, currentSnapshot, presentationMode);
            renderSnapshotDetails();
        });
        const colorScheme = window.matchMedia('(prefers-color-scheme: dark)');
        const applyTheme = function () {
            const mode = (byId('theme-mode') || {}).value || 'dark';
            document.body.dataset.theme = mode === 'auto'
                ? (colorScheme.matches ? 'dark' : 'light')
                : mode;
        };
        listen('theme-mode', 'change', applyTheme);
        colorScheme.addEventListener('change', applyTheme);
        applyTheme();
        document.querySelectorAll('.theme-swatch[data-theme]').forEach(function (swatch) {
            swatch.addEventListener('click', function () {
                document.body.dataset.themeColor = swatch.dataset.theme;
            });
        });
        listen('font-scale', 'input', function (event) {
            const value = Number(event.target.value);
            if (!Number.isFinite(value)) return;
            document.documentElement.style.fontSize = value + '%';
            const label = event.target.parentElement && event.target.parentElement.querySelector('span');
            if (label) label.textContent = value + '%';
            if (window.DarbotViewportCards) window.DarbotViewportCards.refresh();
        });
    }

    function wireClock() {
        const update = function () {
            const clock = byId('display-clock');
            if (clock) {
                clock.textContent = new Date().toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit'
                });
            }
        };
        update();
        window.setInterval(update, 30000);
    }

    async function loadInitialState() {
        const runtime = await nativeWorkflows.initialize({
            onReplay: presentRecordedSelection,
            onReturnToLive: returnToLive,
            canReadLive: function () { return presentationMode === 'live'; },
            showPage: showPage,
            onNativeReady: function () {
                runtimeReady = true;
                renderNativeLoggingStatus(null);
                text('presentation-detail', 'OBD Bot live cache / schema 2.0 observations. A running service does not establish a vehicle connection.');
            }
        });
        runtimeReady = !runtime.error;
        if (window.DarbotViewportCards) window.DarbotViewportCards.initialize();
        refreshPresentationControls();
        try {
            if (nativeClient.isNative()) renderNativeConnection(await nativeClient.connection());
            else renderConnection(await api('/api/status'));
        } catch (error) {
            if (nativeClient.isNative()) renderNativeConnection({ state: 'unavailable', vehicle_connected: false, error: error.message });
            else renderConnection({ connected: false }, 'Service unavailable: ' + error.message);
        }
        loadFobdStatus();
        await scanDevices();
        await refreshLoggingStatus();
        window.setInterval(function () {
            if (nativeClient.isNative() && presentationMode === 'recorded') refreshLoggingStatus();
        }, LOG_STATUS_DELAY_MS);
        await pollTelemetry();
    }

    function initialize() {
        liveViews.mount(byId('dashboard-live-view'), 'fobd');
        liveViews.mount(byId('live-data-view'), 'all-streams');
        liveViews.mount(byId('fobd-live-view'), 'fobd');
        wireNavigation();
        disableUnavailableControls();
        wireDisplaySettings();
        wireClock();

        listen('scan-btn', 'click', scanDevices);
        listen('connect-btn', 'click', connectVehicle);
        listen('disconnect-btn', 'click', disconnectVehicle);
        listen('cmd-connect-btn', 'click', connectVehicle);
        listen('cmd-disconnect-btn', 'click', disconnectVehicle);
        listen('canbus-scan', 'click', scanCan);
        listen('canbus-monitor', 'click', toggleCanMonitor);
        listen('canbus-send-form', 'submit', sendCanFrame);
        listen('summary-send', 'click', summarizeTelemetry);
        listen('fobd-refresh', 'click', loadFobdStatus);
        listen('tools-refresh', 'click', refreshExternalTools);
        document.querySelectorAll('[data-external-tool]').forEach(function (button) {
            button.addEventListener('click', launchExternalTool);
        });
        listen('holley-connect-form', 'submit', connectHolley);
        listen('holley-send-form', 'submit', sendHolleyMessage);
        listen('holley-disconnect', 'click', function () {
            holleyRequest('/api/holley/disconnect', {});
        });
        listen('holley-refresh', 'click', function () {
            holleyRequest('/api/holley/status');
        });
        listen('read-codes', 'click', function () {
            if (nativeClient.isNative()) nativeWorkflows.readDiagnostics();
            else sendObdCommand('GET_DTC', 'dtc-output', false);
        });
        listen('clear-codes', 'click', clearTroubleCodes);
        listen('logging-start', 'click', startTelemetryLogging);
        listen('logging-stop', 'click', stopTelemetryLogging);
        listen('full-snapshot-btn', 'click', refreshFullSnapshot);
        listen('sensor-stream-filter', 'change', function () {
            updateInventory(currentSnapshot);
            renderSensorInventory();
        });
        listen('sensor-search', 'input', function () {
            updateInventory(currentSnapshot);
            renderSensorInventory();
        });
        listen('dashboard-profile', 'change', function (event) {
            activeDashboardProfile = Object.prototype.hasOwnProperty.call(
                PROFILE_DEFINITIONS,
                event.target.value
            ) ? event.target.value : 'daily';
            renderProfileWidgets(currentSnapshot);
        });

        listen('send-command-btn', 'click', function () {
            const input = byId('quick-command');
            sendObdCommand(input && input.value, 'quick-command-output', true);
        });
        const form = byId('command-form');
        if (form) {
            form.addEventListener('submit', function (event) {
                event.preventDefault();
                const input = byId('command-input');
                sendObdCommand(input && input.value, 'result', true);
            });
        }

        renderProfileWidgets(null);
        renderSensorInventory();
        byId('logging-start').disabled = true;
        byId('logging-stop').disabled = true;
        refreshPresentationControls();
        loadInitialState();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initialize);
    } else {
        initialize();
    }
}());
