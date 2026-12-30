import { useState, type ReactNode } from 'react';
import { useStill } from './Scene';

/** Scrub the scene through the scroll range of its own focusable viewport. */
export function ScrollTimeline({ label, children }: { label: string; children: (progress: number) => ReactNode }) {
  const [at, set] = useState(0);
  const still = useStill();
  return (
    <div tabIndex={0} aria-label={label} role="region" className="relative h-64 overflow-y-auto rounded-16 [scrollbar-width:none]"
      onScroll={e => { const node = e.currentTarget; set(node.scrollTop / (node.scrollHeight - node.clientHeight)); }}>
      <div className="sticky top-0 h-full overflow-hidden">
        {children(still ? Math.round(at * 2) / 2 : at)}
        <div className="absolute inset-x-0 bottom-0 h-1 bg-track">
          <div className="h-full origin-left bg-brand" style={{ transform: 'scaleX(' + at + ')' }} />
        </div>
      </div>
      <div aria-hidden style={{ height: '160%' }} />
    </div>
  );
}
