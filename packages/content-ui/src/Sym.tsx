import { Fragment, type ReactNode } from 'react';

// Plain-text content names and titles may carry light science notation: `K_c`, `CO_2`, `x^2`, `Fe^{3+}`, `SO_4^{2-}`,
// `e^(−2x)`, `10^-3`. <Sym> renders those as <sub>/<sup> in the surrounding font, as the boards do (K<sub>c</sub>).
// <Rich> applies the same notation to the plain text around its Markdown and KaTeX (symHtml).
const SUB = String.raw`\{[^}]*\}|[A-Za-z0-9]+`;
// An ion charge (`3+`, `-`) only when nothing follows it; otherwise a signed number, a signed word or a bracketed group.
const SUP = String.raw`\{[^}]*\}|\([^()]*\)|[0-9]*[+\-−](?![0-9A-Za-z.(])|[−-]?[0-9]+(?:\.[0-9]+)?|[−-]?[A-Za-z]+`;
const BODY = String.raw`([A-Za-z0-9)\]])(?:_(${SUB}))?(?:\^(${SUP}))?`;
const TOKEN = new RegExp(BODY, 'g');
/** One notation token at the start of a string, for Rich's Markdown tokenizer. */
export const SYM_START = new RegExp(`^${BODY}`);
export const strip = (s: string) => (s.startsWith('{') || s.startsWith('(') ? s.slice(1, -1) : s);

export function Sym({ children }: { children: string }) {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of children.matchAll(TOKEN)) {
    if (!m[2] && !m[3]) continue;
    const at = m.index ?? 0;
    out.push(children.slice(last, at + 1));
    if (m[2]) out.push(<sub key={`b${at}`}>{strip(m[2])}</sub>);
    if (m[3]) out.push(<sup key={`p${at}`}>{strip(m[3])}</sup>);
    last = at + m[0].length;
  }
  if (!out.length) return children;
  out.push(children.slice(last));
  return <Fragment>{out}</Fragment>;
}
