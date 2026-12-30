// Small shared pieces of the landing UI.
import { ChevronDown } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { wrap } from './home/ui';

export { wrap };
export const button =
  'inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-sm border border-line bg-paper px-3.5 text-sm font-semibold text-ink transition-colors duration-150 hover:border-ink disabled:opacity-60';
export const primaryButton =
  'inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-sm bg-accent px-3.5 text-sm font-semibold text-on-accent transition-[filter] duration-150 hover:brightness-95 disabled:opacity-60';
const control = 'h-10 w-full min-w-0 rounded-sm border border-line bg-paper text-ink';

export type SelectOption = string | { value: string; label: string };

export function Select(props: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly SelectOption[];
  placeholder?: string;
  className?: string;
}) {
  const options = props.options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
  return (
    <span className={`relative block min-w-0 ${props.className ?? ''}`}>
      <select
        aria-label={props.label}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        className={`${control} appearance-none truncate pr-8 pl-2.5 font-medium ${props.value ? '' : 'text-muted'}`}
      >
        {props.placeholder !== undefined && <option value="">{props.placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown aria-hidden size={16} className="pointer-events-none absolute top-3 right-2.5 text-muted" />
    </span>
  );
}

/** Number field with its maximum shown as a suffix, e.g. "88 /100". Empty input reports null. */
export function NumberInput(props: {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  max: number;
  step?: number;
  className?: string;
}) {
  return (
    <label className={`relative block ${props.className ?? ''}`}>
      <span className="sr-only">{props.label}</span>
      <input
        type="number"
        inputMode="decimal"
        min={0}
        max={props.max}
        step={props.step ?? 1}
        value={props.value ?? ''}
        onChange={(e) => {
          const v = e.target.value === '' ? null : Number(e.target.value);
          props.onChange(v === null || Number.isNaN(v) ? null : Math.min(Math.max(v, 0), props.max));
        }}
        className={`${control} [appearance:textfield] pr-11 pl-2 text-right font-semibold [&::-webkit-inner-spin-button]:appearance-none`}
      />
      <span className="pointer-events-none absolute top-3 right-2.5 text-xs text-muted">/{props.max}</span>
    </label>
  );
}

export function Chip({ tone, children }: { tone: 'blue' | 'green' | 'quiet' | 'bad'; children: ReactNode }) {
  const tones = { blue: 'bg-s1-wash text-s1', green: 'bg-good-wash text-good', quiet: 'bg-wash text-ink-2', bad: 'bg-bad-wash text-bad' };
  return <span className={`inline-block whitespace-nowrap rounded-pill px-2 py-0.5 text-sm font-semibold ${tones[tone]}`}>{children}</span>;
}

export function Section(props: { id: string; title: string; intro?: ReactNode; aside?: ReactNode; wash?: boolean; children: ReactNode }) {
  return (
    <section id={props.id} className={`py-12 sm:py-14 ${props.wash ? 'border-y border-line bg-wash' : ''}`}>
      <div className={wrap}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h2 className="font-display text-xl leading-tight font-semibold tracking-tight">{props.title}</h2>
            {props.intro && <p className="mt-1.5 max-w-[640px] text-ink-2">{props.intro}</p>}
          </div>
          {props.aside}
        </div>
        {props.children}
      </div>
    </section>
  );
}

export const fine = 'mt-3 text-sm text-muted';

/** The amber panel beside a calculator: the ATAR in large type, then whatever explains it. */
export function ResultPanel(props: { label: string; value: string; note: ReactNode; children?: ReactNode }) {
  return (
    <aside className="flex flex-col border-t border-line bg-accent-wash p-5 sm:p-6 lg:border-t-0 lg:border-l">
      {/* The result and its note are live (the note says why there is no ATAR yet); the Facts table below is not,
          so editing an input announces "ATAR 85.40" instead of the whole panel. */}
      <div aria-live="polite" aria-atomic="true">
        <div className="font-semibold text-on-accent">{props.label}</div>
        <div className="mt-1.5 text-big-sm leading-none font-extrabold tracking-tighter sm:text-big">{props.value}</div>
        <div className="mt-2 text-ink-2">{props.note}</div>
      </div>
      {props.children}
    </aside>
  );
}

export function Facts({ rows }: { rows: [label: string, value: ReactNode][] }) {
  return (
    <dl className="mt-5 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1.5 border-t border-line pt-4">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-ink-2">{label}</dt>
          <dd className="text-right font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** State kept in localStorage so a calculator survives a reload. */
export function useStored<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(key);
      return saved ? (JSON.parse(saved) as T) : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Private browsing: the calculator still works, it just does not persist.
    }
  }, [key, value]);
  return [value, setValue] as const;
}

export const fmt = (value: number | null | undefined, digits: number) => (value == null ? '–' : value.toFixed(digits));


export function ShareButton({ urlOf }: { urlOf: () => string }) {
  const [copied, setCopied] = useState(false);
  return (
    <>
      <p className={fine}>Anyone with the link can see your entries.</p>
      <button
        type="button"
        className={`${primaryButton} mt-4 lg:mt-auto`}
        onClick={() => {
          const url = urlOf();
          const done = () => {
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2000);
          };
          if (navigator.clipboard?.writeText) {
            navigator.clipboard.writeText(url).then(done).catch(() => window.prompt('Copy this link to save or share your result', url));
          } else {
            window.prompt('Copy this link to save or share your result', url);
          }
        }}
      >
        {copied ? 'Link copied' : 'Save or share result'}
      </button>
    </>
  );
}

/** Tiny ATAR-by-year chart for the result panel. `values` is oldest to newest; the last known point is marked. */
export function Sparkline(props: { values: (number | null)[]; fromLabel: string; toLabel: string; label: string }) {
  const known = props.values.map((v, i) => ({ v, i })).filter((p): p is { v: number; i: number } => p.v !== null);
  if (known.length < 2) return null;
  const ys = known.map((p) => p.v);
  const min = Math.min(...ys);
  const max = Math.max(...ys);
  const span = max - min || 1;
  const W = 232;
  const H = 44;
  const pad = 8;
  const lastIndex = props.values.length - 1;
  const x = (i: number) => pad + (lastIndex <= 0 ? 0 : (i / lastIndex) * (W - pad * 2));
  const y = (v: number) => H - pad - ((v - min) / span) * (H - pad * 2);
  const last = known[known.length - 1];
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={props.label} className="mt-4 mb-1">
        <polyline points={known.map((p) => `${x(p.i)},${y(p.v)}`).join(' ')} fill="none" strokeWidth={2} className="stroke-ink" />
        <circle cx={x(last.i)} cy={y(last.v)} r={4} className="fill-ink" />
      </svg>
      <div className="flex justify-between text-xs text-ink-2">
        <span>{props.fromLabel}</span>
        <span>{props.toLabel}</span>
      </div>
    </>
  );
}
