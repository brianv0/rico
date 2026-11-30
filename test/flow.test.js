import test from 'node:test';
import assert from 'node:assert/strict';
import { fileStep, sectionStep, listStep, threadStep, composeFlow, stabilize, stepPaths, sectionsLeft, stepForPath } from '../public/flow.js';
import { detectSpec, buildSteps } from '../public/spec.js';

const F = (path, o = {}) => fileStep({ source: 'base', path, label: path, unit: 'u', unitTitle: 'U', ...o });
const base = [F('a.md'), F('b.md'), F('c.md', { unit: 'v' })];
const ov = (id, groups) => ({ id, groups });

test('step ids are stable: file, section and list steps name themselves by source, path and line', () => {
  assert.equal(fileStep({ source: 'speckit', path: 'x.md' }).id, 'speckit:x.md');
  assert.equal(sectionStep({ source: 'hidden', path: 'x.md', range: { from: 4, to: 6 } }).id, 'hidden:x.md#L4');
  assert.equal(listStep({ source: 'questions', key: 'open' }).id, 'questions:open');
  assert.equal(threadStep({ source: 'round2', path: 'x.md', range: { from: 9, to: 9 } }).kind, 'thread');
  assert.equal(fileStep({ source: 's', path: 'x.md' }).exit, 'viewed');
  assert.equal(listStep({ source: 's', key: 'k' }).exit, 'none');
});

test('the base steps from spec.js are file steps with ids', () => {
  const info = detectSpec(['specs/001-a/spec.md', 'specs/001-a/plan.md']);
  const steps = buildSteps(info, new Set(['specs/001-a/spec.md', 'specs/001-a/plan.md']));
  assert.deepEqual(steps.map((s) => [s.id, s.kind, s.exit]), [['speckit:specs/001-a/spec.md', 'file', 'viewed'], ['speckit:specs/001-a/plan.md', 'file', 'viewed']]);
  assert.equal(buildSteps(null, new Set(['x.md']))[0].id, 'plain:x.md');
});

test('composeFlow: first and last groups, in overlay order; beside and after a file', () => {
  const L = (key) => listStep({ source: key, key, label: key });
  const out = composeFlow(base, [
    ov('o1', [{ key: 'one', title: 'One', placement: 'first', steps: [L('o1a')] }, { key: 'tail', title: 'Tail', placement: 'last', steps: [L('o1z')] }]),
    ov('o2', [{ key: 'two', title: 'Two', placement: 'first', steps: [L('o2a')] }, { key: 'b', title: 'B', placement: { beside: 'b.md' }, steps: [L('o2b')] }, { key: 'g', title: 'G', placement: { after: 'a.md' }, steps: [L('o2g')] }]),
  ]);
  assert.deepEqual(out.map((s) => s.id), ['o1a:o1a', 'o2a:o2a', 'base:a.md', 'base:b.md', 'o2b:o2b', 'o2g:o2g', 'base:c.md', 'o1z:o1z']);
  assert.equal(out[0].unitTitle, 'One'); // the step is grouped under its overlay group
  assert.equal(out[0].overlay, 'o1');
});

test('composeFlow: a step already there is not added twice, and an unknown path goes last', () => {
  const dup = sectionStep({ source: 'x', path: 'a.md', range: { from: 2, to: 3 }, label: 'dup' });
  const out = composeFlow(base, [ov('o', [{ key: 'k', title: 'K', placement: { beside: 'a.md' }, steps: [dup, dup] }, { key: 'z', title: 'Z', placement: { beside: 'gone.md' }, steps: [listStep({ source: 'o', key: 'lost' })] }]), ov('p', [{ key: 'k2', placement: 'last', steps: [dup] }])]);
  assert.deepEqual(out.map((s) => s.id), ['base:a.md', 'x:a.md#L2', 'base:b.md', 'base:c.md', 'o:lost']);
});

test('the same path can be a file step in one flow and a section step in another', () => {
  const sec = sectionStep({ source: 'instr', path: 'a.md', range: { from: 1, to: 1 }, label: 's' });
  const out = composeFlow(base, [ov('instr', [{ key: 'i', placement: { beside: 'a.md' }, steps: [sec] }])]);
  assert.deepEqual(stepPaths(out), ['a.md', 'b.md', 'c.md']); // one card per path
  assert.equal(out.filter((s) => s.path === 'a.md').length, 2);
  assert.equal(stepForPath(out, 'a.md', 'instr:a.md#L1').kind, 'section');
  assert.equal(stepForPath(out, 'a.md', null).kind, 'file');
});

test('stabilize: a step that arrives late and would land before the current one goes right after it', () => {
  const prev = composeFlow(base, []);
  const next = composeFlow(base, [ov('q', [{ key: 'q', title: 'Q', placement: 'first', steps: [listStep({ source: 'q', key: 'open' })] }])]);
  assert.deepEqual(stabilize(prev, next, 'base:b.md').map((s) => s.id), ['base:a.md', 'base:b.md', 'q:open', 'base:c.md']);
  assert.deepEqual(stabilize(prev, next, 'base:a.md').map((s) => s.id), ['base:a.md', 'q:open', 'base:b.md', 'base:c.md']); // already first: still not before the current step
  assert.deepEqual(stabilize([], next, 'base:b.md').map((s) => s.id), next.map((s) => s.id)); // nothing to keep yet
  assert.deepEqual(stabilize(prev, next, 'gone').map((s) => s.id), next.map((s) => s.id));
  assert.deepEqual(stabilize(next, next, 'base:b.md'), next); // stable when nothing arrived
});

test('sectionsLeft: a file is done when all its section steps were left', () => {
  const s1 = sectionStep({ source: 'x', path: 'a.md', range: { from: 1, to: 2 } });
  const s2 = sectionStep({ source: 'x', path: 'a.md', range: { from: 8, to: 9 } });
  assert.deepEqual(sectionsLeft([s1, s2], 'a.md', new Set([s1.id])).map((s) => s.id), [s2.id]);
  assert.equal(sectionsLeft([s1, s2], 'a.md', new Set([s1.id, s2.id])).length, 0);
});
