// Front matter: the `---` block at the top of a markdown file (agent skills, Cursor rules, Jekyll pages, Spec Kit templates).
// A reader for the small YAML subset these files use, with no dependency: scalars, quoted strings, flow lists `[a, b]`, block
// lists, nested maps, and `|` / `>` block text. Pure functions (no DOM, no network), shared by the page and the tests.

/** Where the front matter ends: the number of lines it takes (both `---` lines included), or 0 when the file has none. */
export function frontMatterLength(lines) {
  if (!lines?.length || !/^---\s*$/.test(lines[0])) return 0;
  for (let i = 1; i < lines.length; i++) if (/^(---|\.\.\.)\s*$/.test(lines[i])) return i + 1;
  return 0;
}

const unquote = (s) => {
  const t = s.trim();
  if (t.length >= 2 && t[0] === '"' && t.endsWith('"')) return t.slice(1, -1).replace(/\\(["\\nt])/g, (_, c) => (c === 'n' ? '\n' : c === 't' ? '\t' : c));
  if (t.length >= 2 && t[0] === "'" && t.endsWith("'")) return t.slice(1, -1).replace(/''/g, "'");
  return t;
};
const stripComment = (s) => { // a ` #` outside quotes starts a comment
  let q = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === q) q = ''; continue; }
    if (c === '"' || c === "'") q = c;
    else if (c === '#' && (i === 0 || /\s/.test(s[i - 1]))) return s.slice(0, i).trimEnd();
  }
  return s;
};
const scalar = (raw) => {
  const t = stripComment(raw).trim();
  if (!t) return '';
  if (t[0] === '[' && t.endsWith(']')) { // flow list
    const parts = [];
    let cur = '';
    let q = '';
    for (const c of t.slice(1, -1)) {
      if (q) { cur += c; if (c === q) q = ''; continue; }
      if (c === '"' || c === "'") { q = c; cur += c; } else if (c === ',') { parts.push(cur); cur = ''; } else cur += c;
    }
    if (cur.trim()) parts.push(cur);
    return parts.map((p) => unquote(p)).filter((p) => p !== '');
  }
  if (/^(true|false)$/i.test(t)) return t.toLowerCase() === 'true';
  return unquote(t);
};

const indentOf = (l) => /^ */.exec(l)[0].length;

function parseBlock(lines, from, to, indent) {
  const isList = /^\s*-(\s|$)/.test(lines[from]);
  if (isList) {
    const out = [];
    let i = from;
    while (i < to) {
      const l = lines[i];
      if (!l.trim() || /^\s*#/.test(l)) { i++; continue; }
      if (indentOf(l) < indent) break;
      const m = /^\s*-\s*(.*)$/.exec(l);
      if (!m) break;
      let j = i + 1;
      while (j < to && (!lines[j].trim() || indentOf(lines[j]) > indent)) j++;
      const item = m[1];
      const km = /^([A-Za-z_][\w.-]*):(?:\s+(.*))?$/.exec(item.trim());
      if (km && !/^["'\[]/.test(item.trim())) { // `- key: value` starts a map; its other keys are the deeper lines
        const sub = [`${' '.repeat(indent + 2)}${item.trim()}`, ...lines.slice(i + 1, j)];
        out.push(parseBlock(sub, 0, sub.length, indent + 2));
      } else out.push(scalar(item));
      i = j;
    }
    return out;
  }
  const out = {};
  let i = from;
  while (i < to) {
    const l = lines[i];
    if (!l.trim() || /^\s*#/.test(l)) { i++; continue; }
    if (indentOf(l) < indent) break;
    const m = /^\s*("[^"]+"|'[^']+'|[^:\s][^:]*?)\s*:(?:\s+(.*))?$/.exec(l);
    if (!m) { i++; continue; }
    const key = unquote(m[1]);
    const rest = (m[2] ?? '').trim();
    let j = i + 1;
    while (j < to && (!lines[j].trim() || indentOf(lines[j]) > indent || (indentOf(lines[j]) === indent && /^\s*-(\s|$)/.test(lines[j]) && !rest))) j++;
    if (/^[|>][+-]?$/.test(rest)) { // block text: keep the lines, folded by a space for `>`
      const body = lines.slice(i + 1, j).map((x) => x.trim());
      out[key] = rest[0] === '>' ? body.join(' ').replace(/\s+/g, ' ').trim() : body.join('\n').trim();
    } else if (rest) out[key] = scalar(rest);
    else {
      const k = lines.slice(i + 1, j).findIndex((x) => x.trim() && !/^\s*#/.test(x));
      out[key] = k < 0 ? '' : parseBlock(lines, i + 1 + k, j, indentOf(lines[i + 1 + k]));
    }
    i = j;
  }
  return out;
}

/**
 * The front matter of a document.
 *   -> {data: object, length: lines taken, keyLines: {key: 1-based line}} | null when there is none
 */
export function parseFrontMatter(lines) {
  const length = frontMatterLength(lines);
  if (!length) return null;
  const body = lines.slice(1, length - 1);
  const first = body.findIndex((l) => l.trim() && !/^\s*#/.test(l));
  const data = first < 0 ? {} : parseBlock(body, first, body.length, indentOf(body[first]));
  const keyLines = {};
  body.forEach((l, i) => { const m = /^([^\s#:][^:]*?)\s*:/.exec(l); if (m) keyLines[unquote(m[1])] = i + 2; });
  return { data: Array.isArray(data) ? {} : data, length, keyLines };
}

/** A value as one line of text for a table cell: lists joined, maps shown as `key: value`. */
export function showValue(v) {
  if (Array.isArray(v)) return v.map(showValue).join(', ');
  if (v && typeof v === 'object') return Object.entries(v).map(([k, x]) => `${k}: ${showValue(x)}`).join('; ');
  return String(v);
}
