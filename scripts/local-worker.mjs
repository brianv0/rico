// The Cloudflare Worker (src/worker.js) run in Node behind a plain HTTP server, with public/ and the vendored libraries
// standing in for Workers Assets. No sign-in is configured, so every visitor is signed out: the hosted app's preview mode.
// Used by scripts/snapshot-explore.mjs (to save what a signed-out page reads) and e2e/explore.mjs (to check the saved copy).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import worker from '../src/worker.js';
import { vendorFiles, VENDOR_REWRITES, rewriteVendor } from '../src/vendor-map.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(root, 'public');
const VENDOR = vendorFiles(path.join(root, 'node_modules'));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };

/** Workers Assets, near enough: a file of public/ (or a vendored one), and the app itself for every path that names no file. */
export const ASSETS = {
  async fetch(request) {
    let rel = new URL(request.url).pathname;
    try { rel = decodeURIComponent(rel); } catch { /* served as the app below */ }
    if (rel === '/') rel = '/index.html';
    else if (/^\/(privacy|terms)$/.test(rel)) rel += '.html';
    const vendor = Object.hasOwn(VENDOR, rel) ? VENDOR[rel] : null;
    let file = vendor || path.normalize(path.join(PUBLIC, rel));
    if ((!vendor && !file.startsWith(PUBLIC + path.sep)) || !fs.existsSync(file) || !fs.statSync(file).isFile()) file = path.join(PUBLIC, 'index.html'); // not_found_handling = "single-page-application"
    const body = vendor && Object.hasOwn(VENDOR_REWRITES, rel) ? rewriteVendor(rel, fs.readFileSync(file, 'utf8')) : fs.readFileSync(file);
    return new Response(request.method === 'HEAD' ? null : body, { status: 200, headers: { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' } });
  },
};

const HOP = new Set(['connection', 'keep-alive', 'transfer-encoding', 'content-length', 'host']);

/**
 * @param {{ env?: object, port?: number, tap?: (request: Request, response: Response) => void | Promise<void> }} o
 *   env: added to the Worker's environment (PREVIEW_TOKEN, GITHUB_API_URL, EXPLORE_SNAPSHOT…)
 *   tap: sees every /api request with a copy of its answer, before the browser does
 * @returns {Promise<{ port: number, origin: string, busy: () => number, close: () => Promise<void> }>}  busy: /api requests still being answered
 */
export async function startLocalWorker({ env = {}, port = 0, tap } = {}) {
  const workerEnv = { GITHUB_CLIENT_ID: 'local', GITHUB_CLIENT_SECRET: 'local', SESSION_SECRET: 'local-worker-not-a-secret', ASSETS, ...env };
  let busy = 0;
  const server = http.createServer(async (req, res) => {
    const isApi = req.url.startsWith('/api/');
    if (isApi) busy++;
    try {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) if (!HOP.has(k)) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
      const request = new Request(`http://localhost:${server.address().port}${req.url}`, { method: req.method, headers, body: req.method === 'GET' || req.method === 'HEAD' ? undefined : Buffer.concat(chunks) });
      const out = await worker.fetch(request, workerEnv);
      const body = Buffer.from(await out.arrayBuffer());
      if (tap && isApi) await tap(request, new Response(body, { status: out.status, headers: out.headers }));
      const send = {};
      for (const [k, v] of out.headers) if (k !== 'set-cookie') send[k] = v;
      const cookies = out.headers.getSetCookie();
      if (cookies.length) send['set-cookie'] = cookies;
      res.writeHead(out.status, send);
      res.end(body);
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(String(e?.stack || e));
    } finally {
      if (isApi) busy--;
    }
  });
  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
  const at = server.address().port;
  return { port: at, origin: `http://localhost:${at}`, busy: () => busy, close: () => new Promise((resolve) => { server.closeAllConnections?.(); server.close(() => resolve()); }) };
}
