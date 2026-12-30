import { Plus, X } from 'lucide-react';
import {
  SACE_AREAS,
  SACE_CURRENT_YEAR,
  SACE_YEAR,
  type SaceKind,
  type SaceRow,
  type SaceUse,
  saceAggregateFor,
  saceCalculate,
} from '../lib/atar';
import { Chip, Facts, NumberInput, ResultPanel, Select, ShareButton, button, fine, fmt, primaryButton } from '../ui';

export const SACE_EMPTY: SaceRow[] = [
  ...Array.from({ length: 4 }, (): SaceRow => ({ subject: '', credits: 20, scaled: null, kind: 'tas', year: SACE_CURRENT_YEAR, area: '' })),
  { subject: 'Activating Identities and Futures', credits: 10, scaled: null, kind: 'tas', year: SACE_CURRENT_YEAR, area: 'Cross-disciplinary' },
];
const YEARS = Array.from({ length: 8 }, (_, i) => String(SACE_CURRENT_YEAR - i));
const grid =
  'grid grid-cols-[72px_minmax(0,1fr)_minmax(0,auto)_32px] items-center gap-x-2 md:grid-cols-[72px_minmax(0,1fr)_88px_72px_112px_132px_32px]';
const USE_LABEL: Record<Exclude<SaceUse, null>, string> = { first60: 'First 60', flexible: 'Flexible', 'flexible-half': 'Flexible, half' };

/** The SACE calculator mirrors the back of the Tertiary Entrance Statement: scaled scores in, aggregate and ATAR out. */
export default function SaceCalculator({
  rows,
  setRows,
  shareUrl,
}: {
  rows: SaceRow[];
  setRows: (rows: SaceRow[]) => void;
  shareUrl: () => string;
}) {
  const result = saceCalculate(rows);
  const update = (i: number, patch: Partial<SaceRow>) => setRows(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const first = rows.filter((_, i) => result.use[i] === 'first60');
  const flexible = rows.map((r, i) => ({ r, use: result.use[i] })).filter((x) => x.use === 'flexible' || x.use === 'flexible-half');
  const needFor90 = saceAggregateFor(90);
  const blank = (kind: SaceKind): SaceRow => ({
    subject: '',
    credits: 20,
    scaled: null,
    kind,
    year: SACE_CURRENT_YEAR,
    area: '',
  });

  return (
    <div className="grid rounded-b-sm border border-t-0 border-line bg-paper lg:grid-cols-[minmax(0,1fr)_280px]">
      <div className="min-w-0 p-4 sm:p-5">
        <div className={`${grid} hidden border-b-2 border-ink pb-2 text-xs font-semibold text-muted md:grid`}>
          <span>Year</span>
          <span>Stage 2 subject</span>
          <span>Kind</span>
          <span>Credits</span>
          <span className="text-right">Scaled score</span>
          <span>Counted in</span>
          <span />
        </div>
        <ul>
          {rows.map((row, i) => (
            <li key={i} className={`${grid} gap-y-2 border-b border-line-2 py-2.5`}>
              <Select
                label={`Year for ${row.subject || `subject ${i + 1}`}`}
                value={String(row.year ?? SACE_CURRENT_YEAR)}
                onChange={(year) => update(i, { year: Number(year) })}
                options={YEARS}
              />
              <input
                aria-label={`Subject ${i + 1}`}
                value={row.subject}
                onChange={(e) => update(i, { subject: e.target.value })}
                placeholder="Subject name"
                className="col-span-4 h-10 min-w-0 rounded-sm border border-line bg-paper px-2.5 font-medium placeholder:font-normal placeholder:text-muted md:col-span-1"
              />
              <Select
                label={`Kind of ${row.subject || `subject ${i + 1}`}`}
                value={row.kind ?? 'tas'}
                onChange={(kind) => update(i, { kind: kind as SaceKind })}
                options={[
                  { value: 'tas', label: 'TAS' },
                  { value: 'recognised', label: 'Recognised Studies' },
                ]}
              />
              <Select
                label={`Credits for ${row.subject || `subject ${i + 1}`}`}
                value={String(row.credits)}
                onChange={(v) => update(i, { credits: v === '10' ? 10 : 20, scaled: null })}
                options={['20', '10']}
              />
              <NumberInput
                label={`Scaled score for ${row.subject || `subject ${i + 1}`}`}
                value={row.scaled}
                max={row.credits}
                step={0.05}
                onChange={(scaled) => update(i, { scaled })}
              />
              <span className="flex flex-wrap gap-1">
                {result.use[i] === 'first60' && (
                  <Chip tone="blue">{result.pairPartner[i] !== null ? 'First 60, pair' : USE_LABEL.first60}</Chip>
                )}
                {(result.use[i] === 'flexible' || result.use[i] === 'flexible-half') && <Chip tone="green">{USE_LABEL[result.use[i]]}</Chip>}
                {result.use[i] === null && row.scaled !== null && result.aggregate !== null && !result.precluded[i] && (
                  <Chip tone="quiet">Not counted</Chip>
                )}
                {result.precluded[i] && <Chip tone="bad">Precluded</Chip>}
              </span>
              <button
                type="button"
                aria-label={`Remove ${row.subject || `subject ${i + 1}`}`}
                onClick={() => setRows(rows.filter((_, k) => k !== i))}
                className="grid h-8 w-8 place-items-center rounded-sm text-muted hover:text-ink"
              >
                <X size={16} aria-hidden />
              </button>
              {(row.kind ?? 'tas') === 'tas' && row.credits === 10 && (
                <label className="col-span-full flex flex-wrap items-center gap-2 text-sm">
                  <span className="text-ink-2">Learning area, for a valid 10-credit pair</span>
                  <Select
                    className="max-w-80"
                    label={`Learning area for ${row.subject || `subject ${i + 1}`}`}
                    value={row.area ?? ''}
                    onChange={(area) => update(i, { area })}
                    options={SACE_AREAS}
                    placeholder="Select a learning area"
                  />
                </label>
              )}
            </li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" className={button} onClick={() => setRows([...rows, blank('tas')])}>
            <Plus size={16} aria-hidden />
            Add subject
          </button>
          <button type="button" className={button} onClick={() => setRows([...rows, blank('recognised')])}>
            <Plus size={16} aria-hidden />
            Add Recognised Studies
          </button>
          <button type="button" className={button} onClick={() => setRows(SACE_EMPTY)}>
            Clear
          </button>
        </div>

        {result.aggregate !== null && (
          <div className="mt-5 grid border border-ink sm:grid-cols-[3fr_2fr]" aria-label="Calculation of your university aggregate">
            <div>
              <div className="border-b border-line bg-wash px-3 py-2 text-xs font-bold">First 60 credits</div>
              <ul className="grid grid-cols-3">
                {first.map((r, k) => (
                  <li key={k} className="min-w-0 border-line px-3 py-2.5 not-first:border-l">
                    <div className="truncate text-xs text-ink-2">{r.subject || 'Subject'}</div>
                    <b>{fmt(r.scaled, 2)}</b>
                  </li>
                ))}
              </ul>
              <div className="flex justify-between border-t border-line px-3 py-2.5">
                <span>Sub-total</span>
                <b>{result.first60.toFixed(2)}</b>
              </div>
            </div>
            <div className="flex flex-col border-t border-line sm:border-t-0 sm:border-l">
              <div className="border-b border-line bg-wash px-3 py-2 text-xs font-bold">Flexible option, 30 credits</div>
              <ul className="flex-1 px-3 py-2.5">
                {flexible.map(({ r, use }, k) => (
                  <li key={k} className="mb-1.5 last:mb-0">
                    <div className="truncate text-xs text-ink-2">
                      {r.subject || 'Subject'}
                      {use === 'flexible-half' && ', half'}
                      {(r.kind ?? 'tas') === 'recognised' && ' (Recognised Studies)'}
                    </div>
                    <b>{(use === 'flexible-half' ? r.scaled! / 2 : r.scaled!).toFixed(2)}</b>
                  </li>
                ))}
              </ul>
              <div className="flex justify-between border-t border-line px-3 py-2.5">
                <span>Sub-total</span>
                <b>{result.flexible.toFixed(2)}</b>
              </div>
            </div>
          </div>
        )}
        <p className={fine}>
          Laid out like the back of your statement, so you can check it line by line. Recognised Studies count only in the
          flexible option, up to 20 credits. Two 10-credit TAS in the same SACE learning area can form a valid pair for the first
          60 credits. A 10-credit and a 20-credit version of the same subject cannot both count; if a TAS and Recognised Studies
          share a name, only the TAS counts. Counting restrictions that need SATAC’s full subject table (for example the credit
          cap on mathematics) are not applied; if your statement disagrees, trust the statement.
        </p>
      </div>

      <ResultPanel
        label="Your ATAR"
        value={fmt(result.atar, 2)}
        note={
          result.aggregate === null
            ? 'Enter at least 90 credits, including 60 credits from 20-credit TAS or valid 10-credit pairs.'
            : `From SATAC’s ${SACE_YEAR} aggregate to ATAR table`
        }
      >
        <Facts
          rows={[
            ['University aggregate', result.aggregate === null ? '–' : `${result.aggregate.toFixed(2)} / 90`],
            ['Credits counted', result.credits],
            ['ATAR 90.00 needs', fmt(needFor90, 2)],
          ]}
        />
        <p className={fine}>This estimate uses the {SACE_YEAR} table. Check your official result with SATAC.</p>
        <a href="#grades" className={`${primaryButton} mt-4`}>
          Add your grades too
        </a>
        <ShareButton urlOf={shareUrl} />
      </ResultPanel>
    </div>
  );
}
