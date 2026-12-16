// Third-party browser files Rico serves under /vendor/*, from node_modules. Used by the local
// server (served directly) and by scripts/build.mjs (copied into dist/ for Cloudflare).
// Mermaid and Graphviz are optional (D2 is the JavaScript port in public/d2/) dependencies: a missing file just means that renderer is unavailable.
import fs from 'node:fs';
import path from 'node:path';

export function vendorFiles(NM) {
  return {
    '/vendor/github-markdown.css': path.join(NM, 'github-markdown-css', 'github-markdown.css'),
    '/vendor/hljs.js': path.join(NM, '@highlightjs', 'cdn-assets', 'highlight.min.js'),
    '/vendor/hljs-light.css': path.join(NM, '@highlightjs', 'cdn-assets', 'styles', 'github.min.css'),
    '/vendor/hljs-dark.css': path.join(NM, '@highlightjs', 'cdn-assets', 'styles', 'github-dark.min.css'),
    '/vendor/purify.js': path.join(NM, 'dompurify', 'dist', 'purify.min.js'),
    // footnotes ([^1]), as GitHub renders them: app.js draws them with GitHub's markup
    '/vendor/markdown-it-footnote.js': path.join(NM, 'markdown-it-footnote', 'dist', 'markdown-it-footnote.min.js'),
    '/vendor/viz.js': path.join(NM, '@viz-js', 'viz', 'dist', 'viz.js'),
    '/vendor/mermaid.js': path.join(NM, 'mermaid', 'dist', 'mermaid.min.js'),
    // AsciiDoc files (public/asciidoc.js): Asciidoctor.js's browser build, one ES module with no imports, loaded on first use
    '/vendor/asciidoctor.js': path.join(NM, '@asciidoctor', 'core', 'build', 'browser', 'index.js'),
    // MathJax 3 draws $math$ (public/math.js), as GitHub does: loaded on the first formula; the TeX extensions it loads by itself
    // when a formula uses them (\ce, \cancel, \bbox…), and the filter on what TeX may put in the page (ui/safe), are served too
    '/vendor/mathjax/tex-svg.js': path.join(NM, 'mathjax', 'es5', 'tex-svg.js'),
    '/vendor/mathjax/ui/safe.js': path.join(NM, 'mathjax', 'es5', 'ui', 'safe.js'),
    ...dirFiles(path.join(NM, 'mathjax', 'es5', 'input', 'tex', 'extensions'), '/vendor/mathjax/input/tex/extensions/', '.js'),
    // HTML files (public/html.js), loaded on first use: parse5, the HTML parser browsers follow, which gives every node its
    // source position (ES modules, with the entities they import), and css-tree's one-file build, to clean a document's CSS
    ...treeFiles(path.join(NM, 'parse5', 'dist'), '/vendor/parse5/', '.js'),
    ...treeFiles(entitiesDir(NM), '/vendor/entities/', '.js'),
    '/vendor/csstree.js': path.join(NM, 'css-tree', 'dist', 'csstree.esm.js'),
  };
}

// Import specifiers a browser cannot resolve without an import map (which the CSP would block inline), rewritten to the
// paths they are served at. Applied by the server and by scripts/build.mjs.
export const VENDOR_REWRITES = {
  '/vendor/parse5/tokenizer/index.js': [["'entities/decode'", "'../../entities/decode.js'"]],
  '/vendor/parse5/serializer/index.js': [["'entities/escape'", "'../../entities/escape.js'"]],
};
export function rewriteVendor(url, text) {
  let out = String(text);
  for (const [from, to] of VENDOR_REWRITES[url] || []) {
    if (!out.includes(from)) throw new Error(`vendor rewrite: ${from} not found in ${url}`); // a new parse5 moved it: fix the map
    out = out.split(from).join(to);
  }
  return out;
}

// parse5's own copy of entities when npm nested it (parse5 needs a newer one than other packages do), else the shared one
function entitiesDir(NM) {
  const own = path.join(NM, 'parse5', 'node_modules', 'entities', 'dist');
  return fs.existsSync(own) ? own : path.join(NM, 'entities', 'dist');
}

function treeFiles(dir, url, ext) {
  let out = {};
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { /* not installed */ }
  for (const e of entries) {
    if (e.isDirectory()) out = { ...out, ...treeFiles(path.join(dir, e.name), `${url}${e.name}/`, ext) };
    else if (e.name.endsWith(ext)) out[url + e.name] = path.join(dir, e.name);
  }
  return out;
}

function dirFiles(dir, url, ext) {
  let names = [];
  try { names = fs.readdirSync(dir).filter((f) => f.endsWith(ext)); } catch { /* not installed */ }
  return Object.fromEntries(names.map((f) => [url + f, path.join(dir, f)]));
}
