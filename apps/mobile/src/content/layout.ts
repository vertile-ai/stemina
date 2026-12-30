// Content Markdown to reading structure for the phone (Doc.tsx): question stems split into setting, ask and parts,
// solutions into one part or one calculation per line, long lesson paragraphs into shorter ones. Pure string work, no
// DOM. Text is only moved, never reworded; when a rule is unsure it leaves the text as it is.

/** For each index of s, whether it is outside $…$ maths and brackets. */
function topLevel(s: string): boolean[] {
  const out: boolean[] = [];
  let math = false;
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '\\' && s[i + 1] === '$') {
      out.push(false, false);
      i++;
      continue;
    }
    if (ch === '$') {
      math = !math;
      out.push(false);
      continue;
    }
    // An opening bracket itself is still at the outer level; what follows it is not.
    out.push(!math && depth === 0);
    if (!math && '([{'.includes(ch)) depth++;
    if (!math && ')]}'.includes(ch)) depth = Math.max(0, depth - 1);
  }
  return out;
}

/** Visible words: maths counts as one word, Markdown marks as none. */
export const words = (s: string) => s.replace(/\$\$?[^$]*\$\$?/g, ' x ').replace(/[*_`#>|]/g, ' ').split(/\s+/).filter(Boolean).length;

/** Visible characters, roughly: maths without its commands and braces. */
const visible = (s: string) =>
  s.replace(/\$\$?([^$]*)\$\$?/g, (_, m: string) => m.replace(/\\[A-Za-z]+/g, '').replace(/[{}_^\\\s]/g, '')).replace(/\*\*/g, '').trim().length;

const ABBREV = /(?:^|[\s(])(?:e\.g|i\.e|vs|approx|Fig|fig|etc|St|Dr|Mr|Mrs|Ms|cf|al|no|No|s\.f|sig|eq|Eq|[A-Z])\.$/;

/** Where sentences start: the index after each sentence end (outside maths and brackets) and its spaces. */
export function sentenceStarts(s: string): number[] {
  const top = topLevel(s);
  const out: number[] = [];
  for (let i = 0; i < s.length; i++) {
    if (!top[i] || !'.?!'.includes(s[i])) continue;
    let j = i + 1;
    while (j < s.length && /["'”’*)]/.test(s[j])) j++;
    if (j >= s.length || !/\s/.test(s[j])) continue;
    let k = j;
    while (k < s.length && /\s/.test(s[k])) k++;
    if (k >= s.length || s.slice(j, k).includes('\n\n')) continue;
    // The next sentence opens with a capital, bold, maths, a quote or a digit.
    if (!/^(?:[A-Z"“'‘$\d]|\*\*)/.test(s.slice(k))) continue;
    // A unit after a number ("24 N.") ends a sentence; an initial does not.
    const before = s.slice(Math.max(0, i - 8), i + 1);
    if (s[i] === '.' && ABBREV.test(before) && !/\d\s?[A-Z]\.$/.test(before)) continue;
    out.push(k);
  }
  return out;
}

const splitAt = (s: string, at: number[]) => [0, ...at].map((a, i) => s.slice(a, at[i] ?? s.length).trim());

// ---------------------------------------------------------------------------------------------------------------------
// Question stems

const MARKS = /\s*\((\d+) marks?\)\s*$/;
const PART = /^(?:\*\*)?\(([a-h])\)(?:\*\*)?\s+/;
const VERB =
  /^(?:\*\*)?(?:Find|Calculate|Explain|Show|State|Determine|Describe|Which|What|How|Why|Give|Write|Suggest|Identify|Predict|Evaluate|Estimate|Sketch|Use|Deduce|Compare|Outline|Justify|Prove|Solve|Express|Name|List|Draw|Discuss|Simplify|Hence|Verify|Classify|Compute|Choose|Select|Complete|Convert|Derive|Analyse|Assess|Interpret|Define|Distinguish|Construct|Plot|Expand|Factorise|Differentiate|Integrate|Account|Carry out|Is|Are|Does|Do|Can|Will|Would|Should)\b/;
/** "Assuming no heat loss, calculate …": an opening phrase, then the instruction. */
const LATE_VERB = /^[^,.]{0,70}, (?:find|calculate|determine|estimate|show|state|explain|give|write|deduce|sketch|predict|describe)\b/;
const isAsk = (s: string) => /\?(?:\$|\*\*|\))*$/.test(s.trim()) || VERB.test(s.trim()) || LATE_VERB.test(s.trim());

export type StemPart = { shared: string } | { letter: string; text: string; marks: string | null };
export type StemLayout = { kind: 'plain'; text: string } | { kind: 'ask'; setting: string; ask: string } | { kind: 'parts'; blocks: StemPart[] };

/** `marksShown`: the screen shows the question's marks, so a single-part stem's trailing "(2 marks)" goes. */
export function stemLayout(stem: string, marksShown: boolean): StemLayout {
  const paras = stem.trim().split(/\n{2,}|\n(?=(?:\*\*)?\([a-h]\)\s)/);
  const parts = paras.map((p) => PART.exec(p));
  const letters = parts.filter(Boolean).map((m) => m![1]);
  if (letters.length >= 2 && letters.every((l, i) => l === 'abcdefgh'[i]))
    return {
      kind: 'parts',
      blocks: paras.map((p, i) => {
        const m = parts[i];
        if (!m) return { shared: p };
        const body = p.slice(m[0].length);
        const mk = MARKS.exec(body);
        return { letter: m[1], text: mk ? body.slice(0, mk.index) : body, marks: mk ? `${mk[1]} ${mk[1] === '1' ? 'mark' : 'marks'}` : null };
      }),
    };
  const text = marksShown ? stem.trim().replace(MARKS, '') : stem.trim();
  if (visible(text) <= 90) return { kind: 'plain', text };
  // The ask: the trailing run of questions and instructions in the last paragraph, with some setting before it.
  const cut = text.lastIndexOf('\n\n');
  const last = cut < 0 ? text : text.slice(cut + 2);
  const starts = sentenceStarts(last);
  const sentences = splitAt(last, starts);
  let k = sentences.length;
  while (k > 0 && isAsk(sentences[k - 1])) k--;
  if (k === sentences.length || (k === 0 && cut < 0)) return { kind: 'plain', text };
  const at = k === 0 ? 0 : starts[k - 1];
  return { kind: 'ask', setting: ((cut < 0 ? '' : text.slice(0, cut + 2)) + last.slice(0, at)).trim(), ask: last.slice(at) };
}

// ---------------------------------------------------------------------------------------------------------------------
// Worked solutions

/** "(a) … (b) …" in one paragraph becomes one paragraph per part; a chain of 3+ calculations joined by "; " one line each. */
export function solutionLayout(md: string): string {
  return md
    .split(/\n{2,}/)
    .flatMap((p) => {
      const first = PART.exec(p);
      if (!first) return [p];
      const top = topLevel(p);
      const at: number[] = [];
      let next = first[1].charCodeAt(0) + 1;
      for (let i = 1; i < p.length; i++) {
        const m = top[i] && /\s/.test(p[i - 1]) && PART.exec(p.slice(i));
        if (m && m[1].charCodeAt(0) === next) {
          at.push(i);
          next++;
        }
      }
      return splitAt(p, at);
    })
    .map(chain)
    .join('\n\n');
}

function chain(p: string): string {
  if (/^\s*(?:[-*+|#>]|\d+\.)/.test(p)) return p;
  const top = topLevel(p);
  const at: number[] = [];
  for (let i = 0; i < p.length - 1; i++) if (top[i] && p[i] === ';' && p[i + 1] === ' ') at.push(i);
  if (at.length < 2) return p;
  const pieces = [0, ...at.map((a) => a + 2)].map((a, i) => p.slice(a, at[i] ?? p.length).trim());
  if (!pieces.every((x) => /[=≈]/.test(x))) return p;
  return pieces.join('  \n');
}

// ---------------------------------------------------------------------------------------------------------------------
// Lesson paragraphs

const NEW_IDEA = /^(?:\*\*|For example|For instance|However|So\b|If\b|When\b|In contrast|By contrast|Instead|Similarly|Unlike|In practice|In general|Note|Remember|Because|Since|Once|To\b|At\b|In a\b|In an\b|For a\b|For an\b|For\b)/;
const REFERS = /^(?:It|Its|This|These|That|Those|They|Them|Their|Such|Here|Both|Each|Then|Also|Thus|Hence|Therefore|He|She|The result|The same|Doing so|Otherwise)\b/;

/** A pronoun, "therefore" or "the same way" in a sentence's first words also points back ("If it reaches …"). */
const BACK = /^(?:\S+\s+){0,2}?(?:it|they|them|this|these|those|therefore|thus)\b|^(?:\S+\s+){0,5}?the same way\b|^\S+ (?:does|do|did|is|are|was|were|can) not,/i;

/** Score of a cut before sentence `s`: a new idea is a good place, a sentence pointing back or a run of questions a bad one. */
function startScore(s: string): number {
  const first = s.slice(0, sentenceStarts(s)[0] ?? s.length).trim();
  if (REFERS.test(s) || BACK.test(s.replace(/\s*\([^)]*\)/g, '')) || /\?(?:\$|\*\*|\))*$/.test(first)) return -10;
  return NEW_IDEA.test(s) ? 3 : 0;
}

/** A long paragraph of plain prose: not a list, table, heading, quote or display maths. */
const isProse = (p: string) => !/^\s*(?:[-*+|#>]\s|\d+[.)]\s|\$\$|```|\|)/m.test(p);

/** Paragraphs over 45 words with 3+ sentences become two or three at a sentence end. */
export function paragraphLayout(md: string): string {
  return md
    .split(/\n{2,}/)
    .map((p) => {
      if (!isProse(p) || words(p) <= 45) return p;
      const starts = sentenceStarts(p);
      if (starts.length < 2) return p;
      const n = words(p);
      const pieces = n > 100 && starts.length >= 3 ? 3 : 2;
      const sizes = (at: number[]) => splitAt(p, at).map(words);
      let best: { at: number[]; score: number } | null = null;
      const consider = (at: number[]) => {
        const w = sizes(at);
        if (w.some((x) => x < 6)) return;
        const s = at.reduce((a, i) => a + startScore(p.slice(i)), 0);
        if (s < 0) return;
        const score = s - (Math.max(...w) - Math.min(...w)) / (n / pieces) * 4;
        if (!best || score > best.score) best = { at, score };
      };
      if (pieces === 2) for (const a of starts) consider([a]);
      else for (let i = 0; i < starts.length; i++) for (let j = i + 1; j < starts.length; j++) consider([starts[i], starts[j]]);
      const b = best as { at: number[]; score: number } | null;
      return b ? splitAt(p, b.at).join('\n\n') : p;
    })
    .join('\n\n');
}
