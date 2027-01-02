(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    } else {
        root.DarbotTelemetryBindings = api;
    }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const UNAVAILABLE = '—';
    const SPEED_UNIT_KEY = 'darbot.speedUnit.v1';
    const SPEED_UNITS = ['mile_per_hour', 'kilometer_per_hour'];
    let speedUnit = SPEED_UNITS[0];
    let definitionUnits = new Map();
    try {
        const saved = localStorage.getItem(SPEED_UNIT_KEY);
        if (SPEED_UNITS.includes(saved)) speedUnit = saved;
    } catch { /* Display preferences remain usable when storage is unavailable. */ }
    const UNIT_LABELS = {
        degree_Celsius: '°C',
        degree_Fahrenheit: '°F',
        kilometer_per_hour: 'km/h',
        mile_per_hour: 'mph',
        revolutions_per_minute: 'rpm',
        percent: '%',
        kilopascal: 'kPa',
        pascal: 'Pa',
        bar: 'bar',
        volt: 'V',
        ampere: 'A',
        gram_per_second: 'g/s',
        degree: '°',
        ratio: 'ratio'
    };

    function getPath(value, path) {
        if (!path) return value;
        // Native schema-2: observations is a flat map keyed by signal IDs that contain dots.
        // Match 'observations.{signalId}' and 'observations.{signalId}.{field}' before splitting.
        if (path.startsWith('observations.') && value != null && typeof value === 'object'
                && value.observations != null && typeof value.observations === 'object') {
            const rest = path.slice('observations.'.length);
            if (Object.prototype.hasOwnProperty.call(value.observations, rest)) {
                return value.observations[rest];
            }
            const obs = value.observations;
            // A namespace and its child signal can both be keys. Resolve longest first.
            for (let end = rest.lastIndexOf('.'); end > 0; end = rest.lastIndexOf('.', end - 1)) {
                const key = rest.slice(0, end);
                if (Object.hasOwn(obs, key)) return getPath(obs[key], rest.slice(end + 1));
            }
            return undefined;
        }
        return String(path).split('.').reduce(function (current, key) {
            return current != null && Object.prototype.hasOwnProperty.call(current, key)
                ? current[key]
                : undefined;
        }, value);
    }

    function normalizeSample(sample) {
        if (sample == null) {
            return { available: false, value: null, unit: null };
        }
        if (typeof sample === 'object' && !Array.isArray(sample)) {
            const value = Object.prototype.hasOwnProperty.call(sample, 'value')
                ? sample.value
                : null;
            return {
                available: value !== null && value !== undefined &&
                    (sample.quality === undefined || ['live', 'recorded'].includes(sample.quality)),
                value: value,
                unit: sample.unit == null ? null : String(sample.unit)
            };
        }
        return { available: true, value: sample, unit: null };
    }

    function displayUnit(unit) {
        if (typeof unit !== 'string' || !unit.trim()) return null;
        return Object.hasOwn(UNIT_LABELS, unit) ? UNIT_LABELS[unit] : unit.replaceAll('_', ' ');
    }

    function setSignalDefinitions(definitions) {
        definitionUnits = new Map((definitions || []).filter(function (d) {
            return d && typeof d.id === 'string' && typeof d.unit === 'string' && d.unit;
        }).map(function (d) { return [d.id, d.unit]; }));
    }

    // Rust emits timezone-qualified RFC 3339 dates. Date.parse alone accepts
    // numeric strings and silently normalizes some impossible calendar dates.
    function nativeTime(value) {
        if (typeof value !== 'string') return NaN;
        const match = /^(\d{4})-(\d{2})-(\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,9})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(value);
        if (!match) return NaN;
        const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
        if (!month || month > 12 || !day || day > new Date(Date.UTC(year, month, 0)).getUTCDate()) return NaN;
        return Date.parse(value);
    }

    // Display eligibility only; acquisition, decoding and original values remain native.
    function observationPresentation(observation, snapshot, mode = 'live', now, expectedId) {
        const empty = (state, reason, time) => ({ state: state, value: null, reason: reason, time: time });
        if (!observation) return empty('unavailable', 'No observation for this signal');
        if (mode !== 'live' && mode !== 'recorded') return empty('unavailable', 'Unknown presentation mode');
        const id = observation.signal_id;
        if (typeof id !== 'string' || !id.trim() || (expectedId !== undefined && id !== expectedId)) {
            return empty('unavailable', 'Observation identity does not match this signal');
        }
        const quality = observation.quality;
        if (['unavailable', 'unsupported', 'no_data', 'error', 'stale'].includes(quality)) {
            return empty(quality, observation.reason || quality.replaceAll('_', ' '));
        }
        if (!['live', 'recorded'].includes(quality)) return empty('unavailable', 'Unknown observation quality');
        // Only the explicit replay workflow may select the stored clock.
        const recorded = mode === 'recorded';
        if (!recorded && quality === 'recorded') return empty('unavailable', 'Recorded observation outside replay');
        const connection = snapshot && snapshot.connection;
        if (!recorded && ['disconnected', 'disconnecting'].includes(connection?.state)) {
            return empty('disconnected', 'Vehicle disconnected');
        }
        if (!recorded && !(connection && connection.state === 'connected' &&
                connection.vehicle_connected === true && typeof connection.adapter_id === 'string' &&
                connection.adapter_id.trim() && typeof connection.protocol === 'string' && connection.protocol.trim())) {
            return empty('unavailable', 'Vehicle not connected');
        }
        if (!recorded && connection.adapter_id !== observation.source_id) {
            return empty('unavailable', 'Missing or mismatched adapter source');
        }
        if (id.startsWith('fobd.') && id.includes('/') && id.split('/').at(-1) !== observation.module_id) {
            return empty('unavailable', 'Ford responder does not match this signal');
        }
        const expectedUnit = definitionUnits.get(id);
        if ((expectedUnit && observation.unit !== expectedUnit) ||
            (observation.unit != null && !displayUnit(observation.unit))) {
            return empty('unavailable', 'Missing or incompatible native signal units');
        }
        const time = nativeTime(observation.observed_at);
        const generated = nativeTime(snapshot?.generated_at);
        const reference = recorded ? generated : (now ?? Date.now());
        if (!Number.isFinite(time) || !Number.isFinite(reference) || time > reference ||
            (snapshot?.generated_at !== undefined && (!Number.isFinite(generated) || time > generated))) {
            return empty('unavailable', 'Missing or invalid observation time');
        }
        if (reference - time > 30000) return empty('stale', 'Observation older than 30 seconds at snapshot time', time);
        if (typeof observation.value !== 'number' || !Number.isFinite(observation.value)) {
            return empty('unavailable', 'No valid numeric observation');
        }
        return { state: recorded ? 'recorded' : 'live', value: observation.value,
            unit: observation.unit, time: time, reason: observation.reason ||
                (recorded ? 'Recorded ' : 'Observed ') + new Date(time).toLocaleString() };
    }

    function nativeReading(snapshot, id, mode, now) {
        const map = snapshot?.observations;
        const observation = map && Object.hasOwn(map, id) ? map[id] : null;
        return observationPresentation(observation, snapshot, mode, now, id);
    }

    function getSpeedUnit() { return speedUnit; }

    function setSpeedUnit(unit) {
        if (!SPEED_UNITS.includes(unit)) return false;
        speedUnit = unit;
        let persisted = true;
        try { localStorage.setItem(SPEED_UNIT_KEY, unit); } catch { persisted = false; }
        if (typeof window !== 'undefined') window.dispatchEvent(new Event('darbot-speed-unit-change'));
        return persisted;
    }

    // Presentation only: never modify the source sample, schema, or recording.
    function displaySample(sample) {
        const normalized = normalizeSample(sample);
        if (!SPEED_UNITS.includes(normalized.unit)) return normalized;
        const value = normalized.value;
        const number = typeof value === 'number' || typeof value === 'string' && value.trim()
            ? Number(value) : NaN;
        const converted = normalized.unit === speedUnit ? number
            : speedUnit === 'mile_per_hour' ? number / 1.609344 : number * 1.609344;
        return {
            available: normalized.available && Number.isFinite(converted),
            value: Number.isFinite(converted) ? converted : null,
            unit: speedUnit
        };
    }

    function unitLabel(sample) {
        return displayUnit(displaySample(sample).unit) || UNAVAILABLE;
    }

    function formatValue(value, decimals) {
        if (value === null || value === undefined) return UNAVAILABLE;
        const precision = Math.min(100, Math.max(0, Number(decimals) || 0));
        if (typeof value === 'number') {
            if (!Number.isFinite(value)) return UNAVAILABLE;
            return value.toFixed(precision);
        }
        if (typeof value === 'string') {
            const trimmed = value.trim();
            if (!trimmed) return UNAVAILABLE;
            const numeric = Number(trimmed);
            if (Number.isFinite(numeric)) {
                return numeric.toFixed(precision);
            }
            return trimmed;
        }
        if (typeof value === 'boolean') return value ? 'true' : 'false';
        return UNAVAILABLE;
    }

    function formatSample(sample, decimals, showUnit) {
        const normalized = displaySample(sample);
        if (!normalized.available) return UNAVAILABLE;
        const formatted = formatValue(normalized.value, decimals);
        if (formatted === UNAVAILABLE) return formatted;
        return showUnit && normalized.unit
            ? formatted + ' ' + displayUnit(normalized.unit)
            : formatted;
    }

    function sampleAtPath(snapshot, path) {
        // Older DOM bindings point at a scalar field; retain its observation's
        // unit and quality for display instead of interpreting it as unitless.
        if (typeof path === 'string' && /\.(value|unit)$/.test(path)) {
            const parent = getPath(snapshot, path.slice(0, path.lastIndexOf('.')));
            if (parent && typeof parent === 'object' && Object.prototype.hasOwnProperty.call(parent, 'value')) return parent;
        }
        return getPath(snapshot, path);
    }

    function boundSample(snapshot, path, mode) {
        if (!path?.startsWith('observations.')) return sampleAtPath(snapshot, path);
        const key = path.slice('observations.'.length);
        const id = snapshot?.observations && Object.hasOwn(snapshot.observations, key)
            ? key : key.replace(/\.(value|unit)$/, '');
        return nativeReading(snapshot, id, mode);
    }

    function applyBindings(documentObject, snapshot, mode = 'live') {
        if (!documentObject || !documentObject.querySelectorAll) return;
        documentObject.querySelectorAll('[data-sensor-path]').forEach(function (element) {
            const sample = boundSample(snapshot, element.dataset.sensorPath, mode);
            element.textContent = formatSample(
                sample,
                element.dataset.decimals,
                element.dataset.showUnit === 'true'
            );
            const normalized = normalizeSample(sample);
            element.dataset.available = normalized.available ? 'true' : 'false';
        });
        documentObject.querySelectorAll('[data-unit-path]').forEach(function (element) {
            element.textContent = unitLabel(boundSample(snapshot, element.dataset.unitPath, mode));
        });
    }

    return {
        UNAVAILABLE: UNAVAILABLE,
        getPath: getPath,
        sampleAtPath: sampleAtPath,
        normalizeSample: normalizeSample,
        observationPresentation: observationPresentation,
        nativeReading: nativeReading,
        nativeTime: nativeTime,
        setSignalDefinitions: setSignalDefinitions,
        displaySample: displaySample,
        getSpeedUnit: getSpeedUnit,
        setSpeedUnit: setSpeedUnit,
        displayUnit: displayUnit,
        unitLabel: unitLabel,
        formatSample: formatSample,
        applyBindings: applyBindings
    };
}));
