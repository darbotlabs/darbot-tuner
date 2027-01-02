'use strict';
// Exercise the same editor assets as the embedded application, without any vehicle service.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const buildStudio = require('../scripts/build-dash-studio.cjs');
const { chromium } = require('playwright');
async function run() {
    const browser = await chromium.launch({
        executablePath: process.env.CHROMIUM || chromium.executablePath()
    });
    const errors = [];
    try {
        const page = await browser.newPage({ viewport: { width: 1536, height: 784 }, acceptDownloads: true });
        page.setDefaultTimeout(4500);
        page.on('pageerror', (e) => errors.push(e.message));
        page.on('console', (m) => {
            if (m.type() === 'error') errors.push(m.text());
        });
        const html = buildStudio();
        const url = 'https://test.invalid/studio';
        await page.route('**/*', (r) => {
            if (r.request().url() === url) return r.fulfill({ body: html, contentType: 'text/html' });
            errors.push(r.request().url());
            return r.abort();
        });
        await page.goto(url);
        const q = (s) => page.locator(s).first(),
            click = (s) => q(s).click(),
            act = (a) => click('[data-action="' + a + '"]'),
            t = (a) => click('[data-t="' + a + '"]');
        const close = () => click('.dt-modal[open] [data-x]'),
            count = (s) => page.locator(s).count();
        async function download(action) {
            const result = page.waitForEvent('download');
            await action();
            return JSON.parse(fs.readFileSync(await (await result).path(), 'utf8'));
        }
        assert.equal(await count('.gauge'), 10);
        await act('clusters');
        assert.equal(await count('[data-gallery] article'), 8);
        await q('[aria-label="Cluster name"]').fill('Test cluster');
        await click('[data-store]');
        assert.equal(await count('[data-versions] article'), 1);
        const backup = await download(() => click('[data-backup]'));
        assert.equal(backup.rows[0].model.name, 'Test cluster');
        const restore = async (obj) =>
            q('[data-pick]').setInputFiles({
                name: 'backup.json',
                mimeType: 'application/json',
                buffer: Buffer.from(JSON.stringify(obj))
            });
        await restore({ ...backup, rows: [...backup.rows, { time: 2, model: {} }] });
        await page.getByText(/Restore skipped/).waitFor();
        assert.equal(await count('[data-versions] article'), 1);
        await restore(backup);
        await page.getByText(/0 revisions added/).waitFor();
        await click('[data-versions] .dt-thumb');
        await page.reload();
        assert.equal(await q('#name').inputValue(), 'Test cluster');
        const png = async (action, w, h) => {
            const result = page.waitForEvent('download');
            await act(action);
            const pixels = fs.readFileSync(await (await result).path());
            assert.equal(pixels.readUInt32BE(16), w);
            assert.equal(pixels.readUInt32BE(20), h);
            assert.ok(pixels.length > 15000);
        };
        await png('facePng', 1024, 1024);
        await act('preview');
        await png('exportImage', 1280, 480);
        await page.keyboard.press('Escape');
        await act('clusters');
        await q('[data-ini-file]').setInputFiles({
            name: 'test.ini',
            mimeType: 'text/plain',
            buffer: Buffer.from(
                '[GaugeConfigurations]\ntach = rpm, "Engine speed", "rpm", 0, 8000\nbad = rpm, "X", "rpm", 0, expr(7000)'
            )
        });
        await page.getByText(/1 gauge · 1 skipped/).waitFor();
        await page.getByText('Open as cluster', { exact: true }).click();
        assert.equal(await count('.gauge'), 1);
        await act('undo');
        assert.equal(await count('.gauge'), 10);
        await act('flipcards');
        assert.equal(await count('.dt-flip'), 10);
        await click('.dt-face');
        assert.equal(await q('.dt-face').getAttribute('aria-pressed'), 'true');
        assert.match(await q('.dt-flip output').innerText(), /simulated/i);
        await click('.dt-flip div button');
        await act('builder');
        await click('[data-gb=theme-3]');
        await click('[data-gb=layers]');
        await click('[data-gb=apply]');
        console.log('PASS cluster library, atomic restores, flipcard, builder');
        await act('sources');
        await page.getByText('Import a datalog', { exact: true }).click();
        await q('[data-li=file]').setInputFiles({
            name: 'log.csv',
            mimeType: 'text/csv',
            buffer: Buffer.from('Time (s),Engine RPM,Speed (mph)\n0,0,40\n1,2222,42\n2,,\n')
        });
        await click('[data-li=apply]');
        const seek = (i) =>
            q('#seek').evaluate((el, x) => {
                el.value = x;
                el.dispatchEvent(new Event('input', { bubbles: true }));
            }, i);
        const rpm = () => q('.gauge[data-id=rpm]').getAttribute('aria-label');
        assert.match(await rpm(), /0 rpm.*recorded/i);
        await seek(1);
        assert.match(await rpm(), /2222 rpm.*recorded/i);
        await seek(2);
        assert.match(await rpm(), /—/);
        await act('matchLog');
        assert.equal(await count('.gauge'), 2);
        for (const width of [980, 390, 320]) {
            await page.setViewportSize({ width, height: 740 });
            const [w, sw] = await q('#replay').evaluate((el) => [el.clientWidth, el.scrollWidth]);
            assert.ok(sw <= w + 1, [width, '#replay', w, sw].join(' '));
        }
        await page.setViewportSize({ width: 1536, height: 784 });
        await act('clearLog');
        assert.match(await q('.gauge').getAttribute('aria-label'), /simulated/i);
        await act('sources');
        await q('.dt-sources input[type=file]').setInputFiles({
            name: 'events.jsonl',
            mimeType: 'application/json',
            buffer: Buffer.from(
                '{"valid":true,"logMonoTime":"90100000000000000","carState":{"canValid":true,"vEgo":10,"brakePressed":false}}'
            )
        });
        await q('#replay').waitFor();
        await act('matchLog');
        assert.equal(await count('.gauge'), 2);
        assert.match(await q('.gauge').getAttribute('aria-label'), /recorded/i);
        await act('clearLog');
        console.log('PASS CSV, recorded zero, missing readings, seek, match and openpilot event');
        await act('tables');
        await t('example');
        await q('[data-input]').fill('15');
        await t('apply');
        assert.equal(await q('[data-count]').textContent(), '1 changes');
        await t('undo');
        assert.equal(await q('[data-count]').textContent(), '0 changes');
        await t('redo');
        const result = await download(() => t('json'));
        assert.equal(result.base[0][0], 5);
        assert.equal(result.values[0][0], 15);
        await close();
        await q('#layouts').selectOption('Pro Dash');
        for (const [width, height] of [
            [1440, 900],
            [1280, 720],
            [980, 640],
            [844, 390],
            [520, 800],
            [431, 850],
            [390, 844],
            [320, 680]
        ]) {
            await page.setViewportSize({ width, height });
            for (const s of ['#app', 'header', '#tools', '#simbar']) {
                const [w, sw] = await q(s).evaluate((el) => [el.clientWidth, el.scrollWidth]);
                assert.ok(sw <= w + 1, [width, s, w, sw].join(' '));
            }
            await act('flipcards');
            await click('.dt-face');
            await close();
        }
        assert.deepEqual(errors, []);
        console.log('PASS table editing and review export, eight viewport sizes, zero external requests');
    } finally {
        await browser.close();
    }
}
run().catch((e) => {
    console.error(e);
    process.exitCode = 1;
});
