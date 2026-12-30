// Reactions on a real toggle button (aria-pressed): like, favourite, bookmark, and a tap star rating on real radio inputs.
// The button is controlled: it shows `pressed` as given, so a save the server rejects never lights up. The scenes
// (../../motion/reactions.ts) only draw.
import { useEffect, useId, useRef, useState, type PointerEvent } from 'react';
import { cx } from '../cx';
import { like, ratingStar, useBurst, type ReactionLook } from '../../motion/reactions';
import { useSpring } from '../../motion/hooks';
import { SceneView, useStill } from './Scene';
import { play } from './sound';

/** A toggle with an optional count. `onPress` asks for the change; the caller flips `pressed`. With `repeat`, holding the
 *  button keeps calling `onPress` (applause-style adding, `reactions.stream`). */
export function Reaction({ label, pressed, onPress, count, look = like, size, repeat, className }: {
  /** The action's name, such as "Like". */
  label: string; pressed: boolean; onPress: () => void; count?: number; look?: ReactionLook;
  /** Drawn width in px. */
  size?: number; repeat?: boolean; className?: string;
}) {
  const still = useStill();
  const [held, setHeld] = useState(false);
  const timer = useRef(0);
  const v = useSpring(pressed ? 1 : 0, still, { stiffness: 520, damping: 20 });
  const press = useSpring(held ? 1 : 0, still, { stiffness: 600, damping: 30 });
  const burst = useBurst(pressed, count, still, look.ms);
  const latest = useRef(onPress);
  latest.current = onPress;
  // The sound is the burst's: a like that is taken back is silent.
  const add = () => { if (!pressed || repeat) play(look.sound); latest.current(); };
  const stop = () => { setHeld(false); clearTimeout(timer.current); };
  useEffect(() => stop, []);
  const down = (e: PointerEvent) => {
    if (e.button) return;
    setHeld(true);
    if (!repeat) return;
    // The first add is at once; holding adds more, a little faster than a person can tap.
    add();
    const again = (ms: number) => { timer.current = window.setTimeout(() => { add(); again(140); }, ms); };
    again(420);
  };
  const text = count === undefined ? '' : String(count);
  return (
    <button type="button" aria-pressed={pressed} aria-label={count === undefined ? label : `${label}, ${count}`}
      onClick={(e) => { if (!repeat || e.detail === 0) add(); }}
      onPointerDown={down} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
      className={cx('inline-flex min-h-11 min-w-11 cursor-pointer touch-manipulation items-center justify-center gap-1 rounded-pill px-1 select-none',
        'outline-offset-2 outline-brand-ink focus-visible:outline-3', className)}>
      <SceneView scene={look} width={size ?? look.size} playing={held} className="max-w-full" frame={{ v: v.v, vel: v.vel, press: press.v, v2: burst, n: count ?? 0, text }} />
      {text && !look.showsCount && <span className="num pr-2 text-16 font-bold text-ink tabular-nums">{text}</span>}
    </button>
  );
}

function Star({ lit, index, size }: { lit: boolean; index: number; size: number }) {
  const still = useStill();
  // Later stars are a little slower, so a row lights up as a wave.
  const v = useSpring(lit ? 1 : 0, still, { stiffness: 320 - index * 30, damping: 15 });
  return <SceneView scene={ratingStar} width={size} frame={{ v: v.v, vel: v.vel }} />;
}

/** Tap a star to rate, 1 to `max`. Radio inputs, so arrow keys and screen readers work as the browser gives them. */
export function Rating({ label, value, onChange, max = 5, size = 44, className }: {
  label: string; value: number; onChange: (n: number) => void; max?: number; size?: number; className?: string;
}) {
  const name = useId();
  return (
    <fieldset className={cx('flex gap-0.5', className)}>
      <legend className="sr-only">{label}</legend>
      {Array.from({ length: max }, (_, i) => (
        <label key={i} className="relative inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-12 outline-offset-1 outline-brand-ink has-focus-visible:outline-3">
          <input type="radio" name={name} value={i + 1} checked={value === i + 1} onChange={() => { play('chime'); onChange(i + 1); }} aria-label={`${i + 1} of ${max}`} className="sr-only" />
          <Star lit={i < value} index={i} size={size} />
        </label>
      ))}
    </fieldset>
  );
}
