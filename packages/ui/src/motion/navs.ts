// Navigation scenes, for <NavBar>, <Tabs> and <Pager> on both platforms. A scene draws the bar and its selection; the
// component lays real tab buttons over it, each with its icon and name where the look's `item()` puts them.
// Here `v` is the selection's position as a share of the row (0 is the first item, 1 the last), `v2` the same on a
// slower spring that trails it (for marks that stretch and catch up), `vel` the selection's speed in items per second
// and `n` the number of items. Every look but `bulge` is an object with fixed colours, so it reads the same on a light
// or dark page; its `stage` is a small screen around it, as the bar would be used.
import type { Colors } from '../tokens';
import { box, circle, clamp, dotGrid, ellipse, group, hump, label as print, lerp, line, n2, part, path, range, rect, scaleAt, type Frame, type Paint, type Scene, type Shape } from './scene';
import { glow, shade } from './material';

/** Where an item's icon and name sit, and how selected they look. */
export interface Pose {
  /** Icon centre. */
  x: number;
  y: number;
  /** Icon scale; `sx` squeezes it sideways too (a tile seen edge-on). */
  s?: number;
  sx?: number;
  /** 0 to 1: how far the icon and name have turned to the look's `ink`. */
  on?: number;
  /** 0 to 1: how much the name shows. */
  label?: number;
  /** Name centre (or start, with `start`). Default: under the icon. */
  lx?: number;
  ly?: number;
  start?: boolean;
  /** Opacity of the whole item. */
  o?: number;
  /** Width of the item's button and its centre. Default: an even share of the row, at least 44, centred on the icon. */
  hw?: number;
  bx?: number;
}
/** A colour name of the look, or a colour that is the same in every look. */
export type Ink = keyof Colors | `#${string}`;
export interface NavLook extends Scene {
  item: (f: Frame, i: number) => Pose;
  /** Selected and resting colour of icons and names. Default brandInk and muted. */
  ink?: Ink;
  rest?: Ink;
  /** Colour of the names when it differs from the icons' (a name below the bright button that holds its icon). */
  name?: Ink;
  /** Icon size in px at scale 1. Default 24. */
  icon?: number;
  /** Name size in px. Default 12. */
  text?: number;
  /** The selection can be dragged along the bar; it settles on the nearest item when let go. */
  drag?: boolean;
}

/** The selection's position in items, 0 to n - 1, and its trailing twin. A spring's bounce past the first or last item
 *  is cut, so marks stay inside the bar. */
export const lead = (f: Frame) => clamp(f.v * Math.max(0, f.n - 1), 0, Math.max(0, f.n - 1));
export const trail = (f: Frame) => clamp(f.v2 * Math.max(0, f.n - 1), 0, Math.max(0, f.n - 1));
/** A name shows only once its item is mostly selected, so two names never overlap on the way. */
const named = (k: number) => part(k, 0.5, 1);
/** Centre of item `i` (or of a position between items) when the items share the row evenly. */
const mid = (f: Frame, i: number) => ((i + 0.5) * f.w) / Math.max(1, f.n);
/** 1 at the selection, falling to 0 one item away. */
const near = (f: Frame, i: number, at = lead(f)) => clamp(1 - Math.abs(at - i));
/** How fast the mark travels, 0 to 1: for stretch and squash. */
const speed = (f: Frame) => clamp(Math.abs(f.vel) / 6);

const W = '#ffffff';
const K = '#000000';
/** A soft shadow under a floating shape. */
const drop = (x: number, y: number, w: number, h: number, r: number, o = 0.22, color = '#1a1530', blur = 8): Shape =>
  group([rect(x, y, w, h, r, { fill: color, o })], { blur });
/** A line of light on the upper edge of a rounded box, darkening to its lower edge. */
const rim = (x: number, y: number, w: number, h: number, r: number, o = 0.85, low = 0.12): Shape =>
  rect(x + 0.75, y + 0.75, w - 1.5, h - 1.5, Math.max(0, r - 0.75), { stroke: { down: true, stops: [[W, 0, o], [W, 0.35, 0], [K, 1, low]] }, sw: 1.5 });
/** A floating bar: its shadow, its body and its rim. */
const bar = (x: number, y: number, w: number, h: number, r: number, body: Paint, shadow = 0.2, tint = '#1a1530'): Shape[] =>
  [drop(x + 8, y + h * 0.45, w - 16, h * 0.7, r, shadow, tint, 9), rect(x, y, w, h, r, { fill: body }), rim(x, y, w, h, r)];

// Stages. The tile is a small screen: real text gives its title at the top, and these draw what else is on it.
/** Room the playground gives a bar under a screen: it sits 30 px above the bottom. */
const above = (h: number, bar: number) => h - 42 - bar;
/** A picture card and two lines of text between `top` and `bottom`, as a page above a bar. */
function page(w: number, top: number, bottom: number, card: Paint, ink: string): Shape[] {
  const ch = bottom - top - 30;
  if (ch < 18) return [];
  // A sun and two hills in the card, so it reads as a picture.
  const hill = (x: number, peak: number) => `M${n2(x - ch * 1.1)} ${n2(top + ch)}L${n2(x)} ${n2(top + ch * peak)}L${n2(x + ch * 1.1)} ${n2(top + ch)}Z`;
  return [
    rect(18, top, w - 36, ch, 14, { fill: card }),
    group([circle(w - 60, top + ch * 0.35, ch * 0.16, { fill: ink, o: 0.35 }), path(hill(w * 0.35, 0.35), { fill: ink, o: 0.22 }), path(hill(w * 0.62, 0.55), { fill: ink, o: 0.3 })],
      { clip: box(18, top, w - 36, ch, 14) }),
    rect(18, top + ch + 10, (w - 36) * 0.6, 7, 3.5, { fill: ink, o: 0.5 }),
    rect(18, top + ch + 23, (w - 36) * 0.36, 7, 3.5, { fill: ink, o: 0.28 }),
  ];
}
/** Rows of a list between `top` and `bottom`, as the section under tabs. */
function rows(w: number, top: number, bottom: number, card: Paint, ink: string, dot: string): Shape[] {
  const n = Math.floor((bottom - top + 8) / 40);
  return range(n).flatMap((i) => {
    const y = top + i * 40;
    return [rect(18, y, w - 36, 32, 10, { fill: card }), circle(36, y + 16, 8, { fill: dot }), rect(52, y + 12, (w - 36) * (0.5 - i * 0.08), 8, 4, { fill: ink, o: 0.4 })];
  });
}

// The bulge's outline, as on the phone app's tab bar: it leaves the bar's top line and comes back to it.
const BULGE = (x: number, w: number) => {
  // Near an end of the bar the shoulder on that side is steeper, so the line still comes down inside the bar.
  const [a, d] = [Math.min(50, x - 12), Math.min(50, w - x - 12)];
  return `M${n2(x - 12 - a)} 19c${n2(a * 0.48)} 0 ${n2(a * 0.52)} -18 ${n2(a)} -18h24c${n2(d * 0.48)} 0 ${n2(d * 0.5)} 18 ${n2(d)} 18`;
};
/** The phone app's bar: the bar bulges under the selected icon, which grows out of it and shows its name. The default,
 *  in the page's own colours. */
export const bulge: NavLook = {
  h: 78, icon: 36,
  draw(f) {
    const top = BULGE(mid(f, lead(f)), f.w);
    return [
      rect(0, 18, f.w, 60, 0, { fill: f.c.surface }),
      line(0, 19, f.w, 19, f.c.line, 2),
      group([
        path(`${top}v3H${top.slice(1, top.indexOf(' '))}Z`, { fill: f.c.surface }),
        path(top, { stroke: f.c.line, sw: 2 }),
      ], { clip: box(0, -2, f.w, 40, 0.1) }),
    ];
  },
  item: (f, i) => { const up = near(f, i); return { x: mid(f, i), y: 48 - 15 * up, s: lerp(0.72, 1, up), on: up, label: named(up), ly: 69 }; },
};

/** Widths of the items when the selection takes `grow` px more than the others, for looks whose names need room. */
function widths(f: Frame, grow: number) {
  const base = (f.w - 12 - grow) / Math.max(1, f.n);
  let left = 6;
  return range(f.n).map((i) => { const w = base + grow * near(f, i); const at = left; left += w; return { at, w }; });
}
/** A glossy black capsule opens behind the selected icon to make room for its name, on a white ceramic bar. */
export const label: NavLook = {
  h: 62, ink: '#ffffff', rest: '#5b5b66', icon: 22,
  stage: {
    fill: { angle: 120, stops: ['#ffffff', '#f3f1ed', '#e4e1da'] },
    draw: (w, h) => page(w, 58, above(h, 62), { angle: 120, stops: ['#e9e6df', '#d9d5cc'] }, '#8c877c'),
  },
  draw(f) {
    const p = lead(f);
    const a = Math.max(0, Math.min(f.n - 2, Math.floor(p)));
    const cells = widths(f, 56);
    const x = lerp(cells[a].at, cells[Math.min(f.n - 1, a + 1)].at, p - a);
    // The capsule stretches a little while it travels and squeezes under a finger.
    const cw = (f.w - 12 - 56) / f.n + 50 + 14 * speed(f);
    const ch = 40 - 3 * f.press;
    const cy = 31 - ch / 2;
    const cx = Math.min(x + 3, f.w - 7 - cw);
    return [
      ...bar(2, 4, f.w - 4, 54, 27, { down: true, stops: ['#ffffff', '#f6f5f2', '#e3e1dc'] }, 0.16),
      drop(cx + 3, cy + 8, cw - 6, ch - 4, 20, 0.35, K, 4),
      rect(cx, cy, cw, ch, ch / 2, { fill: { down: true, stops: ['#3b3b42', '#16161a', '#050507'] } }),
      rect(cx + 7, cy + 2.5, cw - 14, ch * 0.4, ch * 0.2, { fill: { down: true, stops: [[W, 0, 0.28], [W, 1, 0]] } }),
    ];
  },
  item(f, i) {
    const { at, w } = widths(f, 56)[i];
    const k = near(f, i);
    return { x: lerp(at + w / 2, at + 27, k), y: 31, on: k, label: named(k), lx: at + 45, ly: 31, start: true, hw: w, bx: at + w / 2 };
  },
};

const MINT = ['#c9ffe9', '#5fe3b6', '#1f9f78'];
/** The selected key floats up out of a dark glass bar on a mint ball, dips back in as it travels, and its shadow on the
 *  glass grows as it lands. For a few main places. */
export const island: NavLook = {
  h: 92, ink: '#0b3d30', rest: '#a8cfc4', name: '#a9f7da', icon: 24,
  stage: {
    fill: { radial: true, x: 0.5, y: 0.3, r: 0.9, stops: ['#1f544c', '#0f302c', '#061614'] }, dark: true,
    draw: (w, h) => page(w, 58, above(h, 92) + 6, { angle: 110, stops: [['#ffffff', 0, 0.1], ['#ffffff', 1, 0.03]] }, '#9fd6c6'),
  },
  draw(f) {
    const p = lead(f);
    const x = mid(f, p);
    const dip = clamp(Math.abs(p - Math.round(p)) * 2);
    const y = 26 + 28 * dip + 3 * f.press;
    return [
      ...bar(2, 36, f.w - 4, 50, 18, { down: true, stops: [['#ffffff', 0, 0.16], ['#ffffff', 1, 0.05]] }, 0.4, K),
      shade(x, 40, 30 - 8 * (1 - dip), 6, 0.5 + 0.3 * dip, '#000000'),
      glow(x, y, 46, MINT[1], 0.35 * (1 - dip)),
      circle(x, y + 2, 23, { fill: MINT[2] }),
      circle(x, y, 23, { fill: { radial: true, x: 0.35, y: 0.25, r: 0.85, stops: MINT } }),
      ellipse(x - 8, y - 11, 8, 4.5, { fill: W, o: 0.6, t: `rotate(-25 ${n2(x - 8)} ${n2(y - 11)})` }),
    ];
  },
  item(f, i) {
    const p = lead(f);
    const k = near(f, i);
    const y = 26 + 28 * clamp(Math.abs(p - Math.round(p)) * 2) + 3 * f.press;
    return { x: mid(f, i), y: lerp(61, y, k), on: k, label: named(k), ly: 76 };
  },
};

const RED = '#d8432e';
/** A red bead rides a taut thread under the icons; drag it along and the thread bends under it, then twangs flat. */
export const spring: NavLook = {
  h: 72, drag: true, ink: RED, rest: '#5d4a44', icon: 22,
  stage: {
    fill: { angle: 110, stops: ['#fff6f0', '#fbe6da', '#f2d2c2'] },
    draw: (w, h) => page(w, 58, above(h, 72), { angle: 120, stops: ['#f7d9c9', '#efc4ae'] }, '#a9705a'),
  },
  draw(f) {
    const x = mid(f, lead(f));
    // The thread sags under the bead with the finger and the speed, and wobbles once as it settles.
    const sag = 2 + 7 * f.press + 8 * speed(f) + Math.sin(f.v2 * 40) * 2 * speed(f);
    const y = 55 + sag;
    const thread = `M16 55Q${n2((16 + x) / 2)} 55 ${n2(x)} ${n2(y)}Q${n2((x + f.w - 16) / 2)} 55 ${n2(f.w - 16)} 55`;
    return [
      ...bar(2, 2, f.w - 4, 66, 20, { down: true, stops: ['#ffffff', '#fffaf6', '#f6ece5'] }, 0.18, '#7a3a20'),
      path(thread, { stroke: '#f3b8a8', sw: 3.5 }),
      path(thread, { stroke: RED, sw: 1.6 }),
      circle(16, 55, 2.5, { fill: '#b9a39a' }), circle(f.w - 16, 55, 2.5, { fill: '#b9a39a' }),
      shade(x, y + 8, 7, 2, 0.35, '#7a2010'),
      circle(x, y, 6.5, { fill: { radial: true, x: 0.35, y: 0.3, r: 0.8, stops: ['#ff9c86', RED, '#8e1e10'] } }),
      circle(x - 2, y - 2.2, 1.8, { fill: W, o: 0.85 }),
    ];
  },
  item: (f, i) => { const k = near(f, i); return { x: mid(f, i), y: 25 - 3 * k, on: k, label: named(k), ly: 42 }; },
};

/** A glass lens slides over a frosted bar and magnifies the icon under it. Drag it, or tap an icon. */
export const lens: NavLook = {
  h: 70, drag: true, ink: '#1c3f9e', rest: '#e3ebff', icon: 22,
  stage: {
    fill: { angle: 150, stops: ['#3553a8', '#1d3478', '#0c1a4a'] }, dark: true,
    draw: (w, h) => [
      path(`M${w * 0.1} 0L${w * 0.55} 0L${w * 0.2} ${h}L${-w * 0.25} ${h}Z`, { fill: { angle: 0, stops: [['#ffffff', 0, 0], ['#ffffff', 0.5, 0.07], ['#ffffff', 1, 0]] } }),
      ...page(w, 58, above(h, 70), { angle: 120, stops: [['#ffffff', 0, 0.16], ['#ffffff', 1, 0.05]] }, '#b9c8f2'),
    ],
  },
  draw(f) {
    const x = mid(f, lead(f));
    const r = 25 + 3 * f.press + 2 * speed(f);
    return [
      ...bar(2, 8, f.w - 4, 54, 27, { down: true, stops: [['#ffffff', 0, 0.32], ['#ffffff', 1, 0.12]] }, 0.35, '#050c2a'),
      drop(x - r + 4, 38, 2 * r - 8, r, r / 2, 0.35, '#050c2a', 6),
      circle(x, 35, r, { fill: { radial: true, x: 0.45, y: 0.35, r: 0.75, stops: [['#ffffff', 0, 0.98], ['#e8efff', 0.7, 0.94], ['#b9cbff', 1, 0.9]] } }),
      circle(x, 35, r - 1, { stroke: { angle: 60, stops: [['#ffffff', 0, 1], ['#9fb6f5', 0.6, 0.6], ['#ffffff', 1, 0.9]] }, sw: 2.5 }),
      path(`M${n2(x - r * 0.66)} ${n2(35 - r * 0.18)}A${n2(r * 0.7)} ${n2(r * 0.7)} 0 0 1 ${n2(x - r * 0.18)} ${n2(35 - r * 0.66)}`, { stroke: W, sw: 2.5, o: 0.9 }),
    ];
  },
  item: (f, i) => { const k = near(f, i); return { x: mid(f, i), y: 35, s: 1 + 0.42 * k, on: k }; },
};

/** Ivory tiles in a brushed-steel tray; the chosen one flips over to its yellow side, and tiles it passes flip on the way. */
export const flip: NavLook = {
  h: 70, ink: '#3a2a06', rest: '#33363d', icon: 22,
  stage: {
    fill: { angle: 120, stops: ['#f6f1ea', '#ece4d8', '#ddd2c2'] },
    draw: (w, h) => page(w, 58, above(h, 70), { angle: 120, stops: ['#e3d9ca', '#d3c6b3'] }, '#8a7d6a'),
  },
  draw(f) {
    const cw = (f.w - 16) / f.n;
    return [
      ...bar(2, 2, f.w - 4, 64, 14, { angle: 90, stops: ['#ffffff', '#d9dde3', '#aeb4be', '#e9ecf0', '#9097a3'] }, 0.25),
      rect(7, 7, f.w - 14, 54, 10, { fill: { down: true, stops: ['#16171b', '#2c2e35'] } }),
      ...range(f.n).flatMap((i) => {
        const k = near(f, i);
        const back = k > 0.5;
        const x = 8 + (i + 0.5) * cw;
        const sx = Math.max(0.03, Math.abs(Math.cos(k * Math.PI)));
        const t = scaleAt(x, 34, sx, 1);
        const face: Paint = back ? { down: true, stops: ['#ffe58a', '#f6c33c', '#d99514'] } : { down: true, stops: ['#ffffff', '#f4f0e8', '#ddd6c9'] };
        return [
          rect(x - cw / 2 + 2.5, 12, cw - 5, 46, 8, { fill: back ? '#a8700a' : '#a89f90', t }),
          rect(x - cw / 2 + 2.5, 10, cw - 5, 45, 8, { fill: face, t }),
          // The edge-on tile shows a dark side, so the turn reads as a solid card.
          rect(x - cw / 2 + 2.5, 10, cw - 5, 45, 8, { fill: K, o: 0.45 * (1 - sx), t }),
        ];
      }),
    ];
  },
  item(f, i) {
    const k = near(f, i);
    const on = k > 0.5 ? 1 : 0;
    const cw = (f.w - 16) / f.n;
    return { x: 8 + (i + 0.5) * cw, y: 32 - 6 * on, sx: Math.abs(Math.cos(k * Math.PI)), on, label: on, ly: 46, hw: cw };
  },
};

/** Where item `i` sits on the orbit, in items from the middle: the row wraps round, so there are places on both sides. */
const ring = (f: Frame, i: number) => { const d = (((i - lead(f)) % f.n) + f.n * 1.5) % f.n - f.n / 2; return d; };
/** Icons ride a dark track that wraps round; the chosen one turns into the middle, onto a lilac stop. */
export const orbit: NavLook = {
  h: 86, ink: '#2c1a52', rest: '#bdb2d6', icon: 22,
  stage: {
    fill: { radial: true, x: 0.5, y: 0.2, r: 1, stops: ['#3a3050', '#1d1729', '#0e0b15'] }, dark: true,
    draw: (w, h) => page(w, 58, above(h, 86) + 14, { angle: 120, stops: [['#ffffff', 0, 0.1], ['#ffffff', 1, 0.03]] }, '#a99cc9'),
  },
  draw(f) {
    const c = f.w / 2;
    const p = lead(f);
    const pop = 1 + 0.08 * hump(part(1 - speed(f), 0.6, 1)) * f.press;
    return [
      ...bar(2, 6, f.w - 4, 58, 29, { down: true, stops: ['#3a3348', '#221d2c', '#15111c'] }, 0.5, K),
      rect(10, 12, f.w - 20, 46, 23, { stroke: { stops: [['#ffffff', 0, 0], ['#ffffff', 0.5, 0.12], ['#ffffff', 1, 0]] }, sw: 1 }),
      glow(c, 35, 58, '#b99af0', 0.3),
      group([
        drop(c - 26, 24, 52, 38, 14, 0.5, K, 5),
        rect(c - 29, 11, 58, 48, 16, { fill: { down: true, stops: ['#f4ebff', '#d2bcf8', '#a988e6'] } }),
        rim(c - 29, 11, 58, 48, 16, 1, 0.15),
      ], { t: scaleAt(c, 35, pop) }),
      ...range(f.n).map((i) => {
        const k = near(f, i, p);
        const x = c + (i - (f.n - 1) / 2) * 12;
        return rect(x - 2.5 - 5 * k, 76, 5 + 10 * k, 4, 2, { fill: k > 0.5 ? '#d2bcf8' : '#4c4361' });
      }),
    ];
  },
  item(f, i) {
    const d = ring(f, i);
    const gap = Math.min(70, (f.w - 24) / 4.4);
    const k = clamp(1 - Math.abs(d));
    return { x: f.w / 2 + d * gap, y: lerp(37, 29, k), s: 1 - 0.1 * Math.min(2, Math.abs(d)), on: k, label: named(k), ly: 48, o: clamp((f.w / 2 - 14 - Math.abs(d * gap)) / 18), hw: Math.max(44, gap) };
  },
};

const MARKS = [['#c2ecdc', '#78a998'], ['#ffe0b0', '#e9a865'], ['#c2d8ff', '#6f90cc'], ['#ffc2b0', '#d9705a'], ['#e0cdf6', '#a68ccc']];
/** Coloured bookmarks stand in a drawer; the chosen one rises above its lip and shows its name. */
export const bookmark: NavLook = {
  h: 124, ink: '#182430', rest: '#24303b', icon: 22, text: 12,
  stage: {
    fill: { angle: 145, stops: ['#f2f3ea', '#e1e4d8', '#cdd2c3'] },
    draw: (w, h) => page(w, 58, above(h, 124) + 10, { angle: 120, stops: ['#d9ddcf', '#c8cdbc'] }, '#7d8270'),
  },
  draw(f) {
    const bw = Math.min(62, f.w / f.n - 4);
    return [
      drop(14, 94, f.w - 28, 26, 12, 0.3, '#2c3324', 9),
      rect(4, 50, f.w - 8, 56, 13, { fill: { down: true, stops: ['#55574e', '#76786d'] } }),
      ...range(f.n).map((i) => {
        const x = mid(f, i);
        const top = 42 - 32 * near(f, i);
        return group([
          rect(x - bw / 2 + 2, top + 3, bw, 98 - top, 9, { fill: '#2c2f2a', o: 0.25 }),
          rect(x - bw / 2, top, bw, 98 - top, 9, { fill: { down: true, stops: MARKS[i % MARKS.length] } }),
          rim(x - bw / 2, top, bw, 98 - top, 9, 0.9, 0.05),
          line(x - 9, top + 6, x + 9, top + 6, '#24303b', 1.4, { o: 0.42 }),
        ]);
      }),
      rect(2, 84, f.w - 4, 37, 11, { fill: '#b7b9a8' }),
      rect(2, 82, f.w - 4, 37, 11, { fill: { down: true, stops: ['#fffef8', '#e8e7db'] } }),
      rim(2, 82, f.w - 4, 37, 11, 1, 0.08),
      line(f.w / 2 - 14, 100, f.w / 2 + 14, 100, '#65685e', 3),
    ];
  },
  item: (f, i) => { const k = near(f, i); const top = 42 - 32 * k; return { x: mid(f, i), y: top + 24, on: k, label: named(k), ly: top + 47 }; },
};

const LAMP = '#ffe7a3';
/** A dark stage with a lamp on a rail; its beam swings to the chosen place and pools light under it. Drag the beam. */
export const spotlight: NavLook = {
  h: 82, drag: true, ink: '#2a2208', rest: '#d9d9e3', icon: 22,
  stage: {
    fill: { radial: true, x: 0.5, y: 0, r: 1.1, stops: ['#3d3a40', '#1d1d24', '#0c0d12'] }, dark: true,
    draw: (w, h) => page(w, 58, above(h, 82), { angle: 120, stops: [['#ffffff', 0, 0.08], ['#ffffff', 1, 0.02]] }, '#8e8ea0'),
  },
  draw(f) {
    const x = mid(f, lead(f));
    const top = mid(f, trail(f));
    // The beam brightens once the lamp has caught up with the place.
    const settle = 1 - clamp(Math.abs(x - top) / 40);
    // Narrower over the first and last places, so the bar's end never cuts it.
    const wide = Math.max(10, Math.min(32, x - 7, f.w - 7 - x));
    return [
      ...bar(2, 6, f.w - 4, 70, 18, { down: true, stops: ['#2e2e36', '#1b1b21', '#111116'] }, 0.6, K),
      group([
        path(`M${n2(top - 10)} 12L${n2(top + 10)} 12L${n2(x + wide)} 74L${n2(x - wide)} 74Z`, { fill: { down: true, stops: [[LAMP, 0, 0.95], [LAMP, 1, 0.84]] } }),
        // The beam stays bright down to the floor: the chosen name is dark ink on it and must read (above 4.5:1).
        ellipse(x, 70, wide + 2, 7, { fill: { radial: true, stops: [[LAMP, 0, 0.9], [LAMP, 1, 0]] }, o: 0.6 + 0.4 * settle }),
        glow(x, 42, 42, LAMP, 0.35 * settle),
      ], { clip: box(3, 7, f.w - 6, 68, 17) }),
      rect(6, 5, f.w - 12, 4, 2, { fill: { angle: 0, stops: ['#5a5a66', '#9a9aa8', '#5a5a66'] } }),
      rect(top - 15, 4, 30, 9, 4, { fill: { down: true, stops: ['#d6d6de', '#7b7b88'] } }),
      rect(top - 10, 11, 20, 2.5, 1.2, { fill: LAMP }),
    ];
  },
  item: (f, i) => { const k = near(f, i); return { x: mid(f, i), y: 40 - 4 * k, on: k, label: named(k), ly: 60 }; },
};

const BLUE = ['#8fb2ff', '#3b6cf6', '#1c3fb8'];
/** One blue ball sits between two white halves of the bar; drag it and the halves part around it. */
export const split: NavLook = {
  h: 80, drag: true, ink: '#ffffff', rest: '#3d4a66', icon: 24,
  stage: {
    fill: { angle: 150, stops: ['#f5f8ff', '#e2eafb', '#c9d8f5'] },
    draw: (w, h) => page(w, 58, above(h, 80), { angle: 120, stops: ['#dbe5fa', '#c3d3f3'] }, '#6f84b0'),
  },
  draw(f) {
    const x = mid(f, lead(f));
    const g = 31 + 6 * f.press + 4 * speed(f);
    const y = 38 - 4 * f.press;
    const left = x - g - 4;
    const right = f.w - 4 - (x + g);
    const white: Paint = { down: true, stops: ['#ffffff', '#f7f9fd', '#e6ebf5'] };
    return [
      ...(left > 40 ? bar(2, 16, left, 48, 24, white, 0.18, '#1c3570') : []),
      ...(right > 40 ? bar(x + g, 16, right + 2, 48, 24, white, 0.18, '#1c3570') : []),
      glow(x, y, 50, BLUE[1], 0.3),
      shade(x, y + 30, 22, 5, 0.35, '#0a1f66'),
      circle(x, y, 27, { fill: { radial: true, x: 0.35, y: 0.28, r: 0.85, stops: BLUE } }),
      ellipse(x - 9, y - 13, 9, 5, { fill: W, o: 0.5, t: `rotate(-25 ${n2(x - 9)} ${n2(y - 13)})` }),
    ];
  },
  item: (f, i) => { const k = near(f, i); return { x: mid(f, i), y: 40 - (2 + 4 * f.press) * k, s: 1 + 0.1 * k, on: k }; },
};

/** A drop of black ink sits under the chosen icon; it stretches to the next one, thins, then catches up and rounds again. */
export const ink: NavLook = {
  h: 64, drag: true, ink: '#ffffff', rest: '#1a1c21', icon: 22,
  stage: {
    fill: { angle: 145, stops: ['#fdfcf8', '#f2efe8', '#e3dfd6'] },
    draw: (w, h) => page(w, 58, above(h, 64), { angle: 120, stops: ['#e7e3da', '#d8d3c8'] }, '#8a857a'),
  },
  draw(f) {
    const a = mid(f, lead(f));
    const b = mid(f, trail(f));
    const d = Math.abs(a - b);
    const cell = f.w / f.n;
    const rb = lerp(19, 11, clamp(d / cell));
    // Drops between the two ends melt into one another, so the ink pulls apart like a liquid.
    const beads = range(5).map((i) => { const k = (i + 1) / 6; return circle(lerp(a, b, k), 31, lerp(19, rb, k) * (1 - 0.55 * hump(k) * clamp(d / cell)), { fill: '#16171a' }); });
    return [
      ...bar(1, 3, f.w - 2, 56, 28, { down: true, stops: ['#ffffff', '#fafafa', '#eceef1'] }, 0.18),
      group([circle(a, 31, 19, { fill: '#16171a' }), circle(b, 31, rb, { fill: '#16171a' }), ...(d > 2 ? beads : [])], { goo: 4 }),
      ellipse(a - 6, 22, 6, 3, { fill: W, o: 0.3, t: `rotate(-25 ${n2(a - 6)} 22)` }),
    ];
  },
  item(f, i) {
    const a = mid(f, lead(f));
    const b = mid(f, trail(f));
    const x = mid(f, i);
    const on = clamp((x - (Math.min(a, b) - 16)) / 8) * clamp((Math.max(a, b) + 16 - x) / 8);
    return { x, y: 31, on };
  },
};

/** A dark glass dock with a glowing frame round the chosen icon; the frame's front edge leads and its back edge follows,
 *  so it stretches as it travels and snaps square when it lands. */
export const glowDock: NavLook = {
  h: 86, ink: '#ffffff', rest: '#7f8196', icon: 21,
  stage: {
    fill: { radial: true, x: 0.5, y: 0.5, r: 0.9, stops: ['#16131f', '#0a0a10', '#050508'] }, dark: true,
    draw: (w, h) => [glow(w * 0.3, h * 0.35, 120, '#6b4cff', 0.25), glow(w * 0.75, h * 0.7, 110, '#ff9a3c', 0.16),
      ...page(w, 58, above(h, 86) + 16, { angle: 120, stops: [['#ffffff', 0, 0.07], ['#ffffff', 1, 0.02]] }, '#8d8aa6')],
  },
  draw(f) {
    const a = mid(f, lead(f));
    const b = mid(f, trail(f));
    const l = Math.min(a, b) - 21;
    const r = Math.max(a, b) + 21;
    const land = 1 - clamp(Math.abs(a - b) / 20);
    return [
      ...bar(4, 10, f.w - 8, 52, 18, { down: true, stops: ['#2a2836', '#17161f', '#0e0d14'] }, 0.6, K),
      rect(4.5, 10.5, f.w - 9, 51, 17.5, { stroke: { angle: 0, stops: [['#9b8cff', 0, 0.5], ['#ffffff', 0.5, 0.08], ['#ffb36b', 1, 0.5]] }, sw: 1 }),
      group([rect(l, 15, r - l, 42, 12, { stroke: '#a58bff', sw: 4 })], { blur: 5, o: 0.6 + 0.4 * land }),
      rect(l, 15, r - l, 42, 12, { fill: { down: true, stops: [['#ffffff', 0, 0.14], ['#ffffff', 1, 0.03]] }, stroke: { angle: 0, stops: ['#ffc58a', '#ffffff', '#a58bff'] }, sw: 1.6 }),
      circle(r - 3, 18, 2.2 * land, { fill: W }),
      glow(r - 3, 18, 10, '#ffc58a', land),
    ];
  },
  item: (f, i) => { const k = near(f, i); return { x: mid(f, i), y: 36, s: 1 + 0.08 * k, on: k, label: named(k), ly: 76 }; },
};

// Tabs: names instead of icons, for sections within a page. Their stage shows the section under them.
const tab = (f: Frame, i: number, y: number): Pose => ({ x: mid(f, i), y, on: near(f, i), label: 1, ly: y });
/** Room the playground gives the section under tabs that sit 30 px from the top. */
const under = (bar: number) => 30 + bar + 16;

/** A black line slides along a grey rule under the chosen name, on a white panel with a black edge. For sections. */
export const underline: NavLook = {
  h: 52, text: 15, ink: '#171717', rest: '#8a8a8a',
  stage: {
    fill: '#f4f4f2',
    draw: (w, h) => [
      ...range(Math.ceil(w / 16)).map((i) => line(i * 16, 0, i * 16, h, '#000000', 1, { o: 0.035 })),
      ...rows(w, under(52), h - 18, '#ffffff', '#171717', '#d4d4d4'),
    ],
  },
  draw(f) {
    const u = Math.min(64, (f.w / f.n) * 0.6);
    const a = mid(f, lead(f));
    const b = mid(f, trail(f));
    return [
      rect(1, 3, f.w - 2, 48, 6, { fill: '#171717' }),
      rect(1, 1, f.w - 2, 47, 6, { fill: W, stroke: '#171717', sw: 1.5 }),
      line(14, 40, f.w - 14, 40, '#cfcfcf', 1.5),
      rect(Math.min(a, b) - u / 2, 38, Math.abs(a - b) + u, 4, 2, { fill: '#171717' }),
    ];
  },
  item: (f, i) => tab(f, i, 22),
};

/** A glossy ice plate slides behind the chosen name in a frosted silver-blue track, stretching as it goes. */
export const pill: NavLook = {
  h: 56, text: 15, ink: '#0f3446', rest: '#557a8c',
  stage: {
    fill: { angle: 145, stops: ['#f4f9fc', '#e2eff6', '#c9e0ec'] },
    draw: (w, h) => rows(w, under(56), h - 18, { angle: 90, stops: [['#ffffff', 0, 0.85], ['#ffffff', 1, 0.5]] }, '#123e52', '#a9d1e4'),
  },
  draw(f) {
    const pw = (f.w - 12) / f.n - 4;
    const a = 6 + ((lead(f) + 0.5) * (f.w - 12)) / f.n;
    const b = 6 + ((trail(f) + 0.5) * (f.w - 12)) / f.n;
    const x = Math.min(a, b) - pw / 2;
    const w = Math.abs(a - b) + pw;
    return [
      ...bar(1, 2, f.w - 2, 50, 18, { down: true, stops: ['#d6e9f3', '#bcd9e8', '#a8cde0'] }, 0.18, '#1a4e66'),
      rect(5, 6, f.w - 10, 42, 14, { fill: { down: true, stops: ['#9fc6da', '#c2dfec'] } }),
      drop(x + 4, 16, w - 8, 32, 12, 0.3, '#1a4e66', 4),
      rect(x, 8, w, 37, 13, { fill: { down: true, stops: ['#ffffff', '#e4f3fa', '#b5dbee'] } }),
      rect(x + 6, 10, w - 12, 13, 6.5, { fill: { down: true, stops: [[W, 0, 0.95], [W, 1, 0.1]] } }),
      rim(x, 8, w, 37, 13, 1, 0.18),
    ];
  },
  item: (f, i) => ({ ...tab(f, i, 27), x: 6 + ((i + 0.5) * (f.w - 12)) / f.n }),
};

/** Separate soft keys in a moulded slot; the chosen one is pressed down, its shadows shorten and a mark lights under it. */
export const keys: NavLook = {
  h: 64, text: 15, ink: '#24261f', rest: '#6a6d64',
  stage: {
    fill: { angle: 145, stops: ['#eceee8', '#e1e2dc', '#d3d5ce'] },
    draw: (w, h) => rows(w, under(64), h - 18, { angle: 145, stops: ['#eef0ea', '#dadcd5'] }, '#3a3d35', '#c9ccc3'),
  },
  draw(f) {
    const cw = (f.w - 12) / f.n;
    return [
      rect(0, 0, f.w, 62, 18, { fill: { down: true, stops: ['#c9cbc3', '#e6e7e1'] } }),
      rect(1, 1, f.w - 2, 60, 17, { stroke: { down: true, stops: [['#000000', 0, 0.12], ['#ffffff', 1, 0.9]] }, sw: 2 }),
      ...range(f.n).flatMap((i) => {
        const k = near(f, i);
        const x = 6 + i * cw + 3;
        const y = 7 + 2 * k;
        const lift = 1 - k;
        return [
          drop(x + 2 + 2 * lift, y + 4 + 4 * lift, cw - 6, 42, 12, 0.3 * lift + 0.05, '#4a4d44', 4 + 3 * lift),
          group([rect(x - 1, y - 1, cw - 6, 44, 12, { fill: W })], { blur: 3, o: 0.8 * lift }),
          rect(x, y, cw - 6, 44, 12, { fill: { down: true, stops: k > 0.5 ? ['#d9dbd4', '#e6e7e1'] : ['#f6f7f3', '#e3e4de'] } }),
          rim(x, y, cw - 6, 44, 12, 0.9 * lift, 0.08 + 0.1 * k),
          rect(x + (cw - 6) / 2 - 9, y + 34, 18, 3.5, 1.75, { fill: '#7a8a3c', o: k }),
        ];
      }),
    ];
  },
  item: (f, i) => ({ ...tab(f, i, 27 + 2 * near(f, i)), x: 6 + (i + 0.5) * ((f.w - 12) / f.n) }),
};

const LIME = '#d6f75a';
/** A heavy black plate slides under the chosen name in a white box with a hard black shadow, and squashes as it lands. */
export const slide: NavLook = {
  h: 58, text: 16, ink: LIME, rest: '#111111',
  stage: {
    fill: '#f7f1df',
    draw: (w, h) => [
      ...dotGrid(w, h, 14, 1.1, '#000000', 0.08),
      ...rows(w, under(58), h - 18, '#ffffff', '#111111', LIME),
    ],
  },
  draw(f) {
    const squash = clamp(Math.abs(f.vel) * 0.2, 0, 0.3);
    const pw = ((f.w - 14) / f.n - 6) * (1 + squash);
    const ph = 38 * (1 - squash * 0.5);
    const x = 7 + ((lead(f) + 0.5) * (f.w - 14)) / f.n;
    return [
      rect(7, 7, f.w - 8, 50, 4, { fill: '#111111' }),
      rect(1.5, 1.5, f.w - 9, 50, 4, { fill: W, stroke: '#111111', sw: 3 }),
      rect(clamp(x - pw / 2, 7, f.w - 13 - pw), 26.5 - ph / 2, pw, ph, 2, { fill: '#111111' }),
    ];
  },
  item: (f, i) => ({ ...tab(f, i, 27), x: 7 + ((i + 0.5) * (f.w - 14)) / f.n - 3 }),
};

/** Page dots on a plum strip; the current one is a lime dash that stretches to the next page, then pulls its tail in.
 *  The page number is printed at the end. For <Pager>. */
export const dots: NavLook = {
  h: 44,
  stage: {
    fill: { angle: 145, stops: ['#fdf8ee', '#f6ecda'] },
    draw: (w, h) => [rect(18, 62, w - 36, h - 150, 16, { fill: { angle: 120, stops: ['#3b2b48', '#2a1f36'] } }),
      circle(w / 2, 62 + (h - 150) / 2, 22, { fill: { radial: true, x: 0.35, y: 0.3, stops: ['#f1ffb0', LIME, '#94b51c'] } })],
  },
  draw(f) {
    const at = (i: number) => 26 + i * 34;
    const a = at(lead(f));
    const b = at(trail(f));
    const page = Math.round(lead(f)) + 1;
    return [
      ...bar(0, 2, f.w, 40, 14, { down: true, stops: ['#3b2b48', '#2c2137', '#21182a'] }, 0.3, '#2a1f36'),
      ...range(f.n).map((i) => circle(at(i), 22, 3, { fill: '#8d7a9e' })),
      rect(Math.min(a, b) - 9, 19, Math.abs(a - b) + 18, 6, 3, { fill: LIME }),
      glow(a, 22, 16, LIME, 0.35),
      print(f.w - 16, 27, 13, `${String(page).padStart(2, '0')} / ${String(f.n).padStart(2, '0')}`, '#e9dff2', { anchor: 'end', face: 'mono' }),
    ];
  },
  item: (f, i) => ({ x: 26 + i * 34, y: 22, o: 0, hw: 34 }),
};
