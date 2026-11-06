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
            definitions = value;
            return value;
        }).finally(function () { definitionsRequest = null; });
        return definitionsRequest;
    }

    function recordingPath(id) {
        if (typeof id !== 'string' || !id.trim()) throw new Error('Select a recording ID first.');
        return '/api/v1/recordings/' + encodeURIComponent(id);
    }

    function isVehicleConnected(connection) {
        return Boolean(connection && connection.state === 'connected' &&
            connection.vehicle_connected === true && connection.adapter_id && connection.protocol);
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
        querySignal: function (signalId) {
            return request('/api/v1/signals/query', { method: 'POST', body: JSON.stringify({ signal_id: signalId }), timeoutMs: 10000 });
        },
        readFordSignal: function (catalogId) {
            return request('/api/v1/fobd/query', { method: 'POST',
                body: JSON.stringify({ signal_id: catalogId }), timeoutMs: 10000 });
        },
        snapshot: function () { return request('/api/v1/snapshot'); },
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
