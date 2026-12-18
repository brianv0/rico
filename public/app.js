import {
  parsePrRef, parseCommitRef, parseBranchRef, parseBranchPath, isBranchName, commitMessageParts, commitPath, parseCommitPath, patchPosition, previewLines, prPath, parsePrPath, pinnedSha, parseLinesParam, resolveRepoPath, parsePatch, clampRange, wordCount, proposalBody, trimBlock, locateLine, buildLineComment, buildPrComment, parseQuote, findQuote, pickQuote, lineWordSpan, quoteParts, canSuggest, suggestionBody, lineDiff, parseSuggestion, mapPosition, spreadPositions, positionSlope,
  formatQuote, diffLines, plainQuote, coversWholeLines, buildFileTree, entryDocs, folderPlan, folderListing, bookPath, CHAPTER, statBlocks, diffAnchor, parsePatchRows, buildReceipt, agentSignals, srcWords,
  parseRepoLink, parseRepoPath, repoLinkPath, folderEntry,
  githubSlug, uniqueSlug, decodeFragment, fragmentNames, pickTarget,
} from './lib.js';
import { formatOf, isDocument, diagramFileLang } from './formats.js';
import { renderAsciidoc, adocWords, adocCode } from './asciidoc.js';
import { renderHtml, htmlWords, htmlCode, notADocument, htmlKind } from './html.js';
import { renderNotebook, nbWords, nbCode, nbShown, notebookOf, nbAttachment } from './ipynb.js';
import { diagramLang, renderDiagram, frameDoc } from './diagrams.js';
import { icon } from './icons.js';
import { initSuggest, rememberPr, showNeedsReview, showExplore } from './suggest.js';
import { patchHunkRanges, mixedSpan, removalPlan, proposalOld, proposalNew, findLines, oldToNewMap, newToOldLine, wordDiff, diffGroups, codeDiff, urlDiff, linkChanges, imageChanges, pixelDiff } from './lib.js';
import { detectSpec, buildSteps, referencePlan, referencesFromListing, referencesFromText, findMarkers, buildIdIndexByUnit, idPattern, roleHint } from './spec.js';
import { fileStep, composeFlow, stabilize, stepPaths, sectionsLeft, stepForPath } from './flow.js';
import { runOverlays, OVERLAYS, openQuestions } from './overlays.js';
import { instructionKind } from './instructions.js';
import { createPhone, createBar, createInbox, selectionSummary, PHONE_QUERY } from './mobile.js';
import { hasInvisible, describeInvisible } from './hidden.js';
import { frontMatterLength, parseFrontMatter, showValue } from './frontmatter.js';
import { sinceChanges, reanchor, inlineDiff, pairBlocks } from './anchor.js';
import { mathPlugin, mathBlockHtml, isMathFence, diffText, watchMath } from './math.js';

const $ = (s) => document.querySelector(s);
// The page shows every changed document (markdown, AsciiDoc, diagram files: see formats.js) as a card (like GitHub). All the selection / anchoring /
// quote code works on "the active file": `doc`, `margin` and `state.file/lines/diff` follow use(view).
let doc = null;
let margin = null;
const docwrap = $('#main');
const composer = $('#composer');

// One line of a comment for a folded thread: a suggestion reads as its text, not as the ```suggestion fence around it.
const foldedText = (body) => String(body || '').replace(/```suggestion[^\n]*\n([\s\S]*?)(?:```|$)/g, (_m, code) => `Suggests: ${code.trim() || '(delete these lines)'} `).replace(/\s+/g, ' ').trim().slice(0, 70);

// GitHub-style code colours (highlight.js, loaded before this module); falls back to plain text.
const highlight = (str, lang) => {
  try { if (window.hljs && lang && window.hljs.getLanguage(lang)) return window.hljs.highlight(str, { language: lang, ignoreIllegals: true }).value; } catch { /* plain */ }
  return '';
};
const md = mathPlugin(window.markdownit({ html: !!window.DOMPurify, linkify: true, highlight })); // $math$, as GitHub renders it (math.js)
// GitHub auto-links only what starts with a scheme or "www." (and e-mail addresses). markdown-it would also link any
// bare word that ends in a top-level domain, so `admin.py`, `settings.py` or `Railway.com` in prose became links to nowhere.
const gfmAutolinks = (m) => {
  const match = m.linkify.match.bind(m.linkify);
  m.linkify.match = (text) => { const all = match(text); return all && all.filter((l) => l.schema || /^www\./i.test(l.raw)); };
  return m;
};
gfmAutolinks(md);
// Footnotes ([^1] in the text, [^1]: … anywhere), drawn as GitHub draws them: a superscript number (GitHub's CSS adds the
// brackets) linking to the note, in a list at the end of the page, and an arrow back from each note to each place that refers to
// it. Numbered in the order they are first referred to; a note nothing refers to is not drawn (hidden.js reports it). The places'
// names follow the labels, as GitHub's ids do under their user-content- prefix (fn-note, fnref-note, fnref-note-2 for a second
// reference), so a link copied from github.com finds them too. GitHub has no inline ^[notes].
if (window.markdownitFootnote) {
  md.use(window.markdownitFootnote);
  md.inline.ruler.disable('footnote_inline');
  const label = (t) => md.utils.escapeHtml(t.meta.label);
  const ref = (t) => `fnref-${label(t)}${t.meta.subId ? `-${t.meta.subId + 1}` : ''}`;
  const R = md.renderer.rules;
  R.footnote_ref = (T, i) => `<sup><a href="#fn-${label(T[i])}" data-anchor="${ref(T[i])}" data-footnote-ref="">${T[i].meta.id + 1}</a></sup>`;
  R.footnote_block_open = () => '<section data-footnotes="" class="footnotes" aria-label="Footnotes">\n<ol>\n';
  R.footnote_block_close = () => '</ol>\n</section>\n';
  R.footnote_open = (T, i) => `<li data-anchor="fn-${label(T[i])}">\n`;
  R.footnote_close = () => '</li>\n';
  R.footnote_anchor = (T, i) => { // (U+FE0E: the arrow as text, not as an emoji)
    const n = T[i].meta.subId + 1;
    return ` <a href="#${ref(T[i])}" data-footnote-backref="" class="data-footnote-backref" aria-label="Back to reference ${T[i].meta.id + 1}${n > 1 ? `-${n}` : ''}">↩\uFE0E${n > 1 ? `<sup>${n}</sup>` : ''}</a>`;
  };
}
// Stamp every block with its source line range (markdown-it's token.map): data-l="start0-end0".
md.core.ruler.push('rico_lines', (state) => {
  for (const t of state.tokens) {
    if (!t.map) continue;
    if (t.nesting === 1 || t.type === 'fence' || t.type === 'code_block' || t.type === 'hr' || t.type === 'math_block') {
      t.attrSet('data-l', `${t.map[0]}-${t.map[1]}`);
      if (t.type === 'fence') t.attrSet('data-k', isMathFence(t.info) ? 'math' : 'fence');
      if (t.type === 'math_block') t.attrSet('data-k', 'math');
    }
  }
});
// Front matter (the --- block at the top of a skill, a Cursor rule, a Spec Kit template) is data, not a divider and a paragraph:
// show it as a table of keys and values. It is one block, so it can be commented on like any other.
md.block.ruler.before('hr', 'rico_front', (st, startLine, endLine, silent) => {
  if (startLine !== 0) return false;
  const lines = st.src.split(/\r?\n/);
  const n = frontMatterLength(lines);
  if (!n) return false;
  if (silent) return true;
  const t = st.push('front_matter', '', 0);
  t.map = [0, n];
  t.block = true;
  t.meta = parseFrontMatter(lines)?.data || {};
  st.line = n;
  return true;
});
md.renderer.rules.front_matter = (tokens, i) => {
  const t = tokens[i];
  const rows = Object.entries(t.meta).map(([k, v]) => `<tr><th>${md.utils.escapeHtml(k)}</th><td>${md.utils.escapeHtml(showValue(v))}</td></tr>`).join('');
  return `<table class="front-matter" data-l="${t.map[0]}-${t.map[1]}" data-k="front"><tbody>${rows || '<tr><td>(empty front matter)</td></tr>'}</tbody></table>\n`;
};
const defaultLink = md.renderer.rules.link_open || ((tokens, i, o, _e, self) => self.renderToken(tokens, i, o));
md.renderer.rules.link_open = (tokens, i, o, e, self) => {
  if (!(tokens[i].attrGet('href') || '').startsWith('#')) { // fragment links stay in the page
    tokens[i].attrSet('target', '_blank');
    tokens[i].attrSet('rel', 'noopener noreferrer');
  }
  return defaultLink(tokens, i, o, e, self);
};

// ----- GitHub markdown features: task lists, alerts, heading anchors, table alignment, raw HTML -----
const ALERTS = { note: ['Note', 'info'], tip: ['Tip', 'light-bulb'], important: ['Important', 'report'], warning: ['Warning', 'alert'], caution: ['Caution', 'stop'] };

md.core.ruler.push('rico_github', (st) => {
  const T = st.tokens;
  for (let i = 0; i < T.length; i++) {
    const t = T[i];
    // - [ ] / - [x] task list items
    if (t.type === 'list_item_open' && T[i + 1]?.type === 'paragraph_open' && T[i + 2]?.type === 'inline') {
      const first = T[i + 2].children[0];
      const m = first && first.type === 'text' && /^\[([ xX])\]\s+/.exec(first.content);
      if (m) {
        first.content = first.content.slice(m[0].length);
        const cb = new st.Token('html_inline', '', 0);
        cb.content = `<input type="checkbox" class="task-list-item-checkbox" disabled${m[1] === ' ' ? '' : ' checked'}> `;
        T[i + 2].children.unshift(cb);
        t.attrJoin('class', 'task-list-item');
        for (let j = i - 1; j >= 0; j--) {
          if ((T[j].type === 'bullet_list_open' || T[j].type === 'ordered_list_open') && T[j].level === t.level - 1) { T[j].attrJoin('class', 'contains-task-list'); break; }
        }
      }
    }
    // > [!NOTE] / TIP / IMPORTANT / WARNING / CAUTION alerts
    if (t.type === 'blockquote_open' && T[i + 1]?.type === 'paragraph_open' && T[i + 2]?.type === 'inline') {
      const inl = T[i + 2];
      const first = inl.children[0];
      const m = first && first.type === 'text' && /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*/i.exec(first.content);
      if (m) {
        const kind = m[1].toLowerCase();
        first.content = first.content.slice(m[0].length);
        if (!first.content) inl.children.splice(0, inl.children[1]?.type === 'softbreak' ? 2 : 1);
        let depth = 0;
        let j = i;
        for (; j < T.length; j++) { if (T[j].type === 'blockquote_open') depth++; if (T[j].type === 'blockquote_close' && --depth === 0) break; }
        t.tag = 'div'; t.attrJoin('class', `markdown-alert markdown-alert-${kind}`); T[j].tag = 'div';
        const po = new st.Token('paragraph_open', 'p', 1); po.block = true; po.attrJoin('class', 'markdown-alert-title');
        const pi = new st.Token('inline', '', 0); pi.content = ''; pi.children = [];
        const ic = new st.Token('html_inline', '', 0); ic.content = `${icon(ALERTS[kind][1])}${ALERTS[kind][0]}`; pi.children.push(ic);
        const pc = new st.Token('paragraph_close', 'p', -1); pc.block = true;
        const drop = inl.children.length ? [] : [i + 1, i + 2, i + 3]; // the marker was the whole paragraph
        T.splice(i + 1, 0, po, pi, pc);
        if (drop.length) T.splice(i + 4, 3);
      }
    }
    // (headings get their ids and permalink icons from anchorHeadings, once the HTML is drawn: raw HTML ones count too)
    // markdown-it aligns table cells with style="text-align:x"; styles are stripped, so use align=
    if (t.type === 'th_open' || t.type === 'td_open') {
      const m = /text-align:\s*(\w+)/.exec(t.attrGet('style') || '');
      if (m) { t.attrs = t.attrs.filter((x) => x[0] !== 'style'); t.attrSet('align', m[1]); }
    }
  }
});

// Raw HTML blocks pass through (sanitized below); tag the first element with its source lines so a
// selection inside it still maps to the right place.
md.renderer.rules.html_block = (tokens, i) => {
  const t = tokens[i];
  // A block that is only HTML comments renders nothing: give it a marker, so "Not shown on the page" can point at where it is.
  if (t.map && /^\s*(?:<!--[\s\S]*?-->\s*)+$/.test(t.content)) return `<div class="hidden-block" data-l="${t.map[0]}-${t.map[1]}" data-k="hidden" title="Not shown on the page: an HTML comment"></div>\n`;
  const stamped = t.map ? t.content.replace(/^(\s*<[a-zA-Z][^\s>/]*)/, `$1 data-l="${t.map[0]}-${t.map[1]}" data-k="html"`) : t.content;
  return stamped;
};

// Relative links and images resolve against the PR's head commit, as on GitHub. This runs as a
// sanitizer hook so it covers markdown and raw HTML alike.
function repoUrl(kind, path, frag = '') {
  const p = state.pr;
  const origin = new URL(p.url).origin;
  return `${origin}/${p.owner}/${p.repo}/${kind}/${p.headSha}/${path.split('/').map(encodeURIComponent).join('/')}${frag}`;
}
const dirOf = (path) => path.split('/').slice(0, -1).join('/');
const fileDir = () => (state.file ? dirOf(state.file.filename) : '');
// Removed blocks are rendered from the old file: an image they show may be gone at the head commit (deleted in this very PR),
// so while old text is being rendered, images are read from the commit that text came from, and from the folder the file was
// in then (a file moved to another folder takes its relative images' paths with it). Links keep the new folder: they are
// compared with the new text's links, and a moved file's unchanged links are not changes.
let rawRef = null; // {ref, dir} | null
const withRawRef = (ref, path, fn) => { const prev = rawRef; rawRef = ref ? { ref, dir: dirOf(path) } : null; try { return fn(); } finally { rawRef = prev; } };
if (window.DOMPurify) {
  window.DOMPurify.addHook('uponSanitizeElement', (node, data) => {
    if (data.tagName === 'input') data.allowedTags.input = node.getAttribute('type') === 'checkbox' && node.hasAttribute('disabled'); // only task-list boxes
  });
  // An id or a name the document gives an element (<a name="x">, <span id="x">) is a place its links go (#x), not an id of
  // Rico's page: it is kept as data-anchor (see fragmentTarget), so a document cannot pose as Rico's own parts (#doc, #composer…),
  // as GitHub prefixes them with user-content-. (An SVG keeps its ids: its own gradients and <use>s point at them.)
  window.DOMPurify.addHook('beforeSanitizeAttributes', (node) => {
    if (node.nodeType !== 1 || node.namespaceURI !== 'http://www.w3.org/1999/xhtml') return;
    const names = [];
    for (const a of ['id', 'name']) {
      if (!node.hasAttribute(a)) continue;
      const v = node.getAttribute(a);
      node.removeAttribute(a);
      if (v && !names.includes(v)) names.push(v);
    }
    if (names.length) node.setAttribute('data-anchor', names.join('\n'));
  });
  window.DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A' && node.hasAttribute('href')) {
      const href = node.getAttribute('href');
      if (!href.startsWith('#') && state.pr) {
        const path = resolveRepoPath(fileDir(), href);
        const frag = href.includes('#') ? '#' + href.split('#').slice(1).join('#') : '';
        if (path && isDocument(path) && !href.split('#')[0].includes('?')) {
          // a document of the repository (this one too, by its name): its page here, at the place the link names. One the change
          // touches opens where its changes are; any other as it is at the head, to read beside them (readerView). Followed in the
          // page (docLink); a new tab or window opens this page there. (?plain=1 and such are GitHub's.) Told by the path alone,
          // not by which files the page knows of yet: a link must not go one place or the other by when the page drew it.
          node.setAttribute('href', urlFor(path, decodeFragment(frag)));
          node.removeAttribute('target');
          node.removeAttribute('rel');
        } else {
          if (path) node.setAttribute('href', repoUrl('blob', path, (/\?[^#]*/.exec(href) || [''])[0] + frag)); // any other file of the repo (code, a folder): on GitHub, at the PR's head
          node.setAttribute('target', '_blank');
          node.setAttribute('rel', 'noopener noreferrer');
        }
      }
    }
    if (node.tagName === 'IMG' && node.hasAttribute('src')) {
      node.dataset.src = node.getAttribute('src'); // the address as the file writes it (an image that changed is told by it)
      const path = state.pr ? resolveRepoPath(rawRef ? rawRef.dir : fileDir(), node.getAttribute('src')) : null;
      if (path && /\.(png|jpe?g|gif|webp|svg|avif|bmp|ico)$/i.test(path)) node.setAttribute('src', '/api/raw?' + new URLSearchParams({ owner: state.pr.owner, repo: state.pr.repo, ref: rawRef?.ref || state.pr.headSha, path }));
      else if (path) node.removeAttribute('src'); // not an image we can serve: do not request it
      node.setAttribute('loading', 'lazy');
      node.setAttribute('referrerpolicy', 'no-referrer');
    }
  });
}
const SANITIZE = { FORBID_TAGS: ['style', 'form', 'textarea', 'select', 'button', 'link', 'meta', 'base', 'iframe', 'object', 'embed'], FORBID_ATTR: ['style'], ADD_ATTR: ['target'] };
// Fail closed: with no DOMPurify (it did not load), nothing a pull request wrote goes into the page as HTML. A document is
// shown as its source (docHtml), still commentable; a comment as its text. safeHtml itself refuses rather than pass HTML on.
const safeHtml = (html) => { if (!window.DOMPurify) throw new Error('no HTML sanitizer'); return window.DOMPurify.sanitize(html, SANITIZE); };
const NO_SANITIZER = 'Rico could not load its HTML sanitizer, so it shows this file as its source, not drawn. Reload the page to try again.';

// ```d2, ```mermaid and ```dot (graphviz) fences render as diagrams (client-side, optional dependencies loaded on demand);
// the source stays one click away.
const LANG_NAME = { d2: 'D2', mermaid: 'Mermaid', dot: 'Graphviz' };
/** A diagram block: drawn by renderDiagrams, its source one click away. `lines`: its data-l ("start0-end0"). */
const diagramFigure = (lang, lines, source) => `<figure class="dia" data-l="${lines}" data-k="diagram" data-lang="${lang}"><div class="dia-out" title="Click the diagram to comment on it, or a node or edge to comment on its line"><span class="dia-wait">Rendering diagram…</span></div>`
  + `<details class="dia-src"><summary>${LANG_NAME[lang]} source</summary><pre><code>${md.utils.escapeHtml(source)}</code></pre></details></figure>\n`;
const defaultFence = md.renderer.rules.fence;
md.renderer.rules.fence = (tokens, i, o, e, self) => {
  const t = tokens[i];
  if (isMathFence(t.info)) return mathBlockHtml(t, self); // ```math: a display formula, as on GitHub
  const lang = diagramLang(t.info);
  if (lang) return diagramFigure(lang, t.attrGet('data-l'), t.content);
  return defaultFence(tokens, i, o, e, self);
};

// Separate renderer for comment bodies (no line stamping; raw HTML stays off).
const mdc = gfmAutolinks(mathPlugin(window.markdownit({ html: !!window.DOMPurify, linkify: true, breaks: true })));
mdc.renderer.rules.link_open = md.renderer.rules.link_open;

const state = {
  threads: [], // existing PR review threads
  removed: [], // paths of threads on removed (LEFT-side) lines: not placeable in the rendered view
  leftThreads: [], // those threads, shown under their lines in the source diff

  pr: null, // {owner, repo, number, headSha, files, ...}
  extra: [], // documents the change leaves alone, opened to read (from a link, the address, the list of them): cards after the change's
  others: null, // that list: the repository's documents at the head, asked for when the reader opens it {pr, paths, truncated, error}
  othersOpen: new Set(), // its folders the reader opened
  file: null, // current file entry
  lines: [],
  diff: { hunks: [], added: new Set() },
  prThreads: [], // PR-level ("issue") comments: placed in the margin by their quote, or listed under General
  me: null, // login of the viewer ("your own comments"); null when signed out
  preview: false, // signed out in the hosted app: read-only
  pendingReview: null, // the viewer's pending GitHub review on this PR: {id, databaseId} | null
  canThread: false, // GraphQL worked: thread ids and permissions are known
  pending: null, // composer draft: {start, end, quote, anchor, range}
  viewed: new Set(), // files marked "Viewed" (on GitHub when it says so, else kept in this browser)
  dismissed: new Set(), // files GitHub ticked as viewed that have changed since
  viewedSync: false, // viewed marks are GitHub's (GraphQL answered)
  closedDirs: new Set(), // collapsed folders in the file tree
  spec: null, // the base flow: {info, on, changed, refs, refFiles, steps, ids}
  flow: null, // the review flow: base steps plus overlays, composed: {on, steps, curId, overlays, visited, opened, verdicts}
  treeMode: 'steps', // sidebar: the review steps, or every file
  since: null, // the baseline commit the page marks changes against: {sha, kind, label} | null
  baselines: [], // the baselines on offer
  reanchored: new Map(), // `${thread id}@${head}` -> where its text is now (see anchor.js)
  slug: '', // the heading the address bar points at (#heading), '' for none
  slugFile: null, // the file it is in; null until it is found
};
const views = new Map(); // path -> file view {file, card, doc, margin, lines, diff, ...}
let cur = null; // the active view


// ---------- status / api ----------
let needSignin = false;
const signinUrl = () => '/auth/login?return=' + encodeURIComponent(location.pathname + location.search);
function status(msg, err = false) {
  const el = $('#status');
  el.textContent = msg || '';
  el.classList.toggle('err', !!err);
  if (err && needSignin && !document.querySelector('#who a')) { // hosted: the session is missing or was revoked
    const a = el.appendChild(el.ownerDocument.createElement('a'));
    a.href = signinUrl();
    a.textContent = ' Sign in with GitHub';
  }
  needSignin = false;
}

async function api(path, opts, pending) { // pending: a request for `path` that is already on its way (see early.js)
  const res = await (pending || fetch(path, opts));
  const text = await res.text();
  if (!res.ok) {
    let m = text;
    let signin = false;
    try { const j = JSON.parse(text); m = j.error || m; if (j.signin) { needSignin = true; signin = true; } } catch { /* plain text */ }
    throw Object.assign(new Error(m), { signin, status: res.status });
  }
  return text;
}
/** POST JSON to one of our own write routes and parse the reply. */
const COMMENT_PATHS = new Set(['/api/comment', '/api/reply', '/api/pr-comment', '/api/pending/add']);
const apiPost = (path, body) => api(path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Rico': '1' }, body: JSON.stringify(body) }).then(JSON.parse).then((out) => {
  if (COMMENT_PATHS.has(path) && state.flow?.on) { const st = curStep(); sendEvent('comment', st ? st.overlay || st.source : ''); } // which layer the comment came from, nothing else
  return out;
});
const isCommit = () => state.pr?.kind === 'commit';
// GitHub's "Apply suggestion" belongs to pull requests: on a commit a ```suggestion block would be dead text
const suggestable = (sel) => {
  if (isCommit()) return { ok: false, reason: 'Suggestions need a pull request; this is a single commit.' };
  // outside the diff GitHub takes no suggestion, but the edit can still be proposed: a file comment with a diff the author applies by hand
  if (sel && !sel.anchor && !sel.touchesRemoved && !sel.about && !sel.fileComment && fileLevelOk(sel)) return { ok: true, manual: true, reason: '' };
  return canSuggest(sel);
};
// a write names its PR by number, or its commit by sha (the server routes commit comments by that)
const prRef = () => (isCommit() ? { owner: state.pr.owner, repo: state.pr.repo, sha: state.pr.sha } : { owner: state.pr.owner, repo: state.pr.repo, number: state.pr.number });
const where = () => (isCommit() ? 'commit' : 'pull request');
const tipped = (node, tip) => { node.dataset.tip = tip; return node; };
// Text outside the diff of a file the PR changes can still be a review thread: a file-level one (GitHub's subject_type "file"),
// resolvable and able to wait in a pending review. Files shown only for reference, and commits, have no such thread.
const fileLevelOk = (sel, view = sel?.view || cur) => !!sel && !sel.anchor && !isCommit() && !!view?.file && !view.file.ref && sel.side !== 'LEFT';

// hosted mode shows who is signed in; locally the server's own token is used and there is nothing to sign into
async function showWho() {
  const who = $('#who');
  try {
    const res = await fetch('/api/me');
    const me = await res.json().catch(() => ({}));
    state.me = me.login || null;
    state.meAvatar = me.avatar || null;
    state.preview = !!me.preview;
    try { if (res.ok && me.login && !me.preview) localStorage.setItem('rico:signed-in', '1'); else localStorage.removeItem('rico:signed-in'); } catch { /* private mode */ } // early.js reads it on the next visit
    document.body.dataset.auth = (res.ok && me.preview) || (res.status === 401 && me.signin) ? 'preview' : 'user'; // what the start page offers
    if ((res.ok && me.preview) || (res.status === 401 && me.signin)) { // signed out (or the token was revoked at GitHub): reading public PRs
      state.preview = true;
      who.innerHTML = '<span class="chip" title="You can read public pull requests. Sign in to comment, reply and post reviews.">Preview · read-only</span>';
      const a = who.appendChild(el('a', 'btn btn-primary', 'Sign in with GitHub'));
      a.href = signinUrl();
    } else if (res.ok && me.hosted) {
      // just the avatar; who you are and Sign out are in its menu
      who.innerHTML = `<details class="menu" id="account"><summary aria-label="Account: ${esc(me.login)}" title="${esc(me.login)}">${me.avatar ? `<img alt="" src="${esc(me.avatar)}">` : `<span class="btn">${esc(me.login)}</span>`}</summary><div class="menu-pop"><div class="menu-head">Signed in as <b>${esc(me.login)}</b></div></div></details>`;
      const pop = who.querySelector('.menu-pop');
      const out = pop.appendChild(el('button', 'menu-item'));
      out.innerHTML = `${icon('sign-out')} Sign out`;
      out.type = 'button';
      out.addEventListener('click', async () => { try { localStorage.removeItem('rico:signed-in'); } catch { /* ignore */ } await fetch('/auth/logout', { method: 'POST', headers: { 'X-Rico': '1' } }); location.reload(); });
    }
  } catch { /* offline: leave it empty */ }
}

// ---------- usage events ----------
// Which layers people switch off, and how far into a flow they get: a login and an event kind, never content (see the privacy page).
// Best effort: the local server and a signed-out preview just ignore it.
function sendEvent(kind, detail = '') {
  if (!state.me || state.preview) return;
  try { fetch('/api/event', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Rico': '1' }, body: JSON.stringify({ kind, detail: String(detail).slice(0, 40) }), keepalive: true }).catch(() => {}); } catch { /* ignore */ }
}

// ---------- persistence ----------
// Comments live on GitHub now; only the review summary, "viewed" marks and unsent text stay in this browser.
const prKey = () => `rico:${state.pr.owner}/${state.pr.repo}${isCommit() ? '@' + state.pr.sha : '#' + state.pr.number}`;
const storeKey = () => `${prKey()}:${state.pr.headSha}`;
function save() {
  try { localStorage.setItem(storeKey(), JSON.stringify({ summary: $('#summary').value })); } catch { /* private mode */ }
}
const viewedKey = () => prKey() + ':viewed'; // per PR, not per commit: a push no longer forgets what you have read
function saveViewed() { try { localStorage.setItem(viewedKey(), JSON.stringify([...state.viewed])); } catch { /* ignore */ } }
function restore() {
  state.viewed = new Set();
  state.dismissed = new Set();
  try { state.viewed = new Set(JSON.parse(localStorage.getItem(viewedKey()) || localStorage.getItem(storeKey() + ':viewed') || '[]')); } catch { /* ignore */ }
  const vf = state.pr.viewedFiles; // GitHub's own marks win, so they follow the reviewer between github.com and here
  state.viewedSync = !!vf && state.pr.kind !== 'commit';
  if (vf) {
    state.viewed = new Set(Object.entries(vf).filter(([, st]) => st === 'VIEWED').map(([f]) => f));
    state.dismissed = new Set(Object.entries(vf).filter(([, st]) => st === 'DISMISSED').map(([f]) => f));
  }
  $('#summary').value = '';
  try {
    const v = JSON.parse(localStorage.getItem(storeKey()) || 'null');
    if (v) $('#summary').value = v.summary || '';
  } catch { /* ignore */ }
}
// Unsent text (the comment box, reply boxes) survives a reload or a sign-in round trip. Keyed by PR, not commit.
const draftKey = (k) => `${prKey()}:draft:${k}`;
function draftGet(k) { try { return JSON.parse(localStorage.getItem(draftKey(k)) || 'null'); } catch { return null; } }
function draftSet(k, v) {
  try { if (v == null || v === '') localStorage.removeItem(draftKey(k)); else localStorage.setItem(draftKey(k), JSON.stringify(v)); } catch { /* ignore */ }
}

// ---------- loading ----------
const EAGER = 8; // load this many files up front; the rest load on demand
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

// The address bar always names the PR (or commit) and the open file, so it can be shared.
// Opening a file replaces the history entry; loading a different PR (push) adds one, so Back returns to the previous PR.
const samePr = (at, p) => !!(at && p && at.instance === 'github.com' && (p.kind === 'commit' ? !!at.sha && !at.number && p.sha.startsWith(at.sha) : at.number === p.number)
  && at.owner.toLowerCase() === p.owner.toLowerCase() && at.repo.toLowerCase() === p.repo.toLowerCase());
const hereAt = () => parsePrPath(location.pathname) || parseCommitPath(location.pathname) || parseBranchPath(location.pathname);
function syncUrl(filename, push = false) {
  if (!state.pr) return;
  const url = urlFor(filename);
  if (location.pathname + location.search + location.hash === url) return;
  if (push && !samePr(hereAt(), state.pr)) history.pushState(null, '', url);
  else history.replaceState(history.state, '', url); // (keeps the entry's mark: see setHeadingLink)
}
/**
 * The address of the PR (or commit) with this file open, and the place in it the address bar points at (state.slug). With
 * `place` (decoded; '' for none): a link to that place in the file, as a document's link to it is written (see docLink).
 */
function urlFor(filename, place) {
  const p = state.pr;
  const link = place !== undefined;
  if (p.book && state.book) return bookUrl(filename, link, place);
  // a commit opened from a branch keeps the branch in its link, so it can follow the branch later (see refreshComments)
  const params = new URLSearchParams({ ...(p.kind === 'commit' && p.branch ? { branch: p.branch } : {}), ...(filename ? { file: filename } : {}), ...(!link && filename && state.linked?.path === filename ? { lines: state.linked.from === state.linked.to ? String(state.linked.from) : `${state.linked.from}-${state.linked.to}` } : {}), ...(state.since && p.kind !== 'commit' ? { since: state.since.sha.slice(0, 7) } : {}) });
  const q = params.size ? '?' + params : '';
  const hash = link ? (place ? '#' + encodeURIComponent(place) : '') : state.slug && (state.slugFile === null || state.slugFile === filename) ? '#' + encodeURIComponent(state.slug) : ''; // a link to a heading belongs to its file
  return (link ? changePath(p) : pagePathFor(p)) + q + hash; // (a link Rico writes leaves github.com out, whatever the address bar has)
}
/**
 * The path of the PR's (or commit's) address: the one in the address bar, kept as it was opened (with or without github.com, any of
 * GitHub's tabs, a short sha), unless it names something else or pins a commit the page does not show (GitHub's …/files/abc1234,
 * Rico's older …/7@abc1234, …/docs/7): those are replaced by GitHub's path for the whole change, without github.com. Every other
 * address Rico writes leaves github.com out too.
 */
function pagePathFor(p) {
  const at = parsePrPath(location.pathname) || parseCommitPath(location.pathname);
  if (samePr(at, p) && (p.kind === 'commit' || (!at.sha && /\/pull\/\d+(\/[a-z]+)?\/?$/i.test(location.pathname)))) return location.pathname;
  return changePath(p);
}
const changePath = (p) => (p.kind === 'commit' ? commitPath(p) : prPath({ owner: p.owner, repo: p.repo, number: p.number }));

/**
 * The address in book mode: the page's own (a folder, a folder read whole, a file), with the open document and the place in it;
 * a link to a document (`link`), that document's page at `place`.
 */
function bookUrl(filename, link, place) {
  const p = state.pr;
  const pg = state.book;
  if (link) return bookPath(p, { file: filename }) + (place ? '#' + encodeURIComponent(place) : '');
  const params = new URLSearchParams({ ...(pg.all ? { read: 'all' } : {}), ...(pg.all && filename ? { file: filename } : {}), ...(filename && state.linked?.path === filename ? { lines: state.linked.from === state.linked.to ? String(state.linked.from) : `${state.linked.from}-${state.linked.to}` } : {}) });
  const hash = state.slug && (state.slugFile === null || state.slugFile === filename) ? '#' + encodeURIComponent(state.slug) : '';
  // the page it was opened at keeps its address (with github.com, or the repository's own for its default branch): Rico does not rewrite it
  const here = bookAt(location.pathname);
  const repo = !here && !pg.file && !pg.dir && parseRepoPath(location.pathname, true);
  const keep = here ? here.dir === (pg.file ? '' : pg.dir || '') && here.file === (pg.file || '')
    : repo && repo.kind === 'repo' && repo.instance === 'github.com' && repo.owner.toLowerCase() === p.owner.toLowerCase() && repo.repo.toLowerCase() === p.repo.toLowerCase();
  const path = keep ? location.pathname : bookPath(p, pg);
  return path + (params.size ? '?' + params : '') + hash;
}

let bootSlug = ''; // a #heading in the link the page was opened with: loadPr scrolls to it once the files are in
async function loadPr(ref, wantFile, wantSha = '', push = false, wantBranch = '', book = null) {
  const wantSlug = bootSlug;
  bootSlug = '';
  const commit = parseCommitRef(ref);
  const branch = !commit && parseBranchRef(ref);
  const parsed = commit || branch || parsePrRef(ref);
  if (!parsed) return status('That does not look like a GitHub PR, commit, branch, repository or file (try owner/repo#123, owner/repo@abc1234, owner/repo@my-branch, owner/repo, or a github.com link to any of them, a folder or a file).', true);
  status(commit ? 'Loading commit…' : book && branch ? `Loading ${branch.branch}…` : branch ? `Loading the latest commit on ${branch.branch}…` : 'Loading PR…');
  let note = ''; // (said once the page has loaded: the status line says what it is doing until then)
  try {
    const url = '/api/pr?ref=' + encodeURIComponent(ref);
    const early = window.__ricoEarly; // the page's own PR, asked for by early.js while this script was still loading
    window.__ricoEarly = null;
    window.__ricoBooted = true;
    const pr = await api(url, undefined, early?.url === url ? early.res : null).then(JSON.parse);
    if (pr.kind === 'commit' && !pr.branch && isBranchName(wantBranch)) pr.branch = wantBranch; // a pinned commit, still following its branch
    if (book && pr.kind === 'commit' && pr.branch) { // a branch read as a book (showBook): its tip is the version read; the tip's own change is not on the page
      Object.assign(pr, { book: true, files: [], allFiles: [], comments: [], prComments: [], pendingReview: null });
      wantFile = null;
    } else book = null;
    const wantLines = push || !wantFile ? null : parseLinesParam(new URLSearchParams(location.search).get('lines'));
    state.linked = wantLines ? { path: wantFile, ...wantLines } : null;
    // a file renamed into another format (notes.md -> notes.adoc): its old text would be read as the new format, so it is shown as
    // a new file, as a badly formatted file that was fixed would be (Source diff still has the old lines)
    pr.files = pr.files.map((f) => (f.previous && formatOf(f.previous) !== formatOf(f.filename) ? { ...f, status: 'added', previous: null } : f));
    state.pr = pr;
    // a document the change leaves alone that the address names (a link to it from another document, a link to its lines: a
    // comment is made on the head of the day): read as it is at this commit, after the change's own files (see readerView)
    const other = wantFile && isDocument(wantFile) && !pr.files.some((f) => f.filename === wantFile) ? wantFile : '';
    state.extra = other ? [otherFile(other)] : [];
    state.book = null;
    state.others = null;
    state.othersOpen = new Set();
    if (pr.kind !== 'commit') rememberPr(pr);
    if (wantSha && pr.headSha && !pr.headSha.startsWith(wantSha)) {
      setTimeout(() => status(`This link was made at commit ${wantSha}; the PR is now at ${pr.headSha.slice(0, 7)}, so lines and comments may have moved.`, true), 0);
    }
    applyComments(pr);
    state.placed = new Map();
    state.stale = null;
    $('#stale').hidden = true;
    state.lastSig = JSON.stringify([pr.comments, pr.prComments, pr.pendingReview]);
    etags = {};
    restore();
    receiptDirty = false;
    state.reanchored = new Map();
    state.slug = wantSlug;
    state.slugFile = null;
    setupSpec(pr);
    chooseBaselines(pr, push ? '' : new URLSearchParams(location.search).get('since') || '');
    renderHeader();
    renderPanel();
    buildCards();
    renderFiles();
    renderSpecBar();
    renderSinceBar();
    if (book) {
      await showBook(book, push);
      schedulePoll(); // (to say when the branch moves on)
      return;
    }
    const empty = () => {
      syncUrl('', push);
      $('#cards').innerHTML = `<p class="empty">This ${pr.kind === 'commit' ? 'commit' : 'PR'} changes no files Rico can show (markdown, AsciiDoc, diagrams). <em>Unchanged documents</em>, in the sidebar, lists the ones it can.</p>`;
      status(note, !!note);
    };
    if (!orderedFiles().length) return empty();
    const order = orderedFiles();
    const first = order.find((x) => x.filename === wantFile) || order[0];
    syncUrl(wantFile && first.filename === wantFile ? wantFile : '', push);
    use(views.get(first.filename)); // active before anything renders
    if (first.filename === wantFile && (first.ref || state.linked?.path === wantFile)) { const v = views.get(first.filename); v.card.classList.remove('collapsed'); v.chev.setAttribute('aria-expanded', 'true'); } // (a file the change leaves alone starts folded; unfolded before it is drawn, its lines are shown as soon as it is)
    const eager = [first, ...order.filter((f) => f !== first)].slice(0, flowOn() ? 16 : EAGER);
    await Promise.all(eager.map((f) => (f.filename === other ? readerView(other) : loadView(views.get(f.filename))).catch((e) => {
      if (f.filename === other && !views.has(other)) note = e.message; // not in the repository: its card is gone
      else status(e.message, true);
    })));
    if (other && !views.has(other)) { // (the address named it: it names the file the page is on now)
      if (!pr.files.length) return empty();
      syncUrl(cur?.file.filename || '', false);
    }
    loadNear(); // short files can leave an unloaded card on screen already
    // Do NOT force the first file active again here: the user may have opened another file while these loads ran.
    if (wantFile && cur === views.get(first.filename) && !state.linked) scrollToCard(first.filename); // (a link to lines goes to the lines, not to the top of their file)
    showLinked(); // again now that every file above it has its height, unless the reader has moved on
    if (wantSlug && !(await goToSlug(wantSlug, wantFile))) { state.slug = ''; syncUrl(cur?.file.filename || '', false); } // not in any file: the link names nothing
    renderFiles();
    renderSpecBar();
    scheduleFlow();
    restoreComposer();
    schedulePoll();
    resolveRefs(); // spec review: the unchanged neighbours (spec.md beside plan.md), added as they are found
  } catch (e) {
    status(e.message, true);
    return;
  }
  status(note, !!note);
}

// ----- pull request header, tabs, toolbar -----
function renderHeader() {
  const p = state.pr;
  $('#prhead').hidden = false;
  $('#toolbar').hidden = false;
  document.body.classList.toggle('is-commit', p.kind === 'commit');
  $('#commit-note').hidden = p.kind !== 'commit';
  if (p.kind !== 'commit') $('#commit-info').hidden = true;
  $('#c-kind').hidden = p.kind !== 'commit';
  $('#c-add').textContent = p.kind === 'commit' ? 'Comment on commit' : 'Comment';
  $('#review-btn').hidden = p.kind === 'commit'; // commit comments are posted one at a time: there is no review to finish
  $('#agent-signals').hidden = true;
  document.body.classList.toggle('is-book', !!p.book);
  renderSaved(p);
  if (p.book) return renderBookHeader(p);
  if (p.kind === 'commit') return renderCommitHeader(p);
  document.title = `${p.title} · Pull Request #${p.number} · ${p.owner}/${p.repo} · Rico`;
  $('#pr-title').textContent = p.title;
  $('#pr-num').textContent = `#${p.number}`;
  const st = p.merged ? 'merged' : p.draft ? 'draft' : p.state === 'closed' ? 'closed' : 'open';
  const ic = { open: 'git-pull-request', merged: 'git-merge', closed: 'git-pull-request-closed', draft: 'git-pull-request-draft' }[st];
  const badge = $('#pr-state');
  badge.className = `State State--${st}`;
  badge.innerHTML = `${icon(ic)} ${{ open: 'Open', merged: 'Merged', closed: 'Closed', draft: 'Draft' }[st]}`;
  const meta = $('#pr-meta');
  meta.textContent = '';
  const ref = (name) => el('span', 'commit-ref', name);
  const n = p.commits;
  meta.append(el('b', null, p.author || 'someone'), ` ${p.merged ? 'merged' : 'wants to merge'} ${n ?? ''}${n == null ? '' : ` commit${n === 1 ? '' : 's'}`} into `, ref(p.baseRef), ' from ', ref(p.headRef));
  renderSignals(p);
  const comments = (p.issueComments || 0) + (p.reviewComments || 0);
  const tabs = [
    ['Conversation', 'comment-discussion', p.url, comments],
    ['Commits', 'git-commit', `${p.url}/commits`, p.commits],
    ['Checks', 'check-circle-fill', `${p.url}/checks`, null],
    ['Files changed', 'diff', null, p.changedFiles],
  ];
  const nav = $('#tabs');
  nav.textContent = '';
  for (const [label, ico, href, count] of tabs) {
    const a = el('a');
    a.innerHTML = `${icon(ico)}<span>${label}</span>`;
    if (count != null) a.append(Object.assign(el('span', 'Counter'), { textContent: String(count) }));
    if (href) { a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; } else a.setAttribute('aria-current', 'page');
    nav.append(a);
  }
  $('#totals').innerHTML = `<b>${p.changedFiles}</b> changed file${p.changedFiles === 1 ? '' : 's'} &nbsp;<span class="add">+${p.additions}</span> <span class="del">−${p.deletions}</span>`;
}

/** What the pull request's own data says about agents: the branch, who opened it, the commit trailers. It lists what it found; it never says "human-written". */
function renderSignals(p) {
  const box = $('#agent-signals');
  box.textContent = '';
  const { found, link } = agentSignals(p);
  box.hidden = !found.length;
  if (!found.length) return;
  box.append(`Agent signals: ${found.join(', ')}`);
  if (link) { const a = el('a', null, 'session link'); a.href = link; a.target = '_blank'; a.rel = 'noopener noreferrer'; box.append(', ', a); }
}

// An Explore pull request opened signed out is drawn from the copy saved in the app (src/explore.js), not from GitHub: say so,
// and from when, since what was written on GitHub after that day is not on the page.
function renderSaved(p) {
  const box = $('#saved-note');
  box.textContent = '';
  const at = p.snapshot?.at ? new Date(p.snapshot.at) : null;
  box.hidden = !at || Number.isNaN(at.getTime());
  if (box.hidden) return;
  box.append(`Saved copy from ${at.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}: comments and commits since then are not shown. `);
  const a = el('a', null, 'Sign in');
  a.href = signinUrl();
  box.append(a, ' to read it live and comment.');
}

// A single commit: its message, who made it, and its parent (what the diff is against). Commit comments only.
function renderCommitHeader(p) {
  document.title = `${p.title} · ${p.owner}/${p.repo}@${p.sha.slice(0, 7)} · Rico`;
  $('#pr-title').textContent = p.title;
  $('#pr-num').textContent = p.sha.slice(0, 7);
  const badge = $('#pr-state');
  badge.className = 'State State--commit';
  badge.innerHTML = `${icon('git-commit')} Commit`;
  const meta = $('#pr-meta');
  meta.textContent = '';
  const ref = (sha) => { const a = el('a', 'commit-ref', sha.slice(0, 7)); a.href = `${new URL(p.url).origin}/${p.owner}/${p.repo}/commit/${sha}`; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; };
  const msg = commitMessageParts(p.message);
  const person = (login, avatar) => { const s = el('span', 'person'); s.append(avatarEl(login, avatar), el('b', null, login)); return s; };
  meta.append(person(p.author || p.authorName || 'someone', p.authorAvatar));
  if (msg.coAuthors.length) meta.append(` and ${msg.coAuthors.map((c) => c.name).join(', ')}`);
  meta.append(` authored${p.createdAt ? ' ' + ago(p.createdAt) : ''}`);
  const differs = p.committer && p.committer !== p.author && p.committerName !== p.authorName;
  if (differs) meta.append(' and ', person(p.committer, p.committerAvatar), ` committed${p.committedAt ? ' ' + ago(p.committedAt) : ''}`);
  if (p.verified) { const v = el('span', 'Label Label--success', 'Verified'); v.title = 'GitHub verified this commit’s signature'; meta.append(' ', v); }
  meta.append(' · ', ref(p.sha));
  const copy = el('button', 'btn-link copy');
  copy.type = 'button'; copy.title = 'Copy the full SHA'; copy.setAttribute('aria-label', 'Copy the full SHA');
  copy.innerHTML = icon('copy');
  copy.addEventListener('click', () => navigator.clipboard?.writeText(p.sha).catch(() => {}));
  meta.append(copy);
  if (p.branch) { // opened from a branch: the address bar pins this commit and keeps following the branch
    const b = el('a', 'commit-ref', p.branch);
    b.href = `${new URL(p.url).origin}/${p.owner}/${p.repo}/tree/${p.branch.split('/').map(encodeURIComponent).join('/')}`;
    b.target = '_blank'; b.rel = 'noopener noreferrer';
    meta.append(' · on ', b, ' ');
    const latest = el('button', 'btn btn-sm', 'Check for newer');
    latest.type = 'button';
    latest.id = 'branch-latest';
    latest.title = `Look for a newer commit on ${p.branch}`;
    latest.addEventListener('click', async () => {
      if (state.stale) return goLatest();
      latest.disabled = true; latest.textContent = 'Checking…';
      await refreshComments(true);
      latest.disabled = false;
      latest.textContent = state.stale ? 'Go to latest' : 'Up to date';
      if (!state.stale) setTimeout(() => { if (latest.isConnected && !state.stale) latest.textContent = 'Check for newer'; }, 2500);
    });
    meta.append(latest);
  }
  // the rest of the message, as GitHub shows it under the title (trailers like Co-authored-by sit in the line above)
  const info = $('#commit-info');
  info.textContent = '';
  if (msg.body) info.append(el('pre', 'commit-body', msg.body));
  const extra = msg.trailers.filter((t) => !/^co-authored-by$/i.test(t.key));
  if (extra.length) info.append(el('div', 'commit-trailers', extra.map((t) => `${t.key}: ${t.value}`).join('\n')));
  info.hidden = !info.childNodes.length;
  if (p.parents?.length) meta.append(` · ${p.parents.length > 1 ? 'parents' : 'parent'} `, ...p.parents.flatMap((s, i) => (i ? [' + ', ref(s)] : [ref(s)])));
  else meta.append(' · no parent (the first commit)');
  // Say plainly where comments go: on the commit page, not in a pull request's conversation (GitHub keeps them apart too)
  const note = $('#commit-note');
  note.textContent = '';
  note.append(el('span', 'cn-icon'), el('b', null, p.branch ? `You are reviewing the latest commit on ${p.branch}, not the whole branch.` : 'You are reviewing a single commit.'), ` Comments here are commit comments: they appear on the commit’s own page on GitHub, not in any pull request, and each sits on one line. No reviews, suggestions or resolving.`);
  note.querySelector('.cn-icon').innerHTML = icon('git-commit');
  if (p.pulls?.length) {
    const line = el('div', 'cn-prs');
    line.append(`This commit is in ${p.pulls.length === 1 ? 'a pull request' : 'pull requests'}; to comment in the review, open `);
    p.pulls.forEach((pr, i) => {
      if (i) line.append(', ');
      const link = el('a', null, `#${pr.number} ${pr.title}`);
      link.href = prPath({ owner: p.owner, repo: p.repo, number: pr.number });
      link.title = `Review pull request #${pr.number} in Rico (${pr.state})`;
      line.append(link);
    });
    line.append('.');
    note.append(line);
  }
  $('#c-kind').innerHTML = `${icon('git-commit')} Commit comment on <code>${esc(p.sha.slice(0, 7))}</code>`;
  const nav = $('#tabs');
  nav.textContent = '';
  const a = el('a');
  a.innerHTML = `${icon('git-commit')}<span>On GitHub</span>`;
  if (p.commitComments) a.append(Object.assign(el('span', 'Counter'), { textContent: String(p.commitComments) }));
  a.href = p.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
  const files = el('a');
  files.innerHTML = `${icon('diff')}<span>Files changed</span>`;
  files.append(Object.assign(el('span', 'Counter'), { textContent: String(p.changedFiles) }));
  files.setAttribute('aria-current', 'page');
  nav.append(files, a);
  $('#totals').innerHTML = `<b>${p.changedFiles}</b> changed file${p.changedFiles === 1 ? '' : 's'} &nbsp;<span class="add">+${p.additions}</span> <span class="del">−${p.deletions}</span>`;
}

// A branch read as a book: the repository and branch, as GitHub's code page heads them, and the commit it is read at (its change is
// a click away: the commit's own page in Rico). The toolbar has the page's path (renderBookPath).
function renderBookHeader(p) {
  $('#commit-note').hidden = true;
  $('#commit-info').hidden = true;
  $('#pr-title').textContent = `${p.owner}/${p.repo}`;
  $('#pr-num').textContent = '';
  const badge = $('#pr-state');
  badge.className = 'State State--branch';
  badge.innerHTML = `${icon('git-branch')} ${esc(p.branch)}`;
  badge.title = `The branch ${p.branch}, as it is at its latest commit`;
  const meta = $('#pr-meta');
  meta.textContent = '';
  const who = el('span', 'person');
  who.append(avatarEl(p.author || p.authorName || 'someone', p.authorAvatar), el('b', null, p.author || p.authorName || 'someone'));
  const c = el('a', 'book-commit', p.title);
  c.href = commitPath(p) + '?' + new URLSearchParams({ branch: p.branch });
  c.title = `The latest commit on ${p.branch}: open what it changed`;
  const sha = el('a', 'commit-ref', p.sha.slice(0, 7));
  sha.href = c.href;
  meta.append(who, ' ', c, ' · ', sha, ...(p.createdAt ? [' · ', ago(p.createdAt)] : []));
  const nav = $('#tabs');
  nav.textContent = '';
  const docs = el('a');
  docs.innerHTML = `${icon('book')}<span>Documents</span>`;
  docs.setAttribute('aria-current', 'page');
  const gh = el('a');
  gh.innerHTML = `${icon('mark-github')}<span>On GitHub</span>`;
  gh.id = 'book-github';
  gh.target = '_blank'; gh.rel = 'noopener noreferrer';
  nav.append(docs, gh);
  renderBookPath();
}
/** The toolbar's path to the page, as GitHub's: repo / folder / file, each part a link to that folder. */
function renderBookPath() {
  const p = state.pr;
  const pg = state.book;
  const box = $('#totals');
  box.textContent = '';
  if (!p?.book || !pg) return;
  const nav = el('nav', 'book-path');
  nav.setAttribute('aria-label', 'Folder');
  const parts = (pg.file || pg.dir).split('/').filter(Boolean);
  const link = (text, dir) => { const a = el('a', null, text); a.href = bookPath(p, { dir }); return a; };
  nav.append(parts.length ? link(p.repo, '') : el('b', null, p.repo));
  parts.forEach((x, i) => nav.append(el('span', 'sep', '/'), i < parts.length - 1 ? link(x, parts.slice(0, i + 1).join('/')) : el('b', null, x)));
  box.append(nav);
  const gh = $('#book-github');
  if (gh) gh.href = `${new URL(p.url).origin}/${p.owner}/${p.repo}/${pg.file ? 'blob' : 'tree'}/${[p.branch, ...parts].map(encodeURIComponent).join('/')}`;
  document.title = `${pg.file || (pg.dir ? pg.dir + '/' : p.repo)} · ${p.owner}/${p.repo} at ${p.branch} · Rico`;
}

// ----- file tree (all changed files; markdown ones open here, the rest link to GitHub) -----
/** What the file tree counts for a file: every card beside it, so its threads and the pull request comments placed there. -> [n, title] */
function fileCount(path) {
  const threads = [...state.threads, ...state.leftThreads].filter((t) => t.path === path).length; // those on removed text too
  // A pull request comment is placed when its file is drawn. Before that, the file its header names is where it will go
  // (one that only quotes, with no header, is counted once the file has been opened).
  const placed = views.get(path)?.loaded ? [...state.placed.values()].filter((p) => p === path).length : state.prThreads.filter((t) => parseQuote(t.msgs[0]?.body).path === path).length;
  const say = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;
  return [threads + placed, [threads ? say(threads, 'thread') : '', placed ? `${say(placed, 'comment')} on the ${where()}` : ''].filter(Boolean).join(', ')];
}
function renderFiles() {
  const nav = $('#files');
  nav.textContent = '';
  const p = state.pr;
  if (!p) return;
  const steps = flowOn() && state.treeMode === 'steps';
  $('#tree-mode').hidden = !flowOn();
  for (const b of $('#tree-mode').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.tree === state.treeMode));
  if (steps) { renderOthers(); return renderSteps(nav); }
  const all = p.allFiles || p.files;
  const reviewable = new Set(p.files.map((f) => f.filename));
  const filter = $('#tree-filter').value.trim().toLowerCase();
  const matches = (n) => (n.type === 'file' ? n.path.toLowerCase().includes(filter) : n.children.some(matches));
  const viewedN = p.files.filter((f) => state.viewed.has(f.filename)).length;
  $('#viewed-count').textContent = p.files.length ? `${viewedN} / ${p.files.length} documents viewed` : '';
  const walk = (nodes, depth) => {
    for (const n of nodes) {
      if (filter && !matches(n)) continue;
      if (n.type === 'dir') {
        const open = filter || !state.closedDirs.has(n.path);
        const row = el('div', 'tree-dir');
        row.style.setProperty('--depth', depth);
        row.tabIndex = 0;
        row.setAttribute('role', 'button');
        row.setAttribute('aria-expanded', String(!!open));
        row.innerHTML = `${icon(open ? 'chevron-down' : 'chevron-right')}${icon(open ? 'file-directory-open-fill' : 'file-directory-fill', { cls: 'fold' })}<span class="nm">${esc(n.name)}</span>`;
        const toggle = () => { if (state.closedDirs.has(n.path)) state.closedDirs.delete(n.path); else state.closedDirs.add(n.path); renderFiles(); };
        row.addEventListener('click', toggle);
        row.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
        nav.append(row);
        if (open) walk(n.children, depth + 1);
        continue;
      }
      const f = n.file;
      const stIcon = { added: 'diff-added', removed: 'diff-removed', renamed: 'diff-renamed' }[f.status] || 'diff-modified';
      const stCls = { added: 'st-added', removed: 'st-removed', renamed: 'st-renamed' }[f.status] || 'st-modified';
      const [count, countTitle] = fileCount(n.path);
      const inner = `${icon(stIcon, { cls: stCls })}<span class="nm" title="${esc(n.path)}">${esc(n.name)}</span>`
        + (state.viewed.has(n.path) ? `<span class="tick" title="Viewed">${icon('check')}</span>` : state.dismissed.has(n.path) ? `<span class="tick changed" title="Viewed before, but changed since" aria-label="Changed since you viewed it">●</span>` : '')
        + (count ? `<span class="Counter" title="${countTitle}">${count}</span>` : '');
      let row;
      if (reviewable.has(n.path)) {
        row = el('button', 'tree-file');
        row.type = 'button';
        row.dataset.path = n.path;
        if (cur && cur.file.filename === n.path) row.setAttribute('aria-current', 'true');
        row.addEventListener('click', () => openFile(n.path));
      } else { // not a document Rico draws (or deleted): GitHub is the place to review it
        row = el('a', 'tree-file dim');
        const filesUrl = p.kind === 'commit' ? p.url : `${p.url}/files`;
        row.href = filesUrl;
        row.target = '_blank';
        row.rel = 'noopener noreferrer';
        row.title = 'Not reviewable in Rico: opens on GitHub';
        diffAnchor(n.path).then((h) => { row.href = `${filesUrl}#${h}`; }).catch(() => {});
      }
      row.style.setProperty('--depth', depth);
      row.innerHTML = inner;
      nav.append(row);
    }
  };
  walk(buildFileTree(all), 0);
  renderOthers();
}

// ----- file cards -----
function buildCards() {
  const host = $('#cards');
  host.textContent = '';
  views.clear();
  dropDocCss(); // (the documents' stylesheets go with them: the new views make their own)
  cur = null; doc = null; margin = null;
  hideComposer();
  for (const f of orderedFiles()) {
    const v = makeView(f);
    views.set(f.filename, v);
    host.append(v.card);
  }
}

function makeView(f) {
  const card = el('section', 'file-card');
  card.dataset.path = f.filename;
  const slash = f.filename.lastIndexOf('/');
  const head = el('header', 'file-header');
  const chev = el('button', 'chev');
  chev.type = 'button';
  chev.innerHTML = icon('chevron-down');
  chev.setAttribute('aria-label', 'Collapse file');
  chev.setAttribute('aria-expanded', 'true');
  const name = el('div', 'fname');
  name.innerHTML = `${esc(f.filename.slice(0, slash + 1))}<b>${esc(f.filename.slice(slash + 1))}</b>`;
  const copy = el('button', 'btn-link copy');
  copy.type = 'button';
  copy.title = 'Copy path';
  copy.setAttribute('aria-label', 'Copy path');
  copy.innerHTML = icon('copy');
  copy.addEventListener('click', () => { navigator.clipboard?.writeText(f.filename).catch(() => {}); });
  const stat = el('span', 'diffstat');
  if (f.ref) stat.innerHTML = state.pr.book ? '' : `<span class="badge ref" title="${isCommit() ? 'This commit does not change this file: it is as it was at this commit, to read beside the change.' : 'This pull request does not change this file: it is as it is at the head, to read beside the changes.'}">Unchanged</span>`; // (a book's documents are all unchanged: no badge says so)
  else stat.innerHTML = `<span class="add">+${f.additions}</span><span class="del">−${f.deletions}</span><span class="sqs">${[...statBlocks(f.additions, f.deletions)].map((c) => `<i class="sq ${c === 'n' ? '' : c}"></i>`).join('')}</span>`;
  const seg = el('div', 'seg');
  seg.setAttribute('role', 'group');
  seg.setAttribute('aria-label', 'Display');
  // Icons, as on GitHub's own file header, and its two where it has them: <> for the source diff first, the document for the rich
  // diff last. Between them is ours: the open book, the file to read. Each has its name for a screen reader, and a tooltip worded as
  // GitHub's are and under the button as GitHub's is. The tooltip is for a pointer or the keyboard (data-tip-hover): a tap on one of
  // these is its action, and leaves nothing over the header.
  const mk = (ico, name, tip, mode, pressed) => { const b = tipped(el('button'), tip); b.type = 'button'; b.dataset.mode = mode; b.dataset.tipHover = ''; b.dataset.tipAt = 'below'; b.innerHTML = icon(ico); b.setAttribute('aria-label', name); b.setAttribute('aria-pressed', String(pressed)); return b; };
  const source = mk('code', 'Source diff', 'Display the source diff', 'source', false);
  // The reading view is the rich diff with no change marks in it, for reading and commenting; a file with nothing to mark has no use for it
  const clean = mk('book', 'Reading view', 'Display the file without the change marks', 'clean', false);
  const rich = mk('file', 'Rich diff', 'Display the rich diff', 'rendered', true);
  seg.append(...(f.ref ? [] : [source]), ...(f.ref || f.status === 'added' || f.status === 'removed' ? [] : [clean]), rich);
  seg.hidden = !!f.ref; // (a file with no diff has one way to be drawn: no switch)
  const viewed = el('label', 'viewed');
  const vcb = el('input');
  vcb.type = 'checkbox';
  vcb.checked = state.viewed.has(f.filename);
  viewed.append(vcb, ' Viewed');
  viewed.hidden = !!f.ref;
  // GitHub's "Comment on this file": a file-level review thread, about the file as a whole rather than any text in it
  const fc = el('button', 'fcomment');
  fc.type = 'button';
  fc.innerHTML = icon('comment');
  const noFile = isCommit() ? 'A commit has no file comments: comment on a line, or on the commit.' : '';
  fc.hidden = !!f.ref; // (not part of the change: no file comment, and nothing to say why on every card)
  fc.disabled = !!noFile;
  fc.title = noFile || 'Comment on this file';
  fc.setAttribute('aria-label', noFile ? 'Comment on this file (not available)' : 'Comment on this file');
  head.append(chev, name, copy, stat, seg, viewed, fc);

  const v = {
    file: f, fmt: formatOf(f.filename) || 'markdown', card, lines: [], diff: { hunks: [], added: new Set() }, rows: [], loaded: false, loading: null, mode: 'rendered', marginItems: [],
    doc: el('div', { html: 'rico-doc html-doc', notebook: 'rico-doc markdown-body nb-doc' }[formatOf(f.filename)] || 'rico-doc markdown-body'), margin: el('div', 'rico-margin'), src: el('div', 'rico-src'), // (an HTML page brings its own CSS: not GitHub's markdown CSS)
  };
  v.track = el('div', 'rico-track'); // the cards; in synced mode this slides inside the sticky margin
  v.margin.append(v.track);
  v.up = el('button', 'cnt up'); v.down = el('button', 'cnt down'); // "▲ 3 above" / "▼ 8 below": threads outside the visible margin
  for (const b of [v.up, v.down]) { b.type = 'button'; b.hidden = true; }
  v.margin.append(v.up, v.down);
  v.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); // ribbons tying each card to its text
  v.svg.setAttribute('class', 'rico-ribbons');
  v.svg.setAttribute('aria-hidden', 'true');
  const body = el('div', 'file-body');
  body.append(v.doc, v.margin, v.svg);
  const more = el('button', 'btn load-more', 'Load file');
  more.type = 'button';
  more.addEventListener('click', () => openFile(f.filename));
  v.doc.append(more);
  v.vcb = vcb;
  v.chev = chev;
  v.next = el('div', 'file-next'); // spec review: on to the next artifact
  v.next.hidden = true;
  card.append(head, body, v.src, v.next);
  card.classList.toggle('collapsed', vcb.checked || !!f.ref);
  if (f.ref) chev.setAttribute('aria-expanded', 'false');
  chev.addEventListener('click', () => { const c = card.classList.toggle('collapsed'); chev.setAttribute('aria-expanded', String(!c)); if (!c) openFile(f.filename); });
  vcb.addEventListener('change', () => setViewed(f.filename, vcb.checked));
  fc.addEventListener('click', () => startFileComment(v));
  seg.addEventListener('click', (e) => { const b = e.target.closest('button[data-mode]'); if (b) setMode(v, b.dataset.mode); });
  nearCards?.observe(card);
  return v;
}

// Only the first few files are fetched up front. The rest used to wait for a "Load file" click each; now a file loads when
// the reader scrolls near it. One at a time: a loaded card grows and pushes the ones below it away again.
const NEAR = 600;
const isNear = (card) => { const r = card.getBoundingClientRect(); return r.height > 0 && r.bottom > -NEAR && r.top < innerHeight + NEAR; };
let nearBusy = false;
async function loadNear() {
  if (nearBusy) return;
  nearBusy = true;
  try {
    for (;;) {
      if ([...views.values()].some((x) => x.loading)) break; // the first files are still coming in, and every card is still short: wait for the page to take shape
      const v = [...views.values()].find((x) => !x.loaded && !x.loading && !x.nearFailed && !x.card.classList.contains('collapsed') && isNear(x.card));
      if (!v) break;
      try { await loadView(v); } catch (e) { v.nearFailed = true; status(e.message, true); } // the "Load file" button stays, to try again
    }
  } finally { nearBusy = false; }
}
const nearCards = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) loadNear(); }, { rootMargin: `${NEAR}px 0px` }) : null;

// Point the shared selection / anchoring code at one file. `#doc` / `#margin` mark the active ones.
function use(v) {
  if (!v) return;
  if (cur && cur !== v) { cur.doc.removeAttribute('id'); cur.margin.removeAttribute('id'); }
  cur = v;
  v.doc.id = 'doc';
  v.margin.id = 'margin';
  state.file = v.file;
  state.lines = v.lines;
  state.diff = v.diff;
  doc = v.doc;
  margin = v.margin;
  marginItems = v.marginItems;
}
function withView(v, fn) {
  const prev = cur;
  use(v);
  try { return fn(); } finally { if (prev) use(prev); }
}
// Is this element drawn? A size does not say: see foldOf.
const isShown = (e) => (e.checkVisibility ? e.checkVisibility() : true);
const viewOfNode = (n) => {
  const e = n && (n.nodeType === 1 ? n : n.parentElement);
  const c = e && e.closest && e.closest('.file-card');
  return c ? views.get(c.dataset.path) || null : null;
};
const afterChange = () => { renderPanel(); renderFiles(); };
const refreshView = (v) => { if (v.mode === 'source') renderSource(v); else withView(v, renderMargin); afterChange(); };
const refreshAll = () => { for (const v of views.values()) if (v.loaded) { if (v.mode === 'source') renderSource(v); else withView(v, paintBlocks); } afterChange(); };
// The lines a link points at (?lines=): their blocks carry a mark for as long as the link is the page's address.
// Shown as soon as their file is drawn, and once more when the rest of the page has loaded, unless the reader has taken over
// by then (scrolled, typed, pressed): from then on the mark stays, but the page is theirs. (Comparing scroll positions cannot
// tell: files loading above move the page too.)
function showLinked() {
  const l = state.linked;
  const v = l && views.get(l.path);
  if (!v?.loaded || v.mode !== 'rendered' || v.card.classList.contains('collapsed')) return;
  if (l.moved) return;
  const first = v.doc.querySelector('[data-l].linked');
  if (first) first.scrollIntoView({ block: 'center' });
  else revealLines(l.path, l.from, l.to);
}
for (const type of ['wheel', 'touchstart', 'keydown', 'pointerdown']) window.addEventListener(type, () => { if (state.linked) state.linked.moved = true; }, { capture: true, passive: true });
const scrollToCard = (path) => views.get(path)?.card.scrollIntoView({ block: 'start' });

async function loadView(v) {
  if (v.loaded) return;
  if (!v.loading) {
    v.loading = (async () => {
      const q = new URLSearchParams({ owner: state.pr.owner, repo: state.pr.repo, path: v.file.filename, ref: state.pr.headSha });
      v.diff = parsePatch(v.file.patch);
      v.rows = parsePatchRows(v.file.patch);
      // removed blocks are drawn from the old version: asked for alongside the new one, not after it
      const q2 = new URLSearchParams({ owner: state.pr.owner, repo: state.pr.repo, path: v.file.previous || v.file.filename, ref: state.pr.baseSha || '' });
      const oldP = state.pr.baseSha && v.file.status !== 'added' && v.rows.some((r) => r.type === 'del') // (an added file can have removed rows: see loadPr)
        ? api('/api/file?' + q2).catch(() => null) // a bonus: without the old file the Source diff still shows removals
        : null;
      const text = await api('/api/file?' + q);
      v.lines = text.split(/\r?\n/);
      v.oldText = await oldP;
      v.oldLines = v.oldText == null ? null : v.oldText.split(/\r?\n/);
      await Promise.all([prepareHtml(v, text, v.file.filename, state.pr.headSha), prepareHtml(v, v.oldText, v.file.previous || v.file.filename, state.pr.baseSha)]);
      v.doc.textContent = '';
      v.text = text;
      v.loaded = true;
      withView(v, () => renderDoc(text));
      afterViewLoad(v);
      // (a file that grows or shrinks moves everything below it, and a hidden one hides its links: the link box follows, or goes)
      new ResizeObserver(() => { cancelAnimationFrame(v.raf); v.raf = requestAnimationFrame(() => { withView(v, layoutMargin); placeLinkPop(); }); }).observe(v.doc);
    })().finally(() => { v.loading = null; setTimeout(loadNear); }); // cards that came near while this one loaded have waited for it
  }
  await v.loading;
}

/** In a review flow: keep the step if it is about this file, else the file's own step; a list step gives way to the file. */
function stepToFile(filename) {
  const fl = state.flow;
  if (!fl?.on) return;
  const here = fl.steps.find((x) => x.id === fl.curId);
  if (!here || here.path !== filename) { const st = stepForPath(fl.steps, filename, null); if (st) { fl.curId = st.id; fl.opened.add(st.id); } }
}
async function openFile(filename) {
  const v = views.get(filename);
  if (!v) return;
  hideComposer();
  stepToFile(filename);
  v.card.classList.remove('collapsed');
  if (!v.loaded) {
    status('Loading file…');
    try { await loadView(v); } catch (e) { status(e.message, true); return; }
    status('');
  }
  use(v);
  syncUrl(filename);
  scrollToCard(filename);
  renderFiles();
  renderSpecBar();
  renderFlowPanel();
}

// ----- keeping the reader's place when a card is drawn another way -----
// The rendered document is the whole file and the source diff only its hunks, so the same line sits thousands of pixels apart
// in the two. The first line showing under the card's sticky header is found before the switch and scrolled back to where
// it was afterwards. -> {y, side, line} | null (the card is not on screen)
function readingAnchor(v, newOnly = false) {
  if (!v.loaded) return null;
  const card = v.card.getBoundingClientRect();
  const top = Math.max(0, v.card.querySelector('.file-header').getBoundingClientRect().bottom);
  if (!card.height || card.bottom <= top || card.top >= innerHeight) return null;
  // The first one that starts under the header: it is whole on screen in both views, so it comes back to the pixel. One cut
  // by the header (or a blank source line, which belongs to no block) is used only when nothing else is showing.
  const pick = (els, of, weak = () => false) => {
    let part = null;
    for (const e of els) {
      const r = e.getBoundingClientRect();
      if (!r.height || r.bottom <= top + 1 || !isShown(e)) continue;
      if (r.top >= innerHeight) break;
      if (r.top >= top - 1 && !weak(e)) return of(e, r);
      part = part || of(e, r);
    }
    return part;
  };
  if (v.mode === 'source') {
    const side = (tr) => (tr.dataset.new ? 'RIGHT' : 'LEFT');
    const line = (tr) => Number(tr.dataset.new || tr.dataset.old);
    const blank = (tr) => !String((side(tr) === 'RIGHT' ? v.lines : v.oldLines)?.[line(tr) - 1] ?? 'x').trim();
    return pick(v.srcRows || [], (tr, r) => ({ y: r.top, side: side(tr), line: line(tr) }), blank);
  }
  // (newOnly: the view being switched to draws no removed blocks, so one of those cannot be the line to come back to)
  return withView(v, () => pick(leafBlocks(v.doc).filter((e) => !newOnly || !isRemoved(e)), (e, r) => ({ y: r.top, side: isRemoved(e) ? 'LEFT' : 'RIGHT', line: blockLines(e).s })));
}
function restoreAnchor(v, a) {
  if (!a) return;
  let target;
  if (v.mode === 'source') {
    const rows = v.srcRows || [];
    target = rows.find((tr) => Number(a.side === 'LEFT' ? tr.dataset.old : tr.dataset.new) >= a.line) || rows[rows.length - 1]; // a line outside every hunk: the next one that is in the diff
  } else {
    let { side, line } = a;
    if (side === 'LEFT' && v.clean) { // a removed line, coming from the source view: the clean view has the line that follows it
      const i = v.rows.findIndex((r) => r.old >= line);
      const next = i < 0 ? null : v.rows.slice(i).find((r) => r.new);
      if (next) { side = 'RIGHT'; line = next.new; }
    }
    target = withView(v, () => {
      const leaves = leafBlocks(v.doc).filter((e) => isRemoved(e) === (side === 'LEFT'));
      return leaves.find((e) => blockLines(e).e >= line) || leaves[leaves.length - 1];
    });
  }
  if (target) window.scrollBy(0, target.getBoundingClientRect().top - a.y);
}
const topCardView = () => { // the first card on screen, in page order
  for (const c of document.querySelectorAll('#cards .file-card')) { const v = views.get(c.dataset.path); if (v && readingAnchor(v)) return v; }
  return null;
};

// The three displays of a file: 'rendered' (with the change marks), 'clean' (rendered, with none: v.clean) and 'source'.
// Clean is the rendered view in everything but what renderRemoved draws, so v.mode stays 'rendered' for it.
const modeOf = (v) => (v.mode === 'source' ? 'source' : v.clean ? 'clean' : 'rendered');
function setMode(v, mode) {
  hideComposer();
  if (linkPop && v.card.contains(linkPop.a)) closeLinkPop(); // the document it points into is redrawn or hidden
  const from = modeOf(v);
  const here = from !== mode ? readingAnchor(v, mode === 'clean') : null;
  // Straight back without scrolling: the very line that was there before the first switch, even one the diff does not show
  // (the source view could only keep the next changed line in its place).
  const at = here && v.cameFrom && v.cameFrom.mode === mode && Math.abs(scrollY - v.cameFrom.y) < 2 ? v.cameFrom.at : here;
  v.mode = mode === 'source' ? 'source' : 'rendered';
  v.card.classList.toggle('src', mode === 'source');
  for (const b of v.card.querySelectorAll('.seg button')) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
  if (mode === 'source') renderSource(v);
  else if (!!v.clean !== (mode === 'clean')) { // with or without the marks: the document is drawn again (the source view leaves it as it was)
    v.clean = mode === 'clean';
    v.card.classList.toggle('clean', v.clean);
    if (v.loaded) { v.doc.textContent = ''; withView(v, () => renderDoc(v.text)); }
  } else withView(v, layoutMargin);
  restoreAnchor(v, at);
  v.cameFrom = here ? { mode: from, at: here, y: scrollY } : null;
}
// ----- source diff view -----
// One source line, coloured as its format's source (a diagram file's language highlight.js may not know: plain)
const srcLine = (text, lang) => {
  try { if (window.hljs && lang && window.hljs.getLanguage(lang)) return window.hljs.highlight(text, { language: lang, ignoreIllegals: true }).value; } catch { /* plain */ }
  return esc(text);
};

function renderSource(v) {
  const wrap = v.src;
  wrap.textContent = '';
  if (!v.rows.length) {
    wrap.append(el('div', 'src-empty', v.file.status === 'renamed' ? 'File renamed without changes.' : 'No textual diff is available for this file.'));
    return;
  }
  withView(v, () => {
    const path = v.file.filename;
    const all = [...state.threads, ...state.leftThreads].filter((t) => t.path === path);
    const placed = new Set();
    const table = el('table', 'diff-table');
    const tb = el('tbody');
    const cols = el('colgroup'); // explicit widths: the first row is a one-cell hunk header, which would otherwise split the columns evenly
    for (const w of [56, 56, 22, 0]) { const c = el('col'); if (w) c.style.width = `${w}px`; cols.append(c); }
    table.append(cols, tb);
    v.srcRows = [];
    const threadRow = (cards) => {
      const tr = el('tr', 'thread-row');
      const td = el('td');
      td.colSpan = 4;
      td.append(...cards);
      tr.append(td);
      return tr;
    };
    const numCell = (side, line, plus) => {
      const td = el('td', 'd-num');
      td.dataset.side = side;
      if (line != null) {
        td.dataset.line = line;
        td.append(String(line));
        if (plus) {
          const b = el('button', 'd-plus', '+');
          b.type = 'button';
          b.setAttribute('aria-label', `Add a comment to ${side === 'LEFT' ? 'removed ' : ''}line ${line}`);
          td.append(b);
        }
      }
      return td;
    };
    for (const r of v.rows) {
      if (r.type === 'hunk') {
        const tr = el('tr', 'd-hunk');
        const td = el('td');
        td.colSpan = 4;
        td.textContent = r.text;
        tr.append(td);
        tb.append(tr);
        continue;
      }
      if (r.type === 'meta') { const tr = el('tr', 'd-meta'); const td = el('td'); td.colSpan = 4; td.textContent = r.text; tr.append(td); tb.append(tr); continue; }
      const tr = el('tr', `d-row d-${r.type}`);
      tr.dataset.old = r.old ?? '';
      tr.dataset.new = r.new ?? '';
      const mark = el('td', 'd-mark', r.type === 'add' ? '+' : r.type === 'del' ? '−' : '');
      const code = el('td', 'd-code');
      code.innerHTML = srcLine(r.text, docOf(v).srcLang);
      tr.append(numCell('LEFT', r.old, r.type === 'del'), numCell('RIGHT', r.new, r.type !== 'del'), mark, code);
      tb.append(tr);
      v.srcRows.push(tr);
      // existing threads and pending comments sit directly under the line they are about
      const side = r.type === 'del' ? 'LEFT' : 'RIGHT';
      const line = side === 'LEFT' ? r.old : r.new;
      const here = all.filter((t) => !t.outdated && !t.fileLevel && t.side === side && t.end === line);
      // context lines exist on both sides: a LEFT thread on a context line sits under it too
      const ctxLeft = r.type === 'ctx' ? all.filter((t) => !t.outdated && t.side === 'LEFT' && t.end === r.old) : [];
      const cards = [...here, ...ctxLeft].map((t) => { placed.add(t.id); return threadCard(t); });
      if (cards.length) tb.append(threadRow(cards));
    }
    const fileLevel = all.filter((t) => t.fileLevel && !placed.has(t.id));
    if (fileLevel.length) { // comments on the file, not on lines (GitHub's subject_type "file"): under the last row, apart from outdated ones
      const note = el('div', 'src-note', `${fileLevel.length} thread${fileLevel.length > 1 ? 's' : ''} on this file`);
      tb.append(threadRow([note, ...fileLevel.map((t) => { placed.add(t.id); return threadCard(t); })]));
    }
    const rest = all.filter((t) => !placed.has(t.id));
    if (rest.length) { // outdated threads: GitHub files them away from the lines they used to be on
      const note = el('div', 'src-note', `${rest.length} outdated thread${rest.length > 1 ? 's' : ''} (their lines have since changed)`);
      tb.append(threadRow([note, ...rest.map((t) => threadCard(t))]));
    }
    wrap.append(table);
    v.srcHunks = patchHunkRanges(v.rows);
  });
}

// Click a line's "+" (or its number) to comment on it; shift-click another line on the same side
// to extend to a range, in the same hunk or a later one (GitHub takes both, as long as each end is a line of the diff).
function onLineClick(v, cell, shift) {
  if (state.pending && $('#c-body').value.trim()) return;
  const side = cell.dataset.side;
  const line = Number(cell.dataset.line);
  if (!line) return;
  let start = line;
  let end = line;
  if (shift && v.srcAnchor && v.srcAnchor.side === side) {
    start = Math.min(v.srcAnchor.line, line);
    end = Math.max(v.srcAnchor.line, line);
  } else v.srcAnchor = { side, line };
  const numOf = (tr) => Number(side === 'LEFT' ? tr.dataset.old : tr.dataset.new); // '' (no number on this side) becomes 0
  const rows = v.srcRows.filter((tr) => numOf(tr) >= start && numOf(tr) <= end);
  // one piece of the quote per hunk: the lines between two hunks are not on this page, so nothing is made up for them
  const hunkOf = (tr) => (v.srcHunks || []).findIndex((h) => { const r = side === 'LEFT' ? h.left : h.right; return r && numOf(tr) >= r.start && numOf(tr) <= r.end; });
  const parts = new Map();
  for (const tr of rows) { const k = hunkOf(tr); parts.set(k, [...(parts.get(k) || []), tr.querySelector('.d-code').textContent]); }
  const segments = [...parts.values()].map((ls) => ({ kind: 'code', lang: '', text: ls.join('\n') }));
  const text = plainQuote(segments);
  const range = document.createRange();
  range.selectNodeContents(rows[rows.length - 1]);
  const rect = rows[0].getBoundingClientRect();
  const last = rows[rows.length - 1].getBoundingClientRect();
  showComposer({
    start, end, side, quote: text, segments, quoteMd: formatQuote(segments), anchor: { start, end, exact: true, hunks: parts.size },
    includeDefault: parts.size > 1, // GitHub already shows these lines, but of a range across hunks only those of its last hunk
    range, rows, view: v, about: '',
    rect: { left: rect.left, right: last.right, top: rect.top, bottom: last.bottom, width: last.right - rect.left, height: last.bottom - rect.top },
  });
}



// ---------- rendering the document ----------
// Removed blocks (GitHub's red blocks) are drawn from the OLD file, so their data-l is in old line numbers.
const isRemoved = (el) => !!(el && el.closest && el.closest('.rm'));
const linesOf = (el) => (isRemoved(el) ? (cur && cur.oldLines) || [] : state.lines);
const blockLines = (el) => {
  const [a, b] = el.dataset.l.split('-').map(Number);
  return trimBlock(linesOf(el), a, b);
};
const overlaps = (b, s, e) => b.s <= e && b.e >= s;
const leafBlocks = (root) => [...root.querySelectorAll('[data-l]')].filter((e) => !e.querySelector('[data-l]'));
// What a comment can be about, in page order: the leaves, and for a folded section its summary. The section's own lines
// (<details>, <summary>) are no leaf, since what is folded away has blocks of its own, but they are drawn: as the summary.
const textBlocks = (root) => [...root.querySelectorAll('[data-l]')].map((e) => (!e.querySelector('[data-l]') ? e : e.tagName === 'DETAILS' ? e.querySelector(':scope > summary') : null)).filter(Boolean);
// What a quote is made of: those, and a list item that holds a nested list, for the words of its own (they come before that list).
// Only for quoting: a thread on a nested item's line is on that item, not also on the item it is in, whose lines cover it.
const ownWords = (li) => { for (let n = li.firstChild; n; n = n.nextSibling) { if (n.nodeType === 1 && (n.dataset.l || n.querySelector('[data-l]'))) return false; if (/\S/.test(n.textContent)) return true; } return false; };
const quoteBlocks = (root) => [...root.querySelectorAll('[data-l]')].map((e) => (!e.querySelector('[data-l]') ? e : e.tagName === 'DETAILS' ? e.querySelector(':scope > summary') : e.tagName === 'LI' && ownWords(e) ? e : null)).filter(Boolean);
const linesEl = (e) => (e.dataset.l ? e : e.parentElement); // a summary's lines are written on its <details>

// Put the blocks that were removed back where they were, in red, like GitHub's rich diff; then mark the lines code blocks gained.
function renderRemoved(v) {
  v.goneAt = null; // (it names blocks of the document that was just replaced)
  const paired = new Set(); // new blocks compared with the block they replaced
  drawRemoved(v, paired);
  // (apart from the removals: a file that only adds lines has no old text to draw, and its code blocks gain lines all the same)
  if (mergeWordsOn && !v.clean && v.file.status !== 'added') markAddedCode(v, paired);
}
function drawRemoved(v, paired) {
  if (!v.oldText) return;
  if (!v.rows.some((r) => r.type === 'del' || r.type === 'add')) return; // additions alone can move a block (new <details> around it)
  const old = el('div');
  old.innerHTML = withRawRef(state.pr.baseSha, v.file.previous || v.file.filename, () => docHtml(v, v.oldText, v.file.previous || v.file.filename));
  const oldLeaves = leafBlocks(old).map((e) => { const [a, z] = e.dataset.l.split('-').map(Number); return { e, b: trimBlock(v.oldLines, a, z) }; });
  const newLeaves = leafBlocks(v.doc).map((e) => ({ e, b: blockLines(e) }));
  // which blocks went and where they are shown follows GitHub's rich diff, not the line diff's order (see removalPlan)
  const chain = (e, root) => { const c = []; for (let a = e.parentElement; a && a !== root; a = a.parentElement) c.unshift(a.tagName); return c.join('>'); };
  const desc = (l, root) => ({ ...l.b, tag: l.e.tagName, chain: chain(l.e, root) });
  // (pairs by what the blocks say are for removed blocks alone: with nothing removed, every block against every block is wasted)
  const similar = v.rows.some((r) => r.type === 'del') ? pairBlocks(oldLeaves.map((l) => l.e.textContent), newLeaves.map((l) => l.e.textContent), 0.5).map(([i, j]) => [i, j]) : [];
  const plan = removalPlan(v.rows, oldLeaves.map((l) => desc(l, old)), newLeaves.map((l) => desc(l, v.doc)), similar);
  for (const i of plan.moved) newLeaves[i].e.dataset.mv = '1';
  const nbGone = v.fmt === 'notebook' ? new Set(plan.groups.filter((g) => g.pair === undefined).flatMap((g) => g.old)) : null;
  const nbAfter = nbGone && removedAfter(v.rows); // (a group's afterNew is its first block's: blocks of two cells can share one) // unchanged lines in a new place: they count as changed
  if (v.clean) { // no marks: nothing of the old file is drawn. What is kept is where each removed block went, for the threads on it
    v.goneAt = plan.groups.flatMap((g) => g.old.map((j) => ({
      b: oldLeaves[j].b,
      e: (g.before >= 0 ? newLeaves[g.before] : g.prev >= 0 ? newLeaves[g.prev] : null)?.e || null, // the block it was above (or, at the end, below)
      pair: g.pair !== undefined && g.before >= 0, // that block is what replaced it
    })));
    return;
  }
  for (const g of plan.groups) {
    const target = g.before >= 0 ? newLeaves[g.before] : null;
    const prev = g.prev >= 0 ? { e: newLeaves[g.prev].e, b: { e: newLeaves[g.prev].b.e } } : null; // (an item or a row goes back after the one it followed, and only that one)
    let last = null; // the one placed before it: [old element, its clone]
    for (const j of g.old) {
      const L = oldLeaves[j].e;
      let c;
      // the next item of the same removed list (or row of the same table) joins the one before it: one list, numbered on
      if (last && (L.tagName === 'LI' || L.tagName === 'TR') && last[0].parentElement === L.parentElement && last[1].tagName === L.tagName && last[1].parentNode) {
        c = L.cloneNode(true);
        if (last[1].classList.contains('rm')) { c.classList.add('rm'); c.title = last[1].title; }
        last[1].after(c);
      } else {
        const spot = nbGone && g.pair === undefined ? nbOutputSpot(oldLeaves, newLeaves, j, nbAfter, nbGone) : null;
        c = spot ? placeRemoved(v, old, L, spot.before ? { e: spot.before } : null, null, g.afterNew, spot.into) : placeRemoved(v, old, L, target, prev, g.afterNew);
      }
      last = c ? [L, c] : null;
      if (prev && c && c.previousSibling === prev.e) { prev.e = c; prev.b.e = g.afterNew; } // the next one follows it, so they keep their order
      // word-level marks, between a removed block and the one that took its place (and its links that now go elsewhere)
      // in an HTML page several blocks can share a line: one on a changed line that is the same as before is not a change
      // and so is a notebook output only a script draws: its placeholder reads the same, and is marked changed
      if (c && g.pair !== undefined && target && (target.e.closest('.hdoc') || target.e.classList.contains('nb-placeholder')) && c.tagName === target.e.tagName && c.innerHTML === target.e.innerHTML) {
        c.closest('.rm')?.classList.add('away');
        paired.add(target.e);
        continue;
      }
      if (c && g.pair !== undefined && target) {
        const links = markLinks(c, target.e, 'lold') + markImages(c, target.e);
        paired.add(target.e);
        if (!(mergeWordsOn && (mergeWords(c, target.e, links) || mergeCode(v, c, target.e)))) markWords(c, target.e);
      }
    }
  }
  if (v.rows.some((r) => (r.type === 'del' || r.type === 'add') && REF_DEF.test(r.text))) markRefLinks(oldLeaves.map((l) => l.e), newLeaves.map((l) => l.e), 'lold', paired);
}

// GitHub-style merged paragraph: the new block keeps its place, and the words that were removed are shown inline (struck
// through) where they used to be, next to the inserted ones (underlined). The old block stays in the document, collapsed
// (.away), as the anchor for comments on old lines. Selection code reads three kinds of text inside such a block:
// unchanged and inserted words are the new file (RIGHT), words inside .wdel are the old file (LEFT).
// In an HTML page, text often sits straight in a box (a card's <div>, a <dd>, a <figcaption>): such a box, with no block inside it,
// is merged like a paragraph.
const HTML_TEXT_BOX = /^(DIV|DD|DT|FIGCAPTION|SUMMARY|BLOCKQUOTE|CAPTION|HEADER|FOOTER|SECTION|ARTICLE|ASIDE|ADDRESS|MAIN|NAV)$/;
// a box of words in an HTML page: nothing inside it has lines of its own. A <div> or <p> inside it with no stamp is on the box's
// own lines (a tile written on one line), so its words merge with the box's.
const htmlTextBlock = (e) => HTML_TEXT_BOX.test(e.tagName) && !!e.closest('.hdoc') && !e.querySelector('[data-l], ul, ol, dl, table, pre, figure, img, svg');
let mergeWordsOn = (() => { try { return localStorage.getItem('rico:merge') !== 'off'; } catch { return true; } })();
function mergeWords(oldEl, newEl, links = 0) {
  const tag = oldEl.tagName;
  if (tag !== newEl.tagName || !(/^(P|H[1-6]|LI)$/.test(tag) || htmlTextBlock(newEl)) || newEl.querySelector('ul,ol') || oldEl.querySelector('ul,ol') || newEl.querySelector('.wdel')) return false;
  const oldText = oldEl.textContent;
  const newText = newEl.textContent;
  const { groups, same } = diffGroups(diffText(oldEl), diffText(newEl), 3); // (a formula is one word)
  const sameWords = same || (!oldText.trim() && !newText.trim() && links > 0); // (an image, or a linked image, and no words)
  if (!sameWords || (!groups.length && !links)) return false; // nothing in common: it is a rewrite, keep the two whole blocks
  if (imageChanges(imgList(newEl), imgList(oldEl)).some((c) => c.old === null)) return false; // a picture taken out: only the old block, drawn, shows it
  wrapRanges(newEl, groups.filter((g) => g.ins).map((g) => g.ins), 'wa');
  for (const g of groups.filter((x) => x.del).reverse()) insertDeleted(newEl, g.at, slicePieces(oldEl, g.del[0], g.del[1]), newText, { before: g.del[0] === 0 || /\s/.test(oldText[g.del[0] - 1]), after: g.del[1] >= oldText.length || /\s/.test(oldText[g.del[1]]) });
  newEl.classList.add('wmerge');
  newEl.dataset.lo = oldEl.dataset.l;
  oldEl.closest('.rm').classList.add('away');
  return true;
}

// What lies between two text positions of `root`, as nodes: its text (spaces collapsed), and the formulas in it whole.
function slicePieces(root, a, z) {
  const frag = document.createDocumentFragment();
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const done = new Set();
  let text = '';
  const flush = () => { if (text) frag.append(text.replace(/\s+/g, ' ')); text = ''; };
  for (let n = w.nextNode(), pos = 0; n; pos += n.data.length, n = w.nextNode()) {
    const s = Math.max(a, pos) - pos;
    const e = Math.min(z, pos + n.data.length) - pos;
    if (s >= e) continue;
    const host = n.parentElement.closest('.math');
    if (host && root.contains(host)) { if (!done.has(host)) { done.add(host); flush(); frag.append(host.cloneNode(true)); } continue; }
    text += n.data.slice(s, e);
  }
  flush();
  return frag;
}

// `gap` says whether the old text had a space before / after the removed words: part of a word or a path that went
// (`/old/catalog` -> `/catalog`) is struck through in place, with no space the file never had.
function insertDeleted(root, at, text, newText, gap = { before: true, after: true }) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement.closest('.wdel') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  let ref = null;
  for (let n = w.nextNode(), pos = 0; n; n = w.nextNode()) {
    const end = pos + n.data.length;
    const host = n.parentElement.closest('.math');
    if (at >= pos && at < end) { ref = host && root.contains(host) ? host : at > pos ? n.splitText(at - pos) : n; break; } // (before a formula, never inside its source)
    pos = end;
  }
  let anchor = ref;
  while (anchor && anchor.parentNode !== root && !anchor.previousSibling && anchor.parentNode.classList.contains('wa')) anchor = anchor.parentNode; // before the insertion, not inside it
  const insHere = !!(anchor && anchor.classList && anchor.classList.contains('wa'));
  const d = el('del', 'wdel', typeof text === 'string' ? text : null);
  if (typeof text !== 'string') d.append(text); // (words and formulas: see slicePieces)
  const frag = document.createDocumentFragment();
  // the space that parted the struck words from their neighbour is the old file's too (.wpad): the new file reads without it
  if (at > 0 && !/\s/.test(newText[at - 1]) && gap.before) frag.append(el('span', 'wpad', ' '));
  frag.append(d);
  if (at < newText.length && !/\s/.test(newText[at]) && !insHere && gap.after) frag.append(el('span', 'wpad', ' '));
  (anchor ? anchor.parentNode : root).insertBefore(frag, anchor || null);
}

// ---------- a code block edited in place ----------
// One block, where there used to be a red copy of the whole block above a green one. It is drawn one of two ways:
//   lines (what GitHub's rich diff shows): a line diff. The old line (.cdel: the old file, LEFT) sits above the new one (.cadd),
//     the words that differ marked;
//   words (the smaller diff): like a merged paragraph. A line that was edited is one line (.cmix), its removed words struck
//     through (.wdel: the old file, LEFT) next to the ones that replaced them (.wa).
// Which one is a setting ("Code diff", lines unless chosen otherwise); the button on a block shows that one block the other way.
// A line that went with nothing in its place, or came new, is a row of its own (.cdel / .cadd) either way. Everything else in the
// block is the new file. As with a merged paragraph, the old block stays in the document, collapsed (.away), as the anchor for
// threads on old lines.
const codeOf = (e) => (e.tagName === 'CODE' ? e : e.tagName === 'PRE' ? e.querySelector(':scope > code') : null);
/** The lines of a code element: [{text, frag}], each fragment ending in its line break, inside copies of the highlight spans
 * that were open around it (a comment or a string can run over several lines). */
function codeLineNodes(code) {
  const lines = [];
  let line = null; // the one being filled
  const w = document.createTreeWalker(code, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const parts = n.data.split('\n');
    parts.forEach((p, k) => {
      const last = k === parts.length - 1;
      const text = last ? p : p + '\n';
      if (text) {
        if (!line) lines.push(line = { text: '', frag: document.createDocumentFragment() });
        let node = document.createTextNode(text);
        for (let a = n.parentElement; a && a !== code; a = a.parentElement) { const c = a.cloneNode(false); c.append(node); node = c; }
        line.frag.append(node);
        line.text += p;
      }
      if (!last) line = null;
    });
  }
  if (line) line.frag.append('\n'); // the last line had no line break of its own: something may be put after it
  return lines;
}
const codeDiffs = new WeakMap(); // merged block -> {v, nc, ops, a, b}: what it takes to draw it the other way
let codeWordsOn = (() => { try { return localStorage.getItem('rico:code') === 'words'; } catch { return false; } })();
const codeKey = (e) => e.dataset.l;
function mergeCode(v, oldEl, newEl) {
  const oc = codeOf(oldEl);
  const nc = codeOf(newEl);
  if (!oc || !nc || oldEl.tagName !== newEl.tagName || newEl.classList.contains('cmerge')) return false;
  const a = codeLineNodes(oc);
  const b = codeLineNodes(nc);
  const ops = codeDiff(a.map((l) => l.text), b.map((l) => l.text));
  if (!ops) return false; // the same code, or a rewrite: keep the two whole blocks
  codeDiffs.set(newEl, { v, nc, ops, a, b });
  drawCodeDiff(newEl);
  newEl.dataset.lo = oldEl.dataset.l;
  oldEl.closest('.rm').classList.add('away');
  return true;
}
function drawCodeDiff(newEl) {
  const { v, nc, ops, a, b } = codeDiffs.get(newEl);
  const lines = codeWordsOn === !!v.codeFlip?.has(codeKey(newEl)); // the setting, unless this block was switched
  const out = document.createDocumentFragment();
  for (const op of ops) {
    if (op.type === 'ctx') { out.append(b[op.new].frag.cloneNode(true)); continue; }
    const del = op.type === 'del';
    if (del && !lines && op.by != null) continue; // drawn inside the line that replaced it
    const mix = !del && !lines && op.of != null;
    const line = el('span', del ? 'cdel' : mix ? 'cmix' : 'cadd');
    line.append((del ? a[op.old] : b[op.new]).frag.cloneNode(true));
    if (op.marks) wrapRanges(line, op.marks, del ? 'wd' : 'wa');
    if (mix) for (const g of [...op.gone].reverse()) insertDeleted(line, g.at, g.text, b[op.new].text, { before: false, after: false }); // code: no space it never had
    out.append(line);
  }
  nc.replaceChildren(out);
  newEl.classList.add('cmerge');
  newEl.classList.toggle('clines', lines);
  codeModeButton(newEl, lines, ops.some((o) => o.of != null));
}
// The switch sits on the block's top right corner, from just outside it: inside, it would scroll away with a long line (and,
// for indented code, be part of the block's text). No words in it for the same reason: what it does is its tip and its label.
function codeModeButton(newEl, lines, any) {
  const st = codeDiffs.get(newEl);
  let at = st.at?.isConnected ? st.at : null;
  if (!any) { at?.remove(); return; } // no edited line: both ways read the same
  const pre = newEl.closest('pre');
  if (at && at.nextElementSibling !== pre) pre.before(at); // something was put between them: it belongs on the block
  if (!at) {
    at = st.at = el('div', 'cmode-at');
    const b = el('button', 'cmode');
    b.type = 'button';
    b.innerHTML = icon('diff', { size: 14 });
    b.addEventListener('click', () => {
      const { v } = codeDiffs.get(newEl);
      const set = v.codeFlip ||= new Set();
      if (!set.delete(codeKey(newEl))) set.add(codeKey(newEl));
      drawCodeDiff(newEl);
      withView(v, renderMargin); // the block changed height, and what the threads point at was redrawn
    });
    at.append(b);
    pre.before(at);
  }
  const b = at.firstChild;
  const tip = lines ? 'Show only the changed words' : 'Show as a line diff';
  b.setAttribute('aria-pressed', String(!lines)); // a toggle: its name stays, its state changes
  b.setAttribute('aria-label', 'Changed words only');
  const shown = $('#tip');
  if (shown && !shown.hidden && shown.textContent === b.dataset.tip) shown.textContent = tip; // the pointer is still on it
  b.dataset.tip = tip;
}
// Code blocks of the new file with added lines that no removed block was merged into (or set beside, `paired`).
function markAddedCode(v, paired) {
  const added = new Set(v.rows.filter((r) => r.type === 'add').map((r) => r.new));
  if (!added.size) return;
  for (const e of leafBlocks(v.doc)) {
    if (paired.has(e) || isRemoved(e) || !codeOf(e)) continue;
    const b = blockLines(e);
    let any = false;
    for (let n = b.s; n <= b.e && !any; n++) any = added.has(n);
    if (any) markAddedLines(v, e, b, added);
  }
}
// A code block that only gained lines has no removed block to merge with: its new lines are marked the same way, by the diff's
// own line numbers. One that is new from top to bottom stays as it is (a whole changed block).
function markAddedLines(v, newEl, b, added) {
  const nc = codeOf(newEl);
  if (!nc || newEl.classList.contains('cmerge')) return;
  const fence = newEl.dataset.k === 'fence'; // its first line is the opening fence, wherever it is written (in a quote, in a list)
  const first = fence ? b.s + 1 : b.s;
  const lines = codeLineNodes(nc);
  const n = b.e - first + 1; // with a closing fence, one fewer
  if (lines.length !== n && !(fence && lines.length === n - 1)) return; // the text drawn is not the source lines, one for one: no telling which is which
  const ops = lines.map((l, k) => ({ type: added.has(first + k) ? 'add' : 'ctx', new: k }));
  if (!ops.some((o) => o.type === 'add') || !ops.some((o) => o.type === 'ctx' && lines[o.new].text.trim())) return;
  codeDiffs.set(newEl, { v, nc, ops, a: [], b: lines });
  drawCodeDiff(newEl);
}

// ---------- links whose target changed ----------
// The same words linking somewhere else is a change the word diff cannot see (it reads the text). Such a link is marked like a
// changed word (.lchg: in this PR, the old target in data-lold; .lsince: since your review, in data-lsold; '' = there was no
// link). A click on it opens a small box with what the URL was and is (openLinkPop).
const REF_DEF = /^ {0,3}\[[^\]]+\]:\s*\S/; // a reference definition: [label]: url
const linkList = (root) => [...root.querySelectorAll('a[href]')].filter((a) => !a.classList.contains('anchor')).map((a) => ({ a, text: a.textContent, href: a.getAttribute('href') }));
function markLinks(oldEl, newEl, attr) {
  if (!oldEl || !newEl) return 0;
  const n = linkList(newEl);
  if (!n.length) return 0;
  const ch = linkChanges(linkList(oldEl), n, oldEl.textContent);
  for (const { i, old } of ch) {
    n[i].a.classList.add(attr === 'lold' ? 'lchg' : 'lsince');
    n[i].a.dataset[attr] = old ?? '';
    const img = n[i].a.querySelector(':scope > img'); // a picture that is the link: its badge (CSS) must not hide it
    if (img) fitBadge(n[i].a, img);
  }
  return ch.length;
}
// A reference definition that changed moves the links that use it, in blocks whose own lines did not change: mark those, by
// finding each such block's old self (the same text, once on each side). Only called when a changed line is a definition.
function markRefLinks(oldEls, newEls, attr, done) {
  const key = (e) => e.tagName + '\u0000' + e.textContent.replace(/\s+/g, ' ').trim();
  const count = (els) => { const m = new Map(); for (const e of els) if (e.querySelector('a[href]')) { const k = key(e); m.set(k, m.has(k) ? null : e); } return m; };
  const olds = count(oldEls);
  const news = count(newEls);
  for (const [k, e] of news) if (e && !done.has(e) && olds.get(k)) markLinks(olds.get(k), e, attr);
}

// ---------- images that changed ----------
// An image whose address changed (a block's old self had another), or whose file this PR changed at the same address, is marked
// on the page (.imgchg around it, with a badge: not colour alone). A click (or Enter) opens the same box as a changed link, with
// the picture as it was and is: side by side, a swipe, an onion skin, or the pixels that differ; then the address, and for an image
// that is a link, where the link goes. Only the box shows the old picture: the page shows the file as it is now.
const imgList = (root) => [...root.querySelectorAll('img')].map((img) => ({ img, alt: img.getAttribute('alt') || '', src: img.dataset.src ?? img.getAttribute('src') ?? '' }));
function wrapImage(img, info) {
  if (img.closest('.imgchg')) return false;
  const w = el('span', 'imgchg');
  w.tabIndex = 0;
  w.setAttribute('role', 'button');
  w.dataset.ikind = info.kind;
  w.dataset.iold = info.old || ''; // the old picture's address, to show it ('' = there was none)
  if (info.raw != null) w.dataset.iraw = info.raw; // the old address as the file wrote it
  if (info.path) w.dataset.ipath = info.path;
  w.setAttribute('aria-label', `${info.old ? 'Image changed' : 'Image added'} in this ${isCommit() ? 'commit' : 'PR'}: show what it was`);
  w.title = info.old ? 'Image changed: click to compare' : 'Image added';
  img.replaceWith(w);
  w.append(img);
  fitBadge(w, img);
  return true;
}
// a badge on a small picture would hide it: there it goes beside the picture instead
function fitBadge(holder, img) {
  const fit = () => holder.classList.toggle('small', (img.offsetHeight || img.naturalHeight) < 40 || (img.offsetWidth || img.naturalWidth) < 80);
  if (img.complete) fit(); else img.addEventListener('load', fit, { once: true });
}
/** Images of a block that point somewhere new, against the block it replaced. -> how many were marked */
function markImages(oldEl, newEl) {
  if (!oldEl || !newEl) return 0;
  const n = imgList(newEl);
  if (!n.length) return 0;
  const o = imgList(oldEl);
  let k = 0;
  for (const { i, old } of imageChanges(o, n)) {
    const was = old == null ? null : o[old];
    if (wrapImage(n[i].img, { kind: was ? 'src' : 'added', old: was ? was.img.getAttribute('src') : '', raw: was ? was.src : null })) k++;
  }
  return k;
}
/** Images at an address this PR changed the file of: the same markdown, another picture. */
function markImageFiles(v) {
  if (!v?.doc || v.clean || !state.pr) return;
  const files = new Map((state.pr.allFiles || []).map((f) => [f.filename, f]));
  const dir = v.file.filename.split('/').slice(0, -1).join('/');
  for (const { img, src } of imgList(v.doc)) {
    if (img.closest('.rm, .away, .imgchg')) continue;
    const path = resolveRepoPath(dir, src);
    const f = path && files.get(path);
    if (!f || f.status === 'removed') continue;
    if (f.status === 'added') { // new here: worth saying only where the text is not new too (the address was there, the file was not)
      const b = img.closest('[data-l]');
      if (!b || b.classList.contains('chg')) continue;
      wrapImage(img, { kind: 'added', old: '', path });
      continue;
    }
    if (f.status !== 'modified' && f.status !== 'renamed') continue;
    const was = f.previous || path;
    wrapImage(img, { kind: f.status === 'renamed' ? 'renamed' : 'file', old: '/api/raw?' + new URLSearchParams({ owner: state.pr.owner, repo: state.pr.repo, ref: state.pr.baseSha, path: was }), path, raw: f.previous ? f.previous : null });
  }
  // an address that changed only because this PR renamed the file: the same picture, moved (said so, rather than "changed")
  for (const w of v.doc.querySelectorAll('.imgchg[data-ikind="src"]')) {
    if (w.closest('.rm, .away')) continue;
    const f = files.get(resolveRepoPath(dir, w.querySelector('img')?.dataset.src || ''));
    if (f?.status === 'renamed' && f.previous && f.previous === resolveRepoPath(dir, w.dataset.iraw || '')) {
      w.dataset.ikind = 'renamed';
      w.dataset.ipath = f.filename;
      w.setAttribute('aria-label', `Image moved in this ${isCommit() ? 'commit' : 'PR'}: show where it was`);
      w.title = 'Image moved: the same file at a new address. Click to compare';
    }
  }
}

/** The blocks showing the pictures whose bytes are on lines s..e (a notebook keeps a pasted picture apart from the text showing it). */
function attachmentBlocks(s, e) {
  const out = [];
  for (const img of doc.querySelectorAll('img[data-nba]')) {
    if (img.closest('.rm, .away')) continue;
    const [a, z] = img.dataset.nba.split('-').map(Number);
    const b = overlaps({ s: a, e: z }, s, e) && img.closest('[data-l]');
    if (b && !out.includes(b)) out.push(b);
  }
  return out;
}

/** Pictures pasted into a notebook's markdown cell: the same text, and other bytes in the cell's attachments (other lines). */
function markNbAttachments(v) {
  if (v?.fmt !== 'notebook' || v.clean || !v.oldLines || v.file.status === 'added') return;
  let nb;
  for (const img of v.doc.querySelectorAll('img[data-nba]')) {
    if (img.closest('.rm, .away, .imgchg')) continue;
    const [a, z] = img.dataset.nba.split('-').map(Number);
    let changed = false;
    for (let l = a; l <= z && !changed; l++) changed = state.diff.added.has(l);
    const b = changed && img.closest('[data-l]');
    if (!b) continue;
    const o = newToOldLine(v.rows, blockLines(b).s); // the cell as it was: its text is on lines that did not change
    nb ??= notebookOf(v.oldLines);
    const was = o == null ? null : nbAttachment(nb, o, img.dataset.nbatt);
    if (was && was !== img.getAttribute('src')) wrapImage(img, { kind: 'src', old: was }); // (a new picture with new text is the text's change)
  }
}

const IMG_MODES = [['two', '2-up'], ['swipe', 'Swipe'], ['onion', 'Onion skin'], ['diff', 'Difference']];
let imgMode = (() => { try { return localStorage.getItem('rico:imgmode') || 'two'; } catch { return 'two'; } })();
const sameOrigin = (u) => { try { return new URL(u, location.href).origin === location.origin; } catch { return false; } };
const loadImg = (url) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = url; });
function imageSection(box, w) {
  const nowImg = w.querySelector('img');
  const now = nowImg.getAttribute('src') || '';
  const old = w.dataset.iold || '';
  const where = isCommit() ? 'commit' : 'PR';
  const kind = w.dataset.ikind;
  box.append(el('div', 'lp-h', !old ? `Image added in this ${where}` : kind === 'file' ? `Image changed in this ${where}, at the same address` : kind === 'renamed' ? `Image moved in this ${where}` : `Image changed in this ${where}`));
  const view = el('div', 'ip-view');
  const note = el('div', 'ip-note');
  const fig = (label, url, cls) => {
    const f = el('figure', 'ip-fig ' + cls);
    const i = el('img');
    i.alt = `${label}: ${nowImg.alt || 'image'}`;
    i.src = url;
    i.addEventListener('load', placeLinkPop);
    f.append(i, el('figcaption', null, label));
    return f;
  };
  if (!old) {
    view.append(fig('Now', now, 'now'));
    box.append(view);
  } else {
    const modes = el('div', 'ip-modes');
    modes.setAttribute('role', 'group');
    modes.setAttribute('aria-label', 'How to compare the two');
    const readable = (u) => sameOrigin(u) || /^data:image\//i.test(u); // (a picture in the file itself, as a notebook's output is, can be read)
    const canDiff = readable(old) && readable(now); // (pixels of another site's picture cannot be read)
    const show = (k) => {
      if (k === 'diff' && !canDiff) k = 'two';
      imgMode = k;
      try { localStorage.setItem('rico:imgmode', k); } catch { /* ignore */ }
      for (const b of modes.children) b.setAttribute('aria-pressed', String(b.dataset.mode === k));
      view.textContent = '';
      view.dataset.mode = k;
      note.textContent = '';
      if (k === 'two') { view.append(fig('Was', old, 'was'), fig('Now', now, 'now')); return; }
      if (k === 'diff') { drawDifference(view, note, old, now); return; }
      const stack = el('div', 'ip-stack');
      const base = el('img'); base.src = now; base.alt = `Now: ${nowImg.alt || 'image'}`; base.addEventListener('load', placeLinkPop);
      const top = el('img', 'ip-top'); top.src = old; top.alt = `Was: ${nowImg.alt || 'image'}`;
      const bar = el('div', 'ip-bar');
      const range = el('input');
      range.type = 'range'; range.min = '0'; range.max = '100'; range.value = '50';
      range.setAttribute('aria-label', k === 'swipe' ? 'How much of the old image to show, from the left' : 'How much of the old image shows through');
      const set = () => {
        const x = Number(range.value);
        if (k === 'swipe') { top.style.clipPath = `inset(0 ${100 - x}% 0 0)`; bar.style.left = `${x}%`; } else top.style.opacity = String(x / 100);
      };
      range.addEventListener('input', set);
      stack.append(base, top);
      if (k === 'swipe') stack.append(bar);
      const legend = el('div', 'ip-legend');
      legend.append(el('span', 'was', 'Was'), range, el('span', 'now', 'Now'));
      view.append(stack, legend);
      set();
    };
    for (const [k, label] of IMG_MODES) {
      const b = btn(label, 'ip-mode');
      b.dataset.mode = k;
      if (k === 'diff' && !canDiff) { b.disabled = true; b.title = 'Only for images in this repository: another site’s pictures cannot be compared pixel by pixel'; }
      b.addEventListener('click', () => { show(k); placeLinkPop(); });
      modes.append(b);
    }
    box.append(modes, view, note);
    show(imgMode);
  }
  // the address: what it was and is, as the file writes it
  const raw = w.dataset.iraw;
  const nowRaw = nowImg.dataset.src || now;
  const embedded = /^data:/i.test(raw || '') && /^data:/i.test(nowRaw); // (a picture stored in the file: its "address" is the picture)
  if (raw != null && raw !== nowRaw && !embedded) {
    box.append(el('div', 'lp-h ip-addr', 'Address'));
    urlRows(box, raw, nowRaw);
  } else if (w.dataset.ipath) {
    const r = el('div', 'lp-row now');
    r.append(el('b', null, 'File'));
    const t = el('span', 'lp-u', w.dataset.ipath);
    t.title = w.dataset.ipath;
    r.append(t);
    box.append(r);
  }
  // a click on this picture opens this box, so commenting on it is here (a picture has no words to select); at the top: the box is tall
  const c = el('button', 'btn ip-comment', 'Comment on this picture');
  c.type = 'button';
  c.addEventListener('click', () => {
    const v = viewOfNode(nowImg);
    closeLinkPop();
    if (!v) return;
    use(v);
    onImageClick(nowImg);
    if (state.pending) $('#composer').scrollIntoView({ block: 'nearest' });
  });
  box.firstChild.after(c);
}
// The pixels that differ, magenta over a faded copy of the new picture, and how many. Both are drawn at the new one's size.
async function drawDifference(view, note, oldUrl, nowUrl) {
  note.textContent = 'Comparing…';
  const [a, b] = await Promise.all([loadImg(oldUrl), loadImg(nowUrl)]);
  if (!view.isConnected || view.dataset.mode !== 'diff') return;
  if (!a || !b) { note.textContent = `The ${!a ? 'old' : 'new'} image could not be loaded.`; return; }
  const W = b.naturalWidth;
  const H = b.naturalHeight;
  if (!W || !H || W * H > 16e6) { note.textContent = 'Too large to compare pixel by pixel.'; return; }
  const draw = (img) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, W, H); return x.getImageData(0, 0, W, H); };
  let pa;
  let pb;
  try { pa = draw(a); pb = draw(b); } catch { note.textContent = 'These images cannot be compared pixel by pixel.'; return; }
  const { changed, total } = pixelDiff(pa.data, pb.data);
  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  const ctx = out.getContext('2d');
  const img = ctx.createImageData(W, H);
  for (let p = 0; p < pa.data.length; p += 4) {
    const d = Math.max(Math.abs(pa.data[p] - pb.data[p]), Math.abs(pa.data[p + 1] - pb.data[p + 1]), Math.abs(pa.data[p + 2] - pb.data[p + 2]), Math.abs(pa.data[p + 3] - pb.data[p + 3])) > 24;
    const g = (pb.data[p] + pb.data[p + 1] + pb.data[p + 2]) / 3;
    if (d) { img.data[p] = 230; img.data[p + 1] = 0; img.data[p + 2] = 200; img.data[p + 3] = 255; } else { const f = 255 - (255 - g) * 0.25; img.data[p] = f; img.data[p + 1] = f; img.data[p + 2] = f; img.data[p + 3] = 255; }
  }
  ctx.putImageData(img, 0, 0);
  out.className = 'ip-diff';
  out.setAttribute('role', 'img');
  out.setAttribute('aria-label', 'The pixels that differ, in magenta');
  view.append(out);
  const sizes = a.naturalWidth !== W || a.naturalHeight !== H ? ` The old one was ${a.naturalWidth} × ${a.naturalHeight}, the new one is ${W} × ${H}.` : '';
  const pct = (100 * changed) / total;
  note.textContent = (!changed ? 'No pixel differs: the same picture.' : `${pct < 0.1 ? 'Under 0.1' : pct < 10 ? pct.toFixed(1) : Math.round(pct)}% of the pixels differ (magenta).`) + sizes;
  placeLinkPop();
}

let linkPop = null; // {box, a}
function closeLinkPop(refocus = false) {
  if (!linkPop) return;
  const { box, a } = linkPop;
  linkPop = null;
  box.remove();
  if (refocus && a.isConnected) a.focus();
}
const showUrl = (u) => u.replace(/^https?:\/\//, '');
// A link to a document of this pull request reads as the path and place it names, not as this page's address (urlFor).
const showLink = (u) => { const d = docLink(u); return d ? d.path + (d.fragment ? '#' + d.fragment : '') : u; };
// One URL's diff (only the changed segments marked), against what it is now.
function urlDiffEl(old, now) {
  const d = el('div', 'lp-d');
  const parts = urlDiff(showLink(old), showLink(now));
  if (parts[0]?.k === '=' && /^https?:\/\//.test(parts[0].t)) parts[0] = { k: '=', t: showUrl(parts[0].t) }; // the scheme says nothing when both have it
  for (const p of parts) d.append(p.k === '=' ? p.t : el(p.k === '-' ? 'del' : 'ins', null, p.t));
  return d;
}
function urlRow(label, url, cls, from = null) {
  const r = el('div', 'lp-row ' + cls);
  r.append(el('b', null, label));
  const doc = docLink(url);
  if (doc) { // a document of this pull request: followed in the page, as the link itself would be
    const l = el('a', null, showLink(url));
    l.href = url;
    l.title = showLink(url);
    l.addEventListener('click', (e) => { if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); closeLinkPop(); goToDoc(doc.path, doc.fragment); });
    r.append(l, el('span', 'lp-go', '→'));
  } else if (from && url.startsWith('#') && fragmentTarget(viewOfNode(from), decodeFragment(url))) { // a place in this file: followed in the page, as the link itself would be
    const l = el('a', null, url);
    l.href = url;
    l.title = url;
    l.addEventListener('click', (e) => { e.preventDefault(); const v = viewOfNode(from); closeLinkPop(); if (v) goToFragment(v, url); });
    r.append(l, el('span', 'lp-go', '↓'));
  } else if (/^(https?:|mailto:)/i.test(url)) { // anything else (a relative path) means nothing from here: shown, not followed
    const l = el('a', null, showUrl(url));
    l.href = url;
    l.target = '_blank';
    l.rel = 'noopener noreferrer';
    l.title = url;
    r.append(l, el('span', 'lp-go', '↗'));
  } else { const t = el('span', 'lp-u', url); t.title = url; r.append(t); }
  return r;
}
const urlRows = (box, old, now) => box.append(urlDiffEl(old, now), urlRow('Was', old, 'was'), urlRow('Now', now, 'now'));
// The box for a changed link (a.lchg / a.lsince) or a changed image (.imgchg); for an image that is a link, both.
function openLinkPop(t, focus) {
  closeLinkPop();
  const box = el('div', 'lpop');
  box.setAttribute('role', 'dialog');
  box.tabIndex = -1;
  const img = t.classList.contains('imgchg') ? t : null;
  const a = img ? img.closest('a.lchg, a.lsince') : t;
  box.setAttribute('aria-label', img ? 'How this image changed' : 'Where this link goes');
  if (img) { box.classList.add('ipop'); imageSection(box, img); }
  if (a) {
    if (img) box.append(el('hr', 'ip-sep'));
    const now = a.getAttribute('href');
    const pr = a.classList.contains('lchg') ? a.dataset.lold : undefined;
    const since = a.classList.contains('lsince') ? a.dataset.lsold : undefined;
    const sinceWhen = state.since?.kind === 'review' ? 'your review' : 'then';
    const what = img ? 'The image links somewhere new' : 'Link';
    if (pr !== undefined) { box.append(el('div', 'lp-h', img ? (pr ? `${what} in this ${isCommit() ? 'commit' : 'PR'}` : `The image became a link in this ${isCommit() ? 'commit' : 'PR'}`) : `Link ${pr ? 'changed' : 'added'} in this ${isCommit() ? 'commit' : 'PR'}`)); if (pr) box.append(urlDiffEl(pr, now)); }
    if (since !== undefined && since !== pr) { box.append(el('div', 'lp-h', `Link ${since ? 'changed' : 'added'} since ${sinceWhen}`)); if (since) box.append(urlDiffEl(since, now)); }
    if (pr) box.append(urlRow('Was', pr, 'was', a));
    if (since && since !== pr) box.append(urlRow(state.since?.kind === 'review' ? 'Review' : 'Then', since, 'then', a));
    box.append(urlRow('Now', now, 'now', a));
  } else if (img && img.closest('a[href]')) { // a link that did not change: the click that opened this did not follow it, so it is here
    box.append(el('hr', 'ip-sep'), el('div', 'lp-h', 'The image links to'), urlRow('Now', img.closest('a[href]').getAttribute('href'), 'now', img));
  }
  document.body.append(box);
  linkPop = { box, a: t };
  placeLinkPop();
  if (focus) (box.querySelector('.ip-mode:not([disabled])') || box.querySelector('button:not([disabled]), a') || box).focus(); // (a picture's box: its views first, then Comment)
}
// Under the last line the link is on (a link can wrap), inside the text column; above it only when there is no room below.
function placeLinkPop() {
  if (!linkPop) return;
  const { box, a } = linkPop;
  const rects = a.getClientRects();
  if (!a.isConnected || !rects.length) { closeLinkPop(); return; } // redrawn, or hidden (a closed <details>, a collapsed file)
  const first = rects[0];
  const last = rects[rects.length - 1];
  const col = (a.closest('.markdown-body, .html-doc') || document.body).getBoundingClientRect();
  const lo = Math.max(col.left, 8);
  const hi = Math.min(col.right, innerWidth - 8);
  const w = box.offsetWidth;
  const h = box.offsetHeight;
  const left = Math.max(8, Math.min(Math.max(lo, last.left), hi - w)); // wider than the column (a phone): past its edge, never past the screen's
  let top = last.bottom + 6;
  if (top + h > innerHeight - 8 && first.top - 6 - h > 8 + (innerHeight - last.bottom)) top = first.top - 6 - h;
  box.style.left = `${left + scrollX}px`;
  box.style.top = `${top + scrollY}px`;
}
document.addEventListener('pointerdown', (e) => { if (linkPop && !linkPop.box.contains(e.target) && !linkPop.a.contains(e.target)) closeLinkPop(); }, true); // (a press on what opened it: its click closes it)
// Enter or Space on a changed image opens its box, as Enter on a changed link does (a link gets a click from Enter by itself)
$('#cards').addEventListener('keydown', (e) => {
  const w = e.target.classList?.contains('imgchg') ? e.target : null;
  if (!w || (e.key !== 'Enter' && e.key !== ' ') || e.metaKey || e.ctrlKey || e.altKey) return;
  e.preventDefault();
  if (linkPop?.a === w) closeLinkPop(); else openLinkPop(w, true);
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && linkPop) closeLinkPop(linkPop.box.contains(document.activeElement)); });
addEventListener('resize', placeLinkPop);
document.addEventListener('toggle', placeLinkPop, true); // a <details> closed over it

// Wrap the words that differ between a removed block and its new counterpart (text nodes only: the text and data-l stay the same).
function markWords(oldEl, newEl) {
  if (oldEl.tagName !== newEl.tagName || /^(PRE|FIGURE|TABLE|UL|OL)$/.test(oldEl.tagName)) return;
  if (oldEl.classList.contains('math-block')) return; // a display formula changed: the red one above the green one says it
  const d = wordDiff(diffText(oldEl), diffText(newEl)); // (a formula is one word: changed, it is marked whole)
  if (!d.same || (!d.del.length && !d.add.length)) return; // nothing in common: it is a rewrite, keep the whole-block marks
  wrapRanges(oldEl, d.del, 'wd');
  wrapRanges(newEl, d.add, 'wa');
}

const BOX_ONLY = /^(TABLE|THEAD|TBODY|TFOOT|TR|COLGROUP|UL|OL|DL|MENU)$/;
function wrapRanges(root, ranges, cls) {
  if (!ranges.length) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  for (let n = w.nextNode(), pos = 0; n; n = w.nextNode()) { nodes.push({ n, s: pos }); pos += n.data.length; }
  for (const { n, s } of nodes.reverse()) { // back to front, so splitting a node never shifts the ones still to do
    const e = s + n.data.length;
    // the spaces between a row's cells (or a list's items) are no text: a mark there would be drawn as a cell of its own
    if (BOX_ONLY.test(n.parentElement.tagName)) continue;
    const host = n.parentElement.closest('.math');
    if (host && root.contains(host) && host !== root) { // a formula's text is its source, not drawn: mark the formula, whole
      if (ranges.some(([a, z]) => a < e && z > s) && !host.parentElement.classList.contains(cls)) { const span = el('span', cls); host.replaceWith(span); span.append(host); }
      continue;
    }
    for (const [a, z] of [...ranges].reverse()) {
      const from = Math.max(a, s) - s;
      const to = Math.min(z, e) - s;
      if (from >= to) continue;
      const mid = n.splitText(from);
      mid.splitText(to - from);
      const span = el('span', cls);
      mid.replaceWith(span);
      span.append(mid);
    }
  }
}

// A container whose children are the document's blocks, as the document's own are: an AsciiDoc section (its body, and a
// subsection). A removed block goes back among them, by the block that took its place, not before the whole section.
const isSection = (e) => e.nodeType === 1 && /^(sect[1-6]|sectionbody)$/.test(e.classList[0] || '');
const isFlow = (e) => isSection(e) || (e.nodeType === 1 && (!!e.closest('.hdoc') && !/^(UL|OL|DL|MENU|TABLE|THEAD|TBODY|TFOOT|TR|COLGROUP)$/.test(e.tagName) || e.classList.contains('nb-outs')));
// (An HTML page's blocks sit in boxes of its own design (cards, grid cells): a removed block goes back right before the one that
// took its place, in the same box, not wrapped in copies of the boxes it was in, which would draw a second card inside the first.)
function placeRemoved(v, oldRoot, L, target, prev, afterNew, into = v.doc) {
  const isDia = L.matches('figure.dia');
  let clone;
  if (isDia) { // a removed diagram is shown as its source
    const pre = el('pre');
    const code = el('code');
    code.dataset.l = L.dataset.l;
    code.dataset.k = 'fence';
    code.textContent = L.querySelector('pre code').textContent;
    pre.append(code);
    clone = pre;
  } else clone = L.cloneNode(true);
  const kind = L.tagName;
  if (!isDia && (kind === 'LI' || kind === 'TR')) { // an item or a row goes back inside its list or table
    clone.classList.add('rm');
    clone.title = 'Removed in this PR';
    if (target && target.e.tagName === kind && target.e.parentNode) { target.e.parentNode.insertBefore(clone, target.e); return clone; }
    if (prev && prev.e.tagName === kind && prev.b.e === afterNew && prev.e.parentNode) { prev.e.parentNode.insertBefore(clone, prev.e.nextSibling); return clone; }
  }
  let inner = clone; // otherwise a standalone block, wrapped in clones of its old ancestors (list, table, blockquote…)
  if (!isDia) for (let a = L.parentElement; a && a !== oldRoot && !isFlow(a); a = a.parentElement) { const c = a.cloneNode(false); c.append(inner); inner = c; }
  const wrap = el('div', 'rm');
  wrap.title = 'Removed in this PR';
  wrap.append(inner);
  let top = target && target.e;
  // (before a section's heading is before the section: between it and the one above, not inside it)
  while (top && top.parentNode !== v.doc && (!isFlow(top.parentNode) || (isSection(top.parentNode) && top === top.parentNode.firstElementChild))) top = top.parentNode;
  (top ? top.parentNode : into).insertBefore(wrap, top || null);
  return clone;
}

/** Removed old line -> the new line it comes after. */
function removedAfter(rows) {
  const m = new Map();
  let last = 0;
  for (const r of rows) {
    if (r.type === 'hunk') last = Math.max(0, (r.newStart || 1) - 1);
    else if (r.type === 'del') m.set(r.old, last);
    else if (r.type === 'add' || r.type === 'ctx') last = r.new;
  }
  return m;
}

// A notebook output removed from a cell that is still there goes back among that cell's outputs, where it was. The file holds a
// cell's outputs above its code, so the order of the file would put it above the code: what follows it in the file is the
// cell's next output, or else its code (then it was the last output). A cell that went whole goes back as a cell, as markdown.
// -> {before: the new output it was above} | {into: the cell's outputs, at their end} | null (placed as any block)
function nbOutputSpot(oldLeaves, newLeaves, j, after, gone) {
  const L = oldLeaves[j].e;
  if (!L.closest('.nb-outs')) return null;
  let afterNew;
  for (let n = oldLeaves[j].b.s; n <= oldLeaves[j].b.e && afterNew === undefined; n++) afterNew = after.get(n);
  if (afterNew === undefined) return null;
  const input = L.closest('.nb-cell')?.querySelector('.nb-in [data-l]');
  const k = oldLeaves.findIndex((l) => l.e === input);
  if (k < 0 || gone.has(k)) return null;
  let next = null;
  for (const l of newLeaves) if (l.b.s > afterNew && (!next || l.b.s < next.b.s)) next = l;
  if (!next) return null;
  if (next.e.closest('.nb-outs')) return { before: next.e };
  const cell = next.e.closest('.nb-in') && next.e.closest('.nb-cell');
  if (!cell) return null;
  let outs = cell.querySelector(':scope > .nb-outs');
  if (!outs) { outs = el('div', 'nb-outs'); cell.append(outs); }
  return { into: outs };
}

// ----- document formats (see formats.js) -----
// What differs between the kinds of document: how a text becomes HTML with every block stamped with its source lines (data-l,
// and data-k for its kind), the words a source line shows (to find the line inside a block, see locateLine), where the code of
// a code block sits between its delimiters, and the language of its source lines (Source diff).
//   async: the renderer returns a promise (AsciiDoc). Its HTML is made ahead by the code that fetched the text (prepareHtml)
//   and only read when drawing, which stays synchronous.
//   codeFirst: a code block's first rendered line is the line code() names (in markdown: the line after the opening fence).
//   unordered: the page does not draw the blocks in the file's order.
//   shown(line): the line as a quote of it reads (a notebook's line is a JSON string; its text is what was selected).
const DOCS = {
  markdown: { render: (text) => md.render(text), words: srcWords, code: fenceInfo, srcLang: 'markdown' },
  diagram: {
    render: (text, path) => diagramFigure(diagramFileLang(path) || 'mermaid', `0-${lineCount(text)}`, text),
    words: srcWords,
    code: (b) => ({ lang: diagramFileLang(state.file?.filename), a: b.s, b: b.e }), // the whole file is the diagram's source
    srcLang: '',
  },
  asciidoc: {
    async: true,
    // [source,mermaid] (d2, dot) blocks are diagrams, as ```mermaid fences are in markdown
    render: (text) => renderAsciidoc(text, { highlight, diagram: diagramOf }),
    words: adocWords,
    code: adocCode,
    srcLang: 'asciidoc',
  },
  html: {
    async: true,
    codeFirst: true, // a <pre> is stamped with exactly the lines of its text: no delimiter line above it
    render: async (text, path, ref) => {
      const why = notADocument(text);
      if (why) return sourceOnly(text, `This HTML file is not drawn: ${why}. Its source is below; the source diff shows the changes.`);
      // (url(): the file's own folder at its own commit, not the active file's; key: the same text elsewhere is another sheet)
      const r = await renderHtml(text, { highlight, diagram: diagramOf, url: (u) => cssImage(u, path, ref), key: `${ref}:${path}`, scheme: themeNow() }); // (a pinned theme pins the page's too)
      useDocCss(r.scope, r.css);
      return r.html;
    },
    words: htmlWords,
    code: htmlCode,
    srcLang: 'xml',
  },
  notebook: {
    // its JSON lines: a code cell or a text output is stamped with exactly the lines of its text (ipynb.js)
    codeFirst: true,
    unordered: true, // a code cell's outputs come before its source in the file (nbformat sorts keys), after it on the page
    render: (text) => {
      try { return renderNotebook(text, { markdown: (t) => md.render(t), highlight, html: ownHtml }); } catch (e) { return renderFailed(text, e); }
    },
    words: nbWords,
    code: nbCode,
    shown: nbShown, // a line as a quote shows it: the text of the JSON string, not the string
    srcLang: 'json',
  },
};
// HTML a notebook output holds: parsed on its own, so what it leaves open is closed inside its own box and a stray end tag
// cannot close the cell around it; with no block stamps of its own (it is one block). Sanitized with the page, as markdown's.
function ownHtml(h) {
  const t = document.createElement('template');
  t.innerHTML = String(h);
  const ours = ['data-l', 'data-k', 'data-lo', 'data-mv', 'data-nba', 'data-nbatt'];
  for (const e of t.content.querySelectorAll(ours.map((a) => `[${a}]`).join(', '))) for (const a of ours) e.removeAttribute(a);
  return t.innerHTML;
}
const diagramOf = (lang, lines, src) => { const l = diagramLang(lang); return l ? diagramFigure(l, lines, src) : ''; };
// An HTML document's CSS: one sheet per document text, its rules all under that document's wrapper (html.js)
const docCss = new Map();
function useDocCss(scope, css) {
  if (docCss.has(scope) || !css) return;
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css); // (a constructed sheet ignores @import, which html.js drops anyway)
    docCss.set(scope, sheet);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  } catch { /* a document without its styles is still readable */ }
}
function dropDocCss() {
  if (!docCss.size) return;
  const gone = new Set(docCss.values());
  document.adoptedStyleSheets = document.adoptedStyleSheets.filter((x) => !gone.has(x));
  docCss.clear();
}
// url() in a document's CSS: an image in the repo, beside the document (`file`) at its commit (`ref`), as an <img> is read; anything
// else is dropped (html.js)
function cssImage(u, file, ref) {
  const path = state.pr ? resolveRepoPath(dirOf(file), u) : null;
  if (!path || !/\.(png|jpe?g|gif|webp|svg|avif|bmp)$/i.test(path)) return null;
  return '/api/raw?' + new URLSearchParams({ owner: state.pr.owner, repo: state.pr.repo, ref: ref || state.pr.headSha, path });
}
// The file's lines, not counting the empty one after its last newline.
const lineCount = (text) => String(text).replace(/\r?\n$/, '').split(/\r?\n/).length;
const docOf = (v) => DOCS[v?.fmt] || DOCS.markdown;
/** The code block's language and the source lines of its code, in the active file's format. */
const codeInfo = (b, lines = state.lines) => docOf(cur).code(b, lines);
/** Source lines as a quote shows them, in the active file's format. */
const shownRows = (rows) => { const f = docOf(cur).shown; return f ? rows.map(f) : rows; };
/** Render `text` (the file at `path`, at commit `ref`) ahead of drawing it, for a format that renders asynchronously. */
async function prepareHtml(v, text, path, ref) {
  const d = docOf(v);
  if (!d.async || text == null) return;
  v.html = v.html || new Map();
  if (v.html.has(text)) return;
  let html;
  try { html = await d.render(text, path, ref); } catch (e) { html = renderFailed(text, e); }
  v.html.set(text, html);
}
/** The HTML of `text` in the view's format: drawn now, or as prepareHtml made it. */
function htmlOf(v, text, path = v.file.filename) {
  const d = docOf(v);
  if (!d.async) return d.render(text, path);
  return v.html?.get(text) ?? renderFailed(text, new Error('not rendered yet'));
}
// A file whose renderer failed (it did not load, or threw) is still readable and commentable: as one block of its source.
const sourceOnly = (text, message) => `<p class="render-err">${esc(message)}</p>\n`
  + `<pre data-l="0-${lineCount(text)}" data-k="fence"><code>${esc(text)}</code></pre>\n`;
/** A document's HTML for the page: sanitized, or with no sanitizer its source, escaped. */
const docHtml = (v, text, path) => {
  if (!window.DOMPurify) return sourceOnly(text, NO_SANITIZER);
  const html = safeHtml(htmlOf(v, text, path));
  return docOf(v) === DOCS.markdown || docOf(v) === DOCS.notebook ? anchorHeadings(html) : html; // (a notebook's markdown cells too)
};
// GitHub's heading ids (githubSlug): every heading the document draws, an <h2> written as HTML too, numbered in the order they
// come, from the text the page shows (a formula's source, not an image's alt). Each gets GitHub's permalink icon, after its text
// (GitHub's spot, left of it, is where Rico draws its change bars). A heading with nothing in it has none, as on GitHub.
// (Done on the HTML, not on markdown-it's tokens, which do not see the headings of raw HTML.)
function anchorHeadings(html) {
  if (!/<h[1-6][\s>]/i.test(html)) return html;
  const t = document.createElement('template'); // (inert: nothing in it loads)
  t.innerHTML = html;
  const seen = new Map();
  for (const h of t.content.querySelectorAll('h1, h2, h3, h4, h5, h6')) {
    if (!h.firstChild) continue;
    const text = h.textContent;
    const slug = uniqueSlug(seen, githubSlug(text));
    h.dataset.slug = slug;
    h.insertAdjacentHTML('beforeend', `<a class="anchor" aria-label="Permalink: ${esc(text)}" data-slug="${esc(slug)}" href="#${esc(slug)}">${icon('link', { cls: 'octicon-link' })}</a>`);
  }
  return t.innerHTML;
}
const renderFailed = (text, e) => sourceOnly(text, `This file could not be rendered (${String(e?.message || e)}). Its source is below; the source diff shows the changes.`);

function renderDoc(text) {
  closeLinkPop();
  doc.innerHTML = docHtml(cur, text);
  renderRemoved(cur);
  decorateSpec(cur);
  paintBlocks();
  markImageFiles(cur);
  markNbAttachments(cur);
  repaintSince(cur);
  renderDiagrams(cur); // async; diagrams fill in when their renderer is ready
}

/** What the diff makes of lines b.s..b.e of the new file: 'chg' (changed in it), 'ctx' (unchanged, inside it) or 'out'. A new file is all context. */
function diffKind(b, moved = false) {
  let changed = moved;
  for (let l = b.s; l <= b.e && !changed; l++) changed = state.diff.added.has(l);
  return changed && state.file.status !== 'added' ? 'chg' : state.diff.hunks.some((h) => overlaps(b, h.start, h.end)) ? 'ctx' : 'out';
}

// The blocks a link to lines (?lines=) is about: the innermost ones on those lines. Usually leaves; a list item that holds a
// list when the lines are only its own text, which is no block of its own.
function linkedBlocks() {
  const l = state.linked;
  if (!l || l.path !== state.file.filename) return new Set();
  const on = new Set([...doc.querySelectorAll('[data-l]')].filter((e) => !isRemoved(e) && overlaps(blockLines(e), l.from, l.to)));
  for (const e of [...on]) for (let p = e.parentElement?.closest('[data-l]'); p; p = p.parentElement?.closest('[data-l]')) on.delete(p);
  return on;
}

function paintBlocks() {
  const linked = linkedBlocks();
  for (const el of doc.querySelectorAll('[data-l]')) {
    el.classList.remove('chg', 'ctx', 'out', 'gone', 'has-c', 'has-t', 'hl', 'pending');
    el.classList.toggle('linked', linked.has(el));
    if (el.querySelector('[data-l]')) continue; // only leaf blocks get markers
    const b = blockLines(el);
    if (isRemoved(el)) { // old-numbered: only left-side comments and threads concern it
      el.classList.add('gone');
      if ([...state.leftThreads, ...state.threads.filter((t) => t.mixed)].some((t) => t.path === state.file.filename && threadCovers(t, b, true))) el.classList.add('has-t');
      continue;
    }
    el.classList.add(diffKind(b, !!el.dataset.mv)); // moved: unchanged lines that now sit elsewhere (inside a new <details>, say)
    // a file-level thread has no lines (GitHub says line 1): it marks no block; its quote, if any, is highlighted by itself
    if (state.threads.some((t) => t.pending && !t.fileLevel && t.path === state.file.filename && overlaps(b, t.start, t.end))) el.classList.add('has-c');
    if ([...state.threads, ...state.leftThreads.filter((t) => t.mixed)].some((t) => !t.fileLevel && t.path === state.file.filename && threadCovers(t, b, false))) el.classList.add('has-t');
  }
  renderMargin();
}

// ---------- threads in the margin (existing, pending, and the one you just posted) ----------
function groupThreads(list) {
  const byId = new Map(list.map((c) => [c.id, c]));
  const rootOf = (c) => { let r = c; for (let i = 0; r.replyTo && byId.has(r.replyTo) && i < 50; i++) r = byId.get(r.replyTo); return r; };
  const groups = new Map();
  for (const c of list) {
    const r = rootOf(c);
    if (!groups.has(r.id)) groups.set(r.id, { root: r, msgs: [] });
    groups.get(r.id).msgs.push(c);
  }
  const threads = [];
  const removed = [];
  const left = [];
  for (const { root, msgs } of groups.values()) {
    msgs.sort((a, b) => (a.id === root.id ? -1 : b.id === root.id ? 1 : Date.parse(a.createdAt) - Date.parse(b.createdAt)));
    const end = root.line ?? root.originalLine ?? 1;
    const side = root.side === 'LEFT' ? 'LEFT' : 'RIGHT';
    const from = root.startLine ?? root.originalStartLine ?? null;
    // Made on github.com, a range can start on the other side of the diff: its first line is then numbered in the other file, and
    // says nothing about this one. The thread stays on its last line (where GitHub shows it); what it covers is read from the diff (threadSpan).
    const mixed = from != null && root.startSide && root.startSide !== side ? { side: root.startSide, line: from } : null;
    const start = mixed ? end : Math.min(end, from ?? end);
    const th = { id: root.id, kind: 'review', path: root.path, start, end, msgs, side, outdated: root.line == null && !root.fileLevel, fileLevel: !!root.fileLevel, info: root.thread || null, pending: !!root.pending, ...(mixed ? { mixed } : {}) };
    if (th.side === 'LEFT' || mixed) removed.push(root.path); // it needs the old file
    if (th.side === 'LEFT') { left.push(th); continue; } // base-file line numbers: shown in the source diff
    threads.push(th);
  }
  return { threads, removed, left };
}

/**
 * The lines a thread covers when it starts on one side of the diff and ends on the other: {old: Set, new: Set}, read from the
 * file's diff (so only once the file has loaded). null for every other thread, and for one whose lines the diff no longer has.
 */
function threadSpan(th) {
  if (!th.mixed || th.outdated) return null;
  const rows = views.get(th.path)?.rows;
  if (!rows?.length) return null;
  if (th.spanOf !== rows) {
    const sp = mixedSpan(rows, th.mixed, { side: th.side, line: th.end });
    th.spanOf = rows;
    th.span = sp && { old: new Set(sp.old), new: new Set(sp.new) };
  }
  return th.span;
}
/** Is this block (its lines b; removed text is numbered in the old file) among the lines the thread is on? */
function threadCovers(th, b, removed) {
  const sp = threadSpan(th);
  if (sp) { const set = removed ? sp.old : sp.new; for (let n = b.s; n <= b.e; n++) if (set.has(n)) return true; return false; }
  return (th.side === 'LEFT') === removed && overlaps(b, th.start, th.end);
}

const issueThread = (c) => ({ id: 'i' + c.id, kind: 'issue', msgs: [c], side: 'RIGHT' });

/** Take comments from the server (the PR, or a refresh), keeping the ones still being posted. */
function applyComments(data) {
  const local = [...state.threads, ...state.leftThreads].filter((t) => t.local);
  const g = groupThreads(data.comments || []);
  for (const t of g.threads) applyReanchor(t);
  state.threads = g.threads;
  state.leftThreads = g.left;
  state.removed = g.removed;
  for (const t of local) (t.side === 'LEFT' ? state.leftThreads : state.threads).push(t);
  state.prThreads = [...(data.prComments || []).map(issueThread), ...state.prThreads.filter((t) => t.local)];
  if (data.viewer) state.me = data.viewer;
  state.pendingReview = data.pendingReview || null;
  state.canThread = !!data.canThread;
}

const hue = (str) => [...str].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 360, 7);
function ago(iso) {
  const d = (Date.now() - Date.parse(iso)) / 1000;
  if (!(d >= 0)) return '';
  for (const [name, sec] of [['year', 31536000], ['month', 2592000], ['day', 86400], ['hour', 3600], ['minute', 60]]) {
    if (d >= sec) { const n = Math.floor(d / sec); return n === 1 && name === 'day' ? 'yesterday' : `${n} ${name}${n > 1 ? 's' : ''} ago`; }
  }
  return 'just now';
}
const ASSOC = { OWNER: 'Owner', MEMBER: 'Member', COLLABORATOR: 'Collaborator', CONTRIBUTOR: 'Contributor', FIRST_TIME_CONTRIBUTOR: 'First-time contributor' };
function avatarEl(user, url) {
  const initial = () => { const a = el('span', 'av', (user[0] || '?').toUpperCase()); a.style.background = `hsl(${hue(user)} 55% 42%)`; return a; };
  if (!url) return initial();
  const img = el('img', 'avatar');
  img.alt = '';
  img.src = url;
  img.loading = 'lazy';
  img.referrerPolicy = 'no-referrer';
  img.addEventListener('error', () => img.replaceWith(initial()), { once: true });
  return img;
}

const EMOJI = { '+1': '👍', '-1': '👎', laugh: '😄', hooray: '🎉', confused: '😕', heart: '❤️', rocket: '🚀', eyes: '👀' };
const btn = (label, cls = 'btn', title) => { const b = el('button', cls, label); b.type = 'button'; if (title) b.title = title; return b; };
/** Show an error under a form; a signed-out failure also offers the way back in (the typed text is already saved). */
function showErr(node, e) {
  node.textContent = e.message || String(e);
  if (e.signin || (state.preview && /sign in/i.test(e.message || ''))) {
    const a = node.appendChild(el('a', null, ' Sign in with GitHub'));
    a.href = signinUrl();
    node.append(' — your text is saved and will be here when you are back.');
  }
}

function reactionsRow(c, th, rerender, host) {
  const row = el('div', 'reacts');
  const err = el('div', 'err');
  const toggle = async (content) => {
    const mine = (c.reactions || []).find((r) => r.content === content && r.mine);
    if (mine && !c.nodeId) return;
    const before = JSON.stringify(c.reactions || []);
    const list = (c.reactions || []).map((r) => ({ ...r }));
    const cur1 = list.find((r) => r.content === content);
    if (mine) { cur1.count--; cur1.mine = false; } else if (cur1) { cur1.count++; cur1.mine = true; } else list.push({ content, count: 1, mine: true });
    c.reactions = list.filter((r) => r.count > 0);
    rerender();
    try {
      await apiPost('/api/reaction', { ...prRef(), kind: th.kind, commentId: c.id, content, ...(mine ? { remove: true, nodeId: c.nodeId } : {}) });
    } catch (e) { c.reactions = JSON.parse(before); rerender(); showErr(err, e); host.append(err); }
  };
  for (const r of c.reactions || []) {
    const b = btn(`${EMOJI[r.content] || r.content} ${r.count}`, 'react' + (r.mine ? ' mine' : ''), `${r.content}${r.mine ? ' (you)' : ''}`);
    b.disabled = state.preview;
    b.addEventListener('click', () => toggle(r.content));
    row.append(b);
  }
  let add = null;
  if (!state.preview) { // the ☺ lives in the comment's header, so a comment without reactions costs no extra row
    add = btn('☺', 'react add', 'Add a reaction');
    add.setAttribute('aria-label', 'Add a reaction');
    add.addEventListener('click', () => {
      const old = host.querySelector('.picker');
      if (old) return old.remove();
      const pick = el('span', 'picker');
      for (const [k, e] of Object.entries(EMOJI)) { const b = btn(e, 'react', k); b.addEventListener('click', () => toggle(k)); pick.append(b); }
      (host.querySelector('.who') || host).append(pick); // under the comment's header, however many rows that has
    });
  }
  return { row: row.childNodes.length ? row : null, add };
}

// The reaction picker goes away on a click anywhere else, or Escape (the ☺ that opened it closes it too).
document.addEventListener('click', (e) => {
  if (e.target.closest?.('.picker')) return;
  const add = e.target.closest?.('.react.add'); // its own picker is its to open and close; another comment's goes
  for (const p of document.querySelectorAll('.picker')) if (!add || !p.parentElement?.contains(add)) p.remove();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') for (const p of document.querySelectorAll('.picker')) p.remove(); });

/** A ```suggestion block reads as a diff against the lines it replaces, like on GitHub. */
function showSuggestions(text, th, c) {
  for (const code of text.querySelectorAll('pre > code.language-suggestion')) {
    const next = code.textContent.replace(/\n$/, '');
    const old = th.kind === 'review' && th.side !== 'LEFT' && !th.outdated && !th.fileLevel && !th.mixed ? views.get(th.path)?.lines?.slice(th.start - 1, th.end) : null;
    const box = el('div', 'sugg');
    box.append(el('div', 'sugg-head', 'Suggested change'));
    for (const r of old ? lineDiff(old, next === '' ? [] : next.split('\n')) : (next === '' ? [] : next.split('\n')).map((t) => ({ type: 'add', text: t }))) {
      const row = el('div', 'sg-' + r.type);
      row.append(el('span', 'sg-mark', r.type === 'add' ? '+' : r.type === 'del' ? '−' : ' '), el('code', null, r.text || ' '));
      box.append(row);
    }
    code.parentElement.replaceWith(box);
  }
  // an edit proposed outside the diff comes as a ```diff block on a file comment: the same box, with no one-click apply to promise
  // (only the comment Rico wrote that way: the first of the thread, headed by the lines it is about. Other diffs are just diffs)
  if (th.fileLevel && c === th.msgs[0] && parseQuote(c.body).lines) for (const code of text.querySelectorAll('pre > code.language-diff')) {
    const rows = code.textContent.replace(/\n$/, '').split('\n');
    if (!rows.every((r) => /^[-+ ]/.test(r) || r === '')) continue;
    const box = el('div', 'sugg');
    box.append(el('div', 'sugg-head', 'Suggested change · apply by hand'));
    for (const r of rows) {
      const type = r[0] === '+' ? 'add' : r[0] === '-' ? 'del' : 'ctx';
      const row = el('div', 'sg-' + type);
      row.append(el('span', 'sg-mark', type === 'add' ? '+' : type === 'del' ? '−' : ' '), el('code', null, r.slice(1) || ' '));
      box.append(row);
    }
    (code.closest('.highlight') || code.parentElement).replaceWith(box);
  }
}

const armedDeletes = new Map(); // comment id -> when its Delete was first clicked
function msgEl(c, th, rerender) {
  const d = el('div', 'msg' + (c.failed ? ' failed' : ''));
  const who = el('div', 'who');
  const when = el('a', null, c.posting ? 'posting…' : `commented${isCommit() ? ` on ${state.pr.sha.slice(0, 7)}` : ''} ${ago(c.createdAt)}`);
  if (!c.posting && /^https:\/\//.test(c.url || '')) { when.href = c.url; when.target = '_blank'; when.rel = 'noopener noreferrer'; when.title = 'Link to this comment on GitHub'; }
  who.append(avatarEl(c.user, c.avatar), el('b', null, c.user), when);
  if (c.edited ?? (c.updatedAt && c.createdAt && Date.parse(c.updatedAt) - Date.parse(c.createdAt) > 2000)) who.append(el('span', 'edited', 'edited'));
  if (ASSOC[c.assoc]) who.append(el('span', 'badge', ASSOC[c.assoc]));
  if (c.pending) who.append(tipped(el('span', 'badge', 'Pending'), 'Part of your pending review: only you see it until you submit'));
  const text = el('div', 'text markdown-body');
  if (window.DOMPurify) text.innerHTML = safeHtml(mdc.render(c.body));
  else { text.classList.add('plain'); text.textContent = c.body; }
  showSuggestions(text, th, c);
  const err = el('div', 'err');
  const rx = !c.posting && !c.failed ? reactionsRow(c, th, rerender, d) : { row: null, add: null };
  if (!c.posting && !c.failed && !state.preview && (c.canUpdate || c.canDelete || rx.add)) {
    const acts = el('span', 'macts');
    if (rx.add) acts.append(rx.add);
    if (c.canUpdate) {
      const edit = btn('Edit', 'linkish');
      edit.addEventListener('click', () => {
        const ta = el('textarea');
        ta.rows = 4; ta.value = c.body;
        const save1 = btn('Update comment', 'btn btn-primary');
        const cancel = btn('Cancel');
        const form = el('div', 'reply');
        const row = el('div', 'row');
        row.append(save1, cancel);
        form.append(ta, row, err);
        text.replaceWith(form);
        ta.focus();
        cancel.addEventListener('click', rerender);
        save1.addEventListener('click', async () => {
          if (!ta.value.trim()) return;
          save1.disabled = true;
          try {
            const res = await apiPost('/api/comment/edit', { ...prRef(), kind: th.kind, commentId: c.id, text: ta.value, pending: !!c.pending, nodeId: c.nodeId || null });
            c.body = res.body; c.updatedAt = res.updatedAt; c.edited = true;
            rerender();
          } catch (e) { showErr(err, e); save1.disabled = false; }
        });
      });
      acts.append(edit);
    }
    if (c.canDelete) {
      const armed = () => armedDeletes.get(c.id) > Date.now() - 4000; // survives a re-render and a refresh (new objects) between the two clicks
      const del = btn(armed() ? 'Really delete?' : 'Delete', 'linkish danger');
      del.addEventListener('click', async () => {
        if (!armed()) {
          armedDeletes.set(c.id, Date.now());
          del.textContent = 'Really delete?';
          setTimeout(() => { if (!armed() && del.isConnected) del.textContent = 'Delete'; }, 4100);
          return;
        }
        armedDeletes.delete(c.id);
        del.disabled = true;
        try {
          await apiPost('/api/comment/delete', { ...prRef(), kind: th.kind, commentId: c.id });
          th.msgs = th.msgs.filter((m) => m !== c);
          if (!th.msgs.length) removeThread(th);
          rerender();
          refreshComments(true);
        } catch (e) { showErr(err, e); del.disabled = false; del.textContent = 'Delete'; }
      });
      acts.append(del);
    }
    who.append(acts);
  }
  d.append(who, text);
  if (c.failed) {
    err.textContent = '';
    showErr(err, { message: `Not posted: ${c.failed}`, signin: c.signin });
    const row = el('div', 'row');
    const retry = btn('Try again', 'btn btn-primary');
    retry.addEventListener('click', () => th.retry && th.retry());
    const drop = btn('Discard');
    drop.addEventListener('click', () => { removeThread(th); rerender(); });
    row.append(retry, drop);
    d.append(err, row);
  } else { if (rx.row) d.append(rx.row); d.append(err); }
  return d;
}

function removeThread(th) {
  state.threads = state.threads.filter((t) => t !== th);
  state.leftThreads = state.leftThreads.filter((t) => t !== th);
  state.prThreads = state.prThreads.filter((t) => t !== th);
}

function threadCard(th, rerender) {
  const owner = cur; // the file this thread belongs to (callbacks may run while another file is active)
  rerender = rerender || (() => refreshView(owner));
  const resolved = !!th.info?.resolved;
  const card = el('div', 'thread' + (th.outdated ? ' outdated' : '') + (movedOrChanged(th) ? ' reanchored' + (th.reanchor.how === 'fuzzy' ? ' fuzzy' : '') : '') + (th.pending ? ' pending' : '') + (th.kind === 'issue' ? ' pr-level' : '') + (resolved ? ' resolved' : '') + (th.local ? ' local' : ''));
  card.dataset.id = th.id;
  if (resolved && !th.open) { // a resolved thread folds to one line, like Google Docs
    const first = th.msgs[0];
    const m = el('div', 'rmark');
    const show = btn('Show', 'linkish');
    show.addEventListener('click', () => { th.open = true; rerender(); });
    m.append(el('span', 'tick', '✓'), el('span', null, ' Resolved · '), el('b', null, first.user), el('span', 'rtext', ' ' + foldedText(first.body)), show);
    card.append(m);
    return card;
  }
  // Long threads fold to the first and the last message; the middle sits behind a "more replies" row. Hovering a moment
  // (or focusing) PEEKS: the full card floats over its neighbours without moving them. Clicking PINS it open in place.
  const n = th.msgs.length;
  const draft = !!draftGet('reply:' + th.id);
  const folded = n >= 3 && !th.pinned && !draft;
  const clamped = !th.pinned && !draft && th.msgs.some((m) => m.body.length > 420);
  if (folded) card.classList.add('folded');
  if (clamped) card.classList.add('clamped');
  const mid = el('div', 'mid');
  th.msgs.forEach((m, i) => {
    const d = msgEl(m, th, rerender);
    if (i === 0 && (th.outdated || th.fileLevel)) {
      const [label, tip] = th.fileLevel
        ? th.applied ? ['Outside the diff · applied', 'The file now reads as this edit proposed']
          : th.lost ? ['Outside the diff · text not found', 'The lines this edit was suggested for are no longer in the file as they were']
          : (parseQuote(th.msgs[0].body).lines ? ['Outside the diff', 'On text the diff does not include. GitHub shows it as a comment on the file'] : ['On the file', 'A comment on the file, not on any of its lines'])
        : movedOrChanged(th) ? (th.reanchor.how === 'fuzzy' ? ['Outdated · probably here', 'The text changed after this was written. This is the closest match'] : ['Outdated · moved', 'The lines changed after this was written. The same text was found here'])
          : state.reanchored.get(rkey(th)) === null ? ['Outdated · text not found', 'The text this was written on is no longer in the file'] : ['Outdated', 'The lines this was written on have changed since'];
      d.querySelector('.who').append(tipped(el('span', 'badge' + (th.outdated && !th.fileLevel ? ' is-outdated' : ''), label), tip));
      const at = writtenAt(th);
      if (at) d.querySelector('.who').append(at);
    }
    if (m.bot) d.querySelector('.who')?.append(tipped(el('span', 'badge bot', 'Agent'), 'Written by a bot or an AI agent'));
    if (i === 0 && th.kind === 'issue') d.querySelector('.who').append(tipped(el('span', 'badge where', `On the ${where()}`), `A comment on the ${where()} as a whole. It is shown here because it quotes this text`));
    if (folded && i > 0 && i < n - 1) mid.append(d); else card.append(d);
    if (i === 0 && th.reanchor) { const tn = thenNowEl(th); if (tn) card.append(tn); }
    if (folded && i === 0) {
      const more = btn('', 'more linkish');
      const who = [...new Set(th.msgs.slice(1, -1).map((x) => x.user))];
      for (const u of who.slice(0, 3)) more.append(avatarEl(u, th.msgs.find((x) => x.user === u).avatar));
      more.append(el('span', null, `${n - 2} more repl${n - 2 === 1 ? 'y' : 'ies'}`));
      more.title = 'Show every reply';
      more.addEventListener('click', () => { th.pinned = true; rerender(); });
      card.append(more, mid);
    }
  });
  if (clamped || folded) {
    let timer = 0;
    card.addEventListener('mouseenter', () => { timer = setTimeout(() => card.classList.add('peek'), 300); });
    card.addEventListener('mouseleave', () => { clearTimeout(timer); card.classList.remove('peek'); });
    card.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible') && e.target.tagName !== 'TEXTAREA') card.classList.add('peek'); }); // keyboard focus peeks; a mouse click must not shift the layout under the pointer
    card.addEventListener('focusout', (e) => { if (!card.contains(e.relatedTarget)) card.classList.remove('peek'); });
  }
  if (clamped) {
    const more = btn('Show more', 'linkish showmore');
    more.addEventListener('click', () => { th.pinned = true; rerender(); });
    card.append(more);
  }
  if (th.local) return card;
  const acts = el('div', 'tacts');
  let restoreReply = null;
  if (th.kind === 'review' && th.info?.canReply !== false) {
    const replyBtn = btn('Reply');
    const openReply = (text = '', focus = true) => {
      const form = el('div', 'reply');
      const ta = el('textarea');
      ta.rows = 2; ta.placeholder = 'Reply… (Ctrl/Cmd+Enter to send)'; ta.value = text;
      th.pinned = true; card.classList.add('opened'); // replying shows the whole thread
      const row = el('div', 'row');
      const send = btn('Reply', 'btn btn-primary');
      const cancel = btn('Cancel');
      const err = el('div', 'err');
      const doSend = async () => {
        const body = ta.value.trim();
        if (!body) return;
        send.disabled = true;
        err.textContent = '';
        try {
          const res = await apiPost('/api/reply', { ...prRef(), commentId: th.id, text: body, ...(th.info?.id ? { threadId: th.info.id } : {}) }); // the thread id lets the reply join a pending review
          res.canUpdate = res.canDelete = true;
          th.msgs.push(res);
          draftSet('reply:' + th.id, null);
          rerender();
        } catch (e) { showErr(err, e); send.disabled = false; }
      };
      send.addEventListener('click', doSend);
      cancel.addEventListener('click', () => { draftSet('reply:' + th.id, null); form.remove(); replyBtn.hidden = false; rerender(); });
      ta.addEventListener('input', () => draftSet('reply:' + th.id, ta.value));
      ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); doSend(); } if (e.key === 'Escape') cancel.click(); });
      row.append(send, cancel);
      form.append(ta, row, err);
      replyBtn.hidden = true;
      acts.before(form);
      if (focus) ta.focus();
      if (focus) withView(owner, layoutMargin);
    };
    replyBtn.addEventListener('click', () => openReply());
    acts.append(replyBtn);
    const saved = draftGet('reply:' + th.id);
    if (saved) restoreReply = () => openReply(saved, false);
  }
  if (th.kind === 'review' && !state.preview && th.info) {
    const flip = async (resolve) => {
      const b = card.querySelector('.rbtn');
      b.disabled = true;
      try {
        const out = await apiPost('/api/thread/resolve', { ...prRef(), threadId: th.info.id, resolved: resolve });
        Object.assign(th.info, { resolved: out.resolved, canResolve: out.canResolve, canUnresolve: out.canUnresolve });
        th.open = false;
        rerender();
      } catch (e) { b.disabled = false; const er = el('div', 'err'); showErr(er, e); card.append(er); }
    };
    if (resolved) { const b = btn('Reopen', 'btn rbtn'); b.disabled = !th.info.canUnresolve; b.addEventListener('click', () => flip(false)); acts.append(b); const hide = btn('Hide', 'linkish'); hide.addEventListener('click', () => { th.open = false; rerender(); }); acts.append(hide); }
    else if (th.info.canResolve) { const b = btn('Resolve', 'btn rbtn'); b.addEventListener('click', () => flip(true)); acts.append(b); }
  }
  if (acts.childNodes.length) card.append(acts);
  if (restoreReply) restoreReply(); // unsent reply text comes back with the card
  return card;
}

let marginItems = [];
state.placed = new Map(); // PR-level thread id -> the file whose margin shows it

// GitHub stores whole lines; the words a comment is about are found again from the quote it carries (no hidden metadata).
/** DOM Range over characters [start, end) of an element's text. */
function domRange(root, start, end) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const r = document.createRange();
  let pos = 0;
  let a = false;
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const len = n.data.length;
    if (!a && start < pos + len) { r.setStart(n, Math.max(0, start - pos)); a = true; }
    if (a && end <= pos + len) { r.setEnd(n, Math.max(0, end - pos)); return r; }
    pos += len;
  }
  return null;
}
/**
 * The rendered words that source line `line` holds in a block of view `v` (lineWordSpan), to tell which of a short quote's
 * places ("A", "left") a comment is on. Null when there is no telling: no line, a merged block (two files' words), code.
 */
function lineSpan(v, block, line) {
  if (!line || !v || !block.dataset.l || block.matches('.wmerge, .cmerge') || ['fence', 'diagram'].includes(block.dataset.k)) return null;
  const lines = isRemoved(block) ? v.oldLines : v.lines;
  if (!lines) return null;
  const [a, z] = block.dataset.l.split('-').map(Number);
  return lineWordSpan(lines, trimBlock(lines, a, z), line, wordCount(block.textContent), docOf(v).words);
}
/**
 * Ranges for the exact words of a quote, looked for (paragraph by paragraph, in order) in the given blocks. `line`: the line
 * the comment is on, where its first paragraph starts (a word that is in the block more than once is the one there).
 */
function quoteRanges(blocks, quote, v, line) {
  const out = [];
  let from = 0;
  for (const [k, part] of quoteParts(quote).entries()) {
    for (let i = from; i < blocks.length; i++) {
      const hit = k === 0 && line ? pickQuote(blocks[i].textContent, part, lineSpan(v, blocks[i], line)) : findQuote(blocks[i].textContent, part);
      const r = hit && domRange(blocks[i], hit.start, hit.end);
      if (r) { out.push(r); from = i; break; }
    }
  }
  return out;
}
/** Everything the margin marks as a comment's own words (all files), plus the hovered thread's. */
function paintQuoteHighlights() {
  if (!('highlights' in CSS)) return;
  const all = [];
  for (const v of views.values()) for (const it of v.marginItems || []) if (it.ranges?.length) all.push(...it.ranges);
  CSS.highlights.delete('rico-thread');
  if (all.length) CSS.highlights.set('rico-thread', new Highlight(...all));
}
function hoverRanges(ranges) {
  if (!('highlights' in CSS)) return;
  CSS.highlights.delete('rico-hl');
  if (ranges?.length) CSS.highlights.set('rico-hl', new Highlight(...ranges));
}

/** The block a PR-level comment's quote points at in this file, or null (it then lives under General). */
function issueBlocks(th, path, leaves) {
  const q = parseQuote(th.msgs[0].body);
  if (q.path && q.path !== path) return null;
  // A short quote ("A", "left") is in many blocks: the one on the line the header names, else (the file moved on) the nearest
  const at = q.lines && q.path === path ? q.lines.start : null;
  const quoted = (l) => findQuote(l.e.textContent, q.quote);
  let hit = null;
  if (q.quote && at) {
    hit = leaves.find((l) => overlaps(l.b, at, at) && quoted(l));
    if (!hit) {
      const dist = (l) => Math.abs(l.b.s - at);
      hit = leaves.filter(quoted).reduce((a, b) => (!a || dist(b) < dist(a) ? b : a), null);
    }
  } else if (q.quote) hit = leaves.find(quoted);
  if (hit) return [hit.e];
  // No findable prose quote (a fenced code or diagram quote, or one shortened with "…"): the header Rico wrote,
  // **`path` L32–65**, still says which lines it is about. Lines are new-file lines: removed text is always in the diff.
  if (q.path !== path || !q.lines) return null;
  let { start, end } = q.lines;
  // An edit suggested outside the diff says what the lines were: when the file has moved on, they are looked for again
  const was = th.fileLevel ? proposalOld(th.msgs[0].body) : null;
  if (was?.length) {
    const lines = views.get(path)?.lines || [];
    const next = proposalNew(th.msgs[0].body) || [];
    let at = findLines(lines, was, start);
    let n = was.length;
    th.applied = false;
    if (!at && next.length) { at = findLines(lines, next, start); n = next.length; th.applied = !!at; } // not as it was, but as proposed: the edit was made
    th.lost = !at;
    if (at) { start = at; end = at + n - 1; }
  }
  const blocks = leaves.filter((l) => overlaps(l.b, start, end)).map((l) => l.e);
  return blocks.length ? blocks : null;
}

/** PR-level comments nobody can point at: no quote, or the quoted text is not in any file shown. */
function renderGeneral() {
  const box = $('#general');
  if (!box) return;
  const items = state.prThreads.filter((t) => {
    if (state.placed.has(t.id)) return false;
    const q = parseQuote(t.msgs[0].body);
    const v = q.quote && q.path ? views.get(q.path) : null;
    return !(v && !v.loaded); // its file has not loaded yet: it may still find its place
  });
  box.textContent = '';
  box.hidden = !items.length;
  if (!items.length) return;
  box.append(el('h3', null, `On the ${where()} · ${items.length} comment${items.length > 1 ? 's' : ''}`));
  for (const t of items) { const c = threadCard(t, renderGeneral); c.querySelector('.badge.where')?.remove(); box.append(c); } // the heading says where
}
// An outdated thread's lines are gone from the pull request as it is now, but not from the commit it was written on: a badge
// names that commit and opens it here, at the file, with those lines marked. (New-file lines only: a commit page draws its own
// parent as the old side, not the pull request's base.)
function writtenAt(th) {
  const sha = th.msgs[0].originalCommit;
  if (!th.outdated || th.fileLevel || th.kind !== 'review' || th.side !== 'RIGHT' || !sha || isCommit() || !state.pr) return null;
  const to = th.reanchor ? th.reanchor.origEnd : th.end; // (a thread found again sits on today's lines: these are the ones it was made on)
  const from = th.mixed ? to : th.reanchor ? th.reanchor.origStart : th.start; // one that starts on the old side: its start is no line of this file
  const a = el('a', 'badge commit', `commit ${sha.slice(0, 7)}`);
  a.href = commitPath({ owner: state.pr.owner, repo: state.pr.repo, sha }) + '?' + new URLSearchParams({ file: th.path, lines: from === to ? String(from) : `${from}-${to}` });
  a.title = `See what this was written on: opens commit ${sha.slice(0, 7)} at ${from === to ? `line ${from}` : `lines ${from} to ${to}`} of this file`;
  return a;
}
// The clean view's placeholder for a thread on removed text: who, the first words, and the way to the thread and its text.
function goneMark(v, th) {
  const first = th.msgs[0];
  const m = el('div', 'gmark');
  m.title = 'A thread on text this change removed, which this view does not draw';
  const show = btn('Show in rich diff', 'linkish');
  show.addEventListener('click', async () => { setMode(v, 'rendered'); await focusThread(th); });
  m.append(el('span', 'gone-what', 'On removed text · '), el('b', null, first.user), el('span', 'rtext', ' ' + foldedText(first.body)), show);
  return m;
}
function renderMargin() {
  if (!cur || !margin) return;
  cur.track.textContent = '';
  cur.svg.textContent = '';
  marginItems = cur.marginItems = [];
  if (!state.file) return;
  const path = state.file.filename;
  const all = textBlocks(doc).map((e) => ({ e, b: blockLines(linesEl(e)), rm: isRemoved(e) }));
  const newLeaves = all.filter((l) => !l.rm);
  const oldLeaves = all.filter((l) => l.rm);
  const oldToNew = oldToNewMap(cur.rows);
  const raw = [
    ...state.threads.filter((t) => t.path === path).map((t) => {
      // a file-level thread has no lines: it goes where its quote (or the L-range Rico wrote) points, else beside the file's first block
      const about = t.fileLevel ? issueBlocks(t, path, newLeaves) : null;
      const blocks = t.fileLevel ? about || (newLeaves.length ? [newLeaves[0].e] : null) : null;
      // about the whole file: it sits by the top of the file but is not about that block, so hovering it lights up nothing
      return { th: t, card: threadCard(t), start: t.start, end: t.end, id: t.id, side: 'RIGHT', whole: t.fileLevel && !about, ...(blocks ? { blocks, fixed: true } : {}) };
    }),
    ...state.leftThreads.filter((t) => t.path === path).map((t) => ({ th: t, card: threadCard(t), start: t.start, end: t.end, id: t.id, side: 'LEFT' })),
  ];
  const placedBefore = [...state.placed].filter(([, p]) => p === path).map(([id]) => id).join();
  for (const [id, p] of state.placed) if (p === path) state.placed.delete(id);
  for (const t of state.prThreads) { // PR-level comments that quote text from this file sit beside it
    const blocks = issueBlocks(t, path, newLeaves);
    if (!blocks) continue;
    state.placed.set(t.id, path);
    raw.push({ th: t, card: threadCard(t), start: 0, end: 0, id: t.id, side: 'RIGHT', blocks, fixed: true });
  }
  if ([...state.placed].filter(([, p]) => p === path).map(([id]) => id).join() !== placedBefore) renderFiles(); // the tree counts them
  let unplaced = 0;
  // The clean view draws no removed blocks: a thread on one goes where that text was (see renderRemoved). `on`: is this old block its text?
  const goneBlocks = (it, on) => {
    const at = (cur.goneAt || []).filter((g) => g.e && on(g.b));
    it.gone = at.length > 0;
    if (it.gone && !at.every((g) => g.pair)) it.whole = true; // beside a block that is not what became of it: parked there, not about it
    return [...new Set(at.map((g) => g.e))];
  };
  for (const it of raw) {
    let blocks;
    if (it.fixed) blocks = it.blocks;
    else if (threadSpan(it.th)) { // from one side of the diff to the other: all the text between, removed and current, in page order
      blocks = all.filter((l) => threadCovers(it.th, l.b, l.rm)).map((l) => l.e);
      if (!blocks.length) blocks = goneBlocks(it, (b) => threadCovers(it.th, b, true));
      if (!blocks.length) { unplaced++; continue; }
    } else if (it.side === 'LEFT') {
      blocks = oldLeaves.filter((l) => overlaps(l.b, it.start, it.end)).map((l) => l.e); // beside the removed block it is about
      // an old block that was merged into its new self is collapsed, wherever it happens to sit: the thread is beside the merged block
      blocks = blocks.map((e) => (e.closest('.away') && doc.querySelector(`[data-lo="${e.dataset.l}"]`)) || e);
      if (!blocks.length) blocks = goneBlocks(it, (b) => overlaps(b, it.start, it.end));
      if (!blocks.length) { // a comment on an unchanged old line: its new-file counterpart
        const n = oldToNew.get(it.end);
        if (n) blocks = newLeaves.filter((l) => overlaps(l.b, n, n)).map((l) => l.e);
      }
      if (!blocks.length) { unplaced++; continue; }
    } else {
      blocks = newLeaves.filter((l) => overlaps(l.b, it.start, it.end)).map((l) => l.e);
      if (!blocks.length) blocks = attachmentBlocks(it.start, it.end); // the bytes of a picture pasted into a notebook cell: the picture
      if (!blocks.length && newLeaves.length) { // outdated lines that no longer exist: nearest block
        it.exact = false;
        const dist = (l) => (l.b.e < it.start ? it.start - l.b.e : l.b.s - it.end);
        blocks = [newLeaves.reduce((a, b) => (dist(b) < dist(a) ? b : a)).e];
      }
    }
    it.blocks = blocks;
    it.th.sinceChanged = !!(state.since && !it.whole && blocks.some((b) => b.classList.contains('since')));
    if (it.th.sinceChanged) it.card.querySelector('.who')?.append(tipped(el('span', 'badge changed', 'Text changed'), 'The text this thread is on changed since the point you are comparing with'));
    if (it.gone) { // the clean view does not draw its text: beside the page the thread is one line that leads to it (see .gone-stub)
      it.card.querySelector('.who')?.append(tipped(el('span', 'badge gone-text', 'On removed text'), 'This thread is on text the change removed, which this view does not draw. The rich diff and the source diff show it'));
      it.card.classList.add('gone-stub');
      it.card.prepend(goneMark(cur, it.th));
    }
    const pq = parseQuote(it.th.msgs[0].body);
    const q = pq.quote; // outdated lines found no block of their own, so there is nothing exact to show
    it.qline = pq.lines && pq.path === path ? pq.lines.start : (!it.th.mixed && it.start) || null; // the line the quote starts on: Rico's L-range header, else the thread's own (one that starts on the old side: none)
    it.ranges = q && it.exact !== false ? quoteRanges(blocks, q, cur, it.qline) : [];
    it.card.addEventListener('mouseenter', () => { if (it.ranges.length) hoverRanges(it.ranges); else if (!it.whole) it.blocks.forEach((b) => b.classList.add('hl')); });
    it.card.addEventListener('mouseleave', () => { hoverRanges(null); it.blocks.forEach((b) => b.classList.remove('hl')); });
    cur.track.append(it.card);
    it.ribbon = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    cur.svg.append(it.ribbon);
    it.card.addEventListener('mouseenter', () => { it.hot = true; scheduleSync(); });
    it.card.addEventListener('mouseleave', () => { it.hot = false; scheduleSync(); });
    marginItems.push(it);
  }
  if (unplaced) { // the old file was unavailable, or the line is not part of what is shown
    const n = el('div', 'note', `${unplaced} thread${unplaced > 1 ? 's' : ''} on removed lines not shown here (see the source diff).`);
    n.dataset.note = '1';
    cur.track.append(n);
  }
  renderGeneral();
  paintQuoteHighlights();
  layoutMargin();
  scheduleTicks();
  scheduleQueue();
}

// Change bars: one fixed gutter column at the document's left edge, whatever the nesting, so they read as a clean
// line of marks like GitHub's rich diff. Each bar spans the element's text (not its heading padding or underline).
function layoutBars(root) {
  let layer = root.querySelector(':scope > .rico-bars');
  if (!layer) {
    layer = el('div', 'rico-bars');
    layer.setAttribute('aria-hidden', 'true');
    root.prepend(layer);
  }
  const base = root.getBoundingClientRect().top;
  // two columns: the PR's own diff at the document's edge, and, beside the text, what changed since the baseline (amber; dashed
  // red where text was removed), so "changed in this PR" and "changed since I looked" can be told apart down the whole page
  // a <summary> is the line of its <details> that always shows: it goes by the lines the <details> tag itself is written on
  const kindOf = (e) => (e.tagName === 'SUMMARY' ? diffKind(blockLines(e.parentElement)) : e.classList.contains('since-gone') ? undefined : e.classList.contains('rm') ? 'del' : e.classList.contains('chg') ? 'chg' : e.classList.contains('ctx') ? 'ctx' : e.classList.contains('out') ? 'out' : null);
  const sinceKind = (e) => (e.tagName === 'SUMMARY' ? undefined : e.classList.contains('since-gone') ? 'sgone' : e.classList.contains('since') ? 'since' : null);
  const what = state.since ? ({ review: 'your review', visit: 'your last visit' }[state.since.kind] || state.since.sha.slice(0, 7)) : '';
  const bars = [
    ...(state.file?.ref ? [] : barRuns(root, kindOf)), // (a file the change leaves alone is all "outside the diff": a bar by every block says nothing)
    ...(state.since ? barRuns(root, sinceKind) : []),
  ].map((x) => {
    const bar = document.createElement('i');
    bar.className = x.kind;
    bar.style.top = (x.top - base + 2) + 'px';
    bar.style.height = Math.max(4, x.bottom - x.top - 4) + 'px';
    bar.dataset.tip = (x.kind === 'since' ? `Changed since ${what}` : x.kind === 'sgone' ? `Text removed since ${what}` : BAR_TIPS[x.kind]()) + (x.fold && !OUTLINE.has(x.kind) ? ', inside a closed section' : '');
    return bar;
  });
  layer.replaceChildren(...bars);
}

/** Group the document's blocks into bars, in reading order, so a bar is one change to one section:
 * - a block of another kind in between ends the bar (even where it draws nothing), however close;
 * - a closed <details> is one block, beside its summary, for everything folded away in it: the bar says a change is in there;
 * - a heading ends the bar unless it is a subsection of the heading a change opened with: an added "## A" takes in its text,
 *   diagrams and "### A.1", and stops at the next "##"; a bar opened by plain text stops at any heading;
 * - unchanged and context bars have no extent to show, so they follow the page's outline: every heading starts one (a new file is
 *   all context, so it reads as its sections, not one long bar).
 * Spacing does not matter: a diagram or a paragraph break inside one changed section does not split its bar.
 * `kindOf(e)` names a block's bar, null for a block that has none (it ends the run), or undefined for one this column ignores.
 * -> [{kind, top, bottom, fold}] (viewport px; fold: all of it is closed <details>) */
const OUTLINE = new Set(['out', 'ctx']);
// what each gutter bar means, shown when the pointer is on it (this replaced a legend above the document)
const BAR_TIPS = {
  chg: () => `Changed in this ${where()}`,
  del: () => `Removed in this ${where()}`,
  ctx: () => 'Unchanged, but inside the diff: a comment here goes on these lines',
  out: () => `Unchanged and outside the diff: GitHub takes no line comments here, so a comment is posted on the ${isCommit() ? 'commit' : 'file'} and quotes the text`,
};
function barRuns(root, kindOf) {
  // In reading order; a closed <details> stands in, once, for the blocks it hides, as the strongest kind among them.
  const items = [];
  const folds = new Map();
  for (const e of root.querySelectorAll('[data-l], .rm, .since-gone, details[data-l] > summary')) {
    const del = e.classList.contains('rm');
    if (del ? e.parentElement.closest('.rm') : e.closest('.rm')) continue; // only the outermost removed element is a block here
    if (!del && e.matches('[data-l]') && e.querySelector('[data-l]')) continue; // containers: their leaf blocks speak for them (and, for a <details>, its summary)
    const kind = kindOf(e);
    if (kind === undefined) continue;
    const fold = foldOf(e, root) || (e.tagName === 'SUMMARY' && !e.parentElement.open ? e.parentElement : null);
    if (!fold) { items.push({ e, kind, del }); continue; }
    if (e.classList.contains('hidden-block')) continue;
    const it = folds.get(fold);
    if (!it) { const f = { e: fold, kind, fold: true }; folds.set(fold, f); items.push(f); }
    else if (kind && (!it.kind || FOLD_RANK.indexOf(kind) < FOLD_RANK.indexOf(it.kind))) it.kind = kind;
  }
  const runs = [];
  let open = null; // the run the next block may join
  for (const { e, kind, del, fold = false } of items) {
    if (!kind) { open = null; continue; }
    if (open && open.kind !== kind) open = null; // another kind in between ends the run, even where it draws nothing
    const r = e.getBoundingClientRect(); // of a closed <details>: its summary line
    if (!r.height || e.classList.contains('hidden-block')) continue; // hidden, or the dashed marker (it is its own bar)
    const cs = getComputedStyle(e);
    const bottom = r.bottom - (parseFloat(cs.paddingBottom) || 0) - (parseFloat(cs.borderBottomWidth) || 0);
    const level = !del && /^H[1-6]$/.test(e.tagName) ? +e.tagName[1] : 0; // 0: not a heading
    if (open && (!level || (level > open.level && !OUTLINE.has(kind)))) { open.bottom = Math.max(open.bottom, bottom); open.fold = open.fold && fold; }
    else runs.push(open = { kind, level: level || 7, top: r.top, bottom, fold }); // 7: opened by text, so any heading ends it
  }
  return runs;
}
const FOLD_RANK = ['chg', 'since', 'del', 'sgone', 'ctx', 'out']; // a closed <details> holding several kinds shows the first of these
/** The closed <details> that hides `e` (the outermost, when they nest), or null. A size does not say: where the browser hides the
 * content with content-visibility (Chrome 131+) it is still laid out, and measures as if open, on top of whatever comes next. */
function foldOf(e, root) {
  let fold = null;
  for (let d = e.parentElement?.closest('details'); d && root.contains(d); d = d.parentElement?.closest('details')) {
    if (!d.open && !d.querySelector(':scope > summary')?.contains(e)) fold = d;
  }
  return fold;
}

// ---------- margin layout: aligned beside the text, or synced (sticky, non-linear scroll) when comments outgrow the doc ----------
// Aligned: each card sits level with its text, pushed down by the cards above it. When that makes the margin much longer than
// the document, SYNCED takes over: the margin is a sticky, window-high column; the cards are stacked with no gaps, and as you
// scroll the margin slides so the thread at the focus line is level with its text. Between two threads the margin moves at the
// speed that brings the next card level exactly when its text arrives: fast through a long discussion, barely through plain text.
// Ribbons (SVG) tie every card to its words either way.
let marginMode = (() => { try { const m = localStorage.getItem('rico:margin'); return ['auto', 'aligned', 'sync'].includes(m) ? m : 'auto'; } catch { return 'auto'; } })();
const FOCUS = 0.35; // where in the window the "current" text is
const MAX_SLOPE = 4; // synced margin: the cards never move more than this many times faster than the text
const toolbarH = () => { const h = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--toolbar-h')); return Number.isFinite(h) ? h : 49; }; // 0 on a phone, where the toolbar does not stick

// On a phone the comments leave the margin: a rail of chips beside the text, and one passage's threads on a full screen (mobile.js).
const phone = createPhone({ el, views: () => views.values(), getView: () => cur, use, describeSelection: (r) => describeSelection(r), startLine: (r) => startLine(r), showComposer: (s) => { hideSelbar(); showComposer(s); }, startFileComment: (v) => startFileComment(v, null, { stay: true }) });

createBar(); // the phone's bottom bar, and the sheet the sidebar becomes
const inbox = createInbox({ // every thread in the PR on one screen; a tap goes to that passage's threads
  el, parseQuote,
  // review threads, and the pull request's own comments that Rico placed beside the text they quote (they have a chip there too)
  getThreads: () => [...[...state.threads, ...state.leftThreads].filter((t) => t.kind === 'review'), ...state.prThreads.filter((t) => state.placed.has(t.id)).map((t) => ({ ...t, path: state.placed.get(t.id) }))],
  getQueue: () => state.queue || [],
  fileOrder: () => [...views.keys()],
  goTo: async (th) => {
    await openFile(th.path);
    await new Promise((r) => requestAnimationFrame(r));
    if (!phone.openThread(th)) await focusThread(th);
  },
});

function layoutMargin() {
  if (!margin) return;
  if (doc) layoutBars(doc);
  const v = cur;
  const wide = !matchMedia('(max-width: 1150px)').matches;
  if (!wide || v.rail) phone.layoutRail(v);
  const note = margin.querySelector('[data-note]');
  const body = margin.parentElement;
  v.pts = null;
  body.classList.remove('sync');
  v.track.style.transform = '';
  if (!wide) { margin.style.height = ''; for (const it of marginItems) it.card.style.top = ''; if (note) note.style.top = ''; v.up.hidden = v.down.hidden = true; return; }
  const docTop = doc.getBoundingClientRect().top;
  const placed = marginItems
    .map((it) => ({ it, want: it.blocks.length ? it.blocks[0].getBoundingClientRect().top - docTop : 0 }))
    .sort((a, b) => a.want - b.want);
  let y = 0;
  for (const { it, want } of placed) {
    const top = Math.max(want, y);
    it.card.style.top = top + 'px';
    y = top + it.card.offsetHeight + 8;
  }
  if (note) { note.style.top = y + 'px'; y += note.offsetHeight + 8; }
  const docH = doc.offsetHeight;
  const sync = marginMode === 'sync' ? marginItems.length > 0 : marginMode === 'auto' && y > docH * 1.25 && y > innerHeight * 1.5;
  if (!sync) { margin.style.height = Math.max(y, docH) + 'px'; v.up.hidden = v.down.hidden = true; scheduleSync(); return; }
  // synced: stack with no gaps, remember (text position -> card position) pairs
  margin.style.height = '';
  body.classList.add('sync');
  let pts = [];
  let m = 0;
  for (const { it, want } of placed) {
    it.card.style.top = m + 'px';
    pts.push({ d: want, m });
    m += it.card.offsetHeight + 8;
  }
  pts = spreadPositions(pts, MAX_SLOPE, 0, docH); // threads piled on one block pass one after the other, not in one jump
  if (note) { note.style.top = m + 'px'; m += note.offsetHeight + 8; }
  const viewH = innerHeight - toolbarH() - 24;
  pts.push({ d: Math.max(docH, pts[pts.length - 1].d + 1), m: Math.max(pts[pts.length - 1].m, m - viewH * (1 - FOCUS)) }); // the last cards stay reachable at the end of the file
  v.pts = pts;
  v.trackH = m;
  scheduleSync();
}

const mapD = mapPosition;
const slopeAt = positionSlope;

let syncRaf = 0;
function scheduleSync() { if (!syncRaf) syncRaf = requestAnimationFrame(syncFrame); }
function syncFrame() {
  syncRaf = 0;
  const T = toolbarH();
  const F = T + (innerHeight - T) * FOCUS;
  for (const v of views.values()) {
    if (!v.loaded || v.mode !== 'rendered' || v.card.classList.contains('collapsed')) continue;
    const body = v.margin.parentElement;
    const br = body.getBoundingClientRect();
    if (br.bottom < -200 || br.top > innerHeight + 200) continue;
    const mr0 = v.margin.getBoundingClientRect();
    if (v.pts) { // slide the margin so the thread at the focus line is level with its text
      const d = F - v.doc.getBoundingClientRect().top;
      v.focusD = d;
      v.track.style.transform = `translateY(${F - mr0.top - mapD(v.pts, d)}px)`;
    }
    drawRibbons(v, br);
    drawCounts(v, F);
  }
}

function drawRibbons(v, br) {
  const dr = v.doc.getBoundingClientRect();
  const mr = v.margin.getBoundingClientRect();
  const x1 = dr.right - br.left - 4;
  const x2 = mr.left - br.left;
  const clip = v.pts ? mr : null; // synced: cards outside the sticky window are not visible, so neither are their ribbons
  for (const it of v.marginItems || []) {
    if (!it.ribbon || !it.blocks?.length) continue;
    if (it.whole) { it.ribbon.style.display = 'none'; continue; } // about the whole file: no text to tie it to
    const ay = it.blocks[0].getBoundingClientRect().top + 12;
    const cy = it.card.getBoundingClientRect().top + 16;
    const hidden = (clip && (cy < clip.top || cy > clip.bottom)) || (ay < -40 && cy < -40) || (ay > innerHeight + 40 && cy > innerHeight + 40);
    it.ribbon.style.display = hidden ? 'none' : '';
    if (hidden) continue;
    const a = ay - br.top;
    const c = cy - br.top;
    const mx = (x1 + x2) / 2;
    it.ribbon.setAttribute('d', `M${x1} ${a} C${mx} ${a} ${mx} ${c} ${x2} ${c}`);
    it.ribbon.classList.toggle('on', !!it.hot || it.card.classList.contains('active') || it.card.classList.contains('peek'));
    it.ribbon.classList.toggle('resolved', !!it.th.info?.resolved);
  }
}

function drawCounts(v, F) {
  if (!v.pts) { v.up.hidden = v.down.hidden = true; return; }
  const mr = v.margin.getBoundingClientRect();
  const above = [];
  const below = [];
  for (const it of v.marginItems) {
    const r = it.card.getBoundingClientRect();
    if (r.bottom < mr.top + 4) above.push(it); else if (r.top > mr.bottom - 4) below.push(it);
  }
  const jump = (list, last) => () => { const it = last ? list[0] : list[list.length - 1]; if (it) window.scrollBy({ top: it.blocks[0].getBoundingClientRect().top - F, behavior: 'smooth' }); };
  v.up.hidden = !above.length;
  v.down.hidden = !below.length;
  v.up.textContent = `▲ ${above.length} above`;
  v.down.textContent = `▼ ${below.length} below`;
  v.up.onclick = jump(above, false);
  v.down.onclick = jump(below, true);
}

// the wheel over a synced margin scrolls the margin at its own speed (the page follows through the same mapping)
$('#cards').addEventListener('wheel', (e) => {
  const col = e.target.closest && e.target.closest('.rico-margin');
  if (!col || e.ctrlKey) return;
  const v = [...views.values()].find((x) => x.margin === col);
  if (!v?.pts || v.focusD == null) return;
  e.preventDefault();
  const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
  window.scrollBy(0, dy / slopeAt(v.pts, v.focusD));
}, { passive: false });
window.addEventListener('scroll', scheduleSync, { passive: true });

// a scrollbar-side overview: one tick per thread in the whole page, coloured by state; click to jump
function drawTicks() {
  let box = $('#ticks');
  if (!box) { box = el('div'); box.id = 'ticks'; box.setAttribute('aria-hidden', 'true'); document.body.append(box); }
  box.textContent = '';
  const total = document.documentElement.scrollHeight;
  for (const v of views.values()) {
    if (!v.loaded || v.mode !== 'rendered' || v.card.classList.contains('collapsed')) continue;
    for (const it of v.marginItems || []) {
      if (!it.blocks?.length) continue;
      const y = it.blocks[0].getBoundingClientRect().top + scrollY;
      const t = el('button', 'tick' + (it.th.info?.resolved ? ' resolved' : it.th.pending ? ' pending' : '') + (it.th.msgs.some((m) => m.user === state.me) ? ' mine' : ''));
      t.type = 'button';
      t.style.top = (y / total) * 100 + '%';
      t.title = `${it.th.msgs[0].user}: ${it.th.msgs[0].body.replace(/\s+/g, ' ').slice(0, 60)}`;
      t.addEventListener('click', () => window.scrollTo({ top: y - innerHeight * 0.3, behavior: 'smooth' }));
      box.append(t);
    }
    if (state.since) { // what changed since the baseline: one mark per stretch, so a long document shows where to look
      const runs = [];
      for (const e of v.doc.querySelectorAll('[data-l].since, .since-gone')) {
        const r = e.getBoundingClientRect();
        if (!r.height) continue;
        const top = r.top + scrollY;
        const last = runs[runs.length - 1];
        if (last && top - last.bottom <= 40) last.bottom = Math.max(last.bottom, top + r.height); else runs.push({ top, bottom: top + r.height });
      }
      for (const run of runs) {
        const t = el('button', 'tick since');
        t.type = 'button';
        t.style.top = (run.top / total) * 100 + '%';
        t.style.height = `max(4px, ${((run.bottom - run.top) / total) * 100}%)`;
        t.title = 'Changed since ' + ({ review: 'your review', visit: 'your last visit' }[state.since.kind] || state.since.sha.slice(0, 7));
        t.addEventListener('click', () => window.scrollTo({ top: run.top - innerHeight * 0.3, behavior: 'smooth' }));
        box.append(t);
      }
    }
    if (document.body.classList.contains('hidden-on')) for (const h of v.doc.querySelectorAll('.hidden-block')) { // blocks that render nothing
      const t = el('button', 'tick hid');
      t.type = 'button';
      t.style.top = ((h.getBoundingClientRect().top + scrollY) / total) * 100 + '%';
      t.title = 'Not shown on the page: an HTML comment';
      t.addEventListener('click', () => { h.scrollIntoView({ block: 'center' }); flash(h); });
      box.append(t);
    }
    for (const q of v.doc.querySelectorAll('.spec-q:not(.todo)')) { // open questions: the places a spec still needs an answer
      const t = el('button', 'tick q');
      t.type = 'button';
      t.style.top = ((q.getBoundingClientRect().top + scrollY) / total) * 100 + '%';
      t.title = 'Open question: ' + q.textContent.slice(0, 80);
      t.addEventListener('click', () => { q.scrollIntoView({ block: 'center' }); flash(q); });
      box.append(t);
    }
  }
}
let ticksTimer = 0;
const scheduleTicks = () => { clearTimeout(ticksTimer); ticksTimer = setTimeout(drawTicks, 120); };

function activateAt(block) {
  const it = marginItems.find((m) => m.blocks.includes(block));
  if (!it) return;
  marginItems.forEach((m) => m.card.classList.remove('active'));
  it.card.classList.add('active');
  it.card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  setTimeout(() => it.card.classList.remove('active'), 1800);
}
/** Scroll a heading to just below the sticky toolbar and its card's sticky file header (a plain scrollIntoView would leave it behind them). */
function scrollToHeading(h) {
  const bar = toolbarH();
  const head = h.closest('.file-card')?.querySelector('.file-header')?.offsetHeight || 44;
  window.scrollTo({ top: Math.max(0, h.getBoundingClientRect().top + scrollY - bar - head - 12) });
}
/**
 * Make the address bar a link to this place in the file (what GitHub's permalink icon does). `push`: the reader followed a link
 * in the page, which, as in any page, is a step Back undoes: a new history entry, and Back returns to where they were (the
 * browser puts the scroll back). Both entries are marked, so going between them is not taken for a new link (hashchange).
 */
function setHeadingLink(path, slug, push = false) {
  state.slug = slug;
  state.slugFile = path;
  if (!push) return syncUrl(path);
  const url = urlFor(path);
  if (location.pathname + location.search + location.hash === url) return;
  try { history.scrollRestoration = 'auto'; } catch { /* old browser */ } // (a phone's threads screen, just closed, may have left it manual)
  history.replaceState({ ...history.state, ricoPlace: 1 }, '');
  history.pushState({ ricoPlace: 1 }, '', url);
}
/**
 * The place in a file that a link's #fragment names, found as GitHub's page finds it (fragmentNames, pickTarget): a heading's id
 * (data-slug), or an id or name the document's HTML gives (data-anchor); with or without GitHub's user-content- prefix; exactly,
 * else ignoring case; in the file as it is now before removed text. `#top`, or a bare `#`, that names nothing is the top of the
 * file, as in a browser. -> {el, name, top} (name: the place's own name, for the address bar; '' for the top) | null
 */
function fragmentTarget(v, fragment) {
  if (!v?.loaded || !v.doc) return null;
  const want = fragmentNames(fragment);
  const targets = [...v.doc.querySelectorAll('[data-slug], [data-anchor]')].map((e) => ({
    e,
    away: isRemoved(e),
    // (a heading's permalink icon carries its slug too: the heading is the place)
    names: [...(e.matches('a.anchor') ? [] : [e.dataset.slug]), ...(e.dataset.anchor ? e.dataset.anchor.split('\n') : [])].filter(Boolean),
  }));
  const i = pickTarget(want, targets);
  if (i >= 0) {
    const t = targets[i];
    const name = t.names.find((x) => want.some((n) => n.toLowerCase() === x.toLowerCase())) || want[0];
    return { el: t.e, name, top: false };
  }
  if (want[0] === '' || want[0].toLowerCase() === 'top') return { el: v.doc, name: '', top: true };
  return null;
}
/**
 * Show a place a link went to: open the <details> it is folded into, scroll it to just below the sticky bars, and flash it
 * (or, for an empty <a name>, the block it is in).
 */
function showTarget(t) {
  for (let d = t.el.parentElement?.closest('details'); d; d = d.parentElement?.closest('details')) {
    if (!d.open && !d.querySelector(':scope > summary')?.contains(t.el)) d.open = true;
  }
  scrollToHeading(t.el);
  if (!t.top) flash(t.el.textContent.trim() || t.el.querySelector('img') ? t.el : t.el.closest('[data-l]') || t.el);
}
/** Open the file that has this place (`fragment`: decoded) and scroll to it. `prefer` is the file the link names. -> whether it was found */
async function goToSlug(fragment, prefer) {
  if (!fragment || !state.pr) return false;
  const order = [prefer, ...orderedFiles().map((f) => f.filename)].map((p) => views.get(p)).filter(Boolean);
  for (const v of new Set(order)) {
    if (!v.loaded) { try { await loadView(v); } catch { continue; } }
    const t = fragmentTarget(v, fragment);
    if (!t) continue;
    await openFile(v.file.filename);
    showTarget(t);
    setHeadingLink(v.file.filename, t.name);
    return true;
  }
  return false;
}
/** A link in a comment on a phone's threads screen: that screen gives its history entry back before the link adds one. */
async function leavePhoneScreen() {
  if (!phone.isOpen()) return;
  await new Promise((done) => {
    const fin = () => { clearTimeout(timer); removeEventListener('popstate', fin); done(); };
    const timer = setTimeout(fin, 500);
    addEventListener('popstate', fin);
    phone.close();
  });
}
/** A link to a place that is not there goes nowhere on GitHub either: say so, as a reviewer would want to know. */
function noPlace(v, fragment) {
  const msg = `Nothing in ${v.file.filename.split('/').pop()} is named #${fragment}: this link goes nowhere, on GitHub too.`;
  status(msg);
  setTimeout(() => { if ($('#status').textContent === msg) status(''); }, 6000);
}
/** Follow a link inside this file (#…) within the page: the address bar's own path names the PR, so the browser must not. */
async function goToFragment(v, href) {
  const fragment = decodeFragment(href);
  const t = fragmentTarget(v, fragment);
  if (!t) return noPlace(v, fragment);
  await leavePhoneScreen();
  setHeadingLink(v.file.filename, t.name, true); // (before scrolling: the entry the reader leaves keeps where they were)
  showTarget(t);
}
/** A link to a document of the repository in this page, as the page writes one (urlFor): {path, fragment} (decoded), or null for any other. */
function docLink(href) {
  if (!state.pr || !href || href.startsWith('#')) return null;
  let u;
  try { u = new URL(href, location.href); } catch { return null; }
  const bk = u.origin === location.origin && bookAt(u.pathname);
  if (bk) { const path = bk.file || u.searchParams.get('file'); return path && isDocument(path) ? { path, fragment: decodeFragment(u.hash) } : null; }
  if (u.origin !== location.origin || !samePr(parsePrPath(u.pathname) || parseCommitPath(u.pathname) || parseBranchPath(u.pathname), state.pr)) return null;
  const path = u.searchParams.get('file');
  return path && (views.has(path) || isDocument(path)) ? { path, fragment: decodeFragment(u.hash) } : null;
}
// ----- documents the change leaves alone -----
// Any document of the repository can be read here as it is at the head (PR) or at the commit: one a link goes to, one the address
// names, one chosen from the list of them in the sidebar. Each is a reference card (`ref`, as a review flow's unchanged neighbours
// are) after the change's own cards, made when first asked for. They are not part of the change: no counts include them.
const otherFile = (path) => ({ filename: path, status: 'unchanged', additions: 0, deletions: 0, previous: null, patch: null, ref: true });
/** The view of this document, a new card when the page has none for it (folded, as a reference is, until opened). */
function extraView(path) {
  let v = views.get(path);
  if (v) return v;
  const f = otherFile(path);
  state.extra.push(f);
  v = makeView(f);
  views.set(path, v);
  $('#cards').append(v.card);
  return v;
}
/**
 * The view of this document, loaded. Throws the reason it cannot be read; a document that is not in the repository at this commit
 * (a link to nowhere, a mistyped address) leaves no card behind.
 */
async function readerView(path) {
  const v = extraView(path);
  try {
    await loadView(v);
  } catch (e) {
    if (e.status !== 404 || !state.extra.includes(v.file)) throw e;
    if (views.get(path) === v) { views.delete(path); v.card.remove(); }
    state.extra = state.extra.filter((f) => f !== v.file);
    if (cur === v) use(views.get(orderedFiles()[0]?.filename));
    renderFiles();
    throw Object.assign(new Error(`Nothing is at ${path} in ${state.pr.headSha.slice(0, 7)}: a link to it goes nowhere, on GitHub too.`), { status: 404 });
  }
  return v;
}
/** Open a document the change leaves alone (from the list of them), as a changed file is opened from the file tree. */
async function openOther(path) {
  if (!views.get(path)?.loaded) {
    status('Loading file…');
    try { await readerView(path); } catch (e) { status(e.message, true); return; }
    status('');
  }
  await openFile(path);
}
// ----- book mode: a branch read as GitHub shows it -----
// A branch (or a folder or file of it) opens as GitHub's code pages do, at the same addresses: a folder page (/tree/) lists the folder
// and draws its readme below; a file page (/blob/) draws the file. What GitHub has no page for is one button away: "Read all", the
// folder's documents one after another on one page (folderPlan). Each page replaces the last and has its own address, so Back
// returns to the one before. A commit is still its diff: the header's latest commit opens it.
/** The page of the book the address names: {dir, file} | null (another repository or branch, or not a book's address). */
function bookAt(pathname) {
  const p = state.pr;
  const l = p?.book && parseRepoPath(pathname);
  if (!l || l.instance !== 'github.com' || l.owner.toLowerCase() !== p.owner.toLowerCase() || l.repo.toLowerCase() !== p.repo.toLowerCase()) return null;
  if (l.kind !== 'tree' && l.kind !== 'blob') return null;
  if (l.rest !== p.branch && !l.rest.startsWith(p.branch + '/')) return null;
  const rest = l.rest.slice(p.branch.length + 1);
  return l.kind === 'blob' ? (rest ? { dir: '', file: rest } : null) : { dir: rest, file: '' };
}
/** A link in the page to a page of the book: {dir, file, all} | null. */
function bookHref(href) {
  let u;
  try { u = new URL(href, location.href); } catch { return null; }
  const b = u.origin === location.origin && bookAt(u.pathname);
  return b ? { ...b, all: !b.file && u.searchParams.get('read') === 'all' } : null;
}
/**
 * Show a page of the book: `pg` {dir, file, all, at (the document to go to, in a folder read whole), lines, slug}. `push`: a new
 * history entry (the reader went there), else this one is the page's.
 */
async function showBook(pg, push = false) {
  const p = state.pr;
  const page = { dir: '', file: '', all: false, at: '', lines: null, slug: '', ...pg };
  if (page.file) page.dir = '';
  state.book = page;
  hideComposer();
  hideSelbar();
  for (const f of state.extra) { const v = views.get(f.filename); if (v) { views.delete(f.filename); v.card.remove(); } }
  state.extra = [];
  cur = null; doc = null; margin = null;
  $('#cards').querySelectorAll('.book-list, .book-empty').forEach((e) => e.remove());
  state.linked = page.lines && page.file ? { path: page.file, ...page.lines } : null;
  state.slug = page.slug;
  state.slugFile = null;
  const url = urlFor(page.at || page.file || ''); // (a file's page: its lines and place in the address)
  if (push) history.pushState(null, '', url); else history.replaceState(history.state, '', url);
  if (push) scrollTo(0, 0);
  renderBookPath();
  const where = page.file || page.dir; // (its folders open in the list, to show where the page is)
  for (let d = page.file ? where.slice(0, Math.max(0, where.lastIndexOf('/'))) : where; d; d = d.includes('/') ? d.slice(0, d.lastIndexOf('/')) : '') state.othersOpen.add(d);
  $('#others').open = true;
  const listed = loadOthers();
  const empty = (msg, link) => {
    const e = el('p', 'book-empty', msg);
    if (link) { const a = el('a', null, link.text); a.href = link.href; a.target = '_blank'; a.rel = 'noopener noreferrer'; e.append(' ', a); }
    $('#cards').append(e);
    renderOthers();
  };
  let paths;
  if (page.file) {
    if (!isDocument(page.file)) return empty(`Rico draws documents (Markdown, AsciiDoc, HTML pages, notebooks, diagrams); ${page.file.split('/').pop()} is not one.`, { text: 'Open it on GitHub', href: $('#book-github')?.href || p.url });
    paths = [page.file];
  } else {
    await listed;
    if (state.book !== page) return;
    const o = state.others;
    if (!o?.paths) return empty(o?.error ? `Could not list the branch: ${o.error}` : 'Could not list the branch.');
    const docs = o.paths.map((x) => ({ path: x, size: o.sizeOf.get(x) || 0 }));
    const list = folderListing(o.paths, page.dir);
    if (!list.all) return empty(page.dir ? `No document Rico can show is in ${page.dir}/ on ${p.branch}.` : `No document Rico can show is on ${p.branch}.`);
    const plan = folderPlan(docs, page.dir);
    paths = page.all ? plan.paths : [folderEntry(o.paths, page.dir)].filter(Boolean);
    $('#cards').prepend(bookList(page, list, page.all ? plan : null));
  }
  for (const x of paths) {
    const v = extraView(x);
    v.card.classList.remove('collapsed');
    v.chev.setAttribute('aria-expanded', 'true');
  }
  renderOthers();
  if (!paths.length) return;
  const first = paths.includes(page.at) ? page.at : paths[0];
  try { await readerView(first); } catch (e) {
    if (state.book === page) { if (page.file) empty(e.message); else status(e.message, true); }
    return;
  }
  if (state.book !== page) return;
  if (!views.has(first)) { loadNear(); status(''); return; } // (a template, left out: leftOutOfBook)
  use(views.get(first));
  renderOthers();
  if (first !== paths[0] || page.slug || state.linked) scrollToCard(first);
  showLinked();
  if (page.slug && !(await goToSlug(page.slug, first))) { state.slug = ''; syncUrl(cur?.file.filename || ''); }
  loadNear();
  status('');
}
/**
 * A folder's page (or a folder read whole) leaves out an HTML file that turns out, once read, to be a site's template or an app's
 * page drawn by its script (htmlKind): a piece of a page, not one to read. The folder's header counts them. One opened by itself
 * (its own page) is shown, saying why it is not drawn; so is HTML that is only short. -> whether `v` was left out
 */
function leftOutOfBook(v) {
  const pg = state.book;
  if (!state.pr?.book || !pg || pg.file || formatOf(v.file.filename) !== 'html' || !['template', 'app'].includes(htmlKind(v.text))) return false;
  views.delete(v.file.filename);
  v.card.remove();
  state.extra = state.extra.filter((f) => f !== v.file);
  if (cur === v) { cur = null; use(views.get(state.extra[0]?.filename)); }
  pg.leftOut = (pg.leftOut || 0) + 1;
  const head = $('#cards .book-list .bl-head');
  let note = head?.querySelector('.bl-left');
  if (head && !note) { note = el('span', 'bl-left'); note.title = 'HTML that is a site\'s template, or an app\'s page drawn by its script: open one from the list to see its source'; head.querySelector('.bl-n').after(note); }
  if (note) note.textContent = `${pg.leftOut} template${pg.leftOut === 1 ? '' : 's'} left out`;
  renderOthers();
  setTimeout(loadNear); // (the cards below moved up)
  return true;
}
/** A folder's page, above its readme: what is in it, as GitHub's file list, and how much of it a "Read all" shows (`plan`). */
function bookList(page, list, plan) {
  const p = state.pr;
  const box = el('section', 'book-list');
  box.setAttribute('aria-label', page.dir ? `${page.dir}/` : p.repo);
  const head = el('header', 'bl-head');
  head.append(el('span', 'bl-n', `${list.all} document${list.all === 1 ? '' : 's'}${page.dir ? ` in ${page.dir.split('/').pop()}/` : ''}`));
  if (list.all > 1) { // reading the folder whole is what GitHub has no page for: one button, and it says how much it would show
    const read = el('a', 'btn btn-sm bl-read', 'Read all');
    read.href = bookPath(p, page) + (page.all ? '' : '?read=all');
    read.setAttribute('aria-pressed', String(page.all));
    read.title = page.all ? 'Show the folder and its readme again' : 'Read the documents of this folder and the folders in it one after another, the readme first';
    if (plan?.more) { const m = el('span', 'bl-more', `${plan.paths.length} shown`); m.title = `A page holds at most ${CHAPTER.files} documents and ${CHAPTER.bytes / 1e6} MB, none over ${CHAPTER.fileBytes / 1e6} MB, as GitHub renders: the other ${plan.more} open from the list`; head.append(m); }
    head.append(read);
  }
  box.append(head);
  const name = (x) => x.slice(x.lastIndexOf('/') + 1);
  for (const d of list.dirs) {
    const a = el('a', 'bl-row');
    a.href = bookPath(p, { dir: d });
    a.innerHTML = `${icon('file-directory-fill', { cls: 'fold' })}<span>${esc(name(d))}</span>`;
    box.append(a);
  }
  for (const f of list.files) {
    const a = el('a', 'bl-row');
    a.href = bookPath(p, { file: f });
    a.innerHTML = `${icon('file')}<span>${esc(name(f))}</span>`;
    box.append(a);
  }
  return box;
}
/** The list of the repository's other documents: asked for once per page, when the reader first opens it. */
async function loadOthers() {
  const p = state.pr;
  if (!p?.headSha || (state.others?.pr === p && !state.others.error)) return;
  const o = { pr: p, paths: null, truncated: false, error: '' };
  state.others = o;
  renderOthers();
  try {
    Object.assign(o, JSON.parse(await api('/api/tree?' + new URLSearchParams({ owner: p.owner, repo: p.repo, ref: p.headSha }))));
    o.sizeOf = new Map(o.paths.map((x, i) => [x, o.sizes?.[i] || 0]));
  } catch (e) {
    o.error = e.message;
  }
  if (state.others === o) renderOthers();
}
/** The sidebar's list of the documents the change leaves alone, as a folder tree (folders folded until opened, or a filter is typed). */
function renderOthers() {
  const box = $('#others');
  const p = state.pr;
  box.hidden = !p;
  if (!p) return;
  const at = p.headSha ? p.headSha.slice(0, 7) : '';
  const sum = box.querySelector('summary');
  sum.querySelector('.octicon')?.remove();
  sum.insertAdjacentHTML('afterbegin', icon(box.open ? 'chevron-down' : 'chevron-right'));
  sum.title = p.book ? `The documents on ${p.branch}, as they are at ${at}` : p.kind === 'commit' ? `The repository's documents this commit does not change, as they are at ${at}` : `The repository's documents this pull request does not change, as they are at its head (${at})`;
  $('#others-label').textContent = p.book ? 'Documents' : 'Unchanged documents';
  $('#others-list').setAttribute('aria-label', p.book ? `Documents on ${p.branch}` : 'Unchanged documents');
  const o = state.others?.pr === p ? state.others : null;
  const list = $('#others-list');
  const note = $('#others-note');
  list.textContent = '';
  note.hidden = true;
  $('#others-n').hidden = !o?.paths;
  if (!box.open) return;
  if (!o?.paths) {
    note.hidden = false;
    note.textContent = o?.error ? `Could not list them: ${o.error}` : 'Listing the repository…';
    return;
  }
  const changed = new Set((p.allFiles || p.files).map((f) => f.filename));
  if (o.changed !== changed.size || !o.tree) { // (made once: the repository's documents do not change while the page is open)
    o.changed = changed.size;
    o.files = o.paths.filter((x) => !changed.has(x)).map((x) => ({ filename: x }));
    o.start = p.book ? [] : entryDocs(o.files.map((f) => f.filename)); // (on top, by their whole path, and not again in their folder; a book's pages show them)
    o.tree = buildFileTree(o.files.filter((f) => !o.start.includes(f.filename)));
  }
  $('#others-n').textContent = String(o.files.length);
  if (!o.files.length || o.truncated) {
    note.hidden = false;
    note.textContent = !o.files.length ? `No other documents at ${at}.` : 'GitHub listed only part of the repository (it has too many files). A document not listed here still opens from a link to it.';
  }
  const filter = $('#tree-filter').value.trim().toLowerCase();
  const matches = (n) => (n.type === 'file' ? n.path.toLowerCase().includes(filter) : n.children.some(matches));
  const walk = (nodes, depth) => {
    for (const n of nodes) {
      if (filter && !matches(n)) continue;
      if (n.type === 'dir') {
        const open = !!filter || state.othersOpen.has(n.path);
        const row = el('div', 'tree-dir');
        row.style.setProperty('--depth', depth);
        row.tabIndex = 0;
        row.setAttribute('role', 'button');
        row.setAttribute('aria-expanded', String(open));
        row.innerHTML = `${icon(open ? 'chevron-down' : 'chevron-right')}${icon(open ? 'file-directory-open-fill' : 'file-directory-fill', { cls: 'fold' })}<span class="nm">${esc(n.name)}</span>`;
        const toggle = () => { if (state.othersOpen.has(n.path)) state.othersOpen.delete(n.path); else state.othersOpen.add(n.path); renderOthers(); };
        if (p.book && state.book && !state.book.file && state.book.dir === n.path) row.setAttribute('aria-current', 'true');
        // in a book, as in GitHub's tree: the folder's name opens its page (and the folder), the chevron only folds it
        const here = p.book && state.book && !state.book.file && !state.book.all && state.book.dir === n.path;
        const go = () => { state.othersOpen.add(n.path); showBook({ dir: n.path }, true); };
        row.addEventListener('click', (e) => (!p.book || here || e.target.closest('.octicon:not(.fold)') ? toggle() : go()));
        // the keyboard as the pointer: Enter as a click on the name (in a book, the folder's page), Space as the chevron
        row.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (e.key === 'Enter' && p.book && !here) go(); else toggle(); } });
        list.append(row);
        if (open) walk(n.children, depth + 1);
        continue;
      }
      list.append(fileRow(n.path, n.name, depth));
    }
  };
  const fileRow = (path, name, depth, start = false) => {
    const row = el('button', 'tree-file' + (start ? ' start' : ''));
    row.type = 'button';
    row.dataset.path = path;
    row.style.setProperty('--depth', depth);
    row.innerHTML = `${icon(start ? 'book' : 'file', { cls: 'st-other' })}<span class="nm" title="${esc(start ? `${path}: where a reader starts` : path)}">${esc(name)}</span>`;
    const folderPage = p.book && state.book && !state.book.file && !state.book.all; // (there, the folder is the page: it alone is marked)
    if (cur && cur.file.filename === path && !folderPage) row.setAttribute('aria-current', 'true');
    row.addEventListener('click', () => (p.book ? goToDoc(path) : openOther(path))); // (in a book: its page, unless the page has it)
    return row;
  };
  for (const x of o.start) if (!filter || x.toLowerCase().includes(filter)) list.append(fileRow(x, x, 0, true)); // the readme, the contents, the home page
  walk(o.tree, 0);
}
$('#others').addEventListener('toggle', () => { if ($('#others').open) loadOthers(); renderOthers(); });

/**
 * Follow a link to a document of the repository (another one, or this one by its name): open it here, where its changes are (or as
 * it is, when the change leaves it alone), and go to the place the link names, found as in the page (fragmentTarget). A step Back
 * undoes, as for a link within a file.
 */
async function goToDoc(path, fragment) {
  await leavePhoneScreen();
  if (state.pr?.book && !views.has(path)) return showBook({ file: path, slug: fragment || '' }, true); // a book: its page
  let v = views.get(path);
  if (!v?.loaded) {
    status('Loading file…');
    try { v = await readerView(path); } catch (e) { status(e.message, true); return; }
    status('');
  }
  const t = fragment ? fragmentTarget(v, fragment) : null;
  setHeadingLink(path, t ? t.name : '', true); // (before scrolling: the entry the reader leaves keeps where they were)
  await openFile(path);
  if (t) showTarget(t);
  else if (fragment) noPlace(v, fragment); // the file opens at its top
}
// (anywhere: in a document, a comment, a phone's screens; a click something else handled, or a modified one, is not ours)
document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest?.('a[href]');
  const bk = a && !a.target && state.pr?.book && bookHref(a.getAttribute('href'));
  if (bk && !bk.file) { e.preventDefault(); return showBook(bk, true); } // a folder of the book (its page, or read whole)
  const l = a && !a.target && docLink(a.getAttribute('href'));
  if (!l) return;
  e.preventDefault();
  goToDoc(l.path, l.fragment);
});
const slugInHash = () => decodeFragment(location.hash);
window.addEventListener('hashchange', () => {
  if (history.state?.ricoPlace) return; // Back or Forward between places a link went to: the browser puts the page back as it was
  const s = slugInHash();
  if (s && state.pr && !s.includes('=')) goToSlug(s, state.file?.filename); // a link to a place pasted into the address bar
});

$('#cards').addEventListener('click', (e) => {
  const v = viewOfNode(e.target);
  const cell = e.target.closest && e.target.closest('.d-num');
  if (cell && v && v.mode === 'source') { use(v); onLineClick(v, cell, e.shiftKey); return; }
  const moved = e.target.closest && (e.target.closest('.imgchg') || e.target.closest('a.lchg, a.lsince')); // (an image that is a link: the image's box, which also says where the link goes)
  if (moved && v && v.mode === 'rendered' && !v.clean && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
    e.preventDefault(); // the box holds the link: the click shows where it went first
    if (e.detail && !window.getSelection().isCollapsed) return; // the end of a selection, not a click on the link
    if (linkPop?.a === moved) closeLinkPop(); else openLinkPop(moved, e.detail === 0);
    return;
  }
  const link = e.target.closest && e.target.closest('a[href^="#"]');
  if (link && v && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) { // the address bar's path holds the PR, so keep fragment links in the page (a new tab or window opens this page there)
    e.preventDefault();
    goToFragment(v, link.getAttribute('href'));
    return;
  }
  if (!v || v.mode !== 'rendered') return;
  use(v);
  if (!window.getSelection().isCollapsed) return;
  const pic = e.target.tagName === 'IMG' && !e.target.closest('a[href]') && e.target.closest('.rico-doc') ? e.target : null; // (a picture that is a link: it is followed)
  if (pic && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) { onImageClick(pic); return; }
  const fig = e.target.closest && e.target.closest('.dia-out');
  if (fig && e.target === fig) onDiagramClick(fig.closest('figure'), null);
  const b = e.target.closest && e.target.closest('[data-l]');
  if (b) activateAt(b.querySelector('[data-l]') ? b : b);
});

// ---------- diagrams (D2, Mermaid, Graphviz) ----------
// Each diagram is drawn inside a sandboxed iframe: no scripts, and a CSP that forbids all network
// requests, so untrusted diagram source can only draw. The frame is same-origin (and script-free) so
// we can see which node or edge was clicked and map it to its source line.
const diaCache = new Map(); // lang + source -> render result | {errors, unavailable}

function showDiagram(fig, res) {
  const out = fig.querySelector('.dia-out');
  out.textContent = '';
  const tools = fig.querySelector('.dia-tools');
  if (res.svg) {
    const frame = document.createElement('iframe');
    frame.className = 'dia-frame';
    frame.setAttribute('sandbox', 'allow-same-origin'); // deliberately NOT allow-scripts
    frame.setAttribute('referrerpolicy', 'no-referrer');
    frame.title = `${LANG_NAME[fig.dataset.lang]} diagram`;
    frame.srcdoc = frameDoc(res.svg, res.css, res.fontSrc);
    frame.addEventListener('load', () => wireFrame(fig, frame, res));
    out.append(frame);
    // diagrams are capped in height so one big graph cannot push the document off-screen
    if (!tools) {
      const zoom = document.createElement('button');
      zoom.type = 'button';
      zoom.className = 'linkish dia-zoom';
      zoom.textContent = 'Expand';
      zoom.addEventListener('click', () => {
        const big = fig.classList.toggle('big');
        zoom.textContent = big ? 'Shrink' : 'Expand';
        layoutFor(fig);
      });
      const t = document.createElement('div');
      t.className = 'dia-tools';
      t.append(zoom, fig.querySelector('details'));
      fig.append(t);
    }
    return;
  }
  const box = document.createElement('div');
  box.className = 'dia-err';
  box.append(Object.assign(document.createElement('strong'), { textContent: res.unavailable ? 'Diagram rendering is not available' : 'This diagram does not compile' }));
  const ul = document.createElement('ul');
  for (const m of res.errors) ul.append(Object.assign(document.createElement('li'), { textContent: m }));
  box.append(ul);
  out.append(box);
  fig.querySelector('details').open = true; // show the source so the problem is visible
}

let hovered = null;
let marked = null; // the element a pending comment is about
const glow = (el, on) => { if (el) el.style.filter = on ? 'drop-shadow(0 0 4px #2f6fed)' : ''; };
function markElement(el) { glow(marked, false); marked = el; glow(marked, true); }

function wireFrame(fig, frame, res) {
  const d = frame.contentDocument;
  const svg = d && d.querySelector('svg');
  if (!svg) return;
  const fit = () => {
    const h = Math.ceil(svg.getBoundingClientRect().height) + 4 + 'px';
    if (frame.style.height !== h) { frame.style.height = h; layoutFor(fig); }
  };
  fit();
  // (in the next frame: resizing the frame it observes inside the callback is a ResizeObserver loop, reported as an error)
  let raf = 0;
  new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(fit); }).observe(frame);
  const hit = (t) => { try { return res.resolve(t); } catch { return null; } };
  d.addEventListener('mouseover', (e) => {
    const h = hit(e.target);
    if (hovered && hovered !== marked) glow(hovered, false);
    hovered = h ? h.el : null;
    if (hovered) glow(hovered, true);
    frame.title = h ? `Comment on ${h.kind} ${h.label}` : `${LANG_NAME[fig.dataset.lang]} diagram: click to comment`;
  });
  d.addEventListener('mouseout', () => { if (hovered && hovered !== marked) glow(hovered, false); hovered = null; });
  d.addEventListener('click', (e) => { // capture: also stops links inside the diagram from navigating
    e.preventDefault();
    e.stopPropagation();
    use(viewOfNode(fig)); // clicks inside the frame never reach the page's own handlers
    onDiagramClick(fig, hit(e.target), frame);
  }, true);
}

const layoutFor = (node) => { const v = viewOfNode(node); if (v) withView(v, layoutMargin); };

async function renderDiagrams(v) {
  for (const fig of [...v.doc.querySelectorAll('figure.dia')]) {
    if (!fig.isConnected) return; // the user switched files meanwhile
    const lang = fig.dataset.lang;
    const src = fig.querySelector('pre code').textContent;
    const key = lang + '\0' + src;
    let res = diaCache.get(key);
    if (!res) {
      try { res = await renderDiagram(lang, src); } catch (e) { res = { errors: e.messages || [String(e.message || e)], unavailable: !!e.unavailable }; }
      diaCache.set(key, res);
    }
    if (fig.isConnected) showDiagram(fig, res);
  }
  withView(v, layoutMargin);
}

// Clicking a diagram comments on its whole block; clicking a node or edge comments on the line(s)
// that define it, with the clicked element named in the composer.
function onDiagramClick(fig, hit, frame) {
  if (!state.file) return;
  if (state.pending && $('#c-body').value.trim()) return;
  const b = blockLines(fig);
  const fi = codeInfo(b);
  let start = b.s;
  let end = b.e;
  let about = '';
  let rect = null;
  if (hit && hit.lines && hit.lines.length) {
    const first = hit.lines[0];
    start = Math.max(fi.a, Math.min(fi.b, fi.a + first.s));
    end = Math.max(start, Math.min(fi.b, fi.a + first.e));
    if ((fig.dataset.lang === 'd2' && hit.kind === 'node') || (fig.dataset.lang === 'dot' && hit.kind === 'cluster')) { // a container / cluster owns its whole { ... } block, not just its first line
      let depth = 0;
      for (let n = start; n <= fi.b; n++) {
        const l = (state.lines[n - 1] || '').replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, '');
        for (const c of l) { if (c === '{') depth++; else if (c === '}') depth--; }
        if (depth <= 0) { end = Math.max(end, n); break; }
      }
    }
    const others = [...new Set(hit.lines.slice(1).map((l) => fi.a + l.s))].filter((n) => n !== start);
    about = `${hit.kind} “${hit.label}”${others.length ? ` (also on line${others.length > 1 ? 's' : ''} ${others.join(', ')})` : ''}`;
    if (frame) {
      const fr = frame.getBoundingClientRect();
      const er = hit.el.getBoundingClientRect();
      rect = { left: fr.left + er.left, right: fr.left + er.right, top: fr.top + er.top, bottom: fr.top + er.bottom, width: er.width, height: er.height };
    }
  }
  const cs = hit ? start : fi.a;
  const ce = hit ? end : fi.b;
  const range = document.createRange();
  range.selectNode(fig);
  const sel = finishSelection(start, end, [{ kind: 'code', lang: fig.dataset.lang, text: state.lines.slice(cs - 1, ce).join('\n') }], range);
  sel.about = about;
  sel.diagram = true;
  sel.includeDefault = true; // the raw source is not what the reader sees: say what was meant
  sel.aboutShort = hit ? `${hit.kind} “${hit.label}”` : '';
  sel.rect = rect;
  showComposer(sel);
  markElement(hit ? hit.el : null);
}

// A picture has no words to select: a click on it opens the comment box on its own lines, saying which picture it is about.
// A markdown block of several lines: the line that writes it. A picture pasted into a notebook cell: the lines of its bytes when
// they changed (where the diff is), else the line that names it.
function onImageClick(img) {
  const block = img.closest('[data-l]');
  if (!block || !doc.contains(block) || img.closest('.away')) return;
  const side = isRemoved(block) ? 'LEFT' : 'RIGHT';
  const lines = linesOf(block);
  let { s, e } = blockLines(block);
  const bytes = img.dataset.nba && side === 'RIGHT' ? img.dataset.nba.split('-').map(Number) : null;
  const named = img.dataset.nbatt ? `attachment:${img.dataset.nbatt}` : img.dataset.src || '';
  if (bytes && Array.from({ length: bytes[1] - bytes[0] + 1 }, (_, k) => bytes[0] + k).some((n) => state.diff.added.has(n))) [s, e] = bytes;
  else if (e > s && named && !/^data:/i.test(named)) {
    const k = lines.slice(s - 1, e).findIndex((l) => l.includes(named));
    if (k >= 0) s = e = s + k;
  }
  const range = document.createRange();
  range.selectNode(img);
  const sel = finishSelection(s, e, [], range, { side });
  const alt = (img.getAttribute('alt') || '').replace(/\s+/g, ' ').trim();
  const prompt = img.closest('.nb-outs') && img.closest('.nb-cell')?.querySelector('.nb-prompt')?.textContent.replace(/:\s*$/, '').trim(); // "In [3]"
  sel.about = sel.aboutShort = prompt && (!alt || alt === 'Output image') ? `the picture ${prompt} drew` : alt ? `picture “${alt}”` : 'a picture';
  sel.rect = img.getBoundingClientRect();
  hideSelbar();
  showComposer(sel);
  markElement(img);
}

// ---------- selection -> source lines ----------
// Every non-blank piece of text the range covers, in order.
function spanNodes(range) {
  const walker = document.createTreeWalker(doc, NodeFilter.SHOW_TEXT);
  const out = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!range.intersectsNode(n)) continue;
    if (n.parentElement && n.parentElement.closest('.away')) continue; // a collapsed old block: its words are shown inline in the merged paragraph
    let s = n === range.startContainer ? range.startOffset : 0;
    let e = n === range.endContainer ? range.endOffset : n.data.length;
    while (s < e && /\s/.test(n.data[s])) s++;
    while (e > s && /\s/.test(n.data[e - 1])) e--;
    if (e > s) out.push({ node: n, s, e });
  }
  return out;
}
function textSpan(range) {
  const all = spanNodes(range);
  return all.length ? { first: all[0], last: all[all.length - 1] } : null;
}

const inDel = (n) => !!(n.parentElement && n.parentElement.closest('.wdel, .cdel'));
const NOT_NEW = '.wdel, .wpad'; // in a merged paragraph: what the new file does not have (struck words and the space drawn beside them)
const NOT_OLD = '.wa'; // and what the old file does not have
// The words of a merged paragraph as one file reads them (skip = what the other file adds), up to a text position.
function kindText(block, stop, stopOffset, skip) {
  const w = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  let out = '';
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (n.parentElement.closest(skip)) continue;
    if (n === stop) return out + n.data.slice(0, stopOffset);
    out += n.data;
  }
  return out;
}

function lineAt(node, offset, which) {
  const block = node.parentElement && node.parentElement.closest('[data-l]');
  if (!block || !doc.contains(block)) return null;
  if (block.classList.contains('wmerge')) { // a merged paragraph: removed words count in the old file, the rest in the new one
    const old = inDel(node);
    const [a, z] = (old ? block.dataset.lo : block.dataset.l).split('-').map(Number);
    const lines = old ? (cur.oldLines || []) : state.lines;
    const skip = old ? NOT_OLD : NOT_NEW;
    const before = kindText(block, node, offset, skip);
    return locateLine(lines, trimBlock(lines, a, z), {
      which, fence: false, words: docOf(cur).words, renderedTotal: wordCount(kindText(block, null, 0, skip)), wordsBefore: wordCount(before),
      midWord: which === 'start' && /\S$/.test(before) && /\S/.test(node.data[offset] || ''), newlinesBefore: 0,
    });
  }
  if (block.classList.contains('cmerge')) { // a merged code block: its removed lines count in the old file, the rest in the new one
    const old = inDel(node);
    const [a, z] = (old ? block.dataset.lo : block.dataset.l).split('-').map(Number);
    const lines = old ? (cur.oldLines || []) : state.lines;
    const skip = old ? '.cadd, .wa' : '.cdel, .wdel'; // (an edited line drawn as one: its new words, or its old ones)
    const before = kindText(block, node, offset, skip);
    const tb = trimBlock(lines, a, z);
    return locateLine(lines, tb, {
      which, fence: block.dataset.k === 'fence', first: docOf(cur).codeFirst ? codeInfo(tb, lines).a : undefined, words: docOf(cur).words, renderedTotal: wordCount(kindText(block, null, 0, skip)), wordsBefore: wordCount(before),
      midWord: which === 'start' && /\S$/.test(before) && /\S/.test(node.data[offset] || ''),
      newlinesBefore: (which === 'end' ? before.replace(/\n$/, '') : before).split('\n').length - 1,
    });
  }
  let bounds = blockLines(block);
  const lines = linesOf(block); // removed blocks are numbered in the old file
  if (block.tagName === 'DETAILS' && node.parentElement.closest('summary')) { // a summary's words are on the <summary> line, not the <details> line above it
    for (let n = bounds.s; n <= bounds.e; n++) if (/<summary[\s>]/i.test(lines[n - 1] || '')) { bounds = { ...bounds, s: n }; break; }
  }
  if (block.dataset.k === 'diagram' && !node.parentElement.closest('.dia-src pre code')) return which === 'start' ? bounds.s : bounds.e;
  const codeEl = block.dataset.k === 'diagram' ? block.querySelector('.dia-src pre code') : block;
  const r = document.createRange();
  r.setStart(codeEl, 0);
  r.setEnd(node, offset);
  const before = r.toString();
  return locateLine(lines, bounds, {
    which,
    words: docOf(cur).words,
    fence: block.dataset.k === 'fence' || block.dataset.k === 'diagram',
    first: docOf(cur).codeFirst ? codeInfo(bounds, lines).a : undefined,
    renderedTotal: wordCount(block.textContent),
    wordsBefore: wordCount(before),
    midWord: which === 'start' && /\S$/.test(before) && /\S/.test(node.data[offset] || ''),
    newlinesBefore: (which === 'end' ? before.replace(/\n$/, '') : before).split('\n').length - 1,
  });
}

// ----- a selection made whole: all of its line(s), all of its block(s) (the phone's "+" comment on these) -----
// The words of the block a text node is in, as that node's file reads them: in a merged paragraph the other file's words are not
// counted, and an item that holds a nested list has its own words only. -> [{node, s, e}]
function blockWords(node) {
  const block = node.parentElement.closest('[data-l]');
  const old = inDel(node);
  const skip = block.classList.contains('wmerge') ? (old ? NOT_OLD : NOT_NEW) : block.classList.contains('cmerge') ? (old ? '.cadd, .wa' : '.cdel, .wdel') : null;
  const w = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  const out = [];
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (n.parentElement.closest('[data-l]') !== block || n.parentElement.closest('.away') || (skip && n.parentElement.closest(skip))) continue;
    for (const m of n.data.matchAll(/\S+/g)) out.push({ node: n, s: m.index, e: m.index + m[0].length });
  }
  return out;
}
// From the start of one word to the end of another. A formula's text is its source, and is one word: the range goes around it.
function wordsRange(from, to) {
  const out = document.createRange();
  const fa = from.node.parentElement.closest('.math');
  const fz = to.node.parentElement.closest('.math');
  if (fa) out.setStartBefore(fa); else out.setStart(from.node, from.s);
  if (fz) out.setEndAfter(fz); else out.setEnd(to.node, to.e);
  return out.collapsed ? null : out;
}
// the words of the blocks a selection begins and ends in
function endWords(range) {
  const sp = textSpan(range);
  if (!sp || !sp.first.node.parentElement.closest('[data-l]') || !sp.last.node.parentElement.closest('[data-l]')) return null;
  const head = blockWords(sp.first.node);
  const one = sp.last.node.parentElement.closest('[data-l]') === sp.first.node.parentElement.closest('[data-l]') && inDel(sp.last.node) === inDel(sp.first.node);
  const tail = one ? head : blockWords(sp.last.node);
  return head.length && tail.length ? { sp, head, tail } : null;
}
/** The whole source lines a selection touches, as a range over the text: from the first word on its first line to the last word on
 * its last line. null: no text. */
function wholeLines(range) {
  const w = endWords(range);
  if (!w) return null;
  const { sp, head, tail } = w;
  const a = lineAt(sp.first.node, sp.first.s, 'start');
  const z = lineAt(sp.last.node, sp.last.e, 'end');
  if (a == null || z == null) return null;
  // lines only go up along the text: the first word that is on line a or later, the last that is on line z or earlier
  let lo = 0, hi = head.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (lineAt(head[m].node, head[m].s, 'start') >= a) hi = m; else lo = m + 1; }
  const from = head[lo];
  lo = 0; hi = tail.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (lineAt(tail[m].node, tail[m].e, 'end') <= z) lo = m; else hi = m - 1; }
  return wordsRange(from, tail[lo]);
}
/** A comment on the line a selection starts on, with no quote: the line of the file its first word is on, whole. (Outside the
 * diff GitHub has no line to show, and the comment is one on the file: there the line is quoted, as it has to be.) */
function startLine(range) {
  const sp = textSpan(range);
  if (!sp) return null;
  const first = document.createRange();
  first.setStart(sp.first.node, sp.first.s);
  first.setEnd(sp.first.node, sp.first.s + 1);
  const line = wholeLines(first);
  const sel = line && describeSelection(line);
  if (sel && sel.anchor) sel.includeDefault = false;
  return sel;
}

// Fenced code (markdown): language and the source lines between the fences.
function fenceInfo(b, lines = state.lines) {
  const open = lines[b.s - 1] || '';
  const m = /^\s*(`{3,}|~{3,})\s*([^\s`]*)/.exec(open);
  const closed = b.e > b.s && /^\s*(`{3,}|~{3,})\s*$/.test(lines[b.e - 1] || '');
  return m ? { lang: m[2], a: b.s + 1, b: closed ? b.e - 1 : b.e } : { lang: '', a: b.s, b: b.e };
}

// The text a range selects, as drawn (newlines and indentation kept), from the text nodes keep() accepts.
function selectedText(r, keep = () => true) {
  const w = document.createTreeWalker(r.commonAncestorContainer.nodeType === 3 ? r.commonAncestorContainer.parentNode : r.commonAncestorContainer, NodeFilter.SHOW_TEXT);
  let out = '';
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (!r.intersectsNode(n) || n.parentElement.closest('.away') || !keep(n)) continue;
    out += n.data.slice(n === r.startContainer ? r.startOffset : 0, n === r.endContainer ? r.endOffset : n.data.length);
  }
  return out;
}
// Code's quote: the lines it touches, unless it selects only part of them (a name, a call): then just that, so the reader sees which part.
// One line of it is quoted inline; more keep their lines. (Whole lines need no quote: GitHub shows them; see finishSelection.)
function codeSeg(lang, rows, picked) {
  const bare = (t) => t.replace(/\s+/g, '');
  if (picked == null || !bare(picked) || bare(picked) === bare(rows.join(''))) return { kind: 'code', lang, text: rows.join('\n') };
  const text = picked.replace(/^\s*\n/, '').replace(/\s+$/, '').split('\n').map((l) => l.replace(/\s+$/, '')).join('\n');
  return text.includes('\n') ? { kind: 'code', lang, text } : { kind: 'code', lang, text: text.trim(), inline: true };
}

// The relevant parts of a selection, one segment per block it touches, in order.
// Prose is the selected text; code (fences, indented code, D2) is the source lines themselves.
function segmentsFor(range, opts = {}) {
  const leaves = quoteBlocks(doc).filter((e) => !e.closest('.away') && range.intersectsNode(e));
  const segs = [];
  const old = opts.side === 'LEFT'; // the comment is on the old file's lines
  // inside one block, where it starts and ends in code is meant; a drag across blocks, or across old and new lines (quoted as a diff
  // of whole lines), takes code's whole lines
  const alone = leaves.length === 1 && !opts.mixed;
  const removedOld = new Set(opts.mixed ? (cur.rows || []).filter((x) => x.type === 'del').map((x) => x.old) : []); // a red block can also hold lines that only moved
  for (const el of leaves) {
    const r = document.createRange();
    r.selectNodeContents(el);
    const inner = el.tagName === 'LI' ? el.querySelector('[data-l]') : null; // an item that holds a nested list: its own words, on its own lines
    if (inner) r.setEndBefore(inner);
    if (inner && range.compareBoundaryPoints(Range.END_TO_START, r) >= 0) continue; // (the selection begins after them, in the nested list)
    if (range.compareBoundaryPoints(Range.START_TO_START, r) > 0) r.setStart(range.startContainer, range.startOffset);
    if (range.compareBoundaryPoints(Range.END_TO_END, r) < 0) r.setEnd(range.endContainer, range.endOffset);
    const k = el.dataset.k;
    const lines = linesOf(el);
    if (el.classList.contains('wmerge')) { // merged paragraph: the words as the comment's file reads them are the quote; the other file's words are quoted as a diff when mixed
      const sp = spanNodes(r);
      const join = (xs) => xs.map((x) => x.node.data.slice(x.s, x.e)).join(' ').replace(/\s+/g, ' ').trim();
      const theirs = (x) => !!x.node.parentElement.closest(old ? '.wa' : '.wdel'); // inserted words are not in the old file, struck ones not in the new
      const own = sp.filter((x) => !theirs(x));
      const skip = old ? NOT_OLD : NOT_NEW;
      const upTo = (x, at) => kindText(el, x.node, at, skip);
      // its own words as that file reads them from the first to the last one selected: pieces joined by spaces would say "platform :"
      const ownText = own.length ? upTo(own[own.length - 1], own[own.length - 1].e).slice(upTo(own[0], own[0].s).length).replace(/\s+/g, ' ').trim() : '';
      const otherText = join(sp.filter(theirs));
      if (ownText) segs.push({ kind: 'text', text: ownText });
      if (otherText) segs.push(opts.mixed ? { kind: 'code', lang: 'diff', text: `${old ? '+' : '-'} ${otherText}` } : { kind: 'text', text: otherText });
      continue;
    }
    if (el.classList.contains('cmerge')) { // merged code: the lines as the comment's file has them, then the other file's (as a diff when mixed)
      const sp = spanNodes(r);
      const part = (gone) => {
        const xs = sp.filter((x) => inDel(x.node) === gone);
        if (!xs.length) return null;
        const src = gone ? (cur.oldLines || []) : lines;
        const [s0, e0] = (gone ? el.dataset.lo : el.dataset.l).split('-').map(Number);
        const fi = codeInfo(trimBlock(src, s0, e0), src);
        const la = lineAt(xs[0].node, xs[0].s, 'start');
        const lz = lineAt(xs[xs.length - 1].node, xs[xs.length - 1].e, 'end');
        if (la == null || lz == null) return null;
        const a = Math.max(fi.a, Math.min(la, lz));
        const z = Math.min(fi.b, Math.max(la, lz));
        return z < a ? null : { lang: fi.lang, rows: shownRows(src.slice(a - 1, z)), src, a, z };
      };
      const [own, other] = old ? [part(true), part(false)] : [part(false), part(true)]; // the lines of the comment's file, then the other file's
      if (own) segs.push(codeSeg(own.lang, own.rows, alone ? selectedText(r, (n) => inDel(n) === old) : null));
      // (as everywhere: only the lines the diff adds or removes get the sign; the block's unchanged lines are context)
      if (other) segs.push(opts.mixed ? { kind: 'code', lang: 'diff', text: old ? diffLines(other.src, other.a, other.z, '+', (n) => state.diff.added.has(n), docOf(cur).shown) : diffLines(other.src, other.a, other.z, '-', (n) => removedOld.has(n), docOf(cur).shown) } : { kind: 'code', lang: other.lang, text: other.rows.join('\n') });
      continue;
    }
    if (opts.mixed && isRemoved(el) !== old) { // text of the other file: shown as a diff, marking only the lines the diff really removes or adds
      const b = { ...blockLines(linesEl(el)) };
      if (inner) b.e = Math.max(b.s, blockLines(linesEl(inner)).s - 1);
      segs.push({ kind: 'code', lang: 'diff', text: isRemoved(el) ? diffLines(lines, b.s, b.e, '-', (n) => removedOld.has(n), docOf(cur).shown) : diffLines(lines, b.s, b.e, '+', (n) => state.diff.added.has(n), docOf(cur).shown) });
      continue;
    }
    if (k === 'fence' || k === 'diagram' || el.tagName === 'PRE') {
      const fi = codeInfo(blockLines(el), lines);
      let a = fi.a;
      let z = fi.b;
      const span = textSpan(r);
      // inside the code text itself: only the selected lines; on a rendered diagram: all of it
      const inText = span && (k !== 'diagram' || span.first.node.parentElement.closest('.dia-src pre code'));
      if (inText) {
        const la = lineAt(span.first.node, span.first.s, 'start');
        const lz = lineAt(span.last.node, span.last.e, 'end');
        if (la != null && lz != null) { a = Math.max(fi.a, Math.min(la, lz)); z = Math.min(fi.b, Math.max(la, lz)); }
        if (z < a) { a = fi.a; z = fi.b; }
      }
      segs.push(codeSeg(k === 'diagram' ? el.dataset.lang : fi.lang, shownRows(lines.slice(a - 1, z)), inText && alone ? selectedText(r) : null));
      continue;
    }
    let text;
    if (el.tagName === 'TR') {
      const cells = [...r.cloneContents().querySelectorAll('td,th')];
      text = cells.length ? cells.map((c) => c.textContent.trim()).join(' | ') : r.toString();
    } else text = r.toString();
    segs.push({ kind: 'text', text: text.replace(/\s*\n\s*/g, ' ').replace(/[ \t]+/g, ' ').trim() });
  }
  return segs.filter((x) => x.text.trim());
}

function finishSelection(start, end, segments, range, opts = {}) {
  const side = opts.side === 'LEFT' ? 'LEFT' : 'RIGHT';
  const lines = side === 'LEFT' ? (cur.oldLines || []) : state.lines;
  const quote = plainQuote(segments);
  // a comment must sit on lines inside the diff, on one side: old-file lines for LEFT, new-file lines for RIGHT
  const ranges = side === 'LEFT' ? patchHunkRanges(cur.rows).map((h) => h.left).filter(Boolean) : state.diff.hunks;
  const anchor = clampRange(start, end, ranges);
  // fence markers are not content: compare against the lines a reader would actually see
  const whole = coversWholeLines(quote, lines.slice(start - 1, end).filter((l) => !/^\s*(`{3,}|~{3,})/.test(l)), docOf(cur).words);
  const touchesRemoved = !!opts.touchesRemoved;
  return {
    start, end, side, quote, segments, quoteMd: formatQuote(segments), anchor, range: range.cloneRange(), touchesRemoved,
    // a quote only helps when it adds information; across hunks it does: github.com shows such a thread with only the lines of its last hunk
    includeDefault: !anchor || !anchor.exact || anchor.hunks > 1 || !whole || touchesRemoved,
  };
}

// A selection is anchored to ONE side of the diff: old-file lines (LEFT) or new-file lines (RIGHT). GitHub can take a range that
// runs from one side to the other, but only as two ends and everything between them in the diff, and the page is not in diff order
// (removed text sits together above what replaced it), so such a range rarely covers what was selected.
// - Only removed text (red blocks, struck words): LEFT. Only kept or added text: RIGHT.
// - Both: where the selection starts decides. Starting in a removed block it is about what was removed (LEFT); otherwise it is about
//   the text as it is now (RIGHT). The other file's part is quoted as a diff, and `other` is the same selection anchored the other
//   way, for the switch in the comment box. Struck words inside a merged paragraph do not decide: they sit before their replacement.
function describeSelection(range) {
  const blockOf = (n) => { const b = n.parentElement && n.parentElement.closest('[data-l]'); return b && doc.contains(b) ? b : null; };
  const sideOf = (n) => { const b = blockOf(n); return b ? (isRemoved(b) || inDel(n) ? 'LEFT' : 'RIGHT') : null; };
  const mapped = spanNodes(range).filter((x) => sideOf(x.node));
  if (!mapped.length) return null;
  const by = { LEFT: mapped.filter((x) => sideOf(x.node) === 'LEFT'), RIGHT: mapped.filter((x) => sideOf(x.node) === 'RIGHT') };
  const mixed = by.LEFT.length > 0 && by.RIGHT.length > 0;
  const describe = (side) => {
    const use = by[side];
    let a = lineAt(use[0].node, use[0].s, 'start');
    let z = lineAt(use[use.length - 1].node, use[use.length - 1].e, 'end');
    if (a == null || z == null) return null;
    // where the page is not in the file's order (a notebook draws a cell's code above its output, which the file holds first), the
    // lines run from the first to the last of every block it touches, not only from one end of the selection to the other
    const pieces = new Map(); // block -> [its first piece, its last piece]
    if (docOf(cur).unordered) for (const x of use) { const b = blockOf(x.node); const p = pieces.get(b); if (p) p[1] = x; else pieces.set(b, [x, x]); }
    if (pieces.size > 1) {
      for (const [f, l] of pieces.values()) {
        const la = f === use[0] ? a : lineAt(f.node, f.s, 'start');
        const lz = l === use[use.length - 1] ? z : lineAt(l.node, l.e, 'end');
        for (const n of [la, lz]) if (n != null) { a = Math.min(a, n); z = Math.max(z, n); }
      }
    }
    return finishSelection(Math.min(a, z), Math.max(a, z), segmentsFor(range, { mixed, side }), range, { side, touchesRemoved: mixed });
  };
  if (!mixed) return describe(by.RIGHT.length ? 'RIGHT' : 'LEFT');
  const first = isRemoved(blockOf(mapped[0].node)) ? 'LEFT' : 'RIGHT';
  let sel = describe(first);
  let other = describe(first === 'LEFT' ? 'RIGHT' : 'LEFT');
  if (other && (!sel || (!sel.anchor && other.anchor))) [sel, other] = [other, sel]; // GitHub can pin only the other side's lines
  if (sel && other && other.anchor) { sel.other = other; other.other = sel; }
  return sel;
}

function rangeText(start, end, anchor, side = 'RIGHT', fileLevel = false, quoted = true) {
  const noun = side === 'LEFT' ? 'removed line' : 'line';
  const span = (x, y) => (x === y ? `${noun} ${x}` : `${noun}s ${x}–${y}`);
  const what = quoted ? ', with this quote' : ', saying which lines'; // (a picture has no quote)
  if (!anchor && fileLevel) return { text: `${span(start, end)} — outside the diff, so it is posted as a comment on this file${what}.`, warn: true };
  if (!anchor) return { text: `${span(start, end)} — outside the diff, so it is posted as a comment on the ${where()}${what}.`, warn: true };
  if (anchor.exact) return { text: `Comments on ${span(anchor.start, anchor.end)}`, warn: false };
  return { text: `You selected ${span(start, end)}; GitHub can anchor ${span(anchor.start, anchor.end)} (${isCommit() ? 'a commit comment is on one line' : 'the rest is outside the diff'}). The full quote is included.`, warn: true };
}

// ---------- selection icons + composer (both sit in the right margin, like Google Docs) ----------
// Two icons: Comment (a speech bubble) and Suggest (a +/- change). The quote is added by itself when it helps.
const BUBBLE = '<path d="M3 2.5h14A1.5 1.5 0 0 1 18.5 4v9a1.5 1.5 0 0 1-1.5 1.5H9.5L5.5 18v-3.5H3A1.5 1.5 0 0 1 1.5 13V4A1.5 1.5 0 0 1 3 2.5Z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>';
const GLYPH_PLUS = '<path d="M10 5.6v5.6M7.2 8.4h5.6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" fill="none"/>';
$('#sb-comment').innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true">${BUBBLE}${GLYPH_PLUS}</svg><span class=\"sb-lbl\">Comment</span>`;
$('#sb-suggest').innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 3.5h9.5a1.5 1.5 0 0 1 1.5 1.5v10a1.5 1.5 0 0 1-1.5 1.5H3A1.5 1.5 0 0 1 1.5 15V5A1.5 1.5 0 0 1 3 3.5Z" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M4.6 7.5h5.8M4.6 11.8h5.8M7.5 9.6v4.4" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/><path d="M15.5 2.5v5M13 5h5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg><span class="sb-lbl">Suggest edit</span>';
const selbar = $('#selbar');

function marginSlot(range, rect) {
  // where the margin column is, relative to #main, and the top of the thing being commented on
  const v = (state.pending && state.pending.view) || cur;
  if (!v || v.mode !== 'rendered' || getComputedStyle(v.margin).position === 'static' || !v.margin.offsetWidth) return null;
  const wrap = docwrap.getBoundingClientRect();
  const m = v.margin.getBoundingClientRect();
  const r = rect || range.getClientRects()[0] || range.getBoundingClientRect();
  return { left: m.left - wrap.left, width: m.width, top: r.top - wrap.top, wrap };
}

function showSelbar(sel, pt) {
  // a small pill just below where the mouse was released (or the end of the selection, for keyboard selection)
  state.sel = sel;
  const wrap = docwrap.getBoundingClientRect();
  if (!pt) {
    const rects = sel.rect ? [sel.rect] : sel.range.getClientRects();
    const last = rects[rects.length - 1] || sel.range.getBoundingClientRect();
    pt = { x: last.right, y: last.bottom - 8 };
  }
  sel.pt = pt;
  $('#sb-info').textContent = selectionSummary(sel);
  const cs = suggestable(sel);
  const sg = $('#sb-suggest');
  sg.disabled = !cs.ok;
  sg.title = cs.ok ? 'Suggest an edit' : `Can’t suggest here: ${cs.reason}`;
  const why = $('#sb-why'); // a phone has no hover to read that reason from, so the sheet says it
  why.hidden = cs.ok; why.textContent = cs.ok ? '' : `No suggested edit here: ${cs.reason[0].toLowerCase()}${cs.reason.slice(1)}`;
  selbar.hidden = false;
  const w = selbar.offsetWidth;
  selbar.style.top = (pt.y - wrap.top + 12) + 'px';
  // centred on the release point, but kept over the text column: never out over the comment cards
  const dr = (cur && cur.doc ? cur.doc : docwrap).getBoundingClientRect();
  const lo = Math.max(8, dr.left - wrap.left);
  const hi = Math.max(lo, Math.min(dr.right - wrap.left, wrap.width) - w - 8);
  selbar.style.left = Math.max(lo, Math.min(pt.x - wrap.left - w / 2, hi)) + 'px';
  phone.selection(sel.about || sel.rows ? null : cur, sel.range); // on a phone: a "+" on the rail, to comment on the whole of that paragraph
}
function hideSelbar() { selbar.hidden = true; state.sel = null; phone.selection(null); }

// A comment button on the picture under the pointer, at its top right (a picture has no words to select; a click on it does the
// same, but a changed one opens how it changed first). One button for the page; only where there is a pointer to hover with.
const imgPlus = el('button', 'img-plus');
imgPlus.type = 'button';
imgPlus.hidden = true;
imgPlus.title = 'Comment on this picture';
imgPlus.setAttribute('aria-label', 'Comment on this picture');
imgPlus.innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true">${BUBBLE}${GLYPH_PLUS}</svg>`;
document.body.append(imgPlus);
const hoverMq = matchMedia('(hover: hover) and (pointer: fine)');
let plusImg = null;
function hidePlus() { imgPlus.hidden = true; plusImg = null; cancelAnimationFrame(imgPlus.raf); clearTimeout(imgPlus.later); }
// The pointer left the picture: the button stays a moment, so it can be reached (beside a small picture, across a gap).
const hidePlusSoon = () => { clearTimeout(imgPlus.later); imgPlus.later = setTimeout(hidePlus, 400); };
const keepPlus = () => clearTimeout(imgPlus.later);
// Kept on the picture every frame while shown: the page scrolls, the picture moves when cards above it load, or is redrawn.
// Inside its top right corner; just outside it for a picture too small to hold it (or there when there is no room outside).
function placePlus() {
  const img = plusImg;
  if (!img) return;
  const v = img.isConnected && !img.closest('.away') ? viewOfNode(img) : null;
  const r = (img.closest('.imgchg') || img).getBoundingClientRect(); // a changed one: its outline, which holds its badge too
  if (!v || v.mode !== 'rendered' || r.width < 8 || r.height < 8) { hidePlus(); return; }
  const below = v.card.querySelector('.file-header').getBoundingClientRect().bottom; // (the sticky file header covers the top of the card)
  const size = imgPlus.offsetWidth || 26;
  const outside = (r.width < 80 || r.height < 60) && r.right + 2 + size <= innerWidth - 4;
  const top = Math.max(outside ? r.top : r.top + 6, below + 6);
  const room = outside ? top <= r.bottom : top + size <= r.bottom - 4;
  imgPlus.style.visibility = room ? '' : 'hidden';
  if (room) { imgPlus.style.top = `${top}px`; imgPlus.style.left = `${outside ? r.right + 2 : r.right - 6 - size}px`; }
  imgPlus.raf = requestAnimationFrame(placePlus);
}
$('#cards').addEventListener('mouseover', (e) => {
  const t = e.target;
  if (t === plusImg) { keepPlus(); return; }
  if (!hoverMq.matches || e.buttons || t.tagName !== 'IMG' || !t.closest('.rico-doc') || t.closest('.away') || state.pr?.book) return;
  if (state.pending && t === marked) return; // the comment box is open on it already
  hidePlus();
  plusImg = t;
  imgPlus.hidden = false;
  placePlus();
});
$('#cards').addEventListener('mouseout', (e) => { if (plusImg && e.target === plusImg && !imgPlus.contains(e.relatedTarget)) hidePlusSoon(); });
imgPlus.addEventListener('mouseenter', keepPlus);
imgPlus.addEventListener('mouseleave', (e) => { if (e.relatedTarget !== plusImg) hidePlusSoon(); });
imgPlus.addEventListener('mousedown', (e) => e.preventDefault()); // (no focus, no selection change)
imgPlus.addEventListener('click', () => {
  const img = plusImg;
  const v = img && viewOfNode(img);
  hidePlus();
  if (!v) return;
  closeLinkPop();
  use(v);
  onImageClick(img);
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hidePlus(); });

$('#sb-comment').addEventListener('mousedown', (e) => e.preventDefault()); // keep the text selection alive
$('#sb-suggest').addEventListener('mousedown', (e) => e.preventDefault());
$('#sb-suggest').addEventListener('click', () => {
  const sel = state.sel;
  if (!sel || !suggestable(sel).ok) return;
  hideSelbar();
  showComposer(sel, true);
});
$('#sb-comment').addEventListener('click', () => {
  const sel = state.sel;
  if (!sel) return;
  hideSelbar();
  showComposer(sel);
});

// the selection was cleared (click elsewhere, Esc, ...): the icons go away. An open composer manages itself.
const phoneMq = matchMedia(PHONE_QUERY);
let touchSel = 0;
let sbPress = false; // a finger is on the bar: the selection may blink out, the bar stays until its button has been pressed
selbar.addEventListener('pointerdown', (e) => { sbPress = true; e.preventDefault(); });
// the same for the "+" a selection has on the phone's rail: it is that selection's button, and must still be there for its click
document.addEventListener('pointerdown', (e) => { if (e.target.closest?.('.m-plus')) { sbPress = true; e.preventDefault(); } });
document.addEventListener('mousedown', (e) => { if (e.target.closest?.('.m-plus')) e.preventDefault(); }); // with a mouse: the press does not drop the selection
for (const t of ['pointerup', 'pointercancel']) window.addEventListener(t, () => { if (sbPress) setTimeout(() => { sbPress = false; const s = window.getSelection(); if (!selbar.hidden && !state.pending && (!s || s.isCollapsed || !s.rangeCount)) hideSelbar(); }, 400); }); // (a selection lost meanwhile takes the bar with it) // on the window: the press may be released off the bar
// on a phone the selection settles after a pause: show the bar, and lift the page if the bar would cover the end of the selection
// The selection is the reader's own, as made: the bar says where it is and offers Comment and Suggest edit, and does not widen it.
let ourSel = null; // the Range we last put in place (the hand-made one put back, a formula): not a new hand-made selection
let fingers = 0;
document.addEventListener('touchstart', (e) => { fingers = e.touches.length; }, { passive: true, capture: true });
for (const t of ['touchend', 'touchcancel']) document.addEventListener(t, (e) => { fingers = e.touches.length; }, { passive: true, capture: true });
const sameRange = (a, b) => !!a && !!b && a.compareBoundaryPoints(Range.START_TO_START, b) === 0 && a.compareBoundaryPoints(Range.END_TO_END, b) === 0;
function putSelection(r) {
  ourSel = r.cloneRange();
  const s = window.getSelection();
  s.removeAllRanges();
  s.addRange(r);
}
function onTouchSelect() {
  if (state.pending || !phoneMq.matches) return;
  const s = window.getSelection();
  const live = s && s.rangeCount && !s.isCollapsed ? s.getRangeAt(0) : null;
  if (live && !sameRange(live, ourSel)) { // a new selection by hand
    if (fingers > 0) { clearTimeout(touchSel); touchSel = setTimeout(onTouchSelect, 220); return; } // still dragging a handle: wait
    // Putting the same selection back from script makes the phone drop its own Copy / Look Up bubble, which would sit on the text
    // above while our bar offers what a reviewer came for. The selection itself stays.
    // It goes back the way it was made (anchor and focus), so a selection made backwards still has its handles the same way round.
    const { anchorNode, anchorOffset, focusNode, focusOffset } = s;
    ourSel = live.cloneRange();
    s.removeAllRanges();
    s.setBaseAndExtent(anchorNode, anchorOffset, focusNode, focusOffset);
  }
  const was = !selbar.hidden;
  onSelect();
  if (was || selbar.hidden || !state.sel) return;
  const r = state.sel.range.getBoundingClientRect();
  const room = innerHeight - selbar.offsetHeight - 16;
  if (r.bottom > room) window.scrollBy({ top: r.bottom - room, behavior: 'smooth' });
}
$('#sb-copy').addEventListener('click', async () => { // the phone's own Copy went with its bubble: this one stands in
  const b = $('#sb-copy');
  const text = window.getSelection().toString() || state.sel?.quote || '';
  if (!text) return;
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch { try { ok = document.execCommand('copy'); } catch { /* no clipboard */ } }
  b.textContent = ok ? 'Copied' : 'Could not copy';
  setTimeout(() => { b.textContent = 'Copy'; }, 1500);
});
$('#sb-clear').addEventListener('click', () => { window.getSelection().removeAllRanges(); hideSelbar(); });
document.addEventListener('selectionchange', () => {
  const s = window.getSelection();
  const gone = !s || s.isCollapsed || !s.rangeCount;
  if (state.pending) { // an empty composer closes when its selection is cleared elsewhere; a draft stays
    if (gone && !composer.contains(document.activeElement) && !$('#c-body').value.trim() && !state.pending.about && !state.pending.rows) hideComposer();
    return;
  }
  if (!selbar.hidden && gone && !sbPress) hideSelbar();
  if (!gone && phoneMq.matches && !state.pending) { clearTimeout(touchSel); touchSel = setTimeout(onTouchSelect, 220); } // a long-press selection sends no mouse events
});
// Ctrl/Cmd+Alt+M: comment on the current selection (like Google Docs)
document.addEventListener('keydown', (e) => {
  if (!(e.code === 'KeyM' && e.altKey && (e.ctrlKey || e.metaKey))) return;
  e.preventDefault();
  if (state.pending) return $('#c-body').focus();
  const s = window.getSelection();
  if (!s || s.isCollapsed || !s.rangeCount || !state.file) return;
  const range = s.getRangeAt(0);
  const v = viewOfNode(range.commonAncestorContainer);
  if (!v || v.mode !== 'rendered') return;
  use(v);
  const sel = describeSelection(range);
  if (sel) { hideSelbar(); showComposer(sel); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !selbar.hidden) { hideSelbar(); window.getSelection().removeAllRanges(); } });
document.addEventListener('mousedown', (e) => { if (!selbar.hidden && !selbar.contains(e.target)) setTimeout(() => { const s = window.getSelection(); if (!s || s.isCollapsed) hideSelbar(); }, 0); });
function setSelHighlight(range) {
  if (!('highlights' in CSS)) return;
  CSS.highlights.delete('rico-sel');
  if (range) CSS.highlights.set('rico-sel', new Highlight(range));
}

const SUG_PLACEHOLDER = 'Add a note (optional)…  (Ctrl/Cmd+Enter to post, Esc to dismiss)';
const srcOf = (sel) => { const r = sel.anchor || sel; return (sel.view?.lines || state.lines).slice(r.start - 1, r.end); };
function renderSugDiff() {
  const p = state.pending;
  const box = $('#c-sugdiff');
  box.textContent = '';
  if (!p?.suggest) return;
  const next = $('#c-sugtext').value.replace(/\n$/, '');
  for (const r of lineDiff(srcOf(p), next === '' ? [] : next.split('\n'))) {
    const row = el('div', 'sg-' + r.type);
    row.append(el('span', 'sg-mark', r.type === 'add' ? '+' : r.type === 'del' ? '−' : ' '), el('code', null, r.text || ' '));
    box.append(row);
  }
}
$('#c-sugtext').addEventListener('input', () => { renderSugDiff(); persistComposer(); placeComposer(state.pending.range, state.pending.rect); });

/**
 * Open the comment box for a comment on the whole file (no quote, no lines). It sits where the thread will: beside the top of
 * the file in the margin (below the file header in the Source diff). `draft` brings back unsent text.
 */
async function startFileComment(v, draft = null, { stay = false } = {}) {
  if (state.pending && $('#c-body').value.trim()) { composer.classList.remove('pulse'); void composer.offsetWidth; composer.classList.add('pulse'); return; } // don't clobber a draft
  if (!v.loaded || v.card.classList.contains('collapsed') || cur !== v) await openFile(v.file.filename);
  else if (!stay) v.card.scrollIntoView({ block: 'start' }); // from the phone's thread screen: the page behind it stays put
  if (!v.loaded) return;
  use(v);
  const first = v.mode === 'rendered' ? leafBlocks(v.doc).find((e) => !isRemoved(e)) : null;
  const range = document.createRange();
  if (first) { range.setStartBefore(first); range.setEndAfter(first); } else range.selectNodeContents(v.card.querySelector('.file-header'));
  showComposer({
    fileComment: true, view: v, start: 1, end: 1, side: 'RIGHT', quote: '', segments: [], quoteMd: '', anchor: null, includeDefault: false,
    range, rect: first ? null : v.card.querySelector('.file-header').getBoundingClientRect(), body: draft?.body || '',
  });
}

function showComposer(sel, suggest = sel.suggest) {
  sel.view = sel.view || cur;
  if (isCommit() && sel.anchor && sel.anchor.start < sel.anchor.end) { // a commit comment sits on one line: its last, and the body says the rest
    sel.anchor = { start: sel.anchor.end, end: sel.anchor.end, exact: false };
    sel.includeDefault = true;
  }
  sel.suggest = !!suggest && suggestable(sel).ok;
  state.pending = sel;
  const pv = previewLines(sel.quote);
  const q = $('#c-quote');
  q.textContent = '';
  const inv = $('#c-invisible');
  inv.hidden = !hasInvisible(sel.quote || '');
  if (!inv.hidden) inv.textContent = `This selection contains characters you cannot see: ${describeInvisible(sel.quote).replace(/\s+/g, ' ').slice(0, 160)}`;
  q.append(pv.head.join('\n'));
  if (!sel.quote && sel.about) q.append(`Re: ${sel.about}`); // (a picture: no words to quote; the comment says which it is, as here)
  if (pv.omitted) {
    q.append(el('div', 'q-gap', `⋯ ${pv.omitted} more lines ⋯`));
    q.append(pv.tail.join('\n'));
  }
  const fileLevel = fileLevelOk(sel);
  const rt = sel.fileComment ? { text: 'Comment on this file, not on any of its lines', warn: false } : rangeText(sel.start, sel.end, sel.anchor, sel.side, fileLevel, !!sel.quote);
  $('#c-err').textContent = '';
  const rv = $('#c-review');
  const batching = !!state.pendingReview || hasPending();
  rv.textContent = batching ? 'Add to review' : 'Start a review';
  rv.disabled = !sel.anchor && !fileLevel;
  rv.hidden = isCommit(); // commits have no reviews
  rv.title = sel.anchor || fileLevel ? 'Keep this comment pending on GitHub until you finish the review' : `Text outside the diff can only be posted as a single comment on the ${where()}`;
  const rEl = $('#c-range');
  rEl.textContent = rt.text + (sel.touchesRemoved ? (sel.side === 'LEFT' ? ' — includes text from the new file (quoted)' : ' — includes removed text (quoted)') : '') + (state.stale ? ' — this PR has new commits since you loaded it; line numbers may have moved.' : '');
  rEl.classList.toggle('warn', rt.warn);
  const flip = $('#c-flip'); // a selection of removed and current text is on one file's lines: offer the other file's
  flip.hidden = !sel.other || sel.suggest;
  if (sel.other) {
    const o = sel.other.anchor;
    flip.textContent = `Use ${sel.other.side === 'LEFT' ? 'removed ' : ''}${o.start === o.end ? 'line ' + o.start : `lines ${o.start}–${o.end}`} instead`;
    flip.title = sel.side === 'LEFT'
      ? 'The selection starts in removed text, so the comment goes on the old file’s lines. Switch to put it on the new file’s lines, with the removed text quoted.'
      : 'The selection starts in text that is still there, so the comment goes on the new file’s lines. Switch to put it on the removed lines, with the new text quoted.';
  }
  const inc = $('#c-qinc');
  inc.checked = sel.includeDefault;
  inc.disabled = !sel.anchor; // unanchored comments live in the summary, where the quote is the only context
  $('#c-qnote').textContent = sel.anchor ? (sel.includeDefault ? '' : 'GitHub already shows these lines') : fileLevel ? 'required: the file comment has no lines' : 'required: goes in the summary';
  $('#c-quote').hidden = !inc.checked;
  $('#c-qtext').value = sel.quoteMd;
  $('#c-qtext').hidden = true;
  $('#c-qedit').setAttribute('aria-expanded', 'false');
  $('#c-body').value = sel.body || '';
  $('#c-suggest').hidden = !sel.suggest;
  $('#c-body').placeholder = (sel.suggest ? SUG_PLACEHOLDER : 'Leave a comment…  (Ctrl/Cmd+Enter to post, Esc to dismiss)').replace(matchMedia(PHONE_QUERY).matches ? /\s*\(Ctrl.*$/ : /$^/, ''); // no keyboard shortcuts on a phone
  if (sel.suggest) {
    $('#c-sugtext').value = sel.sugText ?? srcOf(sel).join('\n');
    $('#c-quote').hidden = true;
    const r = sel.anchor || sel;
    rEl.textContent = `Suggests an edit to ${r.start === r.end ? 'line ' + r.start : `lines ${r.start}–${r.end}`} ${sel.anchor ? '(whole lines; the author can apply it with one click)' : '(whole lines, outside the diff: posted on the file as a diff for the author to apply by hand)'}`;
    rEl.classList.remove('warn');
    renderSugDiff();
  }
  composer.hidden = false;
  setSelHighlight(sel.about || sel.rows || sel.fileComment ? null : sel.range); // an element or a diff line highlights itself, not a text range
  for (const r of sel.rows || []) r.classList.add('d-sel');
  placeComposer(sel.range, sel.rect);
  (sel.suggest ? $('#c-sugtext') : $('#c-body')).focus({ preventScroll: true });
}

function placeComposer(range, rect) {
  const slot = marginSlot(range, rect);
  if (slot) { // in the margin beside the selection, never over the text
    composer.style.width = Math.max(260, slot.width) + 'px';
    composer.style.left = slot.left + 'px';
    composer.style.top = slot.top + 'px';
    return;
  }
  composer.style.width = '';
  const wrap = docwrap.getBoundingClientRect();
  const rects = rect ? [rect] : range.getClientRects();
  const first = rects[0] || range.getBoundingClientRect();
  const last = rects[rects.length - 1] || first;
  const h = composer.offsetHeight;
  let top = last.bottom - wrap.top + 8; // below the selection by default
  if (last.bottom + h + 16 > window.innerHeight && first.top - h - 16 > 0) top = first.top - wrap.top - h - 8; // flip above
  const left = Math.max(8, Math.min(first.left - wrap.left, wrap.width - composer.offsetWidth - 8));
  composer.style.top = top + 'px';
  composer.style.left = left + 'px';
}

function hideComposer() {
  hideSelbar();
  markElement(null);
  for (const r of document.querySelectorAll('.d-sel')) r.classList.remove('d-sel');
  composer.hidden = true;
  state.pending = null;
  setSelHighlight(null);
}

function onSelect(pt) {
  if (!state.file || state.pr?.book) return; // (a book is for reading: there is nothing to comment on)
  const s = window.getSelection();
  if (!s || s.isCollapsed || !s.rangeCount) return;
  const range = s.getRangeAt(0);
  const v = viewOfNode(range.commonAncestorContainer);
  if (!v || v.mode !== 'rendered' || !v.doc.contains(range.commonAncestorContainer)) return;
  use(v);
  if (state.pending && $('#c-body').value.trim()) { // don't clobber a draft
    composer.classList.remove('pulse');
    void composer.offsetWidth;
    composer.classList.add('pulse');
    return;
  }
  if (state.pending) hideComposer(); // a fresh selection replaces an empty composer
  const sel = describeSelection(range);
  if (sel) showSelbar(sel, pt); else hideSelbar();
}

// Only a gesture that STARTED in the document text can make a selection pill. A click on a comment card, "▼ 1 below",
// a button, etc. must not re-show it at the click point just because an old selection is still active.
let downInDoc = false;
$('#cards').addEventListener('mousedown', (e) => { downInDoc = !!(e.target.closest && e.target.closest('.rico-doc')); }, true);
$('#cards').addEventListener('mouseup', (e) => {
  if (!downInDoc) return;
  const pt = { x: e.clientX, y: e.clientY };
  const host = e.target.closest && e.target.closest('.rico-doc .math'); // (a press let go on a formula)
  setTimeout(() => { if (host) selectFormula(host); onSelect(pt); }, 0);
});
// MathJax draws a formula in a shadow root, which the page's selection cannot reach into: a click, or a drag that stays inside the
// formula, leaves an empty selection. It selects the whole formula, whose text is its source, as a click on a diagram does.
function selectFormula(host) {
  const s = window.getSelection();
  if (!s || (s.rangeCount && !s.isCollapsed)) return; // a selection that runs into the formula from outside: keep it
  if (!host.isConnected || host.closest('.away')) return;
  const r = document.createRange();
  r.selectNode(host);
  putSelection(r);
}
$('#cards').addEventListener('keyup', (e) => { if (e.shiftKey || e.key === 'Shift') setTimeout(onSelect, 0); });

// Unsent text in the comment box survives a reload (or a sign-in round trip): everything but the live Range is saved.
function persistComposer() {
  const p = state.pending;
  const body = $('#c-body').value;
  const edited = !!p?.suggest && $('#c-sugtext').value !== srcOf(p).join('\n');
  if (!p || (!body.trim() && !edited) || !p.view) return draftSet('composer', null);
  const { start, end, side, quote, quoteMd, anchor, includeDefault, touchesRemoved, about, aboutShort, diagram, suggest, fileComment } = p;
  draftSet('composer', { path: p.view.file.filename, start, end, side, quote, quoteMd, anchor, includeDefault, touchesRemoved, about, aboutShort, diagram, body, suggest, fileComment, sugText: suggest ? $('#c-sugtext').value : undefined });
}

const hasPending = () => [...state.threads, ...state.leftThreads].some((t) => t.msgs.some((m) => m.pending));

async function submitComposer(mode) {
  const p = state.pending;
  let body = $('#c-body').value.trim();
  const err = $('#c-err');
  err.textContent = '';
  if (p?.suggest) { // a suggestion: the replacement lines are the comment, the note is optional
    const next = $('#c-sugtext').value;
    if (next.replace(/\n$/, '') === srcOf(p).join('\n')) return showErr(err, { message: 'No change yet: edit the lines above to suggest something.' });
    body = p.anchor ? suggestionBody(next, body) : proposalBody(srcOf(p), next, body);
  } else if (!p || !body) return $('#c-body').focus();
  if (state.preview) { persistComposer(); return showErr(err, { message: 'Sign in with GitHub to comment.', signin: true }); }
  const view = p.view;
  const c = {
    path: view.file.filename, side: p.side || 'RIGHT', start: p.start, end: p.end, quote: p.quote, anchor: p.anchor, body,
    about: p.aboutShort || '', // diagram element, so the comment says what it is about on GitHub
    includeQuote: p.suggest ? false : p.anchor ? $('#c-qinc').checked : true, // a suggestion is its own quote
    quoteMd: p.suggest && !p.anchor ? '' : $('#c-qtext').value.trim(), // markdown actually posted (a proposed edit shows the lines itself)
    lines: (p.side === 'LEFT' ? view.oldLines || [] : view.lines).slice(p.start - 1, p.end), // the selected source lines, in case GitHub can anchor fewer
    sha: p.side === 'LEFT' ? state.pr.baseSha : state.pr.headSha,
  };
  draftSet('composer', null);
  hideComposer();
  window.getSelection().removeAllRanges();
  c.fileLevel = fileLevelOk(p, view);
  c.fileComment = !!p.fileComment; // the whole file: the comment is just what was typed
  postThread(view, c, (p.anchor || c.fileLevel) && !isCommit() ? mode : 'single'); // other text outside the diff can only be a PR (or commit) comment; a commit has no reviews
}

/** Show the comment in the margin at once ("posting…"), send it, then swap in GitHub's version (or the reason it failed). */
function postThread(view, c, mode) {
  const msg = { id: 'tmp' + Date.now(), user: state.me || 'you', avatar: state.meAvatar || null, body: '', createdAt: new Date().toISOString(), posting: true, reactions: [] };
  let th;
  let send;
  if (c.anchor) {
    const line = buildLineComment(c);
    msg.body = line.body;
    th = { id: msg.id, kind: 'review', path: c.path, start: c.anchor.start, end: c.anchor.end, side: line.side, msgs: [msg], outdated: false, fileLevel: false, info: null, local: true, pending: mode === 'review' };
    (th.side === 'LEFT' ? state.leftThreads : state.threads).push(th);
    const pos = isCommit() ? patchPosition(view.file.patch, line.line, line.side) : null;
    send = async () => (isCommit()
      ? (pos ? apiPost('/api/comment', { ...prRef(), comment: { path: line.path, position: pos, body: line.body, line: line.line, side: line.side } }) : Promise.reject(new Error('That line is not in this commit’s diff.')))
      : mode === 'review'
      ? (await apiPost('/api/pending/add', { ...prRef(), comment: { ...line, commit_id: state.pr.headSha } })).comment
      : apiPost('/api/comment', { ...prRef(), comment: { ...line, commit_id: state.pr.headSha } }));
  } else if (c.fileLevel) { // a file-level review thread: about some text, the body names its lines and quotes it; about the file, it is just the comment
    msg.body = c.fileComment ? c.body : buildPrComment(c);
    th = { id: msg.id, kind: 'review', path: c.path, start: c.start, end: c.end, side: 'RIGHT', msgs: [msg], outdated: false, fileLevel: true, info: null, local: true, pending: mode === 'review' };
    state.threads.push(th);
    const comment = { path: c.path, subject_type: 'file', body: msg.body, commit_id: state.pr.headSha };
    send = async () => (mode === 'review' ? (await apiPost('/api/pending/add', { ...prRef(), comment })).comment : apiPost('/api/comment', { ...prRef(), comment }));
  } else {
    msg.body = buildPrComment(c);
    th = { id: 'i' + msg.id, kind: 'issue', msgs: [msg], side: 'RIGHT', local: true };
    state.prThreads.push(th);
    send = () => apiPost('/api/pr-comment', { ...prRef(), text: msg.body });
  }
  const run = async () => {
    msg.posting = true; msg.failed = null;
    state.inflight = (state.inflight || 0) + 1;
    refreshView(view);
    let ok = false;
    try {
      const res = await send();
      res.canUpdate = res.canDelete = true;
      th.msgs[0] = res;
      th.local = false;
      th.id = th.kind === 'issue' ? 'i' + res.id : res.id;
      th.pending = !!res.pending;
      if (res.pending && !state.pendingReview) state.pendingReview = { id: null };
      ok = true;
    } catch (e) {
      msg.posting = false;
      msg.failed = /pending review/i.test(e.message) && mode !== 'review' ? `${e.message} (You have a pending review: use “Add to review”, or finish or discard it first.)` : e.message;
      msg.signin = e.signin;
    }
    state.inflight--;
    refreshView(view);
    if (ok) refreshComments(true); // learn the thread's id and what you may do with it
  };
  th.retry = run;
  run();
  return th;
}

$('#c-qedit').addEventListener('click', () => {
  const t = $('#c-qtext');
  t.hidden = !t.hidden;
  $('#c-qedit').setAttribute('aria-expanded', String(!t.hidden));
  if (!t.hidden) t.focus(); else $('#c-body').focus();
  if (state.pending) placeComposer(state.pending.range);
});
$('#c-flip').addEventListener('click', () => { // the same selection, on the other file's lines; what was typed stays
  const p = state.pending;
  if (!p?.other) return;
  const o = p.other;
  Object.assign(o, { view: p.view, pt: p.pt, rect: p.rect, body: $('#c-body').value });
  showComposer(o, false);
  persistComposer();
});
$('#c-add').addEventListener('click', () => submitComposer('single'));
$('#c-review').addEventListener('click', () => submitComposer('review'));
$('#c-body').addEventListener('input', persistComposer);
$('#c-cancel').addEventListener('click', () => { draftSet('composer', null); hideComposer(); window.getSelection().removeAllRanges(); });
for (const box of [$('#c-body'), $('#c-sugtext')]) box.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); submitComposer(e.shiftKey ? 'review' : 'single'); }
  if (e.key === 'Escape') { draftSet('composer', null); hideComposer(); window.getSelection().removeAllRanges(); }
});
const layoutAll = () => { for (const v of views.values()) if (v.loaded) withView(v, layoutMargin); scheduleTicks(); };
window.addEventListener('resize', () => { layoutAll(); if (state.pending) placeComposer(state.pending.range, state.pending.rect); });
document.fonts?.ready.then(layoutAll);

// ---------- review panel: the viewer's pending GitHub review ----------
const pendingItems = () => [...state.threads, ...state.leftThreads].flatMap((t) => t.msgs.filter((m) => m.pending && !m.posting).map((m) => ({ t, m })));
function renderPanel() {
  const list = $('#list');
  if (!list) return;
  list.textContent = '';
  const items = pendingItems();
  $('#count').textContent = items.length ? `(${items.length})` : '';
  const rc = $('#rc-count');
  rc.textContent = String(items.length);
  rc.hidden = !items.length;
  $('#rc-label').textContent = items.length ? 'Finish review' : 'Review changes';
  $('#review-btn').title = items.length ? `${items.length} pending comment${items.length > 1 ? 's' : ''} on GitHub, waiting for you to finish the review` : 'Leave a verdict, or a summary';
  $('#discard').hidden = !items.length;
  // GitHub does not let you approve or request changes on your own pull request
  const own = !!state.pr && !!state.me && state.pr.author === state.me;
  for (const v of ['APPROVE', 'REQUEST_CHANGES']) document.querySelector(`input[name="event"][value="${v}"]`).closest('label').hidden = own;
  if (own) document.querySelector('input[name="event"][value="COMMENT"]').checked = true;
  if (!items.length) list.innerHTML = '<p class="empty">No pending comments. “Start a review” in a comment box keeps comments here, on GitHub, until you finish.</p>';
  for (const { t, m } of items) {
    const card = el('div', 'card');
    const where = el('div', 'where');
    const link = el('a', null, `${t.path} · ${t.start === t.end ? 'L' + t.start : `L${t.start}–${t.end}`}${t.side === 'LEFT' ? ' (removed)' : ''}`);
    link.addEventListener('click', async () => {
      $('#review-pop').hidden = true;
      if (!state.file || state.file.filename !== t.path) await openFile(t.path);
      document.querySelector(`.thread[data-id="${t.id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
    where.append(link);
    const body = el('div', 'body', m.body);
    card.append(where, body);
    list.append(card);
  }
  renderPanelButton();
}
const renderPanelButton = () => {
  const ev = document.querySelector('input[name="event"]:checked')?.value;
  const rtext = $('#receipt').value.trim();
  const receipt = !$('#receipt-box').hidden && $('#receipt-on').checked && !!rtext && rtext !== postedReceipt; // a receipt on its own is a review body, once: the one just posted is not sent again
  $('#submit').disabled = ev === 'COMMENT' && !pendingItems().length && !$('#summary').value.trim() && !receipt;
};
$('#summary').addEventListener('input', () => { if (state.pr) save(); renderPanelButton(); });
for (const r of document.querySelectorAll('input[name="event"]')) r.addEventListener('change', renderPanelButton);

// What this review covered, in the review body: a receipt (verdicts, files viewed, steps never opened) and the open questions with
// your answers. It is visible markdown, editable here, and on by default while a flow is on; untick it to leave it out.
function flowSummary() {
  const f = state.flow;
  const p = state.pr;
  if (!f?.on || !p || p.kind === 'commit') return '';
  const ctx = flowCtx();
  const qs = openQuestions(ctx);
  const receipt = buildReceipt(f.steps, f.verdicts, state.viewed, qs, p.allFiles, { head: p.headSha, flowName: state.spec.on ? state.spec.info.name : '', opened: f.opened, reviewable: new Set(p.files.map((x) => x.filename)) });
  const lines = qs.filter((q) => !q.ref).map((q) => {
    const th = state.threads.find((t) => t.kind === 'review' && t.path === q.path && overlaps({ s: q.line, e: q.endLine }, t.start, t.end) && t.msgs.some((m) => m.user === state.me));
    const mine = th?.msgs.find((m) => m.user === state.me);
    const answer = mine ? (parseQuote(mine.body).rest || mine.body).trim().split('\n')[0].slice(0, 140) : '';
    const what = q.text.length > 90 ? `${q.text.slice(0, 90)}…` : q.text;
    return `- ${what} (${baseNameOf(q.path)}:${q.line}): ${answer ? `“${answer}”${th.msgs[0].url ? ` ([thread](${th.msgs[0].url}))` : ''}` : q.state === 'settled' ? 'settled in its thread' : 'not answered'}`;
  });
  return [receipt, lines.length ? `**Open questions and my answers**\n${lines.join('\n')}` : ''].filter(Boolean).join('\n\n');
}
let receiptDirty = false;
let postedReceipt = ''; // the receipt text of the review just posted: it alone does not enable Submit a second time
function fillReceipt() {
  const box = $('#receipt-box');
  const text = flowSummary();
  box.hidden = !text;
  if (text && !receiptDirty) $('#receipt').value = text;
  $('#receipt').rows = Math.min(16, Math.max(6, $('#receipt').value.split('\n').length + 1));
  renderPanelButton();
}
$('#receipt').addEventListener('input', () => { receiptDirty = true; renderPanelButton(); });
$('#receipt-on').addEventListener('change', renderPanelButton);
const reviewBody = () => {
  const extra = !$('#receipt-box').hidden && $('#receipt-on').checked ? $('#receipt').value.trim() : '';
  return [$('#summary').value.trim(), extra].filter(Boolean).join('\n\n');
};

$('#submit').addEventListener('click', async () => {
  const btn1 = $('#submit');
  const out = $('#result');
  out.textContent = '';
  btn1.disabled = true;
  btn1.textContent = 'Submitting…';
  try {
    const res = await apiPost('/api/pending/finish', { ...prRef(), event: document.querySelector('input[name="event"]:checked').value, body: reviewBody() });
    postedReceipt = !$('#receipt-box').hidden && $('#receipt-on').checked ? $('#receipt').value.trim() : '';
    const a = el('a', null, 'open on GitHub');
    a.href = res.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
    const done = el('span', 'posted', '✓ Review posted · ');
    done.setAttribute('role', 'status');
    done.append(a);
    out.replaceChildren(done); // said plainly, and Submit goes quiet, so it is not sent twice
    for (const { m } of pendingItems()) m.pending = false;
    for (const t of [...state.threads, ...state.leftThreads]) t.pending = false;
    state.pendingReview = null;
    $('#summary').value = '';
    receiptDirty = false;
    save(); refreshAll();
    refreshComments(true);
  } catch (e) {
    const d = el('div', 'err');
    showErr(d, e);
    out.replaceChildren(d);
  } finally {
    btn1.textContent = 'Submit review';
    renderPanelButton();
  }
});

$('#discard').addEventListener('click', async () => {
  const b = $('#discard');
  if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = 'Really discard the review?'; setTimeout(() => { b.dataset.armed = ''; b.textContent = 'Discard review'; }, 4000); return; }
  b.dataset.armed = '';
  b.textContent = 'Discard review';
  try {
    await apiPost('/api/pending/discard', prRef());
    state.threads = state.threads.filter((t) => !t.pending);
    state.leftThreads = state.leftThreads.filter((t) => !t.pending);
    state.pendingReview = null;
    refreshAll();
    refreshComments(true);
  } catch (e) { const d = el('div', 'err'); showErr(d, e); $('#result').replaceChildren(d); }
});

$('#stale-reload').addEventListener('click', () => { const p = state.pr; if (p.book) return location.reload(); if (p.kind === 'commit') { if (p.branch) goLatest(); return; } location.assign(location.pathname + location.search); }); // the newest (the address names no commit: see urlFor)

// ---------- unsent comment, after a reload or sign-in ----------
async function restoreComposer() {
  const d = draftGet('composer');
  if (!d || !state.pr || state.pending) return;
  const v = views.get(d.path);
  if (!v) return;
  try {
    if (d.fileComment) return void await startFileComment(v, d);
    if (!v.loaded) await loadView(v);
    use(v);
    if (v.mode !== 'rendered') return;
    const leaves = leafBlocks(v.doc).filter((e) => isRemoved(e) === (d.side === 'LEFT') && overlaps(blockLines(e), d.start, d.end));
    if (!leaves.length) return;
    const range = document.createRange();
    range.setStartBefore(leaves[0]);
    range.setEndAfter(leaves[leaves.length - 1]);
    showComposer({ ...d, range, view: v });
    leaves[0].scrollIntoView({ block: 'center' });
  } catch { /* the draft stays saved; nothing else to do */ }
}

// ---------- keeping the margin current ----------
let etags = {};
/**
 * Re-read the PR's comments (conditional requests: an unchanged PR answers 304 and costs nothing).
 * `force` ignores the saved ETags, e.g. right after our own write.
 */
async function refreshComments(force = false) {
  if (!state.pr || state.inflight) return;
  const p = state.pr;
  let data;
  try {
    data = await api('/api/comments?' + new URLSearchParams({ owner: p.owner, repo: p.repo, ...(p.kind === 'commit' ? { sha: p.sha, ...(p.branch ? { branch: p.branch } : {}) } : { number: p.number }), etags: force ? '{}' : JSON.stringify(etags) })).then(JSON.parse);
  } catch { return; } // a failed poll is not worth interrupting anyone for
  if (state.pr !== p) return; // another PR was opened meanwhile
  etags = data.etags || etags;
  if (data.branchGone) showStale(null, true);
  else if (data.headSha && data.headSha !== p.headSha) showStale(data.headSha);
  else if (data.headSha && state.stale) { state.stale = null; $('#stale').hidden = true; } // it moved back (a force-push undone)
  if (data.unchanged || p.book) return; // (a book has no comments: the tip's are on its commit page)
  const sig = JSON.stringify([data.comments, data.prComments, data.pendingReview]);
  if (sig === state.lastSig) return;
  state.lastSig = sig;
  const a = document.activeElement;
  const keep = a && a.tagName === 'TEXTAREA' && a.closest('.thread') ? { id: a.closest('.thread').dataset.id, from: a.selectionStart, to: a.selectionEnd } : null;
  const open = new Set([...state.threads, ...state.leftThreads].filter((t) => t.open).map((t) => t.id));
  applyComments(data);
  for (const t of [...state.threads, ...state.leftThreads]) if (open.has(t.id)) t.open = true;
  refreshAll();
  if (keep) {
    const ta = document.querySelector(`.thread[data-id="${keep.id}"] .reply textarea`);
    if (ta) { ta.focus({ preventScroll: true }); ta.setSelectionRange(keep.from, keep.to); }
  }
}

// Poll while the tab is visible. Conditional requests make an unchanged PR free; the shared preview server is asked rarely.
let pollTimer = 0;
let pollMs = 0; // test hook: window.__rico.setPollMs
const pollDelay = () => pollMs || (document.hidden ? 120000 : state.preview ? 120000 : 25000);
function schedulePoll() {
  clearTimeout(pollTimer);
  if (!state.pr) return;
  pollTimer = setTimeout(async () => {
    if (!document.hidden) await refreshComments();
    schedulePoll();
  }, pollDelay());
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && state.pr) { refreshComments(); schedulePoll(); } });

/** Open the branch's newest commit (a commit opened from a branch), keeping the open file. */
function goLatest() {
  const p = state.pr;
  const file = new URLSearchParams(location.search).get('file');
  location.assign(`/${p.owner}/${p.repo}/commits/${p.branch.split('/').map(encodeURIComponent).join('/')}` + (file ? '?' + new URLSearchParams({ file }) : '')); // (its history: the latest commit, the diff; a /tree/ link is its book)
}
function showStale(sha, gone = false) {
  const bar = $('#stale');
  if (!bar) return;
  state.stale = sha;
  bar.hidden = false;
  const p = state.pr;
  const btn1 = $('#stale-reload');
  btn1.hidden = !!gone;
  if (p.book) {
    bar.querySelector('.msg-text').textContent = gone ? `The branch ${p.branch} no longer exists on GitHub; this is how it was at ${p.sha.slice(0, 7)}.` : `${p.branch} has a newer commit (${sha.slice(0, 7)}) than the one on this page (${p.sha.slice(0, 7)}).`;
    btn1.textContent = 'Reload';
    return;
  }
  if (p.kind === 'commit') {
    bar.querySelector('.msg-text').textContent = gone
      ? `The branch ${p.branch} no longer exists on GitHub. This commit (${p.sha.slice(0, 7)}) and its comments are still here.`
      : `${p.branch} has moved on to ${sha.slice(0, 7)} since this commit (${p.sha.slice(0, 7)}).`;
    btn1.textContent = 'Go to latest';
    const b = $('#branch-latest');
    if (b) b.textContent = gone ? 'Branch deleted' : 'Go to latest';
    return;
  }
  btn1.textContent = 'Reload';
  bar.querySelector('.msg-text').textContent = `This pull request has new commits (${sha.slice(0, 7)}). Line numbers and comment positions here are from ${state.pr.headSha.slice(0, 7)}.`;
}

// ---------- viewed marks ----------
function setViewed(path, on) {
  if (on) state.viewed.add(path); else state.viewed.delete(path);
  state.dismissed.delete(path);
  const v = views.get(path);
  if (v) { v.vcb.checked = on; v.card.classList.toggle('collapsed', on); v.chev.setAttribute('aria-expanded', String(!on)); } // GitHub collapses a file once it is viewed
  saveViewed();
  renderFiles();
  renderSpecBar();
  if (state.viewedSync) { // GitHub's own mark: it follows the reviewer to github.com, and GitHub clears it when the file changes
    apiPost('/api/viewed', { owner: state.pr.owner, repo: state.pr.repo, number: state.pr.number, path, viewed: on }).catch((e) => status(`Could not save the viewed mark on GitHub: ${e.message}`, true));
  }
}

// ---------- review flow: the artifacts of an AI spec-driven workflow, and layers on top, in reading order ----------
// Spec Kit, OpenSpec and Superpowers all write markdown into the repo and ask a person to read it before the agent goes on.
// spec.js recognises the workflow from the changed paths (the *base* flow); overlays.js adds layers of steps on top (what the page
// does not show, open questions, round two, agent instructions); flow.js composes them. This turns the result into a stepper, the
// unchanged neighbours (spec.md beside plan.md), and links between the ids and open questions inside the documents.
const specPref = () => { try { return localStorage.getItem('rico:spec') || 'auto'; } catch { return 'auto'; } };
const setSpecPref = (v) => { try { localStorage.setItem('rico:spec', v); } catch { /* ignore */ } };
const overlayPrefs = () => {
  const o = {};
  for (const ov of OVERLAYS) { try { const v = localStorage.getItem(`rico:flow:${ov.id}`); if (v === 'on' || v === 'off') o[ov.id] = v; } catch { /* ignore */ } }
  return o;
};
const setOverlayPref = (id, v) => { try { if (v === 'auto') localStorage.removeItem(`rico:flow:${id}`); else localStorage.setItem(`rico:flow:${id}`, v); } catch { /* ignore */ } };

const flowKey = () => `${prKey()}:flow:${state.pr.headSha}`;
function loadFlowMarks() {
  const f = state.flow;
  try {
    const m = JSON.parse(localStorage.getItem(flowKey()) || 'null') || {};
    f.visited = new Set(m.visited || []);
    f.opened = new Set(m.opened || []);
    f.verdicts = m.verdicts || {};
  } catch { /* ignore */ }
}
function saveFlowMarks() {
  const f = state.flow;
  try { localStorage.setItem(flowKey(), JSON.stringify({ visited: [...f.visited], opened: [...f.opened], verdicts: f.verdicts })); } catch { /* ignore */ }
}

function setupSpec(pr) {
  state.spec = null;
  state.flow = { on: false, steps: [], curId: null, overlays: [], visited: new Set(), opened: new Set(), verdicts: {}, banner: null, warned: null, sig: '', baseAsked: new Set() };
  if (pr.kind === 'commit') return;
  const pref = specPref();
  const paths = (pr.allFiles || []).filter((f) => f.status !== 'removed').map((f) => f.filename);
  const detected = detectSpec(paths);
  const info = pref === 'off' ? null : pref === 'auto' ? detected : detectSpec(paths, pref);
  const on = !!info && (info.confidence === 'high' || pref !== 'auto'); // a guess from one stray file is offered, not imposed
  const changed = new Set(pr.files.map((f) => f.filename));
  state.spec = { pref, detected, info, on, changed, refs: [], refFiles: [], idsByUnit: new Map(), steps: buildSteps(on ? info : null, changed, []) };
  loadFlowMarks();
  state.flow.on = on;
  state.flow.steps = baseSteps();
}

/** The base flow: the framework's steps, or (with no framework) the changed files in the PR's own order. */
function baseSteps() {
  const s = state.spec;
  if (s.on) return s.steps;
  return state.pr.files.map((f) => { const i = f.filename.lastIndexOf('/'); return fileStep({ source: 'plain', path: f.filename, role: 'other', label: f.filename.slice(i + 1), sub: i < 0 ? '' : f.filename.slice(0, i) }); });
}

const flowOn = () => !!state.flow?.on;
/** The files as cards, in the order they are read: the PR's own order, or the review flow's steps. */
function orderedFiles() {
  const s = state.spec;
  if (!flowOn()) return [...state.pr.files, ...state.extra]; // (documents opened to read beside the change: after it)
  const byPath = new Map([...state.pr.files, ...s.refFiles].map((f) => [f.filename, f]));
  const out = stepPaths(state.flow.steps).map((p) => byPath.get(p)).filter(Boolean);
  const seen = new Set(out.map((f) => f.filename));
  return [...out, ...[...state.pr.files, ...state.extra].filter((f) => !seen.has(f.filename))]; // a file no step names still has its card
}

const refPrKey = () => `${state.pr.owner}/${state.pr.repo}@${state.pr.headSha}`;
const dirCache = new Map();
function listDir(dir) {
  if (!dir) return Promise.resolve([]);
  const k = `${refPrKey()}:${dir}`;
  if (!dirCache.has(k)) dirCache.set(k, api('/api/dir?' + new URLSearchParams({ owner: state.pr.owner, repo: state.pr.repo, path: dir, ref: state.pr.headSha })).then(JSON.parse).catch(() => []));
  return dirCache.get(k);
}
async function fileExists(path) {
  const i = path.lastIndexOf('/');
  return (await listDir(i < 0 ? '' : path.slice(0, i))).some((e) => e.path === path && e.type === 'file');
}

/** Find the unchanged neighbours (spec.md next to plan.md, the constitution, the current spec of each change) and add them as steps. */
async function resolveRefs() {
  const s = state.spec;
  const p = state.pr;
  if (!s?.on || !s.info || p.kind === 'commit') return;
  const plan = referencePlan(s.info, s.changed);
  const found = [];
  await Promise.all([
    ...plan.dirs.map(async ({ dir, unit }) => { found.push(...referencesFromListing(s.info, unit, await listDir(dir), s.changed)); }),
    ...plan.probes.map(async (pr) => { if (await fileExists(pr.path)) found.push(pr); }),
  ]);
  if (state.spec !== s || state.pr !== p) return; // another PR was opened meanwhile
  addRefs(found);
}

function addRefs(found) {
  const s = state.spec;
  const fresh = found.filter((r) => !s.changed.has(r.path) && !s.refs.some((x) => x.path === r.path));
  if (!fresh.length) return;
  s.refs.push(...fresh);
  for (const r of fresh) s.refFiles.push({ filename: r.path, status: 'reference', additions: 0, deletions: 0, previous: null, patch: null, ref: true, role: r.role });
  s.steps = buildSteps(s.info, s.changed, s.refs);
  for (const f of s.refFiles) if (!views.has(f.filename)) views.set(f.filename, makeView(f));
  recomputeFlow(true);
  for (const r of fresh) loadView(views.get(r.path)).catch(() => {}); // their open questions and ids matter to the reading
}

/** Put the cards in the order of the steps (or the PR's own order when no flow is on). */
function reorderCards() {
  const host = $('#cards');
  const want = orderedFiles().map((f) => views.get(f.filename)?.card).filter(Boolean);
  const have = [...host.children].filter((c) => want.includes(c));
  // Taking a card out of the page, even to put it straight back, empties every Range inside it: the marked words of its
  // comments, a selection being commented on. So nothing moves when the order already holds (nearly always).
  if (want.length === have.length && want.every((c, i) => c === have[i])) return;
  for (const c of want) host.append(c); // re-append in order: moves the cards
  for (const v of views.values()) for (const it of v.marginItems || []) { // the marks are found again from the quotes
    if (!it.ranges?.length) continue;
    const q = parseQuote(it.th.msgs[0].body).quote;
    it.ranges = q ? quoteRanges(it.blocks, q, v, it.qline) : [];
  }
  paintQuoteHighlights();
}

// ----- composing the flow -----
let flowTimer = 0;
const scheduleFlow = () => { if (!flowTimer) flowTimer = setTimeout(() => { flowTimer = 0; recomputeFlow(); }, 0); };

/** What the overlays get to read: every file's text so far, the text at the base commit where it matters, the threads, the baseline. */
function flowCtx() {
  const s = state.spec;
  const p = state.pr;
  const all = [...p.files, ...s.refFiles];
  const paths = p.files.map((f) => f.filename);
  const files = all.map((f) => {
    const v = views.get(f.filename);
    let lines = v?.loaded ? v.lines : null;
    let base = null;
    if (lines && !f.ref && f.status !== 'added' && instructionKind(f.filename, paths)) { // instructions are read as a change: they need the old text
      if (v.baseLines === undefined) {
        v.baseLines = null;
        origLines(f.previous || f.filename, p.baseSha).then((l) => { v.baseLines = l; scheduleFlow(); }).catch(() => { v.baseLines = false; scheduleFlow(); });
      }
      if (v.baseLines === null) lines = null; // wait for it
      else base = v.baseLines || null;
    }
    return { path: f.filename, format: formatOf(f.filename), ref: !!f.ref, status: f.status, lines, base, added: f.status === 'added' ? null : v?.diff?.added || null };
  });
  let since = null;
  if (state.since && state.since.kind === 'review') {
    const runsByPath = new Map();
    for (const v of views.values()) if (v.sinceLines?.sha === state.since.sha && v.sinceLines.lines && v.loaded && !v.file.ref) runsByPath.set(v.file.filename, sinceChanges(v.sinceLines.lines, v.lines).runs);
    since = { kind: 'review', runsByPath };
  }
  return { pr: p, allPaths: (p.allFiles || []).filter((f) => f.status !== 'removed').map((f) => f.filename), files, threads: state.threads, me: state.me, since, info: s.on ? s.info : null, md };
}

function recomputeFlow(force = false) {
  const p = state.pr;
  const s = state.spec;
  const f = state.flow;
  if (!p || !s || !f || p.kind === 'commit') return;
  const { list, active } = runOverlays(flowCtx(), overlayPrefs());
  const composed = composeFlow(baseSteps(), active);
  const on = s.on || active.some((o) => o.groups.some((g) => g.steps.length));
  const next = on ? stabilize(f.steps, composed, f.curId) : [];
  const sig = JSON.stringify([on, next.map((x) => [x.id, x.items?.map((i) => i.state || i.cls || '').join('') || '']), list.map((o) => [o.id, o.on, o.count])]);
  f.overlays = list;
  f.banner = list.find((o) => o.id === 'instructions')?.result.banner || null;
  document.body.classList.toggle('hidden-on', !!list.find((o) => o.id === 'hidden')?.on);
  if (sig === f.sig && !force) return;
  f.sig = sig;
  f.on = on;
  f.steps = next;
  reorderCards();
  renderFiles();
  renderSpecBar();
  renderFlowBanner();
  renderFlowPanel();
  if (on) for (const o of orderedFiles().slice(0, 30)) { const v = views.get(o.filename); if (v && !v.loaded && !v.loading) loadView(v).catch(() => {}); } // overlays need the changed text
  for (const v of views.values()) if (v.loaded && v.mode !== 'source') decorateSpec(v);
}

// ----- the steps -----
const curStep = () => {
  const f = state.flow;
  if (!f?.on) return null;
  return f.steps.find((x) => x.id === f.curId) || stepForPath(f.steps, cur?.file.filename, null);
};
const stepIndex = () => { const st = curStep(); return st ? state.flow.steps.indexOf(st) : -1; };
const stepName = (st) => `${st.label}${st.sub ? ' · ' + st.sub : ''}`;
const stepHint = (st) => st.hint || roleHint(state.spec?.info?.id, st.role) || '';
const VERDICT_MARK = { ok: ['ok', 'Looks right'], changes: ['fix', 'Needs changes'] }; // words, so a verdict is not mistaken for the viewed tick

function renderSteps(nav) {
  const f = state.flow;
  const own = f.steps.filter((x) => x.path && !x.ref);
  const paths = [...new Set(own.map((x) => x.path))];
  $('#viewed-count').textContent = `${paths.filter((p) => state.viewed.has(p)).length} / ${paths.length} files viewed`;
  const filter = $('#tree-filter').value.trim().toLowerCase();
  const cs = curStep();
  let unit = null;
  let filePath = null; // the file step just above: a stretch or thread of that file is drawn nested under it, otherwise flush
  let last = ''; // the heading shown for the step before: the same heading on the next group is not said twice
  const alone = (st) => st.kind === 'list' && f.steps.filter((x) => x.unit === st.unit).length === 1; // a layer of one list needs no heading: the step says it
  f.steps.forEach((st, i) => {
    if (filter && !`${st.path || ''} ${st.label} ${st.sub}`.toLowerCase().includes(filter)) return;
    if (st.unit !== unit) {
      unit = st.unit;
      const heading = alone(st) ? '' : st.unitTitle || '';
      if (heading && heading !== last) nav.append(el('div', 'step-unit', heading));
      last = heading;
    }
    const v = st.path ? views.get(st.path) : null;
    if (st.kind === 'file') filePath = st.path; else if (st.path !== filePath) filePath = null;
    const row = el('button', `tree-file step k-${st.kind}` + (st.ref ? ' ref' : '') + (st.kind !== 'file' && filePath && st.path === filePath ? ' nested' : ''));
    row.type = 'button';
    if (st.path) row.dataset.path = st.path;
    row.dataset.id = st.id;
    if (cs && cs.id === st.id) row.setAttribute('aria-current', 'true');
    const q = st.kind === 'file' ? v?.markers?.filter((m) => m.kind === 'clarify').length || 0 : 0;
    const [n, nTitle] = st.path && st.kind === 'file' ? fileCount(st.path) : [0, ''];
    const done = st.kind === 'file' || st.kind === 'section' ? (st.path && state.viewed.has(st.path)) : f.visited.has(st.id);
    const vd = VERDICT_MARK[f.verdicts[st.id]];
    row.innerHTML = `<span class="stepno">${i + 1}</span><span class="nm" title="${esc(st.path || st.label)}"><b>${esc(st.label)}</b> <small>${esc(st.sub || (st.source === 'plain' ? '' : (st.path || '').split('/').pop()))}</small></span>`
      + (st.ref ? '<span class="reftag" title="Not changed in this PR">unchanged</span>' : '')
      + (q ? `<span class="qcount" title="${q} open question${q > 1 ? 's' : ''}">? ${q}</span>` : '')
      + (vd ? `<span class="verdict v-${f.verdicts[st.id]}" title="${vd[1]}">${vd[0]}</span>` : '')
      + (done ? `<span class="tick" title="${st.kind === 'file' ? 'Viewed' : 'Done'}">${icon('check')}</span>` : st.kind === 'file' && state.dismissed.has(st.path) ? '<span class="tick changed" title="Viewed before, but changed since">●</span>' : '')
      + (n ? `<span class="Counter" title="${nTitle}">${n}</span>` : '');
    row.addEventListener('click', () => openStep(st.id));
    nav.append(row);
  });
}

/** Go to a step: a file or a stretch of one opens its card; a list opens in the panel above the cards. */
async function openStep(id) {
  const f = state.flow;
  const st = f.steps.find((x) => x.id === id);
  if (!st) return;
  f.curId = id;
  f.warned = null;
  f.opened.add(id);
  saveFlowMarks();
  if (st.kind === 'list') { renderFlowPanel(); renderFiles(); renderSpecBar(); $('#flow-panel').scrollIntoView({ block: 'start' }); return; }
  await openFile(st.path);
  f.curId = id; // openFile may have settled on another step of the same file
  if (st.range) revealLines(st.path, st.range.from, st.range.to);
  renderFlowPanel();
  renderFiles();
  renderSpecBar();
}

/** Scroll the rendered text to the block that holds lines from..to, and flash it. */
function revealLines(path, from, to = from) {
  const v = views.get(path);
  if (!v?.doc) return false;
  const blocks = leafBlocks(v.doc).filter((e) => !isRemoved(e));
  const b = blocks.find((e) => overlaps(blockLines(e), from, to)) || [...blocks].reverse().find((e) => blockLines(e).e < from) || blocks[0];
  if (!b) return false;
  b.scrollIntoView({ block: 'center' });
  flash(b);
  return true;
}

function renderSpecBar() {
  const bar = $('#spec-bar');
  const s = state.spec;
  const f = state.flow;
  bar.textContent = '';
  refreshFooters();
  const offered = f?.overlays.some((o) => o.count > 0);
  if (!s || (!s.detected && s.pref === 'auto' && !offered && !f.on)) { bar.hidden = true; return; }
  bar.hidden = false;
  const menu = el('details', 'menu');
  menu.id = 'spec-menu';
  const sum = el('summary', 'btn spec-pill', s.on ? `Review flow · ${s.info.name}` : f.on ? 'Review flow · Files + layers' : s.detected && s.pref !== 'off' ? `Review flow: ${s.detected.name}?` : 'Review flow: off');
  const pop = el('div', 'menu-pop spec-pop');
  const opt = (label, value, pressed, title) => {
    const b = el('button', 'menu-item', label);
    b.type = 'button';
    if (title) b.title = title;
    b.setAttribute('aria-pressed', String(!!pressed));
    b.addEventListener('click', () => {
      setSpecPref(value);
      if (value === 'off') for (const o of OVERLAYS) setOverlayPref(o.id, 'off'); // "Off" means off: the layers too, not only the framework
      else if (s.pref === 'off') for (const o of OVERLAYS) setOverlayPref(o.id, 'auto'); // and coming back from Off is back to each layer's default
      menu.open = false;
      reloadPr();
    });
    return b;
  };
  if (!s.on && s.detected) pop.append(opt(`Use the ${s.detected.name} review flow`, s.detected.id, false, 'Read the artifacts as a sequence: spec, plan, tasks'));
  pop.append(el('div', 'menu-head', 'Review flow'), opt('Auto-detect', 'auto', s.pref === 'auto'), opt('Spec Kit', 'speckit', s.pref === 'speckit'), opt('OpenSpec', 'openspec', s.pref === 'openspec'), opt('Superpowers', 'superpowers', s.pref === 'superpowers'), opt('Off: plain file list', 'off', s.pref === 'off'));
  pop.append(el('div', 'menu-head', 'Also show'));
  for (const o of f.overlays) {
    const b = el('button', 'menu-item overlay-opt', `${o.name} · ${o.count || o.empty}`);
    b.type = 'button';
    b.disabled = !o.count; // nothing to show here: listed, so you know the check exists, but not a choice
    b.dataset.overlay = o.id;
    b.title = o.blurb;
    b.setAttribute('aria-pressed', String(o.on));
    b.addEventListener('click', () => { setOverlayPref(o.id, o.on ? 'off' : 'on'); if (o.on) sendEvent('overlay-off', o.id); const open = menu.open; recomputeFlow(true); const m = $('#spec-menu'); if (m) m.open = open; });
    pop.append(b);
  }
  menu.append(sum, pop);
  bar.append(menu);
  if (!f.on) return;
  const i = stepIndex();
  const total = f.steps.length;
  const st = f.steps[i];
  const prev = btn('‹', 'btn btn-icon', 'Previous step');
  prev.id = 'spec-prev';
  prev.disabled = i <= 0;
  prev.addEventListener('click', () => goStep(-1));
  const pos = el('span', 'spec-pos', i < 0 ? `${total} steps` : `Step ${i + 1} of ${total} · ${stepName(st)}`);
  pos.id = 'spec-pos';
  if (st && stepHint(st)) pos.title = stepHint(st);
  const left = st?.exit === 'answered' ? st.items.filter((q) => q.state === 'open').length : 0;
  const warn = left && f.warned === st.id;
  const nx = btn(warn ? `${left} of ${st.items.length} open questions still unanswered · Move on anyway` : i >= 0 && i === total - 1 ? 'Finish review' : 'Next ›', 'btn btn-primary', i >= 0 && i < total - 1 ? `Mark viewed and go to ${stepName(f.steps[i + 1])}` : 'Open the review dialog');
  nx.id = 'spec-next';
  nx.addEventListener('click', () => goStep(1));
  bar.append(prev, pos, nx);
  const qn = f.steps.reduce((a, x) => a + (x.path && x.kind === 'file' ? views.get(x.path)?.markers?.filter((m) => m.kind === 'clarify').length || 0 : 0), 0);
  if (qn) {
    const q = btn(`${qn} open question${qn > 1 ? 's' : ''}`, 'linkish qlink', 'Jump to the next [NEEDS CLARIFICATION]');
    q.id = 'spec-q';
    q.addEventListener('click', nextQuestion);
    bar.append(q);
  }
}

/** Under each card: what to look for here, a verdict, and the way on to the next step. */
function refreshFooters() {
  const f = state.flow;
  for (const v of views.values()) { v.next.textContent = ''; v.next.hidden = true; }
  if (!f?.on) return;
  for (const path of stepPaths(f.steps)) {
    const v = views.get(path);
    const st = stepForPath(f.steps, path, f.curId);
    if (!v || !st) continue;
    const i = f.steps.indexOf(st);
    v.next.hidden = false;
    const hint = stepHint(st);
    const left = el('div', 'fn-left');
    if (hint) left.append(el('span', 'hint', hint));
    if (st.change?.before != null) left.append(el('span', 'effect', `${st.change.kind === 'scope' ? 'Applies to' : 'Now'}: ${st.change.before} → ${st.change.after}`));
    if (st.questions?.length) {
      const d = el('details', 'fn-q');
      d.append(el('summary', null, 'Questions to ask (hints after vendor guidance)'));
      const ul = el('ul');
      for (const q of st.questions) ul.append(el('li', null, q));
      d.append(ul);
      left.append(d);
    }
    v.next.append(left);
    const right = el('div', 'fn-right');
    right.append(verdictButtons(st));
    const nx = f.steps[i + 1];
    const b = btn(nx ? `Next: ${nx.label} · ${nx.sub || (nx.path || '').split('/').pop()} →` : 'Finish review', 'btn');
    b.addEventListener('click', () => goStep(1, st.id));
    right.append(b);
    v.next.append(right);
  }
}

/** Three buttons: Looks right / Needs changes / Not reviewed. Kept per PR and head commit, like the viewed marks. */
function verdictButtons(st) {
  const f = state.flow;
  const box = el('span', 'verdicts');
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', 'Your verdict on this step');
  const cur = f.verdicts[st.id] || '';
  for (const [value, label] of [['ok', 'Looks right'], ['changes', 'Needs changes'], ['', 'Not reviewed']]) {
    const b = btn(label, 'btn verdict-btn' + (value ? ` v-${value}` : ''));
    b.dataset.verdict = value || 'none';
    b.setAttribute('aria-pressed', String(!!value && cur === value)); // no verdict yet: nothing looks chosen
    b.addEventListener('click', () => {
      if (value && f.verdicts[st.id] !== value) f.verdicts[st.id] = value; else delete f.verdicts[st.id]; // pressing the chosen verdict again takes it back
      saveFlowMarks();
      renderFiles();
      renderSpecBar();
      renderFlowPanel();
    });
    box.append(b);
  }
  return box;
}

/** Leaving a step. A file step marks its file viewed (on GitHub too); a stretch of a file only when its last stretch is left. */
function leaveStep(st) {
  const f = state.flow;
  f.visited.add(st.id);
  saveFlowMarks();
  if (!st.path || st.ref) return;
  if (st.kind === 'file' && !state.viewed.has(st.path)) setViewed(st.path, true);
  else if (st.kind === 'section' && !state.viewed.has(st.path) && !sectionsLeft(f.steps, st.path, f.visited).length) setViewed(st.path, true);
}

async function goStep(d, fromId) {
  const f = state.flow;
  if (!f?.on) return;
  const from = fromId ? f.steps.find((x) => x.id === fromId) : curStep();
  const i = from ? f.steps.indexOf(from) : -1;
  if (d > 0 && from) {
    const left = from.exit === 'answered' ? from.items.filter((q) => q.state === 'open').length : 0;
    if (left && f.warned !== from.id) { // the step is closed by an answer: say what is still open, and let a second press go on
      f.warned = from.id;
      renderSpecBar();
      status(`${left} of ${from.items.length} open questions still unanswered. Press Next again to move on.`);
      return;
    }
    leaveStep(from);
  }
  const j = i + d;
  if (j < 0) return;
  if (j >= f.steps.length) { setPop(true); return; } // the last step: time to finish the review
  sendEvent('step', String(j));
  await openStep(f.steps[j].id);
}

async function nextQuestion() {
  const qs = [...document.querySelectorAll('#cards .spec-q:not(.todo)')];
  if (!qs.length) return;
  state.qi = ((state.qi ?? -1) + 1) % qs.length;
  const q = qs[state.qi];
  const card = q.closest('.file-card');
  if (card?.classList.contains('collapsed')) await openFile(card.dataset.path);
  q.scrollIntoView({ block: 'center' });
  flash(q);
}
function flash(node, cls = 'spec-flash') { node.classList.add(cls); setTimeout(() => node.classList.remove(cls), 1800); }

// ----- the panel above the cards: the steps that are a list, not a file -----
function renderFlowPanel() {
  const host = $('#flow-panel');
  const st = curStep();
  host.textContent = '';
  if (!st || st.kind !== 'list') { host.hidden = true; return; }
  host.hidden = false;
  const f = state.flow;
  host.append(el('h2', null, `${st.label}${st.items.length ? ` · ${st.items.length}` : ''}`));
  if (st.hint) host.append(el('p', 'fp-hint', st.hint));
  const goto = (path, line, source = false) => async () => {
    await openFile(path);
    const v = views.get(path);
    if (source && v) {
      setMode(v, 'source');
      const row = v.srcRows?.find((tr) => Number(tr.dataset.new) === line);
      if (row) { row.scrollIntoView({ block: 'center' }); flash(row); }
    } else revealLines(path, line);
  };
  const row = (it) => {
    const r = el('div', `fp-row fp-${it.cls || it.state || ''}`);
    const where = btn(`${baseNameOf(it.path)}:${it.line}`, 'linkish fp-where', 'Go to this line');
    where.addEventListener('click', goto(it.path, it.line));
    r.append(where);
    if (st.source === 'hidden') {
      r.append(el('b', 'fp-kind', it.title), el('span', `fp-cls ${it.cls}`, { unknown: 'unknown', tool: 'tool directive', layout: 'expected' }[it.cls] || it.cls), el('code', 'fp-raw', it.visible));
      const src = btn('Show in source diff', 'linkish fp-src');
      src.addEventListener('click', goto(it.path, it.line, true));
      r.append(src);
    } else {
      r.append(el('span', `fp-state s-${it.state}`, it.state), el('span', 'fp-text', it.text), el('span', 'fp-rule', it.ref ? `${it.rule} · unchanged file` : it.rule));
    }
    return r;
  };
  const list = el('div', 'fp-list');
  if (st.source === 'hidden') {
    const unknown = st.items.filter((it) => it.cls === 'unknown');
    const rest = st.items.filter((it) => it.cls !== 'unknown');
    for (const it of unknown) list.append(row(it));
    if (!unknown.length) list.append(el('p', 'fp-none', 'Nothing unknown. Known tool directives and expected content are folded below.'));
    if (rest.length) { const d = el('details', 'fp-folded'); d.append(el('summary', null, `${rest.length} known or expected`)); for (const it of rest) d.append(row(it)); list.append(d); }
  } else for (const it of st.items) list.append(row(it));
  host.append(list);
  const foot = el('div', 'fp-foot');
  foot.append(verdictButtons(st));
  const i = f.steps.indexOf(st);
  const nx = f.steps[i + 1];
  const b = btn(nx ? `Next: ${nx.label} →` : 'Finish review', 'btn btn-primary');
  b.addEventListener('click', () => goStep(1, st.id));
  foot.append(b);
  host.append(foot);
}
const baseNameOf = (p) => p.slice(p.lastIndexOf('/') + 1);

function renderFlowBanner() {
  const b = $('#flow-banner');
  const info = state.flow?.banner;
  b.textContent = '';
  b.hidden = !info;
  if (!info) return;
  b.append(el('span', 'msg-text', info.text), ' ', el('span', 'fp-files', info.files.join(', ')));
}

// ids and open questions, drawn into the rendered text. They only wrap text nodes (the words stay the same), so selecting and
// commenting across them works as before.
const specSrc = () => `\\[NEEDS CLARIFICATION:\\s*[^\\]\\s][^\\]]*\\]|\\bTBD\\b|\\bTODO\\b|${idPattern(state.spec?.on ? [...state.spec.idsByUnit.values()].reduce((m, t) => new Map([...m, ...t]), new Map()) : null)}`;
function undecorateSpec(root) {
  for (const n of root.querySelectorAll('.spec-q, .spec-id')) n.replaceWith(document.createTextNode(n.textContent));
  root.normalize();
}
function decorateSpec(v) {
  const s = state.spec;
  if (!v?.doc || !v.loaded) return;
  undecorateSpec(v.doc);
  if (!flowOn()) return;
  v.markers = findMarkers(v.lines);
  const SRC = specSrc();
  const skip = 'pre, code, .away, .rm, .wdel, .sdel, figure.dia, .math, .load-more';
  const w = document.createTreeWalker(v.doc, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement && !n.parentElement.closest(skip) && new RegExp(SRC).test(n.data) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) });
  const nodes = [];
  for (let n = w.nextNode(); n; n = w.nextNode()) nodes.push(n);
  for (const n of nodes) {
    const frag = document.createDocumentFragment();
    let at = 0;
    let any = false;
    for (const m of n.data.matchAll(new RegExp(SRC, 'g'))) {
      const t = m[0];
      let node;
      if (/^(\[NEEDS|TBD$|TODO$)/.test(t)) {
        node = el('mark', 'spec-q' + (t.startsWith('[') ? '' : ' todo'), t);
        node.title = t.startsWith('[') ? 'An open question: someone has to settle this before the plan can go on' : 'Still to do';
      } else {
        if (!s?.on) continue;
        const id = t.replace(/\s+/g, ' ');
        const def = idsFor(v.file.filename)?.get(id);
        if (!def) continue;
        const blk = n.parentElement.closest('[data-l]');
        if (def.path === v.file.filename && blk && overlaps(blockLines(blk), def.line, def.line)) continue; // this is where it is defined
        node = el('span', 'spec-id', t);
        node.dataset.id = id;
        node.tabIndex = 0;
        node.setAttribute('role', 'link');
        node.title = `Go to where ${id} is defined (${def.path.split('/').pop()}, line ${def.line})`;
      }
      frag.append(n.data.slice(at, m.index), node);
      at = m.index + t.length;
      any = true;
    }
    if (any) { frag.append(n.data.slice(at)); n.replaceWith(frag); }
  }
}

/** The id table follows reading order and grows as files load; documents already drawn are decorated again when it does. */
function afterViewLoad(v) {
  if (leftOutOfBook(v)) return;
  if (state.linked?.path === v.file.filename) showLinked();
  const s = state.spec;
  if (s?.on) {
    const count = () => [...s.idsByUnit.values()].reduce((a, m) => a + m.size, 0);
    const before = count();
    s.idsByUnit = buildIdIndexByUnit(s.steps.filter((st) => st.path).map((st) => ({ path: st.path, unit: st.unit, lines: views.get(st.path)?.lines })).filter((e) => e.lines?.length), s.info.ids);
    for (const o of views.values()) if (o.loaded && (o === v || count() !== before) && o.mode !== 'source') decorateSpec(o);
    for (const r of referencesFromText(s.info, v.file.filename, v.text)) fileExists(r.path).then((ok) => { if (ok && state.spec === s) addRefs([r]); });
  } else if (flowOn() && v.mode !== 'source') decorateSpec(v);
  scheduleFlow();
  renderFiles();
  renderSpecBar();
  paintSince(v);
  reanchorThreads(v);
}

/** The ids defined in the same feature / change / plan as this file: a "Task 1" means the plan it is written in. */
const idsFor = (path) => state.spec?.idsByUnit.get(state.spec.steps.find((x) => x.path === path)?.unit || '');
async function gotoId(id, from) {
  const d = idsFor(from)?.get(id);
  if (!d) return status(`${id} is not defined in these files.`, true);
  await openFile(d.path);
  const v = views.get(d.path);
  const b = leafBlocks(v.doc).find((e) => !isRemoved(e) && overlaps(blockLines(e), d.line, d.line));
  if (b) { b.scrollIntoView({ block: 'center' }); flash(b); }
}
$('#cards').addEventListener('click', (e) => { const t = e.target.closest?.('.spec-id'); if (t) { e.preventDefault(); gotoId(t.dataset.id, t.closest('.file-card')?.dataset.path); } });
$('#cards').addEventListener('keydown', (e) => { const t = e.target.closest?.('.spec-id'); if (t && e.key === 'Enter') { e.preventDefault(); gotoId(t.dataset.id, t.closest('.file-card')?.dataset.path); } });
$('#tree-mode').addEventListener('click', (e) => { const b = e.target.closest('button[data-tree]'); if (b) { state.treeMode = b.dataset.tree; renderFiles(); } });

function reloadPr() {
  const p = state.pr;
  if (!p) return;
  loadPr(`${p.owner}/${p.repo}#${p.number}`, state.file?.filename || null, '', false);
}

// ---------- what changed since you last looked ----------
// The page shows the PR's whole diff (what GitHub lets you comment on). On top of that, "changes since" marks the words that
// changed after a baseline commit: your last review, your last visit, or any commit in the link. It is only drawn: commenting
// works exactly as before, against the PR's diff.
const sameSha = (a, b) => !!a && !!b && (a.startsWith(b) || b.startsWith(a));
function chooseBaselines(pr, wantSince) {
  state.since = null;
  state.baselines = [];
  if (pr.kind === 'commit' || !pr.headSha) return;
  const seenKey = `rico:seen:${pr.owner}/${pr.repo}#${pr.number}`;
  let seen = {};
  try { seen = JSON.parse(localStorage.getItem(seenKey) || '{}') || {}; } catch { /* ignore */ }
  let prev = seen.prev || '';
  if (seen.head && seen.head !== pr.headSha) prev = seen.head; // the head you saw last time, now behind
  try { localStorage.setItem(seenKey, JSON.stringify({ head: pr.headSha, prev })); } catch { /* ignore */ }
  const list = [];
  const b = pr.viewerBaseline;
  if (b && !sameSha(b.sha, pr.headSha)) list.push({ sha: b.sha, kind: 'review', label: `since your ${b.kind} (${b.sha.slice(0, 7)})` });
  if (prev && !sameSha(prev, pr.headSha) && !list.some((x) => sameSha(x.sha, prev))) list.push({ sha: prev, kind: 'visit', label: `since your last visit (${prev.slice(0, 7)})` });
  if (wantSince && !sameSha(wantSince, pr.headSha) && !list.some((x) => sameSha(x.sha, wantSince))) list.push({ sha: wantSince, kind: 'link', label: `since ${wantSince.slice(0, 7)}` });
  state.baselines = list;
  state.since = (wantSince ? list.find((x) => sameSha(x.sha, wantSince)) : list.find((x) => x.kind === 'review')) || null;
}

function renderSinceBar() {
  const bar = $('#since-bar');
  bar.textContent = '';
  document.body.classList.toggle('since-on', !!state.since && state.pr?.kind !== 'commit'); // the PR's own marks step back while this layer is on
  if (!state.pr || state.pr.kind === 'commit' || !state.baselines.length) { bar.hidden = true; return; }
  bar.hidden = false;
  const label = el('label', 'since-label', 'Changes ');
  const sel = el('select');
  sel.id = 'since-sel';
  sel.setAttribute('aria-label', 'Mark what changed since');
  sel.append(new Option('in the whole PR', ''), ...state.baselines.map((b) => new Option(b.label, b.sha)));
  sel.value = state.since ? state.since.sha : '';
  sel.addEventListener('change', () => setSince(sel.value));
  label.append(sel);
  bar.append(label);
  if (state.since) {
    const n = [...views.values()].reduce((a, v) => a + (v.sinceCount || 0), 0);
    const nf = [...views.values()].filter((v) => v.sinceNew).length;
    const c = el('span', 'since-count', `${n} block${n === 1 ? '' : 's'} changed${nf ? ` · ${nf} new file${nf === 1 ? '' : 's'}` : ''}`);
    c.id = 'since-count';
    bar.append(c);
  }
}

function setSince(sha) {
  state.since = sha ? state.baselines.find((b) => b.sha === sha) || null : null;
  syncUrl(state.file?.filename || '');
  for (const v of views.values()) {
    if (!v.loaded) continue;
    if (state.since) paintSince(v);
    else { clearSince(v); withView(v, renderMargin); }
  }
  renderSinceBar();
}

function sinceLines(v, sha) {
  v.sinceCache = v.sinceCache || new Map();
  if (!v.sinceCache.has(sha)) {
    v.sinceCache.set(sha, api('/api/file?' + new URLSearchParams({ owner: state.pr.owner, repo: state.pr.repo, path: v.file.filename, ref: sha }))
      .then((t) => t.split(/\r?\n/))
      .catch((e) => { if (e.status === 404 && !/no commit found/i.test(e.message)) return null; throw e; })); // null: the file did not exist then
  }
  return v.sinceCache.get(sha);
}

async function paintSince(v) {
  if (!v.loaded) return;
  const since = state.since;
  if (!since) { clearSince(v); return; }
  let old;
  try { old = await sinceLines(v, since.sha); } catch (e) {
    if (state.since !== since) return;
    state.baselines = state.baselines.filter((b) => b !== since);
    state.since = null;
    for (const o of views.values()) if (o.loaded) clearSince(o);
    renderSinceBar();
    status(/no commit found|not found/i.test(e.message) ? `The commit ${since.sha.slice(0, 7)} is no longer in the repository (a force-push?), so the changes since then cannot be shown.` : e.message, true);
    return;
  }
  if (state.since !== since) return;
  if (old) await prepareHtml(v, old.join('\n'), v.file.filename, since.sha);
  if (state.since !== since) return;
  v.sinceLines = { sha: since.sha, lines: old };
  paintSinceWith(v, old);
  scheduleFlow();
}
function repaintSince(v) { if (state.since && v.sinceLines?.sha === state.since.sha) paintSinceWith(v, v.sinceLines.lines); }

function clearSince(v) {
  v.card.classList.remove('since-new');
  v.sinceNew = false;
  for (const e of v.doc.querySelectorAll('.since')) e.classList.remove('since');
  for (const e of v.doc.querySelectorAll('.sdel, .since-gone')) e.remove();
  for (const e of v.doc.querySelectorAll('.sa')) e.replaceWith(...e.childNodes);
  for (const a of v.doc.querySelectorAll('a.lsince')) { a.classList.remove('lsince'); delete a.dataset.lsold; }
  if (linkPop && v.doc.contains(linkPop.a)) closeLinkPop();
  v.doc.normalize();
  v.sinceCount = 0;
}

function paintSinceWith(v, old) {
  clearSince(v);
  const leaves = leafBlocks(v.doc).filter((e) => !isRemoved(e)).map((e) => ({ e, b: blockLines(e) }));
  if (old === null) { // the file is new since then: said once on its header, not on every block
    v.sinceNew = true;
    v.card.classList.add('since-new');
  } else {
    const { added, runs } = sinceChanges(old, v.lines);
    for (const l of leaves) {
      let ch = false;
      for (let n = l.b.s; n <= l.b.e && !ch; n++) ch = added.has(n);
      if (ch) { l.e.classList.add('since'); v.sinceCount++; }
    }
    if (runs.length) {
      const oldRoot = el('div');
      oldRoot.innerHTML = docHtml(v, old.join('\n'));
      const oldLeaves = leafBlocks(oldRoot).map((e) => { const [a, z] = e.dataset.l.split('-').map(Number); return { e, b: trimBlock(old, a, z) }; });
      // every old block the diff touched, against every new block it touched: one paragraph can show up as a removal in one
      // stretch and an addition in another, so the pairing is by what the blocks say
      const olds = [];
      for (const run of runs) if (run.oldFrom) for (const l of oldLeaves) if (overlaps(l.b, run.oldFrom, run.oldTo) && !olds.some((x) => x.l === l)) olds.push({ l, afterNew: run.afterNew });
      const news = leaves.filter((l) => l.e.classList.contains('since'));
      const pairs = pairBlocks(olds.map((x) => x.l.e.textContent), news.map((l) => l.e.textContent));
      for (const [i, j] of pairs) {
        const o = olds[i].l.e;
        const w = news[j].e;
        const links = markLinks(o, w, 'lsold');
        if (!links && o.tagName === w.tagName && o.textContent.replace(/\s+/g, ' ').trim() === w.textContent.replace(/\s+/g, ' ').trim()) { // only re-wrapped: the words are the same, so nothing changed
          w.classList.remove('since');
          v.sinceCount--;
          continue;
        }
        mergeSince(o, w);
      }
      const paired = new Set(pairs.map(([i]) => i));
      olds.forEach((x, i) => { if (!paired.has(i)) ghostGone(v, x.l.e.textContent, leaves, x.afterNew); }); // removed, with nothing that replaced it
      // a reference definition that changed: the links that use it, in blocks that did not change themselves
      if ([...added].some((n) => REF_DEF.test(v.lines[n - 1] || '')) || runs.some((r) => r.oldLines.some((l) => REF_DEF.test(l)))) markRefLinks(oldLeaves.map((l) => l.e), leaves.map((l) => l.e), 'lsold', new Set(pairs.map(([, j]) => news[j].e)));
    }
  }
  withView(v, renderMargin); // the cards say "text changed" for the blocks that did
  renderSinceBar();
  scheduleTicks();
}

// Words that changed since the baseline: inserted words are underlined, removed words are drawn as ghost text from an
// attribute (so they are not in the document's text: selecting, copying and anchoring never see them).
function mergeSince(oldEl, newEl) {
  if (oldEl.tagName !== newEl.tagName || !(/^(P|H[1-6]|LI)$/.test(newEl.tagName) || htmlTextBlock(newEl)) || newEl.querySelector('ul,ol') || oldEl.querySelector('ul,ol') || newEl.classList.contains('wmerge') || newEl.querySelector('.wdel')) return;
  const oldText = oldEl.textContent;
  const { groups, same } = diffGroups(diffText(oldEl), diffText(newEl), 3); // (a formula is one word)
  if (!same || !groups.length) return; // rewritten: the whole block is marked, which says it
  wrapRanges(newEl, groups.filter((g) => g.ins).map((g) => g.ins), 'sa');
  for (const g of groups.filter((x) => x.del)) ghostWords(newEl, g.at, oldText.slice(g.del[0], g.del[1]).replace(/\s+/g, ' '));
}
function ghostWords(root, at, text) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let ref = null;
  for (let n = w.nextNode(), pos = 0; n; n = w.nextNode()) {
    const end = pos + n.data.length;
    const host = n.parentElement.closest('.math');
    if (at >= pos && at < end) { ref = host && root.contains(host) ? host : at > pos ? n.splitText(at - pos) : n; break; } // (before a formula, never inside its source)
    pos = end;
  }
  let anchor = ref;
  while (anchor && anchor.parentNode !== root && !anchor.previousSibling && anchor.parentNode.classList.contains('sa')) anchor = anchor.parentNode; // before the insertion, not inside it
  const d = el('del', 'sdel');
  d.dataset.t = text;
  d.setAttribute('aria-hidden', 'true');
  (anchor ? anchor.parentNode : root).insertBefore(d, anchor || null);
}
function ghostGone(v, text, leaves, afterNew) {
  const g = el('div', 'since-gone');
  g.dataset.t = `Removed since ${state.since?.kind === 'review' ? 'your review' : 'then'}: ${text.replace(/\s+/g, ' ').trim().slice(0, 160)}`;
  g.setAttribute('aria-hidden', 'true');
  const next = leaves.find((l) => l.b.s > afterNew);
  let top = next && next.e;
  while (top && top.parentNode !== v.doc) top = top.parentNode;
  v.doc.insertBefore(g, top || null);
}

// ---------- comments whose lines have moved on ----------
// GitHub files a comment as "outdated" when the lines it was on change, and shows it where those lines used to be. Here the
// text it was about is found again in the current file (see reanchor in anchor.js), so the thread sits beside it, and says
// what changed in that passage since.
const origCache = new Map();
function origLines(path, sha) {
  const k = `${state.pr.owner}/${state.pr.repo}:${sha}:${path}`;
  if (!origCache.has(k)) origCache.set(k, api('/api/file?' + new URLSearchParams({ owner: state.pr.owner, repo: state.pr.repo, path, ref: sha })).then((t) => t.split(/\r?\n/)));
  return origCache.get(k);
}
const rkey = (th) => `${th.id}@${state.pr.headSha}`;
function applyReanchor(th) {
  if (!state.pr || !th.outdated || th.kind !== 'review' || th.side !== 'RIGHT') return;
  const r = state.reanchored.get(rkey(th));
  if (!r) return;
  th.reanchor = r;
  th.origText = r.origText;
  th.start = r.start;
  th.end = r.end;
}
const movedOrChanged = (th) => !!th.reanchor && (th.reanchor.how !== 'exact' || th.reanchor.start !== th.reanchor.origStart);
async function reanchorThreads(v) {
  const p = state.pr;
  const path = v.file.filename;
  let did = false;
  for (const th of state.threads.filter((t) => t.path === path && t.outdated && !t.fileLevel && !t.local && t.side === 'RIGHT')) {
    const key = rkey(th);
    const root = th.msgs[0];
    if (!root.originalCommit) continue; // GitHub did not say which commit it was made on: nothing to look the text up in
    if (!state.reanchored.has(key)) {
      let res = null;
      try {
        const orig = await origLines(path, root.originalCommit);
        const slice = orig.slice(th.start - 1, th.end);
        const r = reanchor(slice, v.lines, { quote: parseQuote(root.body).quote, hint: th.start });
        if (r) res = { ...r, origStart: th.start, origEnd: th.end, origText: slice.join('\n') };
      } catch { /* the old commit is gone, or GitHub refused: the thread stays where GitHub put it */ }
      if (state.pr !== p) return;
      state.reanchored.set(key, res);
    }
    applyReanchor(th);
    did = true;
  }
  if (did && state.pr === p) withView(v, renderMargin);
}

/** "What changed here": the passage a comment was made on, then and now, for a reworded passage. */
function thenNowEl(th) {
  const r = th.reanchor;
  const v = views.get(th.path);
  if (!r || !v?.lines) return null;
  const norm = (t) => t.replace(/\s+/g, ' ').trim();
  const then = norm(r.origText);
  const now = norm(v.lines.slice(r.start - 1, r.end).join('\n'));
  if (!then || then === now) return null; // moved or re-wrapped, not changed
  const { parts, same } = inlineDiff(then, now);
  const d = el('details', 'thennow');
  d.append(el('summary', null, r.how === 'fuzzy' ? 'What changed here (best match)' : 'What changed here'));
  const body = el('div', 'tn');
  if (same) for (const p of parts) body.append(p.t === 'same' ? document.createTextNode(p.text) : el(p.t === 'del' ? 'del' : 'ins', null, p.text));
  else { body.append(el('div', 'tn-then', then), el('div', 'tn-now', now)); }
  d.append(body);
  return d;
}

// ---------- needs you ----------
// The threads that are waiting on you: someone answered (an agent, usually), or the text you commented on changed.
let queueTimer = 0;
const scheduleQueue = () => { if (!queueTimer) queueTimer = setTimeout(() => { queueTimer = 0; updateQueue(); }, 0); };
function queueItems() {
  const me = state.me;
  if (!me || !state.pr || state.pr.kind === 'commit') return [];
  const isAuthor = state.pr.author === me;
  const order = new Map([...views.keys()].map((k, i) => [k, i]));
  const items = [];
  for (const th of state.threads) {
    if (th.kind !== 'review' || th.local || th.pending || th.info?.resolved) continue;
    const last = th.msgs[th.msgs.length - 1];
    const mine = th.msgs.some((m) => m.user === me);
    if (!mine && !isAuthor) continue; // other people's threads on other people's PRs are not yours to answer
    const reply = last.user !== me;
    const changed = !!th.sinceChanged || (th.outdated && !th.reanchor) || (!!th.reanchor && th.reanchor.how !== 'exact' && th.reanchor.how !== 'rewrapped');
    if (!reply && !(mine && changed)) continue;
    items.push({ th, reply, changed, bot: reply && !!last.bot });
  }
  return items.sort((a, b) => (order.get(a.th.path) ?? 1e9) - (order.get(b.th.path) ?? 1e9) || a.th.start - b.th.start);
}
function updateQueue() {
  scheduleFlow(); // threads changed: the open questions and round two follow them
  const bar = $('#queue-bar');
  const items = queueItems();
  state.queue = items;
  inbox.refresh();
  const sig = items.map((it) => `${it.th.id}:${it.reply ? 'r' : ''}${it.changed ? 'c' : ''}:${it.th.msgs.length}`).join('|');
  if (bar.dataset.sig === sig && (items.length ? !bar.hidden : bar.hidden)) return; // nothing changed: leave the list alone (it may be open, or in the middle of a click)
  bar.dataset.sig = sig;
  const wasOpen = !!bar.querySelector('details[open]');
  bar.textContent = '';
  if (!items.length) { bar.hidden = true; return; }
  bar.hidden = false;
  const menu = el('details', 'menu');
  menu.id = 'queue-menu';
  menu.open = wasOpen;
  const sum = el('summary', 'btn');
  sum.innerHTML = `${icon('comment-discussion')} Needs you <span class="Counter">${items.length}</span>`;
  sum.title = 'Threads that need you. Press ] and [ to step through them.';
  const pop = el('div', 'menu-pop queue-pop');
  for (const it of items) {
    const last = it.th.msgs[it.th.msgs.length - 1];
    const b = el('button', 'menu-item queue-item');
    b.type = 'button';
    const why = [it.reply ? `${last.user}${it.bot ? ' (agent)' : ''} replied` : '', it.changed ? 'text changed' : ''].filter(Boolean).join(' · ');
    b.innerHTML = `<span class="qwhere">${esc(it.th.path.split('/').pop())} · line ${it.th.start}</span><span class="qwhy">${esc(why)}</span><span class="qtext">${esc((parseQuote(last.body).rest || last.body).replace(/\s+/g, ' ').slice(0, 100))}</span>`;
    b.addEventListener('click', () => { menu.open = false; state.qi = items.indexOf(it); focusThread(it.th); });
    pop.append(b);
  }
  menu.append(sum, pop);
  bar.append(menu);
}
async function focusThread(th) {
  await openFile(th.path);
  const v = views.get(th.path);
  const it = v?.marginItems?.find((m) => String(m.th.id) === String(th.id));
  if (it?.blocks?.[0]) it.blocks[0].scrollIntoView({ block: 'center' });
  const card = v?.margin.querySelector(`.thread[data-id="${CSS.escape(String(th.id))}"]`);
  if (card) { flash(card, 'flash'); (card.querySelector('.tacts button') || card).focus?.({ preventScroll: true }); }
}
document.addEventListener('keydown', (e) => {
  if ((e.key !== ']' && e.key !== '[') || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
  if (e.target.closest?.('input, textarea, select, summary, [contenteditable]')) return;
  const q = state.queue || [];
  if (!q.length) return;
  state.qi = ((state.qi ?? -1) + (e.key === ']' ? 1 : -1) + q.length) % q.length;
  e.preventDefault();
  focusThread(q[state.qi].th);
});

// ---------- review dialog, tree controls ----------
const pop = $('#review-pop');
// The dialog hangs off the toolbar, which only sticks once the page has scrolled: size it to the room that is
// actually left below it so Submit is always reachable.
const fitPop = () => { if (!pop.hidden) pop.style.maxHeight = Math.max(240, window.innerHeight - pop.getBoundingClientRect().top - 12) + 'px'; };
const setPop = (open) => {
  pop.hidden = !open;
  $('#review-btn').setAttribute('aria-expanded', String(open));
  if (open) { fillReceipt(); fitPop(); $('#summary').focus({ preventScroll: true }); }
};
window.addEventListener('resize', fitPop);
window.addEventListener('scroll', fitPop, { passive: true });
$('#review-btn').addEventListener('click', () => setPop(pop.hidden));
$('#review-close').addEventListener('click', () => setPop(false));
document.addEventListener('mousedown', (e) => { if (!pop.hidden && !e.target.closest('.review-wrap')) setPop(false); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !pop.hidden && !composer.contains(e.target)) setPop(false); });
$('#tree-filter').addEventListener('input', () => renderFiles());
$('#tree-toggle').innerHTML = icon('sidebar-collapse');
$('#tree-toggle').addEventListener('click', () => {
  const hidden = $('#layout').classList.toggle('tree-hidden');
  $('#tree-toggle').innerHTML = icon(hidden ? 'sidebar-expand' : 'sidebar-collapse');
  $('#tree-toggle').setAttribute('aria-expanded', String(!hidden));
  layoutAll();
});
$('#rc-caret').innerHTML = icon('triangle-down');

// ---------- theme: follow the system, or force light / dark ----------
const THEMES = ['auto', 'light', 'dark'];
const themeNow = () => { try { const t = localStorage.getItem('rico:theme'); return THEMES.includes(t) ? t : 'auto'; } catch { return 'auto'; } };
async function applyThemeSheets() {
  const t = themeNow();
  const media = (name, on) => { const l = document.querySelector(`link[href="/vendor/hljs-${name}.css"]`); if (l) l.media = t === 'auto' ? `(prefers-color-scheme: ${name})` : (t === name ? 'all' : 'not all'); };
  media('light'); media('dark');
  if (t === 'auto') return;
  try { // github-markdown-css switches on prefers-color-scheme inside one file; pin the branch we want
    const css = await (await fetch('/vendor/github-markdown.css')).text();
    const st = document.createElement('style');
    st.id = 'gmd-forced';
    st.textContent = css.replace(/@media \(prefers-color-scheme: (dark|light)\)/g, (_, k) => (k === t ? '@media all' : '@media not all'));
    document.head.append(st);
    document.getElementById('gmd')?.remove();
  } catch { /* keep the system-following sheet */ }
}
function setupTheme() {
  const b = $('#theme');
  const label = () => { b.textContent = { auto: 'Theme: auto', light: 'Theme: light', dark: 'Theme: dark' }[themeNow()]; };
  label();
  b.addEventListener('click', () => {
    const next = THEMES[(THEMES.indexOf(themeNow()) + 1) % THEMES.length];
    try { localStorage.setItem('rico:theme', next); } catch { /* private mode */ }
    location.reload(); // diagrams are rendered in the theme's colours, so start clean
  });
  applyThemeSheets();
}
setupTheme();
// the header's icon buttons, and its menus: one open at a time, closed by a click elsewhere or Escape
$('#load button').innerHTML = icon('arrow-right');
$('#settings > summary').innerHTML = icon('gear');
document.addEventListener('click', (e) => { for (const m of document.querySelectorAll('details.menu[open]')) if (!m.contains(e.target)) m.open = false; });
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  for (const m of document.querySelectorAll('details.menu[open]')) { m.open = false; m.querySelector('summary').focus(); }
});
document.addEventListener('toggle', (e) => {
  if (e.target.matches?.('details.menu') && e.target.open) for (const m of document.querySelectorAll('details.menu[open]')) if (m !== e.target) m.open = false;
}, true);
const MM = { auto: 'Comments: auto', aligned: 'Comments: aligned', sync: 'Comments: synced' };
const labelMargin = () => { $('#mmode').textContent = MM[marginMode]; };
$('#mmode').title = 'Comments column: auto switches to a synced, sticky column when the comments outgrow the document; aligned keeps each next to its text';
$('#mmode').addEventListener('click', () => { const order = ['auto', 'aligned', 'sync']; window.__rico.setMarginMode(order[(order.indexOf(marginMode) + 1) % 3]); });
labelMargin();

// ---------- boot ----------
$('#load').addEventListener('submit', (e) => { e.preventDefault(); $('#pr').blur(); openInput($('#pr').value); });
watchMath(document.body); // formulas are drawn wherever they appear: the file, removed blocks, threads, the phone's screens
initSuggest({ input: $('#pr'), list: $('#pr-list'), onPick: (ref) => { $('#pr').blur(); loadPr(ref, null, '', true); } });
// Back / Forward to another PR (or to the start page): load what the address bar now names. A fragment change within
// the same PR is not a new page.
window.addEventListener('popstate', () => {
  const bk = state.pr?.book && bookAt(location.pathname);
  if (bk) { // Back or Forward in a book: another page of it, or another place in this one
    const q = new URLSearchParams(location.search);
    const pg = { ...bk, all: !bk.file && q.get('read') === 'all' };
    const now = state.book;
    if (!now || now.dir !== pg.dir || now.file !== pg.file || now.all !== pg.all) return showBook({ ...pg, at: q.get('file') || '', lines: parseLinesParam(q.get('lines')), slug: slugInHash() }, false);
    const file = pg.file || q.get('file');
    state.slug = slugInHash().includes('=') ? '' : slugInHash();
    state.slugFile = state.slug ? file : null;
    const v = file && views.get(file);
    if (v?.loaded && v !== cur) { use(v); renderOthers(); }
    return;
  }
  if (state.pr && samePr(hereAt(), state.pr)) { // Back or Forward in this PR: the file and the place the address bar now points at
    const file = new URLSearchParams(location.search).get('file');
    state.slug = slugInHash().includes('=') ? '' : slugInHash();
    state.slugFile = state.slug ? file : null;
    const v = file && views.get(file);
    if (v?.loaded && v !== cur) { stepToFile(file); use(v); renderFiles(); renderSpecBar(); renderFlowPanel(); } // (the browser puts the scroll back)
    return;
  }
  location.reload();
});
// ----- links to a repository, a folder or a file, as github.com writes them -----
/** Read a branch as a book (showBook), at page `pg` ({dir, file, …}; the root by default). */
function openBook(owner, repo, branch, pg = {}, push = true) {
  $('#pr').value = `${owner}/${repo}@${branch}`;
  return loadPr(`https://github.com/${owner}/${repo}/tree/${branch}`, null, '', push, '', pg);
}
/**
 * Open a repository, folder or file link (parseRepoPath), as GitHub would: a repository, folder or file as a page of the branch's
 * book; a branch's history (/commits/) as its latest commit, the diff. The server says which part of the path is the branch
 * (/api/ref).
 */
async function openRepoLink(link) {
  const { owner, repo } = link;
  $('#pr').value = `${owner}/${repo}`;
  if (link.instance !== 'github.com') return status(`Only github.com is supported (this link is for ${link.instance}).`, true);
  const q = new URLSearchParams(location.search);
  const L = /^#L(\d+)(?:-L(\d+))?$/i.exec(location.hash); // GitHub marks lines so; Rico's ?lines= too
  const lines = L ? parseLinesParam(L[2] && L[2] !== L[1] ? `${L[1]}-${L[2]}` : L[1]) : parseLinesParam(q.get('lines'));
  const page = (path) => ({ dir: link.kind === 'tree' ? path : '', file: link.kind === 'blob' ? path : '', all: link.kind === 'tree' && q.get('read') === 'all', at: q.get('file') || '', lines, slug: L ? '' : slugInHash() });
  // a plain branch link: what early.js already asked for while the page loaded
  const early = window.__ricoEarly;
  if (link.kind === 'tree' && early && (await early.res.catch(() => null))?.ok) return openBook(owner, repo, link.rest, page(''), false);
  window.__ricoEarly = null;
  status('Finding the branch…');
  let r;
  try { r = JSON.parse(await api('/api/ref?' + new URLSearchParams({ owner, repo, path: link.rest }))); } catch (e) { return status(e.message, true); }
  if (link.kind === 'commits' || r.sha) { // the history, or a commit named in the link: its diff
    $('#pr').value = r.sha ? `${owner}/${repo}@${r.sha}` : `${owner}/${repo}@${r.branch}`;
    bootSlug = L ? '' : slugInHash();
    return loadPr(r.sha ? `${owner}/${repo}@${r.sha}` : `https://github.com/${owner}/${repo}/tree/${r.branch}`, q.get('file'), '', false, '');
  }
  return openBook(owner, repo, r.branch, page(r.path), false);
}
/**
 * What was typed or pasted into the box at the top. A pull request, a commit, or a branch (o/r@branch, o/r/tree/branch, the
 * GitHub link) as before; a link to a repository, folder or file goes to Rico's address for it (openRepoLink). With a repository
 * open, also a branch of it by name ("stage", "feature/x"), GitHub's "owner:branch" label for a pull request's branch, or
 * o/r:branch.
 */
async function openInput(text) {
  const s = String(text || '').trim();
  const p = state.pr;
  if (parsePrRef(s) || parseCommitRef(s)) return loadPr(s, null, '', true);
  const br = parseBranchRef(s); // o/r@branch, o/r/tree/branch: the branch, read as a book (a link with a folder: openRepoLink)
  if (br && s.includes('@')) return openBook(br.owner, br.repo, br.branch);
  const lab = /^([\w.-]+)(?:\/([\w.-]+))?:(\S+)$/.exec(s);
  if (lab && !/^https?$/i.test(lab[1]) && isBranchName(lab[3]) && (lab[2] || p)) return openBook(lab[1], lab[2] || p.repo, lab[3]);
  const link = parseRepoLink(s);
  // "feature/x" with a repository open: a branch of it, if it has one by that name (else o/r, a repository)
  if (link?.kind === 'repo' && p && !/github\.com/i.test(s) && isBranchName(s)) {
    const r = await api('/api/ref?' + new URLSearchParams({ owner: p.owner, repo: p.repo, path: s })).then(JSON.parse).catch(() => null);
    if (r?.branch && !r.path) return openBook(p.owner, p.repo, r.branch);
  }
  if (link) return location.assign(repoLinkPath(link)); // (a tree link may be a folder: the page finds out, see openRepoLink)
  if (p && !parseBranchRef(s)) { // more of the repository open now: #12, a commit, a branch by name
    if (/^#?\d+$/.test(s)) return loadPr(`${p.owner}/${p.repo}#${s.replace('#', '')}`, null, '', true);
    if (/^[0-9a-f]{7,40}$/i.test(s)) return loadPr(`${p.owner}/${p.repo}@${s}`, null, '', true);
    if (isBranchName(s)) return openBook(p.owner, p.repo, s);
  }
  return loadPr(s, null, '', true);
}

const h = new URLSearchParams(location.hash.slice(1));
const repoLink = parseRepoPath(location.pathname, true); // a repository, folder or file (a branch link too: it may be a folder)
const here = repoLink ? null : hereAt();
if (here && !h.has('pr') && !h.has('f')) bootSlug = slugInHash(); // /…/6/abc1234?file=docs/plan.md#out-of-scope
if (here) {
  const ref = here.number ? `${here.owner}/${here.repo}#${here.number}` : here.branch ? `https://github.com/${here.owner}/${here.repo}/tree/${here.branch}` : `${here.owner}/${here.repo}@${here.sha}`;
  $('#pr').value = here.instance === 'github.com' ? ref : '';
  if (here.instance !== 'github.com') status(`Only github.com is supported (this link is for ${here.instance}).`, true);
  else loadPr(ref, new URLSearchParams(location.search).get('file'), here.number ? pinnedSha(location.pathname) : '', false, here.number ? '' : new URLSearchParams(location.search).get('branch') || '');
} else if (repoLink) openRepoLink(repoLink);
else if (h.get('pr')) { $('#pr').value = h.get('pr'); loadPr(h.get('pr'), h.get('f')); } // older #pr=… links
renderPanel();
const onExplore = location.pathname === '/explore';
if (onExplore) $('#cards .landing:not(#explore-page)').hidden = true; // no flash of the start page while we find out who is looking
showWho().then(() => {
  if (onExplore) { // Explore is for signed-out visitors: the signed-in start page has their own PRs
    if (!state.preview) return location.replace('/');
    document.title = 'Explore · Rico';
    $('#explore-page').hidden = false;
    showExplore($('#explore-list'));
  } else {
    const nr = document.getElementById('needs-review');
    const early = window.__ricoEarlyNeeds; // asked for by early.js, before this script had loaded
    window.__ricoEarlyNeeds = null;
    if (nr && !state.preview) showNeedsReview(nr, early ? () => early.then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))) : undefined);
  }
});

// test hook
const setMergeWords = (on) => {
  mergeWordsOn = on;
  try { localStorage.setItem('rico:merge', on ? 'on' : 'off'); } catch { /* ignore */ }
  labelMerge();
  hideComposer();
  const here = topCardView(); // every rendered card is redrawn, and all of them change height: keep the line being read where it is
  const at = here && readingAnchor(here);
  for (const v of views.values()) if (v.loaded && v.mode !== 'source') { v.doc.textContent = ''; withView(v, () => renderDoc(v.text)); }
  afterChange();
  if (here) restoreAnchor(here, at);
};
$('#merge-toggle')?.addEventListener('click', () => setMergeWords(!mergeWordsOn));
// Edited code blocks: a line diff, or only the changed words. Every block follows the setting again, whatever its own button said.
const setCodeWords = (on) => {
  codeWordsOn = on;
  try { localStorage.setItem('rico:code', on ? 'words' : 'lines'); } catch { /* ignore */ }
  labelCode();
  hideComposer();
  const here = topCardView(); // the blocks change height: keep the line being read where it is
  const at = here && readingAnchor(here);
  for (const v of views.values()) {
    v.codeFlip?.clear();
    if (!v.loaded || v.mode === 'source') continue;
    for (const e of v.doc.querySelectorAll('.cmerge')) if (codeDiffs.has(e)) drawCodeDiff(e);
    withView(v, renderMargin);
  }
  if (here) restoreAnchor(here, at);
};
$('#code-toggle')?.addEventListener('click', () => setCodeWords(!codeWordsOn));
const labelCode = () => { const b = $('#code-toggle'); if (b) { b.setAttribute('aria-pressed', String(codeWordsOn)); b.textContent = `Code diff: ${codeWordsOn ? 'changed words' : 'lines'}`; } };
labelCode();
const labelMerge = () => { const b = $('#merge-toggle'); if (b) { b.setAttribute('aria-pressed', String(mergeWordsOn)); b.textContent = `Word diff: ${mergeWordsOn ? 'inline' : 'separate blocks'}`; } };
labelMerge();

// One tooltip for everything that carries data-tip: it appears at once on hover or keyboard focus, and on a tap where there is no hover
// (unless it also carries data-tip-hover). It sits above its target where there is room, or below with data-tip-at="below".
{
  const tip = el('div'); tip.id = 'tip'; tip.setAttribute('role', 'tooltip'); tip.hidden = true; document.body.append(tip);
  let on = null;
  let watch = 0;
  const hide = () => { on = null; tip.hidden = true; cancelAnimationFrame(watch); };
  const show = (t) => {
    if (on === t) return;
    on = t; tip.textContent = t.dataset.tip; tip.hidden = false;
    tip.style.left = tip.style.top = '0px'; // measured with the whole window to lay out in: where the last one was, near the right edge, it would be narrower
    const r = t.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    const above = Math.min(r.top, innerHeight - 4) - h - 6;
    const below = Math.max(r.top, 0) + Math.min(r.height, 24) + 6; // (of a tall thing, a change bar: by its top, not under all of it)
    const top = t.dataset.tipAt === 'below' ? (r.bottom + 6 + h <= innerHeight - 4 ? r.bottom + 6 : above) : r.top - h - 6 >= 4 ? above : below;
    tip.style.left = Math.max(4, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 4)) + 'px';
    tip.style.top = Math.max(4, top) + 'px';
    // While it is up: gone with its target (redrawn, removed, folded away) and when its target moves from under it. A pointer
    // would find out at its next move; a tip opened by keyboard or by a tap would stay.
    cancelAnimationFrame(watch);
    const tick = () => {
      if (on !== t) return;
      const n = t.getBoundingClientRect();
      if (!t.isConnected || Math.abs(n.left - r.left) > 1 || Math.abs(n.top - r.top) > 1) return hide();
      watch = requestAnimationFrame(tick);
    };
    watch = requestAnimationFrame(tick);
  };
  const find = (e) => e.target.closest?.('[data-tip]');
  let touched = 0; // a tap also sends mouse events, some of them on whatever is under the finger afterwards: taps go through click alone
  document.addEventListener('touchstart', () => { touched = Date.now(); }, { passive: true, capture: true });
  document.addEventListener('mouseover', (e) => { if (Date.now() - touched < 1000) return; const t = find(e); if (t) show(t); else hide(); });
  const quiet = (t) => !!t && 'tipHover' in t.dataset && Date.now() - touched < 1000; // a control whose tap is its action: no tip by touch
  document.addEventListener('focusin', (e) => { const t = find(e); if (t && !quiet(t)) show(t); else hide(); });
  document.addEventListener('click', (e) => { const t = find(e); if (quiet(t)) hide(); else if (t && on !== t) show(t); else if (!t) hide(); });
  document.addEventListener('scroll', hide, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
}
window.__rico = { setSince, goStep, gotoId, focusThread, updateQueue, queueItems, setViewed, nextQuestion, setMergeWords, setCodeWords, setMarginMode: (m) => { marginMode = m; try { localStorage.setItem('rico:margin', m); } catch { /* ignore */ } layoutAll(); labelMargin(); }, setPollMs: (n) => { pollMs = n; schedulePoll(); }, chapter: CHAPTER, state, views, use, openFile, describeSelection, groupThreads, applyComments, refreshComments, postThread };
