/** Wall-clock admission/pacing for synthetic reference events; no hard-realtime guarantee. */
import { setTimeout as sleep } from 'node:timers/promises';
import { simulate, DEFAULT_EPOCH } from './engine.mjs';

export const REALTIME_EVENT_VERSION = 'darbot-tuner.realtime-simulation-event/1.0';
export const systemClock = {
  now_ns: () => process.hrtime.bigint(),
  utc_now: () => new Date().toISOString(),
  sleep_ns: async (ns) => { if (ns > 0n) await sleep(Math.max(1, Math.ceil(Number(ns) / 1e6))); },
};

/**
 * Injected clock permits deterministic tests. on_event must await sink readiness.
 * Each dispatch is separated by at least a full configured source period.
 * We never accelerate to catch up: excessive deadline drift stops the run.
 */
export async function runRealtime(vehicle, track, options = {}, dependencies = {}) {
  if (options.timescale !== undefined && options.timescale !== 1) throw new RangeError('Only timescale 1 is supported');
  const clock = dependencies.clock ?? systemClock;
  const onEvent = dependencies.on_event ?? (async () => {});
  const hz = options.hz ?? 20;
  const duration = options.duration_s ?? 60;
  const maxLatenessMs = options.max_lateness_ms ?? Math.max(20, 1000 / hz);
  if (!Number.isFinite(maxLatenessMs) || maxLatenessMs < 0 || maxLatenessMs > 10000) {
    throw new RangeError('max_lateness_ms must be in [0, 10000]');
  }
  // Validate assets and all reference-generator options before starting the clock.
  const validation = simulate(vehicle, track, { ...options, hz, duration_s: duration, epoch: options.epoch ?? DEFAULT_EPOCH });
  validation.next();
  validation.return();
  const periodNs = BigInt(Math.ceil(1e9 / hz));
  const configuredDurationNs = BigInt(Math.round(duration * 1e9));
  const budgetNs = BigInt(Math.floor(maxLatenessMs * 1e6));
  const planned = Math.round(hz * duration);
  const startNs = clock.now_ns();
  if (typeof startNs !== 'bigint') throw new TypeError('clock.now_ns must return bigint');
  const epoch = options.epoch ?? clock.utc_now();
  const generator = simulate(vehicle, track, { ...options, hz, duration_s: duration, epoch });
  let lastClock = startNs;
  let lastDispatch = null;
  let emitted = 0;
  let maxLateness = 0n;
  let lateCount = 0;
  let maxSinkWait = 0n;
  let reason = 'completed';
  let deadlineMiss = null;
  const now = () => {
    const value = clock.now_ns();
    if (typeof value !== 'bigint' || value < lastClock) throw new Error('Monotonic clock moved backwards');
    lastClock = value;
    return value;
  };
  const waitUntil = async (target) => {
    let current = now();
    while (current < target) {
      await clock.sleep_ns(target - current);
      current = now();
    }
    return current;
  };
  try {
    for (let index = 0; index < planned; index++) {
      const sourceElapsed = BigInt(Math.round(index / hz * 1e9));
      const scheduled = startNs + sourceElapsed;
      const minimumDispatch = lastDispatch === null ? scheduled : lastDispatch + periodNs;
      await waitUntil(minimumDispatch > scheduled ? minimumDispatch : scheduled);
      // Advance model state only after its source time is reached, never ahead of wall time.
      const sample = generator.next().value;
      const dispatch = now();
      const lateness = dispatch - scheduled;
      if (lateness > maxLateness) maxLateness = lateness;
      if (lateness > budgetNs) {
        reason = 'stopped_deadline_miss';
        deadlineMiss = { sequence: sample.sequence, source_elapsed_ns: Number(sourceElapsed),
          wall_elapsed_ns: Number(dispatch - startNs), lateness_ns: Number(lateness) };
        break;
      }
      if (dispatch - startNs >= configuredDurationNs) {
        reason = 'stopped_duration_exhausted';
        break;
      }
      if (lateness > 0n) lateCount++;
      const event = {
        schema_version: REALTIME_EVENT_VERSION,
        provenance: { kind: 'simulated', real_vehicle_data: false, hardware_acceleration_executed: false },
        timing: { mode: 'wall_clock_paced', timescale: 1, source_rate_hz: hz,
          source_elapsed_ns: Number(sourceElapsed), dispatch_wall_elapsed_ns: Number(dispatch - startNs),
          lateness_ns: Number(lateness), minimum_dispatch_period_ns: Number(periodNs),
          max_lateness_budget_ns: Number(budgetNs), clock: 'monotonic', utc_reference: epoch },
        sample,
      };
      const sinkStart = now();
      await onEvent(event);
      const sinkWait = now() - sinkStart;
      if (sinkWait > maxSinkWait) maxSinkWait = sinkWait;
      lastDispatch = dispatch;
      emitted++;
    }
    if (reason === 'completed') await waitUntil(startNs + configuredDurationNs);
  } finally { generator.return(); }
  const elapsed = now() - startNs;
  return {
    schema_version: 'darbot-tuner.realtime-simulation-run/1.0', status: reason,
    environment_ref: options.environment_ref ?? 'reasoning-ranch-montana',
    environment_source: 'declared_label_only',
    mode: 'wall_clock_paced', timescale: 1, started_at: epoch,
    source_rate_hz: hz, configured_duration_ns: Number(configuredDurationNs),
    observed_wall_elapsed_ns: Number(elapsed), planned_sample_count: planned,
    emitted_sample_count: emitted, dropped_sample_count: planned - emitted,
    late_sample_count: lateCount, max_lateness_ns: Number(maxLateness),
    max_sink_wait_ns: Number(maxSinkWait), deadline_miss: deadlineMiss,
    no_fast_forward: true, burst_catch_up: false, hard_realtime_guarantee: false,
    provenance: { kind: 'simulated', model: 'kinematic-bicycle-v1', real_vehicle_data: false,
      measured_weather: false, rendered_camera_data: false, neural_inference_executed: false,
      hardware_acceleration_executed: false, external_provider_executed: false, vehicle_io_executed: false },
    notes: ['Sample state is evaluated on the configured source clock; bounded dispatch lateness is recorded separately.',
      'Excessive lateness stops the run instead of bursting delayed samples. Non-emitted samples are counted as dropped.',
      'Environment is a label reference only; no ranch coordinates, terrain survey, live weather or camera model was supplied.'],
  };
}
