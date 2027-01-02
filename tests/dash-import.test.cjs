'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const vm = require('node:vm');
const window = {};
for (const file of ['dash-sources', 'dash-import']) {
    const source = readFileSync(resolve(__dirname, '../darbot_tuner/web_app/static/' + file + '.js'), 'utf8');
    vm.runInNewContext(source, { window });
}
const { parse, suggest, compile, providers } = window.DarbotLogImport;
function recording(text, options) {
    const data = parse(text, options);
    return compile(data, suggest(data));
}
test('elapsed timestamps, literal zero, gaps, explicit pressure and temperature conversion', () => {
    const log = recording(
        'Time (ms),Engine RPM,Coolant (°F),Speed (mph),MAP (bar)\r\n200,0,212,60,1\r\n1200,,32,0,\r\n1800,1200,80,45,1.3'
    );
    assert.deepEqual([...log.times], [0, 1, 1.6]);
    assert.equal(log.duration, 1.6);
    assert.equal(log.sample('RPM', 'rpm', 0).value, 0);
    assert.equal(log.sample('RPM', 'rpm', 1).value, null);
    assert.equal(log.sample('COOLANT_TEMP', '°C', 0).value, 100);
    assert.ok(Math.abs(log.sample('SPEED', 'km/h', 0).value - 96.56064) < 1e-7);
    assert.equal(log.sample('INTAKE_PRESSURE', 'kPa', 0).value, 100);
    assert.equal(log.sample('BOOST', 'psi', 0).state, 'unavailable');
    assert.equal(log.sample('RPM', 'V', 2).state, 'error');
    assert.equal(log.sample('RPM', 'rpm', 10).state, 'unavailable');
});
test('tab-separated log with metadata, quoted fields, units row and placeholder signals', () => {
    const log = recording(
        '\ufeffProject\tExample\nTime\tRPM\tCLT\tTPS\tBatt V\t"Notes"\nsec\tRPM\t°C\t%\tV\t\n0\t1800\t90\t45\t14\t"test ""quoted""\nnotes"\n0.5\t3100\t91\t75\t13\tok'
    );
    assert.equal(log.duration, 0.5);
    assert.equal(log.sample('COOLANT_TEMP', '°F', 0).value, 194);
    assert.equal(log.sample('THROTTLE_POS', '%', 1).value, 75);
    assert.equal(log.sample('BATTERY', 'V', 0).value, 14);
    assert.equal(log.sample('CONTROL_MODULE_VOLTAGE', 'V', 0).value, null);
});
test('explicit semicolon delimiter and decimal comma', () => {
    const log = recording('Info;none\nTime (s);MAP (kPa);RPM\n0,2;87,5;1200\n1,2;90,1;1800', {
        header: 2,
        sep: ';',
        comma: true
    });
    assert.equal(log.duration, 1);
    assert.equal(log.sample('INTAKE_PRESSURE', 'kPa', 0).value, 87.5);
});
test('nanosecond clock preserves deltas and fields like yaw and brake require correct units', () => {
    const log = recording(
        'logMonoTime (ns),vEgo (m/s),yawRate (rad/s),brakePressed (bool)\n1735800000000000000,1,0,true\n1735800000001000000,0,3.141592653589793,false'
    );
    assert.equal(log.duration, 0.001);
    assert.equal(log.sample('SPEED', 'km/h', 0).value, 3.6);
    assert.equal(log.sample('BRAKE_PRESSED', 'bool', 0).value, 1);
    assert.equal(log.sample('BRAKE_PRESSED', 'bool', 1).value, 0);
    assert.equal(log.sample('YAW_RATE', '°/s', 1).value, 180);
});
test('ISO 8601 and elapsed clocks reject invalid dates, repeated or descending ticks', () => {
    assert.equal(
        recording('Timestamp,RPM\n2026-10-09T07:30:00Z,450\n2026-10-09T07:30:00.500Z,700').duration,
        0.5
    );
    assert.equal(recording('Time,RPM\n00:10:03,900\n00:10:05.25,900').duration, 2.25);
    for (const t of ['0', '-1', 'NaN', 'Infinity', '0xAA', '=1+2', '1e400', '']) {
        assert.throws(() => recording('Time [s],RPM\n0,123\n' + t + ',124'));
    }
    assert.throws(() => recording('Timestamp,RPM\n2026-10-09T07:30:00Z,450\n2027-02-30T07:30:00.500Z,700'));
});
test('missing units and duplicate headers require a mapping. Profiles cannot invent samples', () => {
    const data = parse('Time,RPM,RPM,Speed\n0,=2+2,0,30\n1,150,200,45');
    const auto = suggest(data);
    assert.equal(
        auto.some((item) => item.key === 'RPM'),
        false
    );
    assert.throws(() => compile(data, auto));
    const time = { key: 'TIME', index: 0, unit: 's' },
        rpm = { key: 'RPM', index: 1, unit: 'rpm' };
    assert.equal(compile(data, [time, rpm]).sample('RPM', 'rpm', 0).value, null);
    assert.equal(compile(data, [time, rpm]).sample('RPM', 'rpm', 1).value, 150);
    for (const bad of [
        { ...rpm, index: 0 },
        { ...rpm, key: '__proto__' },
        { ...rpm, index: 1.3 },
        { ...rpm, unit: 'V' }
    ]) {
        assert.throws(() => compile(data, [time, bad]));
    }
    assert.throws(() => compile(data, [time, rpm, { ...rpm, index: 2 }]));
    assert.throws(() => recording('Time (s),Speed (mph)\ns,km/h\n0,1\n1,3'));
    for (const provider of providers)
        assert.equal(compile(data, [time, rpm], { provider }).provider, provider);
});
test('structural corruption and binary inputs fail before replay', () => {
    for (const bad of [
        '',
        '\0abc',
        'Time (s),RPM\n1',
        'Time (s),RPM\n0,"20',
        'Time (s),RPM\n1,"23"3',
        'Time (s),RPM\n0,1,2',
        'Time (s),RPM\n0,' + '1'.repeat(8193)
    ]) {
        assert.throws(() => recording(bad));
    }
});

const header =
    'recording_id,snapshot_generated_at,signal_id,source_id,module_id,observed_at,value,unit,quality,reason,raw_hex,state_json,provenance_json';
const stamp = (n) => new Date(Date.UTC(2026, 11, 1) + n * 1000).toISOString();
const row = (n, module, value, quality = 'recorded', at = n, id = 'test', source = 'A') =>
    [
        id,
        stamp(n),
        'obd2.engine_speed',
        source,
        module,
        stamp(at),
        value,
        'revolutions_per_minute',
        quality,
        '',
        '',
        '',
        ''
    ].join(',');
test('native CSV keeps responder identity, zero, explicit quality, stale and missing readings', () => {
    const table = parse(
        [
            header,
            row(0, '7E8', 0),
            row(0, '7E9', 388),
            row(1, '7E9', 389),
            row(2, '7E8', 567, 'unsupported'),
            row(3, '7E8', 56, 'error'),
            row(4, '7E8', 888, 'stale'),
            row(32, '7E8', 1234, 'recorded', 0),
            row(33, '7E8', 1200, 'recorded', 51)
        ].join('\n')
    );
    assert.equal(table.native, true);
    const auto = suggest(table);
    assert.equal(auto.length, 1);
    const a = compile(table, [...auto, { key: 'RPM', index: 1, unit: 'rpm' }]);
    const b = compile(table, [...auto, { key: 'RPM', index: 2, unit: 'rpm' }]);
    assert.equal(a.sample('RPM', 'rpm', 0).value, 0);
    assert.equal(a.sample('RPM', 'rpm', 0).moduleId, '7E8');
    assert.equal(b.sample('RPM', 'rpm', 0).value, 388);
    assert.equal(a.sample('RPM', 'rpm', 1).value, null);
    assert.equal(b.sample('RPM', 'rpm', 1).value, 389);
    assert.deepEqual(
        a.times.map((_, i) => a.sample('RPM', 'rpm', i).state).join(','),
        'recorded,unavailable,unavailable,error,stale,stale,error'
    );
    assert.throws(() => compile(table, [...auto, { key: 'SPEED', index: 1, unit: 'mph' }]));
});
test('native mixed sessions, identity swaps and duplicated rows fail closed', () => {
    assert.throws(() => recording([header, row(0, '7E8', 0), row(0, '7E8', 1)].join('\n')));
    assert.throws(() =>
        recording([header, row(0, '7E8', 0), row(1, '7E8', 2, 'recorded', 1, 'other')].join('\n'))
    );
    const wrong = row(0, '7E9', 3)
        .replace('obd2.engine_speed', 'fobd.transmission.current_gear/7E8')
        .replace('revolutions_per_minute', 'gear');
    assert.throws(() => recording([header, wrong].join('\n')));
    assert.throws(() =>
        recording([header, row(0, '7E8', 0), row(1, '7E8', 3, 'recorded', 1, 'test', 'B')].join('\n'))
    );
});
