// End-to-end for HTML documents (PR 17 of the fake GitHub): an AI-written report edited, an app's page, a template.
// - the report is drawn with its own CSS, inside its box: its scripts do not run, nothing loads from another site, its fixed
//   header stays in the page, and its CSS cannot reach Rico's page or hide Rico's marks;
// - every block knows its source lines, and the diff is drawn the markdown way: changed words in place (also in a card),
//   an edited code block once, removed blocks in red beside what replaced them;
// - a selection anchors to its lines, in prose and in code;
// - what the page does not show (scripts, an iframe, remote CSS, text written by CSS) is listed;
// - an app's page is shown as its source; a template is not a document.
// Real browser, fake GitHub.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startFake, SHA17, BASE17 } from '../test/fake-github.js';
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
const step = async (name, fn) => { try { await fn(); console.log('ok   ' + name); } catch (e) { failed = true; console.log('FAIL ' + name + '\n     ' + e.message.split('\n').slice(0, 8).join(' | ')); await page?.screenshot({ path: path.join(root, 'e2e', `fail-html-${++nfail}.png`) }).catch(() => {}); } };
const R = (fn, arg) => page.evaluate(fn, arg);
const pr = (n, q = '') => `http://127.0.0.1:${PORT}/github.com/acme/docs/pull/${n}/changes${q}`;

async function open(url, merge = 'on') {
  await page?.close();
  page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()} ${r.request().postData() || ''}`); });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript((merge) => { try { localStorage.setItem('rico:merge', merge); localStorage.setItem('rico:code', 'lines'); localStorage.setItem('rico:margin', 'aligned'); } catch { /* ignore */ } }, merge);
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
  await step('the report and the app page get cards; the template is a link to GitHub', async () => {
    await open(pr(17, '?file=docs/report.html'));
    await waitLoaded('docs/report.html');
    assert.deepEqual(await R(() => [...document.querySelectorAll('#cards .file-card')].map((c) => c.dataset.path)), ['docs/report.html', 'reports/q3.html', 'web/app.html']);
    assert.match(await R(() => document.getElementById('viewed-count').textContent), /^0 \/ 3 (documents|files) viewed$/); // not the template
  });

  await step('nothing in the page runs, loads from elsewhere or escapes its box', async () => {
    const got = await R(() => {
      const d = document.querySelector('.file-card[data-path="docs/report.html"] .rico-doc');
      const box = d.querySelector('.hdoc');
      const header = box.querySelector('header');
      const h = header.getBoundingClientRect();
      const b = box.getBoundingClientRect();
      return {
        scripts: d.querySelectorAll('script, iframe, object, embed, link, meta, base, style').length,
        handlers: [...d.querySelectorAll('*')].filter((e) => [...e.attributes].some((a) => /^on/i.test(a.name))).length,
        jsLinks: [...d.querySelectorAll('a[href]')].filter((a) => /^javascript:/i.test(a.getAttribute('href'))).length,
        bodyIntact: document.body.innerHTML.includes('id="doc"') || !!document.getElementById('cards'),
        headerInside: h.top >= b.top - 1 && h.bottom <= b.bottom + 1 && getComputedStyle(header).position === 'absolute',
        ricoUntouched: getComputedStyle(document.getElementById('cards')).display !== 'none', // `body ~ div { display: none }` must not reach Rico
        cardBg: getComputedStyle(box.querySelector('.u-card')).backgroundColor,
        varsScoped: getComputedStyle(document.documentElement).getPropertyValue('--card').trim(),
        tracker: performance.getEntriesByType('resource').filter((r) => !r.name.startsWith(location.origin)).map((r) => r.name),
        authorIds: [...d.querySelectorAll('[id]')].map((e) => e.id),
        // the page's own classes are all renamed: none of them can pose as Rico's
        classes: [...box.querySelectorAll('[class]')].flatMap((e) => [...e.classList]).filter((c) => ['grid', 'card', 'badge', 'report', 'language-yaml'].includes(c)),
      };
    }, null);
    assert.equal(got.scripts, 0);
    assert.equal(got.handlers, 0);
    assert.equal(got.jsLinks, 0);
    assert.equal(got.bodyIntact, true);
    assert.equal(got.headerInside, true, 'the fixed header stays in the page');
    assert.equal(got.ricoUntouched, true);
    assert.equal(got.cardBg, 'rgb(246, 248, 250)', 'the page\'s own CSS applies');
    assert.equal(got.varsScoped, '', ':root variables stay in the page');
    assert.deepEqual(got.tracker, []);
    assert.deepEqual(got.authorIds, []);
    assert.deepEqual(got.classes, []);
  });

  await step('blocks carry their source lines', async () => {
    const got = await R((sel) => {
      const d = document.querySelector(sel + ' .rico-doc');
      const live = (q) => [...d.querySelectorAll(q)].filter((e) => !e.closest('.rm, .away')).map((e) => e.dataset.l);
      return { h1: live('h1[data-l]'), summary: live('[data-slug="summary"]'), cards: live('.u-card[data-l]'), inner: d.querySelectorAll('.u-card [data-l]').length, items: live('li[data-l]'), code: live('code[data-k="fence"]'), ph: live('.hdoc-ph') };
    }, card('docs/report.html'));
    assert.deepEqual(got.h1, ['29-30']);
    assert.deepEqual(got.summary, ['30-32']);
    assert.deepEqual(got.cards, ['33-34', '34-35', '35-36']); // a card on one line is one block: its <h3> and <p> are part of it
    assert.equal(got.inner, 0);
    assert.deepEqual(got.items, ['40-41', '41-42']);
    assert.deepEqual(got.code, ['43-46']); // its text's lines, 44 to 46: "pool:" to "retries: 2"
    assert.deepEqual(got.ph, ['37-38']);
  });

  await step('the diff, the markdown way, and the page cannot hide it', async () => {
    const got = await R((sel) => {
      const d = document.querySelector(sel + ' .rico-doc');
      const merged = (q) => { const e = [...d.querySelectorAll(q)].find((x) => x.classList.contains('wmerge')); return e && [[...e.querySelectorAll('.wdel')].map((x) => x.textContent), [...e.querySelectorAll('.wa')].map((x) => x.textContent)]; };
      const del = d.querySelector('.wdel');
      return {
        h1: merged('h1'),
        summary: merged('[data-slug="summary"]'),
        card: merged('.u-card'),
        removed: [...d.querySelectorAll('.rm:not(.away)')].map((r) => r.textContent.trim()),
        removedPlace: [...d.querySelectorAll('div.rm:not(.away)')].map((r) => r.parentElement.tagName + '>' + (r.nextElementSibling?.tagName || '')),
        code: [...d.querySelectorAll('code.cmerge .cdel, code.cmerge .cadd')].map((x) => x.className.split(' ')[0] + ' ' + x.textContent.trim()),
        struck: del && getComputedStyle(del).textDecorationLine,
      };
    }, card('docs/report.html'));
    assert.deepEqual(got.h1, [['12'], ['18']]);
    assert.deepEqual(got.summary?.[1], ['344', 'the new connection pool']);
    assert.deepEqual(got.card, [['370'], ['344']]);
    assert.ok(got.removed.includes('Three settings changed in the checkout service.'), JSON.stringify(got.removed));
    assert.ok(got.removed.includes('Timeouts lowered to 2 s'), JSON.stringify(got.removed));
    assert.deepEqual(got.removedPlace, ['MAIN>UL']); // the paragraph, right before the list that followed it, in the page's <main>
    assert.deepEqual(got.code, ['cdel size: 20', 'cadd size: 64']);
    assert.equal(got.struck, 'line-through', 'del { text-decoration: none !important } in the page does not reach Rico\'s marks');
    await page.waitForTimeout(600); // (the page's own fade-in, 0.3 s)
    await page.locator(card('docs/report.html')).screenshot({ path: path.join(root, 'e2e', 'html-report.png') });
  });

  await step('tiles written one to a line: each tile is one block, its words merge in place, and the old tile takes no cell of the grid', async () => {
    const got = await R((sel) => {
      const d = document.querySelector(sel + ' .rico-doc');
      const tiles = [...d.querySelectorAll('.u-tiles > .u-tile')];
      return {
        stamped: tiles.map((t) => [t.dataset.l, t.querySelectorAll('[data-l]').length]),
        words: tiles.map((t) => [[...t.querySelectorAll('.wdel')].map((x) => x.textContent), [...t.querySelectorAll('.wa')].map((x) => x.textContent)]),
        tops: tiles.map((t) => Math.round(t.getBoundingClientRect().top)),
        shown: [...d.querySelectorAll('.u-tiles .rm:not(.away)')].length,
      };
    }, card('docs/report.html'));
    assert.deepEqual(got.stamped, [['55-56', 0], ['56-57', 0], ['57-58', 0]]);
    assert.deepEqual(got.words, [[['254', '47'], ['262', '49']], [[], []], [['3'], ['4']]]); // not "254commits": the two boxes are two words
    assert.equal(new Set(got.tops).size, 1, 'the three tiles in one row: ' + got.tops); // a merged-away old tile used to take a cell
    assert.equal(got.shown, 0);
    const s = await drag('commits in the last', '(49 merges)');
    assert.deepEqual([s.start, s.end, s.side], [56, 56, 'RIGHT']);
    await clearSel();
  });

  await step('a page with a dark mode follows Rico\'s theme, not the system\'s; the marks are tints that read on any background', async () => {
    const look = async (theme) => {
      const ctx2 = await browser.newContext({ viewport: { width: 1400, height: 900 }, colorScheme: 'dark' });
      const p2 = await ctx2.newPage();
      await p2.addInitScript((t) => { try { localStorage.setItem('rico:merge', 'on'); if (t) localStorage.setItem('rico:theme', t); } catch { /* ignore */ } }, theme);
      await p2.goto(pr(17));
      await p2.waitForFunction(() => window.__rico?.views.get('docs/report.html')?.loaded && document.querySelector('.u-tiles .wa'), null, { timeout: 15000 });
      const got = await p2.evaluate(() => {
        const bg = (q) => getComputedStyle(document.querySelector(q)).backgroundColor;
        return { tiles: bg('.u-tiles'), wa: bg('.u-tiles .wa'), wdel: bg('.u-tiles .wdel') };
      });
      if (!theme) await p2.locator('.u-tiles').screenshot({ path: path.join(root, 'e2e', 'html-dark-page.png') });
      await ctx2.close();
      return got;
    };
    const light = await look('light'); // the system is dark, Rico is pinned to light: the page is drawn light too
    assert.notEqual(light.tiles, 'rgb(1, 2, 3)', JSON.stringify(light));
    const auto = await look(null); // Rico follows the system: so does the page
    assert.equal(auto.tiles, 'rgb(1, 2, 3)');
    for (const c of [auto.wa, auto.wdel]) assert.match(c, /^rgba\(\d+, \d+, \d+, 0\.\d+\)$/, 'a tint over the page\'s own colours: ' + c);
  });

  await step('a selection anchors to its lines, in prose and in code', async () => {
    const s = await drag('mostly from', 'pool.');
    assert.deepEqual([s.start, s.end, s.side], [32, 32, 'RIGHT']);
    await clearSel();
    const two = await drag('checkout API', 'Error rates');
    assert.deepEqual([two.start, two.end], [31, 32]);
    await clearSel();
    const code = await drag('retries', 'retries: 2');
    assert.deepEqual([code.start, code.end], [46, 46]);
    await clearSel();
  });

  await step('what the PR adds that the page does not show is listed: a script, the embedded video, the text its CSS writes, the comment', async () => {
    await page.click('#files .tree-file.step.k-list');
    await page.waitForSelector('#flow-panel:not([hidden]) .fp-row');
    const rows = await R(() => [...document.querySelectorAll('#flow-panel .fp-row')].map((r) => r.innerText.replace(/\s+/g, ' ')));
    const has = (re) => assert.ok(rows.some((t) => re.test(t)), `${re} in:\n${rows.join('\n')}`);
    has(/report\.html:53 Script \(not run\).*pwned/); // (the CDN script on line 25 is not on a changed line: not listed, as in markdown)
    has(/Embedded page or object \(not loaded\).*www\.youtube\.com/);
    has(/Text written by CSS.*Approved by security/);
    has(/HTML comment.*Q4 forecast/);
    await page.click('#flow-panel .fp-row:first-child .fp-where');
    await page.waitForFunction(() => window.__rico.state.file?.filename === 'docs/report.html');
    assert.equal(await page.locator('#flow-panel').isHidden(), true);
  });

  await step('an app\'s page is shown as its source, and can be commented on', async () => {
    await waitLoaded('web/app.html');
    const got = await R(() => { const d = document.querySelector('.file-card[data-path="web/app.html"] .rico-doc'); return { note: d.querySelector('.render-err')?.textContent, code: d.querySelector('[data-k="fence"]')?.dataset.l, frames: d.querySelectorAll('.hdoc').length }; });
    assert.match(got.note || '', /not drawn: it is the page of an app/);
    assert.equal(got.code, '0-7');
    assert.equal(got.frames, 0);
  });

  await step('an image in a page\'s CSS is read from that page\'s folder (not the active file\'s), at the commit of the text', async () => {
    await R(() => document.querySelector('.file-card[data-path="reports/q3.html"]').scrollIntoView());
    await waitLoaded('reports/q3.html');
    const got = await R(() => {
      const urls = document.adoptedStyleSheets.flatMap((s) => [...s.cssRules].map((r) => r.cssText)).join('\n').match(/\/api\/raw\?[^)"']*bg\.png/g) || [];
      const p = (u) => { const q = new URLSearchParams(u.split('?')[1]); return `${q.get('ref')}:${q.get('path')}`; };
      const hero = document.querySelector('.file-card[data-path="reports/q3.html"] .u-hero');
      return { urls: [...new Set(urls.map(p))].sort(), drawn: p(/url\("?([^")]*)/.exec(getComputedStyle(hero).backgroundImage)[1]) };
    });
    assert.deepEqual(got, { urls: [`${SHA17}:reports/img/bg.png`, `${BASE17}:reports/img/bg.png`], drawn: `${SHA17}:reports/img/bg.png` });
  });

  await step('since a commit (changed words only off): a tile that changed has its changed words marked, not the whole tile', async () => {
    await open(pr(17, `?since=${BASE17}&file=docs/report.html`), 'off'); // (on, the tile is merged with the base, which says it already)
    await waitLoaded('docs/report.html');
    await page.waitForFunction((sel) => document.querySelector(sel + ' .rico-doc .u-tile.since'), card('docs/report.html'), { timeout: 10000 });
    const tile = await R((sel) => { const t = document.querySelector(sel + ' .rico-doc .u-tile.since'); return { text: t.textContent.trim(), sa: [...t.querySelectorAll('.sa')].map((x) => x.textContent) }; }, card('docs/report.html'));
    assert.deepEqual(tile.sa, ['262', '49'], JSON.stringify(tile));
    await page.locator(`${card('docs/report.html')} .u-tiles`).screenshot({ path: path.join(root, 'e2e', 'html-since-tiles.png') });
    // (the file added by the PR was not there at that commit: GitHub's 404 is how the since view learns it, and it is expected)
    await R(() => document.querySelector('.file-card[data-path="web/app.html"]').scrollIntoView());
    await page.waitForFunction(() => window.__rico.views.get('web/app.html')?.sinceLines, null, { timeout: 10000 });
    for (let i = errors.length - 1; i >= 0; i--) if (/web%2Fapp\.html&ref=b17|status of 404/.test(errors[i])) errors.splice(i, 1);
  });

  await step('another PR loaded in the same tab drops the pages\' stylesheets of the one before', async () => {
    assert.ok(await R(() => document.adoptedStyleSheets.length) > 0);
    await page.fill('#pr', 'https://github.com/acme/docs/pull/16');
    await page.press('#pr', 'Enter');
    await waitLoaded('docs/guide.adoc');
    assert.equal(await R(() => document.adoptedStyleSheets.length), 0);
  });

  await step('no page errors', async () => { assert.deepEqual(errors, []); });

  // (after "no page errors": the blocked file is an error of its own)
  await step('with no sanitizer (DOMPurify did not load), nothing from the PR goes into the page as HTML: documents are their source, comments their text', async () => {
    await page?.close();
    page = await ctx.newPage();
    await page.route('**/vendor/purify.js', (r) => r.abort());
    await page.goto(pr(17));
    const report = card('docs/report.html');
    await page.waitForSelector(`${report} .render-err`, { timeout: 15000 });
    const got = await R((sel) => {
      const c = document.querySelector(sel);
      const now = () => [...c.querySelectorAll('.rico-doc pre')].find((p) => !p.closest('.rm')); // (the old file's source is drawn as removed)
      return { msg: c.querySelector('.render-err').textContent, hdoc: document.querySelectorAll('.hdoc, [class^="u-"], iframe, .rico-doc script').length, src: now()?.textContent || '', l: now()?.dataset.l };
    }, report);
    assert.match(got.msg, /could not load its HTML sanitizer/);
    assert.equal(got.hdoc, 0, 'none of the page\'s own markup');
    assert.ok(got.src.includes("<script>document.body.innerHTML = 'pwned'</script>"), 'the source, as text: ' + got.src.slice(-300));
    assert.equal(got.l, '0-61');
    await page.locator(report).screenshot({ path: path.join(root, 'e2e', 'no-sanitizer.png') });
    // a comment is its text: no markdown drawn from it
    await page.goto(pr(7));
    await page.waitForSelector('.thread .msg .text.plain', { timeout: 15000 });
    const c = await R(() => [...document.querySelectorAll('.thread .msg .text')].map((t) => [t.textContent, t.querySelectorAll('*').length]));
    assert.ok(c.some(([t, n]) => t === 'Is this **too long**?' && n === 0), JSON.stringify(c));
    await page.locator('.thread', { hasText: 'too long' }).first().screenshot({ path: path.join(root, 'e2e', 'no-sanitizer-comment.png') });
  });
} finally {
  await browser.close();
  srv.kill();
  await fake.close();
}
if (failed) process.exit(1);
