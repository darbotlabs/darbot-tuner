import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadJson } from '../../tools/simulation/engine.mjs';
import { runRealtime, REALTIME_EVENT_VERSION } from '../../tools/simulation/realtime.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const vehicle = await loadJson(resolve(root, 'simulation/vehicles/ford-raptor-2017.display.json'));
const track = await loadJson(resolve(root, 'simulation/tracks/oasis-test-track.json'));
function fakeClock(oversleep = 0n) {
  let time = 0n;
  return {
    now_ns: () => time,
    utc_now: () => '2026-01-01T00:00:00.000Z',
    sleep_ns: async (ns) => { time += ns + oversleep; },
    advance: (ns) => { time += ns; },
  };
}

test('exact clock enforces timescale 1 and full configured wall duration', async () => {
  const clock = fakeClock();
  const events = [];
  const report = await runRealtime(vehicle, track, { duration_s: 0.2, hz: 20 }, { clock, on_event: async (e) => events.push(e) });
  assert.equal(report.status, 'completed');
  assert.equal(report.observed_wall_elapsed_ns, 200000000);
  assert.equal(report.emitted_sample_count, 4);
  assert.equal(report.dropped_sample_count, 0);
  events.forEach((event, index) => {
    assert.equal(event.schema_version, REALTIME_EVENT_VERSION);
    assert.equal(event.timing.timescale, 1);
    assert.equal(event.timing.source_elapsed_ns, index * 50000000);
    assert.equal(event.timing.dispatch_wall_elapsed_ns, event.timing.source_elapsed_ns);
    assert.equal(event.sample.provenance.kind, 'simulated');
  });
});

test('timer jitter never triggers burst catch-up or dispatch faster than source cadence', async () => {
  const clock = fakeClock(3000000n);
  const events = [];
  const report = await runRealtime(vehicle, track, { duration_s: 0.2, hz: 20, max_lateness_ms: 50 }, { clock, on_event: async (e) => events.push(e) });
  assert.equal(report.status, 'completed');
  for (let i = 1; i < events.length; i++) {
    assert.ok(events[i].timing.dispatch_wall_elapsed_ns - events[i - 1].timing.dispatch_wall_elapsed_ns >= 50000000);
    assert.ok(events[i].timing.source_elapsed_ns <= events[i].timing.dispatch_wall_elapsed_ns);
  }
  assert.equal(report.max_lateness_ns, 9000000);
  assert.ok(report.observed_wall_elapsed_ns >= 200000000);
  assert.equal(report.burst_catch_up, false);
});

test('excessive sink latency explicitly stops instead of accelerating queued samples', async () => {
  const clock = fakeClock();
  let callbacks = 0;
  const report = await runRealtime(vehicle, track, { duration_s: 0.3, hz: 20, max_lateness_ms: 10 }, {
    clock,
    on_event: async () => { callbacks++; clock.advance(200000000n); },
  });
  assert.equal(callbacks, 1);
  assert.equal(report.status, 'stopped_deadline_miss');
  assert.equal(report.deadline_miss.sequence, 1);
  assert.equal(report.max_sink_wait_ns, 200000000);
  assert.equal(report.dropped_sample_count, 5);
});

test('early sleep wakeups are rechecked and never permit early observations', async () => {
  const clock = fakeClock();
  let calls = 0;
  clock.sleep_ns = async (ns) => { calls++; clock.advance(calls === 1 ? ns - 10000000n : ns); };
  const events = [];
  const report = await runRealtime(vehicle, track, { duration_s: 0.1, hz: 20 }, { clock, on_event: async (e) => events.push(e) });
  assert.equal(report.status, 'completed');
  assert.equal(events[1].timing.dispatch_wall_elapsed_ns, 50000000);
  assert.ok(calls >= 3);
});

test('acceleration requests, backwards clocks and invalid budgets are rejected', async () => {
  await assert.rejects(runRealtime(vehicle, track, { timescale: 2 }), /timescale 1/);
  await assert.rejects(runRealtime(vehicle, track, { max_lateness_ms: -1 }), /max_lateness_ms/);
  const clock = fakeClock();
  await assert.rejects(runRealtime(vehicle, track, { duration_s: 0.1 }, {
    clock, on_event: async () => clock.advance(-1n),
  }), /backwards/);
});

test('actual wall-clock smoke lasts at least 0.2 seconds without fast-forward', async () => {
  const start = process.hrtime.bigint();
  const events = [];
  const report = await runRealtime(vehicle, track, { duration_s: 0.2, hz: 20, max_lateness_ms: 100 }, { on_event: async (e) => events.push(e) });
  const elapsed = process.hrtime.bigint() - start;
  assert.ok(elapsed >= 200000000n);
  assert.equal(report.status, 'completed');
  assert.equal(events.length, 4);
  assert.ok(events.every((e) => e.timing.dispatch_wall_elapsed_ns >= e.timing.source_elapsed_ns));
});
