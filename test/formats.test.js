import test from 'node:test';
import assert from 'node:assert/strict';
import { formatOf, isDocument, diagramFileLang } from '../public/formats.js';

test('formatOf: markdown, AsciiDoc (GitHub\'s extensions), diagram files and HTML pages; anything else is not a document', () => {
  for (const p of ['README.md', 'docs/a.markdown', 'x.mdown', 'page.mdx', '.cursor/rules/r.mdc', 'UP.MD']) assert.equal(formatOf(p), 'markdown', p);
  for (const p of ['docs/guide.adoc', 'b.asciidoc', 'KEYS.asc', 'C.ADOC']) assert.equal(formatOf(p), 'asciidoc', p);
  for (const p of ['flow.mmd', 'flow.mermaid', 'arch.d2', 'deps.dot', 'deps.gv']) assert.equal(formatOf(p), 'diagram', p);
  for (const p of ['index.html', 'docs/report.htm', 'r.XHTML']) assert.equal(formatOf(p), 'html', p);
  for (const p of ['src/x.ts', 'templates/index.html', 'mkdocs/themes/mkdocs/base.html', 'theme/page.html', 'doc/_templates/layout.html', 'overrides/main.html', 'src/app/nav.component.html', 'notes.txt', 'Makefile', 'md', 'a.md.bak', 'adoc', '']) assert.equal(formatOf(p), null, p);
  assert.equal(isDocument('a.adoc'), true);
  assert.equal(isDocument('a.yaml'), false);
});

test('diagramFileLang names the renderer of a diagram file', () => {
  assert.equal(diagramFileLang('a/flow.mmd'), 'mermaid');
  assert.equal(diagramFileLang('flow.MERMAID'), 'mermaid');
  assert.equal(diagramFileLang('arch.d2'), 'd2');
  assert.equal(diagramFileLang('deps.dot'), 'dot');
  assert.equal(diagramFileLang('deps.gv'), 'dot');
  assert.equal(diagramFileLang('README.md'), '');
});
