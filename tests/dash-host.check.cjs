'use strict';
// Headless integration test. Every OBD Bot response is an explicit test fixture.
// The server only serves a fixed set of static files, plus synthetic GET routes.
// Default: node tests/dash-host.check.cjs    Original host only: node tests/dash-host.check.cjs --baseline
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { setTimeout: wait } = require('node:timers/promises');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '../darbot_tuner/web_app');
const baseline = process.argv.includes('--baseline');
const rpm = 'obd2.engine_speed';
let state = 'disconnected';
const requests = new Map(),
    issues = [];
const archiveDate = '2025-08-03T08:30:00.000Z';
const descriptor = { id: 'fixture-1', started_at: archiveDate, sample_count: 1, interval_ms: 1000 };
const capture = process.env.CAPTURE;
function connection() {
    const up = state !== 'disconnected';
    return {
        state: up ? 'connected' : 'disconnected',
        adapter_id: up ? 'mock-adapter' : null,
        protocol: up ? 'fixture' : null,
        vehicle_connected: up,
        error: null,
        updated_at: new Date().toISOString()
    };
}
function snapshot(mode) {
    const recorded = mode === 'recorded';
    const generated_at = recorded ? archiveDate : new Date().toISOString();
    const observed_at = mode === 'stale' ? new Date(Date.now() - 45000).toISOString() : generated_at;
    const quality = recorded ? 'recorded' : mode === 'unsupported' ? 'unsupported' : 'live';
    const value = recorded ? 1753 : mode === 'zero' ? 0 : 2468;
    const sample = {
        signal_id: rpm,
        source_id: mode === 'mismatch' ? 'another-adapter' : 'mock-adapter',
        module_id: '7E8',
        observed_at,
        value,
        unit: 'revolutions_per_minute',
        quality
    };
    return {
        schema_version: '2.0',
        generated_at,
        connection: connection(),
        observations: { [rpm]: sample },
        module_observations: {},
        supported_signals: [rpm],
        errors: []
    };
}
const responses = {
    '/health': () => ({ service: 'Darbot Tuner', runtime: 'rust', desktop: 'tauri', status: 'mock' }),
    '/api/v1/signals': () => [
        {
            id: rpm,
            label: 'Engine speed',
            unit: 'revolutions_per_minute',
            legacy_command: 'RPM',
            request: { kind: 'obd_pid', mode: 1, pid: 12 },
            mode: 1,
            pid: 12,
            minimum_interval_ms: 100
        }
    ],
    '/api/v1/connection': connection,
    '/api/v1/snapshot': () => snapshot(state),
    '/api/v1/cards': () => [],
    '/api/v1/capabilities': () => [],
    '/api/v1/adapters': () => [],
    '/api/v1/acquisition': () => ({}),
    '/api/v1/fobd/acquisition': () => ({}),
    '/api/v1/recordings': () => [descriptor],
    '/api/v1/recordings/status': () => ({ recording: false, sample_count: 0 }),
    '/api/v1/recordings/fixture-1': () => ({ descriptor, snapshots: [snapshot('recorded')] })
};
const mime = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml' };
const assets = new Map([['/', path.join(root, 'index.html')]]);
for (const entry of fs.readdirSync(path.join(root, 'static'), { withFileTypes: true })) {
    if (entry.isFile() && mime[path.extname(entry.name)])
        assets.set('/static/' + entry.name, path.join(root, 'static', entry.name));
}
const server = http.createServer((req, res) => {
    const url = req.url.split('?')[0];
    requests.set(url, (requests.get(url) || 0) + 1);
    if (req.method === 'GET' && assets.has(url)) {
        const file = assets.get(url);
        res.writeHead(200, {
            'Content-Type': mime[path.extname(file)] + '; charset=utf-8',
            'Cache-Control': 'no-store'
        });
        res.end(fs.readFileSync(file));
        return;
    }
    if (req.method === 'GET' && Object.hasOwn(responses, url)) {
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify(responses[url]()));
        return;
    }
    if (url === '/favicon.ico') {
        res.writeHead(204);
        res.end();
        return;
    }
    issues.push('Unexpected request: ' + req.method + ' ' + req.url);
    res.writeHead(404);
    res.end();
});
async function eventually(fn, label) {
    const deadline = Date.now() + 10000;
    while (Date.now() < deadline) {
        if (await fn()) return;
        await wait(60);
    }
    throw new Error('Timed out waiting for ' + label);
}
async function test() {
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const origin = 'http://127.0.0.1:' + server.address().port;
    let browser, page;
    try {
        browser = await chromium.launch({
            executablePath: process.env.CHROMIUM || chromium.executablePath(),
            headless: true,
            args: ['--disable-background-networking']
        });
        page = await browser.newPage({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
        page.setDefaultTimeout(10000);
        page.on('pageerror', (err) => issues.push(err.stack || err.message));
        page.on('console', (msg) => {
            if (msg.type() === 'error') issues.push(msg.text());
        });
        await page.route('**/*', (route) => {
            if (new URL(route.request().url()).origin === origin) return route.continue();
            issues.push('Blocked non-test origin ' + route.request().url());
            return route.abort();
        });
        await page.goto(origin);
        await page.locator('body[data-runtime="native"] #dashboard-card-instruments').waitFor();
        await eventually(() => requests.get('/api/v1/snapshot') >= 2, 'two host cache polls');
        assert.match(await page.locator('#status').textContent(), /disconnected/);
        const launch = page.locator('#design-dash');
        const dlg = page.locator('#darbot-designer');
        const gauge = dlg.locator('[data-id="rpm"][aria-label]').first();
        const source = dlg.locator('#sourceStatus');
        const label = async () => await gauge.getAttribute('aria-label');
        const status = async () => await source.textContent();
        const log = async (labelText) => console.log(labelText, await status(), await label());
        async function enter() {
            await launch.click();
            await dlg.waitFor();
            await source.waitFor();
            await gauge.waitFor();
            assert.equal(await dlg.evaluate((el) => el.matches(':modal')), true);
        }
        async function leave() {
            await dlg.locator('[data-action="close"]').first().click();
            await dlg.waitFor({ state: 'hidden' });
            await page.locator('#dashboard-card-instruments').waitFor();
            await launch.waitFor();
        }
        console.log('Host booted in simulated native mode. Existing instruments visible.');
        if (!baseline) {
            await enter();
            await log(state);
            assert.doesNotMatch(await label(), /2,?468/);
            assert.match((await status()) + ' ' + (await label()), /disconnected|offline|unavailable/i);
            if (capture) await page.screenshot({ path: path.join(capture, 'host-disconnected.png') });
        }
        state = 'live';
        await eventually(
            async () => (await page.locator('#status').getAttribute('data-connected')) === 'true',
            'mock live connection'
        );
        if (!baseline) {
            await eventually(async () => /2,?468/.test(await label()), 'live numeric label');
            await log(state);
            if (capture) await page.screenshot({ path: path.join(capture, 'host-live.png') });
            state = 'mismatch';
            await eventually(async () => /unavailable/i.test(await label()), 'reject mismatched adapter');
            await log(state);
            state = 'zero';
            await eventually(async () => /\b0\b/.test(await label()), 'a valid 0');
            await log(state);
            for (const expected of ['unsupported', 'stale', 'disconnected']) {
                state = expected;
                await eventually(
                    async () =>
                        !/2,?468|\b0\b/.test(await label()) &&
                        new RegExp(expected, 'i').test((await label()) + ' ' + (await status())),
                    expected + ' with no live value'
                );
                await log(state);
            }
            await leave();
        }
        await page.locator('#nav-pane [data-page="recordings"]').click();
        await page.locator('#recording-session').selectOption('fixture-1');
        await page.locator('#recordings-load').click();
        await page.locator('#presentation-context[data-mode="recorded"]').waitFor();
        await page.locator('#recordings-view-select').selectOption('seek');
        await page.locator('#recording-show-dashboard').click();
        await page.locator('#dashboard-card-instruments').waitFor();
        console.log('Existing replay chooser navigated back to Instruments.');
        const count = requests.get('/api/v1/snapshot');
        if (!baseline) {
            await enter();
            await log('recorded');
            assert.match(await label(), /1,?753/);
            assert.match((await status()) + ' ' + (await label()), /recorded|replay/i);
            if (capture) await page.screenshot({ path: path.join(capture, 'host-replay.png') });
            await leave();
        }
        await wait(400);
        assert.equal(
            requests.get('/api/v1/snapshot'),
            count,
            'recorded presentation must suspend snapshot polling'
        );
        state = 'disconnected';
        await page.locator('#return-to-live').click();
        await eventually(() => requests.get('/api/v1/snapshot') > count, 'live cache to resume');
        if (!baseline) {
            await enter();
            await log('after replay');
            assert.doesNotMatch(await label(), /1,?753|2,?468/);
            assert.match((await status()) + ' ' + (await label()), /disconnected|offline|unavailable/i);
            await page.keyboard.press('Escape');
            await dlg.waitFor({ state: 'hidden' });
        }
        await page.locator('#dashboard-card-instruments').waitFor();
        for (const size of [
            [1440, 900],
            [1280, 720],
            [980, 640]
        ]) {
            await page.setViewportSize({ width: size[0], height: size[1] });
            await wait(100);
            assert.equal(
                await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
                true,
                'host width at ' + size
            );
            if (!baseline) {
                const box = await launch.boundingBox();
                assert(
                    box &&
                        box.x >= 0 &&
                        box.x + box.width <= size[0] &&
                        box.y >= 0 &&
                        box.y + box.height <= size[1],
                    'entry point at ' + size
                );
            }
        }
        assert.deepEqual(issues, []);
        console.log(
            'PASS',
            baseline ? 'baseline' : 'embedded editor',
            '· simulated GETs only · no vehicle connection or writes'
        );
    } catch (err) {
        if (page) {
            console.error(
                'Diagnostics:',
                await page
                    .locator('#status')
                    .textContent({ timeout: 500 })
                    .catch(() => null),
                await page
                    .locator('#darbot-designer #sourceStatus')
                    .first()
                    .textContent({ timeout: 500 })
                    .catch(() => null),
                await page
                    .locator('#darbot-designer [data-id="rpm"]')
                    .first()
                    .getAttribute('aria-label', { timeout: 500 })
                    .catch(() => null)
            );
            if (capture)
                await page.screenshot({ path: path.join(capture, 'host-failure.png') }).catch(() => {});
        }
        console.error('Issues:', issues.slice(0, 8));
        console.error('Routes:', Object.fromEntries(requests));
        throw err;
    } finally {
        await browser?.close();
        server.close();
    }
}
test().catch((err) => {
    console.error(err);
    process.exitCode = 1;
});
