// HTML documents (.html, .htm): a page such as an AI-written report, drawn as a browser would draw it with scripts off, every
// block stamped with its source lines (data-l) so it is selected, commented on and diffed like markdown.
//
// Nothing in the file runs, and nothing loads from another site except images (as in markdown):
//   - the page is rebuilt from parse5's tree through an allowlist: scripts, frames, objects, <base>, <meta>, event handlers,
//     `javascript:` and other active attributes never reach the output (DOMPurify then runs over it, as over markdown; and
//     Rico's CSP refuses inline scripts whatever happens);
//   - its CSS (<style> and style="") is cleaned with css-tree: @import, web fonts, remote url(), and the rules that act on the
//     whole page (@property, @counter-style, @font-face…) are dropped; every selector is rewritten to start at the document's
//     wrapper, and one that could reach outside it (a sibling of <body>) is dropped; keyframes are renamed;
//   - the author's classes and ids are renamed (u-x, data-slug), in the page and in its CSS: Rico finds its own parts by class and
//     id (#doc, .rm, .wdel…), and a document must not be able to pose as them;
//   - the wrapper isolates and clips what is in it (style.css: .hdoc): a fixed banner or a fake button cannot cover Rico's own.
// What was dropped is listed (htmlHidden, for "Not shown on the page").
//
// The libraries are loaded on the first HTML file: parse5 (the parser browsers follow, with source positions) and css-tree.

let libs = null;
/** For tests: the libraries as Node imports them. */
export function useHtmlLibs(l) { libs = l; }
async function library() {
  if (!libs) {
    const [parse5, csstree] = await Promise.all([import('/vendor/parse5/index.js'), import('/vendor/csstree.js')]);
    libs = { parse5, csstree };
  }
  return libs;
}

// ---------- what is kept ----------

// dropped with everything in them (not shown by a browser with scripts off either, or active content)
const DROP = new Set(['script', 'noembed', 'template', 'iframe', 'frame', 'frameset', 'object', 'embed', 'applet', 'portal', 'param', 'base', 'meta', 'link', 'title', 'head', 'style', 'fencedframe', 'dialog']);
// media drawn by a script or played: a sized placeholder that says what it is
const PLACEHOLDER = { canvas: 'Drawn by a script: not shown', video: 'Video: not shown', audio: 'Audio: not shown' };
const VOID = new Set(['area', 'br', 'col', 'hr', 'img', 'input', 'source', 'track', 'wbr']);
// blocks stamped with their lines (the innermost stamped element is what a selection or a diff works on)
const BLOCK = new Set(['address', 'article', 'aside', 'blockquote', 'details', 'dd', 'div', 'dl', 'dt', 'fieldset', 'figcaption', 'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hgroup', 'hr', 'li', 'main', 'nav', 'ol', 'p', 'section', 'table', 'caption', 'tr', 'ul', 'summary', 'search', 'menu']);
// pictures stamped when they stand on their own (not inside a paragraph, which is the block)
const MEDIA = new Set(['img', 'svg', 'canvas', 'video', 'audio', 'picture', 'math']);
const TEXTY = new Set(['p', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'dt', 'dd', 'td', 'th', 'caption', 'figcaption', 'summary', 'a', 'span', 'label', 'blockquote', 'button']);
// attributes that do something rather than describe something
const ACTIVE_ATTR = /^(on|formaction$|action$|srcdoc$|ping$|autofocus$|popover|anchor$|http-equiv$|srcset$|integrity$|nonce$|background$|dynsrc$|lowsrc$)/i;
// the data- attributes Rico itself reads or writes on the page (grep dataset. / data- in public/*.js): an author's are dropped
const RESERVED_DATA = new Set(['armed', 'auth', 'display', 'grow', 'hs', 'id', 'ikind', 'iold', 'ipath', 'iraw', 'k', 'l', 'lang', 'line', 'lo', 'lold', 'lsold', 'mode', 'model', 'mv', 'new', 'note', 'old', 'overlay', 'path', 'side', 'sig', 'slug', 'src', 't', 'tex', 'theme', 'tip', 'tree', 'verdict', 'was']);
const SVG_NS = 'http://www.w3.org/2000/svg';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (s) => esc(s).replace(/"/g, '&quot;');
const hostOf = (u) => { try { return new URL(u, 'https://x.invalid/').host.replace(/^x\.invalid$/, ''); } catch { return ''; } };
const isRemote = (u) => /^\s*(https?:)?\/\//i.test(u);

/** A short stable name for a text: the document's CSS scope (old and new each get their own). */
function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}

// ---------- line positions ----------

function lineIndex(text) {
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) starts.push(i + 1);
  return (off) => { let lo = 0; let hi = starts.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (starts[m] <= off) lo = m; else hi = m - 1; } return lo + 1; };
}

// ---------- is this file a document? ----------

/**
 * What kind of .html file this is, when it is not a document to read: 'big' (over 2 MB), 'template' (a site's template: its text is
 * placeholders), 'app' (an app's page, empty until its script runs) or 'empty' (almost no text); '' when it is a document. Checked on
 * its text: the source diff is the better view of a template, and an app's page is empty until its script runs.
 */
export function htmlKind(text) {
  const t = String(text);
  if (t.length > 2_000_000) return 'big';
  const body = t.replace(/<(pre|code|script|style)\b[\s\S]*?<\/\1\s*>/gi, '').replace(/<!--[\s\S]*?-->/g, '');
  const tpl = (body.match(/\{%[\s\S]*?%\}|<%[\s\S]*?%>|<\?php|\{\{[\s\S]*?\}\}|\s(?:v-[\w:-]+|\*ng\w+|\[\(?\w+\)?\]|hx-[\w-]+|th:[\w-]+|x-data|:[\w-]+)=/g) || []).length;
  if (tpl >= 2) return 'template';
  const text2 = body.replace(/<[^>]*>/g, ' ').replace(/&[#\w]+;/g, ' ').replace(/\s+/g, ' ').trim();
  if (/<(div|main)\b[^>]*\bid=["']?(root|app|__next|__nuxt|svelte)["']?[^>]*>\s*<\/\1>/i.test(t) && text2.length < 200) return 'app';
  if (text2.length < 80) return 'empty';
  return '';
}
/** Why an .html file is not a document to read (htmlKind), in words, or '' when it is one. */
export function notADocument(text) {
  return { big: 'it is over 2 MB', template: 'it looks like a template', app: 'it is the page of an app, drawn by its script', empty: 'it has almost no text' }[htmlKind(text)] || '';
}

// ---------- the page ----------

/**
 * Render an HTML document: {html, css, scope, dropped}. html is the body's content inside the wrapper
 * (<div class="hdoc hd-SCOPE">), blocks stamped with data-l and code with data-k="fence"; css is the document's cleaned CSS,
 * already scoped; dropped lists what was not drawn ({kind, line, host}).
 * opts: {highlight(code, lang) -> html | '', diagram(lang, lines, source) -> html | '', url(path) -> url | null, key, scheme}
 */
export async function renderHtml(text, opts = {}) {
  const { parse5, csstree } = await library();
  const src = String(text);
  const lineOf = lineIndex(src);
  const doc = parse5.parse(src, { sourceCodeLocationInfo: true, scriptingEnabled: false });
  const scope = 'hd-' + hash((opts.key || '') + src); // (key: where the text is from, when the same text elsewhere styles differently)
  const dropped = [];
  const styles = []; // [css text, line]
  const inline = []; // [n, declarations, line]
  const keyframes = new Set();
  const drop = (kind, node, host = '') => dropped.push({ kind, line: node.sourceCodeLocation ? node.sourceCodeLocation.startLine : 0, host });

  const html = doc.childNodes.find((n) => n.tagName === 'html');
  const head = html && html.childNodes.find((n) => n.tagName === 'head');
  const body = html && html.childNodes.find((n) => n.tagName === 'body');

  // the content's last line: an element closed by the next tag ends where its own content does, not where that tag starts
  const ends = new Map();
  const contentEnd = (n) => {
    if (ends.has(n)) return ends.get(n);
    let e = 0;
    const loc = n.sourceCodeLocation;
    if (n.nodeName === '#text') { const m = /\S\s*$/.exec(n.value); if (loc && m) e = lineOf(loc.startOffset + m.index); }
    else if (loc && loc.endTag) e = loc.endTag.endLine;
    else {
      if (loc && loc.startTag) e = loc.startTag.endLine;
      else if (loc && !n.childNodes?.length) e = loc.endLine;
      for (const c of n.childNodes || []) e = Math.max(e, contentEnd(c));
      if (n.content) e = Math.max(e, contentEnd(n.content));
    }
    ends.set(n, e);
    return e;
  };
  const own = (st, outer) => (st && st !== outer ? st : '');
  const stamp = (n) => { const s = n.sourceCodeLocation?.startLine; const e = contentEnd(n); return s && e >= s ? ` data-l="${s - 1}-${e}"` : ''; };

  // the styles of the head, and of <style> anywhere (also inside an <svg>)
  const collect = (n) => {
    if (n.tagName === 'style') { styles.push([(n.childNodes || []).map((c) => c.value || '').join(''), n.sourceCodeLocation?.startLine || 0]); return; }
    if (n.tagName === 'link' && /\bstylesheet\b/i.test(attr(n, 'rel'))) drop('stylesheet', n, hostOf(attr(n, 'href')));
    if (n.tagName === 'script') drop('script', n, hostOf(attr(n, 'src')));
    if (n.tagName === 'meta' && /refresh/i.test(attr(n, 'http-equiv'))) drop('refresh', n, hostOf(String(attr(n, 'content')).replace(/^[^;]*;\s*url=/i, '')));
    for (const c of n.childNodes || []) collect(c);
  };
  const attr = (n, name) => (n.attrs || []).find((a) => a.name === name)?.value ?? '';
  if (head) collect(head);

  const attrs = (n, extra = '') => {
    let out = '';
    for (const a of n.attrs || []) {
      const name = a.prefix ? `${a.prefix}:${a.name}` : a.name;
      const v = a.value;
      if (ACTIVE_ATTR.test(a.name)) continue;
      if (a.name === 'style') {
        if (!v.trim()) continue;
        const k = inline.length;
        inline.push([k, v, n.sourceCodeLocation?.startLine || 0]);
        out += ` data-hs="${k}"`;
        continue;
      }
      if (a.name === 'class') { const c = v.split(/\s+/).filter(Boolean).map((x) => 'u-' + x).join(' '); if (c) out += ` class="${escAttr(c)}"`; continue; }
      if (a.name === 'id') { if (v) out += ` data-slug="${escAttr(v)}"`; continue; }
      if (a.name.startsWith('data-') && RESERVED_DATA.has(a.name.slice(5))) continue;
      if ((a.name === 'href' || a.name === 'src') && n.namespaceURI === SVG_NS && !/^#|^data:image\//i.test(v.trim())) { if (isRemote(v)) drop('svg-resource', n, hostOf(v)); continue; }
      if (/^\s*(javascript|vbscript|data:text)/i.test(v)) continue;
      out += ` ${name}="${escAttr(v)}"`;
    }
    return out + extra;
  };

  // outer: the stamp of the nearest stamped ancestor. A block on exactly its lines is not stamped again: it is part of that
  // block (a card written on one line, <div class=tile><div>254</div><div>commits</div></div>), not a block of its own.
  const walk = (n, parent, outer = '') => {
    if (n.nodeName === '#text') return esc(n.value);
    if (n.nodeName === '#comment' || n.nodeName === '#documentType') return '';
    const tag = n.tagName;
    if (!tag) return (n.childNodes || []).map((c) => walk(c, parent, outer)).join('');
    if (tag === 'style') { collect(n); return ''; }
    if (DROP.has(tag)) {
      if (tag === 'script') drop('script', n, hostOf(attr(n, 'src')));
      else if (['iframe', 'frame', 'object', 'embed', 'applet', 'portal', 'fencedframe'].includes(tag)) drop('embed', n, hostOf(attr(n, 'src') || attr(n, 'data')));
      else if (tag === 'link' && /\bstylesheet\b/i.test(attr(n, 'rel'))) drop('stylesheet', n, hostOf(attr(n, 'href')));
      else if (tag === 'dialog' || tag === 'template') { const st = own(stamp(n), outer); return (n.childNodes || []).concat(n.content ? [n.content] : []).length ? `<div${attrs(n)}${st}>${(n.content ? n.content.childNodes : n.childNodes).map((c) => walk(c, n, st || outer)).join('')}</div>` : ''; }
      return '';
    }
    if (PLACEHOLDER[tag]) {
      drop(tag, n, hostOf(attr(n, 'src')));
      return `<div class="hdoc-ph"${stamp(n)} data-k="placeholder">${esc(PLACEHOLDER[tag])}</div>`;
    }
    if (tag === 'pre') return pre(n);
    if ((tag === 'div' || tag === 'pre') && /\bmermaid\b/.test(attr(n, 'class')) && opts.diagram && (n.childNodes || []).every((c) => c.nodeName === '#text')) {
      const code = n.childNodes.map((c) => c.value).join('');
      const fig = opts.diagram('mermaid', codeLines(n, code), code.replace(/^\n/, ''));
      if (fig) return fig;
    }
    if (tag === 'source' && parent?.tagName === 'picture') return ''; // the <img> inside is the picture
    const stamped = BLOCK.has(tag) || (MEDIA.has(tag) && !TEXTY.has(parent?.tagName) && !(parent && parent.tagName && parent.tagName !== 'body' && !BLOCK.has(parent.tagName)));
    const st = stamped ? own(stamp(n), outer) : '';
    const open = `<${tag}${attrs(n)}${st}>`;
    if (VOID.has(tag)) return open;
    // blocks that touch in the source (<div>254</div><div>commits</div>) are two words, not "254commits": a space between them,
    // which a page never draws between blocks, and which htmlWords counts the same way
    let prev = null;
    const kids = (tag === 'template' && n.content ? n.content.childNodes : n.childNodes || []).map((c) => {
      const gap = prev && BLOCK.has(prev.tagName) && BLOCK.has(c.tagName) ? ' ' : '';
      prev = c;
      return gap + walk(c, n, st || outer);
    }).join('');
    return `${open}${kids}</${tag}>`;
  };

  // the lines a code block's text is on: from its first character to its last one that is not blank
  const codeLines = (n, code) => {
    const first = (n.childNodes || []).find((c) => c.nodeName === '#text' || c.childNodes);
    const loc = n.sourceCodeLocation;
    let s = loc?.startTag ? loc.startTag.endLine : loc?.startLine || 1;
    if (first && first.nodeName === '#text' && first.sourceCodeLocation) {
      const lead = /^\n?/.exec(first.value)[0].length; // the newline right after <pre> is not part of it
      s = lineOf(first.sourceCodeLocation.startOffset + lead);
    }
    let e = s;
    for (const c of n.childNodes || []) e = Math.max(e, contentEnd(c)); // its text's last line, not the line of </code></pre>
    void code;
    return `${s - 1}-${e}`;
  };
  // <pre>, as markdown's code: <pre><code data-k="fence">, its lines those of its text; coloured when it names a language and
  // its author did not colour it
  const pre = (n) => {
    const kids = n.childNodes || [];
    const inner = kids.length === 1 && kids[0].tagName === 'code' ? kids[0] : null;
    const host = inner || n;
    const cls = `${attr(n, 'class')} ${inner ? attr(inner, 'class') : ''}`;
    const lang = (/(?:^|\s)(?:language|lang)-([\w#+-]+)/.exec(cls) || [])[1] || '';
    const plain = (host.childNodes || []).every((c) => c.nodeName === '#text');
    const code = (host.childNodes || []).map((c) => (c.nodeName === '#text' ? c.value : '')).join('');
    const lines = codeLines(host, code);
    if (lang && plain && opts.diagram) { const fig = opts.diagram(lang, lines, code); if (fig) return fig; }
    let body = (host.childNodes || []).map((c) => walk(c, host)).join('');
    if (lang && plain && opts.highlight) { const h = opts.highlight(code, lang); if (h) body = h; }
    const codeAttrs = inner ? attrs(inner) : '';
    return `<pre${attrs(n)}><code${codeAttrs} data-l="${lines}" data-k="fence"${lang ? ` data-lang="${escAttr(lang)}"` : ''}>${body}</code></pre>`;
  };

  let content = '';
  let wrapperClass = '';
  let bodyStyle = '';
  if (body) {
    for (const c of body.childNodes || []) content += walk(c, body);
    wrapperClass = attr(body, 'class').split(/\s+/).filter(Boolean).map((x) => ' u-' + x).join('');
    bodyStyle = attr(body, 'style');
  } else { // a fragment, or a frameset page: whatever is not in the head
    for (const c of (html || doc).childNodes || []) if (c !== head) content += walk(c, html);
  }
  if (html && attr(html, 'style')) bodyStyle = attr(html, 'style') + ';' + bodyStyle;

  const css = cleanCss(csstree, { styles, inline, bodyStyle, scope, dropped, keyframes, url: opts.url, scheme: opts.scheme });
  return { html: `<div class="hdoc ${scope}${wrapperClass}" data-k="hdoc">${content}</div>`, css, scope, dropped };
}

// ---------- CSS ----------

const PAGE_WIDE = new Set(['import', 'font-face', 'property', 'counter-style', 'font-feature-values', 'font-palette-values', 'page', 'namespace', 'charset', 'document', '-moz-document', 'scope', 'view-transition', 'position-try', 'starting-style']);
const KEEP_AT = new Set(['media', 'supports', 'container', 'layer']);
const ROOTS = new Set(['html', 'body']);

// Rico's theme, when it is pinned to light or dark, decides a page's colour scheme, not the system's: a page drawn dark inside a
// light Rico (or the reverse) puts Rico's marks on colours they were not made for. Its (prefers-color-scheme: …) queries are
// made always true or never true, as app.js does for github-markdown-css, and color-scheme: light dark (follow the system)
// becomes the theme.
export function pinScheme(css, scheme) {
  if (scheme !== 'light' && scheme !== 'dark') return css;
  return css.replace(/\(\s*prefers-color-scheme\s*:\s*(light|dark)\s*\)/gi, (_, k) => (k.toLowerCase() === scheme ? '(min-width: 0px)' : '(max-width: -1px)'));
}

function cleanCss(csstree, { styles, inline, bodyStyle, scope, dropped, keyframes, url, scheme }) {
  const out = [];
  const S = '.' + scope;
  const fixValue = (decl, line) => {
    const prop = decl.property.toLowerCase();
    if (/^(behavior|-moz-binding|-webkit-user-modify)$/.test(prop)) return false;
    if (prop === 'color-scheme' && (scheme === 'light' || scheme === 'dark')) {
      const v = csstree.generate(decl.value).toLowerCase();
      if (/\blight\b/.test(v) && /\bdark\b/.test(v)) decl.value = { type: 'Raw', value: scheme };
    }
    let ok = true;
    csstree.walk(decl.value, {
      visit: 'Url',
      enter(node, item, list) {
        const v = node.value;
        if (/^data:image\//i.test(v)) return;
        const local = !isRemote(v) && !/^[a-z][\w+.-]*:/i.test(v) && url ? url(v) : null;
        if (local) { node.value = local; return; }
        if (isRemote(v)) dropped.push({ kind: 'css-url', line, host: hostOf(v) });
        if (list) list.replace(item, list.createItem({ type: 'Identifier', name: 'none' }));
        else ok = false;
      },
    });
    if (!ok) return false;
    if (prop === 'position') { // a fixed or sticky bar would sit over Rico's own bars: it stays where it is in the page
      csstree.walk(decl.value, { visit: 'Identifier', enter(node) { if (/^fixed$/i.test(node.name)) node.name = 'absolute'; else if (/^sticky$/i.test(node.name)) node.name = 'relative'; } });
    }
    if (prop === 'animation' || prop === 'animation-name') {
      csstree.walk(decl.value, { visit: 'Identifier', enter(node) { if (keyframes.has(node.name)) node.name = `${scope}-${node.name}`; } });
    }
    return true;
  };
  const namesPage = (node) => { let hit = false; csstree.walk(node, { enter(x) { if ((x.type === 'TypeSelector' && ROOTS.has(x.name.toLowerCase())) || (x.type === 'PseudoClassSelector' && /^(root|host|scope)$/i.test(x.name)) || (x.type === 'PseudoElementSelector' && /^(part|slotted|backdrop|view-transition)/i.test(x.name))) hit = true; } }); return hit; };
  const hasSibling = (node) => { let hit = false; csstree.walk(node, { visit: 'Combinator', enter(x) { if (x.name === '+' || x.name === '~') hit = true; } }); return hit; };
  // a declaration block, and the rules nested in it (CSS nesting): those are relative to the rule they are in
  const fixBlock = (block, line, underRoot = false) => {
    block.children.forEach((d, item, list) => {
      if (d.type === 'Declaration') { if (!fixValue(d, line)) list.remove(item); return; }
      if (d.type === 'Rule') {
        if (d.prelude.type !== 'SelectorList') { list.remove(item); return; }
        d.prelude.children.forEach((sel, sItem, sList) => { if (namesPage(sel) || (underRoot && hasSibling(sel))) sList.remove(sItem); });
        if (d.prelude.children.isEmpty) { list.remove(item); return; }
        fixBlock(d.block, line, false);
        return;
      }
      if (d.type === 'Atrule') {
        const name = d.name.toLowerCase();
        if (KEEP_AT.has(name) && d.block) fixBlock(d.block, line, underRoot);
        else list.remove(item);
        return;
      }
      list.remove(item);
    });
  };

  // a selector, rewritten to start at the wrapper; null when it could reach outside it
  const scopeSelector = (sel) => {
    let bad = false;
    const parts = []; // compound selectors and combinators, in order
    let cur = [];
    sel.children.forEach((c) => {
      if (c.type === 'Combinator') { parts.push(cur, c); cur = []; } else cur.push(c);
    });
    parts.push(cur);
    let lastRoot = -1;
    for (let i = 0; i < parts.length; i += 2) {
      const comp = parts[i];
      for (let k = 0; k < comp.length; k++) {
        const c = comp[k];
        if (c.type === 'TypeSelector' && ROOTS.has(c.name.toLowerCase())) { comp[k] = { type: 'ClassSelector', name: scope }; lastRoot = i; }
        else if (c.type === 'PseudoClassSelector' && /^(root|host|scope)$/i.test(c.name)) { comp[k] = { type: 'ClassSelector', name: scope }; lastRoot = i; }
        else if (c.type === 'PseudoElementSelector' && /^(part|slotted|backdrop|view-transition)/i.test(c.name)) bad = true;
        else if (c.type === 'PseudoClassSelector' && c.children) { // :is() :not() :has() :where(): what is inside is renamed too, and must not name the page
          csstree.walk(c, { enter(x) { if ((x.type === 'TypeSelector' && ROOTS.has(x.name.toLowerCase())) || (x.type === 'PseudoClassSelector' && /^(root|host|scope)$/i.test(x.name))) bad = true; } });
        }
      }
    }
    if (bad) return null;
    if (lastRoot >= 0) {
      const next = parts[lastRoot + 1];
      if (next && (next.name === '+' || next.name === '~')) return null; // a sibling of <body> is Rico's page
      parts.splice(0, lastRoot); // what is above the root is the root
    } else parts.unshift([{ type: 'ClassSelector', name: scope }], { type: 'Combinator', name: ' ' });
    const list = new csstree.List();
    for (let i = 0; i < parts.length; i++) {
      if (i % 2) list.appendData(parts[i]);
      else for (const c of parts[i]) list.appendData(c);
    }
    sel.children = list;
    sel.isRoot = parts.length === 1; // the selector is the wrapper itself: a nested rule under it must not go to its siblings
    return sel;
  };
  const renameNames = (ast) => {
    csstree.walk(ast, {
      enter(node) {
        if (node.type === 'ClassSelector' && node.name !== scope) node.name = 'u-' + node.name;
        else if (node.type === 'IdSelector') { const id = node.name; for (const k of Object.keys(node)) if (k !== 'loc') delete node[k]; Object.assign(node, { type: 'AttributeSelector', name: { type: 'Identifier', name: 'data-slug' }, matcher: '=', value: { type: 'String', value: id }, flags: null }); }
      },
    });
  };

  // every sheet is parsed and its keyframes named before any is rewritten: an animation can name keyframes of a later <style>
  const sheets = [];
  for (const [text, line] of styles) {
    try { sheets.push([csstree.parse(pinScheme(text, scheme), { parseValue: true, parseCustomProperty: false }), line]); } catch { /* skipped */ }
  }
  for (const [ast] of sheets) csstree.walk(ast, { visit: 'Atrule', enter(node) { if (/keyframes$/i.test(node.name) && node.prelude) keyframes.add(csstree.generate(node.prelude).replace(/^["']|["']$/g, '')); } });
  for (const [ast, line] of sheets) {
    renameNames(ast); // ids and classes first: the wrapper's own class is added after

    const fixRules = (list) => {
      list.forEach((node, item) => {
        if (node.type === 'Atrule') {
          const name = node.name.toLowerCase().replace(/^-\w+-(?=keyframes$)/, '');
          if (name === 'import') { dropped.push({ kind: 'css-import', line, host: hostOf(csstree.generate(node.prelude || { type: 'Raw', value: '' }).replace(/^url\(|\)$|["']/g, '')) }); list.remove(item); return; }
          if (name === 'font-face') { dropped.push({ kind: 'font', line, host: '' }); list.remove(item); return; }
          if (PAGE_WIDE.has(name)) { list.remove(item); return; }
          if (name === 'keyframes') {
            if (node.prelude) { const n = csstree.generate(node.prelude).replace(/^["']|["']$/g, ''); node.prelude = { type: 'AtrulePrelude', children: new csstree.List().appendData({ type: 'Identifier', name: `${scope}-${n}` }) }; }
            if (node.block) node.block.children.forEach((r) => { if (r.block) r.block.children.forEach((d, i, l) => { if (d.type !== 'Declaration' || !fixValue(d, line)) l.remove(i); }); });
            return;
          }
          if (KEEP_AT.has(name)) { if (node.block) fixRules(node.block.children); return; }
          list.remove(item);
          return;
        }
        if (node.type !== 'Rule') return;
        if (node.prelude.type !== 'SelectorList') { list.remove(item); return; }
        let underRoot = false;
        node.prelude.children.forEach((sel, sItem, sList) => { if (sel.type !== 'Selector' || !scopeSelector(sel)) sList.remove(sItem); else if (sel.isRoot) underRoot = true; });
        if (node.prelude.children.isEmpty) { list.remove(item); return; }
        fixBlock(node.block, line, underRoot);
      });
    };
    fixRules(ast.children);
    out.push(csstree.generate(ast));
  }
  // style="": a rule for that one element, !important as an inline style outranks the sheet
  const inlineRule = (selector, text, line) => {
    let block;
    try { block = csstree.parse(text, { context: 'declarationList', parseValue: true }); } catch { return; }
    block.children.forEach((d, item, list) => { if (d.type !== 'Declaration' || !fixValue(d, line)) list.remove(item); else d.important = true; });
    const body = csstree.generate(block);
    if (body) out.push(`${selector}{${body}}`);
  };
  if (bodyStyle) inlineRule(S, bodyStyle, 0);
  for (const [k, text, line] of inline) inlineRule(`${S} [data-hs="${k}"]`, text, line);
  return out.join('\n');
}

// ---------- source lines ----------

/** Words one HTML source line shows: its text outside tags and comments (entities count as one character, not a word). */
export function htmlWords(line) {
  let s = String(line).replace(/<!--[\s\S]*?(-->|$)/g, ' ');
  s = s.replace(/^[^<]*?>/, (m) => (/[="']/.test(m) || /^\s*\/?>/.test(m) ? ' ' : m)); // the end of a tag begun on a line above
  s = s.replace(/<[^>]*>/g, ' ').replace(/<[a-zA-Z/!][^>]*$/, ' ');
  s = s.replace(/&(?:[a-zA-Z]+|#\d+|#x[\da-fA-F]+);/g, '·');
  let n = 0;
  for (const t of s.split(/\s+/)) if (/[\p{L}\p{N}]/u.test(t)) n++;
  return n;
}

/** A code block's language and the lines of its code: an HTML <pre> is stamped with exactly its text's lines. */
export function htmlCode(b) {
  return { lang: '', a: b.s, b: b.e };
}

// ---------- not shown on the page ----------

/**
 * What an HTML file has that the page does not show, found by a scan of its text (no parser: the file list shows these before
 * a file is opened): [{kind, line, end, host, at, to}] (at, to: offsets in lines.join('\n')).
 */
export function htmlHidden(lines) {
  const text = lines.join('\n');
  const lineOf = lineIndex(text);
  const out = [];
  const add = (kind, m, host = '') => out.push({ kind, line: lineOf(m.index), end: lineOf(m.index + m[0].length - 1), host, at: m.index, to: m.index + m[0].length });
  for (const m of text.matchAll(/<!--([\s\S]*?)(?:-->|$)/g)) if (m[1].trim()) add('html-comment', m);
  const t = text.replace(/<!--[\s\S]*?(-->|$)/g, (c) => c.replace(/[^\n]/g, ' '));
  for (const m of t.matchAll(/<script\b([^>]*)>[\s\S]*?(<\/script\s*>|$)/gi)) add('script', m, hostOf((/\bsrc\s*=\s*["']?([^"'\s>]+)/i.exec(m[1]) || [])[1] || ''));
  for (const m of t.matchAll(/<(iframe|object|embed|frame|applet|portal)\b([^>]*)>/gi)) add('embed', m, hostOf((/\b(?:src|data)\s*=\s*["']?([^"'\s>]+)/i.exec(m[2]) || [])[1] || ''));
  for (const m of t.matchAll(/<link\b([^>]*\bstylesheet\b[^>]*)>/gi)) add('stylesheet', m, hostOf((/\bhref\s*=\s*["']?([^"'\s>]+)/i.exec(m[1]) || [])[1] || ''));
  for (const m of t.matchAll(/@import\s+(?:url\()?\s*["']?([^"')\s;]+)[^;]*;?/gi)) add('css-import', m, hostOf(m[1]));
  for (const m of t.matchAll(/<(template|noembed)\b[^>]*>[\s\S]*?(<\/\1\s*>|$)/gi)) add('template', m);
  for (const m of t.matchAll(/<meta\b[^>]*http-equiv\s*=\s*["']?refresh[^>]*>/gi)) add('refresh', m);
  for (const m of t.matchAll(/<(canvas|video|audio)\b[^>]*>/gi)) add(m[1].toLowerCase(), m);
  for (const m of t.matchAll(/url\(\s*["']?((?:https?:)?\/\/[^"')\s]+)["']?\s*\)/gi)) if (!/^\s*@import/i.test(t.slice(t.lastIndexOf('\n', m.index) + 1, m.index))) add('css-url', m, hostOf(m[1]));
  // text the CSS writes onto the page (::before, ::after): on the page, not in the text
  for (const m of t.matchAll(/\bcontent\s*:\s*(["'])((?:(?!\1)[^\\]|\\.)*?[\p{L}\p{N}](?:(?!\1)[^\\]|\\.)*)\1/giu)) add('css-content', m);
  out.sort((a, b) => a.line - b.line);
  return out;
}
