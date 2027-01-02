'use strict';
// Optional Playwright contract test. No data endpoints, connections or external assets.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const source = (name) =>
    fs.readFileSync(path.resolve(__dirname, '../darbot_tuner/web_app/static/dash-' + name), 'utf8');

async function check() {
    const browser = await chromium.launch({
        executablePath: process.env.CHROMIUM || chromium.executablePath(),
        headless: true
    });
    const errors = [];
    try {
        const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
        page.setDefaultTimeout(5000);
        page.on('pageerror', (e) => errors.push(e.message));
        await page.route('**/*', (r) => {
            errors.push('Unexpected network request');
            return r.abort();
        });
        await page.setContent('<div id="root"></div>');
        for (const name of ['sources', 'layout', 'painter', 'builder'])
            await page.addScriptTag({ content: source(name + '.js') });
        await page.evaluate(
            (css) => {
                const root = document.getElementById('root').attachShadow({ mode: 'open' });
                root.innerHTML = '<style>' + css + '</style>';
                const layout = window.DarbotDashLayout;
                const original = layout.template('Pro Dash').items.find((g) => g.key === 'RPM');
                window.state = { original, initial: JSON.stringify(original), results: [], saved: [] };
                window.openGauge = (newGauge = false) =>
                    window.DarbotGaugeBuilder.open({
                        root,
                        gauge: newGauge ? undefined : original,
                        onApply: (g) =>
                            window.state.results.push(
                                layout.validated({ ...layout.template('Blank canvas'), items: [g] }).items[0]
                            ),
                        onSave: (g) => window.state.saved.push(g)
                    });
            },
            source('designer.css') + '\n' + source('builder.css')
        );
        const button = (a) => page.locator('[data-gb="' + a + '"]');
        const act = (a) => button(a).click();
        const input = (k) => page.locator('[data-gb-field="' + k + '"]');
        const select = (k, v) => input(k).selectOption(v);
        const fill = async (k, v) => {
            await input(k).fill(String(v));
            await input(k).press('Enter');
        };
        const open = (blank = false) => page.evaluate((b) => window.openGauge(b), blank);
        const state = () => page.evaluate(() => window.state);
        await open();
        await act('theme-1');
        await select('shape', 'square');
        await select('pointer', 'pin');
        await act('undo');
        await act('redo');
        assert.equal(await input('shape').inputValue(), 'square');
        await fill('label', '<b>My RPM</b>');
        await act('scale');
        await fill('min', 9000);
        assert.equal(await input('min').inputValue(), '0');
        await fill('max', 9200);
        await select('markers', 'dots');
        await act('motion');
        await select('morph', 'octagon');
        await select('effect', 'pulse');
        await act('sweep');
        await page.waitForTimeout(180);
        await act('sweep');
        await act('layers');
        assert.equal(await page.locator('.gb-layer-keys button').count(), 4);
        await page.locator('.gb-layer-keys button').first().click();
        assert.ok(await page.locator('[data-gb-plane="readout"]').isHidden());
        await act('flip');
        assert.equal(await page.locator('.gb-info b').textContent(), '<b>My RPM</b>');
        assert.equal(await page.locator('.gb-info b b').count(), 0);
        await act('save');
        await act('apply');
        const done = await state();
        assert.deepEqual(done.results[0], done.saved[0]);
        assert.deepEqual(done.original, JSON.parse(done.initial));
        assert.equal(done.results[0].art.morph, 'octagon');
        assert.equal(done.results[0].max, 9200);
        assert.equal(done.results[0].art.markers, 'dots');
        assert.ok(!('value' in done.results[0]));
        await open();
        await select('key', 'SPEED');
        await act('scale');
        await select('unit', 'km/h');
        assert.equal(await input('max').inputValue(), '257.5');
        await page.keyboard.press('Escape');
        assert.equal((await state()).results.length, 1);
        for (const kind of ['digital', 'bar', 'shift', 'arc', 'lamp', 'dial']) {
            await open(true);
            await select('kind', kind);
            await act('layers');
            await act('preview');
            await act('apply');
            assert.equal((await state()).results.at(-1).kind, kind);
        }
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await open(true);
        await act('motion');
        await select('effect', 'pulse');
        assert.ok(await button('pauseArt').isDisabled());
        for (const [width, height] of [
            [1440, 900],
            [980, 640],
            [844, 390],
            [390, 844],
            [320, 568]
        ]) {
            await page.setViewportSize({ width, height });
            const box = await button('apply').boundingBox();
            assert.ok(
                box.x >= 0 && box.y >= 0 && box.x + box.width <= width + 1 && box.y + box.height <= height + 1
            );
        }
        await act('close');
        assert.deepEqual(errors, []);
        console.log(
            'PASS builder edits, isolated draft, presets, all instrument kinds, effects, layers, flip, five viewports and reduced motion'
        );
    } finally {
        await browser.close();
    }
}
check().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
