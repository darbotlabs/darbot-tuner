(function (root, factory) {
    const client = factory();
    if (typeof module === 'object' && module.exports) module.exports = client;
    else root.DarbotNativeApi = client;
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    let runtimeHealth = null;
    let identification = null;
    let definitions = null;
    let definitionsRequest = null;

    function errorMessage(value) {
        if (value === null || value === undefined) return '';
        if (typeof value === 'string') return value;
        if (typeof value.message === 'string') return value.message;
        if (typeof value.error === 'string') return value.error;
        if (value.error && typeof value.error.message === 'string') return value.error.message;
        return JSON.stringify(value);
    }

    async function request(path, options, responseType) {
        const settings = Object.assign({}, options || {});
        const timeoutMs = settings.timeoutMs || 15000;
        delete settings.timeoutMs;
        const controller = new AbortController();
        const timer = setTimeout(function () { controller.abort(); }, timeoutMs);
        const headers = { Accept: responseType === 'csv' ? 'text/csv' : 'application/json' };
        if (settings.body !== undefined) headers['Content-Type'] = 'application/json';
        try {
            const response = await fetch(path, Object.assign({}, settings, {
                headers: headers, signal: controller.signal, cache: 'no-store'
            }));
            const body = await response.text();
            let payload = null;
            if (responseType !== 'csv' || !response.ok) {
                try { payload = body ? JSON.parse(body) : null; } catch { payload = null; }
            }
            if (!response.ok) {
                const error = new Error(errorMessage(payload) || 'Request failed with HTTP ' + response.status);
                error.status = response.status;
                error.code = payload && payload.code || null;
                error.payload = payload;
                throw error;
            }
            if (responseType === 'csv') {
                if (!(response.headers.get('Content-Type') || '').toLowerCase().includes('text/csv')) {
                    throw new Error('The service did not return a CSV document.');
                }
                return body;
            }
            if (payload === null) throw new Error('The service did not return a JSON response.');
            return payload;
        } catch (error) {
            if (controller.signal.aborted) {
                const timeoutError = new Error('Request timed out after ' + Math.round(timeoutMs / 1000) + ' seconds');
                timeoutError.code = 'timeout';
                throw timeoutError;
            }
            throw error;
        } finally {
            clearTimeout(timer);
        }
    }

    function isNative() {
        return Boolean(runtimeHealth && runtimeHealth.service === 'Darbot Tuner' &&
            runtimeHealth.runtime === 'rust' && runtimeHealth.desktop === 'tauri');
    }

    function identify() {
        if (!identification) identification = request('/health').then(function (health) {
            runtimeHealth = health;
            return { native: isNative(), health: health, error: null };
        }).catch(function (error) {
            runtimeHealth = null;
            return { native: false, health: null, error: error };
        });
        return identification;
    }

    async function arrayRequest(path) {
        const value = await request(path);
        if (!Array.isArray(value)) throw new Error('Expected an array from ' + path + '.');
        return value;
    }

    function signals(refresh) {
        if (definitions && !refresh) return Promise.resolve(definitions);
        if (definitionsRequest) return definitionsRequest;
        definitionsRequest = arrayRequest('/api/v1/signals').then(function (value) {
            const ids = new Set();
            for (const definition of value) {
                if (typeof definition?.id !== 'string' || !definition.id.trim() || ids.has(definition.id)) {
                    throw new Error('The service returned an invalid or duplicate signal ID.');
                }
                ids.add(definition.id);
            }
            definitions = value;
            return value;
        }).finally(function () { definitionsRequest = null; });
        return definitionsRequest;
    }

    function recordingPath(id) {
        // Match the Rust host's validate_recording_id before constructing a path.
        if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(id)) {
            throw new Error('Select a valid recording ID first.');
        }
        return '/api/v1/recordings/' + encodeURIComponent(id);
    }

    function validateSnapshot(snapshot) {
        if (snapshot?.schema_version !== '2.0' || !snapshot.observations ||
            typeof snapshot.observations !== 'object' || Array.isArray(snapshot.observations) ||
            typeof snapshot.generated_at !== 'string' || !Number.isFinite(Date.parse(snapshot.generated_at)) ||
            (snapshot.supported_signal_ids != null && !Array.isArray(snapshot.supported_signal_ids))) {
            throw new Error('Expected a native schema 2.0 snapshot with a timestamp and observation map.');
        }
        return snapshot;
    }

    function readDefinition(definitions, command) {
        // Reject ambiguous aliases and require an explicit generic Mode 01 read
        // from the typed catalog. Enhanced Ford reads use their own selection UI.
        if (!command || command === 'CLEAR_DTC') return null;
        const matches = definitions.filter(function (item) { return item.legacy_command === command; });
        if (matches.length !== 1) return null;
        const definition = matches[0];
        const request = definition.request;
        return request?.kind === 'obd_pid' && request.mode === 1 && definition.mode === request.mode &&
            Number.isInteger(request.pid) && request.pid >= 0 && request.pid <= 255 && definition.pid === request.pid &&
            typeof definition.id === 'string' && definition.id.startsWith('obd2.') ? definition : null;
    }

    function isVehicleConnected(connection) {
        return Boolean(connection && connection.state === 'connected' &&
            connection.vehicle_connected === true && typeof connection.adapter_id === 'string' &&
            connection.adapter_id.trim() && typeof connection.protocol === 'string' && connection.protocol.trim());
    }


    return {
        identify: identify,
        isNative: isNative,
        errorMessage: errorMessage,
        isVehicleConnected: isVehicleConnected,
        adapters: function () { return arrayRequest('/api/v1/adapters'); },
        connection: function () { return request('/api/v1/connection'); },
        connect: function (adapterId) {
            return request('/api/v1/connection', {
                method: 'POST', body: JSON.stringify({ adapter_id: adapterId || null }), timeoutMs: 45000
            });
        },
        disconnect: function () { return request('/api/v1/connection', { method: 'DELETE' }); },
        signals: signals,
        readDefinition: readDefinition,
        querySignal: async function (signalId) {
            const observation = await request('/api/v1/signals/query', { method: 'POST',
                body: JSON.stringify({ signal_id: signalId }), timeoutMs: 10000 });
            if (observation?.signal_id !== signalId) throw new Error('The response signal ID does not match the request.');
            return observation;
        },
        readFordSignal: function (catalogId) {
            return request('/api/v1/fobd/query', { method: 'POST',
                body: JSON.stringify({ signal_id: catalogId }), timeoutMs: 10000 });
        },
        snapshot: function () { return request('/api/v1/snapshot').then(validateSnapshot); },
        validateSnapshot: validateSnapshot,
        summary: function () { return request('/api/v1/analysis/summary'); },
        cards: function () { return arrayRequest('/api/v1/cards'); },
        composeCards: function (signalIds, context) {
            return request('/api/v1/cards/compose', { method: 'POST',
                body: JSON.stringify({ signal_ids: signalIds, context: context || {} }) });
        },
        acquisition: function () { return request('/api/v1/acquisition', { timeoutMs: 3000 }); },
        diagnostics: function () { return request('/api/v1/diagnostics', { timeoutMs: 45000 }); },
        capabilities: function () { return arrayRequest('/api/v1/capabilities'); },
        recordings: function () { return arrayRequest('/api/v1/recordings'); },
        recordingStatus: function () { return request('/api/v1/recordings/status'); },
        statusQuery: function (message) {
            return request('/api/v1/analysis/status', { method: 'POST', body: JSON.stringify({ message: message }) });
        },
        fordAcquisition: function () { return request('/api/v1/fobd/acquisition'); },
        configureFordAcquisition: function (ids) {
            return request('/api/v1/fobd/acquisition', {
                method: 'POST', body: JSON.stringify({ signal_ids: ids })
            });
        },
        startRecording: function (intervalMs) {
            return request('/api/v1/recordings', {
                method: 'POST', body: JSON.stringify({ interval_ms: intervalMs })
            });
        },
        stopRecording: function () { return request('/api/v1/recordings/stop', { method: 'POST' }); },
        recording: function (id) { return request(recordingPath(id)); },
        exportCsv: function (id) { return request(recordingPath(id) + '/export.csv', null, 'csv'); }
    };
}));
