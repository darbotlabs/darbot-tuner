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
            for (const key of Object.keys(obs)) {
                if (rest.startsWith(key + '.')) {
                    return getPath(obs[key], rest.slice(key.length + 1));
                }
            }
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
        if (!unit) return null;
        return UNIT_LABELS[unit] || String(unit).replaceAll('_', ' ');
    }

    // Display eligibility only; acquisition, decoding and original values remain native.
    function observationPresentation(observation, snapshot, mode, now) {
        const empty = (state, reason, time) => ({ state: state, value: null, reason: reason, time: time });
        if (!observation) return empty('unavailable', 'No observation for this signal');
        const quality = observation.quality;
        if (['unavailable', 'unsupported', 'no_data', 'error', 'stale'].includes(quality)) {
            return empty(quality, observation.reason || quality.replaceAll('_', ' '));
        }
        if (!['live', 'recorded'].includes(quality)) return empty('unavailable', 'Unknown observation quality');
        const recorded = mode === 'recorded' || quality === 'recorded';
        const connection = snapshot && snapshot.connection;
        if (!recorded && !(connection && connection.state === 'connected' &&
                connection.vehicle_connected === true && connection.adapter_id && connection.protocol)) {
            return empty('unavailable', 'Vehicle not connected');
        }
        const time = typeof observation.observed_at === 'string' ? Date.parse(observation.observed_at) : NaN;
        const reference = recorded ? Date.parse(snapshot && snapshot.generated_at) : (now ?? Date.now());
        if (!Number.isFinite(time) || !Number.isFinite(reference) || time > reference + 5000) {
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
        return {
            available: normalized.available && Number.isFinite(number),
            value: !Number.isFinite(number) ? null : normalized.unit === speedUnit ? number
                : speedUnit === 'mile_per_hour' ? number / 1.609344 : number * 1.609344,
            unit: speedUnit
        };
    }

    function unitLabel(sample) {
        return displayUnit(displaySample(sample).unit) || UNAVAILABLE;
    }

    function formatValue(value, decimals) {
        if (value === null || value === undefined) return UNAVAILABLE;
        if (typeof value === 'number') {
            if (!Number.isFinite(value)) return UNAVAILABLE;
            return value.toFixed(Math.max(0, Number(decimals) || 0));
        }
        if (typeof value === 'string') {
            const trimmed = value.trim();
            if (!trimmed) return UNAVAILABLE;
            const numeric = Number(trimmed);
            if (Number.isFinite(numeric)) {
                return numeric.toFixed(Math.max(0, Number(decimals) || 0));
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

    function applyBindings(documentObject, snapshot) {
        if (!documentObject || !documentObject.querySelectorAll) return;
        documentObject.querySelectorAll('[data-sensor-path]').forEach(function (element) {
            const raw = sampleAtPath(snapshot, element.dataset.sensorPath);
            const sample = snapshot && snapshot.observations && raw && raw.signal_id
                ? observationPresentation(raw, snapshot, raw.quality === 'recorded' ? 'recorded' : 'live') : raw;
            element.textContent = formatSample(
                sample,
                element.dataset.decimals,
                element.dataset.showUnit === 'true'
            );
            const normalized = normalizeSample(sample);
            element.dataset.available = normalized.available ? 'true' : 'false';
        });
        documentObject.querySelectorAll('[data-unit-path]').forEach(function (element) {
            element.textContent = unitLabel(sampleAtPath(snapshot, element.dataset.unitPath));
        });
    }

    return {
        UNAVAILABLE: UNAVAILABLE,
        getPath: getPath,
        sampleAtPath: sampleAtPath,
        normalizeSample: normalizeSample,
        observationPresentation: observationPresentation,
        displaySample: displaySample,
        getSpeedUnit: getSpeedUnit,
        setSpeedUnit: setSpeedUnit,
        displayUnit: displayUnit,
        unitLabel: unitLabel,
        formatSample: formatSample,
        applyBindings: applyBindings
    };
}));
