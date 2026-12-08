// Math syntax (public/math.js): what GitHub reads as a formula, and what it leaves as text.
import test from 'node:test';
import assert from 'node:assert/strict';
import MarkdownIt from 'markdown-it';
import { scanInlineMath, scanMathBlock, mathPlugin, maskWord, isMathFence } from '../public/math.js';

const md = mathPlugin(new MarkdownIt({ html: true }));
const formulas = (src) => [...md.render(src).matchAll(/<span class="math( math-display)?" data-tex="([^"]*)"[^>]*>([^<]*)<\/span>/g)].map((m) => ({ display: !!m[1], tex: m[2].replace(/&amp;/g, '&').replace(/&quot;/g, '"'), text: m[3] }));

test('inline: $…$, $`…`$ and $$…$$ in a paragraph', () => {
  assert.deepEqual(formulas('Euler: $e^{i\\pi}+1=0$.'), [{ display: false, tex: 'e^{i\\pi}+1=0', text: '$e^{i\\pi}+1=0$' }]);
  assert.deepEqual(formulas('tick $`a_1 *b*`$ ok'), [{ display: false, tex: 'a_1 *b*', text: '$`a_1 *b*`$' }]);
  assert.deepEqual(formulas('show $$\\sum_i x_i$$ here'), [{ display: true, tex: '\\sum_i x_i', text: '$$\\sum_i x_i$$' }]);
  assert.deepEqual(formulas('*$a_1$ and $b_2$*').map((f) => f.tex), ['a_1', 'b_2']); // inside emphasis; _ is not emphasis inside a formula
});

test('money, escapes, code and spaces stay text', () => {
  assert.deepEqual(formulas('costs $5 a month and $10 a year'), []); // a closing $ is never followed by a digit
  assert.deepEqual(formulas('escaped \\$x$ no'), []);
  assert.deepEqual(formulas('code `$x$` no'), []);
  assert.deepEqual(formulas('a $ y$ b'), []); // a space inside either delimiter
  assert.deepEqual(formulas('a $z $ b'), []);
  assert.deepEqual(formulas('empty $$ here'), []);
  assert.equal(scanInlineMath('a $x$', 2)?.tex, 'x');
  assert.equal(scanInlineMath('a \\$x$', 3), null);
  assert.equal(scanInlineMath('$\\$$', 0)?.tex, '\\$'); // an escaped $ inside the formula
});

test('display blocks: $$ on lines of their own, on one line, never closed', () => {
  assert.deepEqual(scanMathBlock(['$$', 'x^2', '$$', 'after'], 0), { end: 3, tex: '\nx^2\n' });
  assert.deepEqual(scanMathBlock(['$$ x $$'], 0), { end: 1, tex: ' x ' });
  assert.equal(scanMathBlock(['$$', 'x^2'], 0), null);
  const html = md.render('para\n\n$$\n\\int_0^1 f\n$$\n\nafter');
  assert.match(html, /<div class="math-block"><span class="math math-display" data-tex="\n\\int_0\^1 f\n" data-display="1">\$\$\n\\int_0\^1 f\n\$\$<\/span><\/div>/);
  assert.match(html, /<p>after<\/p>/);
  // the block's map covers its lines, so a selection in it lands on them
  const t = md.parse('a\n\n$$\nx\n$$\n', {}).find((x) => x.type === 'math_block');
  assert.deepEqual(t.map, [2, 5]);
  assert.equal(t.meta.source, '$$\nx\n$$');
});

test('a display block inside a list item', () => {
  assert.deepEqual(formulas('- item\n\n  $$\n  x^2\n  $$').map((f) => [f.display, f.tex.trim()]), [[true, 'x^2']]);
});

test('```math is a display formula; other fences are not', () => {
  assert.equal(isMathFence('math'), true);
  assert.equal(isMathFence(' Math '), true);
  assert.equal(isMathFence('mathematica'), false);
  const t = md.parse('```math\na+b\n```\n', {}).find((x) => x.type === 'fence');
  assert.equal(t.meta.source, '```math\na+b\n```');
});

test('source is escaped in the element and its tex attribute', () => {
  const [f] = formulas('$a<b & "c"$');
  assert.equal(f.tex, 'a&lt;b & "c"');
  assert.doesNotMatch(md.render('$<img src=x onerror=alert(1)>$'), /<img/);
});

test('maskWord: one word of letters, as long as the formula, the same for the same formula', () => {
  const a = maskWord('$\\alpha + \\beta$');
  assert.equal(a.length, '$\\alpha + \\beta$'.length);
  assert.match(a, /^[a-z]+$/);
  assert.equal(maskWord('$\\alpha + \\beta$'), a);
  assert.notEqual(maskWord('$\\alpha + \\gamma$'), maskWord('$\\alpha + \\beta$'));
  assert.notEqual(maskWord('$\\beta$'), maskWord('$\\beta_c$'));
});
