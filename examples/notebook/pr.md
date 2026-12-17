# Notebook: the regional revenue analysis, re-run for Q4

A fake PR for trying how [Rico](https://ricorico.dev) shows a **Jupyter notebook** (`.ipynb`) that changed. Never meant to merge.

`analysis/regional-revenue.ipynb` is a pandas notebook as analysts commit them: run top to bottom, outputs saved in the file. The base is the Q3 run; this pull request is the same notebook pointed at the Q4 export, with returns now subtracted, then run again. GitHub's own diff of it is JSON: base64 plots, HTML tables written one cell to a line, and a cell's outputs above its code.

## What to look at in Rico

- **It reads as the notebook**, with *In [n]:* and *Out[n]:* beside the cells: markdown cells as markdown (a formula included), code highlighted, then what each cell printed or drew.
- **Changed words in the text** (Q3 → Q4, *and of returns*), and **changed lines in code and in printed output**, as a line diff.
- **The DataFrame**: each row that changed is shown as it was and as it is, with the numbers that changed marked; the new *Online* row is added.
- **The re-drawn bar chart** is marked *Changed*: click it to compare the two pictures (side by side, swipe, onion skin, difference).
- **A new chart**, in green, and **a removed cell** (the caveat), in red where it was.
- **A failing cell**: the traceback keeps its terminal colours.
- **The Plotly chart is not drawn**: it needs its script, and Rico runs none from a pull request. *Not shown on the page* lists it.
- **The review** (seven comments) sits beside what each is about: a sentence, a line of code, a table row, a plot, the traceback. Comments are on the notebook's JSON lines, as on GitHub, so they are the same comments there.
- **Select text and comment**: on the cell's code or text, the comment lands on its JSON line; a quote of code is the code, not the JSON string it is stored in.
