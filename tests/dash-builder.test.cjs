'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const vm = require('node:vm');

function api(reduced = false) {
    const window = { matchMedia: () => ({ matches: reduced }) };
    for (const name of ['sources', 'layout', 'painter', 'builder']) {
        const file = resolve(__dirname, '../darbot_tuner/web_app/static/dash-' + name + '.js');
        vm.runInNewContext(readFileSync(file, 'utf8'), { window });
    }
    return window;
}

const { DarbotGaugeBuilder: builder, DarbotDashLayout: layout, DarbotDialArt: painter } = api();
const parse = (data) => JSON.parse(JSON.stringify(data));
const style = {
    shape: 'shield',
    morph: 'octagon',
    effect: 'pulse',
    period: 4,
    pointer: 'arrow',
    length: 97,
    width: 115,
    markers: 'dots',
    divisions: 8,
    minor: 4,
    numberSize: 95,
    numbers: true,
    zoneColor: '#e34711',
    textColor: '#EEEEEE',
    tickColor: '#009aff',
    faceColor: '#121820',
    rimColor: '#9BA7C0'
};
test('every supported gauge shape and effect survives a clean layout import', () => {
    const data = layout.template('Pro Dash');
    for (const shape of ['round', 'square', 'squircle', 'octagon', 'shield', 'capsule']) {
        const art = { ...style, shape };
        data.items.find((g) => g.key === 'RPM').art = art;
        const result = layout.validated(JSON.stringify(data));
        assert.deepEqual(parse(result), parse(data));
        assert.notEqual(result.items.find((g) => g.key === 'RPM').art, art);
    }
    const original = layout.template('Carbon twin');
    assert.deepEqual(parse(layout.validated(original)), parse(original));
});
test('appearance validation rejects control data, executable fields and extreme values', () => {
    for (const value of [
        null,
        [],
        2,
        'bad',
        { shape: 'round;display:none' },
        { pointer: '__proto__' },
        { markers: 'x' },
        { length: 1 },
        { width: 201 },
        { numberSize: 126 },
        { segments: -1 },
        { period: 0 },
        { period: 2.5 },
        { numbers: 1 },
        { pro: 'yes' },
        { divisions: Infinity },
        { minor: NaN },
        { effect: 'blink' },
        { textColor: '#abcd' },
        { faceColor: 'url(test)' },
        { rpm: 1250 },
        { observations: {} },
        JSON.parse('{"__proto__":{"shape":"round"}}')
    ])
        assert.throws(() => builder.validateArt(value));
    const data = layout.template('Carbon twin');
    data.items[0].art = { minor: 2000000 };
    assert.throws(() => layout.validated(data));
});
test('frame scheduling respects reduced motion, outlines and instrument type', () => {
    assert.equal(builder.needsFrame({ kind: 'arc' }), false);
    assert.equal(builder.needsFrame({ kind: 'dial', art: { shape: 'octagon', morph: 'octagon' } }), false);
    assert.equal(builder.needsFrame({ kind: 'bar', art: { morph: 'square' } }), false);
    assert.equal(builder.needsFrame({ kind: 'arc', art: { morph: 'shield' } }), true);
    assert.equal(builder.needsFrame({ kind: 'dial', art: { effect: 'none' } }), false);
    assert.equal(builder.needsFrame({ kind: 'bar', art: { effect: 'pulse' } }), true);
    assert.equal(api(true).DarbotGaugeBuilder.needsFrame({ kind: 'dial', art: style }), false);
});
test('reference face follows the channel scale and accepts manual divisions', () => {
    const { items } = layout.template('Pro Dash');
    for (const [key, n] of Object.entries({
        RPM: 8,
        SPEED: 8,
        OIL_PRESSURE: 10,
        BOOST: 9,
        COOLANT_TEMP: 7,
        FUEL_PRESSURE: 10
    })) {
        const g = items.find((o) => o.key === key);
        assert.equal(painter.divisions(g), n);
        assert.equal(painter.divisions({ ...g, art: { ...g.art, divisions: 11 } }), 11);
    }
});
