// End-to-end for math (PR 14): $inline$, $$display$$ and ```math render with MathJax, as on GitHub; a formula that changed in a
// paragraph is marked whole, like a changed word (the old one struck through, the new one underlined); a changed display formula
// is drawn old (red) above new (green). A formula's text in the page is its source, so selecting across one comments on the right
// line and quotes its TeX. Real browser, fake GitHub.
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
const PORT = 7700 + Math.floor(Math.random() * 300); // 7700–7999: Chrome refuses 6566, 6665–6669, 6697
const srv = spawn('node', ['server.js'], { cwd: root, env: { ...process.env, PORT, GITHUB_TOKEN: 't', GITHUB_API_URL: `http://127.0.0.1:${fake.port}` } });
await new Promise((r) => srv.stdout.on('data', (d) => String(d).includes('running') && r()));
const browser = await chromium.launch();
const errors = [];
const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
let page;
let failed = false;
let nfail = 0;
const step = async (name, fn) => { try { await fn(); console.log('ok   ' + name); } catch (e) { failed = true; console.log('FAIL ' + name + '\n     ' + e.message.split('\n').slice(0, 8).join(' | ')); await page?.screenshot({ path: path.join(root, 'e2e', `fail-math-${++nfail}.png`) }).catch(() => {}); } };
const R = (fn, arg) => page.evaluate(fn, arg);
const URL14 = `http://127.0.0.1:${PORT}/github.com/acme/docs/pull/14/changes?file=docs/math.md`;

async function open(merge = 'on') {
  await page?.close();
  page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((m) => { try { localStorage.setItem('rico:merge', m); localStorage.setItem('rico:margin', 'aligned'); } catch { /* ignore */ } }, merge);
  await page.goto(URL14);
  await page.waitForFunction(() => document.querySelector('#doc .rm') && [...document.querySelectorAll('#doc .math')].every((m) => m.shadowRoot), null, { timeout: 10000 });
}
// Where is `t` on screen? Text of the page that is drawn (a formula's source is not: it is drawn by MathJax).
const textBox = (t, nth = 0) => R(([t, nth]) => {
  const w = document.createTreeWalker(document.querySelector('#doc'), NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement.closest('.away, .math') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  const nodes = [];
  let full = '';
  for (let n = w.nextNode(); n; n = w.nextNode()) { nodes.push({ n, start: full.length }); full += n.data; }
  let i = -1;
  for (let k = 0; k <= nth; k++) i = full.indexOf(t, i + 1);
  if (i < 0) throw new Error('no text ' + t);
  const locate = (pos) => { for (let k = nodes.length - 1; k >= 0; k--) if (nodes[k].start <= pos) return { node: nodes[k].n, off: pos - nodes[k].start }; };
  const a = locate(i);
  const z = locate(i + t.length - 1);
  a.node.parentElement.scrollIntoView({ block: 'center' });
  const r = document.createRange(); r.setStart(a.node, a.off); r.setEnd(z.node, z.off + 1);
  const rects = r.getClientRects(); const first = rects[0]; const last = rects[rects.length - 1];
  return { l: first.left, r: last.right, y: first.top + first.height / 2, y2: last.top + last.height / 2 };
}, [t, nth]);
// Drag with the real mouse from (x1, y1) to (x2, y2), open the composer, and say what it would comment on.
async function drag(x1, y1, x2, y2) {
  await page.keyboard.press('Escape');
  await page.mouse.move(x1, y1);
  await page.mouse.down();
  await page.mouse.move((x1 + x2) / 2, (y1 + y2) / 2, { steps: 5 });
  await page.mouse.move(x2, y2, { steps: 5 });
  await page.mouse.up();
  await page.waitForFunction(() => !!window.__rico.state.sel && !document.getElementById('selbar').hidden, null, { timeout: 5000 });
  await page.click('#sb-comment');
  await page.waitForFunction(() => !!window.__rico.state.pending && !document.getElementById('composer').hidden, null, { timeout: 5000 });
  const out = await R(() => { const p = window.__rico.state.pending; return { side: p.side, start: p.start, end: p.end, segs: p.segments.map((s) => `${s.lang || s.kind}:${s.text}`) }; });
  await page.keyboard.press('Escape');
  return out;
}
async function pick(from, to = from, nthFrom = 0, nthTo = 0) {
  await textBox(from, nthFrom);
  const A = await textBox(from, nthFrom);
  const B = await textBox(to, nthTo);
  return drag(A.l + 1, A.y, B.r - 0.5, B.y2);
}
// The formulas of the page as the reader sees them: [tex, how it is marked]
const formulas = () => R(() => [...document.querySelectorAll('#doc .math')].filter((m) => !m.closest('.away')).map((m) => [
  m.dataset.tex.trim(), m.closest('.rm') ? 'removed' : m.parentElement.closest('.wdel') ? 'struck' : m.parentElement.closest('.wa') ? 'inserted' : '',
]));

try {
  await step('formulas render with MathJax, inline and display; currency and code spans stay text', async () => {
    await open();
    const r = await R(() => [...document.querySelectorAll('#doc .math')].filter((m) => !m.closest('.away')).map((m) => ({
      tex: m.dataset.tex.trim(), display: m.shadowRoot.querySelector('mjx-container')?.getAttribute('display') === 'true', svg: !!m.shadowRoot.querySelector('mjx-container svg'), error: !!m.shadowRoot.querySelector('[data-mjx-error]'), w: m.getBoundingClientRect().width,
    })));
    assert.equal(r.length, 10);
    for (const f of r) assert.ok(f.svg, f.tex);
    assert.ok(r.every((f) => f.w > 0), 'every formula takes room');
    assert.deepEqual(r.filter((f) => f.display).map((f) => f.tex.slice(0, 9)), ['\\hat{y}_t', '\\hat{y}_t', '\\epsilon ']); // $$ old and new, and ```math
    assert.deepEqual(r.filter((f) => f.error).map((f) => f.tex), ['\\frac{1}{']); // a broken formula shows its error, in place
    const text = await R(() => document.querySelector('#doc').innerText);
    assert.match(text, /the plan costs \$5 a month and \$10 a year/);
    assert.equal(await R(() => [...document.querySelectorAll('#doc code')].some((c) => c.textContent === '$x$')), true);
    // the source is the formula's own text (what selections and quotes read), and MathJax's drawing is not part of the page's text
    assert.match(await R(() => document.querySelector('#doc').textContent), /\$\\log y = \\alpha \+ \\beta \\log x\$/);
    assert.doesNotMatch(await R(() => document.querySelector('#doc').textContent), /α/);
  });

  await step('a formula that changed in a paragraph is marked whole: the old one struck, the new one underlined', async () => {
    assert.deepEqual(await formulas(), [
      ['\\log y = \\alpha + \\beta \\log x', ''],
      ['\\beta', 'struck'], ['\\beta_c', 'inserted'], ['c', 'inserted'], ['\\beta', 'struck'], ['\\beta_c', 'inserted'],
      ['\\hat{y}_t = \\exp\\left(\\alpha + \\sum_c \\beta_c \\log x_{c,t}\\right)', 'removed'],
      ['\\hat{y}_t = \\exp\\left(\\alpha + \\sum_c \\beta_c \\log(1 + x_{c,t})\\right)', ''],
      ['\\epsilon = \\frac{\\partial y}{\\partial x}\\frac{x}{y}', ''],
      ['\\frac{1}{', 'inserted'],
    ]);
    // no mark is ever put inside a formula's source, where it would not be drawn
    assert.equal(await R(() => document.querySelectorAll('#doc .math .wa, #doc .math .wdel, #doc .math .wpad, #doc .math .wd').length), 0);
    // and the struck one has a line through it, not colour alone
    assert.equal(await R(() => getComputedStyle(document.querySelector('#doc .wdel > .math'), '::after').borderTopStyle), 'solid');
    const words = await R(() => [...document.querySelector('#doc .wmerge').querySelectorAll(':scope > .wa')].map((e) => e.textContent));
    assert.deepEqual(words, ['$\\beta_c$', 'for channel ', '$c$', '$\\beta_c$']);
    // the display formula that changed is one green block below its red old self, with a green bar
    assert.equal(await R(() => [...document.querySelectorAll('#doc .math-block')].filter((b) => !b.closest('.rm')).map((b) => b.classList.contains('chg') ? 'chg' : b.classList.contains('ctx') ? 'ctx' : 'out').join()), 'chg,ctx'); // (the ```math block is context of the second hunk)
  });

  await step('selecting across a changed formula: the new file\'s line, its source quoted', async () => {
    const s = await pick('coefficient', 'elasticity');
    assert.equal(s.side, 'RIGHT');
    assert.equal(s.start, 5);
    assert.equal(s.end, 5);
    assert.equal(s.segs[0], 'text:coefficient $\\beta_c$ is an elasticity');
  });

  await step('selecting words after a formula in a hard-wrapped spot still finds the right line', async () => {
    const s = await pick('Prices', 'year');
    assert.equal(s.start, 11);
    assert.equal(s.end, 11);
    assert.equal(s.segs.length, 1);
  });

  await step('dragging across a display formula comments on its lines', async () => {
    const b = await R(() => { const m = [...document.querySelectorAll('#doc .math-block')].find((x) => !x.closest('.rm')).querySelector('.math'); m.scrollIntoView({ block: 'center' }); const r = m.shadowRoot.querySelector('svg').getBoundingClientRect(); return { l: r.left, r: r.right, y: r.top + r.height / 2 }; });
    const s = await drag(b.l + 2, b.y, b.r - 2, b.y);
    assert.equal(s.side, 'RIGHT');
    assert.ok(s.start >= 7 && s.end <= 9 && s.start <= 8 && s.end >= 8, `${s.start}-${s.end}`);
  });

  await step('a click on an inline formula selects the formula: its line, its source quoted', async () => {
    const b = await R(() => { const m = document.querySelector('#doc .wmerge .wa > .math'); m.scrollIntoView({ block: 'center' }); const r = m.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    const s = await drag(b.x, b.y, b.x, b.y);
    assert.equal(s.side, 'RIGHT');
    assert.equal(s.start, 5);
    assert.equal(s.end, 5);
    assert.deepEqual(s.segs, ['text:$\\beta_c$']);
  });

  await step('what GitHub draws is drawn, and what GitHub cannot draw is not (MathJax, not KaTeX)', async () => {
    // a formula in a comment is drawn by the same code: a thread is a handy place to try commands without touching the fixture
    const cases = {
      '\\ce{H2O + CO2 -> H2CO3}': 'ok', // an extension MathJax loads by itself, from Rico's own server
      '\\begin{multline} a \\\\ b \\end{multline}': 'ok',
      '\\cancelto{0}{x}': 'ok',
      '\\bm{x}': 'unknown', // KaTeX draws these; GitHub shows the command in red, and so must Rico
      '\\argmax_x f': 'unknown',
      '\\Reals': 'unknown',
      '\\frac{1}{': 'error',
    };
    fake.state.comments14 = [{ id: 1202, side: 'RIGHT', path: 'docs/math.md', line: 5, original_line: 5, body: Object.keys(cases).map((t) => `$$${t}$$`).join('\n\n'), author_association: 'MEMBER', user: { login: 'alice', avatar_url: null }, created_at: '2026-12-06T10:00:00Z', html_url: 'https://github.com/acme/docs/pull/14#discussion_r1202' }];
    fake.state.version++;
    await open();
    await page.waitForFunction((n) => { const m = [...document.querySelectorAll('#margin .thread .math')]; return m.length === n && m.every((x) => x.shadowRoot); }, Object.keys(cases).length, { timeout: 10000 });
    const got = await R(() => Object.fromEntries([...document.querySelectorAll('#margin .thread .math')].map((m) => {
      const r = m.shadowRoot;
      return [m.dataset.tex, r.querySelector('[data-mjx-error]') ? 'error' : r.querySelector('[data-mml-node="mtext"][fill="red"], [data-mml-node="mtext"][stroke="red"]') ? 'unknown' : 'ok'];
    })));
    assert.deepEqual(got, cases);
    fake.state.comments14 = [];
    fake.state.version++;
  });

  await step('TeX cannot reach outside its formula: no javascript: links, no styles or classes of the page (MathJax ui/safe)', async () => {
    const r = await R(async () => {
      const attrs = async (t) => { const n = await window.MathJax.tex2svgPromise(t, { display: false }); return [...n.querySelectorAll('a, [style], [class]')].filter((e) => !/^(svg|mjx-container)$/i.test(e.tagName)).map((e) => `${e.tagName}:${e.getAttribute('href') || ''}${e.getAttribute('style') || ''}${e.getAttribute('class') || ''}`); };
      return { js: await attrs('\\href{javascript:alert(1)}{x}'), https: await attrs('\\href{https://example.com}{x}'), style: await attrs('\\style{position:fixed;top:0}{x}'), cls: await attrs('\\class{rico-doc}{x}') };
    });
    assert.deepEqual(r.js, []);
    assert.ok(r.https.includes('a:https://example.com'), JSON.stringify(r.https));
    assert.deepEqual(r.style, []);
    assert.deepEqual(r.cls, []);
  });

  await step('a comment that quotes a formula renders it as math in the margin', async () => {
    fake.state.comments14 = [{ id: 1201, side: 'RIGHT', path: 'docs/math.md', line: 5, original_line: 5, body: '> $\\beta_c$\n\nShould this be $\\beta_{c,t}$?', author_association: 'MEMBER', user: { login: 'alice', avatar_url: null }, created_at: '2026-12-06T10:00:00Z', html_url: 'https://github.com/acme/docs/pull/14#discussion_r1201' }];
    fake.state.version++;
    await open();
    await page.waitForFunction(() => [...document.querySelectorAll('#margin .thread .math')].length >= 2 && [...document.querySelectorAll('#margin .thread .math')].every((m) => m.shadowRoot), null, { timeout: 8000 });
    assert.deepEqual(await R(() => [...document.querySelectorAll('#margin .thread .math')].map((m) => m.dataset.tex)), ['\\beta_c', '\\beta_{c,t}']);
    fake.state.comments14 = [];
    fake.state.version++;
  });

  await step('changed words only off: a changed formula is still marked whole, in both blocks', async () => {
    await open('off');
    const r = await R(() => ({
      old: [...document.querySelectorAll('#doc .rm .wd > .math')].map((m) => m.dataset.tex),
      now: [...document.querySelectorAll('#doc .wa > .math')].map((m) => m.dataset.tex),
      inside: document.querySelectorAll('#doc .math .wa, #doc .math .wd').length,
    }));
    assert.deepEqual(r.old, ['\\beta', '\\beta']);
    assert.deepEqual(r.now, ['\\beta_c', 'c', '\\beta_c', '\\frac{1}{']);
    assert.equal(r.inside, 0);
  });

  await step('Clean: formulas drawn, no marks on them', async () => {
    await open();
    await page.click('.file-card .vmode button:has-text("Clean")').catch(async () => { await page.getByRole('button', { name: 'Clean' }).first().click(); });
    await page.waitForFunction(() => document.querySelector('.file-card.clean') && [...document.querySelectorAll('#doc .math')].every((m) => m.shadowRoot), null, { timeout: 8000 });
    const r = await R(() => ({ marked: document.querySelectorAll('#doc .wa > .math, #doc .wdel > .math').length, n: [...document.querySelectorAll('#doc .math')].filter((m) => !m.closest('.rm, .away')).length }));
    assert.equal(r.marked, 0);
    assert.equal(r.n, 7); // the merged paragraph has only its new formulas
    await page.locator('#doc').screenshot({ path: path.join(root, 'e2e', 'math-clean.png') });
  });

  await step('no page errors', async () => { assert.deepEqual(errors, []); });
} finally {
  await browser.close();
  srv.kill();
  await fake.close();
}
if (failed) process.exit(1);
