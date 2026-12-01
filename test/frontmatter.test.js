import test from 'node:test';
import assert from 'node:assert/strict';
import { frontMatterLength, parseFrontMatter, showValue } from '../public/frontmatter.js';

const L = (s) => s.split('\n');

test('front matter: only a --- block at the very top counts', () => {
  assert.equal(frontMatterLength(L('# Title\n\n---\nnot: front\n---')), 0);
  assert.equal(frontMatterLength(L('---\na: 1\n---\n# T')), 3);
  assert.equal(frontMatterLength(L('---\na: 1\nnever closed')), 0);
  assert.equal(parseFrontMatter(L('# T')), null);
});

test('front matter: scalars, quoted strings, flow and block lists, nested maps, block text', () => {
  const fm = parseFrontMatter(L([
    '---', 'name: pdf-tools', 'description: "Use when: reading PDFs"  # a note', "title: 'It''s here'", 'alwaysApply: false',
    'globs: ["**/*.md", docs/**]', 'allowed-tools:', '  - Bash(git diff:*)', '  - Read', 'hooks:', '  PreToolUse:', '    - matcher: Bash', '      command: ./check.sh',
    'summary: >', '  folded text', '  continues', 'steps: |', '  one', '  two', '---', 'body'].join('\n')));
  assert.equal(fm.length, 20);
  assert.deepEqual(fm.data, {
    name: 'pdf-tools', description: 'Use when: reading PDFs', title: "It's here", alwaysApply: false, globs: ['**/*.md', 'docs/**'],
    'allowed-tools': ['Bash(git diff:*)', 'Read'], hooks: { PreToolUse: [{ matcher: 'Bash', command: './check.sh' }] }, summary: 'folded text continues', steps: 'one\ntwo',
  });
  assert.equal(fm.keyLines['allowed-tools'], 7);
  assert.equal(showValue(fm.data.hooks), 'PreToolUse: matcher: Bash; command: ./check.sh');
  assert.equal(showValue(fm.data.globs), '**/*.md, docs/**');
});

test('front matter: an empty block, and a top-level list, are empty data', () => {
  assert.deepEqual(parseFrontMatter(L('---\n---\nx')).data, {});
  assert.deepEqual(parseFrontMatter(L('---\n- a\n- b\n---')).data, {});
});
