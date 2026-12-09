// Math, as GitHub renders it: $inline$, $`inline`$, $$display$$ (in a paragraph or on lines of its own) and ```math fences.
//
// markdown-it gets the syntax (mathPlugin, plain JS, no dependency); the browser draws it with MathJax 3, what GitHub uses, so a
// formula that GitHub cannot draw is not drawn here either (KaTeX has its own set of commands: `\bm` and `\argmax` work there and
// fail on GitHub, `\ce` and `\eqref` the other way round). MathJax is loaded the first time a page has a formula (renderMath);
// until then, or if it cannot load, the source is what shows.
//
// A formula is an element (.math) whose own text is its source, delimiters and all: `$\alpha + \beta$`. MathJax draws into a shadow
// root on it, so the page shows the formula while everything that reads the document's text (word diffs, selections, quotes,
// mapping words back to source lines) reads the source, exactly as the file has it. A quote of a selection that crosses a formula
// is then `$\alpha + \beta$`, which GitHub renders as math again.

/** A `$` at src[pos] that is escaped (an odd number of backslashes before it). */
const escaped = (src, pos) => { let n = 0; while (pos - 1 - n >= 0 && src[pos - 1 - n] === '\\') n++; return n % 2 === 1; };

/**
 * The inline formula that starts at src[pos], if any: {open, close, tex, end, display} | null.
 *   $`...`$  always a formula (GitHub's form for TeX that markdown would otherwise read);
 *   $$...$$  display math inside a paragraph;
 *   $...$    the opening $ not followed by a space, the closing $ not preceded by one nor followed by a digit, so "$5 and $10"
 *            stays text (the rule GitHub and pandoc use).
 */
export function scanInlineMath(src, pos, max = src.length) {
  if (src[pos] !== '$' || escaped(src, pos)) return null;
  if (src[pos + 1] === '`') {
    const close = src.indexOf('`$', pos + 2);
    if (close < 0 || close + 2 > max) return null;
    const tex = src.slice(pos + 2, close);
    return tex.trim() ? { open: '$`', close: '`$', tex, end: close + 2, display: false } : null;
  }
  if (src[pos + 1] === '$') {
    for (let i = pos + 2; i < max - 1; i++) {
      if (src[i] === '$' && src[i + 1] === '$' && !escaped(src, i)) {
        const tex = src.slice(pos + 2, i);
        return tex.trim() ? { open: '$$', close: '$$', tex, end: i + 2, display: true } : null;
      }
    }
    return null;
  }
  if (pos + 1 >= max || /\s/.test(src[pos + 1])) return null;
  for (let i = pos + 1; i < max; i++) {
    if (src[i] !== '$' || escaped(src, i)) continue;
    if (/\s/.test(src[i - 1]) || /\d/.test(src[i + 1] || '')) continue; // "$5 and $10": not a closing $
    if (i === pos + 1) return null; // "$$" is the display form, handled above
    return { open: '$', close: '$', tex: src.slice(pos + 1, i), end: i + 1, display: false };
  }
  return null;
}

/**
 * A display block on lines of its own, starting at line `start` of `lines`: {end (exclusive line index), tex} | null.
 * `$$` opens it at the start of a line; the line that ends with `$$` closes it (the same line, for `$$ x $$`).
 */
export function scanMathBlock(lines, start) {
  const first = lines[start];
  const m = /^(\s{0,3})\$\$/.exec(first);
  if (!m) return null;
  const rest = first.slice(m[0].length);
  const one = /^(.*?)\$\$\s*$/.exec(rest);
  if (one) return one[1].trim() ? { end: start + 1, tex: one[1] } : null;
  const body = [rest];
  for (let i = start + 1; i < lines.length; i++) {
    const c = /^(.*?)\$\$\s*$/.exec(lines[i]);
    if (c) { body.push(c[1]); return { end: i + 1, tex: body.join('\n') }; }
    body.push(lines[i]);
  }
  return null; // never closed: GitHub leaves it as text
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** The element for one formula: its text is the source, `tex` what MathJax draws. */
export const mathHtml = (source, tex, display) => `<span class="math${display ? ' math-display' : ''}" data-tex="${esc(tex)}"${display ? ' data-display="1"' : ''}>${esc(source)}</span>`;

/** Teach a markdown-it instance GitHub's math syntax. A block's line attributes (data-l…) are set on its token like any other's. */
export function mathPlugin(md) {
  md.inline.ruler.before('escape', 'math_inline', (state, silent) => {
    const f = scanInlineMath(state.src, state.pos, state.posMax);
    if (!f) return false;
    if (!silent) {
      const t = state.push('math_inline', 'span', 0);
      t.content = f.tex;
      t.markup = f.open;
      t.info = f.close;
      t.meta = { display: f.display };
    }
    state.pos = f.end;
    return true;
  });
  md.block.ruler.before('fence', 'math_block', (state, startLine, endLine, silent) => {
    if (state.sCount[startLine] - state.blkIndent >= 4) return false;
    if (!state.src.startsWith('$$', state.bMarks[startLine] + state.tShift[startLine])) return false; // (before copying the lines: this runs on every line)
    const lines = [];
    for (let i = startLine; i < endLine; i++) lines.push(state.src.slice(state.bMarks[i] + state.tShift[i], state.eMarks[i]));
    const f = scanMathBlock(lines, 0);
    if (!f) return false;
    if (silent) return true;
    const t = state.push('math_block', 'div', 0);
    t.block = true;
    t.content = f.tex;
    t.map = [startLine, startLine + f.end];
    t.markup = '$$';
    state.line = startLine + f.end;
    return true;
  }, { alt: ['paragraph', 'reference', 'blockquote', 'list'] });
  // a block's text is its source lines as the file has them, so its words count as the file's do
  md.core.ruler.push('math_source', (state) => {
    let lines = null;
    for (const t of state.tokens) {
      if (!t.map || !(t.type === 'math_block' || (t.type === 'fence' && isMathFence(t.info)))) continue;
      lines ||= state.src.split('\n');
      t.meta = { ...t.meta, source: lines.slice(t.map[0], t.map[1]).join('\n').replace(/\s+$/, '') };
    }
  });
  md.renderer.rules.math_inline = (tokens, i) => {
    const t = tokens[i];
    return mathHtml(t.markup + t.content + t.info, t.content, t.meta?.display);
  };
  md.renderer.rules.math_block = (tokens, i, _o, _e, self) => mathBlockHtml(tokens[i], self);
  return md;
}

/** A ```math fence is a display formula, as on GitHub. */
export const isMathFence = (info) => /^math$/i.test(String(info || '').trim());
/** A display block (`$$` lines or a ```math fence): a block of the page whose one formula is its source. */
export function mathBlockHtml(t, self) {
  const tex = t.type === 'fence' ? t.content.replace(/\n$/, '') : t.content;
  const source = t.meta?.source ?? (t.type === 'fence' ? '```math\n' + t.content + '```' : `$$\n${t.content}\n$$`);
  return `<div class="math-block"${self.renderAttrs(t)}>${mathHtml(source, tex, true)}</div>\n`;
}

/**
 * The text of an element as a diff should compare it: the same length as its textContent, with each formula's source replaced by
 * one word that is the same exactly when the formula is the same. A formula is then a unit, inserted or removed whole, and never
 * cut in two by a change to part of its TeX.
 */
export function diffText(root) {
  const text = root.textContent;
  const hosts = root.querySelectorAll ? root.querySelectorAll('.math') : [];
  if (!hosts.length) return text;
  let out = '';
  const w = root.ownerDocument.createTreeWalker(root, 4 /* NodeFilter.SHOW_TEXT */);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const host = n.parentElement && n.parentElement.closest('.math');
    out += host && root.contains(host) ? maskWord(n.data) : n.data;
  }
  return out;
}
/** A word of letters as long as `s`, the same for the same `s`. */
export function maskWord(s) {
  if (!s.length) return s;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  let out = '';
  for (let i = 0; i < s.length; i++) { out += String.fromCharCode(97 + (h % 26)); h = Math.imul(h ^ (i + 1), 2654435761) >>> 0; }
  return out;
}

// ---------- drawing (browser) ----------
// MathJax 3's TeX-to-SVG component, from Rico's own server (the CSP allows no other): TeX as GitHub configures it (the default
// packages, an extension loaded when a formula uses it), plus ui/safe, which keeps \href to http(s) and drops \style and \class
// values that could reach outside the formula. SVG, each formula with its own glyphs (fontCache: local), because it is drawn in a
// shadow root: a glyph cache or a stylesheet in the document would not reach it.
let ready = null;
let sheet = null;
function loadMathJax() {
  ready ||= new Promise((ok, fail) => {
    if (window.MathJax?.tex2svgPromise) { ok(window.MathJax); return; }
    window.MathJax = {
      loader: { paths: { mathjax: '/vendor/mathjax' }, load: ['ui/safe'] },
      svg: { fontCache: 'local' },
      options: { enableMenu: false },
      startup: {
        typeset: false,
        ready() { window.MathJax.startup.defaultReady(); window.MathJax.startup.promise.then(() => ok(window.MathJax), fail); },
      },
    };
    const s = document.createElement('script');
    s.src = '/vendor/mathjax/tex-svg.js';
    s.async = true;
    s.onerror = () => fail(new Error('MathJax did not load'));
    document.head.append(s);
  }).then((MJ) => {
    sheet = new CSSStyleSheet();
    sheet.replaceSync(MJ.svgStylesheet().textContent + LOCAL_CSS);
    return MJ;
  });
  return ready; // (once: if it failed, the page keeps the source rather than asking again on every redraw)
}
// (inside the shadow root: a display formula is its own block, and scrolls when it is too wide for the column)
const LOCAL_CSS = `
:host { display: inline; }
:host([data-display]) { display: block; overflow-x: auto; overflow-y: hidden; }
mjx-container[display="true"] { margin: 0.5em 0 !important; }
`;

// MathJax converts one formula at a time: a conversion that loads an extension (\ce) must finish before the next starts.
let queue = Promise.resolve();
const drawn = new WeakSet();
function draw(host, MJ) {
  if (drawn.has(host) || host.shadowRoot) return;
  drawn.add(host);
  queue = queue.then(async () => {
    if (!host.isConnected || host.shadowRoot) return;
    let node;
    try { node = await MJ.tex2svgPromise(host.dataset.tex || '', { display: host.hasAttribute('data-display') }); } catch { drawn.delete(host); return; }
    const root = host.attachShadow({ mode: 'open' });
    root.adoptedStyleSheets = [sheet];
    root.append(node);
    if (!host.title && host.textContent.length <= 200) host.title = host.textContent; // the source, on hover
  });
}

/** Draw every formula in `root` that is not drawn yet. Safe to call often. */
export async function renderMath(root = document) {
  const hosts = [...root.querySelectorAll('.math')].filter((h) => !h.shadowRoot);
  if (root.matches?.('.math') && !root.shadowRoot) hosts.push(root);
  if (!hosts.length) return;
  let MJ;
  try { MJ = await loadMathJax(); } catch { return; } // the source stays: it is what GitHub shows when it cannot render either
  for (const h of hosts) if (h.isConnected) draw(h, MJ);
  await queue;
}

/** Draw formulas wherever they appear, now and later: the page redraws, clones removed blocks, opens threads and sheets. */
export function watchMath(root = document.body) {
  let pending = false;
  const run = () => { pending = false; renderMath(root); };
  new MutationObserver((list) => {
    if (pending) return;
    for (const m of list) for (const n of m.addedNodes) {
      if (n.nodeType === 1 && (n.matches('.math') || n.querySelector('.math'))) { pending = true; queueMicrotask(run); return; }
    }
  }).observe(root, { childList: true, subtree: true });
  renderMath(root);
}
