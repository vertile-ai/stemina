// The boards set simple chemistry and K_c-style symbols in the text font (N₂, 2NH₃, K꜀), not KaTeX's serif maths.
// plainChem rewrites the simple cases in a Markdown string to HTML <sub> before <Rich> sees it; anything richer
// (charges, fractions, powers) is left as maths for KaTeX.
const FORMULA = /^[A-Za-z0-9()+\s.]*(?:<=>|->)?[A-Za-z0-9()+\s.]*$/;

/** `2NH3(g) + 3H2 <=> …` → `2NH<sub>3</sub>(g) + 3H<sub>2</sub> ⇌ …`: a digit after a letter or `)` is a subscript. */
export function chemHtml(f: string): string {
  return f
    .trim()
    .replace(/([A-Za-z)])(\d+)/g, '$1<sub>$2</sub>')
    .replace(/\s*<=>\s*/g, ' ⇌ ')
    .replace(/\s*->\s*/g, ' → ');
}

export function plainChem(md: string): string {
  return md
    // Not inside a display block ($$\ce{…}$$): rewriting its inner $…$ left HTML inside KaTeX; mhchem renders those.
    .replace(/(?<!\$)\$\\ce\{([^{}$]+)\}\$(?!\$)/g, (all, f: string) => (FORMULA.test(f) ? `<span class="chem">${chemHtml(f)}</span>` : all))
    .replace(/\$([A-Z])_(?:\{([A-Za-z0-9]+)\}|([A-Za-z0-9]))\$/g, (_, x: string, a?: string, b?: string) => `${x}<sub>${a ?? b}</sub>`);
}
