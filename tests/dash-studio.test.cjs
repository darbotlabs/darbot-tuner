'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const { resolve } = require('node:path');
function runtime() {
    const window = {},
        db = new Map();
    const localStorage = { getItem: (key) => db.get(key), setItem: (key, value) => db.set(key, value) };
    const ctx = vm.createContext({ window, localStorage });
    for (const name of ['sources', 'layout', 'builder', 'studio', 'tables']) {
        const path = resolve(__dirname, '../darbot_tuner/web_app/static/dash-' + name + '.js');
        vm.runInContext(readFileSync(path, 'utf8'), ctx);
    }
    return { ...window, db };
}
const {
    DarbotStudio: { carStateLog },
    DarbotTables: tables
} = runtime();
const event = (logMonoTime, values = {}) => ({
    valid: true,
    logMonoTime,
    carState: { canValid: true, vEgo: 10, ...values }
});
test('carState preserves nanosecond offsets, units, false and real zero without filling gaps', () => {
    const records = [
        event('90071992547409920', { yawRate: Math.PI / 2, brakePressed: false }),
        event('90071992547409921', { vEgo: 0 }),
        event('90071993547409920', { canValid: false, aEgo: -5 }),
        { ...event('90071994547409920'), valid: false }
    ];
    const log = carStateLog(records.map((r) => JSON.stringify(r)).join('\n'), 'test.jsonl');
    assert.equal(log.times[1], 1e-9);
    assert.equal(log.duration, 2);
    assert.equal(log.sample('SPEED', 'km/h', 0).value, 36);
    assert.equal(log.sample('YAW_RATE', '°/s', 0).value, 90);
    assert.equal(log.sample('BRAKE_PRESSED', 'bool', 0).value, 0);
    assert.equal(log.sample('SPEED', 'mph', 1).value, 0);
    assert.equal(log.sample('SPEED', 'mph', 1).state, 'recorded');
    assert.equal(log.sample('YAW_RATE', '°/s', 1).value, null);
    assert.equal(log.sample('SPEED', 'rpm', 0).value, null);
    assert.ok(!log.channels.includes('ACCELERATION'));
    for (const i of [2, 3, 4]) assert.equal(log.sample('SPEED', 'mph', i).state, 'unavailable');
});
test('carState requires trusted timestamps, explicit validity and at least one usable sample', () => {
    for (const rows of [
        [event(0), event(0)],
        [event(5), event(1)],
        [event(0), event(604801e9)],
        [event(1e17)],
        [event([100])],
        [event('18446744073709551616')],
        [event('0', { canValid: undefined })],
        [event(0, { canValid: 1 })],
        [event(0, { vEgo: '10' })],
        [event(0, { canValid: false }), event(1, { vEgo: null })]
    ]) {
        assert.throws(() => carStateLog(JSON.stringify(rows), 'bad.json'));
    }
    assert.equal(carStateLog(JSON.stringify([{}, event(0)]), 'ok.json').channels.length, 1);
});
test('named cluster revisions survive later edits and cannot silently evict history', () => {
    const {
        DarbotStudio: { archive },
        DarbotDashLayout: { template },
        db
    } = runtime();
    const a = template('Pro Dash');
    assert.equal(a.items.length, 10);
    archive(a);
    archive(a);
    const revisions = () => JSON.parse(db.get('darbot.clusters.v1'));
    assert.equal(revisions().length, 1);
    a.items[0].label = 'Second version';
    assert.notEqual(revisions()[0].model.items[0].label, a.items[0].label);
    for (let i = 1; i < 24; i++) archive({ ...a, name: 'Revision ' + i });
    const before = revisions();
    assert.throws(() => archive({ ...a, name: 'Revision 25' }), /full/);
    assert.deepEqual(revisions(), before);
    assert.equal(before.length, 24);
    assert.equal(before[23].model.name, 'Pro Dash');
});
test('malformed local archives are preserved on a failed save', () => {
    const {
        DarbotStudio: { archive },
        DarbotDashLayout: { template },
        db
    } = runtime();
    db.set('darbot.clusters.v1', '[{"time":-1}]');
    assert.throws(() => archive(template('Dynamics')));
    assert.equal(db.get('darbot.clusters.v1'), '[{"time":-1}]');
});
const matrix = 'Brightness;0;10;20\n2;4;5;6\n1;7;8;9\n';
test('matrix review retains original values, reports actual deltas and checks both axes', () => {
    const a = tables.parse(matrix);
    const b = tables.parse(matrix.replace('5;6', '5;0').replaceAll(';', '\t'));
    const result = tables.compare(a, b);
    assert.equal(result.base[0][2], 6);
    assert.equal(result.values[0][2], 0);
    assert.equal(tables.diff(result)[0].delta, -6);
    assert.deepEqual(tables.parse(JSON.stringify(result)), result);
    assert.deepEqual(tables.parse(tables.csv(result)), b);
    assert.equal(tables.diff(a).length, 0);
    for (const m of [
        matrix.replace('10', '11'),
        matrix.replace('2;4', '3;4'),
        matrix.replace('Brightness', 'Other')
    ])
        assert.throws(() => tables.compare(a, tables.parse(m)), /differ/);
});
test('matrix parsing rejects empty cells, ragged rows, expressions and non-monotonic axes', () => {
    for (const m of [
        matrix.replace('8;9', '8;'),
        matrix.replace('8;9', '8'),
        matrix.replace('8;9', '8;9;').replaceAll(';', '\t'),
        matrix.replace('5;6', '5;=1+1'),
        matrix.replace('Brightness', '@SUM'),
        matrix.replace('10', '21'),
        matrix.replace('10', '20'),
        matrix.replace('8;9', '8;1e200')
    ])
        assert.throws(() => tables.parse(m));
});
