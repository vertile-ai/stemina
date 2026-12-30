// Sliders on a real range input: keyboard, touch, forms and screen readers work as the browser gives them, and the scene
// (../../motion/sliders.ts) only draws. The input covers the scene and stays invisible; its focus ring shows on the wrapper.
import { useId, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { cx } from '../cx';
import { drop, type SliderLook } from '../../motion/sliders';
import { useSpring } from '../../motion/hooks';
import { SceneView, useStill } from './Scene';
import { play } from './sound';
import './slider.css';

interface Common {
  label: string;
  min: number;
  max: number;
  step?: number;
  /** The value as read, with its unit. Default: the number. */
  format?: (n: number) => string;
  look?: SliderLook;
  /** The picture also moves by itself, as while sound plays. Without it, it moves only as the value does. */
  playing?: boolean;
  /** Hide the label row; the label stays for screen readers. */
  bare?: boolean;
  className?: string;
  'data-track'?: string;
}
const input = 'ui-slider absolute inset-0 m-0 h-full w-full cursor-grab touch-pan-y opacity-0 active:cursor-grabbing';
const thumb = (look: SliderLook) => ({ '--thumb': `${Math.max(1, look.pad * 2)}px` }) as CSSProperties;

function Row({ id, label, text, bare }: { id: string; label: string; text?: string; bare?: boolean }) {
  return (
    <label htmlFor={id} className={cx('flex items-baseline justify-between gap-3 text-14 text-ink-2', bare && 'sr-only')}>
      <span>{label}</span>
      {text && <output htmlFor={id} className="num text-ink">{text}</output>}
    </label>
  );
}

/** One value on a track. `look` picks the drawing (`sliders.drop`, `sliders.lens` …); drop is the default. */
export function Slider({ value, onChange, label, min, max, step = 1, format = String, look = drop, playing, bare, className, ...rest }: Common & {
  value: number; onChange: (n: number) => void;
}) {
  const id = useId();
  const still = useStill();
  const [held, setHeld] = useState(false);
  const [keys, setKeys] = useState(false);
  const [pull, setPull] = useState(0);
  const v = useSpring((value - min) / (max - min), still, { stiffness: 900, damping: 46 });
  const press = useSpring(held || keys ? 1 : 0, still, { stiffness: 420, damping: 24 });
  const over = useSpring(still ? 0 : pull, still || held, { stiffness: 700, damping: 15 });
  const text = format(value);
  const move = (e: PointerEvent<HTMLInputElement>) => {
    if (!held) return;
    const r = e.currentTarget.getBoundingClientRect();
    const out = e.clientX < r.left ? e.clientX - r.left : e.clientX > r.right ? e.clientX - r.right : 0;
    setPull(Math.sign(out) * (1 - Math.exp(-Math.abs(out) / 90)));
  };
  const release = () => { setHeld(false); setPull(0); };
  return (
    <div className={className}>
      <Row id={id} label={label} text={look.readout ? undefined : text} bare={bare} />
      <div className="relative rounded-12 outline-offset-2 outline-brand-ink has-focus-visible:outline-3">
        <SceneView scene={look} playing={playing || held || keys} frame={{ v: v.v, vel: v.vel, press: press.v, over: over.v, n: (max - min) / step, text }} className="block" />
        <input id={id} type="range" min={min} max={max} step={step} value={value} aria-valuetext={text} data-track={rest['data-track']}
          onChange={(e) => { play(look.sound); onChange(Number(e.target.value)); }} onPointerDown={() => { setHeld(true); setKeys(false); }} onPointerMove={move}
          onPointerUp={release} onPointerCancel={release} onKeyDown={() => setKeys(true)} onBlur={() => setKeys(false)}
          style={thumb(look)} className={input} />
      </div>
    </div>
  );
}

/** Two values, `value[0]` never above `value[1]`. */
export function RangeSlider({ value: [lo, hi], onChange, label, min, max, step = 1, format = String, look, bare, className }: Common & {
  look: SliderLook; value: [number, number]; onChange: (v: [number, number]) => void;
}) {
  const id = useId();
  const still = useStill();
  // The handle the pointer drags, or undefined when no pointer is down (the keyboard moves the focused handle).
  const drive = useRef<0 | 1 | undefined>(undefined);
  const k = (n: number) => (n - min) / (max - min);
  const a = useSpring(k(lo), still, { stiffness: 900, damping: 46 });
  const b = useSpring(k(hi), still, { stiffness: 900, damping: 46 });
  const text = `${format(lo)} – ${format(hi)}`;
  // Each input owns the track up to the middle of the gap, so both thumbs can always be grabbed.
  const mid = k((lo + hi) / 2) * 100;
  const change = (which: 0 | 1, n: number) => {
    let w = drive.current ?? which;
    let [from, to] = [lo, hi];
    // A dragged handle that runs into the other hands the drag over, so handles that meet part again whichever way
    // the finger goes.
    if (drive.current !== undefined && w === 0 && n > hi) [w, from] = [1, hi];
    else if (drive.current !== undefined && w === 1 && n < lo) [w, to] = [0, lo];
    if (drive.current !== undefined) drive.current = w;
    play(look.sound);
    onChange(w ? [from, Math.max(from, n)] : [Math.min(to, n), to]);
  };
  const each = (which: 0 | 1) => (
    <input id={which ? undefined : id} type="range" min={min} max={max} step={step} value={which ? hi : lo} aria-label={`${label}, ${which ? 'to' : 'from'}`}
      aria-valuetext={format(which ? hi : lo)} style={{ ...thumb(look), clipPath: which ? `inset(0 0 0 ${mid}%)` : `inset(0 ${100 - mid}% 0 0)` }}
      onPointerDown={() => { drive.current = which; }} onPointerUp={() => { drive.current = undefined; }} onPointerCancel={() => { drive.current = undefined; }}
      onChange={(e) => change(which, Number(e.target.value))} className={input} />
  );
  return (
    <div className={className}>
      <Row id={id} label={label} text={look.readout ? undefined : text} bare={bare} />
      <div className="relative rounded-12 outline-offset-2 outline-brand-ink has-focus-visible:outline-3">
        <SceneView scene={look} frame={{ v: b.v, v2: a.v, vel: b.vel, text }} className="block" />
        {each(0)}{each(1)}
      </div>
    </div>
  );
}
