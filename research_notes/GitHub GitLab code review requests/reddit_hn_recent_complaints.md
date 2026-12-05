# Recent Reddit / Hacker News / Lobsters complaints and wishes about code review and document review (June 2025 to December 2026)

**Read date for every number below: 2026-12-05.** Everything here is community sentiment (forum posts and comments). It is separate from, and should not be mixed with, measured vote counts on GitHub's or GitLab's own trackers.

**Verification status (second pass):**
- **Hacker News: VERIFIED from the primary source.** Points, comment counts and dates were read from the HN Algolia API (`hn.algolia.com/api/v1/search` with `created_at_i>1748736000`, and `/api/v1/items/<id>` for comment trees). Quotes are verbatim from the comment text, with HTML stripped; "..." marks where I cut a quote. Every HN item below is tagged **[HN verified]**. Comment counts are the API's `num_comments`.
- **Lobsters: VERIFIED from the primary source** (`lobste.rs/search` and `lobste.rs/s/<id>.json`). Tagged **[Lobsters verified]**.
- **Reddit: still blocked** (`old.reddit.com`, `www.reddit.com` refused). Reddit items are second-hand, from blogs that cite the threads, and tagged **[Reddit, SECOND-HAND, unverified]**. No Reddit thread URL was retrieved.
- Corrections to the first pass: the "GitHub Stacked PRs" thread has 900 points and 528 comments (InfoQ's 516 / 282 was an earlier snapshot). The Plannotator Show HN is dated 2026-06-11 and has 5 points, 2 comments. Several inferred dates are now exact.
- HN search is by keyword; a thread that uses none of my search terms could be missing. Rankings are over the threads listed here.

## 1. What do people complain about most in GitHub pull request review since mid-2025?

### Takeaway
By thread size, the review model itself is the top GitHub topic: stacked PRs drew 900 and 783 points, and the repeated complaints are that stacks are branch-level, that force pushes lose review history, that there is no interdiff, and that squash merges need re-approval. Next come AI-driven review load (a 334-point, 471-comment thread in November 2026), UI slowness in the PR diff view (446 and 235 points, August 2025), and AI review-bot noise (351 points, January 2026). The new "Files changed" experience and notifications have no large thread of their own; complaints about them appear as comments inside other threads.

### Cited Findings

**A. Stacked PRs, commit-level review, force pushes, interdiff**

- **"GitHub Stacked PRs"**, 2026-04-13, 900 points, 528 comments **[HN verified]** — [HN 47757495](https://news.ycombinator.com/item?id=47757495)
  - Welcome from ex-Phabricator/Gerrit users: "I never understood the PR=branch model GitHub defaulted to. Stacked commits (ala Phabricator/Gerrit) always jived more with how my brain reasons about changes." (bsimpson) and "As someone who used phabricator and mercurial, using GitHub and git again feels like going back to the stone ages." (adamwk) — [HN 47757495](https://news.ycombinator.com/item?id=47757495)
  - "Isn't this just commits?": "how is this different than viewing a PR one commit at a time?" (topaztee) — [HN 47757495](https://news.ycombinator.com/item?id=47757495)
  - Interdiff and disappearing comments: "Squash merge is an artifact of PRs encouraging you to add commits instead of amending them, due to GitHub not being able to show you proper interdiffs, and making comments disappear when you change a diff at that line." (steveklabnik, 2026-04-14) — [HN 47761460](https://news.ycombinator.com/item?id=47761460)
  - Lost review history: "Boy do I hate Github/Lab/Bucket style code reviews with a burning passion. Who the hell loses code review history? A record of the very thing that made my code better?" (adityaathalye, 2026-04-14) — [HN 47761599](https://news.ycombinator.com/item?id=47761599)
  - Cross-repo stacks wanted: "Cool. Now let me do it across multiple repos. I often end up with 10 or 20 PRs across a half dozen repos that need to be merged in specific order." (inetknght) — [HN 47757495](https://news.ycombinator.com/item?id=47757495)
  - "It does not seem to allow to stack PRs on top of other people's PRs?" (fweimer) — [HN 47757495](https://news.ycombinator.com/item?id=47757495)

- **"Stacked PRs are now live on GitHub"**, 2026-07-30, 783 points, 298 comments **[HN verified]** — [HN 49112232](https://news.ycombinator.com/item?id=49112232)
  - Re-approval and broken stack merge: "merging an entire stack is completely broken in many cases ... if you're using squash and merge, you need a re-approval for each PR in the stack if you require reviews. This makes you lose out on arguably the biggest gain of stacked PRs." (matharmin) — [HN 49113452](https://news.ycombinator.com/item?id=49113452)
  - "The feature is half baked. Just today I had to spend ~1hr untangling a mess it created. And there was no way to reorder the Stack without discarding PRs that already had many comments." (14u2c, 2026-07-31) — [HN 49112232](https://news.ycombinator.com/item?id=49112232)
  - Wish for author annotations ("sign posts"): "When are we going to see the major hosts give tools designed to help facilitate human code review? ... It'd be so easy to just have a 'sign post' feature to let authors annotate their code before reviewers review it ... and nobody offers this" (hungryhobbit) — [HN 49113344](https://news.ycombinator.com/item?id=49113344)
  - Wish for reading order and "literate" PRs: "I think the bigger problem is that big AI PR's need a different way of reviewing. For example, the order in which the diff's are shown can make a big difference ... Literate diffs / literate pull requests... I haven't found anything like that yet." (Okkef) — [HN 49113615](https://news.ycombinator.com/item?id=49113615)
  - Cross-repo again: "One feature that I am still missing is to be able to stack PR across repositories." (camilomatajira) — [HN 49112232](https://news.ycombinator.com/item?id=49112232)
  - Graphite users: "After using Graphite it's been very hard going back to stack-less GitHub." (tao_oat) — [HN 49112232](https://news.ycombinator.com/item?id=49112232)

- **"Reinventing the pull request"**, 2026-03-27, 109 points, 87 comments **[HN verified]**: "It blows my mind that Github *still* doesn't support stacked PRs." (2026-04-02) — [HN 47613699](https://news.ycombinator.com/item?id=47613699)
- **"Stacked Diffs with git rebase --onto"**, 2025-12-01, 157 points, 203 comments **[HN verified]** (comments not sampled) — [HN 46103571](https://news.ycombinator.com/item?id=46103571)
- **"GitHub New pull request overview page in public preview"**, 2026-11-07, 197 points, 130 comments **[HN verified]** — [HN 50408931](https://news.ycombinator.com/item?id=50408931)
  - "My beef is that the first round of PR comments becomes unmoored from ground truth after any subsequent commits, making it difficult to see whether comments were addressed, and how." (jeffbee) — [HN 50409206](https://news.ycombinator.com/item?id=50409206)
  - "There's SO much to be done around Code Review, I'm very surprised GitHub isn't doing more." (capevace) — [HN 50408931](https://news.ycombinator.com/item?id=50408931)
  - Commit-by-commit review gaps: "files appear in a static order top to bottom; comments and discussions can't be stuck to one commit and show up in other commits" (wizardmeridian, 2026-11-08) — [HN 50408931](https://news.ycombinator.com/item?id=50408931)
  - Inbox / notifications: "Can you fix the inbox first please before reinventing more UI? The inbox is utterly broken and slow. It frequently says my PRs are waiting for review when they've already been approved." (cedws) — [HN 50408931](https://news.ycombinator.com/item?id=50408931)
  - Speed: "Github PR viewer UX is just horrible. The UI is bloated, slow and very very difficult to use. (For example, commenting on a Copilot comment frequently takes 5-8s to the UI to submit and update.)" (twhitmore) — [HN 50408931](https://news.ycombinator.com/item?id=50408931)
  - "I wish they would instead focus on fixing the regressions with PRs first..." (gz09, about "Merge when ready" failing to queue) — [HN 50408931](https://news.ycombinator.com/item?id=50408931)
- **"Code review can be better"** (TigerBeetle), 2025-08-20, 391 points, 242 comments **[HN verified]**; same post on Lobsters, 99 score, 45 comments **[Lobsters verified]** — [HN 44967469](https://news.ycombinator.com/item?id=44967469); [Lobsters zxglnn](https://lobste.rs/s/zxglnn)
  - "GitHub makes you reapprove every PR after each push. As an OSS contributor it's exhausting to chase re-approvals for minor tweaks." (MutedEstate45) — [HN 44967469](https://news.ycombinator.com/item?id=44967469)
  - "The biggest grip I have with Github is the app is painfully slow. And by slow, I mean browser tab might freeze level slow." (Areibman) — [HN 44967469](https://news.ycombinator.com/item?id=44967469)
  - "Working with the change locally as you were the one who made it is very convenient, considering the clunky read-only web UI." (ivanjermakov) — [HN 44967469](https://news.ycombinator.com/item?id=44967469)
- **Lobsters "GitHub Stacks in Jujutsu"**, 2026-08-12, 51 score, 24 comments **[Lobsters verified]**: "GitHub's stacked PRs build entirely on the existing, flawed model of GitHub PRs without changing any of the foundations / The feature people've been waiting years for comes out and is entirely lacklustre." (alper, score 13). Reordering a stack: "when I ran jj git push ... GitHub MERGED branch-2 into MAIN. That is wild and insanely dangerous" (altano) — [Lobsters keiw21](https://lobste.rs/s/keiw21)

**B. AI-generated PR volume and review fatigue**

- **"Harvard researchers find AI coding agents shifted the bottleneck to code review"**, 2026-11-17, 334 points, 471 comments **[HN verified]** — [HN 50538303](https://news.ycombinator.com/item?id=50538303)
  - "The problem is that when nobody writes code or feels ownership over it anymore, nobody will be qualified to or really interested in doing the code reviews." (jacobgorm); "We needed a research paper to tell us this?" (jsrozner); "Test don't review." (wewewedxfgdf) — [HN 50538303](https://news.ycombinator.com/item?id=50538303)
- **"How the Claude Code team does code review"**, 2026-10-16, 488 points, 481 comments **[HN verified]** (largest "code review" thread by comments in the window). "Here I am still unable to stop myself from doing line-by-line code review. I notice too many things ... that I feel it would be careless not to." (dylanhouli) — [HN 50122951](https://news.ycombinator.com/item?id=50122951)
- **"The Theatre of Pull Requests and Code Review"**, 2025-09-25, 257 points, 416 comments **[HN verified]**. "PR review is probably at least a little performative."; "There is little you can review properly in 10 minutes unless you were already pairing on it." — [HN 45371283](https://news.ycombinator.com/item?id=45371283)
- **"The primary purpose of code review is to find code that will be hard to maintain"**, 2026-07-02, 379 points, 177 comments **[HN verified]** (comments not sampled) — [HN 48759870](https://news.ycombinator.com/item?id=48759870)
- **"A standard protocol to handle and discard low-effort, AI-Generated pull requests"**, 2026-03-05, 305 points, 113 comments **[HN verified]**. "I hope this gets tons of use shaming zero-effort drive by time wasters." (klardotsh) — [HN 47267947](https://news.ycombinator.com/item?id=47267947)
- **"Ask HN: How is your org managing PR review load as AI multiplies code output?"**, 2026-05-29, 10 points, 15 comments **[HN verified]**. "Skipping most reviews and waiting for disasters to happen."; "If the code is totally unreadable AI slop that does not appear to have been read by the person who created the PR, I will use AI to review the code and share the output, without reading it." — [HN 48329446](https://news.ycombinator.com/item?id=48329446)
- **"Ask HN: Etiquette giving feedback on mostly AI-generated PRs from co-workers"**, 2025-12-18, 5 points, 6 comments **[HN verified]**: "a big contribution off the mark" — [HN 46308807](https://news.ycombinator.com/item?id=46308807)
- Low-scoring HN news items on maintainers: "Godot is drowning in AI slop pull requests", 2026-02-18, 10 points, 4 comments; "GitHub Ponders Kill Switch for Pull Requests to Stop AI Slop", 2026-02-04, 9 points, 6 comments **[HN verified]** — [HN 47059779](https://news.ycombinator.com/item?id=47059779); [HN 46884471](https://news.ycombinator.com/item?id=46884471)
- **[Reddit, SECOND-HAND, unverified]** r/ExperiencedDevs "I won't be reviewing AI-generated PRs": 1,904 upvotes, 442 comments per a blog; top advice was to push back on diff size, not AI authorship — [aibuilderclub.com](https://www.aibuilderclub.com/blog/reviewing-ai-generated-pull-requests)
- **[Reddit, SECOND-HAND, unverified]** Early August 2026: r/ExperiencedDevs thread on AI-generated PRs from teammates, "about 335 upvotes and 284 comments"; r/dataengineering "How do you deal with AI Slop PRs from team members?", "about 130 upvotes and 100 comments" — [DEV post](https://dev.to/aqoss/the-reviewer-is-not-your-test-suite-2e8a)

**C. Performance of the PR / diff UI, and the new "Files changed" experience**

- **"The GitHub website is slow on Safari"**, 2025-08-27, 446 points, 353 comments **[HN verified]**. "They just pushed a new redesigned page for pull request diffs- must have bloated the DOM."; on the new experience: "I like it generally, but it's too buggy. The whole diff explodes if you expand to more lines"; "teammates ... will sometimes say 'I'll approve once it loads for me...'" — [HN 45037365](https://news.ycombinator.com/item?id=45037365)
- **"Why is GitHub UI getting slower?"**, 2025-08-05, 235 points, 115 comments **[HN verified]**. "It's basically impossible to view diffs now because they often fail to load, render correctly, or just are incredibly slow." (xPaw); "the diff viewer is near unusable past around 5k lines of diff on my M1 Mac." (hedgehog) — [HN 44799861](https://news.ycombinator.com/item?id=44799861)
- **"On Rendering Diffs"**, 2026-05-29, 210 points, 69 comments **[HN verified]** (comments not sampled) — [HN 48327809](https://news.ycombinator.com/item?id=48327809)
- **"GitHub code review is nigh unusable"**, 2025-10-17, 2 points, 4 comments **[HN verified]**: new page says "Only the first 40 comments are currently being shown. To see more, switch back to the classic page." while the classic page says "Some comments aren't visible on the classic Files Changed page. Switch to the new experience." "There is simply no way to see my comments alongside the code that they are referring to." — [HN 45616690](https://news.ycombinator.com/item?id=45616690)
- **"Ask HN: GitHub 'files changed' tab change?"**, 2026-01-22, 2 points, 0 comments **[HN verified]**: "It shows me 1 file at a time. I cant scroll to see everything. I cant even search the diffs. It's maddening." — [HN 46721791](https://news.ycombinator.com/item?id=46721791)
- "Improved pull request files changed experience now in public preview", 2025-06-28, 2 points, 2 comments **[HN verified]** — [HN 44406133](https://news.ycombinator.com/item?id=44406133)
- Reliability: "Incident with Pull Requests, Issues, Git Operations and API Requests", 2026-05-27, 335 points, 208 comments; similar incident threads 2026-11-04 (265 points, 134 comments) and 2026-10-07 (227 points, 181 comments) **[HN verified]** — [HN 48293080](https://news.ycombinator.com/item?id=48293080)

**D. AI review bots: noise, and Copilot specifically**

- **"There is an AI code review bubble"**, 2026-01-26, 351 points, 249 comments **[HN verified]** — [HN 46766961](https://news.ycombinator.com/item?id=46766961)
  - "I've tried Greptile and it's pretty much pure noise. I ran it for 3 PRs and then gave up." (2026-01-27) — [HN 46777079](https://news.ycombinator.com/item?id=46777079)
  - "None of these tools perform particularly well and all lack context to actually provide a meaningful review beyond what a linter would find, IMO." (candiddevmike) — [HN 46769729](https://news.ycombinator.com/item?id=46769729)
  - "if you've gotten to the point where you're relying on AI code review to catch bugs, you've lost the plot. The point of a PR is to share knowledge and to catch structural gaps. Bug-finding is a bonus." (trjordan) — [HN 46769672](https://news.ycombinator.com/item?id=46769672)
  - Counter-view: "My experience is that basic generic agents are useless but an agent with extensive prompting about your usecase is extremely valuable." (bjackman) — [HN 46777079](https://news.ycombinator.com/item?id=46777079)
- **"GitHub Copilot code review will start consuming GitHub Actions minutes"**, 2026-04-28, 312 points, 207 comments **[HN verified]**. The complaint is cost and speed, not noise: "Stopped my recurring subscription at the end of last year when it started spinning up actions for review. Which as a side effect doubled the time (or so) to do a review." (mhitza); "Why would non-actions activity consume actions budget?" (silverwind) — [HN 47932028](https://news.ycombinator.com/item?id=47932028)
- Copilot noise appears only as scattered comments: "beside-the-point semantic nits all over the place. / This is also a problem with Copilot Reviews on GitHub." (dathinab, 2026-06-15, in a 122-point thread); "Tools like Copilot and Qodo have very high noise ratios, but do occasionally catch legit bugs." (2026-01-21); "AI code review bots make it painful for humans to use it [GitHub]." (jeremyjh, 2026-01-24) **[HN verified]** — [HN 48535063](https://news.ycombinator.com/item?id=48535063); [HN 46712069](https://news.ycombinator.com/item?id=46712069); [HN 46747394](https://news.ycombinator.com/item?id=46747394)
- "Can't disable copilot code reviews", 2025-08-08, 12 points, 0 comments **[HN verified]** — [HN 44834443](https://news.ycombinator.com/item?id=44834443)
- "GitHub backs down, kills Copilot pull-request ads after backlash", 2026-03-31, 614 points, 366 comments **[HN verified]** (about ads in PRs, not review quality) — [HN 47582984](https://news.ycombinator.com/item?id=47582984)
- OLDER, canonical (December 2024): "How we made our AI code review bot stop leaving nitpicky comments"; counts not re-read — [HN 42451968](https://news.ycombinator.com/item?id=42451968)

### Inferences

**Theme ranking, re-ranked on verified HN/Lobsters data (size = points and comments of the threads carrying the theme; recency = latest large thread). Qualitative judgement, not a statistic.**
1. **AI-driven review load: volume, oversized diffs, "review is the bottleneck".** Most recent large threads (Oct and Nov 2026: 488 and 334 points, 481 and 471 comments), steady supply of Ask HNs and tool launches all year, and the only theme with Reddit corroboration (second-hand).
2. **Review model: stacks, commit-level review, force pushes losing comments, no interdiff, re-approval after push.** Largest threads of all (900 and 783 points, Apr and Jul 2026), still voiced in Nov 2026 ("comments becomes unmoored") and on Lobsters.
3. **AI-written prose nobody reads, and reviewing agent plans / markdown.** Carried by very large general threads (1,634, 1,119, 593 points; May to Sep 2026) plus a long tail of small tool launches. See section 3.
4. **PR UI performance and the new Files changed page.** Large threads in Aug 2025 (446, 235 points); in 2026 it persists as comments, not threads.
5. **AI review-bot noise and cost.** 351 points (Jan 2026), 312 points on Copilot review billing (Apr 2026). Noise complaints name Greptile, CodeRabbit, Copilot, Qodo.
6. **Guided reading of big diffs (chapters, heatmaps, ordering, author annotations).** Shows up as wishes inside the stacked-PR threads and as the best-received launches (265, 130 points).
7. **Leaving GitHub (Codeberg, Forgejo, Tangled).** Very large threads, but reasons given are reliability, trust and AI policy more than review UX.
8. **GitLab merge request review.** No dedicated thread; a few comments, mostly "slow".
9. **Notifications / inbox.** One comment found; no thread.

- Native stacking did not close the review-model complaint: both launch threads turned to interdiff, lost comments and re-approval.
- A recurring wish not met by either host: let the author control reading order and annotate the diff for the reviewer.

### Gaps
- Reddit counts and quotes remain second-hand; r/github, r/ExperiencedDevs, r/programming could not be read.
- Comments were sampled (top-level and keyword matches), not exhaustively coded, so "most repeated" is a reading of the sample.
- Threads marked "comments not sampled" are verified for counts only.

## 2. The same for GitLab merge requests

### Takeaway
There is no HN or Lobsters thread since June 2025 about GitLab merge request review as such. GitLab appears in comments as slow in the MR view, slightly better than GitHub at keeping comments across force pushes, and weaker than GitHub on stacked-MR merging. This absence is now a verified finding for HN (title searches for "gitlab merge request", "merge request", "gitlab" returned security, layoffs and migrations, not review).

### Cited Findings
- **"I Like GitLab"**, 2026-01-24, 217 points, 121 comments **[HN verified]** — [HN 46742432](https://news.ycombinator.com/item?id=46742432)
  - "The slow interface, as mentioned in other comments, is so incredibly painful on MR-views that it drives me crazy some days." (traspler) — [HN 46742432](https://news.ycombinator.com/item?id=46742432)
  - "GitLab is no Gerrit, but it does at least support stacked MRs, and at least seeing comments between forced pushes / rebases, if not tracking them." (cmrdporcupine) — [HN 46744266](https://news.ycombinator.com/item?id=46744266)
  - Paid gating: "The ones that made us eventually pay for Gitlab were mandatory reviews and merge trains." (IshKebab) — [HN 46742432](https://news.ycombinator.com/item?id=46742432)
- Stacked MRs: "Both GitHub and GitLab have recently released new stacked MR tech ... (GH's seems a little better, with their one-button merge that GL lacks) ... bit both are so incredibly 'meh'." (2026-07-30) **[HN verified]** — [HN 49113344](https://news.ycombinator.com/item?id=49113344)
- GitLab's stacked-diff CLI compared with gh-stack: "both feel quite limiting." (pbrowne011, 2026-04-13) **[HN verified]** — [HN 47757495](https://news.ycombinator.com/item?id=47757495)
- The largest GitLab threads in the window are unrelated to review: workforce reduction, 2026-05-11, 703 points, 681 comments; "Roku developer repositories moved from GitHub to GitLab", 2026-10-24, 310 points, 226 comments **[HN verified]** — [HN 48100500](https://news.ycombinator.com/item?id=48100500); [HN 50222622](https://news.ycombinator.com/item?id=50222622)
- AI reviewers aimed at GitLab got little attention: "Show HN: Proval – Self-hosted code review agent for GitLab, Forgejo, and GitHub", 2026-08-27, 13 points, 1 comment **[HN verified]** — [HN 49465821](https://news.ycombinator.com/item?id=49465821)
- Not HN/Reddit (GitLab's own forum/tracker, first pass, unchanged): July 2026 forum post on a 15-second MR list; 2026-03-20 Severity 3 slowness incident — [GitLab Forum](https://forum.gitlab.com/t/open-merge-requests-page-is-incredibly-slow-15-seconds-to-load/134583); [GitLab infra #21606](https://gitlab.com/gitlab-com/gl-infra/production/-/work_items/21606)

### Inferences
- On HN, GitLab MR review is discussed only by comparison with GitHub. Speed is the one repeated complaint.

### Gaps
- r/gitlab and r/devops unread (Reddit blocked). HN's audience skews to GitHub, so low volume here says little about GitLab users' actual pain.

## 3. Reviewing markdown and prose: docs, RFCs, design docs, specs, AI agent output

### Takeaway
Two things are verified. First, a loud complaint in very large threads: AI-inflated documents that nobody reads. Second, demand for commenting on rendered markdown exists but shows up as many small launches with near-zero engagement (1 to 8 points each), not as a big thread or a request to GitHub. The clearest statements of the need are in the launch posts themselves. Plannotator is the one tool that other commenters recommend unprompted.

### Cited Findings

**Complaints about AI-written prose**
- In **"Appearing productive in the workplace"**, 2026-05-06, 1,634 points, 652 comments **[HN verified]**: quoting the article, "Requirements documents that were once a page are now twelve...", then "So now the 'productivity-gain bottleneck' is people who still care enough to review manually." Reply: "I just don't read this crap." (chatmasta) — [HN 48039715](https://news.ycombinator.com/item?id=48039715)
- In **"AI;DR (AI; Didn't Read)"**, 2026-08-17, 1,119 points, 692 comments **[HN verified]**: "My coworkers continue to dump hundreds of lines of AI documentation in every PR and every other line of code has between one and ten lines of AI generated comments ... I certainly don't read the long-winded AI comments or the AI documentation, but perhaps it's useful for the AI on its next pass." Reply: "I dump AI output in PRs, because it ads context for the AI reviewer." — [HN 49337050](https://news.ycombinator.com/item?id=49337050)
- In **"Ask HN: How is AI-assisted coding going for you professionally?"**, 2026-03-15, 434 points, 616 comments **[HN verified]**: "a lot of management LOVES to use Claude to generate 50 page design documents, PRDs, etc., and send them to us to 'please review as soon as you can'. Nobody reads it, not even the people making it." Reply: "now there is a 37 page document with explanation, mitigation, planning, steps, reviews, risks ..." — [HN 47392707](https://news.ycombinator.com/item?id=47392707)
- **"Programmers will document for Claude, but not for each other"**, 2026-06-05, 187 points, 156 comments **[HN verified]** — [HN 48411510](https://news.ycombinator.com/item?id=48411510)
- "I'm Not Reading Your AI-Generated Design Doc", 2026-09-08, 4 points, 0 comments **[HN verified]** — [HN 49614729](https://news.ycombinator.com/item?id=49614729)
- Spec-driven development is a live topic: "Spec-Driven Development: The Waterfall Strikes Back", 2025-11-15, 225 points, 191 comments; "Verified Spec-Driven Development (VSDD)", 2026-02-28, 211 points, 118 comments **[HN verified]** (comments not sampled) — [HN 45935763](https://news.ycombinator.com/item?id=45935763); [HN 47197595](https://news.ycombinator.com/item?id=47197595)
- CLAUDE.md / AGENTS.md get huge threads, but about authoring and tool support, not review: "AGENTS.md – Open format for guiding coding agents", 2025-08-20, 837 points, 382 comments; "Writing a good Claude.md", 2025-11-30, 748 points, 290 comments **[HN verified]** (comments not sampled) — [HN 44957443](https://news.ycombinator.com/item?id=44957443); [HN 46098838](https://news.ycombinator.com/item?id=46098838)

**Reviewing agent plans**
- **"Plan mode is dead"**, 2026-09-25, 593 points, 511 comments **[HN verified]** — [HN 49840054](https://news.ycombinator.com/item?id=49840054)
  - "Personally I ask Claude to write down a markdown file with its plan, then review the plan using plannotator, and then go back and forth" (stingraycharles, 2026-09-26) — [HN 49840054](https://news.ycombinator.com/item?id=49840054)
  - "I almost always have feedback to refine the plan and I want a clean separation of planning time before writing code." (dbbk) — [HN 49840054](https://news.ycombinator.com/item?id=49840054)
  - "/plan is still useful, I still need to review what it's going to do and still make revisions." (rnvannatta) — [HN 49840054](https://news.ycombinator.com/item?id=49840054)
  - "How do I use plannotator to review an arbitrary markdown file? It always opens the Claude Code plan file for me." (c_s_guy) — [HN 49840054](https://news.ycombinator.com/item?id=49840054)

**Launches of markdown / plan review tools (all [HN verified]; note the low counts)**
- "Show HN: Plannotator – annotate agent plans, diffs, and HTML", 2026-06-11, 5 points, 2 comments: "instead of approving a wall of text in the terminal, the plan opens in your browser and you could mark it up like a document." — [HN 48495970](https://news.ycombinator.com/item?id=48495970)
- "Show HN: Markleft – how I review Claude's Markdown plans", 2026-08-13, 8 points, 2 comments — [HN 49284329](https://news.ycombinator.com/item?id=49284329)
- "Show HN: Review Markdown files like a document" (Azure DevOps extension), 2026-09-02, 4 points, 0 comments: "Reviewing changes to a markdown file still requires you switch back and forth between the preview and source mode. The preview mode is easier to read but does not show diffs or comments, whereas the source mode allows diffs and comments but is not easy to read. This is also the primary reason why some teams still hesitate to move away from Word documents" — [HN 49535283](https://news.ycombinator.com/item?id=49535283)
- "Show HN: Rico: Rich Markdown Reviews for GitHub PRs", 2026-11-22, 3 points, 0 comments: "The review gap for docs that can be represented in Markdown for Google Docs, Slack Canvas compared to Github is large, especially considering the drive to do more spec/document driven development." — [HN 50603495](https://news.ycombinator.com/item?id=50603495)
- "Show HN: md-redline - inline review comments for markdown, readable by AI agents", 2026-04-06, 2 points, 0 comments: "As a PM, I never write specs or stories anymore. AI generates, I review/provide feedback ... But the feedback loop is clunky: difficult to read raw markdown files, annotate, and iterate." — [HN 47656530](https://news.ycombinator.com/item?id=47656530)
- "Show HN: MRSF – A sidecar review format for Markdown", 2026-03-03, 1 point, 3 comments: "Inline comments clutter documents. GitHub PR comments disappear once merged."; a reply: "The anchoring is the hard part." — [HN 47231208](https://news.ycombinator.com/item?id=47231208)
- "OMGfixMD – Comment on Markdown like it's a doc", 2026-04-21, 4 points, 1 comment — [HN 47845172](https://news.ycombinator.com/item?id=47845172)
- "Show HN: Open-Plan-Annotator – Annotate Agent Plans Like a Google Doc 100% Local", 2026-02-28, 1 point, 0 comments — [HN 47199360](https://news.ycombinator.com/item?id=47199360)
- "Show HN: Open-source TUI for commenting on your agent's plans", 2026-08-24, 1 point, 0 comments: "large scrollbacks, comments get lost in transcripts" — [HN 49422692](https://news.ycombinator.com/item?id=49422692)
- "Show HN: Skill to annotate any Markdown file for AI feedback" (Plannotator), 2026-02-17, 1 point, 0 comments: "Users submitted a feature request to be able to annotate any file." — [HN 47048696](https://news.ycombinator.com/item?id=47048696)
- Others of the same kind, 1 to 5 points each: "Show HN: Interactive plan annotation and sharing for Claude Code" (2025-12-29, 4 points), "Show HN: md-review" (2026-01-18, 1 point), "Show HN: Crit – Review AI agent work like you review PRs" (2026-03-10, 4 points), "Show HN: PlanBridge" (2026-05-14, 4 points), "Show HN: Plannotator Inbox" (2026-10-09, 3 points) — [HN 46425651](https://news.ycombinator.com/item?id=46425651); [HN 47322273](https://news.ycombinator.com/item?id=47322273)
- Lobsters: "comments in the repo" is the top wish in "What would you want from a forge?" (see section 5); nothing on Lobsters specifically about reviewing markdown or plans **[Lobsters verified]** — [Lobsters wed6lj](https://lobste.rs/s/wed6lj)

### Inferences
- At least 15 separate launches between December 2025 and November 2026 target the same gap, and none passed 8 points. Builders feel the need; HN readers have not rallied to any one answer. Plannotator's traction shows in comments of other threads rather than in its own launch.
- The stated needs are consistent: read the rendered view, comment on a passage, keep diffs visible, hand comments back to the agent, and keep comments anchored across edits. Where comments live (HTML markers in the file, sidecar JSON/YAML, session only) is unsettled.
- The explicit comparison with Google Docs / Word / Slack Canvas appears in launch posts, not in reader comments.

### Gaps
- HN comment search for "rendered markdown" with "pull request", and for "Google Docs" with "pull request" and markdown, returned 0 hits since June 2025. No reader comment asking GitHub or GitLab for comments on rendered markdown was found. Algolia requires all words to match, so differently worded comments could be missed.
- Nothing found on reviewing RFCs or ADRs in PRs. Nothing about reviewing (as opposed to writing) CLAUDE.md / AGENTS.md.
- r/technicalwriting, r/ClaudeAI, r/cursor, r/LocalLLaMA unread (Reddit blocked).

## 4. Which Show HN / Reddit launch posts for review tools drew the most interest since mid-2025?

### Takeaway
The best-received launches help a human decide where to look in a large diff: a heatmap diff viewer (265 points) and Stage's "chapters" (130 points, 111 comments). Launches of generic AI reviewers and of markdown/plan reviewers mostly stayed under 10 points. Stage's sunsetting was reported on HN in July 2026.

### Cited Findings (all [HN verified])
- "Open Code Review – An AI-powered code review CLI tool", 2026-06-05, 284 points, 73 comments (not a Show HN; comments not sampled) — [HN 48406358](https://news.ycombinator.com/item?id=48406358)
- **"Show HN: I made a heatmap diff viewer for code reviews"**, 2025-10-30, 265 points, 68 comments. "This is something I have found missing in my current workflow when reviewing PR's. Particularly in the age of large AI generated PR's."; "This makes reading long PRs not instantly LGTM"; ask: label what each color means; ask: learn from my prior reviews — [HN 45760321](https://news.ycombinator.com/item?id=45760321)
- **"Show HN: Stage – Putting humans back in control of code review"**, 2026-04-16, 130 points, 111 comments. Post: "We're two engineers who got frustrated with GitHub's UI for code review." Criticism: "Isn't that what commits are for? ... If the committers (whether human or LLM) are well-behaved, this info is already available in the PR." (tasuki); "The idea of a workplace where people can't be bothered to read what the ai is coding but someone else is expected to read and understand if it's good or slop just doesn't really add up." (whywhywhywhy); "where's the moat?" Asks: adjust chapter splits manually; split at the git level; "I would love to see PR comments ... be automatically synced back to the context coding agents have" — [HN 47796818](https://news.ycombinator.com/item?id=47796818)
- "Show HN: Stage CLI", 2026-05-07, 46 points, 32 comments. Asks: a terminal version; "directly incorporating rich feedback/review into the agent loop" — [HN 48050732](https://news.ycombinator.com/item?id=48050732)
- "Show HN: Stage is sunestting their product, what now?" (a competitor's post), 2026-07-21, 2 points, 0 comments: "Adding more AI generated stuff to an already large AI-generated code just makes the review slower and more daunting." — [HN 48996894](https://news.ycombinator.com/item?id=48996894)
- "Maiao: Gerrit-style code review workflow for GitHub, GitLab, Gitea, others", 2026-08-25, 114 points, 74 comments. "As someone who much prefers Gerrit's UI/UX over GitHub's UI, I was disappointed that this wasn't replicating the UI for GH reviews ... a wish someone would create such a thing for those of us forced to leave Gerrit behind for... GitHub." (jasonlotito); skeptic: "Who is creating a separate PR for each commit on their feature/fix branch? sounds like crazy town." — [HN 49441666](https://news.ycombinator.com/item?id=49441666)
- "Reviewing Large Changes with Jujutsu", 2026-03-12, 108 points, 16 comments (comments not sampled) — [HN 47349889](https://news.ycombinator.com/item?id=47349889)
- "Show HN: adamsreview – better multi-agent PR reviews for Claude Code", 2026-05-11, 85 points, 53 comments (comments not sampled) — [HN 48090276](https://news.ycombinator.com/item?id=48090276)
- "Show HN: Diffle, a keyboard-centric diff viewer with LSP support", 2026-10-08, 76 points, 12 comments — [HN 50006930](https://news.ycombinator.com/item?id=50006930)
- "Show HN: Haystack – Review the PRs that need human attention", 2026-05-18, 45 points, 17 comments. "Let AI review the code written by AI? interesting..." — [HN 48182856](https://news.ycombinator.com/item?id=48182856)
- "Show HN: GitHub 'Lines Viewed' extension to keep you sane reviewing long AI PRs", 2026-02-13, 40 points, 43 comments. Top ask: "how do you get your comments that you add in the review back into your agent (Claude Code, Cursor, Codex etc.)? Everybody talks about AI doing the code review, but I want a solution for the inverse" (fotcorn). Pushback: "What happened to closing PRs like thise with a short and simple 'This is unreadable. Split it into smaller self-contained commits...'" (crote) — [HN 47006587](https://news.ycombinator.com/item?id=47006587)
- "Show HN: Better Hub – A better GitHub experience", 2026-02-26, 38 points, 48 comments — [HN 47164079](https://news.ycombinator.com/item?id=47164079)
- "Show HN: I canceled my AI code reviewer and wrote a free local one", 2026-08-18, 23 points, 32 comments; "Ask HN: What tools are you using for AI-assisted code review?", 2026-06-18, 26 points, 31 comments (comments not sampled) — [HN 49345154](https://news.ycombinator.com/item?id=49345154); [HN 48587808](https://news.ycombinator.com/item?id=48587808)
- "Show HN: Revdiff – TUI diff reviewer with inline annotations for AI agents", 2026-04-12, 17 points, 4 comments — [HN 47742437](https://news.ycombinator.com/item?id=47742437)
- Low traction (0 to 5 points): "Show HN: GuidedReview" (2026-08-05, 2 points, 0 comments), "Show HN: MergeAtlas – A better way to review PRs" (2026-11-09, 4 points, 0 comments), "Show HN: R3 – A Local Code Review Tool for You and Your AI Agent" (2026-07-10, 5 points, 2 comments), "Show HN: Know Which Pull Request to Review Next" (2026-09-15, 2 points, 0 comments), "Show HN: AI pull request reviewer that analyzes Git diffs" (2026-03-06, 1 point, 1 comment) — [HN 49179546](https://news.ycombinator.com/item?id=49179546); [HN 50429817](https://news.ycombinator.com/item?id=50429817)
- Markdown / plan review launches: all 1 to 8 points; listed in section 3.

### Inferences
- Three asks repeat across launch threads: send my review comments back to the coding agent; let me control or correct how the diff is grouped and ordered; work locally or in the terminal before a PR exists.
- The standing objection to "guided review" tools: good commits already do this, and adding AI summaries to AI code adds reading.

### Gaps
- No Reddit launch posts could be read. No Lobsters launch of a review tool exceeded 18 score in what I saw ("hutch: local code reviews in emacs", 2026-10-06, 6 score, 1 comment) — [Lobsters search](https://lobste.rs/search?q=stacked&what=stories&order=newest)

## 5. What do people say they have switched to or built for themselves, and why?

### Takeaway
Platform moves (Codeberg, Forgejo, Tangled) draw the biggest threads but are motivated by reliability, trust and AI policy. For review specifically, people report Graphite, Gerrit-style tools, jj, reviewing locally in their editor, and home-built review pipelines or agent-feedback tools. The strongest Lobsters wish is review comments stored in the repository itself.

### Cited Findings
- **Lobsters "What would you want from a forge?"**, 2026-05-19, 60 score, 91 comments **[Lobsters verified]** — [Lobsters wed6lj](https://lobste.rs/s/wed6lj)
  - Top comment (score 56): "An absolute deal breaker for me is having code review comments being part of the repository itself. Anything that stores this extremely valuable historical content on a mailing list, in a database silo ... is, fundamentally, the same kind of risk as GitHub." (matklad)
  - "Code review and approval is the bottleneck ... I'd like to be able to edit code as I review it, and have it amend (git-absorb) ... Edit Suggestion hack on Github is fiddly and spams history." (kornel, score 17)
  - "Being able to do code reviews locally in your editor of choice, instead of being forced into some clunky web interface" (yorickpeterse, score 10)
  - "I would also like 'inline patch splitting' as a reviewer. Let me select what I think is good, and then approve that stuff ... Stacked PRs are, IMO, still too heavyweight of an idea for this." (rtpg, score 6)
- **Lobsters "Code Review Can Be Better"**, 2025-08-20, 99 score, 45 comments **[Lobsters verified]**: "Why not ditch GitHub PRs entirely and just use git? ... the reviewer pulls it down and reviews the code directly in their favorite editor/diff tool leaving comments in code or fixing stuff directly" (borisk, score 12); a builder of git-pr: "use comments in code, but leveraging range-diff" (erock) — [Lobsters zxglnn](https://lobste.rs/s/zxglnn)
- Other Lobsters threads: "Every layer of review makes you 10x slower", 2026-03-16, 86 score, 16 comments; "Maintaining shadow branches for GitHub PRs", 2026-01-23, 18 score, 28 comments; "Make Reviews Possible Again With This One Simple Trick", 2026-07-27, 6 score, 27 comments ("Giihub has just always had broken review tooling and a lot of people are influenced by GitHub") **[Lobsters verified]** — [Lobsters search](https://lobste.rs/search?q=stacked+PRs&what=stories&order=relevance); [Lobsters 2shapa](https://lobste.rs/s/2shapa)
- Graphite: "at $DAYJOB we are now all on graphite and that stacking is super neat. The web part is frustratingly slow" (ndr, 2025-08-21) **[HN verified]** — [HN 44967469](https://news.ycombinator.com/item?id=44967469)
- VS Code extension for local review: "I use the GitHub Pull Request extension in VSCode to do the same thing (reviewing code locally in my editor)." **[HN verified]** — [HN 44967469](https://news.ycombinator.com/item?id=44967469)
- jj: "I often switch to jj if I want to split my work for easy reviewing" (sepeth, 2026-07-30) **[HN verified]** — [HN 49112232](https://news.ycombinator.com/item?id=49112232)
- Home-built pipelines: "We've been building our own Review Pipeline, including automated review guides, risk detection and much more." (capevace, 2026-11-07); distilling PR review comments back into CLAUDE.md and Bugbot rules (sscarduzio, 2026-04-16) **[HN verified]** — [HN 50408931](https://news.ycombinator.com/item?id=50408931); [HN 47796818](https://news.ycombinator.com/item?id=47796818)
- Dropping paid AI reviewers: "Problem with Code Review is it is quite straightforward to just prompt it ... I don't need second subscription" (ahmadyan, 2026-01-26); "It's not terribly hard to write a Copilot GHA that does this yourself" (taude) **[HN verified]** — [HN 46766961](https://news.ycombinator.com/item?id=46766961)
- Leaving GitHub, all **[HN verified]**: "Migrating the main Zig repository from GitHub to Codeberg", 2025-11-27, 927 points, 893 comments; "Moving from GitHub to Codeberg, for lazy people", 2026-03-26, 638 points, 352 comments; "Leaving GitHub for Forgejo", 2026-05-13, 634 points, 362 comments; "I regret migrating to Codeberg", 2026-07-23, 565 points, 567 comments; "Why developers are ditching GitHub for Codeberg and self-hosting alternatives", 2026-07-09, 367 points, 261 comments; "FFmpeg moves to Forgejo", 2025-08-13, 364 points, 353 comments; "Tangled, a Git collaboration platform built on atproto", 2025-10-10, 332 points, 86 comments — [HN 46064571](https://news.ycombinator.com/item?id=46064571); [HN 48121266](https://news.ycombinator.com/item?id=48121266); [HN 49021856](https://news.ycombinator.com/item?id=49021856)
  - Review is not the draw: "Forgejo's code review tool slavishly follows GitHub ... and so has the same inferior developer workflow that comes with that." (cmrdporcupine, 2026-01-24) — [HN 46744266](https://news.ycombinator.com/item?id=46744266)
  - In the Forgejo thread, review-related comments are about slop PRs: "with the slop pull request currently plaguing the open collaboration model I foresee more projects moving (back) to the take-it-or-leave-it model." — [HN 48121266](https://news.ycombinator.com/item?id=48121266)
  - One individual move over review UX: "I'm a fan of Gitlab. Moved all my repos over there and shut down my github account" (2025-10-17, in a 2-point thread) — [HN 45616690](https://news.ycombinator.com/item?id=45616690)

### Inferences
- People switch forges for trust and uptime, and patch review with overlays (Graphite, jj, editor-based review, custom agents). No alternative forge is praised for better review; Gerrit is the reference people miss.
- "Review comments should live with the code and survive history rewrites" unites the Lobsters forge wish, the HN force-push complaints and the markdown sidecar-format experiments.

### Gaps
- Comments in the large migration threads were sampled only by keyword in the Forgejo thread; the Zig and Codeberg threads are verified for counts only.
- Reddit accounts of switching could not be read.
