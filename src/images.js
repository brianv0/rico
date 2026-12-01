// Images pasted or dropped into a comment box (#25). GitHub has no public API for comment attachments, so the hosted
// Rico keeps them in an R2 bucket (binding IMAGES) and the comment links to /img/<sha256>.<ext> on Rico's own origin.
//
// The browser shrinks and re-encodes an image before it is sent (public/paste.js), which already drops its metadata.
// The server does not trust that: it checks the bytes are a PNG, JPEG, WebP or GIF, removes every metadata block
// (EXIF, which carries GPS position and camera serials; XMP; ICC profiles; text chunks; comments) and stores the rest
// under the hash of what is left, so the same image is stored once.

export const MAX_INPUT = 10 * 1024 * 1024; // what GitHub accepts for an image in a comment; the browser refuses more
export const MAX_STORED = 1024 * 1024; // what the browser's shrunken copy must fit in, and all the server will take
export const TYPES = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };

const eq = (b, at, s) => [...s].every((c, i) => b[at + i] === c.charCodeAt(0));

/** Which image format the bytes are, by their signature: 'png' | 'jpeg' | 'webp' | 'gif' | null. */
export function sniff(b) {
  if (b.length >= 8 && b[0] === 0x89 && eq(b, 1, 'PNG\r\n\x1a\n')) return 'png';
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b.length >= 12 && eq(b, 0, 'RIFF') && eq(b, 8, 'WEBP')) return 'webp';
  if (b.length >= 6 && (eq(b, 0, 'GIF87a') || eq(b, 0, 'GIF89a'))) return 'gif';
  return null;
}

const concat = (parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};
const u32be = (b, i) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
const u32le = (b, i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;
const bad = (what) => { const e = new Error(`not a valid ${what} image`); e.status = 415; throw e; };

// PNG: keep only the chunks that draw the picture (critical chunks and a few that change how it looks); drop eXIf, tEXt, zTXt,
// iTXt, tIME, iCCP and anything unknown.
const PNG_KEEP = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'gAMA', 'cHRM', 'sRGB', 'pHYs', 'sBIT', 'bKGD', 'acTL', 'fcTL', 'fdAT']);
function stripPng(b) {
  const parts = [b.subarray(0, 8)];
  let i = 8;
  let end = false;
  while (i + 12 <= b.length && !end) {
    const len = u32be(b, i);
    const type = String.fromCharCode(b[i + 4], b[i + 5], b[i + 6], b[i + 7]);
    const next = i + 12 + len;
    if (next > b.length) bad('PNG');
    if (PNG_KEEP.has(type)) parts.push(b.subarray(i, next));
    end = type === 'IEND';
    i = next;
  }
  if (!end) bad('PNG');
  return concat(parts);
}

// JPEG: drop APP1..APP15 (EXIF, XMP, ICC, Photoshop/IPTC, ...) and COM segments; keep APP0 (JFIF) and everything else up to the
// scan, then the compressed data as it is.
function stripJpeg(b) {
  const parts = [b.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) bad('JPEG');
    const m = b[i + 1];
    if (m === 0xff) { i++; continue; } // fill byte
    if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { parts.push(b.subarray(i, i + 2)); i += 2; continue; }
    if (m === 0xd9) { parts.push(b.subarray(i, i + 2)); return concat(parts); }
    const len = (b[i + 2] << 8) + b[i + 3];
    const next = i + 2 + len;
    if (len < 2 || next > b.length) bad('JPEG');
    if (m === 0xda) { parts.push(b.subarray(i)); return concat(parts); } // start of scan: the rest is image data
    if (!((m >= 0xe1 && m <= 0xef) || m === 0xfe)) parts.push(b.subarray(i, next));
    i = next;
  }
  bad('JPEG');
}

// WebP: drop the EXIF, XMP and ICCP chunks and clear their flags in VP8X.
function stripWebp(b) {
  const parts = [];
  let i = 12;
  while (i + 8 <= b.length) {
    const type = String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);
    const len = u32le(b, i + 4);
    const next = i + 8 + len + (len & 1);
    if (i + 8 + len > b.length) bad('WebP');
    if (type === 'VP8X') {
      const c = b.slice(i, i + 8 + len + (len & 1));
      c[8] &= ~(0x20 | 0x08 | 0x04); // ICC, EXIF, XMP present
      parts.push(c);
    } else if (type !== 'EXIF' && type !== 'XMP ' && type !== 'ICCP') parts.push(b.subarray(i, Math.min(next, b.length)));
    i = next;
  }
  if (!parts.length) bad('WebP');
  const body = concat(parts);
  const head = new Uint8Array(12);
  head.set(b.subarray(0, 4));
  const size = body.length + 4;
  head.set([size & 0xff, (size >> 8) & 0xff, (size >> 16) & 0xff, (size >>> 24) & 0xff], 4);
  head.set(b.subarray(8, 12), 8);
  return concat([head, body]);
}

// GIF: drop comment, plain-text and application extensions (XMP rides in one), but keep NETSCAPE2.0, which makes it loop.
function stripGif(b) {
  let i = 13;
  const flags = b[10];
  if (flags & 0x80) i += 3 * (1 << ((flags & 7) + 1)); // global colour table
  const parts = [b.subarray(0, i)];
  const blocks = (j) => { while (j < b.length && b[j] !== 0) j += b[j] + 1; if (j >= b.length) bad('GIF'); return j + 1; };
  while (i < b.length) {
    const t = b[i];
    if (t === 0x3b) { parts.push(b.subarray(i, i + 1)); return concat(parts); }
    if (t === 0x21) {
      const label = b[i + 1];
      const end = blocks(i + 2);
      const loop = label === 0xff && b[i + 2] === 11 && eq(b, i + 3, 'NETSCAPE2.0');
      if (label === 0xf9 || loop) parts.push(b.subarray(i, end)); // graphic control (timing, transparency), looping
      i = end;
    } else if (t === 0x2c) {
      let j = i + 10;
      const f = b[i + 9];
      if (f & 0x80) j += 3 * (1 << ((f & 7) + 1)); // local colour table
      const end = blocks(j + 1); // after the LZW minimum code size
      parts.push(b.subarray(i, end));
      i = end;
    } else bad('GIF');
  }
  bad('GIF');
}

/** The image without its metadata, and its kind. Throws (status 415) if it is not a PNG, JPEG, WebP or GIF. */
export function stripMetadata(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const kind = sniff(b);
  if (!kind) { const e = new Error('only PNG, JPEG, WebP and GIF images can be attached'); e.status = 415; throw e; }
  const out = { png: stripPng, jpeg: stripJpeg, webp: stripWebp, gif: stripGif }[kind](b);
  return { kind, bytes: out };
}

/** The name an image is stored and served under: the SHA-256 of its stripped bytes, and its kind. */
export async function imageName(bytes, kind) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return `${Array.from(h, (x) => x.toString(16).padStart(2, '0')).join('')}.${kind === 'jpeg' ? 'jpg' : kind}`;
}

export const IMG_PATH = /^\/img\/([0-9a-f]{64})\.(png|jpg|webp|gif)$/;
export const typeOfExt = (ext) => TYPES[ext === 'jpg' ? 'jpeg' : ext];
