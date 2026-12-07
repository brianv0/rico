import test from 'node:test';
import assert from 'node:assert/strict';
import { groupByBlock, chipState, spreadChips, chipLabel, WHOLE_FILE } from '../public/mobile.js';

const blk = (n) => ({ n });
const th = (over = {}) => ({ th: { info: {}, ...over } });
const keyOf = (b) => 'b' + b.n;
const cmp = (a, b) => a.n - b.n;

test('threads on the same passage become one group, passages in text order', () => {
  const a = blk(1), b = blk(5), c = blk(9);
  const items = [{ blocks: [c], id: 1 }, { blocks: [a], id: 2 }, { blocks: [c], id: 3 }, { blocks: [b], id: 4 }, { blocks: [], id: 5 }];
  const g = groupByBlock(items, keyOf, cmp);
  assert.deepEqual(g.map((x) => x.key), ['b1', 'b5', 'b9']);
  assert.deepEqual(g[2].items.map((i) => i.id), [1, 3]);
});

test('comments on the whole file are a group of their own, ahead of the passage they sit beside', () => {
  const a = blk(1), b = blk(5);
  const g = groupByBlock([{ blocks: [a], id: 1 }, { blocks: [b], id: 2 }, { blocks: [a], id: 3, whole: true }], keyOf, cmp);
  assert.deepEqual(g.map((x) => x.key), [WHOLE_FILE, 'b1', 'b5']);
  assert.deepEqual(g[0].items.map((i) => i.id), [3]);
});

test('a chip is open if any thread is open, pending if only drafts are live, resolved when all are', () => {
  assert.equal(chipState([th(), th({ info: { resolved: true } })]), 'open');
  assert.equal(chipState([th({ pending: true }), th({ info: { resolved: true } })]), 'pending');
  assert.equal(chipState([th({ pending: true }), th()]), 'open');
  assert.equal(chipState([th({ info: { resolved: true } })]), 'resolved');
});

test('chips keep a gap, in the order they were asked for', () => {
  assert.deepEqual(spreadChips([0, 10, 12, 200], 36), [0, 36, 72, 200]);
  assert.deepEqual(spreadChips([100, 0], 36), [100, 0]);
  assert.deepEqual(spreadChips([50, 50, 50], 36), [50, 86, 122]);
  assert.deepEqual(spreadChips([]), []);
});

test('the chip says what it counts, for a screen reader', () => {
  assert.equal(chipLabel([th()]), '1 open thread on this passage');
  assert.equal(chipLabel([th(), th()]), '2 open threads on this passage');
  assert.equal(chipLabel([th({ pending: true })]), '1 pending comment on this passage');
  assert.equal(chipLabel([th({ info: { resolved: true } })]), '1 resolved thread on this passage');
  assert.equal(chipLabel([th()], true), '1 open thread on this file');
});

import { stepsLabel } from '../public/mobile.js';
test('the bottom bar says where you are in the flow, or just Files', () => {
  assert.equal(stepsLabel('Step 4 of 8 · Plan', true), 'Steps · 4 of 8');
  assert.equal(stepsLabel('6 steps', true), 'Steps');
  assert.equal(stepsLabel('', false), 'Files');
});

import { selectionSummary, sentenceBounds } from '../public/mobile.js';
test('the selection bar says the line and the word count', () => {
  assert.equal(selectionSummary({ start: 8, end: 8, side: 'RIGHT', quote: 'keeps none of the text' }), 'Line 8 · 5 words selected');
  assert.equal(selectionSummary({ start: 8, end: 11, side: 'RIGHT', quote: 'one' }), 'Lines 8–11 · 1 word selected');
  assert.equal(selectionSummary({ start: 2, end: 2, side: 'LEFT', quote: 'a b' }), 'Removed line 2 · 2 words selected');
});
test('growing to a sentence covers whole sentences, and never shrinks', () => {
  const t = 'First one. The server reads the threads (FR-001) when asked! Then it stops? Yes.';
  const at = (x) => t.indexOf(x);
  const second = [at('The server'), at('asked!') + 6];
  assert.deepEqual(sentenceBounds(t, at('server'), at('server') + 6), second); // a word inside
  assert.deepEqual(sentenceBounds(t, at('The server'), at('asked!') + 6), second); // already a sentence
  assert.deepEqual(sentenceBounds(t, at('The server'), at('asked!') + 7), second); // plus the space after it
  assert.deepEqual(sentenceBounds(t, at('reads'), at('Then') + 4), [second[0], at('stops?') + 6]); // across two
  assert.deepEqual(sentenceBounds('No terminator here', 3, 6), [0, 18]);
  assert.deepEqual(sentenceBounds('He said "stop." Then left.', 9, 11), [0, 15]); // the closing quote stays with it
});

import { threadStatus, filterRows, countRows } from '../public/mobile.js';
test('a thread is pending, resolved, waiting on you, or just open, in that order of precedence', () => {
  assert.equal(threadStatus({ pending: true, info: { resolved: true } }, true), 'pending');
  assert.equal(threadStatus({ info: { resolved: true } }, true), 'resolved');
  assert.equal(threadStatus({ info: {} }, true), 'needs');
  assert.equal(threadStatus({}, false), 'open');
});
test('the list filters: Open includes the threads waiting on you', () => {
  const rows = ['needs', 'open', 'open', 'pending', 'resolved'].map((status, i) => ({ th: { id: i }, status }));
  assert.deepEqual(filterRows(rows, 'open').map((r) => r.th.id), [0, 1, 2]);
  assert.deepEqual(countRows(rows), { needs: 1, open: 3, pending: 1, all: 5, resolved: 1 });
  assert.deepEqual(filterRows(rows, 'all').length, 5);
  assert.equal(threadStatus({ kind: 'issue', info: { resolved: true } }, true), 'comment', 'a comment on the pull request has no thread state');
  const withComment = [...rows, { th: { id: 9 }, status: 'comment' }];
  assert.deepEqual(filterRows(withComment, 'open').map((r) => r.th.id), [0, 1, 2], 'a PR comment is not an open thread');
  assert.equal(countRows(withComment).all, 6);
});

import { blockKey } from '../public/mobile.js';
test('a removed block and a new block on the same line numbers are different passages', () => {
  const mk = (l, rm) => ({ dataset: { l }, textContent: 'x', closest: (sel) => (rm && sel === '.rm' ? {} : null) });
  assert.notEqual(blockKey(mk('20-21', true)), blockKey(mk('20-21', false)));
  assert.equal(blockKey(mk('20-21', false)), blockKey(mk('20-21', false)));
});
test('a sentence that ends in a closing quote, or is followed by a space, is already whole', () => {
  const t = 'He said "stop." Then left.';
  const end = t.indexOf('"', 9) + 1; // just after the closing quote
  assert.deepEqual(sentenceBounds(t, 0, end), [0, end]);
  assert.deepEqual(sentenceBounds(t, 0, end + 1), [0, end], 'a trailing space is dropped, not grown from');
});

import { keyboardInset } from '../public/mobile.js';
test('the keyboard inset is what the visual viewport leaves uncovered at the bottom', () => {
  assert.equal(keyboardInset(844, { height: 844, offsetTop: 0 }), 0);
  assert.equal(keyboardInset(844, { height: 508, offsetTop: 0 }), 336);
  assert.equal(keyboardInset(844, { height: 508, offsetTop: 100 }), 236, 'the page was pushed up by 100');
});

test('chipLabel names a pull request comment as a comment, not a thread', async () => {
  const { chipLabel } = await import('../public/mobile.js');
  const th = { kind: 'review', info: {} };
  const note = { kind: 'issue' };
  assert.equal(chipLabel([{ th: note }]), '1 comment on this passage');
  assert.equal(chipLabel([{ th }, { th: note }, { th: note }]), '1 open thread and 2 comments on this passage');
});
