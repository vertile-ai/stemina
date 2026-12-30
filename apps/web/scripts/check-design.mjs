// Design rules check: fails the build when UI code (src and packages/ui/src/web) bypasses the design tokens, or when
// packages/ui's generated CSS is older than its tokens.ts.
// Run: npm run check:design (also part of npm run build).
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { stale } from '../../../packages/ui/scripts/css.mjs';

const root = new URL('../src/', import.meta.url).pathname;
const files = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(tsx|css)$/.test(name) && name !== 'theme.css') files.push(p);
  }
}
walk(root);
walk(new URL('../../../packages/ui/src/web/', import.meta.url).pathname);

const PALETTE = 'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black';
const RULES = [
  { re: /#[0-9a-fA-F]{3,8}\b(?![\w-])/g, why: 'hex colour: add a token to theme.css and use it' },
  { re: new RegExp(`\\b(?:bg|text|border|ring|outline|fill|stroke|from|via|to|divide|shadow|decoration|accent|caret|placeholder)-(?:${PALETTE})(?:-\\d{2,3})?\\b`, 'g'), why: "Tailwind default palette is switched off: use a token (bg-surface, text-muted …)" },
  { re: /\btext-\[\d[^\]]*\]/g, why: 'arbitrary font size: use the type scale (text-12 … text-68)' },
  { re: /\brounded(?:-[a-z]+)?-\[[^\]]*\]/g, why: 'arbitrary radius: use the radius scale (rounded-4 … rounded-16, rounded-pill)' },
  { re: /\b(?:bg|text|border|fill|stroke|outline|ring)-\[(?:#|rgb|hsl)[^\]]*\]/g, why: 'arbitrary colour: add a token' },
  { re: /\bfont-\['/g, why: 'arbitrary font family: use font-sans or font-display' },
  { re: /\b(?:inset-|drop-)?shadow-\[[^\]]*\]/g, why: 'arbitrary shadow: add a --shadow-* token to theme.css' },
  { re: /from ['"]lucide-react['"]/g, why: 'icons are Material Symbols Rounded, as on the boards: use <Icon name="…" />' },
];

let failures = 0;
for (const f of stale()) {
  console.error(`${f} is stale: run pnpm --filter @app/ui css`);
  failures++;
}
for (const f of files) {
  const lines = readFileSync(f, 'utf8').split('\n');
  lines.forEach((line, i) => {
    if (f.endsWith('.tsx') && /^\s*(\/\/|\*)/.test(line)) return;
    for (const { re, why } of RULES) {
      for (const m of line.matchAll(re)) {
        console.error(`${relative(root, f)}:${i + 1}: ${m[0]} — ${why}`);
        failures++;
      }
    }
  });
}
if (failures) {
  console.error(`\n${failures} design rule violation(s). See AGENTS.md "Web design tokens".`);
  process.exit(1);
}
console.log(`Design rules: ${files.length} files clean.`);
