// Drawn buttons that answer the finger itself: a press finish, a magnet you can pull and a lens you hold. The objects are
// scenes in ../../motion/buttons.ts; these are real <button>s over the drawn ones.
import { useRef, useState, type ButtonHTMLAttributes, type PointerEvent } from 'react';
import { cx } from '../cx';
import { lens, magnet, spot, type PressLook } from '../../motion/buttons';
import { useSpring } from '../../motion/hooks';
import { art, board, Drawn, plain, usePressed } from './ActionButton';
import { SceneView, useStill } from './Scene';
import { play } from './sound';

type Native = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & { 'data-track'?: string };

/** One press on a material: `buttons.frost`, `mono` or `soft`. */
export function PressButton({ label, look, onClick, className, ...rest }: Native & { label: string; look: PressLook }) {
  const still = useStill();
  const press = usePressed(still);
  return <Drawn {...rest} {...press.events} look={look} label={label} frame={{ press: press.v }} onClick={(e) => { play(look.sound); onClick?.(e); }} className={className} />;
}

/** A magnet's cap: drag it from its seat and it stretches on a neck and springs back; a mouse near it already pulls it a
 *  little. Pressing toggles `on` (attached). */
export function MagnetButton({ label, on, onClick, className }: { label: string; on: boolean; onClick: () => void; className?: string }) {
  const still = useStill();
  const start = useRef<{ x: number; y: number } | null>(null);
  const dragged = useRef(false);
  const [to, setTo] = useState({ x: 0, y: 0 });
  const [held, setHeld] = useState(false);
  const x = useSpring(to.x, still, { stiffness: 330, damping: 11 });
  const y = useSpring(to.y, still, { stiffness: 330, damping: 11 });
  const attached = useSpring(on ? 1 : 0, still, { stiffness: 300, damping: 16 });
  const press = useSpring(held ? 1 : 0, still, { stiffness: 700, damping: 30 });
  const release = () => { start.current = null; setHeld(false); setTo({ x: 0, y: 0 }); };
  const drag = (e: PointerEvent<HTMLButtonElement>) => {
    if (still || !e.isPrimary || !start.current) return;
    const [dx, dy] = [e.clientX - start.current.x, e.clientY - start.current.y];
    if (Math.hypot(dx, dy) > 5) dragged.current = true;
    setTo({ x: Math.tanh(dx / 70), y: Math.tanh(dy / 70) });
  };
  // Before a press, a mouse anywhere over the board makes the field reach for it a little.
  const near = (e: PointerEvent<HTMLDivElement>) => {
    if (still || start.current || e.pointerType !== 'mouse') return;
    const r = e.currentTarget.getBoundingClientRect();
    setTo({ x: Math.max(-0.3, Math.min(0.3, (e.clientX - r.left - r.width / 2) / r.width)), y: Math.max(-0.3, Math.min(0.3, (e.clientY - r.top - r.height / 2) / r.height)) });
  };
  return (
    <div className={cx(board, className)} onPointerMove={near} onPointerLeave={() => { if (!start.current) setTo({ x: 0, y: 0 }); }}>
      <SceneView scene={magnet} frame={{ v: x.v, v2: y.v, n: attached.v, press: press.v, text: label }} className={art} />
      <button type="button" aria-pressed={on} className={cx(plain, 'rounded-pill touch-none cursor-grab active:cursor-grabbing')} style={spot(magnet.hit, magnet)}
        onPointerDown={(e) => {
          if (e.button !== 0 || !e.isPrimary) return;
          dragged.current = false;
          setHeld(true);
          start.current = { x: e.clientX, y: e.clientY };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={drag} onPointerUp={release} onLostPointerCapture={release}
        onClick={(e) => { if (!dragged.current || !e.detail) { play(magnet.sound); onClick(); } }}>
        <span className="sr-only">{label}</span>
      </button>
    </div>
  );
}

/** A lens of liquid glass: hold it and what lies under it comes up large and sharp. */
export function GlassButton({ label, className, ...rest }: Native & { label: string }) {
  const still = useStill();
  const press = usePressed(still);
  return <Drawn {...rest} {...press.events} look={lens} label={label} frame={{ press: press.v }}
    onPointerDown={(e) => { if (!e.button) play(lens.sound); press.events.onPointerDown(e); }} onContextMenu={(e) => e.preventDefault()} className={cx('touch-none', className)} />;
}
