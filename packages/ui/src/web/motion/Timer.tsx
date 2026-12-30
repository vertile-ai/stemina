// Timers and clocks on the web, drawn by the scenes in ../../motion/timers.ts. The caller owns the time and sends whole
// seconds; the component only shows them. A timer is a role="timer" region that stays quiet each second and speaks only
// at a few moments (halfway, 10 s, 5 s, the end).
import { useEffect, useRef, useState } from 'react';
import { dayTime, FINISH, fuse, timeText, timerNews, useSmoothSeconds, wall, type ClockLook } from '../../motion/timers';
import type { Scene } from '../../motion/scene';
import { useOnce } from '../../motion/hooks';
import { SceneView, useStill } from './Scene';
import { play } from './sound';

/** A countdown: `seconds` left of `total`. `fuse` is the default look. When it reaches 0 the look plays its finish. */
export function Timer({ seconds, total, label, look = fuse, running = true, className }: {
  seconds: number; total: number; label: string; look?: Scene;
  /** False while paused or not started, so the picture waits. */
  running?: boolean; className?: string;
}) {
  const still = useStill();
  const shown = useSmoothSeconds(seconds, running, still);
  const text = timeText(seconds, total);
  const [news, setNews] = useState('');
  const finish = useOnce(seconds <= 0 && shown <= 0 ? 1 : 0, FINISH, still);
  useEffect(() => { const n = timerNews(seconds, total); if (n) setNews(n); }, [seconds, total]);
  const last = useRef(seconds);
  useEffect(() => { if (seconds <= 0 && shown <= 0 && last.current > 0) play(look.sound); last.current = shown; }, [seconds, shown, look]);
  return (
    <div className={className}>
      <div role="timer" aria-label={label}>
        <SceneView scene={look} playing={finish > 0 && finish < 1} frame={{ v: shown / total, n: seconds, text, v2: finish }} className="mx-auto block h-auto max-w-full" />
        <span className="sr-only">{text}</span>
      </div>
      <span aria-live="polite" className="sr-only">{news}</span>
    </div>
  );
}

/** A clock showing `time`. Send a new Date each second for it to tick; a bigger step shows the time passing. */
export function Clock({ time, label = 'Time', look = wall, className }: {
  time: Date; label?: string; look?: ClockLook; className?: string;
}) {
  const still = useStill();
  const { n, text } = dayTime(time);
  const last = useRef(n);
  const [prev, setPrev] = useState(n);
  // The scene animates from the previous reading to this one; a new minute has the look's sound.
  useEffect(() => {
    if (Math.floor(n / 60) !== Math.floor(last.current / 60)) play(look.sound);
    setPrev(last.current);
    last.current = n;
  }, [n, look]);
  const k = useOnce(n + 1, look.ms ?? 900, still);
  return (
    <div role="img" aria-label={`${label}, ${text}`} className={className}>
      <SceneView scene={look} frame={{ n, v2: prev, v: k, text }} className="mx-auto block h-auto max-w-full" />
    </div>
  );
}
