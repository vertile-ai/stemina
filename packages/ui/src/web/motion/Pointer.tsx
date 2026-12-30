// Pointer and text on the web. <PointerPad> hands a scene (../../motion/pointer.ts) the point to follow: the mouse, a finger,
// arrow keys, or a point the caller gives (`at`, such as a text caret); with none of those it moves the point by itself, a
// slow demonstration. It is a real button, so a tap, Enter or Space is a tap. <KeyedText> rolls text in character by
// character.
import { useEffect, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { cx } from '../cx';
import { buddy, demoPoint, rollIn, rollMs } from '../../motion/pointer';
import type { Scene } from '../../motion/scene';
import { useOnce, usePausedClock, useSpring } from '../../motion/hooks';
import { SceneView, useStill } from './Scene';

/** `label` names the pad for screen readers; `text` reaches the scene (the word for `pointer.squash`). */
export function PointerPad({ look = buddy, label, text = '', at, onTap, className }: {
  look?: Scene; label: string; text?: string;
  /** A point to look at instead of the pointer, each 0 to 1. */
  at?: [number, number];
  onTap?: (taps: number) => void; className?: string;
}) {
  const still = useStill();
  const [p, setP] = useState<[number, number]>([0.5, 0.5]);
  const [inside, setInside] = useState(false);
  const [taps, setTaps] = useState(0);
  const demo = !still && !inside && !at;
  const clock = usePausedClock(demo);
  const [x, y] = at ?? (demo ? demoPoint(clock) : p);
  const sx = useSpring(x, still, { stiffness: 160, damping: 18 });
  const sy = useSpring(y, still, { stiffness: 160, damping: 18 });
  const press = useSpring(inside || at ? 1 : demo ? 0.8 : 0, still, { stiffness: 220, damping: 20 });
  const k = useOnce(taps || null, 600, still);
  const over = k < 1 ? Math.sin(k * Math.PI * 3) * (1 - k) : 0;
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setP([(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]);
  };
  const key = (e: KeyboardEvent) => {
    const step: Record<string, [number, number]> = { ArrowLeft: [-0.08, 0], ArrowRight: [0.08, 0], ArrowUp: [0, -0.08], ArrowDown: [0, 0.08] };
    if (step[e.key]) {
      e.preventDefault();
      setInside(true);
      setP(([a, b]) => [Math.min(1, Math.max(0, a + step[e.key][0])), Math.min(1, Math.max(0, b + step[e.key][1]))]);
    } else if (e.key === 'Home') setP([0.5, 0.5]);
    else if (e.key === 'Escape') setInside(false);
  };
  return (
    <button type="button" aria-label={label} onPointerEnter={(e) => { setInside(true); move(e); }} onPointerMove={move} onPointerLeave={() => setInside(false)}
      onKeyDown={key} onBlur={() => setInside(false)} onClick={() => { setTaps(taps + 1); onTap?.(taps + 1); }}
      className={cx('block w-full cursor-pointer touch-none rounded-16 outline-offset-2 outline-brand-ink focus-visible:outline-3', className)}>
      <SceneView scene={look} frame={{ v: sx.v, v2: sy.v, vel: sx.vel, press: press.v, over, n: taps, text }} className="block" />
    </button>
  );
}

/** Text whose characters roll up into place one after another. Change `run` to roll it again. Screen readers get the
 *  whole text at once. */
export function KeyedText({ text, run, className }: { text: string; run?: unknown; className?: string }) {
  const still = useStill();
  // Starts empty, so the text also rolls in when it first appears.
  const [shown, setShown] = useState(false);
  useEffect(() => setShown(true), []);
  const k = useOnce(shown ? `${String(run)}|${text}` : null, rollMs(text.length), still);
  const chars = [...text];
  const words = text.split(/(?<= )/);
  const starts = words.map((_, w) => [...words.slice(0, w).join('')].length);
  return (
    <span className={cx('inline-block', className)}>
      <span className="sr-only">{text}</span>
      {/* Words stay whole, so a line breaks only between them. */}
      {words.map((word, w) => (
        <span key={w} aria-hidden className="inline-block whitespace-pre">
          {[...word].map((ch, j) => {
            const r = rollIn(k, starts[w] + j, chars.length);
            return <span key={j} className="inline-block" style={{ opacity: r.o, transform: `translateY(${r.y}em) rotate(${r.deg}deg)`, transformOrigin: '0 100%' }}>{ch}</span>;
          })}
        </span>
      ))}
    </span>
  );
}
