#!/usr/bin/env node
// Save the Explore page's pull requests into the app, so that opening one asks GitHub for nothing (see src/explore.js).
//
// How: the real app is opened in a headless browser, signed out, against the real Worker (scripts/local-worker.mjs), and
// every file of each pull request is opened. Whatever the page read on the way is what gets saved: the same requests a
// visitor's page makes, with the answers the Worker's preview mode gives. Nothing here knows which files, folders or
// pictures a page needs, so a change to the app is picked up by running this again.
//
//   npm run explore:snapshot              # the pull requests of scripts/explore-picks.json
//   GITHUB_TOKEN=... npm run explore:snapshot
//
// Needs `npm install` (Playwright's Chromium) and a GitHub token (GITHUB_TOKEN, GH_TOKEN or `gh auth token`): about twenty
// requests a pull request, more than GitHub allows without one. Writes public/explore/ and replaces what was there; commit it.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { startLocalWorker } from './local-worker.mjs';
import { readKey } from '../src/explore.js';
import { parsePrRef } from '../public/lib.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(root, 'public', 'explore');
const picks = JSON.parse(fs.readFileSync(path.join(root, 'scripts', 'explore-picks.json'), 'utf8'));

function token() {
  let t = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (!t) { try { t = execFileSync('gh', ['auth', 'token'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { /* no gh */ } }
  if (!t) throw new Error('No GitHub token. Set GITHUB_TOKEN (or GH_TOKEN), or run `gh auth login`.');
  return t;
}

// ---- what the page reads -------------------------------------------------------------------------------------------------
const reads = new Map(); // key -> { body: Buffer, type, status }
const problems = [];
const KEEP_MISSING = new Set(['file', 'dir', 'raw']); // "there is no such file" is an answer too: saved, it is not asked again
const srv = await startLocalWorker({
  env: { PREVIEW_TOKEN: token(), EXPLORE_SNAPSHOT: 'off', ...(process.env.GITHUB_API_URL ? { GITHUB_API_URL: process.env.GITHUB_API_URL } : {}) }, // off: read GitHub, not the last snapshot
  async tap(request, response) {
    const url = new URL(request.url);
    const key = request.method === 'GET' ? readKey(url) : null;
    if (!key) return;
    const kind = key.slice(0, key.indexOf(' '));
    if (response.status === 200 || (response.status === 404 && KEEP_MISSING.has(kind))) {
      reads.set(key, { body: Buffer.from(await response.arrayBuffer()), type: response.headers.get('Content-Type') || 'application/octet-stream', status: response.status });
    } else {
      problems.push(`${response.status} for ${url.pathname}${url.search}: ${(await response.text()).slice(0, 200)}`);
    }
  },
});

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const browser = await chromium.launch();
const quiet = async (page) => { // nothing asked for, for a while
  for (let still = 0; still < 6;) { await page.waitForTimeout(250); still = srv.busy() ? 0 : still + 1; }
};

const list = [];
try {
  for (const pick of picks) {
    const ref = parsePrRef(pick.ref);
    if (!ref) throw new Error(`explore-picks.json: "${pick.ref}" is not a pull request (owner/repo#123)`);
    const before = reads.size;
    const page = await (await browser.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${srv.origin}/github.com/${ref.owner}/${ref.repo}/pull/${ref.number}/changes`);
    await page.waitForFunction(() => window.__rico?.state.pr || /\S/.test(document.querySelector('#status.err')?.textContent || ''), null, { timeout: 90000 });
    const failed = await page.evaluate(() => (window.__rico.state.pr ? '' : document.querySelector('#status').textContent));
    if (failed) throw new Error(`${pick.ref}: ${failed}`);
    await quiet(page);
    // every file, the unchanged ones a review flow puts beside them included (they are found after the first files have loaded)
    for (let pass = 0; pass < 6; pass++) {
      const left = await page.evaluate(async () => {
        const R = window.__rico;
        for (const v of [...R.views.values()]) if (!v.loaded) await R.openFile(v.file.filename);
        return [...R.views.values()].filter((v) => !v.loaded).map((v) => v.file.filename);
      });
      await quiet(page);
      if (!left.length && !(await page.evaluate(() => [...window.__rico.views.values()].some((v) => !v.loaded)))) break;
      if (pass === 5) throw new Error(`${pick.ref}: could not load ${left.join(', ')}`);
    }
    // pictures load when they come near the screen, and not at all inside a closed <details>: ask for them all now
    await page.evaluate(async () => {
      const imgs = [...document.querySelectorAll('#cards img')];
      for (const img of imgs) img.loading = 'eager';
      await Promise.all(imgs.map((img) => (img.complete ? null : new Promise((r) => { img.addEventListener('load', r, { once: true }); img.addEventListener('error', r, { once: true }); setTimeout(r, 15000); }))));
    });
    await quiet(page);
    if (errors.length) throw new Error(`${pick.ref}: the page threw: ${errors[0]}`);
    const key = readKey(new URL(`${srv.origin}/api/pr?ref=${encodeURIComponent(`${ref.owner}/${ref.repo}#${ref.number}`)}`));
    const pr = JSON.parse(reads.get(key).body.toString('utf8'));
    if (pr.isPrivate) throw new Error(`${pick.ref} is in a private repository: only public pull requests can be saved`);
    list.push({ pick, key, pr });
    console.log(`${pick.ref}: ${reads.size - before} reads  (${pr.files.length} files shown, ${pr.comments.length + pr.prComments.length} comments)  ${pr.title}`);
    await page.context().close();
  }
} finally {
  await browser.close();
  await srv.close();
}
if (problems.length) {
  console.error('GitHub did not answer everything, so nothing was written:\n  ' + problems.join('\n  '));
  process.exit(1);
}

// ---- write public/explore/ -----------------------------------------------------------------------------------------------
const savedAt = new Date().toISOString();
for (const { key, pr } of list) { // the page says it is a saved copy, and from when
  const r = reads.get(key);
  r.body = Buffer.from(JSON.stringify({ ...pr, snapshot: { at: savedAt } }));
}
const blobName = (body) => crypto.createHash('sha256').update(body).digest('hex').slice(0, 20);
const manifest = {};
const blobs = new Map();
for (const key of [...reads.keys()].sort()) {
  const r = reads.get(key);
  const blob = blobName(r.body);
  blobs.set(blob, r.body);
  manifest[key] = { blob, type: r.type, ...(r.status === 200 ? {} : { status: r.status }) };
}
const HEAD = '// Generated by `npm run explore:snapshot` (scripts/snapshot-explore.mjs). Do not edit.\n';
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'blob'), { recursive: true });
for (const [name, body] of blobs) fs.writeFileSync(path.join(OUT, 'blob', `${name}.bin`), body);
// what the Worker answers from: each read by name (src/explore.js: readKey) -> the file that holds its answer
fs.writeFileSync(path.join(OUT, 'manifest.js'), `${HEAD}export const SNAPSHOT = ${JSON.stringify({ savedAt, reads: manifest }, null, 2)};\n`);
// what the Explore page lists (public/suggest.js)
const state = (pr) => (pr.merged ? 'MERGED' : pr.state === 'closed' ? 'CLOSED' : 'OPEN');
const items = list.map(({ pick, pr }) => ({ owner: pr.owner, repo: pr.repo, number: pr.number, title: pr.title, state: state(pr), draft: !!pr.draft, author: pr.author || null, note: pick.note || '' }));
fs.writeFileSync(path.join(OUT, 'index.js'), `${HEAD}export const EXPLORE = ${JSON.stringify(items, null, 2)};\n`);
const bytes = [...blobs.values()].reduce((n, b) => n + b.length, 0);
console.log(`public/explore/: ${list.length} pull requests, ${reads.size} reads in ${blobs.size} files, ${(bytes / 1024).toFixed(0)} KB`);
