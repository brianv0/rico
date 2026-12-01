// Agent instructions, as a reviewer sees them.
//
// Some markdown in a repository is not documentation but instructions an AI agent obeys: AGENTS.md, skills, Cursor and Copilot
// rules, review guidelines. A change to such a file is a change to what an agent will do, so the reviewer needs the *effect*
// (what it now applies to, what it may run, which rules and commands it added), not only the text diff. This module names the
// kind of file, finds the files that instruct the pull request's own AI reviewer, and lists the effect-bearing changes between
// two versions. Pure functions only (no DOM, no network), so the same code runs in the browser and in the tests.
//
// Everything is deterministic and rule based: each entry carries a `rule` sentence saying why it is shown. Path patterns follow
// the vendors' documented locations; tools move them, so a miss shows nothing rather than guessing.

import { parseFrontMatter, showValue } from './frontmatter.js';
import { diffLines } from './anchor.js';

const base = (p) => p.slice(p.lastIndexOf('/') + 1);
const dirOf = (p) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
const MD_EXT = /\.(md|mdc|markdown|mdx)$/i;
const AGENT_FILES = new Set(['AGENTS.md', 'CLAUDE.md', 'GEMINI.md']);

// A skill is a directory with a SKILL.md and files beside or below it. A SKILL.md at the repository root would claim every file
// in the pull request, so there only the directories the Agent Skills layout names count.
const ROOT_SKILL_DIRS = /^(scripts|references|assets)\//;
function inSkillDir(path, skillMd) {
  const d = dirOf(skillMd);
  if (!d) return ROOT_SKILL_DIRS.test(path);
  return path.startsWith(`${d}/`);
}

/**
 * Which kind of agent instructions a path is, or null.
 *   'agents'  AGENTS.md / CLAUDE.md / GEMINI.md at any depth, `.claude/**` markdown
 *   'skill'   a SKILL.md, or (with `allPaths`, the changed paths) anything under a directory that has one
 *   'copilot' .github/copilot-instructions.md, .github/instructions/*.instructions.md, .github/prompts/*.prompt.md
 *   'cursor'  .cursor/rules/**, .windsurf/rules/** (`.mdc` is markdown too)
 *   'review'  REVIEW.md at any depth, .cursor/BUGBOT.md
 */
export function instructionKind(path, allPaths = []) {
  const name = base(path);
  if (name === 'SKILL.md') return 'skill';
  if (allPaths.some((p) => base(p) === 'SKILL.md' && p !== path && inSkillDir(path, p))) return 'skill';
  if (name === 'REVIEW.md' || /(^|\/)\.cursor\/BUGBOT\.md$/.test(path)) return 'review';
  if (AGENT_FILES.has(name)) return 'agents';
  if (path === '.github/copilot-instructions.md' || /^\.github\/instructions\/.+\.instructions\.md$/.test(path) || /^\.github\/prompts\/.+\.prompt\.md$/.test(path)) return 'copilot';
  if (/(^|\/)\.(cursor|windsurf)\/rules\/.+/.test(path)) return 'cursor';
  if (/(^|\/)\.claude\/.+\.md$/.test(path)) return 'agents';
  return null;
}

// ---------- the reviewer's own instructions ----------

/** Does this path instruct an AI *reviewer* of the repository (Claude Code Review, Copilot, BugBot, CodeRabbit, Greptile)? */
function isReviewerFile(path) {
  return base(path) === 'REVIEW.md'
    || path === '.github/copilot-instructions.md'
    || /^\.github\/instructions\/.+\.instructions\.md$/.test(path)
    || /(^|\/)\.cursor\/BUGBOT\.md$/.test(path)
    || /^\.coderabbit\.ya?ml$/.test(path)
    || base(path) === 'greptile.json'
    || /(^|\/)\.greptile\//.test(path);
}

/** The changed paths that instruct an AI reviewer of this repository, in the order given. */
export function reviewerFiles(allPaths) {
  return [...new Set(allPaths || [])].filter(isReviewerFile);
}

/** A notice for a pull request that edits its own reviewer's instructions: null, or {text, files}. */
export function reviewBanner(allPaths) {
  const files = reviewerFiles(allPaths);
  return files.length ? { text: 'This pull request changes the instructions its own AI reviewer reads.', files } : null;
}

// ---------- reviewer questions ----------

// HINTS, not quotes: short questions of our own wording that follow the themes of each vendor's public guidance; `source` says
// whose guidance. Nothing here is quoted from those documents.
export const INSTRUCTION_HINTS = {
  agents: [
    { q: 'Is each rule specific enough to verify, and not contradicting a rule in a parent AGENTS.md?', source: 'Anthropic: Claude Code memory / CLAUDE.md best practices' },
    { q: 'Is this still short enough that the agent will follow all of it, with no rule that a linter or test should enforce instead?', source: 'Anthropic: Claude Code memory / CLAUDE.md best practices' },
    { q: 'Does this widen what the agent may run or touch without asking?', source: 'Anthropic: Claude Code memory / CLAUDE.md best practices' },
  ],
  skill: [
    { q: 'Does the description say when to use the skill, so the agent picks it for the right tasks only?', source: 'Anthropic: Agent Skills, description field and allowed-tools' },
    { q: 'Do allowed-tools grant only what the skill needs?', source: 'Anthropic: Agent Skills, description field and allowed-tools' },
    { q: 'Are the bundled scripts and commands something you would run yourself?', source: 'Anthropic: Agent Skills, description field and allowed-tools' },
  ],
  copilot: [
    { q: 'Is applyTo narrow enough, so these rules do not reach files they were not written for?', source: 'GitHub Copilot: custom instructions guidance' },
    { q: 'Are the instructions short, specific and self-contained, with no vague style advice?', source: 'GitHub Copilot: custom instructions guidance' },
  ],
  cursor: [
    { q: 'Do the globs or alwaysApply setting match the files this rule is meant for, and no more?', source: 'Cursor: rules docs' },
    { q: 'Is the description clear enough for the agent to decide when the rule applies?', source: 'Cursor: rules docs' },
    { q: 'Is each rule concrete and checkable, rather than a general preference?', source: 'Cursor: rules docs' },
  ],
  review: [
    { q: 'Does this tell the reviewer to skip, soften or approve something it should flag?', source: 'Claude Code Review: REVIEW.md' },
    { q: 'Are the rules specific to this repository and checkable on a diff?', source: 'Claude Code Review: REVIEW.md' },
  ],
};

// ---------- what changed ----------

const SCOPE_KEYS = ['applyTo', 'globs', 'paths', 'alwaysApply', 'description', 'triggers', 'trigger'];
const PERM_KEYS = ['allowed-tools', 'allowedTools', 'tools', 'hooks', 'permissions', 'mcpServers', 'mcp-servers'];
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const empty = (v) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);

/** The "applies to" text for a file's front matter: the scope keys it sets, or 'everything' when none narrows it. */
function scopeText(data) {
  const parts = SCOPE_KEYS.filter((k) => !empty(data?.[k])).map((k) => `${k}: ${showValue(data[k])}`);
  return parts.length ? parts.join('; ') : 'everything';
}

// A string of tools is split on commas and spaces outside parentheses: `Bash(git add:*) Read, Grep` is three tools.
function splitTools(s) {
  const out = [];
  let cur = '';
  let depth = 0;
  for (const c of String(s)) {
    if (c === '(') depth++;
    else if (c === ')') depth = Math.max(0, depth - 1);
    if (depth === 0 && (c === ',' || /\s/.test(c))) { if (cur) out.push(cur); cur = ''; } else cur += c;
  }
  if (cur) out.push(cur);
  return out;
}

/** A permission value as a flat list of grants, so additions can be listed one by one. */
function grants(v, prefix = '') {
  if (empty(v)) return [];
  if (typeof v === 'string') return splitTools(v).map((t) => prefix + t);
  if (!Array.isArray(v) && !isObj(v)) return [prefix + String(v)];
  if (Array.isArray(v)) return v.flatMap((x) => (isObj(x) ? [prefix + showValue(x)] : Array.isArray(x) ? grants(x, prefix) : [prefix + String(x)]));
  return Object.entries(v).flatMap(([k, x]) => {
    const flat = !isObj(x) && (!Array.isArray(x) || x.every((y) => !isObj(y) && !Array.isArray(y)));
    return flat ? (empty(x) ? [] : [`${prefix}${k}: ${showValue(x)}`]) : grants(x, `${prefix}${k}: `);
  });
}

const PROMPT_LANGS = new Set(['console', 'shell-session', 'shellsession']);
const SHELL_LANGS = new Set(['sh', 'bash', 'shell', 'zsh', ...PROMPT_LANGS]);
const COMMANDS = new Set(['git', 'gh', 'npm', 'npx', 'pnpm', 'yarn', 'bun', 'bunx', 'node', 'deno', 'python', 'python3', 'pip', 'pip3', 'uv', 'uvx', 'cargo', 'go', 'make', 'docker', 'kubectl', 'helm', 'terraform', 'curl', 'wget', 'sudo', 'rm', 'cp', 'mv', 'cd', 'ls', 'cat', 'echo', 'chmod', 'bash', 'sh', 'brew', 'apt', 'apt-get', 'ssh', 'scp', 'ruby', 'bundle', 'rake', 'mvn', 'gradle', 'dotnet']);
const RULE_UPPER = /\b(MUST NOT|MUST|NEVER|ALWAYS|SHALL NOT|SHALL)\b/;
const LIST_ITEM = /^\s*([-*+]|\d+[.)])\s+/;
const RULE_LOWER = /\b(do\s+not|don['’]t|only|never|always|must)\b/i;
const RULE_LEAD = /^(do\s+not|don['’]t|only|never|always|must)\b/i;
const URL_RE = /\bhttps?:\/\/[^\s)<>\]"'`]+/g;

/** Per head line: is it front matter, a code fence line, and (inside a fence) the fence's language. */
function classify(lines, fmLength) {
  const out = [];
  let fence = null; // {ch, n, lang}
  for (let i = 0; i < lines.length; i++) {
    if (i < fmLength) { out.push({ fm: true }); continue; }
    const l = lines[i];
    const m = /^\s*(`{3,}|~{3,})\s*([^\s`]*)/.exec(l);
    if (fence) {
      if (m && m[1][0] === fence.ch && m[1].length >= fence.n && !m[2]) { out.push({ marker: true }); fence = null; } else out.push({ fence: fence.lang });
    } else if (m) {
      fence = { ch: m[1][0], n: m[1].length, lang: m[2].toLowerCase() };
      out.push({ marker: true });
    } else out.push({});
  }
  return out;
}

const isCommandLine = (lang, t) => {
  if (!t || t.startsWith('#')) return false;
  if (PROMPT_LANGS.has(lang)) return /^\$\s/.test(t); // a console transcript mixes commands with their output
  if (SHELL_LANGS.has(lang)) return true;
  if (lang) return false; // other languages (json, js, …) are not commands
  return /^\$\s/.test(t) || COMMANDS.has(t.split(/\s+/)[0]); // unlabeled fence: only what looks like a command
};

/**
 * What a change to an instruction file does, as a list of entries (empty when nothing relevant changed):
 *   {kind: 'scope' | 'permissions' | 'rules' | 'commands' | 'bundled', title, line (1-based head line, 1 if unknown),
 *    items: [{text, line}] (bundled: {text: path, line: 0, path}), before, after (scope and permissions, else null), rule}
 * `base` and `head` are arrays of source lines; `base` is null for a new file, `head` null or empty for a removed one (-> []).
 *
 * Choices:
 *  - Rules are ADDED lines (diff of base to head) outside front matter and code fences. Upper-case MUST, MUST NOT, SHALL,
 *    SHALL NOT, NEVER, ALWAYS count anywhere in the line. The lower-case do not / don't / only / never / always / must count
 *    only when the line is a list item or starts with the word, so ordinary prose ("we only run this nightly") is not a rule.
 *  - Commands are added lines in shell fences (one per non-comment line; in `console` fences only `$ ` lines; in unlabeled
 *    fences only lines starting with `$ ` or a well-known command), plus added http(s) URLs outside fences (links included).
 *  - A moved or reworded line shows as added: the diff cannot tell a move from an edit.
 *  - A nested AGENTS.md/CLAUDE.md/GEMINI.md is new scope; `.claude/CLAUDE.md` is the project's own memory file, so it is not.
 */
export function instructionChanges({ path, base: baseLines, head, allPaths = [] }) {
  const kind = instructionKind(path, allPaths);
  if (!kind || !head?.length) return [];
  const prev = baseLines ?? null;
  const isNew = prev === null;
  const out = [];
  const fmH = parseFrontMatter(head);
  const fmB = prev ? parseFrontMatter(prev) : null;
  const dataH = fmH?.data ?? {};
  const dataB = fmB?.data ?? {};
  const keyLine = (k) => fmH?.keyLines?.[k] ?? 1;

  // scope: where the instructions apply
  const nestedDir = isNew && AGENT_FILES.has(base(path)) && path.includes('/') && base(dirOf(path)) !== '.claude' ? dirOf(path) : null;
  const sB = isNew ? 'nothing' : scopeText(dataB);
  const sA = scopeText(dataH);
  if (nestedDir) {
    out.push({
      kind: 'scope', title: 'Applies to: new nested file', line: 1,
      items: [{ text: `${path} applies to everything under ${nestedDir}/`, line: 1 }],
      before: 'nothing', after: `everything under ${nestedDir}/${sA === 'everything' ? '' : ` (${sA})`}`,
      rule: 'A new AGENTS.md, CLAUDE.md or GEMINI.md in a sub-directory adds instructions for every file under it',
    });
  } else if (sB !== sA && !(isNew && sA === 'everything')) {
    const changed = SCOPE_KEYS.filter((k) => showValue(empty(dataB[k]) ? '' : dataB[k]) !== showValue(empty(dataH[k]) ? '' : dataH[k]));
    out.push({
      kind: 'scope', title: isNew ? 'Applies to' : 'Applies to: changed', line: changed.length ? Math.min(...changed.map(keyLine)) : 1,
      items: changed.map((k) => ({ text: `${k}: ${empty(dataB[k]) ? '(not set)' : showValue(dataB[k])} -> ${empty(dataH[k]) ? '(not set)' : showValue(dataH[k])}`, line: keyLine(k) })),
      before: sB, after: sA,
      rule: `Front matter ${changed.join(', ') || 'scope keys'} ${isNew ? 'set' : 'changed'}, which decides when the instructions apply`,
    });
  }

  // permissions: what the agent may do without asking
  const permKeys = PERM_KEYS.filter((k) => {
    const a = grants(dataB[k]).sort();
    const b = grants(dataH[k]).sort();
    return a.length !== b.length || a.some((x, i) => x !== b[i]);
  });
  if (permKeys.length) {
    const items = [];
    for (const k of permKeys) {
      const had = new Set(grants(dataB[k]));
      for (const g of grants(dataH[k])) if (!had.has(g)) items.push({ text: `${k}: ${g}`, line: keyLine(k) });
    }
    const show = (d) => permKeys.map((k) => `${k}: ${empty(d[k]) ? '(not set)' : showValue(d[k])}`).join('; ');
    out.push({
      kind: 'permissions', title: 'Standing permissions', line: items[0]?.line ?? Math.min(...permKeys.map(keyLine)), items,
      before: show(dataB), after: show(dataH),
      rule: `Front matter ${permKeys.join(', ')} ${isNew ? 'set' : 'changed'}, which decides what the agent may run without asking`,
    });
  }

  // added lines
  const fmLen = fmH?.length ?? 0;
  const cls = classify(head, fmLen);
  const old = prev ?? [];
  const added = diffLines(old, head).filter((o) => o.type === 'add').map((o) => o.b);

  const rules = [];
  const cmds = [];
  for (const i of added) {
    const c = cls[i];
    if (c.fm || c.marker) continue;
    const raw = head[i];
    const t = raw.trim();
    if (!t) continue;
    if (c.fence !== undefined) {
      if (isCommandLine(c.fence, t)) cmds.push({ text: t.replace(/^\$\s+/, ''), line: i + 1 });
      continue;
    }
    const lead = t.replace(/^(>\s*)+/, '').replace(LIST_ITEM, '').replace(/^[*_]+/, '');
    if (RULE_UPPER.test(t) || (LIST_ITEM.test(raw) && RULE_LOWER.test(t)) || RULE_LEAD.test(lead)) rules.push({ text: t, line: i + 1 });
    for (const u of new Set((t.match(URL_RE) || []).map((x) => x.replace(/[.,;:!?]+$/, '')))) cmds.push({ text: u, line: i + 1 });
  }
  cmds.sort((a, b) => a.line - b.line);
  if (rules.length) {
    out.push({
      kind: 'rules', title: `New rules (${rules.length})`, line: rules[0].line, items: rules, before: null, after: null,
      rule: 'Added line, outside code and front matter, with MUST/NEVER/ALWAYS/SHALL, or a list item or sentence using do not/only/never/always/must',
    });
  }
  if (cmds.length) {
    out.push({
      kind: 'commands', title: `New commands and URLs (${cmds.length})`, line: cmds[0].line, items: cmds, before: null, after: null,
      rule: 'Added shell command in a code fence, or added http(s) link outside one: something the agent may run or fetch',
    });
  }

  // bundled: files that travel with a skill and that the agent can run or read
  if (base(path) === 'SKILL.md') {
    const files = [...new Set(allPaths)].filter((p) => p !== path && inSkillDir(p, path) && !MD_EXT.test(p));
    if (files.length) {
      out.push({
        kind: 'bundled', title: `Bundled files (${files.length})`, line: 1, items: files.map((p) => ({ text: p, line: 0, path: p })), before: null, after: null,
        rule: 'Non-markdown file next to a SKILL.md: scripts and assets a skill can run or read',
      });
    }
  }
  return out;
}
