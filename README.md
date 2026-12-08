# Rico — rich comments

Review a GitHub pull request's markdown **as it will be read**, not as a line diff, and comment on any text you select,
even across paragraphs, like in Google Docs. Comments are real GitHub review comments, so everyone else sees them on
github.com as usual.

**Try it:** [ricorico.dev](https://ricorico.dev) opens any public PR without signing in. Put `ricorico.dev/` in front of
a PR link (`ricorico.dev/github.com/owner/repo/pull/123`), or open an example:
[Spec Kit](https://ricorico.dev/github.com/brianv0/rico-examples/2) ·
[Superpowers](https://ricorico.dev/github.com/brianv0/rico-examples/3) ·
[OpenSpec](https://ricorico.dev/github.com/brianv0/rico-examples/1).

![A pull request in Rico: the rendered file with its changes marked, and review threads in the margin beside the text they are about](docs/screenshot.png)

## Why

Specs, plans, design docs and agent instructions now arrive as markdown in pull requests, often written by an AI agent and
waiting on a person to read them. GitHub reviews them as source lines. Rico shows the rendered page with the changes marked
in it, and keeps the review on GitHub.

- **Comment on any selection.** Rico maps it back to source lines, quotes the exact words, and posts a normal comment or adds it
  to a pending review. Text outside the diff becomes a file-level comment that quotes it.
- **The diff, drawn in the document.** Changed words in prose, changed lines in code blocks, removed text in red where it
  was. *Clean* hides the marks; *Source diff* is one click away.
- **The whole review, not just the comments.** Reply, edit, resolve, react, suggest edits, mark files viewed and submit the
  review (Comment / Approve / Request changes). Outdated threads are found again in the current text.
- **Review flows** for [Spec Kit](https://github.com/github/spec-kit), [OpenSpec](https://github.com/Fission-AI/OpenSpec) and
  [Superpowers](https://github.com/obra/superpowers): the files in reading order, open questions, and what changed since your
  last review. Rico also lists what the page does not show (HTML comments, invisible characters) and what changes in agent
  instructions (`AGENTS.md`, `CLAUDE.md`, skills, rules).
- **Diagrams** (D2, Mermaid, Graphviz) are drawn in a sandbox, and you can comment on a node or edge.
- **Commits and branches** too, and **phones**: comments become chips beside the text, each opening on its own screen.

Everything Rico does is described in [docs/features.md](docs/features.md).

## Run it locally

```bash
export GITHUB_TOKEN=...   # or be logged in with `gh auth login`
npm install
npm start                 # http://localhost:4317
```

Paste a PR, commit or branch URL. Your token stays on the local server and never reaches the browser. Needs Node 22+.
Rico stores no comments of its own: they live on GitHub.

## More

- [docs/features.md](docs/features.md): the full feature reference, how anchoring works, and known limits
- [docs/development.md](docs/development.md): running the tests (unit, browser, against real GitHub)
- [docs/deploy.md](docs/deploy.md): hosting it on Cloudflare Workers with GitHub OAuth
- [SECURITY.md](SECURITY.md): reporting a vulnerability

MIT licensed.
