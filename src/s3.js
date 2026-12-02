// A minimal S3 client (AWS Signature Version 4, WebCrypto only), so pasted images can go to any S3-compatible store: AWS S3,
// Cloudflare R2 through its S3 API, MinIO, Backblaze B2, ... It works the same in the Worker and in Node, with no dependency.

const te = new TextEncoder();
const hex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (data) => hex(await crypto.subtle.digest('SHA-256', typeof data === 'string' ? te.encode(data) : data));
const hmac = async (key, msg) => new Uint8Array(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', typeof key === 'string' ? te.encode(key) : key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), te.encode(msg)));
// RFC 3986, as SigV4 wants it; '/' kept in paths
const enc = (s, slash = false) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase()).replace(slash ? /%2F/g : /$^/, '/');

/**
 * Sign one request (SigV4, service "s3"). `headers` must include host; x-amz-date and x-amz-content-sha256 are added.
 * Returns the headers to send, Authorization included.
 */
export async function signV4({ method, url, headers = {}, payloadHash, accessKeyId, secretAccessKey, region, service = 's3', date = new Date() }) {
  const u = new URL(url);
  const amzDate = date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const day = amzDate.slice(0, 8);
  const h = { ...Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v).trim().replace(/\s+/g, ' ')])), 'x-amz-date': amzDate, 'x-amz-content-sha256': payloadHash };
  if (!h.host) h.host = u.host;
  const names = Object.keys(h).sort();
  const query = [...u.searchParams].map(([k, v]) => [enc(k), enc(v)]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join('&');
  const canonical = [method, enc(decodeURIComponent(u.pathname), true), query, names.map((n) => `${n}:${h[n]}\n`).join(''), names.join(';'), payloadHash].join('\n');
  const scope = `${day}/${region}/${service}/aws4_request`;
  const toSign = ['AWS4-HMAC-SHA256', amzDate, scope, await sha256(canonical)].join('\n');
  let key = await hmac('AWS4' + secretAccessKey, day);
  for (const part of [region, service, 'aws4_request']) key = await hmac(key, part);
  const signature = hex(await hmac(key, toSign));
  return { ...h, authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${names.join(';')}, Signature=${signature}` };
}

/**
 * An S3 bucket. cfg: { bucket, region, accessKeyId, secretAccessKey, endpoint?, pathStyle? }. Without an endpoint it is AWS
 * (virtual-hosted: https://<bucket>.s3.<region>.amazonaws.com); with one (R2, MinIO, ...) path-style unless pathStyle is false.
 */
export function s3Bucket(cfg, fetchImpl = (...a) => fetch(...a)) {
  const region = cfg.region || (cfg.endpoint ? 'auto' : 'us-east-1');
  const pathStyle = cfg.pathStyle ?? !!cfg.endpoint;
  const objectUrl = (key) => {
    const k = key.split('/').map((p) => enc(p)).join('/');
    if (!cfg.endpoint) return `https://${cfg.bucket}.s3.${region}.amazonaws.com/${k}`;
    const e = new URL(cfg.endpoint);
    return pathStyle ? `${e.origin}/${enc(cfg.bucket)}/${k}` : `${e.protocol}//${cfg.bucket}.${e.host}/${k}`;
  };
  const send = async (method, key, body, headers = {}) => {
    const url = objectUrl(key);
    const signed = await signV4({ method, url, headers, payloadHash: body ? await sha256(body) : await sha256(''), accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey, region });
    delete signed.host; // fetch sets it
    return fetchImpl(url, { method, headers: signed, body: body || undefined });
  };
  return {
    objectUrl,
    async put(key, bytes, { contentType, cacheControl } = {}) {
      const r = await send('PUT', key, bytes, { 'content-type': contentType || 'application/octet-stream', ...(cacheControl ? { 'cache-control': cacheControl } : {}) });
      if (!r.ok) throw Object.assign(new Error(`The image store refused the upload (S3 ${r.status}).`), { status: 502 });
    },
    async get(key) {
      const r = await send('GET', key);
      if (r.status === 404 || r.status === 403) return null; // 403: S3 says so for a missing key without list permission
      if (!r.ok) throw Object.assign(new Error(`The image store failed (S3 ${r.status}).`), { status: 502 });
      return new Uint8Array(await r.arrayBuffer());
    },
  };
}
