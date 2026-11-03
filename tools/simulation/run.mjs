#!/usr/bin/env node
import { createWriteStream } from 'node:fs';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadJson, simulate, voxelVehicle, DEFAULT_EPOCH, EVENT_VERSION } from './engine.mjs';
import { exportUsd, exportPreview } from './export.mjs';
import { encodeBinaryHeader, encodeBinarySample, SAMPLE_LAYOUT } from './binary.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const help = `Darbot Tuner — explicitly offline reference simulator
node tools/simulation/run.mjs --out <new-directory> [--vehicle raptor|explorer]
  [--duration 60] [--hz 100] [--scenario nominal|dropout|emergency-brake]
  [--epoch ${DEFAULT_EPOCH}]
Outputs events.ndjson, samples.bin, sample-layout.json, run.json, vehicle.voxels.json, scene.usda, preview.svg.
This tool uses no physical vehicle, model inference API, network or GPU.`;

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.length === 0) { console.log(help); return; }
  const options = {};
  const allowed = new Set(['--out', '--vehicle', '--duration', '--hz', '--scenario', '--epoch']);
  for (let i = 0; i < args.length; i += 2) {
    if (!allowed.has(args[i]) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error(`Invalid option ${args[i]}`);
    if (Object.hasOwn(options, args[i])) throw new Error(`Duplicate option ${args[i]}`);
    options[args[i]] = args[i + 1];
  }
  if (!options['--out']) throw new Error('--out is required');
  const profiles = { raptor: 'ford-raptor-2017.display.json', explorer: 'ford-explorer-st-2020.display.json' };
  const selected = options['--vehicle'] ?? 'raptor';
  if (!profiles[selected]) throw new Error('Vehicle must be raptor or explorer');
  const vehicle = await loadJson(resolve(root, 'simulation/vehicles', profiles[selected]));
  const track = await loadJson(resolve(root, 'simulation/tracks/oasis-test-track.json'));
  const config = { hz: Number(options['--hz'] ?? 100), duration_s: Number(options['--duration'] ?? 60),
    scenario: options['--scenario'] ?? 'nominal', epoch: options['--epoch'] ?? DEFAULT_EPOCH };
  // Validate before creating output files. Advancing a generator executes its validation.
  const generator = simulate(vehicle, track, config);
  let next = generator.next();
  const out = resolve(options['--out']);
  await mkdir(out, { recursive: false });
  const output = createWriteStream(resolve(out, 'events.ndjson'), { flags: 'wx' });
  const binary = createWriteStream(resolve(out, 'samples.bin'), { flags: 'wx' });
  let writeError;
  output.on('error', (error) => { writeError = error; });
  binary.on('error', (error) => { writeError = error; });
  let count = 0;
  let first;
  let last;
  let unavailable = 0;
  const segments = new Set();
  const digest = createHash('sha256');
  const binaryDigest = createHash('sha256');
  try {
    await Promise.all([once(output, 'open'), once(binary, 'open')]);
    const header = encodeBinaryHeader(config, Math.round(config.duration_s * config.hz));
    binaryDigest.update(header);
    if (!binary.write(header)) await once(binary, 'drain');
    while (!next.done) {
      const sample = next.value;
      first ??= sample;
      last = sample;
      count++;
      segments.add(sample.ground_truth.segment_id);
      unavailable += Object.values(sample.observations).filter((o) => o.quality === 'unavailable').length;
      const line = `${JSON.stringify(sample)}\n`;
      digest.update(line);
      if (!output.write(line)) await once(output, 'drain');
      const bytes = encodeBinarySample(sample);
      binaryDigest.update(bytes);
      if (!binary.write(bytes)) await once(binary, 'drain');
      if (writeError) throw writeError;
      next = generator.next();
    }
    output.end();
    binary.end();
    await Promise.all([once(output, 'finish'), once(binary, 'finish')]);
  } catch (error) {
    output.destroy();
    binary.destroy();
    throw error;
  }
  const outputs = {
    'sample-layout.json': JSON.stringify(SAMPLE_LAYOUT, null, 2),
    'vehicle.voxels.json': JSON.stringify(voxelVehicle(vehicle)),
    'scene.usda': exportUsd(vehicle, track),
    'preview.svg': exportPreview(vehicle, track),
  };
  const hashes = { 'events.ndjson': digest.digest('hex'), 'samples.bin': binaryDigest.digest('hex') };
  for (const [name, value] of Object.entries(outputs)) {
    await writeFile(resolve(out, name), value, { flag: 'wx' });
    hashes[name] = createHash('sha256').update(value).digest('hex');
  }
  const run = {
    schema_version: 'darbot-tuner.simulation-run/1.0', run_id: first.run_id, status: 'completed',
    event_schema_version: EVENT_VERSION, product: 'Darbot Tuner', platform: 'OBD-BOT',
    provenance: { kind: 'simulated', model: 'kinematic-bicycle-v1', validated_against_real_vehicle: false,
      neural_inference_executed: false, hardware_acceleration_executed: false, external_provider_executed: false,
      vehicle_io_executed: false },
    config, sample_count: count, generated_duration_s: count / config.hz,
    first_observed_at: first.observed_at, last_observed_at: last.observed_at,
    segments_observed: [...segments], unavailable_observations: unavailable,
    vehicle: { id: vehicle.id, fidelity: vehicle.fidelity }, track: { id: track.id, fidelity: track.fidelity },
    artifacts: hashes,
    notes: ['Unpaced offline generation: configured Hz is simulated sample timing, not measured real-time throughput.',
      'Ground truth belongs only to the simplified kinematic model. No OEM raw camera/radar/LiDAR stream is generated.',
      'USD geometry is a static import asset. Omniverse, Gemini and GPU runtimes were not invoked.'],
  };
  await writeFile(resolve(out, 'run.json'), `${JSON.stringify(run, null, 2)}\n`, { flag: 'wx' });
  // Read the manifest back before reporting completed output.
  JSON.parse(await readFile(resolve(out, 'run.json'), 'utf8'));
  console.log(JSON.stringify({ status: 'completed', output_directory: out, sample_count: count,
    provenance: 'simulated', artifacts: Object.keys(hashes), manifest: 'run.json' }, null, 2));
}

main().catch((error) => { console.error(`Simulation failed: ${error.message}`); process.exitCode = 1; });
