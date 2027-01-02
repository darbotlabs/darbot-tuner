'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const { resolve } = require('node:path');
const window = {};
const context = vm.createContext({ window });
for (const file of ['dash-sources', 'dash-layout', 'dash-builder']) {
    const path = resolve(__dirname, '../darbot_tuner/web_app/static', file + '.js');
    vm.runInContext(readFileSync(path, 'utf8'), context);
}
const { template, validated, make, fit, types, W, H } = window.DarbotDashLayout;
test('all template layouts survive JSON round trips', () => {
    for (const name of [
        'Pro Dash',
        'OBD essentials',
        'Dynamics',
        'Wheel & transmission',
        'Carbon twin',
        'Track digital',
        'Raptor trail',
        'Blank canvas'
    ]) {
        const layout = template(name);
        assert.deepEqual(validated(JSON.stringify(layout)), layout);
    }
});
test('edge positions stay valid after fractional height rounding', () => {
    for (const kind of Object.keys(types)) {
        for (let width = 79; width <= 801; width++) {
            for (const point of [-2, 2000]) {
                const g = make('a', 'RPM', point, point, width, kind);
                assert.ok(g.x >= g.w / 2 && g.x <= W - g.w / 2);
                assert.ok(g.y >= g.h / 2 - 1e-9 && g.y <= H - g.h / 2 + 1e-9);
                assert.equal(JSON.stringify(fit({ ...g })), JSON.stringify(g));
            }
        }
    }
});
test('reject malformed, duplicate, out-of-bounds or unknown settings', () => {
    const original = template('Carbon twin');
    for (const change of [
        { key: '__proto__' },
        { key: 'CUSTOM' },
        { id: 'invalid id' },
        { kind: 'html' },
        { max: -1 },
        { min: Infinity },
        { w: 481 },
        { x: W },
        { start: 170 },
        { unit: 'psi' },
        { label: '' },
        { locked: 1 },
        { color: 'url(example)' },
        { face: '<img>' }
    ]) {
        const modified = { ...original.items[0], ...change };
        assert.throws(() => validated({ ...original, items: [modified] }));
    }
    assert.throws(() => validated({ ...original, items: original.items.concat(original.items) }));
    assert.throws(() => validated({ ...original, schema: 'unknown' }));
    assert.throws(() => validated({ ...original, width: W + 1 }));
});
test('never persist snapshots, values or user-provided paths', () => {
    const data = template('Carbon twin');
    data.snapshot = 'outside layout';
    Object.assign(data.items[0], { value: 37, source_id: 'example', nativePath: 'other' });
    const cleaned = validated(data);
    assert.deepEqual(cleaned, template('Carbon twin'));
});
