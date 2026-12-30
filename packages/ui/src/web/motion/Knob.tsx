// Knobs: turn by dragging around the knob, or up and down near its middle; arrow keys, Page Up/Down, Home and End work
// too. The element is a real role="slider", so screen readers read and change the value; the scene
// (../../motion/knobs.ts) only draws.
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { cx } from '../cx';
import { clamp } from '../../motion/scene';
import { dial, turnBy, type KnobLook } from '../../motion/knobs';
import { useSpring } from '../../motion/hooks';
import { useBurst } from '../../motion/reactions';
import { SceneView, useStill } from './Scene';
import { play } from './sound';

/** One value on a knob. `look` picks the drawing (`knobs.dial`, `knobs.temperature` …); dial is the default. */
export function Knob({ value, onChange, label, min, max, step = 1, format = String, look = dial, fling, playing, bare, className }: {
  value: number;
  onChange: (n: number) => void;
  label: string;
  min: number;
  max: number;
  step?: number;
  /** The value as read, with its unit. Default: the number. */
  format?: (n: number) => string;
  look?: KnobLook;
  /** A flick keeps it turning after release, slowing to a stop (`knobs.flywheel`). */
  fling?: boolean;
  /** The picture also moves by itself, as while a record plays. Without it, it moves only while turned. */
  playing?: boolean;
  /** Hide the label row; the label stays for screen readers. */
  bare?: boolean;
  className?: string;
}) {
  const still = useStill();
  const [held, setHeld] = useState(false);
  const [pull, setPull] = useState(0);
  const [coasting, setCoasting] = useState(false);
  const drag = useRef({ raw: 0, angle: 0, x: 0, y: 0, time: 0, speed: 0, sent: value });
  const span = max - min;
  const v = useSpring((value - min) / span, still, coasting ? { stiffness: 30, damping: 11 } : { stiffness: 900, damping: 46 });
  const press = useSpring(held ? 1 : 0, still, { stiffness: 420, damping: 24 });
  const over = useSpring(still ? 0 : pull, still || held, { stiffness: 700, damping: 15 });
  // Reaching the end plays the look's finishing moment once (`f.v2` runs 0 to 1): a capsule drops, "MAX" pops up.
  const finish = useBurst(value === max, undefined, still, 900);
  const text = format(value);

  const set = (n: number) => {
    const next = clamp(Number((min + Math.round((n - min) / step) * step).toFixed(6)), min, max);
    if (next === drag.current.sent) return;
    drag.current.sent = next;
    // A knob with few steps ticks on each; reaching the end plays the look's own sound (a capsule drops, a gear clunks).
    if (next === max && look.sound) play(look.sound);
    else if (span / step <= 48) play('tick');
    onChange(next);
  };
  const centre = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const k = r.width / look.w;
    const [x, y] = look.centre ?? [look.w / 2, look.h / 2];
    return { x: r.left + x * k, y: r.top + y * k, k };
  };
  // Degrees, 0 straight up and clockwise, as the scenes count them.
  const angleOf = (e: PointerEvent<HTMLElement>, c: { x: number; y: number }) => (Math.atan2(e.clientX - c.x, c.y - e.clientY) * 180) / Math.PI;

  const down = (e: PointerEvent<HTMLElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { raw: value, angle: angleOf(e, centre(e)), x: e.clientX, y: e.clientY, time: e.timeStamp, speed: 0, sent: value };
    setHeld(true);
    setCoasting(false);
  };
  const moveTo = (e: PointerEvent<HTMLElement>) => {
    if (!held) return;
    const d = drag.current;
    const c = centre(e);
    const a = angleOf(e, c);
    const turned = ((a - d.angle + 540) % 360) - 180;
    const dv = turnBy(e.clientX - c.x, e.clientY - c.y, e.clientX - d.x, e.clientY - d.y, c.k, turned, look.sweep) * span;
    const dt = (e.timeStamp - d.time) / 1000;
    if (dt > 0) d.speed = d.speed * 0.6 + (dv / dt) * 0.4;
    // Past an end the knob only bends a little, and turning back moves it again at once.
    d.raw = clamp(d.raw + dv, min - span * 0.25, max + span * 0.25);
    d.angle = a;
    d.x = e.clientX;
    d.y = e.clientY;
    d.time = e.timeStamp;
    const out = d.raw < min ? d.raw - min : d.raw > max ? d.raw - max : 0;
    setPull(Math.sign(out) * (1 - Math.exp(-Math.abs(out) / (span * 0.08))));
    set(d.raw);
  };
  const up = () => {
    setHeld(false);
    setPull(0);
    const d = drag.current;
    if (fling && !still && Math.abs(d.speed) > span * 0.3) { setCoasting(true); play(look.sound); set(d.raw + d.speed * 0.5); }
  };
  const keys = (e: KeyboardEvent) => {
    const big = Math.max(step, Math.round(span / step / 10) * step);
    const by: Record<string, number> = { ArrowUp: step, ArrowRight: step, ArrowDown: -step, ArrowLeft: -step, PageUp: big, PageDown: -big };
    const next = e.key === 'Home' ? min : e.key === 'End' ? max : e.key in by ? value + by[e.key] : null;
    if (next === null) return;
    e.preventDefault();
    setCoasting(false);
    drag.current.sent = value;
    set(next);
  };

  return (
    <div className={cx('flex flex-col items-center gap-2', className)}>
      <div role="slider" tabIndex={0} aria-label={label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} aria-valuetext={text}
        onPointerDown={down} onPointerMove={moveTo} onPointerUp={up} onPointerCancel={up} onKeyDown={keys}
        className="cursor-grab touch-none select-none rounded-16 outline-offset-4 outline-brand-ink focus-visible:outline-3 active:cursor-grabbing">
        <SceneView scene={look} playing={playing || held || coasting} frame={{ v: v.v, vel: v.vel, press: press.v, over: over.v, v2: finish, n: span / step, text }} className="block h-auto max-w-full" />
      </div>
      {!bare && (
        <p aria-hidden className="flex gap-2 text-14 text-ink-2">
          <span>{label}</span>
          {!look.showsValue && <span className="num font-bold text-ink">{text}</span>}
        </p>
      )}
    </div>
  );
}
