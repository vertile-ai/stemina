// Reading a typed numeric answer ("2.1", "2.10 M^-2", "-3.5e-4 mol L⁻¹", "6.02 × 10^23", "1/2"). Shared so the web
// app validates input the same way the server marks it (apps/server/src/lib/marking.ts).

const SUP: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-', '⁺': '+' };

/** Unicode to ASCII maths: superscripts become ^n, × · → *, ÷ → /, minus signs and dashes → -, µ → u. */
export function asciiMath(s: string): string {
  return s
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+/g, (m) => '^' + [...m].map((c) => SUP[c]).join(''))
    .replace(/[×✕·⋅]/g, '*')
    .replace(/÷/g, '/')
    .replace(/[−–—]/g, '-')
    .replace(/[µμ]/g, 'u')
    .replace(/\u00a0/g, ' ');
}

export interface Quantity {
  value: number;
  /** The unit as typed, trimmed ('' when none). */
  unit: string;
  /** Significant figures in the number as typed (null when it cannot be told, e.g. a fraction). */
  sigFigs: number | null;
}

const NUM = String.raw`[-+]?(?:\d+(?:[.,]\d*)?|[.,]\d+)`;
const SCI = new RegExp(String.raw`^(${NUM})(?:\s*(?:e|E)\s*([-+]?\d+)|\s*[*xX]\s*10\s*\^\s*\(?\s*([-+]?\d+)\s*\)?)?`);

/** Significant figures of a plain decimal mantissa like '0.0250' (3) or '1205' (4); null for ambiguous whole numbers like '1200'. */
export function countSigFigs(mantissa: string): number | null {
  const m = mantissa.replace(/^[-+]/, '').replace(',', '.');
  if (!/^\d*\.?\d*$/.test(m) || !/\d/.test(m)) return null;
  if (m.includes('.')) {
    const digits = m.replace('.', '').replace(/^0+/, '');
    return digits.length || 1;
  }
  const t = m.replace(/^0+/, '');
  // Trailing zeros in a whole number ("200") are ambiguous: 1, 2 or 3 significant figures. Don't judge them.
  if (/\d0$/.test(t)) return null;
  return t.length || 1;
}

/** Parse a typed answer. Returns null when it does not start with a number. */
export function parseQuantity(raw: string): Quantity | null {
  const s = asciiMath(raw).trim().replace(/^=\s*/, '');
  const frac = s.match(/^([-+]?\d+)\s*\/\s*(\d+)(?!\s*\.)\s*(.*)$/);
  if (frac && !/^[a-zA-Z]/.test(frac[3] ?? '') && (frac[3] ?? '').trim() === '') {
    const d = Number(frac[2]);
    if (!d) return null;
    return { value: Number(frac[1]) / d, unit: '', sigFigs: null };
  }
  const m = s.match(SCI);
  if (!m) return null;
  const mantissa = m[1].replace(',', '.');
  const exp = m[2] ?? m[3];
  const value = Number(exp ? `${mantissa}e${Number(exp)}` : mantissa);
  if (!Number.isFinite(value)) return null;
  return { value, unit: s.slice(m[0].length).trim(), sigFigs: countSigFigs(mantissa) };
}
