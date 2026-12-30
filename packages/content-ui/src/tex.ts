// Model output (Mina) often writes maths without $ delimiters (`E = \frac{1}{2}mv^2`, `\ce{N2 + 3H2 -> 2NH3}`) or with
// \( … \) / \[ … \]. wrapBareTex turns those into the $…$ / $$…$$ that Rich renders; text already in $…$, code and
// prose without backslash commands come back unchanged. Pure string code, so server tests can import it.

const CMD = /\\[A-Za-z]+/;
// Existing maths and code, left as they are.
const PROTECTED = /(```[\s\S]*?```|`[^`\n]*`|\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/;
// A list, heading or quote marker at the start of a line stays outside the maths.
const BLOCK_PREFIX = /^\s*(?:(?:[-*+>]|#{1,6}|\d+[.)])\s+)*/;
const TRAILING_PUNCT = /[.,;:!?]+$/;
// Markdown syntax (tables, emphasis, code, maths) and dashes used as prose punctuation never join a run.
const NOT_MATH = /[|*`$—]/;
const OPERATOR = /[\d^_=+−×·/<>≤≥≈→⇌]/;

type Token = { text: string; start: number; end: number };

const isTex = (t: string) => CMD.test(t) && !NOT_MATH.test(t);

// Symbols, numbers and short algebra (`=`, `2x`, `mv^2`, `(x+1)`) that sit between or beside TeX; not words like "is".
function isConnector(t: string) {
  if (NOT_MATH.test(t)) return false;
  const s = t.replace(TRAILING_PUNCT, '');
  return s !== '' && (!/[A-Za-z]{2,}/.test(s) || OPERATOR.test(s));
}

// Whitespace-separated tokens, but a space inside braces (`\ce{N2 + 3H2}`) does not split.
function tokens(s: string, from: number): Token[] {
  const out: Token[] = [];
  let depth = 0;
  let start = -1;
  for (let i = from; i < s.length; i++) {
    const c = s[i];
    if (depth === 0 && /\s/.test(c)) {
      if (start >= 0) out.push({ text: s.slice(start, i), start, end: i });
      start = -1;
      continue;
    }
    if (start < 0) start = i;
    if (c === '\\') i++; // \{ \} \\ do not change the depth
    else if (c === '{') depth++;
    else if (c === '}' && depth > 0) depth--;
  }
  if (start >= 0) out.push({ text: s.slice(start), start, end: s.length });
  return out;
}

function wrapLine(line: string): string {
  const toks = tokens(line, BLOCK_PREFIX.exec(line)![0].length);
  const runs: [number, number][] = [];
  let last = -1;
  for (let i = 0; i < toks.length; i++) {
    if (!isTex(toks[i].text)) continue;
    let a = i;
    while (a - 1 > last && isConnector(toks[a - 1].text) && !TRAILING_PUNCT.test(toks[a - 1].text)) a--;
    let b = i;
    while (!TRAILING_PUNCT.test(toks[b].text) && b + 1 < toks.length && (isTex(toks[b + 1].text) || isConnector(toks[b + 1].text))) b++;
    const end = toks[b].end - (TRAILING_PUNCT.exec(toks[b].text)?.[0].length ?? 0);
    runs.push([toks[a].start, end]);
    last = i = b;
  }
  for (const [s, e] of runs.reverse()) line = `${line.slice(0, s)}$${line.slice(s, e)}$${line.slice(e)}`;
  return line;
}

export function wrapBareTex(md: string): string {
  const text = md
    .replace(/(?<!\\)\\\(([\s\S]+?)\\\)/g, (_, x: string) => `$${x.trim()}$`)
    .replace(/(?<!\\)\\\[([\s\S]+?)\\\]/g, (_, x: string) => `$$${x.trim()}$$`);
  if (!CMD.test(text)) return text;
  return text
    .split(PROTECTED)
    .map((part, i) => (i % 2 ? part : part.split('\n').map(wrapLine).join('\n')))
    .join('');
}
