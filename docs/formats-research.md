# Rendering more formats: AsciiDoc, reStructuredText, HTML and diagram files

Research notes, December 2026 (what was built since is noted under *Order of work*). Goal: review more of what a PR changes *rendered*, with comments
working as they do for markdown. Out of scope for now: CSV/TSV, GeoJSON/TopoJSON, PDF, STL; notebooks were out of scope here and are built since (below).

## Summary

| Format | Library | Block → source lines | Browser cost | Matches GitHub | Work for Rico |
|---|---|---|---|---|---|
| Mermaid / D2 / Graphviz files (`.mmd` `.mermaid`, `.d2`, `.dot` `.gv`) | what Rico already loads | Already done for fences (`d2LineMaps`, `findMermaidLines`, `findDotLines`) | none new | GitHub draws `.mermaid`/`.mmd` files; not D2 or dot | Small: the file is one diagram block |
| AsciiDoc (`.adoc` `.asciidoc` `.asc`) | **Asciidoctor.js 4** (`@asciidoctor/core` 4.4.0, plain JS, MIT) | Start line for every block; end lines with a 3-line patch | 83–105 KB gzip, loaded only for these files; ~8 ms for 574 lines | Same HTML as Ruby Asciidoctor 2.0.26 (what GitHub pins) on 22 documents, apart from 4 small differences | Moderate |
| reStructuredText (`.rst`) | **`lsdocs-rst`** (Rust port of docutils' parser) built to WASM, plus **our own HTML writer** in JS | Exact start and end for nearly every block | 289 KB gzip WASM; 2.7 ms for 314 lines, 34 ms for 3,150 | Same document tree as docutils 0.23.1 on the test document | Largest: write the html4css1 writer and GitHub's changes (~1k lines) |
| HTML (`.html` `.htm`) | **parse5** (positions) + **css-tree** (CSS cleaning) + DOMPurify (already loaded) | Exact, every element and even every text node | ~71 KB gzip; < 100 ms for a 1,500-line file | GitHub shows HTML as source only, so there is nothing to match | Large on Rico's side: a shadow root changes how selection works |

Suggested order: diagram files, then AsciiDoc, then HTML, then reStructuredText (reasons at the end).

## What GitHub does

[github/markup](https://github.com/github/markup) is only the first step: it picks a library per extension and turns the file
into HTML. github.com then sanitizes it (no `script`, no inline styles, no `class`/`id`), highlights code, adds anchors, emoji,
task lists and image caching. Markdown itself is rendered by GitHub's own cmark-gfm pipeline, not by this gem.

| Extension | github/markup uses |
|---|---|
| `.adoc` `.asciidoc` `.asc` | Ruby Asciidoctor `~> 2.0.26`, `safe: :secure`, attributes `showtitle`, `idprefix=''`, `idseparator='-'`, `env=github`, `env-github`, `source-highlighter=html-pipeline`; `Compliance.unique_id_start_index = 1` |
| `.rst` | docutils (CI pins 0.22.4) through its `rest2html` script: `html4css1` writer, subclassed (below) |
| `.textile` `.rdoc` `.org` `.creole` `.mediawiki` `.pod` | other libraries; not looked at |

How GitHub computes the rendered ("rich") diff is not public. Its docs only say added and removed content is highlighted,
changed link targets get a tooltip, and large or complex changes fall back to the source diff. **Rico does not need to know**:
its diff is driven by the source line diff (`removalPlan(rows, oldBlocks, newBlocks)` in `public/lib.js`) plus each block's
line range in the old and new file. Any renderer that gives blocks line ranges plugs into the same diff.

## What a format must give Rico

Today these are markdown-specific, and each new format needs its own version:

- **Render** text to HTML where every block carries `data-l="start0-end0"` (and `data-k` for its kind): `md.render` in
  `public/app.js` (three call sites: the new file, removed blocks, the old text in the since-your-review view).
- **Words per source line** for refining a selection inside a hard-wrapped paragraph: `srcWords` in `public/lib.js` strips
  markdown's list, quote and heading markers. AsciiDoc needs `*`, `.`, `=`, `NOTE:`; reStructuredText needs bullets,
  enumerators and field markers; HTML can skip this, because every text node has an exact source span.
- **What is a code block** (line diff inside it, one source line per rendered line) and **what is a diagram**.
- **What is not shown on the page** (`public/hidden.js`): AsciiDoc comments and false conditionals, reStructuredText comments
  and substitution definitions, HTML `<script>`/`<style>`/`<head>` and whatever sanitizing removed.
- **Links** for "links that now go somewhere else": markdown-it's reference definitions today.
- **One filter for which files are in scope.** It exists twice now (`MD_RE` in `src/github.js`, `MD_FILE` in `public/app.js`);
  CLAUDE.md's "counts shown in two places" rule means they must change together, best as one shared definition.

The first piece of work is putting these behind a per-format object, with markdown as the first one, before adding any format.

## Diagram files

GitHub draws `.mermaid` and `.mmd` files as diagrams (changelog). It draws nothing for `.d2` or `.dot`/`.gv`. Rico already has
all three renderers and maps diagram elements to source lines, so a diagram file is a document with one diagram block covering
the whole file. Like diagrams in markdown, an edited one is drawn twice today (a gap CLAUDE.md names). The line maps would
allow better later: mark the nodes and edges whose lines changed.

## AsciiDoc

**Use Asciidoctor.js 4.** Since 4.0 (June 2026) it is no longer Ruby compiled with Opal but a plain JavaScript port of Ruby
Asciidoctor, released often (4.4.0 on 2026-12-06). Its README says it was machine-ported from the Ruby source and reviewed by
a person. The browser build is one ES module with no imports, so it fits `src/vendor-map.js` with no build step.

Tested (rendered with Ruby 2.0.26 and JS 4.4 using GitHub's options, on a 200-line test file plus 21 real `.adoc` files from
Asciidoctor, Quarkus, Spring, Hibernate, git):
- 12 files byte-identical; every other difference was one of: `<col width>` instead of `style` (as Ruby's main branch does),
  duplicate heading ids numbered from 2 (GitHub's `unique_id_start_index = 1` cannot be set from JS), an include's replacement
  link keeps its `tag=` text, `:!toc-title:` prints "null".
- Speed in Chromium, 574 lines: 23 ms to import, 37 ms first conversion, then ~8 ms. Asciidoctor.js 3 (Opal): 25 ms.
- Size: stock browser build 232 KB gzip; minified 105 KB; slimmed and code-split 83 KB.
- Secure mode: includes become links (also `/etc/passwd` and URLs), nothing fetched. It tries `import('node:fs/promises')` and
  catches the failure; stub `node:*`. A `++++` passthrough emits raw HTML (an `onclick` got through), so DOMPurify stays.

Source lines:
- Every block, list item, description-list term and table cell has a start line.
- End lines need a patch to the exported `Reader` (`cursorAtMark()` runs right after a block is read; record `lineno - 1`),
  then step back over blank, comment and directive lines; sections, list items and cells end where the next sibling starts.
  On 5,394 nodes: no invalid range; 84 whose first and last source lines fall outside the range: 63 include links (expected),
  16 the bug below, 5 others.
- **A JS-only bug:** a one-line conditional with content that applies (`ifndef::x[:a: b]`) shifts every later line by one
  (Ruby: 6 and 8, JS: 7 and 9). It hits the asciidoctor.js README itself. Report it upstream; meanwhile check each block's
  start against its first source line (±2) and correct it.
- Stamping: `node.addRole('L<n>')` before converting reached 67 of 91 elements; `dt`/`dd`, table cells and passthroughs get
  no class and must be matched by order in the DOM. Convert the class to `data-l` after sanitizing, as `app.js` does now.

Alternatives tested and rejected: Rust parsers built to WASM (asciidork, asciidoc-parser) have better positions but are
~512 KB gzip each, and asciidork mis-renders lists and joins hard-wrapped lines; asciidoc-parser has no block HTML converter.
The Eclipse spec's `asciidoc-parsing-lab` is incomplete and reads include files from disk.

Mermaid in AsciiDoc: `[source,mermaid]` gives `<pre lang="mermaid">`, the same as a markdown fence; reports say GitHub draws
it. Not confirmed.

## reStructuredText

No JavaScript library is good enough. Tested on a 314-line document covering sections with overlines, nested lists, grid and
simple tables, field and option lists, footnotes, citations, substitutions, directives and literal blocks:

| Candidate | Result |
|---|---|
| **`lsdocs-rst`** 0.1.0 (Rust, MIT/Apache, Nov 2026) → WASM | Document tree identical to docutils 0.23.1 (only docutils' `source="<string>"` attribute differs). Exact start and end on 277 of 342 block nodes; none for list-table rows, directive titles, the generated contents. 289 KB gzip; 2.7 ms / 314 lines, 34 ms / 3,150. No HTML writer. Panics on `.. \|x\| date::` (no clock in WASM; one-line patch); `code-block` with `:caption:`/`:linenos:` disappears (GitHub drops unknown options; register our own directive) |
| `rstx` 0.2.0 (Rust, Dec 2026) → WASM | Has an HTML5 writer and some Sphinx; 458 KB gzip; spans coarse (a list covers only its first child, rows and cells get the table's span). Second choice |
| `rst-compiler` 0.5.9 (npm) | Good 0-based end-exclusive positions, but throws on any unknown directive or role (`:ref:`, `toctree`) and on standard `topic`, `sidebar`, `epigraph`; README warns of ReDoS |
| `docutils-ts`, `@react-rst/parser`, `restructured`, tree-sitter-rst, rust-rst | Crash, wrong positions inside directives, no tables, or no renderer |
| Pyodide + docutils | Byte-identical to GitHub, but ~7 MB and ~2 s cold start; and docutils' own `node.line` is off or missing for titles, table rows and cells, `code` blocks, with no end lines. **Use it in CI as the reference**, not in the browser |

Plan: lsdocs-rst to WASM (vendored and pinned: both Rust crates are weeks old, one maintainer each), returning its tree as
JSON; a JS writer copying docutils' `html4css1` plus GitHub's changes, stamping `data-l` from the spans (estimate 800–1,200
lines); a CI harness comparing our HTML with `rest2html` on a corpus of real README.rst files, as `tools/d2ref` does for D2.

GitHub's changes to reproduce (from `rest2html`):
- no `<div class="document">`; sections as `<a name=id></a>` with no div; inline literals as `<code>`; code blocks as
  `<pre lang="X">` (`code`, `code-block`, `sourcecode`; `highlight` sets the default; doctest blocks `pycon`); SVG `<object>` as `<img>`;
- `file_insertion_enabled: False` (includes vanish), `raw_enabled: True` (sanitized later), `report_level: 5` (no error output:
  unknown roles like `:ref:` show as plain text), document title as `h1`, `initial_header_level: 2`, `strip_comments`,
  `syntax_highlight: none`, `math_output: latex`;
- unknown directives (`toctree`, `versionadded`, `automodule`…) as `<pre class="unknown_directive">` with their source;
  unknown options dropped; a `:kbd:` role, a `doctest` directive; `.. github display on|off` comments.

Porting docutils ourselves was sized: ~11.7k lines of Python that matter (state machine 3.5k, directives 1.8k, nodes 1.8k,
transforms 1.4k, writer 2.1k), estimated 6–10 weeks to match. Not worth it while a faithful Rust port exists. A from-scratch
parser for "what people write" would be smaller, but reStructuredText's edge cases (enumerators, simple tables, indentation,
reference resolution) are what reviewers will hit.

## HTML

Aimed at single-file documents such as AI-written reports: a `<style>` block with `:root` variables, grid cards, tables,
inline SVG, sometimes a web font, a fixed header, `<details>`, a script for tabs or a chart. No script ever runs.

Proposed pipeline (prototyped and measured in Chromium):

1. **Parse** with parse5 (`sourceCodeLocationInfo: true, scriptingEnabled: false`, so `<noscript>` renders as it would with
   scripts off). Rejected: htmlparser2, whose tree is not what a browser builds (no foster parenting or implied `tbody`).
2. **Build the DOM in one allowlist walk** over parse5's tree (no HTML string, no second parse). Each element gets `data-l`;
   an element with no end tag ends at its last non-blank line. Author-written `data-l`/`data-k` are dropped. Each text node's
   source span is kept in a WeakMap, so a selection maps to the exact line of the word, not just the element. Everything
   dropped is recorded with its kind, line and host.
3. **DOMPurify in place** as a backstop (`IN_PLACE: true` keeps the same nodes: all 2,771 text nodes and every stamp survived).
4. **Clean CSS with css-tree** (`<style>` and `style=""`): drop `@import`, remote `@font-face`, `behavior`, `expression()`,
   `user-select`, `pointer-events`; `url()` → `none` unless `data:image` or repo-relative (→ `/api/raw`); `position: fixed`
   → `absolute`, `sticky` → `relative`; clamp `z-index`; `:root`/`html`/`body` → wrapper classes; `prefers-color-scheme`
   follows Rico's theme; width `@media` → `@container`. DOMPurify alone is not enough: it keeps `@import url(…)` and
   `background: url(https://tracker…)`.
5. **Draw in an open shadow root** with `contain: layout; isolation: isolate; container-type: inline-size; overflow-x: auto`
   on the host. Verified: styles do not leak either way (Rico's bare `*`, `table`, `a`, `code` rules would without it); a
   fixed `z-index: 9999` bar stayed inside the box. A sandboxed iframe was also tested and rejected: its own selection,
   coordinates and events (Escape and click-outside would not reach Rico's popovers), and `min-height: 100vh` grows
   24 px on every resize.
6. **Tell the reviewer what is not shown**, one line, e.g. *Not shown: 2 scripts (cdn.jsdelivr.net), 1 embedded page
   (www.youtube.com), 1 CSS @import (fonts.googleapis.com), 1 image from another site (images.example.com) [Load]*, each
   linking to its lines in the source view, where a comment on it belongs.
7. **Scripts off**: a `<canvas>` becomes a sized placeholder ("Chart drawn by a script: not shown") that can be commented on;
   panels hidden until a script runs (computed `display: none` with text) are shown outlined, *Hidden until a script runs*
   (2.4 ms for 2,000 elements; probably a toggle).

Measured on a 1,500-line, 73 KB file: parse 8–12 ms, build 6 ms, CSS 0.5 ms, DOMPurify 30 ms, attach and layout 51 ms.
Sizes (min / gzip): parse5 173 / 44 KB, css-tree subset 82 / 24 KB; whole prototype 265 / 71 KB, loaded only for HTML files.

**The main cost is in Rico, not the libraries.** Inside a shadow root `getSelection().getRangeAt(0)` collapses onto the host;
`getSelection().getComposedRanges({ shadowRoots: [root] })` returns the real nodes (Chrome 137+, Firefox 142+, Safari 17+,
Safari's older form differs). Rico calls `getSelection()` 15 times, `.contains(` 52 times and `target.closest` 21 times; each
needs a shadow-aware helper. `selectionchange` still fires on `document`, and `CSS.highlights` paints inside the shadow.
Only Chromium was tested: check Firefox and Safari first.

**Which `.html` files are documents.** Show the source diff instead (with *Render anyway*) when there are two or more
Jinja `{% %}`, ERB `<% %>`, `<?php`, `{{ }}` or framework attributes (`v-`, `*ng`, `hx-`, `th:`…) outside `<pre>`/`<code>`;
an app shell (empty `#root`/`#app`/`#__next`, or scripts with almost no text); under 80 characters of text; a path under
`templates/`, `_includes/`, `partials/`, `layouts/`. Skip `node_modules/`, `dist/`, `build/` and files over 2 MB. Checked on 13
files. This needs the file's text, so the "is it in scope" decision for HTML happens after loading, unlike markdown's by name.

Open questions: how the rich diff picks HTML blocks (`p`, `li`, `h*`, `td`, `figure`…) and whether removed elements inside a
grid are drawn in place (an extra grid cell) or as a marker; the old and new file may have different CSS, so each needs its
own shadow root; `rem` and `vh` resolve against Rico's page, so a document that sets `html { font-size }` draws at the wrong size.

## Images and other resources from outside the repo

Repo-relative images go through `/api/raw` as now, for every format. For images on other sites the choice is:

| Option | Cost |
|---|---|
| Load directly with `referrerpolicy=no-referrer` (markdown today) | No Referer, but the image's host learns the reviewer's IP, user agent, client hints and when the file was opened; the URL can be unique to the PR |
| Proxy through Rico, like GitHub's camo | Signed URLs, type and size limits, SVG refused or rasterised; lets a PR aim requests at the reviewer's LAN when Rico runs locally; Worker bandwidth; the author still learns when it was opened |
| **Click to load, per host** (recommended for HTML) | A placeholder sized from `width`/`height` with the alt text and host; one click loads that host's images directly |

CSS `url()` images and web fonts from other sites are dropped and counted, not loaded. Whether markdown should switch to click
to load as well is a separate decision.

## Order of work

1. **Per-format interface** (above), markdown first; no behaviour change. *Built:* `public/formats.js`, `DOCS` in `app.js`.
2. **Diagram files**: everything exists; mostly the file filter and a one-block document. *Built.*
3. **AsciiDoc**: the library is ready and faithful; the work is the line patch, stamping, `srcWords`, hidden content, tests.
   *Built:* `public/asciidoc.js`. Not yet: a corpus harness against Ruby Asciidoctor; pass blocks are stamped as one block.
4. **HTML**: most wanted, but the shadow-root selection change touches much of `app.js`; do it once the interface settles.
   *Built, first version:* `public/html.js`. It does not use a shadow root: the page is drawn in a wrapper in Rico's own DOM, so
   selection, comments and the diff work unchanged, and it is isolated the other way round: its CSS is rewritten with css-tree
   to start at the wrapper (`html`, `body`, `:root` are the wrapper; a selector that reaches a sibling of it is dropped), its
   classes and ids are renamed (`u-x`, `data-slug`), `style=""` becomes a rule for that element, and the wrapper is contained
   (`contain: layout paint`, `isolation`). Rico's diff marks sit in a cascade layer with `!important`, which outranks any
   unlayered `!important` of the page. Rico's own CSS that reaches into the page is small (`box-sizing`, link colour, form
   controls); GitHub's markdown CSS does not (the column is `.html-doc`, not `.markdown-body`).
   Not yet: click-to-load for images from other sites (they load as in markdown), width `@media` as `@container`, `rem`/`vh`
   against Rico's page, the old file's CSS for its removed blocks (they take the new file's), Firefox and Safari checks.
5. **Jupyter notebooks** (out of scope above, done since). *Built:* `public/ipynb.js`, no library: a JSON reader that keeps each
   value's lines (JSON.parse forgets them), nbformat's one-string-per-line layout giving every cell line and output line its
   own JSON line, the page's markdown renderer for markdown cells (stamps moved from the cell's lines to the file's), terminal
   colours as classes. Outputs in nbconvert's order of preference; HTML outputs parsed on their own (a stray end tag stays in
   its box) and sanitized with the page, their table rows stamped with the lines they are written on. The file holds a code
   cell's outputs above its source (nbformat sorts keys), while the page draws them below: `removalPlan` passes blocks that
   are on the page after a fixed point but in the file before it, and a selection's lines run over every block it touches.
   Not yet: suggested edits are on the JSON lines (as GitHub applies them), cell ids are not used to follow moved cells, a
   changed HTML output other than a table is drawn twice, widgets and Plotly charts are placeholders.
6. **reStructuredText**: the most new code (WASM build, writer, GitHub's changes, reference harness) on the youngest dependencies.

Each format follows the D2 port's method (`docs/d2-port.md`): a pinned reference implementation (Ruby Asciidoctor 2.0.26,
`rest2html`), a corpus of real files, and a harness comparing output and line ranges in CI.

## Sources

- [github/markup](https://github.com/github/markup): `README.md`, `lib/github/markups.rb`, `lib/github/commands/rest2html`
- [Rendered Prose Diffs](https://github.blog/news-insights/rendered-prose-diffs/) (GitHub blog) and GitHub Docs,
  [Working with non-code files](https://docs.github.com/en/repositories/working-with-files/using-files/working-with-non-code-files)
- [Asciidoctor.js v3 → v4 migration guide](https://docs.asciidoctor.org/asciidoctor.js/latest/setup/migration-guide/)
- [Include diagrams in your Markdown files with Mermaid](https://github.blog/developer-skills/github/include-diagrams-markdown-files-mermaid/) (GitHub blog)
- The tests behind these numbers were run in a scratch area and are not kept in this repository.
