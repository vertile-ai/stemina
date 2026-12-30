import { activateTable, tableMarkup } from '@app/content-ui/periodic-table';
import { useEffect, useRef } from 'react';
import type { Head } from './head';
import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';
import { wrap } from './ui';

export const head: Head = {
  title: 'Interactive Periodic Table of Elements | STEMina',
  description: 'Explore all 118 elements, compare properties, inspect electron shells and isotopes, and drag elements into formulas to calculate molar mass.',
  path: '/tools/periodic-table',
  type: 'website',
  jsonLd: [{ '@context': 'https://schema.org', '@type': 'LearningResource', name: 'Interactive periodic table', about: 'Chemistry' }],
};

const html = { __html: tableMarkup() };

export default function PeriodicTable() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => activateTable(host.current!), []);
  return (
    <div className="topics min-h-dvh bg-paper">
      <SiteHeader page="periodic-table" />
      <main className={`${wrap} pb-12 pt-5 tablet:pt-7`}>
        <div className="mb-4 flex flex-wrap items-baseline gap-x-6 gap-y-1">
          <h1 className="font-display text-2xl font-semibold text-ink sm:text-3xl">Periodic table</h1>
          <p className="text-sm text-muted">Select an element to explore it, or drag symbols into a formula.</p>
        </div>
        <div ref={host} dangerouslySetInnerHTML={html} />
      </main>
      <SiteFooter tone="paper" />
    </div>
  );
}
