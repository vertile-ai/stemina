// A switch as the hero of its place: a real button with role="switch", drawn by a scene (../../motion/switches.ts) that
// fills its container. A tap or Space toggles it, a sideways drag carries the knob and lets go on the nearer side, and a
// look with `pull` (the lamp) is pulled down like a cord. On its stage (`look.stage`) a look may light the room around it.
import { useRef, useState, type PointerEvent } from 'react';
import { cx } from '../cx';
import { useSpring } from '../../motion/hooks';
import type { SwitchLook } from '../../motion/switches';
import { SceneView, useStill, useWidth } from './Scene';
import { play } from './sound';

export function SwitchArt({ look, label, checked, onChange, className }: {
  look: SwitchLook; label: string; checked: boolean; onChange: (checked: boolean) => void; className?: string;
}) {
  const still = useStill();
  const [ref, room] = useWidth<HTMLDivElement>(look.w);
  const width = Math.min(room, look.w * 1.5);
  const start = useRef<[number, number] | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const [held, setHeld] = useState(false);
  // While dragged the spring chases the finger, so letting go carries on from where the knob is.
  const v = useSpring(!look.pull && drag !== null ? drag : checked ? 1 : 0, still, look.spring ?? { stiffness: 520, damping: 24 });
  const press = useSpring(look.pull ? drag ?? (held ? 0.35 : 0) : held ? 1 : 0, still, look.pull ? { stiffness: 260, damping: 8 } : { stiffness: 600, damping: 30 });
  const toggle = (next: boolean) => { if (next !== checked) play(look.sound); onChange(next); };
  /** How far the finger has gone along the look's axis, as part of the knob's travel (or of the cord's pull). */
  const moved = (e: PointerEvent) => {
    const [x, y] = start.current!;
    const scale = width / look.w;
    return look.pull ? (e.clientY - y) / (40 * scale) : (e.clientX - x) / ((look.w * 5) / 12 * scale);
  };
  return (
    <div ref={ref} className={cx('flex w-full justify-center', className)}>
      <button type="button" role="switch" aria-checked={checked} aria-label={label}
        className={cx('block cursor-pointer rounded-24 outline-offset-4 outline-brand-ink select-none focus-visible:outline-3', look.pull ? 'touch-none' : 'touch-pan-y')}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          start.current = [e.clientX, e.clientY];
          setHeld(true);
        }}
        onPointerMove={(e) => {
          if (!start.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const d = moved(e);
          if (look.pull) setDrag(Math.min(1.3, Math.max(0, d)));
          else if (drag !== null || Math.abs(d) > 0.06) setDrag(Math.min(1, Math.max(0, Number(checked) + d)));
        }}
        onPointerUp={(e) => {
          if (!start.current) return;
          const d = moved(e);
          if (look.pull || drag === null) toggle(!checked);
          else toggle(Number(checked) + d > 0.5);
          start.current = null;
          setDrag(null);
          setHeld(false);
        }}
        onPointerCancel={() => { start.current = null; setDrag(null); setHeld(false); }}
        onClick={(e) => { if (e.detail === 0) toggle(!checked); }}>
        <SceneView scene={look} width={width} frame={{ v: drag !== null && !look.pull ? drag : v.v, vel: v.vel, press: press.v, n: 1 }} className="pointer-events-none block" />
      </button>
    </div>
  );
}
