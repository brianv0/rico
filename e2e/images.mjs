// End-to-end for images that changed (PR 15). The page shows each picture as it is now, marked (a badge, not colour alone) when
// this PR changed it: its address, or its file at the same address, or moved the file. A click (or Enter) opens a box with the
// picture as it was and is (2-up, swipe, onion skin, the pixels that differ), its address, and where it links. An image that is a
// link whose target changed is marked as such. The box closes like every box. Real browser, fake GitHub.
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
const PORT = 8000 + Math.floor(Math.random() * 300); // 8000–8299: Chrome refuses 6566, 6665–6669, 6697
const srv = spawn('node', ['server.js'], { cwd: root, env: { ...process.env, PORT, GITHUB_TOKEN: 't', GITHUB_API_URL: `http://127.0.0.1:${fake.port}` } });
await new Promise((r) => srv.stdout.on('data', (d) => String(d).includes('running') && r()));
const browser = await chromium.launch();
const errors = [];
let ctx;
let page;
let failed = false;
let nfail = 0;
const step = async (name, fn) => { try { await fn(); console.log('ok   ' + name); } catch (e) { failed = true; console.log('FAIL ' + name + '\n     ' + e.message.split('\n').slice(0, 8).join(' | ')); await page?.screenshot({ path: path.join(root, 'e2e', `fail-images-${++nfail}.png`) }).catch(() => {}); await page?.keyboard.press('Escape').catch(() => {}); } }; // (a box left open would cover the next step's pictures)
const R = (fn, arg) => page.evaluate(fn, arg);
const URL15 = `http://127.0.0.1:${PORT}/github.com/acme/docs/pull/15/changes?file=docs/images.md`;

async function open({ viewport = { width: 1400, height: 900 }, mode = 'two', scheme = 'light', touch = false } = {}) {
  await page?.close();
  await ctx?.close();
  ctx = await browser.newContext({ viewport, colorScheme: scheme, hasTouch: touch, isMobile: touch });
  page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((m) => { try { localStorage.setItem('rico:merge', 'on'); localStorage.setItem('rico:imgmode', m); } catch { /* ignore */ } }, mode);
  await page.goto(URL15);
  await page.waitForFunction(() => document.querySelectorAll('#doc .imgchg').length >= 4 && [...document.querySelectorAll('#doc img')].every((i) => i.complete), null, { timeout: 10000 });
}
// Every picture of the page, as the reader sees it: alt -> how it is marked
const marks = () => R(() => Object.fromEntries([...document.querySelectorAll('#doc img')].filter((i) => !i.closest('.away, .rm')).map((i) => {
  const w = i.closest('.imgchg');
  const a = i.closest('a');
  return [i.alt, [w ? w.dataset.ikind : '', a?.classList.contains('lchg') ? 'link changed' : a ? 'link' : '', w || a?.classList.contains('lchg') ? getComputedStyle(w || a, '::after').content : ''].join(' | ')];
})));
const holder = (alt) => `#doc :is(.imgchg, a):not(.away *, .gone *):has(> img[alt="${alt}"])`; // (not the old block kept for the words)
const box = () => R(() => {
  const b = document.querySelector('.lpop');
  if (!b) return null;
  return {
    text: b.innerText,
    mode: b.querySelector('.ip-mode[aria-pressed="true"]')?.textContent || '',
    heads: [...b.querySelectorAll('.lp-h')].map((h) => h.textContent),
    diffDisabled: !!b.querySelector('.ip-mode[data-mode="diff"]')?.disabled,
    note: b.querySelector('.ip-note')?.textContent || '',
    focus: b.contains(document.activeElement) ? document.activeElement.textContent : document.activeElement?.closest?.('.imgchg') ? 'image ' + document.activeElement.querySelector('img').alt : document.activeElement?.tagName,
  };
});
const click = async (alt) => { await page.locator(holder(alt)).scrollIntoViewIfNeeded(); await page.click(holder(alt)); await page.waitForTimeout(150); };
const shot = async (name, sel = '.lpop') => {
  const r = await R((sel) => { const a = document.querySelector(sel).getBoundingClientRect(); const d = document.querySelector('#doc').getBoundingClientRect(); return { x: Math.max(0, Math.min(a.left, d.left) - 8), y: Math.max(0, Math.min(a.top, d.top) - 8), r: Math.max(a.right, d.right) + 8, b: a.bottom + 8 }; }, sel);
  const vp = page.viewportSize();
  await page.screenshot({ path: path.join(root, 'e2e', name), clip: { x: r.x, y: Math.max(0, r.y), width: Math.min(vp.width, r.r) - r.x, height: Math.min(vp.height, r.b) - Math.max(0, r.y) } });
};

try {
  await step('each changed picture is marked once, saying how; the old blocks are not drawn twice', async () => {
    await open();
    assert.deepEqual(await marks(), {
      'Revenue chart': 'file |  | "Changed"', // same address, the file changed
      Flow: 'src |  | "Changed"', // a new address
      'Build status': 'src | link changed | "Changed"', // a new address, and a new link
      Logo: ' | link changed | "Link changed"', // the same picture, linking somewhere new
      Architecture: 'renamed |  | "Moved"', // the file moved: same picture, new address
      Mascot: ' |  | ', // unchanged
      'Revenue, live': 'file | link | "Changed"', // the chart file again, in a link that did not change
    });
    // a block that is only an image merges with its old self: one picture on the page, not a red one above a green one
    assert.deepEqual(await R(() => [...document.querySelectorAll('#doc img')].filter((i) => i.getClientRects().length && getComputedStyle(i).visibility !== 'hidden').map((i) => i.alt)),
      ['Revenue chart', 'Flow', 'Build status', 'Logo', 'Architecture', 'Old menu', 'Mascot', 'Revenue, live']);
    // a paragraph that lost a picture is not merged (the picture would vanish): its old self is drawn, removed, above it
    assert.deepEqual(await R(() => { const i = document.querySelector('#doc img[alt="Old menu"]'); const rm = i.closest('.rm'); return [!!rm, rm?.classList.contains('away'), rm?.nextElementSibling?.textContent.trim()]; }),
      [true, false, 'Before the redesign, the menu looked like this in Q4.']);
    // the page shows the file as it is now
    assert.match(await page.getAttribute(`${holder('Flow')} > img`, 'src'), /flow-v2\.png/);
  });

  await step('a picture changed at the same address: 2-up of the old file and the new', async () => {
    await click('Revenue chart');
    const b = await box();
    assert.deepEqual(b.heads, ['Image changed in this PR, at the same address']);
    assert.equal(b.mode, '2-up');
    assert.match(b.text, /Was[\s\S]*Now[\s\S]*File\s+docs\/img\/chart\.png/);
    const srcs = await R(() => [...document.querySelectorAll('.lpop .ip-fig img')].map((i) => decodeURIComponent(i.getAttribute('src'))));
    assert.match(srcs[0], /ref=b15b15b15b15b1&path=docs\/img\/chart\.png/);
    assert.match(srcs[1], /ref=a15a15a15a15a1&path=docs\/img\/chart\.png|path=docs\/img\/chart\.png/);
    await R(() => Promise.all([...document.querySelectorAll('.lpop img')].map((i) => i.decode())));
    await shot('images-2up.png');
  });

  await step('Swipe, Onion skin and Difference; the mode is remembered', async () => {
    await page.click('.lpop .ip-mode[data-mode="swipe"]');
    await page.waitForSelector('.lpop .ip-stack .ip-bar');
    await page.locator('.lpop input[type=range]').fill('30');
    assert.equal(await R(() => document.querySelector('.lpop .ip-top').style.clipPath), 'inset(0px 70% 0px 0px)');
    await shot('images-swipe.png');
    await page.click('.lpop .ip-mode[data-mode="onion"]');
    await page.locator('.lpop input[type=range]').fill('25');
    assert.equal(await R(() => document.querySelector('.lpop .ip-top').style.opacity), '0.25');
    await page.click('.lpop .ip-mode[data-mode="diff"]');
    await page.waitForFunction(() => /differ/.test(document.querySelector('.lpop .ip-note')?.textContent || ''));
    const b = await box();
    assert.equal(b.mode, 'Difference');
    assert.match(b.note, /^\d+(\.\d+)?% of the pixels differ/);
    // the bar that grew is what differs: magenta pixels only in the middle third
    const where = await R(() => {
      const c = document.querySelector('.lpop canvas');
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      const xs = [];
      for (let p = 0; p < d.length; p += 4) if (d[p] > 200 && d[p + 1] < 80 && d[p + 2] > 150) xs.push((p / 4) % c.width);
      return [Math.min(...xs), Math.max(...xs)];
    });
    assert.ok(where[0] >= 40 && where[1] < 80, `changed pixels at x ${where}`);
    await shot('images-diff.png');
    assert.equal(await R(() => localStorage.getItem('rico:imgmode')), 'diff');
  });

  await step('the box closes: Escape, a click outside, the same picture again, another picture, the file redrawn', async () => {
    await page.keyboard.press('Escape');
    assert.equal(await box(), null, 'Escape');
    await click('Revenue chart');
    await page.mouse.click(5, 450);
    assert.equal(await box(), null, 'click outside');
    await click('Revenue chart');
    assert.ok(await box());
    await click('Revenue chart');
    assert.equal(await box(), null, 'the same picture again');
    await click('Revenue chart');
    await click('Revenue, live'); // (far enough below that the first box does not cover it)
    assert.equal(await R(() => document.querySelectorAll('.lpop').length), 1, 'another picture: one box');
    assert.match((await box()).heads[0], /^Image changed in this PR, at the same address$/);
    assert.match((await box()).text, /dash\.example\.com/);
    await page.click('#cards .file-card button:text-is("Clean")');
    await page.waitForFunction(() => !document.querySelector('.lpop'));
    await page.click('#cards .file-card button:text-is("Rendered")');
    await page.waitForSelector('#doc .imgchg');
  });

  await step('a new address: the old picture and both addresses, the changed part of the address marked', async () => {
    await click('Flow');
    const b = await box();
    assert.equal(b.mode, 'Difference'); // (remembered)
    await page.waitForFunction(() => /differ/.test(document.querySelector('.lpop .ip-note')?.textContent || ''));
    assert.match(b.text, /Address[\s\S]*Was\s+img\/flow-v1\.png[\s\S]*Now\s+img\/flow-v2\.png/);
    const d = await R(() => document.querySelector('.lpop .lp-d').innerHTML);
    assert.match(d, /<del>1<\/del><ins>2<\/ins>|<del>[^<]*1[^<]*<\/del><ins>[^<]*2[^<]*<\/ins>/, 'the changed part of the address is marked: ' + d);
    await page.click('.lpop .ip-mode[data-mode="two"]');
    await page.keyboard.press('Escape');
  });

  await step('a picture that is a link, both changed: the picture, then where the link goes', async () => {
    await click('Build status');
    const b = await box();
    assert.deepEqual(b.heads, ['Image changed in this PR', 'Address', 'The image links somewhere new in this PR']);
    assert.match(b.text, /Was\s+ci\.example\.com\/acme\/docs\/builds\/41[\s\S]*Now\s+ci\.example\.com\/acme\/docs\/builds\/42/);
    assert.equal(page.url().includes('ci.example.com'), false, 'the click did not follow the link');
    await shot('images-badge.png');
    await page.keyboard.press('Escape');
  });

  await step('a picture whose link changed (the picture did not): the link box', async () => {
    await click('Logo');
    const b = await box();
    assert.deepEqual(b.heads, ['Link changed in this PR']);
    assert.match(b.text, /old\.example\.com\/home[\s\S]*new\.example\.com\/home/);
    await page.keyboard.press('Escape');
  });

  await step('a moved file: the same picture, said so; no pixel differs', async () => {
    await click('Architecture');
    const b = await box();
    assert.equal(b.heads[0], 'Image moved in this PR');
    await page.click('.lpop .ip-mode[data-mode="diff"]');
    await page.waitForFunction(() => /pixel/.test(document.querySelector('.lpop .ip-note')?.textContent || ''));
    assert.match((await box()).note, /^No pixel differs/);
    await page.click('.lpop .ip-mode[data-mode="two"]');
    await page.keyboard.press('Escape');
  });

  await step('a changed picture in a link that did not change: the box says where it links; ⌘-click follows it', async () => {
    await click('Revenue, live');
    const b = await box();
    assert.deepEqual(b.heads, ['Image changed in this PR, at the same address', 'The image links to']);
    assert.match(b.text, /dash\.example\.com\/revenue/);
    await page.keyboard.press('Escape');
    // (a ⌘-click opens a background tab, which Playwright shows unloaded: check the click was left to the browser, and a tab opened)
    await R(() => addEventListener('click', (e) => { window.__followed = !e.defaultPrevented; }, { once: true }));
    const [popup] = await Promise.all([
      ctx.waitForEvent('page', { timeout: 5000 }),
      page.click(holder('Revenue, live'), { modifiers: [process.platform === 'darwin' ? 'Meta' : 'Control'] }),
    ]);
    assert.equal(await R(() => window.__followed), true);
    await popup.close();
    assert.equal(await box(), null);
  });

  await step('keyboard: Enter opens with focus inside, Escape closes and gives focus back to the picture', async () => {
    await page.focus(holder('Flow'));
    await page.keyboard.press('Enter');
    let b = await box();
    assert.ok(b, 'opened');
    assert.equal(b.focus, '2-up');
    await page.keyboard.press('Escape');
    b = await box();
    assert.equal(b, null);
    assert.equal(await R(() => document.activeElement.closest('.imgchg')?.querySelector('img').alt), 'Flow');
    await page.keyboard.press(' ');
    assert.ok(await box(), 'Space opens it too');
    await page.keyboard.press('Escape');
  });

  await step('Clean: no marks on pictures', async () => {
    await page.click('#cards .file-card button:text-is("Clean")');
    await page.waitForFunction(() => document.querySelector('.file-card.clean'));
    const m = await marks();
    for (const [alt, v] of Object.entries(m)) assert.ok(!/Changed|Moved|Link changed/.test(v.split(' | ')[2]) || v.split(' | ')[2] === '', `${alt}: ${v}`);
    assert.equal(await R(() => [...document.querySelectorAll('#doc .imgchg, #doc a.lchg')].filter((e) => getComputedStyle(e).outlineStyle !== 'none').length), 0);
    await page.click('#cards .file-card button:text-is("Rendered")');
  });

  await step('dark: the badges and the box read', async () => {
    await open({ scheme: 'dark' });
    await page.locator(holder('Revenue chart')).scrollIntoViewIfNeeded();
    await click('Revenue chart');
    await R(() => Promise.all([...document.querySelectorAll('.lpop img')].map((i) => i.decode())));
    await shot('images-dark.png');
    const [fg, bg] = await R(() => { const s = getComputedStyle(document.querySelector('#doc .imgchg'), '::after'); return [s.color, s.backgroundColor]; });
    assert.notEqual(fg, bg);
  });

  await step('phone: the box stays on the screen, the swipe works by touch', async () => {
    await open({ viewport: { width: 375, height: 760 }, touch: true, mode: 'swipe' });
    await page.locator(holder('Revenue chart')).scrollIntoViewIfNeeded();
    await page.tap(holder('Revenue chart'));
    await page.waitForSelector('.lpop .ip-stack');
    await R(() => Promise.all([...document.querySelectorAll('.lpop img')].map((i) => i.decode())));
    const r = await R(() => { const b = document.querySelector('.lpop').getBoundingClientRect(); return { l: b.left, r: b.right, w: innerWidth }; });
    assert.ok(r.l >= 0 && r.r <= r.w, JSON.stringify(r));
    await page.screenshot({ path: path.join(root, 'e2e', 'images-phone.png') });
  });

  await step('no page errors', async () => { assert.deepEqual(errors, []); });
} finally {
  await browser.close();
  srv.kill();
  await fake.close();
}
if (failed) process.exit(1);
