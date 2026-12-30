// A celebration drawn by a scene (../../motion/celebrations.ts), two ways. <Celebration> is a one-shot picture over the
// screen: it plays when mounted and again whenever `play` changes, never takes touches from what is under it, and is
// silent to screen readers, so the caller announces what happened ("Level 14") in its own words. <CelebrationButton> is
// the object itself at rest (the loaded popper, the firework on its tube): pressing it sets it off, with its sound.
import { useState } from 'react';
import { cx } from '../cx';
import { molecule, PEAK, usePlay, useStillFade, type CelebrationLook } from '../../motion/celebrations';
import { usePausedClock, useSpring } from '../../motion/hooks';
import type { ImageRef } from '../../motion/scene';
import { SceneView, useStill } from './Scene';
import { play as sound } from './sound';

export function Celebration({ look = molecule, play, text = '', n = 0, img, onDone, className }: {
  look?: CelebrationLook;
  /** Change it (a level, a counter) to play again. `false` hides it. */
  play?: unknown;
  /** The level or word the scene shows, if it shows one. */
  text?: string;
  /** Picks a variant, such as the molecule. */
  n?: number;
  img?: Record<string, ImageRef | undefined>;
  onDone?: () => void;
  className?: string;
}) {
  const still = useStill();
  const k = usePlay(play, look.ms, still, onDone);
  if (play === false) return null;
  return (
    <div aria-hidden className={cx('pointer-events-none select-none', className)}>
      <SceneView scene={look} frame={{ v: k, t: (k * look.ms) / 1000, text, n, img }} className="block" />
    </div>
  );
}

/** The scene at rest as a real button; each press plays it once. `label` names the action, such as "Launch fireworks". */
export function CelebrationButton({ look, label, text = '', n = 0, className }: {
  look: CelebrationLook; label: string; text?: string; n?: number; className?: string;
}) {
  const still = useStill();
  const [run, setRun] = useState(0);
  const [held, setHeld] = useState(false);
  const press = useSpring(held ? 1 : 0, still, { stiffness: 600, damping: 30 });
  const k = usePlay(run, look.ms, still);
  // An `idle` look also moves a little at rest, by the seconds in `v2`.
  const rest = usePausedClock(!!look.idle && !still);
  // Before the first press the scene shows its resting frame.
  const v = run ? k : 1;
  const peak = useStillFade(run, still);
  const up = () => setHeld(false);
  return (
    <button type="button" aria-label={label} onClick={() => { sound(look.sound); setRun(run + 1); }}
      onPointerDown={(e) => { if (!e.button) setHeld(true); }} onPointerUp={up} onPointerLeave={up} onPointerCancel={up}
      className={cx('relative block w-full cursor-pointer touch-manipulation rounded-16 select-none outline-offset-2 outline-brand-ink focus-visible:outline-3', className)}>
      <SceneView scene={look} frame={{ v, t: (v * look.ms) / 1000, press: press.v, v2: rest, text, n }} className="block" />
      {peak > 0 && (
        <span className="absolute inset-0" style={{ opacity: peak }}>
          <SceneView scene={look} frame={{ v: look.peak ?? PEAK, t: ((look.peak ?? PEAK) * look.ms) / 1000, text, n }} className="block" />
        </span>
      )}
    </button>
  );
}
