// Menu scenes and looks. A <RadialMenu> look is a scene: it draws the round trigger and the body that opens out of it,
// and `item()` places each option, as navigation looks do (./navs.ts). Here `v` is how open the menu is (0 to 1, past 1
// while the spring settles), `v2` the highlighted option as a share of the list (0 the first, 1 the last) and `n` the
// number of options. A <Select> look draws its button and its open list as two scenes, under real text.
// Every look is an object with fixed colours, so it reads the same on a light or dark page; its `stage` is the screen
// it would be used on.
import { box, circle, clamp, ellipse, group, hump, lerp, line, n2, part, path, poly, polar, range, rect, turn, type Frame, type Paint, type Scene, type Shape, type StageLook } from './scene';
import { glow, shade } from './material';
import type { Ink, Pose } from './navs';

export interface MenuLook extends Scene {
  w: number;
  item: (f: Frame, i: number) => Pose;
  /** Centre of the round trigger. */
  trigger: [number, number];
  ink?: Ink;
  rest?: Ink;
  name?: Ink;
  icon?: number;
  text?: number;
  /** Drag over the open list to move the highlight; letting go picks it. */
  drag?: boolean;
}

const W = '#ffffff';
const K = '#000000';
const RED = ['#ff8a74', '#e8432e', '#a8200f'];
/** The highlighted option, in options. */
const hi = (f: Frame) => f.v2 * Math.max(0, f.n - 1);
const lit = (f: Frame, i: number) => clamp(1 - Math.abs(hi(f) - i));
/** How far option `i` has come out: the options leave one after another. Can pass 1 with the spring. */
const out = (f: Frame, i: number, gap = 0.08) => Math.max(0, (f.v - i * gap) / (1 - (f.n - 1) * gap));
const soft = (x: number, y: number, w: number, h: number, r: number, o: number, color = '#3a2a1a', blur = 7): Shape =>
  group([rect(x, y, w, h, r, { fill: color, o })], { blur });
const rim = (x: number, y: number, w: number, h: number, r: number, o = 0.8): Shape =>
  rect(x + 0.75, y + 0.75, w - 1.5, h - 1.5, Math.max(0, r - 0.75), { stroke: { down: true, stops: [[W, 0, o], [W, 0.4, 0], [K, 1, 0.12]] }, sw: 1.5 });
/** A glossy ball with a highlight. */
const bead = (x: number, y: number, r: number, [a, b, c]: string[]): Shape[] => [
  circle(x, y, r, { fill: { radial: true, x: 0.35, y: 0.28, r: 0.85, stops: [a, b, c] } }),
  ellipse(x - r * 0.32, y - r * 0.45, r * 0.34, r * 0.18, { fill: W, o: 0.6, t: turn(-28, x - r * 0.32, y - r * 0.45) }),
];
/** The round trigger: a red glossy button whose plus turns into a cross as the menu opens, and dips under a finger. */
function plus(f: Frame, x: number, y: number, r: number): Shape[] {
  const k = clamp(f.v);
  const s = r * 0.4;
  const cy = y + 2 * f.press;
  return [
    shade(x, y + r * 0.9, r * 0.95, r * 0.28, 0.35, '#6a1a0a'),
    glow(x, cy, r * 2, RED[1], 0.25 * k),
    circle(x, cy + 2.5, r, { fill: RED[2] }),
    ...bead(x, cy, r, RED),
    group([line(x - s, cy, x + s, cy, W, 3.6), line(x, cy - s, x, cy + s, W, 3.6)], { t: turn(45 * k + 90 * f.press * (1 - k), x, cy) }),
  ];
}

// Stages: the screens a plus menu opens on.
const PAPER: Paint = { angle: 120, stops: ['#fbf7ef', '#f4eee2', '#ebe2d2'] };
/** A lined note page. */
const note = (w: number, h: number): Shape[] => [
  ...range(Math.floor(h / 24)).map((i) => line(0, 20 + i * 24, w, 20 + i * 24, '#b9c9d9', 1, { o: 0.5 })),
  line(34, 0, 34, h, '#e9a3a3', 1.2, { o: 0.6 }),
];
/** A grid of photos. */
const photos = (w: number, h: number): Shape[] => range(12).map((i) => {
  const c = i % 4;
  const r = Math.floor(i / 4);
  const s = (w - 50) / 4;
  return rect(18 + c * (s + 5), 18 + r * (s + 5), s, s, 8, { fill: ['#e6d9c6', '#d8e2d3', '#e9d3cc', '#d3dbe6'][(i + r) % 4] });
}).filter((s) => s.k === 'rect' && s.y + s.h < h - 10);
/** Chat bubbles above a composer. */
const chat = (w: number): Shape[] => [
  rect(18, 22, w * 0.55, 30, 15, { fill: '#e9e2d4' }), rect(w * 0.4, 62, w * 0.6 - 18, 30, 15, { fill: '#f6cfc5' }),
  rect(18, 102, w * 0.42, 30, 15, { fill: '#e9e2d4' }),
];
/** A document with a heading and lines. */
const doc = (w: number, h: number): Shape[] => [
  soft(26, 26, w - 52, h - 40, 12, 0.12),
  rect(22, 18, w - 44, h - 30, 12, { fill: '#fffdf8' }),
  rect(40, 36, w * 0.4, 10, 5, { fill: '#3a2f28', o: 0.7 }),
  ...range(5).map((i) => rect(40, 58 + i * 16, (w - 80) * (i % 2 ? 0.8 : 1), 6, 3, { fill: '#3a2f28', o: 0.18 })),
];

const BALLS = [['#fff3c2', '#f6d06a', '#c99a22'], ['#e3f3dc', '#a9d39a', '#6f9e5f'], ['#ffe0d9', '#f2a898', '#c66a58'], ['#e0ecfa', '#a7c4e6', '#6a8bb6'], ['#eadff7', '#c3aee6', '#8a72b8']];
/** Options burst out of the plus in a ring, one after another, each a glossy pastel ball. For 3 to 6 options. */
export const ring: MenuLook = {
  w: 240, h: 262, trigger: [120, 134], ink: '#3a2c1e', rest: '#3a2c1e', name: '#4a3b2e', icon: 22,
  stage: { fill: PAPER, draw: note },
  draw(f) {
    return [
      ...range(f.n).flatMap((i) => {
        const k = out(f, i);
        if (k <= 0) return [];
        const [x, y] = spot(f, i, k);
        const r = 22 * clamp(k) + 3 * lit(f, i);
        return [
          shade(x, y + r + 2, r * 0.8, 3.5, 0.3 * clamp(k)),
          circle(x, y, r + 5, { stroke: '#3a2c1e', sw: 2, o: lit(f, i) * clamp(k) * 0.7 }),
          ...bead(x, y, r, BALLS[i % BALLS.length]),
        ];
      }),
      ...plus(f, 120, 134, 27),
    ];
  },
  item(f, i) {
    const k = out(f, i);
    const [x, y] = spot(f, i, k);
    return { x, y, s: clamp(k) * (1 + 0.12 * lit(f, i)), o: clamp(k * 3), label: clamp(k * 2 - 1), ly: y + 38, hw: 56 };
  },
};
function spot(f: Frame, i: number, k: number) {
  const [x, y] = polar(120, 134, 80, (i * 360) / Math.max(1, f.n));
  return [lerp(120, x, k), lerp(134, y, k)] as const;
}

/** Where option `i` sits in a grid of two columns, at a position between options for the moving highlight. */
const cellOf = (i: number) => [i % 2, Math.floor(i / 2)] as const;
const gridAt = (p: number, x0: number, y0: number, dx: number, dy: number) => {
  const a = Math.floor(p);
  const [ac, ar] = cellOf(a);
  const [bc, br] = cellOf(a + 1);
  const k = p - a;
  return [x0 + lerp(ac, bc, k) * dx, y0 + lerp(ar, br, k) * dy] as const;
};
const INKY = '#1b1a1c';
/** A drop of black ink spreads from the plus into a soft blob, spitting droplets, and the options surface in it. */
export const drop: MenuLook = {
  w: 280, h: 210, trigger: [36, 172], ink: '#ffffff', rest: '#e9e4dc', icon: 22, text: 14,
  stage: { fill: { angle: 120, stops: ['#f7f3ec', '#efe8dc'] }, draw: photos },
  draw(f) {
    const k = Math.max(0, f.v);
    const cx = lerp(36, 146, clamp(k));
    const cy = lerp(172, 88, clamp(k));
    const blob = poly(range(48).map((i) => {
      const a = (i * 360) / 48;
      const rad = (a * Math.PI) / 180;
      // A soft, uneven outline that wobbles more while it spreads.
      const wob = 1 + 0.05 * Math.sin(rad * 3 + 0.6) + 0.035 * Math.sin(rad * 5 + k * 6) * (1.6 - clamp(k));
      const [x, y] = polar(0, 0, 1, a);
      return [cx + x * 118 * k * wob, cy + y * 74 * k * wob] as [number, number];
    }));
    const [hx, hy] = gridAt(hi(f), 92, 66, 112, 48);
    const show = part(f.v, 0.55, 0.9);
    // Droplets fly off the rim as it spreads, then melt back in.
    const spit = hump(part(k, 0.2, 1));
    return [
      ...(k > 0.01 ? [soft(cx - 110 * k, cy - 50 * k, 220 * k, 140 * k, 60 * k, 0.25, K, 10)] : []),
      group([
        ...(k > 0.01 ? [path(blob, { fill: INKY })] : []),
        ...[[-120, -58, 7], [128, 50, 6], [70, -80, 5], [-60, 78, 5]].map(([dx, dy, r]) => circle(cx + dx * k * (1 + 0.15 * spit), cy + dy * k * (1 + 0.15 * spit), r * clamp(k * 3), { fill: INKY })),
      ], { goo: 3 }),
      ...(k > 0.01 ? [path(blob, { stroke: { down: true, stops: [[W, 0, 0.35], [W, 0.3, 0], [W, 1, 0]] }, sw: 2 })] : []),
      rect(hx - 42, hy - 17, 108, 34, 17, { fill: { down: true, stops: RED }, o: show }),
      rect(hx - 36, hy - 15, 96, 12, 6, { fill: { down: true, stops: [[W, 0, 0.45], [W, 1, 0]] }, o: show }),
      ...plus(f, 36, 172, 24),
    ];
  },
  item(f, i) {
    const [x, y] = gridAt(i, 92, 66, 112, 48);
    const show = part(f.v, 0.55 + i * 0.05, 0.82 + i * 0.05);
    return { x: x - 20, y: y + 6 * (1 - show), on: lit(f, i), o: show, label: 1, lx: x - 4, ly: y + 6 * (1 - show), start: true, hw: 108, bx: x + 10 };
  },
};

/** A black rail pulls out of the plus to one side, the options in a row and a red plate that slides to the one in focus. */
export const pull: MenuLook = {
  w: 300, h: 72, trigger: [268, 34], ink: '#ffffff', rest: '#d8d4cc', icon: 22, drag: true,
  stage: { fill: { angle: 120, stops: ['#f8f4ec', '#efe7da'] }, draw: chat },
  draw(f) {
    const left = lerp(268, 8, clamp(f.v)) - 4 * Math.max(0, f.v - 1);
    const x = 40 + hi(f) * 52;
    const w = 268 - left;
    return [
      ...(w > 1 ? [soft(left + 6, 26, w, 36, 18, 0.35, K, 7),
        rect(left, 8, w + 4, 52, 26, { fill: { down: true, stops: ['#3a3a3e', '#1c1c1f', '#0c0c0e'] } }),
        rim(left, 8, w + 4, 52, 26, 0.35)] : []),
      group([
        rect(x - 23, 13, 46, 42, 14, { fill: { down: true, stops: RED } }),
        rect(x - 19, 15, 38, 14, 7, { fill: { down: true, stops: [[W, 0, 0.45], [W, 1, 0]] } }),
      ], { clip: box(left + 4, 8, Math.max(0, 260 - left), 52, 26), o: part(f.v, 0.4, 0.8) }),
      ...plus(f, 268, 34, 26),
    ];
  },
  item(f, i) {
    const left = lerp(268, 8, clamp(f.v));
    const x = 40 + i * 52;
    return { x, y: 28, on: lit(f, i), o: clamp((x - left - 18) / 16), label: 1, ly: 47, hw: 52 };
  },
};

const ROWH = 42;
/** Turns and scales a point about the trigger, as the card that opens from it. */
function about(x: number, y: number, k: number, deg: number, [ox, oy]: [number, number]): [number, number] {
  const a = (deg * Math.PI) / 180;
  const dx = (x - ox) * k;
  const dy = (y - oy) * k;
  return [ox + dx * Math.cos(a) - dy * Math.sin(a), oy + dx * Math.sin(a) + dy * Math.cos(a)];
}
/** A paper card swings up out of the plus; a salmon band slides along its rows as you drag, and letting go picks. */
export const pick: MenuLook = {
  w: 230, h: 250, trigger: [115, 222], ink: '#ffffff', rest: '#3a2f28', icon: 22, text: 14, drag: true,
  stage: { fill: { angle: 120, stops: ['#f1ebe0', '#e5dccd'] }, draw: doc },
  draw(f) {
    const k = Math.max(0, f.v);
    const deg = -9 * (1 - clamp(k));
    const top = 196 - f.n * ROWH - 12;
    const ch = f.n * ROWH + 12;
    const t = `translate(115 222) rotate(${n2(deg)}) scale(${n2(k)}) translate(-115 -222)`;
    return [
      ...(k > 0.01 ? [group([
        soft(16, top + 14, 198, ch, 16, 0.3, '#4a3520', 10),
        rect(10, top, 210, ch, 16, { fill: { down: true, stops: ['#fffdf8', '#f7f1e6'] } }),
        rect(10.5, top + 0.5, 209, ch - 1, 15.5, { stroke: '#d9cdb8', sw: 1 }),
        rect(16, top + 6 + hi(f) * ROWH, 198, ROWH, 10, { fill: { down: true, stops: ['#f6a08c', '#ec7b64'] } }),
        ...range(f.n - 1).map((i) => line(26, top + 6 + (i + 1) * ROWH, 204, top + 6 + (i + 1) * ROWH, '#e7dccb', 1, { o: 1 - lit(f, i) - lit(f, i + 1) })),
      ], { t })] : []),
      ...plus(f, 115, 222, 24),
    ];
  },
  item(f, i) {
    const k = Math.max(0, f.v);
    const deg = -9 * (1 - clamp(k));
    const y = 196 - f.n * ROWH - 6 + i * ROWH + ROWH / 2;
    const [x, py] = about(44, y, k, deg, [115, 222]);
    const [lx, ly] = about(66, y, k, deg, [115, 222]);
    return { x, y: py, s: k, on: lit(f, i), o: part(f.v, 0.5, 0.95), label: 1, lx, ly, start: true, hw: 198 * k, bx: about(115, y, k, deg, [115, 222])[0] };
  },
};

// <Select>. The button is a scene `FIELD` px tall: `v` how open, `press` the finger. The open list is a scene as tall as
// its rows: `v` how open, `v2` the highlighted row in rows (on a spring), `n` rows, `press` how far the chosen row's
// fill has crossed it (`wipe`), `text` the chosen row's index. Real text and the tick sit on top in the look's colours.
/** Row height of a <Select> list, and the list's padding round its rows, in px. */
export const ROW = 44;
export const PAD = 6;
export const FIELD = 52;
export interface SelectLook {
  /** Share of the opening between one row and the next as they drop in; 0 opens the list in one piece. */
  stagger: number;
  /** Rows are separate keys with a gap under each. */
  keys?: boolean;
  /** The chosen row's fill wipes across it, and the list stays open until it has. */
  wipe?: boolean;
  field: Scene;
  list: (f: Frame) => Shape[];
  /** Text on the button, on the rows, on the highlighted row and on the chosen row. */
  ink: { field: string; row: string; lit: string; picked: string };
  stage: StageLook;
}
/** How far row `i` has dropped in, 0 to 1. */
export const rowIn = (look: SelectLook, v: number, i: number, n: number) =>
  look.stagger ? part(v, i * look.stagger, i * look.stagger + 1 - (n - 1) * look.stagger) : 1;
const rowY = (i: number) => PAD + i * ROW;
const chevron = (f: Frame, color: string): Shape => path('M-6 -3L0 3L6 -3', { stroke: color, sw: 2.4, t: `translate(${n2(f.w - 26)} ${FIELD / 2}) rotate(${n2(180 * clamp(f.v))})` });

/** An ice-blue glass slab: a dark glossy header, and a bright glass bar that slides from row to row. The default. */
export const slide: SelectLook = {
  stagger: 0, ink: { field: '#ffffff', row: '#2b5a70', lit: '#0f3446', picked: '#0f3446' },
  stage: { fill: { angle: 150, stops: ['#f4fafd', '#e0eef6', '#c6deeb'] }, draw: (w, h) => [glow(w * 0.8, h * 0.2, 110, '#ffffff', 0.7)] },
  field: {
    h: FIELD,
    draw: (f) => [
      soft(6, 18, f.w - 12, 36, 14, 0.3, '#14465c', 6),
      rect(0, 2 + f.press * 2, f.w, FIELD - 4, 14, { fill: { down: true, stops: ['#3d7c97', '#1f5a73', '#133e51'] } }),
      rect(6, 4 + f.press * 2, f.w - 12, 14, 7, { fill: { down: true, stops: [[W, 0, 0.35], [W, 1, 0]] } }),
      rim(0, 2 + f.press * 2, f.w, FIELD - 4, 14, 0.5),
      chevron({ ...f, h: FIELD }, '#ffffff'),
    ],
  },
  list(f) {
    const y = rowY(f.v2);
    return [
      soft(8, 14, f.w - 16, f.h - 6, 16, 0.3, '#14465c', 10),
      rect(0, 0, f.w, f.h, 18, { fill: { down: true, stops: ['#d9eef8', '#b3d9ea', '#8ec3dc'] } }),
      rim(0, 0, f.w, f.h, 18, 0.95),
      soft(PAD + 4, y + 8, f.w - 2 * PAD - 8, ROW - 6, 12, 0.3, '#14465c', 4),
      rect(PAD, y + 2, f.w - 2 * PAD, ROW - 4, 12, { fill: { down: true, stops: ['#ffffff', '#e8f6fc', '#bfe2f2'] } }),
      rect(PAD + 6, y + 4, f.w - 2 * PAD - 12, 13, 6.5, { fill: { down: true, stops: [[W, 0, 0.95], [W, 1, 0]] } }),
      rim(PAD, y + 2, f.w - 2 * PAD, ROW - 4, 12, 1),
    ];
  },
};
/** A plum card with a lime pill for a button; the rows drop in one after another and the highlighted one glows lime. */
export const unfold: SelectLook = {
  stagger: 0.12, ink: { field: '#2a1f36', row: '#e9dff2', lit: '#f6ffd0', picked: '#d6f75a' },
  stage: { fill: { angle: 145, stops: ['#fdf8ee', '#f4e9d6'] }, draw: (w, h) => [glow(w * 0.2, h * 0.85, 120, '#ffb3c7', 0.35), glow(w * 0.85, h * 0.2, 110, '#c9b3ff', 0.35)] },
  field: {
    h: FIELD,
    draw: (f) => [
      rect(-6, -4, f.w + 12, FIELD + 8, 22, { fill: { angle: 120, stops: ['#3d2c4b', '#2a1f36'] } }),
      soft(4, 16 + f.press, f.w - 8, 30, 15, 0.45, K, 4),
      rect(2, 4 + f.press * 2, f.w - 4, FIELD - 8, (FIELD - 8) / 2, { fill: { down: true, stops: ['#f1ffb0', '#d6f75a', '#a9c934'] } }),
      rect(12, 6 + f.press * 2, f.w - 24, 12, 6, { fill: { down: true, stops: [[W, 0, 0.6], [W, 1, 0]] } }),
      chevron({ ...f, h: FIELD }, '#2a1f36'),
    ],
  },
  list(f) {
    const y = rowY(f.v2);
    return [
      soft(8, 16, f.w - 16, f.h - 8, 18, 0.35, '#2a1f36', 10),
      rect(0, 0, f.w, f.h, 20, { fill: { angle: 120, stops: ['#3d2c4b', '#2a1f36', '#21182b'] } }),
      rim(0, 0, f.w, f.h, 20, 0.25),
      rect(PAD, y + 2, f.w - 2 * PAD, ROW - 4, (ROW - 4) / 2, { fill: { angle: 0, stops: [['#d6f75a', 0, 0.3], ['#d6f75a', 1, 0.08]] }, stroke: '#d6f75a', sw: 1, o: clamp(f.v) }),
    ];
  },
};
/** Brutal black on white: a hard shadow, and choosing a row wipes it lime from the left while its tick draws in. */
export const wipe: SelectLook = {
  stagger: 0, wipe: true, ink: { field: '#111111', row: '#111111', lit: '#111111', picked: '#111111' },
  stage: {
    fill: '#f7f1df',
    draw: (w, h) => range(Math.ceil(w / 14) * Math.ceil(h / 14)).map((i) => circle((i % Math.ceil(w / 14)) * 14 + 7, Math.floor(i / Math.ceil(w / 14)) * 14 + 7, 1.1, { fill: K, o: 0.08 })),
  },
  field: {
    h: FIELD,
    draw: (f) => [
      rect(6 - 3 * f.press, 6 - 3 * f.press, f.w - 6, FIELD - 6, 3, { fill: '#111111' }),
      rect(1.5 + 3 * f.press, 1.5 + 3 * f.press, f.w - 9, FIELD - 9, 3, { fill: W, stroke: '#111111', sw: 3 }),
      chevron({ ...f, h: FIELD, w: f.w - 4 }, '#111111'),
    ],
  },
  list(f) {
    const at = Number(f.text);
    const y = rowY(at);
    return [
      rect(6, 6, f.w - 6, f.h - 6, 3, { fill: '#111111' }),
      rect(1.5, 1.5, f.w - 9, f.h - 9, 3, { fill: W, stroke: '#111111', sw: 3 }),
      ...range(f.n - 1).map((i) => line(PAD, rowY(i + 1), f.w - PAD - 6, rowY(i + 1), '#111111', 1.5)),
      rect(PAD, rowY(f.v2) + 3, f.w - 2 * PAD - 6, ROW - 6, 2, { stroke: '#111111', sw: 2 }),
      rect(PAD, y + 2, (f.w - 2 * PAD - 6) * clamp(f.press), ROW - 4, 2, { fill: '#d6f75a' }),
    ];
  },
};
/** Soft grey keys in a moulded tray; the highlighted key is pressed in and its shadows shorten. */
export const sink: SelectLook = {
  stagger: 0.06, keys: true, ink: { field: '#2d2f2a', row: '#4a4d45', lit: '#24261f', picked: '#24261f' },
  stage: { fill: { angle: 145, stops: ['#eceee8', '#dfe0da', '#d1d3cc'] } },
  field: {
    h: FIELD,
    draw: (f) => [
      soft(4 + 4 * (1 - f.press), 8 + 4 * (1 - f.press), f.w - 8, FIELD - 12, 14, 0.25 * (1 - f.press) + 0.05, '#4a4d44', 6),
      group([rect(-2, -2, f.w - 6, FIELD - 10, 14, { fill: W })], { blur: 4, o: 0.9 * (1 - f.press) }),
      rect(0, 2, f.w, FIELD - 8, 14, { fill: { down: true, stops: f.press > 0.5 ? ['#dcded7', '#e8e9e3'] : ['#f6f7f3', '#e3e4de'] } }),
      rim(0, 2, f.w, FIELD - 8, 14, 0.9),
      chevron({ ...f, h: FIELD }, '#4a4d45'),
    ],
  },
  list(f) {
    return [
      rect(0, 0, f.w, f.h, 18, { fill: { down: true, stops: ['#c9cbc3', '#e4e5df'] } }),
      rect(1, 1, f.w - 2, f.h - 2, 17, { stroke: { down: true, stops: [[K, 0, 0.12], [W, 1, 0.9]] }, sw: 2 }),
      ...range(f.n).flatMap((i) => {
        const k = clamp(1 - Math.abs(f.v2 - i));
        const y = rowY(i) + 2 * k;
        const up = 1 - k;
        const o = clamp(f.v * 1.5);
        return [
          soft(PAD + 2 + 2 * up, y + 3 + 3 * up, f.w - 2 * PAD - 2, ROW - 8, 12, (0.28 * up + 0.04) * o, '#4a4d44', 3 + 2 * up),
          rect(PAD, y, f.w - 2 * PAD, ROW - 6, 12, { fill: { down: true, stops: k > 0.5 ? ['#d6d8d1', '#e3e4de'] : ['#f6f7f3', '#e5e6e0'] }, o }),
          rim(PAD, y, f.w - 2 * PAD, ROW - 6, 12, 0.9 * up * o),
        ];
      }),
    ];
  },
};
