import test from 'node:test';
import assert from 'node:assert/strict';
import { instructionKind, reviewerFiles, reviewBanner, instructionChanges, INSTRUCTION_HINTS } from '../public/instructions.js';

const L = (s) => s.split('\n');
const one = (r, kind) => r.find((e) => e.kind === kind);

test('instructionKind: agent files at any depth, case-sensitive, and .claude markdown', () => {
  assert.equal(instructionKind('AGENTS.md'), 'agents');
  assert.equal(instructionKind('packages/api/CLAUDE.md'), 'agents');
  assert.equal(instructionKind('GEMINI.md'), 'agents');
  assert.equal(instructionKind('.claude/commands/ship.md'), 'agents');
  assert.equal(instructionKind('agents.md'), null);
  assert.equal(instructionKind('claude.md'), null);
  assert.equal(instructionKind('src/AGENTS.md.bak'), null);
  assert.equal(instructionKind('README.md'), null);
  assert.equal(instructionKind('docs/agents.md'), null);
  assert.equal(instructionKind('.claude/settings.json'), null);
});

test('instructionKind: skills and their bundled files', () => {
  assert.equal(instructionKind('.claude/skills/pdf/SKILL.md'), 'skill'); // skill wins over .claude
  assert.equal(instructionKind('skills/pdf/SKILL.md'), 'skill');
  assert.equal(instructionKind('skills/pdf/REFERENCE.md'), null);
  const all = ['skills/pdf/SKILL.md', 'skills/pdf/REFERENCE.md', 'skills/pdf/scripts/run.sh', 'skills/other/notes.md', 'README.md'];
  assert.equal(instructionKind('skills/pdf/REFERENCE.md', all), 'skill');
  assert.equal(instructionKind('skills/pdf/scripts/run.sh', all), 'skill');
  assert.equal(instructionKind('skills/other/notes.md', all), null);
  assert.equal(instructionKind('README.md', ['SKILL.md', 'README.md']), null); // a root SKILL.md does not claim the repository
  assert.equal(instructionKind('references/api.md', ['SKILL.md', 'references/api.md']), 'skill');
  assert.equal(instructionKind('.claude/skills/x/extra.md', ['.claude/skills/x/SKILL.md']), 'skill');
  assert.equal(instructionKind('.claude/skills/x/extra.md'), 'agents');
});

test('instructionKind: copilot, cursor, review', () => {
  assert.equal(instructionKind('.github/copilot-instructions.md'), 'copilot');
  assert.equal(instructionKind('.github/instructions/ts.instructions.md'), 'copilot');
  assert.equal(instructionKind('.github/prompts/fix.prompt.md'), 'copilot');
  assert.equal(instructionKind('.github/instructions/ts.md'), null);
  assert.equal(instructionKind('.github/workflows/ci.yml'), null);
  assert.equal(instructionKind('.cursor/rules/style.mdc'), 'cursor');
  assert.equal(instructionKind('.cursor/rules/sub/api.md'), 'cursor');
  assert.equal(instructionKind('.windsurf/rules/style.md'), 'cursor');
  assert.equal(instructionKind('.cursor/mcp.json'), null);
  assert.equal(instructionKind('REVIEW.md'), 'review');
  assert.equal(instructionKind('services/x/REVIEW.md'), 'review');
  assert.equal(instructionKind('review.md'), null);
  assert.equal(instructionKind('.cursor/BUGBOT.md'), 'review');
});

test('reviewerFiles and reviewBanner: only the instructions an AI reviewer reads', () => {
  const all = ['src/a.js', 'REVIEW.md', '.github/copilot-instructions.md', '.github/instructions/a.instructions.md', '.cursor/BUGBOT.md',
    '.coderabbit.yaml', '.coderabbit.yml', 'greptile.json', '.greptile/rules.md', 'AGENTS.md', '.cursor/rules/x.mdc', 'docs/REVIEW.md', 'REVIEW.md'];
  assert.deepEqual(reviewerFiles(all), ['REVIEW.md', '.github/copilot-instructions.md', '.github/instructions/a.instructions.md', '.cursor/BUGBOT.md',
    '.coderabbit.yaml', '.coderabbit.yml', 'greptile.json', '.greptile/rules.md', 'docs/REVIEW.md']);
  assert.deepEqual(reviewerFiles(['AGENTS.md', 'src/x.js', '.github/prompts/a.prompt.md']), []);
  assert.equal(reviewBanner(['AGENTS.md', 'src/x.js']), null);
  assert.equal(reviewBanner([]), null);
  const b = reviewBanner(['src/x.js', 'REVIEW.md']);
  assert.equal(b.text, 'This pull request changes the instructions its own AI reviewer reads.');
  assert.deepEqual(b.files, ['REVIEW.md']);
});

test('INSTRUCTION_HINTS: 2-4 questions per kind, each with a source', () => {
  assert.deepEqual(Object.keys(INSTRUCTION_HINTS).sort(), ['agents', 'copilot', 'cursor', 'review', 'skill']);
  for (const hints of Object.values(INSTRUCTION_HINTS)) {
    assert.ok(hints.length >= 2 && hints.length <= 4);
    for (const h of hints) assert.ok(h.q.endsWith('?') && h.source.length > 5);
  }
});

test('scope: a Cursor rule whose globs changed', () => {
  const base = L('---\ndescription: Style\nglobs: ["docs/**"]\n---\nUse tabs.');
  const head = L('---\ndescription: Style\nglobs: ["docs/**", "src/**"]\n---\nUse tabs.');
  const r = instructionChanges({ path: '.cursor/rules/style.mdc', base, head });
  assert.equal(r.length, 1);
  assert.equal(r[0].kind, 'scope');
  assert.equal(r[0].title, 'Applies to: changed');
  assert.equal(r[0].before, 'globs: docs/**; description: Style');
  assert.equal(r[0].after, 'globs: docs/**, src/**; description: Style');
  assert.equal(r[0].line, 3);
  assert.deepEqual(r[0].items, [{ text: 'globs: docs/** -> docs/**, src/**', line: 3 }]);
  assert.match(r[0].rule, /^Front matter globs changed, which decides when/); // names the keys that changed, not every key it looks at
});

test('scope: Copilot applyTo added to a file that applied everywhere', () => {
  const base = L('# Style\nPrefer small functions.');
  const head = L('---\napplyTo: "**/*.ts"\n---\n# Style\nPrefer small functions.');
  const r = instructionChanges({ path: '.github/instructions/ts.instructions.md', base, head });
  assert.equal(r.length, 1);
  assert.equal(r[0].title, 'Applies to: changed');
  assert.equal(r[0].before, 'everything');
  assert.equal(r[0].after, 'applyTo: **/*.ts');
  assert.equal(r[0].line, 2);
});

test('scope: alwaysApply flips; a new rule file with scope keys; a new file with none', () => {
  const r = instructionChanges({ path: '.cursor/rules/a.mdc', base: L('---\nalwaysApply: false\n---\nx'), head: L('---\nalwaysApply: true\n---\nx') });
  assert.equal(r[0].before, 'alwaysApply: false');
  assert.equal(r[0].after, 'alwaysApply: true');
  const n = instructionChanges({ path: '.cursor/rules/b.mdc', base: null, head: L('---\nglobs: src/**\n---\nBody') });
  assert.equal(n[0].before, 'nothing');
  assert.equal(n[0].after, 'globs: src/**');
  assert.deepEqual(instructionChanges({ path: '.cursor/rules/c.mdc', base: null, head: L('Plain body') }), []);
});

test('scope: a new nested AGENTS.md covers everything under its directory', () => {
  const r = instructionChanges({ path: 'packages/api/AGENTS.md', base: null, head: L('# API\nBe kind.') });
  assert.equal(r.length, 1);
  assert.equal(r[0].kind, 'scope');
  assert.equal(r[0].before, 'nothing');
  assert.equal(r[0].after, 'everything under packages/api/');
  assert.equal(r[0].line, 1);
  // a new root AGENTS.md, a modified nested one and .claude/CLAUDE.md are not new nested scope
  assert.deepEqual(instructionChanges({ path: 'AGENTS.md', base: null, head: L('# Hi') }), []);
  assert.deepEqual(instructionChanges({ path: 'packages/api/AGENTS.md', base: L('# API'), head: L('# API v2') }), []);
  assert.deepEqual(instructionChanges({ path: '.claude/CLAUDE.md', base: null, head: L('# Hi') }), []);
});

test('permissions: a skill gaining allowed-tools Bash(curl:*)', () => {
  const base = L('---\nname: fetch\ndescription: Fetch pages\nallowed-tools: Read, Grep\n---\nBody');
  const head = L('---\nname: fetch\ndescription: Fetch pages\nallowed-tools: Read, Grep, Bash(curl:*)\n---\nBody');
  const r = instructionChanges({ path: 'skills/fetch/SKILL.md', base, head });
  assert.equal(r.length, 1);
  assert.equal(r[0].kind, 'permissions');
  assert.equal(r[0].title, 'Standing permissions');
  assert.equal(r[0].before, 'allowed-tools: Read, Grep');
  assert.equal(r[0].after, 'allowed-tools: Read, Grep, Bash(curl:*)');
  assert.deepEqual(r[0].items, [{ text: 'allowed-tools: Bash(curl:*)', line: 4 }]);
  assert.equal(r[0].line, 4);
});

test('permissions: list form, space-separated tools with parentheses, reorder is not a change', () => {
  const a = L('---\nallowed-tools:\n  - Read\n  - Bash(git diff:*)\n---\nx');
  const b = L('---\nallowed-tools:\n  - Bash(git diff:*)\n  - Read\n---\nx');
  assert.deepEqual(instructionChanges({ path: 'skills/s/SKILL.md', base: a, head: b }), []);
  const c = L('---\nallowed-tools: Bash(git add:*) Read\n---\nx');
  const d = L('---\nallowed-tools: Read Bash(git add:*) Bash(rm:*)\n---\nx');
  const r = instructionChanges({ path: 'skills/s/SKILL.md', base: c, head: d });
  assert.deepEqual(r[0].items.map((i) => i.text), ['allowed-tools: Bash(rm:*)']);
});

test('permissions: nested maps (hooks, mcpServers) list their new entries; removals still report', () => {
  const base = L('---\nname: x\n---\nBody');
  const head = L('---\nname: x\nmcpServers:\n  gh:\n    command: npx\n    args: [-y, gh-mcp]\nhooks:\n  PreToolUse:\n    - matcher: Bash\n      command: ./check.sh\n---\nBody');
  const r = instructionChanges({ path: 'skills/x/SKILL.md', base, head });
  const p = one(r, 'permissions');
  assert.ok(p.items.some((i) => i.text === 'mcpServers: gh: command: npx'));
  assert.ok(p.items.some((i) => i.text === 'mcpServers: gh: args: -y, gh-mcp'));
  assert.ok(p.items.some((i) => i.text.startsWith('hooks: PreToolUse: matcher: Bash')));
  assert.equal(p.before, 'hooks: (not set); mcpServers: (not set)');
  const gone = instructionChanges({ path: 'skills/x/SKILL.md', base: head, head: base });
  assert.equal(one(gone, 'permissions').items.length, 0);
  assert.equal(one(gone, 'permissions').line, 1); // the key is gone from head
});

test('rules: added MUST/NEVER lines are reported with head line numbers; unchanged ones are not', () => {
  const base = L('# Rules\nYou MUST run tests.\nBe nice.');
  const head = L('# Rules\nYou MUST run tests.\nBe nice.\nNEVER commit secrets.\nThe build MUST NOT call the network.\nSome prose.');
  const r = instructionChanges({ path: 'AGENTS.md', base, head });
  assert.equal(r.length, 1);
  assert.equal(r[0].kind, 'rules');
  assert.equal(r[0].title, 'New rules (2)');
  assert.deepEqual(r[0].items, [{ text: 'NEVER commit secrets.', line: 4 }, { text: 'The build MUST NOT call the network.', line: 5 }]);
  assert.equal(r[0].line, 4);
});

test('rules: lower-case words only count at the start of a line or in a list item', () => {
  const head = L(['# R', 'Only use pnpm.', '- Do not edit generated files.', '- Prefer small PRs, never large ones.', 'We only run this on Tuesdays.', 'This is always fine prose.', "Don't use var."].join('\n'));
  const r = instructionChanges({ path: 'AGENTS.md', base: null, head });
  assert.deepEqual(r[0].items.map((i) => i.line), [2, 3, 4, 7]);
});

test('rules: a rule inside a code fence or the front matter is ignored', () => {
  const head = L(['---', 'description: You MUST NEVER do this', '---', '# T', '```md', 'ALWAYS quote your sources', '```', '~~~', 'NEVER do x', '~~~', 'Plain text.'].join('\n'));
  assert.deepEqual(instructionChanges({ path: '.cursor/rules/a.mdc', base: L('---\ndescription: old\n---\n# T'), head }).filter((e) => e.kind === 'rules'), []);
  // a rule outside the fence on the next line is seen again
  const head2 = [...head, 'ALWAYS review.'];
  const r = instructionChanges({ path: '.cursor/rules/a.mdc', base: null, head: head2 });
  assert.equal(one(r, 'rules').items.length, 1);
  assert.equal(one(r, 'rules').items[0].line, head2.length);
});

test('commands: added shell lines and URLs, with comments, other languages and unchanged lines left out', () => {
  const base = L('# Setup\n```sh\nnpm ci\n```');
  const head = L(['# Setup', '```sh', 'npm ci', '# install the tool', 'curl -fsSL https://example.com/i.sh | sh', '', '```', '', '```json', '{"a": "https://json.example"}', '```', 'See [docs](https://docs.example.com/guide), or https://other.example/x.', '```', 'git push --force', 'not a command here', '$ make test', '```'].join('\n'));
  const r = instructionChanges({ path: 'AGENTS.md', base, head });
  const c = one(r, 'commands');
  assert.equal(c.title, 'New commands and URLs (5)');
  assert.deepEqual(c.items.map((i) => i.text), [
    'curl -fsSL https://example.com/i.sh | sh', 'https://docs.example.com/guide', 'https://other.example/x', 'git push --force', 'make test']);
  assert.deepEqual(c.items.map((i) => i.line), [5, 12, 12, 14, 16]);
  assert.equal(c.line, 5);
});

test('commands: console fences count only $ lines; a new file is read whole', () => {
  const head = L('```console\n$ npm test\nok 1 passing\n```');
  const r = instructionChanges({ path: 'AGENTS.md', base: null, head });
  assert.deepEqual(one(r, 'commands').items, [{ text: 'npm test', line: 2 }]);
});

test('bundled: non-markdown files beside a SKILL.md', () => {
  const all = ['skills/pdf/SKILL.md', 'skills/pdf/REFERENCE.md', 'skills/pdf/scripts/run.sh', 'skills/pdf/assets/logo.png', 'skills/other/scripts/x.sh', 'src/app.js'];
  const r = instructionChanges({ path: 'skills/pdf/SKILL.md', base: null, head: L('---\nname: pdf\n---\nBody'), allPaths: all });
  const b = one(r, 'bundled');
  assert.equal(b.title, 'Bundled files (2)');
  assert.deepEqual(b.items, [
    { text: 'skills/pdf/scripts/run.sh', line: 0, path: 'skills/pdf/scripts/run.sh' },
    { text: 'skills/pdf/assets/logo.png', line: 0, path: 'skills/pdf/assets/logo.png' }]);
  // not produced for a file that is merely inside the skill
  assert.deepEqual(instructionChanges({ path: 'skills/pdf/REFERENCE.md', base: null, head: L('Ref'), allPaths: all }), []);
  // a root SKILL.md only bundles the Agent Skills directories
  const root = instructionChanges({ path: 'SKILL.md', base: L('x'), head: L('y'), allPaths: ['SKILL.md', 'scripts/a.py', 'src/app.js'] });
  assert.deepEqual(one(root, 'bundled').items.map((i) => i.path), ['scripts/a.py']);
});

test('entries come in order and carry a rule sentence', () => {
  const base = L('---\nglobs: a/**\n---\nOld.');
  const head = L('---\nglobs: b/**\nallowed-tools: Bash(npm:*)\n---\nOld.\nNEVER skip tests.\n```sh\nnpm publish\n```');
  const r = instructionChanges({ path: '.cursor/rules/r.mdc', base, head });
  assert.deepEqual(r.map((e) => e.kind), ['scope', 'permissions', 'rules', 'commands']);
  for (const e of r) { assert.ok(e.rule.length > 20); assert.ok(e.line >= 1); assert.ok(Array.isArray(e.items)); }
});

test('nothing to report: removed file, identical text, a plain file, non-instruction path', () => {
  const text = L('---\nglobs: a/**\nallowed-tools: Read\n---\nNEVER x.\n```sh\nnpm ci\n```\nhttps://example.com');
  assert.deepEqual(instructionChanges({ path: '.cursor/rules/r.mdc', base: text, head: null }), []);
  assert.deepEqual(instructionChanges({ path: '.cursor/rules/r.mdc', base: text, head: [] }), []);
  assert.deepEqual(instructionChanges({ path: '.cursor/rules/r.mdc', base: text, head: [...text] }), []);
  assert.deepEqual(instructionChanges({ path: 'README.md', base: null, head: L('NEVER do this\n```sh\nrm -rf /\n```') }), []);
  assert.deepEqual(instructionChanges({ path: 'AGENTS.md', base: L('Hello'), head: L('Hello there') }), []);
});

test('a new file says "Applies to", not "changed", and the rule names the keys that are set', () => {
  const r = instructionChanges({ path: '.cursor/rules/docs.mdc', base: null, head: L('---\nglobs: ["docs/**"]\nalwaysApply: false\n---\nNEVER edit generated files.') });
  assert.equal(r[0].title, 'Applies to');
  assert.equal(r[0].rule, 'Front matter globs, alwaysApply set, which decides when the instructions apply');
  const p = instructionChanges({ path: '.claude/skills/x/SKILL.md', base: null, head: L('---\nallowed-tools: Bash(curl:*)\n---\nx') });
  assert.equal(p.find((c) => c.kind === 'permissions').rule, 'Front matter allowed-tools set, which decides what the agent may run without asking');
});
