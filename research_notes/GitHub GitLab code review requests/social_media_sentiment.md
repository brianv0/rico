# Social media sentiment on code review and document review (June 2025 to December 2026)

Notes written 2026-12-05.

**Read this first: what could and could not be read.** This matters more than anything else in the file.

| Network | Result |
|---|---|
| Bluesky (`public.api.bsky.app`, `api.bsky.app`, `bsky.app`) | NOT readable. curl: proxy CONNECT 403 (policy denial). WebFetch: host not in the session's allowed network domains. Web search with `site:bsky.app` and `"bsky.app/profile"` returned zero relevant posts (one unrelated Hank Green post about a merge conflict). |
| Mastodon / fediverse (`mastodon.social`, `hachyderm.io`) | NOT readable. Same proxy denial; web search returned no fediverse posts. |
| dev.to API | NOT readable directly (same denial). dev.to article titles and URLs did surface through web search, with no reaction counts. |
| X (Twitter) | Web search only. Four individual post URLs surfaced; one with a view count, none with like/repost counts. |
| LinkedIn | Web search only. One relevant personal post surfaced as a result title; no text or counts readable. |
| Hacker News, GitHub Community discussions, GitLab issues, Product Hunt | Surfaced through web search only (snippets). Used as a substitute "heartbeat". They are not the networks that were asked for. |
| WebFetch of any article page (infoq.com, newsletter.pragmaticengineer.com) | Failed: domain safety check rate-limited. No article page was opened in full. |
| GitHub API (`gh`) for community discussions and repo star counts | Refused: GraphQL unavailable in this session; REST access to those repos not enabled. |

Consequences for the report writer:

- **No post in this file was read on its original page.** Every quote below is text relayed by the search tool's summary of a result. Treat quotes as "as relayed by search snippet", and check the linked page before printing any of them as verbatim.
- **Engagement numbers (likes, reposts, replies) are missing for almost every item.** The brief asked for them; they could not be read. The few numbers given are exactly as the search tool reported them, and several conflict between sources (noted inline).
- **The primary deliverable (most-engaged Bluesky and Mastodon posts) was not achievable.** Nothing here measures frequency or engagement on those networks. Theme rankings below are counts of items that surfaced in about 25 web searches, which reflects search-engine indexing and not social volume. All items are anecdote.
- To do the task as specified, `public.api.bsky.app`, `mastodon.social`, `hachyderm.io`, `fosstodon.org` and `dev.to` would need to be allowed in the session's network settings.

## What are the recurring complaints about GitHub PR review, and about GitLab MR review?

### Takeaway
From what surfaced (forums, HN, press, not the social networks requested), the two loudest GitHub complaint clusters are the flood of AI-generated PRs with review as the new bottleneck, and the performance and comment-visibility problems of the Files changed page; GitLab complaints that surfaced are about slow, collapsed diffs on large MRs, and all come from GitLab's own trackers and forum, with no social posts found.

### Cited Findings

**Flood of AI-generated PRs / review as bottleneck (most items surfaced; dated Feb to Nov 2026)**
- The Register, 2026-02-03: GitHub asked its community how to manage "AI slop"; options discussed included letting maintainers disable pull requests entirely or restrict them to collaborators. — [The Register](https://www.theregister.com/2026/02/03/github_kill_switch_pull_requests_ai)
- The discussion was opened by GitHub product manager Camilla Moraes, described by one outlet as acknowledging that AI-generated contributions are creating a crisis for maintainers (paraphrase, her post was not read). — [Open Source For You](https://www.opensourceforu.com/2026/02/github-weighs-pull-request-kill-switch-as-ai-slop-floods-open-source/)
- One blog says GitHub shipped two settings on 2026-02-14: disable PRs entirely, or restrict to collaborators. A later vendor article (dated 2026-06-18) describes a cap on concurrent open PRs from outside contributors. Dates not confirmed against GitHub's changelog. — [Julien Danjou](https://julien.danjou.info/blog/github-is-thinking-about-killing-pull-requests/); [CodeRabbit blog](https://www.coderabbit.ai/blog/github-gives-maintainers-a-throttle-for-the-ai-pull-request)
- Pushback relayed in coverage: maintainers have no way to distinguish an "AI-generated typo fix from a new contributor" from an "AI-generated rewrite of my auth system by someone who doesn't understand it." (commenter unnamed in snippet). — [Julien Danjou](https://julien.danjou.info/blog/github-is-thinking-about-killing-pull-requests/)
- Rémi Verschelde (Godot), reported 2026-02-18: AI slop PRs "are becoming increasingly draining and demoralizing for Godot maintainers." — [The Register](https://www.theregister.com/2026/02/18/godot_maintainers_struggle_with_draining/)
- tldraw's founder began auto-closing all external pull requests in January 2026 (as relayed by a dev.to post). — [dev.to / pickuma](https://dev.to/pickuma/why-open-source-maintainers-are-rejecting-ai-generated-pull-requests-12ac)
- dev.to has a visible run of "review is the bottleneck" articles in 2026; at least nine distinct titles surfaced in one search (for example "The new bottleneck: Code Reviews", "10x PRs, 1x reviewers", "AI slop PRs are ruining code review for everyone"). Several are from one vendor account (code-board). No reaction counts could be read. — [dev.to / carstenbehrens](https://dev.to/carstenbehrens/the-new-bottleneck-code-reviews-18k3); [dev.to / max_quimby](https://dev.to/max_quimby/10x-prs-1x-reviewers-the-code-quality-bottleneck-166o); [dev.to / adioof](https://dev.to/adioof/ai-slop-prs-are-ruining-code-review-for-everyone-56ip)
- GitHub Octoverse 2026, as relayed by a secondary article: by September more than 40% of pull requests on GitHub started with an agent's first draft. Not checked against the Octoverse report. — [AI Eating the World](https://www.aieatingtheworld.com/articles/ai-coding-agents-github-octoverse-2026)
- Vendor and vendor-sponsored figures circulating in these posts (treat with caution, originals not read): AI-generated PRs wait 4.6x longer before a reviewer opens them; 45% of organisations name code review the biggest delivery bottleneck; seven in 10 engineers say they don't fully understand the AI-generated code they approve. The 4.6x figure is attributed to Opsera in one summary and to LinearB in another. — [SD Times](https://sdtimes.com/coderabbit-survey-finds-most-engineers-dont-fully-understand-the-ai-generated-code-they-approve/); [The New Stack](https://thenewstack.io/ai-code-review-burnout/)
- One LinkedIn personal post surfaced only as a title: PR fatigue is becoming the new bottleneck. Text, date and counts not readable. — [LinkedIn profile result](https://ca.linkedin.com/in/zhiminn)

**AI review noise**
- A dev.to author calls the added bot layer "double review fatigue": maintainers handle both AI-generated PRs and AI-generated review comments. — [dev.to / harsh2644](https://dev.to/harsh2644/ai-is-quietly-destroying-code-review-and-nobody-is-stopping-it-309p/comments)
- Pragmatic Engineer (Gergely Orosz) reports that noise is a big problem with AI code reviews and that WeTravel decided not to use AI for code reviews because of the noise. Article date not read. — [Pragmatic Engineer](https://newsletter.pragmaticengineer.com/p/what-is-happening-with-code-reviews)

**Files changed page: performance, missing or hidden comments (dated June 2025 to Feb 2026)**
- Timeline from GitHub's changelog: new Files changed experience in public preview 2025-06-26; on by default from 2026-01-22, with opt-out to classic still available. — [GitHub changelog 2025-06-26](https://github.blog/changelog/2025-06-26-improved-pull-request-files-changed-experience-now-in-public-preview/); [GitHub changelog 2026-01-22](https://github.blog/changelog/2026-01-22-improved-pull-request-files-changed-page-on-by-default/)
- GitHub's feedback thread (Discussion #163932), individual commenters, dates not read: "the performance on PRs with dozen of changed files is quite bad"; hidden comments "don't appear in Overview at all" and there is no way to "Show Comment" for hidden comments on the Files Changed tab; comment URLs "are not working on the new experience if the PR is really big". — [GitHub Community #163932](https://github.com/orgs/community/discussions/163932)
- The 2026-01-22 changelog itself lists fixes for bugs where users could not add, edit, delete, reply to, or jump to comments and outdated threads during an active review. — [GitHub changelog 2026-01-22](https://github.blog/changelog/2026-01-22-improved-pull-request-files-changed-page-on-by-default/)
- Hacker News thread titled "GitHub code review is nigh unusable" (item id suggests about October 2025; points not read). Poster: "there is simply no way to see my comments alongside the code that they are referring to." — [Hacker News 45616690](https://news.ycombinator.com/item?id=45616690)
- A single anonymous commenter on another HN thread called the code review frontend "unbelievably buggy and slow". — [HN mirror](https://hn.nuxt.dev/item/47939579)
- Product Hunt thread: "a few say the slow PR page is the bigger problem" (relative to agent-era PR volume). — [Product Hunt](https://www.producthunt.com/posts/github-sponsors)
- GitHub's counter-claim: large PRs in the new experience respond up to 67% faster to clicking, typing and scrolling (GitHub's own early data). — [GitHub changelog 2026-02-05](https://github.blog/changelog/2026-02-05-improved-pull-request-files-changed-february-5-updates/)

**New PR Overview page (most recent: November 2026)**
- Opt-in public preview launched 2026-11-05; improvements post 2026-11-19. — [GitHub changelog 2026-11-05](https://github.blog/changelog/2026-11-05-new-pull-request-overview-page-in-public-preview/); [GitHub changelog 2026-11-19](https://github.blog/changelog/2026-11-19-improvements-on-the-pull-request-overview-in-public-preview/)
- Community discussion #212186 complaints: close button at the bottom of the page, notifications section missing, comments harder to notice; some users said they liked it. — [GitHub Community #212186](https://github.com/orgs/community/discussions/212186)
- HN thread: split. One commenter prefers Graphite's review page organisation; another says conflicts are shown no more clearly and the "Resolve conflicts" button does nothing in the web UI; another says PR review "is by and large going away everywhere I talk to". Points and comment count not readable. — [Hacker News 50408931](https://news.ycombinator.com/item?id=50408931)

**Reliability and lost work (April 2026)**
- GitHub apologised in late April 2026 for a merge queue bug that reverted changes from previously merged PRs. Gergely Orosz reported PRs disappearing for many users; GitHub's CPO said no PR data was lost. — [The Register 2026-04-29](https://www.theregister.com/2026/04/29/github_says_sorry_and_says/)
- IncidentHub tracked 257 GitHub incidents, 48 major, between May 2025 and April 2026. — [LeadDev](https://leaddev.com/software-quality/whats-gone-wrong-at-github)

**Other GitHub items**
- Charlie Marsh on X (status id suggests about August 2025): "One of the most uncanny experiences on GitHub is when a total rando approves your PR. It's kind of bizarre that anyone can approve any PR (?)." Counts not read. — [X / charliermarsh](https://x.com/charliermarsh/status/1957577071288274987)
- Agent workflows: no API or CLI way to re-request review from a reviewer who has already reviewed (Discussion #186152). — [GitHub Community #186152](https://github.com/orgs/community/discussions/186152)

**GitLab MR review**
- No social media posts about GitLab MR review were found on any network.
- GitLab tracker and forum complaints (mostly older than the window): MR UI slowness and long diffs being collapsed; large MRs not showing all file diffs, forcing the reviewer to open them one by one. — [GitLab issue 239089](https://gitlab.com/gitlab-org/gitlab/-/issues/239089); [GitLab forum](https://forum.gitlab.com/t/merge-request-nav-unresponsive/69199)
- GitLab's response is "Rapid Diffs" (progressive, streamed diff loading on the Changes tab), with a feedback issue open; 19.6 release notes say even small MRs previously waited for the first diff to load. No reaction to it was found. — [GitLab feedback issue 596236](https://gitlab.com/gitlab-org/gitlab/-/issues/596236); [GitLab 19.6 release notes (ja)](https://docs.gitlab.com/ja-jp/releases/19/gitlab-19-6-released/)

### Inferences
- Theme frequency in what surfaced (search-result counts, not social volume): AI PR flood and review bottleneck (most items, Feb to Nov 2026) > Files changed performance and comment visibility (June 2025 to Feb 2026) > new Overview page layout (Nov 2026, most recent) > AI review noise > reliability (April 2026) > stacked PRs (now mostly praise, see below).
- Most recent complaint themes: the Overview page preview (Nov 2026) and the continuing AI-PR volume discussion.
- "Lost comments" appears as hidden or unreachable comments on large PRs in the new Files changed view, and as a GitHub-acknowledged bug class, not as data loss.
- GitLab is close to absent from the public conversation that surfaced; this may reflect search indexing as much as real silence.

### Gaps
- No Bluesky or Mastodon posts read; no like/repost/reply counts for anything. The "most-engaged posts" list requested could not be produced.
- Dates and authors of individual comments inside GitHub Community discussions and HN threads were not readable.
- No evidence found either way on GitLab Duo review noise.

## Is anyone asking for commenting on rendered markdown, Google-Docs-style review of files in git, or a better way to review long markdown plans and specs written by coding agents?

### Takeaway
Yes, the request exists and is concrete: there are GitHub Community feature requests for inline comments on the rich diff, and at least seven independent open-source tools built in 2026 to review agent-written markdown plans with inline comments. No social posts asking for it could be read, so demand is shown by threads and tools, not by engagement numbers.

### Cited Findings
- GitHub Community Discussion #186730, "Commenting on and viewing formatted markdown in Pull Request": asks for inline comments on the rich diff, mapped back to source lines. Quote as relayed: the rich diff toggle exists, "which is great for seeing what changed — but we can't leave inline comments on the rendered view." Date and upvotes not read (discussion number places it in early 2026). — [GitHub Community #186730](https://github.com/orgs/community/discussions/186730)
- Discussion #203750 asks for a user setting to open the rich/rendered diff by default for supported file types; says the per-file choice is not remembered across files or PRs. — [GitHub Community #203750](https://github.com/orgs/community/discussions/203750)
- Discussion #160981, "Inline Comments Don't Show On Rich Diff View": comments on markdown in the source diff do not appear in the rich diff; a reply attributes this to comments being tied to source line numbers, which the rich diff "doesn't always preserve 1:1". — [GitHub Community #160981](https://github.com/orgs/community/discussions/160981)
- Older precedent (2022): Discussion #16289 asked for a raw/preview toggle for markdown in PRs, citing tables and images. — [GitHub Community #16289](https://github.com/orgs/community/discussions/16289)
- Workarounds: a browser extension, "Rich Diff Comments", adds inline comments on rendered markdown in GitHub PR rich diffs, with releases through late 2026; a PR to the VS Code GitHub Pull Requests extension adds PR comments to the markdown preview. — [chienyuanchang/rich-diff-comments](https://github.com/chienyuanchang/rich-diff-comments/pull/10); [microsoft/vscode-pull-request-github PR 9074](https://github.com/microsoft/vscode-pull-request-github/pull/9074)
- A request for a rendered markdown diff in the t3code PR review tool was closed as not planned. — [pingdotgg/t3code issue 41078](https://github.com/pingdotgg/t3code/issues/41078)
- Tools built to review agent-written plans and specs with inline comments on markdown (features self-reported in READMEs): plan-review, mdreview ("PR-style browser review for markdown docs, built for AI coding agent workflows"), markdown-review ("Tool for reviewing markdown files generated by agents and providing feedback"), Crit, Plannotator, Schalk Neethling's Refined Plan Mode (comments on source lines, not rendered), and Command Code's built-in plan reader. — [plan-review](https://github.com/shyamalaravind/plan-review); [mdreview](https://github.com/zzn01/mdreview); [markdown-review](https://github.com/Krelborn/markdown-review); [crit.md](https://crit.md/); [Plannotator](https://github.com/backnotprop/plannotator); [Schalk Neethling](https://schalkneethling.com/posts/refined-plan-mode-reviewing-ai-coding-plans-like-pull-requests/); [Command Code docs](https://commandcode.ai/docs/plan-mode)
- HN "Plan mode is dead" thread (September 2026): commenters describe having the agent write a plan.md file and reviewing it; one reviews with plannotator and iterates; one says "You can just tell it to write out a plan.md file. I greatly prefer this"; a defender notes plan mode leaves no audit trail of plans and decisions by default. Thread size conflicts between sources: 149 points/151 comments, 483/432, and 539/471 are all reported (likely different snapshots). — [Hacker News 49840054](https://news.ycombinator.com/item?id=49840054); [HN comment 49851138](https://news.ycombinator.com/item?id=49851138)
- Counter-current, same thread: the post's argument is that long human-approved plans are less needed as models improve; a Claude Code team member replied "I broadly agree with the author's point". An X post by @vikingmute (Chinese) relays the same view. — [HN comment 49850929](https://news.ycombinator.com/item?id=49850929); [X / vikingmute](https://x.com/vikingmute/status/2103839213787730416)
- Docs-as-code friction for non-engineer reviewers is a long-standing complaint (sources older or vendor-authored): some docs-like-code processes "exclude too many people in non-engineer roles who would otherwise contribute to the review". — [Fern](https://buildwithfern.com/post/visual-editors-technical-documentation); [Grab engineering](https://engineering.grab.com/facilitating-docs-as-code-with-markdown)

### Inferences
- The shared pattern across the seven tools is: render the markdown, comment on a line or passage, send structured feedback back to the agent. All are local or agent-loop tools; none that surfaced offers multi-person, Google-Docs-style review of files in a git host.
- The demand signal for commenting on rendered markdown inside GitHub is real but small in what could be seen: three community threads and one browser extension.
- There is a live disagreement about whether plan review will remain a step at all (September 2026 thread), which is a risk to weigh against the tool-building activity.

### Gaps
- No post was found that literally asks for "Google Docs style" commenting on files in git. Not searched exhaustively.
- Upvote and comment counts on the three GitHub discussions could not be read.
- No technical-writer voices from Write the Docs or the fediverse dated 2025 to 2026 were found.

## Which review tools (code or docs) are people praising or announcing, and what reaction did they get?

### Takeaway
GitHub's native stacked PRs drew the clearest praise of anything found (private preview April 2026, public preview 30 July 2026, GA 6 October 2026); Plannotator is the standout plan-review tool by GitHub stars; Graphite is still cited by individuals as better organised than GitHub.

### Cited Findings
- Stacked PRs timeline: private preview 2026-04-13 with waitlist; public preview 2026-07-30; GA changelog 2026-10-06. — [The Register 2026-04-14](https://www.theregister.com/2026/04/14/github_stacked_prs/); [GitHub changelog 2026-07-30](https://github.blog/changelog/2026-07-30-stacked-pull-requests-are-now-in-public-preview/); [GitHub changelog 2026-10-06](https://github.blog/changelog/2026-10-06-stacked-pull-requests-generally-available)
- John Resig (@jeresig) on X, timestamp read as 2:05 PM, 21 Jul 2026, about 31K views (likes not read): "The new Github Stacked PRs preview is incredible. Landing 5 stacked PRs directly to a merge queue all at once! A+++! This removes so much friction (and the gh cli tools + agent skill help a ton)". — [X / jeresig](https://x.com/jeresig/status/2079568475157049485)
- Charlie Marsh (@charliermarsh) on X, around the 30 July 2026 launch: "Pulling out my GitHub apology card on this one. Happy stacks day." Counts not read. — [X / charliermarsh](https://x.com/charliermarsh/status/2082929502632423437)
- Charlie Marsh, quoted in GitHub's own GA changelog (a vendor-selected testimonial, not a social post): "It took one merge with GitHub's Stacked PRs for me to conclude that it's amazing." — [GitHub changelog 2026-10-06](https://github.blog/changelog/2026-10-06-stacked-pull-requests-generally-available)
- @github on X announced "Stacked PRs now on GitHub". Counts not read. — [X / github](https://x.com/github/status/2082894271653306445)
- InfoQ called community reaction to the April preview mixed, citing an HN thread at 516 points and 282 comments. — [InfoQ 2026-04](https://infoq.com/news/2026/04/github-stacked-prs)
- Problems raised in the public-preview discussion (#201439): squash merges, no rules-bypass option on stacked PRs, CI failures when merging in quick succession. — [GitHub Community #201439](https://github.com/orgs/community/discussions/201439)
- GitHub's own claims: repositories using stacks saw a 9% increase in merged code versus peers since public preview. — [GitHub changelog 2026-10-06](https://blog.github.com/changelog/2026-10-06-stacked-pull-requests-generally-available/)
- dev.to reaction pieces: "GitHub Just Shipped Stacked PRs for Free. Graphite Should Be Worried."; daily.dev: "GitHub's stacked PRs are landing and developers actually like them". Counts not read. — [dev.to / ashraf_chowdury09](https://dev.to/ashraf_chowdury09/github-just-shipped-stacked-prs-for-free-graphite-should-be-worried-1oei); [daily.dev](https://daily.dev/posts/github-s-stacked-prs-are-landing-and-developers-actually-like-them-2xhfgxhdm)
- Graphite: an HN commenter on the November 2026 Overview thread said Graphite's PR review page is organised better than GitHub's. — [Hacker News 50408931](https://news.ycombinator.com/item?id=50408931)
- Plannotator (annotate agent plans and code diffs): one article dated 2026-11-16 reports 12,177 GitHub stars and 1,146 forks; another reports 11,523 stars with 860 added in one day on 2026-11-15 and describes the growth as organic; a LinkedIn post title calls it "A 13K-star GitHub repo". Star counts not verified against GitHub. — [andrew.ooo](https://andrew.ooo/posts/plannotator-review-annotate-plans-code-review-ai-agents/); [byteiota](https://byteiota.com/?p=27193); [LinkedIn result](https://mx.linkedin.com/in/roeeyn)
- Crit (crit.md): renders markdown, per-line comments, comments persist across rounds, round-to-round diffs. No reaction data found. — [crit.md](https://crit.md/)
- AI reviewers arriving from adjacent tools: Sentry's Seer AI reviews and Linear code reviews are noted by Pragmatic Engineer; Uber's internal Code Review Inbox highlights high-impact changes for extra attention. — [Pragmatic Engineer, The Pulse](https://newsletter.pragmaticengineer.com/p/the-pulse-new-trend-concern-about); [Pragmatic Engineer](https://newsletter.pragmaticengineer.com/p/what-is-happening-with-code-reviews)

### Inferences
- Stacked PRs moved from a top complaint to a largely answered request during 2026; remaining friction is in merge-queue, squash and rules edge cases.
- Plan and markdown review is where independent tool-building is most active, which suggests the hosts have not covered it.

### Gaps
- No HN or Product Hunt launch numbers for Plannotator or Crit were found; no reaction data for any docs-review tool.
- No like or repost counts for any X post.

## What do well-known developers and GitHub / GitLab staff say publicly about where review is heading?

### Takeaway
The stated direction from named voices is that human review stays but changes shape: verify rather than read every line, concentrate humans on high-impact changes, and keep authors accountable for agent output. Evidence that teams are actually dropping human review is thin. Most attributions here are second-hand and need checking.

### Cited Findings
- Gergely Orosz (Pragmatic Engineer): "there's more talk about dropping human code reviews than there is evidence of this actually happening, so far"; the most common setup adds an AI review step to every PR. A companion Pulse issue flags concern about a massive increase in code review load burning out engineers. — [Pragmatic Engineer](https://newsletter.pragmaticengineer.com/p/what-is-happening-with-code-reviews); [The Pulse](https://newsletter.pragmaticengineer.com/p/the-pulse-new-trend-concern-about)
- Simon Willison (2026 code-review posts, as relayed): "Eyeballing every line of code has never been the most effective way to validate a change"; a separate post, "Inflicting unreviewed code on collaborators", urges authors not to file PRs containing code they have not reviewed themselves. — [simonwillison.net code-review tag](https://simonwillison.net/tags/code-review/)
- Armin Ronacher (second-hand): sees value in the friction of PRs and review because it keeps people in sync, and worries agents erode shared understanding. — [BuilderWithin](https://builderwithin.com/articles/coding-agents-shared-understanding-accountability/)
- Mitchell Hashimoto (second-hand, via a GitHub issue in a third-party repo): uses report-only triage agents, where the agent reports and the human decides. — [yuric/leverage issue 2](https://github.com/yuric/leverage/issues/2)
- Martin Fowler's site ("Maybe We Shouldn't Be Reviewing All This Code"): if every agent-produced line queues for a senior engineer, "we haven't created a ten-times engineering organisation". — [martinfowler.com](https://martinfowler.com/rachels-ramblings/code-review.html)
- Thoughtworks: review should move toward strategic checkpoints for human alignment, architectural integrity and system safety. — [Thoughtworks](https://www.thoughtworks.com/insights/blog//testing/code-review-dead-long-live-code-review)
- Jackie Luo (Sigil CEO), quoted by Pragmatic Engineer: "all that really matters is the database schema". — [Pragmatic Engineer](https://newsletter.pragmaticengineer.com/p/what-is-happening-with-code-reviews)
- GitHub staff: a GitHub product manager said in the February 2026 discussion that PR quality matters more than AI authorship; GitHub describes the November 2026 Overview page as a starting point and is collecting feedback. — [The Register 2026-02-03](https://www.theregister.com/2026/02/03/github_kill_switch_pull_requests_ai); [GitHub Community #212186](https://github.com/orgs/community/discussions/212186)
- GitHub product direction visible in 2026 changelogs: new PR dashboard (preview 2026-03-26), stacked PRs (GA 2026-10-06), Overview page (preview 2026-11-05), all framed around deciding what to review and merge faster. — [GitHub changelog 2026-03-26](https://github.blog/changelog/2026-03-26-new-pull-requests-dashboard-is-in-public-preview/)
- Research: CMU paper "3100 Opinions on Code Review in an AI World" (arXiv 2607.07980, July 2026) coded 38,709 engineering-blog and Reddit documents. Finding: practitioners are divided between fear that AI output will swamp reviewers and hope that AI takes over review; AI raises workload, which may reduce review depth, which lowers quality. — [arXiv 2607.07980](https://arxiv.org/pdf/2607.07980)
- Survey study "Quo Vadis, Code Review?" (2025): practitioners expect review to remain essential, with similar or greater effort and a broader range of artifacts under review. — [arXiv 2508.06879](https://arxiv.org/html/2508.06879v4)

### Inferences
- "A broader range of artifacts under review" (2025 survey) lines up with the 2026 tool activity around reviewing plans and specs, though the September 2026 "Plan mode is dead" discussion pulls the other way.
- Named voices converge on triage (spend human attention where impact is highest) rather than on removing review.

### Gaps
- No public statements from GitLab staff on the direction of MR review were found.
- No direct posts from Thomas Dohmke, Kyle Daigle or other GitHub executives on review were found; the search for them returned nothing.
- The Willison, Ronacher and Hashimoto positions are relayed by search summaries or third parties; their original posts were not opened.
