// End-to-end for links within a document (PR 19 of the fake GitHub): a link to #place goes there in the page, as it does on GitHub.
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
const pr = (q = '') => `http://127.0.0.1:${PORT}/github.com/acme/docs/pull/19/changes${q}`;
const card = (p) => `.file-card[data-path="${p}"]`;
const ANCHORS = card('docs/anchors.md');
const NOTES = card('docs/notes.md');
const linkIn = (c, name) => page.locator(c).getByRole('link', { name, exact: true });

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
    assert.match(page.url(), /\/pull\/19\/changes\?file=docs%2Fanchors\.md&at=a19a19a#setup-1$/);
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
    assert.match(tab.url(), /\/pull\/19\/changes\?file=docs%2Fanchors\.md.*#setup-1$/);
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

  await step('in the reading view, a note\'s number and arrow go to the note and back', async () => {
    await page.locator(`${NOTES} .seg button[data-mode="clean"]`).click();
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

  await step('a link to another document has this page\'s address for it, in the change or not; one to code, or to GitHub\'s own view, goes to GitHub', async () => {
    await open(pr('?file=docs/anchors.md'));
    await waitLoaded('docs/anchors.md');
    const links = await R((c) => Object.fromEntries([...document.querySelectorAll(`${c} h2[data-slug="elsewhere"] + ul a`)].map((a) => [a.textContent, [a.getAttribute('href'), a.getAttribute('target')]])), ANCHORS);
    const here = '/github.com/acme/docs/pull/19/changes?file=';
    assert.deepEqual(links['The notes'], [`${here}docs%2Fnotes.md&at=a19a19a`, null]);
    assert.deepEqual(links['Findings, in the notes'], [`${here}docs%2Fnotes.md&at=a19a19a#findings`, null]);
    assert.deepEqual(links['The lab note, as GitHub writes it'], [`${here}docs%2Fnotes.md&at=a19a19a#user-content-fn-lab`, null]);
    assert.deepEqual(links['Ärger und Öl'], [`${here}docs%2Fslugs.md&at=a19a19a#%C3%A4rger-und-%C3%B6l`, null]);
    assert.deepEqual(links['This file, by its name'], [`${here}docs%2Fanchors.md&at=a19a19a#setup-1`, null]);
    assert.deepEqual(links['The readme, not in this change'], [`${here}README.md&at=a19a19a#install`, null]); // read here as it is at the PR's head
    assert.deepEqual(links['The notes, as text'], ['https://github.com/acme/docs/blob/a19a19a19a19a1/docs/notes.md?plain=1#L3', '_blank']); // GitHub's own views stay GitHub's
  });

  await step('it opens that document here, at the place it names; Back returns to the link, in the file it was in', async () => {
    const cases = [
      ['Findings, in the notes', 'docs/notes.md', 'H2', /^Findings$/, 'findings'],
      ['The lab note, as GitHub writes it', 'docs/notes.md', 'LI', /^Measured in the lab\./, 'fn-lab'],
      ['Ärger und Öl', 'docs/slugs.md', 'H2', /^Ärger und Öl$/, 'ärger-und-öl'],
      ['This file, by its name', 'docs/anchors.md', 'H2', /^Setup$/, 'setup-1'],
    ];
    for (const [text, file, tag, re, hash] of cases) {
      await R(() => { for (const e of document.querySelectorAll('.spec-flash')) e.classList.remove('spec-flash'); });
      await linkIn(ANCHORS, text).scrollIntoViewIfNeeded();
      const y0 = await R(() => Math.round(scrollY));
      await linkIn(ANCHORS, text).click();
      await page.waitForFunction(() => document.querySelector('.spec-flash'), null, { timeout: 5000 });
      const l = await landed();
      assert.equal(l.tag, tag, text);
      assert.match(l.text, re, text);
      assert.equal(l.hash, '#' + hash, text);
      assert.ok(l.shown && !l.removed, `${text}: ${JSON.stringify(l)}`);
      assert.equal(await R(() => window.__rico.state.file.filename), file, text);
      assert.equal(new URL(page.url()).searchParams.get('file'), file, text);
      await page.goBack();
      await page.waitForFunction(() => new URLSearchParams(location.search).get('file') === 'docs/anchors.md' && !location.hash);
      await page.waitForTimeout(300);
      assert.equal(await R(() => Math.round(scrollY)), y0, `${text}: back at the link`);
      assert.equal(await R(() => window.__rico.state.file.filename), 'docs/anchors.md', `${text}: the file it was in is the open one again`);
      assert.match(await R(() => document.querySelector('#files [aria-current="true"]')?.textContent || ''), /anchors\.md/, `${text}: the file tree says so too`);
    }
  });

  await step('a link to a document with no place, or a place it does not have, opens the document at its top', async () => {
    for (const [text, msg] of [['The notes', null], ['A place the notes do not have', /Nothing in notes\.md is named #nowhere/]]) {
      await unflash();
      await linkIn(ANCHORS, text).click();
      await page.waitForFunction(() => window.__rico.state.file.filename === 'docs/notes.md');
      await page.waitForTimeout(200);
      const r = await R((c) => { const card = document.querySelector(c); return { top: Math.round(card.getBoundingClientRect().top - document.querySelector('.toolbar-in').getBoundingClientRect().bottom), hash: location.hash }; }, NOTES);
      assert.ok(r.top >= 0 && r.top <= 60, `${text}: the card's top is just under the toolbar (${r.top})`);
      assert.equal(r.hash, '', text);
      if (msg) assert.match(await page.textContent('#status'), msg);
      await page.goBack();
      await page.waitForFunction(() => new URLSearchParams(location.search).get('file') === 'docs/anchors.md');
    }
  });

  await step('Ctrl/Cmd-click on a link to another document opens a new tab of this page there', async () => {
    const [tab] = await Promise.all([ctx.waitForEvent('page'), linkIn(ANCHORS, 'Findings, in the notes').click({ modifiers: ['ControlOrMeta'] })]);
    await tab.waitForFunction(() => window.__rico?.state.slugFile === 'docs/notes.md' && window.__rico.state.slug === 'findings', null, { timeout: 10000 });
    assert.equal(await tab.evaluate(() => window.__rico.state.file.filename), 'docs/notes.md');
    await tab.close();
    assert.equal(await R(() => window.__rico.state.file.filename), 'docs/anchors.md'); // this tab stayed where it was
  });

  await step('a link to another document whose place changed: the box says what it was and is, and goes there', async () => {
    const changed = page.locator(`${NOTES} a.lchg`, { hasText: 'the setup' }).filter({ visible: true });
    await changed.scrollIntoViewIfNeeded();
    await changed.click();
    await page.locator('.lpop').waitFor();
    assert.equal(await page.locator('.lpop .lp-d').innerText(), 'docs/anchors.md#setup-1'); // the path and the place, not this page's address
    assert.equal(await page.locator('.lpop .lp-d ins').innerText(), '-1');
    assert.equal(await page.locator('.lpop .lp-row.was a').innerText(), 'docs/anchors.md#setup');
    await unflash();
    await page.locator('.lpop .lp-row.now a').click();
    await page.waitForFunction(() => document.querySelector('.spec-flash'), null, { timeout: 5000 });
    const l = await landed();
    assert.equal(l.hash, '#setup-1');
    assert.equal(await R(() => window.__rico.state.file.filename), 'docs/anchors.md');
    assert.equal(await page.locator('.lpop').count(), 0);
  });

  await step('a link to a file the review reads beside the change (a reference) goes the same place whenever the page is drawn', async () => {
    // (references are found after the documents are first drawn: the link once went to GitHub, then to Rico once redrawn)
    await page?.close();
    page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route(/\/api\/file\?.*plan\.md/, async (route) => {
      const res = await route.fetch();
      await route.fulfill({ response: res, body: (await res.text()) + '\n\nRead [the spec](spec.md#overview) and [the tasks](tasks.md) first.\n' });
    });
    await page.goto(`http://127.0.0.1:${PORT}/github.com/acme/docs/8`);
    const PLAN = 'specs/001-login/plan.md';
    await page.waitForFunction((p) => window.__rico.state.spec?.refs.length === 3 && window.__rico.views.get(p)?.loaded, PLAN, { timeout: 10000 });
    const hrefs = () => R((p) => Object.fromEntries([...window.__rico.views.get(p).doc.querySelectorAll('a')].filter((a) => /^the (spec|tasks)$/.test(a.textContent)).map((a) => [a.textContent, a.getAttribute('href')])), PLAN);
    const want = { 'the spec': '/github.com/acme/docs/pull/8/changes?file=specs%2F001-login%2Fspec.md&at=a8a8a8a#overview', 'the tasks': '/github.com/acme/docs/pull/8/changes?file=specs%2F001-login%2Ftasks.md&at=a8a8a8a' };
    assert.deepEqual(await hrefs(), want, 'first drawn');
    await R(() => window.__rico.setMergeWords(false));
    await page.waitForFunction((p) => window.__rico.views.get(p).doc.querySelector('a'), PLAN);
    assert.deepEqual(await hrefs(), want, 'drawn again, the references now known');
  });

  // ----- documents the change leaves alone -----
  const README = card('README.md');
  const SETUP = card('docs/guide/setup.md');
  const treeAsked = () => fake.ops.filter((o) => o.op === 'tree').length;

  await step('a link to a document the change leaves alone opens it here, as it is at the head, at the place it names; Back returns', async () => {
    await open(pr('?file=docs/anchors.md'));
    await waitLoaded('docs/anchors.md');
    const viewed0 = await page.textContent('#viewed-count');
    await linkIn(ANCHORS, 'The readme, not in this change').scrollIntoViewIfNeeded();
    const y0 = await R(() => Math.round(scrollY));
    await unflash();
    await linkIn(ANCHORS, 'The readme, not in this change').scrollIntoViewIfNeeded();
    await linkIn(ANCHORS, 'The readme, not in this change').click();
    await page.waitForFunction(() => document.querySelector('.spec-flash'), null, { timeout: 5000 });
    const l = await landed();
    assert.deepEqual([l.tag, l.text, l.hash], ['H2', 'Install', '#install']);
    assert.ok(l.shown, JSON.stringify(l));
    assert.equal(await R(() => window.__rico.state.file.filename), 'README.md');
    assert.equal(new URL(page.url()).searchParams.get('file'), 'README.md');
    assert.equal(await page.locator(`${README} .badge.ref`).innerText(), 'Unchanged · for reference');
    assert.equal(await R((c) => document.querySelector(c).classList.contains('collapsed'), README), false);
    assert.equal(await R(() => document.querySelector('#cards').lastElementChild.dataset.path), 'README.md', 'after the change\'s own cards');
    assert.equal(await page.textContent('#viewed-count'), viewed0, 'not counted with the change\'s documents');
    assert.equal(await page.locator('#files .tree-file[data-path="README.md"]').count(), 0, 'not in the tree of changed files');
    // the README's own link to another unchanged document, from the repository's root
    await unflash();
    await linkIn(README, 'the setup guide').click();
    await page.waitForFunction(() => document.querySelector('.spec-flash'), null, { timeout: 5000 });
    assert.deepEqual(await landed().then((x) => [x.text, x.hash]), ['First run', '#first-run']);
    assert.equal(await R(() => window.__rico.state.file.filename), 'docs/guide/setup.md');
    await page.goBack();
    await page.waitForFunction(() => new URLSearchParams(location.search).get('file') === 'README.md');
    await page.goBack();
    await page.waitForFunction(() => new URLSearchParams(location.search).get('file') === 'docs/anchors.md' && !location.hash);
    await page.waitForTimeout(300);
    assert.equal(await R(() => Math.round(scrollY)), y0, 'back at the link');
    assert.equal(await R(() => window.__rico.state.file.filename), 'docs/anchors.md');
  });

  await step('a link to a document that is not in the repository says so, and leaves no card', async () => {
    await R(() => { const a = document.createElement('a'); a.id = 'nowhere-link'; a.href = location.pathname + '?file=docs%2Fmissing.md&at=a19a19a'; a.textContent = 'missing'; document.querySelector('.file-card[data-path="docs/anchors.md"] .rico-doc, .file-card[data-path="docs/anchors.md"] .markdown-body').prepend(a); });
    const url0 = page.url();
    await page.click('#nowhere-link');
    await page.waitForFunction(() => /Nothing is at docs\/missing\.md in a19a19a/.test(document.querySelector('#status').textContent), null, { timeout: 5000 });
    assert.equal(await page.locator(card('docs/missing.md')).count(), 0);
    assert.equal(await R(() => window.__rico.views.has('docs/missing.md')), false);
    assert.equal(page.url(), url0, 'the page stays where it was');
    assert.equal(await R(() => window.__rico.state.file.filename), 'docs/anchors.md');
    await R(() => document.querySelector('#nowhere-link').remove());
  });

  await step('the sidebar lists the documents the change leaves alone (asked for once, when opened); one opens from there', async () => {
    await open(pr('?file=docs/anchors.md'));
    await waitLoaded('docs/anchors.md');
    const asked0 = treeAsked();
    assert.equal(await page.locator('#others').isVisible(), true);
    await page.waitForTimeout(300);
    assert.equal(treeAsked(), asked0, 'not asked for until opened');
    await page.click('#others > summary');
    await page.locator('#others-list .tree-file').first().waitFor();
    assert.equal(await page.locator('#others-n').innerText(), '5'); // README.md, CONTRIBUTING.md, docs/index.md, docs/guide/setup.md, docs/guide/faq.adoc
    const rows = () => R(() => [...document.querySelectorAll('#others-list > *')].map((r) => (r.classList.contains('tree-dir') ? `${r.getAttribute('aria-expanded') === 'true' ? 'v' : '>'} ${r.textContent}` : r.textContent)));
    // where a reader starts first (the readme, then the site's home page), by their whole path; folders folded; changed documents
    // and code left out
    assert.deepEqual(await rows(), ['README.md', 'docs/index.md', '> docs/guide', 'CONTRIBUTING.md']);
    assert.deepEqual(await R(() => [...document.querySelectorAll('#others-list .tree-file.start')].map((r) => r.dataset.path)), ['README.md', 'docs/index.md']);
    await page.click('#others-list .tree-dir');
    assert.deepEqual(await rows(), ['README.md', 'docs/index.md', 'v docs/guide', 'faq.adoc', 'setup.md', 'CONTRIBUTING.md']);
    await page.fill('#tree-filter', 'faq');
    assert.deepEqual(await rows(), ['v docs/guide', 'faq.adoc']);
    assert.equal(await page.locator('#files .tree-file').count(), 0, 'the same filter for the changed files');
    await page.fill('#tree-filter', '');
    await page.click('#others-list .tree-file[data-path="docs/guide/setup.md"]');
    await page.waitForFunction(() => window.__rico.state.file?.filename === 'docs/guide/setup.md', null, { timeout: 5000 });
    assert.equal(new URL(page.url()).searchParams.get('file'), 'docs/guide/setup.md');
    assert.equal(await page.locator('#others-list .tree-file[aria-current="true"]').getAttribute('data-path'), 'docs/guide/setup.md');
    assert.equal(await page.locator('#files .tree-file[aria-current="true"]').count(), 0);
    // (the last card, and a short one: the page ends before its top can reach the toolbar)
    const r = await R((c) => { const b = document.querySelector(c).getBoundingClientRect(); return { top: Math.round(b.top - document.querySelector('.toolbar-in').getBoundingClientRect().bottom), bottom: b.bottom <= innerHeight, end: Math.round(innerHeight + scrollY) >= document.documentElement.scrollHeight - 1 }; }, SETUP);
    assert.ok(r.top >= 0 && (r.top <= 60 || (r.end && r.bottom)), `the card is on screen, its top just under the toolbar unless the page ends (${JSON.stringify(r)})`);
    await page.click('#files .tree-file[data-path="docs/notes.md"]');
    await page.waitForFunction(() => window.__rico.state.file?.filename === 'docs/notes.md');
    assert.equal(await page.locator('#others-list .tree-file[aria-current="true"]').count(), 0);
    await page.click('#others > summary');
    await page.click('#others > summary');
    await page.locator('#others-list .tree-file').first().waitFor();
    assert.equal(treeAsked(), asked0 + 1, 'asked for once');
    await page.screenshot({ path: path.join(root, 'e2e', 'shot-others.png') });
  });

  await step('a folder\'s readme or home page opens the folder as a chapter: it, then the folder, then one folder down', async () => {
    await open(pr('?file=docs/anchors.md'));
    await waitLoaded('docs/anchors.md');
    await page.click('#others > summary');
    await page.locator('#others-list .tree-file.start[data-path="docs/index.md"]').click();
    await page.waitForFunction(() => window.__rico.state.file?.filename === 'docs/index.md' && /^Opened 3 documents of docs\//.test(document.querySelector('#status').textContent), null, { timeout: 8000 });
    // after the change's own cards, in the chapter's order (the change's documents in docs/ keep their cards and their place)
    const cards = await R(() => [...document.querySelectorAll('#cards > .file-card')].map((c) => `${c.dataset.path}${c.classList.contains('collapsed') ? ' (folded)' : ''}`));
    assert.deepEqual(cards, ['docs/anchors.md', 'docs/notes.md', 'docs/slugs.md', 'docs/index.md', 'docs/guide/faq.adoc', 'docs/guide/setup.md']);
    await page.locator(SETUP).scrollIntoViewIfNeeded();
    await waitLoaded('docs/guide/setup.md'); // (loaded as it comes near, as any card is)
    await page.locator(card('docs/index.md')).scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(root, 'e2e', 'shot-chapter.png') });
    // a plain document opens by itself
    await page.click('#others-list .tree-file[data-path="CONTRIBUTING.md"]');
    await page.waitForFunction(() => window.__rico.state.file?.filename === 'CONTRIBUTING.md');
    assert.equal(await R(() => document.querySelectorAll('#cards > .file-card').length), 7);
  });

  await step('a chapter with too much open beside it folds the largest other documents first, never the change\'s, until it fits', async () => {
    await open(pr('?file=docs/anchors.md'));
    await waitLoaded('docs/anchors.md');
    await page.click('#others > summary');
    for (const x of ['README.md', 'CONTRIBUTING.md']) { // opened by themselves first (a readme at the root would open the whole repository)
      await page.evaluate((x) => { const a = document.createElement('a'); a.href = location.pathname + '?file=' + encodeURIComponent(x); a.id = 'tmp-link'; document.body.append(a); a.click(); a.remove(); }, x);
      await page.waitForFunction((x) => window.__rico.state.file?.filename === x && window.__rico.views.get(x).loaded, x, { timeout: 8000 });
    }
    const size = (x) => R((x) => window.__rico.state.others.sizeOf.get(x), x);
    const chapter = (await size('docs/index.md')) + (await size('docs/guide/faq.adoc')) + (await size('docs/guide/setup.md'));
    assert.ok((await size('README.md')) > (await size('CONTRIBUTING.md')));
    await R((b) => { window.__rico.chapter.bytes = b; }, chapter + (await size('CONTRIBUTING.md')) + 1); // room for the chapter and the smaller one
    try {
      await page.locator('#others-list .tree-file.start[data-path="docs/index.md"]').click();
      await page.waitForFunction(() => /1 other open document was folded to make room, the largest first/.test(document.querySelector('#status').textContent), null, { timeout: 8000 });
      const folded = await R(() => Object.fromEntries([...document.querySelectorAll('#cards > .file-card')].map((c) => [c.dataset.path, c.classList.contains('collapsed')])));
      assert.deepEqual(folded, { 'docs/anchors.md': false, 'docs/notes.md': false, 'docs/slugs.md': false, 'README.md': true, 'CONTRIBUTING.md': false, 'docs/index.md': false, 'docs/guide/faq.adoc': false, 'docs/guide/setup.md': false });
      assert.equal(await page.locator(`${README} .chev`).getAttribute('aria-expanded'), 'false');
      // folded, not closed: one click opens it where it is
      await page.click(`${README} .chev`);
      await page.waitForFunction(() => window.__rico.state.file?.filename === 'README.md');
      assert.equal(await R((c) => document.querySelector(c).classList.contains('collapsed'), README), false);
    } finally {
      await R(() => { window.__rico.chapter.bytes = 10e6; });
    }
  });

  await step('an address that names a document the change leaves alone opens it, at its place; one not there says so', async () => {
    await open(pr('?file=README.md#install'));
    await page.waitForFunction(() => document.querySelector('.spec-flash'), null, { timeout: 10000 });
    const l = await landed();
    assert.deepEqual([l.text, l.hash], ['Install', '#install']);
    assert.equal(await R(() => window.__rico.state.file.filename), 'README.md');
    await open(pr('?file=docs/missing.md'));
    await page.waitForFunction(() => window.__rico?.views.get('docs/anchors.md')?.loaded, null, { timeout: 10000 });
    await page.waitForFunction(() => /Nothing is at docs\/missing\.md/.test(document.querySelector('#status').textContent), null, { timeout: 5000 });
    assert.equal(await page.locator(card('docs/missing.md')).count(), 0);
    assert.equal(new URL(page.url()).searchParams.get('file'), await R(() => window.__rico.state.file.filename), 'the address names the file the page is on, not the missing one');
    assert.equal(await R(() => window.__rico.state.file.filename), 'docs/anchors.md');
  });

  await step('a notebook\'s markdown headings get GitHub\'s ids too, and a link to one goes there', async () => {
    await open(`http://127.0.0.1:${PORT}/github.com/acme/docs/pull/18/changes?file=docs/analysis.ipynb#quarterly-revenue`); // (the notebooks PR)
    await page.waitForFunction(() => document.querySelector('.spec-flash'), null, { timeout: 15000 });
    const l = await landed();
    assert.deepEqual([l.tag, l.text, l.hash], ['H1', 'Quarterly revenue', '#quarterly-revenue']);
    assert.ok(l.shown, JSON.stringify(l));
    assert.equal(await R(() => document.querySelectorAll('.file-card[data-path="docs/analysis.ipynb"] h2[data-slug="next-steps"] a.anchor').length), 1);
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
