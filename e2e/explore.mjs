// End-to-end for the Explore page: its pull requests are saved in the app (public/explore/, src/explore.js), so a signed-out
// visitor opens each of them, every file and picture, without one request to GitHub. Real browser, the real Worker
// (scripts/local-worker.mjs), and a stand-in for GitHub that answers nothing and counts whoever asks.
//   EXPLORE_SNAPSHOT=off node e2e/explore.mjs   shows what this guards against: every step that opens a pull request fails
import http from 'node:http';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startLocalWorker } from '../scripts/local-worker.mjs';
import { EXPLORE } from '../public/explore/index.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const github = []; // every request that reached "GitHub"
const fake = http.createServer((req, res) => { github.push(req.url); res.writeHead(500, { 'Content-Type': 'application/json' }); res.end('{"message":"GitHub is not part of this test"}'); });
await new Promise((r) => fake.listen(0, '127.0.0.1', r));
const srv = await startLocalWorker({ env: { GITHUB_API_URL: `http://127.0.0.1:${fake.address().port}`, ...(process.env.EXPLORE_SNAPSHOT ? { EXPLORE_SNAPSHOT: process.env.EXPLORE_SNAPSHOT } : {}) } });
const browser = await chromium.launch();
const errors = [];
let page;
let failed = false;
let nfail = 0;
const step = async (name, fn) => { try { await fn(); console.log('ok   ' + name); } catch (e) { failed = true; console.log('FAIL ' + name + '\n     ' + e.message.split('\n').slice(0, 8).join(' | ')); await page?.screenshot({ path: path.join(root, 'e2e', `fail-explore-${++nfail}.png`) }).catch(() => {}); } };
const R = (fn, arg) => page.evaluate(fn, arg);
const hrefOf = (p) => `/github.com/${p.owner}/${p.repo}/pull/${p.number}/changes`;

async function fresh(viewport = { width: 1400, height: 900 }, phone = false) {
  await page?.context().close();
  page = await (await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch: phone, isMobile: phone })).newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  // a D2 icon is not GitHub's and not part of the saved copy: answered here, so the suite needs no internet
  await page.route(/\/api\/icon\?/, (route) => route.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8" fill="#e00"/></svg>' }));
}
/** Open a pull request and everything in it: every file (the unchanged ones a review flow adds too) and every picture. */
async function openAll(href) {
  await page.goto(srv.origin + href);
  await page.waitForFunction(() => (window.__rico?.state.pr && document.querySelector('#doc [data-l]')) || document.querySelector('#status.err'), null, { timeout: 30000 });
  assert.equal(await page.textContent('#status'), '', 'the pull request loads');
  for (let pass = 0; pass < 6; pass++) {
    await page.waitForTimeout(400); // (the neighbours of a spec are looked for once the first files are in)
    const left = await R(async () => { const V = window.__rico.views; for (const v of [...V.values()]) if (!v.loaded) await window.__rico.openFile(v.file.filename); return [...V.values()].filter((v) => !v.loaded).length; });
    if (!left) break;
    assert.ok(pass < 5, 'every file loads');
  }
  return R(async () => {
    const imgs = [...document.querySelectorAll('#cards img')].filter((i) => (i.getAttribute('src') || '').startsWith('/api/raw'));
    for (const img of imgs) img.loading = 'eager';
    await Promise.all(imgs.map((img) => (img.complete ? null : new Promise((r) => { img.addEventListener('load', r, { once: true }); img.addEventListener('error', r, { once: true }); }))));
    const V = [...window.__rico.views.values()];
    return { files: V.length, empty: V.filter((v) => !v.doc.querySelector('[data-l]')).map((v) => v.file.filename), pictures: imgs.length, broken: imgs.filter((i) => !i.naturalWidth).map((i) => i.getAttribute('src')), threads: document.querySelectorAll('#cards .thread').length, status: document.querySelector('#status').textContent };
  });
}

try {
  await fresh();
  await step('Explore lists the saved pull requests, each with a line on what to look at', async () => {
    await page.goto(srv.origin + '/explore');
    await page.waitForSelector('#explore-list li a');
    assert.deepEqual(await page.$$eval('#explore-list li a', (as) => as.map((a) => a.getAttribute('href'))), EXPLORE.map(hrefOf));
    assert.ok(EXPLORE.length >= 5);
    const rows = await page.$$eval('#explore-list li', (lis) => lis.map((li) => ({ title: li.querySelector('.sg-title').textContent, note: li.querySelector('.sg-note')?.textContent || '', meta: li.querySelector('.sg-meta').textContent })));
    for (const [i, p] of EXPLORE.entries()) {
      assert.equal(rows[i].title, p.title);
      assert.equal(rows[i].note, p.note);
      assert.ok(rows[i].note.length > 20, 'a note');
      assert.match(rows[i].meta, new RegExp(`${p.owner}/${p.repo}#${p.number}`));
    }
    assert.equal(github.length, 0);
    await page.screenshot({ path: path.join(root, 'e2e', 'explore.png') });
  });

  let pictures = 0;
  let threads = 0;
  for (const p of EXPLORE) {
    await step(`${p.owner}/${p.repo}#${p.number} opens from the saved copy: every file and picture, and GitHub is never asked`, async () => {
      await fresh();
      const before = github.length;
      const got = await openAll(hrefOf(p));
      assert.equal(github.length - before, 0, `asked GitHub for ${github.slice(before).join(', ')}`);
      assert.deepEqual(got.empty, [], 'no file is drawn empty');
      assert.deepEqual(got.broken, [], 'no picture is broken');
      assert.equal(got.status, '');
      assert.equal(await page.textContent('#pr-title'), p.title);
      pictures += got.pictures;
      threads += got.threads;
      // it says it is a saved copy, with a way to the live one
      assert.match(await page.textContent('#saved-note'), /^Saved copy from .*\d{4}.*not shown\. Sign in to read it live and comment\.$/);
      assert.match(await page.getAttribute('#saved-note a', 'href'), /^\/auth\/login\?return=/);
      assert.match(await page.textContent('#who'), /Preview · read-only/);
      // the page's poll for new comments, and a forced one: answered "nothing new" by the app
      await R(() => window.__rico.refreshComments(true));
      assert.equal(github.length - before, 0, 'the poll asks GitHub nothing either');
      assert.equal(await page.isVisible('#stale'), false);
    });
  }
  await step('between them they show pictures and review threads (the saved copy is not only text)', async () => {
    assert.ok(pictures >= 2, `pictures: ${pictures}`);
    assert.ok(threads >= 10, `threads: ${threads}`);
  });

  await step('on a phone the saved-copy line wraps inside the header, and the Explore notes wrap inside their rows', async () => {
    await fresh({ width: 390, height: 780 }, true);
    await page.goto(srv.origin + '/explore');
    await page.waitForSelector('#explore-list li a');
    const rows = await page.$$eval('#explore-list .sg-note', (ns) => ns.map((n) => { const r = n.getBoundingClientRect(); const li = n.closest('li').getBoundingClientRect(); return { inside: r.left >= li.left && r.right <= li.right + 0.5, lines: Math.round(r.height / parseFloat(getComputedStyle(n).lineHeight)) }; }));
    assert.ok(rows.every((r) => r.inside), JSON.stringify(rows));
    assert.ok(rows.some((r) => r.lines > 1), 'a note longer than the row wraps (it is not cut off)');
    await page.screenshot({ path: path.join(root, 'e2e', 'explore-phone.png') });
    const first = EXPLORE.find((p) => p.note) || EXPLORE[0];
    await page.goto(srv.origin + hrefOf(first));
    await page.waitForSelector('#saved-note:not([hidden])', { timeout: 30000 });
    const box = await R(() => { const r = document.querySelector('#saved-note').getBoundingClientRect(); return { l: r.left, r: r.right, w: innerWidth, sw: document.documentElement.scrollWidth }; });
    assert.ok(box.l >= 0 && box.r <= box.w, JSON.stringify(box));
    await page.screenshot({ path: path.join(root, 'e2e', 'explore-phone-pr.png') });
  });

  await step('the start page, signed out: the formats Rico reads, and a notebook that opens from the saved copy', async () => {
    await fresh();
    await page.goto(srv.origin + '/');
    await page.waitForSelector('.beyond', { state: 'visible' });
    assert.match(await page.textContent('#landing-h'), /rich diff/i);
    assert.deepEqual(await page.$$eval('.formats li', (l) => l.map((x) => x.textContent)), ['Markdown', 'AsciiDoc', 'Jupyter notebooks', 'HTML pages', 'D2, Mermaid & Graphviz', 'Math', 'Pictures']);
    const saved = new Set(EXPLORE.map(hrefOf));
    const href = await page.getAttribute('.shot-cap a', 'href');
    assert.ok(saved.has(href), `${href} is not a saved pull request`);
    const pic = await R(async () => { const i = document.querySelector('.shot'); if (!i.complete) await new Promise((r) => { i.onload = i.onerror = r; }); return { ok: i.naturalWidth === 2000, alt: i.alt.length, w: Math.round(i.getBoundingClientRect().width) }; });
    assert.ok(pic.ok && pic.alt > 40 && pic.w > 300, JSON.stringify(pic));
    const before = github.length;
    await page.click('.shot-cap a');
    await page.waitForFunction(() => window.__rico?.state.pr && document.querySelector('#doc [data-l]'), null, { timeout: 30000 });
    assert.equal(github.length - before, 0);
    await fresh();
    await page.goto(srv.origin + '/');
    await page.waitForSelector('.beyond', { state: 'visible' });
    await page.screenshot({ path: path.join(root, 'e2e', 'landing.png'), fullPage: true });
  });

  await step('the start page on a phone: nothing wider than the screen, the chips wrap', async () => {
    await fresh({ width: 390, height: 780 }, true);
    await page.goto(srv.origin + '/');
    await page.waitForSelector('.beyond', { state: 'visible' });
    const m = await R(() => {
      const box = (sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { l: r.left, r: r.right }; };
      const chips = [...document.querySelectorAll('.formats li')].map((e) => e.getBoundingClientRect());
      return { w: innerWidth, sw: document.documentElement.scrollWidth, beyond: box('.beyond'), shot: box('.shot'), rows: new Set(chips.map((c) => Math.round(c.top))).size, chipsOut: chips.some((c) => c.left < 0 || c.right > innerWidth) };
    });
    assert.ok(m.sw <= m.w, `the page scrolls sideways: ${JSON.stringify(m)}`);
    assert.ok(m.beyond.l >= 0 && m.beyond.r <= m.w && m.shot.l >= 0 && m.shot.r <= m.w, JSON.stringify(m));
    assert.ok(m.rows > 1 && !m.chipsOut, JSON.stringify(m));
    await page.screenshot({ path: path.join(root, 'e2e', 'landing-phone.png'), fullPage: true });
  });

  await step('a pull request that is not saved still goes to GitHub, and is not called a saved copy', async () => {
    await fresh();
    const before = github.length;
    await page.goto(`${srv.origin}/github.com/${EXPLORE[0].owner}/${EXPLORE[0].repo}/pull/999999`);
    await page.waitForSelector('#status.err');
    assert.ok(github.length > before, 'GitHub was asked');
    assert.equal(await page.isVisible('#saved-note'), false);
  });

  await step('no page errors', async () => { assert.deepEqual(errors, []); });
} finally {
  await browser.close();
  await srv.close();
  await new Promise((r) => { fake.closeAllConnections?.(); fake.close(r); });
}
if (failed) process.exit(1);
