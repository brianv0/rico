# Agent instructions: a skill, a rule and the reviewer's own guide

A fake PR that changes what AI agents are told, for trying the **Agent instructions** layer in [Rico](https://ricorico.dev). Never meant to merge.

It adds a Cursor rule (scoped to `docs/**`), a skill whose front matter grants a shell tool, a script bundled beside the skill, and a `REVIEW.md` for the repository's own AI reviewer.

## What to look at in Rico

- Each instruction file has steps right after it, one per kind of change: what it **applies to**, **standing permissions** (`allowed-tools`), **new rules** (MUST / NEVER lines), **new commands and URLs**, and the **bundled files** that are not markdown.
- A banner says the pull request changes the instructions its own AI reviewer reads.
- Front matter shows as a table of keys and values.
