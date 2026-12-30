import { Plus, X } from 'lucide-react';
import { ACT_TYPES, type ActRow, type ActType, actCalculate } from '../lib/atar';
import { useShareable } from '../lib/share';
import { Chip, Facts, NumberInput, ResultPanel, Select, ShareButton, button, fine, fmt } from '../ui';

const EMPTY: ActRow[] = Array.from({ length: 5 }, (): ActRow => ({ course: '', type: 'Major', scaled: null }));
const grid = 'grid grid-cols-[84px_minmax(0,1fr)_32px] items-center gap-x-2 md:grid-cols-[minmax(0,1fr)_112px_112px_116px_32px]';

/** The BSSS calculator starts from the scaled scores on the Tertiary Entrance Statement. */
export default function ActCalculator() {
  const [rows, setRows, shareUrl] = useShareable<ActRow[]>('atar.act.rows', EMPTY);
  const result = actCalculate(rows);
  const update = (i: number, patch: Partial<ActRow>) => setRows(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));

  return (
    <div className="grid rounded-b-sm border border-t-0 border-line bg-paper lg:grid-cols-[minmax(0,1fr)_280px]">
      <div className="min-w-0 p-4 sm:p-5">
        <div className={`${grid} hidden border-b-2 border-ink pb-2 text-xs font-semibold text-muted md:grid`}>
          <span>T or H course</span>
          <span>Course type</span>
          <span className="text-right">Scaled score</span>
          <span>In your aggregate</span>
          <span />
        </div>
        <ul>
          {rows.map((row, i) => (
            <li key={i} className={`${grid} gap-y-2 border-b border-line-2 py-2.5`}>
              <input
                aria-label={`Course ${i + 1}`}
                value={row.course}
                onChange={(e) => update(i, { course: e.target.value })}
                placeholder="Course name"
                className="col-span-3 h-10 min-w-0 rounded-sm border border-line bg-paper px-2.5 font-medium placeholder:font-normal placeholder:text-muted md:col-span-1"
              />
              <Select
                label={`Type of ${row.course || `course ${i + 1}`}`}
                value={row.type}
                onChange={(type) => update(i, { type: type as ActType })}
                options={ACT_TYPES}
              />
              <NumberInput
                label={`Scaled score for ${row.course || `course ${i + 1}`}`}
                value={row.scaled}
                max={150}
                step={0.1}
                onChange={(scaled) => update(i, { scaled })}
              />
              <span>
                {result.weight[i] === 1 && <Chip tone="blue">Best three</Chip>}
                {result.weight[i] === 0.6 && <Chip tone="green">× 0.6</Chip>}
                {result.weight[i] === 0 && result.aggregate !== null && <Chip tone="quiet">Not counted</Chip>}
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
          <button type="button" className={button} onClick={() => setRows([...rows, { course: '', type: 'Major', scaled: null }])}>
            <Plus size={16} aria-hidden />
            Add course
          </button>
          <button type="button" className={button} onClick={() => setRows(EMPTY)}>
            Clear
          </button>
        </div>
        <p className={fine}>
          Enter the scaled scores from your Tertiary Entrance Statement, and whether each is a major or a minor. Colleges scale T
          and H courses within the college, so a mark from a school report cannot be used. A major-minor or double major is
          reported as two scores on the statement; enter each score on its own row.
        </p>
      </div>

      <ResultPanel
        label="Your aggregate score"
        value={fmt(result.aggregate, 2)}
        note={
          result.aggregate === null
            ? 'Enter scaled scores for at least three majors and one further major or minor.'
            : 'The best three majors, plus 0.6 of the next best course'
        }
      >
        <Facts
          rows={[
            ['Majors entered', result.majors],
            ['Courses entered', result.scores],
            ['ATAR', 'Not published'],
          ]}
        />
        <p className={fine}>
          The ACT Board of Senior Secondary Studies converts this aggregate to an ATAR with a table from the NSW/ACT Scaling
          Committee that is not published, so we do not show an ATAR.
        </p>
        <ShareButton urlOf={shareUrl} />
      </ResultPanel>
    </div>
  );
}
