// AsciiDoc (.adoc, .asciidoc, .asc), rendered as GitHub renders it: Asciidoctor in secure mode with github/markup's attributes
// (see docs/formats-research.md). Asciidoctor.js 4 is a JavaScript port of Ruby Asciidoctor; it is loaded the first time an
// AsciiDoc file is drawn (/vendor/asciidoctor.js), so a page without one never downloads it.
//
// Rico comments on source lines, so every block of the HTML must say which lines it came from, as markdown-it's blocks do
// (data-l="start0-end0"). Asciidoctor records where each block starts (`sourcemap`); where it ends is taken from its reader
// (patched below), and for what has no end of its own (a list item, a section, a table row) from where the next one starts.
// The converter is wrapped so that each block's HTML follows a marker comment naming the block (`<!--rico:N-->`); the page
// turns the markers into data-l on the right element (the <p> of a paragraph, the <code> of a listing, the <li> of an item).
//
// The pure helpers (words of a source line, where a code block's code sits, comments) also run in the tests and in hidden.js.
import { icon } from './icons.js';
import { wordCount } from './lib.js';

// github/markup's lib/github/markups.rb (Asciidoctor::Compliance.unique_id_start_index = 1 cannot be set from JS: a second
// heading with the same id is numbered from 2, not 1)
const GITHUB_ATTRS = { showtitle: '@', idprefix: '', idseparator: '-', env: 'github', 'env-github': '', 'source-highlighter': 'html-pipeline' };

let override = null;
let libP = null;
/** Use this Asciidoctor module instead of /vendor/asciidoctor.js (the tests pass the npm package). */
export function useAsciidoctor(lib) { override = lib; libP = null; }
function library() {
  return (libP ||= Promise.resolve(override || import('/vendor/asciidoctor.js')).then(patch).catch((e) => { libP = null; throw e; }));
}

function patch(lib) {
  // The reader marks where a block starts and takes a cursor there once the whole block is read: that is where it ends.
  const R = lib.Reader.prototype;
  if (!R.ricoEnd) {
    const orig = R.cursorAtMark;
    R.cursorAtMark = function cursorAtMark() { const c = orig.call(this); c.endLineno = this.lineno - 1; return c; };
    R.ricoEnd = true;
  }
  // Each block Rico has numbered is preceded by its marker.
  const H = lib.Html5Converter.prototype;
  if (!H.ricoMarks) {
    const base = H.convert;
    H.convert = function convert(node, transform, opts) {
      const out = base.call(this, node, transform, opts);
      const i = node && node.ricoIndex;
      if (i == null || transform) return out;
      return Promise.resolve(out).then((s) => (s == null ? s : `<!--rico:${i}-->${s}`));
    };
    H.ricoMarks = true;
  }
  try { lib.LoggerManager.setLogger(new lib.NullLogger()); } catch { /* keep the default logger */ }
  return lib;
}

// ---------- line ranges ----------

const DELIM = /^(-{4,}|\.{4,}|\+{4,}|={4,}|\*{4,}|_{4,}|\/{4,}|`{3,}|--)\s*$/;
// lines a block's range never ends on: blank lines, comments, preprocessor directives, attribute entries, block attributes and
// titles (they belong to the block below)
const TRAILER = /^\s*$|^\/\/(?!\/)|^(ifn?def|ifeval|endif)::|^:[\w-]+!?:|^\[.*\]\s*$|^\.[^.\s]/;
const TABLE_END = /^\s*[|!,:]===\s*$/;

function kidsOf(n) {
  const ctx = n.getContext();
  if (ctx === 'dlist') return n.getItems().flatMap(([terms, desc]) => [...terms, ...(desc ? [desc] : [])]);
  if (ctx === 'table') return ['head', 'body', 'foot'].flatMap((s) => (n.rows[s] || []).flat());
  if (ctx === 'table_cell') { const d = n.getInnerDocument?.(); return d ? d.getBlocks() : []; }
  return n.getBlocks?.() || [];
}
const rawStart = (n) => n.getSourceLocation?.()?.lineno ?? null;
const firstText = (n) => {
  const t = n.lines?.[0] ?? (typeof n._text === 'string' ? n._text.split('\n')[0] : '');
  return String(t || '').trim().slice(0, 40);
};

/**
 * The source lines of every block of a loaded document, 1-based inclusive: [{node, ctx, s, e}] in document order. A start
 * Asciidoctor.js reports is checked against the block's own first line nearby: a one-line conditional that applies
 * (`ifndef::x[:a: b]`) makes it report every later line one too far (Ruby Asciidoctor does not), and the check finds the real one.
 */
export function lineRanges(doc, lines) {
  const starts = new Map();
  let delta = 0;
  const matches = (n, ln) => {
    const src = lines[ln - 1];
    if (src == null) return false;
    const ctx = n.getContext();
    if (ctx === 'section' || ctx === 'floating_title') return /^\s*(={1,6}|#{1,6})\s+\S/.test(src);
    const t = firstText(n);
    if (t.length < 3) return null; // too short to tell one line from another
    return src.includes(t) || (DELIM.test(src) && (lines[ln] || '').includes(t));
  };
  const pre = (n) => {
    const raw = rawStart(n);
    if (raw != null && n.getContext() !== 'document') {
      const tries = [delta, delta - 1, delta + 1, delta - 2, delta + 2, delta - 3, delta + 3];
      if (matches(n, raw + delta) === false) {
        const k = tries.find((d) => matches(n, raw + d) === true);
        if (k !== undefined) delta = k;
      }
      starts.set(n, Math.max(1, Math.min(lines.length, raw + delta)));
    }
    for (const k of kidsOf(n)) pre(k);
  };
  pre(doc);
  const out = [];
  const trim = (s, e) => { while (e > s && TRAILER.test(lines[e - 1] ?? '')) e--; return e; };
  const post = (n, nextStart) => {
    const kids = kidsOf(n);
    let maxKid = 0;
    kids.forEach((k, i) => {
      let ns;
      for (let j = i + 1; j < kids.length && ns == null; j++) ns = starts.get(kids[j]);
      maxKid = Math.max(maxKid, post(k, ns ?? nextStart) || 0);
    });
    const s = starts.get(n);
    if (s == null) return maxKid;
    const loc = n.getSourceLocation();
    let e = loc.endLineno == null ? null : loc.endLineno + (s - loc.lineno);
    const limit = nextStart != null && nextStart > s ? nextStart - 1 : nextStart === s ? s : lines.length;
    if (e == null || e < s) e = limit;
    e = trim(s, Math.min(Math.max(e, maxKid), limit));
    out.push({ node: n, ctx: n.getContext(), s, e: Math.max(s, e) });
    return e;
  };
  post(doc, undefined);
  const order = new Map([...starts.keys()].map((n, i) => [n, i]));
  return out.sort((a, b) => order.get(a.node) - order.get(b.node));
}

/** Per block, what the page needs to stamp it: its range, and its items' or rows' ranges. Numbers the nodes (ricoIndex). */
function blockInfos(doc, lines) {
  const ranges = lineRanges(doc, lines);
  const of = new Map(ranges.map((r) => [r.node, r]));
  const infos = [];
  const STAMPED = new Set(['list_item', 'table_cell', 'preamble', 'toc', 'document']);
  for (const r of ranges) {
    if (STAMPED.has(r.ctx)) continue;
    const info = { ctx: r.ctx, s: r.s, e: r.e };
    // an item's own text: from its first line to the line before its first block (a nested list, an attached paragraph)
    const item = (it) => {
      const x = of.get(it);
      if (!x) return null;
      const first = it.getBlocks?.()[0];
      const fb = first && of.get(first);
      return { s: x.s, e: x.e, ts: x.s, te: fb ? Math.max(x.s, Math.min(x.e, fb.s - 1)) : x.e };
    };
    if (r.ctx === 'ulist' || r.ctx === 'olist' || r.ctx === 'colist') info.items = r.node.getItems().map(item);
    if (r.ctx === 'dlist') info.dl = r.node.getItems().flatMap(([terms, desc]) => [...terms.map((t) => ({ tag: 'DT', ...item(t) })), ...(desc ? [{ tag: 'DD', ...item(desc) }] : [])]);
    if (r.ctx === 'table') {
      info.rows = ['head', 'body', 'foot'].flatMap((sec) => (r.node.rows[sec] || []).map((row) => {
        const cells = row.map((c) => of.get(c)).filter(Boolean);
        if (!cells.length) return null;
        const rs = Math.min(...cells.map((c) => c.s));
        let re = Math.max(...cells.map((c) => c.e));
        while (re > rs && (TABLE_END.test(lines[re - 1] ?? '') || TRAILER.test(lines[re - 1] ?? ''))) re--; // the last row stops before |===
        return { s: rs, e: re };
      }));
    }
    r.node.ricoIndex = infos.length;
    infos.push(info);
  }
  return infos;
}

// ---------- rendering ----------

/**
 * AsciiDoc text -> HTML whose blocks carry data-l (and data-k for code and raw HTML), like the markdown renderer's.
 * opts.highlight(code, lang) -> html | '': colours a source block. opts.diagram(lang, lines, source) -> html | '': draws a
 * [source,mermaid] (or d2, dot) block as a diagram. Without a DOM (the tests) the markers are left in.
 */
export async function renderAsciidoc(text, opts = {}) {
  const lib = await library();
  const lines = String(text).split(/\r?\n/);
  const doc = await lib.load(String(text), { safe: 'secure', sourcemap: true, attributes: { ...GITHUB_ATTRS } });
  const infos = blockInfos(doc, lines);
  const html = await doc.convert();
  if (typeof document === 'undefined') return html;
  return stamp(html, infos, lines, opts);
}

const ALERT = { note: ['Note', 'info'], tip: ['Tip', 'light-bulb'], important: ['Important', 'report'], warning: ['Warning', 'alert'], caution: ['Caution', 'stop'] };
const setL = (el, s, e) => { if (el && s != null && e != null) el.dataset.l = `${s - 1}-${e}`; };
const kids = (el, tags) => (el ? [...el.children].filter((c) => tags.includes(c.tagName)) : []);

function stamp(html, infos, lines, opts) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  const root = tpl.content;
  const marks = [];
  const w = document.createTreeWalker(root, NodeFilter.SHOW_COMMENT);
  for (let c = w.nextNode(); c; c = w.nextNode()) { const m = /^rico:(\d+)$/.exec(c.data); if (m) marks.push([c, infos[Number(m[1])]]); }
  const admonitions = [];
  for (const [c, info] of marks) {
    let el = c.nextSibling;
    while (el && el.nodeType === 3 && !el.data.trim()) el = el.nextSibling;
    c.remove();
    if (!info || !el || el.nodeType !== 1) continue;
    const { ctx, s, e } = info;
    if (ctx === 'section') { setL(/^H[1-6]$/.test(el.tagName) ? el : el.querySelector(':scope > h1, :scope > h2, :scope > h3, :scope > h4, :scope > h5, :scope > h6'), s, s); continue; }
    if (ctx === 'floating_title') { setL(el, s, s); continue; }
    if (ctx === 'paragraph') { setL(el.querySelector(':scope > p') || el, s, e); continue; }
    if (ctx === 'listing' || ctx === 'literal') {
      const pre = el.tagName === 'PRE' ? el : el.querySelector('pre');
      let code = pre && pre.querySelector(':scope > code');
      if (pre && !code) { code = document.createElement('code'); code.append(...pre.childNodes); pre.append(code); } // as markdown's code: <pre><code>
      const target = code || el;
      setL(target, s, e);
      target.dataset.k = 'fence';
      continue;
    }
    if (ctx === 'ulist' || ctx === 'olist' || ctx === 'colist') {
      const list = kids(el, ['UL', 'OL'])[0];
      setL(list || el, s, e);
      if (list) kids(list, ['LI']).forEach((li, i) => { const it = info.items?.[i]; if (!it) return; setL(li, it.s, it.e); setL(kids(li, ['P'])[0], it.ts, it.te); });
      continue;
    }
    if (ctx === 'dlist') {
      const dl = kids(el, ['DL'])[0];
      setL(dl || el, s, e);
      if (dl) kids(dl, ['DT', 'DD']).forEach((d, i) => { const it = info.dl?.[i]; if (!it || it.tag !== d.tagName) return; setL(d, it.s, it.e); if (d.tagName === 'DD') setL(kids(d, ['P'])[0], it.ts, it.te); });
      continue;
    }
    if (ctx === 'table') {
      const t = el.tagName === 'TABLE' ? el : el.querySelector('table');
      setL(t || el, s, e);
      if (t) t.querySelectorAll(':scope > thead > tr, :scope > tbody > tr, :scope > tfoot > tr').forEach((tr, i) => { const r = info.rows?.[i]; if (r) setL(tr, r.s, r.e); });
      continue;
    }
    if (ctx === 'pass') { setL(el, s, e); el.dataset.k = 'html'; continue; }
    if (ctx === 'admonition') admonitions.push(el);
    setL(el, s, e); // an image, a quote, an example or sidebar (its blocks carry their own lines), a thematic break…
  }
  // the document title (showtitle): its line is the first "= Title" of the header
  const h1 = [...root.children].find((c) => c.tagName === 'H1'); // (`:scope` matches nothing in a fragment)
  if (h1 && !h1.dataset.l) { const i = lines.findIndex((l) => /^=\s+\S/.test(l)); if (i >= 0 && i < 40) setL(h1, i + 1, i + 1); }
  for (const el of admonitions) alert(el);
  checklists(root);
  codeBlocks(root, opts);
  anchors(root);
  return tpl.innerHTML;
}

// An admonition (NOTE:, [TIP] ====…====) is drawn as GitHub draws a markdown alert, which is what a reader of GitHub knows.
function alert(el) {
  const name = (/\badmonitionblock\s+(\w+)/.exec(el.className) || [])[1] || 'note';
  const [label, ic] = ALERT[name] || ALERT.note;
  const content = el.querySelector('td.content');
  const box = document.createElement('div');
  box.className = `markdown-alert markdown-alert-${ALERT[name] ? name : 'note'}`;
  if (el.dataset.l) box.dataset.l = el.dataset.l;
  const title = document.createElement('p');
  title.className = 'markdown-alert-title';
  title.innerHTML = `${icon(ic)}${label}`;
  box.append(title);
  if (content) {
    const nodes = [...content.childNodes];
    if (nodes.some((n) => n.nodeType === 1 && (n.dataset?.l || n.querySelector?.('[data-l]')))) box.append(...nodes);
    else { const p = document.createElement('p'); p.append(...nodes); if (el.dataset.l) p.dataset.l = el.dataset.l; box.append(p); trimText(p); }
  }
  el.replaceWith(box);
}
const trimText = (p) => { const f = p.firstChild; const l = p.lastChild; if (f?.nodeType === 3) f.data = f.data.replace(/^\s+/, ''); if (l?.nodeType === 3) l.data = l.data.replace(/\s+$/, ''); };

// * [x] items: Asciidoctor writes ✓ / ❏; markdown task lists (and GitHub) draw a disabled checkbox
function checklists(root) {
  for (const ul of root.querySelectorAll('ul.checklist')) {
    ul.classList.add('contains-task-list');
    for (const li of kids(ul, ['LI'])) {
      const p = kids(li, ['P'])[0];
      const t = p && p.firstChild;
      const m = t && t.nodeType === 3 && /^\s*([✓❏])\s?/.exec(t.data);
      if (!m) continue;
      t.data = t.data.slice(m[0].length);
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.className = 'task-list-item-checkbox';
      box.disabled = true;
      if (m[1] === '✓') box.setAttribute('checked', ''); // (an attribute: the HTML is serialised)
      p.prepend(box, ' ');
      li.classList.add('task-list-item');
    }
  }
}

// [source,lang] blocks: coloured as markdown's fences are, and a diagram language drawn as a diagram
function codeBlocks(root, opts) {
  for (const code of root.querySelectorAll('pre > code[data-k="fence"]')) {
    const pre = code.parentElement;
    const lang = pre.getAttribute('lang') || '';
    if (!lang) continue;
    const fig = opts.diagram && code.dataset.l ? opts.diagram(lang, code.dataset.l, code.textContent) : '';
    if (fig) {
      const t = document.createElement('template');
      t.innerHTML = fig;
      (pre.closest('.listingblock') || pre).replaceWith(t.content);
      continue;
    }
    const hl = opts.highlight ? opts.highlight(code.textContent, lang) : '';
    if (hl) code.innerHTML = hl;
    code.classList.add(`language-${lang}`);
  }
}

// Headings and anchors are found by data-slug (as in markdown), so a link to #section moves within the page; ids are dropped,
// since several files share the page.
function anchors(root) {
  for (const el of root.querySelectorAll('[id]')) {
    const id = el.id;
    el.removeAttribute('id');
    if (!el.dataset.slug) el.dataset.slug = id;
    if (/^H[1-6]$/.test(el.tagName)) {
      const a = document.createElement('a');
      a.className = 'anchor';
      a.setAttribute('aria-label', `Permalink: ${el.textContent.trim()}`);
      a.dataset.slug = id;
      a.href = `#${id}`;
      a.innerHTML = icon('link', { cls: 'octicon-link' });
      el.append(a);
    }
  }
}

// ---------- the source, line by line ----------

/** Words one AsciiDoc source line shows on the page: no list, heading, checklist or admonition markers; none for lines that never show. */
export function adocWords(line) {
  let s = String(line);
  if (/^\s*(\/\/|(ifn?def|ifeval|endif)::|:[\w-]+!?:)/.test(s) || /^\s*\[.*\]\s*$/.test(s) || DELIM.test(s.trim()) || /^\s*[|!,:]===\s*$/.test(s)) return 0;
  for (;;) {
    const next = s.replace(/^\s*(?:\*{1,5}|-|\.{1,5}|\d+\.|[a-zA-Z]\.|[ivxIVX]+\))\s+/, '').replace(/^\s*(?:={1,6}|#{1,6})\s+/, '').replace(/^\s*\[[ xX*]\]\s+/, '').replace(/^\s*(?:NOTE|TIP|IMPORTANT|WARNING|CAUTION):\s+/, '');
    if (next === s) break;
    s = next;
  }
  return wordCount(s);
}

/**
 * A code block's language and the lines of its code, inside its delimiters (`----`, `....`, a ``` fence): {lang, a, b}.
 * b: the block's lines (1-based inclusive). The language is the [source,lang] line above the block, or the fence's own.
 */
export function adocCode(b, lines) {
  const open = String(lines[b.s - 1] || '').trim();
  const close = String(lines[b.e - 1] || '').trim();
  const fence = /^(`{3,})\s*([\w#+-]*)/.exec(open);
  const delimited = b.e > b.s && (fence ? close === fence[1] : DELIM.test(open) && close === open);
  let lang = fence ? fence[2] : '';
  for (let n = b.s - 1; n >= 1 && n >= b.s - 4 && !lang; n--) {
    const l = String(lines[n - 1] || '').trim();
    const m = /^\[(?:source|listing)?\s*,\s*([\w#+-]+)/.exec(l) || /^\[source\]$/.exec(l);
    if (m) { lang = m[1] || ''; break; }
    if (!/^\.[^.\s]|^\[\[.*\]\]$|^\[.*\]$/.test(l)) break; // only the block's own title and attribute lines sit between
  }
  return delimited ? { lang, a: b.s + 1, b: b.e - 1 } : { lang, a: b.s, b: b.e };
}

/** AsciiDoc comments (`// line`, `////` blocks), outside the blocks where `//` is content: [{line, end, text}], 1-based. */
export function adocComments(lines) {
  const out = [];
  let open = null; // the delimiter of the verbatim or comment block we are in
  let cur = null;
  for (let i = 0; i < lines.length; i++) {
    const l = String(lines[i]);
    const t = l.trimEnd();
    if (open) {
      if (t === open) { if (cur) { cur.end = i + 1; out.push(cur); cur = null; } open = null; } else if (cur) cur.text += `${l}\n`;
      continue;
    }
    if (/^\/{4,}$/.test(t)) { open = t; cur = { line: i + 1, end: i + 1, text: '' }; continue; }
    if (/^(-{4,}|\.{4,}|\+{4,}|`{3,})(\s*[\w#+-]*)?$/.test(t)) { open = /^`/.test(t) ? t.replace(/[^`].*$/, '') : t; continue; }
    if (/^\/\/(?!\/)/.test(l)) out.push({ line: i + 1, end: i + 1, text: l.slice(2) });
  }
  if (cur) { cur.end = lines.length; out.push(cur); } // a comment block left open runs to the end
  return out;
}
