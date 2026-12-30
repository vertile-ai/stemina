// The Material Symbols Rounded font, cut down to the icons the app uses. The full font is 5 MB; while it loads the
// sidebar and every other icon is blank, so we ship src/fonts/material-symbols-rounded.woff2 with only our icons.
//
//   node scripts/icon-font.mjs          check: fails when code uses an icon that is not in the font (part of build)
//   node scripts/icon-font.mjs --write  rebuild the list and the font (needs uv: https://docs.astral.sh/uv/)
//
// "Uses" is generous on purpose: every quoted string in the app, shared code and web UI components that is a Material
// Symbols name counts, so icons picked at runtime (AREA_ICON[area], STYLE[s].icon, `ok ? 'check' : 'close'`) are
// caught without tracing each one. A few ordinary words that are also icon names come along; each costs ~1 KB.
// screens/dev is left out: those pages never reach a build, so learners should not download icons for them.
// The one thing this cannot see is a name built at runtime (`${kind}_icon`) or sent by the server: write icon
// names out in full.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const web = new URL('..', import.meta.url).pathname;
const require = createRequire(import.meta.url);
const pkgDir = dirname(require.resolve('material-symbols/package.json'));
const listFile = join(web, 'src/fonts/material-symbols-icons.txt');

const known = new Set(readFileSync(join(pkgDir, 'index.d.ts'), 'utf8').match(/"[a-z0-9_]+"/g).map((s) => s.slice(1, -1)));
const used = new Set();
const components = join(web, '../../packages/ui/src/web');
for (const dir of [join(web, 'src'), join(web, '../../packages/shared/src'), components]) {
  const sources = dir === components ? /\.tsx$/ : /\.(tsx?|css)$/;
  (function walk(d) {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      if (p === join(web, 'src/screens/dev')) continue;
      if (statSync(p).isDirectory()) walk(p);
      else if (sources.test(name)) {
        for (const [, , s] of readFileSync(p, 'utf8').matchAll(/(['"`])([a-z0-9_]+)\1/g)) if (known.has(s)) used.add(s);
      }
    }
  })(dir);
}
const names = [...used].sort();

if (process.argv.includes('--write')) {
  writeFileSync(listFile, names.join('\n') + '\n');
  execFileSync('uv', ['run', '--quiet', join(web, 'scripts/subset-icon-font.py'), join(pkgDir, 'material-symbols-rounded.woff2'), listFile, join(web, 'src/fonts/material-symbols-rounded.woff2')], { stdio: 'inherit' });
} else {
  const inFont = new Set(readFileSync(listFile, 'utf8').split('\n').filter(Boolean));
  const missing = names.filter((n) => !inFont.has(n));
  if (missing.length) {
    console.error(`Icon font: ${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} used but not in src/fonts/material-symbols-rounded.woff2.\nRun: pnpm --filter web icons`);
    process.exit(1);
  }
  console.log(`Icon font: all ${names.length} icons in use are in the font.`);
}
