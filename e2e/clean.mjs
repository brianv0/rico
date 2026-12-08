// End-to-end for the clean view: the rendered file with no change marks in it (no red blocks, struck or underlined words, or
// diff rows in code), for reading and commenting when the marks are in the way. Threads on removed text stay in the margin.
// Real browser, fake GitHub (PR 7, docs/removed.md: a removed paragraph, list item and table row, a reworded paragraph, edited code).
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startFake } from '../test/fake-github.js';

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
const step = async (name, fn) => { try { await fn(); console.log('ok   ' + name); } catch (e) { failed = true; console.log('FAIL ' + name + '\n     ' + e.message.split('\n').slice(0, 8).join(' | ')); await page?.screenshot({ path: path.join(root, 'e2e', `fail-clean-${++nfail}.png`) }).catch(() => {}); } };
const R = (fn, arg) => page.evaluate(fn, arg);
const FILE = 'docs/removed.md';
const URL7 = `http://127.0.0.1:${PORT}/github.com/acme/docs/pull/7/changes?file=${FILE}`;
const CARD = `.file-card[data-path="${FILE}"]`;
const MARKS = '.rm, .wdel, .wa, .wd, .wmerge, .cmerge, .cdel, .cadd, .cmix, .cmode, .lchg, .away';

async function open() {
  await page?.close();
  page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => { try { localStorage.setItem('rico:margin', 'aligned'); } catch { /* ignore */ } });
  await page.goto(URL7);
  await page.waitForFunction((c) => document.querySelector(`${c} .rico-doc .rm`), CARD, { timeout: 10000 }); // the old file is drawn in
  // the files above it are still loading and growing, and then the page scrolls to this one: nothing is measured before it stays put
  await R(async (c) => {
    const read = () => { const r = document.querySelector(`${c} .rico-doc h1`)?.getBoundingClientRect(); return r && r.height && r.top >= 0 && r.bottom <= innerHeight ? `${r.top},${r.left},${scrollY}` : null; };
    let was = null;
    let since = 0;
    for (const t0 = performance.now(); performance.now() - t0 < 15000;) {
      const now = read();
      if (now !== was) { was = now; since = performance.now(); } else if (now && performance.now() - since >= 500) return;
      await new Promise((r) => setTimeout(r, 50));
    }
    throw new Error('the file never came to rest on screen');
  }, CARD);
}
const seg = (name) => page.locator(`${CARD} .seg`).getByRole('button', { name, exact: true });
const pressed = () => R((c) => [...document.querySelectorAll(`${c} .seg button`)].map((b) => `${b.textContent}:${b.getAttribute('aria-pressed')}`).join(' '), CARD);
// what the document says, block by block ("−" a removed block), and how many marks of any kind are in it
const shape = () => R(([c, marks]) => {
  const doc = document.querySelector(`${c} .rico-doc`);
  return {
    blocks: [...doc.querySelectorAll('[data-l]')].filter((e) => !e.querySelector('[data-l]') && !e.closest('.away')).map((e) => (e.closest('.rm') ? '−' : '') + e.textContent.trim().replace(/\s+/g, ' ')),
    marks: doc.querySelectorAll(marks).length,
    bars: [...doc.querySelectorAll('.rico-bars i')].map((i) => i.className).join(' '),
  };
}, [CARD, MARKS]);
const threads = () => R((c) => [...document.querySelectorAll(`${c} .rico-margin .thread`)].map((t) => ({ text: t.querySelector('.body')?.innerText.trim() || t.innerText, badges: [...t.querySelectorAll('.badge')].map((b) => b.textContent), top: Math.round(t.getBoundingClientRect().top) })), CARD);
const topOf = (text) => R(([c, text]) => { const e = [...document.querySelectorAll(`${c} .rico-doc [data-l]`)].find((x) => !x.querySelector('[data-l]') && !x.closest('.rm') && x.textContent.includes(text)); return e ? Math.round(e.getBoundingClientRect().top) : null; }, [CARD, text]);
// Drag over text with the real mouse, open the composer, and say what it would comment on.
async function pick(text) {
  await page.keyboard.press('Escape');
  const box = await R(([c, text]) => {
    const w = document.createTreeWalker(document.querySelector(`${c} .rico-doc`), NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const i = n.data.indexOf(text);
      if (i < 0) continue;
      n.parentElement.scrollIntoView({ block: 'center' });
      const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + text.length);
      const b = r.getBoundingClientRect();
      return { l: b.left, r: b.right, y: b.top + b.height / 2 };
    }
    throw new Error('no text ' + text);
  }, [CARD, text]);
  await page.mouse.move(box.l + 1, box.y);
  await page.mouse.down();
  await page.mouse.move((box.l + box.r) / 2, box.y, { steps: 5 });
  await page.mouse.move(box.r - 0.5, box.y, { steps: 5 });
  await page.mouse.up();
  await page.waitForFunction(() => !!window.__rico.state.sel && !document.getElementById('selbar').hidden, null, { timeout: 5000 });
  await page.click('#sb-comment');
  await page.waitForFunction(() => !!window.__rico.state.pending && !document.getElementById('composer').hidden, null, { timeout: 5000 });
  const out = await R(() => { const p = window.__rico.state.pending; return { label: document.getElementById('c-range').innerText, side: p.side, start: p.start, end: p.end }; });
  await page.keyboard.press('Escape');
  return out;
}

const NEW = ['Release notes', 'Intro paragraph that stays.', 'keep one', 'keep two', 'added item', 'Name Value', 'a 1', 'c 3', 'New wording of the closing paragraph.', 'fresh();'];
let before; // the rendered view, as it was before anything was switched

try {
  await step('the file header offers Rendered, Clean and Source diff; Rendered is on, and the file is drawn with its marks', async () => {
    // a second thread on removed text: the old wording of a paragraph that was reworded (it has a new self; the removed paragraph has none)
    const base = fake.state.comments.find((c) => c.id === 301);
    fake.state.comments.push({ ...base, id: 303, line: 16, original_line: 16, body: 'The old wording read better.' });
    fake.state.version++;
    await open();
    await page.waitForFunction((c) => document.querySelectorAll(`${c} .rico-margin .thread`).length === 3, CARD, { timeout: 8000 });
    assert.equal(await pressed(), 'Rendered:true Clean:false Source diff:false');
    before = await shape();
    assert.ok(before.marks > 0 && before.blocks.some((b) => b.startsWith('−')), JSON.stringify(before));
    // a file that is all new has nothing to hide, and gets no Clean button
    assert.deepEqual(await R(() => [...document.querySelectorAll('.file-card[data-path="docs/github.md"] .seg button')].map((b) => b.textContent)), ['Rendered', 'Source diff']);
  });

  await step('Clean draws the file as it reads now: no removed blocks, no marked words, no diff rows in the code, no tint on changed blocks', async () => {
    await seg('Clean').click();
    assert.equal(await pressed(), 'Rendered:false Clean:true Source diff:false');
    const s = await shape();
    assert.deepEqual(s.blocks, NEW);
    assert.equal(s.marks, 0);
    const tint = await R((c) => [...document.querySelectorAll(`${c} .rico-doc [data-l].chg`)].map((e) => getComputedStyle(e).backgroundColor), CARD);
    assert.ok(tint.length >= 3, 'the changed blocks are still known as changed');
    assert.ok(tint.every((t) => t === 'rgba(0, 0, 0, 0)'), tint.join(' | '));
    // the bars beside the text still say where the file changed (the red ones for removed blocks go with those blocks)
    assert.ok(/\bchg\b/.test(s.bars) && !/\bdel\b/.test(s.bars), s.bars);
    await page.mouse.move(5, 5);
    await page.screenshot({ path: path.join(root, 'e2e', 'clean.png') });
  });

  await step('clean: every thread is still in the margin. One on removed text says so, and sits where that text was', async () => {
    const t = await threads();
    assert.equal(t.length, 3, JSON.stringify(t));
    const by = (x) => t.find((c) => c.text.includes(x));
    assert.ok(by('Why drop this paragraph').badges.includes('On removed text'));
    assert.ok(by('old wording read better').badges.includes('On removed text'));
    assert.ok(!by('keep one').badges.includes('On removed text'));
    assert.equal(await R((c) => document.querySelectorAll(`${c} .rico-margin .note`).length, CARD), 0);
    // the reworded paragraph's thread is beside its new wording; the removed paragraph's is by the list that followed it
    const at = (text) => R((text) => window.__rico.views.get('docs/removed.md').marginItems.find((i) => i.card.innerText.includes(text)).blocks.map((b) => b.textContent.trim()), text);
    assert.deepEqual(await at('old wording read better'), ['New wording of the closing paragraph.']);
    assert.deepEqual(await at('Why drop this paragraph'), ['keep one']);
    assert.ok(by('Why drop this paragraph').top < by('old wording read better').top, 'in the order of the text');
    // the file tree counts the same threads in both views
    const count = () => R((p) => document.querySelector(`#files button[data-path="${p}"]`)?.innerText.replace(/\s+/g, ' '), FILE);
    const inClean = await count();
    await seg('Rendered').click();
    assert.equal(await count(), inClean);
    await seg('Clean').click();
  });

  await step('clean: beside the page a thread on removed text is a one-line placeholder; "Show in Rendered" leads to the thread and its text', async () => {
    const look = () => R((c) => [...document.querySelectorAll(`${c} .rico-margin .thread`)].map((t) => {
      const shown = (e) => !!e && e.getClientRects().length > 0;
      return { text: t.textContent.replace(/\s+/g, ' '), stub: t.classList.contains('gone-stub'), h: Math.round(t.getBoundingClientRect().height), line: shown(t.querySelector('.gmark')), body: shown(t.querySelector('.who')), reply: shown([...t.querySelectorAll('button')].find((b) => b.textContent === 'Reply')) };
    }), CARD);
    const t = await look();
    const gone = t.filter((x) => x.stub);
    assert.equal(gone.length, 2, JSON.stringify(t));
    for (const g of gone) assert.ok(g.line && !g.body && !g.reply && g.h <= 40, 'one line, nothing else of the thread: ' + JSON.stringify(g));
    assert.ok(gone.some((g) => /On removed text · alice Why drop this paragraph\?/.test(g.text)), gone.map((g) => g.text).join(' | '));
    const kept = t.find((x) => !x.stub);
    assert.ok(kept.body && kept.reply && !kept.line && kept.h > 60, 'a thread on current text is whole: ' + JSON.stringify(kept));
    await page.mouse.move(5, 5);
    await page.screenshot({ path: path.join(root, 'e2e', 'clean-placeholder.png') });
    // the way to it: the file goes to Rendered, where the removed paragraph and the whole thread are
    await page.locator(`${CARD} .rico-margin .thread`, { hasText: 'Why drop this paragraph' }).getByRole('button', { name: 'Show in Rendered' }).click();
    await page.waitForFunction((c) => document.querySelector(`${c} .rico-doc .rm`), CARD, { timeout: 5000 });
    assert.equal(await pressed(), 'Rendered:true Clean:false Source diff:false');
    const back = await look();
    assert.ok(back.every((x) => !x.stub && !x.line && x.body), JSON.stringify(back));
    assert.equal(await R((c) => { const card = [...document.querySelectorAll(`${c} .rico-margin .thread`)].find((x) => x.textContent.includes('Why drop this paragraph')); return card.classList.contains('flash') || card.contains(document.activeElement); }, CARD), true, 'the thread is pointed out');
    await seg('Clean').click();
  });

  await step('clean: a thread parked beside a block it is not about lights up nothing; one beside what replaced its text lights that up', async () => {
    const lit = () => R((c) => ({ hl: [...document.querySelectorAll(`${c} .rico-doc .hl`)].map((e) => e.textContent.trim()), ranges: CSS.highlights?.get('rico-hl')?.size || 0 }), CARD);
    const ribbon = (text) => R(([c, text]) => { const v = window.__rico.views.get('docs/removed.md'); const it = v.marginItems.find((i) => i.card.innerText.includes(text)); return getComputedStyle(it.ribbon).display; }, [CARD, text]);
    await page.locator(`${CARD} .rico-margin .thread`, { hasText: 'Why drop this paragraph' }).hover();
    await page.waitForTimeout(150);
    assert.deepEqual(await lit(), { hl: [], ranges: 0 });
    assert.equal(await ribbon('Why drop this paragraph'), 'none');
    await page.locator(`${CARD} .rico-margin .thread`, { hasText: 'old wording read better' }).hover();
    await page.waitForTimeout(150);
    const l = await lit();
    assert.ok(l.hl.includes('New wording of the closing paragraph.') || l.ranges > 0, JSON.stringify(l));
    assert.notEqual(await ribbon('old wording read better'), 'none');
    await page.mouse.move(5, 5);
  });

  await step('clean: a thread that runs from removed text to current text (or back) is beside the current text it covers', async () => {
    const mixed = (id, o) => ({ ...fake.state.comments.find((c) => c.id === 301), id, ...o });
    fake.state.comments.push(mixed(304, { side: 'RIGHT', line: 7, original_line: 7, start_side: 'LEFT', start_line: 5, original_start_line: 5, body: 'Mixed A: paragraph gone, item added?' }));
    fake.state.comments.push(mixed(305, { side: 'LEFT', line: 16, original_line: 16, start_side: 'RIGHT', start_line: 7, original_start_line: 7, body: 'Mixed B: from the new item to the old closing words' }));
    fake.state.version++;
    await open();
    await page.waitForFunction((c) => document.querySelectorAll(`${c} .rico-margin .thread`).length === 5, CARD, { timeout: 8000 });
    await seg('Clean').click();
    const at = (text) => R((text) => window.__rico.views.get('docs/removed.md').marginItems.find((i) => i.card.innerText.includes(text))?.blocks.map((b) => b.textContent.trim().replace(/\s+/g, ' ')), text);
    assert.equal((await threads()).length, 5);
    assert.equal(await R((c) => document.querySelectorAll(`${c} .rico-margin .note`).length, CARD), 0);
    assert.deepEqual(await at('Mixed A'), ['keep one', 'keep two', 'added item']);
    assert.ok((await at('Mixed B')).includes('added item'), JSON.stringify(await at('Mixed B')));
    fake.state.comments = fake.state.comments.filter((c) => c.id !== 304 && c.id !== 305);
    fake.state.version++;
    await open();
    await page.waitForFunction((c) => document.querySelectorAll(`${c} .rico-margin .thread`).length === 3, CARD, { timeout: 8000 });
    await seg('Clean').click();
  });

  await step('clean: selecting text comments on the new file, in prose and in code', async () => {
    assert.deepEqual(await pick('New wording'), { label: 'Comments on line 14', side: 'RIGHT', start: 14, end: 14 });
    assert.deepEqual(await pick('fresh'), { label: 'Comments on line 17', side: 'RIGHT', start: 17, end: 17 });
    assert.deepEqual(await pick('added item'), { label: 'Comments on line 7', side: 'RIGHT', start: 7, end: 7 });
  });

  await step('clean stays clean when the file is drawn again (a setting changed) and when its threads are', async () => {
    await R(() => window.__rico.setMergeWords(false));
    assert.equal((await shape()).marks, 0);
    await R(() => window.__rico.setMergeWords(true));
    await R(() => window.__rico.setCodeWords(true));
    await R(() => window.__rico.setCodeWords(false));
    const s = await shape();
    assert.deepEqual([s.marks, s.blocks], [0, NEW]);
    assert.equal((await threads()).length, 3);
  });

  await step('to Source diff and back to Clean: still clean; Rendered puts every mark back as it was', async () => {
    await seg('Source diff').click();
    assert.equal(await pressed(), 'Rendered:false Clean:false Source diff:true');
    assert.ok(await R((c) => document.querySelectorAll(`${c} .rico-src tr`).length > 5, CARD));
    await seg('Clean').click();
    assert.equal(await pressed(), 'Rendered:false Clean:true Source diff:false');
    assert.equal((await shape()).marks, 0);
    await seg('Source diff').click();
    await seg('Rendered').click();
    assert.equal(await pressed(), 'Rendered:true Clean:false Source diff:false');
    assert.deepEqual(await shape(), before);
    assert.equal((await threads()).filter((t) => t.badges.includes('On removed text')).length, 0);
  });

  await step('switching keeps the line being read where it is, also when a removed block was at the top of the screen', async () => {
    await page.setViewportSize({ width: 1400, height: 420 });
    const head = () => R((c) => Math.round(document.querySelector(`${c} .file-header`).getBoundingClientRect().bottom), CARD);
    // the removed paragraph right under the header: the first thing below it that both views draw is the list
    await R((c) => { const rm = document.querySelector(`${c} .rico-doc .rm`); window.scrollBy(0, rm.getBoundingClientRect().top - 96); }, CARD); // (the header sticks under the toolbar: its bottom is at 93)
    await page.waitForTimeout(100);
    assert.ok(await R((c) => { const r = document.querySelector(`${c} .rico-doc .rm`).getBoundingClientRect(); return r.top; }, CARD) >= await head(), 'the removed paragraph is the first thing under the header');
    const was = await topOf('keep one');
    assert.ok(was > await head(), `the list is on screen below the header: ${was} vs ${await head()}, scrolled ${await R(() => scrollY)}`);
    await seg('Clean').click();
    assert.ok(Math.abs(await topOf('keep one') - was) <= 2, `${await topOf('keep one')} vs ${was}`);
    await seg('Rendered').click();
    assert.ok(Math.abs(await topOf('keep one') - was) <= 2, `${await topOf('keep one')} vs ${was}`);
    // from the source view with a removed line first under the header: the clean view has no such line, and shows the one after it
    await seg('Source diff').click();
    await R((c) => { const tr = [...document.querySelectorAll(`${c} .rico-src tr`)].find((r) => r.innerText.includes('This paragraph was removed entirely.')); window.scrollBy(0, tr.getBoundingClientRect().top - 96); }, CARD);
    await page.waitForTimeout(100);
    await seg('Clean').click();
    const list = await topOf('keep one');
    assert.ok(list >= await head() - 2 && list < await head() + 60, `the list that followed the removed paragraph is at the top: ${list} vs ${await head()}`);
    await seg('Rendered').click();
    await page.setViewportSize({ width: 1400, height: 900 });
  });

  await step('the Clean button says what it is for', async () => {
    assert.match(await seg('Clean').getAttribute('title'), /without the change marks/);
  });

  await step('phone: the three views fit the file header, each big enough to tap, and Clean works by tap', async () => {
    await page.close();
    await ctx.close();
    ctx = await browser.newContext({ ...devices['iPhone 13'] });
    page = null;
    await open();
    const g = await R((c) => {
      const card = document.querySelector(c).getBoundingClientRect();
      const kids = [...document.querySelectorAll(`${c} .file-header > *`)].filter((e) => e.getBoundingClientRect().width).map((e) => { const r = e.getBoundingClientRect(); return { k: e.className, l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom) }; });
      const btns = [...document.querySelectorAll(`${c} .seg button`)].map((b) => { const r = b.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; });
      return { card: { l: Math.round(card.left), r: Math.round(card.right) }, kids, btns, vw: innerWidth, sw: document.documentElement.scrollWidth };
    }, CARD);
    assert.ok(g.sw <= g.vw, `no sideways scroll: ${g.sw} vs ${g.vw}`);
    for (const k of g.kids) assert.ok(k.l >= g.card.l && k.r <= g.card.r, `${k.k} inside the card: ${JSON.stringify(k)} of ${JSON.stringify(g.card)}`);
    for (let i = 0; i < g.kids.length; i++) for (let j = i + 1; j < g.kids.length; j++) { const a = g.kids[i], b = g.kids[j]; assert.ok(a.r <= b.l + 1 || b.r <= a.l + 1 || a.b <= b.t + 1 || b.b <= a.t + 1, `${a.k} and ${b.k} overlap: ${JSON.stringify([a, b])}`); }
    assert.ok(g.btns.length === 3 && g.btns.every((b) => b.h >= 36 && b.w >= 44), JSON.stringify(g.btns));
    // two rows, as before there were three views: the name with its buttons, then the stats, the views and Viewed
    let rows = 0; // (a row: things that overlap vertically; the next one starts below everything before it)
    let bottom = -Infinity;
    for (const k of [...g.kids].sort((a, b) => a.t - b.t)) { if (k.t >= bottom) rows++; bottom = Math.max(bottom, k.b); }
    assert.equal(rows, 2, JSON.stringify(g.kids));
    assert.equal(await R(() => document.getElementById('tip').hidden), true, 'no tooltip left over the header by a tap');
    await page.locator(`${CARD} .file-header`).scrollIntoViewIfNeeded();
    await seg('Clean').tap();
    assert.equal(await pressed(), 'Rendered:false Clean:true Source diff:false');
    const s = await shape();
    assert.deepEqual([s.marks, s.blocks], [0, NEW]);
    assert.equal(await R(() => document.getElementById('tip').hidden), true);
    // on a phone a thread opens on a screen of its own, whole: no placeholder line there, and as many chips as in Rendered
    const chips = () => R((c) => [...document.querySelectorAll(`${c} .m-chip`)].map((x) => x.textContent.trim()).join(' '), CARD);
    const inClean = await chips();
    assert.ok(inClean.length > 0, 'the threads have chips');
    assert.equal(await R((c) => [...document.querySelectorAll(`${c} .thread .gmark`)].filter((e) => e.getClientRects().length).length, CARD), 0);
    await seg('Rendered').tap();
    assert.equal(await chips(), inClean);
    await seg('Clean').tap();
    await page.screenshot({ path: path.join(root, 'e2e', 'clean-phone.png') });
  });

  await step('no page errors', async () => { assert.deepEqual(errors, []); });
} finally {
  await browser.close();
  srv.kill();
  await fake.close();
}
if (failed) process.exit(1);
