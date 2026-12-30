// The Lesson board's 3D studio for Le Chatelier: a vessel of N2, H2 and NH3 molecules under a piston, pressure and
// temperature sliders, Add N2, Reset, the NH3 yield and Kc readouts, and the "Let it settle" shift banner.
// Drawn in 2D (positioned molecules, as on the board); the numbers come from the equilibrium model in haber.ts.
import { useState } from 'react';
import { sliders } from '@app/ui/motion';
import { Slider } from '@app/ui/web/motion';
import { Button, cx } from '../../ui';
import './lesson.css';
import { type Conditions, formatK, kc, shiftOf, yieldOf } from './haber';

type Kind = 'nh3' | 'n2' | 'h2';
type Change = 'p' | 'T' | 'n2' | null;

const BASE: Conditions = { p: 200, T: 450, n2: 0 };
// Molecule slots from the board: [left %, top %, rotation°].
const SLOTS: [number, number, number][] = [[6, 60, 10], [24, 72, -20], [44, 60, 30], [64, 72, 0], [12, 32, -10], [34, 40, 15], [56, 30, -25], [74, 44, 20], [8, 6, 5], [30, 12, -15], [52, 4, 25], [72, 14, -5]];
const NAMES: Record<Kind, string> = { nh3: 'Ammonia molecule', n2: 'Nitrogen molecule', h2: 'Hydrogen molecule' };

/** Chapter presets: opening one of these sections in 3D sets up the change it describes (board CH list). */
export const HABER_PRESETS: Record<string, { patch: Conditions; last: Change }> = {
  Concentration: { patch: { p: 200, T: 450, n2: 1 }, last: 'n2' },
  Pressure: { patch: { p: 250, T: 450, n2: 0 }, last: 'p' },
  Temperature: { patch: { p: 200, T: 600, n2: 0 }, last: 'T' },
};

export function useHaber() {
  const [now, setNow] = useState<Conditions>(BASE);
  const [settled, setSettled] = useState<Conditions>(BASE);
  const [last, setLast] = useState<Change>(null);
  const [sel, setSel] = useState(3);

  const shown = yieldOf(settled);
  const changed = now.p !== settled.p || now.T !== settled.T || now.n2 !== settled.n2;
  const dir = changed ? shiftOf(settled, now) : 'none';
  const nNH3 = Math.max(1, Math.min(10, Math.round((shown / 100) * 14)));
  const kindAt = (i: number): Kind => (i < nNH3 ? 'nh3' : i - nNH3 < settled.n2 * 2 ? 'n2' : i % 2 ? 'n2' : 'h2');
  const selKind = kindAt(sel);
  const k = formatK(kc(now.T));

  let shift = { badge: '', arrow: '', text: '' };
  if (changed) {
    const qk = dir === 'left' ? 'Q > Kc' : 'Q < Kc';
    const arrow = dir === 'left' ? '←' : dir === 'right' ? '→' : '';
    if (last === 'T') shift = { badge: qk, arrow, text: `Temperature changes Kc itself (now ${k}). Shifting ${dir}.` };
    else if (last === 'n2') shift = { badge: 'Q < Kc', arrow: '→', text: 'More N₂ lowers Q. Shifting right; Kc is unchanged.' };
    else shift = { badge: qk, arrow, text: `4 gas moles left, 2 right. Shifting ${dir}; Kc is unchanged.` };
  }

  const nowLine = {
    nh3: changed && dir === 'right' ? 'More are forming right now.' : changed ? 'Some are breaking apart right now.' : `Forming and breaking at equal rates, so it stays at ${shown}%.`,
    n2: changed && dir === 'right' ? 'Being used up to make more NH₃.' : changed ? 'Reappearing as NH₃ breaks apart.' : 'Reacting and re-forming at equal rates.',
    h2: changed && dir === 'right' ? 'Three are used for every N₂.' : changed ? 'Reappearing as the position shifts left.' : 'Constant now, but cubed in Kc.',
  }[selKind];
  const answer = {
    nh3: { title: 'Ammonia, NH₃.', what: 'The product: 4 gas particles become 2.' },
    n2: { title: 'Nitrogen, N₂.', what: 'A reactant with a strong triple bond.' },
    h2: { title: 'Hydrogen, H₂.', what: 'A reactant: you need 3 per N₂.' },
  }[selKind];

  return {
    now,
    shown,
    changed,
    dir,
    shift,
    k,
    sel,
    kindAt,
    answer: { ...answer, now: nowLine },
    pick: setSel,
    change: (patch: Partial<Conditions>, why: Exclude<Change, null>) => {
      setNow((c) => ({ ...c, ...patch }));
      setLast(why);
    },
    preset: (title: string) => {
      const p = HABER_PRESETS[title];
      if (!p) return;
      setSettled(BASE);
      setNow(p.patch);
      setLast(p.last);
    },
    settle: () => setSettled(now),
    reset: () => {
      setNow(BASE);
      setSettled(BASE);
      setLast(null);
    },
  };
}

export type Haber = ReturnType<typeof useHaber>;

export function HaberStage({ h }: { h: Haber }) {
  const pistonTop = 6 + ((h.now.p - 50) / 250) * 34;
  const [sx, sy] = SLOTS[h.sel];
  return (
    <section aria-label="Lesson scene" className="relative h-80.5 overflow-hidden rounded-16 border border-line bg-inset sm:h-120.5">
      <div
        className={cx('absolute right-[12%] bottom-[12%] left-[12%] rounded-b-16 border-2 border-t-0 border-line-strong', h.now.T >= 550 ? 'bg-tint-hot' : h.now.T <= 300 ? 'bg-tint-cold' : 'bg-transparent')}
        style={{ top: `${pistonTop.toFixed(1)}%` }}
      >
        <div className="absolute -top-3.5 -right-0.5 -left-0.5 h-3.5 rounded-4 bg-line-strong" />
        <div className="absolute -top-40 left-1/2 -ml-1.25 h-36.5 w-2.5 bg-line-2" />
        {SLOTS.map(([x, y, r], i) => {
          const kind = h.kindAt(i);
          return (
            <button
              data-track="lesson.haber_slot"
              key={i}
              type="button"
              onClick={() => h.pick(i)}
              aria-label={NAMES[kind] + (h.sel === i ? ', circled' : '')}
              aria-pressed={h.sel === i}
              className="absolute h-14 w-16 cursor-pointer border-0 bg-transparent p-0"
              style={{ left: `${x}%`, top: `${y}%`, transform: `rotate(${r}deg)` }}
            >
              <Molecule kind={kind} />
            </button>
          );
        })}
        <svg width="120" height="100" viewBox="0 0 120 100" aria-hidden className="pointer-events-none absolute" style={{ left: `calc(${sx}% - 28px)`, top: `calc(${sy}% - 22px)` }}>
          <path className="stroke-brand-ink" d="M22 30 C 18 6, 80 0, 104 22 C 122 44, 104 92, 60 94 C 20 96, 4 70, 10 48 C 13 38, 18 34, 26 28" fill="none" strokeWidth="3" strokeDasharray="6 6" strokeLinecap="round" />
        </svg>
      </div>
      <div className="absolute top-4 left-4 flex flex-wrap gap-2">
        <span className="flex items-baseline gap-2 rounded-12 border border-line bg-surface px-3 py-2 text-14 text-ink-2">
          <span>
            NH<sub>3</sub> yield
          </span>
          <span className="num text-16 text-brand-ink">{h.shown}%</span>
        </span>
        <span className="flex items-baseline gap-2 rounded-12 border border-line bg-surface px-3 py-2 text-14 text-ink-2">
          <span>
            K<sub>c</sub>
          </span>
          <span className="num text-16 text-ink">{h.k}</span>
        </span>
      </div>
      {h.changed && (
        <div aria-live="polite" className="absolute right-4 bottom-4 left-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-12 border border-line-strong bg-surface px-4 py-3">
          <span className="num flex items-center gap-2 text-14">
            {h.shift.badge}
            <span className="inline-block lesson-nudge">{h.shift.arrow}</span>
          </span>
          <span className="flex-[1_1_240px] text-14 leading-normal text-ink-2">{h.shift.text}</span>
          <Button data-track="lesson.studio_settle" size="md" onClick={h.settle}>
            Let it settle
          </Button>
        </div>
      )}
    </section>
  );
}

const atom = 'absolute rounded-pill';
const N = cx(atom, 'bg-[radial-gradient(circle_at_35%_30%,var(--color-atom-n),var(--color-atom-n-2))]');
const H = cx(atom, 'bg-[radial-gradient(circle_at_35%_30%,var(--color-atom-h),var(--color-atom-h-2))]');

function Molecule({ kind }: { kind: Kind }) {
  if (kind === 'nh3')
    return (
      <>
        <span className={cx(N, 'top-3.5 left-4.5 h-7 w-7')} />
        <span className={cx(H, 'top-8.5 left-1 h-4 w-4')} />
        <span className={cx(H, 'top-8.5 left-11 h-4 w-4')} />
        <span className={cx(H, 'top-0 left-6 h-4 w-4')} />
      </>
    );
  if (kind === 'n2')
    return (
      <>
        <span className={cx(N, 'top-4 left-2 h-6 w-6')} />
        <span className={cx(N, 'top-4 left-7 h-6 w-6')} />
      </>
    );
  return (
    <>
      <span className={cx(H, 'top-5 left-4 h-4 w-4')} />
      <span className={cx(H, 'top-5 left-[29px] h-4 w-4')} />
    </>
  );
}

export function HaberControls({ h }: { h: Haber }) {
  return (
    <section aria-label="Conditions" className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] items-end gap-x-6 gap-y-4 rounded-16 border border-line bg-surface p-5">
      <Slider data-track="lesson.studio_pressure" label="Pressure" format={(p) => `${p} atm`} min={50} max={300} step={10} value={h.now.p} onChange={(p) => h.change({ p }, 'p')} />
      <Slider data-track="lesson.studio_temperature" look={sliders.heatDrop} label="Temperature" format={(T) => `${T} °C`} min={200} max={700} step={25} value={h.now.T} onChange={(T) => h.change({ T }, 'T')} />
      <div className="flex gap-3">
        <Button data-track="lesson.studio_add" variant="secondary" size="md" className="flex-1" disabled={h.now.n2 >= 2} onClick={() => h.change({ n2: Math.min(2, h.now.n2 + 1) }, 'n2')}>
          <span>
            Add N<sub>2</sub>
          </span>
        </Button>
        <button data-track="lesson.studio_reset" type="button" onClick={h.reset} className="min-h-11 cursor-pointer rounded-12 border-0 bg-transparent px-2 text-14 font-semibold text-brand-ink hover:text-brand-ink-hover">
          Reset
        </button>
      </div>
    </section>
  );
}
