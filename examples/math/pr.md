# Math: the pricing model goes per channel (formulas that changed)

A fake PR for trying how [Rico](https://ricorico.dev) shows **math** that changed. Never meant to merge.

`docs/pricing-model.md` moves from one elasticity for all channels to one per channel, so most of its formulas change. Rico draws them with MathJax, as GitHub does, so a formula that works on GitHub works here and one that fails on GitHub fails here too.

## What to look at in Rico

- **A formula that changed inside a sentence is marked whole**, like a changed word: `$\beta$` struck through, `$\beta_c$` underlined, in one paragraph with the words around it.
- **A display formula that changed** (the `$$` block under *The model*) is drawn twice: the old one in red above the new one in green.
- **The ```` ```math ```` block did not change**, and has no marks.
- **Text with dollar signs stays text**: "less than $5 of spend … $10 a year" is prices, not a formula.
- **A new section**, *Return on spend*, with an `aligned` display formula.
- **Select across a formula and comment**: the comment lands on the right line, and the quote is the formula's TeX, so GitHub draws it as math too. A click on a formula selects the whole formula.
- The **reading view** (the open book in the file header) shows the file with no marks: formulas drawn, nothing struck through.
