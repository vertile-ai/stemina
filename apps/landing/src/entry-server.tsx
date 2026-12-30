// The build's server entry (`vite build --ssr`): renders one route to HTML for scripts/prerender.ts.
import { renderToString } from 'react-dom/server';
import { headTags } from './head';
import { loadPage } from './Root';

export async function render(route: string) {
  const { element, head } = await loadPage(route);
  if (!head) throw new Error(`render: ${route} has no head`);
  return { html: renderToString(element), head: headTags(head) };
}
