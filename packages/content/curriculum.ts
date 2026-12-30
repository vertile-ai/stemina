import type { SeniorSubjectId, SeniorSystem } from '@app/shared';
import topics from './topics';

export interface Placement {
  system: 'ac9' | SeniorSystem;
  subjectId?: SeniorSubjectId;
  schoolYear: 7 | 8 | 9 | 10 | 11 | 12;
  semester?: 1 | 2;
  /** Concept codes/ids of this topic the placement covers; omitted = the whole topic. */
  concepts?: string[];
  /** First / last calendar year this placement applies (syllabus changes); omitted = open-ended. */
  fromYear?: number;
  untilYear?: number;
}

export const PLACEMENTS_BY_SLUG: Record<string, Placement[]> = {
  'chemistry/sample-chemistry': [
    { system: 'sace', subjectId: 'sace-chemistry', schoolYear: 11 },
    { system: 'hsc', subjectId: 'hsc-chemistry', schoolYear: 11 },
  ],
};

/** Placements by topics table id ('mathematics/t23'); every topic has an entry, [] when no curriculum places it. */
export const PLACEMENTS: Record<string, Placement[]> = Object.fromEntries(
  topics.flatMap((area) => area.topics.map((t, i) => [`${area.slug}/t${i + 1}`, PLACEMENTS_BY_SLUG[`${area.slug}/${t.slug}`] ?? []])),
);
