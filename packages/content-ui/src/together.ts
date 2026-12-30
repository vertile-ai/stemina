// Line-break rules for the prose around maths in <Rich> and <Note>: what must never be split across lines gets a
// no-break space. Pure string code, so server tests can import it.

const NBSP = '\u00a0';

// A unit symbol: SI prefix + unit, or a few unprefixed ones, with an optional power, as a whole token ("C=C", "K⁺" and
// "s.f." are not units). "A" (ampere) only when no word follows, so the article never counts.
const PREFIXED = String.raw`[pnµμmcdkMGT]?(?:mol|Hz|Pa|eV|Wb|Ω|J|W|N|V|C|K|L|T|F|M|g|m|s)`;
const PLAIN = String.raw`atm|bar|rad|dB|min|ppm|Bq|Gy|Sv|°C|h|A(?![ \u00a0][a-z])`;
const UNIT = String.raw`(?:${PREFIXED}|${PLAIN})(?:⁻?[¹²³⁴])?(?![\p{L}\p{N}_=⁺⁻]|\.\p{L})`;
/** A unit or a run of them ("kg m s⁻¹") at the start of a string, after a space: Rich glues it to the maths
 *  before it. Not "min" alone, which after maths is more often "minimum" ("$f'' > 0$ min"). */
export const UNIT_AFTER = new RegExp(String.raw`^[ \u00a0](?!min(?!⁻))${UNIT}(?:[ \u00a0]${UNIT}|\u00a0[\p{L}µΩ]{1,3}⁻?[¹²³⁴])*`, 'u');

/** A number and the units after it: "127 °C", "0.01997 mol", "18 000 kg m s⁻¹". */
const NUMBER_UNIT = new RegExp(String.raw`(?<![\p{L}\d.,])\d+(?:[.,]\d+)*(?: ${UNIT})+`, 'gu');
/** Digit groups: "96 500". */
const DIGIT_GROUPS = /(?<![\p{L}\d.,])\d{1,3}(?: \d{3})+(?![\d.,]?\d)/gu;
/** A relation typed in prose ("$|a \\times b|$ = area") starts the next line, as in maths, instead of ending one; after
 *  a short symbol ("T = 2πm/(qB)") both sides stay with it. */
const TYPED_RELATION = /(\S*) ([=≈≠≤≥→⇒⇌]) (?=\S)/g;
/** "km h⁻¹" stays on one line. */
const TYPED_UNIT = / (?=[A-Za-z]{1,3}⁻)/g;

function rules(text: string): string {
  return text
    .replace(DIGIT_GROUPS, (m) => m.replace(/ /g, NBSP))
    .replace(NUMBER_UNIT, (m) => m.replace(/ /g, NBSP))
    .replace(TYPED_RELATION, (_, w: string, r: string) => `${w}${w.length >= 1 && w.length <= 3 ? NBSP : ' '}${r}${NBSP}`)
    .replace(TYPED_UNIT, NBSP);
}

/** The rules applied to the text between HTML tags (plain text has none). */
export const keepTogether = (html: string) => html.replace(/[^<>]+(?=<|$)/g, rules);
