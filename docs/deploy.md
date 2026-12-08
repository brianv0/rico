# Deploying Rico

Rico also runs as a hosted app on Cloudflare Workers. People sign in with **GitHub OAuth** and review as themselves;
there is no shared token. The access token lives only in an encrypted, `HttpOnly` cookie (AES-GCM, key derived from
`SESSION_SECRET`), and nothing is stored on the server. The same code serves the app: `src/github.js` is shared by the
local server and the Worker (`src/worker.js`).

1. **Create a GitHub OAuth app** (GitHub → Settings → Developer settings → OAuth Apps → New). Set the
   *Authorization callback URL* to `https://ricorico.dev/auth/callback` (for `wrangler dev`, make a second app with
   `http://localhost:8787/auth/callback`). The Worker is routed to `ricorico.dev` in `wrangler.toml`; the domain must be
   a zone in your Cloudflare account.
2. Put the app's **client id** in `wrangler.toml` (`GITHUB_CLIENT_ID`). Sign-in asks for `repo` (`OAUTH_SCOPE`), which reaches
   public and private repositories; set it to `public_repo` to limit Rico to public ones.
3. Store the secrets:
   ```bash
   npx wrangler secret put GITHUB_CLIENT_SECRET
   npx wrangler secret put SESSION_SECRET   # any long random string: openssl rand -base64 32
   ```
4. Deploy:
   ```bash
   npm install && npm run deploy
   ```

**Staging.** `https://stage.ricorico.dev` is a separate Worker (`rico-stage`, the `[env.stage]` block in `wrangler.toml`)
with its own KV namespace (`stage-SESSIONS`), its own GitHub OAuth app (callback `https://stage.ricorico.dev/auth/callback`),
`GITHUB_CLIENT_ID`, and secrets (`npx wrangler secret put GITHUB_CLIENT_SECRET --env stage`, same for `SESSION_SECRET`).
The **`stage` branch** deploys it: every push to `stage` runs `.github/workflows/deploy-stage.yml` (tests, then
`npm run deploy:stage`), using the repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. To try a change
on stage, merge or push it to `stage`; `main` stays production. By hand: `npm run deploy:stage`, or
`npm run deploy:stage:embed` where the Workers Assets upload cannot be made.

**Fallback deploy (no Workers Assets).** `npm run deploy:embed` deploys the same Worker with the static app embedded in
the script (`scripts/build-embed.mjs`, `src/worker-embed.js`, `wrangler.embed.toml`; about 7 MB gzipped, so it needs a paid
Workers plan). Use it where the Workers Assets upload cannot be made, for example behind an API proxy that replaces the
short-lived upload key wrangler sends. A later `npm run deploy` switches back to Workers Assets.

**Session storage.** By default the whole session is the encrypted cookie (like oauth2-proxy's cookie store). For
stronger handling, bind a KV namespace named `SESSIONS` (see the commented block in `wrangler.toml`): the token is then
encrypted with a key made of `SESSION_SECRET` *and* a random half carried only by the cookie, and the ciphertext lives in
KV (like oauth2-proxy's Redis store). The cookie alone holds nothing, KV alone can't be decrypted, and **Sign out deletes
the KV entry** and **revokes the token at GitHub** (`DELETE /applications/{client_id}/token`), so a copied cookie stops
working immediately. In the default mode a stolen cookie works until it expires
(30 days).

**Active users and comments.** With the `AU` Analytics Engine binding (dataset `active_users`; Cloudflare creates it on the
first write), every signed-in app load, and every comment posted through Rico (line, general, reply, or added to a pending
review), records one data point with the user's **GitHub login**, so the most active users can be named.
`CLOUDFLARE_ACCOUNT_ID=... CLOUDFLARE_API_TOKEN=... npm run usage` (add `-- --stage` for stage) prints DAU, WAU, MAU,
per-day / per-week history, comment totals by kind, and the top users by comments, with their app loads and last visit,
for up to the 3 months Analytics Engine keeps. The token needs *Account Analytics: Read*.

**Production deploys.** Every push to `main` runs `.github/workflows/deploy-prod.yml` (tests, `npm run deploy`, then a smoke
test of the live site), like `stage` does for staging. Add required reviewers to the `production` environment in the repo
settings if you want an approval step. Roll back with `npx wrangler rollback`.

**Monitoring.** Workers Logs are on (`[observability]`). Uncaught browser errors are posted by `public/report.js` to
`/api/client-error` and logged as one JSON line each (message, stack, script, user agent; no login or page address).
`PREVIEW_LIMIT` and `ERROR_LIMIT` are per-IP rate limits (`[[ratelimits]]`) on signed-out preview reads and on error reports.

**Legal pages.** `public/privacy.html` and `public/terms.html` are served at `/privacy` and `/terms`; update them whenever
what Rico stores changes. Vulnerabilities: see [`SECURITY.md`](../SECURITY.md).

**Preview mode.** Signed-out visitors can open public pull requests read-only (a "Preview · read-only" badge and a
Sign in button show in the header); commenting, replying and posting a review need sign-in. Private repositories are
never shown without it. GitHub allows only 60 anonymous requests an hour per IP, and a Worker shares IPs, so set a
`PREVIEW_TOKEN` secret: a token with **no private access** (a classic token with no scopes, or a fine-grained one
limited to public repositories) that only lifts the rate limit. Good responses are cached at the edge for a minute.
Never give `PREVIEW_TOKEN` access to private repositories: its responses are shared between visitors.

`npm run dev:cf` runs the Worker locally (`wrangler dev`, with the same variables in a `.dev.vars` file). Changing
`SESSION_SECRET` signs everyone out. Locally, `npm start` is unchanged and uses your own token.
