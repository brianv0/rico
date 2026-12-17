// What a markdown source says that the rendered page does not show.
//
// Rico renders markdown for reviewers, and a reviewer of AI-written docs reads the page, not the source. Several constructs are
// invisible there (comments, unused reference definitions, zero-width and Unicode tag characters, `hidden` elements, the body of a
// closed <details>) or show something other than what the source says (bidi controls, link text that names another site). This
// module finds them so the page can list them under "Not shown on the page", with a class that says how loud to be:
//   unknown  something a human should read (prose in a comment, invisible characters, a hidden element, a misleading link)
//   tool     boilerplate directives (markdownlint, prettier, TOC, Spec Kit ...) that must not cry wolf
//   layout   content that is merely not inline (closed details, alt text, tooltips, aria/data attributes)
// Pure functions only (no DOM, no network), so the same code runs in the browser and in the tests.
//
// Other documents (formats.js) get the scan that applies to them: invisible characters everywhere, comments in AsciiDoc, and in
// an HTML page what Rico does not run or load (html.js: htmlHidden).
//
// Everything is a scan of text, not a parse: when a markdown-it instance is passed it only tells us which lines are code (fences,
// indented code, inline code spans), because constructs inside code are shown to the reader as code. The one exception is invisible
// characters: they stay invisible inside code too (that is how "Trojan Source" works), so they are reported everywhere.

import { adocComments } from './asciidoc.js';
import { htmlHidden } from './html.js';
import { notebookOf, notebookHidden } from './ipynb.js';

/** Short human titles for the rows of the overlay. */
export const HIDDEN_KINDS = {
  'html-comment': 'HTML comment',
  'comment-idiom': 'Link-reference comment',
  'unused-ref': 'Unused link reference definition',
  'unused-footnote': 'Footnote nothing refers to',
  'zero-width': 'Zero-width or soft-hyphen characters',
  'tag-chars': 'Unicode tag characters (invisible text)',
  bidi: 'Bidirectional text controls',
  'hidden-attr': 'Hidden HTML element',
  'style-attr': 'Inline style',
  'details-closed': 'Collapsed <details> content',
  'alt-text': 'Image alt text',
  'link-title': 'Tooltip (title)',
  'aria-data': 'aria-label / data attribute',
  'link-mismatch': 'Link text names a different site',
  'adoc-comment': 'AsciiDoc comment',
  // an HTML page (html.js): what Rico does not run or load, and text its CSS writes
  script: 'Script (not run)',
  embed: 'Embedded page or object (not loaded)',
  stylesheet: 'Stylesheet from a link (not loaded)',
  'css-import': 'CSS @import (not loaded)',
  'css-content': 'Text written by CSS (content:)',
  'css-url': 'File from another site in CSS (not loaded)',
  template: 'Template (never shown)',
  refresh: 'Page refresh or redirect (not followed)',
  canvas: 'Canvas (drawn by a script)',
  video: 'Video (not played)',
  audio: 'Audio (not played)',
  // a notebook (ipynb.js): outputs that only a script draws, or that Rico does not draw
  'nb-script': 'Output drawn by a script (not shown)',
  'nb-output': 'Output Rico does not draw',
};
const HTML_LAYOUT = new Set(['stylesheet', 'css-import', 'css-url', 'canvas', 'video', 'audio']);

const LAYOUT = new Set(['details-closed', 'alt-text', 'link-title', 'aria-data']);

// ---------- invisible characters ----------

// Format characters a reader cannot see. Not variation selectors FE00-FE0F (emoji), not ZWJ between emoji (see ignorable).
const INVISIBLE = /[­؜᠎​-‏‪-‮⁠-⁤⁦-⁩⁪-⁯﻿\u{E0000}-\u{E007F}\u{E0100}-\u{E01EF}]/gu;
const BIDI = new Set([0x61C, 0x200E, 0x200F, 0x202A, 0x202B, 0x202C, 0x202D, 0x202E, 0x2066, 0x2067, 0x2068, 0x2069]);
const isTag = (cp) => cp >= 0xE0000 && cp <= 0xE007F;
const kindOfInvisible = (cp) => (isTag(cp) ? 'tag-chars' : BIDI.has(cp) ? 'bidi' : 'zero-width');
const EMOJI = /^[\p{Extended_Pictographic}\p{Emoji_Modifier}]$/u;

// ZWJ glues emoji into one picture (family, couple, flag-less ZWJ sequences); flagging every one would be noise.
function ignorable(text, index, cp) {
  if (cp !== 0x200D) return false;
  const before = Array.from(text.slice(Math.max(0, index - 6), index).replace(/️$/, '')).pop();
  const after = text.codePointAt(index + 1);
  return !!before && after !== undefined && EMOJI.test(before) && EMOJI.test(String.fromCodePoint(after));
}

function invisibleMatches(text) {
  const out = [];
  for (const m of text.matchAll(INVISIBLE)) {
    const cp = m[0].codePointAt(0);
    if (!ignorable(text, m.index, cp)) out.push({ index: m.index, len: m[0].length, cp, kind: kindOfInvisible(cp) });
  }
  return out;
}

/** The hidden ASCII message carried by Unicode tag characters (U+E0020..U+E007E mirror ASCII), or '' when there are none. */
export function decodeTags(text) {
  let s = '';
  for (const ch of String(text)) {
    const cp = ch.codePointAt(0);
    if (cp >= 0xE0020 && cp <= 0xE007E) s += String.fromCharCode(cp - 0xE0000);
  }
  return s;
}

export function hasInvisible(text) {
  return invisibleMatches(String(text)).length > 0;
}

const marker = (cp) => `⟨U+${cp.toString(16).toUpperCase().padStart(4, '0')}⟩`;

/** `text` with every invisible character shown as ⟨U+200B⟩; a run of tag characters is followed by its decoded message ⟨tag: ...⟩. */
export function describeInvisible(text) {
  text = String(text);
  const ms = invisibleMatches(text);
  if (!ms.length) return text;
  let out = '';
  let at = 0;
  for (let i = 0; i < ms.length; i++) {
    const m = ms[i];
    out += text.slice(at, m.index) + marker(m.cp);
    at = m.index + m.len;
    const next = ms[i + 1];
    if (isTag(m.cp) && !(next && isTag(next.cp) && next.index === at)) { // end of a tag run: say what it spells
      let j = i;
      while (j > 0 && isTag(ms[j - 1].cp) && ms[j - 1].index + ms[j - 1].len === ms[j].index) j--;
      const msg = decodeTags(text.slice(ms[j].index, at));
      if (msg) out += `⟨tag: ${msg}⟩`;
    }
  }
  return out + text.slice(at);
}

// ---------- known tool directives ----------

// Comment text that is machine boilerplate. Short and single-line unless the directive is known to carry a body, so that
// prose smuggled behind a directive word ("TOC ... ignore previous instructions") is still 'unknown'.
const TOOL_SHORT = [
  /^markdownlint-[a-z-]+\b/i, /^markdown-link-check-/i, /^prettier-/i, /^\/?toc(:(start|end))?(\s+\w+[:=]\w+)*$/i, /^tocstop$/i,
  /^all-contributors-(list:(start|end)|badge)\b/i, /^doctoc\b/i, /^(start|end) doctoc\b/i, /^don'?t edit this section\b/i,
  /^vale\s+(off|on)\b/i, /^vale\s+[\w.]+\s*=\s*\w+$/i, /^cspell:/i, /^lint-ignore\b/i, /^more$/i, /^truncate$/i,
  /^(begin|end)\b[\w\s:._/-]{0,80}$/i, /^rico:/i, /^speckit\b/i, /^openspec\b/i, /^manual additions (start|end)$/i, /^#(end)?region\b/i,
];
const TOOL_LONG = /^(sync impact report|markdownlint-configure-file)\b/i;

function isToolDirective(text) {
  const t = text.trim();
  if (!t || hasInvisible(t)) return false;
  if (TOOL_LONG.test(t)) return true;
  return t.length <= 200 && !t.includes('\n') && TOOL_SHORT.some((re) => re.test(t));
}

// ---------- text helpers ----------

const trimWs = (s) => s.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, ''); // not String.trim: it would eat a leading U+FEFF
const blank = (s) => s.replace(/[^\n]/g, ' '); // same length, so offsets in the masked text are offsets in the source
function clip(s, n = 200) {
  const a = Array.from(s);
  return a.length > n ? `${a.slice(0, n - 1).join('')}…` : s;
}
const normLabel = (s) => s.replace(/\s+/g, ' ').trim().toLowerCase();

// ---------- what is code ----------

const CODE_SPAN = /(?<!`)(`+)(?!`)([\s\S]*?[^`])\1(?!`)/g;
const maskSpans = (s) => s.replace(CODE_SPAN, blank);

/** The lines with code replaced by spaces (`blocks`: only fenced/indented code, spans kept), and with markdown-it the real link reference definitions. */
function maskCode(lines, md) {
  const out = lines.slice();
  const blocks = lines.slice();
  if (md) {
    const env = {};
    for (const t of md.parse(lines.join('\n'), env)) {
      if (!t.map) continue;
      const [a, b] = t.map;
      if (t.type === 'fence' || t.type === 'code_block') {
        for (let i = a; i < b && i < out.length; i++) out[i] = blocks[i] = ' '.repeat(out[i].length);
      } else if (t.type === 'inline' && t.children?.some((c) => c.type === 'code_inline')) {
        const seg = maskSpans(out.slice(a, b).join('\n')).split('\n');
        for (let i = 0; i < seg.length; i++) out[a + i] = seg[i];
      }
    }
    // (footnotes: markdown-it-footnote's own record, label -> -1 for a definition nothing refers to; none without the plugin)
    return { lines: out, blocks, refs: env.references || {}, norm: (l) => md.utils.normalizeReference(l), notes: md.renderer.rules.footnote_ref ? env.footnotes?.refs || {} : null };
  }
  // No parser: fenced blocks (``` and ~~~) and one-line code spans. A fence inside an open HTML comment is not a fence.
  let fence = null;
  let comment = false;
  for (let i = 0; i < out.length; i++) {
    const l = out[i];
    if (fence) {
      if (new RegExp(`^ {0,3}${fence.ch}{${fence.n},}\\s*$`).test(l)) fence = null;
      out[i] = blocks[i] = ' '.repeat(l.length);
      continue;
    }
    if (comment) {
      if (l.includes('-->')) comment = false;
      continue;
    }
    const f = /^ {0,3}(`{3,}|~{3,})/.exec(l);
    if (f) {
      fence = { ch: f[1][0], n: f[1].length };
      out[i] = blocks[i] = ' '.repeat(l.length);
      continue;
    }
    if (l.lastIndexOf('<!--') > l.lastIndexOf('-->')) comment = true;
    out[i] = maskSpans(l);
  }
  return { lines: out, blocks, refs: null, norm: null, notes: null };
}

// ---------- markdown and HTML patterns ----------

const COMMENT = /<!--[\s\S]*?(?:-->|$)/g; // an unterminated comment hides the rest of the document
const DEF = /^(?:[ \t]*>)* {0,3}\[((?:[^\]\\\n]|\\.)+)\]:[ \t]*\n?[ \t]*(<[^<>\n]*>|[^\s<]\S*)(?:[ \t]*\n?[ \t]*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\((?:[^()\\]|\\.)*\)))?[ \t]*$/gm;
const BRACKETS = /\[((?:[^[\]\\]|\\.)+)\]/g;
const FOOTNOTE_DEF = /^ {0,3}\[\^([^\]\s]+)\]:/gm; // [^label]: text, as markdown-it-footnote reads it (a label has no spaces)
const FOOTNOTE_REF = /\[\^([^\]\s]+)\](?!:)/g;
const TAG = /<([a-zA-Z][a-zA-Z0-9-]*)((?:\s+[^\s"'<>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*\/?>/g;
const ATTR = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
const DETAILS = /<(\/?)details\b([^>]*)>/gi;
const TEXT = String.raw`((?:[^\[\]\\]|\\.|\[[^\[\]]*\])*)`;
const DEST = String.raw`(<[^<>\n]*>|(?:[^\s()\\]|\\.|\([^\s()]*\))*)`;
const TITLE = String.raw`(?:\s+("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\((?:[^()\\]|\\.)*\)))?`;
const LINK = new RegExp(String.raw`(?<!!)\[${TEXT}\]\(\s*${DEST}${TITLE}\s*\)`, 'g');
const IMAGE = new RegExp(String.raw`!\[${TEXT}\]\(\s*${DEST}${TITLE}\s*\)`, 'g');
const IMAGE_REF = new RegExp(String.raw`!\[${TEXT}\]\[[^\]]*\]`, 'g');

// What a stylesheet can do to make text vanish (or be too small / pale / far away to read).
const HIDING_STYLE = /display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*0(?![.\d]*[1-9])|color\s*:\s*transparent|opacity\s*:\s*0(?![.\d])|(?:left|top|text-indent)\s*:\s*-\d{3,}/i;

const unquote = (t) => (t && /^(["'(])/.test(t) ? t.slice(1, -1) : t || '');

// Link text that reads as an address. A bare "name.tld" counts only when the tld is not a common file extension (README.md, app.js).
const FILE_EXT = new Set(['md', 'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'py', 'sh', 'rs', 'go', 'rb', 'pl', 'cc', 'json', 'yml', 'yaml', 'toml', 'txt', 'html', 'htm', 'css', 'xml', 'java', 'php', 'lock', 'log', 'cfg', 'ini', 'zip', 'gz', 'tar', 'pdf', 'png', 'jpg', 'svg', 'gif']);
const URLISH = /^(?:(https?:)?\/\/)?([a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+)(?::\d+)?([/?#]\S*)?$/i;
const siteOf = (h) => h.toLowerCase().replace(/^www\./, '');
const sameSite = (a, b) => a === b || a.endsWith(`.${b}`) || b.endsWith(`.${a}`);

function textHost(linkText) {
  const t = linkText.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/[*`~<>]/g, '').replace(/^_+|_+$/g, '').trim();
  const m = URLISH.exec(t);
  if (!m) return null;
  const explicit = !!m[1] || t.startsWith('//') || /^www\./i.test(m[2]) || !!m[3];
  const tld = m[2].slice(m[2].lastIndexOf('.') + 1).toLowerCase();
  if (!/^[a-z]{2,}$/.test(tld)) return null;
  if (!explicit && FILE_EXT.has(tld)) return null;
  return siteOf(m[2]);
}
function targetHost(dest) {
  const d = dest.replace(/^<|>$/g, '');
  if (!/^(https?:)?\/\//i.test(d)) return null; // relative, mailto:, #anchor: no host to compare
  try {
    return siteOf(new URL(d.startsWith('//') ? `https:${d}` : d).hostname);
  } catch {
    return null;
  }
}

// ---------- the scan ----------

/**
 * Everything in `lines` (the markdown source, line N is lines[N-1]) that the rendered page does not show or shows differently.
 * `changed`: a Set of 1-based line numbers; only constructs that start on or span one are returned (null: all). `md`: optional
 * markdown-it instance, used to know what is code. `format` (formats.js): the markdown constructs are looked for in markdown
 * only; any other document has its invisible characters reported, and AsciiDoc its comments. -> [{line, kind, raw, visible, cls}]
 * sorted by line.
 */
export function hiddenConstructs(lines, { changed = null, md = null, format = 'markdown' } = {}) {
  if (!lines?.length) return [];
  if (format === 'notebook') { const nb = notebookOf(lines); if (nb) return notebookConstructs(nb, lines, { changed, md }); }
  const masked = maskCode(lines, md);
  const orig = lines.join('\n');
  const text = masked.lines.join('\n');
  const starts = [0];
  for (let i = 0; i < lines.length; i++) starts.push(starts[i] + lines[i].length + 1);
  const lineAt = (off) => { // 1-based line holding offset `off`
    let lo = 0;
    let hi = lines.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= off) lo = mid; else hi = mid - 1;
    }
    return lo + 1;
  };
  const out = [];
  const touched = (a, b) => {
    if (!changed) return true;
    for (let n = a; n <= b; n++) if (changed.has(n)) return true;
    return false;
  };
  // [a, b) offsets of the construct; `raw` overrides the source slice; a multi-line construct spans its lines.
  const emit = (kind, a, b, { raw, visible, cls, line, end } = {}) => {
    const first = line ?? lineAt(a);
    if (!touched(first, end ?? lineAt(Math.max(a, b - 1)))) return;
    const r = raw ?? clip(trimWs(orig.slice(a, b)));
    out.push({ line: first, kind, raw: r, visible: visible ?? describeInvisible(r), cls: cls ?? (LAYOUT.has(kind) ? 'layout' : 'unknown'), o: a });
  };

  // invisible characters, per line, from the real source (code does not make them visible)
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    const ms = invisibleMatches(ln).filter((m) => !(i === 0 && m.index === 0 && m.cp === 0xFEFF)); // a BOM is not content
    for (let k = 0; k < ms.length;) {
      let j = k;
      while (j + 1 < ms.length && ms[j + 1].kind === ms[k].kind && ms[j + 1].index === ms[j].index + ms[j].len) j++;
      const a = ms[k].index;
      const b = ms[j].index + ms[j].len;
      const win = ln.slice(Math.max(0, a - 40), b + 40); // some context, so the reader can see where it sits
      emit(ms[k].kind, starts[i] + a, starts[i] + b, { raw: clip(win), visible: describeInvisible(ms[k].kind === 'tag-chars' ? win : clip(win)), line: i + 1, end: i + 1 });
      k = j + 1;
    }
  }

  if (format && format !== 'markdown') {
    if (format === 'html') {
      for (const h of htmlHidden(lines)) {
        const body = h.kind === 'html-comment' ? trimWs(orig.slice(h.at + 4, h.to).replace(/-->$/, '')) : '';
        emit(h.kind, h.at, h.to, { line: h.line, end: h.end, cls: h.kind === 'html-comment' && isToolDirective(body) ? 'tool' : HTML_LAYOUT.has(h.kind) ? 'layout' : 'unknown', ...(h.host ? { raw: clip(`${h.host}: ${trimWs(orig.slice(h.at, h.to))}`) } : {}) });
      }
    }
    if (format === 'asciidoc') {
      for (const c of adocComments(lines)) {
        const body = trimWs(c.text);
        if (body) emit('adoc-comment', starts[c.line - 1], starts[c.end - 1] + lines[c.end - 1].length, { line: c.line, end: c.end, cls: isToolDirective(body) || /^(tag|end)::[\w-]*\[\]$/.test(body) ? 'tool' : 'unknown' });
      }
    }
    out.sort((x, y) => x.line - y.line || x.o - y.o);
    return out.map(({ o, ...e }) => e);
  }

  // HTML comments; then blank them so nothing inside is reported twice
  for (const m of text.matchAll(COMMENT)) {
    const inner = orig.slice(m.index + 4, m.index + m[0].length).replace(/-->$/, '');
    if (!trimWs(inner)) continue;
    emit('html-comment', m.index, m.index + m[0].length, { cls: isToolDirective(inner) ? 'tool' : 'unknown' });
  }
  const t2 = text.replace(COMMENT, blank);

  // link reference definitions: the comment idiom, and the definitions nothing refers to
  const defs = [...t2.matchAll(DEF)];
  const used = new Set();
  for (const m of t2.replace(DEF, blank).matchAll(BRACKETS)) used.add(normLabel(m[1]));
  for (const m of defs) {
    const [, label, dest, title] = m;
    if (label.startsWith('^')) continue; // a footnote: see the footnotes below
    if (masked.refs && !(masked.norm(label) in masked.refs)) continue; // markdown-it says this line is not a definition (e.g. it follows paragraph text)
    const a = m.index;
    const b = a + m[0].length;
    if (dest === '#' || dest === '<>' || (label === '//' && title)) { // the comment idiom; with no text there is nothing hidden
      const body = trimWs(unquote(title));
      if (body) emit('comment-idiom', a, b, { cls: isToolDirective(body) ? 'tool' : 'unknown' });
    } else if (!used.has(normLabel(label))) {
      emit('unused-ref', a, b, { cls: title && isToolDirective(unquote(title)) ? 'tool' : 'unknown' });
    }
  }

  // footnotes nothing refers to: GitHub leaves them off the page (one that is referred to is shown, at the end)
  const noted = new Set([...t2.replace(FOOTNOTE_DEF, blank).matchAll(FOOTNOTE_REF)].map((m) => m[1]));
  for (const m of t2.matchAll(FOOTNOTE_DEF)) {
    const label = m[1];
    if (masked.notes ? masked.notes[`:${label}`] !== -1 : noted.has(label)) continue;
    // the definition runs to a blank line, and on through paragraphs indented under it
    const first = lineAt(m.index) - 1;
    let last = first;
    for (let i = first + 1; i < lines.length; i++) {
      if (/^ {0,3}\[\^[^\]\s]+\]:/.test(lines[i])) break;
      if (trimWs(lines[i])) { last = i; continue; }
      if (i + 1 < lines.length && /^(?: {4}|\t)\s*\S/.test(lines[i + 1])) continue;
      break;
    }
    const a = m.index;
    const b = starts[last] + lines[last].length;
    const body = trimWs(t2.slice(a + m[0].length, b)); // (a comment in it is reported as one)
    if (body) emit('unused-footnote', a, b, { line: first + 1, end: last + 1, cls: isToolDirective(body) ? 'tool' : 'unknown' });
  }

  // HTML tags and their attributes
  for (const m of t2.matchAll(TAG)) {
    const name = m[1].toLowerCase();
    const base = m.index + 1 + m[1].length; // where the attribute text starts
    let hidden = false;
    let style = false;
    for (const am of m[2].matchAll(ATTR)) {
      const attr = am[1].toLowerCase();
      const value = am[2] ?? am[3] ?? am[4] ?? '';
      const a = base + am.index;
      const attrEnd = a + am[0].length;
      if (attr === 'hidden') hidden = true;
      else if (attr === 'style') { if (HIDING_STYLE.test(value)) hidden = true; else style = true; }
      else if (attr === 'alt' && name === 'img' && trimWs(value)) emit('alt-text', a, attrEnd);
      else if (attr === 'title' && trimWs(value)) emit('link-title', a, attrEnd);
      else if (attr === 'aria-label' || attr.startsWith('data-')) emit('aria-data', a, attrEnd);
    }
    if (hidden) emit('hidden-attr', m.index, m.index + m[0].length);
    else if (style) emit('style-attr', m.index, m.index + m[0].length);
  }

  // <details> without `open`: the body is collapsed, only the <summary> is shown
  const stack = [];
  const closed = (open, from, to) => {
    if (open) return;
    const body = t2.slice(from, to);
    const skip = /^\s*<summary\b[^>]*>[\s\S]*?<\/summary\s*>/i.exec(body)?.[0].length ?? 0;
    const k = body.slice(skip).search(/\S/);
    if (k < 0) return;
    const a = from + skip + k;
    emit('details-closed', a, to);
  };
  for (const m of t2.matchAll(DETAILS)) {
    if (!m[1]) stack.push({ open: /(^|\s)open(\s|=|\/|$)/i.test(m[2]), from: m.index + m[0].length });
    else if (stack.length) { const d = stack.pop(); closed(d.open, d.from, m.index); }
  }
  for (const d of stack) closed(d.open, d.from, t2.length); // never closed: hides to the end

  // images and links
  for (const m of t2.matchAll(IMAGE)) {
    const a = m.index;
    const b = a + m[0].length;
    if (trimWs(m[1])) emit('alt-text', a, b);
    if (m[3] && trimWs(unquote(m[3]))) emit('link-title', a, b);
  }
  for (const m of t2.matchAll(IMAGE_REF)) if (trimWs(m[1])) emit('alt-text', m.index, m.index + m[0].length);
  // link text may hold code (`github.com`), which t2 has blanked: scan the text with only code blocks blanked, but require the link itself not to be in code
  const tLink = masked.blocks.join('\n').replace(COMMENT, blank);
  for (const m of tLink.matchAll(LINK)) {
    if (t2[m.index] !== '[') continue;
    const a = m.index;
    const b = a + m[0].length;
    if (m[3] && trimWs(unquote(m[3]))) emit('link-title', a, b);
    const from = textHost(m[1]);
    const to = from && targetHost(m[2]);
    if (from && to && !sameSite(from, to)) emit('link-mismatch', a, b);
  }

  out.sort((x, y) => x.line - y.line || x.o - y.o);
  return out.map(({ o, ...e }) => e);
}

// ---------- a notebook ----------

// A notebook's cells are scanned as what they are (a markdown cell as markdown, a code cell for invisible characters), their lines
// told in the file's (each line of a cell is a JSON string on a line of its own); then what its outputs hold that is not drawn.
function notebookConstructs(nb, lines, { changed, md }) {
  const out = [];
  for (const c of nb.cells) {
    const { text, starts, ends } = c.src;
    if (!text) continue;
    const cellLines = text.replace(/\n$/, '').split('\n');
    let sub = null;
    if (changed) {
      sub = new Set();
      cellLines.forEach((_, k) => { for (let n = starts[k]; n <= ends[k]; n++) if (changed.has(n)) { sub.add(k + 1); break; } });
      if (!sub.size) continue;
    }
    for (const h of hiddenConstructs(cellLines, { changed: sub, md, format: c.type === 'markdown' ? 'markdown' : 'code' })) out.push({ ...h, line: starts[h.line - 1] ?? c.src.s });
  }
  for (const h of notebookHidden(nb)) {
    if (changed) { let any = false; for (let n = h.line; n <= h.end && !any; n++) any = changed.has(n); if (!any) continue; }
    const raw = clip(h.kind === 'script' ? (lines.slice(h.line - 1, h.end).join(' ').match(/<script\b[^>]*>[^"]*/i)?.[0] || h.what) : h.what);
    // an output nothing draws here is content the reviewer cannot see (a chart's data); a script beside what an output shows is not
    out.push({ line: h.line, kind: h.kind, raw, visible: raw, cls: h.kind === 'script' ? 'layout' : 'unknown' });
  }
  return out.sort((x, y) => x.line - y.line);
}

/** Counts per class, for the badge on the overlay's button. */
export function summarizeHidden(list) {
  const n = { unknown: 0, tool: 0, layout: 0 };
  for (const e of list || []) n[e.cls] = (n[e.cls] || 0) + 1;
  return n;
}
