// Which NSW schools get an honour roll page, and at what slug. Used by scripts/routes.ts (the page list) and
// src/honour/HonourPage.tsx (the pages). Loads every year file, so keep it out of the browser's bundles.
import y2017 from './nsw-honour-2017.json';
import y2019 from './nsw-honour-2019.json';
import y2020 from './nsw-honour-2020.json';
import y2022 from './nsw-honour-2022.json';
import y2023 from './nsw-honour-2023.json';
import y2024 from './nsw-honour-2024.json';
import y2025 from './nsw-honour-2025.json';
import { HONOUR_BASE, type HonourYear, NSW_HONOUR_YEARS } from './nsw-honour';

/** Every year file, newest first. */
export const HONOUR_DATA = ([y2017, y2019, y2020, y2022, y2023, y2024, y2025] as HonourYear[]).sort((a, b) => b.year - a.year);
if (HONOUR_DATA.map((d) => d.year).join() !== NSW_HONOUR_YEARS.join()) throw new Error('honour-schools: year files do not match nsw-honour-index.json');

/** A school with less than this many Band 6 / E4 results over all years gets no page. */
const MIN_TOTAL = 20;

export const honourSlug = (name: string) =>
  name
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** `names`: the spellings the merit lists use for this school over the years; `name` is the newest. */
export type HonourSchoolPage = { slug: string; name: string; names: string[]; path: string };

// Names that share a slug are one school spelt differently in different years ("St Mary's" / "St Marys"), unless two of
// them appear in the same year: then they are different schools we cannot tell apart, and neither gets a page.
const groups = new Map<string, { names: string[]; total: number; sameYear: boolean }>();
for (const d of HONOUR_DATA) {
  const seen = new Set<string>();
  for (const s of d.schools) {
    const slug = honourSlug(s.name);
    const g = groups.get(slug) ?? { names: [], total: 0, sameYear: false };
    groups.set(slug, g);
    if (!g.names.includes(s.name)) g.names.push(s.name); // newest spelling first, as HONOUR_DATA is newest first
    if (seen.has(slug)) g.sameYear = true;
    seen.add(slug);
    g.total += s.topBand;
  }
}

export const HONOUR_SCHOOLS: HonourSchoolPage[] = [];
/** Names skipped because another school with the same slug appears in the same year. */
export const HONOUR_SKIPPED: string[] = [];
for (const [slug, g] of groups) {
  if (g.sameYear) HONOUR_SKIPPED.push(...g.names);
  else if (g.total >= MIN_TOTAL) HONOUR_SCHOOLS.push({ slug, name: g.names[0], names: g.names, path: `${HONOUR_BASE}/${slug}` });
}
