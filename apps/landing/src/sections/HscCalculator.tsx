import { Plus, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { type Band6History, loadBand6History, matchHonourCourse } from '../data/nsw-honour';
import { HSC_COURSES, HSC_YEARS, type HscRow, hscCalculate, hscUnits } from '../lib/atar';
import { useShareable } from '../lib/share';
import { Facts, NumberInput, ResultPanel, Select, ShareButton, Sparkline, button, fine, fmt } from '../ui';

const EMPTY: HscRow[] = Array.from({ length: 5 }, () => ({ course: '', mark: null }));
type HscState = { rows: HscRow[]; school: string };
const LATEST = HSC_YEARS[0];
// Course, mark, then one column per year on wide screens; course on its own line on narrow ones.
const grid = 'grid grid-cols-[minmax(0,1fr)_64px_32px] items-center gap-x-2 md:grid-cols-[minmax(0,1fr)_112px_repeat(5,60px)_32px]';

function initialState(): HscState {
  try {
    const legacy = localStorage.getItem('atar.hsc.rows');
    if (legacy) {
      const rows = JSON.parse(legacy) as HscRow[];
      if (Array.isArray(rows)) return { rows, school: '' };
    }
  } catch {
    // Ignore a corrupt stored value.
  }
  return { rows: EMPTY, school: '' };
}

export default function HscCalculator() {
  const [state, setState, shareUrl] = useShareable<HscState>('atar.hsc.state', initialState);
  const rows = Array.isArray(state) ? (state as unknown as HscRow[]) : state.rows;
  const school = Array.isArray(state) ? '' : (state.school ?? '');
  const setRows = (next: HscRow[]) => setState({ rows: next, school });
  const setSchool = (next: string) => setState({ rows, school: next });

  const result = hscCalculate(rows);
  const names = rows.map((r) => r.course);
  const update = (i: number, patch: Partial<HscRow>) => setRows(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));

  const atars = HSC_YEARS.map((y) => result.years[y].atar);
  const known = atars.filter((a): a is number => a !== null);
  const latest = result.years[LATEST];
  const anyEstimated = HSC_YEARS.some((y) => result.years[y].estimated.some(Boolean));
  const countedUnits = latest.counted.reduce((s, n) => s + n, 0);

  const [history, setHistory] = useState<Band6History | null>(null);
  const ensureHistory = () => {
    if (history) return;
    loadBand6History().then(setHistory);
  };
  useEffect(() => {
    if (!school || history) return;
    let cancelled = false;
    loadBand6History().then((h) => {
      if (!cancelled) setHistory(h);
    });
    return () => {
      cancelled = true;
    };
  }, [school, history]);

  const schoolNames = useMemo(() => (history ? Object.keys(history.schools).sort((a, b) => a.localeCompare(b)) : []), [history]);
  const schoolCourses = school && history ? history.schools[school] : undefined;
  const historyFor = (course: string) => {
    if (!schoolCourses || !course) return null;
    const name = matchHonourCourse(course, Object.keys(schoolCourses));
    return name ? schoolCourses[name] : null;
  };

  const chronoYears = [...HSC_YEARS].reverse();
  const chronoAtars = chronoYears.map((y) => result.years[y].atar);

  return (
    <div className="grid rounded-b-sm border border-t-0 border-line bg-paper lg:grid-cols-[minmax(0,1fr)_280px]">
      <div className="min-w-0 p-4 sm:p-5">
        <div className="mb-3.5 flex flex-wrap items-center gap-3">
          <SchoolField value={school} onChange={setSchool} options={schoolNames} onFocus={ensureHistory} />
        </div>
        <div className={`${grid} hidden border-b-2 border-ink pb-2 text-xs font-semibold text-muted md:grid`}>
          <span>Course</span>
          <span className="text-right">HSC mark</span>
          {HSC_YEARS.map((y) => (
            <span key={y} className={`py-1 text-right ${y === LATEST ? 'bg-accent-wash pr-2 text-ink' : 'pr-2'}`}>
              {y}
            </span>
          ))}
          <span />
        </div>

        <ul>
          {rows.map((row, i) => {
            const units = row.course ? hscUnits(row.course, names) : 2;
            const notCounted = row.course !== '' && row.mark !== null && result.eligible && latest.counted[i] === 0;
            const band6 = historyFor(row.course);
            return (
              <li key={i} className={`${grid} gap-y-2 border-b border-line-2 py-2.5 ${notCounted ? 'opacity-60' : ''}`}>
                <Select
                  label={`Course ${i + 1}`}
                  className="col-span-3 md:col-span-1"
                  value={row.course}
                  onChange={(course) => update(i, { course })}
                  options={HSC_COURSES.filter((c) => c === row.course || !names.includes(c))}
                  placeholder="Select a course"
                />
                <NumberInput
                  label={`HSC mark for ${row.course || `course ${i + 1}`}`}
                  value={row.mark}
                  max={units === 2 ? 100 : 50}
                  onChange={(mark) => update(i, { mark })}
                />
                {HSC_YEARS.map((y) => {
                  const r = result.years[y];
                  return (
                    <span
                      key={y}
                      className={`self-stretch py-2.5 pr-2 text-right ${
                        y === LATEST ? 'bg-accent-wash font-semibold text-ink' : 'hidden text-ink-2 md:block'
                      }`}
                    >
                      {fmt(r.scaled[i], 1)}
                      {r.estimated[i] && <sup>a</sup>}
                    </span>
                  );
                })}
                <button
                  type="button"
                  aria-label={`Remove ${row.course || `course ${i + 1}`}`}
                  onClick={() => setRows(rows.filter((_, k) => k !== i))}
                  className="grid h-8 w-8 place-items-center rounded-sm text-muted hover:text-ink"
                >
                  <X size={16} aria-hidden />
                </button>
                {school && row.course && (
                  <p className="col-span-full text-xs text-ink-2">
                    {band6 && band6.some(Boolean)
                      ? `Band 6/E4 at this school: ${history!.years
                          .map((y, yi) => (band6[yi] ? `${y} ${band6[yi]}` : null))
                          .filter(Boolean)
                          .join(' · ')}`
                      : `No Band 6 or E4 in ${row.course} at this school in the years we have.`}
                  </p>
                )}
              </li>
            );
          })}
        </ul>

        <div className={`${grid} hidden border-t-2 border-ink py-2.5 md:grid`}>
          <span className="font-semibold">Aggregate, best 10 units</span>
          <span />
          {HSC_YEARS.map((y) => (
            <span key={y} className={`self-stretch pr-2 text-right ${y === LATEST ? 'bg-accent-wash font-semibold' : 'text-ink-2'}`}>
              {fmt(result.years[y].aggregate, 1)}
            </span>
          ))}
          <span />
        </div>
        <div className={`${grid} hidden pb-1 font-semibold md:grid`}>
          <span>ATAR</span>
          <span />
          {HSC_YEARS.map((y) => (
            <span key={y} className={`self-stretch pr-2 text-right ${y === LATEST ? 'bg-accent-wash font-extrabold' : ''}`}>
              {fmt(result.years[y].atar, 2)}
            </span>
          ))}
          <span />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" className={button} onClick={() => setRows([...rows, { course: '', mark: null }])}>
            <Plus size={16} aria-hidden />
            Add course
          </button>
          <button type="button" className={button} onClick={() => setState({ rows: EMPTY, school: '' })}>
            Clear
          </button>
        </div>
        <p className={fine}>
          Year columns are scaled marks per unit, out of 50, read off UAC’s percentile tables for that year. Greyed courses fall
          outside your best 10 units.
          {school && ' Band 6 history is from NESA Distinguished Achievers lists for the school you chose.'}
          {anyEstimated && (
            <>
              {' '}
              <sup>a</sup> No data that year; the average of the other years is used.
            </>
          )}
        </p>
      </div>

      <ResultPanel
        label="Your estimated ATAR"
        value={fmt(latest.atar, 2)}
        note={
          !result.eligible ? (
            'Enter at least 10 units, including 2 units of English.'
          ) : latest.atar === null ? (
            'Your aggregate is below the lowest row UAC publishes (ATAR 50.00).'
          ) : known.length > 1 ? (
            <>
              Between <b className="text-ink">{Math.min(...known).toFixed(2)}</b> and{' '}
              <b className="text-ink">{Math.max(...known).toFixed(2)}</b> over five years of scaling
            </>
          ) : (
            `Using ${LATEST} scaling`
          )
        }
      >
        {result.eligible && known.length > 1 && (
          <Sparkline
            values={chronoAtars}
            fromLabel={String(chronoYears[0])}
            toLabel={String(chronoYears[chronoYears.length - 1])}
            label={`ATAR by year: ${chronoYears.map((y, i) => `${y} ${fmt(chronoAtars[i], 2)}`).join(', ')}`}
          />
        )}
        {result.eligible && (
          <ul className="mt-4 grid grid-cols-5 gap-1 text-center text-sm md:hidden">
            {HSC_YEARS.map((y) => (
              <li key={y} className={`rounded-sm py-1.5 ${y === LATEST ? 'bg-paper font-semibold' : 'text-ink-2'}`}>
                <div className="text-xs text-muted">{y}</div>
                {fmt(result.years[y].atar, 2)}
              </li>
            ))}
          </ul>
        )}
        <Facts
          rows={[
            ['Units counted', result.eligible ? `${countedUnits} of ${result.units}` : result.units],
            ['English units', result.englishUnits],
            [`Aggregate, ${LATEST}`, latest.aggregate === null ? '–' : `${latest.aggregate.toFixed(1)} / 500`],
          ]}
        />
        <ShareButton urlOf={shareUrl} />
      </ResultPanel>
    </div>
  );
}

function SchoolField({ value, onChange, options, onFocus }: { value: string; onChange: (value: string) => void; options: string[]; onFocus?: () => void }) {
  const [open, setOpen] = useState(false);
  const q = value.trim().toLowerCase();
  const matches = options.filter((n) => n.toLowerCase().includes(q)).slice(0, 12);
  const show = open && (q.length > 0 || options.length > 0) && matches.length > 0 && !(matches.length === 1 && matches[0] === value);

  return (
    <label className="relative min-w-0 flex-1 basis-70">
      <span className="sr-only">Your school (optional)</span>
      <input
        type="text"
        role="combobox"
        aria-expanded={show}
        aria-autocomplete="list"
        value={value}
        onChange={(e) => (onChange(e.target.value), setOpen(true))}
        onFocus={() => {
          onFocus?.();
          setOpen(true);
        }}
        onBlur={() => window.setTimeout(() => setOpen(false), 150)}
        placeholder="Your school (optional) — see Band 6 history"
        className="h-10 w-full rounded-sm border border-line bg-paper px-2.5 placeholder:text-muted"
      />
      {show && (
        <ul role="listbox" className="absolute z-10 mt-1 max-h-64 w-full overflow-auto rounded-sm border border-line bg-paper shadow-none">
          {matches.map((name) => (
            <li key={name} role="option" aria-selected={name === value}>
              <button
                type="button"
                className="block w-full px-2.5 py-2 text-left hover:bg-wash"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => (onChange(name), setOpen(false))}
              >
                {name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </label>
  );
}
