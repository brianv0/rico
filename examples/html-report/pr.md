# HTML: a status report, updated for the next version

A fake PR for trying how [Rico](https://ricorico.dev) shows an **HTML page** that changed. Never meant to merge.

`reports/rico-status.html` is a status report on Rico itself, written by an AI agent that was only asked for "a nice HTML report I can open in a browser and share with the team". It knew nothing about Rico drawing HTML. The base is its first version; this pull request is the same agent updating it for a newer checkout. So it is a page as agents write them: its own CSS with `:root` variables and a dark mode, inline `style=""` attributes, grids of cards, and two charts drawn by a `<script>`.

## What to look at in Rico

- **The page keeps its own look**, inside its box: cards, tiles, the risk list with coloured pills. Its CSS cannot reach Rico's own page.
- **Changed words are marked inside the page**: the numbers in the tiles (254 → 262, 308 / 308 → 319 / 319), the summary bullets, the table cells.
- **New blocks**: the section *New since the last report*, new table rows (`formats.js`, `asciidoc.js`), a new risk.
- **The two charts are empty.** They are drawn by the page's script, and Rico runs no script from a pull request. *Not shown on the page* lists it, with its lines. Each chart's *Show as a table* is empty for the same reason.
- **Select text and comment**: the comment lands on the line of the HTML source, as in markdown.
- **Source** shows the HTML as a line diff, as on GitHub.
