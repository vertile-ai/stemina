import { createRoot, hydrateRoot } from 'react-dom/client';
import { applyHead } from './head';
import { slugForTimeZone } from './lib/detect';
import { readShareParam } from './lib/share';
import { loadPage } from './Root';
import { restoreSkin } from './Skins';
import { ATAR_BASE } from './states';
import './theme.css';

void restoreSkin();
let route = window.location.pathname.replace(/\/$/, '');
if (route === '/learn' || route.startsWith('/learn/')) {
  route = '/tools/topics' + route.slice('/learn'.length);
  window.history.replaceState(null, '', route + location.search + location.hash);
}
// The NSW calculator used to live at `/`; send its old shared-result links to the NSW calculator.
if (route === '' && readShareParam() !== null) window.location.replace(`${ATAR_BASE}/nsw${window.location.search}`);
// No state in the URL (the server found no location to pick one): guess it from the time zone.
if (route === ATAR_BASE) {
  const slug = slugForTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
  route = `${ATAR_BASE}/${slug}`;
  window.history.replaceState(null, '', `${route}${window.location.search}${window.location.hash}`);
}

// Built pages arrive prerendered (scripts/prerender.ts); in development #root is empty and the head is set here.
void loadPage(route).then(({ element, head, hydrate }) => {
  const root = document.getElementById('root')!;
  if (hydrate && root.hasChildNodes()) hydrateRoot(root, element);
  else createRoot(root).render(element);
  if (head) applyHead(head);
});
