# Third-party code in Rico

Rico's own code is licensed under MIT OR Apache-2.0 (`LICENSE-MIT`, `LICENSE-APACHE`). The parts below are other people's work,
or ports of it, and keep their own licences. All of them allow Rico to be used, changed and redistributed; the copyleft ones
(MPL-2.0, EPL-2.0, OFL-1.1) apply file by file, to those files only.

## In this repository

| Path | What | Licence |
|------|------|---------|
| `public/d2/*.js`, `public/d2/tala/` | JavaScript port of D2 v0.9.0 (github.com/d2lang/d2, Copyright 2022 Terrastruct Inc.) | MPL-2.0 (header of each file) |
| `public/d2/` (files named in `THIRD-PARTY-LICENSES.txt`) | ports of parts of the Go standard library, chroma, regexp2 and uniseg, and chroma's lexer definitions (`lexers/`) | BSD-3-Clause / MIT, texts in `public/d2/THIRD-PARTY-LICENSES.txt` |
| `public/d2/vendor/dagre.js` | dagre 3.1.1 with graphlib | MIT (`dagre.LICENSE.txt`) |
| `public/d2/vendor/elk.js` | ELK 0.12.0 via elkjs, with the edits listed in `vendor/README.txt` | EPL-2.0 OR GPL-3.0-or-later (`elk.LICENSE.txt`) |
| `public/d2/vendor/mathjax.js` | MathJax 3.2.2 with mhchemparser 4.1.1 | Apache-2.0 (`mathjax.LICENSE.txt`, `mhchemparser.LICENSE.txt`) |
| `public/d2/vendor/rough.js` | roughjs 4.6.6 | MIT (`rough.LICENSE.txt`) |
| `public/d2/fonts/*.ttf` | Source Sans Pro, Source Code Pro (Adobe), Fuzzy Bubbles | SIL OFL 1.1 (`fonts/OFL.txt`) |
| `public/vendor/markdown-it.min.js` | markdown-it 15 browser build | MIT (banner in the file) |
| `examples/interleaved/*/ndarray-feedstock/README.md` | copied from conda-forge/ndarray-feedstock#32 | BSD-3-Clause, conda-forge contributors |

## Served from npm packages (`src/vendor-map.js`)

Copied out of `node_modules` at build time, unmodified, each with its own licence in its package:
github-markdown-css (MIT), highlight.js `@highlightjs/cdn-assets` (BSD-3-Clause), DOMPurify (MPL-2.0 OR Apache-2.0, used under
Apache-2.0), @viz-js/viz (MIT; contains Graphviz, EPL-1.0, and Expat, MIT, in object code), Mermaid (MIT; optional),
Asciidoctor.js (MIT), MathJax 3 (Apache-2.0), parse5 (MIT) with entities (BSD-2-Clause), css-tree (MIT).

Development-only packages (wrangler, Playwright and their dependencies) are not shipped. `test/licenses.test.js` checks that
every package that can ship has a licence on the allowed list.
