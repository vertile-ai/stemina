// Progress drawn as an object (../../motion/progress.ts): a liquid tube, a burning fuse, bricks. The value travels from the
// old to the new one on a soft spring, and arriving at the end plays the look's finish and sound once.
import { useEffect, useRef } from 'react';
import { bar, useProgressFrame, type ProgressLook } from '../../motion/progress';
import { SceneView, useStill } from './Scene';
import { play } from './sound';

/** `value` out of `total` (100 for a percentage). `label` names it for screen readers ("Practice set"). `follow` while a
 *  finger drags the value, so it stays under the finger instead of travelling. */
export function ProgressArt({ value, total = 100, label, look = bar, follow, className }: {
  value: number; total?: number; label: string; look?: ProgressLook; follow?: boolean; className?: string;
}) {
  const { frame, moving, full } = useProgressFrame(value, total, look, useStill(), follow);
  const was = useRef(full);
  useEffect(() => {
    if (full && !was.current) play(look.sound);
    was.current = full;
  }, [full, look.sound]);
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={value}
      aria-valuetext={total === 100 ? `${value}%` : `${value} of ${total}`} className={className}>
      <SceneView scene={look} frame={frame} playing={moving} className="block" />
    </div>
  );
}
