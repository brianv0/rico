# GitHub general code review: most popular feature requests made to GitHub

Method notes that apply to every number below:
- All counts were read on 2026-12-05 from the public pages, through a fetch tool that summarises each page. The GitHub API was refused by the network proxy (HTTP 403), and `github.blog` could not be fetched at all (host not allowed), so changelog entries are confirmed only by their URL, title and search snippet, not by reading the full post.
- "Upvotes" means the discussion vote count shown in the community list. A discussion page also shows a separate thumbs-up reaction count on the first post; where the two differ, both are given.
- "Comments" in list view is comments plus replies.
- Quotes were extracted by the fetch tool's summariser. They are short and attributed, but were not checked against the raw HTML; spot-check any that will be published.
- The community list's "Unanswered" marker only means no reply was marked as the answer. It does not mean staff never replied.

## 1. What are the top-voted discussions in GitHub's community forum about pull requests and code review?

### Takeaway
The single most-upvoted discussion in the whole community forum is a code review request: commenting on unchanged lines (2352 upvotes, opened July 2021, shipped September 2025). Of the review-specific requests still open, the largest are commenting on unchanged files (1334), threaded top-level PR comments (681 and 357), and the confusing "Pending" review-draft state (481).

### Cited Findings

Ranked list, Pull Requests category sorted by top, review-related items only (merge-method, notification and template requests are listed separately below because they are PR requests but not review requests).

| Rank | Request | Upvotes | Comments | Opened | Status on 2026-12-05 |
|---|---|---|---|---|---|
| 1 | Comment on and suggest changes to unedited lines ([#4452](https://github.com/orgs/community/discussions/4452)) | 2352 (828 thumbs-up on post) | 160 | 2021-07-01 | Shipped in preview 2025-09-25; closed and answered by staff 2025-10-16 |
| 2 | Comment on *unchanged files* ([#9099](https://github.com/orgs/community/discussions/9099)) | 1334 (357 thumbs-up) | 177 | 2021-12-19 | Open. Staff: "still exploring" |
| 3 | Top-level PR comment thread, i.e. reply threads on conversation-tab comments ([#8469](https://github.com/orgs/community/discussions/8469)) | 681 (252 thumbs-up) | 56 | 2021-12-06 | Open. Roadmap item closed "not planned" 2024-11-20 |
| 4 | Make it clear that "PENDING" comments have to be submitted ([#10369](https://github.com/orgs/community/discussions/10369)) | 481 (425 thumbs-up) | 301 | 2022-01-20 | Open, no staff reply found. Partly addressed by the new Files changed page (pending comments shown in the submit panel) |
| 5 | Feedback thread on the new "Files changed" experience ([#163932](https://github.com/orgs/community/discussions/163932)) | 454 in list (618 thumbs-up on post) | "4k" in list; 3,379 comments on page | 2025-06-24 | Announcement thread; new page is default since 2026-01-22/23, still described as public preview |
| 6 | Code ownership without notifying whole teams ([#35673](https://github.com/orgs/community/discussions/35673)) | 406 | 84 | 2022-10-10 | Open |
| 7 | Threaded conversations on PRs and issues ([#5633](https://github.com/orgs/community/discussions/5633)) | 357 | 43 | 2021-09-14 | Open; same roadmap item as rank 3 |
| 8 | Allow apps to be CODEOWNERS ([#108490](https://github.com/orgs/community/discussions/108490)) | 333 | 0 | 2024-02-16 | Open |
| 9 | Bad performance in PR file tree ([#39341](https://github.com/orgs/community/discussions/39341)) | 220 (187 thumbs-up) | 108 | 2022-11-17 | Open; last comment 2026-11-17 |
| 10 | Child PRs dependent on parent PRs, i.e. stacked PRs ([#4477](https://github.com/orgs/community/discussions/4477)) | 189 (117 thumbs-up) | 37 | 2021-07-02 | Discussion still open and unanswered, but stacked PRs shipped (preview July 2026, GA 2026-10-06) |
| 11 | PR page becomes slow when the PR is big ([#33663](https://github.com/orgs/community/discussions/33663)) | 177 | 96 | 2022-09-21 | Open |
| 12 | Allow code owners to review their own PRs ([#14866](https://github.com/orgs/community/discussions/14866)) | 165 | 35 | 2022-04-13 | Open |
| 13 | Automatic change of base branch dismisses PR reviews ([#57513](https://github.com/orgs/community/discussions/57513)) | 130 | 32 | 2023-06-08 | Open |
| 14 | Jupyter Notebook rich diff feedback ([#37376](https://github.com/orgs/community/discussions/37376)) | 84 | 126 | 2022-10-26 | Feedback thread, open |
| 15 | PR diffs do not update after changes are made ([#16351](https://github.com/orgs/community/discussions/16351)) | 80 | 72 | 2022-05-11 | Open |
| 16 | Commenting on and viewing formatted markdown in a PR ([#186730](https://github.com/orgs/community/discussions/186730)) | 68 | 9 | 2026-02-09 | Open (covered by another researcher) |
| 17 | Make "Add single comment" the default, not "Start a review" ([#61067](https://github.com/orgs/community/discussions/61067)) | 64 | 25 | 2023-07-17 | Open |
| 18 | "Where did the 'Add suggestion' button go?" ([#178866](https://github.com/orgs/community/discussions/178866)) | 59 | 13 | 2025-11-05 | Open (regression report against the new page) |
| 19 | Review comments unresolvable by the owner of the review ([#8327](https://github.com/orgs/community/discussions/8327)) | 45 | 4 | 2021-12-02 | Open |
| 20 | Exclude generated files from the "Files changed" list ([#186824](https://github.com/orgs/community/discussions/186824)) | 43 | 5 | 2026-02-10 | Open |
| 21 | Allow GitHub Apps to be assigned as PR reviewers ([#193037](https://github.com/orgs/community/discussions/193037)) | 43 | 10 | 2026-04-18 | Open |
| 22 | PR comment threading + reviews ([#144938](https://github.com/orgs/community/discussions/144938)) | 42 | 11 | 2024-11-18 | Open |
| 23 | Block merge while a review is in progress ([#34607](https://github.com/orgs/community/discussions/34607)) | 39 | 8 | 2022-09-29 | Open |
| 24 | Option-click show/hide all resolved conversations no longer works ([#194407](https://github.com/orgs/community/discussions/194407)) | 38 | 4 | 2026-04-30 | Open bug |
| 25 | "Viewed" checkbox for commit-by-commit review ([#5303](https://github.com/orgs/community/discussions/5303)) | 36 | 7 | 2021-08-26 | Open, labelled Duplicate |
| 26 | Unable to resolve outdated conversations and merge ([#19206](https://github.com/orgs/community/discussions/19206)) | 35 | 27 | 2022-06-22 | Open, no staff reply |
| 27 | "Changes since last review" should work with rebased branches ([#141845](https://github.com/orgs/community/discussions/141845)) | 34 | 3 | 2024-10-17 | Open, only a bot reply |
| 28 | Auto-expand large file diffs if they have comments ([#65214](https://github.com/orgs/community/discussions/65214)) | 33 | 2 | 2023-08-28 | Open |
| 29 | See review comments together with the resulting code changes ([#152465](https://github.com/orgs/community/discussions/152465)) | 32 | 4 | 2025-02-26 | Open |
| 30 | Handling PRs with thousands of changed files ([#138160](https://github.com/orgs/community/discussions/138160)) | 31 | 8 | 2024-09-09 | Open; new page has an experimental mode up to 3,000 files |

Sources for the table: Pull Requests category sorted by top, [page 1](https://github.com/orgs/community/discussions/categories/pull-requests?discussions_q=is%3Aopen+category%3A%22Pull+Requests%22+sort%3Atop), [page 2](https://github.com/orgs/community/discussions/categories/pull-requests?discussions_q=category%3A%22Pull+Requests%22+sort%3Atop&page=2), [page 3](https://github.com/orgs/community/discussions/categories/pull-requests?discussions_q=category%3A%22Pull+Requests%22+sort%3Atop&page=3), [page 4](https://github.com/orgs/community/discussions/categories/pull-requests?discussions_q=category%3A%22Pull+Requests%22+sort%3Atop&page=4); and the [org-wide list sorted by top](https://github.com/orgs/community/discussions?discussions_q=review+sort%3Atop).

Other findings:
- #4452 is the top result of the whole community forum sorted by top, ahead of "Organization gists" (2114) and an Actions request (1875). — [org-wide top list](https://github.com/orgs/community/discussions?discussions_q=review+sort%3Atop)
- High-vote PR requests that are about merging rather than reviewing, for context: disable "Squash and merge" on specific branches (#10809, 1548 upvotes, 542 comments, closed and answered); only allow fast-forward merges (#4618, 1132, 268); "Update branch" with rebase setting (#12032, 614, 87); draft PRs by default (#6943, 477, 156); web rebases are not signed (#11639, 419, 97); disable notifications for draft PRs (#10409, 348, 36); PR template improvements (#42499, 311, 46); autosquash fixup commits (#40804, 308, 23); merge methods per branch (#8196, 261, 30). — [page 1](https://github.com/orgs/community/discussions/categories/pull-requests?discussions_q=is%3Aopen+category%3A%22Pull+Requests%22+sort%3Atop)
- Lower-vote review requests on pages 3 and 4: hide annotations (#41673, 23); single-file mode regardless of size (#191130, 21, opened 2026-03-30); pinned PR comments (#211864, 17, opened 2026-11-02); replying to a thread while a review is pending is confusing (#16396, 15); mark sections of a file as viewed (#6089, 13; #127064, 12; #33842, 10); tabs versus spaces in diffs (#30752, 12); prefer rich diff by default (#203750, 11, opened 2026-08-02); show that a user is currently reviewing (#61758, 5); keyboard shortcut for "Viewed" (#191101, 5, opened 2026-03-30); external reviewers resolve their own comments (#212045, 5, opened 2026-11-04); jump to top and pending comments (#154498, 4). — [page 3](https://github.com/orgs/community/discussions/categories/pull-requests?discussions_q=category%3A%22Pull+Requests%22+sort%3Atop&page=3), [page 4](https://github.com/orgs/community/discussions/categories/pull-requests?discussions_q=category%3A%22Pull+Requests%22+sort%3Atop&page=4)
- Representative complaints on #4452: "GitHub PRs are by far the worst code review tool I've ever used." (ChJones-IDM, 2021-09-08); "I'm regularly frustrated every time I need to do a review in GitHub." (BumbleBeeElegy, 2025-08-11). — [#4452](https://github.com/orgs/community/discussions/4452)
- Representative complaints on #9099: "How are we still waiting for this 5 years later?" (mekkim, 2026-06-19); "Please implement this, it would be very useful." (shankerkeshavdas, 2026-10-08, most recent comment). — [#9099](https://github.com/orgs/community/discussions/9099)
- Representative complaints on #10369: "Seriously. 'Pending' is a poor choice of words." (mjang, 2022-08-25); "Just change the string from 'PENDING' to 'UNSUBMITTED', please." (ketura, 2026-04-05). — [#10369](https://github.com/orgs/community/discussions/10369)
- Representative complaints on #8469: "right now this requires you to go find a file to leave that comment on" (chadxz, 2025-09-14); "This is one of the top 10 most requested pull request features" (andrewhill-socotra, 2026-04-02). — [#8469](https://github.com/orgs/community/discussions/8469)

### Inferences
- Vote counts skew toward discussions opened in 2021-2022, when the forum was new and voting was promoted. A request opened in 2024-2026 with 30 to 70 votes may reflect similar demand to an older one with several hundred.
- Since #4452 shipped, the biggest unmet review requests by votes are, in order: comments on unchanged files, threaded top-level comments, the pending-draft confusion, and large-PR performance.

### Gaps
- The Pull Requests category has 6 to 7 pages; only pages 1 to 4 were read, so requests with fewer than about 4 votes were not seen.
- Keyword filtering inside the category did not work reliably through the fetch tool, so there may be review requests filed under other categories (for example "Other Feature Feedback") that were missed. One was found by chance: "selecting non consecutive lines" (#5022, 481 upvotes, 103 comments, opened 2021-08-11), whose content was not read.
- The exact comment count for #163932 differs between views ("4k" in the list, 3,379 on the page).

## 2. Which long-standing requests keep recurring, theme by theme?

### Takeaway
Stacked PRs and comments on unchanged lines, the two oldest large requests, both shipped in 2025-2026 after four or more years. Review after force push (interdiff), threaded top-level comments, comments on unchanged files, per-commit viewed state and outdated-thread handling are all still open, and for several themes (partial-line comments, next-unresolved navigation, mobile side-by-side) no sizeable discussion could be found at all.

### Cited Findings

Stacked or dependent PRs
- "Make Child Pull Requests Dependent on Parent Pull Requests": 189 upvotes, 37 comments, opened 2021-07-02, no staff reply on the page, latest comment 2025-11-21. Quotes: "The inability to be able to mark child pull requests ticks me off considerably." (AraHaan, 2022-08-07); "Seriously github?! You guys want to work on AI slop but not actual useful features?" (whoami730, 2025-07-01). — [#4477](https://github.com/orgs/community/discussions/4477)
- Older equivalent: isaacs/github #959 "Mark pull request as depending on another", open, opened 2017-06-14, 63 thumbs-up. — [isaacs/github list](https://github.com/isaacs/github/issues?q=is%3Aissue+pull+request+review+sort%3Areactions-%2B1-desc)
- Status: shipped. Public preview announced in the changelog on 2026-07-30/31; generally available 2026-10-06 on all github.com plans, GHES to follow. — [changelog preview](https://github.blog/changelog/2026-07-31-stacked-pull-requests-are-now-in-public-preview/), [changelog GA](https://github.blog/changelog/2026-10-06-stacked-pull-requests-generally-available)
- The preview announcement thread has 51 upvotes and 772 comments (505 comments plus 267 replies). Follow-on requests are already accumulating: "Merge latest into stack" as an alternative to "Rebase stack" (#203968, 62 upvotes, opened 2026-08-04); an org or repo setting to disable stacked PRs (#204981, 60 upvotes, 19 comments, opened 2026-08-15; and #209281, marked answered); preserve commit hashes when retargeting after a parent merge (#214665, opened 2026-12-03). Quote: "Irritating that merging is all-or-nothing within a stack (for any PR above the bottom one)." (rbell-mfj, 2026-08-05). A commenter reports stacks are limited to branches in the same repository. — [#201439](https://github.com/orgs/community/discussions/201439), [page 2](https://github.com/orgs/community/discussions/categories/pull-requests?discussions_q=category%3A%22Pull+Requests%22+sort%3Atop&page=2)

Changes since last review, interdiff and range-diff after a force push
- "Allow changes since last review to work with rebased branches": 34 upvotes, 3 comments, opened 2024-10-17, only an automated bot reply. Quote: "Sad that this still doesn't work." and that it "makes long-running PRs just crazy tedious to get reviewed properly." (Skyppid, 2026-11-24). A commenter suggests `git range-diff` as the fix. — [#141845](https://github.com/orgs/community/discussions/141845)
- A search for "interdiff OR range-diff" across the whole forum returned only three discussions, the largest dedicated one being #141845. — [search](https://github.com/orgs/community/discussions?discussions_q=interdiff+OR+%22range-diff%22+sort%3Atop)
- Related: "Pull Request Diffs Do Not Update After Changes Are Made" (#16351, 80 upvotes, 72 comments, 2022-05-11) and "Automatic change of base branch dismisses PR reviews" (#57513, 130 upvotes, 32 comments, 2023-06-08). — [page 2](https://github.com/orgs/community/discussions/categories/pull-requests?discussions_q=category%3A%22Pull+Requests%22+sort%3Atop&page=2)
- Status: open, no staff answer found.

Comments on unchanged lines and outside the diff hunk
- 2352 upvotes, opened 2021-07-01. Staff (willsmythe) said on 2021-10-14 "We understand the need and are investigating the feasibility this quarter", then put it on the roadmap (github/roadmap#347). Marked answered 2025-10-16: "Shipped a few weeks ago!" — [#4452](https://github.com/orgs/community/discussions/4452)
- The roadmap item slipped from Q1 2022 to Q4 2022, moved to "Future" on 2023-05-08, and was closed "not planned" on 2024-11-20, with staff saying it was removed "while we develop more certainty around our scope and timelines". It then shipped ten months later. — [roadmap #347](https://github.com/github/roadmap/issues/347)
- Shipped in the new Files changed public preview on 2025-09-25; on GitHub Mobile 2026-02-03. API support was described as limited at launch. — [changelog 2025-09-25](https://github.blog/changelog/2025-09-25-pull-request-files-changed-public-preview-now-supports-commenting-on-unchanged-lines/), [changelog 2026-02-03](https://github.blog/changelog/2026-02-03-github-mobile-comment-on-unchanged-lines-in-pull-request-files)
- A follow-on API request exists: "PR Review API - Post comment anywhere in changed files" (#187218, 17 upvotes, 5 comments, opened 2026-02-15). — [search](https://github.com/orgs/community/discussions?discussions_q=interdiff+OR+%22range-diff%22+sort%3Atop)
- One user reported a possible regression: "Was this feature recently reverted? I swear that I used to be able to leave comments on unchanged lines" (dlim87, 2026-07-20). — [#9099](https://github.com/orgs/community/discussions/9099)

Comments on unchanged files
- 1334 upvotes, 177 comments, opened 2021-12-19 by a GitHub staff member to split it out of #4452. Staff on 2025-10-16: "Commenting on unchanged files is something we're still exploring, so stay tuned!" Still open. — [#9099](https://github.com/orgs/community/discussions/9099), [#4452](https://github.com/orgs/community/discussions/4452)

Comments on a whole file
- Shipped: "Commenting on files in a pull request is now generally available", 2023-04-11; roadmap item "Comment on binary and deleted files in a pull request" (#536) closed as shipped 2023-07-06. — [changelog 2023-04-11](https://github.blog/changelog/2023-04-11-commenting-on-files-in-a-pull-request-is-now-generally-available), [roadmap list](https://github.com/github/roadmap/issues?q=is%3Aissue+pull+request+review+sort%3Areactions-%2B1-desc)

Comments on part of a line (character or word range)
- No dedicated discussion was found in a forum search. The nearest is "selecting non consecutive lines" (#5022, 481 upvotes, 103 comments, opened 2021-08-11, in "Other Feature Feedback"), whose body was not read. — [search](https://github.com/orgs/community/discussions?discussions_q=review+comment+%22part+of+a+line%22+OR+%22specific+word%22+OR+%22inline+selection%22+sort%3Atop)

Outdated or lost comment threads
- "Unable to resolve outdated conversations and merge": 35 upvotes, 27 comments, opened 2022-06-22, no staff reply. Quotes: "Also having this issue right now blocking a PR merge." (ricardobeat, 2025-04-09); "I cannot resolve the conversation, even when I'm the original commenter." (thomasrebele, 2026-09-17). — [#19206](https://github.com/orgs/community/discussions/19206)
- On the new page, a 2026 complaint: "The button to 'go to where this comment is' is a no-op." (Tycho-Green, 2026-09-17). — [#163932](https://github.com/orgs/community/discussions/163932)
- "Comment links only work under some circumstances" (#195095, 38 upvotes, opened 2026-05-06). — [search](https://github.com/orgs/community/discussions/categories/pull-requests?discussions_q=category%3A%22Pull+Requests%22+force+push+OR+rebase+OR+interdiff+OR+range-diff+sort%3Atop)

Who may resolve a conversation, and requiring resolution
- "PR Review Comments Unresolvable By Owner of Review" (#8327, 45 upvotes, 2021-12-02) and "Allow external reviewers to 'resolve' their own comments" (#212045, 5 upvotes, 2026-11-04), both open. — [page 2](https://github.com/orgs/community/discussions/categories/pull-requests?discussions_q=category%3A%22Pull+Requests%22+sort%3Atop&page=2), [page 4](https://github.com/orgs/community/discussions/categories/pull-requests?discussions_q=category%3A%22Pull+Requests%22+sort%3Atop&page=4)
- Resolving conversations itself was an older request that shipped: dear-github #154 "Mark comments as resolved" closed 2019-01-18; isaacs/github #251 "Mark an conversation on a diff as resolved" (53 thumbs-up) closed 2018-09-04. — [dear-github list](https://github.com/dear-github/dear-github/issues?q=is%3Aissue+pull+request+OR+review+OR+diff+sort%3Areactions-%2B1-desc), [isaacs list](https://github.com/isaacs/github/issues?q=is%3Aissue+pull+request+review+sort%3Areactions-%2B1-desc)

Comment navigator, "next unresolved comment"
- No dedicated high-vote discussion found. Related: "See review comments together with the resulting code changes" (#152465, 32 upvotes, 2025-02-26). GitHub's partial answers are the comments side panel (2026-02-19) and a side-by-side code-and-comments view announced for feedback (#190095, 14 upvotes, 11 comments, 2026-03-19). — [page 3](https://github.com/orgs/community/discussions/categories/pull-requests?discussions_q=category%3A%22Pull+Requests%22+sort%3Atop&page=3), [changelog 2026-02-19](https://github.blog/changelog/2026-02-19-access-all-pull-request-comments-without-leaving-the-new-files-changed-page/), [page 1](https://github.com/orgs/community/discussions/categories/pull-requests?discussions_q=is%3Aopen+category%3A%22Pull+Requests%22+sort%3Atop)

Pending review drafts
- #10369 (481 upvotes, 301 comments) is the main thread; no staff reply found. — [#10369](https://github.com/orgs/community/discussions/10369)
- Related: "Make 'Add single comment' the default" (#61067, 64 upvotes); "Replying to thread while review is pending is confusing" (#16396, 15); "Block merge while a review is in progress" (#34607, 39); bug "Pending review body set via API is silently overwritten when submitting from the UI" (#188646, 9, opened 2026-03-04). — pages [2](https://github.com/orgs/community/discussions/categories/pull-requests?discussions_q=category%3A%22Pull+Requests%22+sort%3Atop&page=2), [3](https://github.com/orgs/community/discussions/categories/pull-requests?discussions_q=category%3A%22Pull+Requests%22+sort%3Atop&page=3), [4](https://github.com/orgs/community/discussions/categories/pull-requests?discussions_q=category%3A%22Pull+Requests%22+sort%3Atop&page=4)
- Partly addressed: the new Files changed page shows pending review comments in the submission panel and saves drafts locally. — [#163932](https://github.com/orgs/community/discussions/163932)

Multi-line, multi-file and batch suggestions
- Multi-line suggestions: isaacs/github #1452 (41 thumbs-up) closed 2020-02-27, i.e. shipped. — [isaacs list](https://github.com/isaacs/github/issues?q=is%3Aissue+pull+request+review+sort%3Areactions-%2B1-desc)
- Batch-applying suggestions was re-delivered on the new page on 2025-11-06. — [changelog 2025-11-06](https://github.blog/changelog/2025-11-06-pull-request-files-changed-public-preview-and-merge-experience-november-6-updates)
- Regression report against the new page: "Where did the 'Add suggestion' button go? I need it back" (#178866, 59 upvotes, 13 comments, 2025-11-05). — [page 2](https://github.com/orgs/community/discussions/categories/pull-requests?discussions_q=category%3A%22Pull+Requests%22+sort%3Atop&page=2)
- No discussion asking for a single suggestion spanning several files was found.

Marking files viewed, per-commit and partial viewed state
- Per-commit "Viewed" checkbox (#5303, 36 upvotes, 2021-08-26, labelled Duplicate); viewed for sections or hunks of a file (#6089, 13; #127064, 12; #33842, 10); keyboard shortcut for Viewed (#191101, 5). All open. — pages [3](https://github.com/orgs/community/discussions/categories/pull-requests?discussions_q=category%3A%22Pull+Requests%22+sort%3Atop&page=3), [4](https://github.com/orgs/community/discussions/categories/pull-requests?discussions_q=category%3A%22Pull+Requests%22+sort%3Atop&page=4)

Large diff performance
- #39341 (220 upvotes, 108 comments, 2022-11-17): "I am literally unable to review large PR's :(" (andreieftimie, 2024-01-26); "filtering a tree with 200 entries shouldn't require locking up the browser for 10-seconds." (mpiggott, 2024-02-28). The only staff contact is a relayed support-ticket reply of 2026-05-15 saying the issue could not be reproduced. — [#39341](https://github.com/orgs/community/discussions/39341)
- Also #33663 (177 upvotes, 96 comments), #138160 thousands of files (31), #65214 auto-expand large diffs with comments (33), #186824 exclude generated files (43). — pages [1](https://github.com/orgs/community/discussions/categories/pull-requests?discussions_q=is%3Aopen+category%3A%22Pull+Requests%22+sort%3Atop), [2](https://github.com/orgs/community/discussions/categories/pull-requests?discussions_q=category%3A%22Pull+Requests%22+sort%3Atop&page=2), [3](https://github.com/orgs/community/discussions/categories/pull-requests?discussions_q=category%3A%22Pull+Requests%22+sort%3Atop&page=3)
- Partly addressed: the new page has a single-file mode up to 1,000 files and an experimental virtualized mode up to 3,000 files; stated limits include 40 comments on the page and up to 350 in the side panel. — [#163932](https://github.com/orgs/community/discussions/163932)

Commit-by-commit review and commit message review
- Review by commit inside the new Files changed page shipped in preview 2025-12-11. — [changelog 2025-12-11](https://github.blog/changelog/2025-12-11-review-commit-by-commit-improved-filtering-and-more-in-the-pull-request-files-changed-public-preview/)
- Still open: per-commit viewed state (#5303) and dear-github #157 "Edit commit message in pull request" (open since 2016-04-22, 6 thumbs-up). No discussion on commenting on commit messages was found. — [dear-github list](https://github.com/dear-github/dear-github/issues?q=is%3Aissue+pull+request+OR+review+OR+diff+sort%3Areactions-%2B1-desc)

Review assignment, re-request and review states
- CODEOWNERS without team-wide notifications (#35673, 406); apps as CODEOWNERS (#108490, 333); code owners reviewing their own PRs (#14866, 165); apps as reviewers (#193037, 43); "How do I increase number of reviewers" (#23978, 22, answered); "Rerequesting my own review doesn't clear the changes requested flag" (#194253, 4, answered). — pages [1](https://github.com/orgs/community/discussions/categories/pull-requests?discussions_q=is%3Aopen+category%3A%22Pull+Requests%22+sort%3Atop), [3](https://github.com/orgs/community/discussions/categories/pull-requests?discussions_q=category%3A%22Pull+Requests%22+sort%3Atop&page=3), [4](https://github.com/orgs/community/discussions/categories/pull-requests?discussions_q=category%3A%22Pull+Requests%22+sort%3Atop&page=4)
- Older: dear-github #332 "Allow pull request author to 'Request Changes' themselves" (open, 2018-11-05, 33 thumbs-up); dear-github #170 "Assign Issues / Pull Requests to Teams" (open, 2016-06-02, 97); isaacs/github #1211 keep remaining team members as reviewers after one starts (open, 2018-03-30, 12). — [dear-github list](https://github.com/dear-github/dear-github/issues?q=is%3Aissue+pull+request+OR+review+OR+diff+sort%3Areactions-%2B1-desc), [isaacs list](https://github.com/isaacs/github/issues?q=is%3Aissue+pull+request+review+sort%3Areactions-%2B1-desc)

Mobile and small screens
- GitHub lists "no responsive layout for small screens" as a known limitation of the new Files changed page. — [#163932](https://github.com/orgs/community/discussions/163932)

Keyboard navigation
- The new page advertises keyboard navigation and screen reader landmarks; staff said on 2025-07-07 "We are planning to restore the ability to use `a` to hide annotations." Remaining requests are small (#191101 Viewed shortcut, 5 upvotes; #194407 Option-click regression, 38 upvotes). — [#163932](https://github.com/orgs/community/discussions/163932), [page 3](https://github.com/orgs/community/discussions/categories/pull-requests?discussions_q=category%3A%22Pull+Requests%22+sort%3Atop&page=3)

Non-code files (brief)
- Jupyter Notebook rich diff feedback (#37376, 84 upvotes, 126 comments, 2022-10-26); prefer rendered diff by default (#203750, 11, 2026-08-02); commenting on formatted markdown (#186730, 68, 2026-02-09). — pages [2](https://github.com/orgs/community/discussions/categories/pull-requests?discussions_q=category%3A%22Pull+Requests%22+sort%3Atop&page=2), [4](https://github.com/orgs/community/discussions/categories/pull-requests?discussions_q=category%3A%22Pull+Requests%22+sort%3Atop&page=4)

### Inferences
- Interdiff after force push has low vote counts on GitHub's own forum (34) compared with how often it is raised elsewhere. The forum numbers alone understate it; no single canonical discussion has collected the votes.
- Several themes in the brief (partial-line comments, next-unresolved navigation, multi-file suggestions, commit message review, mobile side-by-side) have no sizeable dedicated request on the forum. Either they are spread across comments in the 3,379-comment feedback thread or demand is expressed off-platform.
- Each shipped feature produced a second wave of narrower requests (unchanged lines to unchanged files and API support; stacked PRs to merge-into-stack and an off switch).

### Gaps
- Could not verify vote counts for requests about partial-line comments, a comment navigator, multi-file suggestions, mobile side-by-side diff, or image review; none were found.
- The 3,379 comments of #163932 were not read beyond the first page, so the most repeated requests inside that thread are not ranked.
- Hacker News and Reddit were not consulted; no off-platform popularity evidence is included.

## 3. What did the older feedback channels show, and which of their requests are still unmet?

### Takeaway
Most of the top review requests from dear-github (2016) and isaacs/github (2013-2020) have shipped: resolving conversations, multi-line suggestions, changing a PR's base branch, draft PRs, a file tree. The ones still open a decade later are dependent PRs as an issue (now shipped as stacked PRs), reply threading on top-level comments, commenting on code outside a PR, and author self-"request changes".

### Cited Findings
- dear-github, review-related issues by thumbs-up: #170 assign issues and PRs to teams (open, 2016-06-02, 97); #195 PR folder structure view of files changed (closed 2022-03-03, 77), which shipped as the file tree; #169 add "Reply" button to comments (open, 2016-06-02, 49); #332 PR author "Request Changes" themselves (open, 2018-11-05, 33); #154 mark comments as resolved (closed 2019-01-18, 11); #191 work-in-progress PRs (open in the tracker, 2016-09-08, 10), which shipped as draft PRs; #91 better diffs for indent changes (open, 2016-01-19, 9); #157 edit commit message in pull request (open, 2016-04-22, 6). — [dear-github list](https://github.com/dear-github/dear-github/issues?q=is%3Aissue+pull+request+OR+review+OR+diff+sort%3Areactions-%2B1-desc)
- dear-github's highest-voted issues overall are not about review: GitHub Folders (#74, 276), cross-repository milestones (#93, 187). — [dear-github top list](https://github.com/dear-github/dear-github/issues?q=is%3Aissue+sort%3Areactions-%2B1-desc)
- isaacs/github (archived, read-only), review-related issues by thumbs-up: #18 change the target branch of a PR (closed 2016-08-16, 1519); #88 allow PRs to be rebased from the UI (open, 2013-08-30, 100); #284 allow commenting on non-pull-request code (open, 2014-10-31, 88); #959 mark PR as depending on another (open, 2017-06-14, 63); #1143 "Rebase and merge" should add a merge commit (open, 2017-12-15, 56); #251 mark a conversation on a diff as resolved (closed 2018-09-04, 53); #1452 multiline suggestions (closed 2020-02-27, 41); #416 work-in-progress and ready status (closed 2019-03-08, 28); #211 line-by-line commenting in file (blob) view (open, 2014-06-13, 23); #1211 keep remaining team members as reviewers (open, 2018-03-30, 12). — [isaacs list](https://github.com/isaacs/github/issues?q=is%3Aissue+pull+request+review+sort%3Areactions-%2B1-desc)
- Still unmet from these channels: reply threading on top-level PR comments (dear-github #169, 2016; community #8469 and #5633; roadmap #552 closed not planned 2024-11-20). — [roadmap #552](https://github.com/github/roadmap/issues/552)
- Still unmet: commenting on code outside a PR (isaacs #284 and #211). — [isaacs list](https://github.com/isaacs/github/issues?q=is%3Aissue+pull+request+review+sort%3Areactions-%2B1-desc)

### Inferences
- The lag from first public request to delivery was long for the features that did ship: dependent PRs from 2017 (isaacs #959) to 2026; unchanged-line comments from 2021 to 2025.
- "Open" in these two repos is not a status signal from GitHub. They are community-run trackers, and issues stayed open after the feature shipped (dear-github #191).

### Gaps
- The archived github/feedback discussions were not read. They were migrated into github.com/orgs/community/discussions, which is why the oldest community discussions date from mid-2021; this migration claim is from background knowledge and was not verified on a page.
- Only the first page of each tracker's filtered list was read (25 of 86 for dear-github, 25 of 140 for isaacs/github). Comment counts were not shown.
- The text of the original dear-github open letter was not re-read.

## 4. What has GitHub shipped or announced in 2024-2026 that answers these requests?

### Takeaway
GitHub rebuilt the Files changed page (preview June 2025, default January 2026) and used it to deliver comments on unchanged lines, batch suggestions, in-page commit-by-commit review and a comments panel, then shipped stacked PRs (preview July 2026, GA October 2026) and a new PR overview page (preview November 2026). Copilot code review went GA in April 2025 and has had a steady run of updates since.

### Cited Findings
- 2023-04-11: commenting on files in a pull request generally available. — [changelog](https://github.blog/changelog/2023-04-11-commenting-on-files-in-a-pull-request-is-now-generally-available)
- 2024-11-20: public roadmap refreshed; older PR items including #347 (unchanged lines), #552 (reply to PR-level comments) and #828 (PR dashboard) closed. — [roadmap #347](https://github.com/github/roadmap/issues/347), [roadmap #552](https://github.com/github/roadmap/issues/552), [roadmap list](https://github.com/github/roadmap/issues?q=is%3Aissue+pull+request+review+sort%3Areactions-%2B1-desc)
- 2025-02-26: Copilot code review public preview; 2025-04-04 generally available to paid Copilot subscribers; 2025-07-08 GA on mobile; 2026-03-05 moved to an agentic architecture; 2026-07-29/31 agent skills and MCP GA; further updates 2026-09-18, 2026-09-23, 2026-10-02, 2026-11-06 and 2026-11-17. — [GA 2025-04-04](https://github.blog/changelog/2025-04-04-copilot-code-review-now-generally-available/), [2026-03-05](https://github.blog/changelog/2026-03-05-copilot-code-review-now-runs-on-an-agentic-architecture/), [2026-11-17](https://github.blog/changelog/2026-11-17-copilot-code-review-adaptive-effort-secret-detection-and-more)
- 2025-06-24/26: improved Files changed page in public preview (roadmap #1102 closed as shipped 2025-06-27). — [#163932](https://github.com/orgs/community/discussions/163932), [roadmap list](https://github.com/github/roadmap/issues?q=is%3Aissue+pull+request+review+sort%3Areactions-%2B1-desc)
- 2025-09-25: comment on unchanged lines of changed files. — [changelog](https://github.blog/changelog/2025-09-25-pull-request-files-changed-public-preview-now-supports-commenting-on-unchanged-lines/)
- 2025-10-28: grouping changes in a PR with Copilot, public preview. — [page 1](https://github.com/orgs/community/discussions/categories/pull-requests?discussions_q=is%3Aopen+category%3A%22Pull+Requests%22+sort%3Atop)
- 2025-11-06: batch suggestions and merge experience updates; 2025-11-20 overview panel. — [changelog](https://github.blog/changelog/2025-11-06-pull-request-files-changed-public-preview-and-merge-experience-november-6-updates), [#163932](https://github.com/orgs/community/discussions/163932)
- 2025-12-11: review commit by commit and improved filtering inside the new page. — [changelog](https://github.blog/changelog/2025-12-11-review-commit-by-commit-improved-filtering-and-more-in-the-pull-request-files-changed-public-preview/)
- 2026-01-22: improved Files changed page on by default for all users, still labelled public preview. — [changelog](https://github.blog/changelog/2026-01-22-improved-pull-request-files-changed-page-on-by-default/)
- 2026-02-03: GitHub Mobile, comment on unchanged lines. — [changelog](https://github.blog/changelog/2026-02-03-github-mobile-comment-on-unchanged-lines-in-pull-request-files)
- 2026-02-05: CODEOWNERS validation on the new page. — [changelog](https://github.blog/changelog/2026-02-05-improved-pull-request-files-changed-february-5-updates/)
- 2026-02-19: all PR comments available in a panel on the Files changed page. — [changelog](https://github.blog/changelog/2026-02-19-access-all-pull-request-comments-without-leaving-the-new-files-changed-page/)
- 2026-02-25: quick access to merge status anywhere in a PR, public preview (65 upvotes, 170 comments). — [page 2](https://github.com/orgs/community/discussions/categories/pull-requests?discussions_q=category%3A%22Pull+Requests%22+sort%3Atop&page=2)
- 2026-02-27: roadmap item for a new global /pulls dashboard GA (#1222). — [roadmap list](https://github.com/github/roadmap/issues?q=is%3Aissue+pull+request+review+sort%3Areactions-%2B1-desc)
- 2026-03-19: view code and comments side by side on Files changed, feedback wanted. — [page 1](https://github.com/orgs/community/discussions/categories/pull-requests?discussions_q=is%3Aopen+category%3A%22Pull+Requests%22+sort%3Atop)
- 2026-05-04: code coverage on pull requests, public preview (13 upvotes, 70 comments). — [page 1](https://github.com/orgs/community/discussions/categories/pull-requests?discussions_q=is%3Aopen+category%3A%22Pull+Requests%22+sort%3Atop)
- 2026-07-30/31: stacked pull requests public preview, with a `gh stack` CLI extension, a stack map on each PR, one-click merge of a ready layer and those below it, and merge queue support rolling out afterwards; 2026-10-06 generally available. — [changelog preview](https://github.blog/changelog/2026-07-31-stacked-pull-requests-are-now-in-public-preview/), [changelog GA](https://github.blog/changelog/2026-10-06-stacked-pull-requests-generally-available), [#201439](https://github.com/orgs/community/discussions/201439)
- 2026-11-05: new pull request overview page in public preview (27 upvotes, 315 comments); improvements 2026-11-19; roadmap item #1413 opened 2026-11-30. — [page 1](https://github.com/orgs/community/discussions/categories/pull-requests?discussions_q=is%3Aopen+category%3A%22Pull+Requests%22+sort%3Atop), [changelog 2026-11-19](https://github.blog/changelog/2026-11-19-improvements-on-the-pull-request-overview-in-public-preview), [roadmap list](https://github.com/github/roadmap/issues?q=is%3Aissue+pull+request+review+sort%3Areactions-%2B1-desc)
- 2026-11-09: roadmap item "Remember whitespace visibility preference across pull requests [GA]" (#1378). — [roadmap list](https://github.com/github/roadmap/issues?q=is%3Aissue+pull+request+review+sort%3Areactions-%2B1-desc)
- Conflict: the stacked PR community announcement is dated 2026-07-09 on the discussion list, while the changelog URLs are dated 2026-07-30 and 2026-07-31. — [#201439](https://github.com/orgs/community/discussions/201439); [changelog](https://github.blog/changelog/2026-07-30-stacked-pull-requests-are-now-in-public-preview/)
- Conflict: the roadmap issue "Stacked Pull Requests [GA]" (#1355) was opened 2026-11-05 with a Shipped label, a month after the 2026-10-06 GA changelog; some docs pages still label the feature as preview. — [roadmap list](https://github.com/github/roadmap/issues?q=is%3Aissue+pull+request+review+sort%3Areactions-%2B1-desc), [docs](https://docs.github.com/en/pull-requests/get-started/about-stacked-prs)

### Inferences
- GitHub's delivery vehicle for almost every answered review request since 2025 has been the rebuilt Files changed page. Requests that depend on the conversation tab (threading) or on git history (interdiff) have not moved.
- The new page is still called a public preview eleven months after becoming the default, and its announcement thread has drawn far more comments (3,379) than any feature request, much of it regression reports.

### Gaps
- `github.blog` could not be opened in this environment; it needs to be allowed in the session's network settings. All changelog dates come from URLs and search snippets. The contents of the 2026 posts, including whether the Files changed page has been declared generally available, were not read.
- No changelog entry was found for an interdiff or "changes since force push" feature; absence was not confirmed against the full changelog.
- The Copilot code review GA date for Azure Repos (reported as November 2026 in a search summary) was not confirmed against a primary page.

## 5. Which requests has GitHub staff said it will not do, or left unanswered for years?

### Takeaway
No outright refusal by GitHub staff was found. The pattern is silence or "exploring": roadmap items are closed as "not planned" with wording that the work is exploratory, and most high-vote discussions carry no staff reply at all.

### Cited Findings
- Reply threading on top-level PR comments: roadmap #552 was opened 2022-08-17, slipped from Q4 2022 to Q2 2023 to "Future", and was closed "not planned" on 2024-11-20; staff wrote that it is "currently in an exploratory phase" and pointed to community discussions #8469 and #5633. Those have 681 and 357 upvotes and no staff reply on the page. — [roadmap #552](https://github.com/github/roadmap/issues/552), [#8469](https://github.com/orgs/community/discussions/8469)
- Comments on unchanged files: open since 2021-12-19 with 1334 upvotes; the only status is "still exploring" (2025-10-16). — [#4452](https://github.com/orgs/community/discussions/4452)
- A "not planned" closure is not final: roadmap #347 was closed "not planned" on 2024-11-20 and the feature shipped on 2025-09-25. — [roadmap #347](https://github.com/github/roadmap/issues/347), [#4452](https://github.com/orgs/community/discussions/4452)
- Unanswered for years, no staff reply found on the page: "PENDING" wording (#10369, since 2022-01-20, 481 upvotes); outdated conversations blocking merge (#19206, since 2022-06-22); child PR dependency discussion (#4477, since 2021-07-02, never updated by staff even after stacked PRs shipped); changes since last review after rebase (#141845, since 2024-10-17, bot reply only). — [#10369](https://github.com/orgs/community/discussions/10369), [#19206](https://github.com/orgs/community/discussions/19206), [#4477](https://github.com/orgs/community/discussions/4477), [#141845](https://github.com/orgs/community/discussions/141845)
- Large-PR file tree performance: open since 2022-11-17; the only staff contact recorded is a support reply of 2026-05-15, relayed by a user, "I was unable to replicate this issue using a chrome browser." — [#39341](https://github.com/orgs/community/discussions/39341)
- The automated reply on new feedback states that input "will be carefully reviewed and cataloged by members of our product teams" and that GitHub may not reply individually. — [#141845](https://github.com/orgs/community/discussions/141845)
- User sentiment that review work loses out to AI work appears in several threads: "allow people who object to AI (and there are many of us) to turn it off, completely," (daira, 2025-09-25). — [#163932](https://github.com/orgs/community/discussions/163932)

### Inferences
- For a product planning to compete on review experience, the durable gaps on GitHub as of December 2026 are: comments on unchanged files, threaded general comments, review across force pushes (interdiff), finer-grained viewed state (per commit, per hunk), and clearer draft-review state.

### Gaps
- "No staff reply found" is based on the summarised first page of each discussion; long threads hide comments, so a staff reply deeper in a thread could have been missed.
- No explicit "we will not build this" statement from GitHub staff was found for any review request; whether one exists elsewhere is unknown.
