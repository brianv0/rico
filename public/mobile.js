// The phone layer: on a narrow screen the comments leave the margin.
//   - Reading: a slim rail at the right edge of the text carries one chip per passage that has threads (count, coloured by state).
//   - Tapping a chip opens that passage's threads on their own full screen, with the passage quoted at the top, arrows to the next
//     and previous passage that has comments, and a button to comment on the passage.
// The thread cards are the same elements the desktop margin uses (reply, edit, resolve, reactions all keep working): on a phone the
// margin is simply a hidden column that turns into that screen, and only the tapped passage's cards are shown in it.
// The pure parts (grouping, chip state, spreading) are exported and tested; the DOM part is `createPhone`.
import { icon } from './icons.js';

export const PHONE_QUERY = '(max-width: 700px)';
export const CHIP_GAP = 36; // px between chips down the rail (a chip is a 44px-wide, 36px-tall tap target)

/** Threads that sit on the same passage (the same first block) become one group, in the order the passages come in the text.
 * items: [{blocks: [node], ...}]; keyOf(node) names a block; cmp(a, b) orders two blocks by position in the document. -> [{key, block, items}] */
export function groupByBlock(items, keyOf, cmp) {
  const groups = new Map();
  for (const it of items) {
    const block = it.blocks?.[0];
    if (!block) continue;
    const key = keyOf(block);
    if (!groups.has(key)) groups.set(key, { key, block, items: [] });
    groups.get(key).items.push(it);
  }
  return [...groups.values()].sort((a, b) => cmp(a.block, b.block));
}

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

export const chipLabel = (items) => {
  const n = items.length;
  const st = chipState(items);
  const what = st === 'open' ? 'open thread' : st === 'pending' ? 'pending comment' : 'resolved thread';
  return `${n} ${what}${n > 1 ? 's' : ''} on this passage`;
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

const clip = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);

/** api: {el, getView, use, describeSelection, showComposer, viewOf}. Returns {layoutRail, close, isOpen}. */
export function createPhone(api) {
  const { el } = api;
  const mq = matchMedia(PHONE_QUERY);
  let open = null; // {v, key}
  let pushed = false;

  const keyOf = (b) => b.dataset.l || ('rm:' + b.textContent.slice(0, 40));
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

  // Called by the margin layout when the margin is not beside the text. On a phone: draw the rail, and refresh the screen if it is open.
  function layoutRail(v) {
    if (!mq.matches) { v.rail?.remove(); v.rail = null; if (open && open.v === v) close(); return; }
    furniture(v);
    const rail = ensureRail(v);
    const body = v.margin.parentElement;
    const groups = groupsOf(v);
    v.groups = groups;
    const base = body.getBoundingClientRect().top;
    const tops = spreadChips(groups.map((g) => g.block.getBoundingClientRect().top - base));
    rail.textContent = '';
    groups.forEach((g, i) => {
      const st = chipState(g.items);
      const chip = makeBtn(`m-chip ${st}`, chipLabel(g.items), `${icon(st === 'resolved' ? 'check' : 'comment', { size: 12 })}<span>${g.items.length}</span>`, () => openGroup(v, g.key));
      chip.style.top = Math.max(0, tops[i]) + 'px';
      if (open && open.v === v && open.key === g.key) chip.classList.add('on');
      rail.append(chip);
    });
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
    const heading = headingFor(v.doc, g.block);
    const path = (v.file?.filename || '').split('/').pop();
    v.mTitle.textContent = heading || path || 'Comments';
    const n = g.items.length;
    v.mSub.textContent = `${path} · ${n} thread${n > 1 ? 's' : ''} · passage ${i + 1} of ${groups.length}`;
    v.mQuote.textContent = clip(g.block.textContent.replace(/\s+/g, ' ').trim(), 220);
    v.mPrev.disabled = i === 0;
    v.mNext.disabled = i === groups.length - 1;
    v.margin.scrollTop = 0;
  }

  function openGroup(v, key) {
    const was = open;
    open = { v, key };
    document.body.classList.add('m-threads');
    v.card.classList.add('m-active');
    if (!pushed) { history.pushState({ ricoThreads: 1 }, '', location.href); pushed = true; }
    show();
    if (!was) v.mBack.focus({ preventScroll: true });
    else v.margin.scrollTop = 0;
  }

  function step(d) {
    if (!open) return;
    const { v, key } = open;
    const i = (v.groups || []).findIndex((g) => g.key === key);
    const g = v.groups?.[i + d];
    if (g) openGroup(v, g.key);
  }

  // fromQuote: leave the screen and land on the passage in the text
  function close(toText, fromPop) {
    if (!open) return;
    const { v, key } = open;
    const g = (v.groups || []).find((x) => x.key === key);
    open = null;
    document.body.classList.remove('m-threads');
    v.card.classList.remove('m-active');
    if (pushed && !fromPop) { pushed = false; history.back(); } else pushed = false;
    if (g && toText) g.block.scrollIntoView({ block: 'center' });
    const chip = [...(v.rail?.children || [])][(v.groups || []).indexOf(g)];
    if (!toText) chip?.focus({ preventScroll: true });
  }

  // a comment on the whole passage: the same composer a selection opens, over the screen
  function newComment(v) {
    if (!open) return;
    const g = (v.groups || []).find((x) => x.key === open.key);
    if (!g) return;
    const range = document.createRange();
    range.selectNodeContents(g.block);
    api.use(v);
    const sel = api.describeSelection(range);
    if (sel) api.showComposer(sel);
  }

  window.addEventListener('popstate', () => { if (open) { pushed = false; close(false, true); } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open && !document.querySelector('#composer:not([hidden])')) close(); });
  mq.addEventListener?.('change', () => { if (!mq.matches && open) close(); });

  return { layoutRail, close: () => close(), isOpen: () => !!open };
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
export function createBar() {
  const $ = (id) => document.getElementById(id);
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
      $('m-sheet-title').textContent = $('tree-mode') && !$('tree-mode').hidden ? 'Review steps' : 'Changed files';
      document.querySelector('#files [aria-current="true"]')?.scrollIntoView({ block: 'center' });
      x.focus({ preventScroll: true });
    } else if (document.activeElement && side.contains(document.activeElement)) steps.focus({ preventScroll: true });
  };
  steps.addEventListener('click', () => setOpen(!document.body.classList.contains('m-sheet')));
  x.addEventListener('click', () => setOpen(false));
  $('m-scrim').addEventListener('click', () => setOpen(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.classList.contains('m-sheet')) setOpen(false); });
  $('files').addEventListener('click', (e) => { if (mq.matches && e.target.closest('.tree-file')) setTimeout(() => setOpen(false), 0); }); // chosen: on to it
  $('m-finish').addEventListener('click', () => { setOpen(false); $('review-btn').click(); });
  mq.addEventListener?.('change', () => { if (!mq.matches) setOpen(false); });
  return { close: () => setOpen(false) };
}
