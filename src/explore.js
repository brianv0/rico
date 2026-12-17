// The Explore page's pull requests, saved in the app: everything a signed-out page reads from GitHub to show them
// (/api/pr, and each /api/file, /api/dir and /api/raw at its commit) was recorded by `npm run explore:snapshot` and ships as
// static files under public/explore/. The Worker answers those reads from here, so opening an Explore pull request asks GitHub for
// nothing: it cannot run into the shared preview token's rate limit, and it cannot use any of it up.
// Signed-out visitors only. Someone signed in reads the live pull request with their own token, as for any other.
// Only reads that name a saved pull request or one of its commits are saved: a D2 icon (/api/icon) is named by its address
// alone, so a saved one would be answered for every pull request, and it is not GitHub's to rate-limit anyway.
// Web-standard APIs only.
import { parsePrRef, parseCommitRef, parseBranchRef } from '../public/lib.js';
import { SNAPSHOT } from '../public/explore/manifest.js';

const NAME_RE = /^(?!\.+$)[\w.-]+$/;
const SHA_RE = /^[0-9a-f]{7,64}$/i;
// what /api/raw sends with a picture (src/github.js): it is someone else's file, so it may run and frame nothing
const PICTURE = { 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'", 'X-Frame-Options': 'DENY', 'X-Content-Type-Options': 'nosniff' };

const prKey = (owner, repo, number) => `pr ${owner}/${repo}#${number}`.toLowerCase();

/**
 * The name one read is saved under, or null for a request that is never saved. The same request always gets the same name,
 * however its owner and repository are capitalised and whichever form its pull request reference takes.
 */
export function readKey(url) {
  const q = url.searchParams;
  const kind = url.pathname.replace(/^\/api\//, '');
  if (kind === 'pr') {
    const ref = q.get('ref');
    const pr = parseCommitRef(ref) || parseBranchRef(ref) ? null : parsePrRef(ref); // the order /api/pr reads a reference in
    return pr ? prKey(pr.owner, pr.repo, pr.number) : null;
  }
  if (kind !== 'file' && kind !== 'dir' && kind !== 'raw') return null;
  const owner = q.get('owner') || '';
  const repo = q.get('repo') || '';
  const ref = q.get('ref') || '';
  const file = kind === 'dir' ? (q.get('path') || '').replace(/\/+$/, '') : q.get('path') || '';
  if (!NAME_RE.test(owner) || !NAME_RE.test(repo) || !SHA_RE.test(ref) || !file) return null;
  return `${kind} ${owner.toLowerCase()}/${repo.toLowerCase()}@${ref.toLowerCase()} ${file}`;
}

/** Is this pull request one of the saved ones? */
export const isSaved = (owner, repo, number, snapshot = SNAPSHOT) => Object.hasOwn(snapshot.reads, prKey(owner, repo, number));

// As a live preview answer is cached: the page for a minute (a new snapshot is seen within a minute of its deploy), and a
// file, folder or picture at a full commit sha for good, since it can never change (a short sha could come to name another commit).
function cacheControl(key, status) {
  return status === 200 && /^(file|dir|raw) \S+@[0-9a-f]{40} /.test(key) ? 'public, max-age=31536000, immutable' : 'public, max-age=60';
}

/**
 * The saved answer to one signed-out GET, or null when it is not saved (the caller then asks GitHub as before).
 * @param {{ ASSETS: { fetch: (r: Request) => Promise<Response> } }} env
 */
export async function savedRead(env, url, snapshot = SNAPSHOT) {
  if (url.pathname === '/api/comments') { // the page's poll for new comments: a saved pull request has none
    const number = Number(url.searchParams.get('number'));
    const owner = url.searchParams.get('owner') || '';
    const repo = url.searchParams.get('repo') || '';
    if (!Number.isInteger(number) || !isSaved(owner, repo, number, snapshot)) return null;
    return new Response(JSON.stringify({ unchanged: true, etags: {} }), { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  }
  const key = readKey(url);
  const entry = key && Object.hasOwn(snapshot.reads, key) ? snapshot.reads[key] : null;
  if (!entry || !env.ASSETS) return null;
  let body;
  try {
    const res = await env.ASSETS.fetch(new Request(new URL(`/explore/blob/${entry.blob}.bin`, url)));
    // a file that is missing from the deploy is answered with the app's own page (the single-page fallback): never pass that on
    if (!res.ok || /text\/html/i.test(res.headers.get('Content-Type') || '')) return null;
    body = await res.arrayBuffer();
  } catch {
    return null;
  }
  const kind = key.slice(0, key.indexOf(' '));
  const status = entry.status || 200;
  const headers = { 'Content-Type': entry.type, 'Cache-Control': cacheControl(key, status), 'X-Rico-Saved': snapshot.savedAt || '1' };
  if (kind === 'pr') headers.Vary = 'Cookie'; // signed in, the same address is the live pull request
  if (kind === 'raw') Object.assign(headers, PICTURE);
  return new Response(body, { status, headers });
}
