// End-to-end for links within a document (PR 18 of the fake GitHub): a link to #place goes there in the page, as it does on GitHub.
// - headings get the ids GitHub gives them (checked against GitHub's own rendering of test/fixtures/slugs.md), raw HTML ones too;
// - <a name>, id="…", GitHub's user-content- prefix and a link in other capitals all find their place; a closed <details> opens;
// - footnotes are drawn as GitHub draws them, and their numbers and arrows go to the note and back;
// - Back returns to the link, Forward to the place; a link opened with #place, or typed into the address bar, goes there;
// - the file as it is wins over removed text; links work in Clean, in a comment, and on a phone's threads screen.
// Real browser, fake GitHub.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startFake } from '../test/fake-github.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const fake = await startFake();
const PORT = 6800 + Math.floor(Math.random() * 300);
const srv = spawn('node', ['server.js'], { cwd: root, env: { ...process.env, PORT, GITHUB_TOKEN: 't', GITHUB_API_URL: `http://127.0.0.1:${fake.port}` } });
await new Promise((r) => srv.stdout.on('data', (d) => String(d).includes('running') && r()));
const browser = await chromium.launch();
const errors = [];
let ctx = await browser.newContext({ viewport: { width: 1400, height: 700 } });
let page;
let failed = false;
let nfail = 0;
const step = async (name, fn) => { try { await fn(); console.log('ok   ' + name); } catch (e) { failed = true; console.log('FAIL ' + name + '\n     ' + e.message.split('\n').slice(0, 8).join(' | ')); await page?.screenshot({ path: path.join(root, 'e2e', `fail-anchors-${++nfail}.png`) }).catch(() => {}); } };
const R = (fn, arg) => page.evaluate(fn, arg);
const pr = (q = '') => `http://127.0.0.1:${PORT}/github.com/acme/docs/pull/18/changes${q}`;
const card = (p) => `.file-card[data-path="${p}"]`;
const ANCHORS = card('docs/anchors.md');
const NOTES = card('docs/notes.md');

async function open(url) {
  await page?.close();
  page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => { try { localStorage.setItem('rico:merge', 'on'); } catch { /* ignore */ } });
  await page.goto(url);
}
const waitLoaded = (p) => page.waitForFunction((p) => window.__rico?.views.get(p)?.loaded, p, { timeout: 10000 });
// Where a link went: the element that flashes, how far its top is below the sticky file header, whether all of it is on screen,
// and the address bar's #place.
const landed = () => R(() => {
  const f = document.querySelector('.spec-flash');
  const head = f?.closest('.file-card')?.querySelector('.file-header').getBoundingClientRect();
  const r = f?.getBoundingClientRect();
  return { tag: f?.tagName || null, text: f ? f.textContent.trim().slice(0, 40) : null, gap: f ? Math.round(r.top - head.bottom) : null, shown: !!f && r.top >= head.bottom && r.bottom <= innerHeight, removed: !!f?.closest('.rm'), hash: decodeURIComponent(location.hash) };
});
const unflash = () => R(() => { for (const e of document.querySelectorAll('.spec-flash')) e.classList.remove('spec-flash'); window.scrollTo(0, 0); });
async function follow(sel, root = ANCHORS) {
  await unflash();
  await page.locator(`${root} ${sel}`).filter({ visible: true }).first().click(); // (not a removed copy that a merged paragraph hides)
  await page.waitForFunction(() => document.querySelector('.spec-flash'), null, { timeout: 3000 });
  return landed();
}

try {
  await step('headings get the ids GitHub gives them, an <h2> written as HTML too; a document\'s own ids and names are no ids of the page', async () => {
    await open(pr('?file=docs/slugs.md'));
    await waitLoaded('docs/slugs.md');
    const github = [...fs.readFileSync(path.join(root, 'test/fixtures/slugs.github.html'), 'utf8').matchAll(/<a id="user-content-([^"]*)" class="anchor"/g)].map((m) => m[1]);
    const rico = await R((c) => [...document.querySelectorAll(`${c} :is(h1, h2, h3, h4, h5, h6)`)].filter((h) => !h.closest('.rm') && h.dataset.slug !== undefined).map((h) => h.dataset.slug), card('docs/slugs.md'));
    assert.deepEqual(rico, github);
    const own = await R((c) => [...document.querySelectorAll(`${c} [data-anchor]`)].map((e) => `${e.tagName.toLowerCase()}:${e.dataset.anchor}`), card('docs/slugs.md'));
    for (const want of ['a:in-heading', 'h3:own-id', 'h4:h-name', 'a:marked-spot', 'span:by-id', 'div:Div-Caps', 'a:user-content-already']) assert.ok(own.includes(want), `${want} in ${own.join(' ')}`);
    const ids = await R((c) => [...document.querySelectorAll(`${c} .rico-doc :is([id], [name])`)].filter((e) => !e.closest('svg')).map((e) => e.outerHTML.slice(0, 60)), card('docs/slugs.md'));
    assert.deepEqual(ids, []);
    const refs = await R((c) => [...document.querySelectorAll(`${c} [data-footnote-ref]`)].map((a) => `${a.textContent}${a.getAttribute('href')}`), card('docs/slugs.md'));
    assert.deepEqual(refs, ['1#fn-1', '2#fn-note', '3#fn-Big', '1#fn-1']); // numbered by first reference, as on GitHub
    const back = await R((c) => [...document.querySelectorAll(`${c} [data-anchor="fn-1"] .data-footnote-backref`)].map((a) => `${a.textContent}${a.getAttribute('href')}`), card('docs/slugs.md'));
    assert.deepEqual(back, ['↩\uFE0E#fnref-1', '↩\uFE0E2#fnref-1-2']); // one arrow for each place that refers to the note
  });

  await step('each link of the contents goes to its place, just below the sticky bars, and the address bar names it', async () => {
    await open(pr('?file=docs/anchors.md'));
    await waitLoaded('docs/anchors.md');
    const cases = [
      ['#qa', 'H2', 'Q&A', 'qa'],
      ['#plugs--sockets', 'H2', 'Plugs & sockets', 'plugs--sockets'], // one dash for each space, as GitHub makes it
      ['#setup', 'H2', 'Setup', 'setup'],
      ['#setup-1', 'H2', 'Setup', 'setup-1'],
      ['#user-content-plugs--sockets', 'H2', 'Plugs & sockets', 'plugs--sockets'], // GitHub's own id for it
      ['#Plugs--Sockets', 'H2', 'Plugs & sockets', 'plugs--sockets'], // other capitals
      ['#the-x-value', 'H2', 'The $x$ value', 'the-x-value'], // a formula's source is part of the name
      ['#marked-spot', 'P', 'A paragraph marked by name.', 'marked-spot'], // an empty <a name>: its paragraph flashes
      ['#by-id', 'SPAN', 'A span marked by id.', 'by-id'],
      ['#raw-html-heading', 'H2', 'Raw HTML heading', 'raw-html-heading'],
      ['#anchors', 'H1', 'Anchors', 'anchors'],
    ];
    for (const [href, tag, text, hash] of cases) {
      const l = await follow(`ul a[href="${href}"]`);
      assert.equal(l.tag, tag, href);
      assert.equal(l.text, text, href);
      assert.equal(l.hash, '#' + hash, href);
      assert.ok(l.shown && !l.removed, `${href} on screen: ${JSON.stringify(l)}`);
      if (tag.startsWith('H')) assert.ok(l.gap >= 0 && l.gap <= 20, `${href} at the top: ${l.gap}px below the header`);
    }
    // the second "Setup" is the second heading of that name
    await follow('ul a[href="#setup-1"]');
    assert.equal(await R((c) => [...document.querySelectorAll(`${c} h2`)].filter((h) => h.textContent === 'Setup').indexOf(document.querySelector('.spec-flash')), ANCHORS), 1);
  });

  await step('a place inside a closed <details> opens it', async () => {
    assert.equal(await R((c) => document.querySelector(`${c} details`).open, ANCHORS), false);
    const l = await follow('ul a[href="#inside-details"]');
    assert.equal(l.text, 'Inside details');
    assert.ok(l.shown, JSON.stringify(l));
    assert.equal(await R((c) => document.querySelector(`${c} details`).open, ANCHORS), true);
  });

  await step('a footnote\'s number goes to the note at the end, and the note\'s arrow back to the place that refers to it', async () => {
    let l = await follow('sup a[href="#fn-note"]');
    assert.equal(l.tag, 'LI');
    assert.match(l.text, /^A named footnote\./);
    assert.equal(l.hash, '#fn-note');
    assert.ok(l.shown, JSON.stringify(l));
    l = await follow('[data-anchor="fn-note"] .data-footnote-backref');
    assert.equal(l.tag, 'A');
    assert.equal(l.text, '2'); // the second note: [^note] is referred to second
    assert.equal(l.hash, '#fnref-note');
    assert.ok(l.shown, JSON.stringify(l));
    assert.equal(await page.locator(`${ANCHORS} section.footnotes li`).count(), 2); // a note nothing refers to is not drawn, as on GitHub
    assert.equal(await R((c) => document.querySelector(c).textContent.includes('Nothing refers to this one'), ANCHORS), false);
    await page.locator(`${ANCHORS} section.footnotes`).screenshot({ path: path.join(root, 'e2e', 'anchors-footnotes.png') });
  });

  await step('Back returns to the link, Forward to the place; the address bar follows, and the page is not moved again', async () => {
    await unflash();
    const link = page.locator(`${ANCHORS} ul a[href="#setup-1"]`);
    await link.scrollIntoViewIfNeeded();
    const before = await R(() => ({ y: Math.round(scrollY), hash: location.hash }));
    await link.click();
    await page.waitForFunction(() => location.hash === '#setup-1');
    const at = await R(() => Math.round(scrollY));
    assert.ok(at > before.y + 100, `${before.y} -> ${at}`);
    await page.goBack();
    await page.waitForFunction((h) => location.hash === h, before.hash);
    await page.waitForTimeout(300); // (a hashchange that scrolled to the place would have done so by now)
    assert.equal(await R(() => Math.round(scrollY)), before.y);
    assert.equal(await R(() => window.__rico.state.slug), decodeURIComponent(before.hash.slice(1)));
    await page.goForward();
    await page.waitForFunction(() => location.hash === '#setup-1');
    await page.waitForTimeout(300);
    assert.equal(await R(() => Math.round(scrollY)), at);
    assert.equal(await R(() => window.__rico.state.slug), 'setup-1');
    assert.match(page.url(), /\/pull\/18\/changes\?file=docs%2Fanchors\.md&at=a18a18a#setup-1$/);
  });

  await step('a link to a place that is not there leaves the page where it is, and says so', async () => {
    await unflash();
    const link = page.locator(`${ANCHORS} ul a[href="#no-such-place"]`);
    await link.scrollIntoViewIfNeeded();
    const before = await R(() => ({ y: Math.round(scrollY), hash: location.hash }));
    await link.click();
    await page.waitForFunction(() => /named #no-such-place/.test(document.querySelector('#status').textContent));
    assert.match(await page.textContent('#status'), /Nothing in anchors\.md is named #no-such-place: this link goes nowhere, on GitHub too\./);
    assert.deepEqual(await R(() => ({ y: Math.round(scrollY), hash: location.hash })), before);
  });

  await step('a link opened with #place goes there, GitHub\'s prefix and all; one typed into the address bar too', async () => {
    await open(pr('?file=docs/anchors.md#user-content-by-id'));
    await page.waitForFunction(() => document.querySelector('.spec-flash'), null, { timeout: 10000 });
    let l = await landed();
    assert.equal(l.tag, 'SPAN');
    assert.ok(l.shown, JSON.stringify(l));
    assert.equal(l.hash, '#by-id'); // the place's own name
    await unflash();
    await R(() => { location.hash = '#Q%26A-nope'; }); // nothing by that name: nothing moves
    await page.waitForTimeout(300);
    assert.equal(await R(() => Math.round(scrollY)), 0);
    await R(() => { location.hash = '#fn-1'; });
    await page.waitForFunction(() => document.querySelector('.spec-flash'), null, { timeout: 3000 });
    l = await landed();
    assert.equal(l.tag, 'LI');
    assert.match(l.text, /^The first footnote\./);
    assert.ok(l.shown, JSON.stringify(l));
  });

  await step('Ctrl/Cmd-click leaves the link to the browser: a new tab opens this page at the place', async () => {
    await open(pr('?file=docs/anchors.md'));
    await waitLoaded('docs/anchors.md');
    const [tab] = await Promise.all([ctx.waitForEvent('page'), page.locator(`${ANCHORS} ul a[href="#setup-1"]`).click({ modifiers: ['ControlOrMeta'] })]);
    await tab.waitForFunction(() => window.__rico?.state.slugFile === 'docs/anchors.md' && window.__rico.state.slug === 'setup-1', null, { timeout: 10000 });
    assert.match(tab.url(), /\/pull\/18\/changes\?file=docs%2Fanchors\.md.*#setup-1$/);
    assert.equal(await page.evaluate(() => location.hash), ''); // this tab stayed where it was
    await tab.close();
  });

  await step('the file as it is wins over removed text: a note\'s arrow goes to the reference on the page, not its removed copy', async () => {
    await open(pr('?file=docs/notes.md'));
    await waitLoaded('docs/notes.md');
    assert.ok(await R((c) => !!document.querySelector(`${c} .rm [data-anchor="fnref-twice"]`), NOTES)); // the removed copy is there, before it
    let l = await follow('[data-anchor="fn-twice"] .data-footnote-backref', NOTES);
    assert.equal(l.removed, false);
    assert.ok(l.shown, JSON.stringify(l));
    assert.equal(l.hash, '#fnref-twice');
    l = await follow('a[href="#user-content-fn-lab"]', NOTES); // as written on github.com
    assert.equal(l.tag, 'LI');
    assert.match(l.text, /^Measured in the lab\./);
    assert.equal(l.hash, '#fn-lab');
    l = await follow('a[href="#findings"]', NOTES); // a renamed heading: the link that was changed with it
    assert.equal(l.text, 'Findings');
    assert.equal(l.removed, false);
    await page.locator(NOTES).screenshot({ path: path.join(root, 'e2e', 'anchors-notes.png') });
  });

  await step('in Clean, a note\'s number and arrow go to the note and back', async () => {
    await page.locator(`${NOTES} .seg`).getByRole('button', { name: 'Clean', exact: true }).click();
    await page.waitForFunction(() => window.__rico.views.get('docs/notes.md').clean);
    let l = await follow('sup a[href="#fn-cold"]', NOTES);
    assert.equal(l.tag, 'LI');
    assert.ok(l.shown, JSON.stringify(l));
    l = await follow('[data-anchor="fn-cold"] .data-footnote-backref', NOTES);
    assert.equal(l.removed, false);
    assert.ok(l.shown, JSON.stringify(l));
  });

  await step('a link in a comment goes to its place in the file', async () => {
    await open(pr('?file=docs/anchors.md'));
    await waitLoaded('docs/anchors.md');
    await page.waitForSelector(`${ANCHORS} .thread a[href="#setup-1"]`, { timeout: 10000 });
    await unflash();
    await page.click(`${ANCHORS} .thread a[href="#setup-1"]`);
    await page.waitForFunction(() => document.querySelector('.spec-flash'), null, { timeout: 3000 });
    const l = await landed();
    assert.equal(l.text, 'Setup');
    assert.equal(l.hash, '#setup-1');
    assert.ok(l.shown, JSON.stringify(l));
    await unflash();
    await page.click(`${ANCHORS} .thread a[href="#user-content-fn-1"]`);
    await page.waitForFunction(() => document.querySelector('.spec-flash'), null, { timeout: 3000 });
    assert.equal((await landed()).hash, '#fn-1');
  });

  await step('on a phone, a link in a comment closes the threads screen and goes there; Back returns to the text', async () => {
    await page.close();
    page = null;
    ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await open(pr('?file=docs/anchors.md'));
    await waitLoaded('docs/anchors.md');
    const chip = page.locator(`${ANCHORS} .m-chip`).first();
    await chip.waitFor({ timeout: 10000 });
    await chip.scrollIntoViewIfNeeded();
    const y0 = await R(() => Math.round(scrollY));
    await chip.tap();
    await page.waitForFunction(() => document.body.classList.contains('m-threads'));
    await page.locator(`${ANCHORS} .thread a[href="#setup-1"]`).tap();
    await page.waitForFunction(() => !document.body.classList.contains('m-threads') && location.hash === '#setup-1', null, { timeout: 3000 });
    await page.waitForFunction(() => document.querySelector('.spec-flash'), null, { timeout: 3000 });
    const l = await landed();
    assert.equal(l.text, 'Setup');
    assert.ok(l.shown, JSON.stringify(l));
    await page.goBack();
    await page.waitForFunction(() => location.hash !== '#setup-1');
    await page.waitForTimeout(300);
    assert.equal(await R(() => document.body.classList.contains('m-threads')), false); // Back does not open the screen again
    assert.ok(Math.abs((await R(() => Math.round(scrollY))) - y0) < 60, 'back near the passage');
  });

  await step('no page errors', async () => { assert.deepEqual(errors, []); });
} finally {
  await browser.close();
  srv.kill();
  fake.close?.();
}
console.log(failed ? 'anchors: FAILED' : 'anchors: all passed');
process.exit(failed ? 1 : 0);
