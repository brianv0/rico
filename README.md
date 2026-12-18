# Rico — rich comments

Review a GitHub PR's markdown the way it will be read, in a page built to look like GitHub's **Files changed**.
Select any text, even across several paragraphs, and a comment box appears beside it, like Google Docs. **Comment** posts
at once (`POST /pulls/{n}/comments`: `line` / `start_line` / `side`) and the thread lives in the right margin: reply, edit
and delete your own comments, resolve and reopen, react. **Start a review** keeps a comment *pending on GitHub* (a real pending
review, so it also shows up on github.com and on your other devices) until you **Finish review**.

```bash
export GITHUB_TOKEN=...      # or just be logged in with `gh auth login`
npm install
npm start                    # http://localhost:4317
```

Paste a PR URL (or `owner/repo#123`). Your token stays on the local server and never reaches the browser.

**Single commits too.** Paste a commit URL (`https://github.com/owner/repo/commit/<sha>`, or `owner/repo@<sha>`) to review one
commit's markdown, diffed against its first parent, with GitHub's **commit comments** instead of review comments. Rico makes the
difference plain, as GitHub does: a *Commit* badge, a banner saying comments go on the commit's own page (not into any pull request),
links to the PRs that contain the commit (to review it there instead), *Commit comment on abc1234* on the comment box, *Comment on
commit* as its button, and "commented on abc1234" on every comment. Commit comments are flat and sit on one line each (GitHub
anchors them by diff *position*), so:
- a multi-line selection posts on its last line, and the comment says the full range in words and quotes it (as for a clamped PR comment);
- comments on the same line read as one thread, and *Reply* posts another comment on that line;
- edit, delete and reactions work; there are no reviews (*Start a review*, *Review changes*), suggestions or resolving;
- text outside the diff becomes a general comment on the commit, listed under **On the commit** above the files (a commit has no file-level threads).

The address bar reads `/owner/repo/commit/<sha>`.

**Branches** open as a book: the branch's documents, read as GitHub's own code pages show them, at the same addresses. Put Rico's
host in front of a GitHub link, or paste it into the box at the top:

- a repository (`github.com/owner/repo`) or a branch (`…/tree/<branch>`, `owner/repo@<branch>`): the root folder's page;
- a folder (`…/tree/<branch>/docs`): what is in it (its folders, then its documents, as GitHub lists them), and its readme drawn
  below; **Read all** draws the folder's documents one after another instead: the readme, then the folder's other documents, then
  those one folder down, and so on, as much as GitHub would render on one page (25 documents, 10 MB, none over 2 MB: see
  [docs/limits.md](docs/limits.md));
- a file (`…/blob/<branch>/docs/guide.md`, with `#L3-L5` or `#heading`): that document.

A site's templates are not documents: HTML in `templates/`, `layouts/`, `_layouts/`, `_includes/`, `partials/`, `themes/`,
`overrides/` and the like is not listed, here or in a review. One elsewhere that turns out, once read, to be a template or an app's
page drawn by its script is left out of a folder's page (its header counts them); opened by itself, it shows its source and says
why. HTML that is only short is kept.

A branch can hold a slash (`feature/x`): the server finds where the branch ends and the path begins (`/api/ref`). Each page has its
own address, the toolbar shows its path (each folder a link), a link in a document goes to that document's page, and Back returns
to the page before. The sidebar is the branch's tree of documents. The address follows the branch (as GitHub's does); a banner says
when the branch has moved on. A book has no comments and no review: the header names the branch's latest commit, and a click on it
opens that commit, the diff, with its comments. A branch's history (`…/commits/<branch>`) opens that commit too.

With a repository open, the box also takes a branch by name (`stage`, `feature/x`), GitHub's `owner:branch` (as a pull request
shows its head) and `owner/repo:branch`, a pull request number (`#12`) and a commit hash.

The address bar always names what you are looking at, so it can be shared: `localhost:4317/owner/repo/pull/123/changes?file=docs/plan.md` (repo, PR and the open file). The path is GitHub's own with Rico's host in place of GitHub's, so a GitHub pull request link opens in Rico by swapping the host (`…/pull/123` and its `/changes`, `/files`, `/commits` and `/checks` tabs all open the same page), as do `…/commit/<sha>`, `…/tree/<branch>` and `…/blob/<branch>/<file>`. github.com is implicit: Rico leaves it out of every address it writes, and a first segment with a dot in it is read as the host of a GitHub Enterprise Server (not supported yet), never as an account. Putting Rico's host in front of the whole GitHub link (`localhost:4317/github.com/owner/repo/pull/123`) works too. Rico never rewrites the address it was opened at: only a commit in the path it does not show (`…/files/<sha>`) or one of its own older forms is replaced. Everything after the `?` is Rico's own and means nothing to GitHub. A link always opens the pull request as it is now; while it is open, Rico says when new commits arrive. Older links still work: `…/pull/123/files/abc1234`, `…/repo/123`, `…/123/abc1234`, the earlier `…/123@abc1234` form (and its `%40` encoding) and `#pr=…`.
Behind an HTTP(S) proxy? Node's `fetch` ignores `HTTPS_PROXY` unless you start with `NODE_USE_ENV_PROXY=1` (Node ≥ 22.21).

## Looks like GitHub
- **Page chrome:** PR title and number, Open / Draft / Merged / Closed badge, "X wants to merge N commits into
  *base* from *head*", the Conversation / Commits / Checks / Files changed tabs with counts (the others link to
  GitHub), a sticky toolbar with the totals, and the green **Review changes** button with its pending-comment count.
- **Finish review dialog:** the toolbar button reads *Finish review (N)* while you have N pending comments. The dialog has a
  summary and the verdict (Comment / Approve / Request changes; the last two are hidden on your own PR). The verdict lives only
  here: single comments never carry one. Submit sends GitHub's own pending review; *Discard review* deletes it.
- **File tree** of *every* changed file (folders collapse and single-child chains merge like GitHub's), with
  status icons, comment counts, a filter, and "viewed" progress. Files Rico cannot render (code, data) link to their diff on GitHub.
  Below it, **Unchanged documents** lists every other file of the repository Rico can draw (markdown, AsciiDoc, diagrams,
  notebooks, HTML pages), as a folder tree, at the PR's head or at the commit. It is asked for (one request, GitHub's recursive
  tree) only when first opened; the filter covers it too. Where a reader starts is on top, by its whole path: the readme, a book's
  table of contents (`SUMMARY.md`: mdBook, GitBook) and a site's home page (`index.md`, `index.html`…), at the root, then in
  `docs/` (GitHub Pages' other source folder), then mdBook's `src/SUMMARY.md`; a `.github/README.md` before them all, as GitHub
  shows it on the repository's home page in place of the root's. Further down, a folder's readme stays in its folder, in GitHub's order.
  Choosing one opens it as a card after the change's own, marked *Unchanged*, to read beside the change: no diff, so no display
  switch, change bars or file comment. None of the counts include these. (Reading a whole folder is the branch's book: above.)
- **Stacked file cards** with a sticky header: collapse, copy path, `+N −N` and the five-square diffstat, a
  **Viewed** checkbox (collapses the file, remembered in this browser), and three icon buttons for the
  view, GitHub's two and one more: **source diff** (`<>`), **reading view** (the open book) and **rich diff** (the document, the
  default). Each says what it is in a tooltip under it, on hover or keyboard focus.
- **The rich diff** uses GitHub's own markdown CSS (`github-markdown-css`) and highlight.js's GitHub themes, light
  and dark. It also does what GitHub's renderer does: task lists, `> [!NOTE]` alerts, heading permalinks, aligned
  tables, footnotes (`[^1]`), `<details>` and other raw HTML (sanitized with DOMPurify), relative links (see *Links* below),
  relative images served from the PR's head commit.
- **Math**, as GitHub writes it: `$inline$`, `` $`inline`$ `` (for TeX that markdown would otherwise read), `$$display$$` in a
  paragraph or on lines of its own, and ` ```math ` fences. `$5 and $10` stays text (a closing `$` is never followed by a digit),
  as does `\$`. MathJax 3 draws them in the browser, as on GitHub, so the same commands work and the same ones fail: `\ce{H2O}`
  and `\eqref` draw, `\bm` and `\argmax` (KaTeX's) show in red, a broken formula shows MathJax's error in place. It is loaded
  the first time a page has a formula, from Rico's own server (`/vendor/mathjax/`, with the TeX extensions it loads by itself), and
  with MathJax's `ui/safe` filter, so TeX cannot link to `javascript:` or style anything outside its formula. Without MathJax the
  source shows, as on GitHub. A formula's text in the page is its source: MathJax draws into a shadow root on it, so word diffs, selections and quotes read the
  TeX the file has. A formula that changed in a paragraph is marked whole, like a changed word (the old one struck through, the new
  one underlined); a changed display formula is drawn old (red) above new (green). Selecting across a formula quotes it as
  `$…$`, which GitHub renders as math again; a click on a formula (or a drag inside one) selects the whole formula. Comments render
  math too.
- **Removed sections, like GitHub's rich diff.** Deleted paragraphs, list items, table rows and code blocks are drawn in
  red, in place, from the PR's *merge-base* version (what GitHub actually diffs against), above their green replacements.
  Where they go follows the rendered page, not the line diff's order: a removed block sits by the block that replaced it
  (the same block edited, the one added in its place, or a reworded paragraph further down), and when a section is rewritten
  around lines that survive (prose replaced by `<details>` around the same code blocks) the rest is shown together, what went
  and then what came. A block whose lines are unchanged but which now sits in another container counts as removed and added.
  A code block that was edited is drawn once, not as a red copy above a green one, as a line diff inside the block: the
  old line in red (`−`) above the new one in green (`+`), the words that differ a shade darker. The button on the block's
  corner switches it to changed words only (one line, the removed words struck through next to the new ones) and back;
  Settings → *Code diff* makes that smaller diff the default.
  When the marks get in the way of reading (a paragraph with many changed words), the **reading view** draws the file as it reads
  now, with none of them: no red blocks, no struck or underlined words, no diff rows in code. The bars beside the text still
  say where it changed, selecting text comments on the new file as usual, and a thread on removed text is a one-line
  placeholder in the margin where that text was (*On removed text*, who, the first words), with *Show in rich diff* to go to the
  thread and its text. On a phone it keeps its chip and opens whole. A file that is all new has nothing to hide and no reading view.
  Comments work across the diff:
  - select inside removed text: a **left-side** comment on the *old* file's lines;
  - select kept or added text: a normal new-side comment;
  - select across both: one side per comment, and where the selection starts picks it. Starting in a removed block it is
    about the removal (the old lines, with the new text quoted); otherwise it is about the text as it is now (the new lines,
    with the removed text quoted). The other file's part is quoted as a fenced `diff` block so nothing is lost, lines that
    only moved are not marked as removed or added, and a link in the comment box puts the same selection on the other side;
  - the summary of a folded section (`<details>`) is commented on, quoted and marked like any other line;
  - existing left-side threads and your drafts sit beside the removed block they are about;
  - a thread made on github.com that starts on one side of the diff and ends on the other (GitHub reads it as the rows
    of the diff between the two) sits beside all of that text, removed and current.
- **Links that now go somewhere else.** The same words linking to a new URL (or a link put around words that were already
  there, or a `[label]: url` definition that changed far from the paragraph using it) are marked like a changed word. Click,
  tap or press Enter on one for a small box with the URL's own diff (only the changed segments marked) and the old and new
  targets as links. The same goes for links that changed since your review. A ⌘/Ctrl-click still opens the link itself.
- **Pictures that changed.** The page shows each picture as it is now; one this PR changed has a green outline and a badge:
  *Changed* (a new address, or a new file at the same address), *New image*, *Moved* (the file was renamed, the picture is the
  same) or, for a picture that is a link going somewhere new, *Link changed*. Click, tap or press Enter on it for a box with the
  picture as it was and is, four ways (remembered): side by side, a swipe, an onion skin, and *Difference*, the pixels that
  differ in magenta with the share of them that do; then the old and new address, and where the picture links (old and new, when
  that changed too). The box has *Comment on this picture*. A picture has no words to select, so a pointer over any picture shows a
  comment button at its top right (just outside it, for a small picture), and a click on any other picture (or on that button) opens the comment box on the line that writes it (a notebook's output: that output's lines; a picture pasted into a cell: its
  bytes, when they changed), and the comment says which picture it is about (`_Re: picture “alt”_`). A paragraph that only changed pictures, or words around them, is drawn once; one that lost a picture is drawn
  twice (old above new), so the picture that went is still seen.
- **Source diff:** the unified diff with old and new line numbers, Primer's diff colours, hunk headers,
  existing threads inline under their lines (left-side ones under the removed line, outdated ones grouped), a hover
  **+** to comment on a line and shift-click to extend a range within the hunk. Comments on removed lines are posted on
  the `LEFT` side.
- **Commenting** (the Google-Docs part):
  - *Comment* posts immediately and shows in the margin as "posting…", then as GitHub's comment (with its permalink). If GitHub
    refuses (locked conversation, archived repo, the line left the diff, rate limit) the text stays in a "Not posted" card with
    GitHub's reason and **Try again** / **Discard**.
  - *Start a review* / *Add to review* uses GraphQL (`addPullRequestReview`, `addPullRequestReviewThread`,
    `submitPullRequestReview`). GitHub allows one pending review per user per PR: Rico reuses the one that exists, wherever it was started.
  - **Comment on this file** (the comment icon at the right of a file's header, as on GitHub) opens the comment box at the top of the
    file for a comment on the file as a whole, with no quote: the same file-level thread, now or in the pending review. On a phone it
    has a chip at the top of the file and a screen of its own (*Comments on this file*). Not offered on reference-only files or commits.
  - **Where a comment is attached** is said the same way everywhere: nothing for lines in the diff, **Outside the diff** (a file-level
    thread that quotes its lines), **On the file** (a file-level thread about the whole file), **On the pull request**, **On the commit**.
  - Text **outside the diff** of a file the PR changes becomes a **file-level review comment** (`subject_type: "file"` on
    `POST /pulls/{n}/comments`, or `addPullRequestReviewThread` with `subjectType: FILE` for *Add to review*): a real thread on that
    file in Files changed, which can be resolved and can wait in a pending review. GitHub's public APIs have no line comment
    outside the hunks: REST answers 422 *"line could not be resolved"*, and GraphQL returns `thread: null` without an error.
    github.com itself can do it, but only through an internal, cookie-authenticated endpoint that refuses a token. A line thread
    started there on an expanded line still reads normally (REST `line` is set, `diff_hunk` is empty), and Rico shows it on that line,
    where replying and resolving work through the API. So the body names the lines and quotes
    the text, and Rico shows the thread beside that quote. GitHub reports a file-level thread at line 1, so Rico goes by
    `subject_type`, not by the line. Text in a file shown only for reference (or in a commit) still becomes a normal PR (or commit)
    comment, with the same header and quote. PR comments Rico cannot place (and ones with no quote) are listed under **On the pull request**
    above the files.
  - Each thread offers only what you may do (GraphQL `viewerCanResolve` / `viewerCanUpdate` / `viewerCanDelete`; without GraphQL,
    your own comments by login): **Reply**, **Edit** / **Delete** your own, **Resolve** / **Reopen** (resolved threads fold to one
    line; *Show* expands them), and a permalink on every comment. Locally `/api/me` returns the token's login, so "yours" works there too.
  - **Reactions** show under each comment; the ☺ picker adds one (`POST /pulls/comments/{id}/reactions`), clicking your own removes it.
  - Unsent text (the comment box, reply boxes) is saved in this browser and comes back after a reload or a sign-in. Signed out
    (preview), *Comment* keeps the box open with a sign-in link that returns to the same page.
  - **Ctrl/Cmd+Alt+M** comments on the current selection. The pill has one *Comment* icon; the quote is added by itself when the
    selection is part of a line, a diagram, or outside the diff.
- **Live refresh.** While the tab is visible Rico re-reads the PR's comments every ~25 s with conditional requests
  (`If-None-Match` on the PR, its review comments and its PR comments), so an unchanged PR answers `304` and costs nothing against the
  rate limit; others' comments and replies appear without a reload, and an open reply box keeps its text and focus. A hidden tab
  polls nothing; signed-out preview polls every 2 minutes. If the PR's head commit changes, a banner says so (*Reload*), and the
  comment box warns that lines may have moved.
- **Exact words.** GitHub keeps whole lines; Rico's selections are word-precise. A partial-line comment carries a short blockquote of
  the selected words (in code too: part of a line of code is quoted as inline code; part of several lines, as a fenced block of what
  was selected; a selection across blocks, or across old and new lines, keeps code's whole lines), and when comments load Rico finds that quote in its line and highlights exactly those words (CSS Custom Highlight
  API; a comment without a findable quote highlights the block). Nothing is hidden in comment bodies. Outdated comments render faded, their quote struck through.
- **Suggest edit.** The pill's second icon opens an editor with the *raw markdown source lines* the selection covers and a live
  red/green preview; it posts a GitHub ` ```suggestion ` comment (the author sees *Apply suggestion*). Suggestions replace whole
  lines, and GitHub applies them only on new-file (right-side) lines inside one hunk: the icon is disabled, with the reason as its
  tooltip (on a phone, as a line in the selection sheet), for removed text or a selection that spans hunks (a comment may span
  them; a suggestion is kept to one). An empty replacement
  suggests deleting the lines. Existing suggestions render in threads as a diff against the lines they replace. A suggestion is a
  normal comment: *Comment* posts it now, *Start a review* batches it.
  **Outside the diff** the same editor still works, but GitHub has no line to apply a suggestion to (on a file comment it draws a
  ` ```suggestion ` block as a change to an empty line), so Rico posts a file comment holding a ` ```diff ` block of the lines as
  they are and as proposed. Rico shows it as *Suggested change · apply by hand*; the author makes the edit themselves.
- **Long threads and long margins.** A thread with 3+ messages folds to its first and last message (a "N more replies" row with avatars);
  very long messages clamp. Hovering a moment (or keyboard focus) *peeks*: the full card floats over its neighbours without moving them;
  clicking "more replies" / "Show more" (or starting a reply) *pins* it open. Every card is tied to its words by a faint **ribbon** in
  the gutter (solid for the hovered or active thread, dashed for resolved), and a strip of **ticks** by the scrollbar marks every thread
  in the page (accent = open, amber = pending, grey = resolved, wide = yours); click one to jump there.
  When the comments would make the margin much longer than the document (`auto` mode: > 1.25 × the document and > 1.5 × the window),
  the margin becomes **synced**: a sticky, window-high column with the cards stacked, and *non-linear scrolling*. A focus line sits
  about a third down the window; the margin slides so the thread at the focus line is level with its text, moving fast through a long
  discussion and barely at all through plain text (piecewise linear through the text-position / card-position pairs, `mapPosition` in
  `lib.js`). Threads piled on one block, or on lines close together, each get room to pass: the cards never move more than four
  times as fast as the text, so a card can be a short ribbon away from its text rather than exactly level (`spreadPositions`).
  The wheel over the margin scrolls at the margin's own speed (the page follows through the inverse mapping), "▲ 3 above /
  ▼ 8 below" jump to what is out of view. The header button *Comments: auto / aligned / synced* chooses (remembered in this browser);
  narrow windows stack the comments under the text as before.
- Threads show avatars, the author association (Owner / Member / …), "commented 2 days ago", and GitHub-flavoured
  markdown bodies; replies post straight to GitHub. In the rendered view they sit in a margin beside their text.

## On a phone
Below 700px wide the comments leave the margin (`public/mobile.js`):
- **A rail of chips** sits at the right edge of the text, one beside each passage that has threads: the count, blue for open, dashed
  amber for your pending comments, grey for resolved. Chips keep a 44px-wide, 36px-tall tap target and are spread apart where passages
  are close.
- **With text selected, a `+`** stands on the rail beside the selected line. One tap opens the comment box on the line of the
  file the selection starts on, with no quote: GitHub shows that line with the comment. (The bar at the bottom is for a comment
  that quotes the words selected. Outside the diff there is no line to show, so there the line is quoted.) A chip that would be
  in its way stands lower until the selection goes, and the `+` goes with it. **A tap on a line**, with nothing selected, asks
  for the same `+`: the line is tinted, and a tap off the text or on another line takes it away or moves it.
- **Tap a chip** and that passage's threads open on their own full screen: the passage quoted at the top, its threads (the same
  cards as the desktop margin, so reply, edit, resolve and reactions all work), arrows to the previous and next passage that has
  comments, and **New comment on this passage** at the bottom. The phone's Back button closes the screen.
- **The comment box** is a sheet at the bottom of the screen.
- **A bottom bar** holds two buttons. *Steps · 4 of 8* (or *Files*, when there is no review flow) lifts the sidebar over the page as
  a sheet: the review steps, with the switch to *All files*, or the changed files; choosing one closes it. *Finish review* (with
  the pending count) opens the review dialog as a screen of its own.
- The page never scrolls sideways; the top toolbar keeps only the menus (review flow, changes, needs you) and scrolls away, and the
  file's name has its own line.

- **Selecting text is the phone's own press-and-hold** (handles and all). When the selection settles, a bar docks to the bottom of the
  screen, where the phone's own menu is not: *Line 8 · 17 words selected*, **Copy**, and **Comment** / **Suggest edit**. The
  selection is yours as you made it: nothing in the bar widens it. If the bar would cover the end of the
  selection the page lifts it clear. Comment opens the same sheet as above, with the selection quoted.

**Threads** in the bottom bar opens a list of every thread in the pull request, grouped by file. Filter by Needs you, Open, Pending or All; tap a row to jump to that passage's threads screen (its quote has *Show in text*). Back returns to the text. *All* also has resolved threads (marked ✓) and the pull request comments Rico placed beside a file's text, labelled *Comment*: they are not threads, so they are never open or resolved.

## Review flows
Spec-driven AI workflows write markdown into the repo (a spec, a plan, a task list) and ask a person to read it before the agent
goes on. Rico calls these **review flows**: it recognises three of them from the files a PR changes and reviews them as a sequence. Everything below is a layer on top
of normal review: comments still go to GitHub as before, and every feature falls back to plain markdown review when nothing matches.

Try them: [Spec Kit](https://ricorico.dev/brianv0/rico-examples/pull/2), [Superpowers](https://ricorico.dev/brianv0/rico-examples/pull/3) and
[OpenSpec](https://ricorico.dev/brianv0/rico-examples/pull/1) are example pull requests in
[`brianv0/rico-examples`](https://github.com/brianv0/rico-examples), built from the fixtures in [`examples/`](examples/README.md) by
`node scripts/seed-examples.mjs owner/repo` (so you can make your own set, or add a second round of commits to one).

- **The flow.** Detected from the changed paths, no setup (the *Review flow* pill in the toolbar says which, and switches it off or forces
  one: Spec Kit, OpenSpec, Superpowers; *Off* gives the plain file list).

  | Workflow | Recognised by | Read in this order |
  |----------|---------------|--------------------|
  | [Spec Kit](https://github.com/github/spec-kit) | `specs/<feature>/{spec,plan,tasks,…}.md`, the constitution | constitution, spec, checklists, plan, research, data model, quickstart, tasks |
  | [OpenSpec](https://github.com/Fission-AI/OpenSpec) | `openspec/changes/<name>/{proposal,design,tasks}.md`, `…/specs/<domain>/spec.md`, `openspec/specs/` | proposal, spec changes, design, tasks; main specs and archived changes last |
  | [Superpowers](https://github.com/obra/superpowers) | `docs/superpowers/{specs,plans}/…` | design, then its plan, oldest first |

  - The sidebar becomes **Review steps** (grouped by feature or change; *All files* gets the plain tree back). **Next** marks the
    file viewed and opens the next step; the last step opens *Finish review*. Under each card: what to look for in that kind of file.
  - **Unchanged neighbours join as steps**: `spec.md` beside a changed `plan.md`, the constitution, the current spec next to each
    OpenSpec change, the design a Superpowers plan names. They are read from the PR's head commit, start collapsed, say *Unchanged*,
    and a comment on one goes on the pull request (like any text outside the diff).
  - **Open questions** (`[NEEDS CLARIFICATION: …]`, TBD, TODO) are marked in the text, counted in the sidebar and the toolbar
    (*N open questions* jumps to the next) and ticked on the scrollbar. **Ids** (`FR-001`, `SC-001`, `T010`, `US1`, `Task 3`) link to
    the line that defines them, in whichever file it is. Both only wrap text, so selecting and commenting work as before.
- **Changes since you looked.** When a push lands after your last review, the *Changes* menu in the toolbar marks what changed since then
  (or since your last visit, or any commit: `?since=<sha>` in the link): changed blocks get an amber bar in the gutter, beside the text and
  apart from the PR's own green/blue/grey bars (a dashed red bar where a paragraph was removed), with a matching mark on the scrollbar
  strip so a long file shows where to look; inserted words are underlined, removed words shown as ghost text and removed paragraphs
  as a one-line note. A paragraph that was only re-wrapped is not marked, and a file that is new since then is said once on its header. While this is on the PR's own bars and green tint fade, so the amber is the one clear signal. Ghost text
  is not part of the document, so selecting and anchoring never see it. Commenting is unchanged: it is still against the PR's diff.
  A baseline that was force-pushed away is dropped with a message.
- **Outdated comments, found again.** GitHub files a comment as *outdated* when its lines change, and shows it where they used to be.
  Rico fetches the file at the commit the comment was made on, takes the lines it was about, and looks for that text in the current
  file: the same lines elsewhere, the same words wrapped differently, the words the comment quoted, then (only when one place is
  clearly the best) the paragraph that shares most of its words. The thread moves beside that text, badged *Outdated · moved* or
  *probably here*, and a *What changed here* fold shows the passage then and now. Text that cannot be found is badged *text not found*.
  This is only how Rico shows it: on github.com the thread stays outdated.
  Next to the amber *Outdated* badge, *commit abc1234* names the commit the comment was written on and opens it in Rico at
  that file with those lines marked (`…/commit/<sha>?file=docs/plan.md&lines=12-14`), also when that commit did not change the
  file, which is then shown as *Unchanged*. `&lines=` works on any Rico link that names a file.
- **Needs you.** *Needs you · N* in the toolbar lists the threads you are part of (or, on your own PR, all of them) where someone
  answered last (agents are badged) or the text you commented on changed. Press `]` and `[` to step through them.
- **Viewed marks** are GitHub's own when GitHub answers (they follow you to github.com, and a file that changed since you ticked it is
  marked *changed since*); otherwise they are kept per PR in this browser, no longer lost when a push lands.

- **Layers on top of a flow.** A flow can be *composed*: the base flow (one of the three above, or just the changed files) plus any
  number of **layers** that add steps. The *Review flow* pill lists them under *Also show* with a count, each switched on or off on its
  own (remembered in this browser). A layer with nothing to show on this PR is listed greyed out with the reason (*none here*,
  *no earlier review of yours*); *Off: plain file list* switches the layers off too. Each layer says which rule produced what it shows, none calls a model or stores anything on the
  server, and the plain file list is always one click away (*All files*). A layer that arrives late (a text loads, a thread is
  posted) never moves you: new steps that would land before your step go right after it. Fixtures for each are in
  [`examples/`](examples/README.md): `hidden-content`, `agent-instructions`, `multi-round`.
  - **Not shown on the page.** Markdown has constructs that GitHub's page and Rico's page do not show: HTML comments (and the
    `[//]: #` idiom), unused link definitions, zero-width, bidi and Unicode *tag* characters (which can carry hidden text, decoded
    here), `hidden` and `style` attributes, the body of a closed `<details>`, image alt and link titles, and links whose text names a
    different site than their target. Only what the PR adds or changes is listed. Known tool directives (`markdownlint-disable`,
    `prettier-ignore`, TOC and all-contributors markers, Spec Kit's *Sync Impact Report*) and expected content are folded; the rest is
    expanded, with invisible characters spelled out as `⟨U+200B⟩` and a *Show in source diff* link. A comment-only block gets a dashed
    bar and a tick on the scrollbar, a change inside a closed `<details>` marks its summary, and the comment box warns when a selection
    contains invisible characters. On by default only when something unknown is found.
  - **Agent instructions.** `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.claude/**`, skills (`SKILL.md` and what sits beside it), Copilot
    instructions and prompts, Cursor and Windsurf rules (`.mdc` is markdown) and review instruction files (`REVIEW.md`,
    `.cursor/BUGBOT.md`). Right after each such file: what it **applies to** before and after (`globs`, `applyTo`, `paths`,
    `alwaysApply`, a new nested `AGENTS.md`), **standing permissions** (`allowed-tools`, hooks, MCP servers), **new rules** (added MUST,
    NEVER, ALWAYS, “do not”, “only” lines), **new commands and URLs**, and **bundled files** that are not markdown. A banner says when the PR
    changes the instructions its own AI reviewer reads. The hints are questions after vendor guidance, labelled as such.
  - **Open questions.** Beyond `[NEEDS CLARIFICATION]`: the items under *Open questions*, *Unresolved questions*, *Questions for
    reviewers*, *Review focus* and *Assumptions*, KEP `<<[UNRESOLVED]>>` blocks and unanswered *Clarifications* entries. One list step,
    *Open questions · N*: **open** until a thread of yours (or a reply) is on its lines, **answered**, **settled** when the thread is
    resolved. *Next* says how many are still unanswered and a second press moves on. On by default with a framework flow.
  - **Since your review.** When you have reviewed before and the head moved: your threads as steps (the reply, and whether the text they were on
    changed), then the stretches that changed since your review **near no thread of yours** (within about 3 lines), each labelled added,
    edited or removed text and “probably not about a comment”. A proximity heuristic, said so on the step.
- **Verdicts and a receipt.** Each step's footer has *Looks right*, *Needs changes* and *Not reviewed* (kept per PR and head commit,
  marked in the sidebar). A verdict is not the same as *Viewed*: *Viewed* is GitHub's own mark that you have read a file (it follows
  you to github.com and is cleared when the file changes); a verdict is your judgement of a step, which may be part of a file or a
  list, and it stays in this browser until it goes out in the receipt. *Review changes* offers to add what the review covered to the summary, visibly and editable, on by default
  while a flow is on (on its own it is enough to submit a *Comment* review):

  ```
  **Reviewed with Rico** (head abc1234, Spec Kit flow)
  - Spec: looks right
  - Plan: needs changes
  - Tasks: not reviewed
  - Files viewed: 2 of 3
  - Never opened: Tasks
  - Open questions: 3 answered, 1 open
  - Not shown in Rico: 2 other files (contracts/api.yaml, src/x.ts)
  ```

  With no verdict given on a longer flow, the step lines collapse to `- No verdicts given (N steps)` and `- Never opened: M of N steps`.
  The line formats are fixed (so an agent can parse them); lines appear only when they are true, and the receipt never says more than
  was done. The same box lists each open question with the first line of your answer and a link to its thread.
- **Agent signals.** The header lists what the PR's own data says: a branch like `claude/…`, a bot author, commits with
  `Co-Authored-By`/`Assisted-by`/`Generated-by` trailers from an AI tool, and a `*-Session` link if a trailer holds a URL. It lists what
  it found and never says a PR is “human-written”.
- **Links.** A link goes where it goes on GitHub, and stays in Rico when what it points at is in the change:
  - `#place` in the same file scrolls there, below the sticky bars, and puts `#place` in the address bar. Places are named as GitHub
    names them, so a link written against github.com finds its place: heading ids are GitHub's (`Plugs & sockets` is `#plugs--sockets`,
    a second `Setup` is `#setup-1`, an `<h2>` written as HTML counts too), and so are an `<a name>` or `id="…"` in the file's HTML,
    footnotes (`#fn-1`, and each note's arrow back), GitHub's own `#user-content-…` form, a link in other capitals, and `#top`. A place
    folded into a closed `<details>` opens it. Checked against GitHub's own rendering of `test/fixtures/slugs.md`.
  - A link to another document (`guide.md#setup`, `../README.md`) gets Rico's address for it and opens it here, at the place it names:
    where its changes are when the change touches it, and otherwise as it is at the PR's head (or the commit), as a reference card
    after the change's own (see *Unchanged documents*); in a branch's book, that document's page. Which way a link goes is told by its path alone (a file Rico draws), so it does
    not depend on what the page has loaded yet; a link to a document that is not there says so and leaves no card, as it would go
    nowhere on GitHub. Any other file of the repository (code, a folder) opens on GitHub, at the PR's head commit, in a new tab, as do
    GitHub's own views, like `?plain=1`. An AsciiDoc `xref:` to another file points at its `.html`, as it does on GitHub, unless the
    document sets the usual `:outfilesuffix: .adoc`.
  - Following a link is a step **Back** undoes: Back returns to the link, in the file it was in, and Forward to the place. Ctrl/Cmd-click
    opens the place in a new tab. A link to a place that is not there leaves the page where it is and says so: it goes nowhere on GitHub
    either. On a phone, a link in a comment closes the threads screen first.
  - Opening `…/6/abc1234?file=docs/plan.md#out-of-scope` lands on that place (a link without `?file=` finds the first file that has
    it; one that matches nothing is dropped). `?file=` can name any document of the repository, changed or not. Clicking a heading's permalink icon puts its link in the address bar, to share it.
- **Footnotes** are drawn as GitHub draws them: a bracketed number that goes to the note, the notes at the end of the page, numbered in
  the order they are first referred to, with an arrow back to each place that refers to them. A note nothing refers to is not drawn
  (GitHub leaves it out too), so *Not shown on the page* lists it.
- **Front matter** (`---` at the top of a skill, a rule, a template) renders as a table of keys and values, not a divider and a paragraph.
- **Ids.** OpenSpec's `- [ ] 2.3` in `tasks.md` defines `Task 2.3`, and `### Requirement: <name>` defines that requirement (linked
  where the full phrase appears).

## How it works
- markdown-it stamps every rendered block with its source line range (`token.map`).
- A selection is mapped to source lines; inside a hard-wrapped paragraph the line is refined by word position.
- GitHub only accepts comments on lines inside the diff: both ends of a range must be such lines, in the same hunk or not.
  A selection that runs from one hunk into a later one is anchored as selected, and keeps its quote, because github.com shows
  such a thread with only the lines of its last hunk. An end that is outside the diff is moved back to the nearest line inside
  it; Rico tells you when it did, and quotes the full selection in the comment.
  Selections wholly outside the diff become a file-level review comment with a quote (a PR comment for a reference-only file).
- **Quotes.** A comment keeps GitHub's native line range; the body can also quote the relevant parts of
  your selection: prose as a blockquote, code (and D2) as a fenced block of the source lines with its
  language. When GitHub can anchor fewer lines than you selected (a range crossing hunks), the comment still says so in words:
  *Selected lines 24–27 of `path`. GitHub can only anchor line 24 here, but this comment is about all of lines 24–27.* — so a
  person or an AI agent reading it on GitHub gets the full range. A collapsed `<details>` block under the comment holds the actual selected source lines and
  the commit they are from (each line cut to 240 characters, ranges over 40 lines to their head and tail). The quote is included only when it adds information (a partial line, a diagram, a clamped range, or
  text outside the diff). Long selections keep their head and tail with an ellipsis.
- **Documents other than markdown** (`public/formats.js`; see `docs/formats-research.md`):
  - **AsciiDoc** (`.adoc`, `.asciidoc`, `.asc`), rendered by Asciidoctor.js with GitHub's attributes and secure mode (no
    includes), drawn with GitHub's CSS and looking as GitHub draws it (`NOTE:` as a two-cell table, `[x]` as ✓), `[source,mermaid]`
    (d2, dot) blocks as diagrams. Every block knows its source lines (Asciidoctor's own source map, with its end lines added
    and its one-line-late report after a one-line `ifdef::…[…]` corrected), so selecting, commenting and the rich diff work as
    in markdown: changed words in place, an edited listing once, a removed block in red where it was. AsciiDoc comments
    (`//`, `////`) are listed with the hidden content of the file.
  - **Diagram files** (`.mmd`, `.mermaid`, `.d2`, `.dot`, `.gv`): the whole file is one diagram, commented on like a
    diagram block (a node or edge to its line, empty space for the whole file).
  - **HTML pages** (`.html`, `.htm`, `.xhtml`; not under `templates/`, `layouts/`, `dist/`… and not an app's empty page or a
    template, which show as source), such as an AI-written report: drawn as a browser draws it with scripts off, with its own
    CSS. Nothing in it runs or loads from another site except images (as in markdown): scripts, frames, handlers,
    `javascript:` links, `@import`, web fonts and remote `url()` are dropped (and listed under *Not shown on the page*); its CSS
    is scoped to its own box, which nothing can be drawn outside of; its classes and ids are renamed so it cannot pose as
    Rico's parts; and Rico's diff marks outrank its CSS, `!important` included. Blocks know their lines as in markdown,
    so a card's changed number is a changed word, and a `<canvas>` is a placeholder that can be commented on.
  - **Jupyter notebooks** (`.ipynb`; not Jupyter's `.ipynb_checkpoints/` copies), drawn as GitHub draws them: markdown cells
    as markdown, code cells with their `In [n]` prompt and highlighting, and their outputs (text and errors in terminal colours,
    pandas tables, plots, markdown and LaTeX). Nothing runs: an output only a script draws (a widget, a Plotly chart) is a
    placeholder, listed under *Not shown on the page*. Comments are on the notebook's JSON lines, as on GitHub; every block knows
    them (`public/ipynb.js` reads the JSON keeping each value's lines), so the diff reads as in markdown: changed words in a
    markdown cell, an edited cell or text output as a line diff, a DataFrame's changed rows, a re-drawn plot marked and compared
    as it was and is (also a picture pasted into a cell whose bytes changed behind the same text), a removed output in red
    among its own cell's outputs, a removed cell after the cell it followed. A quote of code is the code, not its JSON strings.
- **Diagrams (D2, Mermaid and Graphviz), rendered client-side.** `d2`, `mermaid` and `dot` (also `graphviz` / `gv`) code
  blocks render in the browser: D2 with the JavaScript port in `public/d2/` (see `docs/d2-port.md`), Mermaid as plain JS, Graphviz as WASM via
  `@viz-js/viz`. Mermaid and Graphviz are *optional* dependencies loaded on demand, and without a renderer the source is
  shown with an install hint. Click a **node or edge** to comment on the source
  line that defines it (the comment box names the element); click empty space to comment on the whole block;
  open "source" to comment on a specific line. Broken diagrams show their compile errors inline.
  - *Line mapping.* D2: exact, from the compiler's source ranges (a node defined on several lines anchors to its
    first definition and lists the others). Mermaid: from element ids and labels (flowchart nodes and edges,
    sequence actors and messages); anything it cannot place falls back to the whole block. Graphviz: from the node names,
    `a -> b` / `a -- b` pairs (chains, `{a b} -> c` groups, ports, repeated edges by order) and `cluster_` subgraphs,
    matched against statement-level tokens only, so a label or comment that mentions a name is never mistaken for it.
  - *Safety.* Diagram source is untrusted. Each diagram is drawn in a sandboxed `iframe` with **no scripts** and a
    CSP that blocks **all network requests**, so a `javascript:` link, an `onclick`, or an `icon:` URL pointing at
    another host can do nothing (tested, including that the CSP blocks the icon fetch).
- Relative images are served from the PR's head commit (images only).
- GitHub leaves a file's patch out of the PR's (or commit's) file list when it is too large, as a notebook with pictures in it
  often is. Rico then asks for the whole diff once and takes that file's hunks from it, so the file is marked and commented on as
  any other (if GitHub refuses the whole diff too, the file is shown unmarked).
- Gutter bars: green = changed, blue = commentable context, grey = outside the diff. A changed section (its heading, text, diagrams and subsections) is one bar; unchanged and context bars start again at each heading.
- Existing review threads show in a margin beside the text (like Google Docs), aligned with the blocks they
  are anchored to. Hover a thread to highlight its text; click highlighted text to jump to the thread; reply
  from the margin. Outdated threads are labelled. Your unposted drafts appear there too, dashed.
- Comments live on GitHub (single or pending); only the review summary, "viewed" marks and unsent text are kept in `localStorage`.
- **Backstop headers on every response:** a `Content-Security-Policy` (script stays same-origin; Graphviz's WASM
  renderer is the only eval-shaped exception: no `'unsafe-eval'`, no `blob:` workers), `X-Frame-Options: DENY` and
  `X-Content-Type-Options: nosniff`. A sanitizer regression cannot run script in the page, and a remote
  site cannot frame the app to clickjack a review. If the sanitizer (DOMPurify) does not load, Rico fails closed: each
  document is shown as its source, and each comment as its text. `.` and `..` are never accepted as owner/repo, since
  fetch would collapse them out of the `/repos/{owner}/{repo}/` API path.

## Tests
```bash
npm test         # pure logic + server integration (security checks, GitHub proxying) against a fake GitHub API
npx playwright install chromium   # once
npm run e2e      # headless Chromium with real mouse drags against the same fake (the PR, a commit, spec review, and a 390px touch window: e2e/mobile.mjs); writes e2e/*.png
```

### Real browser, real input (Linux)
```bash
bash e2e/desktop/run.sh   # needs Xvfb, xdotool, ImageMagick, google-chrome
```
Launches a headed Chrome on a virtual screen and drives it with OS-level mouse and keyboard events
(xdotool), screenshotting the actual screen into `e2e/desktop/out/`. It exercises hover, drag-select,
typing, replying, opening Review changes and clicking Submit against the fake GitHub. It has caught two bugs the
headless tests missed: Submit hidden below the fold in a normal window, and the review dialog running off the bottom of
the screen when the page was scrolled to the top.

### Against real GitHub
`brianv0/rico` has four `[test]` pull requests (never meant to merge), each a different diff shape (the review-flow examples are in [`brianv0/rico-examples`](https://github.com/brianv0/rico-examples), above):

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

## Known limits
- Removed blocks are whole blocks: a paragraph with one changed line shows the full old paragraph in red above the new
  one (no word-level highlighting). A removed list item or table row is placed back in its list or table; everything
  else becomes a standalone block. If the old file can't be fetched, removals are still visible in the source diff.
- Resolve, thread permissions and pending reviews need GraphQL. If it is unavailable (some proxies block it) Rico still loads and
  comments, but resolve/reopen and *Start a review* are not offered or fail with GitHub's message.
- Replying inside a thread while you have a pending review adds the reply to that review (GitHub refuses a separate one), so it is
  posted when you finish the review. This needs GraphQL.
- GitHub doesn't document that a multi-line comment may span hunks, but it accepts one on either side of the diff (checked
  against github.com, hunks far apart included), so Rico posts them. A suggestion is still kept to one hunk.
- The Conversation, Commits and Checks tabs open on GitHub; Rico only reviews files.
- No expandable hidden context between hunks in the source diff yet, no emoji shortcodes. Footnote labels are matched as written
  (`[^Note]` is not `[^note]`); inline notes (`^[…]`) are not GitHub's and stay text.
- Mermaid element mapping covers flowcharts and sequence diagrams; other types comment on the whole block.
- Math: a changed formula is marked whole, not the part of it that changed, and a changed display formula is drawn twice (old
  above new). A comment's highlight on words inside a formula is not drawn (the formula's block is).
- Pictures: *Difference* only for pictures in the repository (another site's pixels cannot be read); a picture whose file
  changed since your review is not marked as such (only its markdown is compared).
- A PR gets one *base* flow (plus layers), found from paths at the repository root. A monorepo that runs several flows in different
  project directories (`packages/a/specs/…`, `services/b/openspec/…`) is not handled yet: those paths get no base flow, and a PR that
  mixes flows follows the one with the most files and lists the rest under *Other files*. A declared flow file and per-project
  detection are the next step.
- Review flows read markdown only: non-markdown artifacts (Spec Kit's `contracts/*.yaml`) stay in the file tree and open on GitHub.
  Presets and custom schemas can move artifacts; use the pill to force a workflow or switch the mode off. BMAD, GSD, Kiro and others are not recognised yet.
- The layers are heuristics and say which rule produced each row; each can be switched off. *Open questions* are found by heading and
  list shape, *Since your review* by proximity to a thread, *Agent instructions* by imperative words. A line that was merely moved shows as
  added. Layers read the markdown files only (non-markdown instruction files are named, not read), and they need the text of every
  changed markdown file, which loads in the background once a flow is on (up to 30 files).
- Re-anchoring needs the comment's commit from GitHub and the old file to still exist (a force-push can remove it); the fuzzy step
  declines to guess when two places fit about equally. Changes-since is drawn from the files at two commits, so a baseline that has
  been garbage-collected shows nothing.
- GitHub's viewed state is read and written through GraphQL, in its own request: if GitHub does not answer it, marks stay in the browser.

## Development
`public/icons.js` is generated from `@primer/octicons` (`node scripts/gen-icons.mjs`); the vendored page styles and
highlighting come from `github-markdown-css`, `@highlightjs/cdn-assets` and `dompurify`, served from `node_modules`.


## Deploy to Cloudflare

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
what Rico stores changes. Vulnerabilities: see `SECURITY.md`.

**Preview mode.** Signed-out visitors can open public pull requests read-only (a "Preview · read-only" badge and a
Sign in button show in the header); commenting, replying and posting a review need sign-in. Private repositories are
never shown without it. GitHub allows only 60 anonymous requests an hour per IP, and a Worker shares IPs, so set a
`PREVIEW_TOKEN` secret: a token with **no private access** (a classic token with no scopes, or a fine-grained one
limited to public repositories) that only lifts the rate limit. Good responses are cached at the edge for a minute.
Never give `PREVIEW_TOKEN` access to private repositories: its responses are shared between visitors.

**The Explore page's pull requests are saved in the app.** `/explore` lists a few pull requests, and everything a
signed-out page reads from GitHub to show them (the pull request, each file at its commits, folders, pictures)
ships as static files in `public/explore/`. The Worker answers those reads from there (`src/explore.js`), so opening one
asks GitHub for nothing: it cannot hit the preview token's rate limit, and it uses none of it. The page says it is a saved
copy and from which day; signed in, the same link is the live pull request. To pick other pull requests or take a fresh
copy, edit `scripts/explore-picks.json` (public pull requests, each with a line on what to look at) and run

```bash
GITHUB_TOKEN=... npm run explore:snapshot    # or `gh auth login` first; then commit public/explore/
```

It opens each one in a headless browser against the real Worker, signed out, opens every file, and saves whatever the page
read on the way, so it needs no list of what a page needs. Set the variable `EXPLORE_SNAPSHOT = "off"` to read them from
GitHub again without a deploy of new code.

`npm run dev:cf` runs the Worker locally (`wrangler dev`, with the same variables in a `.dev.vars` file). Changing
`SESSION_SECRET` signs everyone out. Locally, `npm start` is unchanged and uses your own token.

## Tests

- `npm test` — unit and server tests (fast). `npm run test:d2` — the D2 port's own suites (slow).
- `npm run e2e` — real Chromium against a fake GitHub (`e2e/run.mjs`); runs on every pull request. `e2e/explore.mjs` runs the
  real Worker instead and opens the Explore page's saved pull requests with GitHub unreachable.
- `npm run e2e:live` — real Chromium against **real GitHub** on the throwaway test PRs of `brianv0/rico`
  (#1 prose and threads, #5 Mermaid, #6 D2, #8 Graphviz). Read-only by default; `RICO_WRITE=1` also posts comments,
  a reply, an edit, resolve/reopen and a pending review on PR #1, every body prefixed `REAL-STAGE:`, with a cleanup pass
  before and after that deletes them and discards any pending review. A *submitted* review cannot be deleted on GitHub,
  so submitting is not part of it. Targets: `GITHUB_TOKEN=… npm run e2e:live` starts a local server; `RICO_URL=https://stage.ricorico.dev`
  tests a deployment with a saved sign-in (`npm run e2e:live -- --login` once). `.github/workflows/live-e2e.yml` runs it after each
  stage deploy and nightly (secret `RICO_TEST_TOKEN`).
