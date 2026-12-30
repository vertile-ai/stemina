// ATAR arithmetic for each certificate. Pure functions over the JSON in src/data; no UI, no I/O.
import hscData from '../data/hsc.json';
import qceData from '../data/qce-2025.json';
import saceData from '../data/sace-2025.json';
import tceData from '../data/tce-2025.json';
import vceData from '../data/vce-2025.json';
import waceData from '../data/wace-2025.json';

type Point = [x: number, y: number];

/** Piecewise-linear interpolation over points sorted by x; clamps outside the range. */
export function interpolate(points: Point[], x: number): number {
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i];
    if (x <= x1) {
      const [x0, y0] = points[i - 1];
      return x1 === x0 ? y1 : y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
    }
  }
  return points[points.length - 1][1];
}

const floorTo = (value: number, step: number) => Math.floor(value / step + 1e-9) * step;

// ---- HSC (NSW) ------------------------------------------------------------------------------------------------

type HscYear = { hsc: number[]; scaled: number[]; mean: number[] };
type HscCourse = { name: string; years: Record<string, HscYear> };
const hsc = hscData as unknown as { years: number[]; atar: Record<string, Point[]>; courses: HscCourse[] };

export const HSC_YEARS = hsc.years;
export const HSC_COURSES = hsc.courses.map((c) => c.name);
const hscByName = new Map(hsc.courses.map((c) => [c.name, c]));

export const isEnglish = (course: string) => course.startsWith('English');

/** Units a course counts for. Extension courses are 1 unit; Maths Extension 1 and 2 are 2 units each when both are taken. */
export function hscUnits(course: string, allCourses: string[]): 1 | 2 {
  if (course === 'Mathematics Extension 2') return 2;
  if (course === 'Mathematics Extension 1') return allCourses.includes('Mathematics Extension 2') ? 2 : 1;
  return /Extension|Studies of Religion I$/.test(course) ? 1 : 2;
}

/** UAC's percentile points for a course and year as (HSC mark per unit, scaled mark per unit), ascending. */
export function hscCurve(course: string, year: number): Point[] | null {
  const y = hscByName.get(course)?.years[year];
  if (!y) return null;
  // Courses under 40 students publish only the maximum and the mean.
  const pairs: Point[] = y.hsc.length > 1 ? y.hsc.map((h, i) => [h, y.scaled[i]]) : [[y.hsc[0], y.scaled[0]], [y.mean[0], y.mean[1]]];
  const byMark = new Map<number, number>([[0, 0]]);
  for (const [h, s] of pairs) byMark.set(h, Math.max(byMark.get(h) ?? 0, s));
  return [...byMark].sort((a, b) => a[0] - b[0]);
}

/** Scaled mark per unit (0–50) for an HSC mark given per unit (0–50). Null when UAC has no data for that year. */
export function hscScaled(course: string, markPerUnit: number, year: number): number | null {
  const curve = hscCurve(course, year);
  return curve ? interpolate(curve, markPerUnit) : null;
}

export type HscRow = { course: string; mark: number | null };
export type HscYearResult = {
  /** Scaled mark per unit for each row; null when the row is empty. */
  scaled: (number | null)[];
  /** True where the year had no data and the average of the other years was used. */
  estimated: boolean[];
  /** Units of each row that count towards the aggregate. */
  counted: number[];
  aggregate: number | null;
  atar: number | null;
};
export type HscResult = { units: number; englishUnits: number; eligible: boolean; years: Record<number, HscYearResult> };

/** Null below the lowest ATAR in UAC's table (50.00), where there is nothing to read the aggregate against. */
function hscAtar(aggregate: number, year: number): number | null {
  const table = hsc.atar[year]; // [ATAR, lowest aggregate], descending
  if (aggregate >= table[0][1]) return 99.95;
  if (aggregate < table[table.length - 1][1]) return null;
  const ascending = table.map(([atar, agg]): Point => [agg, atar]).reverse();
  return floorTo(interpolate(ascending, aggregate), 0.05);
}

export function hscCalculate(rows: HscRow[]): HscResult {
  const names = rows.map((r) => r.course);
  const filled = rows.map((r) => r.course !== '' && r.mark !== null);
  const units: number[] = rows.map((r) => (r.course ? hscUnits(r.course, names) : 0));
  const totalUnits = units.reduce((sum, u, i) => sum + (filled[i] ? u : 0), 0);
  const englishUnits = units.reduce((sum, u, i) => sum + (filled[i] && isEnglish(rows[i].course) ? u : 0), 0);
  const eligible = totalUnits >= 10 && englishUnits >= 2;

  const years: Record<number, HscYearResult> = {};
  for (const year of HSC_YEARS) {
    const scaled: (number | null)[] = [];
    const estimated: boolean[] = [];
    rows.forEach((row, i) => {
      if (!filled[i]) return void (scaled.push(null), estimated.push(false));
      const perUnit = row.mark! / (units[i] === 2 ? 2 : 1);
      const exact = hscScaled(row.course, perUnit, year);
      if (exact !== null) return void (scaled.push(exact), estimated.push(false));
      const others = HSC_YEARS.map((y) => hscScaled(row.course, perUnit, y)).filter((v) => v !== null);
      scaled.push(others.length ? others.reduce((a, b) => a + b, 0) / others.length : null);
      estimated.push(true);
    });

    // Best 2 units of English, then the best 8 of everything left.
    const pool = rows.flatMap((row, i) =>
      scaled[i] === null ? [] : Array.from({ length: units[i] }, () => ({ row: i, mark: scaled[i]!, english: isEnglish(row.course) })),
    );
    pool.sort((a, b) => b.mark - a.mark);
    const english = pool.filter((u) => u.english).slice(0, 2);
    const rest = pool.filter((u) => !english.includes(u)).slice(0, 8);
    const used = [...english, ...rest];
    const counted = rows.map((_, i) => used.filter((u) => u.row === i).length);
    const aggregate = eligible ? used.reduce((sum, u) => sum + u.mark, 0) : null;
    years[year] = { scaled, estimated, counted, aggregate, atar: aggregate === null ? null : hscAtar(aggregate, year) };
  }
  return { units: totalUnits, englishUnits, eligible, years };
}

// ---- VCE (VIC) ------------------------------------------------------------------------------------------------

type VceStudy = { code: string; name: string; mean: number; scaled: number[] };
const vce = vceData as unknown as { year: number; studies: VceStudy[]; atar: Point[] };

export const VCE_YEAR = vce.year;
export const VCE_STUDIES = vce.studies.map((s) => s.name);
export const VCE_ATAR_TABLE = vce.atar;
const vceByName = new Map(vce.studies.map((s) => [s.name, s]));
const VCE_ENGLISH = new Set(['EN', 'EF', 'EG', 'LI']);

/** VTAC's table for a study as (study score, scaled score), ascending from 0. */
export function vceCurve(study: string): Point[] | null {
  const s = vceByName.get(study);
  return s ? [[0, 0], ...s.scaled.map((v, i): Point => [20 + 5 * i, v])] : null;
}

export type VceRow = { study: string; score: number | null };
export type VceResult = {
  scaled: (number | null)[];
  /** 'primary' = one of the primary four, 'increment' = 10% of a fifth or sixth study, null = not counted. */
  role: ('primary' | 'increment' | null)[];
  aggregate: number | null;
  atar: number | null;
  /** True when the aggregate is above the top row VTAC publishes (99.90). */
  aboveTable: boolean;
  hasEnglish: boolean;
  studies: number;
};

export function vceCalculate(rows: VceRow[]): VceResult {
  const scaled = rows.map((r) => {
    const curve = r.score === null ? null : vceCurve(r.study);
    return curve ? interpolate(curve, r.score!) : null;
  });
  const entries = rows
    .map((r, i) => ({ i, value: scaled[i], english: VCE_ENGLISH.has(vceByName.get(r.study)?.code ?? '') }))
    .filter((e): e is { i: number; value: number; english: boolean } => e.value !== null)
    .sort((a, b) => b.value - a.value);
  const english = entries.find((e) => e.english);
  const role: VceResult['role'] = rows.map(() => null);
  const base = { scaled, role, hasEnglish: Boolean(english), studies: entries.length, aboveTable: false };
  if (!english || entries.length < 4) return { ...base, aggregate: null, atar: null };

  const others = entries.filter((e) => e !== english);
  const primary = [english, ...others.slice(0, 3)];
  const increments = others.slice(3, 5);
  primary.forEach((e) => (role[e.i] = 'primary'));
  increments.forEach((e) => (role[e.i] = 'increment'));
  const aggregate = primary.reduce((s, e) => s + e.value, 0) + increments.reduce((s, e) => s + e.value * 0.1, 0);

  const table = vce.atar; // [ATAR, minimum aggregate], ascending
  if (aggregate < table[0][1]) return { ...base, aggregate, atar: null };
  const top = table[table.length - 1];
  if (aggregate >= top[1]) return { ...base, aggregate, atar: top[0], aboveTable: true };
  const atar = floorTo(interpolate(table.map(([a, agg]): Point => [agg, a]), aggregate), 0.05);
  return { ...base, aggregate, atar };
}

// ---- SACE (SA, NT) --------------------------------------------------------------------------------------------

const sace = saceData as unknown as { year: number; source: string; atar: Point[] };
export const SACE_YEAR = sace.year;
export const SACE_SOURCE = sace.source;
const saceAtarByAggregate = new Map(sace.atar.map(([agg, atar]) => [agg.toFixed(2), atar]));

/** SATAC's published ATAR for a university aggregate, which the table lists in steps of 0.05. */
export function saceAtar(aggregate: number): number {
  return saceAtarByAggregate.get(floorTo(Math.min(aggregate, 90), 0.05).toFixed(2)) ?? 0;
}

/** Lowest university aggregate that reaches the given ATAR in SATAC's table. */
export function saceAggregateFor(atar: number): number | null {
  const rows = sace.atar.filter(([, a]) => a >= atar);
  return rows.length ? rows[rows.length - 1][0] : null;
}

export const SACE_CURRENT_YEAR = 2026;
/** Official SACE Board learning areas, used to recognise a valid pair of 10-credit TAS. */
export const SACE_AREAS = [
  'Arts',
  'Business, Enterprise and Technology',
  'Cross-disciplinary',
  'English',
  'Health and Physical Education',
  'Humanities and Social Sciences',
  'Languages',
  'Mathematics',
  'Sciences',
] as const;
export type SaceKind = 'tas' | 'recognised';
export type SaceRow = {
  subject: string;
  credits: 10 | 20;
  scaled: number | null;
  /** Default 'tas'. Recognised Studies may only count in the flexible option, up to 20 credits. */
  kind?: SaceKind;
  /** Calendar year the subject was completed, as on the statement. */
  year?: number;
  /** SACE learning area; two 10-credit TAS in the same area form a valid pair. */
  area?: string;
};
export type SaceUse = 'first60' | 'flexible' | 'flexible-half' | null;
export type SaceResult = {
  use: SaceUse[];
  first60: number;
  flexible: number;
  aggregate: number | null;
  atar: number | null;
  credits: number;
  twentyCreditSubjects: number;
  /** True when this row is a filled subject that is precluded from counting. */
  precluded: boolean[];
  /** Other row index when this 10-credit TAS is used as a valid pair in the first 60 credits. */
  pairPartner: (number | null)[];
  recognisedCreditsCounted: number;
};

const subjectKey = (name: string) => name.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

type SaceEntry = {
  i: number;
  subject: string;
  key: string;
  credits: 10 | 20;
  scaled: number;
  kind: SaceKind;
  area: string;
};

const saceKind = (row: SaceRow): SaceKind => row.kind ?? 'tas';

/** Non-overlapping pair subsets of 10-credit TAS that share a learning area. */
function sacePairSubsets(tens: SaceEntry[]): { pairs: [SaceEntry, SaceEntry][]; leftover: SaceEntry[] }[] {
  const byArea = new Map<string, SaceEntry[]>();
  for (const e of tens) {
    if (!e.area) continue;
    const list = byArea.get(e.area) ?? [];
    list.push(e);
    byArea.set(e.area, list);
  }
  const areaLists = [...byArea.values()];

  const matchings = (list: SaceEntry[]): [SaceEntry, SaceEntry][][] => {
    if (list.length < 2) return [[]];
    const [first, ...rest] = list;
    const without = matchings(rest);
    const withPairs: [SaceEntry, SaceEntry][][] = [];
    rest.forEach((partner, idx) => {
      const remaining = rest.filter((_, j) => j !== idx);
      for (const m of matchings(remaining)) withPairs.push([[first, partner], ...m]);
    });
    return [...without, ...withPairs];
  };

  // Cartesian product of per-area matchings, including the empty matching.
  let options: [SaceEntry, SaceEntry][][] = [[]];
  for (const list of areaLists) {
    const next: [SaceEntry, SaceEntry][][] = [];
    for (const left of options) for (const m of matchings(list)) next.push([...left, ...m]);
    options = next;
  }

  return options.map((pairs) => {
    const used = new Set(pairs.flatMap((p) => p));
    return { pairs, leftover: tens.filter((e) => !used.has(e)) };
  });
}

function saceFlexible(rest: SaceEntry[]): { total: number; credits: number; picks: SaceUse[]; recognisedCredits: number } {
  let best = { total: -1, credits: -1, picks: rest.map(() => null as SaceUse), recognisedCredits: 0 };
  const walk = (index: number, creditsLeft: number, total: number, recLeft: number, picks: SaceUse[]) => {
    if (index === rest.length) {
      const used = 30 - creditsLeft;
      if (used === 30 && total > best.total) best = { total, credits: used, picks: [...picks], recognisedCredits: 20 - recLeft };
      return;
    }
    const r = rest[index];
    walk(index + 1, creditsLeft, total, recLeft, [...picks, null]);
    if (r.kind === 'recognised') {
      if (r.credits <= creditsLeft && r.credits <= recLeft) {
        walk(index + 1, creditsLeft - r.credits, total + r.scaled, recLeft - r.credits, [...picks, 'flexible']);
      }
      return;
    }
    if (r.credits === 10 && creditsLeft >= 10) walk(index + 1, creditsLeft - 10, total + r.scaled, recLeft, [...picks, 'flexible']);
    if (r.credits === 20 && creditsLeft >= 20) walk(index + 1, creditsLeft - 20, total + r.scaled, recLeft, [...picks, 'flexible']);
    if (r.credits === 20 && creditsLeft >= 10) walk(index + 1, creditsLeft - 10, total + r.scaled / 2, recLeft, [...picks, 'flexible-half']);
  };
  walk(0, 30, 0, 20, []);
  return best;
}

/**
 * University aggregate: the best three 20-credit Tertiary Admissions Subjects, or valid pairs of
 * 10-credit TAS from the same learning area (60 credits), plus the best 30 credits from what is left.
 * A 20-credit TAS may count in the flexible option in full or as half. Recognised Studies may only
 * count in the flexible option, to a maximum of 20 credits. A 10-credit and a 20-credit version of
 * the same subject cannot both count; if a TAS and Recognised Studies share a name, only the TAS counts.
 */
export function saceCalculate(rows: SaceRow[]): SaceResult {
  const entries: SaceEntry[] = rows
    .map((r, i) => ({
      i,
      subject: r.subject,
      key: subjectKey(r.subject),
      credits: r.credits,
      scaled: r.scaled,
      kind: saceKind(r),
      area: (r.area ?? '').trim(),
    }))
    .filter((e): e is SaceEntry => e.scaled !== null);

  const drop = new Set<number>();
  const byKey = new Map<string, SaceEntry[]>();
  for (const e of entries) {
    const list = byKey.get(e.key) ?? [];
    list.push(e);
    byKey.set(e.key, list);
  }
  for (const group of byKey.values()) {
    // Rows left unnamed are different subjects, not duplicates of each other.
    if (group.length < 2 || group[0].key === '') continue;
    const tas = group.filter((e) => e.kind === 'tas');
    const rec = group.filter((e) => e.kind === 'recognised');
    if (tas.length > 0) rec.forEach((e) => drop.add(e.i));
    const keepable = tas.length > 0 ? tas : rec;
    if (keepable.length >= 2) {
      const ranked = [...keepable].sort((a, b) => b.scaled - a.scaled || b.credits - a.credits);
      ranked.slice(1).forEach((e) => drop.add(e.i));
    }
  }

  const eligible = entries.filter((e) => !drop.has(e.i));
  const use: SaceUse[] = rows.map(() => null);
  const pairPartner: (number | null)[] = rows.map(() => null);
  const precluded = rows.map((_, i) => drop.has(i));
  const credits = eligible.reduce((s, r) => s + r.credits, 0);
  const twentyCreditSubjects = eligible.filter((r) => r.kind === 'tas' && r.credits === 20).length;
  const base = { use, credits, twentyCreditSubjects, precluded, pairPartner, recognisedCreditsCounted: 0 };

  const twenties = eligible.filter((e) => e.kind === 'tas' && e.credits === 20);
  const tens = eligible.filter((e) => e.kind === 'tas' && e.credits === 10);
  type Block = { members: SaceEntry[]; score: number };
  let best: { total: number; first: Block[]; flex: ReturnType<typeof saceFlexible>; rest: SaceEntry[] } | null = null;

  for (const option of sacePairSubsets(tens)) {
    const blocks: Block[] = [
      ...twenties.map((e) => ({ members: [e], score: e.scaled })),
      ...option.pairs.map(([a, b]) => ({ members: [a, b], score: a.scaled + b.scaled })),
    ];
    if (blocks.length < 3) continue;
    for (let i = 0; i < blocks.length; i++) {
      for (let j = i + 1; j < blocks.length; j++) {
        for (let k = j + 1; k < blocks.length; k++) {
          const first = [blocks[i], blocks[j], blocks[k]];
          const used = new Set(first.flatMap((b) => b.members));
          const rest = eligible.filter((e) => !used.has(e));
          const flex = saceFlexible(rest);
          if (flex.credits !== 30) continue;
          const total = first.reduce((s, b) => s + b.score, 0) + flex.total;
          if (!best || total > best.total) best = { total, first, flex, rest };
        }
      }
    }
  }

  if (!best) return { ...base, first60: 0, flexible: 0, aggregate: null, atar: null };

  const first60 = best.first.reduce((s, b) => s + b.score, 0);
  for (const block of best.first) {
    if (block.members.length === 2) {
      pairPartner[block.members[0].i] = block.members[1].i;
      pairPartner[block.members[1].i] = block.members[0].i;
    }
    block.members.forEach((e) => (use[e.i] = 'first60'));
  }
  best.rest.forEach((e, k) => (use[e.i] = best!.flex.picks[k]));
  return {
    ...base,
    first60,
    flexible: best.flex.total,
    aggregate: best.total,
    atar: saceAtar(best.total),
    recognisedCreditsCounted: best.flex.recognisedCredits,
  };
}

// SATAC's numeric value for each SACE grade, used to build the raw score out of 15.
export const SACE_GRADES = ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'D-', 'E+', 'E', 'E-'] as const;
export type SaceGrade = (typeof SACE_GRADES)[number];
export const saceGradeValue = (grade: SaceGrade) => 15 - SACE_GRADES.indexOf(grade);

// ---- QCE (QLD) ------------------------------------------------------------------------------------------------
// QTAC publishes scaled results per subject, but not how a Tertiary Entrance Aggregate (TEA) converts to an ATAR,
// so this stops at the TEA.

type QceGeneral = { code: string; name: string; raw: number[]; scaled: number[] };
type QceApplied = { code: string; name: string; grades: Record<string, number> };
const qce = qceData as unknown as { year: number; general: QceGeneral[]; applied: QceApplied[]; vet: { level: string; scaled: number }[] };

export const QCE_YEAR = qce.year;
export const QCE_GENERAL = qce.general.map((s) => s.name);
export const QCE_APPLIED = qce.applied.map((s) => s.name);
export const QCE_VET = qce.vet.map((v) => v.level);
const qceGeneralByName = new Map(qce.general.map((s) => [s.name, s]));
const qceAppliedByName = new Map(qce.applied.map((s) => [s.name, s]));
const qceVetByLevel = new Map(qce.vet.map((v) => [v.level, v.scaled]));

/** QTAC's five percentile points for a General subject as (raw result, scaled result), ascending. */
export function qceCurve(subject: string): Point[] | null {
  const s = qceGeneralByName.get(subject);
  return s ? s.raw.map((r, i): Point => [r, s.scaled[i]]) : null;
}

/** Grades QTAC reports a scaled result for in an Applied subject: those that fall on a published percentile. */
export const qceAppliedGrades = (subject: string) => Object.keys(qceAppliedByName.get(subject)?.grades ?? {}).sort();

export type QceKind = 'general' | 'applied' | 'vet';
export type QceRow = { kind: QceKind; subject: string; raw: number | null; grade: string };
export type QceScaled = {
  value: number;
  /** 'below' / 'above': outside the 25th–99th percentile range QTAC publishes, so the value is the nearest published one. */
  range: 'inside' | 'below' | 'above';
};

export function qceScaled(row: QceRow): QceScaled | null {
  if (row.kind === 'vet') {
    const value = qceVetByLevel.get(row.subject);
    return value === undefined ? null : { value, range: 'inside' };
  }
  if (row.kind === 'applied') {
    const value = qceAppliedByName.get(row.subject)?.grades[row.grade];
    return value === undefined ? null : { value, range: 'inside' };
  }
  const curve = qceCurve(row.subject);
  if (!curve || row.raw === null) return null;
  const range = row.raw < curve[0][0] ? 'below' : row.raw > curve[curve.length - 1][0] ? 'above' : 'inside';
  return { value: interpolate(curve, row.raw), range };
}

export type QceResult = { scaled: (QceScaled | null)[]; counted: boolean[]; tea: number | null; results: number };

/** TEA: the best five scaled results, of which at most one may be an Applied subject or a VET qualification. */
export function qceCalculate(rows: QceRow[]): QceResult {
  const scaled = rows.map(qceScaled);
  const entries = scaled
    .map((s, i) => ({ i, value: s?.value ?? null, general: rows[i].kind === 'general' }))
    .filter((e): e is { i: number; value: number; general: boolean } => e.value !== null)
    .sort((a, b) => b.value - a.value);
  const generals = entries.filter((e) => e.general);
  const other = entries.find((e) => !e.general);
  const sum = (list: { value: number }[]) => list.reduce((s, e) => s + e.value, 0);
  const options = [generals.length >= 5 ? generals.slice(0, 5) : null, other && generals.length >= 4 ? [...generals.slice(0, 4), other] : null]
    .filter((o) => o !== null)
    .sort((a, b) => sum(b) - sum(a));
  const best = options[0];
  const counted = rows.map((_, i) => Boolean(best?.some((e) => e.i === i)));
  return { scaled, counted, tea: best ? sum(best) : null, results: entries.length };
}

// ---- WACE (WA) ------------------------------------------------------------------------------------------------
// TISC publishes how scaled scores were distributed in each course, not how a mark becomes a scaled score,
// so this starts from the scaled scores on a student's results.

export type WaceCourse = {
  name: string;
  students: number;
  mean?: number;
  sd?: number;
  min?: number;
  max?: number;
  p90?: number;
  p75?: number;
  p50?: number;
  p25?: number;
};
const wace = waceData as unknown as { year: number; courses: WaceCourse[]; atar: Point[] };

export const WACE_YEAR = wace.year;
export const WACE_COURSES = wace.courses.map((c) => c.name);
export const WACE_STATISTICS = wace.courses;
export const WACE_MAX_TEA = 430;

const WACE_MATHS_BONUS = ['Mathematics Methods', 'Mathematics Specialist'];
// Languages examined under a single name; the rest are named "<language>: Background, First or Second Language".
const WACE_SINGLE_LANGUAGES = new Set(
  'Arabic Bengali Bosnian Croatian Dutch Filipino Hebrew Hungarian Persian Polish Portuguese Russian Serbian Sinhala Spanish Swedish Turkish Vietnamese'
    .split(' ')
    .concat('Modern Greek'),
);
const waceLanguage = (course: string) =>
  WACE_SINGLE_LANGUAGES.has(course) ? course : /: (Background|First|Second) Language$/.test(course) ? course.split(':')[0] : null;
// TISC's unacceptable course combinations: only the better score of each pair can count.
const WACE_UNACCEPTABLE: [string, string][] = [
  ['Chemistry', 'Integrated Science'],
  ['Physics', 'Integrated Science'],
  ['English as an Additional Language or Dialect', 'English'],
  ['English as an Additional Language or Dialect', 'Literature'],
  ['Mathematics Applications', 'Mathematics Specialist'],
];
function waceClash(a: string, b: string) {
  const language = waceLanguage(a);
  if (language !== null && language === waceLanguage(b)) return true; // two courses in the same language
  return WACE_UNACCEPTABLE.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
}

export type WaceRow = { course: string; scaled: number | null };
export type WaceResult = {
  /** 'four' = one of the best four, 'bonus' = adds only its 10% bonus, null = not counted. */
  role: ('four' | 'bonus' | null)[];
  bestFour: number | null;
  loteBonus: number;
  mathsBonus: number;
  tea: number | null;
  atar: number | null;
  /** True when the TEA is below the lowest row TISC publishes (ATAR 30.00). */
  belowTable: boolean;
  scores: number;
};

/** Null below the lowest row of TISC's summary table, where there is nothing to read the TEA against. */
function waceAtar(tea: number): number | null {
  const table = wace.atar; // [ATAR, minimum TEA], ascending
  if (tea < table[0][1]) return null;
  if (tea >= table[table.length - 1][1]) return 99.95;
  return floorTo(interpolate(table.map(([atar, minimum]): Point => [minimum, atar]), tea), 0.05);
}

/**
 * TEA: the best four scaled scores, plus 10% of the best language score and 10% of Mathematics Methods and of
 * Mathematics Specialist, whether or not those courses are in the best four. No more than two mathematics courses count.
 */
export function waceCalculate(rows: WaceRow[]): WaceResult {
  const entries = rows
    .map((r, i) => ({ i, course: r.course, value: r.scaled }))
    .filter((e): e is { i: number; course: string; value: number } => e.course !== '' && e.value !== null)
    .sort((a, b) => b.value - a.value);

  // Try every set of four that breaks no combination rule.
  let best: typeof entries | null = null;
  const sum = (list: { value: number }[]) => list.reduce((s, e) => s + e.value, 0);
  const walk = (index: number, picked: typeof entries) => {
    if (picked.length === 4) {
      if (!best || sum(picked) > sum(best)) best = picked;
      return;
    }
    for (let k = index; k < entries.length; k++) {
      const e = entries[k];
      const maths = picked.filter((p) => p.course.startsWith('Mathematics')).length;
      if (picked.some((p) => waceClash(p.course, e.course)) || (e.course.startsWith('Mathematics') && maths === 2)) continue;
      walk(k + 1, [...picked, e]);
    }
  };
  walk(0, []);
  const four = best as typeof entries | null;

  const lote = entries.find((e) => waceLanguage(e.course) !== null);
  const maths = entries.filter((e) => WACE_MATHS_BONUS.includes(e.course));
  const role: WaceResult['role'] = rows.map(() => null);
  const base = { role, scores: entries.length, belowTable: false };
  if (!four) return { ...base, bestFour: null, loteBonus: 0, mathsBonus: 0, tea: null, atar: null };

  [...(lote ? [lote] : []), ...maths].forEach((e) => (role[e.i] = 'bonus'));
  four.forEach((e) => (role[e.i] = 'four'));
  const loteBonus = lote ? lote.value * 0.1 : 0;
  const mathsBonus = sum(maths) * 0.1;
  const tea = sum(four) + loteBonus + mathsBonus;
  const atar = waceAtar(tea);
  return { ...base, bestFour: sum(four), loteBonus, mathsBonus, tea, atar, belowTable: atar === null };
}

// ---- TCE (TAS) ------------------------------------------------------------------------------------------------
// TASC publishes the range of course scores each award earned in each course. An award alone gives a range,
// so the TE score and ATAR come out as a range unless the student enters their exact course scores.

export const TCE_AWARDS = ['EA', 'HA', 'CA', 'SA'] as const;
export type TceAward = (typeof TCE_AWARDS)[number];
export type TceCourse = { code: string; name: string; awards: Record<TceAward, [min: number, max: number]> };
const tce = tceData as unknown as { year: number; courses: TceCourse[]; atar: Point[] };

export const TCE_YEAR = tce.year;
export const TCE_COURSES = tce.courses.map((c) => c.name);
export const TCE_STATISTICS = tce.courses;
const tceByName = new Map(tce.courses.map((c) => [c.name, c]));

export type TceRow = { course: string; award: TceAward | ''; score: number | null };
export type TceRange = [low: number, high: number];
export type TceResult = {
  /** Course score range for each row: the award's published range, or the exact score when one is entered. */
  scores: (TceRange | null)[];
  counted: boolean[];
  te: TceRange | null;
  atar: TceRange | null;
  courses: number;
};

export function tceScoreRange(row: TceRow): TceRange | null {
  const range = row.award ? tceByName.get(row.course)?.awards[row.award] : undefined;
  if (!range) return null;
  if (row.score === null) return range;
  const exact = Math.min(Math.max(row.score, range[0]), range[1]);
  return [exact, exact];
}

/** TASC lists an ATAR for each whole TE score; scores in between are read off a straight line. */
const tceAtar = (te: number) => floorTo(interpolate(tce.atar, te), 0.05);

/** TE score: the best five course scores, or four when only four courses were completed. */
export function tceCalculate(rows: TceRow[]): TceResult {
  const scores = rows.map(tceScoreRange);
  const entries = scores
    .map((range, i) => ({ i, range }))
    .filter((e): e is { i: number; range: TceRange } => e.range !== null)
    .sort((a, b) => b.range[0] + b.range[1] - (a.range[0] + a.range[1]));
  const used = entries.slice(0, 5);
  const counted = rows.map((_, i) => entries.length >= 4 && used.some((e) => e.i === i));
  if (entries.length < 4) return { scores, counted, te: null, atar: null, courses: entries.length };
  // The low and high ends each take their own best five, since a different course can win at each end.
  const end = (k: 0 | 1) =>
    entries
      .map((e) => e.range[k])
      .sort((a, b) => b - a)
      .slice(0, 5)
      .reduce((s, v) => s + v, 0);
  const te: TceRange = [end(0), end(1)];
  return { scores, counted, te, atar: [tceAtar(te[0]), tceAtar(te[1])], courses: entries.length };
}


// ---- BSSS (ACT) -----------------------------------------------------------------------------------------------
// Colleges scale T and H courses against each other and the AST. The student copies those scaled scores
// from the Tertiary Entrance Statement. The NSW/ACT Scaling Committee's aggregate-to-ATAR table is not published,
// so this stops at the aggregate.

export const ACT_TYPES = ['Major', 'Minor'] as const;
export type ActType = (typeof ACT_TYPES)[number];
export type ActRow = { course: string; type: ActType; scaled: number | null };
export type ActResult = {
  /** 1 for one of the best three majors, 0.6 for the next-best course, 0 if entered but not counted, null if empty. */
  weight: (number | null)[];
  weighted: (number | null)[];
  aggregate: number | null;
  majors: number;
  scores: number;
};

/**
 * Aggregate Score: the best three scaled scores from major courses, plus 0.6 of the next best scaled
 * course score (major or minor), as published by the ACT BSSS and UAC.
 */
export function actCalculate(rows: ActRow[]): ActResult {
  const entries = rows
    .map((r, i) => ({ i, type: r.type, value: r.scaled }))
    .filter((e): e is { i: number; type: ActType; value: number } => rows[e.i].course.trim() !== '' && e.value !== null)
    .sort((a, b) => b.value - a.value);
  const majors = entries.filter((e) => e.type === 'Major').sort((a, b) => b.value - a.value);
  const weight: (number | null)[] = rows.map(() => null);
  const weighted: (number | null)[] = rows.map(() => null);
  const base = { weight, weighted, majors: majors.length, scores: entries.length };
  if (majors.length < 3) return { ...base, aggregate: null };

  const bestMajors = majors.slice(0, 3);
  const rest = entries.filter((e) => !bestMajors.includes(e)).sort((a, b) => b.value - a.value);
  if (rest.length < 1) return { ...base, aggregate: null };

  let aggregate = 0;
  for (const e of bestMajors) {
    weight[e.i] = 1;
    weighted[e.i] = e.value;
    aggregate += e.value;
  }
  const next = rest[0];
  weight[next.i] = 0.6;
  weighted[next.i] = next.value * 0.6;
  aggregate += next.value * 0.6;
  for (const e of entries) {
    if (weight[e.i] === null) {
      weight[e.i] = 0;
      weighted[e.i] = 0;
    }
  }
  return { ...base, aggregate };
}

// ---- Published tables and their sources, for the "how it is calculated" sections (sections/Explained.tsx) ----------

/** [ATAR, lowest aggregate] by HSC year. */
export const HSC_ATAR_TABLES: Record<number, Point[]> = hsc.atar;
export const hscSource = (year: number) => hscData.source.replace('YEAR', String(year));
export const VCE_SOURCE = vceData.source;
export const QCE_SOURCE = qceData.source;
/** What each VET qualification level scaled to. */
export const QCE_VET_SCALED = qce.vet;
/** [ATAR, lowest TEA]. */
export const WACE_ATAR_TABLE = wace.atar;
export const WACE_ATAR_SOURCE = waceData.atarSource;
/** [whole TE score, ATAR]. */
export const TCE_ATAR_TABLE = tce.atar;
export const TCE_ATAR_SOURCE = tceData.atarSource;
