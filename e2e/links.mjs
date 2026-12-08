// End-to-end for links whose target changed (PR 10). Same words, another URL: the link is marked like a changed word, and a
// click (or tap, or Enter) opens a small box with what the URL was and is. Real browser, fake GitHub.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startFake, LINKS_NEW } from '../test/fake-github.js';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const fake = await startFake();
const srv = spawn('node', ['server.js'], { cwd: root, env: { ...process.env, PORT: 0, GITHUB_TOKEN: 't', GITHUB_API_URL: `http://127.0.0.1:${fake.port}` } });
const PORT = await new Promise((r) => srv.stdout.on('data', (d) => { const m = /running at http:\/\/localhost:(\d+)/.exec(String(d)); if (m) r(Number(m[1])); })); // port 0: a free one, so suites can run at once
const browser = await chromium.launch();
const errors = [];
let ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
let page;
let failed = false;
let nfail = 0;
const step = async (name, fn) => { try { await fn(); console.log('ok   ' + name); } catch (e) { failed = true; console.log('FAIL ' + name + '\n     ' + e.message.split('\n').slice(0, 8).join(' | ')); await page?.screenshot({ path: path.join(root, 'e2e', `fail-links-${++nfail}.png`) }).catch(() => {}); } };
const R = (fn, arg) => page.evaluate(fn, arg);
const URL10 = `http://127.0.0.1:${PORT}/github.com/acme/docs/pull/10/changes?file=docs/links.md`;

async function open(merge = 'on') {
  await page?.close();
  page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((m) => { try { localStorage.setItem('rico:merge', m); } catch { /* ignore */ } }, merge);
  await page.goto(URL10);
  // loaded, with the old file drawn in (the reworded paragraph is merged or shown twice)
  await page.waitForFunction(() => document.querySelector('#doc .wmerge, #doc .rm'), null, { timeout: 10000 });
}
const link = (text) => page.locator('#doc a', { hasText: text }).filter({ hasNot: page.locator('xpath=ancestor::*[contains(@class,"rm")]') }).last();
const pop = () => page.locator('.lpop');
const links = () => R(() => [...document.querySelectorAll('#doc a')].filter((a) => !a.closest('.rm')).map((a) => ({ t: a.textContent, chg: a.classList.contains('lchg'), old: a.dataset.lold ?? null })));

try {
  await step('a link that goes somewhere new is marked like a changed word; one whose target is the same is not', async () => {
    await open();
    const l = Object.fromEntries((await links()).map((x) => [x.t, x]));
    assert.equal(l['setup guide'].chg, true);
    assert.equal(l['setup guide'].old, 'https://docs.example.com/v1/setup');
    assert.equal(l['architecture overview'].chg, true); // the words changed too: both are marked
    assert.equal(l['runbook'].chg, true);
    assert.equal(l['rollback plan'].chg, true); // a link put around words that were already there
    assert.equal(l['rollback plan'].old, '');
    assert.equal(l['status page'].chg, false);
    assert.equal(l['the top'].chg, true); // a link to a heading of this file that now points at another one
    assert.equal(l['the top'].old, '#release-notes');
  });

  await step('same words, new URL: one merged paragraph, not a red copy above an identical green one', async () => {
    const twins = await R(() => [...document.querySelectorAll('#doc .rm:not(.away)')].map((e) => e.textContent.trim().slice(0, 30)));
    assert.deepEqual(twins, []);
    const merged = await R(() => [...document.querySelectorAll('#doc .wmerge')].map((e) => e.textContent.trim().slice(0, 12)));
    assert.ok(merged.includes('See the setu') && merged.includes('Full runbook') && merged.includes('Read the dep'), merged.join('|'));
  });

  await step('a reference definition that changed marks the link that uses it, far away, without calling the paragraph changed', async () => {
    const q = await R(() => { const a = [...document.querySelectorAll('#doc a')].find((x) => x.textContent === 'support channel'); return { chg: a.classList.contains('lchg'), old: a.dataset.lold, block: a.closest('[data-l]').className }; });
    assert.equal(q.chg, true);
    assert.equal(q.old, 'https://chat.example.com/support-old');
    assert.match(q.block, /\bout\b/); // still outside the diff: a comment there is still a file-level one
    assert.doesNotMatch(q.block, /\bchg\b/);
  });

  await step('a click opens the box: the URL diff, and the old and new targets as real links; the page does not navigate', async () => {
    const before = page.url();
    await link('setup guide').click();
    await pop().waitFor();
    assert.equal(await pop().locator('.lp-d del').innerText(), 'v1');
    assert.equal(await pop().locator('.lp-d ins').innerText(), 'v2');
    assert.equal(await pop().locator('.lp-row.now a').getAttribute('href'), 'https://docs.example.com/v2/setup');
    assert.equal(await pop().locator('.lp-row.now a').getAttribute('target'), '_blank');
    assert.equal(await pop().locator('.lp-row.was a').getAttribute('href'), 'https://docs.example.com/v1/setup');
    assert.equal(page.url(), before);
    assert.equal(ctx.pages().length, 1); // no new tab either
    // under the link, not over it
    const [a, b] = await Promise.all([link('setup guide').boundingBox(), pop().boundingBox()]);
    assert.ok(b.y >= a.y + a.height - 1, `box top ${b.y} under link bottom ${a.y + a.height}`);
    assert.equal(await R(() => document.getElementById('doc').textContent.includes('v1/setup')), false); // not part of the document's text
  });

  await step('the box closes: a click outside, Escape, the same link again, another changed link, and the file being redrawn', async () => {
    await page.mouse.click(5, 450); // outside
    assert.equal(await pop().count(), 0);
    await link('setup guide').click();
    await pop().waitFor();
    await page.keyboard.press('Escape');
    assert.equal(await pop().count(), 0);
    await link('setup guide').click();
    await pop().waitFor();
    await link('setup guide').click();
    assert.equal(await pop().count(), 0);
    await link('runbook').click();
    await pop().waitFor();
    await link('setup guide').click(); // another one (above it: the box covers what is below): still one box, about the new link
    assert.equal(await pop().count(), 1);
    assert.equal(await pop().locator('.lp-row.now a').getAttribute('href'), 'https://docs.example.com/v2/setup');
    await page.click('.file-card[data-path="docs/links.md"] button[data-mode="source"]');
    assert.equal(await pop().count(), 0);
    await page.click('.file-card[data-path="docs/links.md"] button[data-mode="rendered"]');
    await page.waitForFunction(() => document.querySelector('#doc a.lchg'));
    await link('runbook').click();
    await pop().waitFor();
  });

  await step('a long URL: the diff wraps inside the box, the links are cut to one line, and the box stays in the text column', async () => {
    await page.keyboard.press('Escape');
    await link('runbook').click();
    await pop().waitFor();
    const g = await R(() => { const b = document.querySelector('.lpop').getBoundingClientRect(); const d = document.getElementById('doc').getBoundingClientRect(); const rows = [...document.querySelectorAll('.lpop .lp-row a')].map((a) => a.getBoundingClientRect().height); return { b: { l: b.left, r: b.right }, d: { l: d.left, r: d.right }, rows }; });
    assert.ok(g.b.l >= g.d.l - 1 && g.b.r <= g.d.r + 1, JSON.stringify(g));
    for (const h of g.rows) assert.ok(h < 24, 'one line: ' + h);
    assert.deepEqual(await pop().locator('.lp-d del').allInnerTexts(), ['2025', 'v3']);
    await pop().screenshot({ path: path.join(root, 'e2e', 'links-long.png') });
    await page.keyboard.press('Escape');
  });

  await step('a link added around words that were there says so, with only where it goes now', async () => {
    await link('rollback plan').click();
    await pop().waitFor();
    assert.match(await pop().locator('.lp-h').first().innerText(), /Link added/);
    assert.equal(await pop().locator('.lp-row.was').count(), 0);
    assert.equal(await pop().locator('.lp-d').count(), 0);
    await page.keyboard.press('Escape');
  });

  await step('keyboard: Enter on the link opens the box with focus in it; Escape gives focus back to the link', async () => {
    await link('setup guide').focus();
    await page.keyboard.press('Enter');
    await pop().waitFor();
    assert.equal(await R(() => !!document.activeElement.closest('.lpop')), true);
    await page.keyboard.press('Escape');
    assert.equal(await pop().count(), 0);
    assert.equal(await R(() => document.activeElement.textContent), 'setup guide');
  });

  await step('the box closes when its link is hidden from the keyboard: Source diff, or the file folded', async () => {
    await link('setup guide').click();
    await pop().waitFor();
    await page.focus('.file-card[data-path="docs/links.md"] button[data-mode="source"]');
    await page.keyboard.press('Space'); // no click anywhere: only the switch
    await page.waitForFunction(() => document.querySelector('.file-card[data-path="docs/links.md"]').classList.contains('src'));
    assert.equal(await pop().count(), 0);
    await page.focus('.file-card[data-path="docs/links.md"] button[data-mode="rendered"]');
    await page.keyboard.press('Space');
    await page.waitForFunction(() => document.querySelector('#doc a.lchg'));
    await link('setup guide').click();
    await pop().waitFor();
    await page.focus('.file-card[data-path="docs/links.md"] .chev');
    await page.keyboard.press('Enter'); // folds the file
    await page.waitForFunction(() => document.querySelector('.file-card[data-path="docs/links.md"]').classList.contains('collapsed'));
    await page.waitForFunction(() => !document.querySelector('.lpop'));
    await page.focus('.file-card[data-path="docs/links.md"] .chev');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => !document.querySelector('.file-card[data-path="docs/links.md"]').classList.contains('collapsed'));
  });

  await step('the box stays under its link when the text above it grows', async () => {
    await link('setup guide').click();
    await pop().waitFor();
    await R(() => { const d = document.createElement('div'); d.id = 'grow'; d.style.height = '160px'; document.querySelector('#doc').prepend(d); }); // as an image above it loading
    await page.waitForFunction(() => { const a = [...document.querySelectorAll('#doc a.lchg')].find((x) => x.textContent === 'setup guide' && !x.closest('.rm')).getClientRects(); const b = document.querySelector('.lpop')?.getBoundingClientRect(); return b && Math.abs(b.top - (a[a.length - 1].bottom + 6)) < 2; });
    await R(() => document.getElementById('grow').remove());
    await page.keyboard.press('Escape');
  });

  await step('a link to a heading that changed: the box shows both, and the new one is followed in the page', async () => {
    await R(() => scrollTo(0, document.body.scrollHeight));
    await link('the top').click();
    await pop().waitFor();
    assert.equal(await pop().locator('.lp-row.was .lp-u').innerText(), '#release-notes'); // no such heading any more: shown, not a link
    assert.equal(await pop().locator('.lp-row.was a').count(), 0);
    const now = pop().locator('.lp-row.now a');
    assert.equal(await now.getAttribute('href'), '#release-links');
    await now.click();
    assert.equal(await pop().count(), 0);
    await page.waitForFunction(() => { const h = document.querySelector('#doc [data-slug="release-links"]'); const r = h.getBoundingClientRect(); return r.top >= 0 && r.top < 300; });
    assert.match(page.url(), /release-links/); // the address names the heading, as any link to one does
  });

  await step('selecting text with the mouse is not a click on the link: no box', async () => {
    const a = await link('architecture overview').boundingBox();
    const p = await page.locator('#doc p.wmerge', { hasText: 'The service is described' }).boundingBox();
    await page.mouse.move(p.x + 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(a.x + a.width - 4, a.y + a.height / 2, { steps: 6 });
    await page.mouse.up();
    assert.ok(await R(() => !window.getSelection().isCollapsed));
    assert.equal(await pop().count(), 0);
    await R(() => window.getSelection().removeAllRanges());
  });

  await step('with merged words off, the green paragraph still marks the link (the red one stays: that is that mode)', async () => {
    await open('off');
    const l = Object.fromEntries((await links()).map((x) => [x.t, x]));
    assert.equal(l['setup guide'].chg, true);
    await link('setup guide').click();
    await pop().waitFor();
    assert.equal(await pop().locator('.lp-d ins').innerText(), 'v2');
  });

  await step('since your review: a link that moved since then is marked, and the box says what it was at your review', async () => {
    const REV = 'fe10fe10fe10fe';
    fake.state.contents.set(`${REV}:docs/links.md`, LINKS_NEW.replace('v2/setup', 'v1.5/setup').replace('payments-support', 'support-mid'));
    fake.state.reviews10 = [{ id: 11, user: { login: 'me' }, commit_id: REV, submitted_at: '2026-12-02T12:00:00Z', state: 'COMMENTED' }];
    fake.state.version++;
    await open();
    await page.waitForFunction(() => document.querySelector('#doc a.lsince'), null, { timeout: 10000 });
    const s = await R(() => [...document.querySelectorAll('#doc a.lsince')].map((a) => [a.textContent, a.dataset.lsold]));
    assert.deepEqual(s, [['support channel', 'https://chat.example.com/support-mid'], ['setup guide', 'https://docs.example.com/v1.5/setup']]);
    assert.equal(await R(() => [...document.querySelectorAll('#doc [data-l].since')].some((e) => e.textContent.startsWith('See the setup guide'))), true); // the paragraph counts as changed since
    assert.equal(await R(() => [...document.querySelectorAll('#doc [data-l].since')].some((e) => e.textContent.startsWith('Full runbook'))), false); // the same since then
    await link('setup guide').click();
    await pop().waitFor();
    const heads = await pop().locator('.lp-h').allInnerTexts();
    assert.ok(heads.some((h) => /this PR/.test(h)) && heads.some((h) => /since your review/.test(h)), heads.join('|'));
    assert.equal(await pop().locator('.lp-row.then a').getAttribute('href'), 'https://docs.example.com/v1.5/setup');
    await page.keyboard.press('Escape');
    // Clean draws no change marks: a link that moved since then is a plain link there, and a click on it is a click on a link
    await page.click('.file-card[data-path="docs/links.md"] button[data-mode="clean"]');
    await page.waitForFunction(() => document.querySelector('.file-card[data-path="docs/links.md"]').classList.contains('clean'));
    const deco = await R(() => { const a = [...document.querySelectorAll('#doc a')].find((x) => x.textContent === 'support channel'); const cs = getComputedStyle(a); return { since: a.classList.contains('lsince'), color: cs.textDecorationColor, fg: cs.color }; });
    assert.equal(deco.color, deco.fg, JSON.stringify(deco)); // its underline is the link's own colour, not the since-amber
    await R(() => { window.__prevented = null; addEventListener('click', (e) => { if (e.target.closest?.('a')) { window.__prevented = e.defaultPrevented; e.preventDefault(); } }, { once: true }); });
    await link('support channel').click();
    assert.equal(await R(() => window.__prevented), false); // not taken over by the box
    assert.equal(await pop().count(), 0);
    await page.click('.file-card[data-path="docs/links.md"] button[data-mode="rendered"]');
    fake.state.reviews10 = [];
    fake.state.version++;
  });

  await step('phone: a tap opens the box inside the screen, and a tap elsewhere closes it', async () => {
    await page.close();
    page = null;
    await ctx.close();
    ctx = await browser.newContext({ ...devices['iPhone 13'] });
    await open();
    await link('runbook').tap();
    await pop().waitFor();
    const b = await pop().boundingBox();
    const vw = await R(() => innerWidth);
    assert.ok(b.x >= 4 && b.x + b.width <= vw - 4, JSON.stringify(b));
    await page.screenshot({ path: path.join(root, 'e2e', 'links-phone.png') });
    await page.locator('#doc p', { hasText: 'Intro filler one' }).tap();
    assert.equal(await pop().count(), 0);
  });

  await step('no page errors', async () => { assert.deepEqual(errors, []); });
} finally {
  await browser.close();
  srv.kill();
  await fake.close();
}
if (failed) process.exit(1);
