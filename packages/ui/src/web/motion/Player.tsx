// An audio narration's controls on the web, on the look's own device (../../motion/players.ts). It plays no sound: the
// owner keeps the audio and passes `playing` and `position`; between updates the picture and the time run on smoothly by
// themselves. Seeking is a real range input.
import { useEffect, useState } from 'react';
import { IconButton } from '../Button';
import { cx } from '../cx';
import { ahead5, back5, bars, clock, type PlayerLook } from '../../motion/players';
import { useFrames, useSpring } from '../../motion/hooks';
import { SceneView, Stage, useStill } from './Scene';
import { Slider } from './Slider';
import { play } from './sound';

export function Player({ title, subtitle, playing, position, duration, onPlayingChange, onSeek, look = bars, className }: {
  title: string; subtitle?: string; playing: boolean;
  /** Seconds. */
  position: number; duration: number;
  onPlayingChange: (playing: boolean) => void; onSeek: (seconds: number) => void; look?: PlayerLook; className?: string;
}) {
  const still = useStill();
  const [extra, setExtra] = useState(0);
  const [held, setHeld] = useState(false);
  useEffect(() => setExtra(0), [position, playing]);
  useFrames(playing && !still, (dt) => setExtra((e) => e + dt));
  const pos = Math.min(duration, position + (playing ? extra : 0));
  const on = useSpring(playing ? 1 : 0, still, { stiffness: 240, damping: 20 }).v;
  const press = useSpring(held ? 1 : 0, still, { stiffness: 600, damping: 30 }).v;
  const seek = (s: number) => onSeek(Math.min(duration, Math.max(0, s)));
  return (
    <Stage look={look.panel} className={cx('rounded-24', className)}>
      <div className="flex flex-col gap-3 px-6 pt-6 pb-7">
        <SceneView scene={look} frame={{ v: duration ? pos / duration : 0, n: duration, press: on, text: clock(pos) }} playing={playing || on > 0} className="block" />
        <div>
          <p className="text-16 font-bold text-ink">{title}</p>
          {subtitle && <p className="text-14 text-ink-2">{subtitle}</p>}
        </div>
        <div>
          <Slider bare look={look.track} label={`Position in ${title}`} min={0} max={Math.max(1, Math.floor(duration))} value={Math.floor(pos)} onChange={seek}
            format={(s) => `${clock(s)} of ${clock(duration)}`} />
          <div aria-hidden className="flex justify-between font-sans text-13 text-ink-2 tabular-nums">
            <span>{clock(pos)}</span>
            <span>-{clock(duration - Math.floor(pos))}</span>
          </div>
        </div>
        <div className="flex items-center justify-center gap-5">
          <IconButton tone="action" label="Back 5 seconds" icon={<SceneView scene={back5} width={26} height={26} />} onClick={() => seek(pos - 5)} />
          <button type="button" aria-label={playing ? 'Pause' : 'Play'} onClick={() => { play('click'); onPlayingChange(!playing); }}
            onPointerDown={() => setHeld(true)} onPointerUp={() => setHeld(false)} onPointerLeave={() => setHeld(false)}
            className="inline-flex size-15 cursor-pointer touch-manipulation items-center justify-center rounded-pill outline-offset-2 outline-brand-ink focus-visible:outline-3">
            <SceneView scene={look.key} frame={{ v: on, press }} width={60} height={60} />
          </button>
          <IconButton tone="action" label="Ahead 5 seconds" icon={<SceneView scene={ahead5} width={26} height={26} />} onClick={() => seek(pos + 5)} />
        </div>
      </div>
    </Stage>
  );
}
