// The icon font of the native app: Material Symbols Rounded cut down to the icons the app uses, as a static TTF
// (FILL 1, wght 600, opsz 24). Icons are every Material Symbols name quoted in apps/mobile/src, packages/shared/src
// and the web app's list (apps/web/src/fonts/material-symbols-icons.txt).
//
//   node scripts/icon-font.mjs     rebuild assets/fonts/material-symbols-rounded.ttf (needs uv)
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const app = new URL('..', import.meta.url).pathname;
const require = createRequire(join(app, '../web/package.json'));
const pkgDir = dirname(require.resolve('material-symbols/package.json'));
const known = new Set(readFileSync(join(pkgDir, 'index.d.ts'), 'utf8').match(/"[a-z0-9_]+"/g).map((s) => s.slice(1, -1)));
const used = new Set(readFileSync(join(app, '../web/src/fonts/material-symbols-icons.txt'), 'utf8').split('\n').filter(Boolean));
for (const dir of [join(app, 'src'), join(app, '../../packages/shared/src')]) {
  (function walk(d) {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.tsx?$/.test(name)) for (const [, , s] of readFileSync(p, 'utf8').matchAll(/(['"`])([a-z0-9_]+)\1/g)) if (known.has(s)) used.add(s);
    }
  })(dir);
}
const list = join(tmpdir(), 'stemina-mobile-icons.txt');
writeFileSync(list, [...used].sort().join('\n') + '\n');
execFileSync('uv', ['run', '--quiet', join(app, 'scripts/subset-icon-font.py'), join(pkgDir, 'material-symbols-rounded.woff2'), list, join(app, 'assets/fonts/material-symbols-rounded.ttf')], { stdio: 'inherit' });
