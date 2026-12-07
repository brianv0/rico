# Out of the diff: comments on text the pull request did not change

A fake PR for trying how [Rico](https://ricorico.dev) handles comments on text **outside the diff**. Never meant to merge.

Each file changes one sentence: the rollback time in `docs/runbook.md`, and the review rule in `docs/onboarding.md`. Everything else in both files is unchanged, so it is outside the diff.

GitHub's public API cannot put a *line* comment there. Rico posts a **file-level review comment** instead: a real thread on the file that can be resolved and can wait in a pending review. The body names the lines and quotes the text, so Rico can show the thread beside it.

## What to look at in Rico

- **`docs/onboarding.md` is left clean for you.** Select a sentence outside the diff, for example under *Your first day*. The comment box says *"outside the diff, so it is posted as a comment on this file"*, and both *Comment* and *Start a review* are offered. Post it, and it appears beside the sentence with a **File comment** badge. On github.com it is under Files changed, on the file itself, and it can be resolved.
- **`docs/runbook.md` already has threads** (posted by the account that seeded this PR):
  - a file-level comment, in Rico's format, on the *Triage* paragraph about queue depth: it sits beside that paragraph;
  - a file-level comment with no quote, like the one GitHub's own *Comment on this file* button makes: it sits at the top of the file;
  - an older-style **PR comment** with a quote, on the *Talking to people* paragraph: this is how Rico posted out-of-diff text before, for comparison. It sits beside its quote too, but it is not a thread on the file and cannot be resolved.
- **Source diff:** file-level threads are listed in their own row, *"comments on this file (text outside the diff)"*, apart from outdated ones.
- **On github.com:** expand the unchanged lines in Files changed and comment on one. The web UI can do this; the public API cannot. Rico shows that comment on its line, and replying and resolving work from Rico.
