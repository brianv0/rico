// Rico on Cloudflare Workers: signs people in with a GitHub OAuth app, keeps their token in an
// encrypted HttpOnly cookie, and proxies the same GitHub API calls as the local server. The static
// app (dist/) is served by Workers Assets. The only things stored server-side are sessions (KV, ciphertext) and images pasted
// into comments (R2, see src/images.js).
import { createGithub, HttpError } from './github.js';
import { seal, open, readCookie, setCookie } from './session.js';
import { secure } from './security.js';
import { parsePrPath } from '../public/lib.js';
import { MAX_STORED, stripMetadata, imageName, IMG_PATH, typeOfExt } from './images.js';
import { imageStore } from './image-store.js';

const SESSION = 'rico_session';
const OAUTH = 'rico_oauth';
const SESSION_TTL = 30 * 24 * 3600 * 1000;
const OAUTH_TTL = 10 * 60 * 1000;

const json = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } });
const page = (status, text) => new Response(`<!doctype html><meta charset="utf-8"><title>Rico</title><body style="font:16px system-ui;max-width:32em;margin:4em auto;padding:0 1em"><p>${text}</p><p><a href="/">Back to Rico</a></p>`, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
const safeReturn = (r) => (typeof r === 'string' && /^\/(?!\/)[^\\\s]*$/.test(r) ? r : '/');
const randomState = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

// ---- sessions -------------------------------------------------------------------------------------
// Two modes, like oauth2-proxy's cookie and Redis session stores:
//  * cookie (no KV bound): the whole session, sealed with SESSION_SECRET, is the cookie.
//  * split (KV bound as SESSIONS): the token is sealed with a key made of SESSION_SECRET (server) AND a random
//    half that only the cookie carries, and the ciphertext lives in KV. The cookie alone has nothing in it, the KV
//    alone cannot be decrypted, and signing out deletes the KV entry, so a copied cookie stops working at once.
const b64u = (b) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const rand = (n) => b64u(crypto.getRandomValues(new Uint8Array(n)));

async function createSession(env, token) {
  if (!env.SESSIONS) return seal(env.SESSION_SECRET, { t: token }, SESSION_TTL);
  const sid = rand(16);
  const half = rand(32);
  await env.SESSIONS.put('s:' + sid, await seal(`${env.SESSION_SECRET}:${half}`, { t: token }, SESSION_TTL), { expirationTtl: SESSION_TTL / 1000 });
  return `v2.${sid}.${half}`;
}

async function readSession(env, cookieHeader) {
  const raw = readCookie(cookieHeader, SESSION);
  if (!raw) return null;
  if (!env.SESSIONS) return open(env.SESSION_SECRET, raw);
  const m = /^v2\.([\w-]+)\.([\w-]+)$/.exec(raw);
  if (!m) return null;
  const stored = await env.SESSIONS.get('s:' + m[1]);
  return stored ? open(`${env.SESSION_SECRET}:${m[2]}`, stored) : null;
}

/** Revoke one OAuth token at GitHub so a copied cookie or leaked token is dead, not just forgotten. Best effort. */
async function revoke(env, token) {
  try {
    const r = await fetch(`${env.GITHUB_API_URL || 'https://api.github.com'}/applications/${encodeURIComponent(env.GITHUB_CLIENT_ID)}/token`, {
      method: 'DELETE',
      headers: { Authorization: 'Basic ' + btoa(`${env.GITHUB_CLIENT_ID}:${env.GITHUB_CLIENT_SECRET}`), Accept: 'application/vnd.github+json', 'Content-Type': 'application/json', 'User-Agent': 'rico', 'X-GitHub-Api-Version': '2022-11-28' },
      body: JSON.stringify({ access_token: token }),
      signal: AbortSignal.timeout(5000),
    });
    return r.status === 204 || r.status === 404; // 404: GitHub no longer knows the token, which is as good
  } catch {
    return false;
  }
}

// Fixed-window rate limits (Workers Rate Limiting bindings; absent locally and in tests, then unlimited), per client IP.
async function allowed(binding, request) {
  if (!binding) return true;
  try {
    return (await binding.limit({ key: request.headers.get('CF-Connecting-IP') || 'anonymous' })).success;
  } catch {
    return true; // a limiter failure must not take the app down
  }
}

async function destroySession(env, cookieHeader) {
  const m = /^v2\.([\w-]+)\.[\w-]+$/.exec(readCookie(cookieHeader, SESSION) || '');
  if (env.SESSIONS && m) await env.SESSIONS.delete('s:' + m[1]);
}

function missingConfig(env) {
  return ['GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET', 'SESSION_SECRET'].filter((k) => !env[k]);
}

async function login(request, env, url) {
  const state = randomState();
  const sealed = await seal(env.SESSION_SECRET, { state, ret: safeReturn(url.searchParams.get('return')) }, OAUTH_TTL);
  const auth = new URL('/login/oauth/authorize', env.GITHUB_OAUTH_URL || 'https://github.com');
  auth.search = new URLSearchParams({ client_id: env.GITHUB_CLIENT_ID, redirect_uri: url.origin + '/auth/callback', scope: env.OAUTH_SCOPE || 'repo', state, allow_signup: 'false' });
  return new Response(null, { status: 302, headers: { Location: auth.toString(), 'Set-Cookie': setCookie(OAUTH, sealed, { maxAge: 600, secure: url.protocol === 'https:' }), 'Cache-Control': 'no-store' } });
}

async function callback(request, env, url) {
  const secure = url.protocol === 'https:';
  const clear = setCookie(OAUTH, '', { maxAge: 0, secure });
  const flow = await open(env.SESSION_SECRET, readCookie(request.headers.get('Cookie'), OAUTH));
  const state = url.searchParams.get('state');
  const code = url.searchParams.get('code');
  if (url.searchParams.get('error')) return page(400, 'GitHub sign-in was cancelled or refused.');
  if (!flow || !state || flow.state !== state || !code) return page(400, 'That sign-in attempt is not valid or has expired. Please try again.');
  let tok;
  try {
    const r = await fetch(new URL('/login/oauth/access_token', env.GITHUB_OAUTH_URL || 'https://github.com'), {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'User-Agent': 'rico' },
      body: JSON.stringify({ client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET, code, redirect_uri: url.origin + '/auth/callback' }),
    });
    tok = await r.json();
  } catch {
    return page(502, 'Could not reach GitHub to finish signing in.');
  }
  if (!tok.access_token) return page(400, `GitHub did not grant access${tok.error_description ? ': ' + tok.error_description : ''}.`);
  const session = await createSession(env, tok.access_token);
  const headers = new Headers({ Location: flow.ret || '/', 'Cache-Control': 'no-store' });
  headers.append('Set-Cookie', setCookie(SESSION, session, { maxAge: SESSION_TTL / 1000, secure }));
  headers.append('Set-Cookie', clear);
  return new Response(null, { status: 302, headers });
}

// Preview mode: signed-out visitors can read PUBLIC pull requests (never post). Requests use the optional PREVIEW_TOKEN
// secret (a token with no private access, only to lift GitHub's anonymous rate limit) or none, and good responses are
// cached at the edge for a minute so many visitors share one GitHub call.
const PREVIEW_GET = new Set(['/api/pr', '/api/file', '/api/dir', '/api/raw', '/api/comments', '/api/icon']);
const PREVIEW_HINT = ' Preview mode only reads public repositories; sign in with GitHub for private ones.';

async function preview(env, request, url) {
  if (url.pathname === '/api/me') return json(200, { hosted: true, preview: true });
  if (request.method !== 'GET' || !PREVIEW_GET.has(url.pathname)) return json(401, { error: 'Sign in with GitHub to comment.', signin: true });
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const key = new Request(url.toString(), { method: 'GET' });
  // a file at a full commit sha never changes: the visitor's browser keeps it for good, the edge for a day (a public
  // repository can turn private, and the edge copy is shared)
  const pinned = url.pathname === '/api/file' && /^[0-9a-f]{40}$/i.test(url.searchParams.get('ref') || '');
  const forBrowser = (res) => {
    if (!pinned) return res;
    const headers = new Headers(res.headers);
    headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    return new Response(res.body, { status: res.status, headers });
  };
  if (cache) { const hit = await cache.match(key); if (hit) return forBrowser(hit); }
  if (!(await allowed(env.PREVIEW_LIMIT, request))) { // protects the shared PREVIEW_TOKEN (and GitHub's rate limit) from one visitor
    return json(429, { error: 'Too many requests from this network. Wait a minute, or sign in with GitHub to use your own rate limit.', signin: true }, { 'Retry-After': '60' });
  }
  const github = createGithub({ apiUrl: env.GITHUB_API_URL || 'https://api.github.com', getToken: () => env.PREVIEW_TOKEN || '', readOnly: true });
  const res = await github.route('GET', url, async () => ({}));
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const gate = [401, 403, 404].includes(res.status);
    return json(res.status, { error: (body.error || 'GitHub error') + (gate ? PREVIEW_HINT : ''), signin: gate });
  }
  if (url.pathname === '/api/pr') {
    const text = await res.text();
    if (JSON.parse(text).isPrivate) return json(404, { error: 'GitHub: Not Found.' + PREVIEW_HINT, signin: true }); // never show private data without sign-in
    const out = new Response(text, { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=60' } });
    if (cache) await cache.put(key, out.clone());
    return out;
  }
  if (url.pathname === '/api/file') {
    const out = new Response(await res.text(), { status: 200, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': pinned ? 'public, max-age=86400' : 'public, max-age=60' } });
    if (cache) await cache.put(key, out.clone());
    return forBrowser(out);
  }
  return res;
}

async function api(request, env, url) {
  // cross-site requests and forged POSTs: a custom header forces a CORS preflight, and Origin must match
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    const origin = request.headers.get('Origin');
    if (request.headers.get('X-Rico') !== '1' || (origin && origin !== url.origin)) return json(403, { error: 'forbidden' });
  }
  const sess = await readSession(env, request.headers.get('Cookie'));
  if (url.pathname === '/api/event') return flowEvent(request, env, url, sess);
  if (!sess?.t) return preview(env, request, url);
  if (url.pathname === '/api/image') return uploadImage(request, env, url);
  const github = createGithub({
    apiUrl: env.GITHUB_API_URL || 'https://api.github.com',
    getToken: () => {
      if (!sess?.t) throw new HttpError(401, 'Sign in with GitHub to continue.');
      return sess.t;
    },
  });
  const res = await github.route(request.method, url, () => request.json().catch(() => { throw new HttpError(400, 'invalid json'); }));
  if (res.status === 401) { // not signed in, or GitHub revoked the token: either way, sign in again
    const body = await res.json().catch(() => ({}));
    // the token is dead: drop the session too, so the browser is simply signed out (and can sign in again) instead of stuck
    await destroySession(env, request.headers.get('Cookie')).catch(() => {});
    return json(401, { error: body.error || 'Sign in with GitHub to continue.', signin: true }, { 'Set-Cookie': setCookie(SESSION, '', { maxAge: 0, secure: url.protocol === 'https:' }) });
  }
  if (url.pathname === '/api/me' && res.ok) {
    const me = await res.json();
    record(env, me.login, 'load');
    return json(200, { ...me, hosted: true, images: storeOf(env)?.kind || false });
  }
  if (request.method === 'POST' && res.ok && Object.hasOwn(COMMENT_KINDS, url.pathname)) {
    const out = await res.clone().json().catch(() => ({}));
    record(env, (out.comment || out).user, 'comment', COMMENT_KINDS[url.pathname]);
  }
  return res;
}

// ---- images (#25) ----------------------------------------------------------------------------------
// Optional: a pasted image goes to the store src/image-store.js picks (an R2 binding, or any S3-compatible bucket), under the
// SHA-256 of its stripped bytes, and is linked from the comment. Without a store the page does not take images at all.
// The name cannot be guessed, but anyone with the link can open the image, as with GitHub's own attachments; GitHub's image
// proxy fetches it from there.
const IMG_HEADERS = {
  'Cache-Control': 'public, max-age=31536000, immutable',
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'cross-origin',
  'Content-Disposition': 'inline',
};
const storeOf = (env) => { try { return imageStore(env); } catch (e) { console.error(JSON.stringify({ event: 'image_config', message: e.message })); return null; } };

async function uploadImage(request, env, url) {
  if (request.method !== 'POST') return json(405, { error: 'method not allowed' });
  const store = storeOf(env);
  if (!store) return json(501, { error: 'Image uploads are not set up on this server.' });
  if (!(await allowed(env.IMAGE_LIMIT, request))) return json(429, { error: 'Too many images at once. Wait a minute and try again.' }, { 'Retry-After': '60' });
  const big = () => json(413, { error: `An image can be at most ${MAX_STORED / 1024 / 1024} MB once shrunk.` });
  if (Number(request.headers.get('Content-Length') || 0) > MAX_STORED) return big();
  const raw = new Uint8Array(await request.arrayBuffer());
  if (raw.length > MAX_STORED) return big();
  if (!raw.length) return json(400, { error: 'empty image' });
  let img;
  try { img = stripMetadata(raw); } catch (e) { return json(e.status || 415, { error: e.message }); }
  const name = await imageName(img.bytes, img.kind);
  try {
    const link = await store.put({ bytes: img.bytes, kind: img.kind, name, origin: url.origin });
    return json(200, { url: link, bytes: img.bytes.length });
  } catch (e) {
    return json(e.status || 502, { error: e.message || 'The image could not be stored.' });
  }
}

async function serveImage(request, env, url) {
  const m = IMG_PATH.exec(url.pathname);
  const store = m && storeOf(env);
  if (!store?.servesImg || (request.method !== 'GET' && request.method !== 'HEAD')) return new Response('Not found', { status: 404 });
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const ckey = new Request(url.origin + url.pathname, { method: 'GET' });
  if (cache) { const hit = await cache.match(ckey); if (hit) return hit; } // the edge copy spares a read from the store
  const bytes = await store.get(m[1] + '.' + m[2]).catch(() => null);
  if (!bytes) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const res = new Response(request.method === 'HEAD' ? null : bytes, { status: 200, headers: { 'Content-Type': typeOfExt(m[2]), ...IMG_HEADERS } });
  if (cache && request.method === 'GET') await cache.put(ckey, res.clone());
  return res;
}

// ---- usage ----------------------------------------------------------------------------------------
// Distinct signed-in users (DAU / WAU / MAU) and the comments each one posts, when the AU Analytics Engine dataset
// (active_users) is bound, so the most active users can be named. Query it with `npm run usage`.
//   index1: the GitHub login, lowercased (logins are case-insensitive); blob1: the login as GitHub spells it
//   blob2: 'load' (an app load: /api/me) or 'comment' (a comment posted through Rico)
//   blob3: for a comment, which kind: 'line', 'general', 'reply' or 'pending' (added to a pending review)
// The first points (2026-11-24, before logins were stored) carry a 32-hex pseudonymous id instead, and some no blob2.
const COMMENT_KINDS = { '/api/comment': 'line', '/api/pr-comment': 'general', '/api/reply': 'reply', '/api/pending/add': 'pending' };

function record(env, login, event, kind = '') {
  if (!env.AU || typeof login !== 'string' || !login || login === 'ghost') return;
  try {
    env.AU.writeDataPoint({ indexes: [login.toLowerCase()], blobs: [login, event, kind], doubles: [1] }); // fire-and-forget
  } catch { /* usage counting must never break the app */ }
}

// What the review-flow layers are used for, to see which are worth keeping: a login and an event kind, no content (privacy page).
//   blob2: 'flow';  blob3: '<kind>:<detail>': 'overlay-off:<overlay>', 'step:<position>', 'comment:<layer a comment was posted on>'
const FLOW_EVENTS = new Set(['overlay-off', 'step', 'comment']);
async function flowEvent(request, env, url, sess) {
  const gone = () => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  if (request.method !== 'POST' || !sess?.t) return gone();
  const b = await request.json().catch(() => null);
  if (!FLOW_EVENTS.has(b?.kind) || !/^[\w:.-]{0,40}$/.test(b.detail ?? '')) return gone();
  const github = createGithub({ apiUrl: env.GITHUB_API_URL || 'https://api.github.com', getToken: () => sess.t });
  const me = await github.route('GET', new URL('/api/me', url), async () => ({})).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (me?.login) record(env, me.login, 'flow', `${b.kind}:${b.detail ?? ''}`);
  return gone();
}

// ---- client errors ----------------------------------------------------------------------------------
// public/report.js posts uncaught browser errors here; they are written to Workers Logs (observability) as one JSON
// line each: message, stack, script location and user agent. No login, cookie, IP or page address is logged.
async function clientError(request, env, url) {
  if (request.method !== 'POST') return json(405, { error: 'method not allowed' });
  const origin = request.headers.get('Origin');
  if (request.headers.get('X-Rico') !== '1' || (origin && origin !== url.origin)) return json(403, { error: 'forbidden' });
  if (!(await allowed(env.ERROR_LIMIT, request))) return json(429, { error: 'slow down' }, { 'Retry-After': '60' });
  let r;
  try { r = JSON.parse((await request.text()).slice(0, 8192)); } catch { return json(400, { error: 'invalid json' }); }
  const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : undefined);
  console.error(JSON.stringify({ event: 'client_error', message: str(r?.message, 300), stack: str(r?.stack, 1500), source: str(r?.source, 200), line: Number.isFinite(r?.line) ? r.line : undefined, ua: str(request.headers.get('User-Agent'), 200) }));
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}

const worker = {
  async fetch(request, env) {
    const url = new URL(request.url);
    const p = url.pathname;
    if (p.startsWith('/auth/') || p.startsWith('/api/')) {
      const missing = missingConfig(env);
      if (missing.length) return json(500, { error: `Server is not configured: missing ${missing.join(', ')}.` });
      if (p === '/auth/login' && request.method === 'GET') return login(request, env, url);
      if (p === '/auth/callback' && request.method === 'GET') return callback(request, env, url);
      if (p === '/auth/logout' && request.method === 'POST') {
        if (request.headers.get('X-Rico') !== '1') return json(403, { error: 'forbidden' });
        const sess = await readSession(env, request.headers.get('Cookie')).catch(() => null);
        const revoked = sess?.t ? await revoke(env, sess.t) : false; // the token dies at GitHub too, not just here
        await destroySession(env, request.headers.get('Cookie'));
        return json(200, { ok: true, revoked }, { 'Set-Cookie': setCookie(SESSION, '', { maxAge: 0, secure: url.protocol === 'https:' }) });
      }
      if (p === '/api/client-error') return clientError(request, env, url);
      if (p.startsWith('/api/')) return api(request, env, url);
      return json(404, { error: 'not found' });
    }
    if (p.startsWith('/img/')) return serveImage(request, env, url);
    // A PR page (/github.com/o/r/7@abc1234) is the app. Serve index.html for it here: left to Workers Assets, the
    // single-page fallback first 307-redirects the path to its canonical encoding (/github.com/o/r/7%40abc1234).
    if (parsePrPath(p) && (request.method === 'GET' || request.method === 'HEAD')) {
      return env.ASSETS.fetch(new Request(new URL('/', url), { method: request.method, headers: request.headers }));
    }
    return env.ASSETS.fetch(request); // the app; unknown paths fall back to index.html (see wrangler.toml)
  },
};

// every response, including the static app, carries the CSP / framing headers
export default { fetch: async (request, env) => secure(await worker.fetch(request, env)) };
