// Text in the app's faces: the look's display face for titles and big numbers (`display`: Lilita One on island and
// christmas, Unbounded on dark and light), Geist for everything else. Display `size` is written for Unbounded; the
// narrower Lilita One is drawn 1.3x as large.
// <Sym> renders light science notation (K_c, CO_2, Fe^{3+}) as nested Text, as content-ui's Sym does on the web.
import type { ReactNode } from 'react';
import { Text, type TextProps } from 'react-native';
import type { Colors } from '../tokens';
import { font, useTheme } from './theme';

export type Weight = 'regular' | 'medium' | 'semibold' | 'bold';
export type TxtProps = TextProps & { size?: number; weight?: Weight; color?: keyof Colors; display?: boolean; lineHeight?: number };

export function Txt({ size = 16, weight = 'regular', color = 'ink', display, lineHeight, style, ...rest }: TxtProps) {
  const { c, display: face, displayScale } = useTheme();
  const px = display && displayScale === 1 ? Math.round(size * 1.3) : size;
  return (
    <Text
      // Body text follows Dynamic Type all the way; display type (titles, big numbers) is already large, so it stops at 1.3×.
      maxFontSizeMultiplier={display ? 1.3 : 0}
      {...rest}
      style={[
        {
          fontFamily: display ? face : font[weight],
          fontSize: px,
          lineHeight: lineHeight ?? Math.round(px * (display ? 1.2 : 1.4)),
          letterSpacing: display && displayScale !== 1 ? -0.03 * px : 0,
          color: c[color],
        },
        style,
      ]}
    />
  );
}

// Same notation as packages/content-ui/src/Sym.tsx.
const SUB = String.raw`\{[^}]*\}|[A-Za-z0-9]+`;
const SUP = String.raw`\{[^}]*\}|\([^()]*\)|[0-9]*[+\-−](?![0-9A-Za-z.(])|[−-]?[0-9]+(?:\.[0-9]+)?|[−-]?[A-Za-z]+`;
const TOKEN = new RegExp(String.raw`([A-Za-z0-9)\]])(?:_(${SUB}))?(?:\^(${SUP}))?`, 'g');
const strip = (s: string) => (s.startsWith('{') || s.startsWith('(') ? s.slice(1, -1) : s);
const SUPER: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '+': '⁺', '-': '⁻', '−': '⁻', '(': '⁽', ')': '⁾', n: 'ⁿ', x: 'ˣ' };
const SUBS: Record<string, string> = { '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉', '+': '₊', '-': '₋', '−': '₋', a: 'ₐ', e: 'ₑ', o: 'ₒ', x: 'ₓ', h: 'ₕ', k: 'ₖ', l: 'ₗ', m: 'ₘ', n: 'ₙ', p: 'ₚ', s: 'ₛ', t: 'ₜ', i: 'ᵢ', r: 'ᵣ', u: 'ᵤ', v: 'ᵥ' };
const map = (s: string, table: Record<string, string>) => ([...s].every((ch) => table[ch]) ? [...s].map((ch) => table[ch]).join('') : null);

/** Light notation as text: subscripts and superscripts become Unicode where every character has a form, else a
 *  smaller nested run. Use inside a Txt or on its own (it takes Txt's props). */
export function Sym({ children, ...props }: Omit<TxtProps, 'children'> & { children: string }) {
  const size = props.size ?? 16;
  const parts: ReactNode[] = [];
  let last = 0;
  for (const m of children.matchAll(TOKEN)) {
    if (!m[2] && !m[3]) continue;
    const at = m.index ?? 0;
    parts.push(children.slice(last, at + 1));
    if (m[2]) {
      const s = strip(m[2]);
      parts.push(map(s, SUBS) ?? <Txt key={`b${at}`} size={Math.round(size * 0.72)} weight={props.weight} color={props.color}>{s}</Txt>);
    }
    if (m[3]) {
      const s = strip(m[3]);
      parts.push(map(s, SUPER) ?? <Txt key={`p${at}`} size={Math.round(size * 0.72)} weight={props.weight} color={props.color}>{s}</Txt>);
    }
    last = at + m[0].length;
  }
  parts.push(children.slice(last));
  return <Txt {...props}>{parts}</Txt>;
}

/** Plain text for short content strings (reasons, notes). Text with TeX keeps its words: `$K_c$` reads as Kc. Long
 *  content with maths goes through the DOM renderer (src/content). */
export function Note({ text, ...props }: Omit<TxtProps, 'children'> & { text: string }) {
  const plain = text
    .replace(/\*\*/g, '')
    .replace(/\\(?:text|mathrm|mathbf)\{([^}]*)\}/g, '$1')
    .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '$1/$2')
    .replace(/\\(?:left|right|,|;|!)/g, '')
    .replace(/\\times/g, '×')
    .replace(/\\cdot/g, '·')
    .replace(/\\rightarrow|\\to/g, '→')
    .replace(/\\rightleftharpoons/g, '⇌')
    .replace(/\\[A-Za-z]+/g, '')
    .replace(/\$/g, '');
  return <Sym {...props}>{plain}</Sym>;
}
