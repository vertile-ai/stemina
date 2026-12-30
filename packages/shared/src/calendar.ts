// School calendars: government-school term dates and senior exam windows per state, and where a learner's school year
// is on a given day. Hand-maintained from the official pages below; Catholic and independent schools can differ by a
// week or more, so the recommender uses this as a soft weight, never a gate (docs/recommender-plan.md §3).

export type StateCode = 'nsw' | 'vic' | 'qld' | 'sa' | 'wa' | 'tas' | 'act' | 'nt';
/** Senior certificate per state. NT students sit the SACE; TAS the TCE; the ACT its BSSS certificate. */
export type SeniorSystem = 'sace' | 'hsc' | 'vce' | 'qce' | 'wace' | 'tce' | 'act';

export const SYSTEM_OF: Record<StateCode, SeniorSystem> = {
  nsw: 'hsc',
  vic: 'vce',
  qld: 'qce',
  sa: 'sace',
  wa: 'wace',
  tas: 'tce',
  act: 'act',
  nt: 'sace',
};

/** Senior systems with topic placements (packages/content/curriculum.ts); content:check keeps this in step. */
export const PLACED_SYSTEMS: readonly SeniorSystem[] = ['sace', 'hsc'];

type Term = [string, string] | null;

/** Government-school term dates, ISO yyyy-mm-dd inclusive, index 0 = term 1. Unpublished terms are null (NT). */
export const TERMS: Record<StateCode, Record<number, Term[]>> = {
  // https://education.nsw.gov.au/schooling/calendars (Eastern division; Western division starts a week later)
  nsw: {
    2026: [['2026-02-02', '2026-04-02'], ['2026-04-22', '2026-07-03'], ['2026-07-21', '2026-09-25'], ['2026-10-13', '2026-12-17']],
    2027: [['2027-02-03', '2027-04-09'], ['2027-04-29', '2027-07-02'], ['2027-07-20', '2027-09-24'], ['2027-10-11', '2027-12-17']],
  },
  // https://www.vic.gov.au/school-term-dates-and-holidays-victoria
  vic: {
    2026: [['2026-01-28', '2026-04-02'], ['2026-04-20', '2026-06-26'], ['2026-07-13', '2026-09-18'], ['2026-10-05', '2026-12-18']],
    2027: [['2027-01-28', '2027-03-25'], ['2027-04-12', '2027-06-25'], ['2027-07-12', '2027-09-17'], ['2027-10-04', '2027-12-17']],
  },
  // https://education.qld.gov.au/about-us/calendar/term-dates
  qld: {
    2026: [['2026-01-27', '2026-04-02'], ['2026-04-20', '2026-06-26'], ['2026-07-13', '2026-09-18'], ['2026-10-06', '2026-12-11']],
    2027: [['2027-01-27', '2027-03-25'], ['2027-04-12', '2027-06-25'], ['2027-07-12', '2027-09-17'], ['2027-10-05', '2027-12-10']],
  },
  // https://www.education.sa.gov.au/teaching/term-dates
  sa: {
    2026: [['2026-01-27', '2026-04-10'], ['2026-04-27', '2026-07-03'], ['2026-07-20', '2026-09-25'], ['2026-10-12', '2026-12-11']],
    2027: [['2027-01-27', '2027-04-09'], ['2027-04-26', '2027-07-02'], ['2027-07-19', '2027-09-24'], ['2027-10-11', '2027-12-10']],
  },
  // https://www.education.wa.edu.au/future-term-dates
  wa: {
    2026: [['2026-02-02', '2026-04-02'], ['2026-04-20', '2026-07-03'], ['2026-07-20', '2026-09-25'], ['2026-10-12', '2026-12-17']],
    2027: [['2027-02-01', '2027-04-09'], ['2027-04-27', '2027-07-02'], ['2027-07-19', '2027-09-24'], ['2027-10-11', '2027-12-16']],
  },
  // https://www.decyp.tas.gov.au/learning/term-dates/
  tas: {
    2026: [['2026-02-05', '2026-04-17'], ['2026-05-04', '2026-07-10'], ['2026-07-27', '2026-10-02'], ['2026-10-19', '2026-12-18']],
    2027: [['2027-02-04', '2027-04-09'], ['2027-04-26', '2027-07-02'], ['2027-07-19', '2027-09-24'], ['2027-10-11', '2027-12-16']],
  },
  // https://www.act.gov.au (public holidays and school terms)
  act: {
    2026: [['2026-02-02', '2026-04-02'], ['2026-04-21', '2026-07-03'], ['2026-07-21', '2026-09-25'], ['2026-10-13', '2026-12-18']],
    2027: [['2027-02-02', '2027-04-09'], ['2027-04-28', '2027-07-02'], ['2027-07-20', '2027-09-24'], ['2027-10-12', '2027-12-17']],
  },
  // https://nt.gov.au/learning/primary-and-secondary-students/school-term-dates-in-nt (terms not yet published: null)
  nt: {
    2026: [['2026-01-28', '2026-04-02'], null, null, null],
    2027: [['2027-01-27', '2027-04-02'], null, null, ['2027-10-04', '2027-12-10']],
  },
};

/** Senior written-exam windows per system and calendar year, plus per-subject exam dates where known. */
export const EXAMS: Record<SeniorSystem, Record<number, { start: string; end: string; subjects?: Record<string, string> }>> = {
  // https://www.educationstandards.nsw.edu.au (HSC exam timetable)
  hsc: { 2026: { start: '2026-10-13', end: '2026-11-05' } },
  // https://www.vcaa.vic.edu.au (VCE exam timetable)
  vce: { 2026: { start: '2026-10-27', end: '2026-11-18' }, 2027: { start: '2027-10-26', end: '2027-11-17' } },
  // https://www.qcaa.qld.edu.au (external assessment timetable)
  qce: { 2026: { start: '2026-10-26', end: '2026-11-17' } },
  // https://www.sace.sa.edu.au (Stage 2 exam timetable)
  sace: {
    2026: {
      start: '2026-11-02',
      end: '2026-11-13',
      subjects: {
        'sace-methods': '2026-11-02',
        'sace-general': '2026-11-02',
        'sace-chemistry': '2026-11-04',
        'sace-physics': '2026-11-05',
        'sace-biology': '2026-11-06',
        'sace-specialist': '2026-11-10',
      },
    },
  },
  // https://www.scsa.wa.edu.au (WACE exam timetable)
  wace: { 2026: { start: '2026-10-28', end: '2026-11-19' } },
  // No central maths/science exam data for the TCE; the ACT has no external exams.
  tce: {},
  act: {},
};

/** Each state's time zone, so "today" is the learner's calendar date, not the server's. */
const ZONE: Record<StateCode, string> = {
  nsw: 'Australia/Sydney',
  act: 'Australia/Sydney',
  vic: 'Australia/Melbourne',
  tas: 'Australia/Hobart',
  qld: 'Australia/Brisbane',
  sa: 'Australia/Adelaide',
  wa: 'Australia/Perth',
  nt: 'Australia/Darwin',
};

/** Approximate calendar for a year (or term) with no data: month-day ranges close to the national pattern. */
const GENERIC: [string, string][] = [['02-01', '04-10'], ['04-27', '07-03'], ['07-20', '09-25'], ['10-12', '12-15']];

/** The zone for "today" when the learner's state is unknown (the app's default time zone). */
const DEFAULT_ZONE = 'Australia/Adelaide';

const dayIn = (timeZone: string, date: Date) => new Intl.DateTimeFormat('en-CA', { timeZone }).format(date); // yyyy-mm-dd
const localDay = (state: StateCode | null, date: Date) => dayIn(state ? ZONE[state] : DEFAULT_ZONE, date);
const dayNumber = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86_400_000;

export interface SchoolPosition {
  calendarYear: number;
  term: 1 | 2 | 3 | 4;
  inHoliday: boolean;
  semester: 1 | 2;
}

/**
 * Where a state's school year is on `date`. In holidays returns the next term with inHoliday true (after term 4 it
 * stays term 4 of that year; before term 1 it is term 1). Semester 1 = terms 1–2. Years or terms with no data, and an
 * unknown state (null), use an approximate generic calendar.
 */
export function schoolPosition(state: StateCode | null, date: Date): SchoolPosition {
  const today = localDay(state, date);
  const year = +today.slice(0, 4);
  const known = (state && TERMS[state][year]) || [];
  const terms = GENERIC.map(([s, e], i) => known[i] ?? ([`${year}-${s}`, `${year}-${e}`] as [string, string]));
  let term = 4;
  let inHoliday = true;
  for (let i = 0; i < 4; i++) {
    const [start, end] = terms[i];
    if (today > end) continue;
    term = i + 1;
    inHoliday = today < start;
    break;
  }
  return { calendarYear: year, term: term as SchoolPosition['term'], inHoliday, semester: term <= 2 ? 1 : 2 };
}

/**
 * Days until this learner's exam: the subject's date if known, else the start of the system's exam window (0 while
 * the window is under way). Null when the system has no exam this calendar year or it is already past.
 */
export function daysToExam(state: StateCode, subjectId: string | null, date: Date): number | null {
  const today = localDay(state, date);
  const exam = EXAMS[SYSTEM_OF[state]][+today.slice(0, 4)];
  if (!exam) return null;
  const subject = subjectId ? exam.subjects?.[subjectId] : undefined;
  if (today > (subject ?? exam.end)) return null;
  return Math.max(0, dayNumber(subject ?? exam.start) - dayNumber(today));
}

/**
 * The learner's school year today: the year they gave at onboarding plus the calendar years since then (an Australian
 * school year is a calendar year), in their time zone. Past Year 12 (they have left school), or no year given: null.
 */
export function effectiveSchoolYear(schoolYear: number | null, onboardedAt: Date | null, now: Date, timeZone = DEFAULT_ZONE): number | null {
  if (!schoolYear) return null;
  const year = schoolYear + (onboardedAt ? +dayIn(timeZone, now).slice(0, 4) - +dayIn(timeZone, onboardedAt).slice(0, 4) : 0);
  return year > 12 ? null : year;
}
