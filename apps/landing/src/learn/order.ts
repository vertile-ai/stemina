// Which curriculum order the Topics pages use (packages/content/orders.ts), on the same URLs for everyone. In turn: the
// visitor's own pick (localStorage), the `curriculum` cookie middleware.ts sets from the IP region, an Australian browser
// time zone, else the catalogue order (also what crawlers see). IB is never detected, only picked.
import type { CurriculumOrder, PublicArea, PublicTopic } from '@app/content';
import ORDERS from '@app/content/orders';
import { useSyncExternalStore } from 'react';
import { stateForTimeZone } from '../lib/detect';

/** Every curriculum order, in file order (the picker's options after "Default"). */
export const CURRICULA: CurriculumOrder[] = ORDERS;
const KEY = 'curriculum';

function detect(): string {
  let picked: string | null = null;
  try {
    picked = localStorage.getItem(KEY);
  } catch {}
  const cookie = /(?:^|;\s*)curriculum=([^;]*)/.exec(document.cookie)?.[1];
  const id = picked ?? cookie ?? stateForTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone) ?? 'default';
  return CURRICULA.some((o) => o.id === id) ? id : 'default';
}

let current: string | undefined;
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const snapshot = () => (current ??= detect());

/** Remember the visitor's pick ('default' or a curriculum id) and update every page part that uses the order. */
function set(id: string) {
  try {
    localStorage.setItem(KEY, id);
  } catch {}
  current = id;
  for (const fn of listeners) fn();
}

/** The visitor's curriculum: its id ('default' when none), its order (undefined for the catalogue order) and a setter. */
export function useCurriculum(): { id: string; order: CurriculumOrder | undefined; set: (id: string) => void } {
  // Prerendered HTML (and hydration) uses the catalogue order; the visitor's order follows right after.
  const id = useSyncExternalStore(subscribe, snapshot, () => 'default');
  return { id, order: CURRICULA.find((o) => o.id === id), set };
}

export interface OrderedArea {
  stages: { label?: string; topics: PublicTopic[] }[];
  topics: PublicTopic[];
}

/**
 * An area's topics in a curriculum order: its stages (label 'Year 11'…) and the flattened sequence. With no order, the
 * catalogue order: runs of consecutive topics sharing a `group` heading (one unlabelled run when there are none).
 */
export function orderedArea(area: PublicArea, order: CurriculumOrder | undefined): OrderedArea {
  const stages = order?.areas[area.slug];
  if (stages) {
    const out = stages.map((s) => ({ label: s.label, topics: s.topics.map((slug) => area.topics.find((t) => t.slug === slug)!) }));
    return { stages: out, topics: out.flatMap((s) => s.topics) };
  }
  const out: OrderedArea['stages'] = [];
  for (const t of area.topics) {
    const last = out.at(-1);
    if (last && last.label === t.group) last.topics.push(t);
    else out.push({ label: t.group, topics: [t] });
  }
  return { stages: out, topics: area.topics };
}
