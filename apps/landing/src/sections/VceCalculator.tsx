import { Plus, X } from 'lucide-react';
import { VCE_STUDIES, VCE_YEAR, type VceRow, vceCalculate } from '../lib/atar';
import { useShareable } from '../lib/share';
import { Chip, Facts, NumberInput, ResultPanel, Select, ShareButton, button, fine, fmt } from '../ui';

const EMPTY: VceRow[] = Array.from({ length: 5 }, () => ({ study: '', score: null }));
const grid =
  'grid grid-cols-[minmax(0,1fr)_56px_minmax(0,auto)_32px] items-center gap-x-2 md:grid-cols-[minmax(0,1fr)_104px_72px_132px_32px]';

export default function VceCalculator() {
  const [rows, setRows, shareUrl] = useShareable<VceRow[]>('atar.vce.rows', EMPTY);
  const result = vceCalculate(rows);
  const names = rows.map((r) => r.study);
  const update = (i: number, patch: Partial<VceRow>) => setRows(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));

  return (
    <div className="grid rounded-b-sm border border-t-0 border-line bg-paper lg:grid-cols-[minmax(0,1fr)_280px]">
      <div className="min-w-0 p-4 sm:p-5">
        <div className={`${grid} hidden border-b-2 border-ink pb-2 text-xs font-semibold text-muted md:grid`}>
          <span>Study</span>
          <span className="text-right">Study score</span>
          <span className="text-right">Scaled</span>
          <span>Counts as</span>
          <span />
        </div>
        <ul>
          {rows.map((row, i) => (
            <li key={i} className={`${grid} gap-y-2 border-b border-line-2 py-2.5`}>
              <Select
                label={`Study ${i + 1}`}
                className="col-span-4 md:col-span-1"
                value={row.study}
                onChange={(study) => update(i, { study })}
                options={VCE_STUDIES.filter((s) => s === row.study || !names.includes(s))}
                placeholder="Select a study"
              />
              <NumberInput label={`Study score for ${row.study || `study ${i + 1}`}`} value={row.score} max={50} onChange={(score) => update(i, { score })} />
              <span className="text-right font-semibold">{fmt(result.scaled[i], 1)}</span>
              <span>
                {result.role[i] === 'primary' && <Chip tone="blue">Primary four</Chip>}
                {result.role[i] === 'increment' && <Chip tone="green">10% increment</Chip>}
                {result.role[i] === null && result.scaled[i] !== null && result.aggregate !== null && <Chip tone="quiet">Not counted</Chip>}
              </span>
              <button
                type="button"
                aria-label={`Remove ${row.study || `study ${i + 1}`}`}
                onClick={() => setRows(rows.filter((_, k) => k !== i))}
                className="grid h-8 w-8 place-items-center rounded-sm text-muted hover:text-ink"
              >
                <X size={16} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" className={button} onClick={() => setRows([...rows, { study: '', score: null }])}>
            <Plus size={16} aria-hidden />
            Add study
          </button>
          <button type="button" className={button} onClick={() => setRows(EMPTY)}>
            Clear
          </button>
        </div>
        <p className={fine}>
          Scaled scores are read off VTAC’s {VCE_YEAR} table, which is rounded to whole numbers, so your result can differ by a few
          tenths. Limits on how many studies from one area can count are not applied.
        </p>
      </div>

      <ResultPanel
        label="Your estimated ATAR"
        value={result.atar === null ? '–' : `${result.atar.toFixed(2)}${result.aboveTable ? '+' : ''}`}
        note={
          result.aggregate === null
            ? 'Enter at least four studies, including one English study.'
            : result.atar === null
              ? 'Your aggregate is below the lowest row VTAC publishes (ATAR 40.00).'
              : result.aboveTable
                ? 'Your aggregate is above the top row VTAC publishes.'
                : `Using ${VCE_YEAR} scaling and VTAC’s aggregate table`
        }
      >
        <Facts
          rows={[
            ['Studies entered', result.studies],
            ['English study', result.hasEnglish ? 'Yes' : 'Not yet'],
            ['Scaled aggregate', fmt(result.aggregate, 2)],
          ]}
        />
        <ShareButton urlOf={shareUrl} />
      </ResultPanel>
    </div>
  );
}
