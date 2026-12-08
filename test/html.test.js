import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as parse5 from 'parse5';
import * as csstree from 'css-tree';
import { useHtmlLibs, renderHtml, htmlWords, htmlHidden, notADocument, pinScheme } from '../public/html.js';
import { hiddenConstructs } from '../public/hidden.js';
import { formatOf } from '../public/formats.js';

useHtmlLibs({ parse5, csstree });
const REPORT = fs.readFileSync(new URL('./fixtures/report.new.html', import.meta.url), 'utf8');
const page = (head, body) => `<!doctype html><html><head><style>${head}</style></head><body>${body}</body></html>`;
const cssOf = async (css, body = '<p>x</p>') => (await renderHtml(page(css, body))).css;

test('which .html files are documents: not under template or build folders', () => {
  assert.equal(formatOf('docs/report.html'), 'html');
  assert.equal(formatOf('report.htm'), 'html');
  for (const p of ['templates/base.html', 'app/views/x.html', 'node_modules/a/index.html', 'dist/index.html', 'site/_includes/head.html', 'src/partials/nav.html']) assert.equal(formatOf(p), null, p);
});

test('nothing active survives: scripts, frames, handlers, javascript: links, <base>, <meta>, external SVG references', async () => {
  const r = await renderHtml(page('', [
    '<script>alert(1)</script><p onclick="alert(1)" onmouseover="x()">text</p>',
    '<iframe src="https://evil.example/x"></iframe><object data="x.swf"></object><embed src="y">',
    '<a href="javascript:alert(1)">a</a><a href=" JavaScript:alert(1)">b</a><a href="data:text/html,<script>">c</a>',
    '<base href="https://evil.example/"><meta http-equiv="refresh" content="0;url=https://evil.example">',
    '<svg><script>alert(1)</script><use href="https://evil.example/s.svg#x"/><use href="#ok"/><a xlink:href="javascript:alert(1)"><text>t</text></a></svg>',
    '<form action="https://evil.example"><button formaction="https://evil.example">go</button></form>',
    '<div popover id="p">pop</div><img src="a.png" srcset="https://evil.example/a.png 2x">',
  ].join('\n')));
  assert.doesNotMatch(r.html, /<script|<iframe|<object|<embed|<base|<meta|\son\w+=|javascript:|data:text|evil\.example|popover|srcset|formaction/i);
  assert.match(r.html, /<use href="#ok">/);
  assert.deepEqual([...new Set(r.dropped.map((d) => d.kind))].sort(), ['embed', 'script', 'svg-resource']);
});

test('the author\'s classes and ids are renamed, and Rico\'s own data- attributes are dropped: a page cannot pose as Rico\'s parts', async () => {
  const r = await renderHtml(page('', '<div id="doc" class="rm wdel card" data-l="0-99" data-k="fence" data-tab="a">x</div>'));
  assert.match(r.html, /<div data-slug="doc" class="u-rm u-wdel u-card" data-tab="a" data-l="0-1">x<\/div>/);
});

test('blocks carry their lines; an element closed by the next tag ends where its text does; a <pre> is its text\'s lines', async () => {
  const r = await renderHtml('<!doctype html>\n<body>\n<p>one\ntwo\n\n<p>three</p>\n<ul><li>a\n<li>b</ul>\n<pre><code>x\ny\n</code></pre>\n<div><img src="a.png"></div>\n<p><img src="b.png"></p>\n</body>');
  assert.match(r.html, /<p data-l="2-4">one\ntwo/);
  assert.match(r.html, /<p data-l="5-6">three/);
  assert.match(r.html, /<li data-l="6-7">a/);
  assert.match(r.html, /<code data-l="8-10" data-k="fence">x\ny/);
  assert.match(r.html, /<div data-l="11-12"><img src="a.png"><\/div>/); // on the lines of its box, the box is the block
  assert.match(r.html, /<p data-l="12-13"><img src="b.png"><\/p>/); // inside a paragraph, the paragraph is
});

test('CSS: every selector starts at the page; html, body and :root are the page; one that reaches past it is dropped', async () => {
  const css = await cssOf([
    'p { color: red }', 'html body .card > h3 { margin: 0 }', 'body.dark p { color: white }', ':root { --x: 1 }', '#top { color: blue }',
    'body ~ div { display: none }', 'html + * { display: none }', ':root ~ * { x: y }', ':is(body) p { color: red }', ':not(html) div { x: y }',
    'body { & ~ div { display: none } & p { color: green } }', '::backdrop { background: red }',
  ].join('\n'));
  const S = /\.(hd-\w+)/.exec(css)[1];
  const rules = css.replace(new RegExp(S, 'g'), 'S');
  assert.match(rules, /\.S p\{color:red\}/);
  assert.match(rules, /\.S \.u-card>h3\{margin:0\}/);
  assert.match(rules, /\.S\.u-dark p\{color:white\}/);
  assert.match(rules, /\.S\{--x:\s*1\s*\}/);
  assert.match(rules, /\.S \[data-slug="top"\]\{color:blue\}/);
  assert.doesNotMatch(rules, /~|\+|:is\(|:not\(|backdrop|display:none/);
  assert.match(rules, /&\s*p\{color:green\}/); // nested rules that stay inside are kept
});

test('CSS: nothing loads from another site, and nothing acts on the whole page', async () => {
  const css = await cssOf([
    '@import url("https://cdn.example/t.css");', '@import "local.css";',
    '@font-face { font-family: X; src: url(https://fonts.example/x.woff2) }', '@property --bg { syntax: "<color>"; inherits: false; initial-value: red }',
    '@counter-style c { system: cyclic; symbols: x }', '@page { margin: 0 }', '@namespace svg url(http://www.w3.org/2000/svg);',
    '.a { background: url(https://tracker.example/p.gif) no-repeat; }', '.b { background-image: url("data:image/png;base64,AAAA") }',
    '.c { background: url(img/local.png) }', '.d { behavior: url(x.htc); -moz-binding: url(x.xml) }', '.e { cursor: url(//evil.example/c.cur), auto }',
    '.f { position: fixed; z-index: 99999 } .g { position: sticky }', '@keyframes spin { to { transform: rotate(1turn) } } .h { animation: spin 1s }',
    '@media (max-width: 600px) { .i { background: url(https://evil.example/m.png) } }',
  ].join('\n'));
  assert.doesNotMatch(css, /@import|@font-face|@property|@counter-style|@page|@namespace|https?:|\/\/evil|behavior|binding|tracker/);
  assert.match(css, /\.u-a\{background:none no-repeat\}/);
  assert.match(css, /data:image\/png;base64,AAAA/); // an inline picture is not a request
  assert.match(css, /\.u-c\{background:none\}/); // a file in the repo: only when the app gives its address (opts.url)
  assert.match(css, /\.u-f\{position:absolute;z-index:99999\}/);
  assert.match(css, /\.u-g\{position:relative\}/);
  assert.match(css, /@keyframes hd-\w+-spin/);
  assert.match(css, /animation:hd-\w+-spin 1s/);
});

test('CSS: a picture in the repo gets the address the app gives', async () => {
  const r = await renderHtml(page('.c { background: url(img/local.png) } .d { background: url(../x.png) }', '<p>x</p>'), { url: (u) => (u === 'img/local.png' ? '/api/raw?path=docs%2Fimg%2Flocal.png' : null) });
  assert.match(r.css, /url\("?\/api\/raw\?path=docs%2Fimg%2Flocal\.png"?\)/);
  assert.match(r.css, /\.u-d\{background:none\}/);
});

test('style="" becomes a rule for that one element (Rico\'s sanitizer drops style attributes), cleaned like the sheet', async () => {
  const r = await renderHtml(page('', '<p style="color: red; background: url(https://t.example/p.gif); position: fixed">x</p>'));
  assert.match(r.html, /<p data-hs="0" data-l=/);
  assert.match(r.css, /\[data-hs="0"\]\{color:red!important;background:none!important;position:absolute!important\}/);
});

test('scripts drawn on a canvas, and media, are placeholders that can be commented on', async () => {
  const r = await renderHtml(page('', '<canvas width="600" height="200"></canvas><video src="https://v.example/a.mp4"></video>'));
  assert.match(r.html, /<div class="hdoc-ph" data-l="[^"]+" data-k="placeholder">Drawn by a script: not shown<\/div>/);
  assert.match(r.html, /Video: not shown/);
  assert.doesNotMatch(r.html, /v\.example/);
});

test('the report fixture: what is dropped is listed with its host, and the page lists what it does not show', async () => {
  const r = await renderHtml(REPORT);
  const hosts = (k) => r.dropped.filter((d) => d.kind === k).map((d) => d.host);
  assert.deepEqual(hosts('script'), ['cdn.jsdelivr.net', '']);
  assert.deepEqual(hosts('stylesheet'), ['fonts.googleapis.com']);
  assert.deepEqual(hosts('css-import'), ['cdn.example.com']);
  assert.deepEqual(hosts('css-url'), ['tracker.example.com']);
  assert.deepEqual(hosts('embed'), ['www.youtube.com']);
  const hidden = hiddenConstructs(REPORT.split('\n'), { format: 'html' }).map((h) => `${h.line} ${h.kind} ${h.cls}`);
  assert.deepEqual(hidden, ['6 stylesheet layout', '8 css-import layout', '9 css-url layout', '19 css-url layout', '20 css-content unknown', '25 script unknown', '38 canvas layout', '50 embed unknown', '51 html-comment unknown', '53 script unknown']);
  assert.equal(htmlHidden(REPORT.split('\n')).length, 10);
});

test('words per source line: the text outside tags', () => {
  assert.equal(htmlWords('<p id="summary">The p95 latency of the checkout API fell from 420 ms to 344 ms,'), 14);
  assert.equal(htmlWords('mostly from the new connection pool. Error rates stayed flat.</p>'), 10);
  assert.equal(htmlWords('  <div class="card"><h3>p50</h3><p>120 ms</p></div>'), 3);
  assert.equal(htmlWords('<img src="a.png" alt="a chart of latency">'), 0);
  assert.equal(htmlWords('caf&eacute; &mdash; ok &amp; done'), 3);
  assert.equal(htmlWords('<!-- a comment --> visible'), 1);
});

test('an app\'s page, a template, or a page with no text is not drawn', () => {
  assert.match(notADocument('<!doctype html><html><body><div id="root"></div><script src="/main.js"></script></body></html>'), /app/);
  assert.match(notADocument('<html><body>{% block a %}{% endblock %} {{ title }} and a lot of words that make the text long enough to count as a page of text</body></html>'), /template/);
  assert.match(notADocument('<p>hi</p>'), /no text/);
  assert.equal(notADocument(REPORT), '');
});

test('a box written on one line is one block: what is inside it on the same lines is not stamped again, and blocks that touch are two words', async () => {
  const r = await renderHtml('<!DOCTYPE html><body>\n<div class="tiles">\n  <div class="tile"><div class="n">254</div><div class="l">commits</div></div>\n  <div class="tile">\n    <div class="n">12</div>\n  </div>\n</div>\n</body>');
  assert.match(r.html, /<div class="u-tile" data-l="2-3"><div class="u-n">254<\/div> <div class="u-l">commits<\/div><\/div>/);
  assert.match(r.html, /<div class="u-tile" data-l="3-6">\s*<div class="u-n" data-l="4-5">12<\/div>/); // on lines of its own, it is a block
});

test('a theme pinned in Rico pins the page\'s colour scheme: its prefers-color-scheme queries and color-scheme: light dark', async () => {
  assert.equal(pinScheme('@media (prefers-color-scheme: dark) { a {} }', 'light'), '@media (max-width: -1px) { a {} }');
  assert.equal(pinScheme('@media screen and (prefers-color-scheme:DARK) { a {} }', 'dark'), '@media screen and (min-width: 0px) { a {} }');
  assert.equal(pinScheme('@media (prefers-color-scheme: dark) {}', 'auto'), '@media (prefers-color-scheme: dark) {}'); // auto: the system decides, for Rico too
  const page = '<!DOCTYPE html><html><head><style>:root { color-scheme: light dark; } @media (prefers-color-scheme: dark) { body { background: #000; } }</style></head><body><p>x</p></body></html>';
  const light = await renderHtml(page, { scheme: 'light' });
  assert.doesNotMatch(light.css, /prefers-color-scheme/);
  assert.match(light.css, /max-width:\s*-1px/);
  assert.match(light.css, /color-scheme:\s*light\b(?!\s*dark)/);
  const auto = await renderHtml(page, {});
  assert.match(auto.css, /prefers-color-scheme:\s*dark/);
  assert.match(auto.css, /color-scheme:\s*light dark/);
});

test('an animation in one <style> finds keyframes defined in a later one: both are renamed', async () => {
  const words = 'Enough words on this page for it to count as a document and be drawn as one by html.js.';
  const { css, scope } = await renderHtml(`<html><head><style>.spin { animation: rot 1s }</style></head><body><p class="spin">${words}</p><style>@keyframes rot { to { opacity: 0 } }</style></body></html>`, {});
  assert.match(css, new RegExp(`@keyframes ${scope}-rot`));
  assert.match(css, new RegExp(`animation:\\s*${scope}-rot`));
});
