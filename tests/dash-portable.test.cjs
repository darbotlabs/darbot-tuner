'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { tmpdir } = require('node:os');
const buildStudio = require('../scripts/build-dash-studio.cjs');

test('portable and hosted designer scripts match byte for byte and in dependency order', () => {
    const app = path.resolve(__dirname, '../darbot_tuner/web_app');
    const source = fs.readFileSync(path.join(app, 'index.html'), 'utf8');
    const scripts = [...source.matchAll(/<script src="(static\/dash-[\w-]+\.js)"><\/script>/g)];
    const page = buildStudio();
    const embedded = [...page.matchAll(/<script>\n([\s\S]*?)\n<\/script>/g)];
    assert.ok(scripts.length > 0);
    assert.equal(embedded.length, scripts.length);
    for (const [index, [, file]] of scripts.entries()) {
        const expected = fs.readFileSync(path.join(app, file), 'utf8').replaceAll('</script', '<\\/script');
        assert.equal(embedded[index][1], expected, file);
    }
    assert.match(page, /default-src 'none'/);
    assert.doesNotMatch(page, /<(?:script|link|img)\b[^>]*(?:src|href)=["']https?:/i);
});

test('standalone build never overwrites an existing file', () => {
    const work = fs.mkdtempSync(path.join(tmpdir(), 'darbot-designer-test-'));
    const output = path.join(work, 'Test dashboard.html');
    const run = () =>
        spawnSync(process.execPath, [require.resolve('../scripts/build-dash-studio.cjs'), output], {
            cwd: work
        });
    try {
        const first = run();
        assert.equal(first.status, 0, first.stderr.toString());
        assert.equal(fs.readFileSync(output, 'utf8'), buildStudio());
        fs.writeFileSync(output, 'Original');
        assert.notEqual(run().status, 0);
        assert.equal(fs.readFileSync(output, 'utf8'), 'Original');
    } finally {
        fs.rmSync(work, { recursive: true, force: true });
    }
});
