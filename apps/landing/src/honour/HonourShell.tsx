// The site header and footer around an honour roll page. No data here: the browser renders this shell around the
// prerendered <main> (`html`), see Root.tsx.
import type { ReactNode } from 'react';
import { SiteFooter } from '../SiteFooter';
import { SiteHeader } from '../SiteHeader';

export function HonourShell({ children, html }: { children?: ReactNode; html?: string }) {
  return (
    <>
      <SiteHeader page="atar" />
      <main dangerouslySetInnerHTML={html === undefined ? undefined : { __html: html }}>{children}</main>
      <SiteFooter tone="navy" note="Independent. Not affiliated with NESA or UAC." />
    </>
  );
}
