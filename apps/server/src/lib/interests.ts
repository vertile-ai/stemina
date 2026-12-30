// What a learner says they like at onboarding: subjects (SubjectArea) and, under each, a few coarse topics. Maths
// offers its strands (the `group` of the mathematics area in packages/content/topics.ts: 'Calculus'), the sciences
// their catalogue topics ('Motion'). Ids are `${areaSlug}/${slug}`. Also the fallback chips under the Home composer
// when the model is not available.
import { AREA_COURSES, type HomeSuggestion, type InterestTopic, RECOMMEND_ICON, SENIOR_SUBJECTS, SYSTEM_OF, type StateCode, type SubjectArea } from '@app/shared';
// Relative, so esbuild bundles it into the server build (@app/content is external there and is TypeScript source).
import catalogue from '../../../../packages/content/topics';

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Every coarse topic, in catalogue order. */
export const INTEREST_TOPICS: InterestTopic[] = catalogue.flatMap((a): InterestTopic[] => {
  const area = AREA_COURSES.find((c) => c.id === a.slug)?.area;
  if (!area) return [];
  if (area === 'maths') {
    const groups = [...new Set(a.topics.map((t) => t.group).filter((g): g is string => !!g))];
    return groups.map((g) => ({ id: `${a.slug}/${slugify(g)}`, name: g, area }));
  }
  return a.topics.map((t) => ({ id: `${a.slug}/${t.slug}`, name: t.name, area }));
});

/** The coarse topic ids a catalogue topic falls under ('mathematics/t14' → ['mathematics/calculus']), for the recommender. */
export function interestIdsOfTopic(topicId: string): string[] {
  const [slug, t] = topicId.split('/t');
  const topic = catalogue.find((a) => a.slug === slug)?.topics[Number(t) - 1];
  if (!topic) return [];
  return [`${slug}/${topic.slug}`, ...(topic.group ? [`${slug}/${slugify(topic.group)}`] : [])];
}

const AREAS = AREA_COURSES.map((c) => c.area);
export const SCHOOL_YEARS = [7, 8, 9, 10, 11, 12];

/** Checks onboarding interests. Returns the picks (deduplicated, in the learner's order) or an error message. */
export function pickInterests(areas: unknown, topicIds: unknown): { areas: SubjectArea[]; topicIds: string[] } | { error: string } {
  if (areas == null) areas = [];
  if (!Array.isArray(areas)) return { error: 'interestAreas must be a list' };
  if (!areas.every((a) => AREAS.includes(a))) return { error: 'Choose a known subject' };
  const picked = [...new Set(areas as SubjectArea[])];
  if (topicIds == null) topicIds = [];
  if (!Array.isArray(topicIds)) return { error: 'interestTopicIds must be a list' };
  const ids = [...new Set(topicIds)];
  for (const id of ids) {
    const t = INTEREST_TOPICS.find((x) => x.id === id);
    if (!t) return { error: 'Choose an available topic' };
    if (!picked.includes(t.area)) return { error: 'Each topic must be in a subject you picked' };
  }
  return { areas: picked, topicIds: ids as string[] };
}

/**
 * Checks senior subjects: SENIOR_SUBJECTS ids of the system of the learner's state ('SA' → SACE), deduplicated. Years
 * 7–10 keep none. Returns the ids or an error message.
 */
export function pickSeniorSubjects(ids: unknown, state: string | null, schoolYear: number | null): string[] | { error: string } {
  if (ids == null) return [];
  if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string')) return { error: 'seniorSubjectIds must be a list' };
  if (!schoolYear || schoolYear < 11 || !ids.length) return [];
  const code = state?.toLowerCase();
  const system = code && code in SYSTEM_OF ? SYSTEM_OF[code as StateCode] : null;
  if (!system) return { error: 'Choose your state first' };
  const picked = [...new Set(ids as string[])];
  if (!picked.every((id) => SENIOR_SUBJECTS.some((s) => s.id === id && s.system === system))) return { error: 'Choose subjects offered in your state' };
  return picked;
}

const AREA_NAME: Record<SubjectArea, string> = { maths: 'maths', physics: 'physics', chemistry: 'chemistry', biology: 'biology' };

/** Lower-cases the first letter of an ordinary word only, so 'DNA' and 'EM fields' keep their capitals. */
const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

/** Topics whose head word alone would mislead ('Electric', 'Chemistry'). */
const CHIP_NAMES: Record<string, string> = { 'Electric and magnetic fields': 'EM fields', 'Chemistry and the environment': 'Environment' };

/** A long topic name cut to its head for a chip label: 'Forces, energy and momentum' → 'Forces', 'Statistics and
 * probability' → 'Statistics'; short ones ('Acids and bases') stay whole. The prompt keeps the full name. */
export const chipName = (name: string) => CHIP_NAMES[name] ?? (name.length > 20 ? name.split(/,| and /)[0].trim() : name);

/** How a chip's prompt asks about a recommended concept, by its reason. */
const CHIP_OPENING: Record<string, string> = {
  due: 'Help me review',
  'recent-errors': 'Help me with',
  'tutor-marks': 'Help me with',
  exam: 'Help me revise',
  calendar: 'Help me learn',
  interest: 'Help me explore',
  gap: 'Help me practise',
  /** gap on a concept not started yet */
  new: 'Help me start',
};

export interface ChipConcept {
  name: string;
  area: SubjectArea | null;
  reason: keyof typeof RECOMMEND_ICON;
  started: boolean;
  /** The reason in the learner's voice ("It's due for review"). */
  ask: string;
}

/** Chips without the model: from the learner's top recommended concepts (lib/recommend/concepts.ts), then their topics,
 * then their subjects, then generic ones; 4 to 6 items. A recommended concept's chip is its reason's icon and the
 * concept's name as authored (the web truncates a long one); other labels stay to a few words so the chip list does
 * not grow tall on a phone. */
export function fallbackSuggestions(year: number | null, areas: SubjectArea[], topicIds: string[], recommended: ChipConcept[] = []): HomeSuggestion[] {
  const yr = year ? `Year ${year} ` : '';
  const out: HomeSuggestion[] = [];
  for (const r of recommended.slice(0, 3)) {
    const opening = CHIP_OPENING[r.reason === 'gap' && !r.started ? 'new' : r.reason];
    out.push({ label: r.name, prompt: `${opening} ${r.name}. ${r.ask}.`, area: r.area, icon: RECOMMEND_ICON[r.reason] });
  }
  const topics = topicIds.map((id) => INTEREST_TOPICS.find((t) => t.id === id)).filter((t): t is InterestTopic => !!t);
  for (const t of topics.slice(0, 3)) {
    const name = lowerFirst(t.name);
    const short = chipName(t.name);
    out.push({ label: `${short} basics`, prompt: `Explain ${name} from the basics.`, area: t.area });
    out.push({ label: `Practise ${lowerFirst(short)}`, prompt: `Give me a ${yr}${name} question to try.`, area: t.area });
  }
  for (const a of areas) out.push({ label: `Explore ${AREA_NAME[a]}`, prompt: `What is a good ${yr}${AREA_NAME[a]} topic to learn next, and why?`, area: a });
  out.push(
    { label: 'What next?', prompt: 'What should I study next?', area: null },
    { label: 'Why ice floats', prompt: 'Why does ice float on water?', area: 'chemistry' },
    { label: 'The chain rule', prompt: 'How do I use the chain rule?', area: 'maths' },
    { label: 'Why the sky is blue', prompt: 'Why is the sky blue?', area: 'physics' },
  );
  const seen = new Set<string>();
  return out.filter((s) => !seen.has(s.label) && seen.add(s.label)).slice(0, 6);
}
