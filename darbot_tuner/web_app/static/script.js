(function () {
    'use strict';

    const bindings = window.DarbotTelemetryBindings;
    if (!bindings) {
        throw new Error('Darbot telemetry binding helper did not load');
    }

    const POLL_DELAY_MS = 750;
    const LOG_STATUS_DELAY_MS = 2500;
    const API_TIMEOUT_MS = 15000;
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
            description: 'The complete validated live PID set alongside the server-side JSONL recording controls.',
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
    let canMonitoring = false;
    let activeDashboardProfile = 'daily';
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
        const connected = Boolean(connection && connection.connected === true);
        const label = connectionLabel(connection);
        const detail = connected
            ? 'Connected' + (label ? ' to ' + label : '')
            : (fallbackMessage || (connection && connection.error) || 'Disconnected');
        text('connection-status', detail);
        text('status', (connected ? '● ' : '○ ') + detail);
        const status = byId('status');
        if (status) {
            status.dataset.connected = connected ? 'true' : 'false';
            status.classList.toggle('connected', connected);
            status.classList.toggle('disconnected', !connected);
        }
        const connectButton = byId('connect-btn');
        const disconnectButton = byId('disconnect-btn');
        if (connectButton) connectButton.disabled = connected;
        if (disconnectButton) disconnectButton.disabled = !connected;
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
        if (!value) return bindings.UNAVAILABLE;
        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleTimeString();
    }

    function formatObservedSample(sample, decimals) {
        const normalized = bindings.normalizeSample(sample);
        if (Array.isArray(normalized.value)) {
            return normalized.value.length + (normalized.value.length === 1 ? ' item' : ' items');
        }
        return bindings.formatSample(sample, decimals, false);
    }

    function renderProfileWidgets(snapshot) {
        const grid = byId('profile-sensor-grid');
        if (!grid) return;
        grid.textContent = '';
        const profile = PROFILE_DEFINITIONS[activeDashboardProfile] || PROFILE_DEFINITIONS.daily;
        text('dashboard-profile-description', profile.description);
        const obdStream = bindings.getPath(snapshot, 'streams.obd2') || {};
        const samples = isObject(obdStream.samples) ? obdStream.samples : {};
        const errors = isObject(obdStream.errors) ? obdStream.errors : {};

        profile.sensors.forEach(function (name, index) {
            const definition = sensorDefinition(name);
            const sample = samples[name];
            const normalized = bindings.normalizeSample(sample);
            const error = errors[name];
            const card = createElement('article', 'sensor-widget');
            card.dataset.available = normalized.available ? 'true' : 'false';
            if (index < 2) card.dataset.emphasis = 'primary';

            const header = createElement('div', 'sensor-widget-header');
            header.appendChild(createElement('span', 'sensor-widget-label', definition.label));
            header.appendChild(createElement('code', 'sensor-widget-pid', name));
            card.appendChild(header);

            const reading = createElement('div', 'sensor-widget-reading');
            const valueElement = createElement(
                'strong',
                'sensor-widget-value',
                formatObservedSample(sample, definition.decimals)
            );
            valueElement.dataset.sensorPath = 'streams.obd2.samples.' + name;
            valueElement.dataset.decimals = String(definition.decimals);
            reading.appendChild(valueElement);
            reading.appendChild(createElement(
                'span',
                'sensor-widget-unit',
                normalized.unit ? bindings.displayUnit(normalized.unit) : bindings.UNAVAILABLE
            ));
            card.appendChild(reading);

            let detail = 'No current sample';
            if (error) detail = String(error);
            else if (normalized.available) detail = 'Observed ' + formatTimestamp(
                (isObject(sample) && sample.timestamp) || snapshot && snapshot.timestamp
            );
            else if (obdStream.reason) detail = String(obdStream.reason);
            card.appendChild(createElement('small', 'sensor-widget-status', detail));
            grid.appendChild(card);
        });
    }

    function updateInventory(snapshot) {
        inventoryRecords.clear();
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
                        provider: node.provider || provider,
                        sample: sample,
                        error: errors[name] || null,
                        timestamp: (isObject(sample) && sample.timestamp) || snapshot.timestamp || null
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
                        timestamp: snapshot.timestamp || null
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
                        note: 'Supported by the active ECU; not sampled in this profile',
                        timestamp: snapshot.timestamp || null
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
            return [record.name, record.path, record.provider, record.error]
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
                normalized.unit ? bindings.displayUnit(normalized.unit) : ''
            ));
            card.appendChild(value);
            card.appendChild(createElement('code', 'inventory-path', record.path));
            card.appendChild(createElement(
                'small',
                'inventory-meta',
                (record.provider || 'unknown provider') + ' · ' + formatTimestamp(record.timestamp)
            ));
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
        const samples = stream && stream.samples ? stream.samples : {};
        const names = Object.keys(samples).sort();
        names.forEach(function (name) {
            const sample = bindings.normalizeSample(samples[name]);
            const row = document.createElement('tr');
            const values = [
                name,
                bindings.formatSample(samples[name], 2, false),
                sample.unit ? bindings.displayUnit(sample.unit) : bindings.UNAVAILABLE,
                samples[name] && samples[name].timestamp
                    ? String(samples[name].timestamp)
                    : (currentSnapshot && currentSnapshot.timestamp
                        ? String(currentSnapshot.timestamp)
                        : bindings.UNAVAILABLE)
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
            cell.textContent = stream && stream.reason
                ? stream.reason
                : 'No vehicle telemetry is available.';
            row.appendChild(cell);
            body.appendChild(row);
        }
    }

    function renderSnapshot(snapshot) {
        currentSnapshot = snapshot;
        bindings.applyBindings(document, snapshot);
        updateInventory(snapshot);
        renderProfileWidgets(snapshot);
        renderStreamStatus(snapshot);
        renderSensorInventory();
        const stream = bindings.getPath(snapshot, 'streams.obd2') || {};
        renderLiveTable(stream);
        if (stream.connection) {
            renderConnection(stream.connection, stream.reason);
        } else if (!stream.available) {
            renderConnection({ connected: false }, stream.reason || 'Disconnected');
        }
        if (Date.now() >= nextLogStatusAt) refreshLoggingStatus();
    }

    function schedulePoll() {
        window.clearTimeout(pollTimer);
        pollTimer = window.setTimeout(pollTelemetry, POLL_DELAY_MS);
    }

    async function pollTelemetry() {
        if (pollInFlight || fullSnapshotInFlight) {
            schedulePoll();
            return;
        }
        pollInFlight = true;
        try {
            renderSnapshot(await api('/api/telemetry/snapshot?profile=live'));
        } catch (error) {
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
            schedulePoll();
        }
    }

    function renderLoggingStatus(status) {
        const running = Boolean(status && status.running);
        const startButton = byId('logging-start');
        const stopButton = byId('logging-stop');
        if (startButton) startButton.disabled = running;
        if (stopButton) stopButton.disabled = !running;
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
        text('logging-status', parts.join(' · '));
    }

    async function refreshLoggingStatus() {
        if (logStatusInFlight) return;
        logStatusInFlight = true;
        nextLogStatusAt = Date.now() + LOG_STATUS_DELAY_MS;
        try {
            renderLoggingStatus(await api('/api/telemetry/log/status'));
        } catch (error) {
            text('logging-status', 'Logger status unavailable: ' + error.message);
        } finally {
            logStatusInFlight = false;
        }
    }

    async function startTelemetryLogging() {
        const intervalInput = byId('logging-interval');
        const profileInput = byId('logging-profile');
        const interval = Number(intervalInput && intervalInput.value);
        if (!Number.isFinite(interval) || interval < 0.2) {
            text('logging-status', 'Interval must be at least 0.2 seconds.');
            return;
        }
        text('logging-status', 'Starting read-only telemetry logging…');
        try {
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
        }
    }

    async function stopTelemetryLogging() {
        text('logging-status', 'Stopping telemetry logging…');
        try {
            renderLoggingStatus(await api('/api/telemetry/log/stop', {
                method: 'POST',
                body: JSON.stringify({})
            }));
        } catch (error) {
            text('logging-status', 'Logging could not stop: ' + error.message);
        }
    }

    async function refreshFullSnapshot() {
        if (fullSnapshotInFlight) return;
        fullSnapshotInFlight = true;
        window.clearTimeout(pollTimer);
        const button = byId('full-snapshot-btn');
        if (button) button.disabled = true;
        text('full-snapshot-status', 'Refreshing live readings and the complete supported-command inventory…');
        try {
            const snapshot = await api('/api/telemetry/snapshot?profile=full', {
                timeoutMs: 20000
            });
            renderSnapshot(snapshot);
            text(
                'full-snapshot-status',
                'Read-only sensor inventory refreshed at ' + formatTimestamp(snapshot.timestamp) +
                    '. Live polling has resumed.'
            );
        } catch (error) {
            text('full-snapshot-status', 'Full snapshot failed: ' + error.message);
        } finally {
            fullSnapshotInFlight = false;
            if (button) button.disabled = false;
            schedulePoll();
        }
    }

    function deviceName(device) {
        const port = device.port || '';
        const description = device.description || device.name || device.device || '';
        const transport = device.transport || '';
        return [port, description, transport].filter(Boolean).join(' — ');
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

    async function scanDevices() {
        const button = byId('scan-btn');
        if (button) button.disabled = true;
        try {
            const result = await api('/api/scan', {
                method: 'POST',
                body: JSON.stringify({ nearby: false })
            });
            renderDevices(Array.isArray(result.devices) ? result.devices : []);
        } catch (error) {
            renderDevices([]);
            renderConnection({ connected: false }, 'Device scan failed: ' + error.message);
        } finally {
            if (button) button.disabled = false;
        }
    }

    function selectedPort() {
        const select = byId('bluetooth-devices');
        const configured = byId('com-port');
        return (select && select.value) || (configured && configured.value.trim()) || null;
    }

    async function connectVehicle() {
        const button = byId('connect-btn');
        if (button) button.disabled = true;
        renderConnection({ connected: false }, 'Connecting…');
        try {
            const result = await api('/api/connect', {
                method: 'POST',
                body: JSON.stringify({ port: selectedPort() }),
                timeoutMs: 45000
            });
            renderConnection(result);
            await pollTelemetry();
        } catch (error) {
            renderConnection({ connected: false }, 'Connection failed: ' + error.message);
        } finally {
            if (button) button.disabled = false;
        }
    }

    async function disconnectVehicle() {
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

    async function sendReadOnlyCommand(command, outputId) {
        const normalized = String(command || '').trim().toUpperCase();
        if (!normalized) return;
        text(outputId, 'Querying ' + normalized + '…');
        try {
            const result = await api('/api/command', {
                method: 'POST',
                body: JSON.stringify({ command: normalized })
            });
            text(outputId, JSON.stringify(result, null, 2));
        } catch (error) {
            text(outputId, 'Query failed: ' + error.message);
        }
    }

    function showPage(pageName) {
        document.querySelectorAll('.page').forEach(function (page) {
            page.classList.toggle('active', page.id === pageName);
        });
        document.querySelectorAll('#nav-pane [data-page]').forEach(function (item) {
            item.classList.toggle('active', item.dataset.page === pageName);
        });
    }

    function wireNavigation() {
        document.querySelectorAll('#nav-pane [data-page]').forEach(function (item) {
            item.addEventListener('click', function () {
                showPage(item.dataset.page);
            });
        });
        document.querySelectorAll('.tool-card[data-tool]').forEach(function (button) {
            button.addEventListener('click', function () {
                showPage(button.dataset.tool);
            });
        });
    }

    async function scanCan() {
        text('canbus-output', 'Scanning host CAN interfaces…');
        try {
            text('canbus-output', JSON.stringify(await api('/api/canbus/scan'), null, 2));
        } catch (error) {
            text('canbus-output', 'CAN scan failed: ' + error.message);
        }
    }

    async function toggleCanMonitor() {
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

    async function summarizeTelemetry() {
        const input = byId('summary-input');
        const container = byId('summary-chat');
        if (!container) return;
        try {
            const result = await api('/api/analysis/summary', {
                method: 'POST',
                body: JSON.stringify({ message: input ? input.value : '' })
            });
            const message = document.createElement('div');
            message.className = 'message system';
            message.textContent = result.summary || 'No telemetry summary was returned.';
            container.appendChild(message);
        } catch (error) {
            const message = document.createElement('div');
            message.className = 'message system error';
            message.textContent = 'Summary unavailable: ' + error.message;
            container.appendChild(message);
        }
    }

    async function loadFobdStatus() {
        text('fobd-output', 'Loading native fobd capability status…');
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

    function disableUnavailableControls() {
        const unavailable = {
            'units': 'Unit conversion is not implemented; source units are shown.'
        };
        Object.keys(unavailable).forEach(function (id) {
            const element = byId(id);
            if (!element) return;
            element.disabled = true;
            element.setAttribute('aria-disabled', 'true');
            element.title = unavailable[id];
        });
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
        try {
            renderConnection(await api('/api/status'));
        } catch (error) {
            renderConnection({ connected: false }, 'Service unavailable: ' + error.message);
        }
        await scanDevices();
        await refreshLoggingStatus();
        await pollTelemetry();
    }

    function initialize() {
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
        listen('summary-send', 'click', summarizeTelemetry);
        listen('fobd-refresh', 'click', loadFobdStatus);
        listen('logging-start', 'click', startTelemetryLogging);
        listen('logging-stop', 'click', stopTelemetryLogging);
        listen('full-snapshot-btn', 'click', refreshFullSnapshot);
        listen('sensor-stream-filter', 'change', renderSensorInventory);
        listen('sensor-search', 'input', renderSensorInventory);
        listen('dashboard-profile', 'change', function (event) {
            activeDashboardProfile = Object.prototype.hasOwnProperty.call(
                PROFILE_DEFINITIONS,
                event.target.value
            ) ? event.target.value : 'daily';
            renderProfileWidgets(currentSnapshot);
        });

        listen('send-command-btn', 'click', function () {
            const input = byId('quick-command');
            sendReadOnlyCommand(input && input.value, 'result');
        });
        const form = byId('command-form');
        if (form) {
            form.addEventListener('submit', function (event) {
                event.preventDefault();
                const input = byId('command-input');
                sendReadOnlyCommand(input && input.value, 'result');
            });
        }

        renderProfileWidgets(null);
        renderSensorInventory();
        loadFobdStatus();
        loadInitialState();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initialize);
    } else {
        initialize();
    }
}());
