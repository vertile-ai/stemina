// A switch on a real checkbox with role="switch": click, Space, forms and screen readers work as the browser gives them,
// and the scene (../../motion/switches.ts) only draws. The whole row, label included, toggles it.
import { useState } from 'react';
import { cx } from '../cx';
import { pill, type SwitchLook } from '../../motion/switches';
import { useSpring } from '../../motion/hooks';
import { SceneView, useStill } from './Scene';

/** `look` picks the drawing (`switches.pill`, `switches.sky` …), drawn at its row `size`; pill is the default. */
export function Switch({ checked, onChange, label, look = pill, disabled, bare, className, ...rest }: {
  checked: boolean; onChange: (checked: boolean) => void; label: string; look?: SwitchLook; disabled?: boolean;
  /** Hide the label; it stays for screen readers. */
  bare?: boolean; className?: string; 'data-track'?: string;
}) {
  const still = useStill();
  const [held, setHeld] = useState(false);
  const v = useSpring(checked ? 1 : 0, still, { stiffness: 520, damping: 24 });
  const press = useSpring(held ? 1 : 0, still, { stiffness: 600, damping: 30 });
  const up = () => setHeld(false);
  return (
    <label onPointerDown={() => !disabled && setHeld(true)} onPointerUp={up} onPointerLeave={up} onPointerCancel={up}
      className={cx('flex min-h-11 select-none items-center justify-between gap-3 text-16 text-ink', disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer', className)}>
      <span className={cx(bare && 'sr-only')}>{label}</span>
      <span className="relative flex flex-none items-center rounded-12 outline-offset-2 outline-brand-ink has-focus-visible:outline-3">
        <SceneView scene={look} width={look.size} frame={{ v: v.v, vel: v.vel, press: press.v }} className="block" />
        <input type="checkbox" role="switch" checked={checked} disabled={disabled} data-track={rest['data-track']}
          onChange={(e) => onChange(e.target.checked)} className="absolute inset-0 m-0 size-full cursor-pointer disabled:cursor-not-allowed opacity-0" />
      </span>
    </label>
  );
}
