import { Plus, X } from 'lucide-react';
import { SACE_GRADES, type SaceGrade, type SaceRow, saceGradeValue } from '../lib/atar';
import { Chip, NumberInput, Section, Select, button, fine, primaryButton, useStored } from '../ui';

// One assessment type of a subject. The external assessment may be entered as a grade, or as the exact
// numeric equivalent (out of 15) printed on a Student Assessment Summary.
type Part = { name: string; weight: number | null; grade: SaceGrade | ''; exact: number | null; external: boolean };
type Entry = { parts: Part[] };
const blank = (): Entry => ({
  parts: [
    { name: 'School assessment type 1', weight: 30, grade: '', exact: null, external: false },
    { name: 'School assessment type 2', weight: 40, grade: '', exact: null, external: false },
    { name: 'External assessment', weight: 30, grade: '', exact: null, external: true },
  ],
});

/** Raw score out of 15, as SATAC builds it. A graded external assessment gives a range of about half a point either way. */
function rawScore(parts: Part[]): { low: number; high: number } | null {
  if (parts.reduce((s, p) => s + (p.weight ?? 0), 0) !== 100) return null;
  let low = 0;
  let high = 0;
  for (const p of parts) {
    const share = (p.weight ?? 0) / 100;
    if (p.external && p.exact !== null) {
      low += p.exact * share;
      high += p.exact * share;
    } else if (p.grade === '') {
      return null;
    } else {
      const value = saceGradeValue(p.grade);
      low += (p.external ? Math.max(value - 0.5, 0) : value) * share;
      high += (p.external ? Math.min(value + 0.4, 15) : value) * share;
    }
  }
  return { low, high };
}

const grid = 'grid grid-cols-[minmax(0,1fr)_76px_92px_28px] items-center gap-x-2 sm:grid-cols-[minmax(0,1fr)_88px_104px_92px_28px]';

export default function SaceGrades({ rows }: { rows: SaceRow[] }) {
  const [entries, setEntries] = useStored<Record<string, Entry>>('atar.sace.grades', {});
  const subjects = rows.filter((r) => r.subject.trim() !== '' && r.scaled !== null);
  const ready = subjects.filter((r) => entries[r.subject] && rawScore(entries[r.subject].parts)).length;

  const setParts = (subject: string, parts: Part[]) => setEntries({ ...entries, [subject]: { parts } });
  const patch = (subject: string, index: number, change: Partial<Part>) =>
    setParts(subject, entries[subject].parts.map((p, k) => (k === index ? { ...p, ...change } : p)));

  return (
    <Section
      id="grades"
      title="Compare your SACE grades and scaled score"
      intro="Enter assessment grades to estimate your raw score. The grade form saves your entries in this browser."
    >
      <div className="mt-5 grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-10">
        <div className="min-w-0">
          {subjects.length === 0 && (
            <p className="rounded-sm border border-dashed border-line px-4 py-6 text-ink-2">
              Enter a subject and its scaled score in the calculator above, then add its grades here.
            </p>
          )}
          {subjects.map((row) => {
            const entry = entries[row.subject];
            const raw = entry ? rawScore(entry.parts) : null;
            const weightTotal = entry?.parts.reduce((s, p) => s + (p.weight ?? 0), 0);
            return (
              <article key={row.subject} className={`mb-3 rounded-sm border border-line ${entry ? '' : 'border-dashed'}`}>
                <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3">
                  <h3 className="text-md font-bold">{row.subject}</h3>
                  {entry ? (
                    <span className="text-ink-2">
                      Scaled {row.scaled!.toFixed(2)} ·{' '}
                      <b className="text-ink">
                        {raw ? (raw.high - raw.low < 0.005 ? `Raw ${raw.low.toFixed(2)}` : `Raw ${raw.low.toFixed(2)} to ${raw.high.toFixed(2)}`) : 'Raw –'}
                      </b>{' '}
                      <span className="text-muted">/ 15</span>
                    </span>
                  ) : (
                    <button type="button" className="font-semibold underline" onClick={() => setParts(row.subject, blank().parts)}>
                      Add grades
                    </button>
                  )}
                </header>
                {entry && (
                  <div className="border-t border-line-2 px-4 pb-3">
                    <div className={`${grid} border-b border-line py-2 text-xs font-semibold text-muted`}>
                      <span>Assessment type</span>
                      <span>Weight %</span>
                      <span>Grade</span>
                      <span className="hidden text-right sm:block">Raw points</span>
                      <span />
                    </div>
                    {entry.parts.map((p, k) => {
                      const value = p.external && p.exact !== null ? p.exact : p.grade ? saceGradeValue(p.grade) : null;
                      return (
                        <div key={k} className={`${grid} gap-y-1.5 border-b border-line-2 py-2 last:border-b-0`}>
                          <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                            <input
                              aria-label="Assessment type name"
                              value={p.name}
                              onChange={(e) => patch(row.subject, k, { name: e.target.value })}
                              className="h-10 min-w-0 flex-1 basis-32 rounded-sm border border-line bg-paper px-2.5"
                            />
                            {p.external && <Chip tone="quiet">External</Chip>}
                          </span>
                          <NumberInput label={`Weight of ${p.name}`} value={p.weight} max={100} onChange={(weight) => patch(row.subject, k, { weight })} />
                          {p.external && p.exact !== null ? (
                            <NumberInput label={`Exact result for ${p.name}`} value={p.exact} max={15} step={0.1} onChange={(exact) => patch(row.subject, k, { exact })} />
                          ) : (
                            <Select
                              label={`Grade for ${p.name}`}
                              value={p.grade}
                              onChange={(grade) => patch(row.subject, k, { grade: grade as SaceGrade | '' })}
                              options={SACE_GRADES}
                              placeholder="Grade"
                            />
                          )}
                          <span className="hidden text-right text-ink-2 sm:block">
                            {value === null || p.weight === null ? '–' : ((value * p.weight) / 100).toFixed(2)}
                          </span>
                          {p.external ? (
                            <span />
                          ) : (
                            <button
                              type="button"
                              aria-label={`Remove ${p.name}`}
                              onClick={() => setParts(row.subject, entry.parts.filter((_, j) => j !== k))}
                              className="grid h-7 w-7 place-items-center text-muted hover:text-ink"
                            >
                              <X size={14} aria-hidden />
                            </button>
                          )}
                          {p.external && (
                            <button
                              type="button"
                              className="col-span-full justify-self-start text-sm font-semibold underline"
                              onClick={() => patch(row.subject, k, p.exact === null ? { exact: 0, grade: '' } : { exact: null })}
                            >
                              {p.exact === null ? 'I have the exact value from a Student Assessment Summary' : 'Enter a grade instead'}
                            </button>
                          )}
                        </div>
                      );
                    })}
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        className={button}
                        onClick={() =>
                          setParts(row.subject, [
                            ...entry.parts.filter((p) => !p.external),
                            { name: `School assessment type ${entry.parts.length}`, weight: null, grade: '', exact: null, external: false },
                            ...entry.parts.filter((p) => p.external),
                          ])
                        }
                      >
                        <Plus size={16} aria-hidden />
                        Add assessment type
                      </button>
                      {weightTotal !== 100 && (
                        <span role="alert" className="font-semibold text-bad">
                          Weights add to {weightTotal}%, not 100%.
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
          {subjects.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <span className="text-ink-2">
                {ready} of {subjects.length} subjects ready
              </span>
              <button type="button" disabled className={primaryButton}>
                Submissions unavailable
              </button>
            </div>
          )}
          <p className={fine}>
            Use the names and weights from your subject outline. The three rows are only a starting point.
          </p>
        </div>

        <div className="flex flex-col gap-6 lg:pt-1">
          {(
            [
              ['Where to find your grades', 'In Students Online, select a subject to open its Student Subject Record.'],
              ['Why a range', 'An exam grade spans about one point out of 15. The exact value is on the paid Student Assessment Summary.'],
              ['Shared devices', 'Other people using this browser may see your grades. Leave out names and registration numbers.'],
            ] as const
          ).map(([title, body]) => (
            <div key={title} className="border-l-4 border-accent pl-4">
              <h3 className="font-bold">{title}</h3>
              <p className="mt-1 text-ink-2">{body}</p>
            </div>
          ))}
        </div>
      </div>
    </Section>
  );
}
