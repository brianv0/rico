// End-to-end for code blocks edited in place (PR 11). A block with a changed line is drawn once, not as a red copy of the whole
// block above a green one: as a line diff (removed line, then the line that replaced it), or, from a button on the block or a
// setting, with only the changed words marked (like a merged paragraph). Selections in it still land on the right line of the
// right file.
// Real browser, fake GitHub.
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
const step = async (name, fn) => { try { await fn(); console.log('ok   ' + name); } catch (e) { failed = true; console.log('FAIL ' + name + '\n     ' + e.message.split('\n').slice(0, 8).join(' | ')); await page?.screenshot({ path: path.join(root, 'e2e', `fail-code-${++nfail}.png`) }).catch(() => {}); } };
const R = (fn, arg) => page.evaluate(fn, arg);
const URL11 = `http://127.0.0.1:${PORT}/github.com/acme/docs/pull/11/changes?file=docs/code.md`;

async function open(merge = 'on') {
  await page?.close();
  page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((m) => { try { localStorage.setItem('rico:merge', m); localStorage.setItem('rico:margin', 'aligned'); } catch { /* ignore */ } }, merge);
  await page.goto(URL11);
  await page.waitForFunction(() => document.querySelector('#doc .rm'), null, { timeout: 10000 }); // the old file is drawn in
}
// The code blocks of the page, in order, as the reader sees them: one line each, "-" removed, "+" added, "~" edited (with its
// {-removed-} and {+new+} words), " " unchanged.
const blocks = () => R(() => [...document.querySelectorAll('#doc pre')].filter((p) => !p.closest('.away')).map((pre) => {
  const code = pre.querySelector('code');
  const lines = [];
  let plain = '';
  const flush = () => { if (plain) plain.replace(/\n$/, '').split('\n').forEach((t) => lines.push(' ' + t)); plain = ''; };
  const marked = (n) => { const c = n.cloneNode(true); for (const w of c.querySelectorAll('.wdel')) w.textContent = `{-${w.textContent}-}`; for (const w of c.querySelectorAll('.wa')) w.textContent = `{+${w.textContent}+}`; return c.textContent; };
  for (const n of code.childNodes) {
    const k = n.nodeType !== 1 ? '' : n.classList.contains('cdel') ? '-' : n.classList.contains('cadd') ? '+' : n.classList.contains('cmix') ? '~' : '';
    if (!k) { plain += n.textContent; continue; }
    flush();
    lines.push(k + (k === '~' ? marked(n) : n.textContent).replace(/\n$/, ''));
  }
  flush();
  return { removed: !!pre.closest('.rm'), merged: !!pre.closest('.cmerge') || code.classList.contains('cmerge'), lines };
}));
const toggle = (i) => page.locator('#doc .cmode').nth(i);
// Where is `t` on screen? (the n-th time it appears in the document's text, collapsed old blocks aside)
const textBox = (t, nth = 0, scroll = false, within = '#doc') => R(([t, nth, scroll, within]) => {
  const w = document.createTreeWalker(document.querySelector(within), NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement.closest('.away') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  const nodes = [];
  let full = '';
  for (let n = w.nextNode(); n; n = w.nextNode()) { nodes.push({ n, start: full.length }); full += n.data; }
  let i = -1;
  for (let k = 0; k <= nth; k++) i = full.indexOf(t, i + 1);
  if (i < 0) throw new Error('no text ' + t);
  const locate = (pos) => { for (let k = nodes.length - 1; k >= 0; k--) if (nodes[k].start <= pos) return { node: nodes[k].n, off: pos - nodes[k].start }; };
  const a = locate(i);
  const z = locate(i + t.length - 1);
  if (scroll) a.node.parentElement.scrollIntoView({ block: 'center' });
  const r = document.createRange(); r.setStart(a.node, a.off); r.setEnd(z.node, z.off + 1);
  const rects = r.getClientRects(); const first = rects[0]; const last = rects[rects.length - 1];
  return { l: first.left, r: last.right, y: first.top + first.height / 2, y2: last.top + last.height / 2 };
}, [t, nth, scroll, within]);
// Drag over text with the real mouse, open the composer, and say what it would comment on.
async function pick(from, to = from, within = '#doc') {
  const nthFrom = 0;
  const nthTo = 0;
  await page.keyboard.press('Escape');
  await textBox(from, nthFrom, true, within);
  const A = await textBox(from, nthFrom, false, within);
  const B = from === to && nthFrom === nthTo ? A : await textBox(to, nthTo, false, within);
  await page.mouse.move(A.l + 1, A.y);
  await page.mouse.down();
  await page.mouse.move((A.l + B.r) / 2, (A.y + B.y2) / 2, { steps: 5 });
  await page.mouse.move(B.r - 0.5, B.y2, { steps: 5 });
  await page.mouse.up();
  await page.waitForFunction(() => !!window.__rico.state.sel && !document.getElementById('selbar').hidden, null, { timeout: 5000 });
  await page.click('#sb-comment');
  await page.waitForFunction(() => !!window.__rico.state.pending && !document.getElementById('composer').hidden, null, { timeout: 5000 });
  const out = await R(() => { const p = window.__rico.state.pending; return { label: document.getElementById('c-range').innerText, side: p.side, start: p.start, end: p.end, segs: p.segments.map((s) => `${s.lang || s.kind}:${s.text}`) }; });
  await page.keyboard.press('Escape');
  return out;
}

try {
  await step('a code block with one changed line is one block: the old line, then the new one, and the rest once', async () => {
    await open();
    const b = await blocks();
    const note = b[0];
    assert.equal(note.removed, false);
    assert.equal(note.merged, true);
    assert.deepEqual(note.lines, [
      '-django-locallibrary-tutorial/   # Django top level project folder',
      '+django_local_library/   # Django top level project folder',
      '   catalog/', '   locallibrary/', '   templates/', '     registration/',
    ]);
    // it is still the block inside the note, after the note's own paragraph: nothing is drawn above the note
    const where = await R(() => { const c = document.querySelector('#doc .cmerge'); const q = c.closest('blockquote, .markdown-alert'); return { inNote: !!q && !q.closest('.rm'), before: q?.previousElementSibling?.className || '', shown: [...document.querySelectorAll('#doc .rm:not(.away)')].map((e) => e.textContent.trim()) }; });
    assert.equal(where.inNote, true);
    assert.match(where.before, /\baway\b/); // the old block is there for threads on old lines, and takes no room
    assert.deepEqual(where.shown, ['print("old")']); // the only red block left on the page is the rewritten one
    assert.equal(await R(() => document.querySelector('#doc .rm.away').getBoundingClientRect().height), 0);
  });

  await step('lines: each edited line is two rows, the words that differ marked; rows span the block, also where a long line scrolls', async () => {
    const b = await blocks();
    assert.deepEqual(b.map((x) => [x.removed, x.merged]), [[false, true], [false, true], [false, true], [false, true], [false, true], [false, true], [true, false], [false, false], [false, true]]);
    assert.deepEqual(b[3].lines, [' name: ci', ' on: push', '+jobs: {}']);
    assert.deepEqual(b[4].lines, [' name = "rico"', '-debug = true', ' port = 8080']);
    assert.deepEqual(b[6].lines, [' print("old")']); // rewritten: nothing of it survived, so it is still two blocks
    assert.deepEqual(b[7].lines, [' import antigravity']);
    // the removed code of the list item is not drawn as a list of its own above the list
    assert.equal(await page.locator('#doc .rm:not(.away) li').count(), 0);
    // a block that only lost a line is a changed block (a green bar), not context
    const kinds = await R(() => [...document.querySelectorAll('#doc .cmerge')].map((c) => (c.classList.contains('chg') ? 'chg' : c.classList.contains('ctx') ? 'ctx' : '?')));
    assert.deepEqual(kinds, ['chg', 'chg', 'chg', 'chg', 'chg', 'chg', 'chg']);
    assert.deepEqual(b[1].lines, [
      ' /* a comment that runs', '-   over the changed line', '+   over the edited line', '    and ends here */', ' const greeting = `hello', '   ${name}`;',
      ' export function run(a, b) {', '-  return a + b;', '+  return a * b;', ' }',
    ]);
    assert.deepEqual(b[2].lines, ['-npm install rico', '+npm install --save rico', ' npm run build']);
    assert.deepEqual(b[5].lines.map((l) => l.slice(0, 13)), [' first', '-', ' second', '-curl -sS htt', '+curl -sS htt', ' last']);
    assert.deepEqual(b[8].lines, ['-make old', '+make new', ' make test']);
    const m = await R(() => [...document.querySelectorAll('#doc .cmerge')].map((c) => ({ wd: [...c.querySelectorAll('.cdel .wd')].map((e) => e.textContent), wa: [...c.querySelectorAll('.cadd .wa')].map((e) => e.textContent) })));
    assert.deepEqual(m[1], { wd: ['changed', '+'], wa: ['edited', '*'] });
    assert.deepEqual(m[2], { wd: [], wa: ['--save'] });
    assert.equal(await R(() => [...document.querySelectorAll('#doc .cmerge')][1].querySelectorAll('.cdel .hljs-comment, .cadd .hljs-comment').length), 2);
    const g = await R(() => {
      const c = [...document.querySelectorAll('#doc .cmerge')][5];
      const pre = c.closest('pre');
      const rows = [...c.querySelectorAll('.cdel, .cadd')].map((e) => { const r = e.getBoundingClientRect(); return { w: r.width, h: r.height, l: r.left }; });
      const p = pre.getBoundingClientRect();
      return { rows, scrollW: pre.scrollWidth, clientW: pre.clientWidth, left: p.left, mark: getComputedStyle(c.querySelector('.cdel'), '::before').content };
    });
    assert.ok(g.scrollW > g.clientW + 100, 'the long line scrolls');
    for (const r of g.rows) {
      assert.ok(r.w >= g.scrollW - 1, `row ${r.w}px wide in a block that scrolls ${g.scrollW}px`);
      assert.ok(r.h >= 15 && r.h <= 26, `row height ${r.h}`); // the removed blank line too
      assert.ok(Math.abs(r.l - g.left) <= 2, 'rows start at the block\'s edge');
    }
    assert.equal(g.mark, '"−"'); // not colour alone
    // the button does not go with the code when a long line is scrolled
    const x0 = (await toggle(3).boundingBox()).x;
    await R(() => { [...document.querySelectorAll('#doc .cmerge')][5].closest('pre').scrollLeft = 300; });
    assert.equal((await toggle(3).boundingBox()).x, x0);
    await R(() => { [...document.querySelectorAll('#doc .cmerge')][5].closest('pre').scrollLeft = 0; });
    // jumping to the block (a thread, the next change) does not slide its long line, and the − / + in its padding, sideways
    assert.equal(await R(() => { const c = [...document.querySelectorAll('#doc .cmerge')][5]; c.scrollIntoView({ block: 'center' }); return c.closest('pre').scrollLeft; }), 0);
    await page.screenshot({ path: path.join(root, 'e2e', 'code-lines.png'), fullPage: true });
  });

  await step('lines: the new line is a comment on the new file, the old line on the old file; a selection across a removed line quotes it as a diff', async () => {
    let s = await pick('django_local_library');
    assert.deepEqual([s.label, s.side, s.start, s.end], ['Comments on line 9', 'RIGHT', 9, 9]);
    s = await pick('django-locallibrary-tutorial');
    assert.deepEqual([s.label, s.side, s.start, s.end], ['Comments on removed line 9', 'LEFT', 9, 9]);
    s = await pick('return a + b');
    assert.deepEqual([s.label, s.side], ['Comments on removed line 27', 'LEFT']);
    s = await pick('return a * b');
    assert.deepEqual([s.label, s.side], ['Comments on line 27', 'RIGHT']);
    s = await pick('make old');
    assert.deepEqual([s.label, s.side], ['Comments on removed line 75', 'LEFT']);
    s = await pick('make new');
    assert.deepEqual([s.label, s.side], ['Comments on line 74', 'RIGHT']);
    s = await pick('jobs: {}');
    assert.deepEqual([s.label, s.side], ['Comments on line 47', 'RIGHT']);
    s = await pick('locallibrary/');
    assert.deepEqual([s.label, s.side], ['Comments on line 11', 'RIGHT']);
    s = await pick('npm run build');
    assert.deepEqual([s.label, s.side], ['Comments on line 37', 'RIGHT']);
    s = await pick('make test');
    assert.deepEqual([s.label, s.side], ['Comments on line 75', 'RIGHT']);
    s = await pick('second');
    assert.deepEqual([s.label, s.side], ['Comments on line 61', 'RIGHT']);
    s = await pick('export function', 'return a * b');
    assert.deepEqual([s.side, s.start, s.end], ['RIGHT', 26, 27]);
    assert.deepEqual(s.segs, ['js:export function run(a, b) {\n  return a * b;', 'diff:-   return a + b;']);
  });

  await step('the button on a block switches it to changed words only and back; it is a real button, clear of the code, and only where a line was edited', async () => {
    assert.equal(await page.locator('#doc .cmode').count(), 5); // not on "lines added only" or "lines removed only": both ways read the same
    const t = toggle(0);
    assert.equal(await t.getAttribute('aria-pressed'), 'false');
    assert.equal(await t.getAttribute('aria-label'), 'Changed words only');
    await t.hover(); // (brings it on screen; the tip goes away when the page scrolls, so the pointer comes back to it once it is still)
    await page.waitForTimeout(200);
    const bb = await t.boundingBox();
    await page.mouse.move(5, 5);
    await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForFunction(() => !document.getElementById('tip').hidden);
    assert.equal(await page.locator('#tip').innerText(), 'Show only the changed words');
    const clear = () => R(() => [...document.querySelectorAll('#doc .cmode')].map((b) => {
      const r = b.getBoundingClientRect();
      const pre = b.parentElement.nextElementSibling;
      const p = pre.getBoundingClientRect();
      const first = document.createRange(); first.selectNodeContents(pre.querySelector('code')); const f = first.getClientRects()[0];
      return { tag: pre.tagName, aboveText: r.bottom <= f.top + 1, onBlock: r.right <= p.right && r.left >= p.left && r.bottom > p.top && r.top < p.top, inText: /\S/.test(b.textContent) };
    }));
    for (const c of await clear()) assert.deepEqual(c, { tag: 'PRE', aboveText: true, onBlock: true, inText: false });
    await t.click();
    assert.equal(await t.getAttribute('aria-pressed'), 'true');
    assert.equal(await t.getAttribute('aria-label'), 'Changed words only'); // a toggle: its name stays, its state and its tip change
    assert.equal(await page.locator('#tip').innerText(), 'Show as a line diff');
    assert.deepEqual((await blocks())[0].lines, [
      '~{-django-locallibrary-tutorial-}{+django_local_library+}/   # Django top level project folder',
      '   catalog/', '   locallibrary/', '   templates/', '     registration/',
    ]);
    assert.equal(await R(() => document.querySelector('#doc .cmerge').querySelectorAll('.cdel, .cadd').length), 0);
    assert.equal((await blocks())[1].lines[1], '-   over the changed line'); // the other blocks stay as they were
    // the keyboard: it takes focus and Enter switches it back
    await t.focus();
    await page.keyboard.press('Enter');
    assert.equal(await t.getAttribute('aria-pressed'), 'false');
    assert.equal((await blocks())[0].lines[0], '-django-locallibrary-tutorial/   # Django top level project folder');
    // a block keeps the way it is shown when the file is drawn again
    await toggle(1).click();
    await R(() => window.__rico.setMergeWords(true));
    await page.waitForFunction(() => document.querySelector('#doc .cmerge'));
    assert.deepEqual(await R(() => [...document.querySelectorAll('#doc .cmode')].map((b) => b.getAttribute('aria-pressed'))), ['false', 'true', 'false', 'false', 'false']);
    assert.equal((await blocks())[1].lines[1], '~   over the {-changed-}{+edited+} line');
  });

  await step('Settings, Code diff: changed words becomes the way every block is drawn, the buttons start over, and it is remembered', async () => {
    await page.click('#settings > summary');
    assert.equal(await page.innerText('#code-toggle'), 'Code diff: lines');
    await page.click('#code-toggle');
    assert.equal(await page.innerText('#code-toggle'), 'Code diff: changed words');
    assert.equal(await page.getAttribute('#code-toggle', 'aria-pressed'), 'true');
    await page.click('#settings > summary');
    assert.equal(await page.locator('#doc .cdel .wd, #doc .cadd .wa').count(), 0); // no edited line is two rows any more
    assert.deepEqual(await R(() => [...document.querySelectorAll('#doc .cmode')].map((b) => b.getAttribute('aria-pressed'))), ['true', 'true', 'true', 'true', 'true']); // block 1 too: its own switch is forgotten
    assert.equal(await R(() => localStorage.getItem('rico:code')), 'words');
    await open(); // a new page: still changed words
    assert.equal((await blocks())[0].lines[0], '~{-django-locallibrary-tutorial-}{+django_local_library+}/   # Django top level project folder');
    // and one block can still be shown the other way
    await toggle(0).click();
    assert.equal(await toggle(0).getAttribute('aria-pressed'), 'false');
    assert.equal((await blocks())[0].lines[0], '-django-locallibrary-tutorial/   # Django top level project folder');
    await toggle(0).click();
    await page.mouse.move(5, 5);
  });

  await step('words: every edited line is one line and keeps its highlighting; lines that went or came are rows of their own', async () => {
    const b = await blocks();
    assert.deepEqual(b[1].lines, [
      ' /* a comment that runs', '~   over the {-changed-}{+edited+} line', '    and ends here */', ' const greeting = `hello', '   ${name}`;',
      ' export function run(a, b) {', '~  return a {-+-}{+*+} b;', ' }',
    ]);
    // a comment that runs over three lines: its edited middle line is still a comment
    assert.equal(await R(() => [...document.querySelectorAll('#doc .cmerge')][1].querySelectorAll('.cmix .hljs-comment').length > 0), true);
    assert.deepEqual(b[2].lines, ['~npm install {+--save+} rico', ' npm run build']);
    assert.deepEqual(b[3].lines, [' name: ci', ' on: push', '+jobs: {}']);
    assert.deepEqual(b[4].lines, [' name = "rico"', '-debug = true', ' port = 8080']);
    assert.deepEqual(b[5].lines.map((l) => l.slice(0, 13)), [' first', '-', ' second', '~curl -sS htt', ' last']);
    assert.match(b[5].lines[3], /--channel \{-stable-\}\{\+beta\+\}$/);
    assert.deepEqual(b[6].lines, [' print("old")']); // rewritten: nothing of it survived, so it is still two blocks
    assert.deepEqual(b[7].lines, [' import antigravity']);
    assert.deepEqual(b[8].lines, ['~make {-old-}{+new+}', ' make test']);
    // an edited line says so at its start (the word may be past the edge of a long line), and not by colour alone
    assert.equal(await R(() => getComputedStyle(document.querySelector('#doc .cmix'), '::before').content), '"±"');
    assert.equal(await R(() => getComputedStyle(document.querySelector('#doc .cmix .wdel')).textDecorationLine), 'line-through');
    await page.screenshot({ path: path.join(root, 'e2e', 'code-words.png'), fullPage: true });
  });

  await step('words: a struck word is a comment on the old line, the word next to it on the new line; lines below keep their numbers', async () => {
    let s = await pick('django_local_library');
    assert.deepEqual([s.label, s.side, s.start, s.end], ['Comments on line 9', 'RIGHT', 9, 9]);
    assert.deepEqual(s.segs, ['code:> django_local_library/   # Django top level project folder']);
    s = await pick('django-locallibrary-tutorial');
    assert.deepEqual([s.label, s.side, s.start, s.end], ['Comments on removed line 9', 'LEFT', 9, 9]);
    assert.deepEqual(s.segs, ['code:> django-locallibrary-tutorial/   # Django top level project folder']);
    s = await pick('locallibrary/');
    assert.deepEqual([s.label, s.side], ['Comments on line 11', 'RIGHT']);
    s = await pick('changed'); // the struck word of the comment's middle line
    assert.deepEqual([s.label, s.side], ['Comments on removed line 22', 'LEFT']);
    s = await pick('return a');
    assert.deepEqual([s.label, s.side], ['Comments on line 27', 'RIGHT']);
    s = await pick('old', 'old', '#doc pre.cmerge'); // indented code: "make old" was line 75 of the old file
    assert.deepEqual([s.label, s.side], ['Comments on removed line 75', 'LEFT']);
    s = await pick('make test');
    assert.deepEqual([s.label, s.side], ['Comments on line 75', 'RIGHT']);
    s = await pick('debug = true');
    assert.deepEqual([s.label, s.side], ['Comments on removed line 53', 'LEFT']);
    s = await pick('port = 8080');
    assert.deepEqual([s.label, s.side], ['Comments on line 54', 'RIGHT']);
    // across a struck word: the new lines, with the old line quoted as a diff
    s = await pick('export function', 'b;');
    assert.deepEqual([s.side, s.start, s.end], ['RIGHT', 26, 27]);
    assert.deepEqual(s.segs, ['js:export function run(a, b) {\n  return a * b;', 'diff:-   return a + b;']);
  });

  await step('back to lines for the rest', async () => {
    await R(() => window.__rico.setCodeWords(false));
    assert.equal((await blocks())[0].lines[0], '-django-locallibrary-tutorial/   # Django top level project folder');
    assert.equal(await R(() => localStorage.getItem('rico:code')), 'lines');
  });

  await step('a thread on a removed line sits beside the merged block, not beside the collapsed old one above the note', async () => {
    const left = (id, line, body) => ({ id, side: 'LEFT', path: 'docs/code.md', line, original_line: line, body, author_association: 'MEMBER', user: { login: 'alice', avatar_url: null }, created_at: '2026-12-05T10:00:00Z', html_url: `https://github.com/acme/docs/pull/11#discussion_r${id}` });
    fake.state.comments11 = [left(1101, 9, 'Why the rename?'), left(1102, 53, 'Was debug meant to go?')];
    fake.state.version++;
    await open();
    await page.waitForFunction(() => document.querySelectorAll('#margin .thread').length === 2, null, { timeout: 8000 });
    await page.waitForTimeout(400);
    const g = await R(() => {
      const top = (e) => e.getBoundingClientRect().top;
      const card = (t) => top([...document.querySelectorAll('#margin .thread')].find((c) => c.innerText.includes(t)));
      const m = [...document.querySelectorAll('#doc .cmerge')];
      return { rename: card('Why the rename'), note: top(m[0].closest('pre')), away: top(document.querySelector('#doc .rm.away')), debug: card('Was debug'), toml: top(m[4].closest('pre')) };
    });
    assert.ok(g.note - g.away > 40, 'the collapsed old block is above the note, well away from the code');
    assert.ok(Math.abs(g.rename - g.note) < 24, `the thread is beside the code block (${g.rename} vs ${g.note}), not beside the note's first line (${g.away})`);
    assert.ok(Math.abs(g.debug - g.toml) < 24, `${g.debug} vs ${g.toml}`);
    // hovering the card lights up the merged block
    await page.locator('#margin .thread', { hasText: 'Why the rename' }).hover();
    assert.equal(await R(() => document.querySelector('#doc .cmerge').classList.contains('hl') || CSS.highlights?.get('rico-hl')?.size > 0), true);
    await page.mouse.move(5, 5);
    fake.state.comments11 = [];
    fake.state.version++;
  });

  await step('with the word diff set to separate blocks, the old code block is shown whole again', async () => {
    await open('off');
    assert.equal(await page.locator('#doc .cmerge').count(), 0);
    assert.equal(await page.locator('#doc .rm.away').count(), 0);
    const b = await blocks();
    assert.equal(b.filter((x) => x.removed).length, 7);
    const s = await pick('django-locallibrary-tutorial');
    assert.deepEqual([s.label, s.side], ['Comments on removed line 9', 'LEFT']);
  });

  await step('phone: the button is on screen, big enough to tap, clear of the code, and a tap switches the block', async () => {
    await page.close();
    await ctx.close();
    ctx = await browser.newContext({ ...devices['iPhone 13'] });
    page = null;
    await open();
    const t = toggle(0);
    await t.scrollIntoViewIfNeeded();
    const g = await R(() => { const b = document.querySelector('#doc .cmode'); const r = b.getBoundingClientRect(); const pre = b.parentElement.nextElementSibling; const f = document.createRange(); f.selectNodeContents(pre.querySelector('code')); return { l: r.left, r: r.right, w: r.width, h: r.height, bottom: r.bottom, text: f.getClientRects()[0].top, vw: innerWidth }; });
    assert.ok(g.l >= 0 && g.r <= g.vw, `on screen: ${g.l}..${g.r} of ${g.vw}`);
    assert.ok(g.w >= 30 && g.h >= 28, `${g.w}x${g.h}`);
    assert.ok(g.bottom <= g.text + 1, 'above the first line of code');
    assert.equal((await blocks())[0].lines[0], '-django-locallibrary-tutorial/   # Django top level project folder');
    await t.tap();
    assert.equal(await t.getAttribute('aria-pressed'), 'true');
    assert.equal((await blocks())[0].lines[0], '~{-django-locallibrary-tutorial-}{+django_local_library+}/   # Django top level project folder');
    await page.screenshot({ path: path.join(root, 'e2e', 'code-phone.png') });
  });

  await step('no page errors', async () => { assert.deepEqual(errors, []); });
} finally {
  await browser.close();
  srv.kill();
  await fake.close();
}
if (failed) process.exit(1);
