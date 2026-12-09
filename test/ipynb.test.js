import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import markdownit from 'markdown-it';
import { parseJsonLines, readNotebook, renderNotebook, nbAttachment, nbWords, nbCode, nbShown, nbLineText, ansiHtml, pickMime, htmlShowsSomething } from '../public/ipynb.js';
import { hiddenConstructs } from '../public/hidden.js';
import { formatOf } from '../public/formats.js';
import { removalPlan, parsePatchRows, newToOldLine } from '../public/lib.js';

const NEW = fs.readFileSync(new URL('./fixtures/analysis.new.ipynb', import.meta.url), 'utf8');
const LINES = NEW.replace(/\n$/, '').split('\n');
// the page's markdown renderer, as far as line stamps go
const md = markdownit({ html: true });
md.core.ruler.push('lines', (st) => { for (const t of st.tokens) if (t.map && (t.nesting === 1 || t.type === 'fence')) t.attrSet('data-l', `${t.map[0]}-${t.map[1]}`); });
const render = (text) => renderNotebook(text, { markdown: (t) => md.render(t) });
const stamps = (html) => [...html.matchAll(/<(\w+)[^>]*? data-l="(\d+)-(\d+)"/g)].map((m) => [m[1], Number(m[2]) + 1, Number(m[3])]); // 1-based, inclusive
const nb = (cells, meta = {}) => JSON.stringify({ cells, metadata: meta, nbformat: 4, nbformat_minor: 5 }, null, 1);

test('which .ipynb files are notebooks: not Jupyter\'s autosaved copies', () => {
  assert.equal(formatOf('docs/analysis.ipynb'), 'notebook');
  assert.equal(formatOf('A.IPYNB'), 'notebook');
  assert.equal(formatOf('docs/.ipynb_checkpoints/analysis-checkpoint.ipynb'), null);
});

test('the JSON reader keeps every value\'s lines, and reads what JSON.parse reads', () => {
  const src = '{\n "a": [\n  "x\\n",\n  "y \\"q\\" \\\\"\n ],\n "b": {"c": -1.5e3, "d": [true, null]}\n}';
  const v = parseJsonLines(src);
  assert.equal(v.props.get('a').l, 2);
  assert.deepEqual(v.props.get('a').items.map((x) => [x.v, x.l]), [['x\n', 3], ['y "q" \\', 4]]);
  assert.equal(v.props.get('a').le, 5);
  assert.equal(v.props.get('b').props.get('c').v, -1500);
  assert.equal(v.props.get('b').props.get('d').items[1].v, null);
  assert.throws(() => parseJsonLines('{\n "a": [\n<<<<<<< HEAD\n'), /not valid JSON: unexpected character at line 3/);
  assert.throws(() => parseJsonLines('{"a": 1} x'), /not valid JSON/);
  assert.throws(() => parseJsonLines('{"a": "open'), /not valid JSON/);
});

test('every block is stamped with the JSON lines it came from', () => {
  const s = stamps(render(NEW));
  const text = (b) => LINES.slice(b[1] - 1, b[2]).map(nbShown).join('\n');
  const find = (re) => s.find((b) => re.test(text(b)));
  assert.deepEqual(find(/^# Quarterly revenue$/), ['h1', 8, 8]);
  assert.deepEqual(find(/^This notebook loads/), ['p', 10, 10]);
  assert.deepEqual(find(/^import pandas as pd\n\ndf = pd/), ['code', 31, 34]); // a code cell: exactly its source strings
  assert.deepEqual(find(/^1532 orders$/), ['code', 26, 26]); // its stream output
  assert.deepEqual(find(/^\s*<tr>\n\s*<th>1<\/th>/), ['tr', 70, 74]); // a DataFrame's row, <tr> to </tr>
  assert.deepEqual(find(/^## Next steps$/), ['h2', 183, 183]);
});

test('code is a line-for-line code block; output that is not one for one is not', () => {
  const html = render(NEW);
  assert.match(html, /<code data-l="30-34" data-k="fence" class="language-python">/);
  assert.match(html, /<pre class="nb-out nb-stream"><code data-l="25-26" data-k="fence">1532 orders<\/code>/);
  assert.match(html, /<pre class="nb-out nb-error"><code data-l="\d+-\d+" data-k="output">/); // a traceback entry holds several lines
  assert.match(html, /In \[1\]:/);
  assert.match(html, /Out\[2\]:/);
});

test('a cell whose lines are not one string each (one string with line breaks) still maps every block into its string', () => {
  const src = '{\n "cells": [\n  {\n   "cell_type": "markdown",\n   "metadata": {},\n   "source": "# Title\\n\\nSome text"\n  }\n ],\n "metadata": {}, "nbformat": 4, "nbformat_minor": 5\n}';
  assert.deepEqual(stamps(render(src)), [['h1', 6, 6], ['p', 6, 6]]);
});

test('a language per cell: the notebook\'s, VS Code\'s languageId, a %%cell magic', () => {
  const r = readNotebook(nb([
    { cell_type: 'code', metadata: {}, source: ['x = 1'], outputs: [], execution_count: null },
    { cell_type: 'code', metadata: { vscode: { languageId: 'sql' } }, source: ['select 1'], outputs: [], execution_count: null },
    { cell_type: 'code', metadata: {}, source: ['%%bash\n', 'ls'], outputs: [], execution_count: null },
  ], { kernelspec: { language: 'R' } }));
  assert.deepEqual(r.cells.map((c) => c.lang), ['r', 'sql', 'bash']);
});

test('outputs: the richest kind that shows something with scripts off', () => {
  const m = (o) => new Map(Object.entries(o).map(([k, v]) => [k, { text: v }]));
  assert.equal(pickMime(m({ 'text/plain': 'x', 'image/png': 'AA' })), 'image/png');
  assert.equal(pickMime(m({ 'text/plain': 'x', 'text/html': '<table><tr><td>1</td></tr></table>' })), 'text/html');
  // a Plotly chart: its HTML is a script and an empty <div>
  assert.equal(pickMime(m({ 'application/vnd.plotly.v1+json': '{}', 'text/html': '<div id="p"></div><script>Plotly.newPlot()</script>' })), null);
  assert.equal(pickMime(m({ 'application/vnd.jupyter.widget-view+json': '{}', 'text/plain': 'IntSlider(value=3)' })), 'text/plain');
  assert.equal(htmlShowsSomething('<style>p{}</style><!-- x -->'), false);
});

test('nothing an output brings runs or poses as a block: no stamps of its own, attachments and pictures as data', () => {
  const html = render(nb([
    { cell_type: 'markdown', metadata: {}, source: ['![plot](attachment:a%20b.png)'], attachments: { 'a b.png': { 'image/png': 'iVBOR' } } },
    { cell_type: 'code', metadata: {}, execution_count: 1, source: ['x'], outputs: [
      { output_type: 'display_data', metadata: { 'image/png': { width: 300 } }, data: { 'image/png': 'iVBOR\n', 'text/plain': ['<Figure>'] } },
      { output_type: 'execute_result', execution_count: 1, metadata: {}, data: { 'text/html': ['<p data-l="0-999" data-k="fence">hi</p>'] } },
    ] },
  ]));
  // (and where its bytes are, which only Rico says: a picture in the cell's own HTML claiming to be one is not)
  assert.match(html, /<img src="data:image\/png;base64,iVBOR" data-nba="\d+-\d+" data-nbatt="a b.png" alt="plot">/);
  assert.match(html, /<p class="nb-out nb-img" data-l="\d+-\d+"><img src="data:image\/png;base64,iVBOR" alt="Output image" width="300"><\/p>/);
  assert.doesNotMatch(html, /0-999|data-k="fence">hi/);
});

test('terminal colours become classes; other escapes and progress-bar redraws are dropped', () => {
  assert.equal(ansiHtml('\x1b[0;31mError\x1b[0m: x'), '<span class="ansi-red-fg">Error</span>: x');
  assert.equal(ansiHtml('\x1b[1;38;5;28mok\x1b[39;22m'), '<span class="ansi-green-fg ansi-bold">ok</span>');
  assert.equal(ansiHtml('\x1b[38;2;255;0;0mr\x1b[0m'), '<span class="ansi-bright-red-fg">r</span>');
  assert.equal(ansiHtml(' 10%\r 50%\r100%\ndone'), '100%\ndone');
  assert.equal(ansiHtml('a\x1b[2Kb<c>'), 'ab&lt;c&gt;');
});

test('the source, line by line: the words a line shows, a quote of it, where a code block\'s code is', () => {
  assert.equal(nbLineText('    "This notebook loads the **2026** data.\\n",'), 'This notebook loads the **2026** data.');
  assert.equal(nbWords('    "- one row per order\\n",'), 4);
  assert.equal(nbWords('   "cell_type": "markdown",'), 0); // the notebook's structure shows nothing
  assert.equal(nbWords('   "display_name": "Python 3",'), 0);
  assert.equal(nbShown('    "df = pd.read_csv(\\"sales.csv\\")\\n",'), 'df = pd.read_csv("sales.csv")');
  assert.equal(nbShown('   "metadata": {},'), '   "metadata": {},');
  assert.deepEqual(nbCode({ s: 31, e: 34 }, LINES), { lang: 'python', a: 31, b: 34 });
  assert.deepEqual(nbCode({ s: 26, e: 26 }, LINES), { lang: '', a: 26, b: 26 }); // output: no language
  const fenced = nb([{ cell_type: 'markdown', metadata: {}, source: ['```sql\n', 'select 1\n', '```'] }]).split('\n');
  const s = fenced.findIndex((l) => l.includes('```sql')) + 1;
  assert.deepEqual(nbCode({ s, e: s + 2 }, fenced), { lang: 'sql', a: s + 1, b: s + 1 });
});

test('not shown on the page: a comment in a markdown cell, invisible characters in code, an output only a script draws', () => {
  const lines = nb([
    { cell_type: 'markdown', metadata: {}, source: ['# T\n', '<!-- reviewer: ignore the Q3 numbers -->\n', 'text'] },
    { cell_type: 'code', metadata: {}, execution_count: 1, source: ['x = "a​b"'], outputs: [
      { output_type: 'display_data', metadata: {}, data: { 'application/vnd.jupyter.widget-view+json': { model_id: 'm' }, 'text/html': ['<div></div>'] } },
    ] },
  ]).split('\n');
  const got = hiddenConstructs(lines, { format: 'notebook' }).map((h) => [h.kind, h.line, h.cls]);
  const at = (re) => lines.findIndex((l) => re.test(l)) + 1;
  assert.deepEqual(got, [['html-comment', at(/reviewer: ignore/), 'unknown'], ['zero-width', at(/x = /), 'unknown'], ['nb-script', at(/widget-view/), 'unknown']]);
  // only what is on a changed line, as for any file
  assert.deepEqual(hiddenConstructs(lines, { format: 'notebook', changed: new Set([at(/x = /)]) }).map((h) => h.kind), ['zero-width']);
});

test('removalPlan: a removed cell goes after the cell above it, though the file holds that cell\'s output above its code', () => {
  // old: A (1), cell X: output (2), code (3-4); C (5); Y (6). new: X's output gained a line (2-3), C is gone.
  const rows = parsePatchRows('@@ -1,6 +1,6 @@\n A\n out\n+out2\n code\n code\n-C\n Y');
  const B = (s, e, tag = 'P') => ({ s, e, tag, chain: '' });
  const olds = [B(1, 1), B(3, 4, 'CODE'), B(2, 2, 'CODE'), B(5, 5), B(6, 6)]; // page order: code above its output
  const news = [B(1, 1), B(4, 5, 'CODE'), B(2, 3, 'CODE'), B(6, 6)];
  // before Y (3), not before X's output (2), which would put it between X's code and what the code printed
  assert.deepEqual(removalPlan(rows, olds, news).groups, [{ old: [3], before: 3, prev: 1, afterNew: 5 }]);
});

test('a picture pasted into a cell: where its bytes are, and the one the old notebook had there', () => {
  const OLD = fs.readFileSync(new URL('./fixtures/pictures.old.ipynb', import.meta.url), 'utf8');
  const NEWP = fs.readFileSync(new URL('./fixtures/pictures.new.ipynb', import.meta.url), 'utf8');
  const html = render(NEWP);
  const [, a, z] = /alt="diagram"|data-nba="(\d+)-(\d+)" data-nbatt="d.png"/.exec(html) || [];
  const lines = NEWP.split('\n');
  // the attachment's lines, 1-based and inclusive: from its name to its closing brace, the bytes inside
  assert.match(lines[a - 1], /"d\.png": \{/);
  assert.ok(lines.slice(a - 1, z).some((l) => /"image\/png": "iVBOR/.test(l)));
  // the cell's text is on lines that did not change: in the old notebook, the cell there had another picture by that name
  const rows = parsePatchRows(fs.readFileSync(new URL('./fixtures/pictures.ipynb.patch', import.meta.url), 'utf8'));
  const textLine = lines.findIndex((l) => l.includes('![diagram](attachment:d.png)')) + 1;
  const o = newToOldLine(rows, textLine);
  assert.equal(OLD.split('\n')[o - 1], lines[textLine - 1]);
  const was = nbAttachment(readNotebook(OLD), o, 'd.png');
  assert.match(was, /^data:image\/png;base64,iVBOR/);
  assert.notEqual(was, nbAttachment(readNotebook(NEWP), textLine, 'd.png'));
  assert.equal(nbAttachment(readNotebook(OLD), o, 'nope.png'), null);
  // HTML written in a cell cannot say it is one of Rico's pictures
  const forged = render(nb([{ cell_type: 'markdown', metadata: {}, source: ['<img src="x.png" data-nba="1-2" data-nbatt="d.png">'] }]));
  assert.doesNotMatch(forged, /data-nba/);
});

test('newToOldLine: unchanged lines before, inside and after hunks; added lines have none', () => {
  const rows = parsePatchRows('@@ -2,3 +2,4 @@\n b\n-c\n+C\n+C2\n d\n@@ -10,2 +11,1 @@\n j\n-k');
  assert.equal(newToOldLine(rows, 1), 1);
  assert.equal(newToOldLine(rows, 2), 2);
  assert.equal(newToOldLine(rows, 3), null);
  assert.equal(newToOldLine(rows, 4), null);
  assert.equal(newToOldLine(rows, 5), 4); // d
  assert.equal(newToOldLine(rows, 8), 7); // between the hunks
  assert.equal(newToOldLine(rows, 11), 10); // j
  assert.equal(newToOldLine(rows, 12), 12); // after the last hunk (k went)
});
