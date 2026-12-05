# Social media sentiment on code review and document review (June 2025 to December 2026)

Notes written 2026-12-05. Second pass: Bluesky, Mastodon and dev.to are now read first-hand through their public APIs.

**Read this first: what was read, and how.**

| Network | Status | How |
|---|---|---|
| Bluesky | Read first-hand, but NOT by search. | `app.bsky.feed.searchPosts` on `public.api.bsky.app` returns HTTP 403 from Bluesky itself (tried twice); `api.bsky.app` is still blocked by the session proxy. Fallback used: `getAuthorFeed` for 44 hand-picked developer and vendor accounts back to 2025-06-01, filtered locally by keyword (496 posts matched a loose filter), plus `getPostThread` and `getQuotes` on 9 high-engagement posts to see replies and quote-posts from other people. |
| Mastodon | Read first-hand. | Public hashtag timelines on mastodon.social: codereview, codereviews, pullrequest, pullrequests, mergerequest, github, gitlab, docsascode, technicalwriting, stackedprs, aislop, claudecode, forgejo, codeberg. 3,205 posts fetched; 585 matched a loose keyword filter from 2025-06-01 on. |
| dev.to | Read first-hand. | `/api/articles?tag=...&top=540` for 13 tags; 3,140 articles fetched, 519 matched a loose keyword filter from 2025-06-01 on. |
| X (Twitter), LinkedIn | Web search snippets only (first pass). | Not read first-hand. No like counts. |
| Hacker News, GitHub Community discussions, GitLab issues, press | Web search snippets only (first pass). | news.ycombinator.com is now allowed but was not re-read in this pass. |

Limits that the report writer must carry through:

- **The Bluesky sample is a set of accounts I chose, not a search of the network.** It finds what well-known developers said and what people replied to them. It cannot find a high-engagement post by someone outside those 44 accounts unless it was a reply or quote on one of the 9 threads opened. Four busy accounts hit the 30-page cap before reaching June 2025: steveklabnik.com (back to 2026-02-16), apenwarr.ca (2026-03-05), xeiaso.net (2025-07-24), and akien.bsky.social reached 2025-06-09. mitchellh.com, kdaigle.bsky.social and gitlab.com returned no own posts in the window.
- **Mastodon hashtag timelines are low-engagement and recent.** The #codereview timeline's 240 posts are almost all September to December 2026 (62 in Sept, 81 in Oct, 72 in Nov, 8 in Dec). Counts shown are as seen from mastodon.social, which can under-count favourites and boosts for posts from other instances.
- **Engagement numbers are exactly as returned by the APIs on 2026-12-05.** Bluesky: L = likes, R = reposts, C = replies, Q = quotes. Mastodon: F = favourites, B = boosts, C = replies. dev.to: R = public reactions, C = comments.
- **Quotes marked [first-hand] are verbatim from API text.** Items marked [search snippet] are from the first pass, relayed by a search tool's summary, and should be checked before printing.
- All posts are anecdote. The theme counts below count the posts listed in this file (111 first-hand items), which reflects my sampling and my hand-assignment of one theme per post, not network-wide volume.

## What are the recurring complaints about GitHub PR review, and about GitLab MR review?

### Takeaway
In the first-hand sample, two themes tie for most frequent (23 posts each): the flood of AI-generated PRs burdening maintainers, and review load that people say will not scale. The single most-engaged post found on any network is a Godot maintainer's complaint about AI slop PRs (1,983 likes, 865 reposts). Complaints about GitHub's Files changed page are fewer (7) but pointed; GitLab is nearly absent (4 posts).

### Cited Findings

**Theme ranking, first-hand items only (111 posts: 76 Bluesky, 15 Mastodon, 20 dev.to). Each post was assigned by hand to one theme; nearly all are quoted below or in later sections, a few are counted without a quote.**

| Rank | Theme | Count | Bluesky / Mastodon / dev.to | Date range | Most-engaged item |
|---|---|---|---|---|---|
| 1= | AI-generated PR flood, slop, maintainer burden | 23 | 20 / 2 / 1 | Aug 2025 to Nov 2026 | akien, 2026-02-16, L1983 |
| 1= | Review load, "review won't scale", future of review | 23 | 17 / 1 / 5 | Sep 2025 to Nov 2026 | gergely, 2025-09-04, L247 |
| 3 | AI review bots: use, praise, noise, wrong findings | 16 | 6 / 2 / 8 | Aug 2025 to Nov 2026 | gergely, 2026-03-31, L163 |
| 4 | Stacked PRs (launch, praise, criticism) | 12 | 9 / 1 / 2 | Apr to Aug 2026 | github, 2026-07-30, L190 |
| 5 | Review tools do not fit AI-written code (want prompt, provenance, context, local tool) | 8 | 5 / 2 / 1 | Dec 2025 to Nov 2026 | gergely, 2025-12-14, L171 |
| 6 | GitHub Files changed page: speed, folded comments | 7 | 6 / 1 / 0 | Jul 2025 to Oct 2026 | github, 2025-07-01, L68; critic joel.drapper.me L39 |
| 7= | Verbose AI-written PR descriptions; nowhere to attach supplemental material | 6 | 6 / 0 / 0 | Sep to Nov 2026 | simonwillison, 2026-11-09, L284 |
| 7= | Reviewing plans and specs before code ("shift review left") | 6 | 4 / 1 / 1 | Dec 2025 to Nov 2026 | apenwarr, 2026-03-20, L46 |
| 9 | GitLab MR review | 4 | 1 / 2 / 1 | Jan to Nov 2026 | bo_brinkman, 2026-10-23, F2 B3 |
| 10= | GitHub reliability touching PRs | 3 | 2 / 1 / 0 | Apr to Dec 2026 | steveklabnik, 2026-04-27, L104 |
| 10= | Docs / markdown review by writers | 3 | 0 / 2 / 1 | Sep to Nov 2026 | remixtures, 2026-10-17, F3 B2 |

Most recent themes (items dated October to December 2026): verbose AI PR descriptions (Nov), AI review bots being wrong (Oct, Nov), Files changed folded comments (Oct), review load (Oct, Nov), plan and spec review (Nov).

**AI-generated PR flood (23) [first-hand]**
- @akien.bsky.social (Rémi Verschelde, Godot), 2026-02-16, L1983 R865 C54 Q48: "Honestly, AI slop PRs are becoming increasingly draining and demoralizing for #Godot maintainers." — [Bluesky](https://bsky.app/profile/akien.bsky.social/post/3meyerixvhs2p)
- Same thread, L314 R20 C6: "We find ourselves having to second guess every PR from new contributors, multiple times per day: - The description is verbose LLM output, is the code written at least partially by a human? - Does the "author" understand the code they're sending? - Did they test it? Are the test results made up?" — [Bluesky](https://bsky.app/profile/akien.bsky.social/post/3meyev4v2tc2p)
- Same thread, L260: "What do you do when you ask a PR author if they used AI because you're suspicious, and they all reply "yes I used it to write the PR description because I'm bad with English"?" — [Bluesky](https://bsky.app/profile/akien.bsky.social/post/3meyeyc6r7c2p)
- Same thread, L251: "Maintainers spend a lot of time assisting new contributors to help them get PRs in a mergeable state. I don't know how long we can keep it up." — [Bluesky](https://bsky.app/profile/akien.bsky.social/post/3meyfc77d6k2p)
- Same thread, L19: "So ideally a system like this would be built into the Git hosting platform (GitHub, GitLab, Codeberg, etc.)." — [Bluesky](https://bsky.app/profile/akien.bsky.social/post/3meyjmbuj5c25)
- @akien.bsky.social, 2026-06-22, L195: "Any slop PR is automatically rejected, as simple as that." and L129: "we've merged ca. 47 PRs with AI disclosures out of 3700 in the past two release cycles, so 1.27%." — [Bluesky](https://bsky.app/profile/akien.bsky.social/post/3moudhfwqwl2f); [Bluesky](https://bsky.app/profile/akien.bsky.social/post/3moudhfwsv42f)
- @mitsuhiko.at (Armin Ronacher), 2026-01-18, L275 R65 C23 Q32: "AI-generated PRs flooding overwhelmed maintainers. I don't think we're ready for our new powers we're wielding." — [Bluesky](https://bsky.app/profile/mitsuhiko.at/post/3mcowqzrbls2o)
- @mitsuhiko.at, 2025-10-19, L21: "the repo is full of low effort issues and pull requests so my default response now is to just leave it." — [Bluesky](https://bsky.app/profile/mitsuhiko.at/post/3m3kx2hh3es2x)
- @simonwillison.net, 2026-02-12, L246 R40: "please don't let it spam GitHub projects with PRs and then write aggressive blog posts attacking the reputation of the maintainers who close those PRs" — [Bluesky](https://bsky.app/profile/simonwillison.net/post/3meokfhbqxs2u)
- @simonwillison.net, 2025-12-18, L202 R51: "I see a lot of complaints about untested AI slop in pull requests. Submitting those is a dereliction of duty as a software engineer: Your job is to deliver code you have proven to work" — [Bluesky](https://bsky.app/profile/simonwillison.net/post/3mabgqn5o3k2g)
- @simonwillison.net, 2026-04-30, L190: "The Zig project's rationale for their blanket ban on AI-assisted contributions makes a lot of sense to me - for them, time spent reviewing PRs isn't about the code, it's about growing new contributors" — [Bluesky](https://bsky.app/profile/simonwillison.net/post/3mkohhvx6fs22)
- @simonwillison.net, 2026-03-04, L171: "Inflicting unreviewed code on collaborators, aka dumping a thousand line PR without even making sure it works first" — [Bluesky](https://bsky.app/profile/simonwillison.net/post/3mgavinlees2k)
- @gergely.pragmaticengineer.com, 2026-01-27, L145 C17 Q8: "I cannot unsee the death of the pull request in open source upon us. PRs from external contributors made a lot of sense when it was hard to write code" — [Bluesky](https://bsky.app/profile/gergely.pragmaticengineer.com/post/3mdfj6kor6s2h)
- @gergely.pragmaticengineer.com, 2026-02-01, L24: "Pull requests (PRs) are dead, long live prompt requests (also PRs?)" — [Bluesky](https://bsky.app/profile/gergely.pragmaticengineer.com/post/3mdrqd5v3i22p)
- @jakearchibald.com, 2026-06-05, L63 R12 Q8, quoting Ladybird: "We will no longer accept public pull requests. From now on, code changes to the Ladybird codebase will only be introduced by project maintainers." — [Bluesky](https://bsky.app/profile/jakearchibald.com/post/3mnk3cpir4s2i)
- @github.com, 2026-06-18, L68 C6: "Pull requests are easier to open than ever, but every review still takes human effort. Introducing pull request limits: maintainers can cap how many open PRs contributors without write access can have" — [Bluesky](https://bsky.app/profile/github.com/post/3molyghgjok2a)
- @mk.gg quoting it, 2026-08-10, L5: "I'm a big fan of the new GitHub PR limits. Non-maintainers on EmDash can only have six PRs open at any time" — [Bluesky](https://bsky.app/profile/mk.gg/post/3msq3wyn6ss25)
- @xeiaso.net, 2026-08-10, L32: "AI agents now really snitch on themselves in issue/PR metadata instead of just in commit footers." — [Bluesky](https://bsky.app/profile/xeiaso.net/post/3msq6ve2qhk26)
- @timfish.dev (reply), 2025-12-14, L1: "If you don't do this you're just moving the work/effort to the review stage." — [Bluesky](https://bsky.app/profile/timfish.dev/post/3m7xo4anfa22e)
- Mastodon @pawamoy@fosstodon.org, 2025-08-29, F2 B2 C3: "How would you phrase some requirement checkboxes in a pull request template regarding the use of AI / LLMs?" — [Mastodon](https://fosstodon.org/@pawamoy/115112275413598375)
- Mastodon @frontenddogma@mas.to, 2026-06-13, F2 B2, sharing "Banning Agent PRs Won't Save Open Source". — [Mastodon](https://mas.to/@frontenddogma/116741585780305741)
- dev.to sarvar_04, 2026-11-17, R102 C103: "AI agents open 17 million pull requests a month. I built a gate that rejects the ones that lie." (title; the 17 million figure is the author's and not verified) — [dev.to](https://dev.to/aws-builders/ai-agents-open-17-million-pull-requests-a-month-i-built-a-gate-that-rejects-the-ones-that-lie-46n7)

**Review load and whether review scales (23) [first-hand]**
- @gergely.pragmaticengineer.com, 2026-07-16, L133 R14 C21 Q6: "One thing I am hearing that is top of mind for many eng leaders "What are we doing to deal with this ongoing increase in code review load?!" Everyone is seeing it, no one seeing a solution" — [Bluesky](https://bsky.app/profile/gergely.pragmaticengineer.com/post/3mqqy4hmtr22t)
- Replies and quotes to it: @why.bsky.world L24: "Has code review ever scaled? Every org ive been a part of at some point just devolves to a brief LGTM on most PRs"; @antiali.as L13: "We've got to get better at testing, and I think code review was a crutch for it."; @segfaultcult.com L5: "my company just stopped doing code reviews entirely."; @jdlong.cerebralmastication.com L8: "Folks will stop manually reviewing. I guarantee it. Don't mistake my prediction with a recommendation."; @realneilc.bsky.social L3: "The funny thing is code review never scaled." — [why.bsky.world](https://bsky.app/profile/why.bsky.world/post/3mqqzrbynb22h); [antiali.as](https://bsky.app/profile/antiali.as/post/3mqr2qd6bxc2x); [segfaultcult.com](https://bsky.app/profile/segfaultcult.com/post/3mqr5bb3sz22k); [jdlong](https://bsky.app/profile/jdlong.cerebralmastication.com/post/3mqqyotql7c2z); [realneilc](https://bsky.app/profile/realneilc.bsky.social/post/3mqryvci44c2r)
- @gergely.pragmaticengineer.com, 2025-09-04, L247 R28 C27: "If I was an engineer at Coinbase and heard this mandate, I'd just start to review AI code less rigorously and let it rip." — [Bluesky](https://bsky.app/profile/gergely.pragmaticengineer.com/post/3lxyjsvehh22q)
- @gergely.pragmaticengineer.com, 2026-09-16, L57 R13: "Fresh data from GitHub: Agent-generated PRs have exploded in size. 9x the last 8 months (!!) ... This is why everyone is rethinking code reviews" — [Bluesky](https://bsky.app/profile/gergely.pragmaticengineer.com/post/3mvnarnytz22r)
- @kelseyhightower.com, 2026-01-14, L88: "Yes, we need code reviews. ... Most of this can be automated." and L61: "I bet code review pipelines are on fire. We were barely able to keep up when people were writing the code." — [Bluesky](https://bsky.app/profile/kelseyhightower.com/post/3mcefdz6o6s2t); [Bluesky](https://bsky.app/profile/kelseyhightower.com/post/3mcduazpeo22u)
- @hillelwayne.com live-posting a CraftConf talk, 2026-06-04, L59: "PRs are 3x bigger, and 40% of AI code is now merged without human review." and L57: "More, longer pull requests, most devs are dying of code fatigue. Those who still do manual review don't get rewarded in performance reviews." (second-hand conference figures, unverified) — [Bluesky](https://bsky.app/profile/hillelwayne.com/post/3mnh5z3ye6s2j); [Bluesky](https://bsky.app/profile/hillelwayne.com/post/3mnh7qz47r22j)
- @crawshaw.io, 2026-05-07, L26: "I am giving a talk today about issues in 2026 with code review." — [Bluesky](https://bsky.app/profile/crawshaw.io/post/3mlbth4ker22y)
- @github.com, 2026-06-06, L25: "Agent-generated pull requests pass the tests and show clean diffs, so you merge. That's exactly the problem." — [Bluesky](https://bsky.app/profile/github.com/post/3mnntrsng7v2v)
- @sasajuric.bsky.social, 2025-12-14, L14: "Code review has never been more important than in the age of AI-generated code." — [Bluesky](https://bsky.app/profile/sasajuric.bsky.social/post/3m7y6bbizns2r)
- @iurysouza.dev, 2026-01-27, L1: "Who's going to review all that? The old PR review model is being stretched to its limit." — [Bluesky](https://bsky.app/profile/iurysouza.dev/post/3mdfn6bg7nc27)
- @coderabbitai.bsky.social (vendor), 2026-11-23, L2: "Code review capacity is now the biggest delivery bottleneck for 45% of engineers" (citing LeadDev's AI Code Review Report 2026). — [Bluesky](https://bsky.app/profile/coderabbitai.bsky.social/post/3n2ykhpwbcm2t)
- Mastodon @ivastintech, 2026-10-08, F3 B1: "Writing code got cheap. Reading it didn't, and reading is where teams now queue." — [Mastodon](https://mastodon.social/@ivastintech/117407062958888370)
- dev.to: heinrichneb, 2026-08-24, R67 C94, "AI promoted every developer to reviewer. Nobody tested the reviewer."; nfrankel, 2026-11-26, R57 C53, "On reviewing AI-generated code"; adamthedeveloper, 2026-07-13, R55 C49, "I Could Review It. I Couldn't Write It."; polivkadev, 2026-04-09, R15 C2, "The Review Revolution"; debashish_ghosal, 2026-09-26, R14 C5, "AI Promoted Every Developer to Reviewer. Nobody Measured Whether We Got Worse." — [heinrichneb](https://dev.to/heinrichneb/ai-promoted-every-developer-to-reviewer-nobody-tested-the-reviewer-m4h); [nfrankel](https://dev.to/nfrankel/on-reviewing-ai-generated-code-3olj); [adamthedeveloper](https://dev.to/adamthedeveloper/i-could-review-it-i-couldnt-write-it-3gfj); [polivkadev](https://dev.to/polivkadev/the-review-revolution-why-code-review-is-now-the-most-important-skill-you-have-1j1f); [debashish_ghosal](https://dev.to/debashish_ghosal/ai-promoted-every-developer-to-reviewer-nobody-measured-whether-we-got-worse-1mkk)

**AI review bots (16) [first-hand]**
- @gergely.pragmaticengineer.com, 2026-03-31, L163: "Anthropic sells Claude Code security reviews positioned as something v powerful (costing $15-25 per PR review)" — [Bluesky](https://bsky.app/profile/gergely.pragmaticengineer.com/post/3mieeee62ik2e)
- @rich-harris.dev, 2025-08-12, L109: "copilot complained that the repo doesn't have copilot instructions on a comment **in the PR in which copilot is generating copilot instructions**" — [Bluesky](https://bsky.app/profile/rich-harris.dev/post/3lw7ewhowtc2i)
- @akien.bsky.social, 2026-06-22, L67: "We don't use AI to review PRs. PR reviewers have a responsibility to ensure the code quality and correctness." — [Bluesky](https://bsky.app/profile/akien.bsky.social/post/3mouguh4tls24)
- @mitsuhiko.at, 2025-12-15, L44: "I only use codex for code review." — [Bluesky](https://bsky.app/profile/mitsuhiko.at/post/3m7zlpm3tdc2e)
- @apenwarr.ca, 2026-03-05, L31: "I'm not declaring a singularity until Claude can find all the bugs that Claude just put into my PR, in less than ten iterations of asking it to code review itself" — [Bluesky](https://bsky.app/profile/apenwarr.ca/post/3mgdw7kspgc2f)
- @sregg.bsky.social (reply), 2026-07-16, L2: "A very annoying thing I started to see at my company is developers setting use Claude automation to comment on PRs automatically on their behalf (on top of the existing Claude PR review system)." — [Bluesky](https://bsky.app/profile/sregg.bsky.social/post/3mqrlupxe2k2j)
- Mastodon @Larvitz@burningboard.net, 2026-11-08, F9 B8 C2: "on my biggest real PR, 18 of 29 first-pass findings were discarded after a second pass checked them against the actual code." — [Mastodon](https://burningboard.net/@Larvitz/117581567389327495)
- Mastodon @oliverzehentleitner@burningboard.net, 2026-11-24, F1 B2: "One review described a catalog with 36 keys. The code had 3." — [Mastodon](https://burningboard.net/@oliverzehentleitner/117671098270532410)
- dev.to: techgirl1908, 2025-11-25, R164 C9, "How I Taught GitHub Copilot Code Review to Think Like a Maintainer"; lovestaco, 2026-11-07, R53 C7, "You tried git-lrc. Meet LiveReview"; dev_kiran, 2026-11-22, R52 C5, "Local AI Code Review Before a PR"; harsh2644, 2026-04-30, R52 C31, "5 Levels of AI Code Review"; cseeman, 2026-07-09, R46 C46, "Return on Attention: Why AI Code Reviews Are Wearing Us Out"; cyclopt_dimitrisk, 2026-11-02, R28 C50, "Your AI code reviewer isn't a second opinion. It may be the first opinion again."; tranlongan, 2026-03-08, R12 C0, "I got tired of AI Reviewers hallucinating, so I built an Autonomous Agent for GitLab instead."; itay-maman, 2026-04-05, R3, "20 lines of markdown replaced my code review bot". — [techgirl1908](https://dev.to/techgirl1908/how-i-taught-github-copilot-code-review-to-think-like-a-maintainer-3l2c); [lovestaco](https://dev.to/lovestaco/you-tried-git-lrc-meet-livereview-7od); [dev_kiran](https://dev.to/dev_kiran/local-ai-code-review-before-a-pr-tools-that-catch-bugs-before-you-push-b8e); [harsh2644](https://dev.to/harsh2644/5-levels-of-ai-code-review-from-trust-me-bro-to-production-ready-2cn4); [cseeman](https://dev.to/cseeman/return-on-attention-why-ai-code-reviews-are-wearing-us-out-2hh0); [cyclopt_dimitrisk](https://dev.to/cyclopt_dimitrisk/your-ai-code-reviewer-isnt-a-second-opinion-it-may-be-the-first-opinion-again-nbm); [tranlongan](https://dev.to/tranlongan/i-got-tired-of-ai-reviewers-hallucinating-so-i-built-an-autonomous-agent-for-gitlab-instead-jeh); [itay-maman](https://dev.to/itay-maman/20-lines-of-markdown-replaced-my-code-review-bot-26h2)

**Review tools do not fit AI-written code (8) [first-hand]**
- @gergely.pragmaticengineer.com, 2025-12-14, L171 R15 C20 Q9: "Unpopular opinion: Current code review tools just don't make much sense for AI-generated code. When reviewing code I really want to know: - The prompt made by the dev - What corrections the other dev made to the code - Clear marking of code AI-generated not changed by a human" — [Bluesky](https://bsky.app/profile/gergely.pragmaticengineer.com/post/3m7xd33hi5c2d)
- @gergely.pragmaticengineer.com, 2025-12-19, L21 C9: "Share the prompt itself to code reviewers? Meta is experimenting with this" — [Bluesky](https://bsky.app/profile/gergely.pragmaticengineer.com/post/3madcviwm7k2w)
- @hyl.st (quote), 2025-12-20, L7: "Code review remains pretty unsolved for agentic coding imo. CodeRabbit / Graphite / Greptile is not it ... I want a locally useful review tool" — [Bluesky](https://bsky.app/profile/hyl.st/post/3mafkdujby22i)
- @rabble.nz (quote), 2025-12-14, L6: "If you try to review agentic generated code in the way you review human developer you'll waste time." — [Bluesky](https://bsky.app/profile/rabble.nz/post/3m7xt454evk2t)
- Dissent, @dehdeh.bsky.social (reply), 2025-12-14, L5: "I don't really see a reason for treating AI code differently in reviews" — [Bluesky](https://bsky.app/profile/dehdeh.bsky.social/post/3m7xevimyek2b)
- Mastodon @leitzke@hachyderm.io, 2026-10-28, F2 B2 C1: "Reviewing in #GitHub feels suboptimal, I'd rather have something local (either on my IDE or an external tool) that I can navigate through the code and check the surrounding instead of just looking at snippets of what changed without context." — [Mastodon](https://hachyderm.io/@leitzke/117519084344274206)
- Mastodon @oliverandrich@social.tchncs.de, 2026-09-16, F3 B4: "I do a lot of code reviews lately because of obvious reasons. The only "diff viewer" I really like is VSCodium" — [Mastodon](https://social.tchncs.de/@oliverandrich/117280760881353474)
- dev.to polivkadev, 2026-11-10, R2 C8: "I review my AI agent's code like a merge request" — [dev.to](https://dev.to/polivkadev/i-review-my-ai-agents-code-like-a-merge-request-3elj)

**GitHub Files changed page (7) [first-hand]**
- @github.com, 2025-07-01, L68 Q4: "Reviewing large pull requests just got a major upgrade. Try out our faster, more accessible Files changed tab—now in public preview." — [Bluesky](https://bsky.app/profile/github.com/post/3lsufyjphxc25)
- @joel.drapper.me quoting it, 2025-07-01, L39 R5: "GitHub managed to make the files changed tab slower than it was before. This is astoundingly bad. 6 seconds to load the top of the page. 10 seconds to register hovering over a link." and L2: "still using millions of span elements for code highlighting." — [Bluesky](https://bsky.app/profile/joel.drapper.me/post/3lsviqgvbtk26); [Bluesky](https://bsky.app/profile/joel.drapper.me/post/3lsuijewgis2g)
- @github.com, 2025-11-21, L62: "No more switching back and forth between tabs during a review." and 2026-02-20, L29: "You can now follow the discussion directly in the "Files changed" tab." — [Bluesky](https://bsky.app/profile/github.com/post/3m666puwoyv25); [Bluesky](https://bsky.app/profile/github.com/post/3mfcva4s7h727)
- @github.com, 2026-04-21, L3: "After overhauling the React architecture of GitHub's "Files changed" tab, we dropped Interaction to Next Paint (INP) from ~450ms to ~100ms." — [Bluesky](https://bsky.app/profile/github.com/post/3mjznrmusuk2x)
- Mastodon @heiglandreas@phpc.social, 2026-10-26, F0 B2 C2: "Am I the only one that really hates the "new" code-review "features" on GitHub where it folds away the comments in the "Files changed" section of a PR? ... why can'T I jump to the actual line in the files changed section so I can see the comment in situ?" — [Mastodon](https://phpc.social/@heiglandreas/117507433190774872)

**GitHub reliability (3) [first-hand]**
- @steveklabnik.com, 2026-04-27, L104 C12: "all my pull requests, gone?" — [Bluesky](https://bsky.app/profile/steveklabnik.com/post/3mkiirtinrk2d)
- @ramosbugs.dev replying to the stacked PRs launch, 2026-07-30, L6: "can you fix your availability instead of shipping new features?" — [Bluesky](https://bsky.app/profile/ramosbugs.dev/post/3mrv3ot6je227)
- Mastodon @TheQuinbox@dragonscave.space, 2026-12-02, F0 B7: "I just got an email about a merge that happened over two hours ago" — [Mastodon](https://dragonscave.space/@TheQuinbox/117718554188871795)

**GitLab MR review (4) [first-hand]**
- Mastodon @bo_brinkman@kind.social, 2026-10-23, F2 B3 C1: "#gitlab setting a 100 request per minute burst rate limit is wild. Their "merge requests" page has 103 requests on page load. Opening a merge request is 167. Clicking the "changes" tab is another 20." — [Mastodon](https://kind.social/@bo_brinkman/117487910814291469)
- Mastodon @buzzdee@mstdn.social, 2026-01-21, F0 B4 C1: "Everyone who loves GitLab and SVG should vote for: "Render SVG files as images in MR diffs"." — [Mastodon](https://mstdn.social/@buzzdee/115934507369346032)
- @coderabbitai.bsky.social (vendor), 2026-06-04, L1: "CodeRabbit Review UI now available to ALL GitLab users ... Click "Review Change Stack" in the gitlab MR to see the new UI." — [Bluesky](https://bsky.app/profile/coderabbitai.bsky.social/post/3mniegoq3qr2f)
- dev.to himanshu_748, 2026-11-21, R2 C0: "One review checklist, different context for every stacked GitLab MR" — [dev.to](https://dev.to/himanshu_748/one-review-checklist-different-context-for-every-stacked-gitlab-mr-1nl)
- The official gitlab.com Bluesky account returned no own posts in the window.

**First-pass items, not re-read [search snippet]**
- GitHub Community Discussion #163932 (Files changed feedback): "the performance on PRs with dozen of changed files is quite bad"; hidden comments not shown; comment URLs not working on very large PRs. — [GitHub Community #163932](https://github.com/orgs/community/discussions/163932)
- New PR Overview page, opt-in preview 2026-11-05: complaints about the close button at the bottom, missing notifications section, comments harder to notice. — [GitHub Community #212186](https://github.com/orgs/community/discussions/212186); [GitHub changelog](https://github.blog/changelog/2026-11-05-new-pull-request-overview-page-in-public-preview/)
- The Register, 2026-02-03: GitHub asked its community how to handle AI slop PRs, including letting maintainers disable PRs. — [The Register](https://www.theregister.com/2026/02/03/github_kill_switch_pull_requests_ai)
- GitHub apologised in late April 2026 for a merge queue bug that reverted merged changes. — [The Register](https://www.theregister.com/2026/04/29/github_says_sorry_and_says/)
- GitLab's own trackers: slow MR UI and collapsed long diffs; GitLab's answer is "Rapid Diffs". — [GitLab issue 239089](https://gitlab.com/gitlab-org/gitlab/-/issues/239089); [GitLab feedback issue 596236](https://gitlab.com/gitlab-org/gitlab/-/issues/596236)

### Inferences
- The AI-PR-flood theme is both the most frequent in the sample and holds the highest single engagement by a wide margin (1,983 likes against 284 for the next unrelated post), so it is the safest theme to call dominant, with the sampling caveat.
- Complaints about the review UI itself (Files changed speed, folded comments) are a minority of posts, and GitHub has been posting fixes through 2026; the October 2026 Mastodon complaint shows comment visibility is still an irritant.
- "Lost comments" shows up as comments folded away or not reachable in situ, not as data loss. The April 2026 "all my pull requests, gone?" post matches the GitHub incident reported by the press.
- GitLab MR review is barely discussed on the networks read. That may be real, or an effect of the accounts and tags sampled.

### Gaps
- Bluesky search was refused (403), so network-wide "top posts" for these queries could not be listed.
- No first-hand reading of X, LinkedIn or Hacker News.

## Is anyone asking for commenting on rendered markdown, Google-Docs-style review of files in git, or a better way to review long markdown plans and specs written by coding agents?

### Takeaway
No post asking for comments on rendered markdown or the rich diff was found first-hand on Bluesky, Mastodon or dev.to. What was found first-hand is adjacent: people wanting somewhere better than the PR body to put agent-written supplemental material, a technical writer generating an HTML tracked-changes page because "a Markdown diff is hard to read", and several voices for reviewing specs and plans before code. The explicit rich-diff commenting requests are in GitHub Community discussions (search snippets only).

### Cited Findings

**Adjacent first-hand posts**
- @simonwillison.net, 2026-11-09, L284 R21 C33 Q9: "I've recently started hiding the bulk of my AI-generated GitHub PR descriptions behind a collapsed <details><summary> HTML tag ... a useful pattern for making PR slop a little bit less exhausting" — [Bluesky](https://bsky.app/profile/simonwillison.net/post/3mzu42ujywk24)
- @davidcrespo.bsky.social quoting it, 2026-11-09, L54: "I wish there were nicer ways of attaching supplemental material to a PR that is neither jammed into the PR body nor versioned in-repo" — [Bluesky](https://bsky.app/profile/davidcrespo.bsky.social/post/3mzu5n6nsnk2a)
- @robertknight2.bsky.social, 2026-11-09, L1: "I second the comment that a built-in GitHub UI for this would be convenient." — [Bluesky](https://bsky.app/profile/robertknight2.bsky.social/post/3mzuipyoj7c2y)
- @tenkoma.net (Japanese), 2026-11-11, L1, wonders whether agent sessions or HTML artifacts will eventually be attachable directly to PRs. — [Bluesky](https://bsky.app/profile/tenkoma.net/post/3mzyxngo7tc24)
- @vasilevsky.ca, 2026-11-09, L16: "I wish I understood _why_ the agents bad at writing a concise, human-readable summary line." — [Bluesky](https://bsky.app/profile/vasilevsky.ca/post/3mzu4stca4c2j)
- @konradreiche.com, 2026-11-09, L1: "makes me wonder why include an AI-generated description in the first place?" — [Bluesky](https://bsky.app/profile/konradreiche.com/post/3mzuspsqsns2y)
- @lea.verou.me, 2026-09-19, L116 R15: ""These five paragraphs of Claude's PR description could have been a sentence" is a the new "this meeting could have been an email"" — [Bluesky](https://bsky.app/profile/lea.verou.me/post/3mvunhtvi6c22)
- Mastodon @gcheseaux@vivaldi.net (technical writing), 2026-11-13, F1 B0 C2: "A Markdown diff is hard to read, so I asked Claude Code for a change page. One command writes one HTML page: - tracked changes word by word, or whole passages when rewritten - before and after for screenshots and diagrams ... - a Reviewed checkbox per file" — [Mastodon](https://social.vivaldi.net/@gcheseaux/117608071075705778)
- Mastodon @remixtures@tldr.nettime.org, 2026-10-17, F3 B2 C2, on a critic agent reviewing against the spec before human review: "I do this everyday for technical writing (and it absolutely works!)" — [Mastodon](https://tldr.nettime.org/@remixtures/117453370605033034)
- dev.to mariannec, 2026-09-17, R4 C0: "Documentation Review for Mixed Teams: I Tested Theneo, ReadMe, GitBook, and Mintlify (2026)" — [dev.to](https://dev.to/mariannec/documentation-review-for-mixed-teams-i-tested-theneo-readme-gitbook-and-mintlify-2026-2egb)

**Plan and spec review, first-hand**
- @lizthegrey.com (reply), 2025-12-14, L11: "one more argument for spec-driven development for AI workflows" — [Bluesky](https://bsky.app/profile/lizthegrey.com/post/3m7xdf4qs3s2m)
- @jdno.dev (reply), 2026-01-27, L6: "We're trying to address this by shifting the review left: not review the code but the specification." — [Bluesky](https://bsky.app/profile/jdno.dev/post/3mdfnqsu3gc2w)
- Mastodon @infoq@techhub.social, 2026-11-18, F0 B1: "Review the specs, test strategy, and implementation plan before the first line of code is written." — [Mastodon](https://techhub.social/@infoq/117639897897905571)
- dev.to eduardmaghakyan, 2026-03-04, R17 C0: "Building a Local GitHub-style Review Interface for Claude Code Plans" — [dev.to](https://dev.to/eduardmaghakyan/building-a-local-pr-review-interface-for-claude-code-plans-57o2)
- Sceptical notes on plan mode: @apenwarr.ca, 2026-03-20, L46: "It turns out it's mostly just a prompt that says "don't write any code yet, let's discuss a design" and then when you exit it says "now summarize all that to a file""; @mitsuhiko.at, 2025-12-17, L29: "I don't use Claude's plan mode." — [Bluesky](https://bsky.app/profile/apenwarr.ca/post/3mhimocmfz227); [Bluesky](https://bsky.app/profile/mitsuhiko.at/post/3ma7jqsvvu22d)

**Explicit requests, first pass [search snippet]**
- GitHub Community Discussion #186730, "Commenting on and viewing formatted markdown in Pull Request": the rich diff toggle exists, "which is great for seeing what changed — but we can't leave inline comments on the rendered view." — [GitHub Community #186730](https://github.com/orgs/community/discussions/186730)
- Discussion #203750 asks for rich diff by default; #160981 reports inline comments not showing on the rich diff view. — [#203750](https://github.com/orgs/community/discussions/203750); [#160981](https://github.com/orgs/community/discussions/160981)
- Browser extension "Rich Diff Comments" adds inline comments on rendered markdown in GitHub PRs. — [chienyuanchang/rich-diff-comments](https://github.com/chienyuanchang/rich-diff-comments/pull/10)
- Tools for reviewing agent-written plans with inline comments on markdown: Plannotator, Crit, plan-review, mdreview, markdown-review, Refined Plan Mode. — [Plannotator](https://github.com/backnotprop/plannotator); [crit.md](https://crit.md/); [plan-review](https://github.com/shyamalaravind/plan-review); [mdreview](https://github.com/zzn01/mdreview); [markdown-review](https://github.com/Krelborn/markdown-review); [Schalk Neethling](https://schalkneethling.com/posts/refined-plan-mode-reviewing-ai-coding-plans-like-pull-requests/)
- Hacker News "Plan mode is dead" (September 2026): commenters describe writing plan.md files and reviewing them with plannotator; others argue long plans are less needed. — [Hacker News 49840054](https://news.ycombinator.com/item?id=49840054)

### Inferences
- Demand for commenting on rendered markdown is visible in GitHub's own forum and in tool-building, but did not surface as social posts in the sample. On the networks read it is a quiet request, not a loud one.
- The loudest nearby pain on Bluesky in November 2026 is long agent-written prose attached to PRs (three posts with L284, L116, L54), with explicit wishes for a built-in way to attach or collapse it.
- No tool that surfaced offers multi-person, Google-Docs-style review of files in a git host; the plan-review tools are local, single-reviewer loops with an agent.

### Gaps
- No first-hand post found that asks for Google-Docs-style commenting on git files, or for comments on the rich diff. With Bluesky search refused, absence in a 44-account sample is weak evidence.
- The #docsascode Mastodon timeline (110 posts fetched) and writethedocs.bsky.social (233 posts scanned) produced nothing on review workflow.

## Which review tools (code or docs) are people praising or announcing, and what reaction did they get?

### Takeaway
GitHub's stacked PRs launch (public preview 30 July 2026) is the best-documented tool reaction: 190 likes on GitHub's own Bluesky post, with replies split between enthusiasm, "others did it first", and one substantive critique of the workflow model. AI review tools are heavily announced by vendors with almost no engagement on Bluesky.

### Cited Findings

**Stacked PRs (12) [first-hand]**
- @github.com, 2026-07-30, L190 R14 C15 Q31: "Stacked PRs, now on GitHub. Go forth and stack" and 2026-07-31, L49: "Large changes are hard to review. Smaller pull requests make them easier to ship." — [Bluesky](https://bsky.app/profile/github.com/post/3mruupctf7c2g); [Bluesky](https://bsky.app/profile/github.com/post/3mry256tmhh2r)
- @danielroe.dev (Nuxt), 2026-07-30, L27: "I've been testing this out on nuxt ... I've decided I like stacked prs" — [Bluesky](https://bsky.app/profile/danielroe.dev/post/3mrux5nxxvk2k)
- @sunshowers.io, 2026-07-30, L36 C4: "spent some time looking at this last week and was very unimpressed. stacked diffs/patch series don't make nearly as much sense with a new commit + merge workflow as they do with an amend + rebase workflow. jj compat is alao dubious. going to stick with spr" — [Bluesky](https://bsky.app/profile/sunshowers.io/post/3mruxfagzws2d)
- @aly.codes, 2026-07-30, L60: "tangled beat you buddy" (the top reply by likes, L25, is also just "@tangled.org"). — [Bluesky](https://bsky.app/profile/aly.codes/post/3mrux6a3vjc2i)
- @janaagaard.com, 2026-07-30, L5 C5: "I wish devs would just start by dividing their PRs into proper commits. GitHub has stellar UI for reviewing commit-by-commit, but I see most devs just go straight to the files tab when reviewing." — [Bluesky](https://bsky.app/profile/janaagaard.com/post/3mruyk6756c27)
- @steveklabnik.com, 2026-08-31, L21 C6: "this is why lots of systems focus on 1 review == 1 commit ... different reviewers for different parts of your PR, and easier review of smaller changes!" — [Bluesky](https://bsky.app/profile/steveklabnik.com/post/3muf6pynyat2s)
- @gitbutler.com, 2026-07-30, L5: "GitButler v0.22.0 is out with full support for native @github.com stacked PRs." — [Bluesky](https://bsky.app/profile/gitbutler.com/post/3mrv3jibubs2j)
- @xeiaso.net, 2026-08-29, L6: "Stacked PR time, time to rip off the bandaid." — [Bluesky](https://bsky.app/profile/xeiaso.net/post/3muahwl6aac2m)
- Mastodon @Codemancers, 2026-08-19, F1 B0: "GitHub Stacked PRs are finally here. No more PRs titled "Minor fix" with 147 files changed." — [Mastodon](https://mastodon.social/@Codemancers/117120793453936199)
- dev.to lovestaco, 2026-08-10, R37 C11: "Ayo GitHub Quietly Killed the Unreviewable Mega-PR"; alanwest, 2026-04-14, R2: "How to Stop Drowning in Giant Pull Requests With Stacked PRs". — [lovestaco](https://dev.to/lovestaco/ayo-github-quietly-killed-the-unreviewable-mega-pr-3868); [alanwest](https://dev.to/alanwest/how-to-stop-drowning-in-giant-pull-requests-with-stacked-prs-2o9d)
- The #stackedprs Mastodon tag has only 4 posts in total.
- [search snippet] John Resig on X, 21 Jul 2026, about 31K views: "The new Github Stacked PRs preview is incredible." — [X / jeresig](https://x.com/jeresig/status/2079568475157049485)

**Other tools [first-hand]**
- GitHub PR limits (2026-06-18, L68) drew one clear endorsement (@mk.gg, L5) and mostly sarcastic replies with 0 to 2 likes, for example "A problem created by agent vibe coded slop." — [Bluesky](https://bsky.app/profile/github.com/post/3molyghgjok2a)
- @gitbutler.com, 2026-02-05, L42: "Now GitButler has a CLI! Stacked and parallel branches" — [Bluesky](https://bsky.app/profile/gitbutler.com/post/3me4pniwapc23)
- CodeRabbit's Bluesky account had 172 keyword-matched posts in the window, nearly all with 0 to 5 likes (for example 2026-03-05, L0: "We'd rather flag a real bug you choose to dismiss than miss a real bug you needed to see."). — [Bluesky](https://bsky.app/profile/coderabbitai.bsky.social/post/3mgdatt5n722c)
- @gergely.pragmaticengineer.com, 2026-07-22, L25, on Sentry's Seer agent: "can analyze the root cause, make a plan to fix, draft a fix, then open a PR. Just pushed it to prod after review!" — [Bluesky](https://bsky.app/profile/gergely.pragmaticengineer.com/post/3mrabncbca22w)
- Mastodon: SemanticDiff praised in passing by @leitzke ("it helps a lot already"); SmartGit announced word-wrap in diffs (2026-10-23, F1 B2). — [Mastodon](https://hachyderm.io/@leitzke/117519084344274206); [Mastodon](https://techhub.social/@smartgit/117490214300350038)
- Plan-review tools did not appear in any first-hand post apart from the dev.to article by eduardmaghakyan (R17). Plannotator star counts remain [search snippet]: about 11.5K to 13K in November 2026. — [dev.to](https://dev.to/eduardmaghakyan/building-a-local-pr-review-interface-for-claude-code-plans-57o2); [andrew.ooo](https://andrew.ooo/posts/plannotator-review-annotate-plans-code-review-ai-agents/)

### Inferences
- Stacked PRs was received as welcome but late, and the one detailed critique is about the commit-plus-merge model versus amend-plus-rebase, not about the UI.
- Vendor posts about AI review get very little engagement on Bluesky; first-person accounts of AI reviewers being wrong get more on Mastodon and dev.to.

### Gaps
- No first-hand reaction data for Graphite, Plannotator or Crit on the networks read.

## What do well-known developers and GitHub / GitLab staff say publicly about where review is heading?

### Takeaway
First-hand on Bluesky, the named voices agree that review volume is the problem of 2026 and disagree on the answer: Gergely Orosz floats replacing some review with other safeguards and says current tools lack what a reviewer of AI code needs; Simon Willison and Kelsey Hightower put accountability on the author; Godot's lead rules out AI reviewers; GitHub's public line is smaller PRs (stacks) and caps on incoming PRs.

### Cited Findings
- Gergely Orosz, 2025-12-14 (thread), L32 and L31: "Everyone says reviewing is the bottleneck - which is true! Either we need to generate less verbose code, or just throw out code review for at else…" then "*or throw out code review for something else. Like prod observaility, automated testing etc." — [Bluesky](https://bsky.app/profile/gergely.pragmaticengineer.com/post/3m7xd3mk4dc2d); [Bluesky](https://bsky.app/profile/gergely.pragmaticengineer.com/post/3m7xd6kpmx22d)
- Gergely Orosz, 2026-07-16, L133: "lots of experiments from better tooling to starting to admit code review wont scale" — [Bluesky](https://bsky.app/profile/gergely.pragmaticengineer.com/post/3mqqy4hmtr22t)
- Gergely Orosz, 2025-09-19, L39, describing one company: "The first code review is always done by Claude Code" — [Bluesky](https://bsky.app/profile/gergely.pragmaticengineer.com/post/3lz7dgsz34k2e)
- Simon Willison, 2025-12-18, L202: "Your job is to deliver code you have proven to work"; 2025-11-26, L26, on developers not reviewing agent output: "They shouldn't be skipping that step" — [Bluesky](https://bsky.app/profile/simonwillison.net/post/3mabgqn5o3k2g); [Bluesky](https://bsky.app/profile/simonwillison.net/post/3m6jbzjks5k2b)
- Kelsey Hightower, 2026-04-22, L27: "If I were to automate the code generation side, then I would expect to spend more time reviewing that code before taking on accountability for that code." — [Bluesky](https://bsky.app/profile/kelseyhightower.com/post/3mk3shhdflk2x)
- Rémi Verschelde (Godot), 2026-06-22, L145: "All other PRs are submitted by humans who are expected to take responsibility over the code they submit, and they undergo a PR review by expert maintainers" — [Bluesky](https://bsky.app/profile/akien.bsky.social/post/3moudhfwrvt2f)
- Steve Klabnik, 2026-03-16, L22: "can't wait till claude can get good at "hey claude i have a 5000 line diff please organize this into a nice stack"" — [Bluesky](https://bsky.app/profile/steveklabnik.com/post/3mh7j7nyqhs2s)
- David Crawshaw gave a talk on "issues in 2026 with code review" (2026-05-07, L26); the linked blog post was not read. — [Bluesky](https://bsky.app/profile/crawshaw.io/post/3mlbth4ker22y)
- GitHub's official account, 2026: stacked PRs (07-30), PR limits for outside contributors (06-18), a checklist for reviewing agent-generated PRs (06-06), discussion inside Files changed (02-20). — [Bluesky](https://bsky.app/profile/github.com/post/3mruupctf7c2g); [Bluesky](https://bsky.app/profile/github.com/post/3molyghgjok2a); [Bluesky](https://bsky.app/profile/github.com/post/3mnntrsng7v2v); [Bluesky](https://bsky.app/profile/github.com/post/3mfcva4s7h727)
- [search snippet] CMU study of practitioner discourse (arXiv 2607.07980, July 2026): practitioners are divided between fear that AI output swamps reviewers and hope AI takes over review. — [arXiv 2607.07980](https://arxiv.org/pdf/2607.07980)
- [search snippet] Pragmatic Engineer: "there's more talk about dropping human code reviews than there is evidence of this actually happening, so far". — [Pragmatic Engineer](https://newsletter.pragmaticengineer.com/p/what-is-happening-with-code-reviews)

### Inferences
- Three directions recur in the named voices: make changes smaller (stacks, one commit per review), move human attention earlier (specs and plans) or later (tests, production observability), and show reviewers provenance (prompt, which lines a human touched). None of the three is settled.
- GitHub's public messaging addresses volume and size; it does not address provenance or the review of prose artifacts.

### Gaps
- No first-hand statements from GitLab staff, and none from individual GitHub executives (kdaigle.bsky.social had no own posts in the window; martin.social had 2 keyword matches, neither on review direction).
- Mitchell Hashimoto's Bluesky account had no own posts in the window; his views remain second-hand from the first pass.
