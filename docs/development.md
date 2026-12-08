# Developing Rico

`public/icons.js` is generated from `@primer/octicons` (`node scripts/gen-icons.mjs`); the vendored page styles and
highlighting come from `github-markdown-css`, `@highlightjs/cdn-assets` and `dompurify`, served from `node_modules`.

## Tests
```bash
npm test                               # pure logic + server integration (security checks, GitHub proxying) against a fake GitHub API
npx playwright install chromium        # once
npm run e2e                            # every browser suite, side by side; writes e2e/*.png
node e2e/all.mjs mobile code           # just these suites (e2e/<name>.mjs)
E2E_JOBS=1 npm run e2e                 # one at a time
```
The browser suites drive headless Chromium with real mouse drags against the same fake GitHub (`test/fake-github.js`): the
PR, a commit, spec review, and a 390px touch window (`e2e/mobile.mjs`). `npm run e2e` runs half as many at once as there are
cores (at most 4). The suites are timing-sensitive, so if a step fails only when they run together, `E2E_JOBS=1` is the run
to trust. CI runs the unit tests and three groups of suites on separate runners (`.github/workflows/ci.yml`).

## Real browser, real input (Linux)
```bash
bash e2e/desktop/run.sh   # needs Xvfb, xdotool, ImageMagick, google-chrome
```
Launches a headed Chrome on a virtual screen and drives it with OS-level mouse and keyboard events
(xdotool), screenshotting the actual screen into `e2e/desktop/out/`. It exercises hover, drag-select,
typing, replying, opening Review changes and clicking Submit against the fake GitHub. It has caught two bugs the
headless tests missed: Submit hidden below the fold in a normal window, and the review dialog running off the bottom of
the screen when the page was scrolled to the top.

## Against real GitHub
`brianv0/rico` has four `[test]` pull requests (never meant to merge), each a different diff shape (the review-flow examples are in [`brianv0/rico-examples`](https://github.com/brianv0/rico-examples)):

| PR | Covers |
|----|--------|
| [#1](https://github.com/brianv0/rico/pull/1) | one doc edited in several hunks; real threads incl. multi-line, left-side, 3-message, and an outdated one |
| [#2](https://github.com/brianv0/rico/pull/2) | a new file with a relative PNG, plus a modified file |
| [#3](https://github.com/brianv0/rico/pull/3) | rename + edit, a pure rename (no patch at all), a deletion |
| [#4](https://github.com/brianv0/rico/pull/4) | a 2,000-line document (scale) |

```bash
npm start                         # with GITHUB_TOKEN set
node e2e/real/check-prs.cjs       # read-only: 20 checks across all four PRs, posts nothing
REAL_PR=1 bash e2e/desktop/run.sh # real Chrome + OS input on PR #1; dry run
RICO_POST=1 REAL_PR=1 bash e2e/desktop/run.sh   # same, but posts a real review to PR #1
```
