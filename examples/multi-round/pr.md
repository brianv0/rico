# Multi-round review: what you asked for, and what you did not

A fake PR with a review already on it, for trying the **Since your review** layer in [Rico](https://ricorico.dev). Never meant to merge.

The seed script posts a review comment on `docs/plan.md`, then adds a second commit that answers it (the timeout sentence is shortened) and also makes an edit nobody asked for (the retry limit changes).

## What to look at in Rico

- Open the PR as the account that seeded it: the toolbar offers **changes since your review**, and the flow lists your thread as the first step, with whether its text changed.
- Next come the **Changed since your review, near no thread** steps: the retry limit edit is far from the comment, and says it is probably not about a comment.
