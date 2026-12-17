// The Explore page's pull requests, saved in the app (src/explore.js, public/explore/): a signed-out read of one is answered
// from the saved copy and GitHub is not asked. Runs the Worker in-process; any request that leaves for GitHub is counted.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import worker from '../src/worker.js';
import { seal } from '../src/session.js';
import { readKey, savedRead, isSaved } from '../src/explore.js';
import { SNAPSHOT } from '../public/explore/manifest.js';
import { EXPLORE } from '../public/explore/index.js';
import { ASSETS } from '../scripts/local-worker.mjs';

const blobDir = new URL('../public/explore/blob/', import.meta.url);
const blob = (name) => fs.readFileSync(new URL(`${name}.bin`, blobDir));
const savedPr = (p) => JSON.parse(blob(SNAPSHOT.reads[`pr ${p.owner}/${p.repo}#${p.number}`.toLowerCase()].blob).toString('utf8'));

const env = { GITHUB_CLIENT_ID: 'cid', GITHUB_CLIENT_SECRET: 'csecret', SESSION_SECRET: 'sekrit', ASSETS };
const ORIGIN = 'https://rico.example.dev';
const req = (p, init = {}) => new Request(ORIGIN + p, init);
const github = []; // every request that left for GitHub
const realFetch = globalThis.fetch;
globalThis.fetch = async (url) => { github.push(String(url)); return Response.json({ message: 'Not Found' }, { status: 404 }); };
test.after(() => { globalThis.fetch = realFetch; });
const asked = async (fn) => { const n = github.length; const out = await fn(); return { out, calls: github.length - n }; };

const first = EXPLORE[0];
const pr = savedPr(first);
const fileQuery = (p, file, ref) => '?' + new URLSearchParams({ owner: p.owner, repo: p.repo, path: file, ref });

test('the saved copy is whole: every pick of scripts/explore-picks.json, each with its page and the head version of every file it shows', () => {
  const picks = JSON.parse(fs.readFileSync(new URL('../scripts/explore-picks.json', import.meta.url), 'utf8'));
  assert.deepEqual(EXPLORE.map((p) => `${p.owner}/${p.repo}#${p.number}`), picks.map((p) => p.ref), 'a pick was added or dropped without `npm run explore:snapshot`');
  assert.deepEqual(EXPLORE.map((p) => p.note), picks.map((p) => p.note));
  assert.ok(!Number.isNaN(Date.parse(SNAPSHOT.savedAt)));
  for (const p of EXPLORE) {
    assert.ok(isSaved(p.owner, p.repo, p.number), `${p.owner}/${p.repo}#${p.number} is listed but not saved`);
    assert.ok(p.title && p.note, 'each has its title and a line on what to look at');
    const saved = savedPr(p);
    assert.match(saved.headSha, /^[0-9a-f]{40}$/);
    assert.equal(saved.snapshot.at, SNAPSHOT.savedAt, 'the page can say it is a saved copy, and from when');
    for (const f of saved.files) assert.ok(Object.hasOwn(SNAPSHOT.reads, readKey(new URL(`${ORIGIN}/api/file${fileQuery(saved, f.filename, saved.headSha)}`))), `${f.filename} of #${p.number} is not saved`);
  }
  const used = new Set(Object.values(SNAPSHOT.reads).map((r) => r.blob + '.bin'));
  assert.deepEqual(fs.readdirSync(blobDir).sort(), [...used].sort(), 'every answer has its file, and no file is left over');
});

test('the start page links only to saved pull requests, and every picture it shows is there', () => {
  const html = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const links = [...html.matchAll(/href="\/github\.com\/([\w.-]+)\/([\w.-]+)\/pull\/(\d+)\/changes"/g)];
  assert.ok(links.length >= 1, 'the notebook under the picture');
  for (const [href, owner, repo, number] of links) assert.ok(isSaved(owner, repo, Number(number)), `${href} is on the start page but not saved: it would ask GitHub, and meet its rate limit`);
  const pictures = [...html.matchAll(/src="(\/img\/[\w.-]+)"/g)].map((m) => m[1]);
  assert.ok(pictures.length >= 1);
  for (const src of pictures) assert.ok(fs.existsSync(new URL('../public' + src, import.meta.url)), `${src} is missing`);
  for (const m of html.matchAll(/<img class="shot[^>]*>|<img src="\/img\/[^>]*>/g)) assert.match(m[0], /alt="[^"]{20,}"/, 'a picture of the page says what it shows');
});

test('the saved copy is what a signed-out visitor is shown: public, and nothing of whoever recorded it', () => {
  for (const p of EXPLORE) {
    const saved = savedPr(p);
    assert.equal(saved.isPrivate, false);
    assert.equal(saved.viewer, null);
    assert.equal(saved.viewerBaseline, null);
    assert.equal(saved.viewedFiles, null);
    assert.equal(saved.pendingReview, null);
    for (const c of [...saved.comments, ...saved.prComments]) assert.ok(!c.canUpdate && !c.canDelete && !c.pending, `comment ${c.id} carries a permission`);
  }
});

test('signed out, a saved pull request is answered from the app: the page, a file, a folder and the poll, without GitHub', async () => {
  const { out, calls } = await asked(() => worker.fetch(req('/api/pr?ref=' + encodeURIComponent(`${first.owner}/${first.repo}#${first.number}`)), env));
  assert.equal(out.status, 200);
  assert.equal(calls, 0);
  assert.equal(out.headers.get('Content-Type'), 'application/json');
  assert.equal(out.headers.get('Cache-Control'), 'public, max-age=60');
  assert.equal(out.headers.get('Vary'), 'Cookie', 'signed in, the same address is the live pull request');
  assert.equal(out.headers.get('X-Rico-Saved'), SNAPSHOT.savedAt, 'an answer from the saved copy says so (for whoever is looking at the network)');
  assert.match(out.headers.get('Content-Security-Policy'), /default-src 'self'/, 'the app-wide headers are still added');
  assert.deepEqual(await out.json(), pr);

  const f = pr.files[0];
  const file = await asked(() => worker.fetch(req('/api/file' + fileQuery(pr, f.filename, pr.headSha)), env));
  assert.equal(file.calls, 0);
  assert.equal(file.out.status, 200);
  assert.equal(file.out.headers.get('Content-Type'), 'text/plain; charset=utf-8');
  assert.equal(file.out.headers.get('Cache-Control'), 'public, max-age=31536000, immutable', 'a file at a commit never changes');
  assert.ok((await file.out.text()).length > 0);

  const dirKey = Object.keys(SNAPSHOT.reads).find((k) => k.startsWith('dir '));
  const [, repoAt, dir] = /^dir (\S+) (.+)$/.exec(dirKey);
  const [slug, ref] = repoAt.split('@');
  const listing = await asked(() => worker.fetch(req('/api/dir?' + new URLSearchParams({ owner: slug.split('/')[0], repo: slug.split('/')[1], path: dir + '/', ref })), env));
  assert.equal(listing.calls, 0);
  assert.ok(Array.isArray(await listing.out.json()), 'a folder, asked for with or without its trailing slash');

  const poll = await asked(() => worker.fetch(req('/api/comments?' + new URLSearchParams({ owner: pr.owner, repo: pr.repo, number: pr.number, etags: '{}' })), env));
  assert.equal(poll.calls, 0);
  assert.deepEqual(await poll.out.json(), { unchanged: true, etags: {} });
});

test('the same pull request under another spelling is the same saved one: its link, capitals in the owner', async () => {
  for (const ref of [`https://github.com/${first.owner}/${first.repo}/pull/${first.number}`, `${first.owner.toUpperCase()}/${first.repo}#${first.number}`, `${first.owner}/${first.repo}/pull/${first.number}`]) {
    const { out, calls } = await asked(() => worker.fetch(req('/api/pr?ref=' + encodeURIComponent(ref)), env));
    assert.equal(out.status, 200, ref);
    assert.equal(calls, 0, ref);
  }
  const f = pr.files[0];
  const { out, calls } = await asked(() => worker.fetch(req('/api/file' + fileQuery({ owner: pr.owner.toUpperCase(), repo: pr.repo }, f.filename, pr.headSha.toUpperCase())), env));
  assert.equal(out.status, 200);
  assert.equal(calls, 0);
});

test('a saved picture keeps the headers a picture from GitHub is sent with', async () => {
  const key = Object.keys(SNAPSHOT.reads).find((k) => k.startsWith('raw '));
  assert.ok(key, 'one of them has a picture');
  const [, repoAt, file] = /^raw (\S+) (.+)$/.exec(key);
  const [slug, ref] = repoAt.split('@');
  const { out, calls } = await asked(() => worker.fetch(req('/api/raw?' + new URLSearchParams({ owner: slug.split('/')[0], repo: slug.split('/')[1], path: file, ref })), env));
  assert.equal(calls, 0);
  assert.equal(out.status, 200);
  assert.equal(out.headers.get('Content-Type'), SNAPSHOT.reads[key].type);
  assert.equal(out.headers.get('Content-Security-Policy'), "default-src 'none'; style-src 'unsafe-inline'", 'an SVG opened by itself runs nothing');
  assert.equal(out.headers.get('X-Frame-Options'), 'DENY');
  assert.equal(out.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.deepEqual(Buffer.from(await out.arrayBuffer()), blob(SNAPSHOT.reads[key].blob));
});

test('everything else still asks GitHub: signed in, the switch off, another pull request, another commit, a commit or branch', async () => {
  const prUrl = '/api/pr?ref=' + encodeURIComponent(`${first.owner}/${first.repo}#${first.number}`);
  const cookie = 'rico_session=' + (await seal(env.SESSION_SECRET, { t: 'gho_usertoken' }, 60000));
  assert.ok((await asked(() => worker.fetch(req(prUrl, { headers: { Cookie: cookie } }), env))).calls > 0, 'signed in: the live pull request, with their own token');
  assert.ok((await asked(() => worker.fetch(req(prUrl), { ...env, EXPLORE_SNAPSHOT: 'off' }))).calls > 0, 'EXPLORE_SNAPSHOT=off');
  assert.ok((await asked(() => worker.fetch(req('/api/pr?ref=' + encodeURIComponent(`${first.owner}/${first.repo}#999999`)), env))).calls > 0, 'a pull request that is not saved');
  const f = pr.files[0];
  assert.ok((await asked(() => worker.fetch(req('/api/file' + fileQuery(pr, f.filename, 'a'.repeat(40))), env))).calls > 0, 'a commit that is not saved');
  assert.ok((await asked(() => worker.fetch(req('/api/comments?' + new URLSearchParams({ owner: pr.owner, repo: pr.repo, number: 999999, etags: '{}' })), env))).calls > 0, "another pull request's poll");
  assert.equal(readKey(new URL(`${ORIGIN}/api/pr?ref=${first.owner}/${first.repo}@${pr.headSha}`)), null, 'a commit is not its pull request');
  assert.equal(readKey(new URL(`${ORIGIN}/api/pr?ref=${encodeURIComponent(`https://github.com/${first.owner}/${first.repo}/tree/main`)}`)), null, 'nor is a branch');
  const posted = await asked(() => worker.fetch(req('/api/comment', { method: 'POST', headers: { 'X-Rico': '1', 'Content-Type': 'application/json' }, body: '{}' }), env));
  assert.equal(posted.out.status, 401, 'signed out, nothing is posted: saved or not');
});

test('readKey: the name is the same however the request is spelled, and a malformed request has none', () => {
  const k = (q) => readKey(new URL(`${ORIGIN}${q}`));
  const sha = 'ABCDEF0123'.repeat(4);
  assert.equal(k(`/api/file?owner=Acme&repo=Docs&path=a/B.md&ref=${sha}`), `file acme/docs@${sha.toLowerCase()} a/B.md`, 'a path keeps its capitals');
  assert.equal(k(`/api/dir?owner=acme&repo=docs&path=specs/001//&ref=${sha}`), `dir acme/docs@${sha.toLowerCase()} specs/001`);
  assert.equal(k(`/api/file?owner=a%20b&repo=docs&path=a.md&ref=${sha}`), null);
  assert.equal(k(`/api/file?owner=..&repo=docs&path=a.md&ref=${sha}`), null);
  assert.equal(k('/api/file?owner=acme&repo=docs&path=a.md&ref=main'), null, 'a branch name is not a commit');
  assert.equal(k(`/api/file?owner=acme&repo=docs&ref=${sha}`), null);
  assert.equal(k('/api/me'), null);
  assert.equal(k('/api/suggest?text=x'), null);
});

test('savedRead: "no such file" is saved with its status; a file missing from the deploy is not answered with the app page', async () => {
  const snapshot = { savedAt: '2026-12-09T00:00:00.000Z', reads: { 'file acme/docs@aaaaaaa gone.md': { blob: 'x1', type: 'application/json', status: 404 }, 'file acme/docs@aaaaaaa here.md': { blob: 'x2', type: 'text/plain; charset=utf-8' }, 'pr acme/docs#7': { blob: 'x3', type: 'application/json' } } };
  const assets = { fetch: async (r) => (new URL(r.url).pathname === '/explore/blob/x1.bin' ? new Response('{"error":"GitHub: Not Found","signin":true}', { headers: { 'Content-Type': 'application/octet-stream' } }) : new Response('<!doctype html>the app', { headers: { 'Content-Type': 'text/html; charset=utf-8' } })) };
  const gone = await savedRead({ ASSETS: assets }, new URL(`${ORIGIN}/api/file?owner=acme&repo=docs&path=gone.md&ref=aaaaaaa`), snapshot);
  assert.equal(gone.status, 404);
  assert.equal(gone.headers.get('Cache-Control'), 'public, max-age=60');
  assert.equal((await gone.json()).signin, true);
  assert.equal(await savedRead({ ASSETS: assets }, new URL(`${ORIGIN}/api/file?owner=acme&repo=docs&path=here.md&ref=aaaaaaa`), snapshot), null, 'the single-page fallback is not a file: ask GitHub instead');
  const text = { fetch: async () => new Response('# hi', { headers: { 'Content-Type': 'application/octet-stream' } }) };
  const short = await savedRead({ ASSETS: text }, new URL(`${ORIGIN}/api/file?owner=acme&repo=docs&path=here.md&ref=aaaaaaa`), snapshot);
  assert.equal(short.headers.get('Cache-Control'), 'public, max-age=60', 'a short sha could come to name another commit: not kept for good');
  assert.equal(short.headers.get('Content-Type'), 'text/plain; charset=utf-8', "the saved answer's own type, not the static file's");
  assert.equal(await savedRead({}, new URL(`${ORIGIN}/api/pr?ref=acme/docs%237`), snapshot), null, 'no assets bound');
  assert.equal(await savedRead({ ASSETS: { fetch: async () => { throw new Error('boom'); } } }, new URL(`${ORIGIN}/api/pr?ref=acme/docs%237`), snapshot), null);
  assert.equal(await savedRead({ ASSETS: assets }, new URL(`${ORIGIN}/api/comments?owner=acme&repo=docs&sha=aaaaaaa`), snapshot), null, "a commit's poll is not a pull request's");
});
