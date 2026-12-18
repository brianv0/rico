// End-to-end for a single commit: commit comments (flat, one line each, no reviews), in a real browser against the fake.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startFake, SHA } from '../test/fake-github.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const fake = await startFake();
const PORT = 4800 + Math.floor(Math.random() * 400);
const srv = spawn('node', ['server.js'], { cwd: root, env: { ...process.env, PORT, GITHUB_TOKEN: 't', GITHUB_API_URL: `http://127.0.0.1:${fake.port}` } });
await new Promise((r) => srv.stdout.on('data', (d) => String(d).includes('running') && r()));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/Content Security Policy/.test(m.text())) errors.push(m.text()); });
// 404s a step asks for: a folder link's prefetch guesses the whole path is the branch (it is not), and a link to no branch
let expected404 = 0;
page.on('response', (r) => { if (r.status() >= 500) console.log('5xx', r.status(), r.url()); });
page.on('response', (r) => { if (r.status() === 404 && /\/api\/(pr\?ref=[^&]*%2Ftree%2F|ref\?)/.test(r.url())) expected404++; });
let failed = false;
const step = async (name, fn) => { try { await fn(); console.log('ok   ' + name); } catch (e) { failed = true; console.log('FAIL ' + name + '\n     ' + e.message.split('\n').slice(0, 20).join(' | ')); await page.screenshot({ path: path.join(root, 'e2e', 'fail-commit.png') }).catch(() => {}); } };
const S = () => page.evaluate(() => { const s = window.__rico.state; return { threads: s.threads.map((t) => ({ id: t.id, end: t.end, n: t.msgs.length, local: !!t.local })), left: s.leftThreads.length, general: s.prThreads.length }; });

try {
// Where a person's name in the header sits against the words after it: an empty inline-block's top is its line's baseline, so one
// dropped at the end of the name and one after the next words must land level. -> [px apart, for each person]
const nameDrift = () => page.evaluate(() => [...document.querySelectorAll('#pr-meta .person')].map((p) => {
  const probe = () => Object.assign(document.createElement('span'), { style: 'display:inline-block;width:0;height:0' });
  const a = probe(); p.querySelector('b').append(a);
  const b = probe(); p.after(document.createTextNode(' x'), b);
  const d = Math.abs(a.getBoundingClientRect().top - b.getBoundingClientRect().top);
  a.remove(); b.previousSibling.remove(); b.remove();
  return Math.round(d * 10) / 10;
}));

  await step('a commit link loads: header, threads, and the address bar names the commit', async () => {
    await page.goto(`http://127.0.0.1:${PORT}/`);
    await page.fill('#pr', `https://github.com/acme/docs/commit/${SHA}`);
    await page.press('#pr', 'Enter');
    await page.waitForFunction(() => window.__rico?.state.pr?.kind === 'commit' && document.querySelector('#margin .thread'), null, { timeout: 8000 });
    assert.deepEqual(await nameDrift(), [0, 0], 'each name (beside its picture) on the line of the words after it');
    assert.equal(await page.textContent('#pr-title'), 'Tighten the plan');
    assert.match(await page.textContent('#pr-state'), /Commit/);
    assert.equal(await page.isHidden('#review-btn'), true);
    assert.match(await page.textContent('#commit-note'), /single commit.*not in any pull request/s);
    const meta = await page.textContent('#pr-meta');
    assert.match(meta, /bob\s*and Carol authored .* and\s*web-flow\s*committed/s); // co-author from the trailer; a different committer
    assert.match(meta, /Verified/);
    assert.match(await page.textContent('#commit-info .commit-body'), /^And drop the old subtitle\.$/);
    assert.match(await page.textContent('#commit-info .commit-trailers'), /Signed-off-by: Bob/);
    assert.equal(await page.getAttribute('#commit-note .cn-prs a', 'href'), '/acme/docs/pull/7/changes'); // the PR it belongs to, to review there instead
    assert.equal(new URL(page.url()).pathname, `/acme/docs/commit/${SHA}`); // (typed in the box: Rico writes it without github.com)
    const s = await S();
    assert.deepEqual(s.threads.find((t) => t.id === 701), { id: 701, end: 6, n: 2, local: false }); // 701 + its same-line follow-up
    assert.equal(s.left, 1);
    assert.equal(s.general, 1);
  });

  await step('selecting two lines posts ONE commit comment on the last line, by diff position, with the range in words', async () => {
    const box = await page.evaluate(() => {
      const p = [...document.querySelectorAll('#doc p')].find((e) => e.textContent.includes('First paragraph'));
      const q = [...document.querySelectorAll('#doc p')].find((e) => e.textContent.includes('Second paragraph'));
      p.scrollIntoView({ block: 'center' });
      const a = p.getBoundingClientRect(); const b = q.getBoundingClientRect();
      return { x1: a.left + 2, y1: a.top + a.height / 2, x2: b.right - 2, y2: b.bottom - 4 };
    });
    await page.mouse.move(box.x1, box.y1); await page.mouse.down(); await page.mouse.move(box.x2, box.y2, { steps: 8 }); await page.mouse.up();
    await page.waitForSelector('#selbar:not([hidden])');
    assert.equal(await page.isDisabled('#sb-suggest'), true); // suggestions are a PR feature
    assert.equal(await page.isDisabled('.file-card[data-path="docs/plan.md"] .fcomment'), true); // and so are file comments
    assert.match(await page.getAttribute('.file-card[data-path="docs/plan.md"] .fcomment', 'title'), /commit has no file comments/);
    await page.click('#sb-comment');
    await page.waitForSelector('#composer:not([hidden])');
    assert.equal(await page.isHidden('#c-review'), true);
    assert.match(await page.textContent('#c-kind'), /Commit comment on abc1234/);
    assert.equal(await page.textContent('#c-add'), 'Comment on commit');
    assert.match(await page.textContent('#c-range'), /one line/);
    await page.fill('#c-body', 'Tighten these.');
    await page.click('#c-add');
    await page.waitForFunction(() => window.__rico.state.threads.some((t) => !t.local && t.msgs.some((m) => m.body.includes('Tighten these.'))), null, { timeout: 5000 }); // any message: after the refresh it joins the thread already on that line
    const op = fake.ops.filter((o) => o.op === 'commit-comment').at(-1);
    assert.equal(op.path, 'docs/plan.md');
    assert.equal(op.position, 7); // new line 6
    assert.match(op.body, /Selected lines 3–6 of `docs\/plan.md`/);
    assert.match(op.body, /Tighten these\./);
  });

  await step('reply in a thread posts another comment on the same line', async () => {
    await new Promise((r) => setTimeout(r, 800)); // let the refresh after the last post re-render the margin
    const card = page.locator('#margin .thread[data-id="701"]');
    // a refresh can re-render the card between the click and the box opening, so open it until it stays
    await assert.doesNotReject(async () => {
      for (let i = 0; ; i++) {
        await card.locator('.tacts button', { hasText: 'Reply' }).click({ force: true, timeout: 3000 }).catch(() => {});
        try { await card.locator('.reply textarea').fill('Will do.', { timeout: 3000 }); return; } catch (e) {
          if (i < 4) continue;
          // say what the margin held, so a failure here can be explained
          e.message += ' | threads: ' + await page.evaluate(() => JSON.stringify(window.__rico.state.threads.map((t) => ({ id: t.id, local: !!t.local, n: t.msgs.length, card: !!document.querySelector(`#margin .thread[data-id="${t.id}"]`), reply: !!document.querySelector(`#margin .thread[data-id="${t.id}"] .tacts button`) }))));
          throw e;
        }
      }
    });
    await card.locator('.reply button', { hasText: 'Reply' }).click({ force: true });
    await page.waitForFunction(() => window.__rico.state.threads.find((t) => t.id === 701)?.msgs.some((m) => m.body === 'Will do.'), null, { timeout: 5000 });
    const op = fake.ops.filter((o) => o.op === 'commit-comment').at(-1);
    assert.deepEqual({ path: op.path, position: op.position, body: op.body }, { path: 'docs/plan.md', position: 7, body: 'Will do.' });
  });
  await step('a general comment whose quote is a code block sits beside the lines its header names', async () => {
    fake.state.commitComments.push({ id: 7900, path: null, position: null, line: null, commit_id: SHA, user: { login: 'carol', avatar_url: null }, author_association: 'MEMBER', created_at: '2026-11-20T10:00:00Z', html_url: 'https://github.com/acme/docs/commit/x#commitcomment-7900', body: '**`docs/plan.md` L16**\n\n```\nnot findable as prose\n```\n\nConvert to D2?' });
    fake.state.version++;
    await page.evaluate(() => window.__rico.refreshComments(true));
    await page.waitForFunction(() => window.__rico.state.placed.get('i7900') === 'docs/plan.md', null, { timeout: 5000 });
    assert.equal(await page.locator('#general .thread[data-id="i7900"]').count(), 0);
    assert.equal(await page.locator('.rico-margin .thread[data-id="i7900"]').count(), 1);
    fake.state.commitComments.pop(); fake.state.version++;
  });

  await step('a PR shows none of it', async () => {
    await page.click('#commit-note .cn-prs a');
    await page.waitForFunction(() => window.__rico?.state.pr?.number === 7 && !window.__rico.state.pr.kind, null, { timeout: 8000 });
    assert.equal(await page.isHidden('#commit-note'), true);
    assert.equal(await page.isVisible('#review-btn'), true);
    assert.equal(await page.textContent('#c-add'), 'Comment');
  });
  await page.goBack();
  await page.waitForFunction(() => window.__rico?.state.pr?.kind === 'commit', null, { timeout: 8000 });
  await page.evaluate(() => scrollTo(0, 0));
  await step('a branch link opens the branch as a book, as GitHub\'s page does: its folders, no review; its latest commit, the diff, is a click away', async () => {
    await page.goto(`http://127.0.0.1:${PORT}/github.com/acme/docs/tree/feature/plan-v2`);
    await page.waitForFunction(() => window.__rico?.state.pr?.book && window.__rico.state.pr.branch === 'feature/plan-v2' && document.querySelector('.book-list'), null, { timeout: 8000 });
    assert.equal(new URL(page.url()).pathname, '/github.com/acme/docs/tree/feature/plan-v2', 'the address stays the branch: it follows it');
    assert.match(await page.textContent('#pr-state'), /feature\/plan-v2/);
    assert.deepEqual(await nameDrift(), [0], 'the latest commit\'s author on the line of its title');
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.book-list .bl-row')].map((r) => r.textContent)), ['docs']);
    assert.equal(await page.locator('.file-card').count(), 0, 'no readme at the root, and none of the commit\'s changes');
    for (const x of ['#files', '#review-btn', '#commit-note', '#viewed-count']) assert.equal(await page.isVisible(x), false, x);
    assert.equal(await page.textContent('#others-label'), 'Documents');
    await page.click('.book-commit');
    await page.waitForFunction(() => window.__rico?.state.pr?.kind === 'commit' && !window.__rico.state.pr.book && window.__rico.views.get('docs/plan.md')?.loaded, null, { timeout: 8000 });
    assert.equal(new URL(page.url()).pathname, `/acme/docs/commit/${SHA}`);
    assert.equal(new URL(page.url()).searchParams.get('branch'), 'feature/plan-v2'); // the commit still follows its branch
    assert.match(await page.textContent('#commit-note'), /latest commit on feature\/plan-v2, not the whole branch/);
  });

  await step('the commit link reloads still following the branch; "Check for newer" finds a newer tip, and goes to its diff', async () => {
    await page.reload();
    await page.waitForFunction(() => window.__rico?.state.pr?.branch === 'feature/plan-v2' && document.querySelector('#margin .thread'), null, { timeout: 8000 });
    await page.click('#branch-latest');
    await page.waitForFunction(() => document.getElementById('branch-latest').textContent === 'Up to date', null, { timeout: 5000 });
    assert.equal(await page.isHidden('#stale'), true);
    fake.state.branchTip = 'f'.repeat(40); fake.state.version++;
    await page.click('#branch-latest');
    await page.waitForFunction(() => document.getElementById('branch-latest').textContent === 'Go to latest', null, { timeout: 5000 });
    assert.match(await page.textContent('#stale'), /feature\/plan-v2 has moved on to ffffff/);
    assert.equal(await page.textContent('#stale-reload'), 'Go to latest');
    fake.state.branchTip = null; fake.state.version++;
    await page.click('#stale-reload'); // the branch's latest commit (back at SHA in the fake): its diff, not the book
    await page.waitForFunction(() => window.__rico?.state.pr?.branch === 'feature/plan-v2' && !window.__rico.state.pr.book && !window.__rico.state.stale && /\/commit\//.test(location.pathname), null, { timeout: 8000 });
  });
  await step('an outdated thread names the commit it was written on; the badge opens that commit at the file, with its lines marked', async () => {
    // two threads GitHub calls outdated, both made when the pull request was at SHA: one on a file that commit changed, by me
    // (so the card has Edit and Delete, which show on hover over the end of the header), and one on a file it did not touch
    const mine = fake.addComment({ user: { login: 'me' }, path: 'docs/plan.md', line: null, original_line: 9, original_commit_id: SHA, body: 'Outdated: what was this list about?' });
    const other = fake.addComment({ user: { login: 'olga' }, path: 'docs/complex.md', line: null, original_line: 12, start_line: null, original_start_line: 10, original_commit_id: SHA, body: 'Outdated: on a file the commit left alone' });
    const p2 = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    p2.on('pageerror', (e) => errors.push(e.message));
    try {
      await p2.addInitScript(() => { try { localStorage.setItem('rico:margin', 'aligned'); } catch { /* ignore */ } });
      if (process.env.THROTTLE) { const cdp = await p2.context().newCDPSession(p2); await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.THROTTLE) }); } // a slow machine, to order
      await p2.goto(`http://127.0.0.1:${PORT}/github.com/acme/docs/pull/7/changes?file=docs/plan.md`);
      const card = p2.locator('.file-card[data-path="docs/plan.md"] .rico-margin .thread', { hasText: 'what was this list about' });
      await card.waitFor({ timeout: 10000 });
      const badge = card.locator('a.badge.commit');
      assert.equal(await badge.innerText(), `commit ${SHA.slice(0, 7)}`);
      assert.equal(await badge.getAttribute('href'), `/acme/docs/commit/${SHA}?file=docs%2Fplan.md&lines=9`);
      // "Outdated" in GitHub's own colour for it (its warning label), not the grey of the other badges
      const colours = await card.evaluate((c) => { const o = c.querySelector('.badge.is-outdated'); const plain = [...c.querySelectorAll('.badge')].find((b) => !b.classList.contains('is-outdated') && !b.classList.contains('commit')); const want = getComputedStyle(document.documentElement).getPropertyValue('--attention').trim(); const probe = document.createElement('i'); probe.style.color = want; document.body.append(probe); const rgb = getComputedStyle(probe).color; probe.remove(); return { text: o.textContent, colour: getComputedStyle(o).color, border: getComputedStyle(o).borderTopColor, want: rgb, plain: plain && getComputedStyle(plain).color }; });
      assert.match(colours.text, /^Outdated/);
      assert.deepEqual([colours.colour, colours.border], [colours.want, colours.want]);
      assert.notEqual(colours.plain, colours.want);
      // with the pointer on the card its actions are showing: none of them lies over the badge, and the badge takes the click
      // The page scrolls to the file once everything has loaded, which on a slow machine is after this point: a pointer put on
      // the card before that is left behind. So wait until the card has stayed where it is, then hover, then wait for the fade.
      // (the thread is found again each time, as it may be redrawn; no eval: the page's CSP refuses it)
      const find = ['.file-card[data-path="docs/plan.md"] .rico-margin .thread', 'what was this list about'];
      await p2.evaluate(async ([sel, text]) => {
        const thread = () => [...document.querySelectorAll(sel)].find((t) => t.textContent.includes(text));
        const top = () => { const r = thread()?.getBoundingClientRect(); return r ? `${Math.round(r.top)}/${Math.round(scrollY)}/${document.documentElement.scrollHeight}` : ''; };
        let last = top(), since = performance.now();
        for (const t0 = since; performance.now() - since < 700 && performance.now() - t0 < 15000;) { await new Promise((r) => setTimeout(r, 50)); const t = top(); if (t !== last) { last = t; since = performance.now(); } }
      }, find);
      await card.scrollIntoViewIfNeeded();
      await card.hover();
      await p2.evaluate(async ([sel, text]) => { const thread = () => [...document.querySelectorAll(sel)].find((t) => t.textContent.includes(text)); for (let i = 0; i < 100 && getComputedStyle(thread().querySelector('.macts')).opacity !== '1'; i++) await new Promise((r) => setTimeout(r, 50)); }, find);
      const g = await card.evaluate((c) => { const r = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; }; const acts = c.querySelector('.macts'); return { badge: r(c.querySelector('a.badge.commit')), acts: r(acts), shown: getComputedStyle(acts).opacity, n: acts.children.length }; });
      assert.ok(g.shown === '1' && g.n >= 2, 'Edit and Delete are showing: ' + JSON.stringify(g));
      assert.ok(g.acts.l >= g.badge.r || g.acts.r <= g.badge.l || g.acts.t >= g.badge.b || g.acts.b <= g.badge.t, 'the actions are beside or below the badge, not on it: ' + JSON.stringify(g));
      await card.screenshot({ path: path.join(root, 'e2e', 'outdated-commit-badge.png') });
      await p2.mouse.click((g.badge.l + g.badge.r) / 2, (g.badge.t + g.badge.b) / 2);
      await p2.waitForFunction(() => window.__rico?.state.pr?.kind === 'commit' && document.querySelector('.rico-doc [data-l].linked'), null, { timeout: 10000 });
      // (it is brought to the middle of the window as soon as its file is drawn, without waiting for the other files)
      await p2.waitForFunction(() => { const r = document.querySelector('.rico-doc [data-l].linked').getBoundingClientRect(); return r.top > 60 && r.bottom < innerHeight; }, null, { timeout: 500 });
      const at = await p2.evaluate(() => { const e = [...document.querySelectorAll('.rico-doc [data-l].linked')]; const r = e[0].getBoundingClientRect(); return { path: e[0].closest('.file-card').dataset.path, lines: e.map((x) => x.dataset.l), top: r.top, bottom: r.bottom, vh: innerHeight, tinted: getComputedStyle(e[0]).backgroundColor !== 'rgba(0, 0, 0, 0)', url: location.pathname + location.search }; });
      assert.equal(at.path, 'docs/plan.md');
      assert.ok(at.lines.length >= 1 && at.lines.every((l) => { const [a, z] = l.split('-').map(Number); return a + 1 <= 9 && z + 1 >= 9; }), 'the block that holds line 9: ' + JSON.stringify(at.lines));
      assert.ok(at.top > 60 && at.bottom < at.vh, `on screen: ${at.top}..${at.bottom}`);
      assert.equal(at.tinted, true);
      assert.equal(at.url, `/acme/docs/commit/${SHA}?file=docs%2Fplan.md&lines=9`, 'the address still names the lines, so it can be reloaded or shared');
      await p2.screenshot({ path: path.join(root, 'e2e', 'outdated-at-commit.png') });
      // back in the pull request, the other thread: its commit did not change that file, which is shown anyway, as it was then
      await p2.goBack();
      const far = p2.locator('.rico-margin .thread a.badge.commit[href*="complex.md"]');
      await far.waitFor({ timeout: 10000 });
      assert.equal(await far.getAttribute('href'), `/acme/docs/commit/${SHA}?file=docs%2Fcomplex.md&lines=10-12`);
      await p2.goto(`http://127.0.0.1:${PORT}` + await far.getAttribute('href'));
      await p2.waitForFunction(() => document.querySelector('.file-card[data-path="docs/complex.md"] .rico-doc [data-l].linked'), null, { timeout: 10000 });
      const un = await p2.evaluate(() => { const c = document.querySelector('.file-card[data-path="docs/complex.md"]'); return { collapsed: c.classList.contains('collapsed'), stat: c.querySelector('.diffstat').innerText.trim(), linked: [...c.querySelectorAll('[data-l].linked')].map((e) => e.textContent.trim().replace(/\s+/g, ' ').slice(0, 30)), inTree: !!document.querySelector('#files button[data-path="docs/complex.md"]'), others: [...document.querySelectorAll('.file-card')].map((x) => x.dataset.path) }; });
      assert.equal(un.collapsed, false);
      assert.equal(un.stat, 'Unchanged');
      assert.ok(un.linked.length >= 1 && un.linked.some((t) => t.startsWith('Top level item') || t.startsWith('Nested item one')), JSON.stringify(un.linked));
      assert.ok(un.others.includes('docs/plan.md'), 'the commit\'s own files are still there');
      // the lines stay on screen once the files above them have loaded and pushed the page down
      const settled = () => p2.evaluate(async () => {
        const top = () => Math.round(document.querySelector('.rico-doc [data-l].linked')?.getBoundingClientRect().top ?? -1);
        let last = top(), since = performance.now();
        while (performance.now() - since < 600) { await new Promise((r) => setTimeout(r, 50)); const t = top(); if (t !== last) { last = t; since = performance.now(); } }
        const r = document.querySelector('.rico-doc [data-l].linked').getBoundingClientRect();
        return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight, text: document.querySelector('.rico-doc [data-l].linked').textContent.trim().replace(/\s+/g, ' ').slice(0, 40) };
      });
      const seen = await settled();
      assert.ok(seen.top > 60 && seen.bottom < seen.vh, `the linked lines are on screen: ${JSON.stringify(seen)}`);
      await p2.screenshot({ path: path.join(root, 'e2e', 'outdated-at-commit-unchanged.png') });
      // lines that are only a list item's own text (it holds a list, so it is no leaf block): the item is marked, and on screen;
      // the file above arrives late here, after the lines were first shown, as it does on a first visit
      await p2.route(/\/api\/file\?.*plan\.md/, async (r) => { await new Promise((ok) => setTimeout(ok, 500)); await r.continue(); });
      await p2.goto(`http://127.0.0.1:${PORT}/github.com/acme/docs/commit/${SHA}?file=docs%2Fcomplex.md&lines=10-11`);
      await p2.waitForFunction(() => document.querySelector('.file-card[data-path="docs/complex.md"] .rico-doc [data-l].linked'), null, { timeout: 10000 });
      const own = await settled();
      assert.ok(own.text.startsWith('Top level item'), JSON.stringify(own));
      assert.equal(await p2.locator('.rico-doc [data-l].linked').count(), 1);
      assert.ok(own.top > 60 && own.top < own.vh - 60, `the item is on screen: ${JSON.stringify(own)}`);
      await p2.screenshot({ path: path.join(root, 'e2e', 'outdated-at-commit-item.png') });
      await p2.unroute(/\/api\/file\?.*plan\.md/);
      // a link to lines works on a pull request too, and without one nothing is marked
      await p2.goto(`http://127.0.0.1:${PORT}/github.com/acme/docs/pull/7/changes?file=docs/plan.md&lines=1`);
      await p2.waitForFunction(() => document.querySelector('.file-card[data-path="docs/plan.md"] .rico-doc [data-l].linked'), null, { timeout: 10000 });
      assert.equal(await p2.evaluate(() => document.querySelector('.rico-doc [data-l].linked').tagName), 'H1');
      await p2.goto(`http://127.0.0.1:${PORT}/github.com/acme/docs/pull/7/changes?file=docs/plan.md`);
      await p2.waitForSelector('.file-card[data-path="docs/plan.md"] .rico-doc h1');
      assert.equal(await p2.locator('.rico-doc [data-l].linked').count(), 0);
    } finally {
      fake.state.comments = fake.state.comments.filter((c) => c.id !== mine && c.id !== other);
      await p2.close();
    }
  });

  await step('a commit lists the documents it leaves alone; one opens as it is at the commit', async () => {
    await page.goto(`http://127.0.0.1:${PORT}/github.com/acme/docs/commit/${SHA}`);
    await page.waitForFunction(() => window.__rico?.state.pr?.kind === 'commit' && window.__rico.views.get('docs/plan.md')?.loaded, null, { timeout: 8000 });
    await page.click('#others > summary');
    await page.locator('#others-list .tree-dir').waitFor();
    assert.equal(await page.getAttribute('#others > summary', 'title'), `The repository's documents this commit does not change, as they are at ${SHA.slice(0, 7)}`);
    await page.click('#others-list .tree-dir'); // docs
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#others-list .tree-file')].map((r) => r.dataset.path)), ['docs/README.md', 'docs/folded.md', 'docs/github.md', 'docs/shell.html', 'docs/tiny.html']); // not its own files, not code
    await page.click('#others-list .tree-file[data-path="docs/github.md"]');
    await page.waitForFunction(() => window.__rico.state.file?.filename === 'docs/github.md' && window.__rico.views.get('docs/github.md').loaded, null, { timeout: 8000 });
    assert.equal(await page.locator('.file-card[data-path="docs/github.md"] .diffstat').innerText(), 'Unchanged');
    assert.equal(new URL(page.url()).pathname, `/github.com/acme/docs/commit/${SHA}`);
    assert.equal(new URL(page.url()).searchParams.get('file'), 'docs/github.md');
    assert.match(await page.textContent('#viewed-count'), /\/ 2 documents viewed/, 'the commit\'s own two documents only');
  });

  const base = `http://127.0.0.1:${PORT}`;
  const opened = (file) => page.waitForFunction((f) => window.__rico?.state.pr?.kind === 'commit' && window.__rico.state.file?.filename === f && window.__rico.views.get(f)?.loaded, file, { timeout: 10000 });
  const at = () => { const u = new URL(page.url()); return { path: u.pathname, branch: u.searchParams.get('branch'), file: u.searchParams.get('file'), lines: u.searchParams.get('lines'), hash: u.hash }; };

  await step('a file link (GitHub\'s, with Rico\'s host in front) is that file\'s page of the book, at its lines; the branch may hold a slash', async () => {
    await page.goto(`${base}/github.com/acme/docs/blob/feature/plan-v2/docs/github.md#L3-L4`);
    await opened('docs/github.md');
    assert.equal(await page.evaluate(() => window.__rico.state.pr.book && window.__rico.state.pr.branch), 'feature/plan-v2');
    assert.deepEqual(at(), { path: '/github.com/acme/docs/blob/feature/plan-v2/docs/github.md', branch: null, file: null, lines: '3-4', hash: '' });
    await page.waitForFunction(() => document.querySelector('.file-card[data-path="docs/github.md"] [data-l].linked'), null, { timeout: 5000 });
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.file-card')].map((c) => c.dataset.path)), ['docs/github.md']);
    assert.equal(await page.inputValue('#pr'), 'acme/docs@feature/plan-v2');
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.book-path > *')].map((e) => e.textContent)), ['docs', '/', 'docs', '/', 'github.md']);
  });

  await step('a folder link is its page: what is in it, its readme below; "Read all" reads it whole; its rows, links and Back go between pages', async () => {
    const cards = () => page.evaluate(() => [...document.querySelectorAll('.file-card')].map((c) => c.dataset.path));
    const onPage = (path, n) => page.waitForFunction(([p, n]) => location.pathname + location.search === p && document.querySelectorAll('.file-card').length === n && window.__rico.state.file && window.__rico.views.get(window.__rico.state.file.filename)?.loaded, [path, n], { timeout: 10000 });
    await page.goto(`${base}/github.com/acme/docs/tree/plan/docs`);
    await onPage('/github.com/acme/docs/tree/plan/docs', 1);
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.book-list .bl-row')].map((r) => r.textContent)), ['folded.md', 'github.md', 'plan.md', 'README.md', 'shell.html', 'tiny.html']);
    assert.deepEqual(await cards(), ['docs/README.md']);
    assert.match(await page.textContent('.bl-head'), /6 documents in docs\//);
    await page.screenshot({ path: '/tmp/claude-0/s/904637084597/scratchpad/book-folder.png' });
    await page.click('.bl-read');
    await page.waitForFunction(() => location.search === '?read=all' && document.querySelectorAll('.file-card').length === 6, null, { timeout: 10000 });
    // read whole, each card loads as it comes near: an app's empty page is left out (and counted), a short page is kept
    for (let i = 0; i < 20 && !(await page.isVisible('.bl-left')); i++) { await page.mouse.wheel(0, 3000); await page.waitForTimeout(150); }
    await page.waitForFunction(() => [...window.__rico.views.values()].every((v) => v.loaded) && document.querySelector('.bl-left'), null, { timeout: 10000 });
    assert.deepEqual(await cards(), ['docs/README.md', 'docs/folded.md', 'docs/github.md', 'docs/plan.md', 'docs/tiny.html']);
    assert.equal(await page.textContent('.bl-left'), '1 template left out');
    assert.match(await page.textContent('.file-card[data-path="docs/tiny.html"]'), /not drawn: it has almost no text/);
    await page.evaluate(() => scrollTo(0, 0));
    assert.equal(await page.getAttribute('.bl-read', 'aria-pressed'), 'true');
    await page.goBack();
    await onPage('/github.com/acme/docs/tree/plan/docs', 1);
    await page.click('.bl-row:has-text("github.md")');
    await onPage('/acme/docs/blob/plan/docs/github.md', 1); // the page opened keeps its address; the ones Rico writes leave github.com out
    assert.equal(await page.isVisible('.book-list'), false, 'a file\'s page has no folder list');
    await page.goBack();
    await onPage('/github.com/acme/docs/tree/plan/docs', 1);
    await page.click('.file-card[data-path="docs/README.md"] a:has-text("the plan")'); // a link in a document: that document's page
    await onPage('/acme/docs/blob/plan/docs/plan.md', 1);
    await page.click(".book-path a >> nth=1"); // (the folder; the first is the repository, also called docs) // the path: back up to the folder
    await onPage('/acme/docs/tree/plan/docs', 1);
    await page.click('#others-list .tree-file[data-path="docs/folded.md"]'); // the list beside it: a file's page too
    await onPage('/acme/docs/blob/plan/docs/folded.md', 1);
    assert.equal(await page.getAttribute('#others-list .tree-file[data-path="docs/folded.md"]', 'aria-current'), 'true');
    // opened by itself, a page that is not drawn is shown, saying why
    await page.click('#others-list .tree-file[data-path="docs/shell.html"]');
    await onPage('/acme/docs/blob/plan/docs/shell.html', 1);
    assert.match(await page.textContent('.file-card[data-path="docs/shell.html"]'), /not drawn: it is the page of an app/);
  });

  await step('a repository link is its default branch\'s book; a plain branch link asks nothing more; a link to no branch says so', async () => {
    await page.goto(`${base}/github.com/acme/docs`);
    await page.waitForFunction(() => window.__rico?.state.pr?.book && window.__rico.state.pr.branch === 'plan' && document.querySelector('.book-list'), null, { timeout: 10000 });
    assert.equal(at().path, '/github.com/acme/docs', 'the repository\'s address stays as it was opened');
    const n = fake.ops.filter((o) => o.op === 'matching-refs').length;
    await page.goto(`${base}/github.com/acme/docs/tree/feature/plan-v2`);
    await page.waitForFunction(() => window.__rico?.state.pr?.book && window.__rico.state.pr.branch === 'feature/plan-v2', null, { timeout: 10000 });
    assert.equal(fake.ops.filter((o) => o.op === 'matching-refs').length, n);
    await page.goto(`${base}/github.com/acme/docs/tree/nope/docs`);
    await page.waitForFunction(() => /has no branch that this link starts with/.test(document.querySelector('#status').textContent), null, { timeout: 10000 });
  });

  await step('the box at the top takes a branch (o/r@branch, a name in the open repository, owner:branch), a file link, #number', async () => {
    const go = async (text) => { await page.fill('#pr', text); await page.press('#pr', 'Enter'); };
    await page.goto(`${base}/github.com/acme/docs/commit/${SHA}`);
    await opened('docs/plan.md');
    for (const [text, branch] of [['plan', 'plan'], ['acme:feature/plan-v2', 'feature/plan-v2'], ['plan', 'plan'], ['feature/plan-v2', 'feature/plan-v2'], ['acme/docs:plan', 'plan'], ['acme/docs@feature/plan-v2', 'feature/plan-v2']]) {
      await page.evaluate(() => { window.__rico.state.pr.branch = 'x'; });
      await go(text);
      await page.waitForFunction((b) => window.__rico?.state.pr?.book && window.__rico.state.pr.branch === b && document.querySelector('.book-list'), branch, { timeout: 10000 });
      assert.equal(at().path, `/acme/docs/tree/${branch}`, text);
    }
    await go('https://github.com/acme/docs/blob/plan/docs/folded.md');
    await opened('docs/folded.md');
    assert.equal(at().path, '/acme/docs/blob/plan/docs/folded.md');
    await go('#7');
    await page.waitForFunction(() => window.__rico?.state.pr?.number === 7, null, { timeout: 10000 });
    assert.equal(new URL(page.url()).pathname, '/acme/docs/pull/7/changes');
    await go('nonsense here');
    await page.waitForFunction(() => /does not look like a GitHub PR, commit, branch, repository or file/.test(document.querySelector('#status').textContent));
  });

  await step('no page errors', async () => {
    const notFound = errors.filter((e) => /status of 404/.test(e));
    assert.equal(notFound.length, expected404);
    assert.deepEqual(errors.filter((e) => !/status of 404/.test(e)), []);
  });
} finally {
  await browser.close(); srv.kill(); await fake.close();
}
process.exit(failed ? 1 : 0);
