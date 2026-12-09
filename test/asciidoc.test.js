import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as asciidoctor from '@asciidoctor/core';
import { useAsciidoctor, renderAsciidoc, lineRanges, adocWords, adocCode, adocComments } from '../public/asciidoc.js';
import { hiddenConstructs } from '../public/hidden.js';

useAsciidoctor(asciidoctor);
const GUIDE = fs.readFileSync(new URL('./fixtures/guide.new.adoc', import.meta.url), 'utf8');
const load = async (src) => { await renderAsciidoc(''); return asciidoctor.load(src, { safe: 'secure', sourcemap: true }); }; // (rendering once patches the reader)
const ranges = async (src) => (lineRanges(await load(src), src.split('\n'))).map((r) => [r.ctx, r.s, r.e]);

test('every block has its source lines, also after a one-line conditional (Asciidoctor.js reports those one line late)', async () => {
  const src = ['= T', ':a: 1', 'ifndef::b[:c: link:]', '', 'para at 5', 'and 6', '', '----', 'code', '----', '', '* one', '* two', 'wrapped', ''].join('\n');
  const r = (await ranges(src)).filter(([c]) => c !== 'preamble');
  assert.deepEqual(r, [['paragraph', 5, 6], ['listing', 8, 10], ['ulist', 12, 14], ['list_item', 12, 12], ['list_item', 13, 14]]);
});

test('the guide fixture: sections, lists, admonitions, tables (rows end before |===), listings and description lists', async () => {
  const r = await ranges(GUIDE);
  const at = (ctx, s) => r.find(([c, x]) => c === ctx && x === s);
  assert.deepEqual(at('paragraph', 5), ['paragraph', 5, 6]);
  assert.ok(at('section', 10));
  assert.deepEqual(at('list_item', 13), ['list_item', 13, 13]);
  assert.deepEqual(at('admonition', 16), ['admonition', 16, 16]);
  assert.deepEqual(at('listing', 22), ['listing', 22, 25]); // from ---- to ----: the [source] and .Title lines above belong to it, not inside
  assert.deepEqual(at('table', 27), ['table', 27, 35]); // |=== to |===
  const cells = r.filter(([c]) => c === 'table_cell');
  assert.equal(cells.at(-1)[1], 34);
  assert.deepEqual(at('listing', 38), ['listing', 38, 41]);
  assert.deepEqual(at('dlist', 43), ['dlist', 43, 44]);
});

test('without a DOM the HTML carries a marker before each block (the page turns them into data-l)', async () => {
  const html = await renderAsciidoc('Hello\nworld.\n\n* a\n* b\n');
  assert.match(html, /<!--rico:[a-z0-9]+:0--><div class="paragraph">\n<p>Hello\nworld\.<\/p>/);
  assert.match(html, /<!--rico:[a-z0-9]+:1--><div class="ulist">/);
});

test('secure mode, as on GitHub: an include is a link, not the file', async () => {
  const html = await renderAsciidoc('include::/etc/passwd[]\n');
  assert.doesNotMatch(html, /root:/);
  assert.match(html, /<a href="\/etc\/passwd"/);
});

test('adocWords: the words a line shows, without markers; none for lines that never show', () => {
  assert.equal(adocWords('* item one'), 2);
  assert.equal(adocWords('** nested item here'), 3);
  assert.equal(adocWords('. ordered step'), 2);
  assert.equal(adocWords('* [x] done item'), 2);
  assert.equal(adocWords('== A Section Title'), 3);
  assert.equal(adocWords('NOTE: Mind the gap.'), 3);
  assert.equal(adocWords('Term:: its description'), 3);
  for (const l of ['// a comment here', ':toc: left', 'ifdef::env-github[]', 'endif::[]', '[source,python]', '[[anchor]]', '----', '....', '|===', '====']) assert.equal(adocWords(l), 0, l);
  assert.equal(adocWords('Plain words in a paragraph.'), 5);
});

test('adocCode: the language from [source,lang] above, the code between the delimiters', () => {
  const lines = GUIDE.split('\n');
  assert.deepEqual(adocCode({ s: 22, e: 25 }, lines), { lang: 'bash', a: 23, b: 24 });
  assert.deepEqual(adocCode({ s: 38, e: 41 }, lines), { lang: 'mermaid', a: 39, b: 40 });
  assert.deepEqual(adocCode({ s: 1, e: 3 }, ['```js', 'x()', '```']), { lang: 'js', a: 2, b: 2 });
  assert.deepEqual(adocCode({ s: 2, e: 2 }, ['', ' indented literal']), { lang: '', a: 2, b: 2 }); // no delimiters
});

test('adocComments: line and block comments, not // inside a listing', () => {
  const lines = ['text', '// a note to self', '----', '// code, not a comment', '----', '////', 'hidden', 'block', '////', '/// three slashes is text'];
  assert.deepEqual(adocComments(lines), [{ line: 2, end: 2, text: ' a note to self' }, { line: 6, end: 9, text: 'hidden\nblock\n' }]);
});

test('Not shown on the page: AsciiDoc comments; markdown constructs only in markdown; invisible characters everywhere', () => {
  const adoc = hiddenConstructs(GUIDE.split('\n'), { format: 'asciidoc' });
  assert.deepEqual(adoc.map((h) => [h.line, h.kind, h.cls]), [[8, 'adoc-comment', 'unknown']]);
  const tag = hiddenConstructs(['// tag::setup[]', 'x', '// end::setup[]'], { format: 'asciidoc' });
  assert.deepEqual(tag.map((h) => h.cls), ['tool', 'tool']);
  const md = ['<!-- in markdown this is hidden -->', 'a​b'];
  assert.deepEqual(hiddenConstructs(md, { format: 'diagram' }).map((h) => h.kind), ['zero-width']);
  assert.deepEqual(hiddenConstructs(md).map((h) => h.kind).sort(), ['html-comment', 'zero-width']);
});
