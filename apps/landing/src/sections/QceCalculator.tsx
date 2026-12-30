import { Plus, X } from 'lucide-react';
import { QCE_APPLIED, QCE_GENERAL, QCE_VET, QCE_YEAR, type QceKind, type QceRow, qceAppliedGrades, qceCalculate } from '../lib/atar';
import { useShareable } from '../lib/share';
import { Chip, Facts, NumberInput, ResultPanel, Select, ShareButton, button, fine, fmt } from '../ui';

const EMPTY: QceRow[] = Array.from({ length: 5 }, (): QceRow => ({ kind: 'general', subject: '', raw: null, grade: '' }));
const grid =
  'grid grid-cols-[minmax(0,1fr)_64px_minmax(0,auto)_32px] items-center gap-x-2 md:grid-cols-[minmax(0,1fr)_112px_76px_116px_32px]';
// One list for the subject picker: General subjects, then Applied subjects and VET levels, labelled by kind.
const APPLIED_SUFFIX = ' (Applied)';
const VET_SUFFIX = ' (VET)';
const OPTIONS = [...QCE_GENERAL, ...QCE_APPLIED.map((s) => s + APPLIED_SUFFIX), ...QCE_VET.map((s) => s + VET_SUFFIX)];
const label = (row: QceRow) => (row.subject ? row.subject + (row.kind === 'applied' ? APPLIED_SUFFIX : row.kind === 'vet' ? VET_SUFFIX : '') : '');
function parse(option: string): Pick<QceRow, 'kind' | 'subject'> {
  const kind: QceKind = option.endsWith(APPLIED_SUFFIX) ? 'applied' : option.endsWith(VET_SUFFIX) ? 'vet' : 'general';
  return { kind, subject: option.replace(APPLIED_SUFFIX, '').replace(VET_SUFFIX, '') };
}

export default function QceCalculator() {
  const [rows, setRows, shareUrl] = useShareable<QceRow[]>('atar.qce.rows', EMPTY);
  const result = qceCalculate(rows);
  const taken = rows.map(label);
  const update = (i: number, patch: Partial<QceRow>) => setRows(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const outside = result.scaled.some((s) => s && s.range !== 'inside');

  return (
    <div className="grid rounded-b-sm border border-t-0 border-line bg-paper lg:grid-cols-[minmax(0,1fr)_280px]">
      <div className="min-w-0 p-4 sm:p-5">
        <div className={`${grid} hidden border-b-2 border-ink pb-2 text-xs font-semibold text-muted md:grid`}>
          <span>Subject</span>
          <span className="text-right">Your result</span>
          <span className="text-right">Scaled</span>
          <span>In your TEA</span>
          <span />
        </div>
        <ul>
          {rows.map((row, i) => {
            const scaled = result.scaled[i];
            return (
              <li key={i} className={`${grid} gap-y-2 border-b border-line-2 py-2.5`}>
                <Select
                  label={`Subject ${i + 1}`}
                  className="col-span-4 md:col-span-1"
                  value={label(row)}
                  onChange={(option) => update(i, { ...parse(option), raw: null, grade: '' })}
                  options={OPTIONS.filter((o) => o === label(row) || !taken.includes(o))}
                  placeholder="Select a subject"
                />
                {row.kind === 'general' && (
                  <NumberInput label={`Result for ${row.subject || `subject ${i + 1}`}`} value={row.raw} max={100} onChange={(raw) => update(i, { raw })} />
                )}
                {row.kind === 'applied' && (
                  <Select
                    label={`Grade for ${row.subject}`}
                    value={row.grade}
                    onChange={(grade) => update(i, { grade })}
                    options={qceAppliedGrades(row.subject)}
                    placeholder="Grade"
                  />
                )}
                {row.kind === 'vet' && <span className="text-right text-sm text-muted">Completed</span>}
                <span className="text-right font-semibold">
                  {fmt(scaled?.value, 2)}
                  {scaled && scaled.range !== 'inside' && <sup>{scaled.range === 'below' ? 'b' : 'a'}</sup>}
                </span>
                <span>
                  {scaled && result.tea !== null && (result.counted[i] ? <Chip tone="blue">Counted</Chip> : <Chip tone="quiet">Not counted</Chip>)}
                </span>
                <button
                  type="button"
                  aria-label={`Remove ${row.subject || `subject ${i + 1}`}`}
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
          <button type="button" className={button} onClick={() => setRows([...rows, { kind: 'general', subject: '', raw: null, grade: '' }])}>
            <Plus size={16} aria-hidden />
            Add subject
          </button>
          <button type="button" className={button} onClick={() => setRows(EMPTY)}>
            Clear
          </button>
        </div>
        <p className={fine}>
          Scaled results are read off QTAC’s {QCE_YEAR} table, which gives each subject at the 25th, 50th, 75th, 90th and 99th
          percentiles. Subjects with fewer than 50 students are not in the table. You also need a C or better in an English subject
          to be eligible for an ATAR.
          {outside && (
            <>
              {' '}
              <sup>b</sup> Below the 25th percentile, <sup>a</sup> above the 99th: QTAC publishes nothing there, so the nearest
              published value is shown.
            </>
          )}
        </p>
      </div>

      <ResultPanel
        label="Your Tertiary Entrance Aggregate"
        value={fmt(result.tea, 2)}
        note={
          result.tea === null
            ? 'Enter five General subjects, or four plus one Applied subject or VET qualification.'
            : 'Out of 500: your best five scaled results'
        }
      >
        <Facts rows={[['Results entered', result.results], ['ATAR', 'Not published']]} />
        <p className={fine}>
          QTAC does not publish how a TEA converts to an ATAR, so we do not show one. Any site that does is estimating.
        </p>
        <ShareButton urlOf={shareUrl} />
      </ResultPanel>
    </div>
  );
}
