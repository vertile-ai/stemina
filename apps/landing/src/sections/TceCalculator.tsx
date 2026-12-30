import { Plus, X } from 'lucide-react';
import { TCE_AWARDS, TCE_COURSES, TCE_YEAR, type TceAward, type TceRange, type TceRow, tceCalculate, tceScoreRange } from '../lib/atar';
import { useShareable } from '../lib/share';
import { Chip, Facts, NumberInput, ResultPanel, Select, ShareButton, button, fine } from '../ui';

const EMPTY: TceRow[] = Array.from({ length: 5 }, (): TceRow => ({ course: '', award: '', score: null }));
const grid =
  'grid grid-cols-[72px_minmax(0,1fr)_88px_32px] items-center gap-x-2 md:grid-cols-[minmax(0,1fr)_76px_96px_96px_116px_32px]';
/** "86.60" when both ends agree, otherwise "84.45 – 88.25". */
const span = (range: TceRange | null, digits: number) =>
  range === null ? '–' : range[0] === range[1] ? range[0].toFixed(digits) : `${range[0].toFixed(digits)} – ${range[1].toFixed(digits)}`;

export default function TceCalculator() {
  const [rows, setRows, shareUrl] = useShareable<TceRow[]>('atar.tce.rows', EMPTY);
  const result = tceCalculate(rows);
  const taken = rows.map((r) => r.course);
  const update = (i: number, patch: Partial<TceRow>) => setRows(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const exact = result.atar !== null && result.atar[0] === result.atar[1];

  return (
    <div className="grid rounded-b-sm border border-t-0 border-line bg-paper lg:grid-cols-[minmax(0,1fr)_280px]">
      <div className="min-w-0 p-4 sm:p-5">
        <div className={`${grid} hidden border-b-2 border-ink pb-2 text-xs font-semibold text-muted md:grid`}>
          <span>Level 3 or 4 course</span>
          <span>Award</span>
          <span className="text-right">Score range</span>
          <span className="text-right">Your score</span>
          <span>In your TE score</span>
          <span />
        </div>
        <ul>
          {rows.map((row, i) => {
            // The award's published range, shown even after an exact score is entered.
            const range = tceScoreRange({ ...row, score: null });
            return (
              <li key={i} className={`${grid} gap-y-2 border-b border-line-2 py-2.5`}>
                <Select
                  label={`Course ${i + 1}`}
                  className="col-span-4 md:col-span-1"
                  value={row.course}
                  onChange={(course) => update(i, { course, score: null })}
                  options={TCE_COURSES.filter((c) => c === row.course || !taken.includes(c))}
                  placeholder="Select a course"
                />
                <Select
                  label={`Award for ${row.course || `course ${i + 1}`}`}
                  value={row.award}
                  onChange={(award) => update(i, { award: award as TceAward | '', score: null })}
                  options={TCE_AWARDS}
                  placeholder="Award"
                />
                <span className="text-right text-ink-2">{span(range, 1)}</span>
                {range ? (
                  <NumberInput
                    label={`Course score for ${row.course}, if you know it`}
                    value={row.score}
                    max={range[1]}
                    step={0.1}
                    onChange={(score) => update(i, { score })}
                  />
                ) : (
                  <span />
                )}
                <span className="hidden md:block">
                  {range && result.te !== null && (result.counted[i] ? <Chip tone="blue">Counted</Chip> : <Chip tone="quiet">Not counted</Chip>)}
                </span>
                <button
                  type="button"
                  aria-label={`Remove ${row.course || `course ${i + 1}`}`}
                  onClick={() => setRows(rows.filter((_, k) => k !== i))}
                  className="grid h-8 w-8 place-items-center rounded-sm text-muted hover:text-ink"
                >
                  <X size={16} aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" className={button} onClick={() => setRows([...rows, { course: '', award: '', score: null }])}>
            <Plus size={16} aria-hidden />
            Add course
          </button>
          <button type="button" className={button} onClick={() => setRows(EMPTY)}>
            Clear
          </button>
        </div>
        <p className={fine}>
          An award earns a range of course scores, so an award alone gives a range of ATARs. Enter your course scores if you have
          them and the range closes. Ranges are TASC’s for {TCE_YEAR}; a course finished in another year was scaled with that
          year’s ranges. University of Tasmania HAP and UCP units are not handled.
        </p>
      </div>

      <ResultPanel
        label={exact ? 'Your ATAR' : 'Your ATAR range'}
        value={span(result.atar, 2)}
        note={
          result.te === null
            ? 'Enter at least four courses with an award of SA or higher.'
            : `From TASC’s ${TCE_YEAR} TE score to ATAR table`
        }
      >
        <Facts
          rows={[
            ['TE score', span(result.te, 1)],
            ['Courses entered', result.courses],
          ]}
        />
        <p className={fine}>
          Your TE score is your best five course scores, or four if you completed only four, over two years. TASC lists an ATAR
          for each whole TE score; in between we read off a straight line.
        </p>
        <ShareButton urlOf={shareUrl} />
      </ResultPanel>
    </div>
  );
}
