# Interleaved diff: prose turned into folded sections

A fake PR for trying how [Rico](https://ricorico.dev) lines comments up when the **source diff is interleaved but the rendered page is not**. Never meant to merge.

`ndarray-feedstock/README.md` is a copy of the README change in [conda-forge/ndarray-feedstock#32](https://github.com/conda-forge/ndarray-feedstock/pull/32) (BSD-3-Clause, conda-forge contributors), so comments can be tried here instead of on that pull request.

The change replaces sentences such as "or with `mamba`:" by `<details>` blocks. In the source diff the removed sentences and the added `<details>` tags alternate every few lines, with the unchanged code fences between them. On the rendered page the removed text sits together in red, and the new folded sections sit together below it.

## What to look at in Rico

- **Installing ndarray / How to use / Search package versions:** select text in the removed (red) paragraphs, in the new folded sections (open them first), and across both, and check which lines and which side of the diff the comment names. A selection that starts in red text is about the old file's lines, one that starts in current text about the new file's; the comment box offers the other side.
- **Current build status:** a table whose rows were removed and whose opening tag changed.
- **About conda-forge:** one paragraph with links removed mid-sentence.
- The **source diff** (`<>` in the file header) shows where each comment really landed.
