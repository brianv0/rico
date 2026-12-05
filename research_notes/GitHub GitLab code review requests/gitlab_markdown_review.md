# GitLab: feature requests about reviewing Markdown, prose and rendered documents in merge requests

Method note (applies to every number below): upvotes, comment counts (`user_notes_count`), labels, milestones and states were read on **2026-12-05** from the public GitLab REST API for `gitlab-org/gitlab` (project 278964), searched by title and sorted by popularity; comments were read through the public GraphQL API. Docs were read from the Markdown source of docs.gitlab.com in `gitlab-org/gitlab/doc` on master (docs.gitlab.com and about.gitlab.com themselves were not reachable from this environment, so docs links point at the source files). "Notes" = user comments. Issue URLs are `https://gitlab.com/gitlab-org/gitlab/-/issues/<n>`.

## 1. Commenting on the rendered view (rendered Markdown diff in merge requests)

### Takeaway
GitLab still has no rendered Markdown diff in merge requests as of December 2026: the core request (#17000, opened January 2017, 42 upvotes) is open with no milestone, and the parent "Prose Review" epic (&1979, opened 2019) that would add discussions on rendered prose is open but labelled `backlog::no-commitment`. No issue asks specifically to "comment on the rendered diff" as a standalone request with any votes; that ask lives only inside epic &1979 and the closed #33242.

### Cited Findings

Ranked list for this theme (by upvotes, then comments):

| # | Request | Up / notes (2026-12-05) | Opened | Status Dec 2026 | Key labels / milestone |
|---|---|---|---|---|---|
| #17000 | Provide option to render markdown changes in merge request diffs: a button in the file header of the Changes tab to preview/render a changed `.md` file | 42 / 19 | 2017-01-23 | **Open**, no milestone, in epic &1979 | `group::code review`, `Customer Interest`, `customer`, `Category:Markdown`, `type::feature` |
| #14603 | Render Markdown file diffs ("keeping up with the Joneses", i.e. GitHub's rich diff) | 6 / 4 | 2016-07-11 | **Open**, milestone Backlog, in epic &1979 | `group::code review`, `diff`, `backlog::no-commitment`, `severity::4` |
| &1979 (epic) | Prose Review: merge request discussions on rendered prose; render HTML with a source map to Markdown, mark comments outdated via the source map, "comment on highlighted range rather than a whole `<p>` element" | 2 upvotes | 2019-10-03 | **Open**; planned dates 2021-02-18 to 2021-04-17 are past due | `group::code review`, `diff`, `backlog::no-commitment`, `feature::enhancement` |
| #31212 | Visualise diffs for prose (handbook changes hard to follow) | 2 / 3 | 2019-08-23 | **Closed 2024-09-11**, folded into epic &1979 | `Technical Writing`, `Dogfooding::Build in GitLab`, `group::code review` |
| #13931 | Markdown preview in merge requests (preview in the diff view instead of "View file" in another window) | 0 / 7 | 2015-09-02 | **Open**, no milestone, labelled `backlog::to-be-closed` | `group::code review`, `Category:Markdown`, `UX` |
| #33242 | Non-line oriented diffs (and comments) | 0 / 9 | 2019-10-02 | **Closed 2025-05-30**, won't prioritize | `group::code review` |

- #17000 details: 42 upvotes, 0 downvotes, 19 comments, last updated 2026-10-30; GitLab staff logged customer interest on 2023-10-11 and 2025-03-05 (an Ultimate self-managed customer: "Makes it easier for developers to review changes to markdown files") — [#17000](https://gitlab.com/gitlab-org/gitlab/-/issues/17000)
- User complaints on #17000, both 2026-07-27: "Now with the times of agentic coding, we find ourselves reading md files with specs, plans, graphs prior coding more often then ever." and "We have to be able to review these in one place rather than hopping back and forth into different applications." — [#17000](https://gitlab.com/gitlab-org/gitlab/-/issues/17000)
- GitLab's own 2017 answer on #17000 was to point at the existing workaround: "when you click `View file @ sha_commit_id` in a merge request diff ... If that file is markdown, it is rendered ... (But not totally, you lose the 'diff' and only see the committed file.)" — [#17000](https://gitlab.com/gitlab-org/gitlab/-/issues/17000)
- Epic &1979 problem statement: "It is hard review changes to markdown or other prose kinds of documents like Jupyter notebooks because the source can be very difficult to read (tables in markdown, JSON source of Jupyter notebooks)"; it also states "There are pretty big questions about how discussions would be positioned iteration to iteration, because line numbers don't work anymore." Issues attached: #31212, #17000, #14603, #33242; child epic &1373 (word-diff) — [Epic &1979](https://gitlab.com/groups/gitlab-org/-/epics/1979)
- #13931 (2015, filed by GitLab staff): "Right now you can use view file, but that opens in another window."; a GitLab reply: "Anything that can be done to make GitLab an easier work environment, especially for non-dev people, will make it a more powerful and widely used tool" — [#13931](https://gitlab.com/gitlab-org/gitlab/-/issues/13931)
- #31212 comment (2020-04-08): "In my company we send asciidoc documents for inspection. Having ability to see document changes in rendered mode will be terrific." — [#31212](https://gitlab.com/gitlab-org/gitlab/-/issues/31212)
- The merge request "Changes" documentation has no section on rendered Markdown diffs; a search of the page source for "rendered" returns no match — [doc/user/project/merge_requests/changes.md](https://gitlab.com/gitlab-org/gitlab/-/blob/master/doc/user/project/merge_requests/changes.md)

### Inferences
- The demand signal for rendered Markdown review is modest in raw votes (42) compared with general code-review requests (150-236), but it is persistent (nine years open), has repeated customer-interest notes, and gained new comments in mid-2026 tied to reviewing AI-generated specs and plans in `.md` files.
- GitLab has never shipped any step of the Prose Review epic; all child issues are open-in-backlog or closed without delivery.

### Gaps
- Title searches for "prose review", "WYSIWYG merge request", "rendered diff comment", "rendered view comment", "comment on rendered markdown" returned **no** issues (only unrelated test-failure issues). Absence is the finding.
- Upvote counts on epics come from the epics API; epic comment counts were not retrieved.

## 2. Commenting on a selection of text (word, sentence, character range; margin comments; suggestion mode)

### Takeaway
There is no open, voted issue asking for sub-line (word or sentence) comments in merge requests. The idea was written down by GitLab staff in #33242 (0 upvotes, closed 2025-05-30 as not a focus) and in epic &1979; the only place GitLab is building Google-Docs-style inline comments is the wiki (epic &16296, open), not merge requests.

### Cited Findings
- #33242 "Non-line oriented diffs (and comments)": opened 2019-10-02, 0 upvotes, 9 comments, closed 2025-05-30. Description: "If someone changes word wrap, it can cascade into a huge-looking diff, that really is just a small change. Likewise, when commenting on some text, it's not always effective to assume the comment applies to the line. When working with Google Docs, users are able to select the specific text they're commenting on". Closing note: "This feature request is being closed as our current focus isn't in this area." — [#33242](https://gitlab.com/gitlab-org/gitlab/-/issues/33242)
- #555932 "Add support for inline comments in wiki" ("as GDocs has"): opened 2025-07-16, 5 upvotes, 4 comments, closed 2025-07-22 as covered by epic &16296; an Ultimate customer was noted as interested — [#555932](https://gitlab.com/gitlab-org/gitlab/-/issues/555932)
- Epic &16296 "Contextual Discussions on Wiki Pages": opened 2024-12-16, open, 1 upvote, labels include `Knowledge::P1`, `FY26::Q2` and `Interlock status::Canceled`; proposes "inline, contextual commenting" on wiki pages — [Epic &16296](https://gitlab.com/groups/gitlab-org/-/epics/16296)
- Line-range comments (the nearest shipped feature): #14128 "Multi-line merge request comments", opened 2015-12-17, 179 upvotes, 86 comments, closed 2020-07-20 in milestone 13.2 (a GitLab engineer said it was enabled by default in 13.3) — [#14128](https://gitlab.com/gitlab-org/gitlab/-/issues/14128)
- Adjacent high-vote "comment anywhere" requests (not prose-specific): #15470 comments in file (blob) view, 236 upvotes / 47 comments, opened 2016-07-19, closed 2025-08-27 without delivery; #24328 comment on unchanged lines in an unchanged file, 188 / 42, opened 2018-09-24, closed 2025-08-27; #19691 comment on the commit message, 150 / 115, opened 2017-09-29, still open in Backlog — [#15470](https://gitlab.com/gitlab-org/gitlab/-/issues/15470), [#24328](https://gitlab.com/gitlab-org/gitlab/-/issues/24328), [#19691](https://gitlab.com/gitlab-org/gitlab/-/issues/19691)
- Suggestions today are line-based: multi-line suggestions are limited "to 100 lines above and 100" below, and the rich text editor has controls to adjust the range of a multi-line suggestion — [doc/.../reviews/suggestions.md](https://gitlab.com/gitlab-org/gitlab/-/blob/master/doc/user/project/merge_requests/reviews/suggestions.md)

### Inferences
- A tracked-changes or "suggesting" mode for prose has no dedicated issue in `gitlab-org/gitlab` that these searches could find; line-based suggestions are the only equivalent.

### Gaps
- Title searches for "comment on word", "highlight text comment", "comment on text selection", "track changes" (in the prose sense), "suggest mode" found no relevant issue. Description searches for "google docs", "margin comments", "sidebar comments", "character range" returned only unrelated issues.

## 3. Diff quality for prose (word diff, wrapping, moved text, rendered-diff improvements)

### Takeaway
Word-level diff for prose is the best-documented prose request: #16950 (34 upvotes, 65 comments) was closed in 13.10 after backend work, but the user-facing toggles (#326385, #325856, #324806) are still open in Backlog five years later. Line-wrap control (#20159, 58 upvotes) was closed as won't-do in 2023.

### Cited Findings

| # | Request | Up / notes (2026-12-05) | Opened | Status Dec 2026 | Labels / milestone |
|---|---|---|---|---|---|
| #20159 | Allow disabling of line wrapping in diff (diffs always soft-wrap; users want a toggle) | 58 / 84 | 2017-11-15 | **Closed 2023-03-03 as `won't do`** (milestone 15.10); two later duplicates (#436933, #455262) | `group::code review`, `diff`, `customer`, `won't do` |
| #16950 | Use word-diff view for markdown/prose | 34 / 65 | 2017-01-18 | **Closed 2021-03-15**, milestone 13.10, epic &1373 | `group::source code`, `diff`, `Deliverable` |
| #393875 | Add support for semantic diffs | 10 / 6 | 2023-03-03 | **Closed 2025-06-18**, not a focus | `group::code review` |
| #326385 | Add word-diff option to merge requests | 8 / 9 | 2021-03-30 | **Open**, Backlog | `group::code review`, `backlog::no-commitment` |
| #517156 | Diff: display moved lines (like `git diff --color-moved`) | 7 / 5 | 2025-02-04 | **Open**, no milestone, `backlog::to-be-closed` | `group::code review` |
| #325856 | Add word-diff option to commits view | 6 / 61 | 2021-03-24 | **Open**, Backlog (missed 14.1-14.3) | `Technical Writing`, `group::code review`, `direction` |
| #324806 | Implement a word-diff mode for merge requests (backend) | 5 / 9 | 2021-03-16 | **Open**, Backlog | `workflow::ready for development` |
| &1373 (epic) | Improved support for word-diff highlighting | 5 upvotes | 2019-05-28 | **Open** | `GitLab Premium`, `customer`, `direction` |
| #438836 | Render whitespace characters in MR diffs | 4 / 19 | 2024-01-19 | **Open**, `backlog::to-be-closed` | `group::code review` |
| #510212 | Image diffs (onion skin) in Markdown | 4 / 3 | 2024-12-18 | **Open**, Backlog | `Category:Markdown`, `group::planner intelligence` |
| #16713 | Word-diff highlighting for long lines of prose shown at wrong offset (bug) | 1 / 23 | 2016-12-14 | Closed 2022-05-02 (auto closed) | `type::bug` |

- #16950 user complaint (2020-11-17): "Currently you end up every paragraph of text fully repeated in light red and light green ... it is still pretty much unusable. I always have to `git fetch` and do a local `git diff --word-diff`." And (2021-01-28): "You don't want to have the paragraph twice with 3-4 words highlighted because you end up reading both places in parallel." — [#16950](https://gitlab.com/gitlab-org/gitlab/-/issues/16950)
- #326385 states the dependency chain: "With the logic changes introduced in #16950 and after Gitaly merges support for word-diff, we should add a user control to enable word-diff mode in merge requests"; a GitLab PM asked in 2021 whether the MR architecture ("we only return a single diff and then make the other views via CSS") could support it; a user asked for a status update in 2023 after 365 days of silence — [#326385](https://gitlab.com/gitlab-org/gitlab/-/issues/326385)
- #324806: the backend engineer wrote in June 2021 that the Gitaly blocker was resolved "But now it depends on the frontend issue ... but it is in backlog now" — [#324806](https://gitlab.com/gitlab-org/gitlab/-/issues/324806)
- #325856 raises the open design question for prose commenting: "With the 'word-diff' mode, how would we comment on the changes? Would it be a new commenting model that is not attached to lines?" and an engineer noted word-diff line order "can be different from the regular `git diff` mode" — [#325856](https://gitlab.com/gitlab-org/gitlab/-/issues/325856)
- #20159 closing note (2023-03-03): "fundamentally the current way we've architect-ed and render diffs inside of the merge requests makes approaches to disabling the soft-wrap" infeasible. User reaction (2024-02-08): "This is a basic usability feature that you've decided to just 'not do' because it's 'too hard.'" — [#20159](https://gitlab.com/gitlab-org/gitlab/-/issues/20159)
- #393875 user reaction to closure (2026-03-10): "its very disappointing to see feature requests closed just because they're deprioritized." — [#393875](https://gitlab.com/gitlab-org/gitlab/-/issues/393875)
- Small rendered-content fixes that did ship in the comment/diff surface: #386219 Mermaid not rendered when adding a comment on the diffs page (closed 2026-03-31, milestone 18.11); #328102 suggested changes not rendered as full markup diffs before submission (closed 2026-02-10, milestone 18.9); #29700 syntax highlighting of suggested changes (38 upvotes, closed 2026-06-04, milestone 19.1); #630464 Markdown sortable table columns not rendered in Rapid Diffs beta (closed, milestone 19.6) — [#386219](https://gitlab.com/gitlab-org/gitlab/-/issues/386219), [#328102](https://gitlab.com/gitlab-org/gitlab/-/issues/328102), [#29700](https://gitlab.com/gitlab-org/gitlab/-/issues/29700), [#630464](https://gitlab.com/gitlab-org/gitlab/-/issues/630464)

### Inferences
- #16950 was closed with a release milestone, but because its follow-up UI issues are open in Backlog, the word-diff toggle users asked for has not reached merge requests; "shipped in 13.10" would overstate it. (Based on the issue chain above; the docs page for MR changes lists only inline and side-by-side modes.)
- GitLab's soft-wrap in diffs helps prose by default; the popular complaint is the opposite one (no way to turn wrapping off), so "soft-wrap long lines" is not an unmet prose need on GitLab.

### Gaps
- No issues found by title for "sentence diff", "paragraph diff", "reflow", "rewrap", "semantic line breaks", "one sentence per line", "front matter diff", "math diff" or "latex diff". Diffs that survive re-wrapped paragraphs are discussed only in the closed #33242.
- Whether Rapid Diffs (GA in 19.6) changes the feasibility of word-diff or no-wrap was not stated in any source read.

## 4. Rendered preview of a merge request's docs ("View file" friction, review apps, links and images)

### Takeaway
The only built-in way to see changed Markdown rendered at the MR head is to leave the diff and open the file ("View file @ sha"), which loses the diff and the review comments; requests to close that gap are the same low-vote, long-open issues as in section 1. Higher-vote neighbours are about rendering other outputs (HTML, artifacts) and were closed or left in Backlog.

### Cited Findings
- "View file" workaround and its limitation are stated by GitLab staff in #17000 (2017) and the friction by #13931 (2015: "that opens in another window") — [#17000](https://gitlab.com/gitlab-org/gitlab/-/issues/17000), [#13931](https://gitlab.com/gitlab-org/gitlab/-/issues/13931)
- A 2019 comment on #17000 describes the Web IDE route: "The path from the MR to the Markdown Preview in WebIDE requires multiple steps. Open in WebIDE, change to Edit Mode, select file, click Preview." — [#17000](https://gitlab.com/gitlab-org/gitlab/-/issues/17000)
- #18248 "Make it possible to view rendered html": 126 upvotes, 59 comments, opened 2017-05-23, **closed 2024-10-16 as `won't do`** (security and technical reasons; GitLab Pages and review apps suggested instead) — [#18248](https://gitlab.com/gitlab-org/gitlab/-/issues/18248)
- #21647 "Enable markdown rendering for .md in artifacts": 68 upvotes, 18 comments, opened 2018-03-26, **open**, Backlog, `Customer Interest`; a community contributor was assigned on 2026-11-22 — [#21647](https://gitlab.com/gitlab-org/gitlab/-/issues/21647)
- #35101 "Add a diff view of CI artifacts": 28 upvotes, 5 comments, opened 2019-10-28, open, Backlog — [#35101](https://gitlab.com/gitlab-org/gitlab/-/issues/35101)
- #22006 "Markdown preview side-by-side in the Web IDE": 32 upvotes, 41 comments, opened 2018-04-24, closed 2023-04-07 (Backlog) — [#22006](https://gitlab.com/gitlab-org/gitlab/-/issues/22006)
- A GitLab PM's position in the Jupyter discussion (quoted in #346764): "the MR should be focused on the underlying source code ... To me, that's exactly what review apps are for - reviewing the processed output." The engineer's reply: "review apps require set up" — [#346764](https://gitlab.com/gitlab-org/gitlab/-/issues/346764)
- Shipped in 19.4 (community contribution): the new-file page gained Write and Preview tabs "so you can see how a Markdown or AsciiDoc file renders before its first commit exists" — [19.4 release item](https://gitlab.com/gitlab-org/gitlab/-/blob/master/doc/releases/19/gitlab-19-4-released/preview-new-file-before-commit.md)
- Shipped in 19.1 behind a flag: print a rendered Markdown file as PDF from the file view (#414692, 38 upvotes, 41 comments, closed 2026-06-08) — [doc/.../files/_index.md](https://gitlab.com/gitlab-org/gitlab/-/blob/master/doc/user/project/repository/files/_index.md), [#414692](https://gitlab.com/gitlab-org/gitlab/-/issues/414692)

### Inferences
- GitLab's stated product stance is that rendered output belongs in review apps or Pages, not in the MR diff; that stance explains why #17000 has stayed unscheduled.

### Gaps
- No issue was found by title about relative links or relative images breaking when previewing docs in a merge request, nor about docs-specific review apps as a product feature ("docs review app", "preview docs", "html preview merge request" returned nothing relevant).
- Visual Review Tool issues exist (e.g. #42750, 8 upvotes, closed 12.10) but its current status was not verified.

## 5. Related rendered formats (Jupyter, images/SVG, PDF, CSV, AsciiDoc, reStructuredText)

### Takeaway
Jupyter is the one rendered-diff format GitLab shipped (cleaner notebook diffs, commentable in MRs); SVG-as-image in MR diffs is the top open rendered-diff request (75 upvotes, open since 2016). PDF, CSV, AsciiDoc and rST rendered diffs are unbuilt and low-vote.

### Cited Findings

| # | Request | Up / notes (2026-12-05) | Opened | Status Dec 2026 |
|---|---|---|---|---|
| #15284 | Render SVG files as images in MR diffs | 75 / 54 | 2016-06-02 | **Open**, Backlog, `Customer Interest`, epic &165 |
| &6589 (epic) | Preview diff for Jupyter notebooks | 72 upvotes | 2021-08-19 | **Closed 2022-12-12** (delivered: cleaner notebook diffs) |
| #22329 | Preview diff for Jupyter notebooks | 63 / 30 | 2018-05-21 | Closed 2021-08-19, superseded by epic &6589 |
| #32811 | Upload PDFs to Design Management | 26 / 55 | 2019-09-26 | **Closed 2025-06-25 as `won't do`** |
| #1768 | Commenting on a changed image in an MR diff and a commit | 14 / 64 | 2015-09-22 | **Closed 2017-08-02, shipped** (release not stated on the issue) |
| #335726 | Render CSV diffs in table view | 6 / 3 | 2021-07-09 | **Open**, `backlog::to-be-closed` |
| #20343 | Visual diffs of other files such as PDF (onion skin/swipe) | 6 / 18 | 2017-12-05 | Closed 2024-11-22 |
| #346764 | Option to toggle between rendered and raw notebook diff | 1 / 32 | 2021-11-30 | Closed 2022-02-22, milestone 14.9 |
| #473736 | Multiple comments on a Jupyter notebook MR diff fail (bug) | 0 / 56 | 2024-07-22 | Closed 2025-03-04, fixed in 17.10 |

- #15284 comments: "We render .jpgs and other images as images in merge request diffs, but we render .svg files as text."; a Premium customer with 8,000 users was logged on 2026-02-11 for "documentation-as-code projects"; a user published a Chrome extension workaround on 2026-08-14 — [#15284](https://gitlab.com/gitlab-org/gitlab/-/issues/15284)
- #346764 complaint about the rendered notebook diff: "a source code review system that doesn't have the ability to show the actual exact source code changes is a fundamental loss for that system." — [#346764](https://gitlab.com/gitlab-org/gitlab/-/issues/346764)
- #20343 comment (2019-06-06): "Would like PDF diff of documents rendered from version-controlled markdown... without version controlling the PDFs themselves." — [#20343](https://gitlab.com/gitlab-org/gitlab/-/issues/20343)
- AsciiDoc: #14892 AsciiDoc in descriptions and comments, 108 upvotes / 44 comments, opened 2016-01-18, closed 2025-06-05 without delivery; #16321 first-class AsciiDoc wiki, 45 / 28, open, Backlog — [#14892](https://gitlab.com/gitlab-org/gitlab/-/issues/14892), [#16321](https://gitlab.com/gitlab-org/gitlab/-/issues/16321)
- Epic &165 "File previews and visual diffs" (opened 2018-04-12, open, 5 upvotes) is the parent for the SVG, CSV and notebook diff issues — [Epic &165](https://gitlab.com/groups/gitlab-org/-/epics/165)

### Inferences
- The Jupyter work shows GitLab's chosen technique for rendered review: convert the file to line-oriented Markdown text so existing line comments keep working, instead of commenting on true rendered output.

### Gaps
- No issues found by title for "asciidoc diff", "rst diff", "comment PDF", "docx", "ipynb diff" or "jupyter comment" beyond those listed. No rendered-diff request for reStructuredText was found.

## 6. Non-developer reviewers, rich text / content editor, Technical Writing team requests

### Takeaway
GitLab's investment for non-engineers went into the rich text editor and the wiki, not into merge request review of docs. The requests that would let writers review prose in MRs (word-diff in commits view, prose diffs for the handbook) carry the `Technical Writing` label and remain open in Backlog or closed without delivery.

### Cited Findings
- #19591 "Comments on Wiki Pages": 189 upvotes, 60 comments, opened 2017-09-22, closed 2024-06-03 (milestone 17.1). Docs say wiki comments were introduced in 17.7 behind the `wiki_comments` flag and became generally available in 17.9 — [#19591](https://gitlab.com/gitlab-org/gitlab/-/issues/19591), [doc/user/discussions/_index.md](https://gitlab.com/gitlab-org/gitlab/-/blob/master/doc/user/discussions/_index.md); epic &16296 instead says basic commenting arrived "in GitLab 17.8" — [Epic &16296](https://gitlab.com/groups/gitlab-org/-/epics/16296)
- #15504 "Wiki : Merge Request" (review wiki changes before they land): 65 upvotes, 17 comments, opened 2016-07-27, closed 2021-11-08 without delivery. User: "Documentation is as important as the code itself." — [#15504](https://gitlab.com/gitlab-org/gitlab/-/issues/15504)
- #15242 "Add ability to diff changes for wiki pages": 152 upvotes, 27 comments, opened 2016-05-26, closed 2020-07-10, shipped in 13.2 — [#15242](https://gitlab.com/gitlab-org/gitlab/-/issues/15242)
- #508810 resolving comment threads on wiki pages: closed 2025-10-01, milestone 18.5 — [#508810](https://gitlab.com/gitlab-org/gitlab/-/issues/508810)
- #14368 "WYSIWYG editor for wikis": 28 upvotes, 46 comments, opened 2016-04-07, closed 2021-07-08, milestone 14.0; #332629 feedback on the wiki Content Editor MVC drew 302 comments (22 upvotes) — [#14368](https://gitlab.com/gitlab-org/gitlab/-/issues/14368), [#332629](https://gitlab.com/gitlab-org/gitlab/-/issues/332629)
- #379045 "Feedback: Rich text editor in Issues, Epics and Merge Requests": 282 comments, 7 upvotes, opened 2022-10-26, closed 2024-01-30 — [#379045](https://gitlab.com/gitlab-org/gitlab/-/issues/379045)
- #231295 "Enter the static site editor from the merge request page": 1 upvote, 26 comments, opened 2020-07-23, closed 2022-07-18. Pain point quoted: "I made the change, thought I was done, and then in the MR picked up an issue. So I had to edit the file with" another tool — [#231295](https://gitlab.com/gitlab-org/gitlab/-/issues/231295)
- Technical Writing-labelled prose-review requests: #31212 (handbook prose diffs, closed into &1979) and #325856 (word-diff in commits view, open, missed 14.1-14.3) — [#31212](https://gitlab.com/gitlab-org/gitlab/-/issues/31212), [#325856](https://gitlab.com/gitlab-org/gitlab/-/issues/325856)

### Inferences
- For non-developers, GitLab's answer in 2024-2026 has been "discuss docs in the wiki" (comments, threads, resolve, planned inline comments), which does not cover docs-as-code in repositories reviewed through merge requests.

### Gaps
- No issue was found by title for "technical writer", "review non-developer" or "content editor merge request". A label-wide scan of `Technical Writing` / `docs-like-code` was not done, because `Technical Writing` is applied to any issue needing a docs change and is not a demand signal; `docs-like-code` returned nothing in search.
- GitLab's Technical Writing team's internal wishes (handbook, Slack) are not public and were not found.

## 7. Markdown in the review comments themselves (kept short)

### Takeaway
The comment editor is where GitLab delivered most: saved replies/comment templates (16.0), the rich text editor in MR comments, and suggestion rendering fixes through 19.1.

### Cited Findings
- #14328 "Saved Replies / comment templates": 38 upvotes, 38 comments, opened 2016-03-31, closed 2023-10-12, milestone 16.0 (shipped) — [#14328](https://gitlab.com/gitlab-org/gitlab/-/issues/14328)
- #330098 "Comment Templates for groups and projects": 14 upvotes, 52 comments, opened 2021-05-06, closed 2024-02-07; #198701 "Add ability to create comment templates": 26 / 17, closed 2023-03-16 — [#330098](https://gitlab.com/gitlab-org/gitlab/-/issues/330098), [#198701](https://gitlab.com/gitlab-org/gitlab/-/issues/198701)
- #25381 custom commit message when applying a suggestion: 76 upvotes, 51 comments, shipped 13.9; #25486 accept multiple suggestions at once: 33 / 10, closed 2020-06-08; #29700 syntax highlighting in suggestions: 38 / 15, shipped 19.1 — [#25381](https://gitlab.com/gitlab-org/gitlab/-/issues/25381), [#25486](https://gitlab.com/gitlab-org/gitlab/-/issues/25486), [#29700](https://gitlab.com/gitlab-org/gitlab/-/issues/29700)
- #16685 "Live markdown preview for comments": 12 upvotes, 10 comments, opened 2016-12-09, closed 2024-07-15 (Backlog) — [#16685](https://gitlab.com/gitlab-org/gitlab/-/issues/16685)
- #343605 Rich text editor full-screen editing mode: 10 upvotes, 35 comments, open, Backlog — [#343605](https://gitlab.com/gitlab-org/gitlab/-/issues/343605)

### Inferences
- None beyond the takeaway.

### Gaps
- No single high-vote issue asks for "rich text editor in MR diff comments"; it arrived as part of the general editor rollout (epic &7098, open).

## 8. What GitLab can do today for rendered diffs (docs, December 2026)

### Takeaway
In a merge request GitLab renders images (with point comments) and transforms Jupyter notebooks into a cleaner Markdown-style diff; it does not render Markdown, AsciiDoc, SVG, CSV or PDF diffs, and has no "rich text"/rendered toggle for Markdown files in the Changes tab.

### Cited Findings
- Markdown: the MR Changes page documents inline and side-by-side comparison, Rapid Diffs, whitespace toggle, viewed files, file comments and image comments; it has no rendered Markdown diff or rich diff toggle — [doc/user/project/merge_requests/changes.md](https://gitlab.com/gitlab-org/gitlab/-/blob/master/doc/user/project/merge_requests/changes.md)
- Rendered files outside diffs: Markdown (`mdown`, `mkd`, `mkdn`, `md`, `markdown`, `rmd`) and other markup files render in the repository file view, with a "Display rendered file" control; Jupyter notebooks "display as rendered HTML" — [doc/user/project/repository/files/_index.md](https://gitlab.com/gitlab-org/gitlab/-/blob/master/doc/user/project/repository/files/_index.md)
- Jupyter diffs: GitLab "Transforms the machine-readable `.ipynb` file into a human-readable Markdown file", "Displays a cleaner version of the diff that includes syntax highlighting", "Renders images on the diffs", and "Enables switching between raw and rendered diffs on the Commit and Compare pages. (Not available on merge request pages.)" Limits: "Code Suggestions is not available on diffs and merge requests for `.ipynb` files"; if either version exceeds 100,000 lines GitLab shows the raw diff — [doc/.../jupyter_notebooks/_index.md](https://gitlab.com/gitlab-org/gitlab/-/blob/master/doc/user/project/repository/files/jupyter_notebooks/_index.md)
- Image diff comments: "In merge requests and commit detail views, you can add a comment to an image. This comment can also be a thread." You hover and select a location on the image — [doc/user/project/merge_requests/changes.md](https://gitlab.com/gitlab-org/gitlab/-/blob/master/doc/user/project/merge_requests/changes.md)
- File-level comments: a "Comment on this file" button in the file header adds comments that "persist across rebases and file changes" — [doc/user/project/merge_requests/changes.md](https://gitlab.com/gitlab-org/gitlab/-/blob/master/doc/user/project/merge_requests/changes.md)
- Design Management (on issues, not merge requests): supported uploads are AVIF, BMP, GIF, ICO, JPEG, JPG, PNG, TIFF, WEBP; comments are pinned points on the image, each new thread gets a pin number, threads can be resolved and resolved pins disappear; PDF is not supported (tracking issue #32811, closed won't-do) — [doc/user/project/issues/design_management.md](https://gitlab.com/gitlab-org/gitlab/-/blob/master/doc/user/project/issues/design_management.md), [#32811](https://gitlab.com/gitlab-org/gitlab/-/issues/32811)
- Rich text editor: available in wikis, issues, epics, merge requests and designs for descriptions and comments; "fully compatible with GitLab Flavored Markdown"; previews Mermaid, PlantUML and Kroki diagrams live; default editor for new users since 18.2 per docs (the rollout issue #536611 carries milestone 18.3) — [doc/user/rich_text_editor.md](https://gitlab.com/gitlab-org/gitlab/-/blob/master/doc/user/rich_text_editor.md), [#536611](https://gitlab.com/gitlab-org/gitlab/-/issues/536611)

### Inferences
- The assignment's phrase "rendered markdown diff / rich text diff toggle in merge requests" describes a feature GitLab does not have; "rich text" in GitLab refers only to the comment/description editor.

### Gaps
- The image diff view modes (2-up, swipe, onion skin) were not found in the doc pages read, so they are not cited here.
- docs.gitlab.com rendered pages could not be fetched; the source files on master were read instead and may be slightly ahead of the published site.

## 9. What GitLab shipped or said in 2024-2026 that bears on these

### Takeaway
2024-2026 work went to diff performance (Rapid Diffs, GA in 19.6 on 2026-11-19), AI review (Duo Code Review GA in 18.1), the rich text editor, and wiki comments; nothing shipped for rendered Markdown review in merge requests, and GitLab closed several related requests in 2025 as "not a focus".

### Cited Findings
- Rapid Diffs: beta for merge request reviews in 19.0; default on the Changes tab in 19.4; generally available in 19.6, replacing the classic diff view with no option to switch back. The GA note lists file-by-file mode, mark as viewed, full file view, commit-by-commit navigation, keyboard shortcuts and image comments; "The first file appears in about 1.5 seconds, down from about 4.5 seconds." It does not mention Markdown rendering or word diff — [19.6 release item](https://gitlab.com/gitlab-org/gitlab/-/blob/master/doc/releases/19/gitlab-19-6-released/rapid-diffs-generally-available.md), [19.0 release item](https://gitlab.com/gitlab-org/gitlab/-/blob/master/doc/releases/19/gitlab-19-0-released/rapid-diffs-for-merge-request-reviews-beta.md), [changes.md history](https://gitlab.com/gitlab-org/gitlab/-/blob/master/doc/user/project/merge_requests/changes.md)
- GitLab 19.6 was released on 2026-11-19; 19.7 is listed as upcoming — [19.6 index](https://gitlab.com/gitlab-org/gitlab/-/blob/master/doc/releases/19/gitlab-19-6-released/index.md)
- Rapid Diffs feedback issue #596236: 8 upvotes, 215 user comments, opened 2026-04-09, closed 2026-11-23; a keyword scan of its 293 notes for markdown/rendered/prose/word-diff/wrap found no request for rendered Markdown or word diff — [#596236](https://gitlab.com/gitlab-org/gitlab/-/issues/596236)
- Wiki page comments were a headline item of 17.9 (2025-02); 18.3 added subscribing to wiki pages, viewing comments while editing and sorting comments; thread resolution landed in 18.5; emoji reactions on wiki pages in 19.1 — [17.9 release notes](https://gitlab.com/gitlab-org/gitlab/-/blob/master/doc/releases/17/gitlab-17-9-released.md), [doc/user/project/wiki/_index.md](https://gitlab.com/gitlab-org/gitlab/-/blob/master/doc/user/project/wiki/_index.md), [#508810](https://gitlab.com/gitlab-org/gitlab/-/issues/508810)
- Release-note headings for 18.0-18.11 relevant to review are about Duo Code Review (automatic reviews 18.0, GA 18.1, custom instructions 18.3), a review panel (18.1), text editor toolbar parity (18.4), Markdown table formatting in the plain text editor (18.5) and Rapid Diffs for commits (18.9); 19.5 added sortable Markdown tables and sticky table headers — [doc/releases/18](https://gitlab.com/gitlab-org/gitlab/-/tree/master/doc/releases/18), [doc/releases/19](https://gitlab.com/gitlab-org/gitlab/-/tree/master/doc/releases/19)
- 2025 closures with the standard note "our current focus isn't in this area": #33242 (2025-05-30), #393875 (2025-06-18); the PM explained: "We're making shifts around keeping issues open that we don't plan to prioritize." #15470 and #24328 were closed the same way on 2025-08-27 — [#393875](https://gitlab.com/gitlab-org/gitlab/-/issues/393875), [#33242](https://gitlab.com/gitlab-org/gitlab/-/issues/33242), [#15470](https://gitlab.com/gitlab-org/gitlab/-/issues/15470)
- The code review group's issues now carry `devops::ai coding` and `section::ai` labels (seen on #17000, #14603, #326385, epic &1979) — [#17000](https://gitlab.com/gitlab-org/gitlab/-/issues/17000)

### Inferences
- With the classic diff view removed in 19.6, any rendered Markdown or word-diff mode would now have to be built on Rapid Diffs' server-rendered architecture; no public issue found plans that.
- The mid-2026 comments on #17000 suggest demand is shifting from "docs teams" to "everyone reviewing AI-written Markdown specs", which GitLab's AI-focused code review group has not yet answered publicly.

### Gaps
- The Code Review Workflow direction page (about.gitlab.com/direction/create/code_review_workflow/) could not be fetched (host not reachable from this environment), so GitLab's stated roadmap position on prose review is unverified. about.gitlab.com and docs.gitlab.com would need to be allowed in the session's network settings to confirm.
- No Duo feature specific to reviewing Markdown or prose was found in release notes 18.0-19.7.
- Supporting evidence from forum.gitlab.com, Hacker News and Reddit: one forum search returned no thread about rendered Markdown diffs (only a Jupyter "diff too large" thread); Reddit was not searchable. Community demand outside the issue tracker is therefore unquantified.
