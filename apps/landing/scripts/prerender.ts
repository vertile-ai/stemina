// Writes one HTML file per path in routes.ts after `vite build` and the server build (`vite build --ssr`): the built
// dist/index.html with that page's rendered body inside #root and its head tags (src/head.ts). A path is served from
// <path>/index.html ("/" from index.html), so "/tools/topics/physics/kinematics" and "/terms/" are both files Vercel
// serves without a redirect. Fails on a route that throws, renders nothing, or renders the not-found page.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { HONOUR_SKIPPED } from '../src/data/honour-schools';
import { paths } from './routes';

const DIST = join(import.meta.dirname, '../dist');
const SERVER = join(import.meta.dirname, '../node_modules/.prerender/entry-server.js');
const ROOT = '<div id="root"></div>';

const { render } = (await import(pathToFileURL(SERVER).href)) as {
  render: (route: string) => Promise<{ html: string; head: string }>;
};
const template = readFileSync(join(DIST, 'index.html'), 'utf8');
if (!template.includes(ROOT) || !template.includes('</head>')) throw new Error(`prerender: dist/index.html has no ${ROOT} or </head>`);

for (const path of paths) {
  const route = path.replace(/\/$/, '');
  const { html, head } = await render(route);
  const text = html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  if (text.length < 100) throw new Error(`prerender: ${path} rendered almost nothing (${text.length} characters)`);
  if (head.includes('not found')) throw new Error(`prerender: ${path} rendered the not-found page`);
  // Function replacements, so a `$` in the page is not read as a replacement pattern.
  const page = template.replace('</head>', () => `  ${head}\n  </head>`).replace(ROOT, () => `<div id="root">${html}</div>`);
  const dir = join(DIST, route);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), page);
}
console.log(`prerender: ${paths.length} pages → dist/**/index.html`);
if (HONOUR_SKIPPED.length > 0) {
  console.log(`prerender: no honour roll page for schools that share a slug in the same year: ${HONOUR_SKIPPED.join('; ')}`);
}
