// End-to-end for fixes found in review of the stage branch (PRs 12 and 13 of the fake GitHub). Each step reproduces one bug:
// - a code block that only gained lines, in a file with no removed line anywhere, marks those lines (it was drawn all green);
// - the button that switches an edited code block's diff sits on that block, not on a removed block placed above it;
// - an image in a removed block of a file that moved to another folder is read from the old folder, at the base commit;
// - files near the screen load when a file that was loading (opened from the tree, say) has finished: they used to wait for
//   the reader to scroll them out of range and back;
// - a link to lines (?lines=) does not pull the page back to them once the reader has started reading elsewhere;
// - a comment outside the diff that quotes a word found earlier in the file ("left", "A") is drawn on the line it names, on
//   that word there (not on the first block with the word, nor on the "A" of "A2").
// Real browser, fake GitHub.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startFake, BASE12 } from '../test/fake-github.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const fake = await startFake();
const PORT = 6500 + Math.floor(Math.random() * 300);
const srv = spawn('node', ['server.js'], { cwd: root, env: { ...process.env, PORT, GITHUB_TOKEN: 't', GITHUB_API_URL: `http://127.0.0.1:${fake.port}` } });
await new Promise((r) => srv.stdout.on('data', (d) => String(d).includes('running') && r()));
const browser = await chromium.launch();
const errors = [];
const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
let page;
let failed = false;
let nfail = 0;
const step = async (name, fn) => { try { await fn(); console.log('ok   ' + name); } catch (e) { failed = true; console.log('FAIL ' + name + '\n     ' + e.message.split('\n').slice(0, 8).join(' | ')); await page?.screenshot({ path: path.join(root, 'e2e', `fail-fixes-${++nfail}.png`) }).catch(() => {}); } };
const R = (fn, arg) => page.evaluate(fn, arg);
const pr = (n, q = '') => `http://127.0.0.1:${PORT}/github.com/acme/docs/pull/${n}/changes${q}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function open(url, before) {
  await page?.close();
  page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => { try { localStorage.setItem('rico:merge', 'on'); localStorage.setItem('rico:code', 'lines'); } catch { /* ignore */ } });
  if (before) await before(page);
  await page.goto(url);
}
const loaded = (p) => R((p) => !!window.__rico?.views.get(p)?.loaded, p);
const waitLoaded = (p, timeout = 10000) => page.waitForFunction((p) => window.__rico?.views.get(p)?.loaded, p, { timeout });
const card = (p) => `.file-card[data-path="${p}"]`;

try {
  await step('a code block that only gained lines, in a file that removes nothing, marks those lines and not the whole block', async () => {
    await open(pr(12, '?file=docs/grow.md'));
    await waitLoaded('docs/grow.md');
    const rows = await R(() => [...document.querySelectorAll('.file-card[data-path="docs/grow.md"] pre code > span')].map((s) => s.className + ' ' + s.textContent.trim()));
    assert.deepEqual(rows, ['cadd npm run lint', 'cadd npm test']);
    const pre = await R(() => { const p = document.querySelector('.file-card[data-path="docs/grow.md"] pre'); return { merged: p.matches('.cmerge') || !!p.querySelector(':scope > code.cmerge'), bg: getComputedStyle(p).backgroundColor }; });
    assert.equal(pre.merged, true); // drawn as rows in one block, not one green block
    assert.notEqual(pre.bg, 'rgb(218, 251, 225)'); // (the added-block green)
    await page.locator('.file-card[data-path="docs/grow.md"] pre').screenshot({ path: path.join(root, 'e2e', 'fixes-grow.png') });
  });

  await step('the code-diff button sits on its own block, also when a removed paragraph is placed right above that block', async () => {
    await waitLoaded('docs/order.md');
    const at = await R(() => [...document.querySelectorAll('.file-card[data-path="docs/order.md"] .cmode-at')].map((a) => a.nextElementSibling?.tagName + ' ' + (a.nextElementSibling?.className || '')));
    assert.equal(at.length, 1);
    assert.match(at[0], /^PRE /);
    assert.equal(await R(() => document.querySelector('.file-card[data-path="docs/order.md"] .rm p')?.textContent), 'This paragraph goes away.');
  });

  await step('a moved file: the image of a removed block is read from the old folder, at the base commit', async () => {
    await waitLoaded('docs/guide.md');
    const src = await R(() => document.querySelector('.file-card[data-path="docs/guide.md"] .rm img')?.getAttribute('src'));
    assert.ok(src, 'the removed image is drawn');
    const q = new URLSearchParams(src.split('?')[1]);
    assert.equal(q.get('path'), 'docs/old/img/a.png');
    assert.equal(q.get('ref'), BASE12);
  });

  await step('a comment outside the diff that quotes a word found earlier in the file is on the line its header names', async () => {
    // Rico posts these on the file, as **`path` L8** and the quote (quiver#6: "left" and "A" on L195 were drawn far above it)
    const at = (id, line, quote) => ({ id, pr: 12, path: 'docs/far.md', subject_type: 'file', side: 'RIGHT', line: 1, original_line: 1, author_association: 'OWNER', user: { login: 'alice', avatar_url: '' }, created_at: '2026-12-15T10:00:00Z', html_url: '', body: `**\`docs/far.md\` L${line}**\n\n> ${quote}\n\nNote ${id}.` });
    fake.state.comments.push(at(1201, 8, 'left'), at(1202, 8, 'A'), at(1203, 9, 'left'), at(1204, 4, 'left'));
    fake.state.version++;
    await open(pr(12, '?file=docs/far.md'));
    await waitLoaded('docs/far.md');
    await page.waitForFunction(() => window.__rico.views.get('docs/far.md').marginItems.length === 4);
    const got = await R(() => Object.fromEntries(window.__rico.views.get('docs/far.md').marginItems.map((it) => {
      const b = it.blocks[0];
      const r = it.ranges[0];
      if (!r) return [it.th.id, [b.dataset.l, null]];
      const pre = document.createRange();
      pre.setStart(b, 0);
      pre.setEnd(r.startContainer, r.startOffset);
      const before = pre.toString();
      const text = b.textContent;
      return [it.th.id, [b.dataset.l, r.toString(), before.split('\n').length, JSON.stringify(text[before.length + r.toString().length] || '')]]; // block (markdown-it's map: lines 8 to 10 are 7-10), words, line in block, the character after
    })));
    assert.deepEqual(got, {
      1201: ['7-10', 'left', 1, '"."'], // "quarantined and left." on L8, not "can be left alone" (L4)
      1202: ['7-10', 'A', 1, '"\\n"'], // the word "A" that ends L8, not the "A" of "A2" that starts it, nor "A node" (L4)
      1203: ['7-10', 'left', 2, '" "'], // "has left is gone" on L9
      1204: ['3-4', 'left', 1, '" "'], // and on L4, still L4
    });
    await page.locator(card('docs/far.md')).screenshot({ path: path.join(root, 'e2e', 'fixes-far.png') });
  });

  await step('files near the screen load once a file that was loading has finished, without another scroll', async () => {
    let release;
    const held = new Promise((r) => { release = r; });
    await open(pr(13), (p) => p.route((u) => u.pathname === '/api/file' && u.searchParams.get('path') === 'docs/p10.md', async (route) => { await held; await route.continue(); }));
    for (let i = 1; i <= 8; i++) await waitLoaded(`docs/p0${i}.md`);
    assert.equal(await loaded('docs/p09.md'), false); // far below: not loaded yet
    await R(() => { window.__opening = window.__rico.openFile('docs/p10.md'); }); // its file is held back
    await page.waitForFunction(() => !!window.__rico.views.get('docs/p10.md').loading);
    await R(() => document.querySelector('.file-card[data-path="docs/p09.md"]').scrollIntoView({ block: 'start' })); // p09 is near now, while p10 loads
    await sleep(500);
    release();
    await R(() => window.__opening);
    await waitLoaded('docs/p09.md', 4000);
  });

  await step('a link to lines does not pull the page back to them when the reader has scrolled before their file arrived', async () => {
    let release;
    const held = new Promise((r) => { release = r; });
    await open(pr(13, '?file=docs/p05.md&lines=61'), (p) => p.route((u) => u.pathname === '/api/file' && u.searchParams.get('path') === 'docs/p05.md', async (route) => { await held; await route.continue(); }));
    await waitLoaded('docs/p01.md');
    await page.mouse.move(700, 500);
    await page.mouse.wheel(0, 300); // reading the first page while the linked one is still coming
    await sleep(300);
    release();
    await waitLoaded('docs/p05.md');
    await page.waitForFunction(() => document.querySelector('[data-l].linked'));
    await sleep(800);
    const inView = await R(() => { const r = document.querySelector('[data-l].linked').getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; });
    assert.equal(inView, false, 'the page jumped to the linked lines');
    assert.equal(await R(() => document.querySelector('[data-l].linked').textContent.trim().slice(0, 22)), 'Page 05, paragraph 30:'); // still marked
  });

  await step('a link to lines, left alone, is scrolled to', async () => {
    await open(pr(13, '?file=docs/p05.md&lines=61'));
    await waitLoaded('docs/p05.md');
    await page.waitForFunction(() => { const e = document.querySelector('[data-l].linked'); if (!e) return false; const r = e.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }, null, { timeout: 8000 });
  });

  await step('no page errors', async () => { assert.deepEqual(errors, []); });
} finally {
  await browser.close();
  srv.kill();
  await fake.close();
}
if (failed) process.exit(1);
