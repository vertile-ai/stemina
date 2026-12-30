// Notices: the maths the notice components share on both platforms (../web/motion/Notice.tsx, ../native/motion/Notice.tsx)
// and the small pictures drawn inside them. Each picture takes the component's progress as `v`, 0 to 1.
import { useEffect, useRef, useState } from 'react';
import { circle, clamp, dotGrid, easeBack, easeOut, ellipse, group, hump, label, lerp, line, n2, part, path, rand, range, rays, rect, scaleAt, tick, turn, type Scene, type Shape, type StageLook } from './scene';
import { glow, ripple, shade } from './material';

/** How long a notice stays before it leaves by itself. Hover, focus or a finger on it pauses the count. */
export const NOTICE_MS = 5000;
/** A receipt stays a little longer: it carries an Undo. */
export const RECEIPT_MS = 6000;
/** A card dragged this far sideways is thrown away. */
export const SWIPE_PX = 80;

/** Runs `done` after `ms`, counting only while not `paused`; starts again when `key` changes. No `key`, no count. */
export function useCountdown(key: unknown, ms: number, paused: boolean, done: () => void) {
  const left = useRef(ms);
  const latest = useRef(done);
  latest.current = done;
  useEffect(() => { left.current = ms; }, [key, ms]);
  useEffect(() => {
    if (paused || !key) return;
    const start = Date.now();
    const id = setTimeout(() => latest.current(), left.current);
    return () => { clearTimeout(id); left.current = Math.max(0, left.current - (Date.now() - start)); };
  }, [key, paused]);
}

/** Where card `i` of a stack sits (0 is the newest, in front); `i` may be between two layers while a card sinks. Closed,
 *  the older cards peek out below it, smaller and darker; open, they fan into a list `gap` px apart. `h` is a card's
 *  height. */
export function stackPose(i: number, open: number, h: number, gap = 8) {
  const closed = { y: i * 16, s: 1 - i * 0.07, o: clamp(3 - i), dim: Math.min(3, i) * 0.09 };
  return { y: lerp(closed.y, i * (h + gap), open), s: lerp(closed.s, 1, open), o: lerp(closed.o, 1, open), dim: lerp(closed.dim, 0, open) };
}
/** The cards just removed from `items`, each with its last place, kept for `ms` so they can slide away. It answers in the
 *  same render as the removal: drawn under the same key, a card goes on from where the finger left it. */
export function useLeaving<T extends { id: string }>(items: T[], ms: number) {
  const [gone, setGone] = useState<{ item: T; at: number }[]>([]);
  const [last, setLast] = useState(items);
  if (last !== items) {
    const ids = new Set(items.map((i) => i.id));
    const removed = last.map((item, at) => ({ item, at })).filter(({ item }) => !ids.has(item.id));
    setLast(items);
    if (removed.length || gone.some((g) => ids.has(g.item.id))) setGone([...gone.filter((g) => !ids.has(g.item.id)), ...removed]);
  }
  useEffect(() => {
    if (gone.length) setTimeout(() => setGone((g) => g.filter((x) => !gone.includes(x))), ms);
  }, [gone, ms]);
  return gone;
}
/** How tall a stack of `n` cards is, `n` and `open` both on their way between two values. */
export const stackHeight = (n: number, open: number, h: number, gap = 8) =>
  Math.max(0, n < 1 ? n * h : lerp(h + Math.min(2, n - 1) * 16, n * (h + gap) - gap, open));

const W = '#ffffff';
const K = '#000000';
const soft = (x: number, y: number, w: number, h: number, r: number, o: number, color = '#2a2018', blur = 7): Shape =>
  group([rect(x, y, w, h, r, { fill: color, o })], { blur });
const rim = (x: number, y: number, w: number, h: number, r: number, o = 0.85): Shape =>
  rect(x + 0.75, y + 0.75, w - 1.5, h - 1.5, Math.max(0, r - 0.75), { stroke: { down: true, stops: [[W, 0, o], [W, 0.4, 0], [K, 1, 0.1]] }, sw: 1.5 });
const gloss = (x: number, y: number, r: number, stops: string[]): Shape[] => [
  circle(x, y, r, { fill: { radial: true, x: 0.35, y: 0.28, r: 0.85, stops } }),
  ellipse(x - r * 0.3, y - r * 0.45, r * 0.36, r * 0.18, { fill: W, o: 0.55, t: turn(-28, x - r * 0.3, y - r * 0.45) }),
];
const GREEN = ['#a6f0b8', '#2fb45a', '#13702f'];
const ICE = ['#ffffff', '#9fd3ec', '#3a8fb8'];
const AMBER = ['#ffe6a0', '#f4b02a', '#b8700a'];
const STAMP = '#d8432e';

/** A glossy green ball pops and a tick draws itself in. For "Saved", and as a notice's icon. */
export const saved: Scene = {
  w: 40, h: 40, bleed: 10,
  draw(f) {
    const pop = 1 + hump(part(f.v, 0, 0.5)) * 0.18;
    return [
      shade(20, 37, 13, 3, 0.3),
      group([...gloss(20, 20, 16, GREEN), tick(20, 21, 17, W, part(f.v, 0.25, 0.85))], { t: scaleAt(20, 20, pop) }),
      ...rays(20, 20, 18, part(f.v, 0.3, 0.9), GREEN[1], 8, 2.5),
    ];
  },
};

/** A strip of ice-blue glass: its round badge pops as the tick draws itself in and a ring of light runs out of it. The
 *  title is `f.text`. For a short confirmation ("Settings saved"). */
export const toast: Scene = {
  w: 296, h: 84, bleed: 14,
  draw(f) {
    const pop = 1 + hump(part(f.v, 0.1, 0.55)) * 0.16;
    return [
      soft(12, 34, 272, 48, 22, 0.25, '#1a4e66', 10),
      rect(0, 4, 296, 72, 24, { fill: { down: true, stops: ['#ffffff', '#e6f3fa', '#c3e0ee'] } }),
      rect(10, 7, 276, 22, 11, { fill: { down: true, stops: [[W, 0, 0.9], [W, 1, 0]] } }),
      rim(0, 4, 296, 72, 24, 1),
      ripple(44, 40, 22, 44, part(f.v, 0.45, 1), '#3a8fb8', 3),
      group([circle(44, 43, 22, { fill: '#2f7ea6' }), ...gloss(44, 40, 22, ICE), tick(44, 41, 22, '#0f3446', part(f.v, 0.2, 0.75))], { t: scaleAt(44, 40, pop) }),
      label(80, 37, 16, f.text, '#123e52', { anchor: 'start' }),
      label(80, 56, 12, 'Just now', '#4f7486', { anchor: 'start' }),
    ];
  },
};

/** A glossy badge whose "!" turns over into a tick once the choice is confirmed. For confirm dialogs. */
export const mark: Scene = {
  w: 48, h: 48, bleed: 8,
  draw(f) {
    // The badge squeezes flat halfway, so the sign swaps while it is edge-on, like a coin turning over.
    const flip = Math.abs(Math.cos(clamp(f.v) * Math.PI));
    const done = f.v > 0.5;
    return [
      shade(24, 45, 16, 3.5, 0.3),
      group([
        circle(24, 26.5, 19, { fill: done ? GREEN[2] : AMBER[2] }),
        ...gloss(24, 24, 19, done ? GREEN : AMBER),
        ...(done ? [tick(24, 25, 20, W, 1)] : [line(24, 14, 24, 26, W, 5), circle(24, 33, 3, { fill: W })]),
      ], { t: scaleAt(24, 24, Math.max(0.06, flip), 1) }),
    ];
  },
};

/** A red ink stamp with a tick lands on the paper with a thump and settles at a slant. For a receipt. */
export const stamp: Scene = {
  w: 56, h: 56, bleed: 16,
  draw(f) {
    const k = part(f.v, 0, 0.55);
    const s = lerp(1.9, 1, easeBack(k));
    return f.v <= 0 ? [] : [
      group([
        circle(28, 28, 22, { stroke: STAMP, sw: 3.5 }),
        circle(28, 28, 16, { stroke: STAMP, sw: 2, dash: '4 4' }),
        tick(28, 28, 20, STAMP, part(f.v, 0.35, 0.8)),
        // Worn spots where the ink did not take.
        ...range(6).map((i) => circle(10 + rand(i, 3) * 36, 10 + rand(i, 7) * 36, 1 + rand(i, 9) * 1.4, { fill: '#fffaf0', o: 0.8 })),
      ], { t: `${scaleAt(28, 28, s)} ${turn(-14, 28, 28)}`, o: clamp(k * 3) * 0.9 }),
      ...rays(28, 28, 24, part(f.v, 0.45, 1), STAMP, 8, 2.5),
    ];
  },
};

const VIOLET = ['#d9ccff', '#7c5cff', '#4126b8'];
/** Notices leave a glossy inbox along their own arcs and land as paper cards on a timeline, oldest first; the cards stay.
 *  `f.text` holds the cards' titles split by "|". For filing several notices at once. */
export const orbit: Scene = {
  h: 168, bleed: 8,
  draw(f) {
    const titles = f.text ? f.text.split('|') : [];
    const sx = 44;
    const sy = 84;
    const cx = Math.max(118, f.w * 0.36);
    const cw = f.w - cx - 4;
    return [
      line(cx - 14, 20, cx - 14, 150, '#c9c0e6', 2, { dash: '3 5' }),
      ...titles.flatMap((t, i) => {
        const cy = 28 + i * 52;
        // Each notice starts a little after the one before and travels its own higher or lower arc.
        const from = (i * 0.3) / Math.max(1, titles.length - 1);
        const k = easeOut(part(f.v, from, from + 0.5));
        const lift = [-70, -30, 40][i % 3];
        const x = (1 - k) ** 2 * sx + 2 * (1 - k) * k * ((sx + cx) / 2) + k * k * (cx - 14);
        const y = (1 - k) ** 2 * sy + 2 * (1 - k) * k * (sy + lift) + k * k * cy;
        const land = part(f.v, from + 0.45, from + 0.7);
        return [
          group([
            soft(cx + 4, cy - 8, cw - 8, 32, 10, 0.25, '#2b2540', 6),
            rect(cx, cy - 20, cw, 40, 10, { fill: { down: true, stops: ['#ffffff', '#f7f5fd'] } }),
            rect(cx, cy - 20, 5, 40, 2.5, { fill: VIOLET[1] }),
            rim(cx, cy - 20, cw, 40, 10, 1),
            label(cx + 16, cy + 5, 14, t, '#2b2540', { anchor: 'start' }),
            label(cx + cw - 12, cy + 5, 11, ['5 min', '2 min', 'now'][i % 3], '#8a83a6', { anchor: 'end' }),
          ], { o: land, t: `translate(${n2((1 - land) * -16)} 0)` }),
          ...gloss(cx - 14, cy, 5 * land, VIOLET),
          ...(k > 0 && k < 1 ? [glow(x, y, 16, VIOLET[1], 0.5), ...gloss(x, y, 7, VIOLET)] : []),
        ];
      }),
      shade(sx, sy + 34, 26, 5, 0.3, '#2b2540'),
      glow(sx, sy, 60, VIOLET[1], 0.25 * hump(part(f.v, 0, 0.6))),
      group([
        circle(sx, sy + 3, 30, { fill: VIOLET[2] }),
        ...gloss(sx, sy, 30, VIOLET),
        // An inbox tray with an arrow out of it.
        path(`M${sx - 13} ${sy + 2}v8h26v-8h-7l-3 4h-6l-3-4z`, { stroke: W, sw: 2.6 }),
        path(`M${sx} ${sy - 2}v-12M${sx - 5} ${sy - 9}l5-5 5 5`, { stroke: W, sw: 2.6 }),
      ], { t: scaleAt(sx, sy, 1 + hump(part(f.v, 0, 0.3)) * 0.1) }),
    ];
  },
};

// The notices' bodies, drawn behind their real text on both platforms: a function of the body's size in px.
/** A body `w` by `h` as a scene, with room round it for its shadow. */
export const surface = (w: number, h: number, draw: (w: number, h: number) => Shape[]): Scene =>
  ({ w: Math.max(1, w), h: Math.max(1, h), bleed: 30, draw: () => (w > 1 && h > 1 ? draw(w, h) : []) });
/** A paper card: a soft shadow, warm paper lit from above, a fine outline and light along its top edge. `dim` darkens it,
 *  for a card that has sunk behind newer ones. */
export const paper = (w: number, h: number, dim = 0, r = 16): Shape[] => [
  soft(8, h * 0.4, w - 16, h * 0.7, r, 0.3, '#4a3416', 10),
  soft(1, 2, w - 2, h, r, 0.14, '#4a3416', 1.5),
  rect(0, 0, w, h, r, { fill: { down: true, stops: ['#fffdf8', '#f8f1e3', '#efe4cf'] } }),
  rect(0.5, 0.5, w - 1, h - 1, r - 0.5, { stroke: '#dccdae', sw: 1 }),
  rim(1.5, 1.5, w - 3, h - 3, r - 1.5, 1),
  rect(0, 0, w, h, r, { fill: '#2a1d0c', o: dim }),
];
const PINE = ['#4a7a60', '#21402f', '#12261a'];
/** The island: glossy dark pine, a band of light across its top and a lit rim. */
export const island = (w: number, h: number): Shape[] => {
  const r = Math.min(24, h / 2);
  return [
    soft(10, h * 0.45, w - 20, h * 0.55 + 5, r, 0.42, '#0a1e14', 12),
    rect(0, 0, w, h, r, { fill: { down: true, stops: [[PINE[0], 0], [PINE[1], Math.min(0.5, 30 / h)], [PINE[2], 1]] } }),
    rect(10, 2, w - 20, Math.min(20, h * 0.42), Math.min(r, 10), { fill: { down: true, stops: [[W, 0, 0.32], [W, 1, 0]] } }),
    rim(0, 0, w, h, r, 0.45),
  ];
};
/** A pill in the island's material, lighter: its button. */
export const islandKey = (w: number, h: number): Shape[] => [
  soft(4, h * 0.5, w - 8, h * 0.6, h / 2, 0.45, '#04120a', 4),
  rect(0, 0, w, h, h / 2, { fill: { down: true, stops: ['#8fe9bb', '#3cbf80', '#1f8556'] } }),
  rect(6, 2, w - 12, h * 0.42, h / 4, { fill: { down: true, stops: [[W, 0, 0.6], [W, 1, 0]] } }),
  rim(0, 0, w, h, h / 2, 0.7),
];
/** A receipt: paper torn along its left edge, a perforation inside it, a full outline and a shadow. */
export const receipt = (w: number, h: number): Shape[] => {
  const teeth = Math.max(2, Math.round(h / 10));
  let d = `M${w - 12} 0Q${w} 0 ${w} 12V${h - 12}Q${w} ${h} ${w - 12} ${h}H8`;
  for (let i = teeth; i > 0; i--) d += `L${i % 2 ? 2 : 8} ${n2((h * (i - 1)) / teeth)}`;
  d += 'Z';
  return [
    group([path(d, { fill: '#4a3416', o: 0.35, t: 'translate(3 7)' })], { blur: 7 }),
    path(d, { fill: { angle: 0, stops: ['#fffaf0', '#fbf5e6', '#f4ead3'] }, stroke: '#d4c29e', sw: 1 }),
    ...range(Math.floor(h / 8)).map((i) => circle(18, 6 + i * 8, 1.4, { fill: '#cdb88f' })),
  ];
};
/** A cold glass slab for a dialog: a soft blue shadow, a pane from white to ice and a bright rim. */
export const ice = (w: number, h: number, r = 24): Shape[] => [
  soft(16, h * 0.3, w - 32, h * 0.7 + 4, r, 0.35, '#14465c', 10),
  rect(0, 0, w, h, r, { fill: { down: true, stops: ['#ffffff', '#e4f3fa', '#c4e2f0'] } }),
  rect(12, 3, w - 24, Math.min(40, h * 0.25), r * 0.7, { fill: { down: true, stops: [[W, 0, 0.9], [W, 1, 0]] } }),
  rect(r * 0.7, h - 3, w - r * 1.4, 2, 1, { fill: '#7fb6d2', o: 0.4 }),
  rim(0, 0, w, h, r, 1),
];

const BADGES = { saved: GREEN, comment: ['#cfe4ff', '#3d86f0', '#1a4fb0'], warning: AMBER } as const;
/** A notice's glossy badge, its colour and sign by kind (`f.text`: saved, comment or warning). It pops as `v` goes
 *  0 to 1; pass 1 for a badge at rest. */
export const badge: Scene = {
  w: 40, h: 40, bleed: 6,
  draw(f) {
    const kind = (f.text in BADGES ? f.text : 'saved') as keyof typeof BADGES;
    const pop = 1 + hump(part(f.v, 0, 0.6)) * 0.2;
    const sign = kind === 'saved' ? [tick(20, 21, 16, W, part(f.v, 0.3, 0.9))]
      : kind === 'comment' ? [path('M12 14h16a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3h-8l-5 4v-4h-3a3 3 0 0 1-3-3v-7a3 3 0 0 1 3-3z', { fill: W })]
        : [line(20, 12, 20, 23, W, 4.5), circle(20, 29, 2.6, { fill: W })];
    return [shade(20, 37, 12, 3, 0.3), group([circle(20, 22, 16, { fill: BADGES[kind][2] }), ...gloss(20, 20, 16, [...BADGES[kind]]), ...sign], { t: scaleAt(20, 20, pop) })];
  },
};
/** A file's small thumbnail: a page with a folded corner, coloured and marked by its type (`f.text`, the file name). */
export const thumb: Scene = {
  w: 40, h: 50, bleed: 6,
  draw(f) {
    const pdf = f.text.toLowerCase().endsWith('.pdf');
    const tint = pdf ? ['#ff9a8a', '#e4483a'] : ['#ffd08a', '#f08a2c'];
    return [
      shade(20, 49, 16, 3, 0.35),
      path('M4 2h22l10 10v34a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z', { fill: { down: true, stops: ['#ffffff', '#eef0f2'] }, stroke: '#c9ced6', sw: 1 }),
      path('M26 2v8a2 2 0 0 0 2 2h8', { fill: '#dde1e7', stroke: '#c9ced6', sw: 1 }),
      rect(6, 16, 26, 22, 4, { fill: { down: true, stops: tint } }),
      ...(pdf ? [label(19, 31, 9, 'PDF', W, { face: 'mono' })]
        : [circle(13, 22, 2.5, { fill: W, o: 0.9 }), path('M8 36L16 27L21 32L25 28L31 36Z', { fill: W, o: 0.85 })]),
    ];
  },
};

// Stages: the screens these notices arrive on.
const rowsOn = (w: number, top: number, n: number, card: string, ink: string): Shape[] => range(n).flatMap((i) => [
  rect(18, top + i * 38, w - 36, 30, 10, { fill: card }), rect(30, top + i * 38 + 11, (w - 60) * (0.55 - i * 0.1), 8, 4, { fill: ink, o: 0.3 }),
]);
const dotted = (w: number, h: number, o = 0.08) => dotGrid(w, h, 14, 1.1, K, o);
export const stages: Record<'island' | 'stack' | 'receipt' | 'filed' | 'toast' | 'dialog' | 'sheet', StageLook> = {
  /** A workspace page with its top bar, for the island that drops from it. */
  island: { fill: { angle: 150, stops: ['#fbf8f1', '#f1ebdf'] }, draw: (w, h) => [rect(0, 0, w, 20, 0, { fill: '#ffffff', o: 0.8 }), line(0, 20, w, 20, '#e2d9c8', 1)] },
  /** A warm desk with a list on it. */
  stack: { fill: { radial: true, x: 0.5, y: 0.2, r: 1, stops: ['#f8f1e4', '#eee3cf', '#e0d2b8'] } },
  /** A cream poster wall with a print of dots. */
  receipt: { fill: '#f7f1df', draw: (w, h) => dotted(w, h) },
  /** A lavender board. */
  filed: { fill: { angle: 150, stops: ['#f6f3ff', '#e9e4fb', '#dcd4f6'] }, draw: (w, h) => dotted(w, h, 0.05) },
  /** A cold white panel. */
  toast: { fill: { angle: 150, stops: ['#f6fbfe', '#e3f0f7', '#cde3ee'] }, draw: (w, h) => [glow(w * 0.2, h * 0.2, 120, '#ffffff', 0.8)] },
  /** A page under a cold glass dialog: rows above and below, and a clear middle for the button that opens it. */
  dialog: { fill: { angle: 150, stops: ['#eef6fb', '#d8e9f3'] }, draw: (w, h) => [...rowsOn(w, 22, Math.max(0, Math.floor((h / 2 - 60) / 38)), '#ffffff', '#123e52'), ...rowsOn(w, h / 2 + 40, Math.max(0, Math.floor((h / 2 - 50) / 38)), '#ffffff', '#123e52')] },
  /** A dark room round a phone whose page steps back. */
  sheet: { fill: { radial: true, x: 0.5, y: 0.3, r: 1, stops: ['#2a2d38', '#15171e', '#0a0b0f'] }, dark: true },
};
