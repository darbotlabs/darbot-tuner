'use strict';
// Deterministic presentation tests. All frames and fetch responses are local fixtures.
const test = require('node:test');
const assert = require('node:assert/strict');
const bindings = require('../darbot_tuner/web_app/static/telemetry-bindings.js');
const views = require('../darbot_tuner/web_app/static/live-views.js');
const api = require('../darbot_tuner/web_app/static/native-api.js');
const rpm = 'obd2.engine_speed';
const stamp = '2024-02-29T12:34:56.000Z';
const now = Date.parse(stamp);
const definition = {
    id: rpm, unit: 'revolutions_per_minute', mode: 1, pid: 12, legacy_command: 'RPM',
    request: { kind: 'obd_pid', mode: 1, pid: 12 }
};
views.setSignalDefinitions([definition]);

function frame(patch = {}, id = rpm) {
    return {
        schema_version: '2.0',
        generated_at: stamp,
        connection: { state: 'connected', adapter_id: 'fixture', protocol: 'test', vehicle_connected: true },
        observations: { [id]: {
            signal_id: id, quality: 'live', value: 0, observed_at: stamp,
            source_id: 'fixture', module_id: '7E8', unit: definition.unit, ...patch
        } }
    };
}

test('metadata identity must agree with map key, definition and live source', () => {
    const zero = frame();
    const copy = structuredClone(zero);
    assert.equal(bindings.nativeReading(zero, rpm, 'live', now).value, 0);
    assert.deepEqual(zero, copy);
    for (const patch of [
        {signal_id: 'obd2.vehicle_speed'}, {signal_id: null}, {source_id: 'other'}, {source_id: null},
        {unit: 'volt'}, {unit: null}, {unit: {}}, {value: '0'}, {value: true}, {value: Infinity}
    ]) {
        const read = views.resolve(frame(patch), rpm, now, {native:true, mode:'live'});
        assert.equal(read.state, 'unavailable');
        assert.equal(read.value, null);
    }
    const gear = 'fobd.transmission.current_gear/7E8';
    assert.equal(bindings.nativeReading(frame({unit:'gear'}, gear), gear, 'live', now).value, 0);
    assert.equal(bindings.nativeReading(frame({unit:'gear', module_id:'7E9'}, gear), gear, 'live', now).value, null);
});

test('presentation mode owns the playback clock, not an observation quality flag', () => {
    const archive = frame({quality:'recorded', value:1720});
    assert.equal(bindings.nativeReading(archive, rpm, 'live', now).value, null);
    archive.connection = {state:'disconnected'};
    assert.equal(bindings.nativeReading(archive, rpm, 'recorded', now + 86400000).value, 1720);
    archive.observations[rpm].quality = 'live';
    assert.equal(bindings.nativeReading(archive, rpm, 'recorded', now + 86400000).state, 'recorded');
    assert.equal(bindings.nativeReading(archive, rpm, 'live', now).state, 'disconnected');
    archive.generated_at = new Date(now + 30001).toISOString();
    assert.equal(bindings.nativeReading(archive, rpm, 'recorded', now).state, 'stale');
    for (const quality of ['unsupported','unavailable','no_data','error','stale']) {
        const value = bindings.nativeReading(frame({quality, value:101}), rpm, 'live', now);
        assert.equal(value.state, quality);
        assert.equal(value.value, null);
    }
});

test('reject ambiguous clocks, impossible dates, expired values and future samples', () => {
    for (const bad of [null, 0, '1', '', '2023-02-29T00:00:00Z', '2024-02-29T12:00:00',
        '2024-02-29T24:01:01Z', '2024-02-29T12:34:56.001Z']) {
        assert.equal(bindings.nativeReading(frame({observed_at:bad}), rpm, 'live', now).value, null);
    }
    assert.equal(bindings.nativeTime('2024-02-29T13:34:56.000000000+01:00'), now);
    assert.equal(bindings.nativeReading(frame(), rpm, 'live', now + 30000).state, 'live');
    assert.equal(bindings.nativeReading(frame(), rpm, 'live', now + 30001).state, 'stale');
    const impossible = frame();
    impossible.generated_at = new Date(now - 1).toISOString();
    assert.equal(bindings.nativeReading(impossible, rpm, 'live', now).value, null);
});

test('native value and unit bindings stay synchronized and never opt into replay automatically', () => {
    const data = frame({quality:'recorded', value:1200});
    data.observations.obd2 = {value:111};
    const path = 'observations.' + rpm;
    assert.equal(bindings.getPath(data, path + '.value'), 1200);
    const value = {dataset:{sensorPath:path+'.value',decimals:'0'}}, unit = {dataset:{unitPath:path+'.unit'}};
    const doc = {querySelectorAll: selector => [selector === '[data-sensor-path]' ? value : unit]};
    bindings.applyBindings(doc, data, 'live');
    assert.equal(value.textContent, '—');
    assert.equal(value.dataset.available, 'false');
    assert.equal(unit.textContent, '—');
    bindings.applyBindings(doc, data, 'recorded');
    assert.equal(value.textContent, '1200');
    assert.equal(unit.textContent, 'rpm');
    assert.equal(value.dataset.available, 'true');
    data.observations[rpm].signal_id = 'obd2.vehicle_speed';
    bindings.applyBindings(doc, data, 'recorded');
    assert.equal(value.textContent, '—');
    assert.equal(unit.textContent, '—');
});

test('malformed snapshots and invalid recording IDs fail before use', () => {
    for (const bad of [{schema_version:'1.0'}, {observations:[]}, {observations:null},
        {generated_at:'bad'}, {supported_signal_ids:{}}]) {
        assert.throws(()=>api.validateSnapshot({...frame(), ...bad}), /snapshot/);
    }
    for (const id of ['', null, 'a.b', 'a/b', 'a b', 'a'.repeat(129)]) {
        assert.throws(()=>api.recording(id), /recording ID/);
        assert.throws(()=>api.exportCsv(id), /recording ID/);
    }
});

test('generic compatibility commands resolve only one catalog Mode 01 read', () => {
    assert.equal(api.readDefinition([definition], 'RPM').id, rpm);
    assert.equal(api.readDefinition([definition], 'UNKNOWN'), null);
    assert.equal(api.readDefinition([definition, definition], 'RPM'), null);
    assert.equal(api.readDefinition([{...definition, legacy_command:'CLEAR_DTC'}], 'CLEAR_DTC'), null);
    for (const patch of [{mode:4}, {pid:99}, {request:null}, {request:{kind:'ford_did'}}, {id:'other'}]) {
        assert.equal(api.readDefinition([{...definition, ...patch}], 'RPM'), null);
    }
});

test('typed query rejects a wrong response ID, duplicates do not poison the definition cache', async t => {
    const calls = [];
    let next = [{...definition}, {...definition}];
    t.mock.method(globalThis, 'fetch', async (path, opts)=>{
        calls.push({path, method:opts.method, body:opts.body});
        return new Response(JSON.stringify(next), {headers:{'Content-Type':'application/json'}});
    });
    await assert.rejects(api.signals(true), /duplicate/);
    next = [definition];
    assert.deepEqual(await api.signals(), next);
    next = frame().observations[rpm];
    assert.deepEqual(await api.querySignal(rpm), next);
    next = {signal_id:'obd2.vehicle_speed'};
    await assert.rejects(api.querySignal(rpm), /does not match/);
    assert.equal(calls.length, 4);
    assert.deepEqual(calls[2], {path:'/api/v1/signals/query', method:'POST', body:JSON.stringify({signal_id:rpm})});
});
