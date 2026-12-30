// Cards for choosing and comparing: a before/after slider, choice cards whose selection slides between them, a list
// that regroups when it is filtered, and a grid that is dealt in from a pile. Numbers from ../../motion/cards.ts.
import { Children, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cx } from '../cx';
import { Icon } from '../Icon';
import { DEAL_GAP, GLIDE, handle, pileTurn, SETTLE, SETTLE_MS } from '../../motion/cards';
import { useSpring } from '../../motion/hooks';
import { face } from './CardFaces';
import { SceneView, useStill } from './Scene';
import './cards.css';

/** Two pictures in one frame with a handle between them: `before` on the left, `after` on the right. It runs on a real
 *  range input, so arrows, Home/End and screen readers work. */
export function CompareSlider({ before, after, label, beforeLabel = 'Before', afterLabel = 'After', className }: {
  before: ReactNode; after: ReactNode; label: string; beforeLabel?: string; afterLabel?: string; className?: string;
}) {
  const still = useStill();
  const [value, setValue] = useState(50);
  const [held, setHeld] = useState(false);
  const v = useSpring(value, still, { stiffness: 700, damping: 40 });
  const press = useSpring(held ? 1 : 0, still, { stiffness: 420, damping: 24 });
  const chip = 'pointer-events-none absolute top-3 rounded-pill bg-surface px-3 py-1 text-12 font-bold text-ink';
  return (
    <div className={cx(face, 'relative overflow-hidden outline-offset-2 outline-brand-ink has-focus-visible:outline-3', className)}>
      {before}
      <div className="absolute inset-0" style={{ clipPath: `inset(0 0 0 ${v.v}%)` }}>{after}</div>
      <span className={cx(chip, 'left-3')} style={{ opacity: v.v > 18 ? 1 : 0 }}>{beforeLabel}</span>
      <span className={cx(chip, 'right-3')} style={{ opacity: v.v < 82 ? 1 : 0 }}>{afterLabel}</span>
      <div className="pointer-events-none absolute inset-y-0 w-1 -translate-x-1/2 bg-surface" style={{ left: `${v.v}%` }} />
      <div className="pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: `clamp(28px, ${v.v}%, calc(100% - 28px))` }}>
        <SceneView scene={handle} frame={{ press: press.v }} />
      </div>
      <input type="range" min={0} max={100} value={value} aria-label={label} aria-valuetext={`${value}% ${beforeLabel}, ${100 - value}% ${afterLabel}`}
        onChange={(e) => setValue(Number(e.target.value))} onPointerDown={() => setHeld(true)} onPointerUp={() => setHeld(false)} onPointerCancel={() => setHeld(false)}
        className="absolute inset-0 m-0 h-full w-full cursor-ew-resize touch-pan-y opacity-0" />
    </div>
  );
}

/** Cards to pick one of, as radio buttons: a thick frame slides from the old choice to the new one and settles. Arrow
 *  keys move the choice. `className` sets the layout (default: one row of equal cards). `glass` for frosted cards on a
 *  coloured place: the chosen one fills with light and rises. */
export function ChoiceCards<V extends string>({ options, value, onChange, label, glass, className }: {
  options: { value: V; label: string; content?: ReactNode }[]; value: V; onChange: (v: V) => void; label: string; glass?: boolean; className?: string;
}) {
  const still = useStill();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const box = useRef<HTMLDivElement>(null);
  const [plate, setPlate] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const at = options.findIndex((o) => o.value === value);
  useLayoutEffect(() => {
    const measure = () => { const el = refs.current[at]; if (el) setPlate({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight }); };
    measure();
    const o = new ResizeObserver(measure);
    if (box.current) o.observe(box.current);
    return () => o.disconnect();
  }, [at]);
  const keys = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const i = (at + step + options.length) % options.length;
    onChange(options[i].value);
    refs.current[i]?.focus();
  };
  return (
    <div ref={box} role="radiogroup" aria-label={label} onKeyDown={keys} className={cx('relative grid auto-cols-fr grid-flow-col gap-3', className)}>
      {options.map((o, i) => {
        const on = i === at;
        return (
          <button key={o.value} ref={(el) => { refs.current[i] = el; }} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} onClick={() => onChange(o.value)}
            className={cx('relative flex min-h-11 cursor-pointer flex-col items-center justify-center gap-1 rounded-16 p-3 text-center transition-colors duration-200 outline-offset-4 outline-brand-ink focus-visible:outline-3',
              glass ? 'ui-choice-glass' : cx('border-2 border-b-4 border-line', on ? 'bg-selected text-brand-ink' : 'bg-surface text-ink'))}>
            {o.content}
            <span className="text-14 font-bold">{o.label}</span>
            <span aria-hidden className={cx('absolute right-1.5 top-1.5 flex transition-transform duration-200', on ? 'scale-100' : 'scale-0')}><Icon name="check_circle" className="text-20" /></span>
          </button>
        );
      })}
      {plate && !glass && (
        <div aria-hidden className="pointer-events-none absolute rounded-16 border-4 border-brand-ink"
          style={{ left: plate.x, top: plate.y, width: plate.w, height: plate.h, transition: still ? 'none' : `all ${SETTLE_MS}ms ${SETTLE}` }} />
      )}
    </div>
  );
}

/** A list whose rows slide to their new places when it changes (a filter, a sort, a row saved into another group); new
 *  rows grow in, and the list's own height moves with them. Give each item a stable key. */
export function RegroupList<T>({ items, keyOf, render, label, className }: {
  items: T[]; keyOf: (item: T) => string; render: (item: T) => ReactNode; label: string; className?: string;
}) {
  const still = useStill();
  const rows = useRef(new Map<string, HTMLLIElement>());
  const list = useRef<HTMLUListElement>(null);
  const last = useRef<{ tops: Map<string, number>; tall: number } | null>(null);
  useLayoutEffect(() => {
    const now = new Map([...rows.current].map(([k, el]) => [k, el.offsetTop]));
    // Read off the rows: the list's own height may still be on its way from the change before.
    const tall = Math.max(0, ...[...rows.current.values()].map((el) => el.offsetTop + el.offsetHeight)) - Math.min(...now.values(), Infinity);
    const was = last.current;
    last.current = { tops: now, tall: Math.max(0, tall) };
    if (!was || still) return;
    const before = was.tops;
    if (was.tall !== last.current.tall) list.current?.animate([{ height: `${was.tall}px` }, { height: `${last.current.tall}px` }], { duration: SETTLE_MS, easing: GLIDE });
    for (const [k, top] of now) {
      const el = rows.current.get(k);
      const was = before.get(k);
      if (!el) continue;
      if (was === undefined) el.animate([{ opacity: 0, transform: 'scale(0.9)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: SETTLE });
      else if (was !== top) el.animate([{ transform: `translateY(${was - top}px)` }, { transform: 'none' }], { duration: SETTLE_MS, easing: GLIDE });
    }
  });
  return (
    <ul ref={list} aria-label={label} className={cx('flex flex-col gap-2', className)}>
      {items.map((item) => {
        const k = keyOf(item);
        return <li key={k} ref={(el) => { if (el) rows.current.set(k, el); else rows.current.delete(k); }}>{render(item)}</li>;
      })}
    </ul>
  );
}

/** Children dealt in from a pile in the middle into a grid of `columns`, one after another, each turning straight as it
 *  lands. It deals on mount and again whenever `deal` changes. */
export function DealIn({ children, deal, columns = 3, className }: { children: ReactNode; deal?: unknown; columns?: number; className?: string }) {
  const still = useStill();
  const box = useRef<HTMLDivElement>(null);
  const [round, setRound] = useState(0);
  useEffect(() => setRound((r) => r + 1), [deal]);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || still || !round) return;
    const mid = { x: el.clientWidth / 2, y: el.clientHeight / 2 };
    [...el.children].forEach((c, i) => {
      const card = c as HTMLElement;
      const dx = mid.x - (card.offsetLeft + card.offsetWidth / 2);
      const dy = mid.y - (card.offsetTop + card.offsetHeight / 2);
      card.animate([
        { transform: `translate(${dx}px, ${dy}px) rotate(${pileTurn(i)}deg) scale(0.7)`, opacity: 0 },
        { opacity: 1, offset: 0.2 },
        { transform: 'none', opacity: 1 },
      ], { duration: 560, delay: i * DEAL_GAP, easing: SETTLE, fill: 'backwards' });
    });
  }, [round, still]);
  return (
    <div ref={box} className={cx('relative grid gap-2', className)} style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
      {Children.toArray(children).map((c, i) => <div key={i} className="min-w-0">{c}</div>)}
    </div>
  );
}
