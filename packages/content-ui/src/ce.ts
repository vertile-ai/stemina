// Long chemical equations on a phone. KaTeX only wraps maths after a top-level operator or relation, and one \ce{…}
// is a single group, so "\ce{3CH3CH2OH + Cr2O7^2- + 8H+ -> …}" never wraps and runs out of its card. breakableTex
// rewrites each \ce{…} as one \ce{…} per species joined by plain + and \mathrel arrows: it renders the same, and KaTeX
// can break the line after any + or arrow (display maths too, with rich.css).

const ARROW = /^(?:<=>>|<<=>|<=>|<-->|<->|->|<-)(?:\[[^\]]*\]){0,2}$/;

/** Space-separated tokens of s at bracket depth 0 ({…}, […], (…) stay whole); null when brackets do not balance. */
function topTokens(s: string): string[] | null {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of s) {
    if ('{[('.includes(ch)) depth++;
    else if ('}])'.includes(ch)) depth--;
    if (depth < 0) return null;
    if (/\s/.test(ch) && depth === 0) {
      if (cur) out.push(cur);
      cur = '';
    } else cur += ch;
  }
  if (depth !== 0) return null;
  if (cur) out.push(cur);
  return out;
}

/** "\ce{A + B -> C}" → "\ce{A}+\ce{B}\mathrel{\ce{->}}\ce{C}"; anything else (or a \ce with nothing to break at) unchanged. */
export function breakableCe(tex: string): string {
  const m = /^\s*\\ce\{([\s\S]*)\}\s*$/.exec(tex);
  if (!m) return tex;
  const tokens = topTokens(m[1]);
  // The outer braces must be the \ce's own: "\ce{A} + \ce{B}" also matches the pattern above.
  if (!tokens || topTokens(`{${m[1]}}`)?.length !== 1 || /\\ce\b/.test(m[1])) return tex;
  const parts: string[] = [];
  let species: string[] = [];
  const flush = () => {
    if (species.length) parts.push(`\\ce{${species.join(' ')}}`);
    species = [];
  };
  let breaks = 0;
  for (const t of tokens) {
    if (t === '+' && species.length) {
      flush();
      parts.push('+');
      breaks++;
    } else if (ARROW.test(t) && species.length) {
      flush();
      parts.push(`\\mathrel{\\ce{${t}}}`);
      breaks++;
    } else species.push(t);
  }
  flush();
  return breaks ? parts.join(' ') : tex;
}

/** Every \ce{…} in a TeX expression made breakable (breakableCe); the rest of the expression unchanged. */
export function breakableTex(tex: string): string {
  let out = '';
  let i = 0;
  for (let at = tex.indexOf('\\ce{'); at !== -1; at = tex.indexOf('\\ce{', i)) {
    let depth = 0;
    let end = -1;
    for (let j = at + 3; j < tex.length; j++) {
      if (tex[j] === '\\') j++;
      else if (tex[j] === '{') depth++;
      else if (tex[j] === '}' && --depth === 0) {
        end = j;
        break;
      }
    }
    if (end === -1) return tex;
    out += tex.slice(i, at) + breakableCe(tex.slice(at, end + 1));
    i = end + 1;
  }
  return out + tex.slice(i);
}
