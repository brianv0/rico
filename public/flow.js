// A review flow is a list of steps. A step is not always "one file": it can be a stretch of a file, a list of things to look at
// (the constructs a page does not show, the open questions) or a comment thread. The base flow (Spec Kit, OpenSpec, Superpowers or
// the plain file list) is built by spec.js; overlays (see overlays.js) add groups of steps to it, and composeFlow puts them together.
// Pure functions (no DOM, no network), so the same code runs in the browser and in the tests.
//
// A step:
//   {id, kind: 'file' | 'section' | 'list' | 'thread',
//    path?, range?: {from, to},            // the file (and lines) a file, section or thread step is about
//    label, sub, unit, unitTitle,          // how it is named in the list and where it is grouped
//    ref: boolean,                         // an unchanged file shown for reference
//    source: flowId,                       // which base flow or overlay made it
//    exit: 'viewed' | 'answered' | 'none', // what leaving it means
//    items?: [...]}                        // the rows of a list step
// `id` is stable between recomputations: `${source}:${path}`, `${source}:${path}#L${from}`, or `${source}:${key}` for a list.

export const fileStepId = (source, path) => `${source}:${path}`;
export const sectionStepId = (source, path, from) => `${source}:${path}#L${from}`;
export const listStepId = (source, key) => `${source}:${key}`;

const sectionOf = (s) => ({ unit: '', unitTitle: '', ref: false, sub: '', exit: 'none', ...s });

/** A step that is a whole file. */
export function fileStep(s) { return sectionOf({ exit: 'viewed', ...s, kind: 'file', id: s.id || fileStepId(s.source, s.path) }); }
/** A step that is part of a file: lines from..to. */
export function sectionStep(s) { return sectionOf({ exit: 'viewed', ...s, kind: 'section', id: s.id || sectionStepId(s.source, s.path, s.range.from) }); }
/** A step that is a list of things (hidden constructs, open questions); `key` names it within its source. */
export function listStep(s) { return sectionOf({ ...s, kind: 'list', id: s.id || listStepId(s.source, s.key), items: s.items || [] }); }
/** A step that is one comment thread. */
export function threadStep(s) { return sectionOf({ ...s, kind: 'thread', id: s.id || sectionStepId(s.source, s.path, s.range.from) }); }

/**
 * Overlays on a base flow. Each overlay is {id, groups: [{key, title, placement, steps}]}, in the order the overlays are offered.
 *   placement: 'first' | 'last' | {after: path} (the end of that file's group) | {beside: path} (right after that file's step)
 * A step whose id is already there is dropped (the first one wins). An overlay group with an unknown path goes last.
 */
export function composeFlow(base, overlays = []) {
  const seen = new Set();
  const take = (s) => { if (seen.has(s.id)) return false; seen.add(s.id); return true; };
  const first = [];
  const last = [];
  const beside = new Map(); // base step id -> steps to put right after it
  const baseSteps = base.filter(take);
  const firstOf = (path) => baseSteps.find((s) => s.path === path && s.kind === 'file') || baseSteps.find((s) => s.path === path);
  const endOfGroup = (step) => { // the last step of the run of steps that share this one's unit
    let i = baseSteps.indexOf(step);
    while (i + 1 < baseSteps.length && baseSteps[i + 1].unit === step.unit) i++;
    return baseSteps[i];
  };
  for (const ov of overlays) {
    for (const g of ov.groups || []) {
      const steps = (g.steps || []).map((s) => ({ ...s, source: s.source || ov.id, overlay: ov.id, unit: s.unit || g.key, unitTitle: s.unitTitle || g.title })).filter(take);
      if (!steps.length) continue;
      const pl = g.placement || 'last';
      const anchor = pl && typeof pl === 'object' ? firstOf(pl.beside ?? pl.after) : null;
      if (pl === 'first') first.push(...steps);
      else if (!anchor) last.push(...steps);
      else {
        const at = pl.beside != null ? anchor : endOfGroup(anchor);
        beside.set(at.id, [...(beside.get(at.id) || []), ...steps]);
      }
    }
  }
  const out = [...first];
  for (const s of baseSteps) { out.push(s); if (beside.has(s.id)) out.push(...beside.get(s.id)); }
  return [...out, ...last];
}

/**
 * The same flow after its inputs changed (a text arrived, a thread was added). The reviewer must not be moved: a new step that
 * would land before the step they are on is put right after it instead, so numbers ahead of them change but nothing is skipped.
 */
export function stabilize(prev, next, curId) {
  const at = next.findIndex((s) => s.id === curId);
  if (!prev?.length || at < 0) return next;
  const known = new Set(prev.map((s) => s.id));
  const early = next.slice(0, at).filter((s) => !known.has(s.id));
  if (!early.length) return next;
  const gone = new Set(early.map((s) => s.id));
  const out = next.filter((s) => !gone.has(s.id));
  out.splice(out.findIndex((s) => s.id === curId) + 1, 0, ...early);
  return out;
}

/** The files the steps are about, in the order each first appears: the order of the cards. */
export function stepPaths(steps) {
  const seen = new Set();
  const out = [];
  for (const s of steps) if (s.path && !seen.has(s.path)) { seen.add(s.path); out.push(s.path); }
  return out;
}

/** Section steps of a file that have not been left yet: the file counts as viewed when this is empty. */
export function sectionsLeft(steps, path, visited) {
  return steps.filter((s) => s.path === path && s.kind === 'section' && s.exit === 'viewed' && !visited.has(s.id));
}

/** Where a step sits for a file card's footer: the step the reviewer is on if it is about this file, else the file's first step. */
export function stepForPath(steps, path, curId) {
  const cur = steps.find((s) => s.id === curId);
  if (cur && cur.path === path) return cur;
  return steps.find((s) => s.path === path && s.kind === 'file') || steps.find((s) => s.path === path) || null;
}
