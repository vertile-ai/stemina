// Numbers that move to their new value, for <RollingNumber>, <FlipNumber> and <Stepper> on both platforms. The rolling
// wheel is plain text on each platform (it must take the surrounding font); its maths lives here. The tiles are scenes.
import { box, clamp, easeInOut, easeOut, ellipse, group, label, line, rect, scaleAt, type Scene, type StageLook } from './scene';

/** Each place starts this much later than its right neighbour, so a carry ripples leftwards. */
export const STAGGER_MS = 45;
/** The wheel's spring: about half a second with a small overshoot. */
export const ROLL = { stiffness: 190, damping: 19 };
/** The cells of one wheel: 9, 0 … 9, 0. The window shows cell `wheelAt(p)`, with a neighbour above and below for any p. */
export const WHEEL = [9, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0];
/** The wheel cell in the window at position `p` (any real number; the digit shown is p mod 10). */
export const wheelAt = (p: number) => (((p % 10) + 10) % 10) + 1;
/** The nearest wheel position past `p` that shows `digit`, turning up (`dir` 1, the value grew) or down (-1). */
export function turnTo(p: number, digit: number, dir: number) {
  const now = Math.round(p);
  const ahead = (((digit - now) % 10) + 10) % 10;
  if (!ahead) return now;
  return dir >= 0 ? now + ahead : now - (10 - ahead);
}
/** The character at `place` counted from the right (0 is the last), so columns keep their place as numbers grow. */
export const at = (s: string, place: number) => s[s.length - 1 - place];
export const isDigit = (ch: string | undefined) => !!ch && ch >= '0' && ch <= '9';

// Tiles for <FlipNumber>, one per character: `f.text` is the old character then the new one, `f.v` the change from 0 to
// 1 and `f.n` its direction (1 up, -1 down).
export interface TileLook extends Scene { w: number }
const pair = (text: string) => [text[0] ?? ' ', text[1] ?? text[0] ?? ' '] as const;

/** A split-flap card, as on a station board: the top half falls over the hinge to show the new character. For scores. */
export const flap: TileLook = {
  w: 44, h: 60, bleed: 4,
  draw(f) {
    const [was, now] = pair(f.text);
    const k = easeInOut(clamp(f.v));
    const top = 'M0 0H44V29H0Z';
    const bottom = 'M0 29H44V60H0Z';
    const face = (ch: string, clip: string, t?: string) => group([
      rect(2, 2, 40, 54, 8, { fill: f.c.surface }),
      label(22, 44, 38, ch, f.c.ink, { display: true }),
    ], { clip, t });
    return [
      rect(2, 6, 40, 54, 8, { fill: f.c.lineStrong }),
      face(now, top),
      face(was, bottom),
      // First half: the old top folds down to the hinge. Second half: the new bottom unfolds from it.
      k < 0.5 ? face(was, top, scaleAt(22, 29, 1, 1 - k * 2)) : face(now, bottom, scaleAt(22, 29, 1, k * 2 - 1)),
      rect(2, 2, 40, 54, 8, { stroke: f.c.lineStrong, sw: 2 }),
      line(2, 29, 42, 29, f.c.lineStrong, 2),
    ];
  },
};

/** A two-colour wheel in a plum bezel, as on a print counter: the old digit rolls up and out, the new one rolls in from
 *  below (the other way when it shrinks). The wheel is lit like a cylinder, darker where it turns away. */
export const tile: TileLook = {
  w: 78, h: 112, bleed: 6,
  draw(f) {
    const [was, now] = pair(f.text);
    const k = easeOut(clamp(f.v));
    const dir = f.n < 0 ? -1 : 1;
    const win = box(8, 8, 44, 66, 9);
    const step = 66;
    // Drawn on a 60 by 86 grid, shown a third larger.
    return [group([
      ellipse(30, 82, 26, 4, { fill: '#000000', o: 0.18 }),
      rect(1, 4, 58, 78, 14, { fill: '#1b1121' }),
      rect(1, 1, 58, 78, 14, { fill: { down: true, stops: ['#45324d', '#322438', '#291c2e'] } }),
      rect(2, 2, 56, 76, 13, { stroke: { down: true, stops: [['#ffffff', 0, 0.35], ['#ffffff', 0.4, 0]] }, sw: 1.2 }),
      rect(7, 7, 46, 68, 10, { fill: '#140b18' }),
      group([
        rect(8, 8, 44, 66, 0, { fill: { down: true, stops: [['#6f5aa8', 0], ['#bba4e9', 0.3], ['#d9ccf6', 0.5], ['#bba4e9', 0.7], ['#6f5aa8', 1]] } }),
        // The wheel turns: the outgoing digit squashes as it rolls over the top edge, the incoming one opens from below.
        label(30, 58 - dir * step * k, 46, was, '#2a1d30', { face: 'mono', t: scaleAt(30, 41 - dir * step * k, 1, 1 - 0.35 * k) }),
        label(30, 58 + dir * step * (1 - k), 46, now, '#2a1d30', { face: 'mono', t: scaleAt(30, 41 + dir * step * (1 - k), 1, 0.65 + 0.35 * k) }),
        rect(8, 8, 44, 16, 0, { fill: { down: true, stops: [['#140b18', 0, 0.55], ['#140b18', 1, 0]] } }),
        rect(8, 58, 44, 16, 0, { fill: { down: true, stops: [['#140b18', 0, 0], ['#140b18', 1, 0.55]] } }),
        line(8, 41, 52, 41, '#2a1d30', 1.5, { o: 0.45 }),
        line(8, 42.5, 52, 42.5, '#ffffff', 1, { o: 0.3 }),
        rect(12, 10, 36, 10, 5, { fill: { down: true, stops: [['#ffffff', 0, 0.45], ['#ffffff', 1, 0]] } }),
      ], { clip: win }),
    ], { t: 'scale(1.3)' })];
  },
};

/** Places for the counters in the catalogue: a printer's cream desk, a Swiss grid, a dark glass night. */
export const stages: Record<'desk' | 'grid' | 'night', StageLook> = {
  desk: {
    fill: { radial: true, y: 0.4, r: 0.8, stops: ['#fffaf0', '#faf4e9', '#ecdfc8'] },
    draw: (w, h) => [...Array(Math.ceil((w + h) / 18))].map((_, i) => line(i * 18 - h, h, i * 18, 0, '#322438', 1, { o: 0.05 })),
  },
  grid: {
    fill: '#f6f6f1',
    draw: (w, h) => [...Array(Math.ceil(w / 32))].map((_, i) => line(i * 32 + 0.5, 0, i * 32 + 0.5, h, '#1a1a1a', 1, { o: 0.07 }))
      .concat([...Array(Math.ceil(h / 32))].map((_, i) => line(0, i * 32 + 0.5, w, i * 32 + 0.5, '#1a1a1a', 1, { o: 0.07 }))),
  },
  night: {
    fill: { radial: true, y: 0.3, r: 0.9, stops: ['#1d2340', '#0e1122', '#06070f'] }, dark: true,
    draw: (w, h) => [
      { k: 'circle', x: w * 0.25, y: h * 0.7, r: 110, fill: { radial: true, stops: [['#7c5cff', 0, 0.5], ['#7c5cff', 1, 0]] } },
      { k: 'circle', x: w * 0.8, y: h * 0.3, r: 120, fill: { radial: true, stops: [['#22d3ee', 0, 0.35], ['#22d3ee', 1, 0]] } },
    ],
  },
};
