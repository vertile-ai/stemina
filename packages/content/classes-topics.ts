import topics from './topics';

export const CLASSES_AREA: Record<string, string> = { math: 'mathematics', chemistry: 'chemistry', biology: 'biology', physics: 'physics' };

/** Tutor topic names (lower case, single spaces) → concept codes in that area of topics.ts. */
export const CLASSES_TOPIC_ALIASES: Record<string, Record<string, string[]>> = {};

const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

/** The Play concept ids ('chemistry/CX15.1') a Classes subject and topic name stand for; [] when unmapped. */
export function classesConcepts(subject: string, topic: string): string[] {
  const area = CLASSES_AREA[subject];
  const name = norm(topic ?? '');
  if (!area || !name) return [];
  const exact = topics.find((a) => a.slug === area)?.topics.find((t) => norm(t.name) === name);
  const codes = exact?.concepts ?? CLASSES_TOPIC_ALIASES[area]?.[name] ?? [];
  return codes.map((c) => `${area}/${c}`);
}

/** content:check: every area and alias target exists in topics.ts. */
export function checkClassesTopics(): string[] {
  const errors: string[] = [];
  for (const area of Object.values(CLASSES_AREA)) if (!topics.some((a) => a.slug === area)) errors.push(`classes-topics.ts: area ${area} is not in topics.ts`);
  for (const [area, aliases] of Object.entries(CLASSES_TOPIC_ALIASES)) {
    const filed = new Set(topics.find((a) => a.slug === area)?.topics.flatMap((t) => t.concepts) ?? []);
    for (const [name, codes] of Object.entries(aliases)) {
      if (name !== norm(name)) errors.push(`classes-topics.ts: alias "${name}" must be lower case with single spaces`);
      for (const c of codes) if (!filed.has(c)) errors.push(`classes-topics.ts: ${area} alias "${name}" names ${c}, which topics.ts does not file under ${area}`);
    }
  }
  return errors;
}
