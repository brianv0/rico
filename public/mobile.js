// The phone layer: on a narrow screen the comments leave the margin.
//   - Reading: a slim rail at the right edge of the text carries one chip per passage that has threads (count, coloured by state).
//   - While text is selected, a "+" stands there beside its paragraph (and one for the list, table or quote it is in): one tap
//     comments on the whole of it. With nothing selected the rail has only the chips.
//   - Tapping a chip opens that passage's threads on their own full screen, with the passage quoted at the top, arrows to the next
//     and previous passage that has comments, and a button to comment on the passage.
// The thread cards are the same elements the desktop margin uses (reply, edit, resolve, reactions all keep working): on a phone the
// margin is simply a hidden column that turns into that screen, and only the tapped passage's cards are shown in it.
// The pure parts (grouping, chip state, spreading) are exported and tested; the DOM part is `createPhone`.
import { icon } from './icons.js';

// One history entry stands for "an overlay is open" (the threads screen, the thread list), so the phone's Back button closes it, and
// moving from one overlay to another does not stack entries.
let entry = false;
const enter = () => { if (!entry) { try { history.scrollRestoration = 'manual'; } catch { /* old browser */ } history.pushState({ ricoOverlay: 1 }, '', location.href); entry = true; } };
const leave = (fromPop) => { if (entry && !fromPop) history.back(); entry = false; };
/** Give the overlay's entry back and wait until the browser has done so, so what follows (opening another file, which rewrites the
 * address) lands on the page's own entry and not on the overlay's. */
const leaveDone = () => new Promise((done) => {
  if (!entry) return done();
  const t = setTimeout(fin, 500);
  function fin() { clearTimeout(t); removeEventListener('popstate', fin); done(); }
  addEventListener('popstate', fin);
  leave();
});
// Going back to the page's entry must not put the scroll back where it was when the overlay opened (the reader may have jumped to
// another passage since): the entry is marked before the overlay's is pushed, and unmarked once the overlay is gone.
if (typeof addEventListener === 'function') addEventListener('popstate', () => { entry = false; setTimeout(() => { if (!entry) try { history.scrollRestoration = 'auto'; } catch { /* old browser */ } }, 100); });
/** Escape pressed in a comment box (or anything typed in) belongs to that box, not to the screen behind it. */
const typing = (e) => !!e.target?.closest?.('textarea, input, select, [contenteditable], #composer');

export const PHONE_QUERY = '(max-width: 700px)';
export const CHIP_GAP = 36; // px between chips down the rail (a chip is a 44px-wide, 36px-tall tap target)

/** Threads that sit on the same passage (the same first block) become one group, in the order the passages come in the text.
 * items: [{blocks: [node], ...}]; keyOf(node) names a block; cmp(a, b) orders two blocks by position in the document. -> [{key, block, items}] */
export function groupByBlock(items, keyOf, cmp) {
  const groups = new Map();
  for (const it of items) {
    const block = it.blocks?.[0];
    if (!block) continue;
    const key = it.whole ? WHOLE_FILE : keyOf(block); // comments on the whole file are a group of their own, at the top of the file
    if (!groups.has(key)) groups.set(key, { key, block, items: [] });
    groups.get(key).items.push(it);
  }
  return [...groups.values()].sort((a, b) => cmp(a.block, b.block) || (a.key === WHOLE_FILE ? -1 : b.key === WHOLE_FILE ? 1 : 0));
}
/** The group key of the comments about the whole file (items marked `whole`), rather than about a passage. */
export const WHOLE_FILE = 'whole-file';

/** What a chip says about its threads: 'open' (any thread still open), else 'pending' (only drafts in your review), else 'resolved'. */
export function chipState(items) {
  const live = items.filter((it) => !it.th.info?.resolved);
  if (live.some((it) => !it.th.pending)) return 'open';
  if (live.length) return 'pending';
  return 'resolved';
}

/** Chips are pushed down so no two are closer than `gap`. wants: tops in text order (not necessarily sorted). -> tops, same order. */
export function spreadChips(wants, gap = CHIP_GAP) {
  const order = wants.map((w, i) => i).sort((a, b) => wants[a] - wants[b] || a - b);
  const out = new Array(wants.length);
  let y = -Infinity;
  for (const i of order) { y = Math.max(wants[i], y + gap); out[i] = y; }
  return out;
}

export const chipLabel = (items, whole = false) => {
  // a comment on the pull request placed beside the text is not a thread: it is counted by its own name
  const threads = items.filter((it) => it.th.kind !== 'issue');
  const notes = items.length - threads.length;
  const st = chipState(threads);
  const what = st === 'open' ? 'open thread' : st === 'pending' ? 'pending comment' : 'resolved thread';
  const say = (n, w) => (n ? `${n} ${w}${n > 1 ? 's' : ''}` : '');
  return `${[say(threads.length, what), say(notes, 'comment')].filter(Boolean).join(' and ')} on this ${whole ? 'file' : 'passage'}`;
};

/** The heading a block sits under, as plain text ('' when there is none above it). */
export function headingFor(doc, block) {
  let found = '';
  for (const h of doc.querySelectorAll('h1, h2, h3, h4, h5, h6')) {
    if (h === block || h.contains(block) || (h.compareDocumentPosition(block) & Node.DOCUMENT_POSITION_FOLLOWING)) found = h.textContent.replace(/\s+/g, ' ').trim();
    else break;
  }
  return found;
}

/** Names a passage. A removed block carries the OLD file's lines, which can equal a new block's, so the side is part of the name. */
export const blockKey = (b) => (b.closest?.('.rm') ? 'L:' : 'R:') + (b.dataset?.l || b.textContent.slice(0, 40));

const clip = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);

/** api: {el, getView, use, describeSelection, showComposer, viewOf}. Returns {layoutRail, close, isOpen}. */
export function createPhone(api) {
  const { el } = api;
  const mq = matchMedia(PHONE_QUERY);
  let open = null; // {v, key}

  const keyOf = blockKey;
  const cmp = (a, b) => (a === b ? 0 : a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
  const groupsOf = (v) => groupByBlock(v.marginItems || [], keyOf, cmp);
  const makeBtn = (cls, label, html, onClick) => {
    const b = el('button', cls);
    b.type = 'button';
    b.setAttribute('aria-label', label);
    b.innerHTML = html;
    b.addEventListener('click', onClick);
    return b;
  };

  // the screen's own furniture, kept in the margin: a header on top, "new comment" at the bottom
  function furniture(v) {
    if (v.mHead) return;
    v.mHead = el('div', 'm-head');
    v.mBack = makeBtn('m-back', 'Back to the text', icon('chevron-right', { size: 18, cls: 'flip' }), () => close());
    v.mTitle = el('div', 'm-title');
    v.mSub = el('div', 'm-sub');
    const titles = el('div', 'm-titles');
    titles.append(v.mTitle, v.mSub);
    v.mPrev = makeBtn('m-nav', 'Previous passage with comments', icon('chevron-down', { size: 16, cls: 'flip' }), () => step(-1));
    v.mNext = makeBtn('m-nav', 'Next passage with comments', icon('chevron-down', { size: 16 }), () => step(1));
    v.mHead.append(v.mBack, titles, v.mPrev, v.mNext);
    v.mQuote = el('a', 'm-quote');
    v.mQuote.href = '#';
    v.mQuote.setAttribute('aria-label', 'Show this passage in the text');
    v.mQuote.addEventListener('click', (e) => { e.preventDefault(); close(true); });
    v.mFoot = el('div', 'm-foot');
    v.mNew = el('button', 'btn btn-primary m-new');
    v.mNew.type = 'button';
    v.mNew.innerHTML = `${icon('plus', { size: 16 })} New comment on this passage`;
    v.mNew.addEventListener('click', () => newComment(v));
    v.mFoot.append(v.mNew);
    v.margin.prepend(v.mHead, v.mQuote);
    v.margin.append(v.mFoot);
  }

  function ensureRail(v) {
    if (!v.rail) {
      v.rail = el('div', 'm-rail');
      v.rail.setAttribute('role', 'group');
      v.rail.setAttribute('aria-label', 'Comments');
      v.margin.parentElement.append(v.rail);
    }
    return v.rail;
  }

  // ----- "+": comment on the line the selection starts on -----
  // Nothing of this shows until text is selected. Then the rail has one "+" beside the selection's line: a tap opens the comment
  // box on that line of the file, with no quote (the bar at the bottom is for a comment that quotes the words selected). A thread
  // chip that would be in its way stands a place lower for as long (chips are pushed down past each other the same way). It goes
  // when the selection does. A tap on a line, with nothing selected, asks for the same "+" (further down).
  let picked = null; // {v, range, passages}: the selection that is up, and what its "+" is for
  /** -> [{sel, label}]: the comment the "+" opens, or none. Called with the selection's view current. */
  function plusPassages(v, range) {
    if (!v.doc || !v.doc.contains(range.commonAncestorContainer)) return [];
    const sel = api.startLine(range);
    return sel ? [{ sel, label: `Comment on ${sel.side === 'LEFT' ? 'removed ' : ''}line ${sel.start}` }] : [];
  }

  /** Everything on the rail gets its place: the "+" on the selection's line, each chip at its passage, pushed down so no two overlap. */
  function arrange(v) {
    if (!v.rail) return;
    for (const x of v.rail.querySelectorAll('.m-plus')) x.remove();
    const base = v.margin.parentElement.getBoundingClientRect().top;
    const items = [];
    const passages = picked && picked.v === v && v.doc?.contains(picked.range.commonAncestorContainer) ? picked.passages : []; // (the text drawn again: that selection is gone)
    // a tapped line has no selection to show which line it is: the line is tinted while its "+" is up
    if (!picked || picked.v === v) { try { CSS.highlights.delete('rico-tap'); if (picked?.tap && passages.length) CSS.highlights.set('rico-tap', new Highlight(passages[0].sel.range)); } catch { /* an old browser: the "+" alone */ } }
    if (passages.length) {
      // (a selection with no box of its own, as inside a formula, whose text is its source and is not drawn: the block it is in)
      const at = picked.range.startContainer;
      const line = [...picked.range.getClientRects()].find((r) => r.width > 0 && r.height > 0) || ((at.nodeType === 1 ? at : at.parentElement).closest('[data-l]') || v.doc).getBoundingClientRect();
      const want = (line.top + line.bottom) / 2 - base - CHIP_GAP / 2; // its middle on the middle of the selection's first line
      // (it comes first here, so it is ahead of a chip that wants that place)
      for (const p of passages) {
        const b = makeBtn('m-plus', p.label, icon('plus', { size: 12 }), () => commentOn(v, p));
        b.dataset.tip = p.label; b.dataset.tipHover = ''; // for a mouse in a narrow window; a finger has the comment box to say what it took
        items.push({ b, want });
      }
    }
    for (const c of v.chips || []) items.push({ b: c.chip, want: c.block.getBoundingClientRect().top - base });
    const tops = spreadChips(items.map((it) => it.want)).map((t) => Math.max(0, t));
    items.forEach((it, i) => { it.b.style.top = tops[i] + 'px'; });
    v.rail.append(...items.map((it, i) => [tops[i], i, it.b]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2])); // down the page, for the keyboard and a screen reader
  }

  /** Called when a selection's bar goes up (v, its range) or away (nothing): the "+" follows the selection. */
  function selection(v, range) {
    if (!(v && range) && picked?.tap) return; // "nothing is selected" is said often: a tapped line's "+" is not a selection's to take away
    const was = picked;
    picked = v && range && mq.matches ? { v, range, passages: null } : null; // (a wide window has no rail: nothing to work out)
    // the same selection, said again (the bar is shown again when a selection settles): its "+" stays the button it is, for a finger already on it
    const same = (a, b) => { try { return a.compareBoundaryPoints(Range.START_TO_START, b) === 0 && a.compareBoundaryPoints(Range.END_TO_END, b) === 0; } catch { return false; } }; // (ranges of two documents do not compare)
    if (was && picked && was.v === picked.v && same(was.range, picked.range)) { picked.passages = was.passages; if (v.rail?.querySelector('.m-plus')) return; }
    if (picked && !picked.passages) picked.passages = plusPassages(v, range);
    for (const x of new Set([was?.v, picked?.v])) if (x) arrange(x);
  }

  // the same composer a selection opens, on that line
  function commentOn(v, p) {
    if (document.querySelector('#composer:not([hidden])')) return; // a comment is being written: it keeps the box
    api.use(v);
    const sel = api.startLine(p.sel.range) || p.sel; // (said again: the diff may have been loaded since)
    untap();
    api.showComposer(sel);
  }

  // ----- a tap on a line of the text asks for the same "+", with nothing selected -----
  // It goes with: a tap anywhere that is not text, Escape, a selection (which has its own), its comment box opening, the text drawn again.
  const untap = () => { if (picked?.tap) { const v = picked.v; picked = null; arrange(v); } };
  const NOT_TEXT = 'a, button, input, textarea, select, summary, label, img, svg, video, audio, [role="button"], [contenteditable], .imgchg'; // these have a tap of their own
  // one character of the text at a point, as a range: the line is found from it, and the "+" stands beside it
  function charAt(v, x, y, target) {
    let node, offset;
    const math = target.closest('.math'); // a formula is drawn apart from its text, which is its source
    if (math) { const w = document.createTreeWalker(math, NodeFilter.SHOW_TEXT); node = w.nextNode(); offset = 0; }
    else if (document.caretPositionFromPoint) { const c = document.caretPositionFromPoint(x, y); node = c?.offsetNode; offset = c?.offset; }
    else { const c = document.caretRangeFromPoint?.(x, y); node = c?.startContainer; offset = c?.startOffset; }
    if (!node || node.nodeType !== 3 || !v.doc.contains(node) || !node.parentElement.closest('[data-l]') || node.parentElement.closest('.away')) return null;
    let i = Math.min(offset, node.data.length - 1);
    while (i < node.data.length && /\s/.test(node.data[i])) i++;
    if (i >= node.data.length) { i = Math.min(offset, node.data.length) - 1; while (i >= 0 && /\s/.test(node.data[i])) i--; }
    if (i < 0) return null;
    const r = document.createRange();
    r.setStart(node, i); r.setEnd(node, i + 1);
    return r;
  }
  document.addEventListener('click', (e) => {
    const t = e.target;
    if (!mq.matches || !(t instanceof Element) || t.closest('.m-plus, #selbar')) return;
    const doc = t.closest('.rico-doc');
    const v = doc && [...api.views()].find((x) => x.doc === doc);
    if (!v || !t.closest('[data-l]') || t.closest(NOT_TEXT)) return untap();
    const s = getSelection();
    if (open || document.querySelector('#composer:not([hidden])') || (s && !s.isCollapsed)) return; // (a selection has its own "+")
    const range = charAt(v, e.clientX, e.clientY, t);
    if (!range) return untap();
    api.use(v);
    const passages = plusPassages(v, range);
    if (!passages.length) return untap();
    const was = picked;
    picked = { v, range, passages, tap: true };
    for (const x of new Set([was?.v, v])) if (x) arrange(x);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !typing(e)) untap(); });

  // Called by the margin layout when the margin is not beside the text. On a phone: draw the rail, and refresh the screen if it is open.
  function layoutRail(v) {
    if (!mq.matches) { v.rail?.remove(); v.rail = null; if (open && open.v === v) close(); return; }
    furniture(v);
    const rail = ensureRail(v);
    const groups = groupsOf(v);
    v.groups = groups;
    rail.textContent = '';
    v.chips = groups.map((g) => {
      const st = chipState(g.items);
      const chip = makeBtn(`m-chip ${st}`, chipLabel(g.items, g.key === WHOLE_FILE), `${icon(st === 'resolved' ? 'check' : 'comment', { size: 12 })}<span>${g.items.length}</span>`, () => openGroup(v, g.key));
      chip.dataset.key = g.key;
      if (open && open.v === v && open.key === g.key) chip.classList.add('on');
      return { chip, block: g.block };
    });
    arrange(v);
    if (open && open.v === v) show(); // the cards were rebuilt (a reply, a refresh): show the same passage again
  }

  function show() {
    const { v, key } = open;
    const groups = v.groups || [];
    const i = groups.findIndex((g) => g.key === key);
    if (i < 0) { if (groups.length && v.mLast != null) { open.key = groups[Math.min(v.mLast, groups.length - 1)].key; return show(); } return close(); }
    const g = groups[i];
    v.mLast = i;
    const shown = new Set(g.items.map((it) => it.card));
    for (const it of v.marginItems) it.card.classList.toggle('m-show', shown.has(it.card));
    const whole = g.key === WHOLE_FILE;
    const heading = whole ? null : headingFor(v.doc, g.block);
    const path = (v.file?.filename || '').split('/').pop();
    v.mTitle.textContent = whole ? 'Comments on this file' : heading || path || 'Comments';
    const n = g.items.length;
    v.mSub.textContent = `${path} · ${n} thread${n > 1 ? 's' : ''}${whole ? '' : ` · passage ${i + 1} of ${groups.length}`}`;
    v.mQuote.textContent = whole ? '' : clip(g.block.textContent.replace(/\s+/g, ' ').trim(), 220); // a file comment is about no passage
    if (!whole) v.mQuote.append(el('span', 'm-totext', 'Show in text ›'));
    v.mQuote.hidden = whole;
    v.mNew.innerHTML = `${icon('plus', { size: 16 })} New comment on this ${whole ? 'file' : 'passage'}`;
    v.mPrev.disabled = i === 0;
    v.mNext.disabled = i === groups.length - 1;
  }

  function openGroup(v, key) {
    const was = open;
    open = { v, key };
    document.body.classList.add('m-threads');
    v.card.classList.add('m-active');
    enter();
    show();
    v.margin.scrollTop = 0; // a new passage starts at its top; a re-layout of the same one (a reply, the keyboard) leaves the scroll alone
    if (!was) v.mBack.focus({ preventScroll: true });
  }

  function step(d) {
    if (!open) return;
    const { v, key } = open;
    const i = (v.groups || []).findIndex((g) => g.key === key);
    const g = v.groups?.[i + d];
    if (g) openGroup(v, g.key);
  }

  // fromQuote: leave the screen and land on the passage in the text
  function close(toText, fromPop, keepEntry) {
    if (!open) return;
    const { v, key } = open;
    const g = (v.groups || []).find((x) => x.key === key);
    open = null;
    document.body.classList.remove('m-threads');
    v.card.classList.remove('m-active');
    if (!keepEntry) leave(fromPop);
    if (g && toText) g.block.scrollIntoView({ block: 'center' });
    const chip = g && [...(v.rail?.querySelectorAll('.m-chip') || [])].find((c) => c.dataset.key === g.key);
    if (!toText) chip?.focus({ preventScroll: true });
  }

  // a comment on the whole passage: the same composer a selection opens, over the screen
  function newComment(v) {
    if (!open) return;
    const g = (v.groups || []).find((x) => x.key === open.key);
    if (!g) return;
    if (g.key === WHOLE_FILE) return void api.startFileComment?.(v);
    const range = document.createRange();
    range.selectNodeContents(g.block);
    api.use(v);
    const sel = api.describeSelection(range);
    if (sel) api.showComposer(sel);
  }

  window.addEventListener('popstate', () => { if (open) close(false, true); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open && !typing(e) && !document.querySelector('#composer:not([hidden])')) close(); });
  mq.addEventListener?.('change', () => { if (!mq.matches && open) close(); });

  // from the thread list: show the threads of the passage this thread is on (the file is already open and laid out)
  function openThread(th) {
    const v = [...(api.views?.() || [])].find((x) => x.file?.filename === th.path);
    const it = v?.marginItems?.find((m) => String(m.th.id) === String(th.id));
    if (!v || !it?.blocks?.[0]) return false;
    if (!v.groups || !v.mHead) layoutRail(v);
    const g = (v.groups || []).find((x) => x.items.includes(it));
    if (!g) return false;
    g.block.scrollIntoView({ block: 'center' });
    openGroup(v, g.key);
    return true;
  }

  return { layoutRail, close: () => close(), isOpen: () => !!open, openThread, selection };
}

/** The bottom bar's button for the sidebar: where you are in the review flow, or just the files. posText is the toolbar's own "Step 4 of 8 · Plan". */
export function stepsLabel(posText, hasSteps) {
  const m = /Step (\d+) of (\d+)/.exec(posText || '');
  if (m) return `Steps · ${m[1]} of ${m[2]}`;
  return hasSteps ? 'Steps' : 'Files';
}

/** The phone's bottom bar and the sheet the sidebar becomes: [Steps · 4 of 8] opens the review steps (or the files) over the page,
 * [Finish review] opens the review dialog. Both are views of controls that already exist (#spec-pos, #tree-mode, #files, #review-btn),
 * so nothing here knows how a review works; it reads their text and clicks them. */
/** The on-screen keyboard covers the bottom of the page without resizing it (iOS), so anything docked to the bottom would sit under
 * the keys. --kb is how much of the bottom is covered and --vvh how much is left to see; the sheets and screens stand on them. */
export function keyboardInset(layoutH, vv) { return Math.max(0, Math.round(layoutH - vv.height - vv.offsetTop)); }
function trackKeyboard() {
  const vv = window.visualViewport;
  if (!vv) return;
  const root = document.documentElement;
  const set = () => {
    const kb = keyboardInset(window.innerHeight, vv);
    root.style.setProperty('--kb', (kb > 60 ? kb : 0) + 'px'); // small differences are browser bars moving, not a keyboard
    root.style.setProperty('--vvh', Math.round(vv.height) + 'px');
    root.classList.toggle('kb-open', kb > 60);
  };
  vv.addEventListener('resize', set);
  vv.addEventListener('scroll', set);
  set();
}

export function createBar() {
  const $ = (id) => document.getElementById(id);
  trackKeyboard();
  const mq = matchMedia(PHONE_QUERY);
  const side = $('side');
  const steps = $('m-steps');
  if (!side || !steps) return { close() {} };
  const head = document.createElement('div');
  head.className = 'm-sheet-head';
  head.innerHTML = '<span class="m-grab" aria-hidden="true"></span><strong id="m-sheet-title">Review steps</strong>';
  const x = document.createElement('button');
  x.type = 'button';
  x.className = 'm-sheet-x';
  x.setAttribute('aria-label', 'Close');
  x.innerHTML = icon('x', { size: 16 });
  head.append(x);
  side.prepend(head);
  $('m-steps-ic').innerHTML = icon('filter', { size: 18 });

  const sync = () => {
    const pos = $('spec-pos')?.textContent || '';
    const hasSteps = !!$('tree-mode') && !$('tree-mode').hidden;
    $('m-steps-label').textContent = stepsLabel(pos, hasSteps);
    const rb = $('review-btn');
    $('m-finish').hidden = !!rb?.hidden;
    $('m-finish-label').textContent = $('rc-label')?.textContent || 'Review changes';
    const n = $('rc-count');
    $('m-finish-count').textContent = n?.textContent || '';
    $('m-finish-count').hidden = !!n?.hidden;
  };
  const watch = new MutationObserver(sync);
  for (const id of ['spec-bar', 'rc-count', 'rc-label', 'tree-mode', 'review-btn']) {
    const e = $(id);
    if (e) watch.observe(e, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden'] });
  }
  sync();

  const setOpen = (on) => {
    document.body.classList.toggle('m-sheet', on);
    steps.setAttribute('aria-expanded', String(on));
    if (on) {
      $('m-sheet-title').textContent = document.body.classList.contains('is-book') ? 'Documents' : $('tree-mode') && !$('tree-mode').hidden ? 'Review steps' : 'Changed files';
      document.querySelector('#files [aria-current="true"]')?.scrollIntoView({ block: 'center' });
      x.focus({ preventScroll: true });
    } else if (document.activeElement && side.contains(document.activeElement)) steps.focus({ preventScroll: true });
  };
  steps.addEventListener('click', () => setOpen(!document.body.classList.contains('m-sheet')));
  x.addEventListener('click', () => setOpen(false));
  $('m-scrim').addEventListener('click', () => setOpen(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.classList.contains('m-sheet')) setOpen(false); });
  for (const id of ['files', 'others-list']) $(id)?.addEventListener('click', (e) => { if (mq.matches && e.target.closest('.tree-file')) setTimeout(() => setOpen(false), 0); }); // chosen: on to it
  $('m-finish').addEventListener('click', () => { setOpen(false); $('review-btn').click(); });
  mq.addEventListener?.('change', () => { if (!mq.matches) setOpen(false); });
  return { close: () => setOpen(false) };
}

// ---------- the docked selection bar ----------
/** "Line 8 · 17 words selected": what the bar says about the selection. sel: {start, end, side, quote}. */
export function selectionSummary(sel) {
  const words = (sel.quote || '').split(/\s+/).filter(Boolean).length;
  const noun = sel.side === 'LEFT' ? 'Removed line' : 'Line';
  const where = sel.start === sel.end ? `${noun} ${sel.start}` : `${noun}s ${sel.start}–${sel.end}`;
  return `${where} · ${words} word${words === 1 ? '' : 's'} selected`;
}

// ---------- the thread list ----------
/** What a thread is, for the list: 'needs' (waiting on you), 'pending' (your unposted comment), 'resolved', or plain 'open'. */
export function threadStatus(th, needs) {
  if (th.kind === 'issue') return 'comment'; // a comment on the pull request: not a review thread, so never open or resolved
  if (th.pending) return 'pending';
  if (th.info?.resolved) return 'resolved';
  return needs ? 'needs' : 'open';
}
// No filter for resolved threads alone: four fit a phone's width, and All shows them (with their badge).
export const THREAD_FILTERS = [['needs', 'Needs you'], ['open', 'Open'], ['pending', 'Pending'], ['all', 'All']];
/** rows: [{th, status}]. "Open" is every thread still going, whoever it waits on; "All" is every row, the pull request's own
 * comments included (status 'comment'); the others are one status each. */
export function filterRows(rows, filter) {
  if (filter === 'all') return rows;
  if (filter === 'open') return rows.filter((r) => r.status === 'open' || r.status === 'needs');
  return rows.filter((r) => r.status === filter);
}
export function countRows(rows) { return { ...Object.fromEntries(THREAD_FILTERS.map(([f]) => [f, filterRows(rows, f).length])), resolved: filterRows(rows, 'resolved').length }; }

/** The thread list: every thread in the pull request on one screen, by file, filtered. Tapping one goes to its passage's threads.
 * api: {el, parseQuote, getThreads(): [th], getQueue(): [{th, reply, changed, bot}], fileOrder(): [path], goTo(th): Promise}. */
export function createInbox(api) {
  const { el } = api;
  const mq = matchMedia(PHONE_QUERY);
  const tab = document.getElementById('m-threads');
  if (!tab) return { refresh() {}, close() {} };
  let filter = null; // null: the first that has anything
  let isOpen = false;
  let drawn = null; // what the open list shows, so a refresh that changes nothing rebuilds nothing

  const root = el('div', 'm-inbox');
  root.id = 'm-inbox';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Threads');
  root.hidden = true;
  const head = el('div', 'm-head');
  const back = el('button', 'm-back');
  back.type = 'button';
  back.setAttribute('aria-label', 'Back to the text');
  back.innerHTML = icon('chevron-right', { size: 18, cls: 'flip' });
  back.addEventListener('click', () => close());
  const titles = el('div', 'm-titles');
  const title = el('div', 'm-title', 'Threads');
  const sub = el('div', 'm-sub');
  titles.append(title, sub);
  head.append(back, titles);
  const bar = el('div', 'mi-filters');
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Filter threads');
  const list = el('div', 'mi-list');
  root.append(head, bar, list);
  document.body.append(root);
  tab.insertAdjacentHTML('afterbegin', `<span class="m-tabic" aria-hidden="true">${icon('comment-discussion', { size: 20 })}</span>`);

  // where a row sorts and what it says: a file-level thread and a PR comment have no line of their own, only the one their quote names
  const quoted = (th) => (th.fileLevel || th.kind === 'issue' ? api.parseQuote(th.msgs[0]?.body).lines : null);
  const lineOf = (th) => (th.fileLevel || th.kind === 'issue' ? quoted(th)?.start ?? 0 : th.start);
  const span = (a, b, cap) => `${cap ? 'L' : 'l'}ine${a === b ? '' : 's'} ${a}${a === b ? '' : `–${b}`}`;
  const whereOf = (th) => {
    const q = quoted(th);
    if (th.kind === 'issue') return `On the pull request${q ? ` · ${span(q.start, q.end)}` : ''}`;
    if (th.fileLevel) return q ? `${span(q.start, q.end, true)} · outside the diff` : 'On the file';
    return span(th.start, th.end, true);
  };
  const rows = () => {
    const needs = new Map(api.getQueue().map((q) => [String(q.th.id), q]));
    const order = new Map(api.fileOrder().map((p, i) => [p, i]));
    return api.getThreads()
      .filter((th) => th.path && !th.local)
      .map((th) => ({ th, q: needs.get(String(th.id)) || null, status: threadStatus(th, needs.has(String(th.id))) }))
      .map((r) => ({ ...r, at: lineOf(r.th) }))
      .sort((a, b) => (order.get(a.th.path) ?? 1e9) - (order.get(b.th.path) ?? 1e9) || a.at - b.at);
  };

  function draw() {
    const all = rows();
    const counts = countRows(all);
    const n = counts.needs;
    const badge = tab.querySelector('.Counter');
    const total = counts.open + counts.pending;
    badge.textContent = String(n || total);
    badge.hidden = !(n || total);
    badge.classList.toggle('plain', !n);
    tab.setAttribute('aria-label', `Threads: ${n} need you, ${counts.open} open, ${counts.pending} pending, ${counts.resolved} resolved`);
    if (!isOpen) return;
    const f = filter || THREAD_FILTERS.find(([k]) => counts[k])?.[0] || 'open';
    const sig = f + '|' + all.map((r) => `${r.th.id}:${r.status}:${r.th.msgs.length}:${r.q ? (r.q.reply ? 'r' : '') + (r.q.changed ? 'c' : '') : ''}`).join('|');
    if (sig === drawn) return; // nothing changed: leave the rows alone (a finger may be on one)
    drawn = sig;
    const nc = all.filter((r) => r.status === 'comment').length; // comments on the pull request are listed, but are not threads
    const nt = all.length - nc;
    sub.textContent = `${nt} thread${nt === 1 ? '' : 's'}${nc ? ` · ${nc} comment${nc === 1 ? '' : 's'}` : ''}`;
    bar.textContent = '';
    for (const [k, label] of THREAD_FILTERS) {
      const b = el('button', 'mi-chip');
      b.type = 'button';
      b.setAttribute('aria-pressed', String(k === f));
      b.append(label + ' ', el('span', null, String(counts[k])));
      b.addEventListener('click', () => { filter = k; draw(); list.scrollTop = 0; });
      bar.append(b);
    }
    list.textContent = '';
    const shown = filterRows(all, f);
    if (!shown.length) list.append(el('p', 'mi-empty', f === 'needs' ? 'Nothing is waiting on you.' : 'Nothing here.'));
    let lastPath = null;
    for (const r of shown) {
      if (r.th.path !== lastPath) {
        lastPath = r.th.path;
        const i = lastPath.lastIndexOf('/');
        const h = el('div', 'mi-file');
        h.append(el('strong', null, lastPath.slice(i + 1)), el('span', null, i > 0 ? lastPath.slice(0, i) : ''));
        list.append(h);
      }
      const last = r.th.msgs[r.th.msgs.length - 1] || { user: '', body: '' };
      const row = el('button', `mi-row ${r.status}`);
      row.type = 'button';
      const top = el('span', 'mi-top');
      top.append(el('strong', null, whereOf(r.th)));
      const bad = { needs: 'Needs you', pending: 'Pending', resolved: 'Resolved', open: 'Open', comment: 'Comment' }[r.status];
      const badge = el('span', `mi-badge ${r.status}`, bad);
      if (r.status === 'resolved') badge.insertAdjacentHTML('afterbegin', icon('check', { size: 12 })); // the three thread states differ by more than a word
      top.append(badge);
      const why = r.q ? [r.q.reply ? `${last.user}${r.q.bot ? ' (agent)' : ''} replied` : '', r.q.changed ? 'text changed' : ''].filter(Boolean).join(' · ') : r.th.outdated ? 'Outdated' : `${r.th.msgs.length} message${r.th.msgs.length === 1 ? '' : 's'}`;
      const text = el('span', 'mi-text');
      text.append(el('b', null, last.user + ' '), (api.parseQuote(last.body).rest || last.body).replace(/\s+/g, ' ').trim());
      row.append(top, el('span', 'mi-why', why), text, Object.assign(el('span', 'mi-go'), { innerHTML: icon('chevron-right', { size: 16 }) }));
      row.addEventListener('click', () => go(r.th));
      list.append(row);
    }
  }

  async function go(th) {
    closeView(true);
    await leaveDone(); // the list's entry goes first: opening the file rewrites the address, and that must be the page's own entry
    try { await api.goTo(th); } catch { /* the file may not load: stay on the page */ }
  }
  function openView() {
    isOpen = true;
    filter = null;
    drawn = null;
    root.hidden = false;
    document.body.classList.add('m-inbox-open');
    tab.setAttribute('aria-pressed', 'true');
    enter();
    draw();
    list.scrollTop = 0;
  }
  function closeView(keepEntry, fromPop) {
    if (!isOpen) return;
    isOpen = false;
    root.hidden = true;
    document.body.classList.remove('m-inbox-open');
    tab.setAttribute('aria-pressed', 'false');
    if (!keepEntry) leave(fromPop);
  }
  const close = () => closeView(false);
  tab.addEventListener('click', () => (isOpen ? close() : openView()));
  window.addEventListener('popstate', () => closeView(true, true));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen && !typing(e) && !document.querySelector('#composer:not([hidden])')) close(); });
  mq.addEventListener?.('change', () => { if (!mq.matches) closeView(false); });
  return { refresh: draw, close };
}
