# Workaround ecosystem and off-platform sentiment: what third-party tools reveal about unmet code review needs on GitHub and GitLab

Read date for every number below: 2026-12-05, unless another date is given. GitHub star counts are the rounded figures GitHub's repository pages display (for example "32.6k"); exact counts were not available because api.github.com was blocked in this environment.

Access limits that shape these notes (the report writer should treat them as caveats):
- Reachable: github.com pages, gitlab.com (including its REST API), and web search.
- Blocked by the session's network policy: chromewebstore.google.com, addons.mozilla.org, news.ycombinator.com, hn.algolia.com, reddit.com, lobste.rs, marketplace.visualstudio.com, writethedocs.org, and vendor sites (graphite.dev, draftview.app and others).
- Consequence: browser-extension install counts and Hacker News point/comment counts could NOT be read first-hand. Where a figure appears it came through a search-result summary and is labelled so. No Reddit or Lobsters thread could be read at all.
- GitHub issue lists sorted by reactions were readable, but the list view does not show reaction counts. Counts are given only for the individual issues that were opened.

## 1. Markdown and rendered-document review: which tools exist, and how popular are they?

### Takeaway
The need (comment on rendered markdown inside a pull request, or Google-Docs-style review of files in git) is real enough that at least six independent tools appeared, most of them in 2026, but every one of them is tiny (2 to 19 GitHub stars; no verifiable install counts). The mainstream workaround is not commenting on rendered output at all but reading a deploy preview (Read the Docs, Netlify, Vercel, GitHub Pages) next to the source diff. Neither GitHub nor (as far as found here) GitLab lets a reviewer comment on the rendered view natively as of December 2026.

### Cited Findings

Native state of the platform (context for "has the platform shipped it?")
- GitHub's new Files changed page added rich diff previews for changed or added markdown and SVG files, with a toggle between source and rich preview (changelog dated 2025-07-31). — [GitHub changelog](https://github.blog/changelog/2025-07-31-pull-request-files-changed-public-preview-experience-july-31-updates/)
- No 2026 GitHub changelog entry announcing comments on the rendered (rich diff) view was found by search; the third-party tools below, last updated in 2026, still describe this as missing. Treat "not shipped natively" as likely but not confirmed from a primary GitHub statement. — [search result set including GitHub changelog](https://github.blog/changelog/2025-06-26-improved-pull-request-files-changed-experience-now-in-public-preview/)

Browser extensions that add commenting to GitHub's rich diff
- Markdown PR Comments for GitHub (formerly "rich-diff-comments"), repo chienyuanchang/rich-diff-comments: 8 stars, 6 forks, 121 commits, MIT. Adds a "+" button on rendered blocks that posts a real inline PR review comment on the matching source line; view, reply, resolve, edit and delete threads in the rendered view; sidebar with Changes, Threads and Outline tabs; keyboard shortcuts. Also has an Azure DevOps version. Stated motivation: GitHub rich diff and Azure DevOps Preview "display Markdown well, but neither offers the full block-level review workflow of source diff. Reviewers must switch views to comment, find conversations, and track changes." Install count: not stated in the repo; store listing not reachable. — [chienyuanchang/rich-diff-comments](https://github.com/chienyuanchang/rich-diff-comments); [Chrome Web Store listing (not readable here)](https://chromewebstore.google.com/detail/markdown-pr-comments-for/bdkcmcdfnhonfcpdgcmemkpcmnhnhemj)
- Marginalia (Chrome and Firefox, MIT, by Govind Sharma): hover button in the rich diff opens a comment form, maps the rendered block to a source line and posts a real PR review comment through the GitHub API. Version 1.0.0, last updated 2026-03-19 per its Firefox listing (via search summary). Its own listing says line mapping is a text-matching heuristic that may target a nearby line, is less accurate on heavily edited files, and that diffs of 100+ files may hit API rate limits. Install count: not readable. Source repository: not found. — [Firefox Add-ons listing](https://addons.mozilla.org/addon/marginalia-gh/); [Chrome Web Store listing](https://chromewebstore.google.com/detail/lglfgkfllbjaoadkdjaflbbaljhdjopi)

Google-Docs-style review of markdown in git (standalone apps)
- markupmarkdown (repo redirects to metavert-io/markupmarkdown): 19 stars, 4 forks, 128 commits, MIT, self-hosted (Go, React, MongoDB). "Google-Docs-style commenting on markdown files, with built-in editing and GitHub integration"; margin comments, one-click suggested edits, re-anchoring of comments when text changes. README motivation: GitHub pull requests "force every discussion through a code-review workflow", which is heavy for a quick note on a draft; GitHub's comment anchoring on doc reviews is "a known friction point". — [markupmarkdown](https://github.com/jonradoff/markupmarkdown)
- markdown-reviewer (jaovito/markdown-reviewer): 2 stars, 0 forks, 41 commits, self-described pre-alpha desktop app for reviewing Markdown docs in pull requests with a "Google Docs / Notion-like commenting experience while preserving the Git/GitHub flow"; target users include product, QA and non-technical stakeholders. — [jaovito/markdown-reviewer](https://github.com/jaovito/markdown-reviewer)
- DraftView (commercial, draftview.app): works on top of GitHub PRs; reviewers join by email magic link with no GitHub account; GitHub still does the merge. Pricing and user numbers could not be read (site blocked). Vendor claim, unverified. — [DraftView guide](https://www.draftview.app/docs-as-code-reviews)
- Other small tools surfaced by the same search, mostly aimed at reviewing AI-generated markdown locally rather than at PR workflow: Krelborn/markdown-review, kartikeyam1/md-review, ryo-manba/md-review, ainova-systems/markdown-review-comments (VS Code extension storing comments inside the markdown file), koh-sh/commd (terminal UI that can submit comments as a GitHub PR review). Star counts not read. — [commd](https://github.com/koh-sh/commd); [markdown-review-comments](https://github.com/ainova-systems/markdown-review-comments)

Editor-side demand for the same feature
- microsoft/vscode-pull-request-github issue #8607 "Ability to add comments in Markdown Preview Mode": open, opened 2026-03-20, 15 thumbs-up, 1 comment. The author argues the need has grown because AI-assisted workflows produce many markdown plans and specs, and preview is the best way to review tables and ASCII diagrams. It is 8th in the repo's open issues sorted by thumbs-up, despite being nine months old. — [issue #8607](https://github.com/microsoft/vscode-pull-request-github/issues/8607)
- A community pull request implementing it (#9074 "Add pull request comments to the markdown preview", opened 2026-10-19, hover a changed block and click "+") is still open with no maintainer review shown. — [PR #9074](https://github.com/microsoft/vscode-pull-request-github/pull/9074)
- Older related request #5382 "Markdown preview support" (opened 2023-10-22): open, 9 thumbs-up. — [issue #5382](https://github.com/microsoft/vscode-pull-request-github/issues/5382)

Deploy previews used as the review surface
- Read the Docs: builds a preview for every pull request on GitHub and GitLab ("reviewers see the rendered result, not raw diffs", vendor wording), and has a "Visual diff" addon (also called DocDiff, toggled with the `d` key) that overlays changes on the rendered page. Documented limits: compares only main page content; base-branch snapshot is taken at the first successful PR build and not refreshed, so the diff can go stale. No commenting on the preview. — [Read the Docs visual diff docs](https://docs.readthedocs.com/platform/latest/visual-diff.html); [Read the Docs features](https://about.readthedocs.com/features/)
- Netlify Deploy Previews with the Netlify Drawer: reviewers leave comments, screenshots and video on the rendered preview, and comments sync back to the GitHub pull request; a bot can post for reviewers without a GitHub account (the last point is from a third-party write-up). Launched as "collaborative deploy previews" in May 2021. — [Netlify docs](https://docs.netlify.com/deploy/deploy-types/deploy-previews/); [Netlify blog 2021](https://www.netlify.com/blog/2021/05/19/give-meaningful-feedback-with-collaborative-deploy-previews/)
- Vercel preview comments: comments attach to UI elements on the preview deployment; per a third-party source they sync to Slack rather than to GitHub. Secondary source, not verified against Vercel docs. — [Campfire case study](https://campfire-previews.github.io/)
- rossjrw/pr-preview-action (deploys PR previews to GitHub Pages, removes them on close): 451 stars, 72 forks, not archived. — [pr-preview-action](https://github.com/rossjrw/pr-preview-action)
- GitBook offers a GitHub pull request preview for its Git Sync docs-as-code flow. — [GitBook docs](https://gitbook.com/docs/docs-as-code/git-sync/github-pull-request-preview)

Notebooks
- ReviewNB (GitHub App "Review Notebook App", also Bitbucket): rendered notebook diffs with cell-level comments that are posted to the GitHub PR. Vendor claims: "thousands of organizations" (JupyterCon 2023 talk, self-reported); "over 200,000 Jupyter Notebooks" reviewed (undated third-party page). GitLab is not supported "because of a GitLab API limitation" (search summary of vendor material). No 2026 figures found. — [GitHub App page](https://www.github.com/apps/review-notebook-app); [JupyterCon 2023 talk listing](https://pyvideo.org/jupytercon-2023/building-github-code-review-experience-for-jupyter-notebooks.html)
- jupyter/nbdime (notebook diff and merge, local): 2.8k stars, 197 forks, not archived. — [nbdime](https://github.com/jupyter/nbdime)
- GitHub's own notebook rich diff states that you cannot comment on lines in rich diff mode and must toggle to source diff (search summary of GitHub changelog material). — [GitHub changelog, Jupyter label](https://github.blog/changelog/label/jupyter-notebooks)
- vscode-pull-request-github #3462 "Support PR comments in notebooks": open since 2022-04-11, 36 thumbs-up, 11 comments, in Backlog; maintainer said in December 2023 it was "deferred until we decide that it's high enough priority to do". — [issue #3462](https://github.com/microsoft/vscode-pull-request-github/issues/3462)

Visual / image diffs and prose linting (adjacent)
- reg-viz/reg-suit (visual regression testing with HTML diff reports posted to PRs): 1.3k stars, 112 forks, not archived. — [reg-suit](https://github.com/reg-viz/reg-suit)
- errata-ai/vale (prose linter used in docs CI, commonly wired to PRs): 6.5k stars, 247 forks, not archived. — [vale](https://github.com/errata-ai/vale)
- reviewdog/reviewdog (posts any linter's output as PR review comments, the usual carrier for Vale or markdownlint findings): 9.8k stars, 520 forks, not archived. — [reviewdog](https://github.com/reviewdog/reviewdog)

### Inferences
- The popularity gap is the main finding: automation around docs review (Vale 6.5k, reviewdog 9.8k) and preview hosting are widely adopted, while tools for commenting on rendered output have single- or double-digit stars. Either demand is thin, or (more likely given the 2026 cluster of new tools and the VS Code issue) it is recent and unserved: several tools cite review of AI-generated markdown plans and specs as the trigger.
- Every rich-diff commenting tool has to map a rendered block back to a source line heuristically. That mapping is the hard part, and the tools admit it is imperfect; a native implementation would not have that weakness.
- Deploy previews solve "see the rendered page" but, except Netlify Drawer, not "comment where I am looking"; feedback still has to be re-located in the source diff.
- Two distinct needs are being conflated in the ecosystem: (a) rendered-view commenting for people already in the PR, and (b) access for reviewers with no GitHub account or git knowledge (DraftView, Netlify bot comments, markdown-reviewer).

### Gaps
- Install counts for Marginalia, Markdown PR Comments and every other browser extension: store pages blocked.
- No GitLab-side tool for commenting on rendered markdown in merge requests was found. That is an absence in search results, not a confirmed absence.
- No Cloudflare Pages-specific docs-review material was found.
- Whether GitHub or GitLab have a public roadmap item for rendered-view comments was left to the researchers covering the platforms' own trackers.
- ReviewNB current customer numbers and whether it is actively developed in 2026: not verified.

## 2. Refined GitHub and other review extensions and userscripts

### Takeaway
Refined GitHub (32.6k stars, released as recently as November 2026) is by far the largest evidence base: dozens of its features are small review ergonomics fixes (batch "viewed" marking, one-click review buttons, keyboard navigation, whitespace toggle, toggling resolved threads). GitHub has natively absorbed several of its most-wanted features over time. GitLab's extension ecosystem is much smaller and fragmented.

### Cited Findings

Refined GitHub
- refined-github/refined-github: 32.6k stars, 2.0k forks, 5,134 commits. Latest releases 26.11.6 (6 Nov), 26.10.26 (27 Oct), 26.10.20 (19 Oct); the page shows no year, but the version scheme and 2026 footer indicate 2026. Actively maintained. — [repo](https://github.com/refined-github/refined-github); [releases](https://github.com/refined-github/refined-github/releases)
- Chrome Web Store rating 4.8 (via search summary); user count not readable. — [StackShare comparison page (secondary)](https://stackshare.io/stackups/octotree-vs-refined-github)
- Review-related features listed in its README (verbatim descriptions), grouped by the gap they fill:
  - Tracking review progress: "Mark/unmark multiple files as 'Viewed' in the PR Files tab"; "Jumps to first non-viewed file in a PR when clicking on the progress bar"; "Dims viewed files in the PR file tree, keeping unreviewed files easy to find".
  - Faster review submission: "Simplifies the PR review form: Approve or reject reviews faster with one-click review-type buttons"; "Adds quick-review buttons to the PR sidebar".
  - Keyboard-driven review: "Adds keyboard shortcuts to cycle through PR tabs"; "j focuses the comment/file below"; whitespace toggle shortcut "d w".
  - Diff readability: "Always uses unified diffs on files where split diffs aren't useful"; "Hides diff signs"; "Makes the file header sticky when scrolling through code diffs"; "Widens the Expand diff button"; "Enables toggling file diffs by clicking on their header bar"; "Adds diff stats on PR commits".
  - Thread handling: "Enables toggling hidden comments and resolved/outdated review threads by clicking on their header bar"; "Previews hidden comments inline"; "Informs you that there are hidden comments or files when pressing Cmd-F or Ctrl-F"; "Adds a button to delete review comments in one click".
  - PR list triage: "Shows color-coded review counts in PR lists"; "Shows which PRs have conflicts in PR lists"; draft filter.
  - Context: "Adds links to view the raw version, the blame, and the history of files in PRs and commits"; "Adds links to browse the repository and linked files at the time of each comment".
  - Markdown rendering: only minor items ("GitHub renders `text in backticks` in some places but not others; this feature fills in where forgotten"). Refined GitHub has no feature for reviewing or commenting on rendered markdown diffs. — [README](https://github.com/refined-github/refined-github)
- All-time issues sorted by thumbs-up (all closed; order is the ranking, individual counts not shown): review-related entries in the top 25 are #865 "Add auto merge after tests pass button", #825 "Add support for loading all large diffs at once", #588 "Option to show whitespace characters", #1325 "Enable Auto Merging PRs when status checks are required", #7331 and #7116 "Performance issue on PRs with lots of changes", #2103 "Copy PR description to Squash and Merge commit message", #1395 "ignore specific files in PR lines count", #226 "Add collapse all files on PR - Files Changed tab", #2287 "Sorting PRs by merge date". — [issues sorted by reactions](https://github.com/refined-github/refined-github/issues?q=is%3Aissue+sort%3Areactions-%2B1-desc)
- Currently open enhancement requests (13 in total) sorted by thumbs-up; review-related ones: #9414 "Add quick-comment-resolve" (accepted), #9670 "Add revert-commit to PRs", #9595 "Enable mergeability box features on PR sidebar", #9910 "Avoid sticky header overlap when linking to comments", #5938 "compare and merge branches without PR". — [open enhancements](https://github.com/refined-github/refined-github/issues?q=is%3Aissue+is%3Aopen+label%3Aenhancement+sort%3Areactions-%2B1-desc)

Other GitHub extensions
- Octotree (ovity/octotree, "GitHub on steroids", file tree for code review and browsing): 23.3k stars, 1.8k forks. The public repo holds only "the old source code of a very limited version"; the product is proprietary. Firefox user counts seen in search snapshots: 3,100 / 2,452 / 3,338 (different snapshots, undated); Chrome listing showed 1.1K ratings, user count not readable. GitHub has shipped a native file tree in PR Files changed, which makes the core free feature redundant. — [ovity/octotree](https://github.com/ovity/octotree); [Firefox listing](https://addons.mozilla.org/en-US/firefox/addon/octotree/)
- Gitako (EnixCoda/Gitako, file tree for GitHub on Chrome, Firefox, Edge): 2.6k stars, 123 forks, 1,620 commits, not archived. Edge Add-ons: 10,000+ users; Firefox: 222 users (search snapshots, undated). — [Gitako](https://github.com/EnixCoda/Gitako); [Edge listing](https://microsoftedge.microsoft.com/addons/detail/alpoloddcggjhakjemghahlkofjekbca)
- GitHub Hovercard (Justineo/github-hovercard): 1.9k stars, 89 forks; archived by its owner on 2026-09-01 (read-only). GitHub ships native hovercards. — [github-hovercard](https://github.com/Justineo/github-hovercard)
- "Stacker - Stacked pull requests for GitHub" Chrome extension exists (not examined; no numbers read). — [Chrome Web Store](https://chrome.google.com/webstore/detail/stacker/apkgobbdndlnnelabdjdapopocfcgbhf/reviews)

GitLab extensions (store listings found by search; pages not readable, so descriptions are from search summaries)
- GitLab Commit File Tree (collapsible file tree on MR and commit diffs, marks files with comments); GitLab Review Helper (mark a file as reviewed and remember it); GitLab Unresolved Threads (shows unresolved threads on the MR list); Lab Partner for GitLab Merge Requests (dashboard of assigned MRs across repos); MRFlow (Kanban view of MRs with approval tracking); UX Enhancer for GitLab / GLab Enhancer (threads by default, dim draft MRs); Codecode Review for GitLab (multiple reviewers, review statuses, deadlines; Firefox listing reported about 7 to 10 users). — [GitLab Commit File Tree](https://chrome.google.com/webstore/detail/gitlab-commit-file-tree/dgbnbphgodpcepmhcjmmmodcmkmkfibg); [GitLab Unresolved Threads](https://chromewebstore.google.com/detail/gitlab-unresolved-threads/dhmmedpdnmhmdehopnihlpiapdgakkld?hl=en); [Lab Partner](https://chromewebstore.google.com/detail/lab-partner-for-gitlab-me/lkepfjciookjhedanolcnnclgokpkedc); [Codecode Review](https://addons.mozilla.org/en-CA/firefox/addon/codecode-gitlab-code-review/); [UX Enhancer](https://addons.mozilla.org/addon/ux-enhancer-for-gitlab/)

### Inferences
- Refined GitHub's review features cluster around four needs: knowing what is left to review, submitting reviews with fewer clicks, keyboard navigation, and dealing with hidden, resolved or outdated threads. None is a large feature; the extension exists because GitHub leaves many small review frictions unfixed.
- Refined GitHub's historic top requests (auto-merge, collapse all files, whitespace toggle, file tree via Octotree, hovercards) were later shipped natively by GitHub, so the extension ecosystem has been a reliable leading indicator of what the platform eventually builds.
- The GitLab extension list reads as a map of GitLab gaps: an MR inbox or dashboard across projects, visibility of unresolved threads from the list view, and per-file "reviewed" state that persists. All are very small projects, so demand strength cannot be inferred from them.
- No mainstream extension addresses rendered-markdown review; that need is served only by the tiny tools in section 1.

### Gaps
- Chrome Web Store user counts for Refined GitHub, Octotree, Gitako and all GitLab extensions.
- Reaction counts per Refined GitHub issue (only rank order was visible).
- Whether Refined GitHub removed specific features because GitHub shipped them (its README notes this historically, but the list was not read).
- Userscripts (Greasy Fork and similar) were not searched.

## 3. Review-focused products built on GitHub or GitLab

### Takeaway
Money and user numbers concentrate on two gaps: stacked pull requests (Graphite: $52M round, then acquired by Cursor in December 2025) and AI first-pass review (CodeRabbit: $143M Series C at a $1.5B valuation in August 2026). GitHub answered both natively (Copilot code review GA April 2025; stacked pull requests GA October 2026). The gaps still left to third parties are interdiff across force pushes with comment tracking (Reviewable), ownership rules beyond CODEOWNERS (PullApprove), and merge and reviewer automation (Mergify, gitStream).

### Cited Findings

Stacked pull requests
- Graphite: closed a $52 million round shortly before being acquired by Cursor (announced 2025-12-19, terms undisclosed); used by Shopify, Snowflake and Figma (Fortune); Cursor's blog says "hundreds of thousands of engineers" (vendor claim). Continues as a standalone product. Main selling point: stacked PRs plus a review inbox and AI review. — [TechCrunch](https://techcrunch.com/2025/12/19/cursor-continues-acquisition-spree-with-graphite-deal); [Fortune](https://fortune.com/2025/12/19/cursor-ai-coding-startup-graphite-competition-heats-up/); [Cursor blog](https://cursor.com/blog/graphite)
- Open-source stacking CLIs, all not archived: GitButler 22.1k stars (client with stacked branches and automatic restacking); Sapling 7.3k stars (Meta's source control client; ReviewStack is its stacked-PR review UI, not mentioned on the repo page read); git-branchless 4.1k; git-town 3.4k; ejoffe/spr 1.3k ("each commit its own GitHub pull request"); aviator-co/av 511. — [gitbutler](https://github.com/gitbutlerapp/gitbutler); [sapling](https://github.com/facebook/sapling); [git-branchless](https://github.com/arxanas/git-branchless); [git-town](https://github.com/git-town/git-town); [spr](https://github.com/ejoffe/spr); [av](https://github.com/aviator-co/av)
- Platform response: GitHub stacked pull requests went to private preview on 2026-04-13 (gh-stack CLI extension), public preview on 2026-07-30, and general availability on 2026-10-06; GitHub says repositories using stacks saw a 9% increase in merged code. Cross-fork stacks are not supported. — [GA changelog](https://github.blog/changelog/2026-10-06-stacked-pull-requests-generally-available); [public preview changelog](https://github.blog/changelog/2026-07-30-stacked-pull-requests-are-now-in-public-preview/); [InfoQ](https://www.infoq.com/news/2026/04/github-stacked-prs/?embedable=true); [docs](https://docs.github.com/en/pull-requests/reference/stacked-pull-requests)
- Reception of the native feature, GitHub Community discussion #201439: 51 upvotes, 505 comments and 267 replies; reactions 65 hearts, 24 thumbs-up, 24 rockets, 7 thumbs-down. Top requests in the readable part: merge or unstack part of a stack ("no ability to merge intermediate stages"), cross-repository (fork) stacks, and approvals and check status in the stack list. — [discussion #201439](https://github.com/orgs/community/discussions/201439)

AI reviewers
- CodeRabbit: $143M Series C at a $1.5B valuation announced 2026-08-12; $60M Series B at about $550M in September 2025. Sacra estimates $40M ARR in April 2026 (third-party estimate, not a company figure). — [CodeRabbit blog](https://coderabbit.ai/blog/introducing-agentic-change-management); [TechCrunch 2025](https://techcrunch.com/2025/09/16/coderabbit-raises-60m-valuing-the-2-year-old-ai-code-review-startup-at-550m/); [Sacra](https://www.sacra.com/c/coderabbit)
- PR-Agent (qodo-ai/pr-agent, now shown as The-PR-Agent/pr-agent, "The Original Open-Source PR Reviewer"): 16.9k stars, 2.3k forks. — [pr-agent](https://github.com/qodo-ai/pr-agent)
- Platform response: Copilot code review GA 2025-04-04; GitHub reported 60 million Copilot code reviews, 10x growth since launch and roughly one in five code reviews on GitHub (March 2026 post; the "one in five" detail reached me via a secondary summary). — [GitHub blog](https://github.blog/ai-and-ml/github-copilot/60-million-copilot-code-reviews-and-counting/); [GA changelog](https://github.blog/changelog/2025-04-04-copilot-code-review-now-generally-available/)

Interdiff, comment tracking, review state
- Reviewable (GitHub and GitHub Enterprise only): selling points per its docs are "Clearly shows net deltas since last time you looked, even if commits get rebased or amended", tracking "who reviewed which revision of each file", discussions with dispositions (Discussing, Satisfied, Blocking) that must resolve before a review completes, comments that map across code changes, and batched publishing. Support repo: 215 stars, 154 open issues, 3,135 commits. Free for open source (aggregator claim). — [Reviewable docs](https://docs.reviewable.io/); [Reviewable/Reviewable](https://github.com/Reviewable/Reviewable)
- CodeApprove: its founder described it on Hacker News as built after using Google's Critique, ranking Critique best, Gerrit next for reviewers, and GitHub good for authors but weaker for reviewers and teams. Current operating status not confirmed (only a 2026 test PR in its meta repo was found). — [HN comment](https://news.ycombinator.com/item?id=41507798); [codeapprove/meta PR](https://github.com/codeapprove/meta/pull/23)
- Platform response on a related long-standing ask: commenting on unchanged lines of a changed file arrived in the new Files changed page (public preview, 2025-09-25) and on GitHub Mobile (2026-02-03); the API was still not generally available to integrators in September 2026 per the VS Code extension maintainer. — [changelog 2025-09-25](https://github.blog/changelog/2025-09-25-pull-request-files-changed-public-preview-now-supports-commenting-on-unchanged-lines/); [mobile changelog](https://github.blog/changelog/2026-02-03-github-mobile-comment-on-unchanged-lines-in-pull-request-files); [vscode issue #3305](https://github.com/microsoft/vscode-pull-request-github/issues/3305)

Rules, routing and merge automation
- PullApprove (CODEOWNERS alternative: reviewer rules and groups): active; site copyright 2016-2026, PyPI release dated 2026-10-29. — [pullapprove.com](https://www.pullapprove.com/); [PyPI](https://pypi.org/project/pullapprove/5.19.1/)
- Mergify (merge queue and PR automation): community tracker repo 340 stars, 94 forks. GitHub ships a native merge queue. — [Mergifyio/mergify](https://github.com/Mergifyio/mergify)
- gitStream by LinearB (YAML rules to auto-assign reviewers, label and auto-merge PRs): 344 stars, 44 forks, 2,129 commits. — [linear-b/gitstream](https://github.com/linear-b/gitstream)
- Axolo (Slack channel per PR): listed as a current product on G2's 2026 pages; nothing else verified. — [G2](https://www.g2.com/products/pullapprove/competitors/alternatives)

Terminal and editor clients
- pwntester/octo.nvim (review GitHub PRs inside Neovim): 3.4k stars, 252 forks, not archived. — [octo.nvim](https://github.com/pwntester/octo.nvim)

### Inferences
- Mapping of gap to tool: stacked or dependent changes (Graphite, GitButler, Sapling, spr, git-branchless, av; now native on GitHub); first-pass automated review (CodeRabbit, PR-Agent; now native as Copilot review); what changed since I last looked, across rebases (Reviewable, CodeApprove; still not native on GitHub, where GitLab has merge request versions); per-file per-revision reviewed state and blocking dispositions (Reviewable; partly native); reviewer routing beyond CODEOWNERS (PullApprove, gitStream); merge queue (Mergify, Aviator; native on GitHub); notifications and inbox (Axolo, Graphite, GitLab extensions).
- Funding size tracks the two gaps GitHub then closed natively within about a year; the remaining unserved gap with a dedicated commercial product but no native answer is interdiff with comment tracking.
- None of these products markets rendered-document or markdown review as a selling point. The commercial review layer ignores docs review entirely.

### Gaps
- GitContext: nothing found; status unknown.
- Gerrit and Phabricator/Phorge maintenance status and adoption numbers in 2026: not researched successfully (no results); they appear here only as the comparison point users cite.
- Aviator, Axolo, LinearB: no funding or user numbers read.
- Greptile and Qodo funding, CodeRabbit repository or developer counts: not found.
- ReviewStack's current status: not confirmed.
- Whether GitLab has shipped native stacked diffs to GA (it has a CLI `glab stack` feature): not checked here, left to platform researchers.

## 4. Editor-side review: VS Code GitHub Pull Requests and GitLab Workflow

### Takeaway
In both editor extensions the top review requests are capabilities the web UI already has or lacks at the platform level: on GitHub, commenting outside the diff hunk (91 thumbs-up, blocked on GitHub's API since 2022) and notebook comments; on GitLab, batching comments into a review (58 upvotes, open since January 2022) and approving a merge request from the editor. Commenting in markdown preview is a newer request that climbed quickly in 2026.

### Cited Findings

microsoft/vscode-pull-request-github (2.6k stars, 827 forks, 237 open issues)
- Open issues sorted by thumbs-up, review-related, in rank order: #3305 "Allow commenting on lines not changed in a PR"; #3462 "Support PR comments in notebooks"; #4315 "Commit wise reviews"; #5786 "Allow multiple comments on a single line"; #8607 "Ability to add comments in Markdown Preview Mode"; #5092 "Option to not close file marked as viewed via keybinding"; #601 "Reply to comments on Description page"; #802 "Deal with a force-pushed PR branch"; #5382 "Markdown preview support"; #5752 "Allow searching on only the content of the PR"; #505 "Ability to filter PR commits by commit-hash range"; #3263 "Same markdown writing experience as GH". — [issue list](https://github.com/microsoft/vscode-pull-request-github/issues?q=is%3Aissue+is%3Aopen+sort%3Areactions-%2B1-desc); [repo](https://github.com/microsoft/vscode-pull-request-github)
- #3305: 91 thumbs-up, 8 hearts, 7 rockets, 17 comments, open since 2022-02-09. Maintainer called it a GitHub limitation in 2022; in 2025-2026 said GitHub "had most of the work in place and needed to finalize the API"; in September 2026 still waiting on GitHub to release the API; a user asked for an update on 2026-12-02. — [issue #3305](https://github.com/microsoft/vscode-pull-request-github/issues/3305)
- #3462 notebooks: 36 thumbs-up, 11 comments, Backlog. — [issue #3462](https://github.com/microsoft/vscode-pull-request-github/issues/3462)
- #4315 "Commit wise reviews": 29 thumbs-up, open since 2022-12-11, milestone "On Deck"; asks for per-commit viewing and commenting with the working tree checked out at that commit; a commenter adds that stacked PRs can make an unreviewed parent appear merged. — [issue #4315](https://github.com/microsoft/vscode-pull-request-github/issues/4315)
- #8607 markdown preview comments: 15 thumbs-up, opened 2026-03-20. — [issue #8607](https://github.com/microsoft/vscode-pull-request-github/issues/8607)
- #802 force-pushed PR branch: 10 thumbs-up, open since 2019-01-09; maintainer said in January 2025 it is "better treated as a bug". — [issue #802](https://github.com/microsoft/vscode-pull-request-github/issues/802)
- #5382 markdown preview for comments and descriptions: 9 thumbs-up. — [issue #5382](https://github.com/microsoft/vscode-pull-request-github/issues/5382)

gitlab-org/gitlab-vscode-extension (open issues by popularity, from the GitLab API)
- #526 "Add ability to 'start review', to enter review mode and submit comments in a batch": 58 upvotes, 45 notes, opened 2022-01-14, labelled blocked and ready for development.
- #475 "Add ability to approve a MR": 17 upvotes, 14 notes, opened 2021-10-14, in review. Duplicate-style request #1965 "Add MR Approval Option": 9 upvotes (2025-05-13).
- #525 "Clicking on files in MR sidebar opens them in read only mode": 14 upvotes.
- #725 "Suggest code changes as a reviewer in VS Code and submit them to the MR": 10 upvotes, 14 notes.
- #989 "Provide a way to 'check' viewed files in VSCode": 9 upvotes; #1638 "Be able to mark as Viewed when checking a Merge request": 7 upvotes.
- #1034 "Basic Review Features missing": 8 upvotes.
- #570 "work with unresolved comments only during reviewing merge requests": 7 upvotes.
- #1036 "Supporting comments outside of MR edited files": 5 upvotes.
- Non-review items rank between these (CI config validation 32 upvotes; pipelines 14; several Duo opt-out requests at 5 to 7). — [GitLab API, issues by popularity](https://gitlab.com/api/v4/projects/gitlab-org%2Fgitlab-vscode-extension/issues?state=opened&order_by=popularity&sort=desc&per_page=30)

### Inferences
- The GitHub extension is bottlenecked by GitHub's API: its top request shipped in the web UI in 2025 but cannot be offered in the editor more than a year later. That is evidence of a second-order demand: feature parity in the API for review features.
- GitLab's editor extension trails its web UI on basics (batch review, approve, suggestions, viewed state), and those four together account for most of the review-related upvotes.
- Requests common to both trackers: comment outside changed lines or files, persistent "viewed" state, and focus on unresolved threads.
- Markdown-preview commenting reached 15 thumbs-up in nine months, against 29 in four years for per-commit review, so its rate of accumulation is comparatively high. This is an inference from two data points, not a measured trend.

### Gaps
- VS Code Marketplace install counts for both extensions (marketplace blocked).
- Only 25 GitHub issues and 25 GitLab issues were read; reaction counts were read for six GitHub issues only.
- Closed (already shipped) requests were not ranked.

## 5. Public critiques: most-discussed posts and threads

### Takeaway
Across a decade of blog posts and Hacker News threads the same three complaints recur: (1) GitHub cannot show cleanly what changed between review rounds, especially after a force push or rebase, and comments get detached or marked outdated; (2) the pull request reviews a branch's cumulative diff rather than individual commits, which makes dependent (stacked) changes painful; (3) large reviews are slow and hard to navigate, a point made about both GitHub and GitLab. Point and comment counts for the threads could not be read in this environment.

### Cited Findings

Essays (primary critiques; read via search summaries, not full text)
- Gregory Szorc, "Problems with Pull Requests and How to Fix Them" (2020-01-07): review comments lose context when force pushes occur; proper per-commit review would need comments bucketed by commit, which he calls a daunting interface change. — [gregoryszorc.com](https://gregoryszorc.com/blog/2020/01/07/problems-with-pull-requests-and-how-to-fix-them/)
- Jackson Gabbard, "Stacked Diffs Versus Pull Requests" (2018, jg.gg), discussed on Hacker News twice (items 18119570 and 26922633). — [HN 2018](https://news.ycombinator.com/item?id=18119570); [HN 2021 repost](https://news.ycombinator.com/item?id=26922633)
- bitsnbites.eu, "GitHub pull request != code review": after a history rewrite you cannot see whether there are additional changes; line comments on old commits are dropped from the pull request. — [bitsnbites.eu](https://www.bitsnbites.eu/github-pull-request-code-review/)
- Matt Hall, "Software I Love: Gerrit": GitHub's "See changes" link after a force push is "very hit and miss", often a 404-style page. — [mattjhall.co.uk](https://mattjhall.co.uk/posts/software-i-love-gerrit.html)
- Adam Spiers, "Why and how to correctly amend GitHub pull requests" (2015): after a force push "you basically have to always review the full change again". — [blog.adamspiers.org](https://blog.adamspiers.org/2015/03/24/why-and-how-to-correctly-amend-github-pull-requests/)
- "I Forgot How Much I Don't Like Pull Requests" (2018). — [draconianoverlord.com](https://www.draconianoverlord.com/2018/06/27/i-forgot-how-much-i-dont-like-pull-requests.html/)

Hacker News threads (secondary commentary; quotes are from search summaries of individual comments)
- "Some of us like 'interdiff' code review" (September 2024, item 41505266): "This is called 'stacked diffs' and it's a good workflow; the issue is that it's annoying to use on GitHub without tooling"; a commenter argues GitHub's data model attaches comments to the cumulative diff rather than to individual patches. — [HN thread](https://news.ycombinator.com/item?id=41505266); [comment](https://news.ycombinator.com/item?id=41510581)
- "GitHub Stacked PRs" (2026, item 47757495): commenters judged GitHub's version weaker than Phabricator and Gerrit, where a commit and a review unit are 1:1; one said code review on GitHub "feels like a bad afterthought"; another that GitHub cannot show the diff between review rounds while Gerrit can. — [HN thread](https://news.ycombinator.com/item?id=47757495); [comment](https://news.ycombinator.com/item?id=47757695)
- "A study of Google's code review tooling (Critique)" (item 38518473): GitHub's PR flow "breaks down for anything non-trivial"; one commenter said GitLab had pulled ahead of GitHub on review. — [HN thread](https://news.ycombinator.com/item?id=38518473)
- "Code review can be better" (2025, item 44967469): complaints that the GitHub review UI is painfully slow. — [HN thread](https://news.ycombinator.com/item?id=44967469)
- "Modern code review tools (2022)" (item 32184714) and "Abandoning Gitflow and GitHub in favour of Gerrit" (item 11429915): Gerrit praised because "you don't lose reviews or comments when you push to a branch under review". — [HN 32184714](https://news.ycombinator.com/item?id=32184714); [HN 11429915](https://news.ycombinator.com/item?id=11429915)
- GitLab-specific: a 2020 commenter called GitLab's code review tooling "so poor" they considered switching; another reported 10+ seconds to load a merge request versus under a second on GitHub; a GitLab issue titled "Code review functionality is crippled" (#14849) argued that showing all changes at once does not scale and asked for a per-file review list; GitLab issue #267920 tracks slow Changes-view performance. — [HN comment](https://news.ycombinator.com/item?id=23164269); [gitlab-foss #14849](https://gitlab.com/gitlab-org/gitlab-foss/-/issues/14849); [gitlab #267920](https://gitlab.com/gitlab-org/gitlab/-/issues/267920)

### Inferences
- The two or three complaints repeated most often: no reliable interdiff across force pushes (with comments lost or outdated); branch-level rather than commit-level review, hence the stacked-diff tooling; and performance or navigation on large changes. A fourth, lesser theme is notification noise and comment batching.
- Gerrit's patch-set model is the reference design critics want; Google's Critique is cited as the best experience. GitLab is more often criticised for speed than for its review model (it already has MR versions).
- GitHub's 2026 stacked PR launch addresses complaint two only partially, judging by the community discussion's top requests (partial merges, forks).
- None of the widely discussed critiques found is about markdown or docs review; that complaint lives in the docs-as-code community (section 6) and in small tool READMEs, not in the mainstream developer critique.

### Gaps
- Points and comment counts for every Hacker News thread: news.ycombinator.com and hn.algolia.com were blocked, and search summaries did not include them. These need a direct lookup (item IDs are given above).
- Reddit (r/programming, r/github, r/gitlab, r/technicalwriting) and Lobsters: no threads could be found or read.
- The essays were not read in full (hosts blocked); quotes are from search-result summaries and should be re-checked before quoting in a final report.

## 6. Docs-as-code community view

### Takeaway
Technical writers consistently say a raw markdown diff is the wrong surface for docs review, and the standard advice is a rendered preview link posted on every pull request plus automated linting. Their requests centre on rendered review, access for non-technical reviewers without git knowledge, and avoiding a Google Docs round trip. Almost all of the available material is vendor or practitioner blog content; no primary Write the Docs page could be read.

### Cited Findings
- Write the Docs defines docs-as-code as writing documentation "with the same tools as code", including code review and automated tests (quoted via a secondary blog; the guide itself was not readable). — [thisisimportant.net](https://thisisimportant.net/posts/docs-as-code-broken-promise/)
- Sarah Moir, "Docs as code is a broken promise": argues the approach does not deliver and may cause more problems than it solves. Tom Johnson's response (I'd Rather Be Writing) still prefers docs-as-code but agrees Git is "far too complex" to be practical for writers of varying technical levels. — [thisisimportant.net](https://thisisimportant.net/posts/docs-as-code-broken-promise/); [idratherbewriting.com](https://idratherbewriting.com/blog/thoughts-on-docs-as-code-promise)
- Practitioner view on previews: a rendered preview changes review from reading diffs, "where nobody can judge a table, a callout, or a code block's line breaks", to reading the page as a reader will; advice is to post the preview URL as a PR comment or check and make it the most prominent item. — [Joan Ayebola blog](https://joanayebola.vercel.app/blog/docs-as-code-ci/)
- Vendor framing of the same pain: reviewing docs from source without a staged version produces "confused comments"; some teams collect feedback in a Google Doc and manually apply it back to markdown, which writers find slow and error-prone. (Vendor blogs: Fern, Mintlify, DraftView.) — [Fern](https://buildwithfern.com/post/docs-as-code); [Mintlify](https://www.mintlify.com/library/what-is-docs-as-code); [DraftView](https://www.draftview.app/docs-as-code-reviews)
- Contributor barrier: a product manager or support lead "may balk at cloning a repo, writing Markdown, and opening a pull request" (vendor content, Slite). — [Slite](https://slite.com/learn/docs-as-code)
- Limits of PR review for docs: git workflows cannot flag an untouched page that should have changed too. — [The Content Wrangler](https://www.thecontentwrangler.com/p/why-your-docs-as-code-toolchain-is)
- Defence of PR review for docs: reviewers see the code change and the docs change in the same context, can comment inline and block the merge. — [Sourcegraph blog](https://sourcegraph.com/blog/documentation-as-code)
- A vendor-hosted case study claims a 60% cut in doc review time after moving to docs-as-code with rendered previews; unverified. — [Darlo Technical Writing](https://darlotechnicalwriting.com/blog/case-study-on-documentation-enhancing-productivity-and-collaboration)
- Kubernetes documents a formal PR-based docs review process, an example of a large project reviewing docs entirely in pull requests. — [kubernetes.io](https://kubernetes.io/docs/contribute/review/_print)

### Inferences
- What writers ask for, in order of how often it appears: (1) a rendered preview for every PR; (2) the ability to comment on what they see rather than on source lines; (3) reviewer access without a GitHub account or git skills; (4) suggestions that non-technical reviewers can make and authors can apply in one click.
- Item 1 is well served by third parties (section 1). Items 2 to 4 are served only by Netlify Drawer and by very small or new tools, which matches the low-popularity finding in section 1.
- The docs community's strongest criticism is aimed at git and pipeline complexity in general, not specifically at the PR review UI; review of rendered output is one symptom within that broader complaint.

### Gaps
- No primary Write the Docs guide, conference talk or Slack discussion could be read (writethedocs.org blocked); a talk on an AWS team's docs-as-code migration (Marcia Riefer Johnston and Dave May) was mentioned by a secondary blog but not verified.
- r/technicalwriting threads: none found or readable.
- No survey data quantifying how many docs teams review in pull requests versus elsewhere was found.
