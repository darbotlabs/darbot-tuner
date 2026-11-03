#!/usr/bin/env node
import { createWriteStream } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadJson, simulate } from './engine.mjs';
import { runRealtime } from './realtime.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const help = `Darbot Tuner / fobd — wall-clock paced synthetic reference runner
node tools/simulation/run-realtime.mjs --out <new-directory>
  [--vehicle raptor|explorer] [--duration 60] [--hz 20]
  [--scenario nominal|dropout|emergency-brake] [--max-lateness-ms 50]
  [--environment-ref reasoning-ranch-montana] [--timescale 1]
Always wall-clock paced. No acceleration, burst catch-up, vehicle I/O or network.
Excessive lateness stops the run and is recorded in run-realtime.json.`;

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes('--help')) { console.log(help); return; }
  const allowed = new Set(['--out', '--vehicle', '--duration', '--hz', '--scenario', '--max-lateness-ms', '--environment-ref', '--timescale']);
  const opts = {};
  for (let i = 0; i < args.length; i += 2) {
    if (!allowed.has(args[i]) || !args[i + 1] || args[i + 1].startsWith('--') || Object.hasOwn(opts, args[i])) {
      throw new Error(`Invalid option ${args[i]}`);
    }
    opts[args[i]] = args[i + 1];
  }
  if (!opts['--out']) throw new Error('--out is required');
  const profiles = { raptor: 'ford-raptor-2017.display.json', explorer: 'ford-explorer-st-2020.display.json' };
  const profile = profiles[opts['--vehicle'] ?? 'raptor'];
  if (!profile) throw new Error('Vehicle must be raptor or explorer');
  const vehicle = await loadJson(resolve(root, 'simulation/vehicles', profile));
  const track = await loadJson(resolve(root, 'simulation/tracks/oasis-test-track.json'));
  const config = { hz: Number(opts['--hz'] ?? 20), duration_s: Number(opts['--duration'] ?? 60),
    scenario: opts['--scenario'] ?? 'nominal', timescale: Number(opts['--timescale'] ?? 1),
    environment_ref: opts['--environment-ref'] ?? 'reasoning-ranch-montana' };
  if (opts['--max-lateness-ms'] !== undefined) config.max_lateness_ms = Number(opts['--max-lateness-ms']);
  if (config.timescale !== 1) throw new Error('Only --timescale 1 is supported');
  if (config.max_lateness_ms !== undefined && (!Number.isFinite(config.max_lateness_ms) || config.max_lateness_ms < 0 || config.max_lateness_ms > 10000)) {
    throw new Error('Invalid --max-lateness-ms');
  }
  // Fail invalid inputs before creating artifacts.
  const probe = simulate(vehicle, track, config); probe.next(); probe.return();
  const out = resolve(opts['--out']);
  await mkdir(out, { recursive: false });
  const stream = createWriteStream(resolve(out, 'events-realtime.ndjson'), { flags: 'wx', highWaterMark: 65536 });
  let sinkError;
  stream.on('error', (error) => { sinkError = error; });
  const hash = createHash('sha256');
  let report;
  try {
    await once(stream, 'open');
    report = await runRealtime(vehicle, track, config, {
      on_event: async (event) => {
        if (sinkError) throw sinkError;
        const line = `${JSON.stringify(event)}\n`;
        hash.update(line);
        if (!stream.write(line)) await once(stream, 'drain');
      },
    });
    stream.end();
    await once(stream, 'finish');
  } catch (error) {
    stream.destroy();
    await writeFile(resolve(out, 'run-realtime.json'), JSON.stringify({ status: 'failed', error: error.message,
      provenance: 'simulated', mode: 'wall_clock_paced', timescale: 1 }, null, 2), { flag: 'wx' });
    throw error;
  }
  report.config = config;
  report.artifacts = { 'events-realtime.ndjson': hash.digest('hex') };
  await writeFile(resolve(out, 'run-realtime.json'), `${JSON.stringify(report, null, 2)}\n`, { flag: 'wx' });
  console.log(JSON.stringify({ output_directory: out, ...report }, null, 2));
  if (report.status !== 'completed') process.exitCode = 2;
}

main().catch((error) => { console.error(`Real-time simulation failed: ${error.message}`); process.exitCode = 1; });
