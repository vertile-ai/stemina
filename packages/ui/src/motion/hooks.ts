// Frame hooks for scenes. Plain React and requestAnimationFrame, so the web and the phone share them. Each stops its
// frames as soon as nothing moves.
import { useEffect, useRef, useState } from 'react';

/** Calls `step(dt, elapsed)` in seconds on every frame while `active`; return false to stop early. */
export function useFrames(active: boolean, step: (dt: number, elapsed: number) => boolean | void) {
  const latest = useRef(step);
  latest.current = step;
  useEffect(() => {
    if (!active) return;
    let id = 0;
    let start = 0;
    let last = 0;
    const tick = (now: number) => {
      start ||= now;
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 1 / 60);
      last = now;
      if (latest.current(dt, (now - start) / 1000) !== false) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [active]);
}

/** Seconds since `active` last turned on; 0 while off. */
export function useClock(active: boolean) {
  const [t, setT] = useState(0);
  useEffect(() => { if (!active) setT(0); }, [active]);
  useFrames(active, (_, elapsed) => setT(elapsed));
  return active ? t : 0;
}

/** Seconds spent running: it stops where it is and goes on from there, so a paused picture does not jump. */
export function usePausedClock(running: boolean) {
  const [t, setT] = useState(0);
  useFrames(running, (dt) => setT((n) => n + dt));
  return t;
}

export interface SpringOptions { stiffness?: number; damping?: number }
/** `target`, followed by a spring (mass 1). With `still` it is the target at once; when `still` ends (a finger lets go) the
 *  spring starts from where it was. */
export function useSpring(target: number, still: boolean, { stiffness = 320, damping = 24 }: SpringOptions = {}) {
  const [first, setS] = useState({ v: target, vel: 0 });
  const live = useRef(first);
  if (still && (live.current.v !== target || live.current.vel)) live.current = { v: target, vel: 0 };
  const moving = live.current.v !== target || live.current.vel !== 0;
  useFrames(moving, (dt) => {
    let { v, vel } = live.current;
    // Four small steps a frame keep a stiff spring stable.
    for (let i = 0; i < 4; i++) {
      vel += (stiffness * (target - v) - damping * vel) * (dt / 4);
      v += vel * (dt / 4);
    }
    const done = Math.abs(target - v) < 0.0005 && Math.abs(vel) < 0.005;
    live.current = done ? { v: target, vel: 0 } : { v, vel };
    setS(live.current);
    return !done;
  });
  return live.current;
}

/** Progress 0 to 1 of a one-shot animation of `ms`, restarted whenever `run` changes to a new truthy value. 1 when done
 *  or with `still`; 0 before the first run. */
export function useOnce(run: unknown, ms: number, still: boolean, onDone?: () => void) {
  const [k, setK] = useState(run ? 1 : 0);
  const first = useRef(run);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (first.current === run) return;
    first.current = run;
    if (!run) return setK(0);
    if (still) { setK(1); done.current?.(); return; }
    let id = 0;
    let start = 0;
    const tick = (now: number) => {
      start ||= now;
      const p = Math.min(1, (now - start) / ms);
      setK(p);
      if (p < 1) id = requestAnimationFrame(tick);
      else done.current?.();
    };
    setK(0);
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [run, ms, still]);
  return k;
}
