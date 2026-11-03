/** Offline reference simulator. This module opens no vehicle, network or GPU device. */
import { readFile } from 'node:fs/promises';

export const EVENT_VERSION = 'darbot-tuner.simulation-event/1.0';
export const DEFAULT_EPOCH = '2026-01-01T00:00:00.000Z';
export const SCENARIOS = ['nominal', 'dropout', 'emergency-brake'];
const finite = (n) => typeof n === 'number' && Number.isFinite(n);
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

function requireNumber(object, key, lo, hi = Infinity) {
  if (!finite(object[key]) || object[key] < lo || object[key] > hi) {
    throw new RangeError(`${key} must be finite and in [${lo}, ${hi}]`);
  }
}

export async function loadJson(path) {
  return JSON.parse(await readFile(path, 'utf8'));
}

export function validateVehicle(vehicle) {
  if (vehicle.schema_version !== 'darbot-tuner.display-vehicle/1.0' || !vehicle.id) {
    throw new TypeError('Unsupported display vehicle contract');
  }
  if (vehicle.units !== 'meter' || vehicle.geometry?.kind !== 'procedural_voxel_display') {
    throw new TypeError('Vehicle must declare meter-based procedural voxel geometry');
  }
  for (const key of ['length_m', 'width_m', 'height_m', 'wheelbase_m', 'wheel_radius_m']) {
    requireNumber(vehicle.geometry, key, 0.01, 30);
  }
  requireNumber(vehicle.geometry, 'voxel_size_m', 0.025, 0.5);
  if (!['pickup', 'suv'].includes(vehicle.geometry.body_style)) throw new TypeError('Unknown body_style');
  if (vehicle.geometry.wheelbase_m >= vehicle.geometry.length_m) throw new RangeError('Wheelbase exceeds body');
  const p = vehicle.simulation_parameters;
  for (const key of ['wheelbase_m', 'max_acceleration_mps2', 'max_braking_mps2']) requireNumber(p, key, 0.01, 20);
  requireNumber(p, 'max_steering_rad', 0.01, 1.2);
  requireNumber(p, 'assumed_friction_coefficient', 0.01, 2);
  if (vehicle.fidelity?.validated_against_real_vehicle !== false || vehicle.fidelity?.cad_derived !== false) {
    throw new TypeError('Reference simulator accepts explicitly unvalidated, non-CAD display profiles only');
  }
  if (!Array.isArray(vehicle.geometry.paint_rgb) || vehicle.geometry.paint_rgb.length !== 3 ||
      vehicle.geometry.paint_rgb.some((v) => !finite(v) || v < 0 || v > 1)) throw new TypeError('Invalid paint_rgb');
  return vehicle;
}

export function validateTrack(track) {
  if (track.schema_version !== 'darbot-tuner.track/1.0' || track.units !== 'meter' || !track.id) {
    throw new TypeError('Unsupported track contract');
  }
  requireNumber(track, 'lane_width_m', 1, 30);
  requireNumber(track, 'layout_resolution_m', 0.1, 20);
  for (const key of ['x_m', 'y_m', 'heading_rad']) requireNumber(track.initial_pose, key, -1e5, 1e5);
  if (!Array.isArray(track.segments) || track.segments.length === 0) throw new TypeError('Track needs segments');
  const ids = new Set();
  for (const s of track.segments) {
    if (!s.id || ids.has(s.id)) throw new TypeError('Track segment IDs must be unique');
    ids.add(s.id);
    if (!['straight', 'curve', 'slalom', 'braking'].includes(s.kind)) throw new TypeError('Unknown segment kind');
    requireNumber(s, 'length_m', 1, 10000);
    requireNumber(s, 'target_speed_mps', 0.1, 60);
    if (s.kind === 'slalom') {
      requireNumber(s, 'curvature_amplitude_per_m', 0, 0.5);
      requireNumber(s, 'wavelength_m', 1, 1000);
    } else requireNumber(s, 'curvature_per_m', -0.5, 0.5);
    if (s.kind === 'braking') requireNumber(s, 'entry_speed_mps', 0.1, 60);
  }
  if (track.fidelity?.surveyed !== false || track.fidelity?.closed_loop !== false) {
    throw new TypeError('Reference route must disclose unmeasured open-route geometry');
  }
  for (const key of ['x_m', 'y_m']) requireNumber(track.workshop, key, -1e5, 1e5);
  for (const key of ['length_m', 'width_m', 'height_m']) requireNumber(track.workshop, key, 0.1, 1000);
  requireNumber(track.workshop, 'bays', 1, 30);
  return track;
}

export function curvatureAt(segment, distance) {
  return segment.kind === 'slalom'
    ? segment.curvature_amplitude_per_m * Math.sin(2 * Math.PI * distance / segment.wavelength_m)
    : segment.curvature_per_m;
}

/** Exact planar arc for constant curvature over a traveled distance. */
export function advancePose(pose, distance, curvature) {
  const angle = distance * curvature;
  if (Math.abs(curvature) < 1e-10) {
    return { x_m: pose.x_m + distance * Math.cos(pose.heading_rad),
      y_m: pose.y_m + distance * Math.sin(pose.heading_rad), heading_rad: pose.heading_rad };
  }
  return {
    x_m: pose.x_m + (Math.sin(pose.heading_rad + angle) - Math.sin(pose.heading_rad)) / curvature,
    y_m: pose.y_m - (Math.cos(pose.heading_rad + angle) - Math.cos(pose.heading_rad)) / curvature,
    heading_rad: pose.heading_rad + angle,
  };
}

/** Pure, deterministic generator: no wall-clock pacing, physical device or native API writes. */
export function* simulate(vehicle, track, options = {}) {
  validateVehicle(vehicle);
  validateTrack(track);
  const hz = options.hz ?? 100;
  const duration = options.duration_s ?? 60;
  requireNumber({ hz }, 'hz', 20, 1000);
  requireNumber({ duration }, 'duration', 0.05, 600);
  if (!Number.isInteger(hz)) throw new RangeError('hz must be an integer');
  const count = Math.round(duration * hz);
  if (count < 1 || count > 600000) throw new RangeError('Invalid sample budget');
  const scenario = options.scenario ?? 'nominal';
  if (!SCENARIOS.includes(scenario)) throw new TypeError(`Unknown scenario: ${scenario}`);
  const epoch = Date.parse(options.epoch ?? DEFAULT_EPOCH);
  if (!Number.isFinite(epoch)) throw new TypeError('Invalid epoch');
  const runId = options.run_id ?? `sim-${vehicle.id}-${scenario}-${hz}hz`;
  if (!/^[a-zA-Z0-9._-]{1,120}$/.test(runId)) throw new TypeError('Invalid run_id');
  const p = vehicle.simulation_parameters;
  const dt = 1 / hz;
  let pose = { ...track.initial_pose };
  let speed = 0;
  let accel = 0;
  let distance = 0;
  let inSegment = 0;
  let segmentIndex = 0;
  let traversal = 0;
  let dropoutBefore = false;
  let brakingBefore = false;
  let resetPending = false;
  for (let sequence = 0; sequence < count; sequence++) {
    const t = sequence / hz;
    const observedAt = new Date(epoch + Math.round(t * 1000)).toISOString();
    const segment = track.segments[segmentIndex];
    const rawCurvature = curvatureAt(segment, inSegment);
    const steering = clamp(Math.atan(p.wheelbase_m * rawCurvature), -p.max_steering_rad, p.max_steering_rad);
    const curvature = Math.tan(steering) / p.wheelbase_m;
    const dropout = scenario === 'dropout' && t >= 12 && t < 13.5;
    const emergency = scenario === 'emergency-brake' && t >= 8 && t < 10;
    const events = [];
    if (dropout !== dropoutBefore) events.push({ type: dropout ? 'sensor_dropout_start' : 'sensor_dropout_end', signal_id: 'simulation.engine_speed' });
    if (emergency !== brakingBefore) events.push({ type: emergency ? 'emergency_brake_start' : 'emergency_brake_end' });
    if (resetPending) events.push({ type: 'route_reset', reason: 'open_route_restarted', traversal });
    resetPending = false;
    dropoutBefore = dropout;
    brakingBefore = emergency;
    const values = {
      'simulation.vehicle_speed': [speed * 3.6, 'kilometer_per_hour'],
      'simulation.engine_speed': [Math.max(750, 750 + speed * 135), 'revolutions_per_minute'],
      'simulation.steering_angle': [steering, 'radian'],
      'simulation.yaw_rate': [speed * curvature, 'radian_per_second'],
      'simulation.longitudinal_acceleration': [accel, 'meter_per_second_squared'],
      'simulation.lateral_acceleration': [speed * speed * curvature, 'meter_per_second_squared'],
      'simulation.coolant_temperature': [Math.min(94, 24 + t * 0.35), 'degree_Celsius'],
      'simulation.battery_voltage': [14.2 - Math.abs(accel) * 0.02, 'volt'],
      'simulation.brake_fraction': [clamp(-accel / p.max_braking_mps2, 0, 1), 'ratio'],
    };
    const observations = {};
    for (const [id, [value, unit]] of Object.entries(values)) {
      const missing = dropout && id === 'simulation.engine_speed';
      observations[id] = {
        signal_id: id, source_id: 'simulation:track', module_id: 'synthetic-vehicle',
        observed_at: observedAt, value: missing ? null : value, unit,
        quality: missing ? 'unavailable' : 'simulated',
        reason: missing ? 'injected_sensor_dropout' : 'synthetic_reference_model', raw_hex: null,
      };
    }
    const future = advancePose(pose, speed, curvature);
    yield {
      schema_version: EVENT_VERSION, run_id: runId, sequence,
      monotonic_ns: Math.round(t * 1e9), observed_at: observedAt,
      source_id: 'simulation:track', vehicle_id: vehicle.id, track_id: track.id,
      provenance: { kind: 'simulated', model: 'kinematic-bicycle-v1', validated_against_real_vehicle: false },
      observations,
      ground_truth: { ...pose, speed_mps: speed, acceleration_mps2: accel, yaw_rate_rps: speed * curvature,
        steering_rad: steering, distance_m: distance, segment_id: segment.id, traversal },
      predictions: { method: 'constant-curvature-extrapolation', neural_inference: false, horizon_s: 1,
        ...future, speed_mps: speed },
      events,
    };
    let target = segment.kind === 'braking' && inSegment < segment.length_m * 0.15
      ? segment.entry_speed_mps : segment.target_speed_mps;
    const lateralLimit = Math.abs(curvature) < 1e-10 ? Infinity : Math.sqrt(p.assumed_friction_coefficient * 9.80665 / Math.abs(curvature));
    target = emergency ? 0 : Math.min(target, lateralLimit);
    accel = clamp((target - speed) * 1.5, -p.max_braking_mps2, p.max_acceleration_mps2);
    const nextSpeed = Math.max(0, speed + accel * dt);
    const step = (speed + nextSpeed) * 0.5 * dt;
    pose = advancePose(pose, step, curvature);
    speed = nextSpeed;
    distance += step;
    inSegment += step;
    if (inSegment >= segment.length_m) {
      inSegment -= segment.length_m;
      segmentIndex++;
      if (segmentIndex >= track.segments.length) {
        segmentIndex = 0;
        inSegment = 0;
        pose = { ...track.initial_pose };
        traversal++;
        resetPending = true;
      }
    }
  }
}

export function trackCenterline(track) {
  validateTrack(track);
  let pose = { ...track.initial_pose };
  const points = [{ ...pose, segment_id: track.segments[0].id }];
  for (const s of track.segments) {
    let traveled = 0;
    while (traveled < s.length_m) {
      const step = Math.min(track.layout_resolution_m, s.length_m - traveled);
      pose = advancePose(pose, step, curvatureAt(s, traveled + step / 2));
      points.push({ ...pose, segment_id: s.id });
      traveled += step;
    }
  }
  return points;
}

/** Integer grid cells: exact at profile resolution, visibly stylized, never measured OEM CAD. */
export function voxelVehicle(vehicle) {
  validateVehicle(vehicle);
  const g = vehicle.geometry;
  const grid = g.voxel_size_m;
  const cells = [];
  const nx = Math.round(g.length_m / grid);
  const ny = Math.round(g.width_m / grid);
  const nz = Math.round(g.height_m / grid);
  const wheelX = g.wheelbase_m / 2;
  for (let ix = 0; ix < nx; ix++) for (let iy = 0; iy < ny; iy++) for (let iz = 0; iz < nz; iz++) {
    const x = (ix + 0.5 - nx / 2) * grid;
    const y = (iy + 0.5 - ny / 2) * grid;
    const z = (iz + 0.5) * grid;
    const nearWheel = Math.abs(Math.abs(x) - wheelX) ** 2 + (z - g.wheel_radius_m) ** 2 <= g.wheel_radius_m ** 2;
    const tire = nearWheel && Math.abs(y) > g.width_m / 2 - 0.25;
    const base = z >= 0.5 && z < 1.05 && Math.abs(y) < g.width_m / 2 - 0.125;
    const cabin = z >= 1.05 && z < g.height_m && Math.abs(y) < g.width_m / 2 - 0.25 &&
      x > -g.length_m * (g.body_style === 'pickup' ? 0.08 : 0.37) && x < g.length_m * 0.28;
    const hood = x >= g.length_m * 0.28 && z >= 1.05 && z < 1.25 && Math.abs(y) < g.width_m / 2 - 0.125;
    const bedRails = g.body_style === 'pickup' && x < -g.length_m * 0.08 && z >= 1.05 && z < 1.3 &&
      (Math.abs(y) > g.width_m / 2 - 0.4 || x < -g.length_m * 0.45);
    if (!(tire || base || cabin || hood || bedRails)) continue;
    const glass = cabin && z > 1.35 && (Math.abs(y) > g.width_m / 2 - 0.4 || x > g.length_m * 0.23);
    const color = tire ? [0.04, 0.05, 0.06] : glass ? [0.13, 0.25, 0.31] : g.paint_rgb;
    cells.push({ cell: [ix, iy, iz], center_m: [x, y, z], color_rgb: color });
  }
  return { schema_version: 'darbot-tuner.voxels/1.0', vehicle_id: vehicle.id, units: 'meter', grid_m: grid,
    origin_m: [-nx * grid / 2, -ny * grid / 2, 0], fidelity: vehicle.fidelity, cells };
}
