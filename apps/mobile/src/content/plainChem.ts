// Copy of apps/web/src/screens/practice/plainChem.ts: simple chemistry ($\ce{2NH3}$) and K_c-style symbols in the
// text font, as the boards set them; anything richer stays maths for KaTeX.
const FORMULA = /^[A-Za-z0-9()+\s.]*(?:<=>|->)?[A-Za-z0-9()+\s.]*$/;

function chemHtml(f: string): string {
  return f
    .trim()
    .replace(/([A-Za-z)])(\d+)/g, '$1<sub>$2</sub>')
    .replace(/\s*<=>\s*/g, ' ⇌ ')
    .replace(/\s*->\s*/g, ' → ');
}

export function plainChem(md: string): string {
  return md
    .replace(/(?<!\$)\$\\ce\{([^{}$]+)\}\$(?!\$)/g, (all, f: string) => (FORMULA.test(f) ? `<span class="chem">${chemHtml(f)}</span>` : all))
    .replace(/\$([A-Z])_(?:\{([A-Za-z0-9]+)\}|([A-Za-z0-9]))\$/g, (_, x: string, a?: string, b?: string) => `${x}<sub>${a ?? b}</sub>`);
}
