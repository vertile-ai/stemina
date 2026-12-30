// Route → page and its head, shared by the browser (main.tsx) and the build's prerender (entry-server.tsx), so both render
// the same tree. Everything a page needs (the topics chunk, a lesson's content) is loaded before it renders.
import type { ReactElement } from 'react';
import App from './App';
import { type Head, atarHead, homeHead, legalHead } from './head';
import Home from './home/Home';
import { HONOUR_BASE } from './data/nsw-honour';
import { HonourShell } from './honour/HonourShell';
import { LegalPage } from './LegalPage';
import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';

/** `hydrate`: whether the browser can adopt the prerendered HTML as is. Home picks a random backdrop and the calculators
 * restore saved entries (localStorage, `?q=`), so those render afresh in the browser instead.
 * `head`: null when the prerendered HTML already has it and the browser has nothing to compute it from. */
export type Page = { element: ReactElement; head: Head | null; hydrate: boolean };

/** `route`: the path without a trailing slash ("" for home). */
export async function loadPage(route: string): Promise<Page> {
  if (route === '/privacy' || route === '/terms' || route === '/accessibility') {
    const kind = route === '/privacy' ? 'privacy' : route === '/terms' ? 'terms' : 'accessibility';
    return { element: <LegalPage kind={kind} />, head: legalHead(kind), hydrate: true };
  }
  if (route === '') return { element: <Home />, head: homeHead(), hydrate: false };
  if (route === '/tools/periodic-table') {
    const { default: PeriodicTable, head } = await import('./PeriodicTable');
    return { element: <PeriodicTable />, head, hydrate: true };
  }
  if (route === HONOUR_BASE || route.startsWith(`${HONOUR_BASE}/`)) {
    // The honour roll pages are static tables built from about 1 MB of data, which the browser must not download. So the
    // browser keeps the prerendered <main> as is and hydrates only the header and footer around it; its head is already in
    // the HTML. The condition is constant in each build, so the browser's production bundle does not contain the page
    // module at all. The prerender (SSR) and development (empty #root) load the full page module with its data.
    if (import.meta.env.PROD && !import.meta.env.SSR) {
      return { element: <HonourShell html={document.querySelector('#root main')!.innerHTML} />, head: null, hydrate: true };
    }
    const { honourPage } = await import('./honour/HonourPage');
    return { ...honourPage(route), hydrate: true };
  }
  if (route === '/tools/topics' || route.startsWith('/tools/topics/')) {
    // The open library (/tools/topics …) loads course content, so it is its own chunk.
    const { default: Learn, loadLearn, learnHead } = await import('./learn/Learn');
    const data = await loadLearn(route);
    const element = (
      <div className="topics min-h-dvh">
        <SiteHeader page="topics" />
        <Learn route={route} data={data} />
        <SiteFooter
          tone="paper"
          note="Exam names identify the curriculum or style of practice. The names and trade marks belong to their respective owners. No exam board sponsors or endorses Stemina."
        />
      </div>
    );
    return { element, head: learnHead(route, data), hydrate: true };
  }
  return { element: <App initialPath={route} />, head: atarHead(route), hydrate: false };
}
