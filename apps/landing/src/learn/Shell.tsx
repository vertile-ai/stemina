// The three-column layout of the /tools/topics pages: sticky navigation on the left (desktop only), the page in the middle,
// and a rail on the right that follows the page below the desktop break.
import type { ReactNode } from 'react';

export function Shell({ nav, rail, children }: { nav: ReactNode; rail: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto grid w-full max-w-[1320px] grid-cols-1 items-start gap-8 px-4 pt-6 pb-18 tablet:px-6 desk:grid-cols-[264px_minmax(0,1fr)_264px]">
      <div className="sticky top-4 hidden max-h-[calc(100vh-2rem)] flex-col overflow-y-auto desk:flex">{nav}</div>
      {children}
      <aside className="flex flex-col gap-4 desk:sticky desk:top-4">{rail}</aside>
    </div>
  );
}
