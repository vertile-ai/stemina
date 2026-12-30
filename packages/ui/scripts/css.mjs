// Writes the web's CSS from src/tokens.ts: src/theme.css (the dark colours as Tailwind theme tokens, and the component
// sizes) and src/looks.css (the light theme and the skins). The web build fails when they are stale
// (apps/web/scripts/check-design.mjs calls stale()).
//   pnpm --filter @app/ui css
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CHRISTMAS, DARK, ISLAND, LIGHT, size } from '../src/tokens.ts';

const dir = new URL('../src/', import.meta.url).pathname;
const HEAD = '/* Generated from tokens.ts by `pnpm --filter @app/ui css` (packages/ui/scripts/css.mjs). Do not edit. */\n';

/** The colours the web uses. The rest of tokens.ts is the phone's. */
const WEB = ['bg', 'inset', 'surface', 'selected', 'track', 'line', 'line2', 'lineStrong', 'brand', 'brandShadow', 'onBrand',
  'brandInk', 'brandInkHover', 'ink', 'ink2', 'muted', 'weak', 'weakBg', 'weakShadow', 'weakPanel', 'streak', 'warn', 'success',
  'successBg', 'successShadow', 'atomN', 'atomN2', 'atomH', 'atomH2', 'tintHot', 'tintCold', 'glowWarm', 'glowCool', 'floatShadow',
  'artMaths', 'artPhysics', 'artChemistry', 'artBiology'];

/** lineStrong → --color-line-strong, ink2 → --color-ink-2. */
const name = (k) => `--color-${k.replace(/([A-Z0-9])/g, (m) => `-${m.toLowerCase()}`)}`;
const colors = (look, base) => WEB.filter((k) => look[k] !== base?.[k]).map((k) => `  ${name(k)}: ${look[k]};`).join('\n');
const block = (selector, look, base) => `${selector} {\n${colors(look, base)}\n}\n`;

const px = (n) => `${n}px`;
const rem = (n) => `${n / 16}rem`;
const sizes = [];
for (const s of ['lg', 'md', 'sm']) {
  const b = size.button[s];
  sizes.push(`--button-${s}-height: ${px(b.height)};`, `--button-${s}-radius: ${px(b.radius)};`, `--button-${s}-edge: ${px(b.edge)};`,
    `--button-${s}-font: ${rem(b.font)};`, `--button-${s}-padding: ${px(b.padding)};`);
}
sizes.push(`--button-secondary-edge: ${px(size.button.secondaryEdge)};`);
// A primary button's edge, one per tone and size, and the secondary's line under its border.
for (const [tone, color] of [['brand', 'brand-shadow'], ['success', 'success-shadow'], ['weak', 'weak-shadow']]) {
  for (const s of ['lg', 'md', 'sm']) sizes.push(`--button-edge-${tone}-${s}: 0 var(--button-${s}-edge) 0 var(--color-${color});`);
}
sizes.push('--button-edge-secondary: 0 var(--button-secondary-edge) 0 var(--color-line);');
sizes.push(`--card-radius: ${px(size.card.radius)};`, `--card-border: ${px(size.card.border)};`, `--card-tappable-bottom: ${px(size.card.tappableBottom)};`);
sizes.push(`--progress-height: ${px(size.progress.height)};`, `--progress-thick: ${px(size.progress.thick)};`, `--progress-radius: ${px(size.progress.radius)};`);

const files = {
  'theme.css': `${HEAD}/* Dark is the default look. The reset drops Tailwind's palette, so these come after it. */
@theme {
  --color-*: initial;
${colors(DARK)}
  --level-letter: ${DARK.levelLetter};
}

/* Component sizes (packages/ui/src/web). */
:root {
${sizes.map((s) => `  ${s}`).join('\n')}
}
`,
  // Skins are daylight looks: both apps set data-theme='light' with them, so a skin lists only what differs from light.
  'looks.css': `${HEAD}${block("[data-theme='light']", LIGHT, DARK)}${block("html[data-skin='island']", ISLAND, LIGHT)}${block("html[data-skin='christmas']", CHRISTMAS, LIGHT)}`
    // A <Stage> keeps its own light, whatever look the page has.
    + block("[data-stage='light']", LIGHT) + block("[data-stage='dark']", DARK),
};

/** The generated files that differ from what tokens.ts gives. */
export function stale() {
  return Object.entries(files).filter(([f, css]) => readFileSync(dir + f, 'utf8') !== css).map(([f]) => `packages/ui/src/${f}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [f, css] of Object.entries(files)) writeFileSync(dir + f, css);
}
