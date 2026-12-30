// Light and materials for scenes: gloss, metal, wood, glow and shadow, so that every object is lit the same way (from the
// upper left) and none is a flat icon. An object made of a material keeps its colours in every look; only plain controls
// follow the look's colours.
import { circle, clamp, easeOut, ellipse, group, line, lerp, mix, move, path, polar, rand, range, rect, star, turn, type Paint, type Shape, type Stop } from './scene';

/** Lit side, own colour, shaded side. */
export type Tone = [light: string, base: string, dark: string];
export const tone = (base: string): Tone => [mix(base, '#ffffff', 0.45), base, mix(base, '#000000', 0.35)];
export const RED: Tone = ['#ff8d9a', '#f7304f', '#b50c37'];
export const SLATE: Tone = ['#dde5f1', '#9fadc4', '#69788f'];
export const GOLD: Tone = ['#ffe89a', '#ffb21f', '#c26a04'];
export const STEEL: Tone = ['#ffffff', '#b9c2d0', '#667083'];
export const BRASS: Tone = ['#fff0c0', '#d2a24c', '#7d5218'];
export const WOOD: Tone = ['#b9783f', '#8a5228', '#4d2a12'];
export const INK: Tone = ['#4a4d59', '#24262e', '#0d0e13'];
export const WATER: Tone = ['#8fe3ff', '#2aa6f2', '#0a5cc0'];

/** A face lit from above. */
export const lit = ([a, b, c]: Tone): Paint => ({ stops: [[a, 0], [b, 0.45], [c, 1]], angle: 78 });
/** A round face lit from the upper left. */
export const round = ([a, b, c]: Tone): Paint => ({ radial: true, x: 0.34, y: 0.26, r: 0.8, stops: [[a, 0], [b, 0.5], [c, 1]] });
/** Brushed metal: bands of light across. */
export const brushed = ([a, b, c]: Tone, angle = 40): Paint => ({ angle, stops: [[b, 0], [a, 0.22], [b, 0.42], [c, 0.58], [b, 0.74], [a, 0.88], [b, 1]] });
const fade = (color: string, o: number): Stop[] => [[color, 0, o], [color, 0.4, o * 0.5], [color, 0.72, o * 0.13], [color, 1, 0]];

/** Light in the air around something bright. */
export const glow = (x: number, y: number, r: number, color: string, o = 1): Shape =>
  circle(x, y, r, { fill: { radial: true, stops: fade(color, 1) }, o });
/** The soft shadow something casts on the floor under it. */
export const shade = (x: number, y: number, rx: number, ry: number, o = 0.35, color = '#000000'): Shape =>
  ellipse(x, y, rx, ry, { fill: { radial: true, stops: fade(color, 1) }, o });
/** A window's reflection: white that fades downwards. */
export const shine = (d: string, o = 0.7): Shape => path(d, { fill: { down: true, stops: [['#ffffff', 0, 1], ['#ffffff', 1, 0]] }, o });
/** A glossy ball. */
export const ball = (x: number, y: number, r: number, t: Tone): Shape[] => [
  circle(x, y, r, { fill: round(t) }),
  ellipse(x - r * 0.34, y - r * 0.46, r * 0.32, r * 0.18, { fill: '#ffffff', o: 0.75, t: turn(-32, x - r * 0.34, y - r * 0.46) }),
];
/** A thick rounded slab: its side `depth` px below, its lit face, and a line of light on the upper edge. */
export const slab = (x: number, y: number, w: number, h: number, r: number, t: Tone, depth = 5): Shape[] => [
  rect(x, y + depth, w, h, r, { fill: t[2] }),
  rect(x, y, w, h, r, { fill: { down: true, stops: [[mix(t[0], t[1], 0.35), 0], [t[1], 0.5], [mix(t[1], t[2], 0.3), 1]] } }),
  rect(x + 1, y + 1, w - 2, h - 2, Math.max(0, r - 1), { stroke: { down: true, stops: [['#ffffff', 0, 0.75], ['#ffffff', 0.35, 0.1], ['#000000', 1, 0.12]] }, sw: 1.5 }),
];
/** A hole cut in a surface, dark inside with light on its lower lip. */
export const recess = (x: number, y: number, w: number, h: number, r: number, fill: Paint = { down: true, stops: ['#07080c', '#1a1c24'] }): Shape[] => [
  rect(x - 1.5, y - 1.5, w + 3, h + 3, r + 1.5, { fill: { down: true, stops: [['#000000', 0, 0.45], ['#ffffff', 1, 0.45]] } }),
  rect(x, y, w, h, r, { fill }),
  rect(x, y, w, Math.min(h, 12), Math.min(r, 6), { fill: { down: true, stops: [['#000000', 0, 0.5], ['#000000', 1, 0]] } }),
];
export const screw = (x: number, y: number, r = 3, deg = 35): Shape[] => [
  circle(x, y + 0.6, r + 0.6, { fill: '#000000', o: 0.35 }), circle(x, y, r, { fill: round(STEEL) }),
  line(x - r * 0.6, y, x + r * 0.6, y, '#3d4350', r * 0.35, { t: turn(deg, x, y) }),
];
/** A glass pane or bulb over something: a faint body, a bright rim and one long reflection. */
export const glass = (x: number, y: number, w: number, h: number, r: number): Shape[] => [
  rect(x, y, w, h, r, { fill: { angle: 60, stops: [['#ffffff', 0, 0.3], ['#ffffff', 0.4, 0.04], ['#ffffff', 1, 0.14]] }, stroke: { angle: 60, stops: [['#ffffff', 0, 0.9], ['#ffffff', 0.5, 0.2], ['#ffffff', 1, 0.55]] }, sw: 1.5 }),
  rect(x + w * 0.12, y + h * 0.1, Math.min(6, w * 0.12), h * 0.55, 3, { fill: { down: true, stops: [['#ffffff', 0, 0.75], ['#ffffff', 1, 0]] } }),
];

export const PARTY = ['#ff4d6d', '#ffc83d', '#38bdf8', '#7c5cff', '#2dd4a7'];
/** Paper, stars and dots thrown out of a point: fast at first, then turning over as they fall. `k` 0 to 1. */
export function confetti(x: number, y: number, k: number, spread = 90, n = 22, colors = PARTY): Shape[] {
  if (k <= 0 || k >= 1) return [];
  return range(n).map((i) => {
    const far = spread * (0.45 + 0.75 * rand(i, 5)) * easeOut(k);
    const [px, py] = polar(x, y, far, (i * 360) / n + rand(i, 2) * 26);
    const fall = py + spread * 0.65 * k * k;
    const size = 3 + rand(i, 3) * 4;
    const look = { fill: colors[i % colors.length], o: 1 - clamp((k - 0.65) / 0.35) };
    const t = `${move(px, fall)} ${turn(rand(i, 4) * 360 + k * 420 * (i % 2 ? 1 : -1))}`;
    if (i % 5 === 0) return path(star(0, 0, 4, size * 1.5, size * 0.5), { ...look, t });
    if (i % 3 === 0) return circle(px, fall, size * 0.45, look);
    // The width goes through zero as the paper turns over.
    return group([rect(-size, -size * 0.45, size * 2, size * 0.9, 1, look)], { t: `${t} scale(${Math.cos(k * 14 + i).toFixed(2)} 1)` });
  });
}
/** A ring of light running outwards. */
export const ripple = (x: number, y: number, from: number, to: number, k: number, color: string, sw = 3): Shape =>
  circle(x, y, lerp(from, to, easeOut(clamp(k))), { stroke: color, sw: sw * (1 - clamp(k)) + 0.2, o: k > 0 && k < 1 ? 0.8 * (1 - k) : 0 });
