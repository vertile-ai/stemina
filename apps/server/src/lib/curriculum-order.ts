// Where a catalogue topic sits in a learner's senior curriculum: the stage of packages/content/orders.ts ('Year 11',
// 'Year 12', 'Beyond the syllabus'), for the year badge on Mistakes rows.
import { SYSTEM_OF, type StateCode } from '@app/shared';
// Relative, so esbuild bundles them into the server build (@app/content is external there and is TypeScript source).
import ORDERS from '../../../../packages/content/orders';
import catalogue from '../../../../packages/content/topics';

/** The order of the profile's state's senior system (SYSTEM_OF: NT studies SACE, so it gets SA's order); with no
 *  state, or one without an order, the first Australian order. */
export function orderIdFor(state: string | null | undefined): string {
  const system = SYSTEM_OF[state?.toLowerCase() as StateCode];
  return (system && ORDERS.find((o) => SYSTEM_OF[o.id as StateCode] === system)?.id) || ORDERS.find((o) => o.id !== 'ib')!.id;
}

/** The stage label of a topic (by its catalogue slug) in one order, or null when the order does not list it. */
export function stageOf(orderId: string, areaSlug: string, topicSlug: string): string | null {
  return ORDERS.find((o) => o.id === orderId)?.areas[areaSlug]?.find((s) => s.topics.includes(topicSlug))?.label ?? null;
}

/** A DB topic id ('chemistry/t6': the area slug and the topic's 1-based place in topics.ts, content/load.ts) → its slug. */
export function topicSlugOf(topicId: string): string | null {
  const [area, t] = topicId.split('/t');
  return catalogue.find((a) => a.slug === area)?.topics[Number(t) - 1]?.slug ?? null;
}
