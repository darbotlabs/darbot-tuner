'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const vm = require('node:vm');

const base = resolve(__dirname, '../darbot_tuner/web_app/static');
const source = readFileSync(resolve(base, 'dash-sources.js'), 'utf8');
const catalog = require(resolve(base, 'dashboard-catalog.js'));
const bindings = require(resolve(base, 'telemetry-bindings.js'));
const now = Date.parse('2026-12-01T12:00:00.000Z');
const stamp = (delta = 0) => new Date(now + delta).toISOString();

function load(window) {
    vm.runInNewContext(source, { window, Date: { now: () => now } });
    return window.DarbotDashSources;
}
const { channels, convert, read } = load({
    DarbotDashboardCatalog: catalog,
    DarbotTelemetryBindings: bindings
});
function snapshot(key = 'RPM', patch = {}) {
    const id = channels[key].nativePath;
    return {
        generated_at: stamp(),
        connection: { state: 'connected', vehicle_connected: true, adapter_id: 'test', protocol: 'fixture' },
        observations: {
            [id]: {
                signal_id: id,
                source_id: 'test',
                module_id: '7E8',
                quality: 'live',
                observed_at: stamp(),
                value: 0,
                unit: 'revolutions_per_minute',
                ...patch
            }
        }
    };
}
function expectMissing(sample, state) {
    assert.equal(sample.value, null);
    assert.equal(sample.state, state);
    assert.ok(sample.reason);
}

test('standalone metadata matches the installed catalog and cannot create telemetry', () => {
    const offline = load({});
    assert.equal(Object.keys(channels).length, 37);
    for (const [key, channel] of Object.entries(channels)) {
        assert.equal(offline.channels[key].nativePath, catalog.sensors[key]?.nativePath ?? null);
        assert.equal(channel.nativePath, catalog.sensors[key]?.nativePath ?? null);
        assert.ok(channel.min < channel.max && channel.units.includes(channel.unit));
    }
    expectMissing(offline.read('RPM', 'rpm', null, 'live'), 'disconnected');
    expectMissing(offline.read('RPM', 'rpm', snapshot(), 'live'), 'unavailable');
});

test('exact IDs, actual zero, and non-destructive out-of-scale values', () => {
    const data = snapshot();
    const before = JSON.stringify(data);
    const zero = read('RPM', 'rpm', data, 'live');
    assert.equal(zero.state, 'live');
    assert.equal(zero.value, 0);
    assert.equal(JSON.stringify(data), before);
    assert.equal(read('RPM', 'rpm', snapshot('RPM', { value: 8500 }), 'live').value, 8500);
    for (const key of ['OIL_PRESSURE', 'BOOST', 'constructor', '__proto__']) {
        expectMissing(read(key, 'psi', data, 'live'), 'unsupported');
    }
    expectMissing(read('OIL_TEMP', '°F', data, 'live'), 'unavailable');
});

test('missing and non-numeric observations never become zero', () => {
    for (const value of [null, false, undefined, NaN, Infinity, '0', '']) {
        expectMissing(read('RPM', 'rpm', snapshot('RPM', { value }), 'live'), 'unavailable');
    }
    for (const quality of ['unsupported', 'stale', 'no_data', 'error', 'unavailable']) {
        const sample = read('RPM', 'rpm', snapshot('RPM', { quality, reason: 'test reason' }), 'live');
        expectMissing(sample, quality);
        assert.equal(sample.reason, 'test reason');
    }
});

test('freshness, identity, adapter and connectivity gates', () => {
    const data = snapshot();
    data.connection.state = 'disconnected';
    expectMissing(read('RPM', 'rpm', data, 'live'), 'disconnected');
    data.connection.state = 'connected';
    data.connection.vehicle_connected = false;
    expectMissing(read('RPM', 'rpm', data, 'live'), 'unavailable');
    expectMissing(read('RPM', 'rpm', snapshot('RPM', { observed_at: stamp(-30001) }), 'live'), 'stale');
    for (const patch of [
        { signal_id: 'obd2.vehicle_speed' },
        { source_id: 'other' },
        { observed_at: stamp(6000) },
        { observed_at: 'bad' },
        { quality: 'recorded' }
    ]) {
        expectMissing(read('RPM', 'rpm', snapshot('RPM', patch), 'live'), 'unavailable');
    }
});

test('recorded mode uses the recording clock without an adapter', () => {
    const data = snapshot('RPM', { observed_at: stamp(-86400000), value: 2000 });
    data.generated_at = stamp(-86400000);
    data.connection = { state: 'disconnected' };
    const replay = read('RPM', 'rpm', data, 'recorded');
    assert.equal(replay.state, 'recorded');
    assert.equal(replay.value, 2000);
    data.generated_at = stamp(-86400000 + 30001);
    expectMissing(read('RPM', 'rpm', data, 'recorded'), 'stale');
});

test('per-gauge conversion checks both source and display units', () => {
    const speed = snapshot('SPEED', { value: 160.9344, unit: 'kilometer_per_hour' });
    assert.ok(Math.abs(read('SPEED', 'mph', speed, 'live').value - 100) < 1e-9);
    assert.equal(read('SPEED', 'km/h', speed, 'live').value, 160.9344);
    expectMissing(read('SPEED', 'psi', speed, 'live'), 'unavailable');
    for (const unit of ['volt', '', null, undefined, 'not_a_unit']) {
        expectMissing(read('RPM', 'rpm', snapshot('RPM', { unit }), 'live'), 'unavailable');
    }
    const temp = snapshot('COOLANT_TEMP', { unit: 'degree_Celsius', value: 100 });
    assert.equal(read('COOLANT_TEMP', '°F', temp, 'live').value, 212);
    assert.equal(convert(212, '°F', '°C'), 100);
    assert.equal(convert(6.894757293168, 'kPa', 'psi'), 1);
    assert.equal(convert(1, 'psi', 'kPa'), 6.894757293168);
    assert.equal(convert(160, 'mph', 'km/h'), 160 * 1.609344);
    assert.equal(convert(1, 'kPa', 'V'), null);
});

test('Ford uses the catalog responder, with no substitute when missing', () => {
    const gear = snapshot('GEAR', { unit: 'gear', value: 4 });
    assert.equal(read('GEAR', 'gear', gear, 'live').value, 4);
    gear.observations[channels.GEAR.nativePath].module_id = '7E9';
    expectMissing(read('GEAR', 'gear', gear, 'live'), 'unavailable');
    delete gear.observations[channels.GEAR.nativePath];
    expectMissing(read('GEAR', 'gear', gear, 'live'), 'unavailable');
});
