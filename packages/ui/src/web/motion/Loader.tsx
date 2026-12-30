// A loader (../../motion/loaders.ts) with its label under it. It loops quietly until `done`, then plays its finish once
// (with the look's sound) and stops. With reduced motion it is a still picture and the label.
import { useEffect, useRef } from 'react';
import { cx } from '../cx';
import { dots, useLoaderFrame, type LoaderLook } from '../../motion/loaders';
import { SceneView, useStill } from './Scene';
import { play } from './sound';

/** Pass a new `label` with `done` ("Loaded"): the status region reads it out. */
export function Loader({ label = 'Loading', look = dots, done = false, className }: {
  label?: string; look?: LoaderLook; done?: boolean; className?: string;
}) {
  const frame = useLoaderFrame(done, useStill(), look.ms);
  const was = useRef(done);
  useEffect(() => {
    if (done && !was.current) play(look.sound);
    was.current = done;
  }, [done, look.sound]);
  return (
    <div role="status" aria-busy={!done} className={cx('flex flex-col items-center gap-1', className)}>
      <SceneView scene={look} frame={frame} className="max-w-full" />
      <span className="text-13 font-bold text-ink-2">{label}</span>
    </div>
  );
}
