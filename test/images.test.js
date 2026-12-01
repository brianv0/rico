// Pasted images (#25): format check, metadata stripping, the worker's upload and serving routes.
import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { sniff, stripMetadata, imageName, MAX_STORED } from '../src/images.js';
import { fitSide, altFor } from '../public/paste.js';

const enc = (s) => new TextEncoder().encode(s);
const cat = (...a) => { const p = a.map((x) => (typeof x === 'string' ? enc(x) : x instanceof Uint8Array ? x : Uint8Array.from(x))); const o = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of p) { o.set(x, i); i += x.length; } return o; };
const has = (b, s) => Buffer.from(b).includes(Buffer.from(s));
const be32 = (n) => [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255];
const le32 = (n) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, n >>> 24];
const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
const chunk = (type, data) => { const d = typeof data === 'string' ? enc(data) : data; return cat(be32(d.length), type, d, be32(crc(cat(type, d)))); };

// a real 1x1 PNG, with a text chunk and an EXIF chunk that must go
const png = cat([0x89], 'PNG\r\n\x1a\n',
  chunk('IHDR', Uint8Array.from([...be32(1), ...be32(1), 8, 2, 0, 0, 0])),
  chunk('tEXt', 'Author\0Jane Q. Reviewer'),
  chunk('eXIf', 'MM\0*GPS 37.7749 N 122.4194 W'),
  chunk('IDAT', zlib.deflateSync(Buffer.from([0, 255, 0, 0]))),
  chunk('iTXt', 'XML:com.adobe.xmp\0\0\0\0\0<x:xmpmeta/>'),
  chunk('IEND', new Uint8Array()));
// a JPEG skeleton: SOI, APP0 JFIF, APP1 EXIF, COM, DQT, SOS + data, EOI
const seg = (m, s) => { const d = enc(s); return cat([0xff, m], [(d.length + 2) >> 8, (d.length + 2) & 255], d); };
const jpeg = cat([0xff, 0xd8], seg(0xe0, 'JFIF\0\x01\x01'), seg(0xe1, 'Exif\0\0GPS 37.7749 N'), seg(0xfe, 'shot on my phone'), seg(0xdb, 'qqqq'), seg(0xda, 'scan'), [1, 2, 3, 0xff, 0x00, 4], [0xff, 0xd9]);
// a WebP with VP8X (EXIF and XMP flags set), an image chunk, EXIF and XMP chunks
const wchunk = (t, s) => { const d = enc(s); return cat(t, le32(d.length), d, d.length & 1 ? [0] : []); };
const wbody = cat('WEBP', cat('VP8X', le32(10), [0x2c, 0, 0, 0, 0, 0, 0, 0, 0, 0]), wchunk('VP8L', 'pixels!'), wchunk('EXIF', 'GPS 37.7749 N'), wchunk('XMP ', '<x:xmpmeta/>'));
const webp = cat('RIFF', le32(wbody.length), wbody);
// a GIF: header, 1x1, global table of 2, comment extension, NETSCAPE loop, image, trailer
const gif = cat('GIF89a', [1, 0, 1, 0, 0x80, 0, 0], [0, 0, 0, 255, 255, 255],
  [0x21, 0xfe, 9], 'secret 42', [0],
  [0x21, 0xff, 11], 'NETSCAPE2.0', [3, 1, 0, 0, 0],
  [0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0], [2, 2, 0x4c, 0x01, 0], [0x3b]);

test('sniff knows PNG, JPEG, WebP and GIF by their bytes, and nothing else', () => {
  assert.deepEqual([png, jpeg, webp, gif].map(sniff), ['png', 'jpeg', 'webp', 'gif']);
  assert.equal(sniff(enc('<svg xmlns="http://www.w3.org/2000/svg"/>')), null, 'SVG can carry script: refused');
  assert.equal(sniff(enc('<html>')), null);
  assert.equal(sniff(new Uint8Array()), null);
});

test('stripMetadata drops EXIF, XMP, text and comments, and keeps the picture', () => {
  const p = stripMetadata(png);
  assert.equal(p.kind, 'png');
  for (const s of ['Jane', 'GPS', 'xmpmeta', 'tEXt', 'eXIf']) assert.ok(!has(p.bytes, s), 'png still has ' + s);
  for (const s of ['IHDR', 'IDAT', 'IEND']) assert.ok(has(p.bytes, s), 'png lost ' + s);
  const j = stripMetadata(jpeg);
  for (const s of ['Exif', 'GPS', 'my phone']) assert.ok(!has(j.bytes, s), 'jpeg still has ' + s);
  assert.ok(has(j.bytes, 'JFIF') && has(j.bytes, 'qqqq') && has(j.bytes, 'scan'));
  assert.deepEqual([...j.bytes.slice(-2)], [0xff, 0xd9]);
  const w = stripMetadata(webp);
  for (const s of ['EXIF', 'GPS', 'xmpmeta']) assert.ok(!has(w.bytes, s), 'webp still has ' + s);
  assert.ok(has(w.bytes, 'pixels!'));
  const vp8x = Buffer.from(w.bytes).indexOf('VP8X');
  assert.equal(w.bytes[vp8x + 8] & 0x2c, 0, 'the EXIF/XMP/ICC flags are cleared');
  assert.equal(new DataView(w.bytes.buffer).getUint32(4, true), w.bytes.length - 8, 'RIFF size is right');
  const g = stripMetadata(gif);
  assert.ok(!has(g.bytes, 'secret'));
  assert.ok(has(g.bytes, 'NETSCAPE2.0'), 'an animation keeps looping');
  assert.equal(g.bytes.at(-1), 0x3b);
});

test('stripMetadata refuses what is not an image, and broken images', () => {
  assert.throws(() => stripMetadata(enc('<svg onload="alert(1)"/>')), (e) => e.status === 415);
  assert.throws(() => stripMetadata(png.slice(0, 40)), (e) => e.status === 415, 'a cut-off PNG');
  assert.throws(() => stripMetadata(jpeg.slice(0, 12)), (e) => e.status === 415, 'a cut-off JPEG');
});

test('imageName is the SHA-256 of the stripped bytes: the same image is stored once', async () => {
  const a = await imageName(stripMetadata(png).bytes, 'png');
  assert.match(a, /^[0-9a-f]{64}\.png$/);
  const other = cat(png.slice(0, 33), chunk('tEXt', 'Author\0Someone Else'), png.slice(33));
  assert.equal(await imageName(stripMetadata(other).bytes, 'png'), a, 'different metadata, same picture, same name');
  assert.match(await imageName(stripMetadata(jpeg).bytes, 'jpeg'), /\.jpg$/);
});

test('paste: the longest side is capped, never enlarged; alt text from the file name', () => {
  assert.deepEqual(fitSide(5120, 2880), { w: 2560, h: 1440 });
  assert.deepEqual(fitSide(800, 3200), { w: 640, h: 2560 });
  assert.deepEqual(fitSide(300, 200), { w: 300, h: 200 });
  assert.equal(altFor('image.png'), 'image');
  assert.equal(altFor('Screen Shot 2026-12-01 at 9.41.12.png'), 'Screen Shot 2026-12-01 at 9.41.12');
  assert.equal(altFor('weird]name[.jpg'), 'weird name');
  assert.equal(altFor(''), 'image');
});

// ---- the worker routes, with an in-memory R2 bucket ----
import worker from '../src/worker.js';
import { seal } from '../src/session.js';
const bucket = new Map();
const R2 = {
  puts: 0,
  async head(k) { return bucket.has(k) ? {} : null; },
  async put(k, v, o) { this.puts++; bucket.set(k, { v: new Uint8Array(v), o }); },
  async get(k) { const x = bucket.get(k); return x ? { body: x.v, httpEtag: '"e"' } : null; },
};
const env = { GITHUB_CLIENT_ID: 'cid', GITHUB_CLIENT_SECRET: 'cs', SESSION_SECRET: 'sekrit', IMAGES: R2, ASSETS: { fetch: async () => new Response('asset') } };
const ORIGIN = 'https://rico.example.dev';
const cookie = async () => 'rico_session=' + await seal('sekrit', { t: 'gho_x' }, 60000);
const post = async (body, extra = {}, e = env) => worker.fetch(new Request(ORIGIN + '/api/image', { method: 'POST', headers: { 'X-Rico': '1', Origin: ORIGIN, Cookie: await cookie(), 'Content-Type': 'image/png', ...extra }, body }), e);

test('worker: a signed-in upload is stripped, stored once by hash and served with strict headers', async () => {
  const r = await post(png);
  assert.equal(r.status, 200);
  const { url } = await r.json();
  assert.match(url, /^https:\/\/rico\.example\.dev\/img\/[0-9a-f]{64}\.png$/);
  const stored = [...bucket.values()][0].v;
  assert.ok(!has(stored, 'GPS') && !has(stored, 'Jane'), 'what is stored has no metadata');
  assert.equal((await post(png)).status, 200);
  assert.equal(R2.puts, 1, 'the same image is not written twice');
  const g = await worker.fetch(new Request(url), env);
  assert.equal(g.status, 200);
  assert.equal(g.headers.get('Content-Type'), 'image/png');
  assert.match(g.headers.get('Cache-Control'), /immutable/);
  assert.match(g.headers.get('Content-Security-Policy'), /default-src 'none'.*sandbox/);
  assert.equal(g.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.deepEqual(new Uint8Array(await g.arrayBuffer()), stored);
  assert.equal((await worker.fetch(new Request(ORIGIN + '/img/' + '0'.repeat(64) + '.png'), env)).status, 404);
  for (const bad of ['/img/abc.png', '/img/' + '0'.repeat(64) + '.svg', '/img/' + '0'.repeat(64) + '.png/x']) assert.equal((await worker.fetch(new Request(ORIGIN + bad), env)).status, 404, bad);
});

test('worker: uploads need sign-in, the X-Rico header, an image, and at most 1 MB', async () => {
  const anon = await worker.fetch(new Request(ORIGIN + '/api/image', { method: 'POST', headers: { 'X-Rico': '1' }, body: png }), env);
  assert.equal(anon.status, 401);
  const forged = await worker.fetch(new Request(ORIGIN + '/api/image', { method: 'POST', headers: { Cookie: await cookie() }, body: png }), env);
  assert.equal(forged.status, 403);
  assert.equal((await post(enc('<svg onload="alert(1)"/>'), { 'Content-Type': 'image/svg+xml' })).status, 415);
  assert.equal((await post(new Uint8Array(MAX_STORED + 1))).status, 413);
  const { IMAGES, ...none } = env;
  assert.equal((await post(png, {}, none)).status, 501, 'no bucket bound: says so');
});
