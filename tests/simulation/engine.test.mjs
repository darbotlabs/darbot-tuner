import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { advancePose, loadJson, simulate, trackCenterline, validateTrack, validateVehicle, voxelVehicle } from '../../tools/simulation/engine.mjs';
import { exportUsd, exportPreview } from '../../tools/simulation/export.mjs';
import { encodeBinarySample, SAMPLE_LAYOUT } from '../../tools/simulation/binary.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const vehicle = await loadJson(join(root, 'simulation/vehicles/ford-raptor-2017.display.json'));
const track = await loadJson(join(root, 'simulation/tracks/oasis-test-track.json'));
const near = (a, b, tolerance = 1e-8) => assert.ok(Math.abs(a - b) < tolerance, `${a} differs from ${b}`);

test('arc integration agrees with analytic straight and full-circle solutions', () => {
  const origin = { x_m: 0, y_m: 0, heading_rad: 0 };
  const straight = advancePose(origin, 20, 0);
  near(straight.x_m, 20); near(straight.y_m, 0);
  const circle = advancePose(origin, 2 * Math.PI * 20, 1 / 20);
  near(circle.x_m, 0); near(circle.y_m, 0); near(circle.heading_rad, 2 * Math.PI);
});

test('sample clock, synthetic provenance, finite state and prediction are deterministic', () => {
  const a = [...simulate(vehicle, track, { duration_s: 3, hz: 100 })];
  const b = [...simulate(vehicle, track, { duration_s: 3, hz: 100 })];
  assert.deepEqual(a, b);
  assert.equal(a.length, 300);
  for (let i = 0; i < a.length; i++) {
    const s = a[i];
    assert.equal(s.sequence, i);
    assert.equal(s.monotonic_ns, i * 10000000);
    assert.equal(s.provenance.kind, 'simulated');
    assert.equal(s.provenance.validated_against_real_vehicle, false);
    assert.equal(s.predictions.neural_inference, false);
    assert.notEqual(s.schema_version, '2.0');
    assert.ok(s.ground_truth.speed_mps >= 0);
    assert.ok(s.ground_truth.acceleration_mps2 <= vehicle.simulation_parameters.max_acceleration_mps2);
    for (const k of ['x_m', 'y_m', 'heading_rad', 'speed_mps']) assert.ok(Number.isFinite(s.ground_truth[k]));
    const expected = advancePose(s.ground_truth, s.ground_truth.speed_mps, Math.tan(s.ground_truth.steering_rad) / vehicle.simulation_parameters.wheelbase_m);
    near(s.predictions.x_m, expected.x_m); near(s.predictions.y_m, expected.y_m);
  }
});

test('1000 Hz preserves distinct 1 ms source timestamps and bounded speed', () => {
  const samples = [...simulate(vehicle, track, { duration_s: 1, hz: 1000 })];
  assert.equal(samples.length, 1000);
  for (let i = 1; i < samples.length; i++) {
    assert.equal(samples[i].monotonic_ns - samples[i - 1].monotonic_ns, 1000000);
    assert.equal(Date.parse(samples[i].observed_at) - Date.parse(samples[i - 1].observed_at), 1);
    assert.ok(samples[i].ground_truth.speed_mps <= 12);
    assert.ok(Math.abs(samples[i].ground_truth.steering_rad) <= vehicle.simulation_parameters.max_steering_rad);
  }
});

test('dropout marks unavailable values null while ground truth continues independently', () => {
  const samples = [...simulate(vehicle, track, { duration_s: 15, hz: 100, scenario: 'dropout' })];
  const missing = samples.filter((s) => s.observations['simulation.engine_speed'].quality === 'unavailable');
  assert.equal(missing.length, 150);
  assert.ok(missing.every((s) => s.observations['simulation.engine_speed'].value === null));
  assert.ok(missing.every((s) => s.ground_truth.speed_mps > 0));
  assert.equal(samples.flatMap((s) => s.events).filter((e) => e.type === 'sensor_dropout_start').length, 1);
  assert.equal(samples.flatMap((s) => s.events).filter((e) => e.type === 'sensor_dropout_end').length, 1);
  assert.equal(samples[1350].observations['simulation.engine_speed'].quality, 'simulated');
  const bytes = encodeBinarySample(missing[0]);
  assert.equal(bytes.byteLength, SAMPLE_LAYOUT.record_stride_bytes);
  assert.equal(bytes.readBigUInt64LE(0), BigInt(missing[0].monotonic_ns));
  assert.equal(bytes.readUInt32LE(88) & 1, 1);
  assert.ok(Number.isNaN(bytes.readDoubleLE(72)));
});

test('injected braking obeys configured deceleration and reduces travel', () => {
  const nominal = [...simulate(vehicle, track, { duration_s: 11, hz: 100 })];
  const brake = [...simulate(vehicle, track, { duration_s: 11, hz: 100, scenario: 'emergency-brake' })];
  assert.ok(brake[1000].ground_truth.speed_mps < nominal[1000].ground_truth.speed_mps);
  assert.ok(brake.at(-1).ground_truth.distance_m < nominal.at(-1).ground_truth.distance_m);
  assert.ok(brake.every((s) => s.ground_truth.acceleration_mps2 >= -vehicle.simulation_parameters.max_braking_mps2));
  assert.equal(brake.flatMap((s) => s.events).filter((e) => e.type === 'emergency_brake_start').length, 1);
});

test('a long traversal visits every route section and declares resets', () => {
  const observed = new Set();
  let resets = 0;
  let previousDistance = -1;
  for (const s of simulate(vehicle, track, { duration_s: 160, hz: 20 })) {
    observed.add(s.ground_truth.segment_id);
    assert.ok(s.ground_truth.distance_m >= previousDistance);
    previousDistance = s.ground_truth.distance_m;
    resets += s.events.filter((e) => e.type === 'route_reset').length;
  }
  assert.deepEqual([...observed], track.segments.map((s) => s.id));
  assert.ok(resets >= 1);
});

test('invalid inputs cannot silently produce a zero-rate or falsely validated simulation', () => {
  assert.throws(() => [...simulate(vehicle, track, { hz: 0 })]);
  assert.throws(() => [...simulate(vehicle, track, { hz: 100.5 })]);
  assert.throws(() => [...simulate(vehicle, track, { duration_s: Infinity })]);
  assert.throws(() => [...simulate(vehicle, track, { scenario: 'real-car' })]);
  assert.throws(() => [...simulate(vehicle, track, { epoch: 'not-a-date' })]);
  assert.throws(() => validateVehicle({ ...vehicle, fidelity: { ...vehicle.fidelity, cad_derived: true } }));
  const invalid = structuredClone(track); invalid.segments[1].id = invalid.segments[0].id;
  assert.throws(() => validateTrack(invalid));
});

test('voxel cells have unique integer coordinates, exact declared grid and disclosed fidelity', () => {
  const voxels = voxelVehicle(vehicle);
  assert.ok(voxels.cells.length > 1000 && voxels.cells.length < 20000);
  assert.equal(voxels.fidelity.validated_against_real_vehicle, false);
  assert.equal(new Set(voxels.cells.map((c) => c.cell.join(','))).size, voxels.cells.length);
  for (const cell of voxels.cells) for (let axis = 0; axis < 3; axis++) {
    assert.ok(Number.isInteger(cell.cell[axis]));
    near(cell.center_m[axis], voxels.origin_m[axis] + (cell.cell[axis] + 0.5) * voxels.grid_m);
  }
});

test('exports preserve declared scale, track point count and explicit fidelity labels', () => {
  const usd = exportUsd(vehicle, track);
  const preview = exportPreview(vehicle, track);
  assert.ok(usd.startsWith('#usda 1.0'));
  assert.ok(usd.includes('metersPerUnit = 1') && usd.includes('upAxis = "Z"'));
  assert.ok(usd.includes(`curveVertexCounts = [${trackCenterline(track).length}]`));
  assert.ok(usd.includes('stylized_unvalidated_display_only'));
  assert.ok(!usd.includes('NaN') && !usd.includes('Infinity'));
  assert.ok(preview.includes('Synthetic data never enters live acquisition.'));
});

test('CLI writes a complete auditable recording and refuses to overwrite it', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'darbot-sim-test-'));
  const out = join(dir, 'run');
  const args = [join(root, 'tools/simulation/run.mjs'), '--out', out, '--duration', '1', '--hz', '20', '--vehicle', 'explorer'];
  try {
    const process = spawnSync(globalThis.process.execPath, args, { encoding: 'utf8', timeout: 30000 });
    assert.equal(process.status, 0, process.stderr);
    const manifest = JSON.parse(await readFile(join(out, 'run.json'), 'utf8'));
    const events = await readFile(join(out, 'events.ndjson'), 'utf8');
    const binary = await readFile(join(out, 'samples.bin'));
    assert.equal(manifest.sample_count, 20);
    assert.equal(events.trim().split('\n').length, 20);
    assert.equal(manifest.provenance.vehicle_io_executed, false);
    assert.equal(manifest.provenance.hardware_acceleration_executed, false);
    assert.equal(manifest.artifacts['events.ndjson'], createHash('sha256').update(events).digest('hex'));
    assert.equal(binary.byteLength, SAMPLE_LAYOUT.header_bytes + 20 * SAMPLE_LAYOUT.record_stride_bytes);
    assert.equal(binary.subarray(0, 8).toString('ascii'), 'OBDBSIM\0');
    assert.equal(binary.readUInt16LE(8), 1);
    assert.equal(binary.readUInt32LE(12), 64);
    assert.equal(binary.readUInt32LE(16), 96);
    assert.equal(binary.readUInt32LE(20) & 1, 1);
    assert.equal(binary.readBigUInt64LE(24), 20n);
    assert.equal(binary.readUInt32LE(32), 20);
    for (const [index, line] of events.trim().split('\n').entries()) {
      const original = JSON.parse(line);
      const offset = SAMPLE_LAYOUT.header_bytes + index * SAMPLE_LAYOUT.record_stride_bytes;
      assert.equal(binary.readBigUInt64LE(offset), BigInt(original.monotonic_ns));
      assert.equal(binary.readBigUInt64LE(offset + 8), BigInt(original.sequence));
      near(binary.readDoubleLE(offset + 40), original.ground_truth.speed_mps);
      near(binary.readDoubleLE(offset + 72), original.observations['simulation.engine_speed'].value);
      assert.equal(binary.readUInt32LE(offset + 88), 0);
    }
    assert.equal(manifest.artifacts['samples.bin'], createHash('sha256').update(binary).digest('hex'));
    const again = spawnSync(globalThis.process.execPath, args, { encoding: 'utf8', timeout: 30000 });
    assert.notEqual(again.status, 0);
    assert.equal(await readFile(join(out, 'events.ndjson'), 'utf8'), events);
  } finally {
    const safeRoot = resolve(tmpdir());
    assert.ok(resolve(dir).startsWith(`${safeRoot}\\`) || resolve(dir).startsWith(`${safeRoot}/`));
    assert.ok(dir.includes('darbot-sim-test-'));
    await rm(dir, { recursive: true, force: true });
  }
});
