// Pure logic shared by the browser UI, the server, and the tests. No DOM, no Node APIs.

/** Parse "https://github.com/o/r/pull/12/files", "o/r#12", "o/r/pull/12" -> {owner, repo, number} | null */
export function parsePrRef(input) {
  const s = String(input || '').trim();
  let m = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+)\/pull\/(\d+)(?:[/?#].*)?$/i.exec(s);
  if (!m) m = /^([\w.-]+)\/([\w.-]+)(?:#|\/pull\/)(\d+)$/.exec(s);
  // '.' or '..' would normalise away in the API path (/repos/../x -> /x): never accept them as owner/repo
  if (!m || /^\.+$/.test(m[1]) || /^\.+$/.test(m[2])) return null;
  return { owner: m[1], repo: m[2], number: Number(m[3]) };
}

/**
 * A single commit: https://github.com/o/r/commit/<sha>, o/r/commit/<sha> or o/r@<sha> -> {owner, repo, sha} | null.
 * (A commit inside a pull request, …/pull/7/commits/<sha>, is the PR: parsePrRef takes it.)
 */
export function parseCommitRef(input) {
  const s = String(input || '').trim();
  let m = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+)\/commits?\/([0-9a-f]{7,40})(?:[/?#].*)?$/i.exec(s);
  if (!m) m = /^([\w.-]+)\/([\w.-]+)(?:@|\/commits?\/)([0-9a-f]{7,40})$/i.exec(s);
  if (!m || /^\.+$/.test(m[1]) || /^\.+$/.test(m[2])) return null;
  return { owner: m[1], repo: m[2], sha: m[3].toLowerCase() };
}

// Branch names: what git allows that is safe in a URL path segment-by-segment, and never a dot segment or ".." anywhere.
const BRANCH_RE = /^(?!-)(?!.*\.\.)(?!.*\/\/)(?!.*\/$)(?!\/)(?!.*(?:^|\/)\.)[\w./+-]{1,200}$/;
const isBranch = (b) => BRANCH_RE.test(b) && !/\.lock$/.test(b);
export const isBranchName = (b) => typeof b === 'string' && isBranch(b);

/**
 * A branch: https://github.com/o/r/tree/<branch>, o/r/tree/<branch> or o/r@<branch> -> {owner, repo, branch} | null.
 * Rico opens its tip commit. Try parseCommitRef first: a hex name like "abc1234" reads as a commit.
 */
export function parseBranchRef(input) {
  const s = String(input || '').trim();
  let m = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+)\/tree\/([^?#]+?)\/?(?:[?#].*)?$/i.exec(s);
  if (!m) m = /^([\w.-]+)\/([\w.-]+)(?:@|\/tree\/)([^\s?#]+)$/.exec(s);
  if (!m || /^\.+$/.test(m[1]) || /^\.+$/.test(m[2])) return null;
  let branch;
  try { branch = decodeURIComponent(m[3]); } catch { return null; }
  return isBranch(branch) ? { owner: m[1], repo: m[2], branch } : null;
}

// A link to a repository, or to a folder or file in it, as github.com writes them: github.com/o/r, …/tree/<ref>[/<folder>],
// …/blob/<ref>/<file>, …/commits/<ref>[/<path>]. Where the ref ends and the path begins cannot be told by looking (a branch can
// hold slashes: main/docs is a branch, or the docs folder of main), so `rest` is both, and the server splits it (/api/ref).
const LINK_KIND = '(tree|blob|commits)';
const linkOf = (m, extra = {}) => {
  if (!m || /^\.+$/.test(m[1]) || /^\.+$/.test(m[2])) return null;
  let rest = '';
  try { rest = (m[4] || '').split('/').filter(Boolean).map(decodeURIComponent).join('/'); } catch { return null; }
  if (m[3] && !rest) return null;
  if (rest.split('/').some((x) => x === '.' || x === '..')) return null;
  return { owner: m[1], repo: m[2].replace(/\.git$/i, ''), kind: m[3] || 'repo', rest, ...extra };
};
/**
 * A link to a repository, folder or file (above), pasted: a github.com URL, or o/r, o/r/tree/…, o/r/blob/…
 * -> {owner, repo, kind: 'repo' | 'tree' | 'blob' | 'commits', rest, hash} | null. Try parsePrRef and parseCommitRef first.
 */
export function parseRepoLink(input) {
  const s = String(input || '').trim();
  let m = new RegExp(`^(?:https?://)?(?:www\\.)?github\\.com/([\\w.-]+)/([\\w.-]+)(?:/${LINK_KIND}/([^?#]*))?/?(?:\\?[^#]*)?(#.*)?$`, 'i').exec(s);
  if (m) return linkOf(m, { hash: m[5] || '' });
  m = new RegExp(`^([\\w.-]+)/([\\w.-]+)(?:/${LINK_KIND}/([^\\s?#]+))?$`).exec(s);
  return linkOf(m, { hash: '' });
}
/**
 * The same, as Rico's own address for it (/github.com/o/r/blob/…): GitHub's path with Rico's host in front, or in place of GitHub's
 * (/o/r/blob/…, see pagePath). Without the host it must go into the repository: /o/r alone could be any file of the app's.
 */
export function parseRepoPath(pathname) {
  const at = pagePath(pathname);
  const m = at && new RegExp(`^(?:/${LINK_KIND}/(.*))?/?$`, 'i').exec(at[3]);
  if (!m || (at[4] && !m[1])) return null;
  const l = linkOf([m[0], at[1], at[2], m[1], m[2]]);
  return l && { instance: at[0], ...l };
}
/** Rico's address for a link: GitHub's path, with each part of the path encoded. `instance` '': without the host (see pagePath). */
export function repoLinkPath(l, instance = 'github.com') {
  return `${instance ? '/' + instance : ''}/${l.owner}/${l.repo}` + (l.kind === 'repo' ? '' : `/${l.kind}/${l.rest.split('/').map(encodeURIComponent).join('/')}`) + (l.hash || '');
}


/**
 * A page path starts with the GitHub it is about, /github.com/owner/repo/…, or leaves github.com out: /owner/repo/… is a GitHub
 * link with Rico's host put in place of GitHub's. The first segment is a host when it has a dot (an account name on GitHub
 * cannot), so /ghe.corp.com/owner/repo/… is a GitHub Enterprise Server and /owner/repo/… an account on github.com.
 *   -> [instance (lower case), owner, repo, rest of the path (from its '/', or ''), bare (no host in the path)] | null
 */
function pagePath(pathname) {
  const m = /^\/(?:([\w-]+(?:\.[\w-]+)+(?::\d+)?)\/)?([\w.-]+)\/([\w.-]+)(\/.*)?$/i.exec(String(pathname || ''));
  if (!m || /^\.+$/.test(m[2]) || /^\.+$/.test(m[3])) return null; // dot segments, as in parsePrRef
  if (!m[1] && m[2].includes('.')) return null; // a host with something missing after it, not an account
  return [(m[1] || 'github.com').toLowerCase(), m[2], m[3], m[4] || '', !m[1]];
}

/** A branch page path, /github.com/owner/repo/tree/<branch> (or /owner/repo/tree/<branch>): it opens the branch's tip commit. -> {instance, owner, repo, branch} | null */
export function parseBranchPath(pathname) {
  const at = pagePath(pathname);
  const m = at && /^\/tree\/(.+?)\/?$/i.exec(at[3]);
  if (!m) return null;
  let branch;
  try { branch = decodeURIComponent(m[1]); } catch { return null; }
  return isBranch(branch) ? { instance: at[0], owner: at[1], repo: at[2], branch } : null;
}

/** The shareable page path for a commit: /github.com/owner/repo/commit/<sha>. `instance` '': without the host (see pagePath). */
export function commitPath({ owner, repo, sha }, instance = 'github.com') {
  return `${instance ? '/' + instance : ''}/${owner}/${repo}/commit/${sha}`;
}

/** Inverse of commitPath; github.com may be left out, as in parseBranchPath. -> {instance, owner, repo, sha} | null */
export function parseCommitPath(pathname) {
  const at = pagePath(pathname);
  const m = at && /^\/commit\/([0-9a-f]{7,40})\/?$/i.exec(at[3]);
  return m ? { instance: at[0], owner: at[1], repo: at[2], sha: m[1].toLowerCase() } : null;
}

/**
 * A commit message's body, split from its trailers ("Co-authored-by: Name <email>", "Signed-off-by: …"), as GitHub shows them.
 *   -> {body, coAuthors: [{name, email}], trailers: [{key, value}]}
 */
export function commitMessageParts(message) {
  const lines = String(message || '').replace(/\r/g, '').replace(/\s+$/, '').split('\n');
  let i = lines.length;
  while (i > 0 && /^[A-Za-z][\w-]*: \S/.test(lines[i - 1])) i--; // the trailing block of "Key: value" lines
  const trailerLines = i > 0 && i < lines.length && !lines[i - 1].trim() ? lines.slice(i) : [];
  const body = (trailerLines.length ? lines.slice(0, i) : lines).join('\n').trim();
  const trailers = trailerLines.map((l) => { const k = l.indexOf(': '); return { key: l.slice(0, k), value: l.slice(k + 2).trim() }; });
  const coAuthors = trailers.filter((t) => /^co-authored-by$/i.test(t.key)).map((t) => {
    const m = /^(.*?)\s*<([^>]*)>$/.exec(t.value);
    return m ? { name: m[1], email: m[2] } : { name: t.value, email: '' };
  });
  return { body, coAuthors, trailers };
}

const TRAILER_KEYS = { 'co-authored-by': 'Co-Authored-By', 'assisted-by': 'Assisted-by', 'generated-by': 'Generated-by', 'signed-off-by': 'Signed-off-by' };
/**
 * The trailers in a commit message that say who or what helped: Co-Authored-By, Assisted-by, Generated-by, Signed-off-by and any
 * `*-Session` (a link to the agent session). A trailer block is a paragraph made only of "Key: value" lines, so a squash-merge body
 * that holds several commits' blocks yields all of them. Keys are matched case-insensitively and returned in a canonical case.
 *   -> [{key, value}]
 */
export function parseTrailers(message) {
  const out = [];
  const paras = String(message || '').replace(/\r/g, '').split(/\n[ \t]*\n/);
  paras.forEach((para, i) => {
    if (i === 0) return; // the subject line (and anything glued to it) is not a trailer block
    const lines = para.split('\n').map((l) => l.trim()).filter(Boolean);
    if (!lines.length || !lines.every((l) => /^[A-Za-z][\w-]*:\s*\S/.test(l))) return;
    for (const l of lines) {
      const k = l.indexOf(':');
      const key = l.slice(0, k);
      const canon = TRAILER_KEYS[key.toLowerCase()] || (/-session$/i.test(key) ? key : null);
      if (canon) out.push({ key: canon, value: l.slice(k + 1).trim() });
    }
  });
  return out;
}

/** Shorten a long multi-line quote for display: the first `head` lines, a gap marker, the last `tail` lines. */
export function previewLines(text, head = 5, tail = 5) {
  const lines = String(text).split('\n');
  if (lines.length <= head + tail + 1) return { head: lines, omitted: 0, tail: [] };
  return { head: lines.slice(0, head), omitted: lines.length - head - tail, tail: lines.slice(-tail) };
}

/**
 * The shareable page path for a PR: GitHub's own path for the pull request's changes behind the host
 * (/github.com/owner/repo/pull/7/changes), so a link turns into the other by adding or removing Rico's host. What is Rico's
 * own (the open file, lines) goes in the query string. `instance` '': without the host (see pagePath).
 */
export function prPath({ owner, repo, number }, instance = 'github.com') {
  return `${instance ? '/' + instance : ''}/${owner}/${repo}/pull/${number}/changes`;
}

/** Is this a page's path with github.com left out (/owner/repo/pull/7, see pagePath)? Rico then writes its addresses that way too. */
export function barePath(pathname) {
  const at = pagePath(pathname);
  return !!(at && at[4] && (parsePrPath(pathname) || parseCommitPath(pathname) || parseRepoPath(pathname)));
}

/** A link to lines of a file: ?lines=83 or ?lines=83-85 (beside ?file=). -> {from, to} | null */
export function parseLinesParam(value) {
  const m = /^(\d{1,7})(?:-(\d{1,7}))?$/.exec(String(value || ''));
  if (!m) return null;
  const from = Number(m[1]);
  const to = Number(m[2] || m[1]);
  return from >= 1 && to >= from ? { from, to } : null;
}

/** The commit a PR link names in its path (GitHub's /files/abc1234, "up to this commit", or an older link of Rico's). -> short sha | '' */
export function pinnedSha(pathname) {
  return parsePrPath(pathname)?.sha || '';
}

/**
 * Inverse of prPath. -> {instance, owner, repo, number, sha} | null
 * Also read: GitHub's other tabs on a pull request (/pull/7, /files, /commits, /checks: all the same page here), GitHub's paths
 * with github.com left out (/owner/repo/pull/7/files, see pagePath), and Rico's older paths, with the commit in the path
 * (/pull/7/files/abc1234, which is also GitHub's "up to this commit") or without "pull" (/…/7, /…/7/abc1234, /…/7@abc1234 and
 * the '%40' some static hosts redirect that to), so shared links keep working. Those older ones always had the host.
 */
export function parsePrPath(pathname) {
  const at = pagePath(String(pathname || '').replace(/%40/gi, '@'));
  const m = at && /^\/(pull\/)?(\d+)(?:\/(files|changes|commits|checks))?(?:([@/])([0-9a-f]{4,40}))?\/?$/i.exec(at[3]);
  if (!m) return null;
  if (m[3] && !m[1]) return null; // the tab names belong to GitHub's form
  if (at[4] && (!m[1] || (m[5] && (!m[3] || m[4] !== '/')))) return null; // without the host, only GitHub's own paths
  const tab = (m[3] || '').toLowerCase();
  if (m[5] && tab === 'checks') return null;
  // /changes/<sha> and /commits/<sha> are GitHub's page for one commit of the pull request: there is no such view here, so the
  // whole pull request opens, and the commit is not read as the one the link was made at (/files/<sha> does mean "up to here")
  const one = tab === 'changes' || tab === 'commits';
  return { instance: at[0], owner: at[1], repo: at[2], number: Number(m[2]), sha: one ? '' : m[5] || '' };
}

/**
 * Parse a unified-diff patch (as returned by GET /pulls/:n/files) into the RIGHT-side
 * line numbers GitHub will accept review comments on.
 *   hunks: [{start, end}]  contiguous RIGHT-side ranges (context + added lines)
 *   added: Set of added RIGHT-side line numbers
 */
export function parsePatch(patch) {
  const hunks = [];
  const added = new Set();
  if (!patch) return { hunks, added };
  let ln = 0;
  let remaining = 0;
  let cur = null;
  for (const raw of String(patch).split('\n')) {
    const m = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/.exec(raw);
    if (m) {
      ln = Number(m[1]);
      remaining = m[2] === undefined ? 1 : Number(m[2]);
      cur = { start: ln, end: ln - 1 };
      hunks.push(cur);
      continue;
    }
    if (!cur) continue;
    const c = raw[0];
    if (c === '-' || c === '\\') continue; // removed line / "no newline" marker: not on the RIGHT side
    if (remaining <= 0) continue;
    if (c === '+') added.add(ln);
    else if (c !== ' ' && raw !== '') continue;
    cur.end = ln;
    ln++;
    remaining--;
  }
  return { hunks: hunks.filter((h) => h.end >= h.start), added };
}

/**
 * Clamp a wanted source-line range to what GitHub can anchor a comment to: both ends must be lines of the diff. They need not
 * be in the same hunk (GitHub takes a range that runs from one hunk into a later one), so each end only moves inwards to the
 * nearest line that is in the diff.
 * Returns {start, end, exact, hunks (how many the range touches)} or null when the range touches no hunk.
 */
export function clampRange(start, end, hunks) {
  const hit = hunks.filter((h) => h.start <= end && h.end >= start);
  if (!hit.length) return null;
  const s = Math.max(start, Math.min(...hit.map((h) => h.start)));
  const e = Math.min(end, Math.max(...hit.map((h) => h.end)));
  return { start: s, end: e, exact: s === start && e === end, hunks: hit.length };
}

/** Number of "words" (whitespace-separated tokens containing a letter or digit). */
export function wordCount(text) {
  let n = 0;
  for (const t of String(text).split(/\s+/)) if (/[\p{L}\p{N}]/u.test(t)) n++;
  return n;
}

/** Words in one markdown source line, ignoring list/quote/heading markers that never render. */
export function srcWords(line) {
  let s = String(line);
  for (;;) {
    const next = s.replace(/^\s*(?:>|[-*+]|\d+[.)])\s+/, '').replace(/^\s*#{1,6}\s+/, '').replace(/^\s*\[[ xX]\]\s+/, '').replace(/^\s*\[\^[^\]\s]+\]:\s*/, ''); // (and a footnote's [^1]:)
    if (next === s) break;
    s = next;
  }
  if (/^\s*\[!(?:NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*$/i.test(s)) return 0; // alert marker line
  return wordCount(s);
}

/** Which line (index into counts) holds word number `idx` (0-based)? Skips zero-word lines. */
export function lineForWord(counts, idx) {
  let acc = 0;
  for (let i = 0; i < counts.length; i++) {
    acc += counts[i];
    if (idx < acc) return i;
  }
  return counts.length - 1;
}

/** Trim blank lines off a markdown-it block map [start0, end0) -> 1-based inclusive {s, e}. */
export function trimBlock(lines, start0, end0) {
  let s = start0 + 1;
  let e = Math.min(end0, lines.length);
  while (e > s && !String(lines[e - 1] ?? '').trim()) e--;
  return { s, e };
}

/**
 * Locate the source line for one end of a selection inside a block.
 *  block: {s, e} 1-based inclusive; lines: all source lines
 *  info: {fence, first (the code's first line, when not the line after s), renderedTotal, wordsBefore (words fully/partly before the point),
 *         newlinesBefore (code blocks), midWord, which: 'start'|'end',
 *         words: the words a source line shows (srcWords for markdown; each format has its own markers)}
 * Falls back to the block's own bounds whenever the rendered text and the source disagree.
 */
export function locateLine(lines, block, info) {
  const { s, e } = block;
  const fallback = info.which === 'start' ? s : e;
  if (s === e) return s;
  if (info.fence) {
    const body = Math.max(0, info.newlinesBefore);
    const first = info.first ?? s + 1; // the code's first line: below the fence line, unless the block is its code alone
    return Math.min(e, Math.max(s, first + body));
  }
  const counts = lines.slice(s - 1, e).map(info.words || srcWords);
  const total = counts.reduce((a, b) => a + b, 0);
  if (!total || total !== info.renderedTotal) return fallback;
  const idx =
    info.which === 'start'
      ? Math.min(total - 1, Math.max(0, info.wordsBefore - (info.midWord ? 1 : 0)))
      : Math.min(total - 1, Math.max(0, info.wordsBefore - 1));
  return s + lineForWord(counts, idx);
}

/** Markdown blockquote of (truncated) text. */
export function quoteText(text, max = 600) {
  let t = String(text).replace(/\r/g, '').trim();
  if (t.length > max) t = t.slice(0, max).trimEnd() + '…';
  return t.split('\n').map((l) => (l ? '> ' + l : '>')).join('\n');
}

/** `text` as inline code: a run of backticks longer than any inside it (padded when it starts or ends with one). */
export function inlineCode(text) {
  const t = String(text).replace(/\s*\n\s*/g, ' ');
  const n = Math.max(0, ...(t.match(/`+/g) || []).map((x) => x.length)) + 1;
  const pad = /^`|`$/.test(t) ? ' ' : '';
  return '`'.repeat(n) + pad + t + pad + '`'.repeat(n);
}

const fenceFor = (text) => { let n = 3; while (text.includes('`'.repeat(n))) n++; return '`'.repeat(n); };

/** Keep the head and the tail of a long string: "start … end". */
export function clipMiddle(text, max) {
  const t = String(text);
  if (t.length <= max) return t;
  const head = Math.ceil(max * 0.6);
  return t.slice(0, head).trimEnd() + ' … ' + t.slice(t.length - (max - head)).trimStart();
}
function clipLines(text, maxLines) {
  const ls = text.split('\n');
  if (ls.length <= maxLines) return text;
  const h = Math.ceil(maxLines / 2);
  return [...ls.slice(0, h), '…', ...ls.slice(ls.length - (maxLines - h))].join('\n');
}

/** Source lines s..e (1-based) as the body of a ```diff block: `sign` ('+' or '-') before the lines `changed(n)` says the diff
 * really adds or removes, two spaces before the ones it only carries along (unchanged text that moved, or sits inside a change). */
export function diffLines(lines, s, e, sign, changed, shown = (l) => l) {
  return lines.slice(s - 1, e).map((l, i) => `${changed(s + i) ? sign : ' '} ${shown(l)}`).join('\n');
}

/** A path as git writes it in a diff header: as is, or in double quotes with C escapes (octal bytes of UTF-8) when it must be. */
function gitPath(p) {
  const t = p.replace(/\t$/, ''); // (git ends a name that has a space with a tab)
  if (!t.startsWith('"')) return t;
  const bytes = [];
  const esc = { n: 10, t: 9, r: 13, b: 8, f: 12, a: 7, v: 11, '"': 34, '\\': 92 };
  for (let i = 1; i < t.length - 1; i++) {
    const c = t[i];
    if (c !== '\\') { bytes.push(...new TextEncoder().encode(c)); continue; }
    const o = /^[0-7]{3}/.exec(t.slice(i + 1));
    if (o) { bytes.push(parseInt(o[0], 8)); i += 3; } else { bytes.push(esc[t[i + 1]] ?? t.charCodeAt(i + 1)); i++; }
  }
  return new TextDecoder().decode(new Uint8Array(bytes));
}

/**
 * A whole diff, as git writes it (GitHub's application/vnd.github.diff), as each file's patch the way the files API gives one:
 * its hunks, from the first @@ on, by the file's new path (its old path when it was removed). A file with no hunks has no patch.
 */
export function splitDiff(text) {
  const out = new Map();
  for (const part of String(text || '').replace(/\r\n/g, '\n').split(/^(?=diff --git )/m)) {
    if (!part.startsWith('diff --git ')) continue;
    const at = part.search(/^@@ /m);
    if (at < 0) continue;
    const head = part.slice(0, at);
    const to = /^\+\+\+ (.*)$/m.exec(head)?.[1];
    const from = /^--- (.*)$/m.exec(head)?.[1];
    const name = to && to !== '/dev/null' ? to : from;
    if (!name || name === '/dev/null') continue;
    out.set(gitPath(name).replace(/^[ab]\//, ''), part.slice(at).replace(/\n$/, ''));
  }
  return out;
}

/**
 * Format the relevant parts of a selection as markdown.
 *  segments: [{kind: 'text', text} | {kind: 'code', lang, text}] in document order.
 * Prose becomes a blockquote; code becomes a fenced block with its language. Long selections keep
 * their first and last parts with an ellipsis between, so the reader sees where it starts and ends.
 */
export function formatQuote(segments, { max = 700, maxCodeLines = 12 } = {}) {
  const segs = (segments || []).filter((x) => x && String(x.text).trim());
  if (!segs.length) return '';
  const render = (list) => {
    let md = '';
    let prevText = false;
    for (const x of list) {
      let piece;
      const isText = x.kind !== 'code' || x.inline;
      if (x.inline) piece = '> ' + inlineCode(String(x.text).trim());
      else if (isText) piece = String(x.text).trim().split('\n').map((l) => (l.trim() ? '> ' + l : '>')).join('\n');
      else {
        const t = clipLines(String(x.text).replace(/\s+$/, ''), maxCodeLines);
        const f = fenceFor(t);
        piece = `${f}${x.lang || ''}\n${t}\n${f}`;
      }
      md += md ? (prevText && isText ? '\n>\n' : '\n\n') + piece : piece;
      prevText = isText;
    }
    return md;
  };
  let list = segs;
  let md = render(list);
  if (md.length > max && list.length > 2) {
    list = [list[0], { kind: 'text', text: '…' }, list[list.length - 1]];
    md = render(list);
  }
  if (md.length > max) {
    const per = Math.max(80, Math.floor(max / list.length));
    list = list.map((x) => (x.kind === 'code' ? x : { ...x, text: clipMiddle(x.text, per) }));
    md = render(list);
  }
  return md;
}

/** The selection as plain text (code is raw), for previews and the sidebar. */
export const plainQuote = (segments) => (segments || []).map((x) => String(x.text).trim()).filter(Boolean).join('\n\n');

/** Does the selection cover its anchored source lines entirely? (then a quote adds nothing) `words`: as for locateLine. */
export function coversWholeLines(selectedText, srcLines, words = srcWords) {
  const total = srcLines.reduce((n, l) => n + words(l), 0);
  return total > 0 && wordCount(selectedText) === total;
}

const spanOf = (s, e) => (s === e ? `line ${s}` : `lines ${s}–${e}`);

/**
 * When GitHub can anchor only part of the selection, the whole range still travels with the comment: a collapsed
 * block holding the actual source lines (each cut to `maxLine` chars, long ranges to their head and tail).
 *   c: {path, start, end, side, lines (the source lines start..end), sha (commit those lines are from)}
 */
export function rangeDetails(c, { maxLine = 240, maxLines = 40 } = {}) {
  let lines = c.lines.map((l) => clipMiddle(String(l).replace(/\s+$/, ''), maxLine - 3));
  if (lines.length > maxLines) {
    const h = Math.ceil(maxLines / 2);
    lines = [...lines.slice(0, h), `… ${lines.length - maxLines} more lines …`, ...lines.slice(lines.length - (maxLines - h))];
  }
  const text = lines.join('\n');
  const f = fenceFor(text);
  const sha = c.sha ? ` at ${String(c.sha).slice(0, 7)}${c.side === 'LEFT' ? ' (old file)' : ''}` : '';
  return `<details><summary>Full selection: ${spanOf(c.start, c.end)} of <code>${c.path.replace(/[<&]/g, (x) => (x === '<' ? '&lt;' : '&amp;'))}</code>${sha}</summary>\n\n${f}\n${text}\n${f}\n\n</details>`;
}

/**
 * One review comment, formatted for GitHub's line-comment API ({path, line, side, start_line?, start_side?, body}).
 * The body is: an optional "Re:" note (a diagram element), a note when the range was clamped to the diff, the
 * quote (only when `includeQuote`, or by default when the anchor is not exact or runs across hunks), then the comment itself.
 * Needs c.anchor; use buildPrComment for text outside the diff.
 */
export function buildLineComment(c) {
  const quote = c.quoteMd !== undefined ? c.quoteMd : quoteText(c.quote);
  const parts = [];
  if (c.about) parts.push(`_Re: ${c.about}_`); // which diagram element this is about
  if (!c.anchor.exact) { // GitHub can pin fewer lines than were selected: say the whole range, in words an agent can act on
    const old = c.side === 'LEFT' ? ' (old file)' : '';
    parts.push(`_Selected ${spanOf(c.start, c.end)} of \`${c.path}\`${old}. GitHub can only anchor ${spanOf(c.anchor.start, c.anchor.end)} here, but this comment is about all of ${spanOf(c.start, c.end)}._`);
  }
  const include = c.includeQuote !== undefined ? c.includeQuote : !c.anchor.exact || c.anchor.hunks > 1; // across hunks github.com shows only the last hunk's lines
  if (include && quote) parts.push(quote);
  parts.push(c.body);
  if (!c.anchor.exact && c.lines?.length) parts.push(rangeDetails(c));
  const side = c.side === 'LEFT' ? 'LEFT' : 'RIGHT'; // LEFT = a removed (or original-side) line in the source diff
  const item = { path: c.path, line: c.anchor.end, side, body: parts.join('\n\n') };
  if (c.anchor.start < c.anchor.end) {
    item.start_line = c.anchor.start;
    item.start_side = side;
  }
  return item;
}

// ---------- suggested edits ----------

/** Can this selection carry a GitHub suggestion? Only whole new-file lines inside one hunk can (a comment may cross hunks; a suggestion is kept to one). */
export function canSuggest(sel) {
  if (!sel) return { ok: false, reason: 'Select some text first.' };
  if (sel.side === 'LEFT' || sel.touchesRemoved) return { ok: false, reason: 'Suggestions edit the new file, and this is removed text.' };
  if (!sel.anchor) return { ok: false, reason: 'This text is outside the diff, so GitHub cannot attach a suggestion to it.' };
  if (!sel.anchor.exact) return { ok: false, reason: 'Part of the selection is outside the diff. Select lines the pull request changed, or the few around them.' };
  if (sel.anchor.hunks > 1) return { ok: false, reason: 'The selection runs from one part of the diff into another, and a suggestion replaces lines within one. Select within one hunk.' };
  return { ok: true, reason: '' };
}

/**
 * The comment body for an edit proposed where GitHub takes no suggestion (text outside the diff): an optional note, then
 * a ```diff block of the lines as they are and as proposed. A ```suggestion block cannot be used there: on a file comment
 * GitHub draws it as a change to an empty line. The author applies this one by hand.
 */
export function proposalBody(oldLines, newText, note = '') {
  const text = String(newText).replace(/\r/g, '').replace(/\n$/, '');
  const rows = lineDiff(oldLines, text === '' ? [] : text.split('\n')).map((r) => (r.type === 'add' ? '+' : r.type === 'del' ? '-' : ' ') + r.text);
  let f = '```';
  while (rows.some((r) => r.includes(f))) f += '`';
  return [String(note).trim(), `${f}diff\n${rows.join('\n')}\n${f}`].filter(Boolean).join('\n\n');
}

/** The lines as they were, from a proposalBody comment (its ```diff block's unchanged and removed rows). -> [line] | null */
export function proposalOld(body) {
  const m = /(^|\n)(`{3,})diff\n([\s\S]*?)\n\2(\n|$)/.exec(String(body || '').replace(/\r/g, ''));
  if (!m) return null;
  const rows = m[3].split('\n');
  if (!rows.every((r) => /^[-+ ]/.test(r) || r === '')) return null;
  return rows.filter((r) => r[0] !== '+').map((r) => r.slice(1));
}
/** The lines as proposed, from a proposalBody comment (its unchanged and added rows). -> [line] | null */
export function proposalNew(body) {
  if (!proposalOld(body)) return null;
  const m = /(^|\n)(`{3,})diff\n([\s\S]*?)\n\2(\n|$)/.exec(String(body || '').replace(/\r/g, ''));
  return m[3].split('\n').filter((r) => r[0] !== '-').map((r) => r.slice(1));
}

/** Where a run of lines sits in a file now: the 1-based line of the match nearest to `hint`, or 0 when it is not there. */
export function findLines(lines, want, hint = 1) {
  let best = 0;
  for (let i = 0; i + want.length <= lines.length; i++) {
    if (want.every((w, k) => lines[i + k] === w) && (!best || Math.abs(i + 1 - hint) < Math.abs(best - hint))) best = i + 1;
  }
  return best;
}

/** The comment body for a suggestion: an optional note, then a ```suggestion block holding the replacement lines. */
export function suggestionBody(newText, note = '') {
  const text = String(newText).replace(/\r/g, '').replace(/\n$/, '');
  let f = '```';
  while (text.includes(f)) f += '`';
  const block = text === '' ? `${f}suggestion\n${f}` : `${f}suggestion\n${text}\n${f}`; // an empty block deletes the lines
  return [String(note).trim(), block].filter(Boolean).join('\n\n');
}

/** Line diff for the live preview: [{type: 'ctx' | 'del' | 'add', text}] (LCS; falls back to replace-all for huge input). */
export function lineDiff(a, b) {
  const x = Array.isArray(a) ? a : String(a).split('\n');
  const y = Array.isArray(b) ? b : String(b).split('\n');
  if (x.length * y.length > 250000) return [...x.map((text) => ({ type: 'del', text })), ...y.map((text) => ({ type: 'add', text }))];
  const n = x.length;
  const m = y.length;
  const t = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i][j] = x[i] === y[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const out = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (x[i] === y[j]) { out.push({ type: 'ctx', text: x[i] }); i++; j++; }
    else if (t[i + 1][j] >= t[i][j + 1]) out.push({ type: 'del', text: x[i++] });
    else out.push({ type: 'add', text: y[j++] });
  }
  while (i < n) out.push({ type: 'del', text: x[i++] });
  while (j < m) out.push({ type: 'add', text: y[j++] });
  return out;
}

/** Pull the replacement lines out of a comment body's ```suggestion block (null when there is none). */
export function parseSuggestion(body) {
  const m = /(^|\n)(`{3,})suggestion[^\n]*\n([\s\S]*?)(?:\n)?\2[ \t]*(?:\n|$)/.exec(String(body || ''));
  return m ? m[3] : null;
}

/**
 * Text outside the diff cannot be a line comment: it becomes a normal PR comment that says where it is
 * (file and lines), quotes the text, and carries the comment. parseQuote reads the quote back to place it.
 */
export function buildPrComment(c) {
  const quote = c.quoteMd !== undefined ? c.quoteMd : quoteText(c.quote);
  const where = c.start === c.end ? `L${c.start}` : `L${c.start}–${c.end}`;
  return [`**\`${c.path}\` ${where}**`, c.about ? `_Re: ${c.about}_` : '', quote, c.body].filter(Boolean).join('\n\n');
}

/**
 * Turn queued comments into a GitHub "create review" payload (kept for batch posting through REST).
 * Comments that cannot be anchored to a diff line go into the review body, always with their quote.
 */
export function buildReview({ comments, summary, event, commitId }) {
  const inline = [];
  const loose = [];
  for (const c of comments) {
    const quote = c.quoteMd !== undefined ? c.quoteMd : quoteText(c.quote);
    if (c.anchor) inline.push(buildLineComment(c));
    else {
      const where = c.start === c.end ? `L${c.start}` : `L${c.start}–${c.end}`;
      loose.push(`**\`${c.path}\` ${where}**\n${quote}\n\n${c.body}`);
    }
  }
  const body = [summary?.trim(), ...loose].filter(Boolean).join('\n\n---\n\n');
  const out = { commit_id: commitId, event, comments: inline };
  if (body) out.body = body;
  return out;
}

/**
 * Read a comment body written by buildLineComment / buildPrComment back apart:
 *   {path, lines, about, quote, rest}  quote is the first prose blockquote (plain text, no "> "), null when there is none.
 * Only the lead-in lines (location header, "Re:" / "Selected" notes) may come before the quote, so a quote the
 * reviewer typed deeper in their own text is not mistaken for the selection.
 */
export function parseQuote(body) {
  const lines = String(body || '').replace(/\r/g, '').split('\n');
  let i = 0;
  let path = null;
  let range = null;
  let about = null;
  const skipBlank = () => { while (i < lines.length && !lines[i].trim()) i++; };
  skipBlank();
  for (let guard = 0; guard < 3 && i < lines.length; guard++) {
    const l = lines[i].trim();
    let m;
    if ((m = /^\*\*`([^`]+)` L(\d+)(?:–(\d+))?\*\*$/.exec(l))) { path = m[1]; range = { start: Number(m[2]), end: Number(m[3] || m[2]) }; }
    else if ((m = /^_Re: (.*)_$/.exec(l))) about = m[1];
    else if (/^_Selected .*\._$/.test(l)) { /* clamp note */ } else break;
    i++;
    skipBlank();
  }
  const out = { path, lines: range, about, quote: null, rest: lines.slice(i).join('\n').trim() };
  if (i < lines.length && /^>/.test(lines[i])) {
    const q = [];
    let j = i;
    for (; j < lines.length && /^>/.test(lines[j]); j++) q.push(lines[j].replace(/^>\s?/, ''));
    out.quote = q.join('\n').trim();
    out.rest = lines.slice(j).join('\n').trim();
  }
  return out;
}

/** A quote's paragraphs (a selection across blocks is quoted block by block), each to be found on its own. */
export function quoteParts(quote) {
  return String(quote || '').split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);
}

/** Collapse whitespace runs to one space and trim; map[i] = index in the original string of normalized char i. */
export function normalizeWithMap(str) {
  const s = String(str);
  let text = '';
  const map = [];
  let space = false;
  for (let i = 0; i < s.length; i++) {
    if (/\s/.test(s[i])) { space = text.length > 0; continue; }
    if (space) { text += ' '; map.push(i); space = false; }
    text += s[i];
    map.push(i);
  }
  return { text, map };
}

/**
 * Where does a quote sit in a block of rendered text? Returns {start, end} offsets into `hay` (end exclusive) or null.
 * A quote shortened with "…" (head … tail) matches from its head to its tail.
 */
export function findQuote(hay, quote) {
  return findQuotes(hay, quote, 1)[0] || null;
}

/** Every place (up to `max`) a quote sits in a block of rendered text, in order: as findQuote, which gives the first. */
export function findQuotes(hay, quote, max = Infinity) {
  const h = normalizeWithMap(hay);
  const code = /^(`+)\s?([^`][\s\S]*?)\s?\1$/.exec(String(quote || '').trim()); // a quote that is all inline code (part of a code line): its text is the code
  const parts = normalizeWithMap((code && !code[2].includes(code[1]) ? code[2] : String(quote || '')).replace(/\n+/g, ' ')).text.split(/\s*…\s*/).filter(Boolean);
  if (!parts.length) return [];
  const head = parts[0];
  const out = [];
  for (let i = h.text.indexOf(head); i >= 0 && out.length < max; i = h.text.indexOf(head, i + 1)) {
    let end = i + head.length;
    if (parts.length > 1) {
      const tail = parts[parts.length - 1];
      const j = h.text.indexOf(tail, end);
      if (j >= 0) end = j + tail.length;
    }
    out.push({ start: h.map[i], end: h.map[end - 1] + 1 });
  }
  return out;
}

/**
 * The rendered words [from, to) that source line `line` holds in a block of lines {s, e}: locateLine the other way round.
 * Null when the line is not in the block, or the source and the page do not count the same words (no way to tell).
 */
export function lineWordSpan(lines, block, line, renderedTotal, words = srcWords) {
  const { s, e } = block;
  if (!(line >= s && line <= e)) return null;
  const counts = lines.slice(s - 1, e).map(words);
  if (counts.reduce((a, b) => a + b, 0) !== renderedTotal) return null;
  const from = counts.slice(0, line - s).reduce((a, b) => a + b, 0);
  return { from, to: from + counts[line - s] };
}

/**
 * Where a quote sits in a block of rendered text, when it may be there more than once ("A", "left"): the place that starts
 * on the rendered words `span` (from lineWordSpan: the line the comment is on), else the nearest one; among equals, one
 * that is whole words (the "A" that is a word, not the start of "A2"), else the first. No span: by whole words alone.
 */
export function pickQuote(hay, quote, span) {
  const all = findQuotes(hay, quote);
  if (all.length < 2) return all[0] || null;
  const text = String(hay);
  const wc = /[\p{L}\p{N}_]/u;
  let best = null;
  let bestKey = Infinity;
  for (const m of all) {
    const before = text.slice(0, m.start);
    const w = wordCount(before) - (/\S$/.test(before) && /\S/.test(text[m.start] || '') ? 1 : 0); // started mid-word: that word's number
    const d = !span ? 0 : w < span.from ? span.from - w : w >= span.to ? w - span.to + 1 : 0;
    const part = (wc.test(text[m.start] || '') && wc.test(text[m.start - 1] || '')) || (wc.test(text[m.end - 1] || '') && wc.test(text[m.end] || ''));
    const key = d * 2 + (part ? 1 : 0);
    if (key < bestKey) { best = m; bestKey = key; }
    if (!key) break;
  }
  return best;
}

/**
 * Resolve a markdown image/link target to a repo-root-relative path, or null when it is not
 * a relative repo path (absolute URL, protocol-relative, data:, #anchor).
 *   fileDir: directory of the markdown file, e.g. "docs/guide" ("" for the repo root)
 */
export function resolveRepoPath(fileDir, src) {
  const raw = String(src || '').split(/[?#]/)[0];
  if (!raw || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(src)) return null;
  const parts = raw.startsWith('/') ? [] : String(fileDir || '').split('/').filter(Boolean);
  for (const seg of raw.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') { if (!parts.length) return null; parts.pop(); continue; }
    try { parts.push(decodeURIComponent(seg)); } catch { return null; } // a broken %-escape must not abort the whole render
  }
  return parts.length ? parts.join('/') : null;
}


// ---------- diagrams: map a clicked element back to source lines ----------

/** D2 range "index,6:0:102-6:23:125" -> {s, e} (0-based lines) */
export function parseD2Range(r) {
  // the WASM build gives the string; the JS port gives a Range object whose toJSON() is that string (its toString() is something else)
  const str = typeof r === 'string' ? r : r && typeof r.toJSON === 'function' ? r.toJSON() : String(r || '');
  const m = /,(\d+):\d+:\d+-(\d+):\d+:\d+$/.exec(String(str || ''));
  return m ? { s: Number(m[1]), e: Number(m[2]) } : null;
}

/** D2 tags each SVG group with base64(id) as its first class; ids are HTML-escaped ("-&gt;"). */
export function decodeD2Class(cls) {
  try {
    const bin = atob(String(cls).split(/\s+/)[0]);
    const txt = new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
    return txt.replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  } catch { return null; }
}

/**
 * From a D2 compile result, which source lines define each shape and connection?
 *   shapes: Map(shape id -> [{s, e}...])  every reference, definition first
 *   conns:  Map(connection id -> [{s, e}])
 * Shapes pair with graph objects by position (both come from the same ordered list). Connections
 * pair with the edge statements in the AST in document order; if the counts disagree we map nothing
 * rather than guess.
 */
export function d2LineMaps(diagram, graph) {
  const shapes = new Map();
  const conns = new Map();
  const objs = graph?.objects || [];
  const shs = diagram?.shapes || [];
  if (objs.length === shs.length) {
    objs.forEach((o, i) => {
      const refs = (o.references || []).map((r) => parseD2Range(r.key?.range)).filter(Boolean);
      if (refs.length) shapes.set(shs[i].id, refs);
    });
  }
  const edges = [];
  const walk = (nodes) => {
    for (const n of nodes || []) {
      const mk = n.map_key;
      if (!mk) continue;
      for (const e of mk.edges || []) { const r = parseD2Range(e.range); if (r) edges.push(r); }
      walk(mk.value?.map?.nodes);
    }
  };
  walk(graph?.ast?.nodes);
  const cs = diagram?.connections || [];
  if (edges.length === cs.length) cs.forEach((c, i) => conns.set(c.id, [edges[i]]));
  return { shapes, conns };
}

const reEsc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ARROW = /(-->|---|==>|===|-\.->|-\.-|--[xo]|<-->|->>|-->>|-x|--\)|-\)|->|<-)/;

/**
 * Find the source line a clicked Mermaid element refers to.
 *  hint: {kind: 'node', id} | {kind: 'edge', from, to, n} | {kind: 'actor', id} | {kind: 'text', text}
 * Returns {s, e} (0-based lines) or null when nothing matches (the caller then uses the whole block).
 */
export function findMermaidLines(source, hint) {
  const lines = String(source).split('\n');
  const idx = (pred, from = 0) => { for (let i = from; i < lines.length; i++) if (pred(lines[i], i)) return i; return -1; };
  const word = (t) => new RegExp('(^|[^\\w])' + reEsc(t) + '([^\\w]|$)');
  const one = (i) => (i < 0 ? null : { s: i, e: i });
  if (!hint) return null;
  if (hint.kind === 'node') {
    const w = word(hint.id);
    const decl = new RegExp('(^|[^\\w])' + reEsc(hint.id) + '\\s*(\\[|\\(|\\{|>|\\)\\))');
    const i = idx((l) => decl.test(l));
    return one(i >= 0 ? i : idx((l) => w.test(l)));
  }
  if (hint.kind === 'edge') {
    const a = word(hint.from);
    const b = word(hint.to);
    const hits = [];
    lines.forEach((l, i) => {
      if (!ARROW.test(l) || !a.test(l) || !b.test(l)) return;
      const pa = l.search(a); const pb = l.slice(pa + 1).search(b);
      if (pb >= 0) hits.push(i);
    });
    return one(hits.length ? hits[Math.min(hint.n || 0, hits.length - 1)] : -1);
  }
  if (hint.kind === 'actor') {
    const w = word(hint.id);
    const decl = idx((l) => /^\s*(participant|actor)\b/.test(l) && w.test(l));
    return one(decl >= 0 ? decl : idx((l) => w.test(l)));
  }
  if (hint.kind === 'text' && hint.text) {
    const t = hint.text.trim();
    const colon = idx((l) => l.includes(':') && l.slice(l.indexOf(':') + 1).trim() === t); // sequence message
    return one(colon >= 0 ? colon : idx((l) => l.includes(t)));
  }
  return null;
}

/**
 * Split DOT source into tokens with their 0-based line: identifiers (quoted strings unescaped,
 * numerals, HTML-like <...> strings), the arrows "->" and "--", and single punctuation characters.
 * Comments (//, /* *\/ and lines starting with #) are skipped.
 */
export function dotTokens(source) {
  const src = String(source);
  const out = [];
  let i = 0;
  let line = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i];
    if (c === '\n') { line++; i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && src[i + 1] === '*') {
      i += 2;
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) { if (src[i] === '\n') line++; i++; }
      i += 2;
      continue;
    }
    if (c === '#' && (i === 0 || src[i - 1] === '\n')) { while (i < n && src[i] !== '\n') i++; continue; }
    const at = line;
    if (c === '"') {
      let t = '';
      i++;
      while (i < n && src[i] !== '"') {
        if (src[i] === '\\' && i + 1 < n) { if (src[i + 1] === '"') { t += '"'; i += 2; continue; } if (src[i + 1] === '\n') { line++; i += 2; continue; } t += src[i]; i++; continue; }
        if (src[i] === '\n') line++;
        t += src[i++];
      }
      i++;
      out.push({ t, line: at, type: 'id' });
      while (src[i] === ' ' && /^ *\+ *"/.test(src.slice(i, i + 12))) { // "a" + "b" concatenation
        i = src.indexOf('"', i + 1) + 1;
        let more = '';
        while (i < n && src[i] !== '"') { if (src[i] === '\n') line++; more += src[i++]; }
        i++;
        out[out.length - 1].t += more;
      }
      continue;
    }
    if (c === '<') {
      let depth = 0;
      let t = '';
      while (i < n) {
        if (src[i] === '<') depth++;
        else if (src[i] === '>') { depth--; if (depth === 0) { i++; break; } }
        if (src[i] === '\n') line++;
        t += src[i++];
      }
      out.push({ t: t.slice(1), line: at, type: 'id' });
      continue;
    }
    if ((c === '-' && (src[i + 1] === '>' || src[i + 1] === '-'))) { out.push({ t: src.slice(i, i + 2), line: at, type: 'arrow' }); i += 2; continue; }
    if (/[A-Za-z0-9_.\u0080-￿-]/.test(c)) {
      let t = '';
      while (i < n && /[A-Za-z0-9_.\u0080-￿-]/.test(src[i]) && !(src[i] === '-' && (src[i + 1] === '>' || src[i + 1] === '-'))) t += src[i++];
      out.push({ t, line: at, type: 'id' });
      continue;
    }
    out.push({ t: c, line: at, type: 'p' });
    i++;
  }
  return out;
}

/**
 * Find the source line a clicked Graphviz element refers to. Graphviz titles every SVG group with the
 * node name, "a->b" / "a--b" for an edge, or "cluster_x" for a cluster.
 *  hint: {kind: 'node', id} | {kind: 'edge', from, to, n} | {kind: 'cluster', id}
 * Returns {s, e} (0-based lines) or null when nothing matches (the caller then uses the whole block).
 * Only statement-level tokens count (attribute lists in [...] are skipped), so a label that happens to
 * contain a node's name is never mistaken for the node.
 */
export function findDotLines(source, hint) {
  if (!hint) return null;
  const toks = dotTokens(source);
  const one = (l) => (l == null ? null : { s: l, e: l });
  // statement-level tokens only: drop [...] attribute lists, "name = value" pairs and ports
  const flat = [];
  let depth = 0;
  for (let i = 0; i < toks.length; i++) {
    const k = toks[i];
    if (k.t === '[') { depth++; continue; }
    if (k.t === ']') { depth = Math.max(0, depth - 1); continue; }
    if (depth) continue;
    if (k.type === 'id' && toks[i + 1]?.t === '=') { i += 2; continue; } // attr = value
    if (k.t === ':' && toks[i + 1]?.type === 'id') { i += 1; if (toks[i + 1]?.t === ':' && toks[i + 2]?.type === 'id') i += 2; continue; } // port (and compass)
    flat.push(k);
  }
  if (hint.kind === 'cluster') {
    for (let i = 0; i < flat.length - 1; i++) if (flat[i].t === 'subgraph' && flat[i + 1].t === hint.id) return one(flat[i].line);
    return null;
  }
  if (hint.kind === 'node') {
    // a declaration (id followed by [attrs] or at statement start) wins over a mention inside an edge
    const idxs = [];
    toks.forEach((k, i) => { if (k.type === 'id' && k.t === hint.id) idxs.push(i); });
    for (const i of idxs) {
      const prev = toks[i - 1]?.t;
      if (toks[i + 1]?.t === '[' && prev !== '=' && prev !== '->' && prev !== '--') return one(toks[i].line);
    }
    const f = flat.find((k) => k.type === 'id' && k.t === hint.id && !/^(graph|node|edge|subgraph|digraph|strict)$/i.test(k.t));
    return one(f ? f.line : null);
  }
  if (hint.kind === 'edge') {
    // operands of each arrow: the id before/after it, or every id of a { a b } group
    const group = (from, dir) => {
      const t = flat[from];
      if (!t) return [];
      if (t.type === 'id') return [t.t];
      if (t.t === (dir < 0 ? '}' : '{')) {
        const ids = [];
        for (let j = from, d = 0; j >= 0 && j < flat.length; j += dir) {
          const x = flat[j];
          if (x.t === '{') d += dir; else if (x.t === '}') d -= dir;
          else if (x.type === 'id') ids.push(x.t);
          if (d === 0 && j !== from) break;
        }
        return ids;
      }
      return [];
    };
    const hits = [];
    flat.forEach((k, i) => {
      if (k.type !== 'arrow') return;
      for (const a of group(i - 1, -1)) for (const b of group(i + 1, 1)) {
        if ((a === hint.from && b === hint.to) || (hint.undirected && a === hint.to && b === hint.from)) hits.push(k.line);
      }
    });
    return one(hits.length ? hits[Math.min(hint.n || 0, hits.length - 1)] : null);
  }
  return null;
}

// ---------- GitHub-style page chrome helpers ----------

/**
 * Build the file tree GitHub shows: directories first, then files, both alphabetical, and chains of
 * single-child directories collapsed into one row ("docs/guide").
 *   -> [{type: 'dir', name, path, children} | {type: 'file', name, path, file}]
 */
// The documents a reader of a repository starts from, in this order: its readme (what GitHub shows first), a book's table of
// contents (SUMMARY.md: mdBook, GitBook) and a site's home page (index.*: Jekyll, MkDocs, Docsify, any static site). At the root,
// then in docs/ (GitHub Pages' other source folder, MkDocs' and Docsify's own), then mdBook's own place, src/SUMMARY.md. A readme in
// .github/ comes before all of them: GitHub shows it on the repository's home page in place of the root's.
const ENTRY_NAMES = [/^readme\.(md|markdown|mdown|adoc|asciidoc|asc)$/i, /^summary\.md$/i, /^index\.(md|markdown|mdown|adoc|asciidoc|html?)$/i];
const ENTRY_DIRS = ['', 'docs/'];
/** Is this the page a folder starts from (its readme, contents or home page)? */
export const isEntryName = (path) => ENTRY_NAMES.some((re) => re.test(String(path).split('/').pop()));

// Reading a folder whole ("Read all", in book mode): what one page shows. GitHub renders a file "if the files are small (generally
// less than 2 MB)" and at most 25 renderable files in one diff (docs.github.com, Repository limits): a page is as many, and 10 MB
// in all. See docs/limits.md.
export const CHAPTER = { files: 25, bytes: 10e6, fileBytes: 2e6 };
/**
 * The documents a folder read whole shows, in order: its readme (or contents, or home page: folderEntry), then its other documents,
 * then those one folder down, and so on (breadth first), each folder's in GitHub's order, until the next one would pass the limits.
 * A file over `fileBytes` is passed over (it still opens by itself). `docs`: [{path, size}]; `dir`: '' for the root.
 * -> {paths, more}: `more` counts the documents under the folder that did not fit.
 */
export function folderPlan(docs, dir, limits = CHAPTER) {
  const pre = dir ? dir + '/' : '';
  const entry = folderEntry(docs.map((d) => d.path), dir);
  const depth = (p) => p.split('/').length;
  const under = docs.filter((d) => d.path !== entry && d.path.startsWith(pre));
  // level by level; within a level by folder, then by name, as the tree lists them
  const cmp = (a, b) => depth(a.path) - depth(b.path) || a.path.slice(0, a.path.lastIndexOf('/')).localeCompare(b.path.slice(0, b.path.lastIndexOf('/'))) || a.path.localeCompare(b.path);
  const paths = entry ? [entry] : [];
  let bytes = entry ? docs.find((d) => d.path === entry).size || 0 : 0;
  let more = 0;
  let full = false;
  for (const d of under.sort(cmp)) {
    if (!full && (d.size || 0) > limits.fileBytes) { more++; continue; }
    if (full || paths.length >= limits.files || bytes + (d.size || 0) > limits.bytes) { full = true; more++; continue; }
    paths.push(d.path);
    bytes += d.size || 0;
  }
  return { paths, more };
}

/**
 * What a folder holds, as GitHub's folder page lists it: its folders (those with a document somewhere in them), then its documents,
 * each by name. `paths`: the repository's documents. -> {dirs: [path], files: [path], all: how many documents are under it}
 */
export function folderListing(paths, dir) {
  const pre = dir ? dir + '/' : '';
  const dirs = new Set();
  const files = [];
  let all = 0;
  for (const p of paths) {
    if (!p.startsWith(pre)) continue;
    all++;
    const rest = p.slice(pre.length);
    const i = rest.indexOf('/');
    if (i < 0) files.push(p); else dirs.add(pre + rest.slice(0, i));
  }
  const byName = (a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' });
  return { dirs: [...dirs].sort(byName), files: files.sort(byName), all };
}

/** Rico's address for a page of a branch read as a book: a folder (GitHub's /tree/) or a file (/blob/), as GitHub writes it. */
export function bookPath({ owner, repo, branch }, { dir = '', file = '' } = {}, instance = 'github.com') {
  const enc = (x) => x.split('/').map(encodeURIComponent).join('/');
  return `${instance ? '/' + instance : ''}/${owner}/${repo}/${file ? 'blob' : 'tree'}/${enc(branch)}${file ? '/' + enc(file) : dir ? '/' + enc(dir) : ''}`;
}

/** The page a folder starts from (its readme, contents or home page, in that order), of these paths, or '' when it has none. */
export function folderEntry(paths, dir) {
  const here = paths.filter((p) => p.slice(0, Math.max(0, p.lastIndexOf('/'))) === dir);
  for (const re of ENTRY_NAMES) { const p = here.find((x) => re.test(x.split('/').pop())); if (p) return p; }
  return '';
}

/** Of these paths, the documents to start reading from (above), in that order. */
export function entryDocs(paths) {
  const out = [];
  const add = (p) => { if (!out.includes(p)) out.push(p); };
  for (const p of paths) if (p.startsWith('.github/') && ENTRY_NAMES[0].test(p.slice(8))) add(p);
  for (const dir of ENTRY_DIRS) {
    const here = paths.filter((p) => p.startsWith(dir) && !p.slice(dir.length).includes('/'));
    for (const re of ENTRY_NAMES) for (const p of here) if (re.test(p.slice(dir.length))) add(p);
  }
  for (const p of paths) if (/^src\/summary\.md$/i.test(p)) add(p);
  return out;
}

export function buildFileTree(files) {
  const root = { type: 'dir', name: '', path: '', children: [] };
  for (const f of files) {
    const parts = f.filename.split('/');
    let node = root;
    parts.slice(0, -1).forEach((name, i) => {
      const p = parts.slice(0, i + 1).join('/');
      let next = node.children.find((c) => c.type === 'dir' && c.name === name);
      if (!next) { next = { type: 'dir', name, path: p, children: [] }; node.children.push(next); }
      node = next;
    });
    node.children.push({ type: 'file', name: parts[parts.length - 1], path: f.filename, file: f });
  }
  const finish = (n) => {
    n.children.sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'dir' ? -1 : 1));
    for (const c of n.children) if (c.type === 'dir') finish(c);
    for (let i = 0; i < n.children.length; i++) {
      let c = n.children[i];
      while (c.type === 'dir' && c.children.length === 1 && c.children[0].type === 'dir') { // docs -> guide  =>  docs/guide
        const only = c.children[0];
        c = { type: 'dir', name: `${c.name}/${only.name}`, path: only.path, children: only.children };
      }
      n.children[i] = c;
    }
  };
  finish(root);
  return root.children;
}

/** GitHub's five-square diffstat: 'g' added, 'r' removed, 'n' neutral, e.g. "gggrn". */
export function statBlocks(additions, deletions) {
  const total = additions + deletions;
  if (!total) return 'nnnnn';
  let g = Math.round((5 * additions) / total);
  let r = Math.round((5 * deletions) / total);
  if (additions > 0 && g === 0) g = 1;
  if (deletions > 0 && r === 0) r = 1;
  while (g + r > 5) { if (g >= r) g--; else r--; }
  return 'g'.repeat(g) + 'r'.repeat(r) + 'n'.repeat(5 - g - r);
}

// ----- links inside a document (#heading, #a-name, #user-content-fn-1) -----
// Checked against GitHub's own rendering of test/fixtures/slugs.md (test/fixtures/slugs.github.html).

/**
 * GitHub's id for a heading that reads `text` (its text as the page has it: a formula's source, no image's alt): letters,
 * marks, decimal digits, joiners like `_`, `-` and spaces are kept and everything else is dropped; then each space becomes a
 * `-`, one for one (`Plugs & sockets` is `plugs--sockets`). Letters are lowercased one at a time, as GitHub does (`ΣΑΣ` is `σασ`).
 */
export function githubSlug(text) {
  let s = '';
  for (const ch of String(text)) s += ch.toLowerCase();
  return s.replace(/[^\p{L}\p{M}\p{Nd}\p{Pc}\- ]/gu, '').replace(/ /g, '-');
}

/**
 * The id a heading gets on its page: a repeat is numbered -1, -2…, and a number some heading already has as its own id is
 * passed over (`Setup`, `Setup`, `setup-1` are setup, setup-1, setup-1-1). `seen`: a Map, one for each rendered document.
 */
export function uniqueSlug(seen, slug) {
  let out = slug;
  while (seen.has(out)) { seen.set(slug, seen.get(slug) + 1); out = `${slug}-${seen.get(slug)}`; }
  seen.set(out, 0);
  return out;
}

/** A link's #fragment as the name it stands for: decoded, or as written when it does not decode (as GitHub's page reads it). */
export function decodeFragment(hash) {
  const f = String(hash || '').replace(/^#/, '');
  try { return decodeURIComponent(f); } catch { return f; }
}

/**
 * The names a fragment (decoded) can stand for, in the order GitHub's page tries them: itself, then without the `user-content-`
 * GitHub puts before every id in a document (a link copied from github.com's HTML has it).
 */
export const fragmentNames = (name) => (/^user-content-./i.test(name) ? [name, name.slice('user-content-'.length)] : [name]);

/**
 * Which target a link's fragment names. `targets`: [{names: string[], away: boolean}] in document order (`away`: drawn from the
 * old file, as removed). A name that matches exactly wins over one that matches only ignoring case, as on GitHub (which lowercases
 * the ids of a document's HTML, so `#Caps` must still find `caps`); a target in the file as it is now wins over a removed one.
 * -> its index, or -1
 */
export function pickTarget(names, targets) {
  for (const fold of [false, true]) {
    const same = fold ? (a, b) => a.toLowerCase() === b.toLowerCase() : (a, b) => a === b;
    for (const n of names) {
      if (!n) continue;
      for (const away of [false, true]) {
        const i = targets.findIndex((t) => !!t.away === away && t.names.some((x) => x && same(x, n)));
        if (i >= 0) return i;
      }
    }
  }
  return -1;
}

/** GitHub's anchor for a file in the "Files changed" page: #diff-<sha256 of the path>. */
export async function diffAnchor(path) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(path));
  return 'diff-' + [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Unified-diff patch -> display rows with both line numbers (the source-diff view).
 *   {type:'hunk', text} | {type:'ctx'|'add'|'del', old, new, text} | {type:'meta', text}
 */
export function parsePatchRows(patch) {
  const rows = [];
  if (!patch) return rows;
  let o = 0;
  let n = 0;
  for (const raw of String(patch).split('\n')) {
    const m = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(raw);
    if (m) { o = Number(m[1]); n = Number(m[2]); rows.push({ type: 'hunk', text: raw, oldStart: o, newStart: n }); continue; }
    if (!rows.length) continue;
    const c = raw[0];
    if (c === '+') rows.push({ type: 'add', old: null, new: n++, text: raw.slice(1) });
    else if (c === '-') rows.push({ type: 'del', old: o++, new: null, text: raw.slice(1) });
    else if (c === '\\') rows.push({ type: 'meta', text: raw });
    else if (c === ' ' || raw === '') rows.push({ type: 'ctx', old: o++, new: n++, text: raw.slice(1) });
  }
  while (rows.length && rows[rows.length - 1].type === 'ctx' && rows[rows.length - 1].text === '' && !/\n$/.test(String(patch)) && false) rows.pop();
  return rows;
}

/**
 * A review thread made on github.com can start on one side of the diff and end on the other. GitHub reads such a range as the rows
 * of the diff from its start to its end, so that is what it covers: the removed lines among them in the old file, the rest (added
 * or unchanged) in the new. start, end: {side, line}. -> { old: [old-file lines], new: [new-file lines] }, or null when an end is
 * not in the diff or they are not in diff order (GitHub refuses those, but the diff can have moved on since).
 */
export function mixedSpan(rows, start, end) {
  const at = (p) => rows.findIndex((r) => (p.side === 'LEFT' ? (r.type === 'del' || r.type === 'ctx') && r.old === p.line : (r.type === 'add' || r.type === 'ctx') && r.new === p.line));
  const i = at(start);
  const j = at(end);
  if (i < 0 || j < 0 || i > j) return null;
  const out = { old: [], new: [] };
  for (const r of rows.slice(i, j + 1)) {
    if (r.type === 'del') out.old.push(r.old);
    else if (r.type === 'add' || r.type === 'ctx') out.new.push(r.new);
  }
  return out;
}

/**
 * Commit comments are anchored by *position*: the line's index in the file's patch, counting from 1 just below the first
 * "@@" header, and on through every later line (later "@@" headers included). -> position | null when the line is not in the diff.
 * side LEFT is an old-file line (a removed line, or context by its old number); RIGHT a new-file line.
 */
export function patchPosition(patch, line, side = 'RIGHT') {
  const rows = parsePatchRows(patch);
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (side === 'LEFT' ? r.type === 'del' && r.old === line : (r.type === 'add' || r.type === 'ctx') && r.new === line) return i;
  }
  if (side === 'LEFT') for (let i = 1; i < rows.length; i++) if (rows[i].type === 'ctx' && rows[i].old === line) return i;
  return null;
}

/** Inverse of patchPosition: -> {line, side} | null (a hunk header or a "no newline" marker has no line). */
export function positionLine(patch, position) {
  if (!Number.isInteger(position) || position < 1) return null;
  const r = parsePatchRows(patch)[position];
  if (!r) return null;
  if (r.type === 'del') return { line: r.old, side: 'LEFT' };
  if (r.new != null) return { line: r.new, side: 'RIGHT' };
  return null;
}

/**
 * Per hunk, the contiguous line ranges on each side: a multi-line review comment must stay inside one.
 *   -> [{left: {start, end} | null, right: {start, end} | null}]
 */
export function patchHunkRanges(rows) {
  const out = [];
  let cur = null;
  for (const r of rows) {
    if (r.type === 'hunk') { cur = { left: null, right: null }; out.push(cur); continue; }
    if (!cur || r.type === 'meta') continue;
    if (r.old != null) cur.left = cur.left ? { start: cur.left.start, end: r.old } : { start: r.old, end: r.old };
    if (r.new != null) cur.right = cur.right ? { start: cur.right.start, end: r.new } : { start: r.new, end: r.new };
  }
  return out;
}

/**
 * Where did the removed lines sit? Runs of consecutive removed lines, each with the new-file line
 * they follow (0 = before the first line), so a removed block can be drawn where it used to be.
 *   -> [{oldStart, oldEnd, afterNew}]
 */
export function patchDeletions(rows) {
  const out = [];
  let lastNew = 0;
  let run = null;
  for (const r of rows) {
    if (r.type === 'hunk') { lastNew = Math.max(0, (r.newStart || 1) - 1); run = null; continue; }
    if (r.type === 'del') {
      if (run) run.oldEnd = r.old;
      else { run = { oldStart: r.old, oldEnd: r.old, afterNew: lastNew }; out.push(run); }
      continue;
    }
    if (r.type === 'meta') continue;
    run = null;
    lastNew = r.new;
  }
  return out;
}

/**
 * Which old blocks to show as removed, and where, so a rendered diff reads like GitHub's rich diff and not like the line diff
 * behind it. A line diff keeps any line both versions share, so when a section is rewritten around a few surviving lines
 * (prose replaced by <details> wrapped around the same code blocks) the removals come out scattered between the new blocks.
 * Blocks are {s, e, tag, chain}: first and last source line, the element, and the containers it sits in ("DETAILS", "UL>LI>UL").
 *   - a new block whose lines are all unchanged, but which now sits in other containers than its old self, has moved:
 *     its old self is shown as removed and it counts as changed;
 *   - a removed block with a new block that took its place is shown right before that block (`pair`). That is the block
 *     it shares unchanged lines with (one block, edited), else the added block of the same kind that directly replaces it
 *     in the diff, else the one `similar` names ([[old index, new index]], by what they say);
 *     A block that only lost lines (its new self has no changed line of its own) is paired with what is left of it, which
 *     then counts as changed too (it is listed in `moved`);
 *   - the other removed blocks are grouped: those between two fixed points (an unchanged block that has not moved, or a
 *     pair) are shown together before the first new block after the earlier point: what went, then what came.
 *   -> {moved: [new index], groups: [{old: [old index], before: new index | -1, prev: new index | -1, afterNew, pair?: new index}]}
 */
export function removalPlan(rows, oldBlocks, newBlocks, similar = []) {
  const del = new Map(); // removed old line -> the new line it follows
  const added = new Set();
  const n2o = new Map();
  const o2n = new Map();
  const replacedBy = new Map(); // removed old line -> the added lines that directly follow its run of removals
  let lastNew = 0;
  let run = null; // the removals being read, and the additions right after them
  for (const r of rows) {
    if (r.type === 'meta') continue;
    if (r.type === 'del') {
      if (!run || run.adds.length) run = { adds: [] };
      del.set(r.old, lastNew); replacedBy.set(r.old, run.adds);
      continue;
    }
    if (r.type === 'hunk') { lastNew = Math.max(0, (r.newStart || 1) - 1); run = null; continue; }
    if (r.type === 'add') { added.add(r.new); if (run) run.adds.push(r.new); } else { n2o.set(r.new, r.old); o2n.set(r.old, r.new); run = null; }
    lastNew = r.new;
  }
  const oldAt = new Map(oldBlocks.map((b, i) => [b.s, i]));
  const blockOf = (n) => newBlocks.findIndex((b) => b.s <= n && n <= b.e);
  const moved = [];
  const movedOld = new Map(); // old index -> the new line it follows
  const fixed = newBlocks.map((b, i) => {
    for (let n = b.s; n <= b.e; n++) if (added.has(n)) return false;
    const j = n2o.has(b.s) && n2o.has(b.e) ? oldAt.get(n2o.get(b.s)) : undefined;
    const o = j === undefined ? null : oldBlocks[j];
    if (!o || o.e !== n2o.get(b.e) || o.e - o.s !== b.e - b.s || o.chain === b.chain) return true; // no old self to compare with: it stays
    for (let n = o.s; n <= o.e; n++) if (del.has(n)) return true;
    moved.push(i);
    movedOld.set(j, b.s - 1);
    return false;
  });
  const like = new Map(similar);
  const taken = new Set();
  const groups = [];
  let lastPair = -1;
  oldBlocks.forEach((b, j) => {
    let afterNew = movedOld.get(j);
    const wasMoved = afterNew !== undefined;
    let firstDel;
    if (!wasMoved) for (let n = b.s; n <= b.e && afterNew === undefined; n++) if (del.has(n)) { afterNew = del.get(n); firstDel = n; }
    if (afterNew === undefined) return;
    let pair = -1;
    if (!wasMoved) {
      for (let n = b.s; n <= b.e && pair < 0; n++) if (o2n.has(n)) { // one block, edited
        const i = blockOf(o2n.get(n));
        if (i < 0) continue;
        if (!fixed[i]) pair = i;
        else if (newBlocks[i].tag === b.tag && !taken.has(i)) { pair = i; moved.push(i); } // nothing was added to it: this block, less the lines that went
      }
      if (pair < 0) { // replaced in place: the k-th block removed in this run by the k-th block added right after it, if they are alike
        const adds = replacedBy.get(firstDel);
        const starts = [...new Set(adds.map(blockOf).filter((i) => i >= 0 && adds.includes(newBlocks[i].s)))];
        let k = 0;
        for (let m = j - 1; m >= 0 && replacedBy.get(oldBlocks[m].s) === adds && del.has(oldBlocks[m].s); m--) k++;
        const i = starts[k];
        if (i !== undefined && newBlocks[i].tag === b.tag && newBlocks[i].chain === b.chain) pair = i;
      }
      if (pair < 0 && like.has(j) && newBlocks[like.get(j)]?.tag === b.tag && !fixed[like.get(j)]) { // alike, and no unchanged block between the two
        const i = like.get(j);
        let f = newBlocks.findIndex((x) => x.e > afterNew); // the first new block after the place it was removed from
        if (f < 0) f = newBlocks.length;
        let clear = true;
        for (let m = Math.min(i, f); m < Math.max(i + 1, f) && clear; m++) clear = !fixed[m];
        if (clear) pair = i;
      }
      if (taken.has(pair)) pair = -1;
    }
    if (pair >= 0) {
      taken.add(pair);
      lastPair = Math.max(lastPair, pair);
      groups.push({ old: [j], before: pair, prev: pair - 1, afterNew, pair });
      return;
    }
    let at = lastPair; // the fixed point it follows: the last unchanged block before it, or the last pair
    for (let i = 0; i < newBlocks.length; i++) if (fixed[i] && i > at && newBlocks[i].e <= afterNew) at = i;
    // shown before the next block, passing those that are on the page after the fixed point but in the file before it (a
    // notebook draws a cell's output below its code, and the file holds it above): a removed cell goes after the cell above it
    let before = at + 1;
    while (at >= 0 && before < newBlocks.length && newBlocks[before].e < newBlocks[at].s) before++;
    const g = groups[groups.length - 1];
    if (g && g.pair === undefined && g.prev === at) g.old.push(j);
    else groups.push({ old: [j], before: before < newBlocks.length ? before : -1, prev: at, afterNew });
  });
  return { moved, groups };
}

/** The old file's line that line `n` of the new file was, where it is unchanged; null where it was added. */
export function newToOldLine(rows, n) {
  let o = 1; // the next old and new line
  let w = 1;
  for (const r of rows) {
    if (r.type === 'hunk') { if (r.newStart > n) break; o = r.oldStart; w = r.newStart; continue; }
    if (r.type === 'del') o++;
    else if (r.type === 'add') { if (w === n) return null; w++; } else if (r.type === 'ctx') { if (w === n) return o; o++; w++; }
  }
  return n - w + o; // between two hunks (or after the last): the lines kept their order
}

/** Old line number -> new line number for the unchanged (context) lines of a patch. */
export function oldToNewMap(rows) {
  const m = new Map();
  for (const r of rows) if (r.type === 'ctx') m.set(r.old, r.new);
  return m;
}

// ---------- word-level diff inside a changed paragraph ----------

/**
 * Word-level diff of an old and a new text, as change groups in reading order. Words are runs of letters/digits (with ' and -);
 * every other non-space character is its own token, so a changed comma shows up on its own. A group is
 *   {del: [s, e) in a | null, ins: [s, e) in b | null, at: offset in b where the removed words sit}.
 * Unchanged runs of fewer than `minGap` words between two changes are folded into them, so a sentence that was reworded
 * reads as one removal and one insertion (like GitHub's rich diff) instead of a scatter of single words.
 *   -> {groups, same: number of unchanged words}
 */
export function diffGroups(a, b, minGap = 1) {
  a = String(a); b = String(b);
  const toks = (s) => [...s.matchAll(/[\p{L}\p{N}_]+(?:['\u2019-][\p{L}\p{N}_]+)*|[^\s]/gu)].map((m) => ({ t: m[0], s: m.index, e: m.index + m[0].length }));
  const x = toks(a);
  const y = toks(b);
  const w = y.length + 1;
  const L = new Uint32Array((x.length + 1) * w); // LCS lengths of suffixes
  for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) L[i * w + j] = x[i].t === y[j].t ? L[(i + 1) * w + j + 1] + 1 : Math.max(L[(i + 1) * w + j], L[i * w + j + 1]);
  // ops: '=' pairs (i, j); otherwise a run of '-'/'+' tokens
  const runs = []; // {same: bool, i0, i1, j0, j1}: token index ranges [i0,i1) in x and [j0,j1) in y
  const push = (same, i0, i1, j0, j1) => {
    const last = runs[runs.length - 1];
    if (last && last.same === same) { last.i1 = i1; last.j1 = j1; } else runs.push({ same, i0, i1, j0, j1 });
  };
  let i = 0;
  let j = 0;
  let same = 0;
  while (i < x.length || j < y.length) {
    if (i < x.length && j < y.length && x[i].t === y[j].t) { push(true, i, i + 1, j, j + 1); i++; j++; same++; }
    else if (j >= y.length || (i < x.length && L[(i + 1) * w + j] >= L[i * w + j + 1])) { push(false, i, i + 1, j, j); i++; }
    else { push(false, i, i, j, j + 1); j++; }
  }
  // fold short unchanged runs that sit between two changes into those changes
  const merged = [];
  for (let k = 0; k < runs.length; k++) {
    const r = runs[k];
    const between = r.same && k > 0 && k < runs.length - 1 && r.i1 - r.i0 < minGap;
    const last = merged[merged.length - 1];
    if (between || (!r.same && last && !last.same)) { // a change (or a folded run) continues the previous change
      const lastC = merged[merged.length - 1];
      if (lastC && !lastC.same) { lastC.i1 = r.i1; lastC.j1 = r.j1; continue; }
    }
    merged.push({ ...(between ? { ...r, same: false } : r) });
  }
  const groups = [];
  for (const r of merged) {
    if (r.same) continue;
    const del = r.i1 > r.i0 ? [x[r.i0].s, x[r.i1 - 1].e] : null;
    const ins = r.j1 > r.j0 ? [y[r.j0].s, y[r.j1 - 1].e] : null;
    groups.push({ del, ins, at: ins ? ins[0] : r.j0 < y.length ? y[r.j0].s : b.length });
  }
  return { groups, same };
}

/** Changed character ranges: {del: ranges in a, add: ranges in b, same}. */
export function wordDiff(a, b) {
  const { groups, same } = diffGroups(a, b, 0);
  return { del: groups.filter((g) => g.del).map((g) => g.del), add: groups.filter((g) => g.ins).map((g) => g.ins), same };
}

// ---------- a code block edited in place ----------

/** What two lines of code still share, as the character ranges that differ, and the removed words with the place in the new
 * line where each used to be (with the space that set it apart, when nothing replaced it): {del, add, gone: [{at, text}]}
 * | null when they are not one line, edited. */
function lineMarks(x, y) {
  if (x.length + y.length > 4000) return null; // a minified line: word by word costs too much, and reads as nothing
  const { groups } = diffGroups(x, y, 0);
  const d = { del: groups.filter((g) => g.del).map((g) => g.del), add: groups.filter((g) => g.ins).map((g) => g.ins) };
  const rest = (s, ranges) => { let out = ''; let at = 0; for (const [p, q] of ranges) { out += s.slice(at, p); at = q; } return out + s.slice(at); };
  const solid = (s) => s.replace(/\s+/g, '').length;
  const kx = rest(x, d.del);
  const ky = rest(y, d.add);
  if (!/[\p{L}\p{N}]/u.test(kx) || solid(kx) < 0.2 * solid(x) || solid(ky) < 0.2 * solid(y)) return null; // brackets alone, or one word in a long line, are not "the same line"
  const gone = groups.filter((g) => g.del).map((g) => {
    const [p, q] = g.del;
    if (g.ins) return { at: g.at, text: x.slice(p, q) };
    return g.at >= y.length ? { at: g.at, text: /\s*$/.exec(x.slice(0, p))[0] + x.slice(p, q) } : { at: g.at, text: x.slice(p, q) + /^\s*/.exec(x.slice(q))[0] };
  });
  return { del: d.del, add: d.add, gone };
}

/**
 * A code block that was edited, as one line diff of its old and new lines, so it can be drawn once and not as a red copy above a
 * green one: [{type: 'ctx' | 'del' | 'add', old: index | null, new: index | null, marks?: [[s, e)]}], the removed lines of a
 * change before the lines that replaced them. Where the k-th removed and the k-th added line of a change are still one line,
 * edited, `marks` are the characters of each that differ (possibly none: only its spacing changed). When words differ, the
 * two are also tied together so they can be drawn as one line: the removed line has `by` (the new line's index), the added
 * line `of` (the old line's index) and `gone`: [{at, text}], the removed words and where in the new line they were.
 *   -> null when it is not one block, edited: the code is the same, or nothing of it survived (a rewrite: no line that says
 *      something is unchanged, and no line was only edited), or it is too large to compare.
 */
export function codeDiff(a, b) {
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const ma = a.slice(head, a.length - tail);
  const mb = b.slice(head, b.length - tail);
  if (!ma.length && !mb.length) return null;
  if (ma.length * mb.length > 250000) return null; // lineDiff gives up there, and "all of it went, all of it came" is two blocks
  const ops = [];
  let i = 0;
  let j = 0;
  let edited = false;
  let run = null;
  const flush = () => {
    if (!run) return;
    for (let k = 0; k < run.del.length && k < run.add.length; k++) {
      const m = lineMarks(a[run.del[k].old], b[run.add[k].new]);
      if (!m) continue;
      edited = true;
      run.del[k].marks = m.del;
      run.add[k].marks = m.add;
      if (m.del.length || m.add.length) { run.del[k].by = run.add[k].new; run.add[k].of = run.del[k].old; run.add[k].gone = m.gone; }
    }
    ops.push(...run.del, ...run.add);
    run = null;
  };
  for (; i < head; i++, j++) ops.push({ type: 'ctx', old: i, new: j });
  for (const o of lineDiff(ma, mb)) {
    if (o.type === 'ctx') { flush(); ops.push({ type: 'ctx', old: i++, new: j++ }); continue; }
    run ||= { del: [], add: [] };
    if (o.type === 'del') run.del.push({ type: 'del', old: i++, new: null });
    else run.add.push({ type: 'add', old: null, new: j++ });
  }
  flush();
  for (let k = 0; k < tail; k++) ops.push({ type: 'ctx', old: i++, new: j++ });
  return edited || ops.some((o) => o.type === 'ctx' && a[o.old].trim()) ? ops : null;
}

// ---------- a link whose target changed ----------

const URL_DELIM = /^[/.?#=&:;,+~-]$/;
/**
 * What changed between two URLs, by segment (the runs between / . ? # = & and the like), as parts in reading order:
 * [{k: '=' | '-' | '+', t}]. The '=' and '-' parts rebuild a; the '=' and '+' parts rebuild b. Separators left in common
 * between two changes are folded into them, so two unrelated URLs read as one removal and one insertion.
 */
export function urlDiff(a, b) {
  a = String(a); b = String(b);
  const tok = (s) => s.match(/[^/.?#=&:;,+~-]+|[\s\S]/g) || [];
  const x = tok(a);
  const y = tok(b);
  let p = 0;
  while (p < x.length && p < y.length && x[p] === y[p]) p++;
  let q = 0;
  while (q < x.length - p && q < y.length - p && x[x.length - 1 - q] === y[y.length - 1 - q]) q++;
  const xm = x.slice(p, x.length - q);
  const ym = y.slice(p, y.length - q);
  const runs = []; // {same, xs: [tokens], ys: [tokens]}
  const push = (same, xt, yt) => {
    const last = runs[runs.length - 1];
    if (last && last.same === same) { if (xt !== null) last.xs.push(xt); if (yt !== null) last.ys.push(yt); } else runs.push({ same, xs: xt === null ? [] : [xt], ys: yt === null ? [] : [yt] });
  };
  if (xm.length * ym.length > 40000) { // a long middle: one removal and one insertion, without the table
    if (xm.length || ym.length) runs.push({ same: false, xs: xm, ys: ym });
  } else {
    const w = ym.length + 1;
    const L = new Uint16Array((xm.length + 1) * w);
    for (let i = xm.length - 1; i >= 0; i--) for (let j = ym.length - 1; j >= 0; j--) L[i * w + j] = xm[i] === ym[j] ? L[(i + 1) * w + j + 1] + 1 : Math.max(L[(i + 1) * w + j], L[i * w + j + 1]);
    let i = 0;
    let j = 0;
    while (i < xm.length || j < ym.length) {
      if (i < xm.length && j < ym.length && xm[i] === ym[j]) { push(true, xm[i++], ym[j++]); }
      else if (j >= ym.length || (i < xm.length && L[(i + 1) * w + j] >= L[i * w + j + 1])) push(false, xm[i++], null);
      else push(false, null, ym[j++]);
    }
  }
  // separators alone in common between two changes belong to the change
  const merged = [];
  for (let k = 0; k < runs.length; k++) {
    const r = runs[k];
    const fold = r.same && k > 0 && k < runs.length - 1 && r.xs.every((t) => URL_DELIM.test(t));
    const last = merged[merged.length - 1];
    if ((fold || !r.same) && last && !last.same) { last.xs.push(...r.xs); last.ys.push(...r.ys); continue; }
    merged.push(fold ? { same: false, xs: [...r.xs], ys: [...r.ys] } : { same: r.same, xs: [...r.xs], ys: [...r.ys] });
  }
  const parts = [];
  const add = (k, t) => { if (!t) return; const last = parts[parts.length - 1]; if (last && last.k === k) last.t += t; else parts.push({ k, t }); };
  add('=', x.slice(0, p).join(''));
  for (const r of merged) {
    if (r.same) add('=', r.xs.join(''));
    else { add('-', r.xs.join('')); add('+', r.ys.join('')); }
  }
  add('=', x.slice(x.length - q).join(''));
  return parts;
}

/**
 * The links of a new block whose target changed against the old block it replaced. Links pair by their text (in order, when the
 * same text is linked twice). oldLinks, newLinks: [{text, href}]; oldText: the old block's text.
 *   -> [{i: index in newLinks, old: the old href}] for a link that now goes elsewhere, and {i, old: null} for a link put around
 *      words that were already there. A link on words that are themselves new is left to the word diff.
 */
export function linkChanges(oldLinks, newLinks, oldText = '') {
  const norm = (s) => String(s).replace(/\s+/g, ' ').trim();
  const used = new Set();
  const out = [];
  const before = norm(oldText);
  newLinks.forEach((n, i) => {
    const t = norm(n.text);
    const j = oldLinks.findIndex((o, k) => !used.has(k) && norm(o.text) === t);
    if (j >= 0) { used.add(j); if (oldLinks[j].href !== n.href) out.push({ i, old: oldLinks[j].href }); return; }
    if (t && before.includes(t)) out.push({ i, old: null });
  });
  return out;
}

// ---------- an image that changed ----------

/**
 * The images of a block that changed address, against the same block before: [{i, old}] (i: index in newImgs; old: index in
 * oldImgs, or null for an image the block did not have). Images are [{alt, src}] in page order. An image is the same one when
 * its alt text is (the first unused with that alt), else the one at the same place among the rest. An image whose address is
 * the same is not listed here: whether its file changed is for the caller, who has the PR's files.
 */
export function imageChanges(oldImgs, newImgs) {
  const used = new Set();
  const pair = new Map();
  newImgs.forEach((n, i) => {
    if (!n.alt) return;
    const j = oldImgs.findIndex((o, k) => !used.has(k) && o.alt === n.alt);
    if (j >= 0) { used.add(j); pair.set(i, j); }
  });
  const restOld = oldImgs.map((_, k) => k).filter((k) => !used.has(k));
  const restNew = newImgs.map((_, i) => i).filter((i) => !pair.has(i));
  restNew.forEach((i, k) => { if (k < restOld.length) pair.set(i, restOld[k]); });
  const out = [];
  newImgs.forEach((n, i) => {
    const j = pair.has(i) ? pair.get(i) : null;
    if (j === null) out.push({ i, old: null });
    else if (oldImgs[j].src !== n.src) out.push({ i, old: j });
  });
  return out;
}

/**
 * How two images differ, pixel by pixel: RGBA arrays of the same size (the old one drawn at the new one's size). A pixel has
 * changed when a channel moved by more than `tol` (re-encoding and scaling blur edges by a few levels). -> {changed, total}
 */
export function pixelDiff(a, b, tol = 24) {
  let changed = 0;
  const total = Math.min(a.length, b.length) / 4;
  for (let p = 0; p < total * 4; p += 4) {
    if (Math.abs(a[p] - b[p]) > tol || Math.abs(a[p + 1] - b[p + 1]) > tol || Math.abs(a[p + 2] - b[p + 2]) > tol || Math.abs(a[p + 3] - b[p + 3]) > tol) changed++;
  }
  return { changed, total };
}

// ---------- synced margin: text position -> margin position ----------

/**
 * Margin offset for a text position d. pts = [{d, m}] sorted by d (text position of a thread's anchor, margin position of
 * its card): linear between neighbours, 1:1 before the first and after the last. Never decreases, so it can be inverted.
 */
export function mapPosition(pts, d) {
  if (!pts.length) return d;
  if (d <= pts[0].d) return pts[0].m + (d - pts[0].d);
  for (let i = 1; i < pts.length; i++) {
    if (d <= pts[i].d) {
      const a = pts[i - 1];
      const b = pts[i];
      return b.d === a.d ? b.m : a.m + ((d - a.d) * (b.m - a.m)) / (b.d - a.d);
    }
  }
  const z = pts[pts.length - 1];
  return z.m + (d - z.d);
}

/**
 * Several threads on the same text, or on lines close together, are far taller than that text: a map through their real
 * positions has a step there, and the margin would jump past cards that are then never on screen. Give every card room to
 * pass at a readable speed instead: the text positions are moved apart until no stretch is steeper than `maxSlope`, by as
 * little as that takes and to both sides alike (the first card of a pile comes up a little before its text reaches the
 * focus line, the last a little after), inside [lo, hi] (the file). A file too short for that gets the gentlest slope that fits.
 * pts: [{d, m}] in order of m -> the same, with new d.
 */
export function spreadPositions(pts, maxSlope, lo, hi) {
  const n = pts.length;
  if (n < 2) return pts.map((p) => ({ ...p }));
  const slope = Math.max(maxSlope, (pts[n - 1].m - pts[0].m) / Math.max(1, hi - lo));
  const room = (i) => (pts[i].m - pts[i - 1].m) / slope; // the text there must be between card i-1 and card i
  const late = [pts[0].d]; // every card at its text or after it
  for (let i = 1; i < n; i++) late[i] = Math.max(pts[i].d, late[i - 1] + room(i));
  const early = []; // every card at its text or before it
  early[n - 1] = pts[n - 1].d;
  for (let i = n - 2; i >= 0; i--) early[i] = Math.min(pts[i].d, early[i + 1] - room(i + 1));
  const d = late.map((x, i) => (x + early[i]) / 2); // half-way between the two is as far apart, and nearest the text
  d[n - 1] = Math.min(d[n - 1], Math.max(hi, pts[n - 1].d));
  for (let i = n - 2; i >= 0; i--) d[i] = Math.min(d[i], d[i + 1] - room(i + 1));
  d[0] = Math.max(d[0], Math.min(lo, pts[0].d));
  for (let i = 1; i < n; i++) d[i] = Math.max(d[i], d[i - 1] + room(i));
  return pts.map((p, i) => ({ ...p, d: d[i] }));
}

/** How many margin pixels one pixel of text is worth at d (never 0, so the wheel can always move). */
export const positionSlope = (pts, d) => Math.max(0.05, mapPosition(pts, d + 1) - mapPosition(pts, d));

// ---------- Load-PR autocomplete (pure; the server only supplies candidate PRs) ----------

/**
 * Classify what is typed in the Load PR box, however far along it is.
 *   {kind:'number', number}                     "12", "#12"
 *   {kind:'repo', owner, repo, number}   "o/r", "o/r#1", "o/r/pull/1", "https://github.com/o/r/pull/1"; repo may be a prefix ('' while typing "o/"); number '' until typed
 *   {kind:'name', repo, number}                 "rico#11": a repo name without its owner
 *   {kind:'text', text}                         anything else: words matched against titles and repo names
 */
export function parseSuggestQuery(input) {
  let s = String(input || '').trim();
  if (!s) return { kind: 'empty' };
  s = s.replace(/^(?:https?:\/\/)?(?:www\.)?github\.com\//i, '').replace(/[?#].*$/, (m) => (/^#\d*$/.test(m) ? m : '')); // a pasted URL, minus ?query and #fragment noise
  let m = /^#?(\d+)$/.exec(s);
  if (m) return { kind: 'number', number: m[1] };
  m = /^([\w.-]+)\/([\w.-]*?)(?:\/pulls?|\/pull\/(\d*)(?:\/(?:files|commits|checks))?|#(\d*))?\/?$/.exec(s);
  if (m && !/^\.+$/.test(m[1]) && !/^\.+$/.test(m[2])) {
    const number = m[3] ?? m[4] ?? '';
    return { kind: 'repo', owner: m[1], repo: m[2], number };
  }
  m = /^([\w.-]+)#(\d*)$/.exec(s);
  if (m) return { kind: 'name', repo: m[1], number: m[2] };
  return { kind: 'text', text: s };
}

const lc = (x) => String(x || '').toLowerCase();
const key = (p) => `${lc(p.owner)}/${lc(p.repo)}#${p.number}`;

/** Score one candidate against a parsed query; 0 means "does not match". */
function scoreOne(q, p) {
  const owner = lc(p.owner);
  const repo = lc(p.repo);
  const num = String(p.number);
  let s = 1;
  const field = (want, have, exactPts, prefixPts) => { // want/have lowercase; null = reject
    if (!want) return 0;
    if (have === want) return exactPts;
    if (have.startsWith(want)) return prefixPts;
    return null;
  };
  const numberPts = (want) => {
    if (want === '') return 0;
    if (num === want) return 100;
    return num.startsWith(want) ? 30 : null;
  };
  const add = (n) => { if (n == null || s === 0) s = 0; else s += n; };
  if (q.kind === 'number') add(numberPts(q.number));
  else if (q.kind === 'repo') {
    add(field(lc(q.owner), owner, 30, 15));
    add(field(lc(q.repo), repo, 30, 15));
    add(numberPts(q.number));
  } else if (q.kind === 'name') {
    add(field(lc(q.repo), repo, 40, 20));
    add(numberPts(q.number));
  } else if (q.kind === 'text') {
    const hay = `${lc(p.title)} ${owner}/${repo} ${lc(p.author)}`;
    for (const w of lc(q.text).split(/\s+/).filter(Boolean)) {
      if (!hay.includes(w)) { s = 0; break; }
      s += new RegExp('(^|[^a-z0-9])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(hay) ? 10 : 4; // a word start beats a substring
    }
  }
  return s;
}

/**
 * Merge candidates from several sources and rank them for the typed text.
 *   sources: [{items: [{owner, repo, number, title?, state?, draft?, merged?, author?, updatedAt?}], boost}] (boost: how much the source is trusted: recent history > involves-me > search)
 * A PR present in several sources is shown once with the richest data. A number alone ("12") is ambiguous, so every
 * repo's #12 is listed (best first, by source then recency) instead of guessing one. Returns [{...pr, score, direct?}].
 */
export function rankSuggestions(input, sources, now = Date.now(), limit = 8) {
  const q = parseSuggestQuery(input);
  const merged = new Map();
  for (const { items, boost = 0 } of sources) {
    items.forEach((it, i) => {
      const k = key(it);
      const cur = merged.get(k);
      const b = boost - Math.min(i, 10) * 0.5; // earlier in its source (more recent) is slightly better
      if (!cur) merged.set(k, { ...it, _b: b });
      else {
        for (const f of Object.keys(it)) if (it[f] != null && (cur[f] == null || cur[f] === '')) cur[f] = it[f]; // fill gaps with the richer record
        if (b > cur._b) cur._b = b;
      }
    });
  }
  const out = [];
  for (const p of merged.values()) {
    const base = q.kind === 'empty' ? 1 : scoreOne(q, p);
    if (!base) continue;
    const t = p.updatedAt ? Date.parse(p.updatedAt) : NaN;
    const days = Number.isNaN(t) ? 365 : Math.max(0, (now - t) / 864e5);
    const { _b, ...rest } = p;
    out.push({ ...rest, score: base + _b + 10 / (1 + days / 7) });
  }
  // a fully typed reference is always offered, even for a PR no source returned (private repo, or too old to be listed)
  const direct = q.kind === 'repo' && q.number !== '' && q.repo ? { owner: q.owner, repo: q.repo, number: Number(q.number), direct: true } : null;
  if (direct && !out.some((p) => key(p) === key(direct))) out.push({ ...direct, score: 1000 });
  else if (direct) out.find((p) => key(p) === key(direct)).score += 1000;
  out.sort((a, b) => b.score - a.score || (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0));
  return out.slice(0, limit);
}

/** "3h", "2d", "5mo": the short age GitHub lists show. */
export function shortAge(iso, now = Date.now()) {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  const m = Math.max(0, (now - t) / 6e4);
  if (m < 1) return 'now';
  if (m < 60) return Math.floor(m) + 'm';
  if (m < 1440) return Math.floor(m / 60) + 'h';
  if (m < 43200) return Math.floor(m / 1440) + 'd';
  if (m < 525600) return Math.floor(m / 43200) + 'mo';
  return Math.floor(m / 525600) + 'y';
}

/**
 * What the server should look up for this input, so most keystrokes need no request at all.
 * `known`: PRs already at hand (recent, the viewer's pool). For "name#47" they say which owners have a repo of that name,
 * so the exact PR can be fetched however old it is; the viewer's own account is always tried too (server side).
 */
export function suggestLookup(input, known = []) {
  const q = parseSuggestQuery(input);
  if (q.kind === 'name' && q.number !== '') {
    const want = lc(q.repo);
    const score = new Map(); // owner -> rank: an exact repo-name match first, then a prefix match, then how often the owner shows up
    for (const p of known) {
      const o = lc(p.owner);
      if (!o) continue;
      const r = lc(p.repo);
      const pts = (r === want ? 1000 : r.startsWith(want) ? 100 : 0) + 1;
      score.set(o, Math.max(score.get(o) || 0, 0) + pts);
    }
    const owners = [...score.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([o]) => o);
    return { name: q.repo, number: q.number, owners: owners.join(',') };
  }
  if (q.kind === 'repo' && q.repo) return { repo: `${q.owner}/${q.repo}`, text: '', number: q.number };
  if (q.kind === 'repo' && q.owner) return { owner: q.owner, text: q.repo };
  if (q.kind === 'text') return { text: q.text };
  return null; // empty, number-only, "name#n": the cached pool of the viewer's PRs is enough
}

// ---------- the review receipt ----------

export const VERDICT_TEXT = { ok: 'looks right', changes: 'needs changes' };
const NOT_REVIEWED = 'not reviewed';

/**
 * A short, visible markdown section for the review body that says what this review covered, and only what is true: the verdicts
 * given, the files viewed, the steps never opened, the questions answered, and the changed files Rico does not show. No hidden
 * comments (Rico's own "Not shown on the page" flow would rightly flag them). The line formats are fixed, so an agent can parse them:
 *   **Reviewed with Rico** (head abc1234, Spec Kit flow)
 *   - Spec: looks right
 *   - Plan: needs changes
 *   - Tasks: not reviewed
 *   - Files viewed: 3 of 5
 *   - Never opened: Research, Tasks
 *   - Open questions: 3 answered, 1 open
 *   - Not shown in Rico: 2 other files (contracts/api.yaml, src/x.ts)
 * steps: the flow's steps; verdicts: {stepId: 'ok' | 'changes'}; viewed: Set of paths; questions: [{state: 'open' | 'answered' | 'settled'}];
 * allFiles: every changed file ({filename, status}); meta: {head, flowName, opened: Set of step ids, reviewable: Set of paths shown in Rico}.
 * Returns '' when there is nothing true to say (no steps).
 */
export function buildReceipt(steps, verdicts = {}, viewed = new Set(), questions = [], allFiles = [], meta = {}) {
  const own = (steps || []).filter((s) => !s.ref);
  if (!own.length) return '';
  const name = (s) => (s.source === 'plain' && s.path ? s.path : s.sub && s.kind !== 'list' ? `${s.label} · ${s.sub}` : s.label); // a list step's `sub` is its count
  const verdict = (s) => VERDICT_TEXT[verdicts[s.id]] || NOT_REVIEWED;
  const head = meta.head ? `head ${String(meta.head).slice(0, 7)}${meta.flowName ? `, ${meta.flowName} flow` : ''}` : meta.flowName ? `${meta.flowName} flow` : '';
  const lines = [`**Reviewed with Rico**${head ? ` (${head})` : ''}`];
  const MAX = 12;
  const given = own.filter((s) => verdicts[s.id]).length;
  if (!given && own.length > 3) lines.push(`- No verdicts given (${own.length} steps)`); // nothing to list: say so in one line
  else for (const s of own.slice(0, MAX)) lines.push(`- ${name(s)}: ${verdict(s)}`);
  if (given && own.length > MAX) lines.push(`- and ${own.length - MAX} more steps (${own.slice(MAX).filter((s) => !verdicts[s.id]).length} not reviewed)`);
  const paths = [...new Set(own.filter((s) => s.path).map((s) => s.path))];
  if (paths.length) lines.push(`- Files viewed: ${paths.filter((p) => viewed.has(p)).length} of ${paths.length}`);
  if (meta.opened) {
    const never = own.filter((s) => !meta.opened.has(s.id)).map(name);
    if (!given && own.length > 3) { if (never.length) lines.push(`- Never opened: ${never.length} of ${own.length} steps`); }
    else if (never.length === own.length && own.length > 1) lines.push(`- Never opened: all ${own.length} steps`);
    else if (never.length) lines.push(`- Never opened: ${never.slice(0, MAX).join(', ')}${never.length > MAX ? ', …' : ''}`);
  }
  if (questions.length) {
    const n = (st) => questions.filter((q) => q.state === st).length;
    lines.push(`- Open questions: ${[`${n('answered')} answered`, n('settled') ? `${n('settled')} settled` : '', `${n('open')} open`].filter(Boolean).join(', ')}`);
  }
  const shownPaths = meta.reviewable || new Set((steps || []).map((s) => s.path).filter(Boolean));
  const outside = (allFiles || []).filter((f) => f.status !== 'removed' && !shownPaths.has(f.filename)).map((f) => f.filename);
  if (outside.length) lines.push(`- Not shown in Rico: ${outside.length} other file${outside.length === 1 ? '' : 's'} (${outside.slice(0, 3).join(', ')}${outside.length > 3 ? ', …' : ''})`);
  return lines.join('\n');
}

/** Agent signals found in the pull request's own data: branch name, commit trailers, who opened it. Never says "human-written". -> {found: [string], link} */
export function agentSignals(pr) {
  const found = [];
  let link = '';
  if (!pr || pr.kind === 'commit') return { found, link };
  if (/^(claude|copilot|codex|cursor|devin|aider|openhands|jules)[/_-]/i.test(pr.headRef || '')) found.push(`branch ${pr.headRef}`);
  if (pr.authorType === 'Bot') found.push(`opened by the bot ${pr.author}`);
  const commits = pr.commitList || [];
  const helper = (c) => (c.trailers || []).some((t) => /^(Co-Authored-By|Assisted-by|Generated-by)$/.test(t.key) && /claude|copilot|codex|cursor|gemini|devin|aider|anthropic|openai|\bai\b|bot/i.test(t.value));
  const n = commits.filter(helper).length;
  if (n) found.push(`${n} of ${commits.length} commits co-authored by an AI tool`);
  const botCommits = commits.filter((c) => c.authorType === 'Bot').length;
  if (botCommits) found.push(`${botCommits} of ${commits.length} commits made by a bot`);
  for (const c of commits) for (const t of c.trailers || []) if (!link && /-Session$/i.test(t.key) && /^https:\/\/\S+$/.test(t.value)) link = t.value;
  return { found, link };
}
