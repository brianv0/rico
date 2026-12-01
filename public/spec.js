// Spec-driven development, as a reviewer sees it.
//
// AI spec-driven workflows (Spec Kit, OpenSpec, Superpowers) all write markdown artifacts into the repo and ask a human to
// review them before the agent goes on. This module recognises which workflow a pull request belongs to from its changed
// paths, puts the artifacts in the order a reviewer should read them, and finds the open questions and ids inside them.
// Pure functions only (no DOM, no network), so the same code runs in the browser and in the tests.
//
// Layouts are taken from each project's own templates and docs. Presets and custom schemas can move things, so every
// result carries a `confidence` and the page lets the reviewer switch the mode off or pick another framework.

import { fileStep } from './flow.js';

const natural = (a, b) => String(a).localeCompare(String(b), 'en', { numeric: true });
const base = (p) => p.slice(p.lastIndexOf('/') + 1);

export const ROLE_LABEL = {
  constitution: 'Constitution', spec: 'Spec', checklist: 'Checklist', plan: 'Plan', research: 'Research', 'data-model': 'Data model',
  contract: 'Contract', quickstart: 'Quickstart', tasks: 'Tasks', proposal: 'Proposal', delta: 'Spec changes', current: 'Current spec',
  design: 'Design', 'main-spec': 'Main spec', other: 'Other',
};

/**
 * A short prompt for what to look for in each kind of artifact, by framework: ROLE_HINT[framework][role], with `_` as the fallback.
 * The questions follow the themes each project's own review guidance raises (Spec Kit's spec checklist: testable, unambiguous,
 * scoped requirements; OpenSpec's guidance on reviewing a change: proposal before specs, scenarios per requirement, tasks that
 * trace back). They are our wording, not quotes.
 */
const HINT_BASE = {
  spec: 'Is every requirement testable? Are the [NEEDS CLARIFICATION] questions answered, and is anything out of scope?',
  checklist: 'Does the checklist cover what the spec promises?',
  plan: 'Does the plan follow the spec and the constitution, with no surprise technology or scope?',
  research: 'Do the decisions here match the plan?',
  'data-model': 'Do the entities cover every requirement in the spec?',
  contract: 'Do the interfaces cover every requirement in the spec?',
  quickstart: 'Could someone follow this and see the feature work?',
  tasks: 'Does every requirement map to a task, in a sensible order?',
  proposal: 'Does this match what was asked? Is anything out of scope?',
  delta: 'Is every requirement testable, with at least one scenario?',
  current: 'What the spec says today, for comparison with the changes above.',
  design: 'Does the design fit the goal, and are the alternatives fair?',
  constitution: 'The project rules the plan must follow.',
};
export const ROLE_HINT = {
  _: HINT_BASE,
  speckit: {
    ...HINT_BASE,
    spec: 'Is every requirement testable and unambiguous? Are the [NEEDS CLARIFICATION] questions answered, and is anything out of scope?',
    checklist: 'Does the checklist cover what the spec promises, and are the unchecked items real gaps?',
    plan: 'Does the plan follow the spec and the constitution, with no surprise technology or scope?',
    tasks: 'Does every requirement map to a task, in a sensible order, with tests before code?',
  },
  openspec: {
    ...HINT_BASE,
    proposal: 'Does this match what was asked? Is the scope (and what is out of scope) clear before you read the specs?',
    delta: 'Does every requirement have at least one scenario, and is each ADDED, MODIFIED or REMOVED section what the proposal says?',
    design: 'Does the design fit the proposal, and are the alternatives fair?',
    tasks: 'Does every task trace back to a requirement, and does every requirement have a task?',
    current: 'The spec as it stands today, for comparison with the changes above.',
  },
  superpowers: {
    ...HINT_BASE,
    design: 'Does the design fit the goal, and are the alternatives fair? Is anything left open?',
    plan: 'Does each task follow from the design, in small steps that can each be checked?',
  },
};
export const roleHint = (framework, role) => ROLE_HINT[framework]?.[role] || ROLE_HINT._[role] || '';

// ---------- the frameworks ----------

const SPECKIT_ORDER = { spec: 10, checklist: 20, plan: 30, research: 40, 'data-model': 50, contract: 60, quickstart: 70, tasks: 80 };
function speckitRole(rel) {
  if (rel === 'spec.md') return 'spec';
  if (/^checklists\/.+\.md$/i.test(rel)) return 'checklist';
  if (rel === 'plan.md') return 'plan';
  if (rel === 'research.md') return 'research';
  if (rel === 'data-model.md') return 'data-model';
  if (/^contracts\/.+\.md$/i.test(rel)) return 'contract';
  if (rel === 'quickstart.md') return 'quickstart';
  if (rel === 'tasks.md') return 'tasks';
  return null;
}
export const SPECKIT_CONSTITUTION = ['.specify/memory/constitution.md', 'memory/constitution.md'];

function detectSpeckit(paths) {
  const dirs = new Map();
  const units = [];
  let matched = 0;
  for (const path of paths) {
    if (SPECKIT_CONSTITUTION.includes(path)) {
      units.push({ key: 'constitution', title: 'Constitution', dir: base(path) === path ? '' : path.slice(0, path.lastIndexOf('/')), order: -1, files: [{ path, role: 'constitution', order: 0 }], sure: true });
      matched++;
      continue;
    }
    const m = /^specs\/([^/]+)\/(.+)$/.exec(path);
    if (!m) continue;
    const role = speckitRole(m[2]);
    if (!role) continue;
    matched++;
    if (!dirs.has(m[1])) dirs.set(m[1], { key: `specs/${m[1]}`, title: m[1], dir: `specs/${m[1]}`, order: 0, files: [], sure: /^\d{3,}-/.test(m[1]) });
    dirs.get(m[1]).files.push({ path, role, order: SPECKIT_ORDER[role] });
  }
  for (const u of dirs.values()) {
    u.files.sort((a, b) => a.order - b.order || natural(a.path, b.path));
    u.sure = u.sure || new Set(u.files.map((f) => f.role)).size >= 2;
    units.push(u);
  }
  units.sort((a, b) => a.order - b.order || natural(a.title, b.title));
  return { units, matched, confidence: units.some((u) => u.sure) ? 'high' : 'low' };
}

function detectOpenspec(paths) {
  const changes = new Map();
  const main = [];
  let matched = 0;
  const unit = (key, title, order) => { if (!changes.has(key)) changes.set(key, { key, title, dir: key, order, files: [], sure: true }); return changes.get(key); };
  for (const path of paths) {
    let m = /^openspec\/changes\/archive\/([^/]+)\/(proposal|design|tasks)\.md$/.exec(path);
    if (m) { unit(`openspec/changes/archive/${m[1]}`, `${m[1]} (archived)`, 2).files.push({ path, role: m[2] === 'proposal' ? 'proposal' : m[2], order: { proposal: 10, design: 30, tasks: 40 }[m[2]] }); matched++; continue; }
    m = /^openspec\/changes\/archive\/([^/]+)\/specs\/(.+)\/spec\.md$/.exec(path);
    if (m) { unit(`openspec/changes/archive/${m[1]}`, `${m[1]} (archived)`, 2).files.push({ path, role: 'delta', order: 20, domain: m[2] }); matched++; continue; }
    m = /^openspec\/changes\/([^/]+)\/(proposal|design|tasks)\.md$/.exec(path);
    if (m && m[1] !== 'archive') { unit(`openspec/changes/${m[1]}`, m[1], 0).files.push({ path, role: m[2], order: { proposal: 10, design: 30, tasks: 40 }[m[2]] }); matched++; continue; }
    m = /^openspec\/changes\/([^/]+)\/specs\/(.+)\/spec\.md$/.exec(path);
    if (m && m[1] !== 'archive') { unit(`openspec/changes/${m[1]}`, m[1], 0).files.push({ path, role: 'delta', order: 20, domain: m[2] }); matched++; continue; }
    m = /^openspec\/specs\/(.+)\/spec\.md$/.exec(path);
    if (m) { main.push({ path, role: 'main-spec', order: 10, domain: m[1] }); matched++; }
  }
  const units = [...changes.values()];
  for (const u of units) {
    u.files.sort((a, b) => a.order - b.order || natural(a.domain || a.path, b.domain || b.path));
    u.files.filter((f) => f.role === 'delta').forEach((f, i) => { f.order = 20 + i * 0.01; }); // each delta its own place, so its current spec can sit right after it
  }
  if (main.length) units.push({ key: 'openspec/specs', title: 'Main specs', dir: 'openspec/specs', order: 1, files: main.sort((a, b) => natural(a.domain, b.domain)), sure: true });
  units.sort((a, b) => a.order - b.order || natural(a.title, b.title));
  return { units, matched, confidence: 'high' };
}

const SP_RE = /^docs\/superpowers\/(specs|plans)\/(.+\.md)$/;
const spSlug = (file) => file.replace(/\.md$/, '').replace(/^\d{4}-\d{2}-\d{2}-/, '').replace(/-design$/, '');
function detectSuperpowers(paths) {
  const byTopic = new Map();
  let matched = 0;
  for (const path of paths) {
    const m = SP_RE.exec(path);
    if (!m) continue;
    matched++;
    const slug = spSlug(base(m[2]));
    if (!byTopic.has(slug)) byTopic.set(slug, { key: `superpowers/${slug}`, title: slug, dir: 'docs/superpowers', order: 0, files: [], sure: true, date: (/^(\d{4}-\d{2}-\d{2})-/.exec(base(m[2])) || [])[1] || '' });
    byTopic.get(slug).files.push(m[1] === 'specs' ? { path, role: 'design', order: 10 } : { path, role: 'plan', order: 20 });
  }
  const units = [...byTopic.values()];
  for (const u of units) u.files.sort((a, b) => a.order - b.order || natural(a.path, b.path));
  units.sort((a, b) => natural(a.date, b.date) || natural(a.title, b.title));
  units.forEach((u, i) => { u.order = i; });
  return { units, matched, confidence: 'high' };
}

export const FRAMEWORKS = [
  { id: 'speckit', name: 'Spec Kit', detect: detectSpeckit },
  { id: 'openspec', name: 'OpenSpec', detect: detectOpenspec },
  { id: 'superpowers', name: 'Superpowers', detect: detectSuperpowers },
];

/**
 * Recognise the workflow from a PR's changed paths. `force` is a framework id to use whatever the paths look like.
 *   -> {id, name, confidence: 'high' | 'low', units: [{key, title, dir, files: [{path, role, order}]}], paths: Set} | null
 */
export function detectSpec(paths, force = '') {
  const list = (paths || []).filter(Boolean);
  let best = null;
  for (const fw of FRAMEWORKS) {
    if (force && fw.id !== force) continue;
    const r = fw.detect(list);
    if (r.matched && (!best || r.matched > best.matched)) best = { ...r, id: fw.id, name: fw.name, ids: fw.ids };
  }
  if (!best) return null;
  return { id: best.id, name: best.name, ids: best.ids, confidence: best.confidence, units: best.units, paths: new Set(best.units.flatMap((u) => u.files.map((f) => f.path))) };
}

// ---------- reference files: what a reviewer needs beside the changes, but the PR does not touch ----------

/**
 * What to look up on GitHub so unchanged neighbours can sit beside the changed files.
 *   dirs:   directories to list (the unchanged siblings of a changed artifact, e.g. specs/001-x/spec.md next to plan.md)
 *   probes: single files to try (a 404 just means "not there")
 */
export function referencePlan(info, changed = new Set()) {
  const out = { dirs: [], probes: [] };
  if (!info) return out;
  const known = new Set(changed);
  const probe = (path, role, unit, order, domain = '') => { if (!known.has(path) && !out.probes.some((p) => p.path === path)) out.probes.push({ path, role, unit, order, domain }); };
  if (info.id === 'speckit') {
    for (const u of info.units) {
      if (u.key === 'constitution') continue;
      out.dirs.push({ dir: u.dir, unit: u.key }, { dir: `${u.dir}/checklists`, unit: u.key }); // spec.md sits in the feature folder, requirements.md in its checklists/
    }
    if (info.units.some((u) => u.key !== 'constitution')) probe(SPECKIT_CONSTITUTION[0], 'constitution', '_before', -1);
  } else if (info.id === 'openspec') {
    for (const u of info.units) for (const f of u.files) if (f.role === 'delta' && f.domain && !u.key.includes('/archive/')) probe(`openspec/specs/${f.domain}/spec.md`, 'current', u.key, f.order + 0.005, f.domain);
  }
  return out;
}

/** Turn one directory listing (names relative to `dir`) into reference entries for the files the PR did not change. */
export function referencesFromListing(info, unitKey, entries, changed = new Set()) {
  const u = info?.units.find((x) => x.key === unitKey);
  if (!u || info.id !== 'speckit') return [];
  const out = [];
  for (const e of entries || []) {
    if (e.type && e.type !== 'file') continue;
    const path = e.path || `${u.dir}/${e.name}`;
    const rel = path.slice(u.dir.length + 1);
    const role = speckitRole(rel);
    if (!role || changed.has(path)) continue;
    out.push({ path, role, unit: unitKey, order: SPECKIT_ORDER[role] });
  }
  return out;
}

/** Files a document points at that a reviewer will want to open (Superpowers plans name their spec). */
export function referencesFromText(info, path, text) {
  if (!info || info.id !== 'superpowers' || !SP_RE.test(path) || !path.includes('/plans/')) return [];
  const m = /\*\*Spec:\*\*\s*`?([^\s`)]+\.md)`?/.exec(text || '');
  if (!m) return [];
  const spec = m[1].replace(/^\.\//, '');
  return [{ path: spec, role: 'design', unit: info.units.find((u) => u.files.some((f) => f.path === path))?.key || '', order: 10 }];
}

// ---------- the review order ----------

/**
 * The artifacts in the order a reviewer should read them: changed files and unchanged references interleaved by role, grouped
 * by feature / change, with any other changed markdown last.
 *   changed:    Set of reviewable (markdown, not removed) changed paths
 *   references: [{path, role, unit, order}] already confirmed to exist
 *   -> [{path, role, label, sub (the capability, for OpenSpec specs), ref: boolean, unit: key | '', unitTitle}]
 */
export function buildSteps(info, changed, references = []) {
  const steps = [];
  const seen = new Set();
  const source = info?.id || 'plain';
  const add = (s) => { const st = fileStep({ source, ...s }); if (!seen.has(st.id)) { seen.add(st.id); steps.push(st); } };
  if (info) {
    const before = references.filter((r) => r.unit === '_before').sort((a, b) => a.order - b.order);
    for (const r of before) add({ path: r.path, role: r.role, label: ROLE_LABEL[r.role] || r.role, sub: '', ref: true, unit: '', unitTitle: '' });
    for (const u of info.units) {
      const items = [
        ...u.files.filter((f) => changed.has(f.path)).map((f) => ({ path: f.path, role: f.role, order: f.order, ref: false, sub: f.domain || '' })),
        ...references.filter((r) => r.unit === u.key).map((r) => ({ path: r.path, role: r.role, order: r.order, ref: true, sub: r.domain || '' })),
      ].sort((a, b) => a.order - b.order || natural(a.path, b.path));
      for (const it of items) add({ path: it.path, role: it.role, label: ROLE_LABEL[it.role] || it.role, sub: it.sub, ref: it.ref, unit: u.key, unitTitle: u.title });
    }
  }
  for (const p of [...changed].sort(natural)) add({ path: p, role: 'other', label: ROLE_LABEL.other, sub: '', ref: false, unit: '', unitTitle: info ? 'Other files' : '' });
  return steps;
}

// ---------- markers and ids inside a document ----------

const fenced = (lines) => {
  let open = '';
  return lines.map((l) => {
    const m = /^\s*(```+|~~~+)/.exec(l);
    if (m) { if (!open) { open = m[1][0]; return true; } if (m[1][0] === open) { open = ''; return true; } }
    return !!open;
  });
};

/** A line with its inline code spans blanked out (same length, so positions hold). */
const noCode = (l) => l.replace(/(`+)(?:(?!\1).)+\1/g, (m) => ' '.repeat(m.length));

/**
 * Open questions a reviewer is being asked to settle: `[NEEDS CLARIFICATION: …]`, TBD, TODO (not inside code). A question has its
 * reason after the colon; Spec Kit's own checklist says "No [NEEDS CLARIFICATION] markers remain", which is not one.
 * -> [{line, kind, text}]
 */
export function findMarkers(lines) {
  const code = fenced(lines);
  const out = [];
  lines.forEach((raw, i) => {
    if (code[i]) return;
    const l = noCode(raw); // a marker quoted in `code` is being talked about, not asked
    for (const m of l.matchAll(/\[NEEDS CLARIFICATION:\s*([^\]\s][^\]]*)\]|\bTBD\b|\bTODO\b/g)) out.push({ line: i + 1, kind: m[0].startsWith('[') ? 'clarify' : 'todo', text: (m[1] || m[0]).trim() });
  });
  return out;
}

const QUESTION_HEAD = /^(#{1,6})\s+(open questions?|unresolved questions?|questions? for (?:the )?reviewers?|review focus|assumptions?)\b[^\n]*$/i;
const LIST_ITEM = /^(\s*)(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?(.*)$/;

/**
 * Everything a document asks its reader to settle, the way a planner writes it: not only `[NEEDS CLARIFICATION: …]`, but the
 * items of an "Open questions" / "Unresolved questions" / "Questions for reviewers" / "Review focus" / "Assumptions" section, KEP's
 * `<<[UNRESOLVED …]>>` blocks, and the entries of Spec Kit's `## Clarifications` that have no answer yet.
 * -> [{line, endLine, kind: 'question' | 'assumption' | 'clarify', text, rule}] in document order (lines 1-based, not inside code).
 * `rule` says which pattern found it, so a reviewer can see why a line is listed.
 */
export function findQuestions(lines) {
  const code = fenced(lines);
  const out = [];
  for (const m of findMarkers(lines)) if (m.kind === 'clarify') out.push({ line: m.line, endLine: m.line, kind: 'clarify', text: m.text, rule: 'a [NEEDS CLARIFICATION: …] marker' });
  let section = null; // {level, kind, rule}
  let item = null;
  const close = () => { if (item) { out.push(item); item = null; } };
  const last = (i) => { let e = i; while (e > item.line && !lines[e - 1].trim()) e--; return e; };
  lines.forEach((l, i) => {
    if (code[i]) return;
    const h = /^(#{1,6})\s+(.*)$/.exec(l);
    if (h) {
      if (item) { item.endLine = last(i); close(); }
      if (section && h[1].length <= section.level) section = null;
      const q = QUESTION_HEAD.exec(l);
      if (q) section = { level: h[1].length, kind: /assumption/i.test(q[2]) ? 'assumption' : 'question', rule: `an item under “${h[2].trim()}”`, clar: false };
      else if (/^clarifications?\b/i.test(h[2].trim())) section = { level: h[1].length, kind: 'clarify', rule: 'an unanswered entry under “Clarifications”', clar: true };
      else if (section?.clar && h[1].length > section.level) { /* a session heading inside Clarifications */ } else if (section) section = section.clar && h[1].length > section.level ? section : null;
      return;
    }
    const kep = /<<\[UNRESOLVED\b([^\]]*)\]>>/.exec(noCode(l));
    if (kep) out.push({ line: i + 1, endLine: i + 1, kind: 'question', text: (kep[1].trim() || 'Unresolved').replace(/^[:\s-]+/, ''), rule: 'a KEP <<[UNRESOLVED]>> block' });
    if (!section) return;
    const m = LIST_ITEM.exec(l);
    if (m && m[1].length <= 1) { // a top-level item; deeper lines belong to it
      if (item) { item.endLine = last(i); close(); }
      item = { line: i + 1, endLine: i + 1, kind: section.kind, text: m[2].trim(), rule: section.rule, clar: section.clar };
    } else if (item && l.trim() && /^\s{2,}/.test(l)) item.text += ' ' + l.trim();
    else if (item && l.trim() && !m) { item.endLine = last(i); close(); }
  });
  if (item) { item.endLine = last(lines.length); close(); }
  const keep = out.filter((q) => {
    if (!q.clar) return true;
    return !/(?:→|->|=>)\s*A:|\bA:\s*\S/.test(q.text) && /\bQ:|\?/.test(q.text); // an entry with its answer is settled; one without is open
  }).map(({ clar, ...q }) => q);
  return keep.sort((a, b) => a.line - b.line || a.endLine - b.endLine);
}

/** The pattern (as source, flags added by the caller) that finds an id in running text. */
export const ID_SRC = String.raw`\b(?:(?:FR|NFR|SC)-\d{1,4}|T\d{3,4}|US\d{1,3}|Task \d{1,3}(?:\.\d{1,3})?)\b`;
const normId = (s) => String(s).replace(/\s+/g, ' ').trim();
export { normId as normalizeId };
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The pattern that finds ids in running text, including `Requirement: <name>` for each requirement the documents define. */
export function idPattern(table) {
  const names = [...(table?.keys() || [])].filter((k) => k.startsWith('Requirement: ')).sort((a, b) => b.length - a.length).map(escRe);
  return names.length ? `${ID_SRC}|(?<![\\w])(?:${names.join('|')})(?![\\w])` : ID_SRC;
}

// How each framework defines its ids. A rule reads one line and says which id it defines, or nothing.
const R = (re, make) => (l) => { const m = re.exec(l); return m ? make(m) : null; };
const REQ_ID = R(/^\s*(?:[-*+]|\d+\.)\s+\*\*((?:FR|NFR|SC)-\d{1,4})\*\*/, (m) => ({ id: m[1], kind: 'requirement' }));
const REQ_HEAD = R(/^#{2,6}\s+((?:FR|NFR|SC)-\d{1,4})\b/, (m) => ({ id: m[1], kind: 'requirement' }));
const TASK_T = R(/^\s*(?:[-*+]\s+)?(?:\[[ xX]\]\s+)?(T\d{3,4})\b/, (m) => ({ id: m[1], kind: 'task' }));
const STORY = R(/^#{2,6}\s+User Story (\d{1,3})\b/i, (m) => ({ id: `US${m[1]}`, kind: 'story' }));
const TASK_HEAD = R(/^#{2,6}\s+Task (\d{1,3})\b/, (m) => ({ id: `Task ${m[1]}`, kind: 'task' }));
const TASK_NUM = R(/^\s*[-*+]\s+\[[ xX]\]\s+(\d{1,3}\.\d{1,3})\b/, (m) => ({ id: `Task ${m[1]}`, kind: 'task' })); // OpenSpec: "- [ ] 2.3 …"
const REQ_NAMED = R(/^#{2,6}\s+Requirement:\s*(\S.*?)\s*#*\s*$/, (m) => ({ id: `Requirement: ${normId(m[1])}`, kind: 'requirement' })); // OpenSpec: "### Requirement: <name>"
export const ID_RULES = {
  speckit: [REQ_ID, REQ_HEAD, TASK_T, STORY, TASK_HEAD],
  openspec: [REQ_NAMED, TASK_NUM, TASK_HEAD],
  superpowers: [TASK_HEAD, REQ_ID, REQ_HEAD, TASK_T],
};
for (const f of FRAMEWORKS) f.ids = ID_RULES[f.id]; // each framework's own id rules, so a declared flow can bring its own
const ALL_RULES = [REQ_ID, REQ_HEAD, TASK_T, STORY, TASK_HEAD, TASK_NUM, REQ_NAMED];

/** Where each id is defined in one document, by one framework's rules (all of them when none is given). -> [{id, line, kind}] (line is 1-based) */
export function indexIds(lines, rules = ALL_RULES) {
  const code = fenced(lines);
  const out = [];
  lines.forEach((l, i) => {
    if (code[i]) return;
    for (const r of rules) { const d = r(l); if (d) { out.push({ ...d, line: i + 1 }); break; } }
  });
  return out;
}

/**
 * One id -> definition table over several documents, read in review order (the first definition wins, so FR-001 resolves to the
 * spec, not to a plan that repeats it).  entries: [{path, lines}]  ->  Map(id -> {path, line, kind})
 */
export function buildIdIndex(entries, rules) {
  const map = new Map();
  for (const e of entries) for (const d of indexIds(e.lines, rules)) if (!map.has(d.id)) map.set(d.id, { path: e.path, line: d.line, kind: d.kind });
  return map;
}

/**
 * One table per unit (a Spec Kit feature, an OpenSpec change, a Superpowers plan): FR-001 or "Task 1" in one means that unit's own,
 * never another's. entries: [{path, unit, lines}] in review order; rules: ID_RULES[framework]  ->  Map(unit -> Map(id -> {path, line, kind}))
 */
export function buildIdIndexByUnit(entries, rules) {
  const by = new Map();
  for (const e of entries) { const k = e.unit || ''; if (!by.has(k)) by.set(k, []); by.get(k).push(e); }
  return new Map([...by].map(([k, list]) => [k, buildIdIndex(list, rules)]));
}

/** Counts for the step list: open markers and defined ids in one document. */
export function summarize(lines) {
  const markers = findMarkers(lines);
  return { questions: markers.filter((m) => m.kind === 'clarify').length, todos: markers.filter((m) => m.kind === 'todo').length, ids: indexIds(lines).length };
}
