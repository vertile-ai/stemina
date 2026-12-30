// Numbers that move to their new value. <RollingNumber> is text: it takes the font, size and colour around it, sits on the
// text baseline and keeps the line height; each digit is a wheel clipped to one line. <FlipNumber> draws a tile per
// character (../../motion/numbers.ts). Screen readers hear the final value once, with no live region of their own.
import { useEffect, useRef, useState } from 'react';
import { cx } from '../cx';
import { useOnce, useSpring } from '../../motion/hooks';
import { ROLL, STAGGER_MS, WHEEL, at, flap, isDigit, turnTo, wheelAt, type TileLook } from '../../motion/numbers';
import { SceneView, useStill } from './Scene';
import './counter.css';

const toText = (n: number) => n.toLocaleString();

/** Remembers which way the value last moved: 1 up, -1 down. */
function useDirection(value: number) {
  const [seen, setSeen] = useState({ value, dir: 1 });
  if (seen.value !== value) setSeen({ value, dir: value > seen.value ? 1 : -1 });
  return seen.value === value ? seen.dir : value > seen.value ? 1 : -1;
}

/** The text as shown: a shorter text keeps its old leading places until they have folded away. */
function useGhost(text: string, ms: number) {
  const [ghost, setGhost] = useState(text);
  useEffect(() => {
    if (text.length >= ghost.length) return setGhost(text);
    const id = setTimeout(() => setGhost(text), ms);
    return () => clearTimeout(id);
  }, [text, ghost.length, ms]);
  return text.length >= ghost.length ? text : ghost;
}

function Wheel({ digit, dir, delay, still }: { digit: number; dir: number; delay: number; still: boolean }) {
  const [target, setTarget] = useState(digit);
  const pos = useRef(digit);
  useEffect(() => {
    const next = turnTo(pos.current, digit, dir);
    if (next === pos.current) return;
    pos.current = next;
    if (still) return setTarget(next);
    const id = setTimeout(() => setTarget(next), delay);
    return () => clearTimeout(id);
  }, [digit]); // eslint-disable-line react-hooks/exhaustive-deps -- a new direction alone does not turn the wheel
  const p = useSpring(target, still, ROLL).v;
  return (
    <>
      <span className="invisible min-w-0">{digit}</span>
      <span className="absolute inset-x-0 top-0 text-center" style={{ transform: `translateY(${(-wheelAt(p) * 100) / WHEEL.length}%)` }}>
        {WHEEL.map((d, i) => <span key={i} className="block">{d}</span>)}
      </span>
    </>
  );
}

/** One place: a wheel for a digit, a fixed character for a separator. It opens and folds its width as places come and go. */
function Place({ ch, open, appear, dir, delay, still }: { ch: string; open: boolean; appear: boolean; dir: number; delay: number; still: boolean }) {
  const [wide, setWide] = useState(!appear || still);
  useEffect(() => {
    if (wide) return;
    // Two frames, so the folded width is painted before it opens.
    let id = requestAnimationFrame(() => { id = requestAnimationFrame(() => setWide(true)); });
    return () => cancelAnimationFrame(id);
  }, [wide]);
  const on = open && wide;
  return (
    <span className="relative inline-grid transition-[grid-template-columns,opacity] duration-300 ease-out [clip-path:inset(0)] motion-reduce:transition-none"
      style={{ gridTemplateColumns: on ? '1fr' : '0fr', opacity: on ? 1 : 0 }}>
      {isDigit(ch) ? <Wheel digit={Number(ch)} dir={dir} delay={delay} still={still} /> : <span className="min-w-0 whitespace-pre">{ch}</span>}
    </span>
  );
}

/** A number whose digits roll like wheels to each new value: up when it grows, down when it shrinks, each place a touch
 *  later than the one on its right. `format` turns the number into text (default `toLocaleString`). */
export function RollingNumber({ value, format = toText, className }: { value: number; format?: (n: number) => string; className?: string }) {
  const still = useStill();
  const text = format(value);
  const dir = useDirection(value);
  const shown = useGhost(text, 320);
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; }, []);
  const places = Array.from({ length: shown.length }, (_, i) => shown.length - 1 - i);
  return (
    <span className={cx('tabular-nums', className)}>
      <span className="sr-only">{text}</span>
      <span aria-hidden className="inline-flex">
        {places.map((p) => {
          const ch = at(text, p);
          return <Place key={`${p}${isDigit(ch ?? at(shown, p)) ? 'd' : at(shown, p)}`} ch={ch ?? at(shown, p)} open={ch !== undefined}
            appear={mounted.current} dir={dir} delay={p * STAGGER_MS} still={still} />;
        })}
      </span>
    </span>
  );
}

function Tile({ ch, dir, look, still }: { ch: string; dir: number; look: TileLook; still: boolean }) {
  const [pair, setPair] = useState({ was: ch, now: ch, n: 0 });
  if (pair.now !== ch) setPair({ was: pair.now, now: ch, n: pair.n + 1 });
  const k = useOnce(pair.n, 420, still);
  return <SceneView scene={look} frame={{ v: pair.n ? k : 1, text: pair.was + pair.now, n: dir }} className="block" />;
}

/** A number on tiles that flip (`numbers.flap`, the default) or roll (`numbers.tile`) when a character changes. */
export function FlipNumber({ value, format = toText, look = flap, className }: { value: number; format?: (n: number) => string; look?: TileLook; className?: string }) {
  const still = useStill();
  const text = format(value);
  const dir = useDirection(value);
  return (
    <span className={cx('inline-flex gap-1', className)}>
      <span className="sr-only">{text}</span>
      {[...text].map((_, i) => {
        const place = text.length - 1 - i;
        return <span key={place} aria-hidden><Tile ch={at(text, place)} dir={dir} look={look} still={still} /></span>;
      })}
    </span>
  );
}

/** A mechanical counter: each digit on its own drum in a metal housing, the last drum red. A carry ripples from the right,
 *  one drum after another. `digits` places, padded with zeros. */
export function Odometer({ value, digits = 6, className }: { value: number; digits?: number; className?: string }) {
  const still = useStill();
  const dir = useDirection(value);
  const text = String(Math.max(0, Math.floor(value))).padStart(digits, '0').slice(-digits);
  return (
    <span className={cx('ui-odometer', className)}>
      <span className="sr-only">{value.toLocaleString()}</span>
      <span aria-hidden className="ui-odometer-row">
        {[...text].map((ch, i) => {
          const place = digits - 1 - i;
          return <span key={place} className="ui-odometer-drum"><Wheel digit={Number(ch)} dir={dir} delay={place * 110} still={still} /></span>;
        })}
      </span>
    </span>
  );
}

const round = 'ui-press grid size-12 shrink-0 place-items-center rounded-pill border-2 border-line bg-surface text-ink shadow-(--button-edge-secondary) mb-(--button-secondary-edge) active:translate-y-(--button-secondary-edge) active:shadow-none disabled:translate-y-(--button-secondary-edge) disabled:shadow-none disabled:text-muted';

/** Minus, the number on its wheels, plus. Hold a button to keep counting; arrow keys work on the number. */
export function Stepper({ value, onChange, label, min, max, step = 1, format = toText, glow, className }: {
  value: number; onChange: (n: number) => void; label: string; min: number; max: number; step?: number; format?: (n: number) => string;
  /** Glowing glass keys around a lit ring, for a dark stage. */
  glow?: boolean; className?: string;
}) {
  const [held, setHeld] = useState(0);
  const live = useRef(value);
  live.current = value;
  const timer = useRef(0);
  const nudge = (by: number) => {
    const next = Math.min(max, Math.max(min, live.current + by));
    if (next !== live.current) { live.current = next; onChange(next); }
  };
  // Hold: one step at once, then repeat after a pause, faster as it goes on.
  const hold = (by: number) => {
    setHeld(by);
    nudge(by);
    let wait = 380;
    const again = () => { nudge(by); wait = Math.max(70, wait * 0.8); timer.current = window.setTimeout(again, wait); };
    timer.current = window.setTimeout(again, wait);
  };
  const stop = () => { clearTimeout(timer.current); setHeld(0); };
  useEffect(() => stop, []);
  const button = (by: number, name: string, off: boolean) => (
    <button type="button" aria-label={`${name} ${label}`} disabled={off} tabIndex={-1} className={glow ? 'ui-step-key' : round}
      onPointerDown={(e) => { e.preventDefault(); hold(by); }} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); nudge(by); } }}>
      {/* Drawn: the icon font has no plus. */}
      <svg aria-hidden viewBox="0 0 24 24" className="size-6"><path d={by > 0 ? 'M12 5v14M5 12h14' : 'M5 12h14'} stroke="currentColor" strokeWidth={3} strokeLinecap="round" /></svg>
    </button>
  );
  return (
    <div className={cx('flex items-center justify-between gap-3', glow && 'ui-stepper-glow', className)}>
      {button(-step, 'Decrease', value <= min)}
      <div role="spinbutton" tabIndex={0} aria-label={label} aria-valuenow={value} aria-valuemin={min} aria-valuemax={max} aria-valuetext={format(value)}
        onKeyDown={(e) => {
          const by = { ArrowUp: step, ArrowRight: step, ArrowDown: -step, ArrowLeft: -step, PageUp: step * 10, PageDown: -step * 10 }[e.key];
          if (e.key === 'Home') nudge(min - value);
          else if (e.key === 'End') nudge(max - value);
          else if (by) nudge(by);
          else return;
          e.preventDefault();
        }}
        data-held={held > 0 ? 'up' : held < 0 ? 'down' : undefined}
        className={cx('min-w-0 text-center text-40 outline-offset-2 outline-brand-ink focus-visible:outline-3', glow ? 'ui-step-ring' : 'num rounded-12 px-2')}>
        <RollingNumber value={value} format={format} />
      </div>
      {button(step, 'Increase', value >= max)}
    </div>
  );
}
