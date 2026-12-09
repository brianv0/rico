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
let page = await ctx.newPage();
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
    // the tab is its icon and count: the word is only its name, for screen readers; a long press selects nothing in the bar
    const tab = await page.evaluate(() => { const l = document.getElementById('m-threads-label').getBoundingClientRect(); return { w: l.width, h: l.height, sel: getComputedStyle(document.getElementById('m-bar')).userSelect }; });
    assert.deepEqual([tab.w <= 1, tab.h <= 1, tab.sel], [true, true, 'none']);
    assert.match(await page.locator('#m-threads').evaluate((b) => b.textContent.replace(/\s+/g, ' ').trim()), /^Threads \d+$/);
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

  // ----- the "+" on the rail: with text selected, comment on the whole line, or the whole paragraph, it is in -----
  const GH = '.file-card[data-path="docs/github.md"]';
  const CX = '.file-card[data-path="docs/complex.md"]';
  const REM = '.file-card[data-path="docs/removed.md"]';
  // select words in a file (all of their block with `whole`), as a reader would, and wait for the bar to say so
  const pick = async (card, words, whole = false) => {
    const said = await page.evaluate(([c, words, whole]) => {
      const tw = document.createTreeWalker(document.querySelector(`${c} .rico-doc`), NodeFilter.SHOW_TEXT);
      for (let n; (n = tw.nextNode());) {
        const i = n.nodeValue.indexOf(words);
        if (i < 0 || n.parentElement.closest('.away')) continue;
        n.parentElement.scrollIntoView({ block: 'center' });
        const r = document.createRange();
        if (whole) r.selectNodeContents(n.parentElement.closest('[data-l]')); else { r.setStart(n, i); r.setEnd(n, i + words.length); }
        const s = getSelection(); s.removeAllRanges(); s.addRange(r);
        return r.toString().replace(/\s+/g, ' ').trim();
      }
      return null;
    }, [card, words, whole]);
    assert.ok(said, `"${words}" is in the text`);
    await page.locator('#selbar').waitFor({ state: 'visible', timeout: 4000 });
    await page.waitForFunction((t) => window.__rico.state.sel && window.__rico.state.sel.range.toString().replace(/\s+/g, ' ').trim() === t, said, { timeout: 4000 }); // the bar has caught up with this selection
    await page.waitForTimeout(300); // and the scroll has come to rest
  };
  // the "+" of a file: what each says, and where it stands against the selected line and the chips
  const pluses = (card) => page.evaluate((c) => {
    const r = document.querySelector(`${c} .m-rail`);
    if (!r) return [];
    const base = r.getBoundingClientRect().top;
    const s = getSelection();
    const line = s.rangeCount && !s.isCollapsed ? [...s.getRangeAt(0).getClientRects()].find((q) => q.width > 0) : null;
    const chips = [...r.querySelectorAll('.m-chip')].map((x) => x.offsetTop);
    const all = [...r.querySelectorAll('.m-plus')];
    return all.map((x) => ({
      label: x.getAttribute('aria-label'), para: x.classList.contains('para'), top: x.offsetTop, w: x.offsetWidth, h: x.offsetHeight,
      off: line ? Math.round(x.offsetTop + 18 - ((line.top + line.bottom) / 2 - base)) : null, // its middle against the middle of the selected line
      clear: [...chips, ...all.filter((y) => y !== x).map((y) => y.offsetTop)].every((t) => Math.abs(t - x.offsetTop) >= 36),
      seen: (() => { const q = x.getBoundingClientRect(); const e = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return e === x || x.contains(e); })(),
    }));
  }, card);
  const chipTops = (card = PLAN) => page.$$eval(`${card} .m-rail .m-chip`, (cs) => cs.map((c) => c.offsetTop));
  const labels = async (card) => (await pluses(card)).map((x) => x.label);
  const pending = () => page.evaluate(() => { const p = window.__rico.state.pending; return p && { side: p.side, start: p.start, end: p.end, quote: (p.quote || '').replace(/\s+/g, ' ').trim() }; });
  const cancel = async () => { await page.locator('#c-cancel').tap(); await page.locator('#composer').waitFor({ state: 'hidden' }); };

  const LINE = { side: 'RIGHT', start: 5, end: 5, quote: 'Second paragraph is hard wrapped' };
  const PARA = { side: 'RIGHT', start: 5, end: 6, quote: 'Second paragraph is hard wrapped across two lines for testing.' };
  const tapPlus = async (card, para) => { await page.locator(`${card} .m-plus${para ? '.para' : ':not(.para)'}`).tap(); await page.locator('#composer').waitFor({ state: 'visible' }); return pending(); };

  await step('no "+" on the rail until text is selected; then two beside the selected line: its whole line, and under it its whole paragraph', async () => {
    await page.goto(`http://127.0.0.1:${PORT}/github.com/acme/docs/7?file=docs/plan.md`);
    await page.waitForSelector(`${PLAN} .m-chip`, { timeout: 10000 });
    await page.waitForTimeout(1500); // the files above have loaded: the rail is where it stays
    assert.equal(await page.locator('.m-plus').count(), 0, 'nothing but the thread chips while reading');
    const rest = await chipTops();
    await pick(PLAN, 'hard wrapped');
    const all = await pluses(PLAN);
    assert.deepEqual(all.map((x) => [x.label, x.para]), [['Comment on this whole line', false], ['Comment on this whole paragraph', true]], JSON.stringify(all));
    assert.ok(Math.abs(all[0].off) <= 6 && all[1].top - all[0].top === 36, `on the line (the chip over it is 4px nearer than a chip's height), and the next place down: ${JSON.stringify(all)}`);
    for (const x of all) assert.ok(x.w >= 44 && x.h >= 36 && x.clear && x.seen, `a full tap target, clear of the chips, not under anything: ${JSON.stringify(x)}`);
    assert.equal(await page.locator('.m-plus').count(), 2, 'only in the file the selection is in');
    assert.equal(await page.evaluate(() => Math.max(document.documentElement.scrollWidth, innerWidth) - 390) <= 0, true, 'no sideways scroll');
    await shot('8-plus');
    // a paragraph that is one line of the file: the line is the paragraph, so one "+". (Text nobody changed has it too.)
    await pick(PLAN, 'Far away');
    const far = await pluses(PLAN);
    assert.deepEqual(far.map((x) => [x.label, x.para]), [['Comment on this whole paragraph', true]], JSON.stringify(far));
    assert.ok(Math.abs(far[0].off) <= 1, `nothing near it: exactly on the line ${JSON.stringify(far)}`);
    assert.deepEqual(await chipTops(), rest, 'no chip had to move for it');
    // a selection that already is the whole line has the paragraph left; one that is the whole paragraph has the bar's own Comment
    await pick(PLAN, 'Second paragraph is hard wrapped');
    assert.deepEqual(await labels(PLAN), ['Comment on this whole paragraph']);
    await pick(PLAN, 'Second paragraph', true);
    assert.deepEqual(await labels(PLAN), []);
  });

  await step('a tap on a "+" opens the comment box on the whole line, or the whole paragraph; the selection, its bar and the "+" step aside', async () => {
    await pick(PLAN, 'hard wrapped');
    assert.deepEqual(await tapPlus(PLAN, false), LINE);
    assert.match(await page.innerText('#c-range'), /line 5$/);
    assert.equal(await page.locator('#selbar').isVisible(), false);
    assert.equal(await page.locator('.m-plus').count(), 0, 'no "+" to tap while a comment is being written');
    await shot('9-plus-line');
    await cancel();
    assert.equal(await page.locator('.m-plus').count(), 0, 'and none after: nothing is selected');
    await pick(PLAN, 'two lines'); // the paragraph's other line
    assert.deepEqual(await tapPlus(PLAN, false), { side: 'RIGHT', start: 6, end: 6, quote: 'across two lines for testing.' });
    await cancel();
    await pick(PLAN, 'hard wrapped');
    assert.deepEqual(await tapPlus(PLAN, true), PARA);
    assert.match(await page.innerText('#c-range'), /lines 5–6/);
    await shot('9-plus-paragraph');
    await cancel();
  });

  await step('a finger on the "+" may blink the selection out (a phone does that): the "+" stays until it has been pressed', async () => {
    await pick(PLAN, 'hard wrapped');
    await page.evaluate((c) => { // what a tap does on a phone, in its order: the finger lands, the selection goes, the finger lifts, the click comes
      const b = document.querySelector(`${c} .m-plus.para`);
      window.__plus = b;
      b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'touch', isPrimary: true }));
      getSelection().removeAllRanges();
    }, PLAN);
    await page.waitForTimeout(150); // selectionchange has been heard
    assert.equal(await page.evaluate(() => window.__plus.isConnected), true, 'still there for the click');
    await page.evaluate(() => { window.__plus.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'touch', isPrimary: true })); window.__plus.click(); });
    await page.locator('#composer').waitFor({ state: 'visible' });
    assert.deepEqual(await pending(), PARA);
    await cancel();
    // a press that is not followed by a click (the finger slid off): it goes with the selection, a moment later
    await pick(PLAN, 'hard wrapped');
    await page.evaluate((c) => { const b = document.querySelector(`${c} .m-plus`); b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'touch', isPrimary: true })); getSelection().removeAllRanges(); window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'touch' })); }, PLAN);
    await page.waitForFunction(() => !document.querySelector('.m-plus') && document.querySelector('#selbar').hidden, null, { timeout: 4000 });
  });

  await step('the "+" go when the selection does: the cross, Escape, a selection dropped, Comment from the bar, another view; a new selection moves them', async () => {
    const up = async () => { await pick(PLAN, 'hard wrapped'); assert.equal(await page.locator(`${PLAN} .m-plus`).count(), 2); };
    const gone = () => page.waitForFunction(() => !document.querySelector('.m-plus'), null, { timeout: 4000 });
    await up();
    await page.locator('#sb-clear').tap();
    await gone();
    await up();
    await page.keyboard.press('Escape');
    await gone();
    await up();
    await page.evaluate(() => getSelection().removeAllRanges());
    await gone();
    await up();
    await page.locator('#sb-comment').tap();
    await page.locator('#composer').waitFor({ state: 'visible' });
    await gone();
    assert.equal((await pending()).quote, 'hard wrapped', 'the bar still comments on the words selected');
    await cancel();
    // another selection: the "+" is beside that line now
    await up();
    const before = (await pluses(PLAN))[0].top;
    await pick(PLAN, 'Far away');
    const after = await pluses(PLAN);
    assert.ok(after.length === 1 && after[0].top > before + 36 && Math.abs(after[0].off) <= 1, JSON.stringify(after));
    // the text it was in is drawn again as something else: nothing left to stand beside
    await up();
    await page.locator(`${PLAN} .seg button[data-mode="source"]`).tap();
    await gone();
    await page.locator(`${PLAN} .seg button[data-mode="rendered"]`).tap();
    await page.waitForSelector(`${PLAN} .rico-doc [data-l]`);
    await page.waitForTimeout(500);
    assert.equal(await page.locator('.m-plus').count(), 0, 'and none comes back for a selection that is no longer there');
    await page.evaluate(() => getSelection().removeAllRanges());
    await page.waitForFunction(() => document.querySelector('#selbar').hidden, null, { timeout: 4000 });
  });

  await step('chips in the way: the "+" has the selected line, the chips stand lower for as long, and go back', async () => {
    // "item one" has the chip of the comment placed there, "item two" a thread's, a line under it
    const rest = await chipTops();
    await pick(PLAN, 'one');
    let all = await pluses(PLAN);
    assert.deepEqual(all.map((x) => x.label), ['Comment on this whole list item'], `an item that is one line: ${JSON.stringify(all)}`);
    assert.ok(Math.abs(all[0].off) <= 6 && all[0].clear && all[0].seen, JSON.stringify(all));
    const moved = await chipTops();
    assert.ok(moved.every((t, i) => t >= rest[i]) && moved.some((t, i) => t > rest[i]), `chips stepped down, none up: ${rest} -> ${moved}`);
    const order = await page.$$eval(`${PLAN} .m-rail > *`, (xs) => xs.map((x) => x.offsetTop));
    assert.deepEqual(order, [...order].sort((a, b) => a - b), 'the rail reads down the page');
    await shot('10-plus-beside-chips');
    assert.deepEqual(await tapPlus(PLAN, true), { side: 'RIGHT', start: 8, end: 8, quote: 'item one' });
    assert.deepEqual(await chipTops(), rest, 'the chips are back where they stand');
    await cancel();
    // all of the item selected: nothing to widen it to
    await pick(PLAN, 'item one', true);
    assert.deepEqual(await labels(PLAN), []);
    // a chip that moved is still that passage's chip
    await pick(PLAN, 'one');
    await page.locator(`${PLAN} .m-chip`).last().tap();
    await page.locator(`${ACT} .rico-margin`).waitFor({ state: 'visible' });
    await page.locator(`${ACT} .m-back`).tap();
    await page.locator('.file-card.m-active').waitFor({ state: 'detached' });
    await page.evaluate(() => getSelection().removeAllRanges());
    await page.waitForFunction(() => document.querySelector('#selbar').hidden && !document.querySelector('.m-plus'), null, { timeout: 4000 });
    assert.deepEqual(await chipTops(), rest);
  });

  await step('a comment posted from a "+": the passage has a chip, and a selection in it its "+", clear of that chip', async () => {
    const chips = await page.locator(`${PLAN} .m-rail .m-chip`).count();
    await pick(PLAN, 'hard wrapped');
    await tapPlus(PLAN, true);
    await page.fill('#c-body', 'About the whole paragraph.');
    await page.locator('#c-add').tap();
    await page.waitForFunction(([c, n]) => document.querySelectorAll(`${c} .m-rail .m-chip`).length > n, [PLAN, chips], { timeout: 8000 });
    await page.locator('#composer').waitFor({ state: 'hidden' });
    assert.equal(await page.locator('.m-plus').count(), 0);
    await pick(PLAN, 'two lines');
    const all = await pluses(PLAN);
    assert.ok(all.length === 2 && all.every((x) => x.clear && x.seen), JSON.stringify(all));
  });

  await step('line and paragraph in a table, a callout, a folded section, a list, a quote, a code block', async () => {
    await page.goto(`http://127.0.0.1:${PORT}/github.com/acme/docs/7?file=docs/github.md`);
    await page.waitForSelector(`${GH} .rico-doc [data-l]`, { timeout: 10000 });
    await page.waitForTimeout(1500);
    assert.equal(await page.locator('.m-plus').count(), 0);
    // a table row is a line of the file: one "+", for the row
    await pick(GH, 'Center');
    assert.deepEqual(await labels(GH), ['Comment on this whole table row']);
    assert.deepEqual(await tapPlus(GH, true), { side: 'RIGHT', start: 17, end: 17, quote: 'Left | Center | Right' });
    await cancel();
    await pick(GH, 'Useful information');
    assert.deepEqual(await labels(GH), ['Comment on this whole paragraph']);
    // the one line of a folded section that shows
    await pick(GH, 'Click to');
    assert.deepEqual(await labels(GH), ['Comment on this whole summary']);
    assert.deepEqual(await tapPlus(GH, true), { side: 'RIGHT', start: 22, end: 22, quote: 'Click to expand' });
    await cancel();
    await page.goto(`http://127.0.0.1:${PORT}/github.com/acme/docs/7?file=docs/complex.md`);
    await page.waitForSelector(`${CX} .rico-doc [data-l]`, { timeout: 10000 });
    await page.waitForTimeout(1500);
    // a list item that wraps over two lines of the file and holds a list of its own: the line, and the item's own words
    await pick(CX, 'also wraps');
    const all = await pluses(CX);
    assert.deepEqual(all.map((x) => x.label), ['Comment on this whole line', 'Comment on this whole list item'], JSON.stringify(all));
    assert.ok(Math.abs(all[0].off) <= 1 && all[1].top - all[0].top === 36 && all.every((x) => x.clear && x.seen), JSON.stringify(all));
    await shot('11-plus-nested-item');
    assert.deepEqual(await tapPlus(CX, false), { side: 'RIGHT', start: 13, end: 13, quote: 'Nested item two that also wraps' });
    await cancel();
    await pick(CX, 'also wraps');
    assert.deepEqual(await tapPlus(CX, true), { side: 'RIGHT', start: 13, end: 14, quote: 'Nested item two that also wraps onto another line' });
    await cancel();
    await pick(CX, 'quoted paragraph that');
    assert.deepEqual(await labels(CX), ['Comment on this whole line', 'Comment on this whole paragraph']);
    assert.deepEqual(await tapPlus(CX, false), { side: 'RIGHT', start: 48, end: 48, quote: 'A quoted paragraph that wraps' });
    await cancel();
    await pick(CX, 'quoted paragraph that');
    assert.deepEqual(await tapPlus(CX, true), { side: 'RIGHT', start: 48, end: 49, quote: 'A quoted paragraph that wraps across two source lines.' });
    await cancel();
    // code is quoted by the line as it is: a selection in a line is that line already, and the "+" is for the block
    await pick(CX, 'second line');
    assert.deepEqual(await labels(CX), ['Comment on this whole code block']);
    assert.deepEqual(await tapPlus(CX, true), { side: 'RIGHT', start: 39, end: 40, quote: 'plain tilde fence second line' });
    await cancel();
    // a selection over two blocks: their lines are the blocks here, so one "+" for both
    await page.evaluate((c) => { const find = (t) => { const w = document.createTreeWalker(document.querySelector(`${c} .rico-doc`), NodeFilter.SHOW_TEXT); for (let n; (n = w.nextNode());) { const i = n.data.indexOf(t); if (i >= 0) return [n, i]; } }; const a = find('Second top'), z = find('top level item with'); const r = document.createRange(); r.setStart(a[0], a[1] + 7); r.setEnd(z[0], z[1] + 3); getSelection().removeAllRanges(); getSelection().addRange(r); }, CX);
    await page.waitForFunction(() => /2 words selected/.test(document.querySelector('#sb-info').textContent), null, { timeout: 4000 });
    await page.waitForTimeout(300);
    assert.deepEqual(await labels(CX), ['Comment on the whole of these passages']);
    const two = await tapPlus(CX, true);
    assert.ok(/^Second top level item/.test(two.quote) && /emphasis$/.test(two.quote) && two.end > two.start, JSON.stringify(two));
    await cancel();
  });

  await step('a selection across a nested list quotes the words of the items that hold the lists too', async () => {
    // (they were left out: an item with a list in it is not a leaf of the page)
    await page.evaluate((c) => { const find = (t) => { const w = document.createTreeWalker(document.querySelector(`${c} .rico-doc`), NodeFilter.SHOW_TEXT); for (let n; (n = w.nextNode());) { const i = n.data.indexOf(t); if (i >= 0) return [n, i]; } }; const a = find('Top level item'), z = find('Another ordered'); a[0].parentElement.scrollIntoView({ block: 'center' }); const r = document.createRange(); r.setStart(a[0], a[1]); r.setEnd(z[0], z[1] + 7); getSelection().removeAllRanges(); getSelection().addRange(r); }, CX);
    await page.waitForFunction(() => /^Lines 10–\d+ · /.test(document.querySelector('#sb-info').textContent), null, { timeout: 4000 });
    await page.locator('#sb-comment').tap();
    await page.locator('#composer').waitFor({ state: 'visible' });
    const p = await pending();
    assert.equal(p.quote, 'Top level item with a long sentence that wraps onto a second source line Nested item one Nested item two that also wraps onto another line Deeply nested ordered item Another', JSON.stringify(p));
    await cancel();
    await pick(CX, 'also wraps');
    await page.locator('#sb-comment').tap();
    await page.locator('#composer').waitFor({ state: 'visible' });
    assert.equal((await pending()).quote, 'also wraps');
    await cancel();
  });

  await step('removed text: its "+" comment on the old lines; a paragraph drawn with its old words struck is its new words', async () => {
    await page.goto(`http://127.0.0.1:${PORT}/github.com/acme/docs/7?file=docs/removed.md`);
    await page.waitForSelector(`${REM} .rico-doc [data-l]`, { timeout: 10000 });
    await page.waitForTimeout(1500);
    await pick(REM, 'removed entirely');
    assert.deepEqual(await labels(REM), ['Comment on this whole paragraph']);
    assert.deepEqual(await tapPlus(REM, true), { side: 'LEFT', start: 5, end: 5, quote: 'This paragraph was removed entirely.' });
    await cancel();
    await pick(REM, 'removed ite');
    assert.deepEqual(await labels(REM), ['Comment on this whole list item']);
    assert.deepEqual(await tapPlus(REM, true), { side: 'LEFT', start: 8, end: 8, quote: 'removed item' });
    await cancel();
    await pick(REM, 'wording');
    assert.deepEqual(await labels(REM), ['Comment on this whole paragraph'], 'one line in each file: not offered twice');
    assert.deepEqual(await tapPlus(REM, true), { side: 'RIGHT', start: 14, end: 14, quote: 'New wording of the closing paragraph.' });
    await cancel();
  });

  await step('a selection that has no box of its own (the source of a formula): its "+" is beside the formula, not at the top of the file', async () => {
    const MATH = '.file-card[data-path="docs/math.md"]';
    await page.goto(`http://127.0.0.1:${PORT}/github.com/acme/docs/14?file=docs/math.md`);
    await page.waitForSelector(`${MATH} .rico-doc .math`, { timeout: 10000 });
    await page.waitForTimeout(1500);
    const want = await page.evaluate((c) => {
      const m = [...document.querySelectorAll(`${c} .rico-doc [data-l]`)].find((b) => !b.querySelector('[data-l]') && b.matches('.rm, .rm *') && /hat\{y\}/.test(b.textContent));
      m.scrollIntoView({ block: 'center' });
      const tw = document.createTreeWalker(m, NodeFilter.SHOW_TEXT); const n = tw.nextNode(); const i = n.data.indexOf('hat');
      const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 3); getSelection().removeAllRanges(); getSelection().addRange(r);
      const q = m.getBoundingClientRect(); const base = document.querySelector(`${c} .m-rail`).getBoundingClientRect().top;
      return { top: q.top - base, bottom: q.bottom - base, boxes: [...r.getClientRects()].filter((x) => x.width > 0).length };
    }, MATH);
    await page.locator('#selbar').waitFor({ state: 'visible', timeout: 4000 });
    await page.waitForFunction((c) => document.querySelector(`${c} .m-plus`), MATH, { timeout: 4000 });
    const all = await pluses(MATH);
    assert.equal(want.boxes, 0, 'the fixture: this selection draws nothing');
    assert.ok(all.length >= 1 && all.every((x) => x.top + 18 >= want.top - 36 && x.top + 18 <= want.bottom + 72), `${JSON.stringify(all.map((x) => x.top))} beside ${JSON.stringify(want)}`);
    await page.evaluate(() => getSelection().removeAllRanges());
  });

  await step('a narrow desktop window, mouse and keyboard: the "+" are buttons like any other', async () => {
    const desk = await browser.newContext({ viewport: { width: 600, height: 800 } });
    const was = page;
    page = await desk.newPage();
    page.on('pageerror', (e) => errors.push(String(e)));
    try {
      await page.goto(`http://127.0.0.1:${PORT}/github.com/acme/docs/7?file=docs/plan.md`);
      await page.waitForSelector(`${PLAN} .m-chip`, { timeout: 10000 });
      await page.waitForTimeout(1500);
      const box = await page.evaluate((c) => { const tw = document.createTreeWalker(document.querySelector(`${c} .rico-doc`), NodeFilter.SHOW_TEXT); for (let n; (n = tw.nextNode());) { const i = n.nodeValue.indexOf('hard wrapped'); if (i < 0) continue; n.parentElement.scrollIntoView({ block: 'center' }); const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 12); const q = r.getBoundingClientRect(); return { x: q.left, y: q.top + q.height / 2, w: q.width }; } }, PLAN);
      const drag = async () => { await page.mouse.move(box.x + 1, box.y); await page.mouse.down(); await page.mouse.move(box.x + box.w - 1, box.y, { steps: 5 }); await page.mouse.up(); await page.locator(`${PLAN} .m-plus.para`).waitFor({ timeout: 4000 }); }; // a drag across the words
      await drag();
      assert.equal(await page.evaluate(() => getSelection().toString()), 'hard wrapped');
      // a mouse can ask what each is: the tooltip says, on screen, and goes with the pointer, and with the "+"
      const tipIs = (t) => page.waitForFunction((t) => { const e = document.querySelector('#tip'); return e && (t == null ? e.hidden : !e.hidden && e.textContent === t); }, t, { timeout: 4000 });
      await page.locator(`${PLAN} .m-plus:not(.para)`).hover();
      await tipIs('Comment on this whole line');
      await page.locator(`${PLAN} .m-plus.para`).hover();
      await tipIs('Comment on this whole paragraph');
      const tip = await page.locator('#tip').boundingBox();
      assert.ok(tip.x >= 0 && tip.x + tip.width <= 600, `the tooltip is on screen: ${JSON.stringify(tip)}`);
      await page.screenshot({ path: path.join(root, 'e2e', 'mobile-12-plus-narrow-desktop.png') });
      await page.mouse.move(box.x, box.y + 90);
      await tipIs(null);
      await page.locator(`${PLAN} .m-plus.para`).hover();
      await tipIs('Comment on this whole paragraph');
      await page.keyboard.press('Escape'); // the selection goes, the "+" with it, and the tooltip
      await page.waitForFunction(() => !document.querySelector('.m-plus') && document.querySelector('#tip').hidden, null, { timeout: 4000 });
      assert.equal(await page.evaluate(() => getSelection().toString()), '');
      await drag();
      await page.locator(`${PLAN} .m-plus:not(.para)`).click();
      await page.locator('#composer').waitFor({ state: 'visible' });
      assert.deepEqual(await pending(), LINE);
      await page.keyboard.press('Escape');
      await page.locator('#composer').waitFor({ state: 'hidden' });
      // and a click in the text that drops the selection takes the "+" with it
      await drag();
      await page.mouse.click(box.x + 3, box.y);
      await page.waitForFunction(() => !document.querySelector('.m-plus'), null, { timeout: 4000 });
      // wider than a phone: no rail, no "+"
      await page.setViewportSize({ width: 1200, height: 800 });
      await page.waitForTimeout(500);
      await page.evaluate((c) => { const tw = document.createTreeWalker(document.querySelector(`${c} .rico-doc`), NodeFilter.SHOW_TEXT); for (let n; (n = tw.nextNode());) { const i = n.nodeValue.indexOf('hard wrapped'); if (i < 0) continue; const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 12); getSelection().removeAllRanges(); getSelection().addRange(r); document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true })); return; } }, PLAN);
      await page.waitForTimeout(600);
      assert.equal(await page.locator('.m-plus').count(), 0);
    } finally { await page.close(); await desk.close(); page = was; }
  });
} finally {
  await browser.close();
  srv.kill();
  fake.close?.();
}
if (errors.length) { console.log('page errors:', errors); failed = true; }
process.exit(failed ? 1 : 0);
