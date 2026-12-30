// Renders lesson and question text: Markdown with KaTeX maths ($…$, $$…$$) and mhchem (\ce{…}).
// Raw HTML in the source is escaped and shown as text (except the bare <sub> and <span class="chem"> tags that
// apps/web plainChem adds), Markdown images show only their alt text (nothing loads from a URL), and only http(s),
// mailto, relative and # links become links: Mina's answers are model output rendered through this component.
// Bare TeX in model output (no $, or \( … \) / \[ … \]) is wrapped in $…$ first by ./tex.ts.
import 'katex/contrib/mhchem';
import 'katex/dist/katex.min.css';
import { Marked, type Tokens } from 'marked';
import markedKatex from 'marked-katex-extension';
import { useMemo } from 'react';
import { breakableTex } from './ce';
import { cx } from './cx';
import { groupMathRows, statementBreaks } from './mathRows';
import { Sym, SYM_START, strip } from './Sym';
import { wrapBareTex } from './tex';
import { keepTogether, UNIT_AFTER } from './together';
import './rich.css';

const KATEX = { throwOnError: false, nonStandard: true };

// Chemical equations may wrap after a + or an arrow (./ce.ts), statements after a \quad; ./mathRows.ts and rich.css
// decide which of those breaks a line takes.
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const SAFE_TAG = /^(<\/?sub>|<span class="chem">|<\/span>)$/;

// Outside maths, Rich text may still use <Sym>'s plain notation (`K_c`, `v_max`, `e^(−2x)`); render it the same way.
const sym = {
  name: 'sym',
  level: 'inline' as const,
  start: (src: string) => src.match(/[A-Za-z0-9)\]](?=[_^])/)?.index,
  tokenizer(src: string) {
    const m = SYM_START.exec(src);
    if (!m || (!m[2] && !m[3])) return undefined;
    return { type: 'sym', raw: m[0], base: m[1], sub: m[2] && strip(m[2]), sup: m[3] && strip(m[3]) };
  },
  renderer: (t: Tokens.Generic) => `${esc(t.base)}${t.sub ? `<sub>${esc(t.sub)}</sub>` : ''}${t.sup ? `<sup>${esc(t.sup)}</sup>` : ''}`,
};

const md = new Marked({ gfm: true, breaks: false })
  .use(markedKatex(KATEX))
  .use({ extensions: [sym] })
  .use({
    renderer: {
      html: ({ text }) => (SAFE_TAG.test(text) ? text : esc(text)),
      image: ({ text }) => esc(text),
      link(t) {
        return /^(https?:|mailto:|\/|#)/i.test(t.href) ? false : this.parser.parseInline(t.tokens);
      },
    },
  })
  .use({
    walkTokens: (t) => {
      if (t.type === 'inlineKatex' || t.type === 'blockKatex') (t as Tokens.Generic).text = statementBreaks(breakableTex((t as Tokens.Generic).text));
    },
  });

const KATEX_OPEN = '<span class="katex">';
const CLOSE3 = '</span></span></span>';
// After the maths: a unit (./together.ts), a "-axis"-style suffix and/or closing punctuation. Before it: an opening bracket.
const PUNCT = /^(?:[-–][A-Za-z]+)?[.,;:!?)]*/;
const OPEN = /[([]$/;
const FIRST_BOX = /<span class="katex-html" aria-hidden="true"><span class="katex-base"><span class="katex-strut"[^>]*><\/span>/;

/**
 * A unit or a full stop after inline maths ("… $v = 14\ \text{m s}^{-1}$.") must not start the next line, nor a bracket before
 * it end one. Browsers may break between KaTeX's boxes and the text around them, whatever the white-space, so the
 * punctuation is copied into the last (or first) box (nowrap) and kept as visually hidden text for screen readers
 * (KaTeX's boxes are aria-hidden; they read the MathML).
 */
function gluePunctuation(html: string): string {
  let out = '';
  let from = 0;
  const tag = /<span\b|<\/span>/g;
  for (let s = html.indexOf(KATEX_OPEN); s >= 0; s = html.indexOf(KATEX_OPEN, from)) {
    tag.lastIndex = s;
    let depth = 0;
    let m: RegExpExecArray | null;
    while ((m = tag.exec(html))) if ((depth += m[0] === '</span>' ? -1 : 1) === 0) break;
    if (!m) break;
    const end = tag.lastIndex;
    let before = html.slice(from, s);
    let k = html.slice(s, end);
    const o = OPEN.exec(before);
    const b = o && FIRST_BOX.exec(k);
    if (o && b) {
      const at = b.index + b[0].length;
      k = `${k.slice(0, at)}<span class="katex-punct">${o[0]}</span>${k.slice(at)}`;
      before = `${before.slice(0, -1)}<span class="katex-punct-sr">${o[0]}</span>`;
    }
    const after = html.slice(end, end + 48);
    const unit = UNIT_AFTER.exec(after)?.[0] ?? '';
    const p = unit + PUNCT.exec(after.slice(unit.length))![0];
    // The katex span ends by closing its last box, .katex-html, then itself.
    if (p && k.endsWith(CLOSE3)) {
      out += `${before}${k.slice(0, -CLOSE3.length)}<span class="katex-punct">${p.replace(/^ /, '\u00a0')}</span>${CLOSE3}<span class="katex-punct-sr">${p}</span>`;
      from = end + p.length;
    } else {
      out += before + k;
      from = end;
    }
  }
  return out + html.slice(from);
}

const CELL = /<(td|th)([^>]*)>([\s\S]*?)<\/\1>/g;
const MATHML = /<span class="katex-mathml">[\s\S]*?<\/math><\/span>/g;

/** Table cells holding a phrase or a sentence (more than 20 visible characters) get the `prose` class: rich.css keeps
 *  them readable on a phone (the table scrolls instead) while short cells keep their natural width. */
function markProseCells(html: string): string {
  return html.replace(CELL, (all, tag: string, attrs: string, body: string) =>
    body.replace(MATHML, '').replace(/<[^>]+>/g, '').trim().length > 20 ? `<${tag}${attrs} class="prose">${body}</${tag}>` : all,
  );
}

export function Rich({ text, inline, className }: { text: string; inline?: boolean; className?: string }) {
  const html = useMemo(() => {
    const src = wrapBareTex(text);
    const out = (inline ? md.parseInline(src) : md.parse(src)) as string;
    return groupMathRows(gluePunctuation(markProseCells(keepTogether(out))));
  }, [text, inline]);
  return inline ? (
    <span className={cx('rich', className)} dangerouslySetInnerHTML={{ __html: html }} />
  ) : (
    <div className={cx('rich', className)} dangerouslySetInnerHTML={{ __html: html }} />
  );
}

/** A short line that is usually plain text with K_c notation (<Sym>) but may quote content Markdown + KaTeX: a marking
 *  step ("$v = u + at$"), a diagnosis note or Mina's reply built from a "why this option is wrong" line. */
export const Note = ({ text }: { text: string }) => (text.includes('$') || text.includes('**') || /\\[A-Za-z]/.test(text) ? <Rich text={text} inline /> : <Sym>{keepTogether(text)}</Sym>);
