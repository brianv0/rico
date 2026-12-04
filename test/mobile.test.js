import test from 'node:test';
import assert from 'node:assert/strict';
import { groupByBlock, chipState, spreadChips, chipLabel } from '../public/mobile.js';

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
});

import { stepsLabel } from '../public/mobile.js';
test('the bottom bar says where you are in the flow, or just Files', () => {
  assert.equal(stepsLabel('Step 4 of 8 · Plan', true), 'Steps · 4 of 8');
  assert.equal(stepsLabel('6 steps', true), 'Steps');
  assert.equal(stepsLabel('', false), 'Files');
});
