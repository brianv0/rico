// Ask for the page's pull request (or commit, or branch) as soon as the HTML arrives, while the app and its libraries are
// still loading: GitHub is the slow part of a load, so it should not wait for them. app.js picks the response up in loadPr.
import { parsePrPath, parseCommitPath, parseBranchPath } from './lib.js';

const at = parsePrPath(location.pathname) || parseCommitPath(location.pathname) || parseBranchPath(location.pathname);
if (at && at.instance === 'github.com' && !window.__ricoBooted) { // the same ref the boot code in app.js builds
  const ref = at.number ? `${at.owner}/${at.repo}#${at.number}` : at.branch ? `https://github.com/${at.owner}/${at.repo}/tree/${at.branch}` : `${at.owner}/${at.repo}@${at.sha}`;
  const url = '/api/pr?ref=' + encodeURIComponent(ref);
  const res = fetch(url);
  res.catch(() => {}); // app.js reports a failure when it reads this
  window.__ricoEarly = { url, res };
}

// The start page of someone who was signed in last time: their "may need your review" list is a slow GitHub search, so it is
// asked for now too. app.js keeps the flag (set when signed in, cleared when not), and picks the response up in showWho.
let wasSignedIn = false;
try { wasSignedIn = localStorage.getItem('rico:signed-in') === '1'; } catch { /* private mode */ }
if (location.pathname === '/' && wasSignedIn && !window.__ricoBooted) {
  const res = fetch('/api/suggest?needs=review');
  res.catch(() => {});
  window.__ricoEarlyNeeds = res;
}
