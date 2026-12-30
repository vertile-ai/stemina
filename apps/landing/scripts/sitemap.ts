// Writes dist/sitemap.xml after `vite build`: every path in routes.ts.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { paths } from './routes';

const BASE = 'https://stemina.com.au';

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map((p) => `  <url><loc>${BASE}${p}</loc></url>`).join('\n')}
</urlset>
`;
writeFileSync(join(import.meta.dirname, '../dist/sitemap.xml'), xml);
console.log(`sitemap: ${paths.length} URLs → dist/sitemap.xml`);
