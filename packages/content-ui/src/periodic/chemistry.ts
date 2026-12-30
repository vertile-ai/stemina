// Atomic numbers, configurations and properties: https://pubchem.ncbi.nlm.nih.gov/rest/pug/periodictable/CSV
// Abridged weights: https://ciaaw.org/abridged-atomic-weights.htm (2024). Brackets denote a representative
// isotope's mass number, never a standard atomic weight. Names follow Australian spelling.
import elements from './elements.json';

export type ElementData = typeof elements[number];
export { elements };
export const bySymbol = new Map(elements.map(e => [e.symbol, e]));

export function position(z: number) {
  const period = [2, 10, 18, 36, 54, 86, 118].findIndex(last => z <= last) + 1;
  const offset = z - [0, 2, 10, 18, 36, 54, 86][period - 1];
  const series = period >= 6 && offset >= 3 && offset <= 17;
  const group = series ? null : offset <= 2 && z !== 2 ? offset : 18 - ([2, 10, 18, 36, 54, 86, 118][period - 1] - z);
  return { period, group, column: group ?? offset + 1, row: series ? period + 2 : period };
}

// The noble-gas shorthand is expanded from the published configurations, including exceptions like Cr and Cu.
export function shells(e: ElementData): number[] {
  const core = e.config.match(/^\[(\w+)\]/)?.[1];
  const levels = core ? shells(bySymbol.get(core)!) : [];
  for (const [, level, count] of e.config.matchAll(/(\d)[spdf](\d+)/g)) {
    const i = Number(level) - 1;
    levels[i] = (levels[i] ?? 0) + Number(count);
  }
  return levels;
}

export function phase(e: ElementData, kelvin: number) {
  if (kelvin === 298 && !e.state.startsWith('Predicted')) return e.state;
  if (e.boil !== null && kelvin >= e.boil) return 'Gas';
  if (e.melt !== null && kelvin < e.melt && e.symbol !== 'He') return 'Solid';
  if (e.boil !== null && e.melt !== null) return 'Liquid';
  return 'Unknown';
}

export const plainDigits = (s: string) => s.replace(/[₀-₉]/g, d => String(d.charCodeAt(0) - 0x2080));
export const subscripts = (s: string) => s.replace(/\d/g, d => '₀₁₂₃₄₅₆₇₈₉'[+d]);

// Parse a single formula, with grouped atoms and optional waters of crystallisation.
export function composition(formula: string) {
  const amounts = new Map<string, number>();
  const invalid = () => { throw Error('Check the symbols, brackets and atom counts. Try Ca(OH)2.'); };
  const parts = plainDigits(formula.trim()).split(/[·.]/);
  for (const [part, source] of parts.entries()) {
    let at = 0;
    function number() {
      const digits = source.slice(at).match(/^\d+/)?.[0];
      if (!digits) return 1;
      at += digits.length;
      if (digits[0] === '0' || !Number.isSafeInteger(+digits)) invalid();
      return +digits;
    }
    function group(end: string): Map<string, number> {
      const counts = new Map<string, number>();
      while (at < source.length && source[at] !== end) {
        const open = source[at];
        let atoms: Map<string, number>;
        if (open === '(' || open === '[') {
          at++;
          atoms = group(open === '(' ? ')' : ']');
        } else {
          const symbol = source.slice(at).match(/^[A-Z][a-z]?/)?.[0] ?? '';
          if (!bySymbol.has(symbol)) invalid();
          at += symbol.length;
          atoms = new Map([[symbol, 1]]);
        }
        const multiple = number();
        for (const [symbol, count] of atoms) counts.set(symbol, (counts.get(symbol) ?? 0) + multiple * count);
      }
      if (!counts.size || (end && source[at++] !== end)) invalid();
      return counts;
    }
    const factor = part ? number() : 1;
    for (const [symbol, count] of group('')) {
      const total = (amounts.get(symbol) ?? 0) + factor * count;
      if (!Number.isSafeInteger(total)) invalid();
      amounts.set(symbol, total);
    }
  }
  return [...amounts].map(([symbol, count]) => {
    const { weight, name } = bySymbol.get(symbol)!;
    return { symbol, count, name, mass: weight.startsWith('[') ? null : count * Number(weight) };
  });
}
