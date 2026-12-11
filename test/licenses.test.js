// Every npm package that can ship with Rico (dependencies and optional dependencies, not dev-only ones) must have a licence that
// allows Rico to be used and redistributed under MIT OR Apache-2.0. A new dependency, or an update that changes a licence
// (Dependabot), fails here until it is looked at and added below. See THIRD-PARTY-NOTICES.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ALLOWED = new Set([
  'MIT', 'ISC', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD', 'CC0-1.0', 'Unlicense', 'PSF-2.0',
  '(MPL-2.0 OR Apache-2.0)', // dompurify: used under Apache-2.0
  'EPL-2.0 OR GPL-3.0-or-later', // elkjs, a dependency of mermaid: EPL-2.0 is file-level copyleft, Rico does not change it
]);
// packages whose package.json has no "license" field, with what their licence file says
const CHECKED_BY_HAND = { khroma: 'MIT' };

test('every package that can ship has an allowed licence', () => {
  const lock = JSON.parse(fs.readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'));
  const bad = [];
  for (const [where, p] of Object.entries(lock.packages)) {
    if (!where || p.dev) continue; // the root, and packages only used to build and test
    const name = where.slice(where.lastIndexOf('node_modules/') + 'node_modules/'.length);
    const license = p.license ?? CHECKED_BY_HAND[name];
    if (!ALLOWED.has(license)) bad.push(`${name}@${p.version}: ${license ?? 'no licence field'}`);
  }
  assert.deepEqual(bad, []);
});
