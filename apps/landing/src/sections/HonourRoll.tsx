import { Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  HONOUR_BASE,
  NSW_HONOUR_EDITIONS,
  NSW_HONOUR_UNAVAILABLE,
  NSW_HONOUR_YEARS,
  type HonourYear,
  loadHonourYear,
} from '../data/nsw-honour';
import { Section, button, fine } from '../ui';

const PAGE = 25;
const number = (n: number) => n.toLocaleString('en-AU');
const pill = 'whitespace-nowrap rounded-pill border px-3 py-1 text-sm font-semibold';
const RECENT_COUNT = 4; // 2025–2022 as individual pills; earlier years sit under Older.

export default function HonourRoll() {
  const recent = NSW_HONOUR_YEARS.filter((y) => y >= NSW_HONOUR_YEARS[0] - (RECENT_COUNT - 1));
  const older = NSW_HONOUR_YEARS.filter((y) => !recent.includes(y));
  const [year, setYear] = useState(NSW_HONOUR_YEARS[0]);
  const [olderOpen, setOlderOpen] = useState(false);
  const [view, setView] = useState<'schools' | 'courses'>('schools');
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(PAGE);
  const [data, setData] = useState<HonourYear | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError(null);
    loadHonourYear(year)
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load this year.');
      });
    return () => {
      cancelled = true;
    };
  }, [year]);

  const q = query.trim().toLowerCase();
  const schools = useMemo(
    () => (data ? data.schools.map((s, i) => ({ ...s, rank: i + 1 })).filter((s) => s.name.toLowerCase().includes(q)) : []),
    [data, q],
  );
  const courses = useMemo(() => (data ? data.courses.filter((c) => c.name.toLowerCase().includes(q)) : []), [data, q]);
  const total = view === 'schools' ? schools.length : courses.length;
  const headBase = 'px-3 py-2.5 text-xs font-semibold whitespace-nowrap text-muted';
  const head = `${headBase} text-right`;
  const cell = 'px-3 py-2.5 text-right text-ink-2';
  const edition = NSW_HONOUR_EDITIONS.find((e) => e.year === year);
  const totals = data?.totals ?? edition?.totals;

  const pickYear = (y: number) => {
    setYear(y);
    setShown(PAGE);
    setOlderOpen(older.includes(y));
  };

  return (
    <Section
      id="honour"
      wash
      title="Honour roll"
      intro="Band 6 and E4 results by school and course, counted from NESA’s published merit lists."
      aside={
        <div className="flex flex-col items-start gap-2">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Year">
            {recent.map((y) => (
              <button
                key={y}
                type="button"
                aria-pressed={year === y}
                onClick={() => pickYear(y)}
                className={`${pill} ${year === y ? 'border-navy bg-navy text-on-navy' : 'border-line bg-paper text-ink-2'}`}
              >
                {y}
              </button>
            ))}
            {older.length > 0 && (
              <button
                type="button"
                aria-pressed={older.includes(year) || olderOpen}
                onClick={() => setOlderOpen((o) => !o)}
                className={`${pill} ${older.includes(year) || olderOpen ? 'border-navy bg-navy text-on-navy' : 'border-line bg-paper text-ink-2'}`}
              >
                Older
              </button>
            )}
          </div>
          {olderOpen && (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Older years">
              {older.map((y) => (
                <button
                  key={y}
                  type="button"
                  aria-pressed={year === y}
                  onClick={() => pickYear(y)}
                  className={`${pill} ${year === y ? 'border-navy bg-navy text-on-navy' : 'border-line bg-paper text-ink-2'}`}
                >
                  {y}
                </button>
              ))}
            </div>
          )}
        </div>
      }
    >
      {totals && (
        <dl className="mt-7 flex divide-x divide-line">
          {(
            [
              [totals.courses, 'courses'],
              [totals.topBand, 'Band 6 and E4 results'],
              [totals.stateRanks, 'state ranks'],
            ] as const
          ).map(([value, label]) => (
            <div key={label} className="px-4 first:pl-0 sm:px-7">
              <dd className="text-lg leading-tight font-bold tracking-tight sm:text-2xl">{number(value)}</dd>
              <dt className="text-sm text-ink-2">{label}</dt>
            </div>
          ))}
        </dl>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-2.5">
        <div className="flex gap-1.5" role="group" aria-label="List">
          {(['schools', 'courses'] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => (setView(v), setShown(PAGE))}
              className={`${pill} ${view === v ? 'border-navy bg-navy text-on-navy' : 'border-line bg-paper text-ink-2'}`}
            >
              {v === 'schools' ? 'Schools' : 'Courses'}
            </button>
          ))}
        </div>
        <label className="relative min-w-0 flex-1 basis-60">
          <span className="sr-only">Search {view}</span>
          <Search aria-hidden size={16} className="absolute top-3 left-3 text-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => (setQuery(e.target.value), setShown(PAGE))}
            placeholder={view === 'schools' ? 'Search a school' : 'Search a course'}
            className="h-10 w-full rounded-sm border border-line bg-paper pr-3 pl-9 placeholder:text-muted"
          />
        </label>
      </div>

      <div className="mt-3 overflow-x-auto rounded-sm border border-line bg-paper">
        {!data && !error && <p className="px-3 py-6 text-center text-ink-2">Loading {year}…</p>}
        {error && <p className="px-3 py-6 text-center text-ink-2">{error}</p>}
        {data && view === 'schools' ? (
          <table className="w-full">
            <thead>
              <tr className="border-b-2 border-ink">
                <th className={`${headBase} w-12 text-left`}>#</th>
                <th className={`${headBase} text-left`}>School</th>
                <th className={head}>Band 6 / E4</th>
                <th className={`${head} hidden sm:table-cell`}>Students</th>
                <th className={`${head} hidden md:table-cell`}>Per student</th>
                <th className={head}>State ranks</th>
              </tr>
            </thead>
            <tbody>
              {schools.slice(0, shown).map((s) => (
                <tr key={s.name} className="border-b border-line-2 last:border-b-0">
                  <td className="px-3 py-2.5 text-ink-2">{s.rank}</td>
                  <td className="px-3 py-2.5 font-semibold">{s.name}</td>
                  <td className={cell}>{number(s.topBand)}</td>
                  <td className={`${cell} hidden sm:table-cell`}>{number(s.students)}</td>
                  <td className={`${cell} hidden md:table-cell`}>{(s.topBand / s.students).toFixed(1)}</td>
                  <td className={cell}>{s.stateRanks}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : data ? (
          <table className="w-full">
            <thead>
              <tr className="border-b-2 border-ink">
                <th className={`${headBase} text-left`}>Course</th>
                <th className={head}>Band 6 / E4</th>
                <th className={head}>State ranks</th>
              </tr>
            </thead>
            <tbody>
              {courses.slice(0, shown).map((c) => (
                <tr key={c.code} className="border-b border-line-2 last:border-b-0">
                  <td className="px-3 py-2.5 font-semibold">{c.name}</td>
                  <td className={cell}>{number(c.topBand)}</td>
                  <td className={cell}>{c.stateRanks}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
        {data && total === 0 && <p className="px-3 py-6 text-center text-ink-2">Nothing matches “{query}”.</p>}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {data
            ? `Showing ${Math.min(shown, total)} of ${number(total)}. Students counts those with at least one top-band result.`
            : 'Students counts those with at least one top-band result.'}
        </p>
        {data && shown < total && (
          <button type="button" className={button} onClick={() => setShown(shown + PAGE * 2)}>
            Show more
          </button>
        )}
      </div>
      <a href={HONOUR_BASE} className="mt-3 inline-block text-sm font-semibold text-ink-2 underline underline-offset-4 hover:text-ink">
        See every school by year and course
      </a>
      <p className={fine}>
        Source: NESA HSC merit lists, Distinguished Achievers and Top Achievers in Course, {year}. A student’s results are listed
        under their main school.
        {NSW_HONOUR_UNAVAILABLE.length > 0 && (
          <>
            {' '}
            NESA’s Distinguished Achievers index is not available for {NSW_HONOUR_UNAVAILABLE.join(' and ')}, so those years are
            not listed.
          </>
        )}
      </p>
    </Section>
  );
}
