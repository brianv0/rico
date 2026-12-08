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
    '/vendor/viz.js': path.join(NM, '@viz-js', 'viz', 'dist', 'viz.js'),
    '/vendor/mermaid.js': path.join(NM, 'mermaid', 'dist', 'mermaid.min.js'),
    // AsciiDoc files (public/asciidoc.js): Asciidoctor.js's browser build, one ES module with no imports, loaded on first use
    '/vendor/asciidoctor.js': path.join(NM, '@asciidoctor', 'core', 'build', 'browser', 'index.js'),
    // MathJax 3 draws $math$ (public/math.js), as GitHub does: loaded on the first formula; the TeX extensions it loads by itself
    // when a formula uses them (\ce, \cancel, \bbox…), and the filter on what TeX may put in the page (ui/safe), are served too
    '/vendor/mathjax/tex-svg.js': path.join(NM, 'mathjax', 'es5', 'tex-svg.js'),
    '/vendor/mathjax/ui/safe.js': path.join(NM, 'mathjax', 'es5', 'ui', 'safe.js'),
    ...dirFiles(path.join(NM, 'mathjax', 'es5', 'input', 'tex', 'extensions'), '/vendor/mathjax/input/tex/extensions/', '.js'),
  };
}

function dirFiles(dir, url, ext) {
  let names = [];
  try { names = fs.readdirSync(dir).filter((f) => f.endsWith(ext)); } catch { /* not installed */ }
  return Object.fromEntries(names.map((f) => [url + f, path.join(dir, f)]));
}
