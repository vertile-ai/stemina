import { useState, type PointerEvent } from 'react';
import { focus } from '../../motion/timers';
import { useSpring } from '../../motion/hooks';
import { SceneView, useStill } from './Scene';
import { play } from './sound';

/** Drag around the face to choose a focus duration, in whole minutes. Each minute ticks. */
export function FocusDial({ minutes, label, onChange }: { minutes: number; label: string; onChange: (minutes: number) => void }) {
  const still = useStill();
  const [held, setHeld] = useState(false);
  const press = useSpring(held ? 1 : 0, still, { stiffness: 500, damping: 26 }).v;
  const change = (value: number) => {
    const next = Math.max(1, Math.min(60, value));
    if (next !== minutes) play('tick');
    onChange(next);
  };
  const point = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2;
    if (Math.hypot(x, y) < 20) return;
    change(Math.round(Math.atan2(x, -y) * 30 / Math.PI + 60) % 60 || 60);
  };
  return <div role="slider" tabIndex={0} aria-label={label} aria-valuenow={minutes} aria-valuetext={minutes + ' minutes'}
    aria-valuemin={1} aria-valuemax={60} className="mx-auto w-fit max-w-full cursor-grab touch-none select-none rounded-pill outline-offset-2 outline-brand-ink focus-visible:outline-3"
    onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); setHeld(true); point(e); }}
    onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) point(e); }}
    onPointerUp={() => setHeld(false)} onPointerCancel={() => setHeld(false)}
    onKeyDown={e => {
      const value = { ArrowRight: minutes + 1, ArrowUp: minutes + 1, ArrowLeft: minutes - 1, ArrowDown: minutes - 1, Home: 1, End: 60 }[e.key];
      if (value !== undefined) { e.preventDefault(); change(value); }
    }}>
    <SceneView scene={focus} frame={{ v: minutes / 60, n: minutes * 60, text: minutes + ':00', press }} className="block h-auto max-w-full" />
  </div>;
}
