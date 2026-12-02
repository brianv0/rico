// Local server only: upload a pasted image to GitHub's own comment attachments (github.com/user-attachments/assets/...),
// exactly as github.com's comment box does when you paste. GitHub has no API for this, so it needs your github.com browser
// session (the `user_session` cookie, given as RICO_GITHUB_SESSION) on your own machine, next to the token you already give
// the local server. It is never offered by the hosted app: a server must not hold other people's GitHub sessions.
//
// The steps are github.com's own, undocumented, and may change without notice:
//   1. read the CSRF token for upload policies from a page of the repository (the pull request);
//   2. POST /upload/policies/assets  (name, size, content_type, authenticity_token, repository_id) -> where and how to upload;
//   3. POST the file to the storage URL it names, with the form fields it gives;
//   4. PUT the asset_upload_url it gives (with its own token) to confirm; the asset's href is the image's URL.

const GH = 'https://github.com';

/** The upload-policy CSRF token from a github.com page that has a comment box (null if there is none, e.g. signed out). */
export function policyToken(html) {
  for (const m of html.matchAll(/<input\b[^>]*>/g)) {
    const tag = m[0];
    if (!/js-data-upload-policy-url-csrf/.test(tag)) continue;
    const v = /\bvalue="([^"]+)"/.exec(tag);
    if (v) return v[1].replace(/&amp;/g, '&').replace(/&#x2F;|&#47;/g, '/').replace(/&#x2B;|&#43;/g, '+').replace(/&#x3D;|&#61;/g, '=');
  }
  return null;
}

const fail = (msg, status = 502) => Object.assign(new Error(msg), { status });

/**
 * Upload `bytes` (an image already shrunk and stripped) to GitHub attachments. ctx: { owner, repo, number?, repositoryId }.
 * Returns the image's URL (https://github.com/user-attachments/assets/<uuid>).
 */
export async function uploadToGithub({ session, bytes, name, type, ctx, fetchImpl = (...a) => fetch(...a) }) {
  const cookie = `user_session=${session}; __Host-user_session_same_site=${session}`;
  const page = `${GH}/${ctx.owner}/${ctx.repo}${ctx.number ? `/pull/${ctx.number}` : ''}`;
  const res = await fetchImpl(page, { headers: { Cookie: cookie, Accept: 'text/html' }, redirect: 'manual' });
  if (res.status >= 300 && res.status < 400) throw fail('GitHub did not accept RICO_GITHUB_SESSION (it redirected to sign in): copy a fresh user_session cookie from github.com.', 401);
  if (!res.ok) throw fail(`GitHub answered ${res.status} for ${page}.`);
  const token = policyToken(await res.text());
  if (!token) throw fail('No upload token on the pull request page: is RICO_GITHUB_SESSION still signed in, with access to this repository?', 401);

  const common = { Cookie: cookie, Origin: GH, Referer: page, 'X-Requested-With': 'XMLHttpRequest', 'GitHub-Verified-Fetch': 'true', Accept: 'application/json' };
  const f1 = new FormData();
  f1.set('name', name);
  f1.set('size', String(bytes.length));
  f1.set('content_type', type);
  f1.set('authenticity_token', token);
  f1.set('repository_id', String(ctx.repositoryId));
  const pol = await fetchImpl(`${GH}/upload/policies/assets`, { method: 'POST', headers: common, body: f1 });
  if (!pol.ok) throw fail(`GitHub refused the upload policy (${pol.status}).${pol.status === 422 ? ' The image may be too large or of a type it does not take.' : ''}`);
  const p = await pol.json();
  if (!p.upload_url || !p.form || !p.asset?.href) throw fail('GitHub answered the upload policy in a form Rico does not know.');

  const f2 = new FormData();
  for (const [k, v] of Object.entries(p.form)) f2.set(k, v);
  f2.set('file', new Blob([bytes], { type }), name);
  const up = await fetchImpl(p.upload_url, { method: 'POST', headers: p.header || {}, body: f2 });
  if (!up.ok) throw fail(`GitHub's storage refused the image (${up.status}).`);

  if (p.asset_upload_url) {
    const f3 = new FormData();
    f3.set('authenticity_token', p.asset_upload_authenticity_token || '');
    const done = await fetchImpl(new URL(p.asset_upload_url, GH).toString(), { method: 'PUT', headers: common, body: f3 });
    if (!done.ok) throw fail(`GitHub did not confirm the upload (${done.status}).`);
  }
  return p.asset.href;
}
