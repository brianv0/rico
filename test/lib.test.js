import test from 'node:test';
import assert from 'node:assert/strict';
import { diffLines, mixedSpan,
  commitMessageParts, parseCommitRef, parseBranchRef, parseBranchPath, commitPath, parseCommitPath, parsePrPath, patchPosition, positionLine,
  parsePrRef, resolveRepoPath, parsePatch, clampRange, wordCount, srcWords, lineForWord, trimBlock, locateLine, buildReview, rangeDetails, canSuggest, suggestionBody, proposalBody, removalPlan, lineDiff, codeDiff, parseSuggestion, mapPosition, positionSlope, spreadPositions, parseLinesParam, buildLineComment, buildPrComment, parseQuote, normalizeWithMap, findQuote, findQuotes, lineWordSpan, pickQuote, formatQuote, plainQuote, coversWholeLines, clipMiddle, quoteText, parseD2Range, decodeD2Class, d2LineMaps, findMermaidLines, findDotLines, dotTokens, buildFileTree, statBlocks, diffAnchor, parsePatchRows, patchHunkRanges, patchDeletions, oldToNewMap, wordDiff, diffGroups, urlDiff, linkChanges, parseTrailers, buildReceipt, agentSignals,
  githubSlug, uniqueSlug, decodeFragment, fragmentNames, pickTarget
} from '../public/lib.js';
import fs from 'node:fs';

test('parsePrRef accepts urls and short forms', () => {
  const want = { owner: 'o', repo: 'r.x', number: 12 };
  assert.deepEqual(parsePrRef('https://github.com/o/r.x/pull/12/files'), want);
  assert.deepEqual(parsePrRef('github.com/o/r.x/pull/12'), want);
  assert.deepEqual(parsePrRef('o/r.x#12'), want);
  assert.deepEqual(parsePrRef('o/r.x/pull/12'), want);
  assert.equal(parsePrRef('https://example.com/o/r/pull/1'), null);
  assert.equal(parsePrRef('nonsense'), null);
});

test('parsePrRef rejects dot segments (they would normalise away in the API path)', () => {
  for (const ref of ['../docs#7', './docs#7', 'docs/..#7', 'https://github.com/../docs/pull/7', 'https://github.com/docs/../pull/7', 'https://github.com/././pull/7']) assert.equal(parsePrRef(ref), null, ref);
  assert.deepEqual(parsePrRef('a..b/c#7'), { owner: 'a..b', repo: 'c', number: 7 }); // '..' inside a name is fine: not a path segment
});

const PATCH = [
  '@@ -1,3 +1,4 @@',
  ' # Title',
  '+new line',
  ' ',
  ' kept',
  '@@ -20,4 +21,3 @@ ctx',
  ' a',
  '-removed',
  '+b',
  ' c',
].join('\n');

test('parsePatch yields RIGHT-side hunks and added lines', () => {
  const { hunks, added } = parsePatch(PATCH);
  assert.deepEqual(hunks, [{ start: 1, end: 4 }, { start: 21, end: 23 }]);
  assert.deepEqual([...added].sort((a, b) => a - b), [2, 22]);
});

test('parsePatch tolerates stripped blank context lines and missing patch', () => {
  const p = '@@ -1,3 +1,3 @@\n a\n\n c';
  assert.deepEqual(parsePatch(p).hunks, [{ start: 1, end: 3 }]);
  assert.deepEqual(parsePatch(undefined).hunks, []);
});

test('clampRange: both ends must be lines of the diff, in one hunk or not; an end outside it moves inwards', () => {
  const hunks = [{ start: 1, end: 4 }, { start: 21, end: 23 }, { start: 40, end: 44 }];
  assert.deepEqual(clampRange(2, 3, hunks), { start: 2, end: 3, exact: true, hunks: 1 });
  assert.deepEqual(clampRange(2, 22, hunks), { start: 2, end: 22, exact: true, hunks: 2 }, 'from one hunk into the next: as selected');
  assert.deepEqual(clampRange(3, 42, hunks), { start: 3, end: 42, exact: true, hunks: 3 }, 'a hunk wholly inside the range counts too');
  assert.deepEqual(clampRange(3, 30, hunks), { start: 3, end: 23, exact: false, hunks: 2 }, 'the end is between hunks: back to the last line of the diff before it');
  assert.deepEqual(clampRange(10, 22, hunks), { start: 21, end: 22, exact: false, hunks: 1 }, 'the start is between hunks: on to the next line of the diff');
  assert.deepEqual(clampRange(2, 15, hunks), { start: 2, end: 4, exact: false, hunks: 1 });
  assert.equal(clampRange(10, 15, hunks), null);
  assert.equal(clampRange(2, 3, []), null);
});

test('word counting ignores markers and punctuation-only tokens', () => {
  assert.equal(wordCount('hello - world !!'), 2);
  assert.equal(srcWords('- 1. item one'), 2);
  assert.equal(srcWords('## Heading here'), 2);
  assert.equal(srcWords('> quoted words'), 2);
  assert.equal(srcWords('1. first'), 1);
  assert.equal(lineForWord([3, 0, 2], 3), 2);
  assert.equal(lineForWord([3, 2], 0), 0);
  assert.equal(lineForWord([3, 2], 99), 1);
});

test('trimBlock drops trailing blank lines', () => {
  assert.deepEqual(trimBlock(['a', 'b', '', ''], 0, 4), { s: 1, e: 2 });
  assert.deepEqual(trimBlock(['a'], 0, 5), { s: 1, e: 1 });
});

test('locateLine refines inside hard-wrapped paragraphs, falls back on mismatch', () => {
  const lines = ['one two three', 'four five six', 'seven eight'];
  const block = { s: 1, e: 3 };
  const base = { fence: false, renderedTotal: 8 };
  // start at word "four" (index 3) -> line 2
  assert.equal(locateLine(lines, block, { ...base, which: 'start', wordsBefore: 3, midWord: false }), 2);
  // start mid-word of "five": text before has 5 tokens (partial counted) -> idx 4 -> line 2
  assert.equal(locateLine(lines, block, { ...base, which: 'start', wordsBefore: 5, midWord: true }), 2);
  // end after "six" (6 words through) -> idx 5 -> line 2
  assert.equal(locateLine(lines, block, { ...base, which: 'end', wordsBefore: 6 }), 2);
  // end after the last word -> line 3
  assert.equal(locateLine(lines, block, { ...base, which: 'end', wordsBefore: 8 }), 3);
  // mismatch -> block bounds
  assert.equal(locateLine(lines, block, { ...base, renderedTotal: 7, which: 'start', wordsBefore: 4 }), 1);
  assert.equal(locateLine(lines, block, { ...base, renderedTotal: 7, which: 'end', wordsBefore: 4 }), 3);
});

test('locateLine in fenced code counts newlines after the fence line', () => {
  const lines = ['```js', 'a', 'b', 'c', '```'];
  const block = { s: 1, e: 5 };
  assert.equal(locateLine(lines, block, { fence: true, which: 'start', newlinesBefore: 0 }), 2);
  assert.equal(locateLine(lines, block, { fence: true, which: 'end', newlinesBefore: 2 }), 4);
});

test('buildReview anchors inline comments and folds the rest into the body', () => {
  const r = buildReview({
    commitId: 'abc',
    event: 'COMMENT',
    summary: 'Overall: good.',
    comments: [
      { path: 'a.md', start: 3, end: 8, quote: 'q1', body: 'exact one', anchor: { start: 3, end: 8, exact: true } },
      { path: 'a.md', start: 3, end: 30, quote: 'q2', body: 'clamped', anchor: { start: 3, end: 6, exact: false } },
      { path: 'a.md', start: 50, end: 50, quote: 'q3', body: 'outside', anchor: null },
    ],
  });
  assert.equal(r.commit_id, 'abc');
  assert.equal(r.comments.length, 2);
  assert.deepEqual(r.comments[0], { path: 'a.md', line: 8, side: 'RIGHT', start_line: 3, start_side: 'RIGHT', body: 'exact one' });
  assert.equal(r.comments[1].body, '_Selected lines 3–30 of `a.md`. GitHub can only anchor lines 3–6 here, but this comment is about all of lines 3–30._\n\n> q2\n\nclamped');
  assert.match(r.body, /Overall: good\./);
  assert.match(r.body, /`a\.md` L50\*\*\n> q3\n\noutside/);
});

test('buildReview single-line comment has no start_line', () => {
  const r = buildReview({
    commitId: 'x', event: 'COMMENT', comments: [{ path: 'p.md', start: 4, end: 4, quote: 'q', body: 'b', anchor: { start: 4, end: 4, exact: true } }],
  });
  assert.equal('start_line' in r.comments[0], false);
  assert.equal('body' in r, false);
});

test('resolveRepoPath resolves relative targets and rejects the rest', () => {
  assert.equal(resolveRepoPath('docs/guide', 'img/a.png'), 'docs/guide/img/a.png');
  assert.equal(resolveRepoPath('docs/guide', './a.png'), 'docs/guide/a.png');
  assert.equal(resolveRepoPath('docs/guide', '../a.png?raw=1#x'), 'docs/a.png');
  assert.equal(resolveRepoPath('docs/guide', '/assets/a%20b.png'), 'assets/a b.png');
  assert.equal(resolveRepoPath('', 'a.png'), 'a.png');
  assert.equal(resolveRepoPath('docs', '../../../etc/passwd'), null); // cannot climb above the repo root
  assert.equal(resolveRepoPath('docs', '%ZZ.png'), null); // a broken %-escape returns null instead of throwing (would abort the whole render)
  assert.equal(resolveRepoPath('docs', 'img/%E0%A4%A.png'), null);
  for (const u of ['https://x.com/a.png', '//x.com/a.png', 'data:image/png;base64,AAAA', '#frag', '']) assert.equal(resolveRepoPath('docs', u), null);
});

test('formatQuote: prose becomes a blockquote, paragraphs are separated by a quoted blank line', () => {
  assert.equal(formatQuote([{ kind: 'text', text: 'One.' }, { kind: 'text', text: 'Two.\nthree' }]), '> One.\n>\n> Two.\n> three');
  assert.equal(formatQuote([]), '');
  assert.equal(formatQuote([{ kind: 'text', text: '   ' }]), '');
});

test('formatQuote: code is fenced with its language; fences grow when the code contains fences', () => {
  assert.equal(formatQuote([{ kind: 'code', lang: 'js', text: 'a();\nb();\n' }]), '```js\na();\nb();\n```');
  assert.equal(formatQuote([{ kind: 'code', lang: '', text: 'x' }]), '```\nx\n```');
  assert.equal(formatQuote([{ kind: 'code', lang: 'md', text: '```js\nx\n```' }]), '````md\n```js\nx\n```\n````');
});

test('formatQuote: prose then code then prose keeps order and separation', () => {
  const md = formatQuote([{ kind: 'text', text: 'Before' }, { kind: 'code', lang: 'd2', text: 'a -> b' }, { kind: 'text', text: 'After' }]);
  assert.equal(md, '> Before\n\n```d2\na -> b\n```\n\n> After');
});

test('formatQuote: long selections keep head and tail with an ellipsis between', () => {
  const segs = Array.from({ length: 12 }, (_, i) => ({ kind: 'text', text: `Paragraph number ${i} with a fair amount of filler text to make it long enough.` }));
  const md = formatQuote(segs, { max: 400 });
  assert.ok(md.length <= 400, String(md.length));
  assert.match(md, /^> Paragraph number 0/);
  assert.match(md, /> …/);
  assert.match(md, /Paragraph number 11[^]*$/);
  assert.doesNotMatch(md, /Paragraph number 5/);
});

test('formatQuote: long code keeps its first and last lines', () => {
  const code = Array.from({ length: 40 }, (_, i) => `line${i}`).join('\n');
  const md = formatQuote([{ kind: 'code', lang: 'txt', text: code }], { maxCodeLines: 6 });
  assert.equal(md, '```txt\nline0\nline1\nline2\n…\nline37\nline38\nline39\n```');
});

test('clipMiddle and plainQuote', () => {
  assert.equal(clipMiddle('short', 20), 'short');
  const c = clipMiddle('a'.repeat(50) + 'b'.repeat(50), 30);
  assert.ok(c.startsWith('aaaa') && c.endsWith('bbbb') && c.includes(' … '));
  assert.equal(plainQuote([{ kind: 'text', text: 'x ' }, { kind: 'code', text: 'y' }]), 'x\n\ny');
  assert.equal(quoteText('a\n\nb'), '> a\n>\n> b');
});

test('coversWholeLines compares the selection to the anchored source lines', () => {
  const lines = ['- item with **bold** text', 'and a wrapped line'];
  assert.equal(coversWholeLines('item with bold text and a wrapped line', lines), true);
  assert.equal(coversWholeLines('item with bold', lines), false);
  assert.equal(coversWholeLines('anything', ['', '---']), false);
});

test('buildReview: quote can be switched off, edited text is used, loose comments always quote', () => {
  const base = { path: 'a.md', start: 4, end: 4, quote: 'raw', body: 'b', anchor: { start: 4, end: 4, exact: true } };
  const r = buildReview({ commitId: 'x', event: 'COMMENT', comments: [
    { ...base, quoteMd: '> kept', includeQuote: true },
    { ...base, quoteMd: '> hidden', includeQuote: false },
    { ...base, quoteMd: '> edited by the user', includeQuote: true },
    { ...base, anchor: null, quoteMd: '```d2\na -> b\n```', includeQuote: false },
  ] });
  assert.equal(r.comments[0].body, '> kept\n\nb');
  assert.equal(r.comments[1].body, 'b');
  assert.equal(r.comments[2].body, '> edited by the user\n\nb');
  assert.match(r.body, /`a\.md` L4\*\*\n```d2\na -> b\n```\n\nb/); // forced even though includeQuote is false
});

test('parseD2Range reads 0-based start and end lines', () => {
  assert.deepEqual(parseD2Range('index,6:0:102-6:23:125'), { s: 6, e: 6 });
  assert.deepEqual(parseD2Range('index,2:4:10-5:1:60'), { s: 2, e: 5 });
  assert.equal(parseD2Range('garbage'), null);
  assert.equal(parseD2Range(undefined), null);
});

test('decodeD2Class decodes the base64 id and unescapes entities', () => {
  assert.equal(decodeD2Class(btoa('server.proxy')), 'server.proxy');
  assert.equal(decodeD2Class(btoa('(browser -&gt; server.proxy)[0]')), '(browser -> server.proxy)[0]');
  assert.equal(decodeD2Class(btoa('x') + ' extra'), 'x');
  assert.equal(decodeD2Class('%%%not base64%%%'), null);
});

test('d2LineMaps pairs shapes with graph objects and connections with AST edges', () => {
  const diagram = { shapes: [{ id: 'a' }, { id: 'c' }, { id: 'c.d' }], connections: [{ id: '(a -> c.d)[0]' }, { id: '(c.d -> a)[0]' }] };
  const graph = {
    objects: [
      { references: [{ key: { range: 'index,0:0:0-0:1:1' } }, { key: { range: 'index,4:0:50-4:1:51' } }] },
      { references: [{ key: { range: 'index,1:0:5-1:1:6' } }] },
      { references: [{ key: { range: 'index,2:2:9-2:3:10' } }, { key: { range: 'index,4:5:55-4:8:58' } }] },
    ],
    ast: { nodes: [
      { map_key: { edges: [] , value: { map: { nodes: [] } } } },
      { map_key: { edges: [{ range: 'index,4:0:50-4:20:70' }] } },
      { map_key: { edges: [{ range: 'index,5:0:71-5:20:91' }] } },
    ] },
  };
  const { shapes, conns } = d2LineMaps(diagram, graph);
  assert.deepEqual(shapes.get('a'), [{ s: 0, e: 0 }, { s: 4, e: 4 }]); // definition first
  assert.deepEqual(shapes.get('c.d'), [{ s: 2, e: 2 }, { s: 4, e: 4 }]);
  assert.deepEqual(conns.get('(a -> c.d)[0]'), [{ s: 4, e: 4 }]);
  assert.deepEqual(conns.get('(c.d -> a)[0]'), [{ s: 5, e: 5 }]);
});

test('d2LineMaps maps nothing when counts disagree rather than guessing', () => {
  const diagram = { shapes: [{ id: 'a' }, { id: 'b' }], connections: [{ id: 'x' }] };
  const graph = { objects: [{ references: [{ key: { range: 'index,0:0:0-0:1:1' } }] }], ast: { nodes: [] } };
  const { shapes, conns } = d2LineMaps(diagram, graph);
  assert.equal(shapes.size, 0); assert.equal(conns.size, 0);
});

test('d2LineMaps walks nested maps for edges, in document order', () => {
  const diagram = { shapes: [], connections: [{ id: 'e1' }, { id: 'e2' }] };
  const graph = { objects: [], ast: { nodes: [
    { map_key: { edges: [], value: { map: { nodes: [{ map_key: { edges: [{ range: 'index,2:2:9-2:10:17' }] } }] } } } },
    { map_key: { edges: [{ range: 'index,5:0:40-5:9:49' }] } },
  ] } };
  const { conns } = d2LineMaps(diagram, graph);
  assert.deepEqual([conns.get('e1')[0].s, conns.get('e2')[0].s], [2, 5]);
});

const MM = ['flowchart LR', '  A[Browser] -->|select| B(Server)', '  B --> C{GitHub}', '  C -->|ok| D[Done]', '  A --> B'].join('\n');
test('findMermaidLines: nodes prefer their declaration, edges need both ends in order', () => {
  assert.deepEqual(findMermaidLines(MM, { kind: 'node', id: 'A' }), { s: 1, e: 1 });
  assert.deepEqual(findMermaidLines(MM, { kind: 'node', id: 'C' }), { s: 2, e: 2 });
  assert.deepEqual(findMermaidLines(MM, { kind: 'edge', from: 'B', to: 'C', n: 0 }), { s: 2, e: 2 });
  assert.deepEqual(findMermaidLines(MM, { kind: 'edge', from: 'C', to: 'D', n: 0 }), { s: 3, e: 3 });
  assert.equal(findMermaidLines(MM, { kind: 'edge', from: 'D', to: 'A', n: 0 }), null); // wrong direction: no such line
  assert.equal(findMermaidLines(MM, { kind: 'node', id: 'Z' }), null);
});

test('findMermaidLines: repeated edges use their index; ids are matched as whole words', () => {
  const src = 'flowchart TD\n  AB --> C\n  A --> C\n  A --> C';
  assert.deepEqual(findMermaidLines(src, { kind: 'edge', from: 'A', to: 'C', n: 0 }), { s: 2, e: 2 }); // not "AB"
  assert.deepEqual(findMermaidLines(src, { kind: 'edge', from: 'A', to: 'C', n: 1 }), { s: 3, e: 3 });
  assert.deepEqual(findMermaidLines(src, { kind: 'edge', from: 'A', to: 'C', n: 9 }), { s: 3, e: 3 }); // clamps
});

test('findMermaidLines: sequence actors and messages', () => {
  const src = 'sequenceDiagram\n  participant U as User\n  participant R as Rico\n  U->>R: select text\n  R-->>U: comment box';
  assert.deepEqual(findMermaidLines(src, { kind: 'actor', id: 'R' }), { s: 2, e: 2 });
  assert.deepEqual(findMermaidLines(src, { kind: 'text', text: 'comment box' }), { s: 4, e: 4 });
  assert.deepEqual(findMermaidLines(src, { kind: 'text', text: 'select' }), { s: 3, e: 3 }); // falls back to substring
  assert.equal(findMermaidLines(src, null), null);
});

test('buildReview: a diagram element comment says what it is about, before everything else', () => {
  const r = buildReview({ commitId: 'x', event: 'COMMENT', comments: [
    { path: 'a.md', start: 44, end: 44, quote: 'q', body: 'say what travels here', about: 'edge “UI → Server”', quoteMd: '```mermaid\nUI --> Server\n```', includeQuote: true, anchor: { start: 44, end: 44, exact: true } },
    { path: 'a.md', start: 44, end: 44, quote: 'q', body: 'plain', anchor: { start: 44, end: 44, exact: true } },
  ] });
  assert.equal(r.comments[0].body, '_Re: edge “UI → Server”_\n\n```mermaid\nUI --> Server\n```\n\nsay what travels here');
  assert.equal(r.comments[1].body, 'plain');
});

test('buildFileTree: directories first, alphabetical, single-child chains collapsed', () => {
  const f = (filename) => ({ filename });
  const tree = buildFileTree([f('README.md'), f('docs/guide/faq.md'), f('docs/guide/start.md'), f('docs/a.md'), f('src/deep/er/x.js'), f('b.txt')]);
  assert.deepEqual(tree.map((n) => `${n.type}:${n.name}`), ['dir:docs', 'dir:src/deep/er', 'file:b.txt', 'file:README.md']);
  const docs = tree[0];
  assert.deepEqual(docs.children.map((n) => `${n.type}:${n.name}`), ['dir:guide', 'file:a.md']);
  assert.deepEqual(docs.children[0].children.map((n) => n.name), ['faq.md', 'start.md']);
  assert.equal(tree[1].path, 'src/deep/er'); assert.equal(tree[1].children[0].path, 'src/deep/er/x.js');
});

test('statBlocks: five squares, proportional, never hides a nonzero side', () => {
  assert.equal(statBlocks(0, 0), 'nnnnn');
  assert.equal(statBlocks(10, 0), 'ggggg');
  assert.equal(statBlocks(0, 7), 'rrrrr');
  assert.match(statBlocks(3, 3), /^g+r+$/); // an even split shows both colours
  assert.equal(statBlocks(100, 1), 'ggggr');
  assert.equal(statBlocks(1, 100), 'grrrr');
  for (const [a, d] of [[1, 1], [2, 9], [50, 50], [4, 0], [0, 1]]) assert.equal(statBlocks(a, d).length, 5);
});

test('diffAnchor is GitHub\'s sha256-of-path anchor', async () => {
  assert.equal(await diffAnchor('a'), 'diff-ca978112ca1bbdcafac231b39a23dc4da786eff8147c4e72b9807785afee48bb');
});

test('parsePatchRows numbers both sides and keeps hunk headers', () => {
  const rows = parsePatchRows(['@@ -3,4 +3,5 @@ ctx', ' keep', '-gone', '+new1', '+new2', ' tail', '\\ No newline at end of file'].join('\n'));
  assert.deepEqual(rows.map((r) => [r.type, r.old ?? null, r.new ?? null, r.text]), [
    ['hunk', null, null, '@@ -3,4 +3,5 @@ ctx'],
    ['ctx', 3, 3, 'keep'], ['del', 4, null, 'gone'], ['add', null, 4, 'new1'], ['add', null, 5, 'new2'], ['ctx', 5, 6, 'tail'],
    ['meta', null, null, '\\ No newline at end of file'],
  ]);
  assert.deepEqual(parsePatchRows(undefined), []);
  const two = parsePatchRows('@@ -1,1 +1,1 @@\n a\n@@ -10,1 +10,1 @@\n-b\n+c');
  assert.deepEqual(two.filter((r) => r.type === 'add').map((r) => r.new), [10]);
  assert.deepEqual(two.filter((r) => r.type === 'del').map((r) => r.old), [10]);
});

test('srcWords ignores task-list boxes and alert markers, which never render as text', () => {
  assert.equal(srcWords('- [x] Done item'), 2);
  assert.equal(srcWords('  - [ ] Open item with more words'), 5);
  assert.equal(srcWords('> [!NOTE]'), 0);
  assert.equal(srcWords('> [!warning]  '), 0);
  assert.equal(srcWords('> Useful information'), 2);
  assert.equal(srcWords('[x] box without a list marker'), 5); // a leading box is dropped wherever it appears (harmless: it never renders)
});

test('patchHunkRanges: contiguous per-side ranges for each hunk', () => {
  const rows = parsePatchRows(['@@ -1,4 +1,5 @@', ' a', '-b', '+c', '+d', ' e', '@@ -20,2 +30,1 @@', '-x', ' y'].join('\n'));
  assert.deepEqual(patchHunkRanges(rows), [
    { left: { start: 1, end: 3 }, right: { start: 1, end: 4 } },
    { left: { start: 20, end: 21 }, right: { start: 30, end: 30 } },
  ]);
  assert.deepEqual(patchHunkRanges([]), []);
});

test('buildReview: comments on removed lines are posted on the LEFT side', () => {
  const r = buildReview({ commitId: 'x', event: 'COMMENT', comments: [
    { path: 'a.md', side: 'LEFT', start: 2, end: 4, quote: 'q', body: 'why remove this?', anchor: { start: 2, end: 4, exact: true } },
    { path: 'a.md', start: 9, end: 9, quote: 'q', body: 'default side', anchor: { start: 9, end: 9, exact: true } },
  ] });
  assert.deepEqual(r.comments[0], { path: 'a.md', line: 4, side: 'LEFT', start_line: 2, start_side: 'LEFT', body: 'why remove this?' });
  assert.equal(r.comments[1].side, 'RIGHT');
  assert.equal('start_side' in r.comments[1], false);
});

test('patchDeletions: runs of removed lines and the new line they follow', () => {
  const rows = parsePatchRows([
    '@@ -1,6 +1,6 @@', ' keep', '-gone one', '-gone two', '+new', ' keep2', '-lonely', ' end',
    '@@ -30,2 +40,1 @@', '-first in hunk', ' tail',
  ].join('\n'));
  assert.deepEqual(patchDeletions(rows), [
    { oldStart: 2, oldEnd: 3, afterNew: 1 },  // replaced paragraph: red goes above the new one
    { oldStart: 5, oldEnd: 5, afterNew: 3 },  // after "keep2"
    { oldStart: 30, oldEnd: 30, afterNew: 39 }, // first line of a later hunk: just before its first new line
  ]);
  assert.deepEqual(patchDeletions(parsePatchRows('@@ -1,2 +1,2 @@\n-x\n+y\n z')), [{ oldStart: 1, oldEnd: 1, afterNew: 0 }]);
  assert.deepEqual(patchDeletions([]), []);
});

test('oldToNewMap maps only unchanged lines', () => {
  const rows = parsePatchRows('@@ -1,4 +1,4 @@\n a\n-b\n+c\n d\n e');
  assert.deepEqual([...oldToNewMap(rows)], [[1, 1], [3, 3], [4, 4]]);
});

test('prPath / parsePrPath round-trip a linkable PR location; a commit is only ever in the path', async () => {
  const { prPath, parsePrPath, pinnedSha } = await import('../public/lib.js');
  const pr = { owner: 'acme', repo: 'docs', number: 7 };
  // GitHub's own path behind the host, so the two links differ only by Rico's host
  assert.equal(prPath(pr), '/github.com/acme/docs/pull/7/changes');
  assert.equal(prPath(pr, 'ghe.corp.com'), '/ghe.corp.com/acme/docs/pull/7/changes');
  const at = (sha = '') => ({ instance: 'github.com', owner: 'acme', repo: 'docs', number: 7, sha });
  assert.deepEqual(parsePrPath(prPath(pr)), at());
  assert.deepEqual(parsePrPath('/github.com/acme/docs/pull/7'), at());
  assert.equal(pinnedSha('/github.com/acme/docs/pull/7/changes'), ''); // (an older link's ?at= is not read: it opens the newest)
  assert.equal(pinnedSha('/github.com/acme/docs/7/abcdef1'), 'abcdef1'); // an older link
  assert.equal(pinnedSha('/github.com/acme/docs/pull/7/files/abcdef1'), 'abcdef1'); // GitHub's "up to this commit"
  assert.deepEqual(parsePrPath('/github.com/acme/docs/pull/7/files/abcdef1'), at('abcdef1'));
  for (const tab of ['files', 'changes', 'commits', 'checks']) assert.deepEqual(parsePrPath(`/github.com/acme/docs/pull/7/${tab}`), at(), tab); // GitHub's tabs are this page
  assert.deepEqual(parsePrPath('/github.com/acme/docs/pull/7/changes/abcdef1'), at()); // GitHub: one commit of the pull request. The whole one opens, not pinned
  assert.deepEqual(parsePrPath('/github.com/acme/docs/pull/7/commits/abcdef1'), at());
  assert.equal(parsePrPath('/github.com/acme/docs/pull/7/checks/abcdef1'), null);
  assert.deepEqual(parsePrPath('/github.com/acme/docs/pull/7/abcdef1'), at('abcdef1'));
  assert.equal(parsePrPath('/github.com/acme/docs/7/files'), null); // the tabs belong to GitHub's form
  // the older paths, without "pull", still open
  assert.deepEqual(parsePrPath('/github.com/acme/docs/7/abcdef1'), { instance: 'github.com', owner: 'acme', repo: 'docs', number: 7, sha: 'abcdef1' });
  assert.deepEqual(parsePrPath('/ghe.corp.com:8443/o/r/12/'), { instance: 'ghe.corp.com:8443', owner: 'o', repo: 'r', number: 12, sha: '' });
  // Older shared links still work: the '@' form, and the '%40' Cloudflare's asset server redirected it to
  assert.deepEqual(parsePrPath('/github.com/acme/docs/7@abcdef1'), { instance: 'github.com', owner: 'acme', repo: 'docs', number: 7, sha: 'abcdef1' });
  assert.deepEqual(parsePrPath('/github.com/brianv0/rico/2%40033896c'), { instance: 'github.com', owner: 'brianv0', repo: 'rico', number: 2, sha: '033896c' });
  assert.equal(parsePrPath('/'), null);
  assert.equal(parsePrPath('/vendor/x.js'), null);
  assert.equal(parsePrPath('/github.com/../docs/7'), null); // dot segments, as in parsePrRef
});

test('a page path may leave github.com out (GitHub\'s link with Rico\'s host); a first segment with a dot is a host', () => {
  const at = (sha = '', instance = 'github.com', owner = 'acme', repo = 'docs') => ({ instance, owner, repo, number: 7, sha });
  assert.deepEqual(parsePrPath('/acme/docs/pull/7'), at());
  assert.deepEqual(parsePrPath('/acme/docs.site/pull/7/'), at('', 'github.com', 'acme', 'docs.site')); // a repo can have a dot
  for (const tab of ['files', 'changes', 'commits', 'checks']) assert.deepEqual(parsePrPath(`/acme/docs/pull/7/${tab}`), at(), tab);
  assert.deepEqual(parsePrPath('/acme/docs/pull/7/files/abcdef1'), at('abcdef1'));
  assert.deepEqual(parsePrPath('/acme/docs/pull/7/changes/abcdef1'), at());
  // Rico's older forms always had the host: without it they are not pages (they could be anything)
  for (const old of ['/acme/docs/7', '/acme/docs/7/abcdef1', '/acme/docs/7@abcdef1', '/acme/docs/pull/7/abcdef1', '/acme/docs/pull/7@abcdef1', '/acme/docs/pull/7%40abcdef1']) assert.equal(parsePrPath(old), null, old);
  // a dot: an Enterprise Server's host, never an account
  assert.deepEqual(parsePrPath('/ghe.corp.com/acme/docs/pull/7'), at('', 'ghe.corp.com'));
  assert.deepEqual(parsePrPath('/GHE.Corp.com:8443/acme/docs/pull/7/files'), at('', 'ghe.corp.com:8443'));
  assert.equal(parsePrPath('/ghe.corp.com/docs/pull/7/files'), null); // the account is missing
  assert.equal(parsePrPath('/acme/../pull/7'), null);
  assert.equal(parsePrPath('/explore/blob/0818b39a321705d78515.bin'), null);
  assert.deepEqual(parseCommitPath('/acme/docs/commit/ABC1234'), { instance: 'github.com', owner: 'acme', repo: 'docs', sha: 'abc1234' });
  assert.deepEqual(parseCommitPath('/ghe.corp.com/acme/docs/commit/abc1234'), { instance: 'ghe.corp.com', owner: 'acme', repo: 'docs', sha: 'abc1234' });
  assert.equal(parseCommitPath('/acme/docs/commit/main'), null);
  assert.deepEqual(parseBranchPath('/acme/docs/tree/release/v1.2'), { instance: 'github.com', owner: 'acme', repo: 'docs', branch: 'release/v1.2' });
  assert.deepEqual(parseBranchPath('/ghe.corp.com/acme/docs/tree/main'), { instance: 'ghe.corp.com', owner: 'acme', repo: 'docs', branch: 'main' });
  assert.equal(parseBranchPath('/acme/docs/tree/a/../b'), null);
  // a repository, folder or file link, likewise; without the host only one that goes into the repository (/acme/docs could be an asset)
  assert.deepEqual(parseRepoPath('/acme/docs/blob/main/README.md'), { instance: 'github.com', owner: 'acme', repo: 'docs', kind: 'blob', rest: 'main/README.md' });
  assert.deepEqual(parseRepoPath('/ghe.corp.com/acme/docs/tree/main/docs'), { instance: 'ghe.corp.com', owner: 'acme', repo: 'docs', kind: 'tree', rest: 'main/docs' });
  assert.deepEqual(parseRepoPath('/github.com/acme/docs'), { instance: 'github.com', owner: 'acme', repo: 'docs', kind: 'repo', rest: '' });
  for (const no of ['/acme/docs', '/acme/docs/', '/vendor/x.js', '/explore/blob/0818b39a321705d78515.bin']) assert.equal(parseRepoPath(no), null, no);
  // Rico writes its own addresses in the same form: barePath says which, and '' as the instance leaves the host out
  assert.equal(barePath('/acme/docs/pull/7/files'), true);
  assert.equal(barePath('/acme/docs/blob/main/a.md'), true);
  for (const no of ['/github.com/acme/docs/pull/7', '/ghe.corp.com/acme/docs/pull/7', '/', '/explore', '/vendor/x.js', '/acme/docs']) assert.equal(barePath(no), false, no);
  assert.equal(prPath({ owner: 'acme', repo: 'docs', number: 7 }, ''), '/acme/docs/pull/7/changes');
  assert.equal(commitPath({ owner: 'acme', repo: 'docs', sha: 'abc1234' }, ''), '/acme/docs/commit/abc1234');
  assert.equal(bookPath({ owner: 'acme', repo: 'docs', branch: 'main' }, { file: 'a b.md' }, ''), '/acme/docs/blob/main/a%20b.md');
  assert.equal(repoLinkPath({ owner: 'acme', repo: 'docs', kind: 'tree', rest: 'main/docs' }, ''), '/acme/docs/tree/main/docs');
});

test('previewLines keeps short quotes whole and elides the middle of long ones', async () => {
  const { previewLines } = await import('../public/lib.js');
  assert.deepEqual(previewLines('a\nb\nc'), { head: ['a', 'b', 'c'], omitted: 0, tail: [] });
  const eleven = Array.from({ length: 11 }, (_, i) => `l${i + 1}`).join('\n');
  assert.equal(previewLines(eleven).omitted, 0);
  const many = Array.from({ length: 40 }, (_, i) => `l${i + 1}`).join('\n');
  const p = previewLines(many);
  assert.deepEqual(p.head, ['l1', 'l2', 'l3', 'l4', 'l5']);
  assert.deepEqual(p.tail, ['l36', 'l37', 'l38', 'l39', 'l40']);
  assert.equal(p.omitted, 30);
});

test('buildLineComment: exact anchor is just the comment; clamped or quoted adds the note and quote; ranges carry start_line', () => {
  const base = { path: 'a.md', start: 3, end: 3, side: 'RIGHT', anchor: { start: 3, end: 3, exact: true }, body: 'Hi', quoteMd: '> words' };
  assert.deepEqual(buildLineComment(base), { path: 'a.md', line: 3, side: 'RIGHT', body: 'Hi' });
  assert.equal(buildLineComment({ ...base, includeQuote: true }).body, '> words\n\nHi');
  assert.equal(buildLineComment({ ...base, anchor: { ...base.anchor, hunks: 2 } }).body, '> words\n\nHi', 'across hunks the quote goes along unless told otherwise: github.com shows only the last hunk');
  assert.equal(buildLineComment({ ...base, anchor: { ...base.anchor, hunks: 2 }, includeQuote: false }).body, 'Hi');
  const clamped = buildLineComment({ ...base, start: 3, end: 9, anchor: { start: 5, end: 6, exact: false }, about: 'node “A”', side: 'LEFT' });
  assert.deepEqual(clamped, { path: 'a.md', line: 6, side: 'LEFT', start_line: 5, start_side: 'LEFT', body: '_Re: node “A”_\n\n_Selected lines 3–9 of `a.md` (old file). GitHub can only anchor lines 5–6 here, but this comment is about all of lines 3–9._\n\n> words\n\nHi' });
});

test('buildPrComment says where the text is, quotes it, and parseQuote reads it back', () => {
  const body = buildPrComment({ path: 'docs/a.md', start: 40, end: 42, quoteMd: '> far away words', body: 'Typo here?' });
  assert.equal(body, '**`docs/a.md` L40–42**\n\n> far away words\n\nTypo here?');
  assert.deepEqual(parseQuote(body), { path: 'docs/a.md', lines: { start: 40, end: 42 }, about: null, quote: 'far away words', rest: 'Typo here?' });
});

test('parseQuote: lead-in lines only, multi-line quotes, no quote, and a quote deeper in the text is not the selection', () => {
  assert.deepEqual(parseQuote('_Re: node “A”_\n\n_Selected lines 3–9 of `a.md`. GitHub can only anchor lines 5–6 here, but this comment is about all of lines 3–9._\n\n> one\n> two\n>\n> three\n\nBody'), { path: null, lines: null, about: 'node “A”', quote: 'one\ntwo\n\nthree', rest: 'Body' });
  assert.equal(parseQuote('Just a comment').quote, null);
  assert.equal(parseQuote('I agree with:\n\n> this').quote, null);
  assert.equal(parseQuote('').quote, null);
  assert.equal(parseQuote(undefined).rest, '');
});

test('findQuote locates words in rendered text, across whitespace, and shortened quotes by head and tail', () => {
  const hay = 'The quick  brown fox\n jumps over the lazy dog.';
  assert.deepEqual(findQuote(hay, 'brown fox jumps'), { start: 11, end: 27 });
  assert.equal(hay.slice(11, 27).replace(/\s+/g, ' '), 'brown fox jumps');
  const short = findQuote(hay, 'quick … lazy');
  assert.equal(hay.slice(short.start, short.end).replace(/\s+/g, ' '), 'quick brown fox jumps over the lazy');
  assert.equal(findQuote(hay, 'purple'), null);
  assert.equal(findQuote(hay, ''), null);
  assert.deepEqual(normalizeWithMap('  a  b ').text, 'a b');
});

test('quoteParts splits a multi-block quote into the paragraphs to look for', async () => {
  const { quoteParts } = await import('../public/lib.js');
  assert.deepEqual(quoteParts('First here.\n\nSecond one\nwrapped'), ['First here.', 'Second one\nwrapped']);
  assert.deepEqual(quoteParts(''), []);
});

test('canSuggest: only whole new-file lines inside one hunk, with a reason otherwise', () => {
  const ok = { side: 'RIGHT', anchor: { start: 3, end: 4, exact: true } };
  assert.deepEqual(canSuggest(ok), { ok: true, reason: '' });
  assert.match(canSuggest({ ...ok, side: 'LEFT' }).reason, /removed text/);
  assert.match(canSuggest({ ...ok, touchesRemoved: true }).reason, /removed text/);
  assert.match(canSuggest({ side: 'RIGHT', anchor: null }).reason, /outside the diff/);
  assert.match(canSuggest({ ...ok, anchor: { start: 5, end: 6, exact: false } }).reason, /outside the diff/);
  assert.match(canSuggest({ ...ok, anchor: { start: 3, end: 14, exact: true, hunks: 2 } }).reason, /from one part of the diff into another/, 'a comment may cross hunks; a suggestion replaces lines within one');
  assert.equal(canSuggest({ ...ok, anchor: { start: 3, end: 4, exact: true, hunks: 1 } }).ok, true);
  assert.equal(canSuggest(null).ok, false);
});

test('removalPlan: what was removed is shown by its replacement, or grouped where a section was rewritten around surviving lines', () => {
  const B = (s, e, tag = 'P', chain = '') => ({ s, e, tag, chain });
  const rows = parsePatchRows(['@@ -1,11 +1,12 @@', ' # Title', ' ', '-Install with conda:', '+<details>', '+<summary>With conda</summary>', ' ', ' ```', ' conda install x', ' ```', ' ', '-or with mamba:', '+</details>', ' ', ' Bye.'].join('\n'));
  // old: 1 heading, 3 para, 5-7 code, 9 para, 11 para        new: 1 heading, 6-8 code (inside <details>), 12 para
  const olds = [B(1, 1, 'H1'), B(3, 3), B(5, 7, 'CODE', 'PRE'), B(9, 9), B(11, 11)];
  const news = [B(1, 1, 'H1'), B(6, 8, 'CODE', 'DETAILS>PRE'), B(12, 12)];
  // the code block's lines are unchanged, but it moved into <details>: all three old blocks go together, before it
  assert.deepEqual(removalPlan(rows, olds, news), { moved: [1], groups: [{ old: [1, 2, 3], before: 1, prev: 0, afterNew: 2 }] });
  // had it stayed where it was, it would hold the two removals on either side of it, as the line diff has them
  const stay = removalPlan(rows, olds, news.map((b) => ({ ...b, chain: b.tag === 'CODE' ? 'PRE' : '' })));
  assert.deepEqual(stay.moved, []);
  assert.deepEqual(stay.groups.map((g) => [g.old, g.prev, g.before]), [[[1], 0, 1], [[3], 1, 2]]);
  // replaced in place: each removal is shown by the block that took its place, however many such edits follow one another
  const r2 = parsePatchRows(['@@ -1,7 +1,7 @@', ' keep', ' ', '-old one', '+new one', ' ', '-old two', '+new two', ' ', ' end'].join('\n'));
  const four = [B(1, 1), B(3, 3), B(5, 5), B(7, 7)];
  assert.deepEqual(removalPlan(r2, four, four).groups.map((g) => [g.old, g.before, g.pair]), [[[1], 1, 1], [[2], 2, 2]]);
  // one block, edited: it shares unchanged lines with its new self
  const r3 = parsePatchRows(['@@ -1,3 +1,3 @@', ' ```', '-old();', '+fresh();', ' ```'].join('\n'));
  assert.deepEqual(removalPlan(r3, [B(1, 3, 'CODE', 'PRE')], [B(1, 3, 'CODE', 'PRE')]).groups, [{ old: [0], before: 0, prev: -1, afterNew: 1, pair: 0 }]);
  // a block that only lost a line: nothing was added to its new self, which is still what took its place (and counts as changed)
  const rLost = parsePatchRows(['@@ -1,7 +1,6 @@', ' intro', ' ', ' ```', ' keep();', '-gone();', ' ```', ' ', ' end'].join('\n'));
  const lost = removalPlan(rLost, [B(1, 1), B(3, 6, 'CODE', 'PRE'), B(8, 8)], [B(1, 1), B(3, 5, 'CODE', 'PRE'), B(7, 7)]);
  assert.deepEqual(lost, { moved: [1], groups: [{ old: [1], before: 1, prev: 0, afterNew: 4, pair: 1 }] });
  // but not with a block of another kind that happens to hold one of its lines
  const other = removalPlan(rLost, [B(1, 1), B(3, 6, 'CODE', 'PRE'), B(8, 8)], [B(1, 1), B(3, 5, 'P'), B(7, 7)]);
  assert.deepEqual([other.moved, other.groups.map((g) => g.pair)], [[], [undefined]]);
  // alike by what they say: paired, unless an unchanged block lies between them
  const r4 = parsePatchRows(['@@ -1,5 +1,5 @@', '-removed item', ' ', ' keep', ' ', '+added item'].join('\n'));
  const o4 = [B(1, 1), B(3, 3)];
  const n4 = [B(2, 2), B(4, 4)];
  assert.deepEqual(removalPlan(r4, o4, n4, [[0, 1]]).groups.map((g) => [g.old, g.before, g.pair]), [[[0], 0, undefined]]);
  const r5 = parsePatchRows(['@@ -1,3 +1,5 @@', '-It lists versions with conda:', '+## Search', '+', '+It lists versions:', ' ', ' end'].join('\n'));
  assert.deepEqual(removalPlan(r5, [B(1, 1), B(3, 3)], [B(1, 1, 'H2'), B(3, 3), B(5, 5)], [[0, 1]]).groups.map((g) => [g.old, g.before, g.pair]), [[[0], 1, 1]]);
});
test('proposalBody is a diff block of the lines as they are and as proposed, with a note, and survives backticks', () => {
  assert.equal(proposalBody(['old line'], 'new line'), '```diff\n-old line\n+new line\n```');
  assert.equal(proposalBody(['a', 'b', 'c'], 'a\nB\nc\n', 'Note.'), 'Note.\n\n```diff\n a\n-b\n+B\n c\n```');
  assert.equal(proposalBody(['gone'], ''), '```diff\n-gone\n```');
  assert.equal(proposalBody(['```js'], '```ts'), '````diff\n-```js\n+```ts\n````');
});
test('suggestionBody wraps the replacement in a suggestion block, keeps a note, deletes with an empty block, and survives backticks', () => {
  assert.equal(suggestionBody('new line'), '```suggestion\nnew line\n```');
  assert.equal(suggestionBody('a\nb\n', ' Please reword '), 'Please reword\n\n```suggestion\na\nb\n```');
  assert.equal(suggestionBody(''), '```suggestion\n```');
  assert.equal(suggestionBody('use ```js\nx\n```'), '````suggestion\nuse ```js\nx\n```\n````');
  assert.equal(parseSuggestion(suggestionBody('a\nb', 'note')), 'a\nb');
  assert.equal(parseSuggestion(suggestionBody('use ```js\nx\n```')), 'use ```js\nx\n```');
  assert.equal(parseSuggestion('```js\nnot one\n```'), null);
});

test('lineDiff: unchanged lines stay context, changes are del then add, empty edits delete', () => {
  assert.deepEqual(lineDiff(['a', 'b', 'c'], ['a', 'B', 'c']), [{ type: 'ctx', text: 'a' }, { type: 'del', text: 'b' }, { type: 'add', text: 'B' }, { type: 'ctx', text: 'c' }]);
  assert.deepEqual(lineDiff('a\nb', 'a'), [{ type: 'ctx', text: 'a' }, { type: 'del', text: 'b' }]);
  assert.deepEqual(lineDiff(['x'], []), [{ type: 'del', text: 'x' }]);
  assert.deepEqual(lineDiff(['x'], ['x']).map((r) => r.type), ['ctx']);
});

test('clamped comments carry the actual selected lines in a collapsed block; long lines and ranges are cut', () => {
  const base = { path: 'a.md', start: 3, end: 5, side: 'RIGHT', anchor: { start: 3, end: 3, exact: false }, body: 'Hi', quoteMd: '> q', lines: ['one', 'two `x`', 'x'.repeat(300)], sha: 'abc1234def' };
  const body = buildLineComment(base).body;
  assert.match(body, /^_Selected lines 3–5 of `a.md`\. GitHub can only anchor line 3 here, but this comment is about all of lines 3–5\._\n\n> q\n\nHi\n\n<details><summary>Full selection: lines 3–5 of <code>a.md<\/code> at abc1234<\/summary>\n\n```\none\ntwo `x`\n/);
  const block = body.split('\n```\n')[1];
  assert.ok(block.split('\n')[2].length <= 240 && block.includes(' … '), 'a 300-char line is cut');
  assert.ok(body.endsWith('</details>'));
  assert.ok(!buildLineComment({ ...base, anchor: { start: 3, end: 5, exact: true } }).body.includes('<details>'), 'exact anchors need none');
  assert.ok(!buildLineComment({ ...base, lines: undefined }).body.includes('<details>'));
  const many = rangeDetails({ ...base, end: 100, lines: Array.from({ length: 100 }, (_, i) => 'l' + i) });
  assert.match(many, /l19\n… 60 more lines …\nl80\n/);
  assert.match(rangeDetails({ ...base, side: 'LEFT' }), /at abc1234 \(old file\)/);
  assert.match(rangeDetails({ ...base, lines: ['```js'] }), /````\n```js\n````/, 'fences cannot be broken out of');
});

test('parseLinesParam: one line or a range, nothing else', () => {
  assert.deepEqual(parseLinesParam('83'), { from: 83, to: 83 });
  assert.deepEqual(parseLinesParam('83-85'), { from: 83, to: 85 });
  for (const bad of ['', null, undefined, '0', '85-83', '83-', 'L83', '8 3', '1e3', '-4', '12345678']) assert.equal(parseLinesParam(bad), null, String(bad));
});

test('spreadPositions: threads piled on one block each get room to pass, around that block, inside the file', () => {
  const steepest = (pts) => Math.max(...pts.slice(1).map((p, i) => (p.m - pts[i].m) / (p.d - pts[i].d)));
  // as it was: three cards on the same text are a step in the map, and the middle one is never at the focus line
  const pile = [{ d: 100, m: 0 }, { d: 500, m: 300 }, { d: 500, m: 700 }, { d: 500, m: 1100 }, { d: 2000, m: 1500 }];
  assert.equal(steepest(pile), Infinity);
  const out = spreadPositions(pile, 4, 0, 3000);
  assert.ok(steepest(out) <= 4 + 1e-9, String(steepest(out)));
  assert.deepEqual(out.map((p) => p.m), pile.map((p) => p.m));
  assert.deepEqual(out.map((p) => p.d), [100, 400, 500, 600, 2000]); // 400 margin px at 4 to 1: 100 px of text each, around the block
  for (let d = 0; d < 2200; d += 7) assert.ok(mapPosition(out, d + 7) - mapPosition(out, d) <= 4 * 7 + 1e-6, 'no jump at ' + d);
  // nothing steep: nothing moves
  const calm = [{ d: 0, m: 0 }, { d: 100, m: 200 }, { d: 400, m: 500 }];
  assert.deepEqual(spreadPositions(calm, 4, 0, 1000), calm);
  // a pile at the top or the bottom of the file stays inside it
  const top = spreadPositions([{ d: 10, m: 0 }, { d: 10, m: 400 }, { d: 10, m: 800 }], 4, 0, 1000);
  assert.deepEqual(top.map((p) => p.d), [0, 100, 200]);
  const end = spreadPositions([{ d: 990, m: 0 }, { d: 990, m: 400 }, { d: 990, m: 800 }], 4, 0, 1000);
  assert.deepEqual(end.map((p) => p.d), [800, 900, 1000]);
  // a file too short for its threads at that speed: as gentle as fits, still without a step
  const short = spreadPositions([{ d: 50, m: 0 }, { d: 50, m: 1000 }, { d: 60, m: 2000 }], 4, 0, 100);
  assert.deepEqual(short.map((p) => p.d), [0, 50, 100]);
  assert.deepEqual(spreadPositions([], 4, 0, 10), []);
  assert.deepEqual(spreadPositions([{ d: 5, m: 0 }], 4, 0, 10), [{ d: 5, m: 0 }]);
});

test('mapPosition: linear between threads, 1:1 outside, monotonic, never stalls the wheel', () => {
  const pts = [{ d: 100, m: 0 }, { d: 200, m: 300 }, { d: 200, m: 600 }, { d: 500, m: 700 }];
  assert.equal(mapPosition(pts, 100), 0);
  assert.equal(mapPosition(pts, 150), 150); // 100 text px are worth 300 margin px here: fast through a discussion
  assert.equal(mapPosition(pts, 50), -50); // before the first thread the margin moves with the text
  assert.equal(mapPosition(pts, 350), 650); // between 200 and 500 it barely moves
  assert.equal(mapPosition(pts, 600), 800); // after the last, 1:1
  let last = -Infinity;
  for (let d = -50; d < 800; d += 7) { const m = mapPosition(pts, d); assert.ok(m >= last); last = m; }
  assert.equal(positionSlope(pts, 150), 3);
  assert.ok(positionSlope([{ d: 0, m: 5 }, { d: 100, m: 5 }], 50) > 0, 'a flat stretch still lets the wheel move');
  assert.equal(mapPosition([], 42), 42);
});

test('findDotLines: nodes, edges (incl. groups, ports, repeats), clusters; attribute text and comments never match', () => {
  const src = [
    'digraph G {', // 0
    '  rankdir=LR; // a -> z',
    '  a [label="b -> x"];',
    '  "my node" -> b -> c;',
    '  a -> b [label=a];',
    '  subgraph cluster_x { label=Q; b; c }',
    '  {a b} -> d;',
    '  p:n -> q;',
    '  /* a -> q */ a -> b;',
    '}',
  ].join('\n');
  assert.deepEqual(findDotLines(src, { kind: 'node', id: 'a' }), { s: 2, e: 2 }); // the declaration, not an edge or a label
  assert.deepEqual(findDotLines(src, { kind: 'node', id: 'my node' }), { s: 3, e: 3 });
  assert.deepEqual(findDotLines(src, { kind: 'node', id: 'd' }), { s: 6, e: 6 });
  assert.equal(findDotLines(src, { kind: 'node', id: 'x' }), null); // only inside a label
  assert.deepEqual(findDotLines(src, { kind: 'edge', from: 'b', to: 'c', n: 0 }), { s: 3, e: 3 }); // a chain
  assert.deepEqual(findDotLines(src, { kind: 'edge', from: 'b', to: 'd', n: 0 }), { s: 6, e: 6 }); // a { a b } group
  assert.deepEqual(findDotLines(src, { kind: 'edge', from: 'p', to: 'q', n: 0 }), { s: 7, e: 7 }); // ports dropped
  assert.deepEqual(findDotLines(src, { kind: 'edge', from: 'a', to: 'b', n: 0 }), { s: 4, e: 4 }); // repeated edges: the nth statement
  assert.deepEqual(findDotLines(src, { kind: 'edge', from: 'a', to: 'b', n: 1 }), { s: 8, e: 8 }); // (a comment in front does not count)
  assert.deepEqual(findDotLines(src, { kind: 'edge', from: 'a', to: 'd', n: 0 }), { s: 6, e: 6 });
  assert.deepEqual(findDotLines(src, { kind: 'cluster', id: 'cluster_x' }), { s: 5, e: 5 });
  assert.equal(findDotLines(src, { kind: 'edge', from: 'q', to: 'a', n: 0 }), null);
  assert.deepEqual(findDotLines('graph { a -- b }', { kind: 'edge', from: 'b', to: 'a', undirected: true, n: 0 }), { s: 0, e: 0 });
});

test('dotTokens: quoted ids, escapes, HTML labels and comments', () => {
  const t = dotTokens('a -> "b\\"c" /* x\ny */ <<b>x</b>>\n# z\nd');
  assert.deepEqual(t.map((k) => [k.t, k.line]), [['a', 0], ['->', 0], ['b"c', 0], ['<b>x</b>', 1], ['d', 3]]);
});

test('parseD2Range accepts the WASM string and the JS port\'s Range object (its toJSON is that string)', () => {
  const str = 'index,6:0:102-6:23:125';
  assert.deepEqual(parseD2Range(str), { s: 6, e: 6 });
  assert.deepEqual(parseD2Range({ toJSON: () => str, toString: () => '7:1' }), { s: 6, e: 6 });
  assert.equal(parseD2Range(null), null);
});

test('wordDiff: marks only the changed words, as ranges in each text', () => {
  const sl = (s, rs) => rs.map(([a, z]) => s.slice(a, z));
  const a = 'together and why they are shaped';
  const b = 'together, why they are shaped, and which trade-offs we accepted';
  const d = wordDiff(a, b);
  assert.deepEqual(sl(a, d.del), ['and']);
  assert.deepEqual(sl(b, d.add), [',', ', and which trade-offs we accepted']);
  assert.equal(wordDiff('same text', 'same text').del.length + wordDiff('same text', 'same text').add.length, 0);
  assert.deepEqual(sl('a b c', wordDiff('a b c', 'a c').del), ['b']); // pure deletion
  assert.deepEqual(sl('a c d', wordDiff('a c', 'a c d').add), ['d']); // pure insertion
  assert.deepEqual(wordDiff('old words', 'new text').same, 0); // nothing in common: the caller keeps whole-block marks
  const r = wordDiff('call `foo()` now', 'call `bar()` now'); // inline code and punctuation are tokens too
  assert.deepEqual([sl('call `foo()` now', r.del), sl('call `bar()` now', r.add)], [['foo'], ['bar']]);
});

test('diffGroups: groups carry where removed words sit in the new text, and short unchanged runs fold into the change', () => {
  const a = 'fit together and why they are shaped the way they are.';
  const b = 'fit together, why they are shaped the way they are, and which trade-offs we accepted.';
  const sl = (s, r) => (r ? s.slice(r[0], r[1]) : null);
  const g = diffGroups(a, b, 3).groups.map((x) => [sl(a, x.del), sl(b, x.ins), x.at]);
  assert.deepEqual(g, [['and', ',', 12], [null, ', and which trade-offs we accepted', 50]]);
  // an unchanged run shorter than minGap between two changes is folded into one removal and one insertion
  const a2 = 'one two three four five six';
  const b2 = 'one 2 three 4 five six';
  assert.equal(diffGroups(a2, b2, 1).groups.length, 2);
  const f = diffGroups(a2, b2, 3).groups;
  assert.deepEqual(f.map((x) => [sl(a2, x.del), sl(b2, x.ins)]), [['two three four', '2 three 4']]);
  assert.equal(diffGroups('same', 'same').groups.length, 0);
  assert.equal(diffGroups('all new', 'xyz qrs').same, 0); // nothing in common
  const d = diffGroups('keep this', 'keep'); // pure removal: it sits at the end of the new text
  assert.deepEqual(d.groups.map((x) => [sl('keep this', x.del), x.ins, x.at]), [['this', null, 4]]);
});

import { parseSuggestQuery, rankSuggestions, suggestLookup, shortAge } from '../public/lib.js';

test('parseSuggestQuery classifies partial references', () => {
  assert.deepEqual(parseSuggestQuery('#12'), { kind: 'number', number: '12' });
  assert.deepEqual(parseSuggestQuery('12'), { kind: 'number', number: '12' });
  assert.deepEqual(parseSuggestQuery('acme/'), { kind: 'repo', owner: 'acme', repo: '', number: '' });
  assert.deepEqual(parseSuggestQuery('acme/do'), { kind: 'repo', owner: 'acme', repo: 'do', number: '' });
  assert.deepEqual(parseSuggestQuery('acme/docs#'), { kind: 'repo', owner: 'acme', repo: 'docs', number: '' });
  assert.deepEqual(parseSuggestQuery('acme/docs#7'), { kind: 'repo', owner: 'acme', repo: 'docs', number: '7' });
  assert.deepEqual(parseSuggestQuery('https://github.com/acme/docs/pull/7/files'), { kind: 'repo', owner: 'acme', repo: 'docs', number: '7' });
  assert.deepEqual(parseSuggestQuery('github.com/acme/docs/pull/'), { kind: 'repo', owner: 'acme', repo: 'docs', number: '' });
  assert.deepEqual(parseSuggestQuery('docs#7'), { kind: 'name', repo: 'docs', number: '7' });
  assert.deepEqual(parseSuggestQuery('fix the thing'), { kind: 'text', text: 'fix the thing' });
  assert.equal(parseSuggestQuery('  ').kind, 'empty');
});

test('a bare number is ambiguous: every repo\'s match is listed, own/recent PRs first', () => {
  const now = Date.parse('2026-11-22T00:00:00Z');
  const mine = [{ owner: 'a', repo: 'x', number: 11, title: 'A', updatedAt: '2026-11-21T00:00:00Z' }, { owner: 'b', repo: 'y', number: 11, title: 'B', updatedAt: '2026-11-21T00:00:00Z' }, { owner: 'a', repo: 'x', number: 12, title: 'C', updatedAt: '2026-11-21T00:00:00Z' }];
  const recent = [{ owner: 'b', repo: 'y', number: 11, title: 'B' }];
  const r = rankSuggestions('11', [{ items: recent, boost: 25 }, { items: mine, boost: 10 }], now);
  assert.deepEqual(r.map((p) => `${p.owner}/${p.repo}#${p.number}`), ['b/y#11', 'a/x#11']); // recently opened wins the tie; #12 does not match "11"
});

test('rankSuggestions: repo prefixes, titles, a typed ref is always offered, sources are merged', () => {
  const pool = [{ owner: 'brianv0', repo: 'rico', number: 11, title: 'Graphviz port', state: 'OPEN', updatedAt: '2026-11-21T00:00:00Z' }, { owner: 'brianv0', repo: 'formwork', number: 85, title: 'refactor: rename the egress grade to view', updatedAt: '2026-11-21T00:00:00Z' }];
  const ids = (q, ...src) => rankSuggestions(q, src).map((p) => `${p.repo}#${p.number}`);
  assert.deepEqual(ids('brianv0/fo', { items: pool }), ['formwork#85']);
  assert.deepEqual(ids('egress view', { items: pool }), ['formwork#85']);
  assert.deepEqual(ids('rico#1', { items: pool }), ['rico#11']);
  assert.deepEqual(ids('nothing', { items: pool }), []);
  const typed = rankSuggestions('acme/docs#7', [{ items: pool }]);
  assert.deepEqual([typed[0].owner, typed[0].number, typed[0].direct], ['acme', 7, true]); // not in any source, still offered
  const merged = rankSuggestions('rico#11', [{ items: [{ owner: 'brianv0', repo: 'rico', number: 11 }], boost: 25 }, { items: pool }]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].title, 'Graphviz port'); // the richer record fills the recent entry's gaps
  assert.equal(rankSuggestions('', [{ items: pool }]).length, 2);
});

test('suggestLookup asks the server only when the cached pool cannot answer; shortAge', () => {
  assert.equal(suggestLookup('12'), null);
  assert.equal(suggestLookup('rico#'), null);
  // "formwork#47": owners that have a repo of that name come first, then the others seen, most frequent first
  const known = [{ owner: 'Org', repo: 'other' }, { owner: 'org', repo: 'x' }, { owner: 'brianv0', repo: 'formwork' }, { owner: 'z', repo: 'formwork-site' }];
  assert.deepEqual(suggestLookup('formwork#47', known), { name: 'formwork', number: '47', owners: 'brianv0,z,org' });
  assert.deepEqual(suggestLookup('formwork#47'), { name: 'formwork', number: '47', owners: '' }); // the server still tries the viewer's own
  assert.deepEqual(suggestLookup('acme/docs#7'), { repo: 'acme/docs', text: '', number: '7' });
  assert.deepEqual(suggestLookup('acme/'), { owner: 'acme', text: '' });
  assert.deepEqual(suggestLookup('graphviz'), { text: 'graphviz' });
  const now = Date.parse('2026-11-22T12:00:00Z');
  assert.deepEqual(['2026-11-22T11:59:30Z', '2026-11-22T09:00:00Z', '2026-11-19T12:00:00Z', '2026-05-22T12:00:00Z'].map((t) => shortAge(t, now)), ['now', '3h', '3d', '6mo']);
}); 

test('parseCommitRef: commit urls and short forms; a commit inside a PR is the PR', () => {
  const want = { owner: 'acme', repo: 'docs', sha: 'abc1234def' };
  assert.deepEqual(parseCommitRef('https://github.com/acme/docs/commit/abc1234def'), want);
  assert.deepEqual(parseCommitRef('github.com/acme/docs/commit/ABC1234DEF?diff=split#diff-1'), want);
  assert.deepEqual(parseCommitRef('acme/docs@abc1234def'), want);
  assert.deepEqual(parseCommitRef('acme/docs/commit/abc1234def'), want);
  assert.equal(parseCommitRef('https://github.com/acme/docs/pull/7/commits/abc1234def'), null);
  assert.equal(parseCommitRef('acme/docs#7'), null);
  assert.equal(parseCommitRef('acme/docs@abc'), null); // too short to be a sha
  assert.equal(parseCommitRef('../docs@abc1234'), null);
  assert.equal(parseCommitRef('acme/..@abc1234'), null);
});

test('commitPath round-trips through parseCommitPath, and is not a PR path', () => {
  const p = commitPath({ owner: 'acme', repo: 'docs', sha: 'abc1234def' });
  assert.equal(p, '/github.com/acme/docs/commit/abc1234def');
  assert.deepEqual(parseCommitPath(p), { instance: 'github.com', owner: 'acme', repo: 'docs', sha: 'abc1234def' });
  assert.equal(parsePrPath(p), null);
  assert.equal(parseCommitPath('/github.com/acme/docs/7'), null);
  assert.equal(parseCommitPath('/github.com/../docs/commit/abc1234'), null);
});

test('patchPosition / positionLine: diff positions count every line below the first @@, later headers included', () => {
  const patch = ['@@ -1,3 +1,3 @@', ' a', '-old', '+new', ' c', '@@ -10,2 +10,3 @@', ' x', '+y', ' z'].join('\n');
  assert.equal(patchPosition(patch, 1, 'RIGHT'), 1);
  assert.equal(patchPosition(patch, 2, 'LEFT'), 2);
  assert.equal(patchPosition(patch, 2, 'RIGHT'), 3);
  assert.equal(patchPosition(patch, 3, 'RIGHT'), 4);
  assert.equal(patchPosition(patch, 11, 'RIGHT'), 7); // position 5 is the second @@ header
  assert.equal(patchPosition(patch, 10, 'LEFT'), 6); // a context line, by its old number
  assert.equal(patchPosition(patch, 5, 'RIGHT'), null); // outside the diff
  assert.deepEqual(positionLine(patch, 2), { line: 2, side: 'LEFT' });
  assert.deepEqual(positionLine(patch, 7), { line: 11, side: 'RIGHT' });
  assert.equal(positionLine(patch, 5), null);
  assert.equal(positionLine(patch, 0), null);
  assert.equal(positionLine(patch, 99), null);
  for (let pos = 1; pos <= 8; pos++) { const at = positionLine(patch, pos); if (at && at.side === 'RIGHT') assert.equal(patchPosition(patch, at.line, 'RIGHT'), pos); }
});

test('parseQuote reads the line range even when the quote is a fenced block (not findable as prose)', () => {
  const body = buildPrComment({ path: 'docs/arch.md', start: 32, end: 65, quoteMd: '```\nClients: SDK · CLI\n```', body: 'Convert to D2?' });
  const q = parseQuote(body);
  assert.deepEqual({ path: q.path, lines: q.lines, quote: q.quote }, { path: 'docs/arch.md', lines: { start: 32, end: 65 }, quote: null });
  assert.deepEqual(parseQuote('**`a.md` L7**\n\nhi').lines, { start: 7, end: 7 });
});

test('parseBranchRef / parseBranchPath: branch links (slashes allowed), never dot segments; a hex name is a commit', () => {
  assert.deepEqual(parseBranchRef('https://github.com/acme/docs/tree/feature/plan-v2'), { owner: 'acme', repo: 'docs', branch: 'feature/plan-v2' });
  assert.deepEqual(parseBranchRef('github.com/acme/docs/tree/main?x=1'), { owner: 'acme', repo: 'docs', branch: 'main' });
  assert.deepEqual(parseBranchRef('acme/docs@release/v1.2'), { owner: 'acme', repo: 'docs', branch: 'release/v1.2' });
  assert.deepEqual(parseBranchRef('acme/docs/tree/main'), { owner: 'acme', repo: 'docs', branch: 'main' });
  for (const bad of ['acme/docs@../x', 'acme/docs@a/../b', 'acme/docs@-x', 'acme/docs@a//b', 'acme/docs@x.lock', 'acme/docs@.hidden', 'acme/docs#7', '../docs@main']) assert.equal(parseBranchRef(bad), null, bad);
  assert.ok(parseCommitRef('acme/docs@abc1234')); // checked first by the caller: hex reads as a commit
  assert.deepEqual(parseBranchPath('/github.com/acme/docs/tree/feature/plan-v2'), { instance: 'github.com', owner: 'acme', repo: 'docs', branch: 'feature/plan-v2' });
  assert.equal(parseBranchPath('/github.com/acme/docs/tree/a/../b'), null);
  assert.equal(parseBranchPath('/github.com/acme/docs/7'), null);
});

test('commitMessageParts splits the body from trailing "Key: value" trailers and reads co-authors', () => {
  const m = commitMessageParts('Body line one.\n\nNote: not a trailer, it is followed by text.\nMore.\n\nCo-authored-by: Carol <carol@x.org>\nCo-authored-by: Dan\nSigned-off-by: Bob <b@x.org>\n');
  assert.equal(m.body, 'Body line one.\n\nNote: not a trailer, it is followed by text.\nMore.');
  assert.deepEqual(m.coAuthors, [{ name: 'Carol', email: 'carol@x.org' }, { name: 'Dan', email: '' }]);
  assert.deepEqual(m.trailers.map((t) => t.key), ['Co-authored-by', 'Co-authored-by', 'Signed-off-by']);
  assert.deepEqual(commitMessageParts('Fixes: everything'), { body: 'Fixes: everything', coAuthors: [], trailers: [] }); // no blank line: body, not trailers
  assert.deepEqual(commitMessageParts(''), { body: '', coAuthors: [], trailers: [] });
});

test('parseTrailers reads the trailer blocks that say who or what helped, case-insensitively, across a squash body', () => {
  assert.deepEqual(parseTrailers('Subject\n\nBody text.\n\nco-authored-by: Claude <noreply@anthropic.com>\nClaude-Session: https://claude.ai/code/session_1\nReviewed-by: Someone <s@x>'), [
    { key: 'Co-Authored-By', value: 'Claude <noreply@anthropic.com>' },
    { key: 'Claude-Session', value: 'https://claude.ai/code/session_1' },
  ]);
  const squash = 'Add login (#4)\n\n* first\n\nCo-authored-by: A <a@x>\n\n* second\n\nASSISTED-BY: Copilot\nSigned-off-by: B <b@x>';
  assert.deepEqual(parseTrailers(squash).map((t) => t.key), ['Co-Authored-By', 'Assisted-by', 'Signed-off-by']);
  assert.deepEqual(parseTrailers('Just a subject'), []);
  assert.deepEqual(parseTrailers('Fix: it\n\nNote: this is prose, not a trailer\nand it goes on'), []); // a paragraph with a prose line is not a block
  assert.deepEqual(parseTrailers(''), []);
});

test('buildReceipt: counts only what is true, in fixed line formats', () => {
  const step = (id, label, path, o = {}) => ({ id, label, path, sub: '', ref: false, ...o });
  const steps = [step('a', 'Spec', 'spec.md'), step('b', 'Plan', 'plan.md'), step('c', 'Tasks', 'tasks.md'), step('r', 'Constitution', 'c.md', { ref: true })];
  const out = buildReceipt(steps, { a: 'ok', b: 'changes' }, new Set(['spec.md', 'plan.md']), [{ state: 'answered' }, { state: 'answered' }, { state: 'open' }],
    [{ filename: 'plan.md', status: 'modified' }, { filename: 'api.yaml', status: 'added' }, { filename: 'old.ts', status: 'removed' }], { head: 'abc1234def', flowName: 'Spec Kit', opened: new Set(['a', 'b']), reviewable: new Set(['spec.md', 'plan.md', 'tasks.md']) });
  assert.equal(out, [
    '**Reviewed with Rico** (head abc1234, Spec Kit flow)',
    '- Spec: looks right',
    '- Plan: needs changes',
    '- Tasks: not reviewed',
    '- Files viewed: 2 of 3',
    '- Never opened: Tasks',
    '- Open questions: 2 answered, 1 open',
    '- Not shown in Rico: 1 other file (api.yaml)',
  ].join('\n'));
  assert.equal(buildReceipt([], {}, new Set()), '');
  assert.equal(buildReceipt([step('a', 'Spec', 'spec.md')]).split('\n').length, 3); // title, the step, files viewed: no questions, no other files
  const many = Array.from({ length: 14 }, (_, i) => step(`s${i}`, `Step ${i}`, `f${i}.md`));
  assert.match(buildReceipt(many, { s0: 'ok' }).split('\n')[13], /^- and 2 more steps \(2 not reviewed\)$/);
  assert.equal(buildReceipt([step('p', 'notes.md', 'docs/notes.md', { source: 'plain', sub: 'docs' })]).split('\n')[1], '- docs/notes.md: not reviewed');
  assert.equal(buildReceipt([{ ...step('i', 'New rules (1)', 'a/AGENTS.md', { source: 'instructions', kind: 'section' }), sub: 'AGENTS.md' }]).split('\n')[1], '- New rules (1) · AGENTS.md: not reviewed');
});

test('agentSignals: lists what was found and never claims a human wrote it', () => {
  const pr = { headRef: 'claude/login-spec', author: 'brian', authorType: 'User', commitList: [
    { authorType: 'User', trailers: [{ key: 'Co-Authored-By', value: 'Claude <noreply@anthropic.com>' }, { key: 'Claude-Session', value: 'https://claude.ai/code/session_1' }] },
    { authorType: 'User', trailers: [{ key: 'Signed-off-by', value: 'Brian <b@x>' }] },
  ] };
  const s = agentSignals(pr);
  assert.deepEqual(s.found, ['branch claude/login-spec', '1 of 2 commits co-authored by an AI tool']);
  assert.equal(s.link, 'https://claude.ai/code/session_1');
  assert.deepEqual(agentSignals({ headRef: 'fix-typo', author: 'a', authorType: 'User', commitList: [] }), { found: [], link: '' });
  assert.deepEqual(agentSignals({ kind: 'commit' }), { found: [], link: '' });
  assert.equal(agentSignals({ headRef: 'x', author: 'dependabot[bot]', authorType: 'Bot', commitList: [] }).found[0], 'opened by the bot dependabot[bot]');
});

test('buildReceipt: when nothing was opened it says so once, not by listing every step', () => {
  const st = (id) => ({ id, label: id, path: `${id}.md`, sub: '', ref: false });
  assert.match(buildReceipt([st('a'), st('b'), st('c')], {}, new Set(), [], [], { opened: new Set() }), /\n- Never opened: all 3 steps$/);
  assert.match(buildReceipt([st('a'), st('b')], {}, new Set(), [], [], { opened: new Set(['a']) }), /\n- Never opened: b$/);
});

test('buildReceipt: with no verdict given on a long flow, one line says so instead of a wall of "not reviewed"', () => {
  const st = (id) => ({ id, label: id, path: `${id}.md`, sub: '', ref: false });
  const steps = ['a', 'b', 'c', 'd', 'e'].map(st);
  assert.equal(buildReceipt(steps, {}, new Set(['a.md']), [], [], { head: 'abc1234', opened: new Set(['a']) }), '**Reviewed with Rico** (head abc1234)\n- No verdicts given (5 steps)\n- Files viewed: 1 of 5\n- Never opened: 4 of 5 steps');
  assert.match(buildReceipt(steps, { a: 'ok' }, new Set(), [], [], {}), /\n- a: looks right\n- b: not reviewed\n/);
});

test('removalPlan: a similar block on the other side of an unchanged one is not its replacement, whichever comes first', () => {
  // old: B, A, C   new: A' (reworded A), B, C
  const rows = [{ type: 'hunk', newStart: 1 }, { type: 'add', new: 1 }, { type: 'add', new: 2 }, { type: 'ctx', old: 1, new: 3 }, { type: 'ctx', old: 2, new: 4 }, { type: 'del', old: 3 }, { type: 'del', old: 4 }, { type: 'ctx', old: 5, new: 5 }];
  const P = (s) => ({ s, e: s, tag: 'P', chain: '' });
  const plan = removalPlan(rows, [P(1), P(3), P(5)], [P(1), P(3), P(5)], [[1, 0]]);
  assert.deepEqual(plan.groups, [{ old: [1], before: 2, prev: 1, afterNew: 4 }]); // after B, where it was
});

test('proposalOld / findLines: an edit suggested outside the diff is found again after the file moved on', async () => {
  const { proposalOld, findLines } = await import('../public/lib.js');
  const body = '**`a.md` L3–4**\n\nA note.\n\n' + proposalBody(['keep me', 'old line'], 'keep me\nnew line');
  assert.deepEqual(proposalOld(body), ['keep me', 'old line']);
  assert.equal(proposalOld('no diff here'), null);
  assert.equal(proposalOld('```diff\n@@ -1 +1 @@\n-a\n+b\n```'), null); // a real patch, not ours
  const file = ['x', 'keep me', 'old line', 'y', 'keep me', 'old line'];
  assert.equal(findLines(file, ['keep me', 'old line'], 3), 2); // the nearest of two
  assert.equal(findLines(file, ['keep me', 'old line'], 6), 5);
  assert.equal(findLines(file, ['gone'], 1), 0);
});

test('proposalNew: the lines as an out-of-diff edit proposed them, to tell an applied edit from lost text', async () => {
  const { proposalNew } = await import('../public/lib.js');
  assert.deepEqual(proposalNew(proposalBody(['keep me', 'old line'], 'keep me\nnew line')), ['keep me', 'new line']);
  assert.equal(proposalNew('plain'), null);
});

// ---------- links whose target changed ----------
const show = (parts) => parts.map((p) => (p.k === '=' ? p.t : p.k === '-' ? `[-${p.t}]` : `{+${p.t}}`)).join('');

test('urlDiff: only the changed segments are marked; the rest of the URL stays plain', () => {
  assert.equal(show(urlDiff('https://docs.example.com/v1/setup', 'https://docs.example.com/v2/setup')), 'https://docs.example.com/[-v1]{+v2}/setup');
  assert.equal(show(urlDiff('https://wiki.example.com/arch', 'https://wiki.example.com/arch-2026')), 'https://wiki.example.com/arch{+-2026}'); // an addition, not a replacement
  assert.equal(show(urlDiff('https://x.io/runbooks/2025/incident-response-v3.md', 'https://x.io/runbooks/2026/incident-response-v4.md')), 'https://x.io/runbooks/[-2025]{+2026}/incident-response-[-v3]{+v4}.md');
  assert.equal(show(urlDiff('https://a.example.com/x', 'https://a.example.com/x')), 'https://a.example.com/x');
});

test('urlDiff: two unrelated URLs read as one removal and one insertion, not a scatter of matching slashes and dots', () => {
  const d = urlDiff('https://chat.example.com/support-old', 'https://docs.other.org/help/payments');
  assert.equal(show(d), 'https://[-chat.example.com/support-old]{+docs.other.org/help/payments}');
  // the parts always rebuild both URLs
  const rebuild = (parts, k) => parts.filter((p) => p.k === '=' || p.k === k).map((p) => p.t).join('');
  for (const [a, b] of [['https://a/b/c', 'https://a/x/c'], ['http://e.com', 'https://e.com/'], ['', 'https://n.io'], ['mailto:a@b.c', 'mailto:a@d.c']]) {
    const p = urlDiff(a, b);
    assert.equal(rebuild(p, '-'), a);
    assert.equal(rebuild(p, '+'), b);
  }
});

test('urlDiff: a very long URL does not cost a quadratic table', () => {
  const a = 'https://e.com/' + 'a/'.repeat(3000);
  const b = 'https://e.com/' + 'b/'.repeat(3000);
  const t = Date.now();
  const p = urlDiff(a, b);
  assert.ok(Date.now() - t < 200);
  assert.equal(p.filter((x) => x.k !== '+').map((x) => x.t).join(''), a);
  assert.equal(p.filter((x) => x.k !== '-').map((x) => x.t).join(''), b);
  assert.equal(p.filter((x) => x.k === '-').length, 1); // one removal, one insertion
});

test('linkChanges: a link with the same text and another target is changed; the same target is not', () => {
  const o = [{ text: 'setup guide', href: 'https://e.com/v1' }, { text: 'docs', href: 'https://e.com/docs' }];
  const n = [{ text: 'setup guide', href: 'https://e.com/v2' }, { text: 'docs', href: 'https://e.com/docs' }];
  assert.deepEqual(linkChanges(o, n, 'See the setup guide and the docs.'), [{ i: 0, old: 'https://e.com/v1' }]);
  assert.deepEqual(linkChanges(o, o, ''), []);
});

test('linkChanges: a link put around words that were already there is added; a link on new words is the word diff\'s to show', () => {
  const n = [{ text: 'rollback plan', href: 'https://e.com/rb' }, { text: 'brand new', href: 'https://e.com/n' }];
  assert.deepEqual(linkChanges([], n, 'Read the notes and the rollback plan first.'), [{ i: 0, old: null }]);
});

test('linkChanges: the same link text twice pairs in order; whitespace in the text does not matter', () => {
  const o = [{ text: 'here', href: 'https://e.com/1' }, { text: 'here', href: 'https://e.com/2' }];
  const n = [{ text: 'here', href: 'https://e.com/1' }, { text: ' here\n', href: 'https://e.com/3' }];
  assert.deepEqual(linkChanges(o, n, 'here and here'), [{ i: 1, old: 'https://e.com/2' }]);
});

test('codeDiff: an edited code block as one line diff, with the words that changed in a line that was only edited', () => {
  const kinds = (ops) => ops.map((o) => o.type[0] + (o.old ?? '') + '/' + (o.new ?? '')).join(' ');
  // one line of five changed: the old line, then the new one, each with the one word that differs
  const a = ['django-locallibrary-tutorial/   # top level folder', '  catalog/', '  templates/'];
  const b = ['django_local_library/   # top level folder', '  catalog/', '  templates/'];
  const d = codeDiff(a, b);
  assert.equal(kinds(d), 'd0/ a/0 c1/1 c2/2');
  assert.deepEqual([d[0].marks, d[1].marks], [[[0, 28]], [[0, 20]]]);
  assert.equal(a[0].slice(0, 28), 'django-locallibrary-tutorial');
  assert.equal(b[0].slice(0, 20), 'django_local_library');
  // the two are tied together, so they can be drawn as one line: the removed word, and where in the new line it was
  assert.deepEqual([d[0].by, d[1].of, d[1].gone], [0, 0, [{ at: 0, text: 'django-locallibrary-tutorial' }]]);
  // a word that went with nothing in its place takes the space that set it apart: after it, or before it at the end of a line
  assert.deepEqual(codeDiff(['run --fast now', 'x'], ['run now', 'x'])[1].gone, [{ at: 4, text: '--fast ' }]);
  assert.deepEqual(codeDiff(['run now --fast', 'x'], ['run now', 'x'])[1].gone, [{ at: 7, text: ' --fast' }]);
  // removals of a change come before its additions, pair by pair; a third added line has no old line to compare with
  const e = codeDiff(['x = 1', 'y = 2', 'end'], ['x = 10', 'y = 20', 'z = 30', 'end']);
  assert.equal(kinds(e), 'd0/ d1/ a/0 a/1 a/2 c2/3');
  assert.deepEqual(e.map((o) => !!o.marks), [true, true, true, true, false, false]);
  // lines only added, lines only removed (a blank one too)
  assert.equal(kinds(codeDiff(['a', 'b'], ['a', 'b', 'c'])), 'c0/0 c1/1 a/2');
  assert.equal(kinds(codeDiff(['a', '', 'b'], ['a', 'b'])), 'c0/0 d1/ c2/1');
  // a line replaced by an unrelated one, among lines that stayed: no marks, it is all of the line
  const f = codeDiff(['keep', 'print("old")', 'keep too'], ['keep', 'import antigravity', 'keep too']);
  assert.equal(kinds(f), 'c0/0 d1/ a/1 c2/2');
  assert.equal(f[1].marks, undefined);
  // only the spacing of a line changed: the same line, with nothing to mark in it
  assert.deepEqual(codeDiff(['if x:', '  go()'], ['if x:', '    go()']).map((o) => o.marks), [undefined, [], []]);
  assert.deepEqual(codeDiff(['if x:', '  go()'], ['if x:', '    go()']).map((o) => o.of ?? o.by), [undefined, undefined, undefined]); // no word to show in one line: two rows
  // not one block, edited: the same code; a rewrite (brackets in common are not a line in common); only a blank line survived
  assert.equal(codeDiff(['a', 'b'], ['a', 'b']), null);
  assert.equal(codeDiff(['print("old")'], ['import antigravity']), null);
  assert.equal(codeDiff(['old();'], ['fresh();']), null);
  assert.equal(codeDiff(['one', '', 'two'], ['three', '', 'four']), null);
  // a one-line block whose line was edited is still that block
  assert.equal(kinds(codeDiff(['npm install rico'], ['npm install --save rico'])), 'd0/ a/0');
  // a small edit in a very large block is found from its ends; two large unrelated blocks are not compared at all
  const big = Array.from({ length: 5000 }, (_, i) => `line ${i}`);
  const big2 = big.slice();
  big2[2500] = 'line changed';
  const g = codeDiff(big, big2);
  assert.equal(g.length, 5001);
  assert.deepEqual(g.filter((o) => o.type !== 'ctx').map((o) => [o.type, o.old, o.new]), [['del', 2500, null], ['add', null, 2500]]);
  assert.equal(codeDiff(big.map((l) => 'a' + l), big.map((l) => 'b' + l)), null);
});
test('diffLines: only lines the diff really changes get the sign; text that moved or sits inside the change is context', () => {
  const lines = ['or with `mamba`:', '', '```', 'mamba install ndarray', '```'];
  assert.equal(diffLines(lines, 1, 5, '-', (n) => n === 1), '- or with `mamba`:\n  \n  ```\n  mamba install ndarray\n  ```');
  assert.equal(diffLines(lines, 4, 4, '+', () => true), '+ mamba install ndarray');
  assert.equal(diffLines(lines, 3, 5, '-', () => false), '  ```\n  mamba install ndarray\n  ```');
});

test('mixedSpan: a thread from one side of the diff to the other covers the rows between its ends', () => {
  const rows = parsePatchRows(['@@ -2,9 +2,8 @@', ' ', ' Intro.', ' ', '-Gone paragraph.', '-', ' - keep one', '-- removed item', ' - keep two', '+- added item', ' ', '-Old words.', '+New words.'].join('\n'));
  // old: 2 '', 3 Intro, 4 '', 5 Gone, 6 '', 7 keep one, 8 removed item, 9 keep two, 10 '', 11 Old words   new: 5 keep one, 6 keep two, 7 added item, 8 '', 9 New words
  assert.deepEqual(mixedSpan(rows, { side: 'LEFT', line: 5 }, { side: 'RIGHT', line: 7 }), { old: [5, 6, 8], new: [5, 6, 7] });
  assert.deepEqual(mixedSpan(rows, { side: 'RIGHT', line: 7 }, { side: 'LEFT', line: 11 }), { old: [11], new: [7, 8] });
  // an unchanged line can be named by either number
  assert.deepEqual(mixedSpan(rows, { side: 'LEFT', line: 7 }, { side: 'RIGHT', line: 7 }), { old: [8], new: [5, 6, 7] });
  // not in diff order (GitHub refuses it), or an end that is not in the diff: nothing to read
  assert.equal(mixedSpan(rows, { side: 'RIGHT', line: 7 }, { side: 'LEFT', line: 5 }), null);
  assert.equal(mixedSpan(rows, { side: 'LEFT', line: 40 }, { side: 'RIGHT', line: 7 }), null);
  assert.equal(mixedSpan(rows, { side: 'RIGHT', line: 9 }, { side: 'LEFT', line: 11 }), null); // "New words." comes after "Old words."
  assert.equal(mixedSpan(rows, { side: 'RIGHT', line: 7 }, { side: 'RIGHT', line: 5 }), null);
});

import { imageChanges, pixelDiff } from '../public/lib.js';
test('imageChanges: images pair by alt text, then by order; a new address or a new image is a change', () => {
  const I = (alt, src) => ({ alt, src });
  assert.deepEqual(imageChanges([I('Flow', 'a.png')], [I('Flow', 'b.png')]), [{ i: 0, old: 0 }]);
  assert.deepEqual(imageChanges([I('Flow', 'a.png')], [I('Flow', 'a.png')]), []);
  // reordered: alt text keeps each with its own old self, so a swap is no change
  assert.deepEqual(imageChanges([I('A', 'a.png'), I('B', 'b.png')], [I('B', 'b.png'), I('A', 'a.png')]), []);
  // no alt text: by order among the rest
  assert.deepEqual(imageChanges([I('', 'x.png'), I('Logo', 'l.png')], [I('Logo', 'l.png'), I('', 'y.png')]), [{ i: 1, old: 0 }]);
  // one more than before: the extra one is new
  assert.deepEqual(imageChanges([I('A', 'a.png')], [I('A', 'a.png'), I('B', 'b.png')]), [{ i: 1, old: null }]);
  // renamed alt text, same order: paired by order, the address compared
  assert.deepEqual(imageChanges([I('Old caption', 'a.png')], [I('New caption', 'a.png')]), []);
});

test('pixelDiff: a pixel changed when a channel moved by more than the tolerance', () => {
  const px = (...rgba) => Uint8ClampedArray.from(rgba);
  assert.deepEqual(pixelDiff(px(0, 0, 0, 255, 10, 10, 10, 255), px(0, 0, 0, 255, 10, 10, 10, 255)), { changed: 0, total: 2 });
  assert.deepEqual(pixelDiff(px(0, 0, 0, 255, 10, 10, 10, 255), px(20, 0, 0, 255, 10, 10, 200, 255)), { changed: 1, total: 2 }); // 20 is within 24
  assert.deepEqual(pixelDiff(px(0, 0, 0, 255), px(0, 0, 0, 0)), { changed: 1, total: 1 }); // transparency counts
  assert.deepEqual(pixelDiff(px(0, 0, 0, 255), px(5, 0, 0, 255), 0), { changed: 1, total: 1 });
});

// GitHub's ids for the headings of test/fixtures/slugs.md, read from GitHub's own rendering of it (slugs.github.html), against
// the heading's text as Rico's page has it (a formula's source; `:tada:` as written, which is what GitHub's id is made from).
test('githubSlug and uniqueSlug give the ids GitHub gave the headings of slugs.md', () => {
  const html = fs.readFileSync(new URL('./fixtures/slugs.github.html', import.meta.url), 'utf8');
  const ids = [...html.matchAll(/<a id="user-content-([^"]*)" class="anchor"/g)].map((m) => m[1]);
  const texts = ['Heading ids, as GitHub makes them', 'Q&A', 'Plugs & sockets', 'Two  spaces', 'Setup', 'Setup', 'setup-1', 'Setup',
    'The $x$ value', 'The $`y`$ value', 'Ärger und Öl', 'Привет non-latin 你好', 'Emoji :tada: here 🎉', 'code and em and link',
    'Foo_bar-baz.qux (1)', 'Tab\there', 'Image  after', 'Inline html and  comment', 'Entity & © A', 'Café', 'İstanbul ΣΑΣ ǅ',
    '‿connector‿ —dash– ½ ① ²', 'über-größe', 'Trailing hashes', '-', 'Escaped # hash and *star*', 'struck and bold',
    'With a name inside', 'A ref link here', 'Inside details', 'Raw HTML heading', 'Raw with id', 'Raw with name'];
  assert.equal(ids.length, texts.length);
  const seen = new Map();
  assert.deepEqual(texts.map((t) => uniqueSlug(seen, githubSlug(t))), ids);
});

test('githubSlug: one dash for each space, punctuation and symbols dropped, letters lowercased one by one', () => {
  assert.equal(githubSlug('Plugs & sockets'), 'plugs--sockets');
  assert.equal(githubSlug('Q&A'), 'qa');
  assert.equal(githubSlug('ΣΑΣ'), 'σασ'); // (String#toLowerCase would end it with ς)
  assert.equal(githubSlug('Step ½ ①'), 'step--'); // digits that are not decimal digits are dropped too
  assert.equal(githubSlug(' Padded '), '-padded-'); // raw HTML can have spaces at the ends: GitHub keeps them
});

test('uniqueSlug numbers repeats and steps over a number a heading already has', () => {
  const seen = new Map();
  assert.deepEqual(['a', 'a', 'a-1', 'a', 'a-2', 'b'].map((s) => uniqueSlug(seen, s)), ['a', 'a-1', 'a-1-1', 'a-2', 'a-2-1', 'b']);
});

test('decodeFragment and fragmentNames: decoded, and without GitHub\'s user-content- prefix', () => {
  assert.equal(decodeFragment('#%C3%A4rger-und-%C3%B6l'), 'ärger-und-öl');
  assert.equal(decodeFragment('#100%'), '100%'); // does not decode: as written
  assert.equal(decodeFragment(''), '');
  assert.deepEqual(fragmentNames('setup'), ['setup']);
  assert.deepEqual(fragmentNames('user-content-fn-1'), ['user-content-fn-1', 'fn-1']);
  assert.deepEqual(fragmentNames('User-Content-Caps'), ['User-Content-Caps', 'Caps']);
  assert.deepEqual(fragmentNames('user-content-'), ['user-content-']); // nothing after it: the name is what is written
});

test('pickTarget: exact before ignoring case, the file as it is before removed text, nothing for an empty name', () => {
  const t = [{ names: ['setup'], away: true }, { names: ['Setup'] }, { names: ['setup', 'other'] }, { names: [''] }];
  assert.equal(pickTarget(['setup'], t), 2); // exact, and not removed
  assert.equal(pickTarget(['Setup'], t), 1);
  assert.equal(pickTarget(['SETUP'], t), 1); // ignoring case: the first one still there
  assert.equal(pickTarget(['other'], t), 2);
  assert.equal(pickTarget(['user-content-setup', 'setup'], t), 2); // the second name, exactly, before the first ignoring case
  assert.equal(pickTarget(['gone'], [{ names: ['gone'], away: true }]), 0); // only in removed text: still found
  assert.equal(pickTarget([''], t), -1);
  assert.equal(pickTarget(['nowhere'], t), -1);
});

test('srcWords: a footnote\'s [^label]: is no word of its text', () => {
  assert.equal(srcWords('[^1]: The first footnote.'), 3);
  assert.equal(srcWords('   [^note]: Named.'), 1);
  assert.equal(srcWords('A claim.[^1] Another.'), 3); // a reference is part of the word it follows
});

import { inlineCode } from '../public/lib.js';
test('formatQuote: part of a line of code is quoted inline, in a blockquote with the prose around it', () => {
  assert.equal(formatQuote([{ kind: 'code', lang: 'python', text: 'read_csv', inline: true }]), '> `read_csv`');
  assert.equal(formatQuote([{ kind: 'text', text: 'Before.' }, { kind: 'code', lang: 'js', text: 'a = 1', inline: true }]), '> Before.\n>\n> `a = 1`');
  assert.equal(plainQuote([{ kind: 'code', text: 'read_csv', inline: true }]), 'read_csv');
});
test('inlineCode: a run of backticks longer than any inside, padded where the code starts or ends with one', () => {
  assert.equal(inlineCode('x'), '`x`');
  assert.equal(inlineCode('a `b` c'), '``a `b` c``');
  assert.equal(inlineCode('`x'), '`` `x ``');
  assert.equal(inlineCode('a\n  b'), '`a b`');
});
test('pickQuote: a short quote that is in a paragraph more than once is the one on the line the comment is on, as a whole word', () => {
  // Shaped like quiver#6 README L195: the line starts with "A2", ends with the word "A", and a later line starts with "A" too.
  const lines = [
    'A2 node health: built. States are active, quarantined and left. A',
    'node that stops reporting is suspect, and a node that has left is gone.',
    'A start the leader sent is taken back.',
  ];
  const hay = lines.join('\n'); // as the page draws the paragraph
  const block = { s: 1, e: 3 };
  const total = wordCount(hay);
  assert.equal(findQuotes(hay, 'A').length, 3);
  assert.equal(findQuote(hay, 'A').start, 0, 'the first match is the "A" of "A2": the bug');
  const on = (line, q) => { const m = pickQuote(hay, q, lineWordSpan(lines, block, line, total)); return [hay.slice(0, m.start).split('\n').length, hay.slice(m.start, m.end), hay[m.end] || '']; };
  assert.deepEqual(on(1, 'A'), [1, 'A', '\n'], 'L1: the word "A" that ends the line, not "A2"');
  assert.deepEqual(on(3, 'A'), [3, 'A', ' ']);
  assert.deepEqual(on(1, 'left'), [1, 'left', '.']);
  assert.deepEqual(on(2, 'left'), [2, 'left', ' ']);
  assert.deepEqual(on(2, 'node'), [2, 'node', ' '], 'not the "node" on line 1');
  // the line's words: the page and the source count the same; when they do not, there is no telling, and no span
  assert.deepEqual(lineWordSpan(lines, block, 2, total), { from: 11, to: 25 });
  assert.equal(lineWordSpan(lines, block, 2, total + 1), null);
  assert.equal(lineWordSpan(lines, block, 4, total), null);
  // no span: the first whole-word match; one match: that one
  assert.equal(hay.slice(0, pickQuote(hay, 'A', null).start).split('\n').length, 1);
  assert.equal(pickQuote(hay, 'A', null).start, lines[0].length - 1);
  assert.deepEqual(pickQuote(hay, 'gone', null), findQuote(hay, 'gone'));
  assert.equal(pickQuote(hay, 'purple', null), null);
});

test('findQuote: a quote that is all inline code is looked for as the code', () => {
  const hay = 'orders = pd.read_csv("x.csv")';
  assert.deepEqual(findQuote(hay, '`read_csv`'), { start: 12, end: 20 });
  assert.deepEqual(findQuote('a `b` c', '``a `b` c``'), { start: 0, end: 7 });
  assert.equal(findQuote(hay, '`read_csv` and `x`'), null); // two pieces of code with prose between: not one piece of code
});

import { splitDiff } from '../public/lib.js';
test('splitDiff: a whole diff as each file\'s patch, the way the files list gives one', () => {
  const diff = [
    'diff --git a/docs/a.md b/docs/a.md', 'index 1111111..2222222 100644', '--- a/docs/a.md', '+++ b/docs/a.md',
    '@@ -1,2 +1,2 @@', ' same', '-old', '+new',
    'diff --git a/gone.md b/gone.md', 'deleted file mode 100644', 'index 1111111..0000000', '--- a/gone.md', '+++ /dev/null', '@@ -1 +0,0 @@', '-bye',
    'diff --git a/pic.png b/pic.png', 'index 1111111..2222222 100644', 'Binary files a/pic.png and b/pic.png differ',
    'diff --git "a/caf\\303\\251 notes.md" "b/caf\\303\\251 notes.md"', 'index 1111111..2222222 100644', '--- "a/caf\\303\\251 notes.md"', '+++ "b/caf\\303\\251 notes.md"', '@@ -1 +1 @@', '-x', '+y', '\\ No newline at end of file',
    'diff --git a/with space.md b/with space.md', '--- a/with space.md\t', '+++ b/with space.md\t', '@@ -1 +1 @@', '-p', '+q', '',
  ].join('\n');
  const got = splitDiff(diff);
  assert.deepEqual([...got.keys()], ['docs/a.md', 'gone.md', 'café notes.md', 'with space.md']); // the picture has no hunks
  assert.equal(got.get('docs/a.md'), '@@ -1,2 +1,2 @@\n same\n-old\n+new');
  assert.equal(got.get('gone.md'), '@@ -1 +0,0 @@\n-bye');
  assert.equal(got.get('café notes.md'), '@@ -1 +1 @@\n-x\n+y\n\\ No newline at end of file');
  assert.equal(got.get('with space.md'), '@@ -1 +1 @@\n-p\n+q');
  assert.equal(splitDiff('').size, 0);
});

import { entryDocs } from '../public/lib.js';
test('entryDocs: the readme first, then a book\'s contents and a site\'s home page; the root, then docs/, then mdBook\'s src/', () => {
  assert.deepEqual(entryDocs(['docs/index.md', 'index.html', 'guide/README.md', 'SUMMARY.md', 'src/SUMMARY.md', 'README.md', 'docs/README.md', 'notes.md', 'docs/a/index.md']),
    ['README.md', 'SUMMARY.md', 'index.html', 'docs/README.md', 'docs/index.md', 'src/SUMMARY.md']);
  assert.deepEqual(entryDocs(['readme.adoc', 'Index.MD', 'summary.md']), ['readme.adoc', 'summary.md', 'Index.MD']); // any capitals
  assert.deepEqual(entryDocs(['docs/guide/setup.md', 'CHANGELOG.md', 'src/x/SUMMARY.md']), []);
  // GitHub's home page shows .github/README.md in place of the root's: it comes first; nothing else in .github/ is a start
  assert.deepEqual(entryDocs(['README.md', '.github/README.md', '.github/index.md', '.github/ISSUE_TEMPLATE/README.md']), ['.github/README.md', 'README.md']);
});

import { folderPlan, folderListing, bookPath, isEntryName } from '../public/lib.js';
test('folderPlan: the folder\'s readme, then its documents, then one folder down (breadth first, GitHub\'s order), within the limits', () => {
  const d = (path, size = 10) => ({ path, size });
  const docs = [d('docs/guide/README.md'), d('docs/guide/b.md'), d('docs/guide/A.md'), d('docs/guide/x/deep.md'), d('docs/guide/a/one.md'), d('docs/guide/a/z/far.md'), d('docs/other.md'), d('docs/guidebook.md')];
  assert.deepEqual(folderPlan(docs, 'docs/guide'), { paths: ['docs/guide/README.md', 'docs/guide/A.md', 'docs/guide/b.md', 'docs/guide/a/one.md', 'docs/guide/x/deep.md', 'docs/guide/a/z/far.md'], more: 0 });
  // the limits: files, bytes in all (it stops there: what follows is "more"), and a file too big by itself is passed over
  assert.deepEqual(folderPlan(docs, 'docs/guide', { files: 3, bytes: 1e6, fileBytes: 1e6 }), { paths: ['docs/guide/README.md', 'docs/guide/A.md', 'docs/guide/b.md'], more: 3 });
  assert.deepEqual(folderPlan(docs, 'docs/guide', { files: 25, bytes: 35, fileBytes: 1e6 }), { paths: ['docs/guide/README.md', 'docs/guide/A.md', 'docs/guide/b.md'], more: 3 });
  const big = [d('README.md'), d('huge.md', 5e6), d('small.md'), d('docs/a.md')];
  assert.deepEqual(folderPlan(big, ''), { paths: ['README.md', 'small.md', 'docs/a.md'], more: 1 }); // (the root: the whole repository, level by level)
  // a folder with no readme starts with its own documents; one with none, a folder down
  assert.deepEqual(folderPlan(docs, 'docs/guide/a'), { paths: ['docs/guide/a/one.md', 'docs/guide/a/z/far.md'], more: 0 });
  assert.deepEqual(folderPlan(docs, 'nowhere'), { paths: [], more: 0 });
  assert.ok(isEntryName('docs/guide/README.md') && isEntryName('a/index.html') && isEntryName('SUMMARY.md') && !isEntryName('docs/guide/setup.md') && !isEntryName('docs/readme/notes.md'));
});
test('folderListing: a folder\'s folders, then its documents, by name as GitHub lists them; bookPath: GitHub\'s address', () => {
  const paths = ['README.md', 'docs/b.md', 'docs/A.md', 'docs/guide/x.md', 'docs/api/deep/y.md', 'docsite/z.md'];
  assert.deepEqual(folderListing(paths, 'docs'), { dirs: ['docs/api', 'docs/guide'], files: ['docs/A.md', 'docs/b.md'], all: 4 });
  assert.deepEqual(folderListing(paths, ''), { dirs: ['docs', 'docsite'], files: ['README.md'], all: 6 });
  assert.deepEqual(folderListing(paths, 'none'), { dirs: [], files: [], all: 0 });
  const b = { owner: 'o', repo: 'r', branch: 'feat/x' };
  assert.equal(bookPath(b), '/github.com/o/r/tree/feat/x');
  assert.equal(bookPath(b, { dir: 'docs/my guide' }), '/github.com/o/r/tree/feat/x/docs/my%20guide');
  assert.equal(bookPath(b, { file: 'docs/a#b.md' }), '/github.com/o/r/blob/feat/x/docs/a%23b.md');
});

import { parseRepoLink, parseRepoPath, repoLinkPath, folderEntry, barePath, prPath } from '../public/lib.js';
test('parseRepoLink: a repository, folder, file or branch history, as github.com links them; the branch and path stay together', () => {
  assert.deepEqual(parseRepoLink('https://github.com/o/r/tree/main/docs'), { owner: 'o', repo: 'r', kind: 'tree', rest: 'main/docs', hash: '' });
  assert.deepEqual(parseRepoLink('https://github.com/o/r/blob/feat/x/a%20b.md?plain=1#L3-L5'), { owner: 'o', repo: 'r', kind: 'blob', rest: 'feat/x/a b.md', hash: '#L3-L5' });
  assert.deepEqual(parseRepoLink('github.com/o/r.git'), { owner: 'o', repo: 'r', kind: 'repo', rest: '', hash: '' });
  assert.deepEqual(parseRepoLink('o/r'), { owner: 'o', repo: 'r', kind: 'repo', rest: '', hash: '' });
  assert.deepEqual(parseRepoLink('o/r/blob/main/README.md'), { owner: 'o', repo: 'r', kind: 'blob', rest: 'main/README.md', hash: '' });
  assert.equal(parseRepoLink('https://github.com/o/r/commits/stage').kind, 'commits');
  for (const no of ['https://github.com/o/r/pull/7', 'https://github.com/o/r/issues/3', 'https://github.com/o/r/tree/', 'https://github.com/o/r/blob/main/../x', 'stage', 'a/b/c', '../r', 'o/r@main'])
    assert.equal(parseRepoLink(no), null, no);
  assert.deepEqual(parseRepoPath('/github.com/o/r/tree/feature/x/docs'), { instance: 'github.com', owner: 'o', repo: 'r', kind: 'tree', rest: 'feature/x/docs' });
  assert.equal(parseRepoPath('/github.com/o/r').kind, 'repo');
  for (const no of ['/github.com/o/r/pull/7', '/github.com/o/r/7', '/github.com/o/r/commit/abc1234', '/explore', '/vendor/x/y']) assert.equal(parseRepoPath(no), null, no);
  assert.equal(repoLinkPath(parseRepoLink('https://github.com/o/r/blob/main/a%20b.md#x')), '/github.com/o/r/blob/main/a%20b.md#x');
  assert.equal(repoLinkPath(parseRepoLink('o/r')), '/github.com/o/r');
});
test('folderEntry: the readme, then the contents, then the home page, of that folder only', () => {
  assert.equal(folderEntry(['docs/a.md', 'docs/index.md', 'docs/README.md', 'docs/x/README.md'], 'docs'), 'docs/README.md');
  assert.equal(folderEntry(['docs/index.md', 'docs/SUMMARY.md'], 'docs'), 'docs/SUMMARY.md');
  assert.equal(folderEntry(['README.md', 'x.md'], ''), 'README.md');
  assert.equal(folderEntry(['docs/a.md', 'docs/x/README.md'], 'docs'), '');
});

