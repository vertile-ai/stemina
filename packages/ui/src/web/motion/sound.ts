// Short sounds for the main action of a component, made on the spot with Web Audio, so there are no files to load.
// Off until the person turns them on: `setSound(true)` from a visible switch.
import { useSyncExternalStore } from 'react';
import type { Sound } from '../../motion/scene';

let on = false;
let ctx: AudioContext | undefined;
const watchers = new Set<() => void>();
export const setSound = (next: boolean) => { on = next; watchers.forEach((w) => w()); };
export const useSound = () => useSyncExternalStore((w) => { watchers.add(w); return () => watchers.delete(w); }, () => on);

type Tone = { type?: OscillatorType; from: number; to?: number; at?: number; ms: number; gain?: number };
/** Tones that slide `from` to `to` Hz, and bursts of noise through a band around `from`. */
const SOUNDS: Record<Sound, { tones?: Tone[]; noise?: Tone[] }> = {
  tick: { noise: [{ from: 4200, ms: 18, gain: 0.5 }] },
  click: { noise: [{ from: 2400, ms: 22, gain: 0.6 }], tones: [{ from: 420, to: 180, ms: 40, gain: 0.25 }] },
  clunk: { noise: [{ from: 900, ms: 60, gain: 0.7 }], tones: [{ from: 150, to: 70, ms: 110, gain: 0.6 }] },
  pop: { tones: [{ from: 280, to: 900, ms: 90, gain: 0.5 }] },
  whoosh: { noise: [{ from: 400, to: 2600, ms: 320, gain: 0.4 }] },
  chime: { tones: [{ from: 1047, ms: 420, gain: 0.25 }, { from: 1568, at: 70, ms: 520, gain: 0.2 }] },
  drop: { tones: [{ from: 1100, to: 420, ms: 90, gain: 0.35 }, { from: 500, to: 1300, at: 90, ms: 70, gain: 0.3 }] },
  zap: { tones: [{ type: 'sawtooth', from: 90, to: 120, ms: 380, gain: 0.16 }], noise: [{ from: 5200, ms: 260, gain: 0.18 }] },
  thud: { tones: [{ from: 130, to: 48, ms: 160, gain: 0.8 }], noise: [{ from: 500, ms: 50, gain: 0.35 }] },
  tear: { noise: [{ from: 1800, to: 5200, ms: 420, gain: 0.45 }] },
  spring: { tones: [{ type: 'triangle', from: 180, to: 620, ms: 130, gain: 0.4 }, { type: 'triangle', from: 480, to: 240, at: 130, ms: 200, gain: 0.25 }] },
  coin: { tones: [{ type: 'square', from: 988, ms: 70, gain: 0.14 }, { type: 'square', from: 1319, at: 70, ms: 300, gain: 0.14 }] },
};

export function play(sound: Sound | undefined) {
  if (!on || !sound) return;
  ctx ??= new AudioContext();
  const c = ctx;
  void c.resume();
  const out = c.createGain();
  out.gain.value = 0.35;
  out.connect(c.destination);
  const voice = (source: AudioScheduledSourceNode, end: AudioNode, pitch: AudioParam, { from, to = from, at = 0, ms, gain = 0.5 }: Tone) => {
    const [start, stop] = [c.currentTime + at / 1000, c.currentTime + (at + ms) / 1000];
    const level = c.createGain();
    level.gain.setValueAtTime(gain, start);
    level.gain.exponentialRampToValueAtTime(0.001, stop);
    pitch.setValueAtTime(from, start);
    pitch.exponentialRampToValueAtTime(to, stop);
    end.connect(level).connect(out);
    source.start(start);
    source.stop(stop);
  };
  SOUNDS[sound].tones?.forEach((tone) => {
    const o = c.createOscillator();
    o.type = tone.type ?? 'sine';
    voice(o, o, o.frequency, tone);
  });
  SOUNDS[sound].noise?.forEach((tone) => {
    const buffer = c.createBuffer(1, (c.sampleRate * tone.ms) / 1000 + 1, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const source = c.createBufferSource();
    source.buffer = buffer;
    const band = c.createBiquadFilter();
    band.type = 'bandpass';
    source.connect(band);
    voice(source, band, band.frequency, tone);
  });
}
