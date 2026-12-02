// Paste or drop an image into a comment box (#25). Like GitHub's own box: a placeholder goes in at the cursor, the image is
// uploaded, and the placeholder becomes ![name](url). Before it leaves the browser the image is shrunk (longest side at most
// 2560px, enough for a sharp screenshot) and re-encoded, which drops all its metadata (EXIF, GPS, XMP); the server strips
// metadata again and refuses anything that is not a PNG, JPEG, WebP or GIF (src/images.js).

export const MAX_INPUT = 10 * 1024 * 1024; // GitHub's own limit for an image in a comment
export const MAX_STORED = 1024 * 1024; // the shrunken copy must fit here (the server's limit)
export const MAX_SIDE = 2560;
const OK = /^image\/(png|jpeg|webp|gif|bmp|avif|heic|heif)$/;

/** Size and format plan for one encode attempt: the scale to draw at and the quality to try. Pure, for tests. */
export function fitSide(w, h, max = MAX_SIDE) {
  const s = Math.min(1, max / Math.max(w, h, 1));
  return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) };
}

/** The alt text for an image file: its name without extension, or "image" (as GitHub names pasted screenshots). */
export function altFor(name) {
  const base = String(name || '').replace(/\.[^.]*$/, '').replace(/[[\]\\\n\r]/g, ' ').trim();
  return base && !/^image$/i.test(base) ? base.slice(0, 80) : 'image';
}

const toBlob = (canvas, type, q) => (canvas.convertToBlob ? canvas.convertToBlob({ type, quality: q }) : new Promise((r) => canvas.toBlob(r, type, q)));

/** A shrunken, metadata-free copy of an image file, at most MAX_STORED bytes. Throws with a message for the user. */
export async function shrinkImage(file) {
  if (file.size > MAX_INPUT) throw new Error(`That image is ${(file.size / 1048576).toFixed(1)} MB; GitHub's limit for an image is 10 MB.`);
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { throw new Error('That file is not an image this browser can read.'); }
  let { w, h } = fitSide(bmp.width, bmp.height);
  try {
    for (let round = 0; round < 6; round++) {
      const c = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
      c.getContext('2d').drawImage(bmp, 0, 0, w, h);
      for (const q of [0.9, 0.8, 0.65]) {
        let out = await toBlob(c, 'image/webp', q);
        if (!out || out.type !== 'image/webp') { // a browser that cannot write WebP (Safari): PNG keeps transparency, JPEG is smaller
          const png = await toBlob(c, 'image/png');
          out = png && png.size <= MAX_STORED ? png : await toBlob(c, 'image/jpeg', q);
        }
        if (out && out.size <= MAX_STORED) return out;
      }
      w = Math.max(1, Math.round(w * 0.75));
      h = Math.max(1, Math.round(h * 0.75));
    }
  } finally { bmp.close?.(); }
  throw new Error('That image is too detailed to fit in 1 MB, even shrunk.');
}

let seq = 0;
/** Insert `text` at the textarea's cursor (replacing any selection), as typing would. */
function insertAt(ta, text) {
  const a = ta.selectionStart ?? ta.value.length;
  const z = ta.selectionEnd ?? a;
  const before = ta.value.slice(0, a);
  const pad = before && !/\s$/.test(before) ? ' ' : '';
  ta.value = before + pad + text + ta.value.slice(z);
  const at = a + pad.length + text.length;
  ta.setSelectionRange(at, at);
  ta.dispatchEvent(new Event('input', { bubbles: true }));
}
function replaceIn(ta, from, to) {
  const i = ta.value.indexOf(from);
  if (i < 0) return; // the user deleted the placeholder: leave their text alone
  const caret = ta.selectionStart;
  ta.value = ta.value.slice(0, i) + to + ta.value.slice(i + from.length);
  if (caret != null && caret > i) { const at = Math.max(i, caret + to.length - from.length); ta.setSelectionRange(at, at); }
  ta.dispatchEvent(new Event('input', { bubbles: true }));
}

/**
 * Let a textarea take pasted and dropped images while `enabled()` (the server has an image store). `upload(blob)` resolves
 * to the image's URL; `report(message)` shows a problem to the user. Returns nothing; safe to call once per textarea.
 */
export function acceptImages(ta, { upload, report, enabled = () => true }) {
  if (ta.dataset.images) return;
  ta.dataset.images = '1';
  const take = (files) => {
    if (!enabled()) return false; // the feature is off: the browser does what it always does
    const imgs = [...files].filter((f) => OK.test(f.type));
    if (!imgs.length) return false;
    for (const f of imgs) {
      const tag = `![Uploading ${altFor(f.name)} #${++seq}…]()`;
      insertAt(ta, tag);
      (async () => {
        try {
          const url = await upload(await shrinkImage(f));
          replaceIn(ta, tag, `![${altFor(f.name)}](${url})`);
        } catch (e) {
          replaceIn(ta, tag, '');
          report(String(e.message || e));
        }
      })();
    }
    return true;
  };
  ta.addEventListener('paste', (e) => { if (e.clipboardData?.files?.length && take(e.clipboardData.files)) e.preventDefault(); });
  ta.addEventListener('dragover', (e) => { if (enabled() && [...(e.dataTransfer?.items || [])].some((i) => i.kind === 'file')) { e.preventDefault(); ta.classList.add('drop'); } });
  ta.addEventListener('dragleave', () => ta.classList.remove('drop'));
  ta.addEventListener('drop', (e) => {
    ta.classList.remove('drop');
    if (!e.dataTransfer?.files?.length || !enabled()) return;
    e.preventDefault();
    ta.focus();
    if (!take(e.dataTransfer.files)) report('Only images can be attached (PNG, JPEG, WebP, GIF).');
  });
}
