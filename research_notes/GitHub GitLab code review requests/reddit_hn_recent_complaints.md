# Recent Reddit / Hacker News complaints and wishes about code review and document review (June 2025 to December 2026)

**Read date for every number below: 2026-12-05.** Everything here is community sentiment (forum comments, as relayed by search results). It is separate from, and should not be mixed with, measured vote counts on GitHub's or GitLab's own trackers.

**Access limits that shape these notes (important for the report writer):**
- `hn.algolia.com`, `news.ycombinator.com`, `hacker-news.firebaseio.com`, `old.reddit.com`, `www.reddit.com`, `lobste.rs`, `dev.to`, `hnshowcase.com` were all refused by this session's network (curl 403 from the proxy; WebFetch host-not-allowed or rate-limited safety check). No thread page was read directly.
- All findings come from web search (which does index individual HN item pages) and its summaries. Points and comment counts are therefore **second-hand** (from InfoQ, HN mirrors, blogs) and are marked as such. Quotes are the commenter text as the search tool returned it; they could not be checked against the live page and may be lightly truncated.
- `site:reddit.com` searches returned no Reddit pages at all. Reddit evidence is limited to two threads cited by third-party blogs. **Lobsters: nothing retrieved.**
- Where a date is "inferred from item ID", it is my inference from the HN ID's position between dated items, not a date I read.

## 1. What do people complain about most in GitHub pull request review since mid-2025?

### Takeaway
The loudest recent HN themes are (a) AI-generated PR volume and review fatigue, (b) noisy AI review bots, and (c) the review model itself: branch-level rather than commit-level review, force pushes that lose the reviewer's place, no interdiff. Native stacked PRs (2026) drew the single largest review-feature thread found, and the top criticism was that they do not fix the force-push / interdiff problem. I found no dedicated HN or Reddit thread about the new "Files changed" experience or about notifications; those complaints are visible on GitHub's own feedback discussion instead.

### Cited Findings

**Thread: "GitHub Stacked PRs" (HN item 47757495), April 2026**
- Points/comments: 516 points, 282 comments, as reported by InfoQ (second-hand; not read on HN) — [InfoQ](https://www.infoq.com/news/2026/04/github-stacked-prs/); thread: [HN 47757495](https://news.ycombinator.com/item?id=47757495). The Register covered the launch on 2026-04-14 — [The Register](https://www.theregister.com/2026/04/14/github_stacked_prs/)
- Reaction "positive overall"; one commenter "didn't quite see the need for this CLI", saying Git has had "some additions in the last few years that make this work natively" — [InfoQ](https://www.infoq.com/news/2026/04/github-stacked-prs/)
- Skeptic quoted by InfoQ: changes are either independent and get separate PRs, or "they're dependent and reviewing them separately makes no sense" (paraphrase plus partial quote as returned) — [InfoQ](https://www.infoq.com/news/2026/04/github-stacked-prs/)
- "The single most repeated criticism" in the HN thread, per a third-party write-up: GitHub's stacking works at branch level, not commit level, so it lacks commit-level review features such as interdiffs — [TT Lab blog, 2026-07-31](https://ttlab.hopto.org/blog/2026-07-31-github-stacked-prs-complete-guide?lang=en) (secondary source, page itself not reachable)
- Commenters describe the workflow as rebase then "force push all of the branches"; a third-party write-up says "review comments vanish when a force push changes the diff" — [HN mirror](https://brianlovin.com/hn/47757495); [TT Lab blog](https://ttlab.hopto.org/blog/2026-07-31-github-stacked-prs-complete-guide?lang=en)
- Earlier HN comment (item 47613699, date inferred from ID as roughly early April 2026): "It blows my mind that Github *still* doesn't support stacked PRs." — [HN 47613699](https://news.ycombinator.com/item?id=47613699)

**Thread: "Stacked PRs are now live on GitHub" (HN item 49112232), about 2026-07-30 (public preview date)**
- Points/comments: not verified.
- Commenters say the feature does not address their problems and that GitHub's review model is the underlying issue; one reply begins "I feel like many people (and industry in general) complicate things unnecessary...." — [HN 49112232](https://news.ycombinator.com/item?id=49112232); [HN 49113869](https://news.ycombinator.com/item?id=49113869)
- Public preview 2026-07-30; general availability 2026-10-06. Cross-fork stacks not supported — [GitHub changelog](https://github.blog/changelog/2026-10-06-stacked-pull-requests-generally-available); [GitHub changelog](https://github.blog/changelog/2026-07-30-stacked-pull-requests-are-now-in-public-preview/)
- Not HN/Reddit but same period: on GitHub's own discussion, users report "no ruleset override available on stacked PRs" and that squash merges with stacked PRs are broken — [GitHub community #201439](https://github.com/orgs/community/discussions/201439)
- LLVM forum: GitHub "didn't fix any of the long-standing issues which force-pushes cause in the GitHub review UI" — [LLVM Discourse](https://discourse.llvm.org/t/is-there-any-stacked-pr-methodology-consensus/91558)

**Thread: "There is an AI code review bubble" (HN item 46766961), front page 2026-01-26**
- Points/comments: 351 points, 249 comments at capture, per HN front-page listings (second-hand) — [HN 46766961](https://news.ycombinator.com/item?id=46766961); [HN front page 2026-01-26](https://news.ycombinator.com/front?day=2026-01-26)
- "I've tried Greptile and it's pretty much pure noise. I ran it for 3 PRs and then gave up." — [HN 46777079](https://news.ycombinator.com/item?id=46777079)
- Blog summaries of the top arguments: most AI review tools are "fancy linters" that miss the bugs humans worry about, and the real value of review "was never bug-finding but knowledge sharing" (two blogs share this text; not verified against the thread) — [AgentConn blog](https://agentconn.com/blog/code-ir-death-of-code-review-2026/)
- A commenter argued the underlying models "are too similar on their training data and methodologies to be anything like independent" — relayed by [primeline.cc](https://primeline.cc/blog/two-ai-reviewers-overlap)

**OLDER, canonical (December 2024): "How we made our AI code review bot stop leaving nitpicky comments" (HN item 42451968)**
- Points/comments: not verified.
- On CodeRabbit: "it adds too much noise to PRs, and only a very small percentage of comments are actually useful. I specifically instructed it to ignore nitpicks, but it still added such comments." and "it's made PRs unreadable." — [HN 42484498](https://news.ycombinator.com/item?id=42484498); [HN 42451968](https://news.ycombinator.com/item?id=42451968)
- Suggested fix: "having the LLM provide a 'severity' level (simply low, medium, high), we're able to filter out all the nitpicky feedback." — [HN 42451968](https://news.ycombinator.com/item?id=42451968)

**AI-generated PR volume and review fatigue (Reddit, second-hand only)**
- r/ExperiencedDevs thread titled "I won't be reviewing AI-generated PRs": 1,904 upvotes, 442 comments, per a third-party blog; top-voted advice was to push back on diff size rather than on AI authorship. Date not given; counts unverified — [aibuilderclub.com](https://www.aibuilderclub.com/blog/reviewing-ai-generated-pull-requests)
- Early August 2026: an r/ExperiencedDevs thread about AI-generated PRs from teammates, "about 335 upvotes and 284 comments", and the same day r/dataengineering "How do you deal with AI Slop PRs from team members?", "about 130 upvotes and 100 comments" (second-hand via a DEV post; thread URLs not retrieved) — [DEV post](https://dev.to/aqoss/the-reviewer-is-not-your-test-suite-2e8a)
- GitHub added repository settings to turn off pull requests or limit them to collaborators (February 2026) and caps on open PRs from outside contributors (reported live 2026-08-27; sources disagree on dates) — [The Register, 2026-02-03](https://www.theregister.com/software/2026/02/03/github-ponders-kill-switch-for-pull-requests-to-stop-ai-slop/4334869); [CodeRabbit blog](https://www.coderabbit.ai/blog/github-gives-maintainers-a-throttle-for-the-ai-pull-request)
- Academic study of the discourse: 38,709 public documents on code review collected, 31,079 of them Reddit threads; 3,100 analyzed — [alphaXiv 2607.07980](https://www.alphaxiv.org/abs/2607.07980)

**"The Theatre of Pull Requests and Code Review" (HN item 45371283), date inferred from ID as about September 2025**
- Surfaced as a relevant thread; points, comments and quotes not retrieved — [HN 45371283](https://news.ycombinator.com/item?id=45371283)

**"Files changed" experience, performance, lost comments (GitHub's own tracker, not HN/Reddit)**
- New Files changed page on by default 2026-01-22 — [GitHub changelog](https://github.blog/changelog/2026-01-22-improved-pull-request-files-changed-page-on-by-default/)
- GitHub's feedback discussion has "over 3,000 comments" (as summarized by search; not read directly); reported problems include comments that do not navigate to the right line, comments missing from the file view, slow performance on PRs with a dozen or so files — [GitHub community #163932](https://github.com/orgs/community/discussions/163932)
- "My PR review comments disappear and I have to refresh to see them (web)" — [GitHub community #193340](https://github.com/orgs/community/discussions/193340)
- OLDER: file-level comments marked outdated after every push even on unchanged files — [GitHub community #49954](https://github.com/orgs/community/discussions/49954)

### Inferences

**Theme ranking across all sections (by how often and how recently each came up in what I could retrieve; a qualitative ranking from a thin sample, not a count):**
1. **AI-generated PR volume, oversized diffs, review fatigue.** Most frequent and most recent: Reddit threads through August 2026, a cluster of 2026 Show HN tools aimed at "long AI PRs", GitHub's PR kill switch and caps (Feb to Aug 2026).
2. **AI-written prose nobody reads (design docs, PRDs, PR descriptions) and the need to review agent plans.** 2026 HN comments, plus a dense cluster of plan-annotation tools (June to autumn 2026). See section 3.
3. **AI review-bot noise.** Sustained from Dec 2024 through Jan 2026 (351-point thread). Named complaints target CodeRabbit and Greptile; I found no HN/Reddit thread specifically about Copilot review noise.
4. **Review model: stacks, commit-level review, force pushes, interdiff.** Largest single thread found (516 points, April 2026), recurring July 2026; the complaint predates the window by years and native stacking did not end it.
5. **Guided / structured reading of large diffs** (chapters, "lines viewed"). Appears as tool launches in 2026 rather than as complaints.
6. **Files changed performance, lost or outdated comments.** Active in 2026 on GitHub's own discussions; not found as HN/Reddit threads.
7. **GitLab merge request slowness.** Present on GitLab's forum and tracker in 2026; no HN/Reddit threads found.
8. **Notifications.** Nothing found.

- The stacked-PR reception suggests demand has moved from "give us stacks" to "give us stable review state across force pushes" (interdiff, changes since last review).

### Gaps
- No HN or Reddit thread about the new Files changed experience, notifications, or Copilot review noise was found. This may reflect blocked sources rather than true absence.
- Exact points/comments for HN items 49112232, 45371283, 42451968 not verified.
- Reddit thread URLs and dates for the r/ExperiencedDevs items could not be retrieved; counts are from blogs.

## 2. The same for GitLab merge requests

### Takeaway
I found no Reddit or HN thread from June 2025 onward focused on GitLab merge request review. The only recent signal is on GitLab's own forum and tracker, and it is about slowness.

### Cited Findings
- July 2026, GitLab forum: open merge requests page takes about 15 seconds to load for a repo with roughly 27 MRs — [GitLab Forum](https://forum.gitlab.com/t/open-merge-requests-page-is-incredibly-slow-15-seconds-to-load/134583)
- 2026-03-20, GitLab production incident (Severity 3): "GitLab in general feels slow, MR dashboard page, loading MRs, resoliving comments" — [GitLab infra #21606](https://gitlab.com/gitlab-com/gl-infra/production/-/work_items/21606)
- OLDER: GitLab issue stating the MR UI "is actually one of the most common complaints we hear from all our users"; request to make it more like Upsource — [GitLab #239089](https://gitlab.com/gitlab-org/gitlab/-/issues/239089)
- OLDER: self-hosted team deployed Atlassian Crucible because of MR review limits; wanted labels on individual comments and filtering by them — [GitLab #21281](https://gitlab.com/gitlab-org/gitlab/-/work_items/21281)
- OLDER: submitting a review with many comments can take "multiple minutes" — [GitLab #9865](https://gitlab.com/gitlab-org/gitlab/-/work_items/9865)
- Forum thread: "The UI irks me enough that it alone would be a reason to move all my projects elsewhere"; another commenter: the GitLab UI "is good but slow" (date not read) — [GitLab Forum](https://forum.gitlab.com/t/the-ui-irks-me-enough-that-it-alone-would-be-a-reason-to-move-all-my-projects-elsewhere/126110)

### Inferences
- Speed is the one GitLab MR complaint with recent (2026) evidence. These are tracker/forum posts, not Reddit/HN sentiment, and should be labelled so.

### Gaps
- r/gitlab and r/devops could not be searched or fetched. Absence of GitLab threads here is not evidence that none exist.

## 3. Reviewing markdown and prose: docs, RFCs, design docs, specs, AI agent output

### Takeaway
Demand is visible mainly as tools people built, not as feature requests to GitHub: at least six separate 2026 projects exist to comment on rendered agent plans/markdown and send the comments back to the agent. The complaint voiced on HN is different and louder: AI-padded design docs and PR documentation that nobody, including the author, reads. I found no HN/Reddit quote asking GitHub specifically for comments on rendered markdown.

### Cited Findings

**Complaints about AI-written prose (HN comments, 2026; dates inferred from IDs, roughly March to September 2026)**
- "Requirements documents that were once a page are now twelve. Status updates t..." (quoted in a comment); a commenter at a large tech company says engineers pad design docs with AI and asks why they should review text the author never wrote (paraphrase as returned) — [HN 48039715](https://news.ycombinator.com/item?id=48039715)
- "Haven't seen this mentioned yet, but the worst part for me is that a lot of mana..." — managers send 50-page Claude-generated design docs and PRDs for review, and nobody reads them, authors included (paraphrase as returned) — [HN 47392707](https://news.ycombinator.com/item?id=47392707)
- "My coworkers continue to dump hundreds of lines of AI documentation in every PR ..." — reviewers skip it; one suggestion is to block merges until docs are fixed — [HN 49337050](https://news.ycombinator.com/item?id=49337050)
- Thread: "Programmers will document for Claude, but not for each other" (points/comments not verified) — [HN 48411510](https://news.ycombinator.com/item?id=48411510)

**Tools built to review agent plans / markdown (demand shown by building)**
- "Show HN: Plannotator" (HN item 48495970). A blog dates the Show HN to 2026-06-11 and says the author began it in January as a hook for Claude Code's plan mode; the search summary elsewhere called it a "2025 launch" (conflict, unresolved). Points/comments not verified. Annotate plans, specs, messages, HTML in the browser and send feedback to the agent; nine harnesses supported — [HN 48495970](https://news.ycombinator.com/item?id=48495970); [andrew.ooo](https://andrew.ooo/posts/plannotator-review-annotate-plans-code-review-ai-agents/); [GitHub repo](https://github.com/backnotprop/plannotator)
- "Show HN: Skill to annotate any Markdown file for AI feedback" (HN item 47048696; date inferred from ID as about February 2026). A commenter noted it stops short of broader integrations such as PRs or VCS hooks — [HN 47048696](https://news.ycombinator.com/item?id=47048696)
- "Open-source TUI for commenting on your agent's plans" (HN item 49422692; 2026, exact date not read) — [HN Showcase](https://hnshowcase.com/post/49422692/open-source-tui-for-commenting-on-your-agent-s-plans)
- Markleft: review a rendered markdown site "like a Google Doc", comments resolved into a git diff by an agent (as described in search summary of an HN post; URL not retrieved) — via [HN Showcase listing](https://hnshowcase.com/post/49422692/open-source-tui-for-commenting-on-your-agent-s-plans)
- markdown-review: comments stored in `.markdown-review/` at repo root, one JSON file per doc; agent edits the doc and answers each thread — [GitHub](https://github.com/Krelborn/markdown-review)
- plan-review skill: renders markdown, inline comments, agent receives each comment with the quoted passage — [GitHub](https://github.com/shyamalaravind/plan-review)
- Imark (Mac): stores comments as HTML comments inside the .md so GitHub and Obsidian render the plan unchanged — [imarkmd.com](https://imarkmd.com/review-ai-agent-plans)
- "Refined Plan Mode: Reviewing AI Coding Plans Like Pull Requests" (blog) — [schalkneethling.com](https://schalkneethling.com/posts/refined-plan-mode-reviewing-ai-coding-plans-like-pull-requests/)
- A September 2026 HN thread titled "Plan mode is dead" is mentioned by one blog; I could not find it — [andrew.ooo](https://andrew.ooo/posts/plannotator-review-annotate-plans-code-review-ai-agents/)

### Inferences
- Builders converge on the same four needs: render the markdown, anchor comments to a passage, round-trip comments to the agent, keep comment storage out of the rendered file. Where the comments live (sidecar JSON, HTML comments, session only) is unsettled.
- Two separate problems exist: plans one person reviews with an agent (well served by new tools) and long AI-written docs a team must review (complained about, no tool named as the fix in what I retrieved).

### Gaps
- No verbatim HN/Reddit request for "comment on rendered markdown in a PR" or "Google-Docs-style comments on files in git" was retrieved. Not found is not the same as not present: comment pages were unreachable.
- Nothing retrieved on reviewing CLAUDE.md / AGENTS.md, RFCs or ADRs specifically.
- r/technicalwriting, r/ClaudeAI, r/cursor, r/LocalLLaMA: nothing retrieved.
- Points/comments for all plan-tool Show HNs not verified.

## 4. Which Show HN / Reddit launch posts for review tools drew the most interest since mid-2025?

### Takeaway
Of the launches I could get numbers for, Stage (guided "chapters" for a PR) is the only one with substantial engagement: 130 points, 111 comments. Several AI-reviewer launches got almost none. The pattern in 2026 launches is tools that help a human read a large AI-written diff, not tools that review for them.

### Cited Findings
- "Show HN: Stage" (HN item 47796818; date inferred as about mid-April 2026 from "232 days old" in search metadata): 130 points, 111 comments per an HN mirror. Groups a PR into "small, logical 'chapters'" with what changed and what to double check. Founders: they are not building "a code review bot which aims to take humans out of the loop". Pushback: "sometimes you need to read the code first to understand the reasoning behind the changes." A commenter asked to pull in GitHub issues as context — [HN 47796818](https://news.ycombinator.com/item?id=47796818); [mirror](https://hackernews.hn/item?id=47796818)
- "Show HN: Stage CLI" (HN item 48050732; 2026): "With big commits of several hundred or even thousands of lines, the Stage tool and the hosted version are unusable compared to GitHub web." Points/comments not verified — [HN 48050732](https://news.ycombinator.com/item?id=48050732)
- "Show HN: GitHub 'Lines Viewed' extension to keep you sane reviewing long AI PRs" (HN item 47006587; date inferred as about February 2026); not verified — [HN 47006587](https://news.ycombinator.com/item?id=47006587)
- "Show HN: GuidedReview, a Chrome extension that helps review AI generated PRs" (HN item 49179546; 2026); not verified — [HN 49179546](https://news.ycombinator.com/item?id=49179546)
- "Show HN: A little tool to review and understand PRs more easily" (HN item 50260246; late 2026); not verified — [HN 50260246](https://news.ycombinator.com/item?id=50260246)
- "Review large code changes in your terminal, one chapter at a time" (HN item 49511126; 2026); not verified — [HN Showcase](https://hnshowcase.com/post/49511126/review-large-code-changes-in-your-terminal-one-chapter-at-a-)
- Maiao (each git commit becomes its own PR; Gerrit-style review on GitHub/GitLab/Gitea) reached the HN front page in August 2026; commenters debated whether injecting metadata into commit messages is an acceptable cost — [textcompareo.com](https://textcompareo.com/blog/maiao-gerrit-style-code-review)
- Low-traction AI reviewers: Memcode GitHub Code Review, 2026-09-01, 6 points, 0 comments at capture — [ClawdBytes](https://clawdbytes.com/article/2026-09-02-show-hn-memcode-launches-github-code-review); AI code review for C++, about 2026-11-30, 1 point, 0 comments — [wpnews](https://wpnews.pro/news/show-hn-an-ai-code-review-product-specialized-for-c); local-first PR review tool, 2026-03-20, 2 points, 0 comments — [HN Showcase](https://hnshowcase.com/post/47455177/show-hn-local-first-pr-review-tool-cli-daemon-webhooks)
- Plannotator "Show HN: Local Code Review", August 2026, no counts — [wpnews](https://wpnews.pro/news/show-hn-local-code-review)

### Inferences
- "Yet another AI reviewer" launches sink; "help me read this big diff in order" launches get discussion. This matches the review-bot-noise theme.

### Gaps
- Without Algolia I cannot rank launches by points; there may be higher-scoring launches I did not see. No Reddit launch posts retrieved.

## 5. What do people say they have switched to or built for themselves, and why?

### Takeaway
Reported moves are of three kinds: off GitHub entirely (Forgejo/Codeberg, for trust and reliability rather than review features), toward Gerrit-style commit-level review, and self-built local review surfaces for agent plans and diffs. Evidence that review UX alone drives platform switches is weak.

### Cited Findings
- "Leaving GitHub for Forgejo" (HN item 48121266; 2026, about May by ID inference): commenters cite distrust of GitHub; hardest part was "not having the same GitHub v3 API"; counterpoint: "Forgejo is ultimate[ly]..." just a new dependency — [HN 48121266](https://news.ycombinator.com/item?id=48121266); [HN 48122929](https://news.ycombinator.com/item?id=48122929)
- July 2026 HN thread on leaving GitHub for Codeberg/self-hosting: reportedly 367 points, 261 comments; reasons given were Microsoft, Copilot training and reliability (secondary blog; treat with caution) — [SmartInfraLog](https://www.smartinfralog.com/posts/why-developers-are-ditching-github-for-codeberg-and-self)
- FreeBSD hackers list, January 2026: a contributor has used Gerrit for a few months and thinks "it's fantastic for code review and follows the patch model really well" (mailing list, not Reddit/HN) — [freebsd-hackers](https://lists.freebsd.org/archives/freebsd-hackers/2026-January/005439.html)
- Built for themselves: Plannotator, markdown-review, plan-review, Imark, the plan-commenting TUI, Stage CLI, "Lines Viewed" extension (see sections 3 and 4) — [Plannotator](https://github.com/backnotprop/plannotator); [markdown-review](https://github.com/Krelborn/markdown-review)
- Process changes by maintainers: tldraw auto-closes all external PRs; Ghostty reportedly banned AI-generated contributions — [kunalganglani.com](https://www.kunalganglani.com/blog/ai-slopageddon-open-source-crisis) (blog, secondary)
- OLDER (December 2024): teams tuning or dropping AI review bots; severity tagging to filter nitpicks — [HN 42451968](https://news.ycombinator.com/item?id=42451968)

### Inferences
- People who leave GitHub cite trust and reliability; people unhappy with review build an overlay (extension, CLI, local web UI) and stay.

### Gaps
- Nothing retrieved on Tangled, jj-based review workflows, Graphite, or Reviewable sentiment in the window.
- To close most gaps above, the session needs `hn.algolia.com`, `news.ycombinator.com`, `old.reddit.com` and `lobste.rs` allowed in its network settings.
