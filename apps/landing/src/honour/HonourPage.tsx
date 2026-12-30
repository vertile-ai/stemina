// The NSW HSC honour roll pages: an index of schools and one page per school, by year and by course. Prerendered with
// all their numbers as text; the browser keeps that HTML and never loads this module or its data (see Root.tsx).
import type { ReactElement, ReactNode } from 'react';
import history from '../data/nsw-band6-history.json';
import { HONOUR_DATA, HONOUR_SCHOOLS, type HonourSchoolPage } from '../data/honour-schools';
import { type Band6History, HONOUR_BASE, type HonourSchool, NSW_HONOUR_UNAVAILABLE } from '../data/nsw-honour';
import { type Head, honourIndexHead, honourSchoolHead } from '../head';
import { Section, fine, wrap } from '../ui';
import { HonourShell } from './HonourShell';

const HISTORY = history as Band6History;
const CALCULATOR = '/tools/atar-calculator/nsw';
const NEWEST = HONOUR_DATA[0].year;
const OLDEST = HONOUR_DATA[HONOUR_DATA.length - 1].year;

// Year columns of the history file that hold course data for some school. The unnamed course ("") is not a course.
const COURSE_COLUMNS = HISTORY.years
  .map((year, i) => ({ year, i }))
  .filter(({ i }) => Object.values(HISTORY.schools).some((courses) => Object.entries(courses).some(([c, v]) => c !== '' && v[i] > 0)));
const NO_COURSES = HISTORY.years.filter((y) => !COURSE_COLUMNS.some((c) => c.year === y));

const number = (n: number) => n.toLocaleString('en-AU');
const dash = '–';
function ordinal(n: number) {
  const suffix = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th';
  return `${number(n)}${suffix}`;
}

/** The school's row in a year's list, with its rank, under any of its spellings. */
function entry(school: HonourSchoolPage, year: (typeof HONOUR_DATA)[number]): (HonourSchool & { rank: number }) | undefined {
  const i = year.schools.findIndex((s) => school.names.includes(s.name));
  return i < 0 ? undefined : { ...year.schools[i], rank: i + 1 };
}

const headBase = 'px-3 py-2.5 text-xs font-semibold whitespace-nowrap text-muted';
const head = `${headBase} text-right`;
const cell = 'px-3 py-2.5 text-right whitespace-nowrap text-ink-2';
const row = 'border-b border-line-2 last:border-b-0';
const link = 'underline underline-offset-4 hover:text-ink';

function Table({ children }: { children: ReactNode }) {
  return (
    <div className="mt-6 overflow-x-auto rounded-sm border border-line bg-paper">
      <table className="w-full">{children}</table>
    </div>
  );
}

function Hero({ title, lead }: { title: string; lead: string }) {
  return (
    <div className="bg-navy pt-5 pb-8 text-on-navy sm:pt-6 sm:pb-10">
      <div className={wrap}>
        <h1 className="font-display text-xl leading-tight font-semibold tracking-tight text-on-navy sm:text-2xl">{title}</h1>
        <p className="mt-2 max-w-[760px] text-sm text-on-navy-2 sm:text-base">{lead}</p>
      </div>
    </div>
  );
}

function FinePrint({ extra, links }: { extra?: string; links: [href: string, label: string][] }) {
  return (
    <div className={`${wrap} pb-12`}>
      <p className={fine}>
        Source: NESA HSC merit lists, Distinguished Achievers and Top Achievers in Course. A student’s results are listed under
        their main school. Students counts those with at least one top-band result. Rank orders schools by their number of Band 6
        and E4 results, so larger schools tend to rank higher.
        {NSW_HONOUR_UNAVAILABLE.length > 0 &&
          ` NESA’s Distinguished Achievers index is not available for ${NSW_HONOUR_UNAVAILABLE.join(' and ')}, so those years are not listed.`}
        {extra && ` ${extra}`}
      </p>
      <nav aria-label="Related pages" className="mt-4 flex flex-wrap gap-5 text-sm font-semibold text-ink-2">
        {links.map(([href, label]) => (
          <a key={href} href={href} className={link}>
            {label}
          </a>
        ))}
      </nav>
    </div>
  );
}

function IndexPage() {
  const rows = HONOUR_SCHOOLS.map((school) => ({ school, latest: entry(school, HONOUR_DATA[0]) })).sort(
    (a, b) => (a.latest?.rank ?? Infinity) - (b.latest?.rank ?? Infinity) || a.school.name.localeCompare(b.school.name),
  );
  return (
    <HonourShell>
      <Hero
        title="NSW HSC honour roll by school"
        lead={`Band 6 and E4 results for ${number(HONOUR_SCHOOLS.length)} NSW schools, counted from NESA’s published merit lists. Pick a school to see its results by year and by course.`}
      />
      <div className={wrap}>
        <Table>
          <thead>
            <tr className="border-b-2 border-ink">
              <th className={`${headBase} w-12 text-left`}>#</th>
              <th className={`${headBase} text-left`}>School</th>
              <th className={head}>Band 6 / E4 ({NEWEST})</th>
              <th className={head}>Students</th>
              <th className={head}>State ranks</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ school, latest }) => (
              <tr key={school.slug} className={row}>
                <td className="px-3 py-2.5 text-ink-2">{latest ? latest.rank : dash}</td>
                <td className="px-3 py-2.5 font-semibold">
                  <a href={school.path} className="underline-offset-4 hover:underline">
                    {school.name}
                  </a>
                </td>
                <td className={cell}>{latest ? number(latest.topBand) : dash}</td>
                <td className={cell}>{latest ? number(latest.students) : dash}</td>
                <td className={cell}>{latest ? latest.stateRanks : dash}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      </div>
      <FinePrint links={[[CALCULATOR, 'NSW HSC ATAR calculator']]} />
    </HonourShell>
  );
}

function SchoolPage({ school }: { school: HonourSchoolPage }) {
  const years = HONOUR_DATA.map((d) => ({ year: d.year, total: d.schools.length, e: entry(school, d) }));
  const last = years.find((y) => y.e)!;
  // The school's courses over its spellings (the spellings never share a year, so adding merges them).
  const courses = new Map<string, number[]>();
  for (const name of school.names) {
    for (const [course, counts] of Object.entries(HISTORY.schools[name] ?? {})) {
      if (course === '') continue;
      const sum = courses.get(course) ?? counts.map(() => 0);
      courses.set(course, sum.map((v, i) => v + counts[i]));
    }
  }
  const newest = COURSE_COLUMNS[0]?.i;
  const courseRows = [...courses]
    .filter(([, counts]) => COURSE_COLUMNS.some(({ i }) => counts[i] > 0))
    .sort(([a, ca], [b, cb]) => cb[newest] - ca[newest] || a.localeCompare(b));
  const extra = NO_COURSES.length > 0 ? `Course figures are not available for ${NO_COURSES.join(' and ')}.` : undefined;

  return (
    <HonourShell>
      <Hero
        title={`${school.name}: HSC Band 6 results`}
        lead={`In ${last.year}, ${school.name} students earned ${number(last.e!.topBand)} Band 6 and E4 results, the ${ordinal(last.e!.rank)} highest count of ${number(last.total)} NSW schools on the honour roll.`}
      />
      <Section id="by-year" title="By year">
        <Table>
          <thead>
            <tr className="border-b-2 border-ink">
              <th className={`${headBase} text-left`}>Year</th>
              <th className={head}>Rank</th>
              <th className={head}>Band 6 / E4</th>
              <th className={head}>Students</th>
              <th className={head}>Per student</th>
              <th className={head}>State ranks</th>
            </tr>
          </thead>
          <tbody>
            {years.map(({ year, e }) => (
              <tr key={year} className={row}>
                <td className="px-3 py-2.5 font-semibold">{year}</td>
                <td className={cell}>{e ? e.rank : dash}</td>
                <td className={cell}>{e ? number(e.topBand) : dash}</td>
                <td className={cell}>{e ? number(e.students) : dash}</td>
                <td className={cell}>{e ? (e.topBand / e.students).toFixed(1) : dash}</td>
                <td className={cell}>{e ? e.stateRanks : dash}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Section>
      {courseRows.length > 0 && (
        <Section id="by-course" wash title="By course">
          <Table>
            <thead>
              <tr className="border-b-2 border-ink">
                <th className={`${headBase} text-left`}>Course</th>
                {COURSE_COLUMNS.map(({ year }) => (
                  <th key={year} className={head}>
                    {year}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {courseRows.map(([course, counts]) => (
                <tr key={course} className={row}>
                  <td className="px-3 py-2.5 font-semibold">{course}</td>
                  {COURSE_COLUMNS.map(({ year, i }) => (
                    <td key={year} className={cell}>
                      {counts[i] ? number(counts[i]) : dash}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </Table>
        </Section>
      )}
      <div className="pt-6">
        <FinePrint
          extra={extra}
          links={[
            [HONOUR_BASE, 'All schools'],
            [CALCULATOR, 'NSW HSC ATAR calculator'],
          ]}
        />
      </div>
    </HonourShell>
  );
}

/** `route`: HONOUR_BASE or a school page under it. */
export function honourPage(route: string): { element: ReactElement; head: Head } {
  if (route === HONOUR_BASE) return { element: <IndexPage />, head: honourIndexHead(HONOUR_BASE, OLDEST, NEWEST) };
  const school = HONOUR_SCHOOLS.find((s) => s.path === route);
  if (!school) throw new Error(`honour roll: no school page at ${route}`);
  return { element: <SchoolPage school={school} />, head: honourSchoolHead(school.path, school.name, OLDEST, NEWEST) };
}
