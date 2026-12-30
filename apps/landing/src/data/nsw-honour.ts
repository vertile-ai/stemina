import index from './nsw-honour-index.json';

export type HonourCourse = { code: string; name: string; topBand: number; stateRanks: number };
export type HonourSchool = {
  name: string;
  topBand: number;
  students: number;
  stateRanks: number;
  sector?: string;
  courses?: { code: string; name: string; topBand: number }[];
};
export type HonourYear = {
  year: number;
  source: string;
  totals: { topBand: number; stateRanks: number; courses: number; schools: number };
  schools: HonourSchool[];
  courses: HonourCourse[];
};
export type Band6History = { years: number[]; schools: Record<string, Record<string, number[]>> };

/** The prerendered honour roll pages: an index and one page per school (src/honour/). */
export const HONOUR_BASE = '/tools/hsc-honour-roll';

export const NSW_HONOUR_YEARS = index.years as number[];
export const NSW_HONOUR_UNAVAILABLE = index.unavailable as number[];
export const NSW_HONOUR_EDITIONS = index.editions as { year: number; totals: HonourYear['totals']; source: string }[];

const loaders: Record<number, () => Promise<{ default: HonourYear }>> = {
  2017: () => import('./nsw-honour-2017.json'),
  2019: () => import('./nsw-honour-2019.json'),
  2020: () => import('./nsw-honour-2020.json'),
  2022: () => import('./nsw-honour-2022.json'),
  2023: () => import('./nsw-honour-2023.json'),
  2024: () => import('./nsw-honour-2024.json'),
  2025: () => import('./nsw-honour-2025.json'),
};

export function loadHonourYear(year: number): Promise<HonourYear> {
  const load = loaders[year];
  if (!load) return Promise.reject(new Error(`No NSW honour roll data for ${year}`));
  return load().then((m) => m.default);
}

export function loadBand6History(): Promise<Band6History> {
  return import('./nsw-band6-history.json').then((m) => m.default as Band6History);
}

/** Match a calculator course name to a NESA merit-list course name. */
export function matchHonourCourse(course: string, names: readonly string[]): string | null {
  const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const want = key(course);
  if (!want) return null;
  const exact = names.find((n) => key(n) === want);
  if (exact) return exact;
  // "Mathematics Extension 1" vs "Mathematics Ext 1" and similar shortenings.
  return names.find((n) => key(n).startsWith(want) || want.startsWith(key(n))) ?? null;
}
