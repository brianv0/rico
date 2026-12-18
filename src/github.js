// The GitHub half of Rico, shared by the local Node server and the Cloudflare Worker.
// Web-standard APIs only (fetch, Uint8Array): no Node built-ins, so it runs in both.
import { parsePrRef, parseCommitRef, parseBranchRef, isBranchName, positionLine, parseTrailers, splitDiff } from '../public/lib.js';
import { isDocument } from '../public/formats.js';
import { fetchIcon } from './icon.js';

// '.' and '..' as owner/repo would normalise away in the API path (fetch collapses dot segments),
// letting a crafted ref escape the /repos/{owner}/{repo}/ prefix.
const NAME_RE = /^(?!\.+$)[\w.-]+$/;
const SHA_RE = /^[0-9a-f]{7,40}$/i;
const IMG = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', avif: 'image/avif', bmp: 'image/bmp', ico: 'image/x-icon' };

export class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

const compact = (c) => ({
  id: c.id,
  replyTo: c.in_reply_to_id ?? null,
  path: c.path,
  line: c.line ?? null,
  originalLine: c.original_line ?? null,
  startLine: c.start_line ?? null,
  originalStartLine: c.original_start_line ?? null,
  side: c.side || 'RIGHT',
  startSide: c.start_side || null, // a range made on github.com can start on the other side of the diff
  // A comment on the file, not on lines. GitHub reports such a thread at line 1 (REST and GraphQL), so only subject_type tells.
  fileLevel: c.subject_type === 'file',
  user: c.user?.login || 'ghost',
  bot: c.user?.type === 'Bot' || /\[bot\]$/.test(c.user?.login || ''),
  commit: c.commit_id || null,
  originalCommit: c.original_commit_id || null,
  body: c.body || '',
  createdAt: c.created_at,
  url: c.html_url,
  avatar: c.user?.avatar_url || null,
  assoc: c.author_association || null,
  nodeId: c.node_id || null,
  updatedAt: c.updated_at || c.created_at || null,
  reactions: restReactions(c.reactions),
});

// GitHub's reaction names: REST uses '+1', GraphQL uses THUMBS_UP.
/** The most documents /api/tree lists (a sidebar of more is not read; the reader filters). */
export const TREE_MAX = 5000;
export const REACTIONS = { '+1': 'THUMBS_UP', '-1': 'THUMBS_DOWN', laugh: 'LAUGH', hooray: 'HOORAY', confused: 'CONFUSED', heart: 'HEART', rocket: 'ROCKET', eyes: 'EYES' };
const REACTION_REST = Object.fromEntries(Object.entries(REACTIONS).map(([k, v]) => [v, k]));
function restReactions(r) {
  if (!r) return [];
  return Object.keys(REACTIONS).filter((k) => r[k] > 0).map((k) => ({ content: k, count: r[k], mine: false }));
}

const compactIssue = (c) => ({
  id: c.id,
  user: c.user?.login || 'ghost',
  body: c.body || '',
  createdAt: c.created_at,
  updatedAt: c.updated_at || c.created_at,
  url: c.html_url,
  avatar: c.user?.avatar_url || null,
  assoc: c.author_association || null,
  nodeId: c.node_id || null,
  reactions: restReactions(c.reactions),
});

const PENDING_Q = `query($owner:String!,$repo:String!,$number:Int!){
  repository(owner:$owner,name:$repo){pullRequest(number:$number){id reviews(first:5,states:PENDING){nodes{id databaseId viewerDidAuthor}}}}}`;

const THREADS_Q = `query($owner:String!,$repo:String!,$number:Int!,$after:String){
  viewer{login}
  repository(owner:$owner,name:$repo){pullRequest(number:$number){
    id
    reviews(first:5,states:PENDING){nodes{id databaseId viewerDidAuthor}}
    reviewThreads(first:100,after:$after){pageInfo{hasNextPage endCursor}
      nodes{id path line originalLine startLine originalStartLine diffSide startDiffSide subjectType isResolved isOutdated viewerCanResolve viewerCanUnresolve viewerCanReply
        comments(first:100){nodes{id databaseId state lastEditedAt body createdAt updatedAt url authorAssociation author{login avatarUrl} replyTo{databaseId} viewerCanUpdate viewerCanDelete viewerCanReact reactionGroups{content viewerHasReacted reactors{totalCount}}}}}}
  }}}`;

// Which files the viewer has ticked as "viewed" (GitHub keeps this per user and PR, and clears it when a file changes).
// Kept apart from the thread query on purpose: if GitHub's schema differs from what we expect, only this feature goes quiet.
const VIEWED_Q = `query($owner:String!,$repo:String!,$number:Int!,$after:String){
  repository(owner:$owner,name:$repo){pullRequest(number:$number){id files(first:100,after:$after){pageInfo{hasNextPage endCursor} nodes{path viewerViewedState}}}}}`;

const COMMIT_CAPS_Q = `query($owner:String!,$repo:String!,$oid:GitObjectID!,$after:String){
  viewer{login}
  repository(owner:$owner,name:$repo){object(oid:$oid){... on Commit{comments(first:100,after:$after){pageInfo{hasNextPage endCursor}
    nodes{databaseId lastEditedAt viewerCanUpdate viewerCanDelete reactionGroups{content viewerHasReacted reactors{totalCount}}}}}}}}`;

const PR_FIELDS = '... on PullRequest{number title state isDraft updatedAt author{login} repository{nameWithOwner}}';
const PR_ONE_Q = `query($owner:String!,$repo:String!,$number:Int!){repository(owner:$owner,name:$repo){pullRequest(number:$number){number title state isDraft updatedAt author{login} repository{nameWithOwner}}}}`;

/** A GraphQL search string may carry user text: keep words, '#', '/', '.', '-' and drop qualifier syntax (':', quotes). */
const searchText = (t) => String(t || '').replace(/[^\w .#/-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);

const prItem = (n) => {
  const [owner, repo] = (n.repository?.nameWithOwner || '').split('/');
  return { owner, repo, number: n.number, title: n.title, state: n.state, draft: !!n.isDraft, author: n.author?.login || null, updatedAt: n.updatedAt };
};

/**
 * @param {{ getToken: () => string, apiUrl?: string, readOnly?: boolean }} opts  readOnly: preview mode, never use the token's own permissions or pending reviews.  getToken may throw an HttpError(401) when signed out.
 */
export function createGithub({ getToken, apiUrl = 'https://api.github.com', readOnly = false }) {
  const API = apiUrl.replace(/\/$/, '');

  async function gh(apiPath, { method = 'GET', body, accept, binary = false, etag, raw = false } = {}) {
    const res = await fetch(API + apiPath, {
      method,
      headers: {
        ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}), // no token: anonymous (preview) requests
        Accept: accept || 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'rico',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(etag ? { 'If-None-Match': etag } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (raw && res.status === 304) return { status: 304, etag, text: '' };
    const buf = binary && res.ok ? new Uint8Array(await res.arrayBuffer()) : null;
    const text = binary && res.ok ? '' : await res.text();
    if (!res.ok) {
      let msg = text;
      try {
        const j = JSON.parse(text);
        msg = j.message || msg;
        if (j.errors) msg += ' ' + JSON.stringify(j.errors);
      } catch {
        /* not json */
      }
      const keep = [401, 403, 404, 422].includes(res.status);
      throw new HttpError(keep ? res.status : 502, `GitHub: ${msg}`);
    }
    if (raw) return { status: res.status, etag: res.headers.get('ETag') || '', text };
    return binary ? buf : text;
  }
  async function gql(query, variables) {
    const out = JSON.parse(await gh('/graphql', { method: 'POST', body: { query, variables } }));
    if (out.errors?.length) { // GraphQL reports refusals in the body, not the status
      const msg = out.errors.map((e) => e.message).join('; ');
      throw new HttpError(/not accessible|forbidden|permission|locked/i.test(msg) ? 403 : 422, 'GitHub: ' + msg);
    }
    return out.data;
  }
  /** GraphQL where some parts may be missing (a repo that does not exist): keep the data that resolved. */
  async function gqlPartial(query, variables) {
    const out = JSON.parse(await gh('/graphql', { method: 'POST', body: { query, variables } }));
    if (!out.data) throw new HttpError(422, 'GitHub: ' + (out.errors || []).map((e) => e.message).join('; '));
    return out.data;
  }
  const ghJson = async (p, o) => JSON.parse(await gh(p, o));

  function repoParams(q) {
    const owner = q.get('owner');
    const repo = q.get('repo');
    if (!NAME_RE.test(owner || '') || !NAME_RE.test(repo || '')) throw new HttpError(400, 'bad owner/repo');
    return { owner, repo };
  }

  async function apiMe() {
    const u = await ghJson('/user');
    return { login: u.login, avatar: u.avatar_url || null };
  }

  async function pages(p) {
    const all = [];
    for (let page = 1; page <= 30; page++) {
      const batch = await ghJson(`${p}${p.includes('?') ? '&' : '?'}per_page=100&page=${page}`);
      all.push(...batch);
      if (batch.length < 100) break;
    }
    return all;
  }

  /** Review threads, the viewer's pending review and per-comment permissions, via GraphQL (null when unavailable). */
  async function graph(owner, repo, number) {
    if (readOnly || !getToken()) return null;
    try {
      const threads = [];
      let pending = null;
      let viewer = null;
      let prId = null;
      let after = null;
      for (let i = 0; i < 5; i++) {
        const d = await gql(THREADS_Q, { owner, repo, number, after });
        const pr = d.repository.pullRequest;
        viewer = d.viewer.login;
        prId = pr.id;
        pending = pending || pr.reviews.nodes.find((r) => r.viewerDidAuthor) || null;
        threads.push(...pr.reviewThreads.nodes);
        if (!pr.reviewThreads.pageInfo.hasNextPage) break;
        after = pr.reviewThreads.pageInfo.endCursor;
      }
      return { viewer, prId, pending, threads };
    } catch {
      return null; // GraphQL blocked or unavailable: fall back to what REST can tell us
    }
  }

  /**
   * Candidate PRs for the Load PR box's autocomplete, from one GraphQL request. The browser ranks and merges them.
   *   (nothing)            the viewer's own PRs (involves:@me) and those waiting for their review: the pool most typing is matched against
   *   repo=o/r [&text=]    PRs of that repo; with number=N also that exact PR, whatever its age
   *   owner=o [&text=]     PRs in repos of that user or org
   *   text=…               PRs whose title matches, anywhere
   */
  async function apiSuggest(q) {
    if (readOnly || !getToken()) throw new HttpError(401, 'Sign in with GitHub to search pull requests.');
    const name = q.get('name');
    if (name) { // "formwork#47": that PR in the viewer's own repo of that name, and in each candidate owner's
      const number = Number(q.get('number'));
      const owners = String(q.get('owners') || '').split(',').filter(Boolean).slice(0, 4);
      if (!NAME_RE.test(name) || !(number > 0) || !owners.every((o) => NAME_RE.test(o))) throw new HttpError(400, 'bad name lookup');
      const pr = `pullRequest(number:$n){number title state isDraft updatedAt author{login} repository{nameWithOwner}}`;
      const body = [`me:viewer{repository(name:$name){${pr}}}`, ...owners.map((_, i) => `o${i}:repository(owner:$o${i},name:$name){${pr}}`)].join(' ');
      const decl = ['$name:String!', '$n:Int!', ...owners.map((_, i) => `$o${i}:String!`)].join(',');
      const d = await gqlPartial(`query(${decl}){${body}}`, { name, n: number, ...Object.fromEntries(owners.map((o, i) => ['o' + i, o])) });
      const seen = new Set();
      const items = [];
      for (const v of Object.values(d)) {
        const n = (v?.repository || v)?.pullRequest;
        if (n && !seen.has(n.repository.nameWithOwner)) { seen.add(n.repository.nameWithOwner); items.push(prItem(n)); }
      }
      return { items };
    }
    const text = searchText(q.get('text'));
    const repo = q.get('repo');
    const owner = q.get('owner');
    const sort = 'sort:updated-desc';
    const needs = q.get('needs') === 'review'; // the start page: open PRs that may be waiting on the viewer
    let queries;
    if (needs) { // review requests of the viewer (direct: 60 days, via a team: 14), then their own recent PRs as a fallback
      const since = (days) => new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
      const base = 'is:pr is:open archived:false draft:false';
      queries = [`${base} user-review-requested:@me updated:>=${since(60)} ${sort}`, `${base} review-requested:@me -user-review-requested:@me updated:>=${since(14)} ${sort}`, `is:pr is:open archived:false involves:@me updated:>=${since(60)} ${sort}`];
    }
    else if (repo) {
      const [o, r] = repo.split('/');
      if (!NAME_RE.test(o || '') || !NAME_RE.test(r || '')) throw new HttpError(400, 'bad repo');
      queries = [`is:pr repo:${o}/${r} ${text} ${sort}`];
    } else if (owner) {
      if (!NAME_RE.test(owner)) throw new HttpError(400, 'bad owner');
      queries = [`is:pr user:${owner} ${text} ${sort}`];
    } else if (text) queries = [`is:pr in:title ${text} ${sort}`];
    else queries = [`is:pr involves:@me ${sort}`, `is:pr review-requested:@me ${sort}`];
    // One request per search, all at once: several searches in one GraphQL query take as long as their sum.
    const first = text || repo || owner || needs ? 10 : 30;
    const SEARCH_Q = `query($q:String!){s:search(query:$q,type:ISSUE,first:${first}){nodes{${PR_FIELDS}}}}`;
    const searches = Promise.all(queries.map((s) => gql(SEARCH_Q, { q: s }))).then((all) => Object.fromEntries(all.map((r, i) => ['s' + i, r.s])));
    const exact = repo && /^\d+$/.test(q.get('number') || '') ? Number(q.get('number')) : 0;
    const [d, one] = await Promise.all([
      searches,
      exact && NAME_RE.test(repo.split('/')[0]) ? gql(PR_ONE_Q, { owner: repo.split('/')[0], repo: repo.split('/')[1], number: exact }).catch(() => null) : null,
    ]);
    const items = [];
    if (one?.repository?.pullRequest) items.push(prItem(one.repository.pullRequest));
    for (const k of Object.keys(d)) for (const n of d[k].nodes) if (n?.number) items.push(needs ? { ...prItem(n), review: k !== 's2' } : prItem(n));
    if (needs) { // review requests first, then the fallback; each PR once (a PR that is also in the fallback stays a review request)
      const seen = new Set();
      return { items: items.filter((i) => { const key = `${i.owner}/${i.repo}#${i.number}`.toLowerCase(); return !seen.has(key) && seen.add(key); }) };
    }
    return { items };
  }

  /**
   * The commit the viewer last reviewed or commented at: the anchor for "what changed since you looked". REST only
   * (a review's commit_id, a comment's original_commit_id), so it works wherever GraphQL does not.
   */
  function viewerBaseline(reviews, comments, viewer) {
    if (!viewer) return null;
    const mine = [];
    for (const r of reviews || []) if (r.user?.login === viewer && r.commit_id && r.submitted_at && r.state !== 'PENDING') mine.push({ sha: r.commit_id, at: r.submitted_at, kind: 'review' });
    for (const c of comments || []) if (c.user === viewer && !c.pending && (c.originalCommit || c.commit)) mine.push({ sha: c.originalCommit || c.commit, at: c.createdAt, kind: 'comment' });
    mine.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    return mine[0] || null;
  }

  /** {path: 'VIEWED' | 'UNVIEWED' | 'DISMISSED'} for the viewer, or null when GitHub will not say. */
  async function viewedStates(owner, repo, number) {
    if (readOnly || !getToken()) return null;
    try {
      const out = {};
      let after = null;
      for (let i = 0; i < 10; i++) {
        const f = (await gql(VIEWED_Q, { owner, repo, number, after })).repository.pullRequest.files;
        for (const n of f.nodes) out[n.path] = n.viewerViewedState;
        if (!f.pageInfo.hasNextPage) break;
        after = f.pageInfo.endCursor;
      }
      return out;
    } catch {
      return null;
    }
  }

  /** Review comments (on the files Rico draws only: see public/formats.js), PR-level comments, and who may do what with them. */
  async function loadComments(owner, repo, number) {
    const base = `/repos/${owner}/${repo}`;
    const [rc, ic, g] = await Promise.all([pages(`${base}/pulls/${number}/comments`), pages(`${base}/issues/${number}/comments`).catch(() => []), graph(owner, repo, number)]);
    let viewer = g?.viewer || null;
    if (!viewer && !readOnly && getToken()) viewer = await apiMe().then((m) => m.login).catch(() => null);
    const caps = new Map();
    const threadOf = new Map();
    for (const t of g?.threads || []) {
      const first = t.comments.nodes[0]?.databaseId;
      if (first) threadOf.set(first, { id: t.id, resolved: t.isResolved, canResolve: t.viewerCanResolve, canUnresolve: t.viewerCanUnresolve, canReply: t.viewerCanReply });
      for (const n of t.comments.nodes) caps.set(n.databaseId, n);
    }
    const comments = rc.filter((c) => isDocument(c.path)).map((c) => {
      const out = compact(c);
      const n = caps.get(c.id);
      out.canUpdate = n ? n.viewerCanUpdate : !!viewer && out.user === viewer;
      out.canDelete = n ? n.viewerCanDelete : !!viewer && out.user === viewer;
      if (n) {
        out.pending = n.state === 'PENDING';
        out.edited = !!n.lastEditedAt; // GitHub bumps updated_at when a review is submitted; only a real edit sets lastEditedAt
        out.reactions = n.reactionGroups.filter((r) => r.reactors.totalCount > 0).map((r) => ({ content: REACTION_REST[r.content], count: r.reactors.totalCount, mine: r.viewerHasReacted }));
      }
      if (threadOf.has(c.id)) out.thread = threadOf.get(c.id);
      return out;
    });
    // GitHub's REST list leaves the viewer's own PENDING review comments out (like the by-id read): add them from GraphQL, so a
    // pending review started here, on another device or on github.com shows up and survives a reload or a refresh.
    const haveIds = new Set(rc.map((c) => c.id));
    for (const t of g?.threads || []) {
      if (!isDocument(t.path)) continue;
      for (const n of t.comments.nodes) {
        if (n.state !== 'PENDING' || haveIds.has(n.databaseId)) continue;
        const out = compact({
          id: n.databaseId, in_reply_to_id: n.replyTo?.databaseId ?? null, path: t.path, line: t.line, original_line: t.originalLine, start_line: t.startLine, original_start_line: t.originalStartLine, start_side: t.startDiffSide,
          side: t.diffSide, subject_type: t.subjectType === 'FILE' ? 'file' : 'line', user: { login: n.author?.login, avatar_url: n.author?.avatarUrl }, body: n.body, created_at: n.createdAt, updated_at: n.updatedAt, html_url: n.url, author_association: n.authorAssociation, node_id: n.id,
        });
        out.pending = true;
        out.canUpdate = n.viewerCanUpdate;
        out.canDelete = n.viewerCanDelete;
        out.edited = !!n.lastEditedAt;
        out.reactions = [];
        if (threadOf.has(n.databaseId)) out.thread = threadOf.get(n.databaseId);
        comments.push(out);
      }
    }
    const prComments = ic.map((c) => ({ ...compactIssue(c), canUpdate: !!viewer && (c.user?.login === viewer), canDelete: !!viewer && (c.user?.login === viewer) }));
    return { comments, prComments, viewer, pendingReview: g?.pending ? { id: g.pending.id, databaseId: g.pending.databaseId } : null, canThread: !!g };
  }

  // GitHub leaves a file's patch out of the files list when it is too large (a notebook's pictures are very long lines), and the
  // page then has no diff to mark or to comment on. The whole diff (one more request, only then) still has it.
  async function fillPatches(files, diffPath) {
    const need = files.filter((f) => f.patch == null && f.status !== 'removed' && f.additions + f.deletions > 0 && isDocument(f.filename));
    if (!need.length) return files;
    try {
      const byPath = splitDiff(await gh(diffPath, { accept: 'application/vnd.github.diff' }));
      for (const f of need) if (byPath.has(f.filename)) f.patch = byPath.get(f.filename);
    } catch { /* best effort: GitHub refuses a diff that is too large; the file is still shown, unmarked */ }
    return files;
  }

  // ---- a single commit: GitHub's commit comments (flat, one line each, no reviews, no resolve) ----
  /** The commit's changed files (with patches), every page. */
  async function commitFiles(owner, repo, sha) {
    const first = await ghJson(`/repos/${owner}/${repo}/commits/${sha}?per_page=100&page=1`);
    const files = [...(first.files || [])];
    for (let page = 2; page <= 30 && files.length === (page - 1) * 100; page++) {
      const more = await ghJson(`/repos/${owner}/${repo}/commits/${sha}?per_page=100&page=${page}`);
      files.push(...(more.files || []));
    }
    return { commit: first, files: await fillPatches(files, `/repos/${owner}/${repo}/commits/${sha}`) };
  }

  /**
   * A commit's comments in the shape a PR's take, so the page treats both alike. A commit comment is anchored by its diff
   * *position* (see patchPosition), turned back into a side and line from the file's patch here. GitHub keeps commit comments
   * flat; comments on the same line read as one thread, the earliest first (each later one "replies" to it).
   */
  async function loadCommitComments(owner, repo, sha, files) {
    const base = `/repos/${owner}/${repo}`;
    const [all, g] = await Promise.all([pages(`${base}/commits/${sha}/comments`), commitGraph(owner, repo, sha)]);
    let viewer = g?.viewer || null;
    if (!viewer && !readOnly && getToken()) viewer = await apiMe().then((m) => m.login).catch(() => null);
    const patches = new Map(files.map((f) => [f.filename, f.patch ?? null]));
    all.sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id - b.id);
    const roots = new Map();
    const comments = [];
    const general = [];
    for (const c of all) {
      const n = g?.caps.get(c.id);
      const mine = !!viewer && c.user?.login === viewer;
      const caps = (o) => {
        o.canUpdate = n ? n.viewerCanUpdate : mine;
        o.canDelete = n ? n.viewerCanDelete : mine;
        if (n) {
          o.edited = !!n.lastEditedAt;
          o.reactions = n.reactionGroups.filter((r) => r.reactors.totalCount > 0).map((r) => ({ content: REACTION_REST[r.content], count: r.reactors.totalCount, mine: r.viewerHasReacted }));
        }
        return o;
      };
      if (!c.path) { general.push(caps(compactIssue(c))); continue; } // on the commit as a whole
      if (!isDocument(c.path)) continue;
      const patch = patches.get(c.path);
      const at = c.position != null && patch != null ? positionLine(patch, c.position) : null;
      const line = at ? at.line : c.position != null ? c.line ?? null : null;
      const key = `${c.path}\0${c.position ?? ''}`;
      const out = caps(compact({ ...c, in_reply_to_id: roots.get(key) ?? null, line, original_line: line ?? c.line ?? null, side: at?.side || 'RIGHT' }));
      if (c.position == null) out.originalLine = null; // on the file, not a line
      if (!roots.has(key)) roots.set(key, c.id);
      comments.push(out);
    }
    return { comments, prComments: general, viewer, pendingReview: null, canThread: false };
  }

  /** Per-comment permissions and reactions on a commit, via GraphQL (null when unavailable). */
  async function commitGraph(owner, repo, sha) {
    if (readOnly || !getToken() || sha.length !== 40) return null;
    try {
      const caps = new Map();
      let viewer = null;
      let after = null;
      for (let i = 0; i < 5; i++) {
        const d = await gql(COMMIT_CAPS_Q, { owner, repo, oid: sha, after });
        viewer = d.viewer.login;
        const conn = d.repository?.object?.comments;
        if (!conn) break;
        for (const n of conn.nodes) caps.set(n.databaseId, n);
        if (!conn.pageInfo.hasNextPage) break;
        after = conn.pageInfo.endCursor;
      }
      return { viewer, caps };
    } catch {
      return null;
    }
  }

  async function apiCommit({ owner, repo, sha: want }) {
    const [{ commit, files }, repoInfo, prs] = await Promise.all([
      commitFiles(owner, repo, want),
      ghJson(`/repos/${owner}/${repo}`),
      ghJson(`/repos/${owner}/${repo}/commits/${want}/pulls?per_page=5`).catch(() => []), // the PRs that contain it: comment there instead?
    ]);
    const sha = commit.sha;
    const message = commit.commit?.message || '';
    const nl = message.indexOf('\n');
    const loaded = await loadCommitComments(owner, repo, sha, files);
    return {
      kind: 'commit',
      owner,
      repo,
      number: null,
      sha,
      ...loaded,
      isPrivate: !!repoInfo.private,
      title: (nl < 0 ? message : message.slice(0, nl)).trim() || sha.slice(0, 7),
      message: nl < 0 ? '' : message.slice(nl + 1).trim(),
      trailers: parseTrailers(message),
      url: commit.html_url,
      author: commit.author?.login || commit.commit?.author?.name || null,
      // who wrote it and who committed it (GitHub shows both when they differ: a rebase, a web edit, a cherry-pick)
      authorName: commit.commit?.author?.name || null,
      committer: commit.committer?.login || commit.commit?.committer?.name || null,
      committerName: commit.commit?.committer?.name || null,
      committerAvatar: commit.committer?.avatar_url || null,
      committedAt: commit.commit?.committer?.date || null,
      verified: !!commit.commit?.verification?.verified,
      verification: commit.commit?.verification?.reason || null,
      authorAvatar: commit.author?.avatar_url || null,
      createdAt: commit.commit?.author?.date || null,
      parents: (commit.parents || []).map((p) => p.sha),
      changedFiles: files.length,
      additions: commit.stats?.additions ?? files.reduce((n, f) => n + f.additions, 0),
      deletions: commit.stats?.deletions ?? files.reduce((n, f) => n + f.deletions, 0),
      commitComments: commit.commit?.comment_count ?? null,
      pulls: (Array.isArray(prs) ? prs : []).map((p) => ({ number: p.number, title: p.title, state: p.merged_at ? 'merged' : p.state, url: p.html_url })),
      headSha: sha,
      baseSha: commit.parents?.[0]?.sha || null, // what GitHub's commit page diffs against: the first parent
      allFiles: files.map((f) => ({ filename: f.filename, status: f.status, additions: f.additions, deletions: f.deletions, previous: f.previous_filename || null })),
      files: files
        .filter((f) => isDocument(f.filename) && f.status !== 'removed')
        .map((f) => ({ filename: f.filename, status: f.status, additions: f.additions, deletions: f.deletions, previous: f.previous_filename || null, patch: f.patch ?? null })),
    };
  }

  /** The PR's commits (GitHub lists at most 250): who wrote each, and its trailers. Best effort: the review does not need them. */
  async function prCommits(base) {
    try {
      const all = [];
      for (let page = 1; page <= 3; page++) {
        const batch = await ghJson(`${base}/commits?per_page=100&page=${page}`);
        all.push(...batch);
        if (batch.length < 100) break;
      }
      return all.slice(0, 250).map((c) => {
        const msg = c.commit?.message || '';
        const nl = msg.indexOf('\n');
        return { sha: c.sha, headline: (nl < 0 ? msg : msg.slice(0, nl)).trim(), authorLogin: c.author?.login || null, authorType: c.author?.type || null, trailers: parseTrailers(msg) };
      });
    } catch { return []; }
  }

  async function apiPr(q) {
    const cref = parseCommitRef(q.get('ref'));
    if (cref) return apiCommit(cref);
    const bref = parseBranchRef(q.get('ref'));
    if (bref) { // a branch has no comments of its own on GitHub: open its tip commit, and say which branch it is the tip of
      const b = await ghJson(`/repos/${bref.owner}/${bref.repo}/branches/${encodeURIComponent(bref.branch)}`);
      return { ...(await apiCommit({ owner: bref.owner, repo: bref.repo, sha: b.commit.sha })), branch: b.name || bref.branch };
    }
    const ref = parsePrRef(q.get('ref'));
    if (!ref) throw new HttpError(400, 'Could not parse that as a GitHub PR, commit or branch (try https://github.com/owner/repo/pull/123, owner/repo#123, owner/repo@abc1234 or https://github.com/owner/repo/tree/my-branch).');
    const { owner, repo, number } = ref;
    const base = `/repos/${owner}/${repo}/pulls/${number}`;
    // Everything GitHub is asked for starts at once: the calls do not depend on each other (only the merge base needs the
    // pull's two shas), so the load takes as long as the slowest call instead of the sum of them. A Worker keeps six
    // connections open at a time and queues the rest, which is fine here.
    const later = (p) => { p.catch(() => {}); return p; }; // awaited below; a failure must not be an unhandled rejection meanwhile
    const pullP = ghJson(base);
    const filesP = later((async () => {
      const files = [];
      for (let page = 1; page <= 30; page++) {
        const batch = await ghJson(`${base}/files?per_page=100&page=${page}`);
        files.push(...batch);
        if (batch.length < 100) break;
      }
      return fillPatches(files, base);
    })());
    const loadedP = later(loadComments(owner, repo, number));
    const reviewsP = readOnly || !getToken() ? [] : pages(`${base}/reviews`).catch(() => []);
    const viewedP = viewedStates(owner, repo, number);
    const commitsP = later(prCommits(base));
    const pull = await pullP; // first, so a PR that is missing or out of reach is reported as that
    // The version GitHub diffs against is the merge base, not necessarily the base branch tip.
    const baseP = ghJson(`/repos/${owner}/${repo}/compare/${pull.base.sha}...${pull.head.sha}?per_page=1`).then((cmp) => cmp.merge_base_commit?.sha || pull.base.sha, () => pull.base.sha);
    const [files, baseSha, loaded, reviews, viewedFiles, commitList] = await Promise.all([filesP, baseP, loadedP, reviewsP, viewedP, commitsP]);
    return {
      viewerBaseline: viewerBaseline(reviews, loaded.comments, loaded.viewer),
      viewedFiles,
      owner,
      repo,
      number,
      ...loaded,
      isPrivate: !!pull.base?.repo?.private,
      title: pull.title,
      state: pull.state,
      url: pull.html_url,
      draft: !!pull.draft,
      merged: !!pull.merged,
      commits: pull.commits ?? null, // the count; the commits themselves are `commitList`
      commitList,
      body: pull.body || '',
      authorType: pull.user?.type || null,
      headRepo: pull.head?.repo?.full_name || null, // not the base repo when the PR comes from a fork
      changedFiles: pull.changed_files ?? files.length,
      additions: pull.additions ?? files.reduce((n, f) => n + f.additions, 0),
      deletions: pull.deletions ?? files.reduce((n, f) => n + f.deletions, 0),
      issueComments: pull.comments ?? 0,
      reviewComments: pull.review_comments ?? 0,
      createdAt: pull.created_at || null,
      authorAvatar: pull.user?.avatar_url || null,
      author: pull.user?.login,
      headSha: pull.head.sha,
      baseSha,
      headRef: pull.head.ref,
      baseRef: pull.base.ref,
      // every changed file, for the file tree (GitHub shows them all); only the documents Rico draws get reviewed here
      allFiles: files.map((f) => ({ filename: f.filename, status: f.status, additions: f.additions, deletions: f.deletions, previous: f.previous_filename || null })),
      files: files
        .filter((f) => isDocument(f.filename) && f.status !== 'removed')
        .map((f) => ({
          filename: f.filename,
          status: f.status,
          additions: f.additions,
          deletions: f.deletions,
          previous: f.previous_filename || null,
          patch: f.patch ?? null,
        })),
    };
  }

  const encPath = (file) => file.split('/').map(encodeURIComponent).join('/');

  async function apiFile(q) {
    const { owner, repo } = repoParams(q);
    const file = q.get('path') || '';
    const ref = q.get('ref') || '';
    if (!file || file.includes('..') || !/^[0-9a-f]{7,64}$/i.test(ref)) throw new HttpError(400, 'bad path/ref');
    return gh(`/repos/${owner}/${repo}/contents/${encPath(file)}?ref=${ref}`, { accept: 'application/vnd.github.raw+json' });
  }

  /** A directory at a commit, for finding the unchanged files that sit beside a changed one: [{name, path, type}]. */
  async function apiDir(q) {
    const { owner, repo } = repoParams(q);
    const dir = (q.get('path') || '').replace(/\/+$/, '');
    const ref = q.get('ref') || '';
    if (!dir || dir.split('/').some((s) => !s || s === '.' || s === '..') || !/^[0-9a-f]{7,64}$/i.test(ref)) throw new HttpError(400, 'bad path/ref');
    const list = await ghJson(`/repos/${owner}/${repo}/contents/${encPath(dir)}?ref=${ref}`);
    return Array.isArray(list) ? list.slice(0, 300).map((e) => ({ name: e.name, path: e.path, type: e.type })) : [];
  }

  /**
   * The documents of a repository at a commit (the files public/formats.js draws), for reading the ones a change leaves alone:
   * {paths, sizes (bytes, in the same order), truncated}. One request: GitHub's recursive tree, which it cuts short past 100,000
   * entries or 7 MB (`truncated`).
   */
  async function apiTree(q) {
    const { owner, repo } = repoParams(q);
    const ref = q.get('ref') || '';
    if (!/^[0-9a-f]{7,64}$/i.test(ref)) throw new HttpError(400, 'bad ref');
    const t = await ghJson(`/repos/${owner}/${repo}/git/trees/${ref}?recursive=1`);
    // shallowest first (stable: GitHub's own order within a depth), so a cut list still has the root's readme and the like
    const depth = (p) => p.split('/').length;
    const docs = (t.tree || []).filter((e) => e.type === 'blob' && isDocument(e.path)).sort((a, b) => depth(a.path) - depth(b.path));
    const kept = docs.slice(0, TREE_MAX);
    return { paths: kept.map((e) => e.path), sizes: kept.map((e) => (Number.isFinite(e.size) ? e.size : 0)), truncated: !!t.truncated || docs.length > TREE_MAX };
  }

  /**
   * Where a github.com link's branch ends and its path begins (…/tree/main/docs: the branch main, the folder docs; or the branch
   * main/docs): {branch, path}, the longest branch the link starts with, as GitHub reads its own links. One request: the branches
   * whose names start with the link's first part. A link that starts with a commit instead: {sha, path}. No path: the
   * repository's default branch. 404 when nothing matches.
   */
  async function apiRef(q) {
    const { owner, repo } = repoParams(q);
    const path = (q.get('path') || '').replace(/^\/+|\/+$/g, '');
    if (path.length > 1024 || (path && path.split('/').some((s) => !s || s === '.' || s === '..'))) throw new HttpError(400, 'bad path');
    if (!path) return { branch: (await ghJson(`/repos/${owner}/${repo}`)).default_branch, path: '' };
    const first = path.split('/')[0];
    const refs = await ghJson(`/repos/${owner}/${repo}/git/matching-refs/heads/${encodeURIComponent(first)}`);
    const names = (Array.isArray(refs) ? refs : []).map((r) => String(r.ref || '').replace(/^refs\/heads\//, '')).filter((b) => path === b || path.startsWith(b + '/'));
    const branch = names.sort((a, b) => b.length - a.length)[0];
    if (branch) return { branch, path: path.slice(branch.length + 1) };
    if (/^[0-9a-f]{7,40}$/i.test(first)) return { sha: first.toLowerCase(), path: path.slice(first.length + 1) };
    throw new HttpError(404, `GitHub: ${owner}/${repo} has no branch that ${path.includes('/') ? 'this link starts with' : `is named ${path}`}.`);
  }

  /** Tick or untick a file as "viewed" on GitHub itself, so the mark follows the reviewer to github.com and across pushes. */
  async function apiViewed(b) {
    if (b?.sha != null) throw noReviews();
    const { owner, repo, number } = b || {};
    if (!NAME_RE.test(owner || '') || !NAME_RE.test(repo || '') || !Number.isInteger(number)) throw new HttpError(400, 'bad request');
    if (typeof b.path !== 'string' || !b.path || b.path.length > 1024 || b.path.split('/').some((s) => s === '..')) throw new HttpError(400, 'bad path');
    const { prId } = await pendingState(owner, repo, number);
    const op = b.viewed ? 'markFileAsViewed' : 'unmarkFileAsViewed';
    await gql(`mutation($id:ID!,$p:String!){${op}(input:{pullRequestId:$id,path:$p}){clientMutationId}}`, { id: prId, p: b.path });
    return { ok: true };
  }

  // Images referenced by relative path from a document, served from the PR's head commit.
  async function apiRaw(q) {
    const { owner, repo } = repoParams(q);
    const file = q.get('path') || '';
    const ref = q.get('ref') || '';
    const type = IMG[(file.split('.').pop() || '').toLowerCase()];
    if (!file || file.includes('..') || !/^[0-9a-f]{7,64}$/i.test(ref) || !type) throw new HttpError(400, 'bad path/ref (images only)');
    const data = await gh(`/repos/${owner}/${repo}/contents/${encPath(file)}?ref=${ref}`, { accept: 'application/vnd.github.raw+json', binary: true });
    return { type, data };
  }

  async function apiReview(body) {
    if (body?.sha != null) throw noReviews();
    const { owner, repo, number, review } = body || {};
    if (!NAME_RE.test(owner || '') || !NAME_RE.test(repo || '') || !Number.isInteger(number)) throw new HttpError(400, 'bad request');
    if (!['COMMENT', 'APPROVE', 'REQUEST_CHANGES'].includes(review?.event)) throw new HttpError(400, 'bad event');
    const out = await ghJson(`/repos/${owner}/${repo}/pulls/${number}/reviews`, { method: 'POST', body: review });
    return { id: out.id, url: out.html_url, state: out.state };
  }

  async function apiReply(body) {
    const k = commitOf(body);
    if (k) { // commit comments have no replies: a "reply" is another comment on the same line of the same commit
      if (!Number.isInteger(body.commentId)) throw new HttpError(400, 'bad request');
      const root = await ghJson(`/repos/${k.owner}/${k.repo}/comments/${body.commentId}`);
      if (!root.path || root.position == null || !String(root.commit_id || '').startsWith(k.sha.toLowerCase())) throw new HttpError(400, 'That comment is not on a line of this commit.');
      const out = await ghJson(`/repos/${k.owner}/${k.repo}/commits/${root.commit_id}/comments`, { method: 'POST', body: { path: root.path, position: root.position, body: commentText(body.text) } });
      return { ...compact(out), replyTo: body.commentId };
    }
    const { owner, repo, number, commentId, text } = body || {};
    if (!NAME_RE.test(owner || '') || !NAME_RE.test(repo || '') || !Number.isInteger(number) || !Number.isInteger(commentId)) throw new HttpError(400, 'bad request');
    if (typeof text !== 'string' || !text.trim() || text.length > 65536) throw new HttpError(400, 'empty or too long reply');
    try {
      const out = await ghJson(`/repos/${owner}/${repo}/pulls/${number}/comments/${commentId}/replies`, { method: 'POST', body: { body: text } });
      return compact(out);
    } catch (e) {
      // With a review pending, GitHub refuses the REST reply ("can only have one pending review"): the reply has to join that review.
      const threadId = body.threadId;
      if (!/pending review/i.test(e.message || '') || typeof threadId !== 'string' || !/^[\w=-]{4,200}$/.test(threadId)) throw e;
      const { review } = await pendingState(owner, repo, number);
      if (!review) throw e;
      const d = await gql('mutation($r:ID!,$t:ID!,$body:String!){addPullRequestReviewThreadReply(input:{pullRequestReviewId:$r,pullRequestReviewThreadId:$t,body:$body}){comment{id databaseId body path createdAt url authorAssociation author{login avatarUrl}}}}', { r: review.id, t: threadId, body: text });
      const n = d.addPullRequestReviewThreadReply.comment;
      const out = compact({ id: n.databaseId, path: n.path, in_reply_to_id: commentId, user: { login: n.author?.login, avatar_url: n.author?.avatarUrl }, body: n.body, created_at: n.createdAt, html_url: n.url, author_association: n.authorAssociation, node_id: n.id });
      out.pending = true;
      return out;
    }
  }


  // ---- writes: every one is a POST from the browser, the token stays here ----
  const SIDES = ['LEFT', 'RIGHT'];
  function ref(body) {
    const { owner, repo, number } = body || {};
    if (!NAME_RE.test(owner || '') || !NAME_RE.test(repo || '') || !Number.isInteger(number)) throw new HttpError(400, 'bad request');
    return { owner, repo, number };
  }
  function text(body) { return commentText(body); }
  function commentText(body) {
    if (typeof body !== 'string' || !body.trim() || body.length > 65536) throw new HttpError(400, 'empty or too long comment');
    return body;
  }
  const dotted = (p) => p.split('/').some((seg) => seg === '..' || seg === '.'); // a path that climbs; "v1..v2.md" is a file name
  /** Allow-list a review-comment payload: only what GitHub's API takes for a line comment. */
  function lineComment(c) {
    if (!c || typeof c.path !== 'string' || !c.path || dotted(c.path) || !Number.isInteger(c.line) || c.line < 1 || !/^[0-9a-f]{7,64}$/i.test(c.commit_id || '')) throw new HttpError(400, 'bad comment');
    const side = SIDES.includes(c.side) ? c.side : 'RIGHT';
    const out = { commit_id: c.commit_id, path: c.path, line: c.line, side, body: text(c.body) };
    if (c.start_line != null) {
      if (!Number.isInteger(c.start_line) || c.start_line < 1 || c.start_line >= c.line) throw new HttpError(400, 'bad range');
      out.start_line = c.start_line;
      out.start_side = SIDES.includes(c.start_side) ? c.start_side : side;
    }
    return out;
  }
  /**
   * Allow-list a file-level review comment: GitHub's `subject_type: "file"` thread sits on the file in Files changed, can be
   * resolved and can wait in a pending review, but has no line. Only a file the PR changes can carry one.
   */
  function fileComment(c) {
    if (!c || typeof c.path !== 'string' || !c.path || dotted(c.path) || !/^[0-9a-f]{7,64}$/i.test(c.commit_id || '')) throw new HttpError(400, 'bad comment');
    return { commit_id: c.commit_id, path: c.path, subject_type: 'file', body: text(c.body) };
  }
  const isFile = (c) => c?.subject_type === 'file';
  /** A write about a commit carries `sha` instead of `number`. -> {owner, repo, sha} | null */
  function commitOf(body) {
    const { owner, repo, sha } = body || {};
    if (sha == null) return null;
    if (!NAME_RE.test(owner || '') || !NAME_RE.test(repo || '') || typeof sha !== 'string' || !SHA_RE.test(sha)) throw new HttpError(400, 'bad request');
    return { owner, repo, sha };
  }
  const noReviews = () => new HttpError(400, 'A commit has no reviews or resolvable threads: only pull requests do.');
  /** Allow-list a commit-comment payload: GitHub anchors it by diff position (one line), not by line range. */
  function positionComment(c) {
    if (!c || typeof c.path !== 'string' || !c.path || dotted(c.path) || !Number.isInteger(c.position) || c.position < 1) throw new HttpError(400, 'bad comment');
    return { path: c.path, position: c.position, body: text(c.body) };
  }
  const cid = (b) => { if (!Number.isInteger(b?.commentId)) throw new HttpError(400, 'bad comment id'); return b.commentId; };
  const kindPath = (b) => (b?.kind === 'issue' ? 'issues' : 'pulls');

  async function apiComment(b) {
    const k = commitOf(b);
    if (k) {
      const out = compact(await ghJson(`/repos/${k.owner}/${k.repo}/commits/${k.sha}/comments`, { method: 'POST', body: positionComment(b.comment) }));
      const line = Number.isInteger(b.comment.line) ? b.comment.line : out.line; // GitHub's reply has the position; the page knows the line
      return { ...out, line, originalLine: line, side: b.comment.side === 'LEFT' ? 'LEFT' : 'RIGHT' };
    }
    const { owner, repo, number } = ref(b);
    return compact(await ghJson(`/repos/${owner}/${repo}/pulls/${number}/comments`, { method: 'POST', body: isFile(b.comment) ? fileComment(b.comment) : lineComment(b.comment) }));
  }
  async function apiPrComment(b) {
    const k = commitOf(b);
    if (k) return compactIssue(await ghJson(`/repos/${k.owner}/${k.repo}/commits/${k.sha}/comments`, { method: 'POST', body: { body: text(b.text) } }));
    const { owner, repo, number } = ref(b);
    return compactIssue(await ghJson(`/repos/${owner}/${repo}/issues/${number}/comments`, { method: 'POST', body: { body: text(b.text) } }));
  }
  async function apiEdit(b) {
    const k = commitOf(b);
    if (k) { // commit comments (line or general) all live at /repos/{o}/{r}/comments/{id}
      const out = await ghJson(`/repos/${k.owner}/${k.repo}/comments/${cid(b)}`, { method: 'PATCH', body: { body: text(b.text) } });
      return { ...compactIssue(out), edited: true };
    }
    const { owner, repo } = ref(b);
    if (b.pending === true) { // pending review comments are hidden from REST (PATCH is a 404): edit them through GraphQL
      if (typeof b.nodeId !== 'string' || !/^[\w=-]{4,100}$/.test(b.nodeId)) throw new HttpError(400, 'bad node id');
      const d = await gql('mutation($id:ID!,$b:String!){updatePullRequestReviewComment(input:{pullRequestReviewCommentId:$id,body:$b}){pullRequestReviewComment{databaseId body updatedAt}}}', { id: b.nodeId, b: text(b.text) });
      const c = d.updatePullRequestReviewComment.pullRequestReviewComment;
      return { id: c.databaseId, body: c.body, updatedAt: c.updatedAt, edited: true };
    }
    const out = await ghJson(`/repos/${owner}/${repo}/${kindPath(b)}/comments/${cid(b)}`, { method: 'PATCH', body: { body: text(b.text) } });
    return b.kind === 'issue' ? compactIssue(out) : compact(out);
  }
  async function apiDelete(b) {
    const k = commitOf(b);
    if (k) { await gh(`/repos/${k.owner}/${k.repo}/comments/${cid(b)}`, { method: 'DELETE' }); return { ok: true }; }
    const { owner, repo } = ref(b);
    await gh(`/repos/${owner}/${repo}/${kindPath(b)}/comments/${cid(b)}`, { method: 'DELETE' });
    return { ok: true };
  }
  async function apiResolve(b) {
    if (b?.sha != null) throw noReviews();
    if (typeof b?.threadId !== 'string' || !/^[\w=-]{4,100}$/.test(b.threadId)) throw new HttpError(400, 'bad thread id');
    const op = b.resolved ? 'resolveReviewThread' : 'unresolveReviewThread';
    const d = await gql(`mutation($id:ID!){${op}(input:{threadId:$id}){thread{id isResolved viewerCanResolve viewerCanUnresolve}}}`, { id: b.threadId });
    const t = d[op].thread;
    return { id: t.id, resolved: t.isResolved, canResolve: t.viewerCanResolve, canUnresolve: t.viewerCanUnresolve };
  }
  async function apiReact(b) {
    const k = commitOf(b);
    const { owner, repo } = k || ref(b);
    if (!Object.hasOwn(REACTIONS, b?.content)) throw new HttpError(400, 'bad reaction');
    const id = cid(b);
    if (b.remove) { // un-react by node id (REST would need the reaction's own id)
      if (typeof b.nodeId !== 'string' || !/^[\w=-]{4,100}$/.test(b.nodeId)) throw new HttpError(400, 'bad node id');
      await gql('mutation($id:ID!,$c:ReactionContent!){removeReaction(input:{subjectId:$id,content:$c}){reaction{content}}}', { id: b.nodeId, c: REACTIONS[b.content] });
      return { ok: true };
    }
    await gh(`/repos/${owner}/${repo}/${k ? '' : kindPath(b) + '/'}comments/${id}/reactions`, { method: 'POST', body: { content: b.content } });
    return { ok: true };
  }

  // ---- a real GitHub pending review (GraphQL): "Start a review" / "Finish review" ----
  async function pendingState(owner, repo, number) {
    const g = await gql(PENDING_Q, { owner, repo, number }).catch(() => null);
    const pr = g?.repository?.pullRequest;
    if (!pr) throw new HttpError(502, 'GitHub: could not read the pull request (GraphQL)');
    return { prId: pr.id, review: pr.reviews.nodes.find((r) => r.viewerDidAuthor) || null };
  }
  async function apiPendingAdd(b) {
    if (b?.sha != null) throw noReviews();
    const { owner, repo, number } = ref(b);
    const file = isFile(b.comment);
    const c = file ? fileComment(b.comment) : lineComment(b.comment);
    let { prId, review } = await pendingState(owner, repo, number);
    if (!review) { // GitHub allows one pending review per user per PR: reuse it when there is one
      const d = await gql('mutation($pr:ID!,$sha:GitObjectID){addPullRequestReview(input:{pullRequestId:$pr,commitOID:$sha}){pullRequestReview{id databaseId}}}', { pr: prId, sha: c.commit_id });
      review = d.addPullRequestReview.pullRequestReview;
    }
    // GitHub hides pending comments from the REST comments endpoints (a read-back by id is a 404), so the comment shown in the
    // margin is built from what the mutation itself returns.
    const THREAD = `thread{
          id path line originalLine startLine originalStartLine diffSide startDiffSide subjectType
          comments(first:1){nodes{id databaseId body path createdAt url authorAssociation author{login avatarUrl}}}}`;
    const d = file
      ? await gql(`mutation($r:ID!,$path:String!,$body:String!){addPullRequestReviewThread(input:{pullRequestReviewId:$r,path:$path,subjectType:FILE,body:$body}){${THREAD}}}`,
        { r: review.id, path: c.path, body: c.body })
      : await gql(
        `mutation($r:ID!,$path:String!,$line:Int!,$side:DiffSide!,$sl:Int,$ss:DiffSide,$body:String!){
        addPullRequestReviewThread(input:{pullRequestReviewId:$r,path:$path,line:$line,side:$side,startLine:$sl,startSide:$ss,body:$body}){${THREAD}}}`,
        { r: review.id, path: c.path, line: c.line, side: c.side, sl: c.start_line ?? null, ss: c.start_side ?? null, body: c.body },
      );
    const t = d.addPullRequestReviewThread.thread;
    const n = t.comments.nodes[0];
    const out = compact({
      id: n.databaseId, path: n.path || t.path, line: t.line, original_line: t.originalLine, start_line: t.startLine, original_start_line: t.originalStartLine, start_side: t.startDiffSide,
      side: t.diffSide, subject_type: t.subjectType === 'FILE' ? 'file' : 'line', user: { login: n.author?.login, avatar_url: n.author?.avatarUrl }, body: n.body, created_at: n.createdAt, html_url: n.url, author_association: n.authorAssociation, node_id: n.id,
    });
    out.pending = true;
    out.canUpdate = out.canDelete = true;
    return { comment: out, review: { id: review.id, databaseId: review.databaseId ?? null } };
  }
  async function apiPendingFinish(b) {
    if (b?.sha != null) throw noReviews();
    const { owner, repo, number } = ref(b);
    const event = b?.event;
    if (!['COMMENT', 'APPROVE', 'REQUEST_CHANGES'].includes(event)) throw new HttpError(400, 'bad event');
    const body = typeof b.body === 'string' ? b.body : '';
    const { review } = await pendingState(owner, repo, number);
    if (!review) { // nothing pending: a verdict on its own is a plain review
      const out = await ghJson(`/repos/${owner}/${repo}/pulls/${number}/reviews`, { method: 'POST', body: { event, ...(body.trim() ? { body } : {}) } });
      return { id: out.id, url: out.html_url, state: out.state };
    }
    const d = await gql('mutation($r:ID!,$e:PullRequestReviewEvent!,$b:String){submitPullRequestReview(input:{pullRequestReviewId:$r,event:$e,body:$b}){pullRequestReview{databaseId url state}}}', { r: review.id, e: event, b: body });
    const r = d.submitPullRequestReview.pullRequestReview;
    return { id: r.databaseId, url: r.url, state: r.state };
  }
  async function apiPendingDiscard(b) {
    if (b?.sha != null) throw noReviews();
    const { owner, repo, number } = ref(b);
    const { review } = await pendingState(owner, repo, number);
    if (review) await gql('mutation($r:ID!){deletePullRequestReview(input:{pullRequestReviewId:$r}){pullRequestReview{id}}}', { r: review.id });
    return { ok: true };
  }

  // ---- live refresh: conditional requests, so an unchanged PR costs nothing against the rate limit ----
  async function apiRefresh(q) {
    const { owner, repo } = repoParams(q);
    const sha = q.get('sha');
    if (sha != null) { // a commit never moves: only its comments can change, and (opened from a branch) the branch can move on
      if (!SHA_RE.test(sha)) throw new HttpError(400, 'bad sha');
      const branch = q.get('branch');
      if (branch != null && !isBranchName(branch)) throw new HttpError(400, 'bad branch');
      let known = {};
      try { known = JSON.parse(q.get('etags') || '{}') || {}; } catch { /* first poll */ }
      const tag = (k) => (typeof known[k] === 'string' ? known[k] : undefined);
      const [r, b] = await Promise.all([
        gh(`/repos/${owner}/${repo}/commits/${sha}/comments?per_page=100`, { raw: true, etag: tag('cc') }),
        branch ? gh(`/repos/${owner}/${repo}/branches/${encodeURIComponent(branch)}`, { raw: true, etag: tag('br') }).catch((e) => (e.status === 404 ? { status: 404 } : null)) : null,
      ]);
      const etags = { cc: r.etag || '', ...(b?.etag ? { br: b.etag } : {}) };
      const tip = b?.status === 200 ? { headSha: JSON.parse(b.text).commit?.sha || null } : b?.status === 404 ? { branchGone: true } : {};
      if (r.status === 304) return { unchanged: true, etags, ...tip };
      const { files } = await commitFiles(owner, repo, sha);
      return { unchanged: false, etags, ...tip, ...(await loadCommitComments(owner, repo, sha, files)) };
    }
    const number = Number(q.get('number'));
    if (!Number.isInteger(number) || number < 1) throw new HttpError(400, 'bad number');
    let known = {};
    try { known = JSON.parse(q.get('etags') || '{}') || {}; } catch { /* first poll */ }
    const base = `/repos/${owner}/${repo}`;
    const probes = {
      pull: `${base}/pulls/${number}`,
      rc: `${base}/pulls/${number}/comments?per_page=100&sort=updated&direction=desc`,
      ic: `${base}/issues/${number}/comments?per_page=100`,
    };
    const got = {};
    await Promise.all(Object.entries(probes).map(async ([k, p]) => { got[k] = await gh(p, { raw: true, etag: typeof known[k] === 'string' ? known[k] : undefined }); }));
    const etags = Object.fromEntries(Object.entries(got).map(([k, r]) => [k, r.etag || '']));
    if (Object.values(got).every((r) => r.status === 304)) return { unchanged: true, etags };
    const out = { unchanged: false, etags, ...(await loadComments(owner, repo, number)) };
    if (got.pull.status !== 304) out.headSha = JSON.parse(got.pull.text).head?.sha || null;
    return out;
  }

  /**
   * Route one /api request. Returns a Response (so the Node server and the Worker share all of this).
   * `readBody` parses the JSON body of a POST.
   */
  async function route(method, url, readBody) {
    const j = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
    try {
      const p = url.pathname;
      if (method === 'GET' && p === '/api/me') return j(200, await apiMe());
      if (method === 'GET' && p === '/api/suggest') return j(200, await apiSuggest(url.searchParams));
      if (method === 'GET' && p === '/api/pr') return j(200, await apiPr(url.searchParams));
      // A file or image at a full commit sha never changes: the browser may keep it for good, so a reload or a second visit
      // asks for nothing. Kept in that browser only (private), and only for the session that fetched it (Vary: Cookie).
      const pinned = /^[0-9a-f]{40}$/i.test(url.searchParams.get('ref') || '');
      const FOREVER = 'private, max-age=31536000, immutable';
      if (method === 'GET' && p === '/api/raw') {
        const { type, data } = await apiRaw(url.searchParams);
        return new Response(data, { status: 200, headers: { 'Content-Type': type, 'Cache-Control': pinned ? FOREVER : 'private, max-age=300', Vary: 'Cookie', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'", 'X-Frame-Options': 'DENY', 'X-Content-Type-Options': 'nosniff' } });
      }
      if (method === 'GET' && p === '/api/icon') { // a D2 icon, fetched for the sandboxed diagram (see src/icon.js)
        const { type, data } = await fetchIcon(url.searchParams.get('u'));
        return new Response(data, { status: 200, headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=86400', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'", 'X-Frame-Options': 'DENY', 'X-Content-Type-Options': 'nosniff' } });
      }
      if (method === 'GET' && p === '/api/dir') return j(200, await apiDir(url.searchParams));
      if (method === 'GET' && p === '/api/ref') return j(200, await apiRef(url.searchParams));
      if (method === 'GET' && p === '/api/tree') return new Response(JSON.stringify(await apiTree(url.searchParams)), { status: 200, headers: { 'Content-Type': 'application/json', ...(pinned ? { 'Cache-Control': FOREVER, Vary: 'Cookie' } : { 'Cache-Control': 'no-store' }) } });
      if (method === 'GET' && p === '/api/file') return new Response(await apiFile(url.searchParams), { status: 200, headers: { 'Content-Type': 'text/plain; charset=utf-8', ...(pinned ? { 'Cache-Control': FOREVER, Vary: 'Cookie' } : { 'Cache-Control': 'no-store' }) } });
      if (method === 'POST' && p === '/api/review') return j(200, await apiReview(await readBody()));
      if (method === 'POST' && p === '/api/reply') return j(200, await apiReply(await readBody()));
      if (method === 'GET' && p === '/api/comments') return j(200, await apiRefresh(url.searchParams));
      const posts = { '/api/comment': apiComment, '/api/pr-comment': apiPrComment, '/api/comment/edit': apiEdit, '/api/comment/delete': apiDelete, '/api/thread/resolve': apiResolve, '/api/reaction': apiReact, '/api/pending/add': apiPendingAdd, '/api/pending/finish': apiPendingFinish, '/api/pending/discard': apiPendingDiscard, '/api/viewed': apiViewed };
      if (method === 'POST' && Object.hasOwn(posts, p)) return j(200, await posts[p](await readBody()));
      throw new HttpError(404, 'not found');
    } catch (e) {
      return j(e.status || 500, { error: e.message || String(e), ...(e.extra || {}) });
    }
  }

  return { route };
}
