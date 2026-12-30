// Motion scenes: every animated component is drawn once, as a pure function from a frame (value, time, the look's colours)
// to a list of shapes. The web draws the shapes as SVG (../web/motion/Scene.tsx) and the phone with react-native-svg
// (../native/motion/Scene.tsx), so a scene is written once, follows every look and stays sharp at any size.
import type { Colors } from '../tokens';

/** One stop of a gradient: a colour, or a colour with its place (0 to 1) and opacity. */
export type Stop = string | [color: string, at: number, opacity?: number];
/** A colour, or a gradient over the shape's own box. Linear: left to right, top to bottom with `down`, or along `angle`
 *  degrees (0 is right, 90 is down). Radial: from the point `x`, `y` out to `r`, all as parts of the box. */
export type Paint = string | { stops: Stop[]; down?: boolean; angle?: number } | { stops: Stop[]; radial: true; x?: number; y?: number; r?: number };
interface Look {
  fill?: Paint;
  stroke?: Paint;
  /** Stroke width. Lines are round-capped and round-joined. */
  sw?: number;
  dash?: string;
  dashOffset?: number;
  /** Opacity. */
  o?: number;
  /** SVG transform. */
  t?: string;
}
export type Shape =
  | ({ k: 'path'; d: string } & Look)
  | ({ k: 'circle'; x: number; y: number; r: number } & Look)
  | ({ k: 'ellipse'; x: number; y: number; rx: number; ry: number } & Look)
  | ({ k: 'rect'; x: number; y: number; w: number; h: number; r?: number } & Look)
  | ({ k: 'text'; x: number; y: number; size: number; text: string; anchor?: 'start' | 'middle' | 'end'; display?: boolean; face?: Face; spacing?: number } & Look)
  | ({ k: 'img'; x: number; y: number; w: number; h: number; src: ImageRef } & Look)
  | ({ k: 'g'; c: Shape[] } & GroupLook);
interface GroupLook {
  /** A path that hides what is outside it. */
  clip?: string;
  o?: number;
  t?: string;
  /** Blur in px, for light and soft shadows. A radial gradient is cheaper where it does the job. */
  blur?: number;
  /** Shapes this many px apart melt into each other, like drops of liquid. */
  goo?: number;
}
/** A lettering style other than the app's own sans: a readout, or print. */
export type Face = 'mono' | 'serif';
/** A URL on the web, a `require()` on the phone. */
export type ImageRef = string | number;

export interface Frame {
  /** Drawing size in px. */
  w: number;
  h: number;
  /** The value, 0 to 1, already eased by the component. It can pass 0 and 1 a little while a spring settles. */
  v: number;
  /** Speed of `v` per second. */
  vel: number;
  /** How pressed or dragged the control is, 0 to 1, eased. */
  press: number;
  /** Pull past an end: negative before the start, positive past the end, within -1 to 1. */
  over: number;
  /** Seconds since the scene started; 0 with reduced motion. */
  t: number;
  /** Second value: the lower handle of a range. */
  v2: number;
  /** Steps, items or petals, as the component says. */
  n: number;
  /** The value as the learner reads it ("450 °C"). */
  text: string;
  c: Colors;
  /** Reduced motion: draw the final state, no idle movement. */
  still: boolean;
  /** Pictures the caller gave, such as the learner's companion. */
  img: Record<string, ImageRef | undefined>;
}
/** The place a scene is shown in: its light and background. <Stage> draws it behind a component. */
export interface StageLook {
  fill: Paint;
  /** Text and controls on it take the dark look's colours; else the light look's. */
  dark?: boolean;
  /** Anything more than the fill: a pattern, a floor, a wall. */
  draw?: (w: number, h: number) => Shape[];
}
/** The sound of the main action (../web/motion/sound.ts). */
export type Sound = 'tick' | 'click' | 'clunk' | 'pop' | 'whoosh' | 'chime' | 'drop' | 'zap' | 'thud' | 'tear' | 'spring' | 'coin';
export interface Scene {
  stage?: StageLook;
  sound?: Sound;
  /** Natural size. Without `w` the scene is as wide as its container and reads `f.w`. */
  w?: number;
  h: number;
  /** Room to draw outside the box on every side (a value that pops above a thumb). It takes no layout space. */
  bleed?: number;
  /** The scene moves on its own at rest, so its clock keeps running. Leave out when it only follows its value. */
  idle?: boolean;
  draw: (f: Frame) => Shape[];
}

export const path = (d: string, look: Look): Shape => ({ k: 'path', d, ...look });
export const circle = (x: number, y: number, r: number, look: Look): Shape => ({ k: 'circle', x, y, r: Math.max(0, r), ...look });
export const ellipse = (x: number, y: number, rx: number, ry: number, look: Look): Shape => ({ k: 'ellipse', x, y, rx: Math.max(0, rx), ry: Math.max(0, ry), ...look });
export const rect = (x: number, y: number, w: number, h: number, r: number, look: Look): Shape => ({ k: 'rect', x, y, w: Math.max(0, w), h: Math.max(0, h), r, ...look });
export const line = (x1: number, y1: number, x2: number, y2: number, stroke: Paint, sw: number, look: Look = {}): Shape =>
  ({ k: 'path', d: `M${n2(x1)} ${n2(y1)}L${n2(x2)} ${n2(y2)}`, stroke, sw, ...look });
export const label = (x: number, y: number, size: number, text: string, fill: string, look: Look & { anchor?: 'start' | 'middle' | 'end'; display?: boolean; face?: Face; spacing?: number } = {}): Shape =>
  ({ k: 'text', x, y, size, text, anchor: 'middle', fill, ...look });
export const image = (src: ImageRef, x: number, y: number, w: number, h: number, look: Look = {}): Shape => ({ k: 'img', src, x, y, w, h, ...look });
export const group = (c: Shape[], opts: GroupLook = {}): Shape => ({ k: 'g', c, ...opts });

/** The ends of a linear gradient, as parts of the shape's box. */
export function ends({ down, angle = down ? 90 : 0 }: { down?: boolean; angle?: number }) {
  const a = (angle * Math.PI) / 180;
  const [x, y] = [Math.cos(a) / 2, Math.sin(a) / 2];
  return { x1: 0.5 - x, y1: 0.5 - y, x2: 0.5 + x, y2: 0.5 + y };
}
/** Sharpens the alpha of blurred shapes, so near ones join: colours stay as they are. */
export const GOO = '1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -9';

/** Two decimals: short paths, no float noise. */
export const n2 = (n: number) => Math.round(n * 100) / 100;
export const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
/** How far `v` is through `from` to `to`, 0 to 1. */
export const part = (v: number, from: number, to: number) => clamp((v - from) / (to - from));
export const easeOut = (k: number) => 1 - (1 - k) ** 3;
export const easeInOut = (k: number) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);
/** Past the end and back: a pop. */
export const easeBack = (k: number) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
/** There and back again: 0 at both ends, 1 in the middle. */
export const hump = (k: number) => Math.sin(clamp(k) * Math.PI);
/** A steady pseudo-random number in 0 to 1 for item `i`, so scattered pieces stay put between frames. */
export const rand = (i: number, seed = 1) => {
  const x = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
export const range = (n: number) => Array.from({ length: Math.max(0, Math.floor(n)) }, (_, i) => i);
/** Transforms, applied left to right as in SVG. */
export const move = (x: number, y: number) => `translate(${n2(x)} ${n2(y)})`;
export const turn = (deg: number, x = 0, y = 0) => `rotate(${n2(deg)} ${n2(x)} ${n2(y)})`;
export const scaleAt = (x: number, y: number, sx: number, sy = sx) => `translate(${n2(x)} ${n2(y)}) scale(${n2(sx)} ${n2(sy)}) translate(${n2(-x)} ${n2(-y)})`;
/** A point at `deg` (0 is up, clockwise). */
export const polar = (x: number, y: number, r: number, deg: number): [number, number] => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [x + r * Math.cos(a), y + r * Math.sin(a)];
};
/** The liquid necks between the round shapes of a `goo` group, for the phone, where the filter that melts them on the web
 *  is not reliable. Each pair close enough to join gets a neck that thins with the gap. Draw them under the shapes. */
export function necks(shapes: Shape[], goo: number): Shape[] {
  // A pill counts as the two circles at its ends.
  const balls = shapes.flatMap((s): { x: number; y: number; r: number; fill?: Paint; of: Shape }[] => (s.k === 'circle' ? [{ x: s.x, y: s.y, r: s.r, fill: s.fill, of: s }]
    : s.k === 'rect' ? [s.x + s.h / 2, s.x + s.w - s.h / 2].map((x) => ({ x, y: s.y + s.h / 2, r: s.h / 2, fill: s.fill, of: s })) : []));
  const reach = goo * 2.4;
  return balls.flatMap((a, i) => balls.slice(i + 1).flatMap((b) => {
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    const gap = d - a.r - b.r;
    if (a.of === b.of || a.r < 1 || b.r < 1 || gap >= reach || d <= Math.abs(a.r - b.r) + 0.5) return [];
    // Where the circles cross, or 0 apart: the neck leaves each a little further round than that.
    const u1 = gap < 0 ? Math.acos(clamp((a.r ** 2 + d ** 2 - b.r ** 2) / (2 * a.r * d), -1, 1)) : 0;
    const u2 = gap < 0 ? Math.acos(clamp((b.r ** 2 + d ** 2 - a.r ** 2) / (2 * b.r * d), -1, 1)) : 0;
    const wide = Math.acos(clamp((a.r - b.r) / d, -1, 1));
    const v = 0.5 * (1 - clamp(gap / reach));
    const to = Math.atan2(b.y - a.y, b.x - a.x);
    const [s1, s2] = [u1 + (wide - u1) * v, Math.PI - u2 - (Math.PI - u2 - wide) * v];
    const at = (c: { x: number; y: number; r: number }, t: number) => [c.x + c.r * Math.cos(t), c.y + c.r * Math.sin(t)] as const;
    const [p1, p2, p3, p4] = [at(a, to + s1), at(b, to + s2), at(b, to - s2), at(a, to - s1)];
    const h = Math.min(v * 2.4, Math.hypot(p1[0] - p2[0], p1[1] - p2[1]) / (a.r + b.r)) * Math.min(1, (d * 2) / (a.r + b.r));
    const off = (p: readonly [number, number], t: number, r: number) => `${n2(p[0] + r * h * Math.cos(t))} ${n2(p[1] + r * h * Math.sin(t))}`;
    const q = Math.PI / 2;
    return [path(`M${n2(p1[0])} ${n2(p1[1])}C${off(p1, to + s1 - q, a.r)} ${off(p2, to + s2 + q, b.r)} ${n2(p2[0])} ${n2(p2[1])}`
      + `L${n2(p3[0])} ${n2(p3[1])}C${off(p3, to - s2 - q, b.r)} ${off(p4, to - s1 + q, a.r)} ${n2(p4[0])} ${n2(p4[1])}Z`, { fill: a.fill })];
  }));
}
/** An arc's path from `from` to `to` degrees (0 is up, clockwise). */
export function arc(x: number, y: number, r: number, from: number, to: number) {
  const sweep = clamp(to - from, 0, 359.5);
  const [x1, y1] = polar(x, y, r, from);
  const [x2, y2] = polar(x, y, r, from + sweep);
  return `M${n2(x1)} ${n2(y1)}A${n2(r)} ${n2(r)} 0 ${sweep > 180 ? 1 : 0} 1 ${n2(x2)} ${n2(y2)}`;
}
export const poly = (pts: [number, number][], close = true) => `M${pts.map(([x, y]) => `${n2(x)} ${n2(y)}`).join('L')}${close ? 'Z' : ''}`;
/** A star or burst with `n` points. */
export const star = (x: number, y: number, n: number, outer: number, inner: number, deg = 0) =>
  poly(range(n * 2).map((i) => polar(x, y, i % 2 ? inner : outer, deg + (i * 180) / n)));
/** A rounded box as a path, for clips. */
export const box = (x: number, y: number, w: number, h: number, r: number) =>
  `M${n2(x + r)} ${n2(y)}h${n2(w - 2 * r)}a${r} ${r} 0 0 1 ${r} ${r}v${n2(h - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${r}h${n2(-(w - 2 * r))}a${r} ${r} 0 0 1 ${-r} ${-r}v${n2(-(h - 2 * r))}a${r} ${r} 0 0 1 ${r} ${-r}z`;
/** A disc as a path. Many shapes in one paint draw far faster as one path than one by one: join these (and `box`) up. */
export const disc = (x: number, y: number, r: number) => `M${n2(x - r)} ${n2(y)}a${n2(r)} ${n2(r)} 0 1 0 ${n2(2 * r)} 0a${n2(r)} ${n2(r)} 0 1 0 ${n2(-2 * r)} 0Z`;
/** The delete-one-letter sign with its middle at `x`, `y`: a tag with a cross in it. */
export const erase = (x: number, y: number, ink: string, k = 1): Shape =>
  path(`M${n2(x - 8 * k)} ${n2(y)}l${5 * k}-${5 * k}h${10 * k}v${10 * k}h${-10 * k}ZM${n2(x - 0.8 * k)} ${n2(y - 2.3 * k)}l${n2(4.6 * k)} ${n2(4.6 * k)}m0${n2(-4.6 * k)}l${n2(-4.6 * k)} ${n2(4.6 * k)}`, { stroke: ink, sw: 1.5 * k });
/** A straight stroke as a path, to join with others of the same colour. */
export const seg = (x1: number, y1: number, x2: number, y2: number) => `M${n2(x1)} ${n2(y1)}L${n2(x2)} ${n2(y2)}`;
/** A print of dots `p` apart over w x h, as one path; `odd` shifts every second row. For stage textures. */
export const dotGrid = (w: number, h: number, p: number, r: number, fill: string, o = 1, odd = 0): Shape[] =>
  [path(range(Math.ceil(h / p)).flatMap((j) => range(Math.ceil(w / p)).map((i) => disc((i + 0.5) * p + (j % 2) * odd, (j + 0.5) * p, r))).join(''), { fill, o })];
/** The water in a vessel: a wavy top at `y`, filled down to `bottom`. */
export function water(x: number, w: number, y: number, bottom: number, amp: number, phase: number) {
  let d = `M${n2(x)} ${n2(bottom)}V${n2(y)}`;
  for (let i = 0; i <= 16; i++) d += `L${n2(x + (w * i) / 16)} ${n2(y + Math.sin((i / 16) * Math.PI * 2.6 + phase) * amp)}`;
  return `${d}V${n2(bottom)}Z`;
}
export const TICK = 'M-7 0.5L-2 5.5L7.5 -5';
/** A tick centred on x, y, drawn in as `k` goes 0 to 1. */
export const tick = (x: number, y: number, size: number, stroke: Paint, k = 1): Shape =>
  path(TICK, { stroke, sw: 3.4, t: `translate(${n2(x)} ${n2(y)}) scale(${n2(size / 16)})`, dash: '22', dashOffset: n2(22 * (1 - clamp(k))), o: k > 0 ? 1 : 0 });
/** Lines flying out of a point, for a hit. `k` 0 to 1; nothing at either end. */
export const rays = (x: number, y: number, r: number, k: number, stroke: string, n = 10, sw = 3): Shape[] =>
  k <= 0 || k >= 1 ? [] : range(n).map((i) => {
    const a = (i * 360) / n + 360 / n / 2;
    const [x1, y1] = polar(x, y, r * (1 + 0.55 * easeOut(k)), a);
    const [x2, y2] = polar(x, y, r * (1.18 + 0.75 * easeOut(k) - 0.18 * k), a);
    return line(x1, y1, x2, y2, stroke, sw, { o: 1 - k });
  });
/** Mix two #rrggbb colours. Only for colours that are the same in every look (the banner colours): the web gives scenes
 *  CSS variables, which cannot be mixed. */
export function mix(a: string, b: string, k: number) {
  const at = (s: string, i: number) => parseInt(s.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(lerp(at(a, i), at(b, i), clamp(k))).toString(16).padStart(2, '0')).join('')}`;
}
