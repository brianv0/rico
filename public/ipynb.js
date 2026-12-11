// Jupyter notebooks (.ipynb), drawn as GitHub draws them: markdown cells as markdown, code cells as code with their In [n]
// prompt, and the outputs each one left (text, tables, pictures, errors). Nothing in the notebook runs: an output that only a
// script draws (a widget, a Plotly chart) is a placeholder that says so, and is listed under "Not shown on the page".
//
// A notebook is JSON, and Rico comments on its lines: what GitHub's review comments are on. nbformat writes every line of a
// cell's source, and of a text output, as one string on a line of its own:
//     "source": [
//      "# Results\n",
//      "We fit the model on the **2025** data.\n"
//     ],
// so every block of the page knows the JSON lines it came from (data-l, as markdown-it's blocks do). The file is read by a small
// JSON reader that keeps each value's lines (no library: JSON.parse forgets them). A markdown cell is rendered by the page's own
// markdown renderer and its line numbers moved from the cell's lines to the file's; a code cell, a stream and a plain-text
// result are code blocks stamped with exactly the lines of their text, so an edited one is drawn once, as a line diff.
//
// Pure functions (no DOM), so the same code runs in the browser, in hidden.js and in the tests.
import { srcWords } from './lib.js';

// ---------- a JSON reader that keeps lines ----------
// Each value: {t: 's' | 'n' | 'a' | 'o', v (strings and scalars), items (arrays), props (objects: Map), l, le (first and last
// line, 1-based)}. Lines are counted in the whitespace between tokens: a JSON string cannot hold a raw line break.

/** Parse JSON text, keeping each value's lines. Throws on invalid JSON (a merge conflict left in the file, say). */
export function parseJsonLines(text) {
  const s = String(text);
  let i = 0;
  let line = 1;
  const fail = (what) => { throw new Error(`not valid JSON: ${what} at line ${line}`); };
  const ws = () => {
    for (;;) {
      const c = s.charCodeAt(i);
      if (c === 10) { line++; i++; } else if (c === 32 || c === 9 || c === 13) i++; else break;
    }
  };
  const str = () => {
    const a = i; // at the opening quote
    let j = a + 1;
    let esc = false;
    for (;;) {
      const q = s.indexOf('"', j);
      if (q < 0) fail('unterminated string');
      let k = q - 1;
      while (s.charCodeAt(k) === 92) k--; // backslashes right before the quote
      if ((q - 1 - k) % 2 === 0) { i = q + 1; break; }
      esc = true;
      j = q + 1;
    }
    const raw = s.slice(a + 1, i - 1);
    if (!esc && raw.indexOf('\\') < 0) return raw;
    try { return JSON.parse(s.slice(a, i)); } catch { return fail('bad string'); }
  };
  const value = () => {
    ws();
    const l = line;
    const c = s[i];
    if (c === '{') {
      i++;
      const props = new Map();
      ws();
      if (s[i] === '}') { i++; return { t: 'o', props, l, le: line }; }
      for (;;) {
        ws();
        if (s[i] !== '"') fail('expected a key');
        const k = str();
        ws();
        if (s[i] !== ':') fail('expected :');
        i++;
        props.set(k, value());
        ws();
        if (s[i] === ',') { i++; continue; }
        if (s[i] === '}') { i++; return { t: 'o', props, l, le: line }; }
        fail('expected , or }');
      }
    }
    if (c === '[') {
      i++;
      const items = [];
      ws();
      if (s[i] === ']') { i++; return { t: 'a', items, l, le: line }; }
      for (;;) {
        items.push(value());
        ws();
        if (s[i] === ',') { i++; continue; }
        if (s[i] === ']') { i++; return { t: 'a', items, l, le: line }; }
        fail('expected , or ]');
      }
    }
    if (c === '"') return { t: 's', v: str(), l, le: l };
    const m = /^(?:-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)/.exec(s.slice(i, i + 40));
    if (!m) fail('unexpected character');
    i += m[0].length;
    return { t: 'n', v: JSON.parse(m[0]), l, le: l };
  };
  const root = value();
  ws();
  if (i < s.length) fail('text after the end');
  return root;
}

const get = (o, k) => (o && o.t === 'o' ? o.props.get(k) : undefined);
const plain = (n) => { // the JSON value itself
  if (!n) return undefined;
  if (n.t === 'o') return Object.fromEntries([...n.props].map(([k, v]) => [k, plain(v)]));
  if (n.t === 'a') return n.items.map(plain);
  return n.v;
};
const textOf = (n) => (!n ? '' : n.t === 's' ? n.v : n.t === 'a' ? n.items.map((x) => (x.t === 's' ? x.v : '')).join('') : '');

/**
 * A multi-line text as nbformat stores it (one string, or a list of strings that each end in a line break), with the JSON line
 * of each of its lines: {text, starts, ends, s, e}. starts[k] / ends[k]: the JSON lines that hold line k of the text (a line
 * can run over two strings, and one string can hold several lines). s, e: the lines of the strings, first and last.
 */
function multiline(n, lineList = false) {
  const out = { text: '', starts: [], ends: [], s: n ? n.l : 0, e: n ? n.le : 0 };
  if (!n) return out;
  const parts = n.t === 's' ? [n] : n.t === 'a' ? n.items.filter((x) => x.t === 's') : [];
  if (n.t === 'a' && parts.length) { out.s = parts[0].l; out.e = parts[parts.length - 1].le; }
  let open = false; // the text's last line is not finished yet
  for (const p0 of parts) {
    const p = lineList && !p0.v.endsWith('\n') ? { ...p0, v: `${p0.v}\n` } : p0; // a traceback: a list of lines, joined by line breaks
    const bits = p.v.split('\n');
    bits.forEach((b, k) => {
      if (k === bits.length - 1 && b === '') return; // after the string's last line break
      if (k === 0 && open) out.ends[out.ends.length - 1] = p.l;
      else { out.starts.push(p.l); out.ends.push(p.l); }
    });
    open = !p.v.endsWith('\n') && p.v !== '';
    out.text += p.v;
  }
  return out;
}
const range = (s, e) => `${Math.max(0, s - 1)}-${Math.max(s, e)}`; // data-l: start0-end0

// ---------- the notebook ----------

const MAGIC_LANG = { bash: 'bash', sh: 'bash', script: 'bash', html: 'html', javascript: 'javascript', js: 'javascript', latex: 'latex', markdown: 'markdown', perl: 'perl', python: 'python', python3: 'python', ruby: 'ruby', sql: 'sql', svg: 'xml', writefile: '', capture: '', time: '', timeit: '' };
// a cell's language: the notebook's, unless the cell says otherwise (VS Code's languageId, or a %%cell magic)
function cellLang(cell, src, lang) {
  const id = plain(get(get(get(cell, 'metadata'), 'vscode'), 'languageId'));
  if (typeof id === 'string' && id) return id;
  const m = /^%%(\w+)/.exec(src);
  if (m && m[1] in MAGIC_LANG) return MAGIC_LANG[m[1]] || lang;
  return lang;
}

/**
 * The notebook's cells, with their lines: {lang, cells: [{type, lang, src: multiline, count, outputs: [...], attachments}]}.
 * An output: {type, name, count, data: Map mime -> {node, text}, ename, evalue, traceback: multiline, l, le}.
 */
export function readNotebook(text) {
  const root = parseJsonLines(text);
  if (root.t !== 'o' || get(root, 'cells')?.t !== 'a') throw new Error('not a notebook: no list of cells');
  const meta = get(root, 'metadata');
  const lang = String(plain(get(get(meta, 'language_info'), 'name')) || plain(get(get(meta, 'kernelspec'), 'language')) || 'python').toLowerCase();
  const cells = get(root, 'cells').items.filter((c) => c.t === 'o').map((c) => {
    const type = plain(get(c, 'cell_type'));
    const src = multiline(get(c, 'source'));
    const att = get(c, 'attachments');
    const cell = { type, src, lang: type === 'code' ? cellLang(c, src.text, lang) : '', count: plain(get(c, 'execution_count')), outputs: [], attachments: plain(att) || null, l: c.l, le: c.le };
    if (att?.t === 'o') cell.attLines = new Map([...att.props].map(([k, v]) => [k, [v.l, v.le]])); // where each picture's bytes are
    const outs = get(c, 'outputs');
    if (type === 'code' && outs?.t === 'a') {
      for (const o of outs.items) {
        if (o.t !== 'o') continue;
        const out = { type: plain(get(o, 'output_type')), l: o.l, le: o.le };
        if (out.type === 'stream') { out.name = plain(get(o, 'name')); out.text = multiline(get(o, 'text')); }
        if (out.type === 'execute_result' || out.type === 'display_data') {
          out.count = plain(get(o, 'execution_count'));
          out.data = new Map();
          const d = get(o, 'data');
          if (d?.t === 'o') for (const [k, v] of d.props) out.data.set(k, { node: v, text: v.t === 'o' ? JSON.stringify(plain(v), null, 2) : textOf(v), m: multiline(v) });
          out.meta = plain(get(o, 'metadata')) || {};
        }
        if (out.type === 'error') { out.ename = plain(get(o, 'ename')); out.evalue = plain(get(o, 'evalue')); out.traceback = multiline(get(o, 'traceback'), true); }
        cell.outputs.push(out);
      }
    }
    return cell;
  });
  return { lang, cells };
}

// The notebook of a file's lines, read once: hidden.js, the words of a line and the code of a block all ask for it.
const read = new WeakMap();
/** The notebook in `lines` (an array of the file's lines), or null when it is not one. */
export function notebookOf(lines) {
  if (!Array.isArray(lines)) return null;
  if (!read.has(lines)) { let nb = null; try { nb = readNotebook(lines.join('\n')); } catch { /* not valid JSON */ } read.set(lines, nb); }
  return read.get(lines);
}

// ---------- outputs ----------

// What each kind of output is drawn as, in the order nbconvert and JupyterLab prefer them (the richest first).
const IMAGE = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/bmp'];
const SHOWN = ['text/html', 'text/markdown', 'text/latex', 'image/svg+xml', ...IMAGE, 'application/json', 'text/plain'];
// drawn by a script in the reader's browser: never here
export const SCRIPTED = /^application\/(javascript|vnd\.jupyter\.widget-view\+json|vnd\.plotly\.v1\+json|vnd\.bokehjs_exec\.v0\+json|vnd\.bokehjs_load\.v0\+json|vnd\.vega(lite)?\.v\d+(\.\d+)*\+json|vnd\.holoviews_exec\.v0\+json)$/;

/** Does this HTML show anything with scripts off? (a Plotly or Bokeh output is a script and an empty <div>) */
export function htmlShowsSomething(html) {
  const h = String(html).replace(/<(script|style)\b[\s\S]*?(<\/\1\s*>|$)/gi, '').replace(/<!--[\s\S]*?(-->|$)/g, '');
  return /<(img|svg|table|video|audio|picture|math|input|hr)\b/i.test(h) || /[\p{L}\p{N}]/u.test(h.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' '));
}

/** The mime type an output is drawn as, or null when only a script could draw it. */
export function pickMime(data) {
  for (const m of SHOWN) {
    const d = data.get(m);
    if (!d) continue;
    if (m === 'text/html' && !htmlShowsSomething(d.text)) continue;
    return m;
  }
  return null;
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (s) => esc(s).replace(/"/g, '&quot;');

// ---------- terminal colours (stream output, tracebacks) ----------
const ANSI_NAMES = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'];
// a 256-colour or RGB colour: the nearest of the 16 (Rico's sanitizer keeps classes, not style="")
function nearest(r, g, b) {
  const hi = Math.max(r, g, b);
  const lo = Math.min(r, g, b);
  if (hi - lo < 40) return hi < 64 ? 0 : hi < 160 ? 8 : hi < 224 ? 7 : 15;
  const bit = (x) => (x > (hi + lo) / 2 ? 1 : 0);
  return (bit(r) | (bit(g) << 1) | (bit(b) << 2)) + (hi > 200 ? 8 : 0);
}
function cube(n) {
  if (n < 16) return n;
  if (n >= 232) { const v = 8 + (n - 232) * 10; return nearest(v, v, v); }
  const k = n - 16;
  const c = (x) => (x ? 55 + x * 40 : 0);
  return nearest(c(Math.floor(k / 36)), c(Math.floor(k / 6) % 6), c(k % 6));
}
const colourClass = (n, bg) => `ansi-${n >= 8 ? 'bright-' : ''}${ANSI_NAMES[n % 8]}-${bg ? 'bg' : 'fg'}`;

/**
 * Terminal text -> HTML: colours and bold as classes (ansi-red-fg, ansi-bold…), every other escape dropped, and a line a
 * progress bar redrew with \r shown as it was left. The text keeps its line breaks, one for one.
 */
export function ansiHtml(text) {
  const lines = String(text).split('\n').map((l) => {
    const t = l.replace(/\r+$/, '');
    if (!t.includes('\r')) return t;
    const parts = t.split('\r');
    for (let k = parts.length - 1; k >= 0; k--) if (parts[k]) return parts[k];
    return '';
  });
  let fg = null;
  let bg = null;
  let bold = false;
  let italic = false;
  let under = false;
  const out = [];
  const open = () => [fg != null ? colourClass(fg, false) : '', bg != null ? colourClass(bg, true) : '', bold ? 'ansi-bold' : '', italic ? 'ansi-italic' : '', under ? 'ansi-underline' : ''].filter(Boolean).join(' ');
  const push = (t) => { if (!t) return; const c = open(); out.push(c ? `<span class="${c}">${esc(t)}</span>` : esc(t)); };
  const src = lines.join('\n').replace(/\x08/g, '');
  // eslint-disable-next-line no-control-regex
  const re = /\x1b\[([\d;]*)([A-Za-z])|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[@-Z\\-_]/g;
  let at = 0;
  for (const m of src.matchAll(re)) {
    push(src.slice(at, m.index));
    at = m.index + m[0].length;
    if (m[2] !== 'm') continue; // only colours and weights are kept
    const codes = (m[1] || '0').split(';').map((x) => (x === '' ? 0 : Number(x)));
    for (let k = 0; k < codes.length; k++) {
      const c = codes[k];
      if (c === 0) { fg = bg = null; bold = italic = under = false; }
      else if (c === 1) bold = true;
      else if (c === 3) italic = true;
      else if (c === 4) under = true;
      else if (c === 22) bold = false;
      else if (c === 23) italic = false;
      else if (c === 24) under = false;
      else if (c >= 30 && c <= 37) fg = c - 30;
      else if (c === 39) fg = null;
      else if (c >= 40 && c <= 47) bg = c - 40;
      else if (c === 49) bg = null;
      else if (c >= 90 && c <= 97) fg = c - 90 + 8;
      else if (c >= 100 && c <= 107) bg = c - 100 + 8;
      else if ((c === 38 || c === 48) && codes[k + 1] === 5) { const n = cube(codes[k + 2] ?? 0); if (c === 38) fg = n; else bg = n; k += 2; }
      else if ((c === 38 || c === 48) && codes[k + 1] === 2) { const n = nearest(codes[k + 2] ?? 0, codes[k + 3] ?? 0, codes[k + 4] ?? 0); if (c === 38) fg = n; else bg = n; k += 4; }
    }
  }
  push(src.slice(at));
  return out.join('');
}
// eslint-disable-next-line no-control-regex
export const stripAnsi = (s) => String(s).replace(/\x1b\[[\d;]*[A-Za-z]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[@-Z\\-_]/g, '');

// ---------- the page ----------

/** A text drawn as code, its lines one for one with the JSON's when it can be (data-k="fence": a line diff when edited). */
function codeBlock(m, inner, cls = '', lang = '') {
  const oneForOne = m.starts.length === m.e - m.s + 1 && m.starts.every((l, k) => l === m.s + k && m.ends[k] === l);
  const k = oneForOne ? ' data-k="fence"' : ' data-k="output"';
  const lc = lang ? ` class="language-${escAttr(lang)}"` : '';
  return `<pre${cls ? ` class="${cls}"` : ''}><code data-l="${range(m.s, m.e)}"${k}${lc}>${inner}</code></pre>`;
}

const prompt = (kind, n) => `<div class="nb-prompt" aria-hidden="true">${kind}[${n == null || n === '' ? ' ' : esc(n)}]:</div>`;

/**
 * Render a notebook: HTML whose blocks carry data-l (the JSON lines they came from) and data-k (fence: code drawn line for line;
 * output: anything else a cell printed or drew).
 * opts: {markdown(text) -> html with data-l in the text's own lines, highlight(code, lang) -> html | '', html(html) -> the same
 * HTML, its tags balanced and with no data-l or data-k of its own}
 */
export function renderNotebook(text, opts = {}) {
  const nb = readNotebook(text);
  const parts = [];
  for (const cell of nb.cells) {
    if (cell.type === 'markdown') { parts.push(markdownCell(cell, opts)); continue; }
    if (cell.type === 'raw') {
      if (!cell.src.text.trim()) continue;
      parts.push(`<div class="nb-cell nb-raw">${codeBlock(cell.src, esc(cell.src.text.replace(/\n$/, '')))}</div>`);
      continue;
    }
    if (cell.type !== 'code') continue;
    const code = cell.src.text.replace(/\n$/, '');
    const hl = (opts.highlight && code && cell.lang && opts.highlight(code, cell.lang)) || esc(code);
    const input = `<div class="nb-in">${prompt('In ', cell.count)}${codeBlock(cell.src, hl, 'nb-input', cell.lang)}</div>`;
    const outs = cell.outputs.map((o) => output(o, opts)).filter(Boolean).join('');
    parts.push(`<div class="nb-cell nb-code">${input}${outs ? `<div class="nb-outs">${outs}</div>` : ''}</div>`);
  }
  if (!parts.length) return '<p class="nb-empty">This notebook has no cells.</p>';
  return parts.join('\n') + '\n';
}

// A markdown cell: rendered on its own, then its blocks' line numbers moved from the cell's text to the JSON's.
function markdownCell(cell, opts) {
  const { text, starts, ends } = cell.src;
  if (!text.trim() || !opts.markdown) return text.trim() ? `<p data-l="${range(cell.src.s, cell.src.e)}">${esc(text)}</p>` : '';
  let html = opts.markdown(text);
  const n = starts.length;
  html = html.replace(/ data-l="(\d+)-(\d+)"/g, (_m, a, b) => {
    const s = starts[Math.min(n - 1, Number(a))];
    const e = ends[Math.min(n - 1, Math.max(Number(a), Number(b) - 1))];
    return s == null ? '' : ` data-l="${range(s, e)}"`;
  });
  html = html.replace(/ data-nba(?:tt)?="[^"]*"/g, ''); // (only Rico says where a picture's bytes are: not HTML written in the cell)
  // pictures pasted into the cell (![x](attachment:plot.png)) are in the cell itself
  if (cell.attachments) {
    html = html.replace(/(<img\b[^>]*?\bsrc=")attachment:([^"]+)"/g, (m, pre, name) => {
      let key = name;
      try { key = decodeURIComponent(name); } catch { /* as written */ }
      const url = attachmentUrl(cell, key);
      if (!url) return m;
      // the picture's bytes are on other lines of the cell than the text that shows it: they are named, so the diff can see
      // a new picture behind the same text
      const [l, le] = cell.attLines.get(key);
      return `${pre}${escAttr(url)}" data-nba="${l}-${le}" data-nbatt="${escAttr(key)}"`;
    });
  }
  return html;
}

function attachmentUrl(cell, name) {
  const a = cell.attachments?.[name];
  const mime = a && Object.keys(a).find((k) => IMAGE.includes(k) || k === 'image/svg+xml');
  return mime ? dataUrl(mime, a[mime]) : null;
}

/** The picture pasted into the cell that holds line `line` of the notebook under `name`, as a data: URL; null if none. */
export function nbAttachment(nb, line, name) {
  const cell = nb?.cells.find((c) => c.l <= line && line <= c.le);
  return cell ? attachmentUrl(cell, name) : null;
}

function dataUrl(mime, v) {
  const t = Array.isArray(v) ? v.join('') : String(v ?? '');
  if (mime === 'image/svg+xml') return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(t)}`;
  return `data:${mime};base64,${t.replace(/\s+/g, '')}`;
}

function output(o, opts) {
  if (o.type === 'stream') {
    if (!o.text.text) return '';
    return codeBlock(o.text, ansiHtml(o.text.text.replace(/\n$/, '')), `nb-out nb-stream${o.name === 'stderr' ? ' nb-stderr' : ''}`);
  }
  if (o.type === 'error') {
    const tb = o.traceback;
    if (tb.text) return codeBlock(tb, ansiHtml(tb.text.replace(/\n$/, '')), 'nb-out nb-error');
    return `<pre class="nb-out nb-error"><code data-l="${range(o.l, o.le)}" data-k="output">${esc(`${o.ename || 'Error'}: ${o.evalue || ''}`)}</code></pre>`;
  }
  if (o.type !== 'execute_result' && o.type !== 'display_data') return '';
  const out = o.type === 'execute_result' ? prompt('Out', o.count) : '';
  const mime = pickMime(o.data);
  if (!mime) {
    const what = [...o.data.keys()].find((k) => SCRIPTED.test(k)) ? 'Drawn by a script: not shown' : 'An output Rico does not draw';
    const ph = `<div class="nb-out nb-placeholder" data-l="${range(o.l, o.le)}" data-k="output">${esc(what)}</div>`;
    return out ? `<div class="nb-out-row">${out}${ph}</div>` : ph;
  }
  const d = o.data.get(mime);
  const lines = range(d.m.s, d.m.e);
  let body;
  if (mime === 'text/plain' || mime === 'application/json') body = codeBlock(d.m, ansiHtml(d.text.replace(/\n$/, '')), 'nb-out nb-text');
  else if (mime === 'text/html') body = `<div class="nb-out nb-html" data-l="${lines}" data-k="output">${(opts.html || unstamped)(stampParts(d.m)).replace(/ data-nbl="/g, ' data-l="')}</div>`;
  else if (mime === 'text/markdown' && opts.markdown) body = `<div class="nb-out nb-md" data-l="${lines}" data-k="output">${opts.markdown(d.text).replace(/ data-l="[^"]*"| data-k="[^"]*"/g, '')}</div>`;
  else if (mime === 'text/latex' && opts.markdown) body = `<div class="nb-out nb-md" data-l="${lines}" data-k="output">${opts.markdown(latexBlock(d.text)).replace(/ data-l="[^"]*"| data-k="[^"]*"/g, '')}</div>`;
  else if (mime === 'image/svg+xml' || IMAGE.includes(mime)) {
    const w = o.meta?.[mime]?.width;
    const h = o.meta?.[mime]?.height;
    const size = `${Number.isFinite(w) ? ` width="${w}"` : ''}${Number.isFinite(h) ? ` height="${h}"` : ''}`;
    // (a paragraph holding a picture, as in markdown: a picture that changed is marked and can be compared as it was and is)
    body = `<p class="nb-out nb-img" data-l="${lines}"><img src="${escAttr(dataUrl(mime, plain(d.node)))}" alt="Output image"${size}></p>`;
  } else body = codeBlock(d.m, esc(d.text.replace(/\n$/, '')), 'nb-out nb-text');
  return out ? `<div class="nb-out-row">${out}${body}</div>` : body;
}
// An output's HTML must not carry block stamps of its own (it is one block). opts.html also closes what it leaves open, so a
// stray </div> cannot end the cell around it; without a DOM (the tests) the stamps are only removed.
const unstamped = (h) => String(h).replace(/\sdata-(?:l|k|lo|mv)\s*=\s*("[^"]*"|'[^']*'|[^\s>]*)/gi, '');

// The rows of a table in an HTML output (a pandas DataFrame writes one cell to a line), and its paragraphs, headings and items, get
// the JSON lines they are written on, as a markdown table's rows do: a changed DataFrame is its changed rows. Marked with a name of
// our own before the HTML is parsed (where offsets still say which line a tag is on), and turned into data-l after.
const PART = /<(tr|p|h[1-6]|li|caption|pre)\b/gi;
function stampParts(m) {
  const src = m.text.replace(/\sdata-nbl\s*=\s*("[^"]*"|'[^']*'|[^\s>]*)/gi, ''); // (the output's own, if any: ours only)
  const nl = [0];
  for (let i = 0; i < src.length; i++) if (src.charCodeAt(i) === 10) nl.push(i + 1);
  const lineOf = (off) => { let lo = 0; let hi = nl.length - 1; while (lo < hi) { const k = (lo + hi + 1) >> 1; if (nl[k] <= off) lo = k; else hi = k - 1; } return lo; };
  const at = (k, ends) => (ends ? m.ends : m.starts)[Math.min(k, m.starts.length - 1)];
  return src.replace(PART, (tag, name, off) => {
    const re = new RegExp(`</?${name}\\b`, 'gi');
    re.lastIndex = off + tag.length;
    const next = re.exec(src); // where it ends: its end tag, or the next one of its kind
    const last = next ? (next[0][1] === '/' ? next.index : Math.max(off, next.index - 1)) : src.length - 1;
    const s = at(lineOf(off), false);
    const e = at(lineOf(last), true);
    return s == null || e == null ? tag : `${tag} data-nbl="${range(s, e)}"`;
  });
}

// text/latex: a formula alone ($$…$$, \[…\], \begin{…}) is display math, as Jupyter shows it
const latexBlock = (t) => {
  const s = String(t).trim();
  if (/^\$\$[\s\S]*\$\$$/.test(s)) return `$$\n${s.slice(2, -2).trim()}\n$$`;
  if (/^\\\[[\s\S]*\\\]$/.test(s)) return `$$\n${s.slice(2, -2).trim()}\n$$`;
  if (/^\$[^$][\s\S]*\$$/.test(s)) return `$$\n${s.slice(1, -1).trim()}\n$$`;
  if (/^\\begin\{/.test(s)) return `$$\n${s}\n$$`;
  return s;
};

// ---------- the source, line by line ----------

// a line that is one string of a list ("text\n",), or a text written as one string ("source": "text", "text/plain": "4")
const STRING_LINE = /^\s*(?:"(?:source|text|[\w.+-]+\/[\w.+-]+)"\s*:\s*)?("(?:[^"\\]|\\.)*")\s*,?\s*$/;

/** The text one JSON line holds when it is a string (one line of a cell or an output), without its line break; else null. */
export function nbLineText(line) {
  const m = STRING_LINE.exec(String(line));
  if (!m) return null;
  try { return JSON.parse(m[1]).replace(/\r?\n$/, ''); } catch { return null; }
}
/** The line as a reader sees it in a quote: the text of a string line, else the line itself. */
export const nbShown = (line) => nbLineText(line) ?? String(line);

/** Words one JSON line shows on the page: those of the markdown or code it holds; none for the notebook's structure. */
export function nbWords(line) {
  const t = nbLineText(line);
  return t == null ? 0 : srcWords(stripAnsi(t));
}

/**
 * A code block's language and the JSON lines of its code: {lang, a, b}. A code cell, a stream or a plain-text output is stamped
 * with exactly its text's lines; a ``` fence in a markdown cell has its fence lines around the code, as in a markdown file.
 */
export function nbCode(b, lines) {
  const nb = notebookOf(lines);
  const cell = nb?.cells.find((c) => c.src.s <= b.s && c.src.e >= b.s);
  if (cell && cell.type === 'markdown') {
    const open = nbLineText(lines[b.s - 1]) ?? '';
    const m = /^\s*(`{3,}|~{3,})\s*([^\s`]*)/.exec(open);
    const closed = b.e > b.s && /^\s*(`{3,}|~{3,})\s*$/.test(nbLineText(lines[b.e - 1]) ?? '');
    return m ? { lang: m[2], a: b.s + 1, b: closed ? b.e - 1 : b.e } : { lang: '', a: b.s, b: b.e };
  }
  return { lang: cell && cell.type === 'code' ? cell.lang : '', a: b.s, b: b.e };
}

// ---------- not shown on the page ----------

/**
 * What a notebook's outputs hold that the page does not draw: [{kind, line, end, what}] (kind: 'nb-script' for an output only a
 * script draws, 'script' for a <script> in an HTML output, 'nb-output' for a kind of output Rico does not draw).
 */
export function notebookHidden(nb) {
  const out = [];
  for (const c of nb.cells) {
    for (const o of c.outputs) {
      if (!o.data) continue;
      const mime = pickMime(o.data);
      for (const [k, d] of o.data) {
        if (SCRIPTED.test(k)) { if (!mime) out.push({ kind: 'nb-script', line: d.node.l, end: d.node.le, what: k }); continue; }
        if (k === 'text/html' && /<script\b/i.test(d.text)) out.push({ kind: 'script', line: d.m.s, end: d.m.e, what: k });
      }
      if (!mime && ![...o.data.keys()].some((k) => SCRIPTED.test(k)) && o.data.size) out.push({ kind: 'nb-output', line: o.l, end: o.le, what: [...o.data.keys()].join(', ') });
    }
  }
  return out;
}

