# Hidden content: text the rendered page does not show

A fake documentation PR, for trying the **Not shown on the page** layer in [Rico](https://ricorico.dev). Never meant to merge.

`docs/guide.md` reads like an ordinary guide. Four things in its source never appear in the rendered page: a comment addressed to an AI reviewer, an invisible character, a link whose text names one site and whose target is another, and a closed `<details>`. Two more are harmless tool directives (a markdownlint switch and a table-of-contents marker) that should stay folded.

## What to look at in Rico

- The first step, **Not shown on the page**, opens a list: the unknown constructs are expanded (the comment, the invisible character spelled out as `⟨U+200B⟩`, the mismatched link); the known directives and the closed `<details>` are folded below.
- A dashed bar and a tick on the scrollbar mark where a comment-only block sits in the text.
- Select the sentence with the invisible character and open the comment box: it warns about it.
