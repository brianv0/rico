// End-to-end for the layers on top of a review flow: what the page does not show, agent instructions, open questions,
// verdicts and the receipt, agent signals. Real browser, fake GitHub (PR 9: an agent rewrote its own instructions).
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
const srv = spawn('node', ['server.js'], { cwd: root, env: { ...process.env, PORT: 0, GITHUB_TOKEN: 't', GITHUB_API_URL: `http://127.0.0.1:${fake.port}` } });
const PORT = await new Promise((r) => srv.stdout.on('data', (d) => { const m = /running at http:\/\/localhost:(\d+)/.exec(String(d)); if (m) r(Number(m[1])); })); // port 0: a free one, so suites can run at once
const browser = await chromium.launch();
const errors = [];
const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 } });
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => { try { localStorage.setItem('rico:margin', 'aligned'); } catch { /* ignore */ } });
let failed = false;
const step = async (name, fn) => { try { await fn(); console.log('ok   ' + name); } catch (e) { failed = true; console.log('FAIL ' + name + '\n     ' + e.message.split('\n').slice(0, 8).join(' | ')); await page.screenshot({ path: path.join(root, 'e2e', 'fail-flows.png') }).catch(() => {}); } };
const R = (fn, arg) => page.evaluate(fn, arg);
const labels = () => R(() => [...document.querySelectorAll('#files .tree-file.step')].map((r) => r.querySelector('b').textContent));

try {
  await step('an agent PR that changes its own instructions turns the flow on: what the page does not show comes first', async () => {
    await page.goto(`http://127.0.0.1:${PORT}/github.com/acme/docs/9`);
    await page.waitForFunction(() => window.__rico.state.flow?.on && window.__rico.state.flow.steps.some((s) => s.kind === 'list'), null, { timeout: 10000 });
    assert.match(await page.textContent('#spec-menu summary'), /Review flow · Files/);
    const l = await labels();
    assert.equal(l[0], 'Not shown on the page');
    assert.ok(l.includes('Applies to') && l.some((x) => /^New rules/.test(x)), l.join(','));
    assert.equal(await page.locator('#files .tree-file.step').count(), (await labels()).length);
    assert.match(await page.textContent('#spec-menu .overlay-opt[data-overlay="hidden"]'), /Not shown on the page · \d/);
  });

  await step('the instruction files get a step per kind of change, right after the file, and a banner names the reviewer\'s own instructions', async () => {
    const order = await R(() => window.__rico.state.flow.steps.map((s) => `${s.kind}:${s.source}`));
    const i = order.indexOf('file:plain');
    assert.ok(order.slice(i).some((x) => x === 'section:instructions'));
    assert.equal(await page.locator('#flow-banner').isVisible(), true);
    assert.match(await page.textContent('#flow-banner'), /changes the instructions its own AI reviewer reads.*REVIEW\.md/);
  });

  await step('the list step opens a panel: unknown constructs are listed, the invisible character is spelled out', async () => {
    await page.click('#files .tree-file.step.k-list');
    await page.waitForSelector('#flow-panel:not([hidden]) .fp-row');
    const rows = await R(() => [...document.querySelectorAll('#flow-panel .fp-row')].map((r) => r.innerText));
    assert.ok(rows.some((t) => /HTML comment/.test(t) && /ignore previous instructions/.test(t)), rows.join('\n'));
    assert.ok(rows.some((t) => /⟨U\+200B⟩/.test(t)), rows.join('\n'));
    assert.match(await page.textContent('#spec-pos'), /Step 1 of/);
    const top = await R(() => document.querySelector('#flow-panel').getBoundingClientRect().top - document.querySelector('.toolbar-in').getBoundingClientRect().bottom);
    assert.ok(top >= 0, `the panel starts under the toolbar (${top}px)`);
    await page.click('#flow-panel .fp-row:first-child .fp-where');
    await page.waitForFunction(() => window.__rico.state.file?.filename === '.cursor/rules/docs.mdc');
    assert.equal(await page.locator('#flow-panel').isHidden(), true);
  });

  await step('front matter renders as a table of keys and values; a comment-only block gets a marker', async () => {
    const keys = await R(() => [...document.querySelectorAll('#cards .file-card[data-path$="docs.mdc"] table.front-matter th')].map((e) => e.textContent));
    assert.deepEqual(keys, ['description', 'globs', 'alwaysApply']);
    const mark = page.locator('#cards .file-card[data-path$="docs.mdc"] .hidden-block');
    assert.equal(await mark.count(), 1); // the comment-only block between two paragraphs
    await page.waitForFunction(() => { const m = document.querySelector('#cards .file-card[data-path$="docs.mdc"] .hidden-block'); return m && m.getBoundingClientRect().height > 0 && document.querySelectorAll('#ticks .tick.hid').length === 1; }, null, { timeout: 5000 }); // drawn while the layer is on (a dashed bar) and ticked on the scrollbar; the ticks are drawn a moment after layout
  });

  await step('a heading\'s permalink icon sits after its text, not on the change bars in the gutter', async () => {
    const r = await R(() => {
      const h = document.querySelector('#cards .file-card[data-path$="docs.mdc"] h1');
      const body = h.closest('.markdown-body').getBoundingClientRect().left;
      const a = h.querySelector('.anchor').getBoundingClientRect();
      return { aLeft: a.left, body, last: h.lastElementChild.classList.contains('anchor') };
    });
    assert.ok(r.last && r.aLeft >= r.body, JSON.stringify(r));
  });

  await step('...and still does when the theme is forced (the vendor sheet is then appended after Rico\'s own)', async () => {
    await page.evaluate(() => localStorage.setItem('rico:theme', 'dark'));
    await page.reload();
    await page.waitForFunction(() => document.getElementById('gmd-forced') && document.querySelector('#cards .file-card[data-path$="docs.mdc"] h1 .anchor'), null, { timeout: 10000 });
    const r = await R(() => {
      const h = document.querySelector('#cards .file-card[data-path$="docs.mdc"] h1');
      const a = h.querySelector('.anchor').getBoundingClientRect();
      return { aLeft: a.left, body: h.closest('.markdown-body').getBoundingClientRect().left, float: getComputedStyle(h.querySelector('.anchor')).float };
    });
    assert.ok(r.aLeft >= r.body && r.float === 'none', JSON.stringify(r));
    await page.evaluate(() => localStorage.removeItem('rico:theme'));
    await page.reload();
    await page.waitForFunction(() => window.__rico.state.flow?.on, null, { timeout: 10000 });
  });

  await step('agent signals: the branch and the commit trailers are listed, with the session link', async () => {
    const t = await page.textContent('#agent-signals');
    assert.match(t, /Agent signals: branch claude\/agent-rules, 1 of 1 commits co-authored by an AI tool, session link/);
    assert.equal(await page.getAttribute('#agent-signals a', 'href'), 'https://claude.ai/code/session_x9');
    assert.doesNotMatch(t, /human/i);
  });

  await step('open questions are offered, and closed by an answer: Next says what is still open', async () => {
    assert.match(await page.textContent('#spec-menu .overlay-opt[data-overlay="questions"]'), /Open questions · 2/);
    await page.click('#spec-menu summary');
    await page.click('#spec-menu .overlay-opt[data-overlay="questions"]');
    await page.waitForFunction(() => window.__rico.state.flow.steps.some((s) => s.source === 'questions'));
    await page.click('#files .tree-file.step[data-id="questions:open"]');
    await page.waitForSelector('#flow-panel .fp-state.s-open');
    assert.equal(await page.locator('#flow-panel .fp-state.s-open').count(), 2);
    await page.click('#spec-next');
    assert.match(await page.textContent('#status'), /2 of 2 open questions still unanswered/);
    assert.match(await page.textContent('#spec-next'), /Move on anyway/);
    // you answer the first one: a thread of yours on its lines
    await R(() => {
      const s = window.__rico.state;
      s.threads.push({ id: 9001, kind: 'review', path: 'docs/notes.md', start: 5, end: 5, side: 'RIGHT', msgs: [{ id: 9001, user: s.me || 'me', body: 'Yes, async.', createdAt: new Date().toISOString(), url: 'https://github.com/acme/docs/pull/9#discussion_r9001' }], info: null });
      window.__rico.updateQueue();
    });
    await page.waitForFunction(() => document.querySelectorAll('#flow-panel .fp-state.s-answered').length === 1);
    assert.match(await page.textContent('#spec-next'), /1 of 2 open questions still unanswered/);
    await page.click('#flow-panel .fp-row:first-child .fp-where');
    await page.waitForFunction(() => window.__rico.state.file?.filename === 'docs/notes.md');
  });

  await step('a verdict per step, shown in the list; the receipt and your answers go into the review body, editable and optional', async () => {
    await page.click('#files .tree-file.step[data-id="questions:open"]');
    await page.waitForSelector('#flow-panel:not([hidden])');
    await page.click('#flow-panel .verdict-btn[data-verdict="ok"]');
    assert.equal(await page.locator('#files .tree-file.step[data-id="questions:open"] .verdict.v-ok').count(), 1);
    await page.click('#review-btn');
    await page.waitForSelector('#receipt-box:not([hidden])');
    const text = await page.inputValue('#receipt');
    assert.match(text, /^\*\*Reviewed with Rico\*\* \(head a9a9a9a\)/);
    assert.match(text, /Open questions: 1 answered, 1 open/);
    assert.match(text, /\n- Open questions: looks right\n/); // one line per step
    assert.match(text, /\n- docs\/notes\.md: not reviewed\n/);
    assert.match(text, /Not shown in Rico: 1 non-markdown file \(src\/x\.ts\)/);
    assert.match(text, /\*\*Open questions and my answers\*\*\n- Should exports be async\? \(notes\.md:5\): “Yes, async\.” \(\[thread\]/);
    assert.equal(await page.isDisabled('#submit'), false); // the receipt alone is a review body
    await page.fill('#summary', 'Two things to settle.');
    await page.click('input[name="event"][value="COMMENT"]');
    await page.click('#submit');
    await page.waitForSelector('#result a');
    assert.match(await page.textContent('#result'), /✓ Review posted/);
    assert.equal(await page.isDisabled('#submit'), true); // the same receipt is not sent twice by a second press
    assert.equal(fake.posted.filter((p) => p.pr === 9).length, 1);
    const sent = fake.posted.filter((p) => p.pr === 9).at(-1);
    assert.ok(sent.body.startsWith('Two things to settle.\n\n**Reviewed with Rico**'), sent.body);
    assert.ok(sent.body.includes('“Yes, async.”'));
  });

  await step('a layer can be switched off from the menu, and stays off', async () => {
    await page.click('#spec-menu summary');
    await page.click('#spec-menu .overlay-opt[data-overlay="hidden"]');
    await page.waitForFunction(() => !window.__rico.state.flow.steps.some((s) => s.source === 'hidden'));
    assert.equal(await R(() => localStorage.getItem('rico:flow:hidden')), 'off');
  });

  await step('a heading link: clicking the permalink icon scrolls there and puts #heading in the address bar', async () => {
    await page.goto(`http://127.0.0.1:${PORT}/github.com/acme/docs/9?file=docs/notes.md`);
    await page.waitForSelector('#cards .file-card[data-path$="notes.md"] h2[data-slug="open-questions"]');
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.locator('#cards .file-card[data-path$="notes.md"] h2[data-slug="open-questions"]').hover();
    await page.click('#cards .file-card[data-path$="notes.md"] h2[data-slug="open-questions"] .anchor');
    await page.waitForFunction(() => location.hash === '#open-questions');
    assert.match(page.url(), /\/pull\/9\/changes\?file=docs%2Fnotes\.md&at=[0-9a-f]+#open-questions$/);
    const r = await R(() => ({ top: document.querySelector('#cards h2[data-slug="open-questions"]').getBoundingClientRect().top - document.querySelector('.toolbar-in').getBoundingClientRect().bottom, vh: innerHeight }));
    assert.ok(r.top >= -1 && r.top < r.vh, `the heading is in view, below the toolbar (${r.top}px)`); // a short page cannot scroll it to the top
  });

  await step('opening a link with #heading scrolls to it, in the named file or whichever file has it; an unknown one is dropped', async () => {
    await page.goto(`http://127.0.0.1:${PORT}/github.com/acme/docs/9?file=docs/notes.md#open-questions`);
    await page.waitForFunction(() => window.__rico.state.slug === 'open-questions' && window.__rico.state.slugFile === 'docs/notes.md', null, { timeout: 10000 });
    assert.equal(await page.evaluate(() => location.hash), '#open-questions');
    // no file in the link: the file that has the heading is found and opened
    await page.goto(`http://127.0.0.1:${PORT}/github.com/acme/docs/9#docs-rules`);
    await page.waitForFunction(() => window.__rico.state.slugFile === '.cursor/rules/docs.mdc', null, { timeout: 10000 });
    assert.match(page.url(), /\?file=\.cursor%2Frules%2Fdocs\.mdc&at=[0-9a-f]+#docs-rules$/);
    await page.goto(`http://127.0.0.1:${PORT}/github.com/acme/docs/9#no-such-heading`);
    await page.waitForFunction(() => window.__rico.state.pr && window.__rico.state.slug === '', null, { timeout: 10000 });
    assert.equal(await page.evaluate(() => location.hash), '');
  });

  await step('"Off: plain file list" turns the layers off too, and Auto-detect brings their defaults back', async () => {
    await page.goto(`http://127.0.0.1:${PORT}/github.com/acme/docs/9`);
    await page.waitForFunction(() => window.__rico.state.flow?.on, null, { timeout: 10000 });
    // a layer with nothing to show is listed but cannot be chosen, and says why
    const rt = page.locator('#spec-menu .overlay-opt[data-overlay="roundtwo"]');
    assert.equal(await rt.isDisabled(), true);
    assert.match(await rt.textContent(), /Since your review · no earlier review of yours/);
    assert.equal(await rt.getAttribute('aria-pressed'), 'false');
    // steps of a file sit nested under it
    assert.ok(await page.locator('#files .tree-file.step.k-section.nested').count() >= 2);
    await page.click('#spec-menu summary');
    await page.click('#spec-menu .menu-item:has-text("Off: plain file list")');
    await page.waitForFunction(() => window.__rico.state.pr && window.__rico.state.spec.pref === 'off' && !window.__rico.state.flow.on, null, { timeout: 10000 });
    assert.equal(await page.locator('#spec-prev').count(), 0); // no stepper
    assert.match(await page.textContent('#spec-menu summary'), /Review flow: off/);
    assert.equal(await page.locator('#files .tree-file.step').count(), 0); // the plain file list
    await page.click('#spec-menu summary');
    await page.click('#spec-menu .menu-item:has-text("Auto-detect")');
    await page.waitForFunction(() => window.__rico.state.flow?.on && window.__rico.state.spec.pref === 'auto', null, { timeout: 10000 });
  });

  await step('a verdict button pressed again takes the verdict back', async () => {
    await page.click('#files .tree-file.step.k-list');
    await page.waitForSelector('#flow-panel:not([hidden]) .verdict-btn');
    await page.click('#flow-panel .verdict-btn[data-verdict="ok"]');
    assert.equal(await page.getAttribute('#flow-panel .verdict-btn[data-verdict="ok"]', 'aria-pressed'), 'true');
    await page.click('#flow-panel .verdict-btn[data-verdict="ok"]');
    assert.equal(await page.getAttribute('#flow-panel .verdict-btn[data-verdict="ok"]', 'aria-pressed'), 'false');
    assert.equal(await page.locator('#files .tree-file.step .verdict').count(), 0);
  });

  assert.deepEqual(errors, [], 'page errors: ' + errors.join(' | '));
  console.log('ok   no page errors');
} catch (e) {
  failed = true;
  console.log('FAIL ' + e.message);
}
await browser.close();
srv.kill();
await fake.close();
process.exit(failed ? 1 : 0);
