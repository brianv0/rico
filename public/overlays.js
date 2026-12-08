// Overlays: layers of review steps that sit on top of a base flow (Spec Kit, OpenSpec, Superpowers or the plain file list).
// Each overlay is a pure function of what the page knows, so it runs in the browser and in the tests:
//   run(ctx) -> {groups: [{key, title, placement, steps}], count, defaultOn, ...}
//   ctx = {allPaths (every changed path, markdown or not), files: [{path, format, ref, lines, base, added}], threads, me, since, info, md}
//     files:   the changed files and the unchanged references, with their format (formats.js), their text (`lines`, null while not loaded), the text at the
//              base commit when known, and the new-side lines the PR adds or changes (`added`, a Set; null = every line)
//     threads: the review threads ({id, path, start, end, msgs: [{user}], info: {resolved}})
//     since:   {kind, runsByPath} when the page is comparing with the viewer's last review, else null
// An overlay with nothing to say returns no groups; `count` is what the menu shows next to its name.
import { listStep, sectionStep, threadStep } from './flow.js';
import { hiddenConstructs, summarizeHidden, HIDDEN_KINDS } from './hidden.js';
import { instructionKind, instructionChanges, reviewBanner, INSTRUCTION_HINTS } from './instructions.js';
import { findQuestions } from './spec.js';
import { unrequested } from './anchor.js';

const baseName = (p) => p.slice(p.lastIndexOf('/') + 1);
const overlaps = (a1, a2, b1, b2) => a1 <= b2 && b1 <= a2;
const allPaths = (ctx) => ctx.allPaths || ctx.files.filter((f) => !f.ref).map((f) => f.path);
const loaded = (ctx) => ctx.files.filter((f) => !f.ref && f.lines?.length);

// ---------- M5: not shown on the page ----------
function notShown(ctx) {
  const items = [];
  for (const f of loaded(ctx)) for (const h of hiddenConstructs(f.lines, { changed: f.added || null, md: ctx.md, format: f.format })) items.push({ ...h, path: f.path, title: HIDDEN_KINDS[h.kind] || h.kind });
  const sum = summarizeHidden(items);
  const touched = ctx.files.some((f) => !f.ref && instructionKind(f.path, allPaths(ctx)));
  const groups = items.length ? [{ key: 'hidden', title: 'Not shown on the page', placement: 'first', steps: [listStep({ source: 'hidden', key: 'hidden', label: 'Not shown on the page', sub: String(items.length), items, hint: 'Text this page does not render, that you would not see on GitHub’s rendered view either: comments, hidden HTML, invisible characters. Unknown ones are open; known tool directives are folded.', exit: 'none' })] }] : [];
  return { groups, count: items.length, unknown: sum.unknown, defaultOn: sum.unknown > 0 || (touched && items.length > 0) };
}

// ---------- M6: agent instructions ----------
function instructions(ctx) {
  const all = allPaths(ctx);
  const groups = [];
  let count = 0;
  for (const f of ctx.files) {
    if (f.ref || !f.lines) continue;
    const kind = instructionKind(f.path, all);
    if (!kind) continue;
    const hints = (INSTRUCTION_HINTS[kind] || []).map((h) => h.q);
    const steps = [];
    for (const c of instructionChanges({ path: f.path, base: f.base ?? null, head: f.lines, allPaths: all })) {
      steps.push(sectionStep({ source: 'instructions', path: f.path, range: { from: c.line, to: c.items?.at(-1)?.line || c.line }, id: `instructions:${f.path}#${c.kind}`, label: c.title, sub: baseName(f.path), hint: `${c.rule}.`, questions: hints, change: c }));
    }
    if (steps.length) { groups.push({ key: `instructions:${f.path}`, title: 'Agent instructions', placement: { beside: f.path }, steps }); count += steps.length; }
  }
  const banner = reviewBanner(all);
  return { groups, count, defaultOn: count > 0 || !!banner, banner };
}

// ---------- M7: open questions, closed by an answer ----------
/** The state of one question given the threads on its lines: open, answered (you wrote on it, or someone replied) or settled (resolved). */
export function questionState(q, threads, me) {
  const on = (threads || []).filter((t) => t.kind === 'review' && t.path === q.path && overlaps(q.line, q.endLine, t.start, t.end));
  if (on.some((t) => t.info?.resolved)) return 'settled';
  if (on.some((t) => t.msgs.length > 1 || (me && t.msgs.some((m) => m.user === me)))) return 'answered';
  return 'open';
}
export function openQuestions(ctx) {
  const items = [];
  for (const f of ctx.files) {
    if (!f.lines) continue;
    for (const q of findQuestions(f.lines)) items.push({ ...q, path: f.path, ref: !!f.ref, state: questionState({ ...q, path: f.path }, ctx.threads, ctx.me) });
  }
  return items;
}
function questions(ctx) {
  const items = openQuestions(ctx);
  const open = items.filter((q) => q.state === 'open').length;
  const step = listStep({ source: 'questions', key: 'open', label: 'Open questions', sub: String(items.length), items, exit: 'answered', hint: 'Questions the documents ask you to settle. A question is answered when you comment on its lines or someone replies; it is settled when its thread is resolved.' });
  return { groups: items.length ? [{ key: 'questions', title: 'Open questions', placement: 'first', steps: [step] }] : [], count: items.length, open, defaultOn: items.length > 0 && !!ctx.info };
}

// ---------- M8: round two ----------
const KIND_LABEL = { added: 'Added text', edited: 'Edited text', removed: 'Removed text' };
function roundTwo(ctx) {
  if (!ctx.since || ctx.since.kind !== 'review') return { groups: [], count: 0, defaultOn: false, empty: 'no earlier review of yours' };
  const mine = (ctx.threads || []).filter((t) => t.kind === 'review' && !t.local && t.path && (ctx.me ? t.msgs.some((m) => m.user === ctx.me) : false));
  const threadSteps = mine.map((t) => {
    const last = t.msgs[t.msgs.length - 1];
    const changed = !!t.sinceChanged || (!!t.reanchor && t.reanchor.how !== 'exact' && t.reanchor.how !== 'rewrapped');
    return threadStep({ source: 'roundtwo', path: t.path, range: { from: t.start, to: t.end }, id: `roundtwo:thread:${t.id}`, label: `Your thread · line ${t.start}`, sub: baseName(t.path), hint: `${last.user === ctx.me ? 'No reply yet' : `${last.user} replied`}${changed ? ' · the text it was on changed' : ' · the text it was on is the same'}`, thread: t });
  });
  const extra = unrequested(ctx.since.runsByPath, mine.map((t) => ({ path: t.path, start: t.start, end: t.end })), 3);
  const extraSteps = extra.map((x) => sectionStep({ source: 'roundtwo', path: x.path, range: { from: x.from, to: x.to }, id: `roundtwo:${x.path}#L${x.from}`, label: KIND_LABEL[x.kind], sub: `${baseName(x.path)} · probably not about a comment`, hint: 'Changed since your review, and not near any comment of yours. Check that it is intended.' }));
  const groups = [];
  if (threadSteps.length) groups.push({ key: 'round2-threads', title: 'Your threads', placement: 'first', steps: threadSteps });
  if (extraSteps.length) groups.push({ key: 'round2-new', title: 'Changed since your review, near no thread', placement: 'first', steps: extraSteps });
  return { groups, count: threadSteps.length + extraSteps.length, defaultOn: threadSteps.length + extraSteps.length > 0 };
}

/** The overlays in the fixed order their 'first' groups appear. */
export const OVERLAYS = [
  { id: 'hidden', name: 'Not shown on the page', blurb: 'Comments, hidden HTML and invisible characters the page does not render', run: notShown },
  { id: 'roundtwo', name: 'Since your review', blurb: 'Your threads, and what changed since your review that nobody asked for', run: roundTwo },
  { id: 'questions', name: 'Open questions', blurb: 'Questions and assumptions the documents ask you to settle', run: questions },
  { id: 'instructions', name: 'Agent instructions', blurb: 'What changed in AGENTS.md, skills and rules, in terms of effect', run: instructions },
];

/**
 * Run the overlays. `pref` is {overlayId: 'on' | 'off'} (absent = the overlay's own default).
 *   -> [{id, name, blurb, on, count, result}] for every overlay, and `active`: the {id, groups} of those that are on, ready for composeFlow
 */
export function runOverlays(ctx, pref = {}) {
  const list = OVERLAYS.map((o) => {
    let result;
    try { result = o.run(ctx); } catch { result = { groups: [], count: 0, defaultOn: false }; } // an overlay must never break the review
    const count = result.count || 0;
    const on = count > 0 && (pref[o.id] === 'on' || (pref[o.id] !== 'off' && !!result.defaultOn)); // a layer with nothing to show is never on, whatever was chosen elsewhere
    return { id: o.id, name: o.name, blurb: o.blurb, on, count, empty: count ? '' : result.empty || 'none here', result };
  });
  const active = list.filter((o) => o.on).map((o) => ({ id: o.id, groups: o.result.groups }));
  return { list, active };
}
