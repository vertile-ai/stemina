// A whole-number control drawn by a counter scene (../../motion/quantities.ts). Real buttons lie over the drawn keys: a
// press steps once, holding repeats faster and faster. The number is a spinbutton (arrow keys, Home, End); a `drag` look
// pulls its handle sideways, a `scale` look is tapped or dragged along its scale.
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { useClock, useOnce, useSpring } from '../../motion/hooks';
import { countScene, roll, type Area, type QuantityLook } from '../../motion/quantities';
import { clamp } from '../../motion/scene';
import { SceneView, useStill, useWidth } from './Scene';
import { play } from './sound';

const place = ([x, y, w, h]: Area, look: QuantityLook): CSSProperties =>
  ({ position: 'absolute', left: `${(x / look.w) * 100}%`, top: `${(y / look.h) * 100}%`, width: `${(w / look.w) * 100}%`, height: `${(h / look.h) * 100}%` });

/** Controlled, `min` to `max` (0 to 99; a `scale` look 0 to 5). */
export function Quantity({ value, onChange, label, look = roll, min = 0, max = look.mode === 'scale' ? 5 : 99 }: {
  value: number; onChange: (value: number) => void; min?: number; max?: number; label: string; look?: QuantityLook;
}) {
  const still = useStill();
  const [ref, room] = useWidth<HTMLDivElement>(look.w);
  const width = Math.min(room, look.w * 1.5);
  // The latest change: where it came from, and a count that restarts its animation.
  const [change, setChange] = useState({ from: value, to: value, n: 0 });
  if (change.to !== value) setChange({ from: change.to, to: value, n: change.n + 1 });
  const k = useOnce(change.n, 460, still);
  const [key, setKey] = useState(0);
  const press = useSpring(key ? 1 : 0, still, { stiffness: 600, damping: 30 });
  const hold = useClock(key !== 0 && !still);
  const [drag, setDrag] = useState<number | null>(null);
  const start = useRef(0);
  const latest = useRef(value);
  latest.current = value;
  const timer = useRef(0);
  const stop = () => { clearTimeout(timer.current); setKey(0); };
  useEffect(() => () => clearTimeout(timer.current), []);
  const set = (v: number) => {
    const next = clamp(Math.round(v), min, max);
    if (next === latest.current) return false;
    latest.current = next;
    play(look.sound);
    onChange(next);
    return true;
  };
  // The first step is at once; then it repeats, each wait shorter than the last.
  const repeat = (by: number) => {
    setKey(by);
    let wait = 420;
    const step = () => {
      if (!set(latest.current + by)) return;
      timer.current = window.setTimeout(step, wait);
      wait = Math.max(60, wait * 0.78);
    };
    if (set(latest.current + by)) timer.current = window.setTimeout(step, wait);
  };
  const scale = look.mode === 'scale';
  const n = Math.max(1, max - min);
  /** Where the finger is: the handle's pull (-1 to 1), or the value under it on the scale. */
  const at = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    if (!scale) return clamp((e.clientX - start.current) / (r.width * 0.35), -1, 1);
    const [x, , w] = look.keys.value;
    const sx = x + ((e.clientX - r.left) / r.width) * w;
    return min + Math.round(clamp((sx - 86) / 108) * n);
  };
  const shown = scale && drag !== null ? drag : value;
  const pull = useSpring(scale ? (shown - min) / n : drag ?? 0, still, scale ? { stiffness: 380, damping: 26 } : { stiffness: 300, damping: 12 });
  const q = {
    value, from: change.from, min, max, k: change.n ? k : 1, key, press: press.v, hold,
    drag: !scale && drag !== null ? drag : pull.v,
  };
  const keyButton = (by: number) => (
    <button type="button" aria-label={(by > 0 ? 'Increase ' : 'Decrease ') + label} disabled={by < 0 ? value <= min : value >= max}
      style={place(by < 0 ? look.keys.minus : look.keys.plus, look)} className="cursor-pointer touch-manipulation rounded-pill outline-offset-2 outline-brand-ink focus-visible:outline-3 disabled:cursor-default"
      onPointerDown={(e) => { if (e.button === 0 && e.isPrimary) { e.currentTarget.setPointerCapture(e.pointerId); repeat(by); } }}
      onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop}
      onClick={(e) => { if (e.detail === 0) set(value + by); }} />
  );
  return (
    <div ref={ref} className="flex w-full justify-center select-none">
      <div className="relative" style={{ width }}>
        <SceneView scene={countScene(look, q)} width={width} className="pointer-events-none block" />
        {keyButton(-1)}
        {keyButton(1)}
        <div role="spinbutton" tabIndex={0} aria-label={label} aria-valuenow={shown} aria-valuemin={min} aria-valuemax={max}
          style={place(look.keys.value, look)} className={'rounded-16 outline-offset-2 outline-brand-ink focus-visible:outline-3 ' + (look.mode ? 'cursor-grab touch-pan-y' : '')}
          onKeyDown={(e) => {
            const to = { ArrowUp: value + 1, ArrowRight: value + 1, ArrowDown: value - 1, ArrowLeft: value - 1, Home: min, End: max }[e.key];
            if (to !== undefined) { e.preventDefault(); set(to); }
          }}
          onPointerDown={(e) => {
            if (!look.mode || e.button !== 0 || !e.isPrimary) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            start.current = e.clientX;
            setDrag(at(e));
          }}
          onPointerMove={(e) => { if (drag !== null && e.currentTarget.hasPointerCapture(e.pointerId)) setDrag(at(e)); }}
          onPointerUp={(e) => {
            if (drag === null) return;
            const d = at(e);
            if (scale) set(d);
            else if (Math.abs(d) >= 0.65) set(value + Math.sign(d));
            setDrag(null);
          }}
          onPointerCancel={() => setDrag(null)} />
      </div>
    </div>
  );
}
