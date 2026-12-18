// Which changed files Rico draws as documents, and what kind each is. Shared by the server (which files a pull request or
// commit lists, which comments it loads) and the page (how a file is drawn), so the two always count the same files.
//   markdown  GitHub's markdown, rendered with markdown-it (`.mdc`: Cursor rules are markdown)
//   asciidoc  rendered with Asciidoctor.js, as GitHub renders it with Asciidoctor (github/markup: /adoc|asc(iidoc)?/)
//   diagram   a whole file of Mermaid, D2 or Graphviz, drawn as one diagram (GitHub draws .mermaid and .mmd files itself)
//   html      a page such as a report, drawn with its own CSS and no scripts (public/html.js). Not the HTML of a site or an app:
//             not under folders that hold templates or built output (and html.js shows the source of a file that looks like one)
//   notebook  a Jupyter notebook: its cells and their outputs, as GitHub draws it (public/ipynb.js); not Jupyter's own
//             autosaved copies (.ipynb_checkpoints)

export const FORMATS = [
  { id: 'markdown', name: 'Markdown', re: /\.(md|markdown|mdown|mdx|mdc)$/i },
  { id: 'asciidoc', name: 'AsciiDoc', re: /\.(adoc|asciidoc|asc)$/i },
  { id: 'diagram', name: 'Diagram', re: /\.(mmd|mermaid|d2|dot|gv)$/i },
  { id: 'notebook', name: 'Notebook', re: /\.ipynb$/i, not: /(^|\/)\.ipynb_checkpoints\//i },
  // (not a site's templates, which are pieces of a page: Jekyll's _layouts and _includes, Hugo's layouts and partials, Sphinx's
  // _templates, MkDocs' and Hugo's themes, Material's overrides, an Angular component's; nor built or vendored copies)
  { id: 'html', name: 'HTML', re: /\.(html?|xhtml)$/i, not: /(^|\/)(node_modules|dist|build|out|vendor|coverage|_site|public\/build|_?templates?|_includes|_layouts|includes|partials|layouts|views|themes?|overrides)\/|\.component\.html$/i },
];

/** The kind of document a path is ('markdown' | 'asciidoc' | 'diagram' | 'notebook' | 'html'), or null for a file Rico does not draw. */
export function formatOf(path) {
  const p = String(path || '');
  for (const f of FORMATS) if (f.re.test(p) && !(f.not && f.not.test(p))) return f.id;
  return null;
}

/** Does Rico draw this file (rather than send the reader to GitHub for it)? */
export const isDocument = (path) => formatOf(path) !== null;

/** The diagram language of a diagram file: 'mermaid' | 'd2' | 'dot', or '' for any other file. */
export function diagramFileLang(path) {
  const m = /\.(mmd|mermaid|d2|dot|gv)$/i.exec(String(path || ''));
  if (!m) return '';
  const ext = m[1].toLowerCase();
  return ext === 'mmd' || ext === 'mermaid' ? 'mermaid' : ext === 'd2' ? 'd2' : 'dot';
}
