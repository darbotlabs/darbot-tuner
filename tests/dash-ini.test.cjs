'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const vm = require('node:vm');
const window = {};
const context = vm.createContext({ window }, { codeGeneration: { strings: false, wasm: false } });
for (const file of ['dash-sources', 'dash-layout', 'dash-ini']) {
    vm.runInContext(
        readFileSync(resolve(__dirname, '../darbot_tuner/web_app/static', file + '.js'), 'utf8'),
        context
    );
}
const { parse } = window.DarbotGaugeIni;
const group = '[GaugeConfigurations]\n';
const tach = 'tachometer = rpm, "Engine Speed", "RPM", 0, 8000, 0, 500, 6200, 7100, 0, 0';
test('literal INI import keeps labels, units and bounds without inheriting threshold guesses', () => {
    const { gauges, skipped } = parse(
        '\ufeff[GaugeConfigurations] ; layout\r\n' +
            tach +
            '\r\n' +
            'cool = clt, "Coolant, engine", "deg C", -40, 125.5 ; note\r\n' +
            'mapDial = map, "Intake; absolute", "KPA", 0, 300\r\n' +
            'battGauge = batteryVoltage, "Volts", "V", 8, 18'
    );
    assert.equal(skipped, 0);
    assert.equal(gauges.length, 4);
    assert.equal(gauges[0].key, 'RPM');
    assert.equal(gauges[0].warn, 8000);
    assert.equal(gauges[1].unit, '°C');
    assert.equal(gauges[1].label, 'Coolant, engine');
    assert.equal(gauges[1].min, -40);
    assert.equal(gauges[1].max, 125.5);
    assert.equal(gauges[2].key, 'INTAKE_PRESSURE');
    assert.equal(gauges[3].key, 'BATTERY');
});
test('reject formulas, unsupported channel and unit pairs, directives, conditionals and command sections', () => {
    const content = [
        group.trim(),
        '#include "http://invalid.example/file"',
        '#if target',
        tach,
        '#else',
        'other = rpm,"Conditional","RPM", 0, 8000',
        '#endif',
        'a = rpm,"Unknown","psi",0,5000',
        'b = rpm,"Calculated","RPM",0,{rpmLimit}',
        'c = boost,"Boost","psi",0,20,window.test=1',
        'd = custom,"Unknown","V",0,5',
        'e = rpm,"<img onerror=test>","RPM",0,6000',
        'f = __proto__,"name","V",0,14',
        'g = rpm,"bad","RPM",0,Infinity',
        'h = rpm,"backward","RPM",1000,1000',
        'i = rpm,"oversize","RPM",0,1000001',
        'j = rpm,"missing suffix","RPM",0,8000,...',
        '[ControllerCommands]',
        tach,
        '[GaugeConfigurationsExtra]',
        tach
    ];
    const result = parse(content.join('\n'));
    assert.equal(result.gauges.length, 0);
    assert.equal(result.skipped, 12);
    assert.equal(window.test, undefined);
    assert.equal(parse(tach).gauges.length, 0);
});
test('definitions are unique and bounded, oversized or binary files fail closed', () => {
    assert.equal(parse(group + tach + '\n' + tach.toUpperCase()).skipped, 2);
    assert.throws(() => parse('a'.repeat(1048577)));
    assert.throws(() => parse('\n'.repeat(16384)));
    assert.throws(() => parse('ini\0data'));
    const many = Array.from({ length: 60 }, (_, i) => tach.replace('tachometer', 't' + i));
    const { gauges, skipped } = parse(group + many.join('\n'));
    assert.equal(gauges.length, 48);
    assert.equal(skipped, 12);
    assert.equal(new Set(gauges.map((g) => g.id)).size, 48);
    for (const a of gauges)
        for (const b of gauges) {
            if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= (a.w + b.w) / 2);
        }
});
