// Runs the browser suites (every e2e/*.mjs but this one) side by side, slowest first, and prints each suite's output whole
// when it finishes. Each suite has its own fake GitHub, server on a free port, and Chromium.
//   node e2e/all.mjs                    every suite
//   node e2e/all.mjs mobile code        only these
//   node e2e/all.mjs --except run       all but these
// E2E_JOBS sets how many run at once (default: half the cores, at most 4). The suites are timing-sensitive: a busy CPU
// can fail a step that passes alone, so E2E_JOBS=1 is the run to trust when one fails here.
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const SLOW = ['run', 'mobile', 'code', 'clean', 'commit']; // started first, so the long ones do not finish last
const found = readdirSync(dir).filter((f) => f.endsWith('.mjs') && f !== 'all.mjs').map((f) => f.slice(0, -4));
const ALL = [...SLOW.filter((s) => found.includes(s)), ...found.filter((s) => !SLOW.includes(s)).sort()];
const args = process.argv.slice(2).map((s) => s.replace(/\.mjs$/, ''));
const except = args[0] === '--except';
const named = except ? args.slice(1) : args;
const unknown = named.filter((s) => !found.includes(s));
if (unknown.length) { console.error(`no such suite: ${unknown.join(', ')} (have: ${ALL.join(', ')})`); process.exit(2); }
const suites = except ? ALL.filter((s) => !named.includes(s)) : named.length ? named : ALL;
const jobs = Math.max(1, Number(process.env.E2E_JOBS) || Math.min(4, Math.floor(os.availableParallelism() / 2)));

const t0 = Date.now();
const results = [];
const queue = [...suites];
async function worker() {
  for (let name; (name = queue.shift());) {
    const start = Date.now();
    const out = [];
    const child = spawn(process.execPath, [path.join(dir, `${name}.mjs`)], { stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', (d) => out.push(d));
    child.stderr.on('data', (d) => out.push(d));
    const code = await new Promise((r) => child.on('close', (c, sig) => r(c ?? sig)));
    const secs = ((Date.now() - start) / 1000).toFixed(1);
    process.stdout.write(`\n=== ${name} (${secs}s) ${code === 0 ? 'passed' : `FAILED (${code})`}\n${Buffer.concat(out)}`);
    results.push({ name, code });
  }
}
await Promise.all(Array.from({ length: Math.min(jobs, suites.length) }, worker));

const failed = results.filter((r) => r.code !== 0);
console.log(`\n${results.length - failed.length}/${results.length} suites passed in ${((Date.now() - t0) / 1000).toFixed(1)}s (${jobs} at a time)`);
if (failed.length) { console.log(`failed: ${failed.map((r) => r.name).join(', ')}`); process.exit(1); }
