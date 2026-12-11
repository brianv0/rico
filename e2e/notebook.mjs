// End-to-end for Jupyter notebooks (PR 18 of the fake GitHub): a notebook edited and re-run, one added, one left with a merge
// conflict, and Jupyter's autosaved copy.
// - every block knows the JSON lines it came from: a markdown cell's blocks, a code cell's code, each output;
// - the diff is drawn the markdown way: changed words in a markdown cell, an edited code cell and a changed text output once as a
//   line diff, a plot that changed marked (and compared in its box), a removed cell in red after the cell it followed;
// - a selection anchors to its lines, and a quote of code is the code, not the JSON strings it is stored in; a selection from a
//   cell's code into its output covers both (the file holds the output first);
// - an output only a script draws is a placeholder and is listed as not shown;
// - a notebook that is not JSON is shown as its source; the autosaved copy is not a document.
// Real browser, fake GitHub.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startFake } from '../test/fake-github.js';
import { testPort } from './port.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const fake = await startFake();
const PORT = testPort(6800, 300);
const srv = spawn('node', ['server.js'], { cwd: root, env: { ...process.env, PORT, GITHUB_TOKEN: 't', GITHUB_API_URL: `http://127.0.0.1:${fake.port}` } });
await new Promise((r) => srv.stdout.on('data', (d) => String(d).includes('running') && r()));
const browser = await chromium.launch();
const errors = [];
const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
let page;
let failed = false;
let nfail = 0;
const step = async (name, fn) => { try { await fn(); console.log('ok   ' + name); } catch (e) { failed = true; console.log('FAIL ' + name + '\n     ' + e.message.split('\n').slice(0, 8).join(' | ')); await page?.screenshot({ path: path.join(root, 'e2e', `fail-notebook-${++nfail}.png`) }).catch(() => {}); } };
const R = (fn, arg) => page.evaluate(fn, arg);
const pr = (n, q = '') => `http://127.0.0.1:${PORT}/github.com/acme/docs/pull/${n}/changes${q}`;
const NB = 'docs/analysis.ipynb';

async function open(url) {
  await page?.close();
  page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()} ${r.request().postData() || ''}`); });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(() => { try { localStorage.setItem('rico:merge', 'on'); localStorage.setItem('rico:code', 'lines'); localStorage.setItem('rico:margin', 'aligned'); } catch { /* ignore */ } });
  await page.goto(url);
}
const waitLoaded = (p, timeout = 15000) => page.waitForFunction((p) => window.__rico?.views.get(p)?.loaded, p, { timeout });
const card = (p) => `.file-card[data-path="${p}"]`;

// Where is `t` on screen? (the text of the active file, across element boundaries; old words and lines struck through are skipped)
const textBox = (t, scroll = false) => R(([t, scroll]) => {
  const w = document.createTreeWalker(document.getElementById('doc'), NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement.closest('.away, .wdel, .cdel, .rm') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  const nodes = [];
  let full = '';
  for (let n = w.nextNode(); n; n = w.nextNode()) { nodes.push({ n, start: full.length }); full += n.data; }
  const i = full.indexOf(t);
  if (i < 0) throw new Error('no text ' + t);
  const locate = (pos) => { for (let k = nodes.length - 1; k >= 0; k--) if (nodes[k].start <= pos) return { node: nodes[k].n, off: pos - nodes[k].start }; };
  const a = locate(i);
  const z = locate(i + t.length - 1);
  if (scroll) a.node.parentElement.scrollIntoView({ block: 'center', behavior: 'instant' });
  const r = document.createRange(); r.setStart(a.node, a.off); r.setEnd(z.node, z.off + 1);
  const rects = r.getClientRects();
  return { l: rects[0].left, r: rects[rects.length - 1].right, y: rects[0].top + rects[0].height / 2, y2: rects[rects.length - 1].top + rects[rects.length - 1].height / 2 };
}, [t, scroll]);
async function drag(from, to) {
  await textBox(from, true); // scroll it into view first, then measure both ends
  const A = await textBox(from);
  const B = await textBox(to);
  await R(() => { window.__prevSel = window.__rico.state.sel; });
  await page.mouse.move(A.l + 1, A.y);
  await page.mouse.down();
  await page.mouse.move((A.l + B.r) / 2, (A.y + B.y2) / 2, { steps: 5 });
  await page.mouse.move(B.r - 0.5, B.y2, { steps: 5 });
  await page.mouse.up();
  await page.waitForFunction(() => !!window.__rico.state.sel && window.__rico.state.sel !== window.__prevSel && !document.getElementById('selbar').hidden, null, { timeout: 5000 });
  return R(() => { const s = window.__rico.state.sel; return { start: s.start, end: s.end, side: s.side, quote: s.quote, quoteMd: s.quoteMd }; });
}
const clearSel = () => page.mouse.click(5, 300);

try {
  await step('the notebooks get cards; Jupyter\'s autosaved copy does not', async () => {
    await open(pr(18, `?file=${NB}`));
    await waitLoaded(NB);
    assert.deepEqual(await R(() => [...document.querySelectorAll('#cards .file-card')].map((c) => c.dataset.path)), [NB, 'docs/pictures.ipynb', 'docs/revenue.ipynb', 'docs/scratch.ipynb', 'docs/broken.ipynb']);
    assert.match(await R(() => document.getElementById('viewed-count').textContent), /^0 \/ 5 (documents|files) viewed$/);
  });

  await step('every block carries the JSON lines it came from', async () => {
    const got = await R((sel) => {
      const d = document.querySelector(sel + ' .rico-doc');
      const live = (q) => [...d.querySelectorAll(q)].filter((e) => !e.closest('.rm, .away')).map((e) => e.dataset.l);
      return {
        h1: live('h1[data-l]'), items: live('li[data-l]'), code: live('.nb-input code[data-l]'), stream: live('.nb-stream code[data-l]'),
        html: live('.nb-html[data-l]'), rows: live('.nb-html tr[data-l]'), img: live('.nb-img[data-l]'), ph: live('.nb-placeholder[data-l]'),
        prompts: [...d.querySelectorAll('.nb-prompt')].filter((e) => !e.closest('.rm')).map((e) => e.textContent),
      };
    }, card(NB));
    assert.deepEqual(got.h1, ['7-8']); // "# Quarterly revenue" is line 8
    assert.deepEqual(got.items, ['11-12', '12-13']);
    assert.deepEqual(got.code, ['30-34', '96-98', '118-120', '141-142', '173-175']); // exactly the lines of the source strings
    assert.deepEqual(got.stream, ['25-26']);
    assert.deepEqual(got.html, ['45-82']);
    assert.deepEqual(got.rows, ['57-62', '64-69', '69-74', '74-79']); // a DataFrame's rows, "<tr>" to "</tr>" (it writes a cell to a line)
    assert.deepEqual(got.img, ['108-109']);
    assert.deepEqual(got.ph, ['150-171']);
    assert.deepEqual(got.prompts, ['In [1]:', 'In [2]:', 'Out[2]:', 'In [3]:', 'In [4]:', 'In [5]:']);
  });

  await step('the diff, the markdown way: words in a cell, lines in code and output, the plot marked, a removed cell after the cell it followed', async () => {
    const got = await R((sel) => {
      const d = document.querySelector(sel + ' .rico-doc');
      const p = [...d.querySelectorAll('p.wmerge')][0];
      const cells = [...d.children];
      const removed = [...d.querySelectorAll('.rm:not(.away)')];
      const caveat = removed.find((r) => r.textContent.includes('Returns are not subtracted'));
      const sib = (e, dir) => { let x = e && e[dir]; while (x && x.classList.contains('away')) x = x[dir]; return x; }; // (an old block merged into its new self)
      return {
        words: p && [[...p.querySelectorAll('.wdel')].map((x) => x.textContent), [...p.querySelectorAll('.wa')].map((x) => x.textContent)],
        code: [...d.querySelectorAll('code.cmerge .cdel, code.cmerge .cadd')].map((x) => x.className.split(' ')[0] + ' ' + x.textContent.trim()),
        img: !!d.querySelector('.nb-img .imgchg'),
        // the removed markdown cell sits between the table cell (with its output) and the plot cell
        caveatAfter: caveat && sib(caveat, 'previousElementSibling')?.querySelector('.nb-prompt')?.textContent,
        caveatBefore: caveat && sib(caveat, 'nextElementSibling')?.querySelector('.nb-prompt')?.textContent,
        caveatTop: caveat && cells.includes(caveat),
        added: [...d.querySelectorAll('h2.chg, p.chg:not(.wmerge):not(.nb-img)')].map((e) => e.textContent.trim().slice(0, 20)),
        rows: [...d.querySelectorAll('.nb-html tr.rm, .nb-html tr.chg')].map((e) => `${e.classList.contains('rm') ? 'old' : 'new'} ${e.textContent.replace(/\s+/g, ' ').trim()}`),
        tables: d.querySelectorAll('.nb-html table').length,
      };
    }, card(NB));
    assert.deepEqual(got.words, [['2025'], ['2026']]);
    assert.deepEqual(got.code, ['cdel 1480 orders', 'cadd 1532 orders', 'cdel ax = summary.plot.bar(color="tab:blue")', 'cadd ax = summary.plot.bar(color="tab:green")']);
    assert.equal(got.img, true, 'the plot that changed is marked');
    assert.equal(got.caveatTop, true);
    assert.equal(got.caveatAfter, 'In [2]:');
    assert.equal(got.caveatBefore, 'In [3]:');
    assert.deepEqual(got.added, ['Next steps', 'Add the returns expo']);
    assert.deepEqual(got.rows, ['old 1 South 95', 'new 1 South 101']); // the row that changed, as in a markdown table; one table
    assert.equal(got.tables, 1);
    await page.locator(card(NB)).screenshot({ path: path.join(root, 'e2e', 'notebook.png') });
  });

  await step('the changed plot opens as it was and is', async () => {
    await page.locator(`${card(NB)} .nb-img .imgchg`).scrollIntoViewIfNeeded();
    await page.locator(`${card(NB)} .nb-img .imgchg`).click();
    await page.waitForSelector('.ipop:not([hidden]) img', { timeout: 5000 });
    const srcs = await R(() => [...document.querySelectorAll('.ipop:not([hidden]) img')].map((i) => i.getAttribute('src').slice(0, 22)));
    assert.ok(srcs.filter((s) => s.startsWith('data:image/png;base64')).length >= 2, JSON.stringify(srcs));
    await page.locator('.ipop:not([hidden])').screenshot({ path: path.join(root, 'e2e', 'notebook-plot.png') });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.ipop:not([hidden])'));
  });

  await step('a selection anchors to its JSON lines, and a quote of code is the code', async () => {
    const prose = await drag('sales export', 'compares');
    assert.deepEqual([prose.start, prose.end, prose.side], [10, 10, 'RIGHT']);
    await clearSel();
    const code = await drag('df = pd', '"sales.csv")');
    assert.deepEqual([code.start, code.end], [33, 33]);
    assert.match(code.quoteMd, /```python\ndf = pd\.read_csv\("sales\.csv"\)\n```/);
    await clearSel();
    // part of a line, in code and in an output: that part is the quote, inline, and it goes along
    const name = await drag('read_csv', 'read_csv');
    assert.deepEqual([name.start, name.end, name.quote, name.quoteMd], [33, 33, 'read_csv', '> `read_csv`']);
    assert.equal(await R(() => window.__rico.state.sel.includeDefault), true);
    await clearSel();
    const count = await drag('1532', '1532');
    assert.deepEqual([count.start, count.end, count.quoteMd], [26, 26, '> `1532`']);
    assert.equal(await R(() => window.__rico.state.sel.includeDefault), true);
    await clearSel();
    // from a cell's code into its output: the file holds the output (25-26) above the code (30-34)
    const both = await drag('df = pd', '1532 orders');
    assert.deepEqual([both.start, both.end], [26, 34]); // not 26 to 33: line 34 is selected too, though neither end is on it
    await clearSel();
  });

  await step('an output only a script draws is listed as not shown', async () => {
    await page.click('#files .tree-file.step.k-list');
    await page.waitForSelector('#flow-panel:not([hidden]) .fp-row');
    const rows = await R(() => [...document.querySelectorAll('#flow-panel .fp-row')].map((r) => r.innerText.replace(/\s+/g, ' ')));
    assert.ok(rows.some((t) => /analysis\.ipynb:153 Output drawn by a script/.test(t)), rows.join('\n'));
    await page.keyboard.press('Escape');
  });

  await step('a notebook that is not JSON is shown as its source, and can be commented on', async () => {
    await waitLoaded('docs/broken.ipynb');
    const got = await R(() => { const d = document.querySelector('.file-card[data-path="docs/broken.ipynb"] .rico-doc'); return { note: d.querySelector('.render-err')?.textContent, code: d.querySelector('[data-k="fence"]')?.dataset.l }; });
    assert.match(got.note || '', /could not be rendered \(not valid JSON/);
    assert.equal(got.code, '0-9');
  });

  await step('pictures: one pasted behind the same text is changed; a removed output goes back into its own cell', async () => {
    const P = 'docs/pictures.ipynb';
    // a review comment on the bytes of the pasted picture (its cell's text is on other lines)
    const text = fs.readFileSync(path.join(root, 'test', 'fixtures', 'pictures.new.ipynb'), 'utf8').split('\n');
    const bytes = text.findIndex((l, i) => i > text.findIndex((x) => x.includes('"d.png"')) && l.includes('"image/png"')) + 1;
    fake.state.comments.push({ id: 1801, pr: 18, side: 'RIGHT', path: P, line: bytes, original_line: bytes, author_association: 'MEMBER', user: { login: 'alice', avatar_url: '' }, created_at: '2026-12-08T10:00:00Z', html_url: 'https://github.com/acme/docs/pull/18#discussion_r1801', body: 'This screenshot still shows the old logo.' });
    await open(pr(18, `?file=${P}`));
    await waitLoaded(P);
    const got = await R((sel) => {
      const d = document.querySelector(sel + ' .rico-doc');
      const what = (e) => (e.classList.contains('rm') ? 'gone ' : '') + (e.querySelector('img') ? 'picture' : e.textContent.trim().split('\n').pop()); // (a line diff: its new line)
      return {
        // each code cell, with what is drawn below its code; and what of the page is not a cell's
        page: [...d.children].filter((e) => !e.matches('.rico-bars, .cmode-at, .hidden-block, .away')).map((e) => (e.classList.contains('nb-code')
          ? `${e.querySelector('.nb-prompt').textContent} ${[...e.querySelectorAll(':scope > .nb-outs > :not(.away, .cmode-at)')].map(what).join(', ')}`
          : e.classList.contains('rm') ? `gone ${e.textContent.trim() || 'picture'}` : e.tagName)),
        pasted: [...d.querySelectorAll('img[data-nba]')].filter((i) => !i.closest('.rm, .away')).map((i) => `${i.alt} ${i.closest('.imgchg')?.dataset.ikind || '-'}`),
      };
    }, card(P));
    assert.deepEqual(got.page, [
      'H1', 'P', 'P', // A: the text did not change
      'In [1]: gone picture, drawn', // C: the first output went: above the one that followed it, below the code
      'In [2]: picture, drawn', // D
      'In [3]: picture, took 4 s', // E
      'P', // F
      'In [4]: drawn, gone picture', // H: the last output went
      'In [5]: gone picture', // I: every output went
      'gone plot_f()  # J: removed whole', 'gone picture', // J: the cell went, and goes back as a cell
      'P', 'P', // G
    ]);
    assert.deepEqual(got.pasted, ['diagram src', 'f added', 'same -']); // A: new bytes, same text; F: a picture added to the text; G
    // the thread on the picture's bytes is beside the picture, not the nearest text
    const thread = page.locator(`${card(P)} .rico-track .thread`, { hasText: 'still shows the old logo' });
    await thread.hover();
    assert.deepEqual(await R((sel) => [...document.querySelectorAll(sel + ' .rico-doc .hl')].map((e) => e.querySelector('img')?.alt || e.textContent.trim().slice(0, 30)), card(P)), ['diagram']);
    await page.mouse.move(5, 5);
    await page.locator(`${card(P)} .imgchg:has(img[alt="diagram"])`).click();
    await page.waitForSelector('.ipop:not([hidden]) img', { timeout: 5000 });
    const srcs = await R(() => [...document.querySelectorAll('.ipop:not([hidden]) img')].map((i) => i.getAttribute('src').slice(0, 22)));
    assert.ok(srcs.filter((x) => x.startsWith('data:image/png;base64')).length >= 2, JSON.stringify(srcs));
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.ipop:not([hidden])'));
    await page.locator(card(P)).screenshot({ path: path.join(root, 'e2e', 'notebook-pictures.png') });
  });

  await step('a click on a picture comments on it: on its own lines, saying which picture; a changed one from its box', async () => {
    const P = 'docs/pictures.ipynb';
    await open(pr(18, `?file=${P}`));
    await waitLoaded(P);
    const pics = await R((sel) => [...document.querySelectorAll(sel + ' .rico-doc img')].map((i) => ({ in: i.closest('.nb-cell')?.querySelector('.nb-prompt')?.textContent || '', out: !!i.closest('.nb-outs'), rm: !!i.closest('.rm'), away: !!i.closest('.away'), chg: i.closest('.imgchg')?.dataset.ikind || '', alt: i.alt })), card(P));
    const pending = () => R(() => { const p = window.__rico.state.pending; return p && { side: p.side, about: p.about, quote: p.quote, first: window.__rico.state.lines[p.start - 1], n: p.end - p.start + 1 }; });
    const closed = () => R(() => !window.__rico.state.pending && document.getElementById('composer').hidden && !document.querySelector('.lpop'));
    // a picture a cell drew (In [2]'s, unchanged): the lines of that output, named by its cell
    const d = pics.findIndex((x) => x.in.startsWith('In [2]') && x.out && !x.rm && !x.away);
    await page.locator(`${card(P)} .rico-doc img`).nth(d).click();
    let p = await pending();
    assert.deepEqual([p.side, p.about, p.quote], ['RIGHT', 'the picture In [2] drew', '']);
    assert.deepEqual(await R(() => [document.getElementById('c-quote').hidden, document.getElementById('c-quote').textContent]), [false, 'Re: the picture In [2] drew']); // what is posted says the same
    assert.match(p.first, /"image\/png"|"output_type"|\{/); // the output's own lines, not the code's
    await page.keyboard.press('Escape');
    assert.ok(await closed());
    // a pasted picture whose bytes changed: a click opens how it changed; its Comment button is on the lines of the new bytes
    const a = pics.findIndex((x) => x.chg === 'src');
    await page.locator(`${card(P)} .rico-doc img`).nth(a).click();
    await page.waitForSelector('.lpop .ip-comment');
    await page.click('.lpop .ip-comment');
    p = await pending();
    assert.equal(await R(() => document.querySelectorAll('.lpop').length), 0, 'the box closes');
    assert.deepEqual([p.side, p.about], ['RIGHT', `picture “${pics[a].alt}”`]);
    assert.match(p.first, /"d\.png": \{/);
    assert.equal(await R(() => { const r = document.getElementById('composer').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), true, 'the comment box is on screen');
    await page.keyboard.press('Escape');
    assert.ok(await closed());
    // a pointer over a picture shows a comment button: just outside its top right corner for a small picture (this one is 60 x 40),
    // inside it for a large one. It comments on that picture (a changed one too, with no box first), and goes a moment after the
    // pointer leaves (unless it reaches the button), on Escape, when it is used, and when the picture is redrawn
    const plus = () => R(() => { const b = document.querySelector('.img-plus'); return b.hidden ? null : b.getBoundingClientRect().toJSON(); });
    const gone = () => page.waitForFunction(() => document.querySelector('.img-plus').hidden, null, { timeout: 2000 });
    const pic = page.locator(`${card(P)} .rico-doc img`).nth(a);
    await pic.scrollIntoViewIfNeeded();
    await page.mouse.move(5, 300); // (scrolling can bring the picture under a pointer that then does not move: no hover)
    await pic.hover();
    let b = await plus();
    let r = await pic.evaluate((i) => { const o = i.closest('.imgchg').getBoundingClientRect(); return { x: o.x, y: o.y, width: o.width, height: o.height }; }); // (a changed picture: its outline, badge and all)
    assert.ok(b, 'shown');
    assert.ok(b.left >= r.x + r.width && b.left - (r.x + r.width) < 6 && Math.abs(b.top - r.y) < 2, `just outside the top right: ${JSON.stringify({ b, r })}`);
    await page.mouse.move(r.x + r.width + 2, r.y + r.height - 2, { steps: 3 }); // off the picture, below the button
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 }); // and up to it
    assert.ok(await plus(), 'still there when the pointer goes to it');
    await page.mouse.move(5, 300);
    await gone();
    await pic.hover();
    assert.ok(await plus());
    await page.keyboard.press('Escape');
    assert.equal(await plus(), null, 'Escape');
    await page.mouse.move(5, 300);
    await pic.hover();
    assert.ok(await plus());
    await R((sel) => document.querySelector(sel + ' button[data-mode="source"]').click(), card(P)); // the picture goes, the pointer stays
    await gone();
    await R((sel) => document.querySelector(sel + ' button[data-mode="rendered"]').click(), card(P));
    await waitLoaded(P);
    // a large picture holds the button inside its top right corner
    const big = page.locator(`${card(P)} .rico-doc img`).nth(d);
    await big.evaluate((i) => { i.style.width = '240px'; i.style.height = '160px'; });
    await big.scrollIntoViewIfNeeded();
    await page.mouse.move(5, 300);
    await big.hover();
    b = await plus();
    r = await big.boundingBox();
    assert.ok(b && b.right <= r.x + r.width && r.x + r.width - b.right < 12 && b.top >= r.y && b.top - r.y < 12, `inside the top right: ${JSON.stringify({ b, r })}`);
    await big.evaluate((i) => { i.style.width = ''; i.style.height = ''; });
    await page.mouse.move(5, 300);
    await pic.hover();
    await page.click('.img-plus');
    p = await pending();
    assert.deepEqual([p.side, p.about], ['RIGHT', `picture “${pics[a].alt}”`]);
    assert.equal(await R(() => document.querySelectorAll('.lpop').length), 0, 'no box: straight to the comment');
    assert.equal(await plus(), null, 'used');
    await page.keyboard.press('Escape');
    assert.ok(await closed());
    // a picture of a removed output: the old file's lines
    const g = pics.findIndex((x) => x.rm && !x.away);
    await page.locator(`${card(P)} .rico-doc img`).nth(g).click();
    p = await pending();
    assert.equal(p.side, 'LEFT');
    await page.keyboard.press('Escape');
    assert.ok(await closed());
  });

  await step('a table row whose cells changed side by side keeps its columns', async () => {
    const P = 'docs/revenue.ipynb';
    await open(pr(18, `?file=${P}`));
    await waitLoaded(P);
    const rows = await R((sel) => [...document.querySelectorAll(sel + ' .nb-html tbody tr')].map((tr) => ({
      kind: tr.classList.contains('rm') ? 'old' : tr.classList.contains('chg') ? 'new' : '',
      cells: [...tr.childNodes].filter((n) => n.nodeType === 1 || n.data.trim()).map((n) => n.nodeName).join(' '), // (a mark between two cells is drawn as a cell of its own)
      text: tr.textContent.replace(/\s+/g, ' ').trim(),
    })), card(P));
    assert.deepEqual(rows.map((r) => r.cells), Array(rows.length).fill('TH TD TD TD'));
    assert.deepEqual(rows.map((r) => `${r.kind} ${r.text}`.trim()).slice(0, 2), ['old North 412830 12031 34.31', 'new North 398115 11412 34.89']);
  });

  await step('a quote of part of a code line, posted as inline code, marks those words', async () => {
    const P = 'docs/revenue.ipynb';
    fake.state.comments.push({ id: 1802, pr: 18, side: 'RIGHT', path: P, line: 36, original_line: 36, author_association: 'MEMBER', user: { login: 'alice', avatar_url: '' }, created_at: '2026-12-09T10:00:00Z', html_url: 'https://github.com/acme/docs/pull/18#discussion_r1802', body: '> `read_csv`\n\nDoes this export already leave out the returns?' });
    await open(pr(18, `?file=${P}`));
    await waitLoaded(P);
    const thread = page.locator(`${card(P)} .rico-track .thread`, { hasText: 'leave out the returns' });
    await thread.hover();
    assert.deepEqual(await R(() => [...(CSS.highlights.get('rico-hl') || [])].map((r) => r.toString())), ['read_csv']);
    await page.mouse.move(5, 5);
    fake.state.comments = fake.state.comments.filter((c) => c.id !== 1802);
  });

  await step('no page errors', async () => { assert.deepEqual(errors, []); });
} finally {
  await browser.close();
  srv.kill();
  await fake.close();
}
if (failed) process.exit(1);
