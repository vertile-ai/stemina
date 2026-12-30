// Which curricula teach a topic, and at which stage, from packages/content/orders.ts. Kept apart from order.ts so head.ts
// can use it without importing React. The same for every visitor, so it is safe in prerendered HTML.
import ORDERS from '@app/content/orders';

const STAGES = ['Year 11', 'Year 12', 'Standard level', 'Higher level'];
const shortName = (name: string) => name.split(' · ')[1] ?? name;

export interface TaughtGroup {
  label: string;
  /** Certificate short names ('HSC', 'VCE'… 'IB Diploma'), in orders.ts order. */
  systems: string[];
}

/** The stages that teach the topic, in a fixed order, each with the curricula teaching it there. Empty groups omitted. */
export function taughtIn(area: string, topic: string): TaughtGroup[] {
  return STAGES.map((label) => ({
    label,
    systems: ORDERS.filter((o) => o.areas[area]?.some((s) => s.label === label && s.topics.includes(topic))).map((o) => shortName(o.name)),
  })).filter((g) => g.systems.length > 0);
}

const list = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);

/** "Year 11 in WACE · Year 12 in HSC, VCE and QCE · Higher level in IB Diploma"; '' when no curriculum teaches it. */
export const taughtSentence = (groups: TaughtGroup[]) => groups.map((g) => `${g.label} in ${list(g.systems)}`).join(' · ');

/** The distinct Australian years that teach the topic (IB stages excluded); one entry means the Australian curricula agree. */
export function australianYears(groups: TaughtGroup[]): string[] {
  return groups.filter((g) => g.label.startsWith('Year ')).map((g) => g.label);
}
