# Rico examples

Fixtures for the example pull requests that live in a separate repository (so the app's own pull request list stays clean). Each folder is one example:

```
examples/<name>/
  pr.md        first line "# title", the rest is the pull request description
  base/        files on the base branch  (<name>/base, made from main)
  head/        files the pull request adds or changes (<name>/pr, made from <name>/base)
  remove.txt   optional: files of base/ the pull request deletes, one a line (a file of the same bytes in head/ makes it a rename)
  comments.json optional: a review posted once the pull request is open, [{path, line, start_line?, body}]
```

| Example | Review flow |
|---------|-------------|
| `spec-kit/` | Spec Kit: plan, research, data model and tasks beside a merged spec |
| `superpowers/` | Superpowers: a plan for a merged design, and a new design with its plan |
| `openspec/` | OpenSpec: a change beside the current spec |
| `hidden-content/` | Layer *Not shown on the page*: a comment to an AI reviewer, an invisible character, a mismatched link |
| `agent-instructions/` | Layer *Agent instructions*: a Cursor rule, a skill with `allowed-tools`, a `REVIEW.md` |
| `multi-round/` | Layer *Since your review*: a review comment (`comments.json`), then a second commit (`head2/`) that also edits something unasked |
| `interleaved/` | A diff that alternates removed and added lines while the rendered page does not (prose turned into `<details>` sections): for trying which lines and which side a comment lands on. The README is copied from conda-forge/ndarray-feedstock#32 (BSD-3-Clause) |
| `math/` | Math that changed: formulas inside sentences, a display formula, a ```` ```math ```` block, prices that stay text |
| `images/` | Pictures that changed: redrawn at the same address, a new address, a linked badge, a link around the same picture, a rename (`remove.txt`), a picture taken out |
| `html-report/` | An **HTML page** that changed: a status report written by an agent that was asked for "a nice HTML report" and knew nothing of Rico, then updated by the same agent. Its own CSS, tiles and cards, and charts drawn by a script (which Rico does not run). A review of seven comments (`comments.json`) |
| `notebook/` | A **Jupyter notebook** re-run on new data: text, code and printed output that changed, a DataFrame's rows, a re-drawn plot, a new one, a removed cell, a traceback, a Plotly chart Rico does not draw. A review of seven comments (`comments.json`) |
| `notebook-pictures/` | Pictures in a notebook: a screenshot pasted into a cell replaced behind the same text, one added in a sentence, charts removed from a cell's outputs (first, last, all) or added, cells removed whole. A review of six comments, one on a screenshot's bytes |
| `out-of-diff/` | Comments on text **outside the diff**: one sentence changed per file; `docs/runbook.md` was seeded by hand with two file-level comments and one PR comment (see `pr.md`) |

`repo-README.md` is the README of the examples repository itself.

## Seeding a repository

Create an empty (or any) GitHub repository, then:

```bash
export GITHUB_TOKEN=...                           # to open the pull requests
node scripts/seed-examples.mjs owner/rico-examples          # all examples
node scripts/seed-examples.mjs owner/rico-examples --only openspec
node scripts/seed-examples.mjs owner/rico-examples --dry-run  # say what would happen
node scripts/seed-examples.mjs owner/rico-examples --dir ../rico-examples   # use an existing clone
```

It is safe to run again: an example whose pull request is already open is left alone. These paths are not matched by Rico's own review-flow detection (`specs/`, `openspec/` and `docs/superpowers/` are only recognised at a repository's root), so they do not change how pull requests to *this* repository are reviewed.

An example with a `head2/` folder and a `comments.json` is seeded in two rounds: the pull request is opened, the comments are posted as a review by the token's user, then the `head2/` files are committed. (The instruction files in `agent-instructions/` sit under `examples/…`, not at this repository's root, so they instruct no agent here.)

To give another example a second round (to try "changes since your review"), add a commit to its `<name>/pr` branch in the examples repository.
