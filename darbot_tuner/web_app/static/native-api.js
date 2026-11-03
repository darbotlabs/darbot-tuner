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
    const readableQualities = new Set(['live', 'recorded']);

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

    function timestampMs(value) {
        if (value === null || value === undefined || value === '') return NaN;
        const numeric = Number(value);
        if (Number.isFinite(numeric)) return numeric < 1e12 ? numeric * 1000 : numeric;
        return Date.parse(value);
    }

    function observationPresentation(observation, semanticSnapshot, mode) {
        const recorded = mode === 'recorded';
        const originalQuality = observation && observation.quality || 'unavailable';
        let quality = originalQuality;
        let reason = observation && observation.reason || '';
        if (readableQualities.has(quality)) {
            const observedAt = timestampMs(observation.observed_at);
            const reference = recorded ? timestampMs(semanticSnapshot.generated_at) : Date.now();
            if (observation.value === null || observation.value === undefined) {
                quality = 'no_data';
                reason = reason || 'No value was returned for this observation';
            } else if (!recorded && !isVehicleConnected(semanticSnapshot.connection)) {
                quality = 'unavailable';
                reason = reason || 'Vehicle response is not verified';
            } else if (!Number.isFinite(observedAt) || !Number.isFinite(reference) || observedAt > reference + 5000) {
                quality = 'unavailable';
                reason = reason || 'Missing or invalid observation time';
            } else if (reference - observedAt > 30000) {
                quality = 'stale';
                reason = reason || (recorded ? 'Already stale at this stored snapshot' : 'Observation older than 30 seconds');
            }
        }
        return {
            quality: quality,
            originalQuality: originalQuality,
            reason: reason || (readableQualities.has(quality) ? '' : quality.replaceAll('_', ' ')),
            value: readableQualities.has(quality) && observation ? observation.value : null
        };
    }

    function projectSnapshotToDashboard(semanticSnapshot, signalDefinitions, mode) {
        if (!semanticSnapshot || semanticSnapshot.schema_version !== '2.0') {
            throw new Error('A schema 2.0 semantic snapshot is required; no readings were substituted.');
        }
        const recorded = mode === 'recorded';
        const connection = semanticSnapshot.connection || {};
        const observations = semanticSnapshot.observations || {};
        const supportedIds = new Set(semanticSnapshot.supported_signal_ids || []);
        const samples = {};
        const errors = {};
        const fordSamples = {};
        const bodySamples = {};
        const supportedCommands = [];
        (signalDefinitions || []).forEach(function (definition) {
            if (!definition || typeof definition.id !== 'string') return;
            const enhanced = definition.request && definition.request.kind === 'ford_did';
            const command = enhanced ? definition.id.replaceAll(/[./]/g, '_') : definition.legacy_command;
            if (typeof command !== 'string' || !command) return;
            if (!enhanced && supportedIds.has(definition.id)) supportedCommands.push(command);
            const observation = observations[definition.id];
            if (!observation) return;
            const state = observationPresentation(observation, semanticSnapshot, mode);
            const quality = state.quality;
            const reason = state.reason;
            const destination = enhanced ? definition.id.startsWith('fobd.bcm.') ? bodySamples : fordSamples : samples;
            destination[command] = {
                value: state.value,
                unit: observation.unit == null ? definition.unit : observation.unit,
                timestamp: observation.observed_at,
                quality: quality,
                original_quality: state.originalQuality,
                reason: reason,
                source_path: 'observations[' + JSON.stringify(definition.id) + ']',
                signal_id: observation.signal_id,
                source_id: observation.source_id,
                module_id: observation.module_id,
                raw_hex: observation.raw_hex,
                label: definition.label,
                request: definition.request || null,
                state: observation.state || null,
                mode: definition.mode,
                pid: definition.pid,
                retained_value: state.value === null ? observation.value ?? null : null,
                provenance: observation.provenance || definition.provenance || null
            };
            if (!enhanced && !readableQualities.has(quality) && quality !== 'stale') {
                errors[command] = quality + (reason && reason !== quality ? ': ' + reason : '');
            }
        });
        const connected = isVehicleConnected(connection);
        function fordStream(values) {
            const available = Object.values(values).some(function (sample) {
                return sample.value !== null && readableQualities.has(sample.quality);
            });
            return { available: available, status: available ? recorded ? 'recorded' : 'partial' : 'unavailable',
                provider: 'OBD Bot / source-attributed Ford reads', samples: values,
                timestamp: semanticSnapshot.generated_at,
                reason: 'Candidate definitions are not vehicle qualification. Actual CAN responders, raw states and provenance are preserved per observation.',
                complete_module_inventory: false, automatic_acquisition: false };
        }
        return {
            schema_version: '1.0',
            source_schema_version: semanticSnapshot.schema_version,
            timestamp: semanticSnapshot.generated_at,
            native_connection: connection,
            presentation: { runtime: 'rust', mode: recorded ? 'recorded' : 'live' },
            streams: {
                obd2: {
                    available: recorded || connected,
                    status: recorded ? 'recorded' : connected ? 'connected' : 'unavailable',
                    provider: 'OBD Bot / generic OBD-II',
                    coverage: 'Only returned signal definitions map stable IDs to compatibility commands',
                    reason: recorded ? 'Stored observations; no vehicle requests during replay' :
                        connected ? null : errorMessage(connection.error) || 'Vehicle connection is not verified',
                    timestamp: semanticSnapshot.generated_at,
                    connection: {
                        connected: connected, port: connection.adapter_id || null,
                        protocol: connection.protocol || null, error: errorMessage(connection.error) || null
                    },
                    samples: samples,
                    errors: errors,
                    supported_commands: supportedCommands
                },
                fobd: fordStream(fordSamples),
                canbus: {
                    available: false, status: 'unavailable', samples: {},
                    reason: 'No native CAN observation provider is represented by this snapshot.'
                },
                bcm: fordStream(bodySamples)
            }
        };
    }

    return {
        identify: identify,
        isNative: isNative,
        errorMessage: errorMessage,
        isVehicleConnected: isVehicleConnected,
        observationPresentation: observationPresentation,
        projectSnapshotToDashboard: projectSnapshotToDashboard,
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
        snapshot: function () { return request('/api/v1/snapshot'); },
        acquisition: function () { return request('/api/v1/acquisition', { timeoutMs: 3000 }); },
        diagnostics: function () { return request('/api/v1/diagnostics', { timeoutMs: 45000 }); },
        capabilities: function () { return arrayRequest('/api/v1/capabilities'); },
        recordings: function () { return arrayRequest('/api/v1/recordings'); },
        recordingStatus: function () { return request('/api/v1/recordings/status'); },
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
