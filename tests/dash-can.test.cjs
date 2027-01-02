const test = require('node:test');
const assert = require('node:assert/strict');
global.window = {};
require('../darbot_tuner/web_app/static/dash-sources.js');
require('../darbot_tuner/web_app/static/dash-can.js');
const { parseDbc, parseCandump, compile, decode } = window.DarbotCanReplay;

const header = 'BO_ 291 Engine: 4 ECU';
const rpm = ' SG_ RPM : 0|16@1+ (0.25,0) [0|20000] "rpm" ECU';
const temp = ' SG_ Temp : 23|16@0- (0.1,-40) [-100|200] "degC" ECU';
const dbc = parseDbc([header, rpm, temp].join('\n'));
const log = parseCandump(
    [
        '(1700000000.000000001) can0 123#2035FF9C',
        '(1700000000.000000002) can0 00000123#00000000',
        '(1700000000.01) can0 123#0000',
        '(1700000001.2) can1 123#00000000',
        '(1700000002.000000001) can0 123#00000190'
    ].join('\n')
);
const map = { key: 'RPM', index: 0, unit: 'rpm' };

test('integer scaling, Motorola signed field, units and per-interface clocks', () => {
    const replay = compile(dbc, log, 'can0', [map, { key: 'COOLANT_TEMP', index: 1, unit: '°C' }]);
    assert.deepEqual(replay.times, [0, 1e-9, 0.009999999, 2]);
    assert.equal(replay.duration, 2);
    assert.equal(replay.sample('RPM', 'rpm', 0).value, 3400);
    assert.equal(replay.sample('COOLANT_TEMP', '°F', 0).value, -58);
    assert.equal(replay.sample('COOLANT_TEMP', '°C', 3).value, 0);
    assert.equal(compile(dbc, log, 'can1', [map]).sample('RPM', 'rpm', 0).value, 0);
});

test('standard and extended IDs remain distinct, no stale samples or implicit zeros', () => {
    const replay = compile(dbc, log, 'can0', [map]);
    assert.equal(replay.sample('RPM', 'rpm', 1).state, 'unavailable');
    assert.equal(replay.sample('RPM', 'rpm', 2).state, 'error');
    assert.equal(replay.sample('RPM', 'rpm', 3).state, 'recorded');
    assert.equal(replay.sample('RPM', 'rpm', 4).value, null);
    assert.equal(replay.sample('RPM', 'mph', 0).value, null);
    assert.equal(replay.sample('SPEED', 'mph', 0).value, null);
    const ext = parseDbc(header.replace('291', '2147483939') + '\n' + rpm);
    assert.equal(compile(ext, log, 'can0', [map]).sample('RPM', 'rpm', 1).value, 0);
});

test('non-aligned sawtooth and signed little-endian fields, exact integer limits', () => {
    function extract(field, bytes) {
        const s = parseDbc(
            header.replace('4 ECU', bytes.length + ' ECU') +
                '\n' +
                rpm.replace('0|16@1+', field).replace('0.25', '1')
        ).signals[0];
        return decode(s, { id: 291, bytes });
    }
    assert.equal(extract('3|12@0+', [0xfa, 0xbc]), 0xabc);
    assert.equal(extract('4|12@1-', [0xf1, 0xff]), -1);
    assert.equal(extract('0|64@1+', Array(8).fill(255)), null);
    assert.equal(extract('0|64@1-', Array(8).fill(255)), -1);
});

test('ambiguous, unsupported and malformed DBC layouts cannot produce samples', () => {
    for (const s of [
        rpm.replace('RPM :', 'RPM M :'),
        rpm.replace('RPM :', 'RPM m0 :'),
        rpm + '\nSIG_VALTYPE_ 291 RPM : 1;',
        rpm + '\nSG_MUL_VAL_ 291 RPM M 0-1;',
        rpm + '\n' + temp.replace('23|16', '7|16'),
        rpm.replace('0|16', '31|16'),
        rpm.replace('0.25', '0'),
        rpm.replace('0.25', '1e999')
    ]) {
        assert.throws(() => parseDbc(header + '\n' + s));
    }
    assert.throws(() => parseDbc([header, rpm, header, temp].join('\n')), /Duplicate/);
    assert.throws(() => parseDbc(' '.repeat(4 * 1024 * 1024 + 1)), /oversized/);
});

test('requires a compatible source unit and an observed frame of the correct length', () => {
    for (const maps of [[], [map, map], [{ ...map, unit: 'mph', key: 'SPEED' }], [{ ...map, index: 5 }]])
        assert.throws(() => compile(dbc, log, 'can0', maps));
    assert.throws(() => compile(dbc, parseCandump('(1) can0 123#00'), 'can0', [map]), /length/);
    const pressure = parseDbc(header + '\n' + rpm.replace('rpm', 'bar'));
    assert.equal(
        compile(pressure, log, 'can0', [{ index: 0, key: 'INTAKE_PRESSURE', unit: 'bar' }]).sample(
            'INTAKE_PRESSURE',
            'kPa',
            0
        ).value,
        340000
    );
});

test('remote, error, FD and malformed frames excluded, time reversal rejected', () => {
    const parsed = parseCandump(
        [
            '(1) vcan0 123#R',
            '(2) vcan0 123##000',
            '(3) vcan0 20000001#00',
            '(4) vcan0 123#A',
            '(5) vcan0 123#AB'
        ].join('\n')
    );
    assert.equal(parsed.skipped, 4);
    assert.equal(parsed.buses.get('vcan0').frames[0].t, 0);
    assert.throws(() => parseCandump('(2) can0 123#00\n(1) can0 123#00'), /backwards/);
});
