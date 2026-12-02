// Where pasted images go (#25): an optional feature, off unless configured. One backend is chosen from the configuration:
//
//   r2      hosted: an R2 bucket bound as IMAGES (wrangler.toml). Served by Rico at /img/<hash>.<ext>.
//   s3      hosted or local: any S3-compatible bucket (AWS S3, R2's S3 API, MinIO, B2, ...):
//             IMAGE_S3_BUCKET, IMAGE_S3_ACCESS_KEY_ID, IMAGE_S3_SECRET_ACCESS_KEY, and as needed IMAGE_S3_ENDPOINT,
//             IMAGE_S3_REGION, IMAGE_S3_PATH_STYLE=false (virtual-hosted URLs on a custom endpoint).
//             Links point at IMAGE_PUBLIC_URL/<key> when the bucket is public there, else Rico serves /img/<hash>.<ext>.
//   github  local only: GitHub's own comment attachments, with your github.com session (RICO_GITHUB_SESSION). See gh-attach.js.
//   dir     local only, for development and tests: files in RICO_IMAGE_DIR, served at /img/. GitHub cannot load them.
//
// RICO_IMAGES=r2|s3|github|dir|off picks one when several are configured; otherwise the first configured of
// r2, s3, github, dir is used. Nothing configured (or RICO_IMAGES=off): no backend, and the page does not take images.
import { s3Bucket } from './s3.js';
import { uploadToGithub } from './gh-attach.js';
import { typeOfExt } from './images.js';

export const KINDS = ['r2', 's3', 'github', 'dir'];
const CACHE = 'public, max-age=31536000, immutable';
const err = (msg, status) => Object.assign(new Error(msg), { status });

/** Which backend the configuration asks for ('off' when none). Pure, for tests and for /api/me. */
export function chooseBackend(env, { local = false } = {}) {
  const have = {
    r2: !local && !!env.IMAGES,
    s3: !!(env.IMAGE_S3_BUCKET && env.IMAGE_S3_ACCESS_KEY_ID && env.IMAGE_S3_SECRET_ACCESS_KEY),
    github: local && !!env.RICO_GITHUB_SESSION,
    dir: local && !!env.RICO_IMAGE_DIR,
  };
  const want = String(env.RICO_IMAGES || '').trim().toLowerCase();
  if (want === 'off' || want === 'none') return 'off';
  if (want) {
    if (!KINDS.includes(want)) throw new Error(`RICO_IMAGES=${want}: use one of ${KINDS.join(', ')} or off`);
    if (!have[want]) throw new Error(`RICO_IMAGES=${want}, but it is not configured${(want === 'github' || want === 'dir') && !local ? ' (and it only works on the local server)' : ''}`);
    return want;
  }
  return KINDS.find((k) => have[k]) || 'off';
}

/**
 * The image store for this configuration, or null when the feature is off.
 * deps: { local, fetch, dir: { write(name, bytes), read(name) }, repoId(owner, repo) }
 * A store has { kind, servesImg, put({ bytes, kind, name, ctx, origin }) -> url, get(name) -> Uint8Array|null }.
 */
export function imageStore(env, deps = {}) {
  const kind = chooseBackend(env, deps);
  const pub = (env.IMAGE_PUBLIC_URL || '').replace(/\/+$/, '');
  const viaRico = (origin, name) => `${origin}/img/${name}`;
  if (kind === 'r2') {
    return {
      kind,
      servesImg: true,
      async put({ bytes, name, origin }) {
        const key = 'img/' + name;
        if (!(await env.IMAGES.head(key))) await env.IMAGES.put(key, bytes, { httpMetadata: { contentType: typeOfExt(name.split('.')[1]), cacheControl: CACHE } });
        return pub ? `${pub}/${key}` : viaRico(origin, name);
      },
      async get(name) { const o = await env.IMAGES.get('img/' + name); return o ? new Uint8Array(await o.arrayBuffer()) : null; },
    };
  }
  if (kind === 's3') {
    const b = s3Bucket({
      bucket: env.IMAGE_S3_BUCKET, endpoint: env.IMAGE_S3_ENDPOINT || '', region: env.IMAGE_S3_REGION || '',
      accessKeyId: env.IMAGE_S3_ACCESS_KEY_ID, secretAccessKey: env.IMAGE_S3_SECRET_ACCESS_KEY,
      pathStyle: env.IMAGE_S3_PATH_STYLE == null || env.IMAGE_S3_PATH_STYLE === '' ? undefined : !/^(0|false|no)$/i.test(env.IMAGE_S3_PATH_STYLE),
    }, deps.fetch);
    return {
      kind,
      servesImg: !pub,
      async put({ bytes, name, origin }) {
        await b.put('img/' + name, bytes, { contentType: typeOfExt(name.split('.')[1]), cacheControl: CACHE });
        return pub ? `${pub}/img/${name}` : viaRico(origin, name);
      },
      get: (name) => b.get('img/' + name),
    };
  }
  if (kind === 'github') {
    return {
      kind,
      servesImg: false,
      async put({ bytes, kind: k, name, ctx }) {
        if (!ctx?.owner || !ctx?.repo) throw err('An image for GitHub needs the repository it is for.', 400);
        const repositoryId = await deps.repoId(ctx.owner, ctx.repo);
        return uploadToGithub({ session: env.RICO_GITHUB_SESSION, bytes, name: `image.${k === 'jpeg' ? 'jpg' : k}`, type: typeOfExt(name.split('.')[1]), ctx: { ...ctx, repositoryId }, fetchImpl: deps.fetch });
      },
      get: async () => null,
    };
  }
  if (kind === 'dir') {
    return {
      kind,
      servesImg: true,
      async put({ bytes, name, origin }) { await deps.dir.write(name, bytes); return pub ? `${pub}/img/${name}` : viaRico(origin, name); },
      get: async (name) => deps.dir.read(name),
    };
  }
  return null;
}
