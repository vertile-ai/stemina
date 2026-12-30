import { Plus, X } from 'lucide-react';
import { WACE_COURSES, WACE_MAX_TEA, WACE_YEAR, type WaceRow, waceCalculate } from '../lib/atar';
import { useShareable } from '../lib/share';
import { Chip, Facts, NumberInput, ResultPanel, Select, ShareButton, button, fine, fmt } from '../ui';

const EMPTY: WaceRow[] = Array.from({ length: 5 }, (): WaceRow => ({ course: '', scaled: null }));
const grid =
  'grid grid-cols-[84px_minmax(0,1fr)_32px] items-center gap-x-2 md:grid-cols-[minmax(0,1fr)_112px_124px_32px]';

/** The WACE calculator starts from the scaled scores TISC gives each student: scaled scores in, TEA and ATAR out. */
export default function WaceCalculator() {
  const [rows, setRows, shareUrl] = useShareable<WaceRow[]>('atar.wace.rows', EMPTY);
  const result = waceCalculate(rows);
  const taken = rows.map((r) => r.course);
  const update = (i: number, patch: Partial<WaceRow>) => setRows(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));

  return (
    <div className="grid rounded-b-sm border border-t-0 border-line bg-paper lg:grid-cols-[minmax(0,1fr)_280px]">
      <div className="min-w-0 p-4 sm:p-5">
        <div className={`${grid} hidden border-b-2 border-ink pb-2 text-xs font-semibold text-muted md:grid`}>
          <span>ATAR course</span>
          <span className="text-right">Scaled score</span>
          <span>In your TEA</span>
          <span />
        </div>
        <ul>
          {rows.map((row, i) => (
            <li key={i} className={`${grid} gap-y-2 border-b border-line-2 py-2.5`}>
              <Select
                label={`Course ${i + 1}`}
                className="col-span-3 md:col-span-1"
                value={row.course}
                onChange={(course) => update(i, { course })}
                options={WACE_COURSES.filter((c) => c === row.course || !taken.includes(c))}
                placeholder="Select a course"
              />
              <NumberInput
                label={`Scaled score for ${row.course || `course ${i + 1}`}`}
                value={row.scaled}
                max={100}
                step={0.1}
                onChange={(scaled) => update(i, { scaled })}
              />
              <span>
                {result.role[i] === 'four' && <Chip tone="blue">Best four</Chip>}
                {result.role[i] === 'bonus' && <Chip tone="green">Bonus only</Chip>}
                {result.role[i] === null && row.course && row.scaled !== null && result.tea !== null && <Chip tone="quiet">Not counted</Chip>}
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
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" className={button} onClick={() => setRows([...rows, { course: '', scaled: null }])}>
            <Plus size={16} aria-hidden />
            Add course
          </button>
          <button type="button" className={button} onClick={() => setRows(EMPTY)}>
            Clear
          </button>
        </div>
        <p className={fine}>
          Enter the scaled scores from your TISC results, not your school marks: TISC does not publish how a mark becomes a scaled
          score. TISC’s unacceptable course combinations are applied, and no more than two mathematics courses count. Scores from
          earlier years count too, up to five years back.
        </p>
      </div>

      <ResultPanel
        label="Your ATAR"
        value={fmt(result.atar, 2)}
        note={
          result.tea === null
            ? 'Enter scaled scores for at least four courses.'
            : result.belowTable
              ? `TISC’s ${WACE_YEAR} table stops at an ATAR of 30.00, and this TEA is below it.`
              : `From TISC’s ${WACE_YEAR} TEA to ATAR table`
        }
      >
        <Facts
          rows={[
            ['Best four', fmt(result.bestFour, 1)],
            ['Language bonus', fmt(result.tea === null ? null : result.loteBonus, 1)],
            ['Mathematics bonus', fmt(result.tea === null ? null : result.mathsBonus, 1)],
            ['TEA', result.tea === null ? '–' : `${result.tea.toFixed(1)} / ${WACE_MAX_TEA}`],
          ]}
        />
        <p className={fine}>
          TISC’s table lists 50 ATARs with the lowest TEA for each. In between we read off a straight line, which can be 0.05 away
          from TISC’s own answer.
        </p>
        <ShareButton urlOf={shareUrl} />
      </ResultPanel>
    </div>
  );
}
