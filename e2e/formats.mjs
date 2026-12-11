// End-to-end for documents that are not markdown (PR 16 of the fake GitHub): an AsciiDoc file edited, a Mermaid and a D2 file
// added, a Graphviz file edited, and a code file that only the file tree lists.
// - AsciiDoc renders as GitHub renders it, every block knows its source lines (also after a one-line conditional, which
//   Asciidoctor.js reports one line late), and the diff is drawn the markdown way: changed words in place, an edited code block
//   once, a removed paragraph in red;
// - a selection in AsciiDoc anchors to its lines, in prose and in code;
// - a diagram file is one diagram, and clicking it comments on the whole file.
// Real browser, fake GitHub.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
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
const step = async (name, fn) => { try { await fn(); console.log('ok   ' + name); } catch (e) { failed = true; console.log('FAIL ' + name + '\n     ' + e.message.split('\n').slice(0, 8).join(' | ')); await page?.screenshot({ path: path.join(root, 'e2e', `fail-formats-${++nfail}.png`) }).catch(() => {}); } };
const R = (fn, arg) => page.evaluate(fn, arg);
const pr = (n, q = '') => `http://127.0.0.1:${PORT}/github.com/acme/docs/pull/${n}/changes${q}`;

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

// Where is `t` on screen? (the text of the active file, across element boundaries; old words struck through are skipped)
const textBox = (t, scroll = false) => R(([t, scroll]) => {
  const w = document.createTreeWalker(document.getElementById('doc'), NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement.closest('.away, .wdel, .cdel') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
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
  return R(() => { const s = window.__rico.state.sel; return { start: s.start, end: s.end, side: s.side, quote: s.quote }; });
}
const clearSel = () => page.mouse.click(5, 300);

try {
  await step('only the documents get cards; the code file is a link to GitHub, and the counts say documents', async () => {
    await open(pr(16, '?file=docs/guide.adoc'));
    await waitLoaded('docs/guide.adoc');
    assert.deepEqual(await R(() => [...document.querySelectorAll('#cards .file-card')].map((c) => c.dataset.path)), ['docs/guide.adoc', 'docs/flow.mmd', 'docs/arch.d2', 'docs/deps.dot', 'docs/notes.adoc']);
    assert.equal(await R(() => document.querySelector('#files a.tree-file.dim')?.textContent.trim()), 'x.ts');
    assert.equal(await R(() => document.getElementById('viewed-count').textContent), '0 / 5 documents viewed');
  });

  await step('AsciiDoc: blocks carry their source lines, after the one-line conditional too', async () => {
    const got = await R((sel) => {
      const d = document.querySelector(sel + ' .rico-doc');
      const l = (q) => d.querySelector(q)?.dataset.l;
      return {
        title: l('h1'),
        para: [...d.querySelectorAll('p[data-l]')].find((p) => p.textContent.includes('This guide'))?.dataset.l,
        heading: [...d.querySelectorAll('h2[data-l]')].map((h) => `${h.dataset.slug}:${h.dataset.l}`),
        item: [...d.querySelectorAll('li[data-l]')].filter((li) => !li.closest('.rm')).map((li) => li.dataset.l),
        code: [...d.querySelectorAll('code[data-k="fence"]')].filter((c) => !c.closest('.rm, .away')).map((c) => c.dataset.l),
        rows: [...d.querySelectorAll('table tr[data-l]')].filter((tr) => !tr.closest('.rm, .away')).map((tr) => tr.dataset.l),
        terms: [...d.querySelectorAll('dt[data-l], dd[data-l]')].map((x) => x.tagName + x.dataset.l),
        diagram: [...d.querySelectorAll('figure.dia')].filter((f) => !f.closest('.rm')).map((f) => `${f.dataset.lang}:${f.dataset.l}`),
        // as GitHub draws them: NOTE: as a table, its caption beside the text; [x] as Asciidoctor's ✓, not a checkbox
        note: (() => { const t = [...d.querySelectorAll('.admonitionblock.note table')].find((x) => !x.closest('.rm')); return t && [t.querySelector('td.icon')?.textContent.trim(), t.querySelector('td.content > p')?.dataset.l]; })(),
        box: [...d.querySelectorAll('ul.checklist li')].map((li) => li.textContent.trim().slice(0, 9)).filter((t) => /^[✓❏]/.test(t)).concat(d.querySelectorAll('input[type=checkbox]').length),
      };
    }, card('docs/guide.adoc'));
    assert.equal(got.title, '0-1');
    assert.equal(got.para, '4-6'); // lines 5-6: after `ifndef::env-site[:imagesdir: img]` on line 3
    assert.deepEqual(got.heading, ['requirements:9-10', 'steps:17-18']);
    assert.deepEqual(got.item, ['11-12', '12-13', '13-14']);
    assert.deepEqual(got.code, ['21-25']);
    assert.deepEqual(got.rows, ['27-28', '29-31', '32-34']); // the header row, then each two-line row
    assert.deepEqual(got.terms, ['DT42-43', 'DD42-43', 'DT43-44', 'DD43-44']);
    assert.deepEqual(got.diagram, ['mermaid:37-41']);
    assert.deepEqual(got.note, ['Note', '15-16']);
    assert.deepEqual(got.box, ['✓ Network', 0]);
  });

  await step('AsciiDoc diff, the markdown way: changed words in place, the edited code block once, the removed paragraph in red', async () => {
    const got = await R((sel) => {
      const d = document.querySelector(sel + ' .rico-doc');
      const para = [...d.querySelectorAll('p.wmerge')].find((p) => p.textContent.includes('This guide'));
      return {
        del: para ? [...para.querySelectorAll('.wdel')].map((x) => x.textContent) : null,
        ins: para ? [...para.querySelectorAll('.wa')].map((x) => x.textContent) : null,
        item: [...d.querySelectorAll('.wmerge .wdel')].map((x) => x.textContent),
        removed: [...d.querySelectorAll('.rm:not(.away) p')].map((p) => p.textContent.trim()),
        code: [...d.querySelectorAll('code.cmerge .cdel, code.cmerge .cadd')].map((x) => x.className.split(' ')[0] + ' ' + x.textContent.trim()),
        // the old diagram's source goes right above the new diagram, not above the section it is in
        oldDia: (() => { const c = d.querySelector('.rm:not(.away) code[data-l="39-43"]'); const n = c?.closest('.rm').nextElementSibling; return n ? n.matches('figure.dia') || !!n.querySelector('figure.dia') : null; })(),
        // and the removed paragraph goes between its section (Requirements) and the next, not inside the next
        rmPara: (() => { const r = [...d.querySelectorAll('.rm:not(.away)')].find((x) => x.textContent.includes('removes entirely')); return r ? [r.closest('.sect1')?.querySelector('h2')?.textContent ?? null, r.nextElementSibling?.querySelector('h2')?.textContent] : null; })(),
        redCode: [...d.querySelectorAll('.rm:not(.away) code[data-k="fence"]')].map((c) => c.dataset.l),
      };
    }, card('docs/guide.adoc'));
    assert.deepEqual(got.del, ['fresh', 'default']);
    assert.deepEqual(got.ins, ['clean', 'recommended']);
    assert.ok(got.item.includes('10'), JSON.stringify(got.item)); // Python 3.10 → 3.11
    assert.ok(got.removed.includes('A paragraph that this pull request removes entirely.'), JSON.stringify(got.removed));
    assert.deepEqual(got.code, ['cdel tool init --defaults', 'cadd tool init --profile default']);
    assert.equal(got.oldDia, true);
    assert.deepEqual(got.rmPara, [null, 'Steps']);
    assert.deepEqual(got.redCode, ['39-43']); // only the old diagram, shown as its source (as in markdown): not the edited listing
    await page.locator(card('docs/guide.adoc')).screenshot({ path: path.join(root, 'e2e', 'formats-adoc.png') });
  });

  await step('a selection in AsciiDoc prose anchors to its lines, inside a hard-wrapped paragraph', async () => {
    const s = await drag('clean machine', 'recommended settings');
    assert.deepEqual([s.start, s.end, s.side], [5, 6, 'RIGHT']);
    await clearSel();
    const one = await drag('Python 3.11', 'or newer');
    assert.deepEqual([one.start, one.end], [13, 13]);
    await clearSel();
  });

  await step('a selection in an AsciiDoc code block anchors to the code line, not the block', async () => {
    const s = await drag('tool init --profile', 'default');
    assert.deepEqual([s.start, s.end], [24, 24]);
    await clearSel();
  });

  await step('a removed AsciiDoc paragraph is commented on the old lines (LEFT)', async () => {
    const s = await drag('A paragraph that', 'removes entirely.');
    assert.deepEqual([s.start, s.end, s.side], [18, 18, 'LEFT']);
    await clearSel();
  });

  await step('the source diff of an AsciiDoc file shows its rows; the rich diff comes back', async () => {
    await page.click(`${card('docs/guide.adoc')} .seg button[data-mode="source"]`);
    assert.ok(await R((sel) => document.querySelectorAll(sel + ' .rico-src tr.d-row').length > 10, card('docs/guide.adoc')));
    await page.click(`${card('docs/guide.adoc')} .seg button[data-mode="rendered"]`);
    assert.ok(await R((sel) => !!document.querySelector(sel + ' .rico-doc p.wmerge'), card('docs/guide.adoc')));
  });

  await step('diagram files: each is one diagram over the whole file, drawn in a frame', async () => {
    for (const p of ['docs/flow.mmd', 'docs/arch.d2', 'docs/deps.dot']) await waitLoaded(p);
    await page.waitForFunction(() => ['docs/flow.mmd', 'docs/arch.d2', 'docs/deps.dot'].every((p) => document.querySelector(`.file-card[data-path="${p}"] figure.dia:not(.rm figure) iframe.dia-frame`)), null, { timeout: 20000 });
    const figs = await R(() => ['docs/flow.mmd', 'docs/arch.d2', 'docs/deps.dot'].map((p) => [...document.querySelectorAll(`.file-card[data-path="${p}"] figure.dia`)].map((f) => `${f.dataset.lang}:${f.dataset.l}${f.closest('.rm') ? ':removed' : ''}`)));
    assert.deepEqual(figs[0], ['mermaid:0-3']);
    assert.deepEqual(figs[1], ['d2:0-2']);
    assert.deepEqual(figs[2], ['dot:0-5']);
    // edited: the old diagram is shown as its source above the new one (diagrams still draw twice)
    assert.equal(await R(() => document.querySelector('.file-card[data-path="docs/deps.dot"] .rm code[data-k="fence"]')?.dataset.l), '0-4');
    await page.locator(card('docs/deps.dot')).screenshot({ path: path.join(root, 'e2e', 'formats-dot.png') });
  });

  await step('clicking a diagram file comments on the whole file', async () => {
    const box = await R(() => { const f = document.querySelector('.file-card[data-path="docs/flow.mmd"] iframe.dia-frame'); f.scrollIntoView({ block: 'center' }); const r = f.getBoundingClientRect(); return { x: r.left + 3, y: r.top + 3 }; });
    await page.mouse.click(box.x, box.y);
    await page.waitForFunction(() => !!window.__rico.state.pending && !document.getElementById('composer').hidden, null, { timeout: 5000 });
    const p = await R(() => ({ start: window.__rico.state.pending.start, end: window.__rico.state.pending.end, file: window.__rico.state.file.filename }));
    assert.deepEqual(p, { start: 1, end: 3, file: 'docs/flow.mmd' });
    await page.keyboard.press('Escape');
  });

  await step('a file renamed into another format (.md to .adoc) is drawn as a new file: its old text is not read as AsciiDoc', async () => {
    await page.evaluate(() => document.querySelector('.file-card[data-path="docs/notes.adoc"]').scrollIntoView());
    await waitLoaded('docs/notes.adoc');
    const got = await R(() => {
      const c = document.querySelector('.file-card[data-path="docs/notes.adoc"]');
      const d = c.querySelector('.rico-doc');
      return { h1: d.querySelector('h1')?.textContent.trim(), marks: d.querySelectorAll('.rm, .wdel, .wa, .chg').length, clean: [...c.querySelectorAll('.seg button')].map((b) => b.getAttribute('aria-label')) };
    });
    assert.deepEqual(got, { h1: 'Release notes', marks: 0, clean: ['Source diff', 'Rich diff'] });
    await R(() => document.querySelector('.file-card[data-path="docs/notes.adoc"]').scrollIntoView());
    await page.screenshot({ path: path.join(root, 'e2e', 'formats-renamed.png') });
  });

  await step('AsciiDoc: a marker comment written in a passthrough block does not stamp lines (only the renderer\'s own markers do)', async () => {
    const got = await R(async () => {
      const { renderAsciidoc } = await import('/asciidoc.js');
      const src = ['First paragraph of the file.', '', '++++', '<!--rico:0--><p class="forged">forged</p>', '++++', '', 'Last paragraph of the file.'].join('\n');
      const t = document.createElement('template');
      t.innerHTML = await renderAsciidoc(src, {});
      return { forged: t.content.querySelector('p.forged')?.dataset.l ?? null, stamped: [...t.content.querySelectorAll('p[data-l]')].map((p) => [p.textContent.trim(), p.dataset.l]) };
    });
    assert.deepEqual(got, { forged: null, stamped: [['First paragraph of the file.', '0-1'], ['Last paragraph of the file.', '6-7']] });
    // a block inside an AsciiDoc table cell (a|) is a block of a document of its own: its marker is the file's all the same
    const cell = await R(async () => {
      const { renderAsciidoc } = await import('/asciidoc.js');
      const t = document.createElement('template');
      t.innerHTML = await renderAsciidoc(['Intro paragraph of the file.', '', '|===', 'a|', 'Inside an AsciiDoc cell, a paragraph.', '| plain cell', '|==='].join('\n'), {});
      return [...t.content.querySelectorAll('p')].find((x) => x.textContent.includes('Inside'))?.dataset.l ?? null;
    });
    assert.equal(cell, '4-5');
  });

  await step('no page errors', async () => { assert.deepEqual(errors, []); });
} finally {
  await browser.close();
  srv.kill();
  await fake.close();
}
if (failed) process.exit(1);
