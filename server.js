#!/usr/bin/env node
// Rico server: serves the UI and proxies a handful of GitHub API calls so the token never
// reaches the browser. Node >= 18, no dependencies.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createGithub, HttpError } from './src/github.js';
import { vendorFiles } from './src/vendor-map.js';
import { SEC, secure } from './src/security.js';
import { MAX_STORED, stripMetadata, imageName, IMG_PATH, typeOfExt } from './src/images.js';
import { imageStore } from './src/image-store.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const API = (process.env.GITHUB_API_URL || 'https://api.github.com').replace(/\/$/, '');

let cachedToken = null;
function token() {
  if (cachedToken) return cachedToken;
  let t = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (!t) {
    try {
      t = execFileSync('gh', ['auth', 'token'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    } catch {
      /* no gh */
    }
  }
  if (!t) throw new HttpError(401, 'No GitHub token. Set GITHUB_TOKEN (or GH_TOKEN), or run `gh auth login`, then retry.');
  return (cachedToken = t);
}

const github = createGithub({ getToken: token, apiUrl: API });

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json', '.ttf': 'font/ttf', '.wasm': 'application/wasm' };

// Diagram renderers are optional dependencies, served from node_modules when installed.
const VENDOR = vendorFiles(path.join(path.dirname(fileURLToPath(import.meta.url)), 'node_modules'));

function serveStatic(req, res) {
  const url = new URL(req.url, 'http://x');
  let rel;
  try { rel = decodeURIComponent(url.pathname); } catch { rel = url.pathname; } // malformed escapes just 404 below
  if (rel === '/') rel = '/index.html';
  else if (!path.extname(rel) && /^\/(privacy|terms)$/.test(rel)) rel += '.html'; // the legal pages, as the hosted app serves them
  const vendor = Object.hasOwn(VENDOR, rel) ? VENDOR[rel] : null;
  const file = vendor || path.normalize(path.join(ROOT, rel));
  const stream = (f) => fs.createReadStream(f).on('error', () => res.destroy()).pipe(res); // a vanished file must not crash the server
  if ((!vendor && !file.startsWith(ROOT + path.sep)) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    // a linkable PR path like /github.com/o/r/7@abc1234 is the single-page app; a missing asset stays a 404
    if ((!path.extname(rel) || rel.startsWith('/github.com/')) && !rel.startsWith('/api/') && !rel.startsWith('/vendor/')) { // a branch may look like a file (v1.2)
      res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-cache', ...SEC });
      stream(path.join(ROOT, 'index.html'));
      return;
    }
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', ...SEC }).end('not found');
    return;
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache', ...SEC });
  stream(file);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 2_000_000) {
        reject(new HttpError(413, 'body too large'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        reject(new HttpError(400, 'invalid json'));
      }
    });
    req.on('error', reject);
  });
}

// Pasted images (#25): optional, off unless configured (see src/image-store.js for every setting). Locally that is
// RICO_GITHUB_SESSION (GitHub's own attachments, with your github.com session), an S3-compatible bucket (IMAGE_S3_*), or
// RICO_IMAGE_DIR (files on this machine: for development and tests, since GitHub cannot load them from here).
const IMAGE_DIR = process.env.RICO_IMAGE_DIR || '';
const images = imageStore(process.env, {
  local: true,
  dir: {
    write: async (name, bytes) => { fs.mkdirSync(IMAGE_DIR, { recursive: true }); fs.writeFileSync(path.join(IMAGE_DIR, name), bytes); },
    read: async (name) => { try { return new Uint8Array(fs.readFileSync(path.join(IMAGE_DIR, name))); } catch { return null; } },
  },
  repoId: async (owner, repo) => {
    const r = await fetch(`${API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, { headers: { Authorization: `Bearer ${token()}`, Accept: 'application/vnd.github+json', 'User-Agent': 'rico' } });
    if (!r.ok) throw new HttpError(r.status, `GitHub: could not read ${owner}/${repo} (${r.status}).`);
    return (await r.json()).id;
  },
});
function readBytes(req, max) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => { size += c.length; if (size > max) { reject(new HttpError(413, `An image can be at most ${max / 1048576} MB once shrunk.`)); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(new Uint8Array(Buffer.concat(chunks))));
    req.on('error', reject);
  });
}
async function uploadImage(req, url) {
  if (!images) throw new HttpError(501, 'Image uploads are not set up on this server.');
  let img;
  try { img = stripMetadata(await readBytes(req, MAX_STORED)); } catch (e) { throw new HttpError(e.status || 415, e.message); }
  const name = await imageName(img.bytes, img.kind);
  const q = url.searchParams;
  const ctx = { owner: q.get('owner') || '', repo: q.get('repo') || '', number: /^\d+$/.test(q.get('number') || '') ? q.get('number') : '' };
  try {
    return { url: await images.put({ bytes: img.bytes, kind: img.kind, name, ctx, origin: `http://${req.headers.host}` }), bytes: img.bytes.length };
  } catch (e) { throw new HttpError(e.status || 502, e.message); }
}

const HOST_OK = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

const server = http.createServer(async (req, res) => {
  const send = (status, body, type = 'application/json') => {
    res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', ...SEC });
    res.end(typeof body === 'string' ? body : JSON.stringify(body));
  };
  try {
    // Defend the local token against DNS rebinding and cross-site requests.
    if (!HOST_OK.test(req.headers.host || '')) throw new HttpError(403, 'bad host');
    const url = new URL(req.url, 'http://x');
    const im = IMG_PATH.exec(url.pathname);
    if (im) {
      const bytes = images?.servesImg ? await images.get(`${im[1]}.${im[2]}`).catch(() => null) : null;
      if (!bytes) return send(404, { error: 'not found' });
      res.writeHead(200, { ...SEC, 'Content-Type': typeOfExt(im[2]), 'Cache-Control': 'public, max-age=31536000, immutable', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox" });
      return res.end(bytes);
    }
    if (!url.pathname.startsWith('/api/')) return serveStatic(req, res);
    if (req.method === 'POST' && req.headers['x-rico'] !== '1') throw new HttpError(403, 'missing X-Rico header');
    if (url.pathname === '/api/image' && req.method === 'POST') return send(200, await uploadImage(req, url));
    if (url.pathname === '/api/event') { res.writeHead(204); return res.end(); } // usage events are only counted by the hosted app
    if (url.pathname === '/api/me') { // local: the server's own token, nothing to sign into; its login is "you" for edit/delete
      const me = await github.route('GET', url, async () => ({}));
      return send(200, { hosted: false, ...(me.ok ? await me.json() : {}), images: images?.kind || false });
    }
    const out = secure(await github.route(req.method, url, () => readJson(req))); // the route's own headers (e.g. /api/raw's stricter CSP) win
    res.writeHead(out.status, Object.fromEntries(out.headers));
    return res.end(Buffer.from(await out.arrayBuffer()));
    throw new HttpError(404, 'not found');
  } catch (e) {
    send(e.status || 500, { error: e.message || String(e) });
  }
});

const argPort = process.argv.indexOf('--port');
const port = Number(argPort > 0 ? process.argv[argPort + 1] : process.env.PORT || 4317);
server.listen(port, '127.0.0.1', () => { // port 0 picks a free one (the tests do this); print the real port
  console.log(`Rico running at http://localhost:${server.address().port}`);
  if (!process.env.GITHUB_TOKEN && !process.env.GH_TOKEN) console.log('Using `gh auth token` for GitHub access (or set GITHUB_TOKEN).');
  const why = { github: 'GitHub attachments, with your github.com session (RICO_GITHUB_SESSION)', s3: `S3 bucket ${process.env.IMAGE_S3_BUCKET}`, dir: `${IMAGE_DIR} (GitHub cannot load these: for development only)` };
  console.log(images ? `Pasted images: ${why[images.kind]}.` : 'Pasted images: off (set RICO_GITHUB_SESSION, IMAGE_S3_* or RICO_IMAGE_DIR to turn them on).');
});
