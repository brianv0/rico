# Supporting reStructuredText

Question: what would it take for Rico to review `.rst` files the way it reviews markdown (rendered, diffed in place,
commented on by selection), and how should the RST be rendered?

**Recommendation:** write Rico's own RST parser in plain JavaScript (`public/rst.js`). It should produce the same HTML
shapes and `data-l` line ranges as the markdown-it setup and follow GitHub's `rest2html` behaviour. Check it against
docutils run with GitHub's settings, using a reference harness and a corpus, as the D2 port did. The other three routes
were measured and turned down (below): `rst-compiler`, docutils in Pyodide, and GitHub's own rendered HTML.
Each of them either has no usable line map or still needs a hand-written block scanner to get one.

Measured on 2026-12-08 with docutils 0.23.1, rst-compiler 0.5.9 and Pyodide 314.0.8, Node 22.

## What GitHub does (the parity target)

From `github/markup` (`lib/github/commands/rest2html`, `lib/github/markups.rb`), and checked by running docutils locally
with the same settings:

- **Files:** `/re?st(\.txt)?/`, so `.rst`, `.rest`, `.rst.txt`, `.rest.txt`. Plain `.txt` is not rendered: docutils' own
  docs are `.txt` and show as text on GitHub.
- **Pipeline:** docutils, `html4css1` writer with a custom translator, then GitHub's sanitiser, which drops `class`, `id`,
  styles and scripts.
- **Settings:** `file_insertion_enabled: False` (no `include`), `raw_enabled: True` (raw HTML, then sanitised),
  `strip_comments: True`, `doctitle_xform: True`, `initial_header_level: 2`, `report_level: 5` (no error messages, ever),
  `syntax_highlight: 'none'`, `math_output: 'latex'`, `field_name_limit: 50`.
- **Title:** a lone top section becomes the document `<h1>`, and sections under it start at `<h2>`. A field list straight
  after the title becomes a *docinfo* table (Author, Version…).
- **Sphinx roles** (`:func:`, `:ref:`, `:doc:`…) are unknown to docutils and show as their raw source text, e.g.
  ``:func:`os.path.join` `` in the middle of the sentence.
- **Unknown directives** (`toctree`, `autoclass`, `versionadded`, `confval`, `mermaid`…) are drawn as a `<pre>` holding
  the directive's source (a `rest2html` override). Unknown *options* are dropped silently, so
  `.. code-block:: python` with a Sphinx `:caption:` still renders.
- **Code:** `code`, `code-block` and `sourcecode` become `<pre lang="python">` (GitHub then highlights it). `doctest`
  renders as Python. `highlight` sets the default language and draws nothing.
- **Comments** are stripped. A comment `.. github display off` / `on` hides or shows the unknown-directive `<pre>`s that
  follow it.
- `:kbd:` becomes `<kbd>`. Admonitions are `div.admonition` with a title paragraph ("Note"). Footnotes are tables.
  `----` is `<hr>`.

## What Rico needs from a renderer

Everything after rendering is line-based and does not depend on the format: the diff rows, Clean, the source view,
threads, suggestions, proposals and the comment bodies (always GitHub markdown). The contract the markdown setup meets
(`public/app.js:43-210`):

1. **Every block carries `data-l="start0-end0"`** (0-based, end exclusive, straight from the parser's source map) on the
   element GitHub draws. `leafBlocks` / `textBlocks` (`app.js` ~1100) attach comments and the diff to leaves.
   `removalPlan` pairs old and new blocks by tag and ancestor chain, so the shapes must be the ones markdown produces:
   `p`, `li`, `h1-6`, `pre`, `table`/`tr`, `blockquote`.
2. **Code blocks carry `data-k="fence"`** for the in-block line diff. `locateLine` (`public/lib.js:249`) assumes the body
   starts one line after the block's first line (the fence). In RST the body starts after a `::` paragraph and a blank
   line, or after the directive line, its options and a blank line. A block needs its own body offset (say `data-b`).
3. **Word-to-line refinement** (`srcWords`, `lib.js:213`) strips markdown markers before counting source words. RST needs
   its own markers: bullets, `#.` / `(a)` / `1)` enumerators, `| ` line blocks, and the `<url>` of
   `` `text <url>`_ ``, which renders nothing. When the counts disagree, Rico falls back to the whole block, which is
   correct but coarse. Without the RST rules that fallback would happen in most paragraphs with links.

## Options measured

The yardstick: 1,080 RST files from the sdists of docutils, Sphinx, Flask, requests, pytest, click and alembic.
Docutils with GitHub's settings is the reference. A paragraph counts as found if a paragraph with the same words exists,
and as placed if it also starts on the same line. Sphinx role names were normalised away on both sides.

| Route | Parity with GitHub | Line map | Cost | Verdict |
|---|---|---|---|---|
| `rst-compiler` 0.5.9 (MIT, TypeScript) | 93.7 % of paragraphs found, 93.0 % placed; 7 of 1,077 files crash | Start and end line on every node | 390 KB plus `katex` and `shiki` imports; 1.3 s for all 1,077 files | No: see below |
| docutils in Pyodide | Exact: the code GitHub runs | One line per node, often missing | 12.8 MB self-hosted, ~2 s start, ~70 ms per file | No: no usable line map |
| GitHub's HTML (contents API, `application/vnd.github.html`) | Exact | None | 2 extra API calls per file per version | No: no line map |
| pandoc, with line markers planted in the source | 94.3 % of paragraphs found without markers, 90.7 % with them | 77.5 % of paragraphs on the right start line | `pandoc.wasm` 58.6 MB (16 MB gzipped) | No: not pursued (see below) |
| Rico's own parser | As close as the harness shows | Exact by construction | New code to write and maintain | **Yes** |

**`rst-compiler`.** It is the only maintained JavaScript RST parser (last release 2026-03). The others on npm are
abandoned (`restructured`, 2016) or native-only (`@lsdocs/rst`). It keeps line ranges, and for files with 4-space
indentation it is close to docutils. The blocker is structural: it assumes **one indent width for the whole document**
(`inputIndentSize`, default 4). Definition lists and nested bodies indented 2 or 3 spaces come out as paragraphs. Sphinx
directives use 3 spaces by convention, and most real files mix widths:

```text
term                 ->  DefinitionList with inputIndentSize 4 and a 4-space body, a Paragraph with 2 or 3 spaces
   Definition.
```

Fixing that would mean changing the indent handling of every node parser. Other problems:
- 6 crashes on target names used twice (`SimpleName:"…" already exists`) and one on a table.
- An unknown role makes `generate` throw for the whole document (`Missing generator`).
- Its HTML is VitePress-shaped, not GitHub's.
- The README warns of no sanitisation and of regexes prone to ReDoS.
- Its `dist` imports `katex` and `shiki` at top level, so it would need a bundler. Rico's browser code has no build step.

Its MIT source is still worth reading for the inline-markup start and end rules and for grid tables.

**Docutils in Pyodide.** This route gives exact parity at a real cost. The page CSP is `script-src 'self'`, so it would
be served from Rico: `pyodide.asm.wasm` 9.6 MB, `python_stdlib.zip` 2.5 MB, the loader 1.25 MB, the docutils wheel
0.6 MB. Measured in Node: start 1.4 s, docutils import and first render 0.6 s, then 69 ms for Flask's 32 KB quickstart,
75 ms for Sphinx's 133 KB configuration page and 1.6 s for pytest's 530 KB changelog. Each of those runs twice (base and
head). The decisive problem is the line map. Docutils keeps one line per node, not a range, and for a section title that
line is the underline. Across the corpus **table rows and cells never have a line (100 %)**, and 55 % of literal blocks
(mostly directive bodies) have none either. Rico would need its own block scanner to get ranges, and then most of the
remaining work is rendering.

**pandoc (not pursued).** Decided 2026-12-08 not to take this route further. Pandoc 3.1.3 refuses `rst+sourcepos` ("The extension sourcepos is not supported for rst"). I couldn't check
whether 3.9 still refuses it: pandoc.org is not reachable from this session, and running the downloaded `pandoc-wasm`
package was blocked. Its RST reader is good: alone, it finds 94.3 % of docutils' paragraphs, and 2 files fail.
To get lines without `sourcepos`, I planted a marker in each source line: one Unicode private-use character per line,
encoding the line number, placed after a word. Pandoc parsed the file as usual, and the markers that came out inside
each block gave its lines. The results:
- 1,426 paragraphs (3.6 %) were broken by the markers, so 90.7 % were still found.
- 77.5 % started on the right line.
- Most misplaced blocks had no marker at all. RST's inline markup depends on the characters around it: a closing
  ``` `` ``` must be followed by a space or punctuation, so ``` ``x``MARK ``` is no longer a literal. A line made only of
  literals, references or table cells has no safe place for a marker.
- Snapping each block's start back to the line after the previous blank line made placement worse (47.5 %), because
  list items and definitions have no blank line before them. Getting exact ranges would take a structural pass over the
  source, which is the block scanner again.

Zero-width characters that RST counts as spaces or punctuation might pass the inline rules (untested). They would still
leave a 16 MB download and pandoc's own HTML, which is not GitHub's. The wasm file is also over Cloudflare's per-file
limit for static assets, so it would need splitting or another host, and the page CSP would have to change.

**GitHub's rendered HTML.** The contents API returns GitHub's own HTML for markup files. It has no source positions, so
the blocks would have to be matched to lines by text, which again means a block scanner. It also costs 2 more requests
per file per version, against a rate limit that signed-out preview mode already feels. And the fake GitHub in the tests
would need docutils to produce the HTML. Not tried here: this session's GitHub access is limited to this repository,
which has no `.rst`.

## Plan

1. **Recognise the files.** Replace `MD_RE` (`src/github.js:6`, used 5 times) and `MD_FILE` (`public/app.js:282`) with
   one "rendered file" test that adds `\.(rst|rest)(\.txt)?$`. Per CLAUDE.md, the file tree, step list, phone chips and
   thread list must still count the same files. `instructions.js`'s `MD_EXT` stays markdown-only.
2. **Dispatch rendering by path** at the three `md.render` call sites (`app.js:1121` old side, `1504` `renderDoc`, `4266`).
   Heading permalinks use docutils' ids (`make_id`), not GitHub's markdown slugs. highlight.js has no RST grammar, so
   the source view stays plain text.
3. **Parser, first cut** (`public/rst.js`, pure functions like `hidden.js`):
   - **Blocks:** sections with doctitle and docinfo; paragraphs; bullet, enumerated, definition, field and option lists;
     literal blocks (`::`, expanded and partial forms); block quotes with attribution; line blocks; doctest blocks;
     simple and grid tables (`data-l` per row); footnotes and citations; transitions.
   - **Explicit markup:** comments, targets and substitution definitions. Comments and targets draw nothing but keep
     their lines.
   - **Directives:** `code`/`code-block`/`sourcecode`, the admonitions, `image`/`figure`, `raw` (sanitised), `kbd`. Any
     other directive becomes a `<pre>` of its source, and `github display off`/`on` is honoured.
   - **Inline:** emphasis, strong, literals, roles (unknown ones as raw text), hyperlink references (named, anonymous,
     embedded URI), footnote, citation and substitution references, standalone URLs.
4. **Line refinement:** an `srcWords` for RST, and the per-block body offset for code.
5. **Not shown on the page** (`hidden.js`): RST hides more than markdown does. It should list comments (prose in a
   comment is the common case), unused targets, substitution definitions, `github display off` and raw HTML.
6. **Reference harness** (`tools/rstref`): docutils with `rest2html`'s settings and overrides, writing each file's
   blocks (kind, start line, words) as JSONL. A test compares `rst.js` against it. Small fixtures go in `test/fixtures`.
   The sdist corpus is for development runs, not CI. Report found and placed percentages per construct, as the D2 port
   did.
7. **Browser tests:**
   - an `.rst` PR in `test/fake-github.js`;
   - a comment on a definition-list body;
   - an edited `code-block` drawn once with its line diff;
   - a retitled section whose underline also changed;
   - an unknown directive shown as `<pre>`.

## Open questions

- **Sphinx files.** GitHub shows Sphinx roles as raw text and `toctree` or `autoclass` as source code, so Sphinx-heavy
  docs read poorly there. "Looks like GitHub" says copy that. A setting could render the common roles (`:func:` as code,
  `:ref:` and `:doc:` as their text) for readability. Default to parity?
- **Headings.** A heading is a text line plus one or two adornment lines. Lengthening the underline after a retitle marks
  those lines as changed. Should the word diff ignore adornment-only changes?

## Reproducing the measurements

The harness used here (not committed), with the corpus taken from PyPI sdists
(`pip download --no-binary :all: --no-deps docutils sphinx flask requests pytest click alembic`):
- `ref.py` writes the docutils reference paragraphs (start line, words) per file.
- `cmp.mjs` parses each file with a new `RstToHtmlCompiler` (one instance keeps a global name registry and crashes more)
  and counts found and placed paragraphs.
- `lines.py` counts nodes with `line=None`.
- `mark.py` plants the line markers, runs `pandoc -f rst -t json` and reads them back.
- `bench.mjs` loads Pyodide, unpacks the docutils wheel from a `Uint8Array` (a Node `Buffer` is refused) and times
  `publish_parts`.
