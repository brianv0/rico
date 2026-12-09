// End-to-end for the phone layer: a 390px-wide window with touch, the fake GitHub. The comments leave the margin: a rail of chips
// at the text's edge, one passage's threads on a full screen, replying and commenting from there. Writes e2e/mobile-*.png.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startFake } from '../test/fake-github.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const fake = await startFake();
const PORT = 5700 + Math.floor(Math.random() * 300);
const srv = spawn('node', ['server.js'], { cwd: root, env: { ...process.env, PORT, GITHUB_TOKEN: 't', GITHUB_API_URL: `http://127.0.0.1:${fake.port}` } });
await new Promise((r) => srv.stdout.on('data', (d) => String(d).includes('running') && r()));
const browser = await chromium.launch();
const errors = [];
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(e.message));
let failed = false;
const step = async (name, fn) => { try { await fn(); console.log('ok   ' + name); } catch (e) { failed = true; console.log('FAIL ' + name + '\n     ' + e.message.split('\n').slice(0, 8).join(' | ')); } };
const PLAN = '.file-card[data-path="docs/plan.md"]';
const ACT = '.file-card.m-active';
const shot = (n) => page.screenshot({ path: path.join(root, 'e2e', `mobile-${n}.png`) });

try {
  await page.goto(`http://127.0.0.1:${PORT}/github.com/acme/docs/7?file=docs/plan.md`);
  await page.waitForSelector('#cards .file-card[data-path="docs/plan.md"] .rico-doc [data-l]', { timeout: 10000 });
  await page.waitForSelector(`${PLAN} .m-chip`, { timeout: 10000 });

  await step('the gutter: bars are wide enough to tap, and a tap says what the bar means', async () => {
    const bar = page.locator(`${PLAN} .rico-bars i.chg`).first();
    assert.equal(await bar.evaluate((b) => b.offsetWidth), 5);
    await bar.scrollIntoViewIfNeeded();
    await page.waitForTimeout(500); // scrolling dismisses the tooltip, so let the page come to rest
    await bar.tap();
    await page.locator('#tip').waitFor({ state: 'visible', timeout: 3000 });
    assert.equal(await page.locator('#tip').innerText(), 'Changed in this pull request');
    await page.locator(`${PLAN} [data-l]`).first().tap();
    await page.waitForFunction(() => document.querySelector('#tip').hidden);
    await page.evaluate(() => scrollTo(0, 0));
  });
  await step('the margin is hidden and each passage with threads has a chip on the rail', async () => {
    assert.equal(await page.locator(`${PLAN} .rico-margin`).isVisible(), false);
    const chips = await page.$$eval(`${PLAN} .m-chip`, (cs) => cs.map((c) => ({ label: c.getAttribute('aria-label'), w: c.offsetWidth, h: c.offsetHeight, top: c.offsetTop })));
    assert.ok(chips.length >= 1, 'at least one chip');
    for (const c of chips) assert.ok(c.w >= 44 && c.h >= 36, `tap target ${c.w}x${c.h}`);
    const tops = chips.map((c) => c.top);
    for (let i = 1; i < tops.length; i++) assert.ok(tops[i] - tops[i - 1] >= 36, 'chips keep their gap');
    const overflow = await page.evaluate(() => Math.max(document.documentElement.scrollWidth, innerWidth) - 390);
    assert.ok(overflow <= 0, `no sideways scroll (${overflow}px over)`);
    await page.locator(`${PLAN} .m-chip`).first().evaluate((c) => c.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(300);
    await page.evaluate(() => scrollTo(0, 0));
    await shot('0-top');
    await page.locator(`${PLAN} .m-chip`).first().evaluate((c) => c.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(200);
    await shot('1-reading');
    await page.locator(`${PLAN} .file-header`).screenshot({ path: path.join(root, 'e2e', 'mobile-1b-header.png') });
  });

  await step('tapping a chip opens that passage on its own full screen, and Back returns', async () => {
    await page.locator(`${PLAN} .m-chip`).first().tap();
    const m = page.locator('.file-card.m-active .rico-margin');
    await m.waitFor({ state: 'visible' });
    const box = await m.boundingBox();
    assert.equal(Math.round(box.width), 390);
    assert.equal(Math.round(box.height), 844);
    assert.ok(await page.locator('.file-card.m-active .thread.m-show').count() >= 1);
    const other = await page.locator('.file-card.m-active .thread:not(.m-show)').evaluateAll((l) => l.every((e) => getComputedStyle(e).display === 'none'));
    assert.ok(other, 'other passages stay hidden');
    assert.match(await page.textContent(`${ACT} .m-sub`), /passage 1 of \d+/);
    assert.ok((await page.textContent(`${ACT} .m-quote`)).length > 10);
    await shot('2-threads');
    await page.locator(`${ACT} .m-back`).tap();
    await page.locator('.file-card.m-active').waitFor({ state: 'detached' });
    assert.equal(await page.locator(`${PLAN} .rico-margin`).isVisible(), false);
  });

  await step('the phone Back button closes the screen instead of leaving the page', async () => {
    await page.locator(`${PLAN} .m-chip`).first().tap();
    await page.locator('.file-card.m-active .rico-margin').waitFor({ state: 'visible' });
    await page.goBack();
    await page.locator('.file-card.m-active').waitFor({ state: 'detached' });
    assert.match(page.url(), /\/github\.com\/acme\/docs\/pull\/7/);
  });

  await step('Next and Previous step through the passages that have comments', async () => {
    const n = await page.locator(`${PLAN} .m-chip`).count();
    if (n < 2) return;
    await page.locator(`${PLAN} .m-chip`).first().tap();
    assert.equal(await page.locator(`${ACT} .m-nav`).first().isDisabled(), true);
    await page.locator(`${ACT} .m-nav`).nth(1).tap();
    assert.match(await page.textContent(`${ACT} .m-sub`), /passage 2 of/);
    await page.locator(`${ACT} .m-nav`).first().tap();
    assert.match(await page.textContent(`${ACT} .m-sub`), /passage 1 of/);
    await page.locator(`${ACT} .m-back`).tap();
  });

  await step('New comment on this passage opens the comment sheet over the screen, and posting shows it there', async () => {
    await page.locator(`${PLAN} .m-chip`).first().tap();
    const before = await page.locator('.file-card.m-active .thread.m-show').count();
    await page.locator(`${ACT} .m-new`).tap();
    const sheet = page.locator('#composer');
    await sheet.waitFor({ state: 'visible' });
    const b = await sheet.boundingBox();
    assert.equal(Math.round(b.x), 0);
    assert.equal(Math.round(b.width), 390);
    assert.ok(Math.round(b.y + b.height) >= 843, 'sheet sits at the bottom');
    await page.fill('#c-body', 'From the phone.');
    await page.waitForTimeout(800);
    await shot('3-compose');
    await page.locator('#c-add').tap();
    await page.waitForFunction((n) => document.querySelectorAll('.file-card.m-active .thread.m-show').length > n, before, { timeout: 8000 });
    assert.ok(await page.locator('.file-card.m-active').count() === 1, 'the screen stayed open');
    await shot('4-posted');
  });

  await step('the bottom bar stays at the bottom, and Files opens the changed files as a sheet', async () => {
    await page.locator(`${ACT} .m-back`).tap(); // leave the threads screen the last step left open
    await page.locator(ACT).waitFor({ state: 'detached' });
    const bar = await page.locator('#m-bar').boundingBox();
    assert.equal(Math.round(bar.y + bar.height), 844);
    assert.equal(await page.textContent('#m-steps-label'), 'Files');
    await page.locator('#m-steps').tap();
    const side = page.locator('#side');
    await side.waitFor({ state: 'visible' });
    const b = await side.boundingBox();
    assert.equal(Math.round(b.width), 390);
    assert.equal(Math.round(b.y + b.height), 844, 'rises from the bottom');
    assert.equal(await page.textContent('#m-sheet-title'), 'Changed files');
    await page.waitForTimeout(250);
    await shot('5-sheet');
    await page.locator('#files .tree-file', { hasText: 'complex.md' }).tap();
    await page.waitForFunction(() => !document.body.classList.contains('m-sheet'));
    assert.equal(await side.isVisible(), false);
  });

  await step('Finish review is a screen of its own, with Submit reachable', async () => {
    await page.locator('#m-finish').tap();
    const pop = page.locator('#review-pop');
    await pop.waitFor({ state: 'visible' });
    const b = await pop.boundingBox();
    assert.deepEqual([Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)], [0, 0, 390, 844]);
    const sb = await page.locator('#submit').boundingBox();
    assert.ok(sb.y + sb.height <= 844 && sb.y > 0, 'Submit is on screen');
    await shot('6-finish');
    await page.locator('#review-close').tap();
    await pop.waitFor({ state: 'hidden' });
  });

  const selectWords = (w) => page.evaluate(([card, words]) => {
    const doc = document.querySelector(`${card} .rico-doc`);
    const tw = document.createTreeWalker(doc, NodeFilter.SHOW_TEXT);
    for (let n; (n = tw.nextNode());) {
      const i = n.nodeValue.indexOf(words);
      if (i < 0) continue;
      n.parentElement.scrollIntoView({ block: 'center' });
      const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + words.length);
      const s = getSelection(); s.removeAllRanges(); s.addRange(r);
      return true;
    }
    return false;
  }, [PLAN, w]);
  const selectAcross = (from, to) => page.evaluate(([sel, a, b]) => {
    const find = (t) => { const w = document.createTreeWalker(document.querySelector(`${sel} .rico-doc`), NodeFilter.SHOW_TEXT); for (let n; (n = w.nextNode());) { const i = n.data.indexOf(t); if (i >= 0) return [n, i]; } return null; };
    const x = find(a), y = find(b);
    if (!x || !y) return false;
    const r = document.createRange(); r.setStart(x[0], x[1]); r.setEnd(y[0], y[1] + b.length);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    return true;
  }, [PLAN, from, to]);
  const selText = () => page.evaluate(() => getSelection().toString().replace(/\s+/g, ' ').trim());

  await step('selecting text docks a bar at the bottom: where, how many words, copy, comment. Nothing in it widens the selection', async () => {
    await page.goto(`http://127.0.0.1:${PORT}/github.com/acme/docs/7?file=docs/plan.md`);
    await page.waitForSelector(`${PLAN} .rico-doc [data-l]`, { timeout: 10000 });
    assert.ok(await selectWords('paragraph here'));
    const bar = page.locator('#selbar');
    await bar.waitFor({ state: 'visible', timeout: 4000 });
    const b = await bar.boundingBox();
    assert.equal(Math.round(b.x), 0);
    assert.equal(Math.round(b.width), 390);
    assert.equal(Math.round(b.y + b.height), 844, 'docked to the bottom');
    assert.match(await page.textContent('#sb-info'), /^Line \d+ · 2 words selected$/);
    assert.deepEqual(await page.$$eval('#selbar button', (bs) => bs.filter((b) => b.getClientRects().length).map((b) => b.id)), ['sb-copy', 'sb-clear', 'sb-comment', 'sb-suggest']);
    assert.equal(await selText(), 'paragraph here', 'the selection is the one that was made');
    for (const sel of ['#sb-comment', '#sb-suggest', '#sb-clear']) {
      const t = await page.locator(`#selbar ${sel}`).boundingBox();
      assert.ok(t.height >= 44, `${sel} is ${t.height}px tall`);
    }
    assert.equal(await page.locator('#sb-why').isVisible(), false); // a suggestion is possible here, so nothing to explain
    // where it is not (a selection across two hunks), the button is off, and with no hover to read why, the sheet says it
    assert.ok(await selectAcross('item two', 'const'));
    await page.waitForFunction(() => document.querySelector('#sb-suggest').disabled);
    assert.match(await page.innerText('#sb-why'), /^No suggested edit here: the selection runs from one part of the diff into another/);
    // outside the diff an edit can still be proposed (as a file comment), so the button is on
    assert.ok(await selectWords('Far away paragraph'));
    await page.waitForFunction(() => !document.querySelector('#sb-suggest').disabled && document.querySelector('#sb-why').hidden);
    assert.ok(await selectWords('paragraph here'));
    await page.waitForFunction(() => !document.querySelector('#sb-suggest').disabled && /^Line \d+ · 2 words/.test(document.querySelector('#sb-info').textContent));
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.locator('#sb-copy').tap();
    await page.waitForFunction(() => document.querySelector('#sb-copy').textContent === 'Copied');
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), await page.evaluate(() => getSelection().toString()));
    assert.ok(await page.locator('#selbar').isVisible(), 'the bar and selection stay');
    await shot('7-selection');
  });

  await step('Comment from the bar opens the sheet with the selection quoted; the bar steps aside', async () => {
    await selectWords('across two lines');
    await page.waitForFunction(() => /^Line \d+ · 3 words selected$/.test(document.querySelector('#sb-info').textContent)); // the bar has caught up
    await page.locator('#sb-comment').tap();
    await page.locator('#composer').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#selbar').isVisible(), false);
    assert.equal((await page.textContent('#c-quote')).trim(), 'across two lines', 'the words that were selected, no more');
    await page.evaluate(() => { document.documentElement.style.setProperty('--kb', '336px'); }); // as the keyboard would
    const bottom = await page.locator('#composer').evaluate((e) => e.getBoundingClientRect().bottom);
    assert.equal(Math.round(bottom), 844 - 336, 'the sheet stands on the keyboard');
    await page.evaluate(() => { document.documentElement.style.setProperty('--kb', '0px'); });
    await page.locator('#c-cancel').tap();
    await page.locator('#composer').waitFor({ state: 'hidden' });
  });

  await step('the cross clears the selection and the bar', async () => {
    await selectWords('item two');
    await page.waitForFunction(() => /^Line \d+ · 2 words selected$/.test(document.querySelector('#sb-info').textContent));
    await page.locator('#sb-clear').tap();
    await page.waitForFunction(() => document.querySelector('#selbar').hidden);
    assert.equal(await selText(), '');
  });

  await step('the Threads tab lists every thread by file; a tap goes to that passage; Back returns', async () => {
    await page.goto(`http://127.0.0.1:${PORT}/github.com/acme/docs/7?file=docs/plan.md`);
    await page.waitForSelector(`${PLAN} .m-chip`, { timeout: 10000 });
    await page.waitForFunction(() => !document.querySelector('#m-threads .Counter').hidden);
    await page.locator('#m-threads').tap();
    await page.locator('#m-inbox').waitFor({ state: 'visible' });
    const b = await page.locator('#m-inbox').boundingBox();
    assert.equal(Math.round(b.y + b.height), 844 - 64, 'sits above the bar, which stays');
    assert.ok(await page.locator('#m-bar').isVisible());
    const chips = await page.$$eval('.mi-chip', (c) => c.map((x) => x.textContent.replace(/\s+/g, ' ').trim()));
    assert.equal(chips.length, 4);
    assert.match(chips[1], /^Open \d+$/);
    const files = await page.$$eval('.mi-file strong', (c) => c.map((x) => x.textContent));
    assert.ok(files.includes('plan.md'));
    const edge = await page.$eval('#m-finish', (e) => e.getBoundingClientRect().right);
    assert.ok(edge <= 390, `the bar fits the screen (right edge ${edge})`);
    await shot('8-threads-list');
    assert.match(chips[3], /^All \d+$/);
    const right = await page.$$eval('.mi-chip', (c) => Math.max(...c.map((x) => x.getBoundingClientRect().right)));
    assert.ok(right <= 390, `the four filters fit the screen (right edge ${right})`);
    await page.locator('.mi-chip', { hasText: /^All/ }).tap();
    assert.ok(await page.locator('.mi-row').count() >= 1);
    await page.locator('.mi-chip', { hasText: /^Open/ }).tap();
    await page.locator('.mi-row', { hasText: 'Line' }).first().tap();
    await page.locator('.file-card.m-active .rico-margin').waitFor({ state: 'visible', timeout: 8000 });
    assert.equal(await page.locator('#m-inbox').isVisible(), false);
    assert.ok(await page.locator('.file-card.m-active .thread.m-show').count() >= 1);
    await page.goBack();
    await page.locator('.file-card.m-active').waitFor({ state: 'detached' });
    assert.match(page.url(), /\/github\.com\/acme\/docs\/pull\/7/);
  });

  await step('a thread in another file, from the list: the address names that file after closing; no dead Back', async () => {
    await page.goto(`http://127.0.0.1:${PORT}/github.com/acme/docs/7?file=docs/plan.md`);
    await page.waitForSelector(`${PLAN} .m-chip`, { timeout: 10000 });
    await page.waitForFunction(() => !document.querySelector('#m-threads .Counter').hidden);
    const depth = await page.evaluate(() => history.length);
    await page.locator('#m-threads').tap();
    await page.locator('.mi-row', { hasText: 'Why drop this paragraph' }).tap();
    await page.locator('.file-card.m-active .rico-margin').waitFor({ state: 'visible', timeout: 8000 });
    assert.match(await page.locator('.file-card.m-active').getAttribute('data-path'), /removed\.md$/);
    await page.locator('.file-card.m-active .m-back').tap();
    await page.locator('.file-card.m-active').waitFor({ state: 'detached' });
    await page.waitForFunction(() => /file=docs(%2F|\/)removed\.md/.test(location.search), null, { timeout: 3000 });
    assert.ok(await page.evaluate(() => history.length) <= depth + 1, 'no stacked entries');
    const top = await page.locator('.file-card[data-path="docs/removed.md"]').evaluate((e) => e.getBoundingClientRect().top);
    assert.ok(top < 844, `still at the file it jumped to (card top ${top})`);
  });

  await step('source diff: threads use the full width and the add-comment button is on screen', async () => {
    await page.goto(`http://127.0.0.1:${PORT}/github.com/acme/docs/7?file=docs/plan.md`);
    await page.waitForSelector(`${PLAN} .m-chip`, { timeout: 10000 });
    await page.locator(`${PLAN} .seg button[data-mode="source"]`).tap();
    await page.locator(`${PLAN} .thread-row .thread`).first().waitFor({ state: 'visible' });
    const w = await page.locator(`${PLAN} .thread-row .thread`).first().evaluate((e) => e.getBoundingClientRect().width);
    assert.ok(w >= 330, `thread is ${w}px wide`);
    await page.locator(`${PLAN} .d-row .d-num`).nth(2).tap();
    const plus = await page.locator(`${PLAN} .d-plus`).evaluateAll((l) => l.filter((b) => getComputedStyle(b).display !== 'none').map((b) => b.getBoundingClientRect().left));
    assert.ok(plus.length >= 1 && plus.every((x) => x >= 0), 'the plus is not clipped');
  });

  await step('dark theme: the selected filter chip stays readable', async () => {
    await page.goto(`http://127.0.0.1:${PORT}/github.com/acme/docs/7?file=docs/plan.md`);
    await page.waitForSelector(`${PLAN} .m-chip`, { timeout: 10000 });
    await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    await page.locator('#m-threads').tap();
    await page.locator('#m-inbox').waitFor({ state: 'visible' });
    const [fg, bg] = await page.$eval('.mi-chip[aria-pressed="true"]', (e) => { const c = getComputedStyle(e); return [c.color, c.backgroundColor]; });
    assert.notEqual(fg, bg, 'text differs from its background');
    await page.goBack();
  });

  await step('in a review flow the bar says which step, and the sheet lists the steps', async () => {
    await page.goto(`http://127.0.0.1:${PORT}/github.com/acme/docs/8`);
    await page.waitForFunction(() => window.__rico?.state.flow?.steps.length === 6, null, { timeout: 10000 });
    assert.match(await page.textContent('#m-steps-label'), /^Steps · 5 of 6$/);
    await page.locator('#m-steps').tap();
    await page.locator('#side').waitFor({ state: 'visible' });
    assert.equal(await page.textContent('#m-sheet-title'), 'Review steps');
    assert.ok(await page.locator('#files .tree-file.step').count() >= 5);
    await page.locator('#files .tree-file.step').first().tap();
    await page.waitForFunction(() => !document.body.classList.contains('m-sheet'));
    await page.locator('.file-card.m-active .file-next:not([hidden])').first().scrollIntoViewIfNeeded().catch(() => {});
    const over = await page.evaluate(() => [...document.querySelectorAll('.fp-foot .btn, .file-next .btn')].filter((b) => b.getBoundingClientRect().right > innerWidth + 1).map((b) => b.textContent));
    assert.deepEqual(over, [], 'verdict and Next buttons stay on screen');
    await shot('9-step-footer');
  });

  await step('Comment on this file: the header button opens the sheet; the thread gets a chip and a screen of its own, about no passage', async () => {
    await page.goto(`http://127.0.0.1:${PORT}/github.com/acme/docs/7?file=docs/plan.md`);
    await page.waitForSelector(`${PLAN} .m-chip`, { timeout: 10000 });
    const b = await page.locator(`${PLAN} .file-header .fcomment`).boundingBox();
    assert.ok(b.x + b.width <= 390, 'the button is on screen');
    await page.locator(`${PLAN} .fcomment`).tap();
    await page.locator('#composer').waitFor({ state: 'visible' });
    assert.equal(await page.textContent('#c-range'), 'Comment on this file, not on any of its lines');
    assert.equal(await page.locator('#c-quote').isVisible(), false);
    await shot('10-file-comment-sheet');
    await page.fill('#c-body', 'The whole plan needs an owner.');
    await page.locator('#c-add').tap();
    await page.waitForFunction(() => window.__rico.state.threads.some((t) => !t.local && t.fileLevel && /needs an owner/.test(t.msgs[0].body)), null, { timeout: 8000 });
    const chip = page.locator(`${PLAN} .m-chip[aria-label$="on this file"]`);
    await chip.waitFor();
    await chip.tap();
    await page.locator(`${ACT} .rico-margin`).waitFor({ state: 'visible' });
    assert.equal(await page.textContent(`${ACT} .m-title`), 'Comments on this file');
    assert.equal(await page.locator(`${ACT} .m-quote`).isVisible(), false, 'it quotes no passage');
    assert.match(await page.textContent(`${ACT} .thread.m-show`), /On the file[\s\S]*needs an owner/);
    assert.match(await page.textContent(`${ACT} .m-new`), /New comment on this file/);
    await shot('11-file-comment-screen');
    await page.locator(`${ACT} .m-new`).tap();
    await page.locator('#composer').waitFor({ state: 'visible' });
    assert.equal(await page.textContent('#c-range'), 'Comment on this file, not on any of its lines');
    await page.locator('#c-cancel').tap();
    await page.locator(`${ACT} .m-back`).tap();
    await page.locator('#m-threads').tap();
    await page.locator('#m-inbox').waitFor({ state: 'visible' });
    assert.ok((await page.$$eval('.mi-row .mi-top strong', (c) => c.map((x) => x.textContent))).includes('On the file'), 'the list says On the file, not Line 1');
    await page.goBack();
  });

  await step('the list: All also has the pull request comments Rico placed in a file, as comments, not threads; the passage screen offers Show in text', async () => {
    fake.state.issueComments.push({ id: 601, node_id: 'IC_601', user: { login: 'me' }, author_association: 'MEMBER', created_at: '2026-12-05T10:10:00Z', updated_at: '2026-12-05T10:10:00Z', html_url: 'https://github.com/acme/docs/pull/7#issuecomment-601', body: '**`docs/plan.md` L8**\n\n> item one\n\nShould this list be numbered?' });
    fake.state.version++;
    await page.goto(`http://127.0.0.1:${PORT}/github.com/acme/docs/7?file=docs/plan.md`);
    await page.waitForSelector(`${PLAN} .m-chip`, { timeout: 10000 });
    await page.locator('#m-threads').tap();
    await page.locator('#m-inbox').waitFor({ state: 'visible' });
    assert.match(await page.textContent('#m-inbox .m-sub'), /^\d+ threads · 1 comment$/);
    assert.equal(await page.locator('.mi-row', { hasText: 'numbered' }).count(), 0, 'not among the open threads');
    await page.locator('.mi-chip', { hasText: /^All/ }).tap();
    const row = page.locator('.mi-row', { hasText: 'numbered' });
    assert.equal(await row.locator('.mi-top strong').textContent(), 'On the pull request · line 8');
    assert.equal(await row.locator('.mi-badge.comment').textContent(), 'Comment');
    await shot('12-threads-all');
    await row.tap();
    await page.locator(`${ACT} .rico-margin`).waitFor({ state: 'visible', timeout: 8000 });
    assert.match(await page.textContent(`${ACT} .thread.m-show`), /numbered/);
    await page.locator(`${ACT} .m-totext`).tap();
    await page.locator('.file-card.m-active').waitFor({ state: 'detached' });
    const y = await page.evaluate(() => [...document.querySelectorAll('.rico-doc li')].find((e) => /item one/.test(e.textContent)).getBoundingClientRect().top);
    assert.ok(y > 0 && y < 844, `the passage is on screen (${y})`);
  });

  // ----- the "+" on the rail: comment on a whole passage in one tap -----
  const GH = '.file-card[data-path="docs/github.md"]';
  // what is on a file's rail, down the page: each chip or "+" with the leaf block it stands beside
  const rail = (card) => page.evaluate((c) => {
    const r = document.querySelector(`${c} .m-rail`);
    const base = r.getBoundingClientRect().top;
    const leaves = [...document.querySelectorAll(`${c} .rico-doc [data-l]`)].filter((b) => !b.querySelector('[data-l]') && b.getClientRects().length && !b.closest('.away'));
    return [...r.children].map((x) => {
      // (the block that starts where it is; failing that, for one moved down past a chip, the block its middle is beside)
      const mid = x.offsetTop + 18;
      const b = leaves.find((l) => Math.abs(l.getBoundingClientRect().top - base - x.offsetTop) < 2) || leaves.find((l) => { const q = l.getBoundingClientRect(); return q.top - base <= mid && q.bottom - base >= mid; });
      return { plus: x.classList.contains('m-plus'), top: x.offsetTop, w: x.offsetWidth, h: x.offsetHeight, label: x.getAttribute('aria-label'), shown: getComputedStyle(x).visibility !== 'hidden', text: b ? b.textContent.replace(/\s+/g, ' ').trim() : null, changed: !!b && (b.classList.contains('chg') || !!b.closest('.rm')), tag: b?.tagName };
    });
  }, card);
  const tapPlusAt = async (card, text) => {
    await page.evaluate(([c, text]) => {
      const r = document.querySelector(`${c} .m-rail`);
      const b = [...document.querySelectorAll(`${c} .rico-doc [data-l]`)].find((l) => !l.querySelector('[data-l]') && !l.closest('.away') && l.textContent.includes(text));
      b.scrollIntoView({ block: 'center' });
      const top = b.getBoundingClientRect().top - r.getBoundingClientRect().top;
      for (const x of r.querySelectorAll('[data-pick]')) delete x.dataset.pick;
      const plus = [...r.querySelectorAll('.m-plus')].find((x) => Math.abs(x.offsetTop - top) < 2);
      if (!plus) throw new Error('no + beside ' + text);
      plus.dataset.pick = '1';
    }, [card, text]);
    await page.waitForTimeout(300); // the scroll has come to rest
    await page.locator(`${card} .m-plus[data-pick]`).tap();
  };
  const pending = () => page.evaluate(() => { const p = window.__rico.state.pending; return p && { side: p.side, start: p.start, end: p.end, quote: (p.quote || '').replace(/\s+/g, ' ').trim() }; });

  await step('a "+" stands beside each changed passage that has no chip, and nowhere else', async () => {
    await page.goto(`http://127.0.0.1:${PORT}/github.com/acme/docs/7?file=docs/plan.md`);
    await page.waitForSelector(`${PLAN} .m-plus`, { timeout: 10000 });
    await page.waitForTimeout(1500); // the files above have loaded: the rail is where it stays
    const all = await rail(PLAN);
    const plus = all.filter((x) => x.plus);
    assert.deepEqual(plus.map((x) => x.text), ['Second paragraph is hard wrapped across two lines for testing.', 'const a = 1; const b = 2;'], JSON.stringify(all));
    for (const x of plus) assert.ok(x.changed && x.w >= 44 && x.h >= 36 && x.label === 'Comment on this passage' && x.shown, JSON.stringify(x));
    for (let i = 1; i < all.length; i++) assert.ok(all[i].top - all[i - 1].top >= 36, `nothing on the rail overlaps: ${JSON.stringify(all.map((x) => x.top))}`);
    assert.ok(!plus.some((x) => /Far away|First paragraph|item/.test(x.text)), 'none beside unchanged text, or text that has a chip');
    assert.equal(await page.evaluate(() => Math.max(document.documentElement.scrollWidth, innerWidth) - 390) <= 0, true, 'no sideways scroll');
    await page.locator(`${PLAN} .file-header`).scrollIntoViewIfNeeded();
    await shot('8-plus');
  });

  await step('a tap on a "+" opens the comment box on the whole passage; the others step aside until it closes', async () => {
    await tapPlusAt(PLAN, 'Second paragraph');
    await page.locator('#composer').waitFor({ state: 'visible' });
    assert.deepEqual(await pending(), { side: 'RIGHT', start: 5, end: 6, quote: 'Second paragraph is hard wrapped across two lines for testing.' });
    assert.match(await page.innerText('#c-range'), /lines 5–6/);
    assert.equal((await rail(PLAN)).filter((x) => x.plus && x.shown).length, 0, 'no "+" to tap while a comment is being written');
    await shot('9-plus-compose');
    await page.locator('#c-cancel').tap();
    await page.locator('#composer').waitFor({ state: 'hidden' });
    assert.equal((await rail(PLAN)).filter((x) => x.plus && x.shown).length, 2, 'they are back');
    // with a selection of the reader's own up: the "+" is about its passage, and the selection's bar steps aside
    await selectWords('item one');
    await page.locator('#selbar').waitFor({ state: 'visible', timeout: 4000 });
    await tapPlusAt(PLAN, 'const b');
    await page.locator('#composer').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#selbar').isVisible(), false);
    assert.match((await pending()).quote, /const b = 2;/);
    await page.keyboard.press('Escape');
    await page.locator('#composer').waitFor({ state: 'hidden' });
  });

  await step('a comment posted from a "+": the passage has a chip now, and no "+"', async () => {
    const chips = (await rail(PLAN)).filter((x) => !x.plus).length;
    await tapPlusAt(PLAN, 'Second paragraph');
    await page.locator('#composer').waitFor({ state: 'visible' });
    await page.fill('#c-body', 'About the whole paragraph.');
    await page.locator('#c-add').tap();
    await page.waitForFunction(([c, n]) => document.querySelectorAll(`${c} .m-rail .m-chip`).length > n, [PLAN, chips], { timeout: 8000 });
    await page.locator('#composer').waitFor({ state: 'hidden' });
    const all = await rail(PLAN);
    assert.deepEqual(all.filter((x) => /Second paragraph/.test(x.text || '')).map((x) => x.plus), [false], JSON.stringify(all));
    assert.deepEqual(all.filter((x) => x.plus).map((x) => x.text), ['const a = 1; const b = 2;']);
  });

  await step('a file that is all new: every passage on the page has a "+", a list or a table has one for its rows, a folded section has none', async () => {
    await page.goto(`http://127.0.0.1:${PORT}/github.com/acme/docs/7?file=docs/github.md`);
    await page.waitForSelector(`${GH} .m-plus`, { timeout: 10000 });
    await page.waitForTimeout(1500);
    const all = await rail(GH);
    assert.ok(all.length >= 10 && all.every((x) => x.plus), JSON.stringify(all.map((x) => [x.plus, x.text])));
    for (let i = 1; i < all.length; i++) assert.ok(all[i].top - all[i - 1].top >= 36, JSON.stringify(all.map((x) => x.top)));
    assert.equal(all.filter((x) => x.tag === 'TR').length, 1, 'one for the table');
    assert.equal(all.filter((x) => x.tag === 'LI' && /item/.test(x.text)).length, 1, 'one for the task list');
    assert.ok(!all.some((x) => /Hidden markdown/.test(x.text || '')), 'none for what a closed section hides');
    await tapPlusAt(GH, 'Left');
    await page.locator('#composer').waitFor({ state: 'visible' });
    const p = await pending();
    assert.ok(p.end - p.start === 2 && /Left/.test(p.quote) && /\bc\b/.test(p.quote), `the heading row and the body row: ${JSON.stringify(p)}`);
    await page.locator('#c-cancel').tap();
    await page.locator('#composer').waitFor({ state: 'hidden' });
    await page.locator(`${GH} .file-header`).scrollIntoViewIfNeeded();
    await shot('10-plus-new-file');
    // the source diff has no passages: nothing to tap there
    await page.locator(`${GH} .seg button[data-mode="source"]`).tap();
    await page.waitForFunction((c) => ![...document.querySelectorAll(`${c} .m-plus`)].some((x) => x.getClientRects().length), GH, { timeout: 4000 });
    await page.locator(`${GH} .seg button[data-mode="rendered"]`).tap();
    await page.waitForFunction((c) => [...document.querySelectorAll(`${c} .m-plus`)].some((x) => x.getClientRects().length), GH, { timeout: 4000 });
  });

  await step('removed text has a "+" too, for a comment on the old lines; the reading view has none for it', async () => {
    const REM = '.file-card[data-path="docs/removed.md"]';
    await page.goto(`http://127.0.0.1:${PORT}/github.com/acme/docs/7?file=docs/removed.md`);
    await page.waitForSelector(`${REM} .m-plus`, { timeout: 10000 });
    await page.waitForTimeout(1500);
    await tapPlusAt(REM, 'old();');
    await page.locator('#composer').waitFor({ state: 'visible' });
    assert.deepEqual(await pending(), { side: 'LEFT', start: 19, end: 19, quote: 'old();' });
    await page.locator('#c-cancel').tap();
    await page.locator('#composer').waitFor({ state: 'hidden' });
    const before = (await rail(REM)).filter((x) => x.plus).length;
    await page.locator(`${REM} .file-header`).scrollIntoViewIfNeeded();
    await page.locator(`${REM} .seg button[data-mode="clean"]`).tap();
    await page.waitForFunction((c) => document.querySelector(c).classList.contains('clean'), REM);
    await page.waitForTimeout(500);
    const clean = (await rail(REM)).filter((x) => x.plus);
    assert.ok(clean.length > 0 && clean.length < before && clean.every((x) => x.text && !/old\(\)|removed/.test(x.text)), JSON.stringify(clean.map((x) => x.text)));
  });
} finally {
  await browser.close();
  srv.kill();
  fake.close?.();
}
if (errors.length) { console.log('page errors:', errors); failed = true; }
process.exit(failed ? 1 : 0);
