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
                available: value !== null && value !== undefined,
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

    function unitLabel(sample) {
        return displayUnit(normalizeSample(sample).unit) || UNAVAILABLE;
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
        const normalized = normalizeSample(sample);
        if (!normalized.available) return UNAVAILABLE;
        const formatted = formatValue(normalized.value, decimals);
        if (formatted === UNAVAILABLE) return formatted;
        return showUnit && normalized.unit
            ? formatted + ' ' + displayUnit(normalized.unit)
            : formatted;
    }

    function applyBindings(documentObject, snapshot) {
        if (!documentObject || !documentObject.querySelectorAll) return;
        documentObject.querySelectorAll('[data-sensor-path]').forEach(function (element) {
            const sample = getPath(snapshot, element.dataset.sensorPath);
            element.textContent = formatSample(
                sample,
                element.dataset.decimals,
                element.dataset.showUnit === 'true'
            );
            const normalized = normalizeSample(sample);
            element.dataset.available = normalized.available ? 'true' : 'false';
        });
        documentObject.querySelectorAll('[data-unit-path]').forEach(function (element) {
            element.textContent = unitLabel(getPath(snapshot, element.dataset.unitPath));
        });
    }

    return {
        UNAVAILABLE: UNAVAILABLE,
        getPath: getPath,
        normalizeSample: normalizeSample,
        displayUnit: displayUnit,
        unitLabel: unitLabel,
        formatSample: formatSample,
        applyBindings: applyBindings
    };
}));
