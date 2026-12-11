// Loading a PR asks GitHub for everything at once: the load takes as long as the slowest call, not the sum of them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGithub } from '../src/github.js';

function fakeGithub({ missing = false } = {}) {
  const seen = { calls: 0, open: 0, peak: 0 };
  const fetch = async (url, opts = {}) => {
    seen.calls++; seen.open++; seen.peak = Math.max(seen.peak, seen.open);
    await new Promise((r) => setTimeout(r, 20));
    seen.open--;
    const p = new URL(String(url)).pathname;
    if (missing) return Response.json({ message: 'Not Found' }, { status: 404 });
    if (p === '/graphql') {
      return JSON.parse(opts.body).query.includes('reviewThreads')
        ? Response.json({ data: { viewer: { login: 'me' }, repository: { pullRequest: { id: 'P', reviews: { nodes: [] }, reviewThreads: { pageInfo: { hasNextPage: false }, nodes: [] } } } } })
        : Response.json({ data: { repository: { pullRequest: { id: 'P', files: { pageInfo: { hasNextPage: false }, nodes: [{ path: 'a.md', viewerViewedState: 'VIEWED' }] } } } } });
    }
    if (/\/pulls\/1$/.test(p)) return Response.json({ title: 'T', head: { sha: 'a'.repeat(40), ref: 'h' }, base: { sha: 'b'.repeat(40), ref: 'main', repo: {} }, user: { login: 'u' } });
    if (p.includes('/compare/')) return Response.json({ merge_base_commit: { sha: 'c'.repeat(40) } });
    if (p.endsWith('/files')) return Response.json([{ filename: 'a.md', status: 'modified', additions: 1, deletions: 1, patch: '@@ -1 +1 @@\n-a\n+b' }]);
    return Response.json([]);
  };
  return { seen, fetch };
}

async function loadPr(gh) {
  const real = globalThis.fetch;
  globalThis.fetch = gh.fetch;
  try {
    return await createGithub({ getToken: () => 't' }).route('GET', new URL('https://x/api/pr?ref=o/r%231'), async () => ({}));
  } finally { globalThis.fetch = real; }
}

test('/api/pr: the GitHub calls run together, and the result is the same', async () => {
  const gh = fakeGithub();
  const res = await loadPr(gh);
  assert.equal(res.status, 200);
  const pr = await res.json();
  assert.equal(pr.baseSha, 'c'.repeat(40), 'the merge base, read once the pull is known');
  assert.equal(pr.files.length, 1);
  assert.deepEqual(pr.viewedFiles, { 'a.md': 'VIEWED' });
  assert.equal(pr.viewer, 'me');
  assert.ok(gh.seen.peak >= 6, `only the merge base waits for the pull (peak ${gh.seen.peak} of ${gh.seen.calls} calls)`);
});

test('/api/pr: a pull request that is missing is still reported as that', async () => {
  const res = await loadPr(fakeGithub({ missing: true }));
  assert.equal(res.status, 404);
  assert.match((await res.json()).error, /Not Found/);
});

test('/api/file: a file at a full commit sha may be kept by the browser for good; at a short sha it is not cached', async () => {
  const real = globalThis.fetch;
  globalThis.fetch = async () => new Response('# hi');
  try {
    const gh = createGithub({ getToken: () => 't' });
    const at = (ref) => gh.route('GET', new URL(`https://x/api/file?owner=o&repo=r&path=a.md&ref=${ref}`), async () => ({}));
    const full = await at('a'.repeat(40));
    assert.equal(full.headers.get('Cache-Control'), 'private, max-age=31536000, immutable');
    assert.equal(full.headers.get('Vary'), 'Cookie', 'another session in the same browser does not get it');
    assert.equal((await at('abc1234')).headers.get('Cache-Control'), 'no-store', 'a short sha could come to name another commit');
  } finally { globalThis.fetch = real; }
});

test('index.html preloads every module the app imports, so none waits for app.js to name it', async () => {
  const fs = await import('node:fs');
  const dir = new URL('../public/', import.meta.url);
  const html = fs.readFileSync(new URL('index.html', dir), 'utf8');
  const preloaded = new Set([...html.matchAll(/rel="modulepreload" href="\/([\w/-]+\.js)"/g)].map((m) => m[1]));
  const need = new Set(['app.js']);
  for (const f of need) for (const m of fs.readFileSync(new URL(f, dir), 'utf8').matchAll(/^import [^;]*? from '\.\/([\w/-]+\.js)';/gms)) need.add(m[1]); // (a module in a folder, explore/index.js, imports nothing)
  assert.deepEqual([...need].filter((f) => !preloaded.has(f)), []);
});
