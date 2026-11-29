#!/usr/bin/env node
// Rico server: serves the UI and proxies a handful of GitHub API calls so the token never
// reaches the browser. Node >= 22.
//
// Configuration (environment, or flags for the first two):
//   PORT / --port N           listen port (default 4317; 0 picks a free one)
//   HOST / --host ADDR        listen address (default 127.0.0.1; the Docker image sets 0.0.0.0, publish it on loopback only)
//   GITHUB_TOKEN | GH_TOKEN   the GitHub token; else GITHUB_TOKEN_FILE (a path, e.g. a Docker secret); else `gh auth token`
//   GITHUB_API_URL            GitHub Enterprise: https://ghe.example.com/api/v3
//   RICO_ALLOWED_HOSTS        extra Host header names to accept, comma separated (e.g. rico.lan). Opt-in: see the DNS rebinding check below.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createGithub, HttpError } from './src/github.js';
import { vendorFiles } from './src/vendor-map.js';
import { SEC, secure } from './src/security.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const API = (process.env.GITHUB_API_URL || 'https://api.github.com').replace(/\/$/, '');

let cachedToken = null;
let tokenSource = '';
function token() {
  if (cachedToken) return cachedToken;
  let t = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (t) tokenSource = process.env.GITHUB_TOKEN ? 'GITHUB_TOKEN' : 'GH_TOKEN';
  if (!t && process.env.GITHUB_TOKEN_FILE) {
    try {
      t = fs.readFileSync(process.env.GITHUB_TOKEN_FILE, 'utf8').trim();
      tokenSource = `GITHUB_TOKEN_FILE (${process.env.GITHUB_TOKEN_FILE})`;
    } catch (e) {
      throw new HttpError(401, `Cannot read GITHUB_TOKEN_FILE (${e.code || e.message}).`);
    }
  }
  if (!t) {
    try {
      t = execFileSync('gh', ['auth', 'token'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
      if (t) tokenSource = '`gh auth token`';
    } catch {
      /* no gh */
    }
  }
  if (!t) throw new HttpError(401, 'No GitHub token. Set GITHUB_TOKEN (or GH_TOKEN, or GITHUB_TOKEN_FILE), or run `gh auth login`, then retry.');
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

const HOST_OK = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;
// Names beyond loopback are opt-in: the server acts with your token, so a page on another origin must not be able to reach it
// by pointing a hostname it controls at this machine (DNS rebinding). Only list names you control.
const EXTRA_HOSTS = new Set((process.env.RICO_ALLOWED_HOSTS || '').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean));
const hostOk = (h) => HOST_OK.test(h) || EXTRA_HOSTS.has(h.toLowerCase().replace(/:\d+$/, ''));

const server = http.createServer(async (req, res) => {
  const send = (status, body, type = 'application/json') => {
    res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', ...SEC });
    res.end(typeof body === 'string' ? body : JSON.stringify(body));
  };
  try {
    // Defend the local token against DNS rebinding and cross-site requests.
    if (!hostOk(req.headers.host || '')) throw new HttpError(403, EXTRA_HOSTS.size ? 'bad host' : 'bad host (set RICO_ALLOWED_HOSTS to serve it under another name)');
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/healthz') return send(200, { ok: true }); // liveness only: no token, no GitHub call (Docker HEALTHCHECK)
    if (!url.pathname.startsWith('/api/')) return serveStatic(req, res);
    if (req.method === 'POST' && req.headers['x-rico'] !== '1') throw new HttpError(403, 'missing X-Rico header');
    if (url.pathname === '/api/me') { // local: the server's own token, nothing to sign into; its login is "you" for edit/delete
      const me = await github.route('GET', url, async () => ({}));
      return send(200, { hosted: false, ...(me.ok ? await me.json() : {}) });
    }
    const out = secure(await github.route(req.method, url, () => readJson(req))); // the route's own headers (e.g. /api/raw's stricter CSP) win
    res.writeHead(out.status, Object.fromEntries(out.headers));
    return res.end(Buffer.from(await out.arrayBuffer()));
    throw new HttpError(404, 'not found');
  } catch (e) {
    send(e.status || 500, { error: e.message || String(e) });
  }
});

const flag = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
const port = Number(flag('--port') ?? process.env.PORT ?? 4317);
const host = flag('--host') ?? process.env.HOST ?? '127.0.0.1';
const loopback = /^(127\.|localhost$|::1$|\[::1\]$)/.test(host);

server.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? `Port ${port} is already in use. Try PORT=${port + 1} (or --port).` : `Cannot start: ${e.message}`);
  process.exit(1);
});
server.listen(port, host, () => { // port 0 picks a free one (the tests do this); print the real port
  console.log(`Rico running at http://localhost:${server.address().port}`);
  let ok = true;
  try { token(); } catch { ok = false; }
  console.log(ok ? `GitHub token: ${tokenSource}.` : 'No GitHub token yet: set GITHUB_TOKEN (or GITHUB_TOKEN_FILE), or run `gh auth login`.');
  if (!loopback) console.log(`Listening on ${host}: anyone who can reach this port acts with your token. Publish it on loopback only (-p 127.0.0.1:${server.address().port}:${server.address().port}).`);
});

// As PID 1 in a container nothing else handles these: without them `docker stop` waits 10s and kills.
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { server.close(() => process.exit(0)); server.closeAllConnections(); });
