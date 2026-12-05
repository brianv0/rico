# Feature requests to GitHub about reviewing markdown, prose and rendered documents in pull requests

All counts below were read on 2026-12-05. "Votes" is the discussion upvote counter on github.com/orgs/community; "+1" and "comments" for issues in isaacs/github, dear-github and github/markup come from the GitHub search API.

Method limits that the report writer should know:
- docs.github.com and github.blog could not be fetched directly from this environment (hosts not allowed). The rich diff documentation was read from the docs source file in the github/docs repository (same text that docs.github.com publishes). Changelog entries are cited from search-result snippets and from links inside discussion threads, not from the full posts.
- GitHub's discussion search (the only way to rank community discussions without the GraphQL API) returned partial pages several times ("Sorry, something went wrong"). Title-restricted searches may therefore have missed threads. Every "nothing found" below means "not found by web search plus forum search", which is weaker than a full enumeration.

## Ranked list: the most-upvoted requests that bear on markdown / rendered review

### Takeaway
The demand is real but scattered: there is no single big markdown-review thread. The largest dedicated request (rendered markdown diff with inline comments, #186730) has 68 votes after ten months and no staff reply, while the same missing capability on notebooks (#37376, 84 votes, 126 comments) has had a staff "we would love to support commenting, but do not at this time" since November 2022. The really large numbers (1,334, 982, 811, 735) sit on general commenting requests that prose reviewers also need.

### Cited Findings
Ranked by votes; items 1-4 are general commenting requests that are prerequisites for prose review, items 5 onward are specifically about rendered or prose content.

| Rank | Request | Opened | Popularity (read 2026-12-05) | Status, December 2026 |
|---|---|---|---|---|
| 1 | Comment on unchanged files in a PR (community #9099) | 2021-12-19 | 1,334 votes; 142 comments + 35 replies | Partly shipped. Unchanged lines in changed files: public preview 2025-09-25. Unchanged files: still not possible. Thread marked Unanswered |
| 2 | Comment on a whole file, including binary and image files (community #49954, staff feedback thread) | 2023-03-13 | 982 thumbs-up on the post; 102 comments + 53 replies | Shipped. Public beta 2023-03-14, generally available 2023-04-11 |
| 3 | Allow commenting on non-pull-request code (isaacs/github #284) | 2014-10-31 | 811 +1 (1,045 reactions); 88 comments | Open. Not shipped |
| 4 | Multi-line suggestions (isaacs/github #1452) | 2019-01-08 | 735 +1 (902 reactions); 41 comments | Shipped; issue closed 2020-02-27 |
| 5 | Allow commenting on collapsed lines in a PR (isaacs/github #1655) | 2019-08-27 | 280 +1 (342 reactions); 45 comments | Shipped in preview 2025-09-25 (same change as rank 1); issue still open |
| 6 | Line-by-line commenting in the file (blob) view (isaacs/github #211) | 2014-06-13 | 147 +1; 23 comments | Open. Not shipped |
| 7 | Jupyter notebook rich diff: comment on the rendered notebook (community #37376, staff feedback thread) | 2022-10-26 | 84 votes; 51 comments + 75 replies | Rich diff is a feature preview. Commenting on it: not shipped; staff said so in 2022 and 2023 |
| 8 | Rendered markdown diff with inline comments in PRs (community #186730) | 2026-02-09 | 68 votes (58 thumbs-up); 9 replies | Open, Unanswered, no staff reply. Rendered diff exists; commenting on it does not |
| 9 | "Add suggestion" button disappeared from the comment editor (community #178866) | 2025-11-05 | 59 votes (51 thumbs-up); 12 comments + 1 reply | Unanswered, no staff reply. Current state of the button not verified |
| 10 | Render static HTML files natively in the repository view (community #197070) | 2026-05-27 | 49 votes; 13 comments | Unanswered. Not read in detail |
| 11 | Word-diff view in addition to line diff, for textual documents (isaacs/github #832) | 2016-12-08 | 38 +1; 10 comments | Open. Intra-line word highlighting exists (since 2014), a word-diff mode does not |
| 12 | Suggestion block's closing marker conflicts with markdown code fences (community #76840) | 2023-11-24 | 24 votes; 3 comments + 1 reply | Unanswered, no staff reply |
| 13 | Preference to open rich diff by default for supported file types (community #203750) | 2026-08-02 | 11 votes; 3 comments | Unanswered, no staff reply |
| 14 | Inline comments do not show in the rich diff view (community #160981) | 2025-05-29 | 8 votes; 3 comments | Unanswered, no staff reply |
| 15 | Rich diff fails on modified existing markdown files (community #44477) | 2023-01-16 | 8 votes (page shows 8 beside the vote control and 3 thumbs-up); 3 comments | Closed, unanswered, no staff reply |
| 16 | PR diff does not highlight in-line changes on long text (community #65236) | 2023-08-28 | 7 votes; 2 replies | Unanswered, no staff reply |
| 17 | Ability to disable word-wrapping in Files changed (community #121141) | 2024-04-25 | 4 votes; 0 comments | Unanswered |
| 18 | Markdown diff in Files changed is worse than the editor preview; re-wrapped lines make it unusable (community #124136) | 2024-05-16 | 2 votes; 1 bot comment | Closed, unanswered |

Sources for the table rows:
- Rank 1: 1,334 votes, 142 comments and 35 replies, opened Dec 19, 2021 by willsmythe (labeled Maintainer), status Unanswered. On Oct 8, 2025 a user wrote "Still can't comment on unchanged files, only unchanged lines." On Nov 5, 2025 willsmythe said that with the improved Files Changed page you should be able to "expand and comment anywhere in a changed file." On Jul 20, 2026 a user reported comments again seemed limited to diff lines and asked whether the feature was reverted; no answer was visible — [community #9099](https://github.com/orgs/community/discussions/9099)
- Rank 2: 982 thumbs-up, 102 comments and 53 replies, 117 participants, opened Mar 13, 2023 by willsmythe; marked Answered with the Apr 11, 2023 comment saying the feature is "generally available" and also in GitHub Mobile. The feature covers deleted, binary (including images) and renamed files — [community #49954](https://github.com/orgs/community/discussions/49954); [changelog, public beta 2023-03-14](https://github.blog/changelog/2023-03-14-comment-on-files-in-a-pull-request-public-beta/)
- Rank 3: 811 +1, 1,045 reactions, 88 comments, opened 2014-10-31, open — [isaacs/github #284](https://github.com/isaacs/github/issues/284)
- Rank 4: 735 +1, 902 reactions, 41 comments, opened 2019-01-08, closed 2020-02-27. Request text: "it would be great to have also a possibility of multi-line suggestions (at least up to 5 lines)" — [isaacs/github #1452](https://github.com/isaacs/github/issues/1452)
- Rank 5: 280 +1, 342 reactions, 45 comments, opened 2019-08-27, open. "In a PR it seems you can only comment on the lines that are "close" to the changed lines." — [isaacs/github #1655](https://github.com/isaacs/github/issues/1655)
- Rank 6: 147 +1, 23 comments, opened 2014-06-13, open — [isaacs/github #211](https://github.com/isaacs/github/issues/211)
- Rank 7: 84 votes, 51 comments and 75 replies, opened Oct 26, 2022 by gwincr11 (the thread's author answers as the feature owner; the page does not show a staff badge), Unanswered. Staff-side replies: Nov 18, 2022 "We would love to support commenting, but do not at this time."; Jan 26, 2023 commenting would be added "when we have the opportunity." User complaints: "Without being able to make comments, I can't use this feature, my primary use case is reviewing diffs and leaving comments!" (Nov 21, 2025); "Cannot comment on PR diffs when rich ipynb feature is enabled." (Nov 26, 2025) — [community #37376](https://github.com/orgs/community/discussions/37376)
- Rank 8: 68 votes, 58 thumbs-up, 9 replies from 9 participants, opened Feb 9, 2026, labels Pull Requests and Product Feedback, Unanswered; only an automated github-actions reply. Original post: "We are increasing our use of Markdown files, but the Pull Request files view shows the raw Markdown text." A reply (Apr 8, 2026): "we can't leave inline comments on the rendered view". Several replies point to third-party browser extensions as the workaround — [community #186730](https://github.com/orgs/community/discussions/186730)
- Rank 9: 59 votes (51 thumbs-up, 2 confused), 12 comments and 1 reply, opened Nov 5, 2025, Unanswered, no staff reply. "Will this get fixed anytime soon? The button was very helpful!" (Nov 14, 2025); "Terrible decision to remove it." (Nov 28, 2025) — [community #178866](https://github.com/orgs/community/discussions/178866)
- Rank 10: 49 votes, 13 comments, opened May 27, 2026, Unanswered (numbers from the forum search listing) — [community #197070](https://github.com/orgs/community/discussions/197070)
- Rank 11: 38 +1, 10 comments, opened 2016-12-08, open. "With certain types of document (in particular textual ones), a word-based diff is better than a line-based diff." and "if you make a word or phrase change that is rather granular, the whole line appears to have been changed." — [isaacs/github #832](https://github.com/isaacs/github/issues/832)
- Rank 12: 24 votes, 3 comments and 1 reply, opened Nov 24, 2023, Unanswered. "the "add suggestion" button should do this automatically, and right now it doesn't." — [community #76840](https://github.com/orgs/community/discussions/76840)
- Rank 13: 11 votes, 3 comments, opened Aug 2, 2026, Unanswered, no staff reply. "Unified vs split _is_ remembered; rich vs source is not." A reply with 6 upvotes asks for per-file-type memory and a notice such as "3 comments in source view" so inline comments are not hidden — [community #203750](https://github.com/orgs/community/discussions/203750)
- Rank 14: 8 votes, 3 comments, opened May 29, 2025, Unanswered. "inline comments made on the Markdown file show as expected in the source diff, but do not show in the rich diff." File-level comments do appear at the top of the rich diff. A reply explains "inline comments in GitHub are tied to specific line numbers in the source diff." — [community #160981](https://github.com/orgs/community/discussions/160981)
- Rank 15: opened Jan 16, 2023, closed and Unanswered. Error reported: "Sorry... we're unable to render the document prior to diffing." A reply (Jun 24, 2024): "This problem has also existed for years on markdown files." — [community #44477](https://github.com/orgs/community/discussions/44477)
- Rank 16: 7 votes, 2 replies, opened Aug 28, 2023. "Not having those changes highlighted makes it very difficult to review the change"; "It seems like maybe the word diff highlighter gives up if there's too much text." (Oct 7, 2025) — [community #65236](https://github.com/orgs/community/discussions/65236)
- Rank 17: 4 votes, 0 comments, opened Apr 25, 2024 — [community #121141](https://github.com/orgs/community/discussions/121141)
- Rank 18: 2 votes, opened May 16, 2024, closed. "our markdown formatter splits lines willy-nilly and make this diff unusable for our content review team."; "the Wysiwyg view with inline in-sentence changes is better." — [community #124136](https://github.com/orgs/community/discussions/124136)

### Inferences
- Markdown-specific review requests on GitHub's forum are small in votes (68 at most) compared with general review requests (over 1,000). The notebook thread shows the same gap with more discussion (126 comments), so "comment on what I see rendered" is one request spread over several file types.
- The existence of at least three independent browser extensions built only to add comments to the rich diff (named by users inside #186730 and #160981, and visible in web search: Marginalia, "Markdown PR Comments for GitHub" / rich-diff-comments, chrome-extension-github-markdown-diff) is supporting evidence of demand that the vote counts understate. These tools are another researcher's subject.

### Gaps
- No vote counts could be read for discussions not surfaced by search; a full ranked export of the Pull Requests category was not possible (GraphQL blocked, forum search flaky).
- #197070 (render HTML files) was not opened; whether it concerns PR review at all is unverified.

## Commenting on the rendered view (rich diff / rendered markdown)

### Takeaway
GitHub documents that comments can only be added in the source view, line by line. The requests to change that are open and unanswered by staff for markdown (68 votes, Feb 2026), and acknowledged but not delivered for notebooks (since Nov 2022). Existing inline comments are also not displayed in the rich diff.

### Cited Findings
- GitHub's documentation, section on commenting on changes in prose documents: "Commit comments can only be added to files within the source view, on a line-by-line basis." — [github/docs source for "Working with non-code files"](https://github.com/github/docs/blob/main/content/repositories/working-with-files/using-files/working-with-non-code-files.md)
- The main request asks for a toggle between raw and rendered markdown diff with inline comments on the rendered view mapped back to source lines; 68 votes, 9 replies, opened Feb 9, 2026, no staff reply. A Sep 18, 2026 reply calls "inline comments on the rendered Markdown diff" the missing piece for document review — [community #186730](https://github.com/orgs/community/discussions/186730)
- Inline comments made in the source diff are not shown in the rich diff; the requester wants them in a sidebar with the related passage highlighted; 8 votes, opened May 29, 2025, no staff reply — [community #160981](https://github.com/orgs/community/discussions/160981)
- Rich versus source choice is per file and not remembered; 11 votes, opened Aug 2, 2026 — [community #203750](https://github.com/orgs/community/discussions/203750)
- Notebooks: "We would love to support commenting, but do not at this time." (thread owner, Nov 18, 2022) — [community #37376](https://github.com/orgs/community/discussions/37376)

### Inferences
- The technical reason given by users (comments are anchored to source diff lines, and the rendered view does not keep a one-to-one line mapping) matches the documentation's "line-by-line basis" wording; GitHub has not publicly stated a plan to change the anchoring model.

### Gaps
- No request titled "suggest changes in rich diff" was found. No GitHub public roadmap item for rich diff commenting was found (github/roadmap was not searchable from here; unverified).

## Commenting on a selection of text; Google-Docs-style margin comments and suggestion mode

### Takeaway
No dedicated request to GitHub for word-range or character-range comments, margin comments, or a tracked-changes "suggesting" mode for markdown was found in the community forum, isaacs/github or dear-github. Absence is the finding; the nearest items are multi-line suggestions (shipped 2020) and third-party extensions.

### Cited Findings
- Search of isaacs/github for "comment selection" and "google docs" returned no issue on sub-line comments; the top hits were unrelated (table of contents, multi-line suggestions, cherry-picking) — [GitHub issue search, isaacs/github](https://github.com/isaacs/github/issues?q=is%3Aissue+comment+selection)
- Multi-line suggestions were requested with 735 +1 and closed 2020-02-27 — [isaacs/github #1452](https://github.com/isaacs/github/issues/1452)
- A web search for sub-line PR comments on GitHub returned only third-party tools (Gitnotate, Marginalia) and GitLab issues, not a GitHub community discussion — [Gitnotate listing](https://awesome.ecosyste.ms/projects/github.com%2Fpedrofuentes%2Fgitnotate)
- GitHub's comment unit is the line: "on a line-by-line basis" — [github/docs source](https://github.com/github/docs/blob/main/content/repositories/working-with-files/using-files/working-with-non-code-files.md)

### Inferences
- For prose with one paragraph per line, the smallest commentable unit on GitHub is the whole paragraph. Users appear to route around this with extensions or by quoting text in the comment, rather than by filing requests.

### Gaps
- The forum search for these phrases returned only unrelated high-traffic threads, so a low-vote request may exist and have been missed.

## Diff quality for prose (word diffs, wrapping, re-wrapped paragraphs, rich diff failures)

### Takeaway
Requests exist but are old or tiny: word-diff mode (38 +1, open since 2016), re-wrapped paragraphs breaking the diff (2 votes, closed), word highlighting giving up on long lines (7 votes), rich diff failing to render (8 votes, closed unanswered). No request was found for moved-paragraph detection, semantic line breaks, rich diff in split view, or rich diff for tables, front matter, MDX, Mermaid or math.

### Cited Findings
- Word-diff view request, open since 2016-12-08, 38 +1, 10 comments — [isaacs/github #832](https://github.com/isaacs/github/issues/832)
- GitHub has highlighted changed words inside changed lines since 2014 — [GitHub blog, "Better Word Highlighting in Diffs"](https://github.blog/news-insights/better-word-highlighting-in-diffs/)
- Word highlighting is absent on some long-text changes; 7 votes — [community #65236](https://github.com/orgs/community/discussions/65236)
- Re-wrapping by a markdown formatter makes the diff unusable for a content review team, and "Hide whitespace" does not help because it does not ignore newlines; 2 votes, closed unanswered — [community #124136](https://github.com/orgs/community/discussions/124136)
- Rich diff fails with "Sorry... we're unable to render the document prior to diffing." on modified existing files; closed unanswered — [community #44477](https://github.com/orgs/community/discussions/44477)
- Wrapping: the only community thread found asks to turn wrapping off in Files changed (4 votes), which implies the diff already soft-wraps long lines — [community #121141](https://github.com/orgs/community/discussions/121141)
- Older related requests: "Better diffs for indent changes" 20 +1, 9 comments, opened 2016-01-19, open — [dear-github #91](https://github.com/dear-github/dear-github/issues/91); toggle soft wrap when viewing files, 2 +1, opened 2021-05-31 — [isaacs/github #1982](https://github.com/isaacs/github/issues/1982)
- GitHub's docs state that a rendered view can be unavailable when changes take too long to analyze: "You can still use the source view to analyze and comment on changes." — [github/docs source](https://github.com/github/docs/blob/main/content/repositories/working-with-files/using-files/working-with-non-code-files.md)
- A third-party extension's September 2026 release note says that on large PRs, where GitHub unloads offscreen files, each markdown file has to be switched to rich diff individually (supporting evidence only) — [rich-diff-comments v1.10.0](https://github.com/chienyuanchang/rich-diff-comments/releases/tag/v1.10.0)

### Inferences
- Soft wrap of long lines in PR diffs appears to be already in place, so the open prose-diff problems are word-level granularity, re-wrap noise and rich diff reliability.

### Gaps
- No requests found for: moved-paragraph detection, semantic line breaks, diffs that survive re-wrapping (beyond #124136), rich diff in split view, rich diff of tables / front matter / MDX / Mermaid / math, rich diff size limits. Not verified whether rich diff works in split view today.

## Rendered preview of a PR's docs (full file at PR head, relative links, docs site preview)

### Takeaway
No request to GitHub for a full rendered preview of changed markdown at the PR head, or for a built docs-site preview from a PR, was found. Teams solve this with external preview builds.

### Cited Findings
- The #186730 request text concerns the Files changed view showing "the raw Markdown text"; it does not ask for a docs site preview — [community #186730](https://github.com/orgs/community/discussions/186730)
- Supporting evidence of the workaround pattern: Cloudflare's docs team publishes a preview build for every commit on a PR so reviewers see rendered content — [Cloudflare docs style guide, reviews](https://developers.cloudflare.com/style-guide/how-we-docs/reviews)
- Related older request, shipped: view raw markdown source with line numbers in the blob view, 321 +1, 17 comments, opened 2014-11-13, closed — [isaacs/github #297](https://github.com/isaacs/github/issues/297)

### Gaps
- "View file" friction and relative link / image behaviour in rich diff: no request found and behaviour not verified.

## Related rendered formats (notebooks, images, PDF, CSV, AsciiDoc, reStructuredText)

### Takeaway
Notebooks carry the strongest signal (84 votes, 126 comments, commenting still missing after four years). Images and binaries got file-level comments in 2023 (982 thumbs-up on the feedback thread). No PR-review requests were found for PDF, CSV, AsciiDoc or reStructuredText.

### Cited Findings
- Notebook rich diff feedback thread: 84 votes, 51 comments + 75 replies, opened Oct 26, 2022; "I want to be able to make comments on cells when reviewing notebooks" (Dec 9, 2022) — [community #37376](https://github.com/orgs/community/discussions/37376)
- File-level comments on binary and image files: generally available Apr 11, 2023 — [community #49954](https://github.com/orgs/community/discussions/49954)
- Docs: images have 2-up, swipe and onion skin comparison; GitHub "does not support comparing the differences between PSD files."; CSV/TSV "rendering only works for files up to 512KB."; for PDFs "Currently, links within PDFs are ignored."; notebooks render as static HTML — [github/docs source](https://github.com/github/docs/blob/main/content/repositories/working-with-files/using-files/working-with-non-code-files.md)
- AsciiDoc: the top github/markup request is about rendering, not review: include directives, 263 +1, 165 comments, opened 2017-08-21, open — [github/markup #1095](https://github.com/github/markup/issues/1095)
- Jupyter README.ipynb support, 78 +1, 32 comments, opened 2018-12-03, open (rendering, not review) — [isaacs/github #1425](https://github.com/isaacs/github/issues/1425)

### Gaps
- No request found for commenting on a region of an image, a PDF page or a CSV cell in a PR.

## Non-developer reviewers (writers, lawyers, product managers)

### Takeaway
No dedicated request to GitHub about non-engineer reviewers was found. The need shows up only as context inside other threads.

### Cited Findings
- A content review team is cited as the affected group in "make this diff unusable for our content review team." — [community #124136](https://github.com/orgs/community/discussions/124136)
- Syntax knowledge is a barrier in the suggestion flow: "I had to find this discussion to learn about four backticks!" — [community #76840](https://github.com/orgs/community/discussions/76840)

### Gaps
- Searches of github/docs issues for contributor complaints about reviewing rendered docs returned nothing relevant.

## Markdown in the review comments themselves

### Takeaway
The live complaints are about the suggestion button and suggestion fences; the older channels show small requests on saved replies. No popular request for a WYSIWYG comment editor was found.

### Cited Findings
- "Add suggestion" button removal: 59 votes, opened Nov 5, 2025, no staff reply — [community #178866](https://github.com/orgs/community/discussions/178866)
- Suggestion fence conflict with code blocks: 24 votes, opened Nov 24, 2023 — [community #76840](https://github.com/orgs/community/discussions/76840)
- Per-repository saved replies: 32 +1, 3 comments, opened 2016-05-06, open — [isaacs/github #670](https://github.com/isaacs/github/issues/670)
- Collapsible content in comments: 261 +1, 55 comments, opened 2016-05-24 — [dear-github #166](https://github.com/dear-github/dear-github/issues/166)
- Markdown alerts (Note / Warning blockquotes), the largest markdown thread on the forum: 1,745 votes, about 1k comments, opened May 19, 2022 (a rendering feature, not review) — [community #16925](https://github.com/orgs/community/discussions/16925)

### Gaps
- Editing another reviewer's suggestion, image paste, tables in comments: no request found in this pass.

## What GitHub's rich diff can and cannot do today (from GitHub Docs)

### Takeaway
Rich diff is a read-only rendered view of a changed prose file, toggled per file, that highlights added and removed content and shows tooltips for invisible attribute changes. It cannot be commented on, can be unavailable for complex changes, and only covers HTML that GitHub supports.

### Cited Findings
All from the docs source of "Working with non-code files", section "Rendering differences in prose documents" — [github/docs source](https://github.com/github/docs/blob/main/content/repositories/working-with-files/using-files/working-with-non-code-files.md):
- Can: commits and pull requests that change prose documents offer a source view and a rendered view; formats come from github/markup (Markdown, AsciiDoc, reStructuredText and others).
- Can: "This 'rich diff' highlights the code that has been added and removed."
- Can: "We provide a tooltip describing changes to attributes that, unlike words, would not otherwise be visible." (for example a changed link URL)
- Can: link to a header ("hovering over a header in your document creates a link icon").
- Cannot: "Commit comments can only be added to files within the source view, on a line-by-line basis."
- Cannot always render: when changes take too long to analyze, the rendered view may be unavailable; "You can still use the source view to analyze and comment on changes."
- Limited: rendered views only cover HTML elements GitHub supports; "Changes to documents containing embedded HTML should always be reviewed in both the rendered and source views".
- New Files changed page: rich diff previews for added or changed image and markdown files; for markdown and .svg files you can toggle between source view and rich preview (changelog 2025-07-31, read from search snippet) — [changelog 2025-07-31](https://github.blog/changelog/2025-07-31-pull-request-files-changed-public-preview-experience-july-31-updates/)
- User-reported limits, not in docs: the rich / source choice is not remembered across files or PRs — [community #203750](https://github.com/orgs/community/discussions/203750); inline comments are not displayed in rich diff — [community #160981](https://github.com/orgs/community/discussions/160981)

### Gaps
- The docs text was read through a summarizing fetch with short verbatim quotes; the "disabling Markdown rendering" subsection is a shared snippet that was not visible. Size limits for rich diff are not stated in the text read.

## What GitHub shipped or said in 2024-2026

### Takeaway
GitHub rebuilt the Files changed page (preview June 2025, default January 2026), carried rich diff over to it, and added comments on unchanged lines of changed files. Nothing shipped for commenting on rendered content, and no staff statement about it was found for markdown.

### Cited Findings
- 2025-06-26: improved Files changed experience in public preview — [changelog](https://github.blog/changelog/2025-06-26-improved-pull-request-files-changed-experience-now-in-public-preview/)
- 2025-07-17 and 2025-07-31: rich diff previews for image and markdown files added to the new page — [changelog 2025-07-17](https://github.blog/changelog/2025-07-17-pull-request-files-changed-public-preview-experience-july-17-updates/); [changelog 2025-07-31](https://github.blog/changelog/2025-07-31-pull-request-files-changed-public-preview-experience-july-31-updates/)
- 2025-09-25: comment anywhere in a changed file (unchanged lines), public preview, new page only; before this, only lines near a change could be commented — [changelog](https://github.blog/changelog/2025-09-25-pull-request-files-changed-public-preview-now-supports-commenting-on-unchanged-lines/)
- 2026-01-22: the improved Files changed page rolls out as the default, still described as public preview in the post — [changelog](https://github.blog/changelog/2026-01-22-improved-pull-request-files-changed-page-on-by-default/)
- 2026-02-03: GitHub Mobile can comment on unchanged lines — [changelog](https://github.blog/changelog/2026-02-03-github-mobile-comment-on-unchanged-lines-in-pull-request-files)
- 2026-02-19: all PR comments reachable from a Comments panel on the new Files changed page — [changelog](https://github.blog/changelog/2026-02-19-access-all-pull-request-comments-without-leaving-the-new-files-changed-page/)
- The Files changed feedback thread has 454 votes and 3,379 comments + 1,414 replies (opened Jun 24, 2025); no rich diff or markdown comments were visible in the portion of the page that could be read — [community #163932](https://github.com/orgs/community/discussions/163932)

### Gaps
- No general-availability announcement for the new Files changed page or for rich diff was found; GA status in December 2026 is unconfirmed.
- No 2024-2026 changelog entry was found on rich diff commenting, notebook rich diff leaving preview, or Copilot features specific to markdown review. Changelog pages could not be opened, so this rests on search results only.

## Older channels (isaacs/github, dear-github, github/feedback, github/markup, github/docs)

### Takeaway
The older trackers hold the general commenting requests with the largest counts, and one prose-specific request (word-diff, 38 +1). Nothing in them asks for commenting on rendered markdown.

### Cited Findings
- isaacs/github: #284 comment on non-PR code (811 +1), #1452 multi-line suggestions (735 +1, closed 2020-02-27), #1655 comment on collapsed lines (280 +1), #211 comments in blob view (147 +1), #832 word-diff (38 +1) — [isaacs/github #284](https://github.com/isaacs/github/issues/284); [#1452](https://github.com/isaacs/github/issues/1452); [#1655](https://github.com/isaacs/github/issues/1655); [#211](https://github.com/isaacs/github/issues/211); [#832](https://github.com/isaacs/github/issues/832)
- dear-github: no markdown-review request; nearest are #91 better diffs for indent changes (20 +1) and #154 mark comments as resolved (56 +1, closed) — [dear-github #91](https://github.com/dear-github/dear-github/issues/91); [dear-github #154](https://github.com/dear-github/dear-github/issues/154)
- github/markup: issues are about rendering features (color text 625 +1, AsciiDoc includes 263 +1), none about PR review — [github/markup #1440](https://github.com/github/markup/issues/1440); [github/markup #1095](https://github.com/github/markup/issues/1095)
- github/docs: searches for "rich diff" and "rendered diff review" returned no relevant issue — [github/docs issue search](https://github.com/github/docs/issues?q=is%3Aissue+rich+diff)

### Gaps
- github/feedback discussions were migrated into the community forum; they were not searched separately.
- Hacker News, Reddit, Stack Overflow and Write the Docs: one search returned no relevant threads; not pursued further.
