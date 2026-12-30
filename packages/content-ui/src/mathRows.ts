// Where long maths breaks on a phone. KaTeX cuts a formula into unbreakable boxes (.katex-base) after each top-level
// relation, binary operator and \allowbreak, and the browser fills lines with them greedily, so a line could break
// inside "a^m/a^n = a^{m-n}" while the comma before it was free. Here, at render time, with no measuring:
//   1. statementBreaks lets KaTeX break after a depth-0 \quad / \qquad (between statements) and after a spaced comma
//      in brackets (between a vector's components);
//   2. groupMathRows moves each relation to the start of the next box (a line never ends in "=") and nests the boxes in
//      groups: statement > relation part > term (a bracket-balanced run, nested by depth) > box. rich.css makes each group a wrapping
//      flex row no wider than its container, so a group only breaks when it alone does not fit, outermost first.
//   3. Display maths of two or more equations (each a left side and a depth-0 relation) is marked katex-rows: on a phone
//      rich.css lays it out one equation per row, aligned at the first relation, with the separators between hidden.

const CMD = /\\(?:[A-Za-z]+|.)/y;

// A comma and the space after it; "10,000" has none.
const COMMA = /,(?:\s|\\[ ,;:])+/y;

/** At brace depth 0 (outside \left…\right and environments), "\quad" and a spaced comma in brackets get "\allowbreak". */
export function statementBreaks(tex: string): string {
  let out = '';
  let depth = 0;
  let round = 0;
  for (let i = 0; i < tex.length; ) {
    const ch = tex[i];
    COMMA.lastIndex = i;
    const comma = depth === 0 && round > 0 && ch === ',' ? COMMA.exec(tex)?.[0] : undefined;
    if (comma) {
      out += `${comma}\\allowbreak `;
      i += comma.length;
      continue;
    }
    if (depth === 0) round += ch === '(' || ch === '[' ? 1 : ch === ')' || ch === ']' ? -1 : 0;
    if (ch === '\\') {
      CMD.lastIndex = i;
      const cmd = CMD.exec(tex)?.[0] ?? '\\';
      out += cmd;
      i += cmd.length;
      if (cmd === '\\left' || cmd === '\\begin') depth++;
      else if (cmd === '\\right' || cmd === '\\end') depth--;
      else if ((cmd === '\\quad' || cmd === '\\qquad') && depth === 0 && !/^\s*\\allowbreak\b/.test(tex.slice(i, i + 16))) out += '\\allowbreak';
      continue;
    }
    if (ch === '{') depth++;
    else if (ch === '}') depth--;
    out += ch;
    i++;
  }
  return out;
}

const HTML_OPEN = '<span class="katex-html" aria-hidden="true">';
const DISPLAY_OPEN = '<span class="katex-display"><span class="katex">';
const TAG = /<span\b|<\/span>/g;

/** End (exclusive) of the span element opening at `at`. */
function spanEnd(html: string, at: number): number {
  TAG.lastIndex = at;
  let depth = 0;
  for (let m = TAG.exec(html); m; m = TAG.exec(html)) if ((depth += m[0] === '</span>' ? -1 : 1) === 0) return TAG.lastIndex;
  return -1;
}

/** The child spans of an element's inner HTML; null if anything else is there. */
function children(inner: string): string[] | null {
  const out: string[] = [];
  for (let i = 0; i < inner.length; ) {
    if (!inner.startsWith('<span', i)) return null;
    const end = spanEnd(inner, i);
    if (end < 0) return null;
    out.push(inner.slice(i, end));
    i = end;
  }
  return out;
}

interface Atom {
  html: string;
  cls: string[];
}
interface Box {
  strut: string;
  atoms: Atom[];
}

const atom = (html: string): Atom => ({ html, cls: /^<span class="([^"]*)"/.exec(html)?.[1].split(' ') ?? [] });
const isSpace = (a: Atom) => a.cls.includes('mspace');
const lastInk = (b: Box) => b.atoms.findLastIndex((a) => !isSpace(a));
// KaTeX merges adjacent brackets into one span: ")]" is one mclose.
const brackets = (a: Atom) => Math.max(1, a.html.replace(/<[^>]*>|\u200b/g, '').length);
const em = (s: string, prop: string) => Number(new RegExp(`${prop}:(-?[\\d.]+)em`).exec(s)?.[1] ?? 0);

/** One strut tall and deep enough for two boxes' contents. */
function mergeStruts(a: string, b: string): string {
  const dims = (s: string) => {
    const d = -em(s, 'vertical-align');
    return [em(s, 'height') - d, d];
  };
  const [ha, da] = dims(a);
  const [hb, db] = dims(b);
  const h = Math.max(ha, hb);
  const d = Math.max(da, db);
  return `<span class="katex-strut" style="height:${+(h + d).toFixed(4)}em;${d ? `vertical-align:${-d.toFixed(4)}em;` : ''}"></span>`;
}

function group(items: string[]): string {
  return items.length === 1 ? items[0] : `<span class="katex-group">${items.join('')}</span>`;
}

/** The boxes of one .katex-html, regrouped; null when there is nothing to group. */
function regroup(inner: string, display: boolean): { html: string; gap: number; rows: boolean } | null {
  const kids = children(inner);
  if (!kids || kids.length < 2 || !kids.every((k) => k.startsWith('<span class="katex-base">'))) return null;
  let boxes: Box[] = [];
  for (const k of kids) {
    const parts = children(k.slice('<span class="katex-base">'.length, -'</span>'.length));
    if (!parts?.[0]?.startsWith('<span class="katex-strut"')) return null;
    boxes.push({ strut: parts[0], atoms: parts.slice(1).map(atom) });
  }
  // A relation (with its glue) starts the next box instead of ending this one.
  for (let i = 0; i < boxes.length - 1; i++) {
    const b = boxes[i];
    const at = lastInk(b);
    if (at < 0 || !b.atoms[at].cls.includes('mrel')) continue;
    const next = boxes[i + 1];
    // A box left with nothing but space goes along whole.
    next.atoms.unshift(...b.atoms.splice(b.atoms.slice(0, at).some((a) => !isSpace(a)) ? at : 0));
    next.strut = mergeStruts(b.strut, next.strut);
  }
  boxes = boxes.filter((b) => b.atoms.length);
  // Bracket depth before each box.
  const depth: number[] = [];
  let d = 0;
  for (const b of boxes) {
    depth.push(d);
    for (const a of b.atoms) d = Math.max(0, d + (a.cls[0] === 'mopen' ? brackets(a) : a.cls[0] === 'mclose' ? -brackets(a) : 0));
  }
  depth.push(d);
  // Statement ends: the box ends in \allowbreak (after a \quad) at depth 0. Its trailing space becomes the row's gap.
  let gap = 0;
  const ends = boxes.map((b, i) => {
    const at = lastInk(b);
    const tail = b.atoms.slice(at + 1);
    if (at < 0 || i === boxes.length - 1 || depth[i + 1] !== 0 || !tail.some((a) => a.cls.includes('allowbreak'))) return false;
    const width = tail.reduce((s, a) => s + em(a.html, 'margin-right'), 0);
    if (!gap) gap = width;
    b.atoms = [...b.atoms.slice(0, at + 1), ...tail.filter((a) => a.cls.includes('allowbreak'))];
    return true;
  });
  const statements: number[][][] = [];
  boxes.forEach((b, i) => {
    const first = b.atoms.find((a) => !isSpace(a));
    // "so" (⇒, ⟹, ∴) opens a new statement, so the line turns there before any "=".
    const so = depth[i] === 0 && !!first?.cls.includes('mrel') && /^[⇒⟹∴]/.test(first.html.replace(/<[^>]*>|\u200b/g, ''));
    if (i === 0 || ends[i - 1] || so) statements.push([[i]]);
    else if (depth[i] === 0 && first?.cls.includes('mrel')) statements[statements.length - 1].push([i]);
    else statements[statements.length - 1].at(-1)!.push(i);
  });
  // Rows: every statement is "left side, relation, …", and no relation is an arrow (a chemical equation keeps its line).
  const ink = (i: number) => boxes[i].atoms.find((a) => !isSpace(a));
  const rows =
    display &&
    statements.length > 1 &&
    statements.every((s) => s.length > 1 && !ink(s[0][0])?.cls.includes('mrel') && s.slice(1).every((p) => !ink(p[0])!.html.includes('x-arrow')));
  if (rows)
    statements.forEach((s, n) => {
      // The comma or semicolon after a statement, and the closing full stop or comma, go (rich.css hides .katex-sep).
      const b = boxes[s.at(-1)!.at(-1)!];
      const a = b.atoms[lastInk(b)];
      const text = a.html.replace(/<[^>]*>|\u200b/g, '');
      const ch = text.at(-1);
      if (ch !== ',' && ch !== (n < statements.length - 1 ? ';' : '.')) return;
      if (text.length === 1) a.html = a.html.replace('<span class="', '<span class="katex-sep ');
      // KaTeX keeps a number's full stop in its span: "1.".
      else if (a.html.endsWith(`${ch}</span>`)) a.html = `${a.html.slice(0, -8)}<span class="katex-sep">${ch}</span></span>`;
    });
  const html = boxes.map((b) => `<span class="katex-base">${b.strut}${b.atoms.map((a) => a.html).join('')}</span>`);
  // Terms: runs that start at bracket depth `level`, cut after commas first; inside a run, the next level down.
  const comma = boxes.map((b, i) => !ends[i] && depth[i + 1] > 0 && b.atoms.slice(lastInk(b) + 1).some((a) => a.cls.includes('allowbreak')));
  const nest = (run: number[], level: number): string => {
    if (run.length === 1) return html[run[0]];
    const cut = (starts: (i: number) => boolean) => {
      const runs: number[][] = [];
      for (const i of run) if (!runs.length || (depth[i] <= level && starts(i))) runs.push([i]);
      else runs[runs.length - 1].push(i);
      return runs;
    };
    const parts = cut((i) => comma[i - 1]);
    if (parts.length > 1) return group(parts.map((r) => nest(r, level)));
    const runs = cut(() => true);
    return runs.length === 1 ? nest(run, level + 1) : group(runs.map((r) => nest(r, level + 1)));
  };
  // In rows the relation parts sit together after the left side (.katex-rhs, display: contents elsewhere).
  const root = statements.map((s) =>
    rows ? `<span class="katex-group">${nest(s[0], 0)}<span class="katex-rhs">${s.slice(1).map((p) => nest(p, 0)).join('')}</span></span>` : group(s.map((p) => nest(p, 0))),
  );
  // A lone group is the root itself.
  const out = root.length === 1 && root[0].startsWith('<span class="katex-group">') ? root[0].slice('<span class="katex-group">'.length, -'</span>'.length) : root.join('');
  return { html: out, gap: root.length > 1 ? gap : 0, rows };
}

/** Every multi-box .katex-html in rendered HTML regrouped (class katex-flow); single-box maths unchanged. */
export function groupMathRows(html: string): string {
  let out = '';
  let from = 0;
  for (let s = html.indexOf(HTML_OPEN); s >= 0; s = html.indexOf(HTML_OPEN, from)) {
    const end = spanEnd(html, s);
    if (end < 0) break;
    const k = html.lastIndexOf('<span class="katex">', s);
    const g = regroup(html.slice(s + HTML_OPEN.length, end - '</span>'.length), html.startsWith(DISPLAY_OPEN, k - DISPLAY_OPEN.length + 20));
    out += html.slice(from, s);
    out += g
      ? `<span class="katex-html katex-flow${g.rows ? ' katex-rows' : ''}" aria-hidden="true"${g.gap ? ` style="--statement-gap:${+g.gap.toFixed(4)}em"` : ''}>${g.html}</span>`
      : html.slice(s, end);
    from = end;
  }
  return out + html.slice(from);
}
