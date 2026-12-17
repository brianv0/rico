# Notes for working on Rico

`npm test` runs the unit tests, `npm run e2e` the browser suites (they use the fake GitHub in `test/fake-github.js`).
Pushing to `stage` deploys https://stage.ricorico.dev; `main` is production.
`public/explore/` is generated (`npm run explore:snapshot`): the Explore page's pull requests, saved so a signed-out visitor
reads them without GitHub (`src/explore.js`). Record it again rather than editing it; `e2e/explore.mjs` opens them with GitHub unreachable.

## How a rendered diff is drawn

**Draw each markdown block once, as GitHub's rich diff does, and show the change in it as small as still reads well**: changed
words in a paragraph, heading or list item; changed lines in a code block (what GitHub shows there), with changed words only
as an option. Draw the old block in red above the new one only when that cannot be done (a rewrite with nothing left in
common, a block moved into another container).
Table rows, list items holding a nested list, diagrams and display formulas still draw twice: those are gaps, not the rule.
A picture has no words: a merged paragraph that lost one would lose it silently, so that paragraph draws twice (`mergeWords`).

## Bugs we have already had: check for these before calling UI work done

**Anything that opens must close.** A picker, menu, popover, tooltip or sheet needs all of: a click outside, Escape, opening
another one of the same kind, and its target being redrawn or removed. Write the browser test for closing along with the one
for opening. (The reaction picker shipped with only its own button to close it.)

**Lay it out against the awkward case, not the tidy one.** Comment headers wrap to two rows once there are a few badges
(Owner, Pending, On the file…); the margin is narrow; names and paths are long. For anything positioned absolutely or revealed
on hover:
- do not centre it vertically in a container that can have more than one row, and do not use a fixed pixel offset for
  "below the header": anchor to an edge (`bottom`, `top: 100%`);
- take a screenshot with the wrapped state forced (add badges in the test page) and look at it before saying it is fixed.

**Look at the screenshot you took.** A DOM dump saying the element is in the right place is not the same as it reading right
(a removed list came out as "1. 1." while the structure check passed).

**Phone-only behaviour gated on width also runs in a narrow desktop window.** If it rewrites the selection, focus or scroll,
gate it on touch input, or make it harmless for mouse and keyboard (keep selection direction, do not steal focus).

**A value made up to satisfy a check defeats the check.** When calling a helper that tests "is this directly after that",
pass the real position, not a copy of the value it compares against. (Removed list items joined an unrelated list this way.)

**Removing an early return turns on everything after it.** Check what now runs for the common case and what it costs.
(Dropping a "no deletions" guard made every changed file run an every-block-against-every-block comparison: 2 s at 600 blocks.)

**State derived from where something is drawn needs the "it is not really there" case.** A whole-file comment is parked beside
the first block but is not about it: no "Text changed", no highlight, no ribbon. Same for anything placed by a fallback.

**Recognise Rico's own comments narrowly.** When a body format is ours (the `path` L-range header, a diff block for an edit
outside the diff), match the whole shape and only the first comment of a thread; other people write diff blocks too.

**Counts shown in two places must count the same things**, including before a file has been opened (file tree, step list,
phone chips, thread list).

**A formula's text is its source.** MathJax draws `.math` into a shadow root (`public/math.js`); the element's own text is the
TeX with its delimiters, and is not drawn. (MathJax because GitHub uses it: KaTeX accepts different commands, so a formula could
draw in Rico and fail on GitHub.) Anything that wraps, splits or inserts at text positions must put its marks around a
formula, never inside it (see `wrapRanges`, `insertDeleted`), and diffs compare `diffText(el)`, where a formula is one word.

**A fix is a change like any other.** Re-review it: several of the bugs above were introduced by the fix for the previous one.
For each fix, reproduce the bug with a small fixture first, then show the same fixture passing.
