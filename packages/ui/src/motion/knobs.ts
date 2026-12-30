// Knob scenes, for <Knob look={…}> on both platforms. Each is an object with its own material and place (`stage`), drawn at
// its natural size around `centre`; the value turns it through `sweep` degrees, centred on straight up. Dragging past an end
// bends it a little further (`f.over`), and reaching the top plays a finishing moment (`end`). Objects keep their colours in every look, so they read the same on a light or dark page.
import { heat } from './colors';
import { ball, BRASS, brushed, glass, glow, GOLD, INK, lit, recess, ripple, round, screw, shade, slab, STEEL, tone, WOOD, type Tone } from './material';
import { arc, box, circle, clamp, disc, easeBack, ellipse, group, hump, label, lerp, line, mix, move, n2, part, path, polar, poly, rand, range, rect, scaleAt, star, tick, turn, type Frame, type Scene, type Shape } from './scene';

export interface KnobLook extends Scene {
  w: number;
  /** The knob's middle, for turning by dragging around it. Default: the middle of the scene. */
  centre?: [number, number];
  /** Degrees from min to max. Default 270. */
  sweep?: number;
  /** The scene shows the value, so the label row shows only the label. */
  showsValue?: boolean;
}
/** How far a drag turns a knob, as a share of its range. (px, py) is the pointer from the knob's middle and (mx, my) its
 *  move since the last event, in screen px; `k` is screen px per scene unit and `turned` the change in angle. Going around
 *  turns it by the angle; moving up turns it up where the angle says little: near the middle, or towards or away from it. */
export function turnBy(px: number, py: number, mx: number, my: number, k: number, turned: number, sweep = 270) {
  const dist = Math.hypot(px, py);
  const around = clamp((dist / k - 16) / 24);
  const radial = Math.abs(mx * px + my * py) / Math.max(0.001, Math.hypot(mx, my) * dist);
  return (around * turned) / sweep + ((1 - around * (1 - radial)) * -my) / 160;
}

/** The value and its unit apart ("24 °C" → "24", "°C"), to set them in two sizes. */
const parts = (f: Frame) => { const [num, unit = ''] = f.text.split(' '); return { num, unit }; };
/** The knob's angle for the value; 0 is straight up. */
/** The finishing moment at the top of the range: 0 below it, then 0 to 1 once as the knob gets there (`f.v2`), then 1. */
const end = (f: Frame) => (f.v > 0.995 ? (f.v2 > 0 && f.v2 < 1 ? f.v2 : 1) : 0);
const angle = (f: Frame, sweep = 270) => (clamp(f.v, -0.1, 1.1) - 0.5) * sweep + f.over * 14;
const pt = (p: [number, number]) => `${n2(p[0])} ${n2(p[1])}`;
/** A slice of a disc from `a` to `b` degrees. */
const wedge = (x: number, y: number, r: number, a: number, b: number) => `M${n2(x)} ${n2(y)}L${pt(polar(x, y, r, a))}A${r} ${r} 0 0 1 ${pt(polar(x, y, r, b))}Z`;
/** Ticks around an arc, `n` gaps from -sweep/2 to +sweep/2. `color(i)` colours each. */
const ticks = (x: number, y: number, r1: number, r2: number, n: number, sweep: number, color: (i: number) => string, sw = 3, from = -sweep / 2): Shape[] =>
  range(n + 1).map((i) => {
    const a = from + (i * sweep) / n;
    return line(...polar(x, y, r1, a), ...polar(x, y, r2, a), color(i), sw);
  });
/** A gear: `teeth` flat teeth between radius `inner` and `outer`. Also the knurled edge of a knob. */
const cog = (x: number, y: number, teeth: number, outer: number, inner: number, deg: number) =>
  poly(range(teeth).flatMap((i) => {
    const a = deg + (i * 360) / teeth;
    const w = 360 / teeth / 4;
    return [polar(x, y, inner, a - w * 1.2), polar(x, y, outer, a - w * 0.7), polar(x, y, outer, a + w * 0.7), polar(x, y, inner, a + w * 1.2)];
  }));
/** A face of spun metal: rings of grain, and light caught in two opposite slices. The light stays put as the knob turns. */
function spun(x: number, y: number, r: number, t: Tone): Shape[] {
  return [
    circle(x, y, r, { fill: { radial: true, stops: [[t[0], 0], [t[1], 0.72], [t[2], 1]] } }),
    group([group([
      ...[45, 225].map((a) => path(wedge(x, y, r, a - 32, a + 32), { fill: t[2], o: 0.55 })),
      ...[-45, 135].map((a) => path(wedge(x, y, r, a - 20, a + 20), { fill: '#ffffff', o: 0.9 })),
    ], { blur: r * 0.1 })], { clip: disc(x, y, r) }),
    ...range(5).map((i) => circle(x, y, r * (0.22 + i * 0.16), { stroke: '#ffffff', sw: 0.6, o: 0.2 })),
    circle(x, y, r - 0.7, { stroke: { angle: 55, stops: [['#ffffff', 0, 0.95], ['#ffffff', 0.5, 0.1], ['#000000', 1, 0.35]] }, sw: 1.4 }),
  ];
}
/** A soft raised shape on a soft wall: dark shade to the lower right, light to the upper left. `lift` 0 is pressed flat. */
const relief = (x: number, y: number, r: number, lift: number, dark = '#8d97a8'): Shape[] => [
  group([circle(x + 7 * lift, y + 9 * lift, r, { fill: dark, o: 0.55 })], { blur: 9 * lift + 2 }),
  group([circle(x - 6 * lift, y - 6 * lift, r, { fill: '#ffffff' })], { blur: 7 * lift + 2 }),
];
/** Big lettering with a soft glow of its own colour, as on a lit display. */
const lettering = (x: number, y: number, size: number, text: string, color: string, look: Parameters<typeof label>[5] = {}): Shape[] => [
  group([label(x, y, size, text, color, look)], { blur: size * 0.18, o: 0.7 }),
  label(x, y, size, text, color, look),
];
/** Thin stripes across a stage, for a printed or sunlit wall. */
const stripes = (w: number, h: number, color: string, o: number, gap = 26): Shape[] =>
  range((w + h) / gap).map((i) => line(i * gap - h, h + 10, i * gap + 10, -10, color, gap * 0.38, { o }));

/** Soft plastic set into a soft wall, 25 ticks that turn green to the value and the number in the middle. For volume and
 *  any 0 to 100. The default. */
export const dial: KnobLook = {
  w: 220, h: 200, showsValue: true,
  stage: { fill: { angle: 70, stops: ['#efefeb', '#e4e4df', '#d9d9d3'] } },
  draw(f) {
    const [X, Y] = [110, 100];
    const deg = angle(f);
    const lift = 1 - f.press * 0.6;
    const full = end(f) < 1 ? hump(end(f)) : end(f) * 0.4;
    return [
      // The well: darker where the wall overhangs it, lit along its lower lip.
      circle(X, Y, 88, { fill: { down: true, stops: ['#cdcdc6', '#eeeeea', '#fbfbf8'] } }),
      circle(X, Y, 86, { fill: { down: true, stops: ['#d6d6d0', '#e9e9e5'] } }),
      group([circle(X, Y + 5, 80, { stroke: '#9a9b92', sw: 8, o: 0.35 })], { blur: 5 }),
      ...ticks(X, Y, 70, 79, 24, 270, (i) => (i / 24 <= clamp(f.v) + 0.004 ? '#376653' : '#b3b4ab'), 2.6),
      group([path(arc(X, Y, 74.5, -135, 135), { stroke: '#4f9a78', sw: 12 })], { blur: 6, o: full }),
      ...relief(X, Y, 56, lift, '#9b9d93'),
      circle(X, Y, 56, { fill: { angle: 50, stops: ['#fbfbf9', '#ecece8', '#d7d7d1'] } }),
      circle(X, Y, 55.3, { stroke: { angle: 50, stops: [['#ffffff', 0, 1], ['#ffffff', 0.5, 0], ['#a8a99f', 1, 0.6]] }, sw: 1.4 }),
      line(...polar(X, Y, 40, deg), ...polar(X, Y, 50, deg), '#2f443b', 4),
      label(X, Y + 10, 30, f.text.replace(' ', ''), '#2f443b'),
    ];
  },
};

/** Ice-blue glass around a silver-blue knob, a fixed scale and the number in its middle. For an intensity. */
export const ice: KnobLook = {
  w: 220, h: 206, showsValue: true, bleed: 10,
  stage: { fill: { radial: true, x: 0.4, y: 0.3, r: 0.9, stops: ['#f8fcff', '#e8f3fa', '#d3e7f3'] } },
  draw(f) {
    const [X, Y] = [110, 98];
    const deg = angle(f);
    const k = 1 - f.press * 0.03;
    return [
      shade(X, 196, 96, 12, 0.35, '#1d5a78'),
      ...slab(14, 6, 192, 184, 36, ['#c9eefb', '#7ec8e6', '#3a88ad'], 9),
      rect(22, 12, 176, 70, 30, { fill: { down: true, stops: [['#ffffff', 0, 0.55], ['#ffffff', 1, 0]] } }),
      ...ticks(X, Y, 70, 80, 30, 270, (i) => (i / 30 <= clamp(f.v) + 0.004 ? '#0f3a4e' : '#2f7aa0'), 2.6),
      group([
        shade(X + 4, Y + 10, 62, 60, 0.45, '#0b3650'),
        circle(X, Y, 61, { fill: { angle: 60, stops: ['#e6f6ff', '#5f9fc2', '#245a7c'] } }),
        ...spun(X, Y, 54, ['#ffffff', '#b9def2', '#5c98bb']),
        line(...polar(X, Y, 38, deg), ...polar(X, Y, 49, deg), '#123e52', 4),
        label(X + 0.8, Y + 12.5, 32, parts(f).num, '#ffffff', { o: 0.6 }),
        label(X, Y + 11.5, 32, parts(f).num, '#123e52'),
      ], { t: scaleAt(X, Y, k) }),
    ];
  },
};

/** A black knob with a gold knurled edge, notched at every step; a gold light runs round and drops into the nearest notch.
 *  For a few levels. */
export const detent: KnobLook = {
  w: 240, h: 200, showsValue: true, sound: 'click', bleed: 16,
  stage: { dark: true, fill: { radial: true, x: 0.5, y: 0.45, r: 0.75, stops: ['#2a3247', '#151a26', '#0a0d14'] } },
  draw(f) {
    const [X, Y] = [120, 100];
    const n = clamp(Math.round(f.n) || 10, 2, 16);
    const deg = angle(f);
    // 1 when the light sits in a notch, so it swells as it clicks in.
    const seated = clamp(1 - Math.abs(f.v * n - Math.round(f.v * n)) * 5);
    const [bx, by] = polar(X, Y, 88, deg);
    const on = f.v > 0.005 ? 1 : 0;
    return [
      shade(X, Y + 84, 90, 14, 0.7),
      circle(X, Y, 95, { fill: { angle: 80, stops: ['#454d61', '#1a1e29', '#0d1017'] } }),
      circle(X, Y, 94, { stroke: { angle: 70, stops: [['#ffffff', 0, 0.35], ['#ffffff', 1, 0]] }, sw: 1 }),
      circle(X, Y, 81, { fill: '#06080c' }),
      ...range(n + 1).map((i) => { const a = -135 + (i * 270) / n; return circle(...polar(X, Y, 88, a), 2, { fill: a <= deg + 0.5 ? GOLD[0] : '#475066' }); }),
      group([path(arc(X, Y, 88, -135, deg), { stroke: GOLD[1], sw: 5 })], { blur: 4, o: on * 0.8 }),
      path(arc(X, Y, 88, -135, deg), { stroke: GOLD[0], sw: 2, o: on }),
      group([
        circle(X, Y + 5, 75, { fill: '#000000', o: 0.6 }),
        path(cog(X, Y, 56, 76, 71.5, deg), { fill: { angle: 70, stops: [GOLD[0], BRASS[1], BRASS[2]] } }),
        circle(X, Y, 70, { fill: { radial: true, x: 0.35, y: 0.25, r: 0.85, stops: ['#3d4250', '#1b1e26', '#08090c'] } }),
        ...range(4).map((i) => circle(X, Y, 34 + i * 8, { stroke: '#ffffff', sw: 0.6, o: 0.07 })),
        group([line(...polar(X, Y, 44, deg), ...polar(X, Y, 60, deg), GOLD[1], 5)], { blur: 3, o: 0.7 }),
        line(...polar(X, Y, 44, deg), ...polar(X, Y, 60, deg), GOLD[0], 3.5),
        circle(X, Y, 27, { fill: { angle: 80, stops: ['#2a2e39', '#0e1015'] }, stroke: { angle: 80, stops: [['#ffffff', 0, 0.3], ['#000000', 1, 0.5]] }, sw: 1.5 }),
        label(X, Y + 7, 21, parts(f).num, '#f4ead2'),
        path(wedge(X, Y, 69, -70, -20), { fill: '#ffffff', o: 0.05 }),
      ], { t: scaleAt(X, Y, 1 - f.press * 0.025) }),
      ripple(bx, by, 6, 40, part(end(f), 0, 0.8), GOLD[0], 3),
      glow(bx, by, 16 + seated * 14 + hump(end(f)) * 20, GOLD[1], 0.45 + 0.55 * seated),
      ...ball(bx, by, 5.5, GOLD),
    ];
  },
};

/** A jelly with a face in a frosted ring: it lags behind the turn and wobbles after it. Playful amounts. */
export const jelly: KnobLook = {
  w: 220, h: 206, sound: 'pop', bleed: 10,
  stage: { fill: { radial: true, x: 0.5, y: 0.45, r: 0.8, stops: ['#fff6f3', '#ffe4df', '#fbcac5'] },
    draw: (w, h) => range(9).map((i) => star(rand(i, 3) * w, rand(i, 7) * h, 4, 3 + rand(i, 2) * 3, 1)).map((d) => path(d, { fill: '#ffffff', o: 0.8 })) },
  draw(f) {
    const [X, Y] = [110, 100];
    const deg = angle(f);
    const lag = deg - clamp(f.vel * 36, -40, 40);
    const hop = end(f) < 1 ? hump(end(f)) : 0;
    const wob = clamp(Math.abs(f.vel) * 0.45 + f.press * 0.3 + hop);
    // A soft body: a slow three-lobed wave that swells with the wobble, drawn as a smooth curve through 48 points.
    const blob = (r: number) => {
      const pts = range(48).map((i) => { const a = (i * Math.PI) / 24; return polar(X, Y, r * (1 + (0.02 + wob * 0.05) * Math.sin(3 * a + f.v * 9) + 0.015 * Math.sin(2 * a - 1)), i * 7.5 + lag); });
      const mid = (a: [number, number], b: [number, number]) => `${n2((a[0] + b[0]) / 2)} ${n2((a[1] + b[1]) / 2)}`;
      return `M${mid(pts[47], pts[0])}${pts.map((p, i) => `Q${n2(p[0])} ${n2(p[1])} ${mid(p, pts[(i + 1) % 48])}`).join('')}Z`;
    };
    const sq = scaleAt(X, Y + 58, 1 + f.press * 0.06, 1 - f.press * 0.07);
    const [mx, my] = polar(X, Y, 88, deg);
    return [
      shade(X, Y + 88, 84, 12, 0.25, '#b0485a'),
      circle(X, Y, 94, { fill: { angle: 70, stops: ['#ffffff', '#fdf1f0', '#f2d6d6'] } }),
      circle(X, Y, 93.3, { stroke: { angle: 70, stops: [['#ffffff', 0, 1], ['#e7b9bb', 1, 0.7]] }, sw: 1.4 }),
      ...ticks(X, Y, 80, 85, 30, 270, (i) => (i / 30 <= clamp(f.v) + 0.004 ? '#ff6b75' : '#efc7c8'), 2),
      path(arc(X, Y, 89, -135, deg), { stroke: '#ff4d5e', sw: 3, o: f.v > 0.005 ? 1 : 0 }),
      circle(mx, my, 5, { fill: '#ffffff', stroke: '#ff4d5e', sw: 2.5 }),
      circle(X, Y, 74, { fill: { radial: true, stops: [['#f7d4d6', 0.7, 0], ['#e8a8ad', 1, 0.6]] } }),
      shade(X, Y + 54, 54, 10, 0.4, '#a8203c'),
      group([
        path(blob(64), { fill: { radial: true, x: 0.38, y: 0.3, r: 0.8, stops: ['#ff9d8c', '#ff4c5f', '#d41d48'] } }),
        group([ellipse(X + 8, Y + 44, 46, 22, { fill: '#ffc25e', o: 0.8 })], { blur: 10, clip: blob(64) }),
        ...range(5).map((i) => circle(...polar(X, Y, 20 + rand(i, 4) * 34, lag * 0.5 + i * 71), 1.5 + rand(i, 6) * 3, { fill: '#ffffff', o: 0.35 })),
        group([ellipse(X - 24, Y - 34, 18, 11, { fill: '#ffffff', t: turn(-35, X - 24, Y - 34) })], { blur: 2, o: 0.85 }),
        circle(X - 40, Y - 14, 3.5, { fill: '#ffffff', o: 0.7 }),
        path(blob(63), { stroke: { angle: 60, stops: [['#ffffff', 0, 0.6], ['#ffffff', 0.5, 0], ['#8e0f30', 1, 0.4]] }, sw: 2 }),
        group([
          ellipse(X - 24, Y + 10, 8, 4.5, { fill: '#ff8fa0', o: 0.8 }), ellipse(X + 24, Y + 10, 8, 4.5, { fill: '#ff8fa0', o: 0.8 }),
          circle(X - 14, Y, 4.8, { fill: '#4a0b1c' }), circle(X + 14, Y, 4.8, { fill: '#4a0b1c' }),
          circle(X - 12.5, Y - 1.8, 1.6, { fill: '#ffffff' }), circle(X + 15.5, Y - 1.8, 1.6, { fill: '#ffffff' }),
          path(`M${X - 7} ${Y + 9}Q${X} ${n2(Y + 15 + wob * 3)} ${X + 7} ${Y + 9}`, { stroke: '#4a0b1c', sw: 2.6 }),
        ], { t: move(...polar(0, 0, 6, lag)) }),
      ], { t: `${sq} ${scaleAt(X, Y + 58, 1 - hop * 0.08 * Math.cos(end(f) * 20), 1 + hop * 0.1 * Math.cos(end(f) * 20))} ${turn(lag * 0.12, X, Y)}` }),
    ];
  },
};

/** A camera lens: turning its ring opens and closes the blades over deep glass; the f-number is printed below. For how
 *  much light gets in. */
export const aperture: KnobLook = {
  w: 220, h: 210, centre: [110, 94], showsValue: true, bleed: 10,
  stage: { dark: true, fill: { radial: true, x: 0.5, y: 0.42, r: 0.8, stops: ['#22427a', '#13284f', '#081530'] } },
  draw(f) {
    const [X, Y] = [110, 94];
    const v = clamp(f.v);
    const spin = v * 50;
    const open = lerp(6, 50, v);
    // Nine curved blades: each is the edge of a big disc that touches the opening and leans round, so the blades overlap in
    // a spiral. Each lies on the one before it; the first is drawn again on its leading side to close the spiral.
    const blade = (i: number) => {
      const a = spin + i * 40;
      const [cx, cy] = polar(...polar(X, Y, open, a), 56, a + 28);
      return [
        circle(cx, cy, 56, { fill: { angle: a + 90, stops: ['#7d8493', '#4a4f5b', '#272a32'] } }),
        circle(cx, cy, 55.4, { stroke: { angle: a + 200, stops: [['#e3e9f3', 0, 0.95], ['#e3e9f3', 0.45, 0.15], ['#000000', 1, 0.3]] }, sw: 1.3 }),
      ];
    };
    const blades = [...range(9).flatMap(blade), group(blade(0), { clip: wedge(X, Y, 64, spin - 110, spin - 4) })];
    const ring = (v - 0.5) * -140;
    return [
      shade(X, Y + 86, 84, 13, 0.6),
      circle(X, Y, 90, { fill: { angle: 75, stops: ['#4a4f5a', '#1c1f26', '#0a0b0e'] } }),
      ...range(72).map((i) => line(...polar(X, Y, 81, i * 5 + ring * 0.5), ...polar(X, Y, 89, i * 5 + ring * 0.5), i % 2 ? '#0c0d10' : '#3b404b', 2.2)),
      circle(X, Y, 80, { fill: '#121318', stroke: '#2b2f38', sw: 1 }),
      ...['1.4', '2', '2.8', '4', '5.6', '8', '11', '16'].map((s, i) => {
        const [x, y] = polar(X, Y, 72.5, ring + 70 - i * 20);
        return label(x, y + 2.5, 7.5, s, '#e9ecf2', { face: 'mono', t: turn(ring + 70 - i * 20, x, y) });
      }),
      circle(X, Y - 84.5, 2.6, { fill: '#ff3b30' }),
      circle(X, Y, 64, { fill: '#050608', stroke: { angle: 70, stops: [['#ffffff', 0, 0.25], ['#000000', 1, 0]] }, sw: 1.5 }),
      group([
        circle(X, Y, 61, { fill: { radial: true, x: 0.42, y: 0.38, r: 0.7, stops: ['#3f8cff', '#1b4fb4', '#071538'] } }),
        group([circle(X + 14, Y + 16, 14, { fill: '#2dffb0', o: 0.5 }), circle(X - 16, Y - 18, 10, { fill: '#b46bff', o: 0.45 })], { blur: 6 }),
        path(arc(X, Y, 38, -70, -20), { stroke: '#9fd0ff', sw: 3, o: 0.55 }),
        ...blades,
      ], { clip: disc(X, Y, 61) }),
      path(arc(X, Y, 57, -62, -28), { stroke: '#ffffff', sw: 2.5, o: 0.35 }),
      label(X, 202, 15, f.text, '#ffffff', { face: 'mono' }),
    ];
  },
};

/** A brass gear on a bolted plate, drawn bold like a toy: it stops hard at both ends and shows "MAX" at the top. For a few
 *  fixed settings. */
export const gear: KnobLook = {
  w: 220, h: 200, centre: [110, 96], showsValue: true, sound: 'clunk', bleed: 10,
  stage: { fill: { radial: true, x: 0.5, y: 0.5, r: 0.8, stops: ['#fff4bd', '#ffd96a', '#f7b638'] },
    draw: (w, h) => range(24).map((i) => line(...polar(w / 2, h / 2, 90, i * 15), ...polar(w / 2, h / 2, 400, i * 15), '#ffffff', 10, { o: 0.22 })) },
  draw(f) {
    const [X, Y] = [110, 96];
    const n = clamp(Math.round(f.n) || 3, 1, 8);
    const deg = angle(f);
    const top = easeBack(part(end(f), 0, 0.45));
    // It hits the stop: the plate jolts.
    const jolt = Math.sin(end(f) * 40) * (1 - end(f)) * (end(f) > 0 && end(f) < 1 ? 2.5 : 0);
    const OUT = '#2a2620';
    const needle = turn(deg, X, Y);
    return [
      group([rect(30, 14, 166, 172, 20, { fill: OUT }),
      rect(24, 8, 166, 172, 20, { fill: lit(['#d5e0d6', '#b3c4b6', '#8ea291']), stroke: OUT, sw: 3.5 }),
      rect(30, 13, 154, 30, 14, { fill: '#ffffff', o: 0.25 }),
      ...[[40, 24], [174, 24], [40, 164], [174, 164]].flatMap(([x, y]) => [circle(x, y, 5, { fill: '#f4f4ee', stroke: OUT, sw: 2.5 }), line(x - 2.5, y, x + 2.5, y, OUT, 1.6)]),
      ...[-135, 135].map((a) => circle(...polar(X, Y, 78, a), 4.5, { fill: '#ef4b3c', stroke: OUT, sw: 2 })),
      path(cog(X + 3, Y + 4, 12, 68, 57, deg), { fill: OUT }),
      path(cog(X, Y, 12, 68, 57, deg), { fill: { angle: 70, stops: ['#ffd863', '#f3b21f', '#c47c0a'] }, stroke: OUT, sw: 3.5 }),
      circle(X, Y, 46, { fill: { radial: true, x: 0.4, y: 0.35, r: 0.8, stops: ['#ffffff', '#f6f3ea', '#d9d3c2'] }, stroke: OUT, sw: 3.5 }),
      ...range(n + 1).map((i) => { const a = -135 + (i * 270) / n; const [x, y] = polar(X, Y, 34, a); return label(x, y + 4, 11, String(i + 1), OUT); }),
      group([
        path(`M${X - 3} ${Y + 4}L${X - 5.5} ${Y - 30}Q${X} ${Y - 38} ${X + 5.5} ${Y - 30}L${X + 3} ${Y + 4}Z`, { fill: { stops: ['#ff6a5a', '#e2382c'] }, stroke: OUT, sw: 2.5 }),
      ], { t: needle }),
      circle(X, Y, 7, { fill: OUT }), circle(X - 1.5, Y - 1.5, 2, { fill: '#ffffff', o: 0.6 }),
      group([
        rect(-29, -12, 58, 26, 7, { fill: OUT }),
        rect(-31, -15, 58, 26, 7, { fill: { down: true, stops: ['#ff6a5a', '#e2382c'] }, stroke: OUT, sw: 2.5 }),
        label(-2, 3, 13, 'MAX', '#ffffff'),
      ], { t: `translate(178 24) rotate(12) scale(${n2(top)})`, o: top > 0 ? 1 : 0 }),
    ], { t: move(jolt, 0) })];
  },
};

/** A glossy toy capsule machine: a glass dome full of capsules jiggles as you turn, and one full turn drops a capsule into
 *  the hatch. For "turn to reveal". */
export const capsule: KnobLook = {
  w: 260, h: 200, centre: [82, 128], sweep: 360, sound: 'drop', bleed: 10,
  stage: { fill: { angle: 70, stops: ['#c4f5ea', '#93e2d2', '#6fcfbe'] }, draw: (w, h) => stripes(w, h, '#ffffff', 0.16) },
  draw(f) {
    const deg = angle(f, 360);
    const jig = clamp(Math.abs(f.vel) * 3, 0, 3);
    const CAPS = ['#ff4d6d', '#ffb21f', '#38bdf8', '#7c5cff', '#2dd4a7', '#ff7ab6'];
    const cap = (x: number, y: number, r: number, c: string, spin: number): Shape[] => [
      circle(x, y, r, { fill: round(['#ffffff', '#eef2f6', '#b9c2cf']) }),
      path(`M${n2(x - r)} ${n2(y)}A${r} ${r} 0 0 1 ${n2(x + r)} ${n2(y)}Z`, { fill: round(tone(c)), t: turn(spin, x, y) }),
      ellipse(x - r * 0.35, y - r * 0.45, r * 0.32, r * 0.18, { fill: '#ffffff', o: 0.8, t: turn(-30, x - r * 0.35, y - r * 0.45) }),
    ];
    // The last part of the turn lets one capsule fall, land and hop.
    const k = end(f);
    const fall = k < 0.45 ? (k / 0.45) ** 2 : 1 - hump((k - 0.45) / 0.25) * 0.2 - hump((k - 0.7) / 0.15) * 0.06;
    const press = scaleAt(82, 128, 1 - f.press * 0.04);
    return [
      shade(130, 190, 118, 10, 0.35, '#0d5246'),
      rect(48, 176, 32, 14, 5, { fill: '#7d1420' }), rect(180, 176, 32, 14, 5, { fill: '#7d1420' }),
      rect(46, 4, 168, 86, 32, { fill: { down: true, stops: [['#e9fdff', 0, 0.75], ['#bfe8f2', 1, 0.6]] } }),
      group(range(17).flatMap((i) => {
        const row = Math.floor(i / 6);
        const x = 64 + (i % 6) * 26 + (row % 2) * 13 + rand(i, 2) * 4;
        const y = 78 - row * 22 + Math.sin(i * 2 + f.v * 40) * jig;
        return cap(x, y, 13, CAPS[i % 6], rand(i, 5) * 120 - 60 + f.v * 40 * (i % 2 ? 1 : -1));
      }), { clip: box(46, 4, 168, 86, 32) }),
      ...glass(46, 4, 168, 86, 32),
      ...slab(20, 72, 220, 106, 28, tone('#ee4232'), 8),
      rect(28, 76, 204, 18, 12, { fill: { down: true, stops: [['#ffffff', 0, 0.35], ['#ffffff', 1, 0]] } }),
      ...screw(34, 164, 3), ...screw(226, 164, 3),
      group([
        circle(82, 132, 45, { fill: '#9e1a22', o: 0.7 }),
        circle(82, 128, 45, { fill: lit(BRASS) }),
        circle(82, 128, 39, { fill: round(['#fffaf0', '#f6e6c4', '#d4b98a']) }),
        circle(82, 128, 38.4, { stroke: '#8a5b1e', sw: 1.2, o: 0.5 }),
        group([
          rect(73, 89, 18, 78, 9, { fill: '#000000', o: 0.18, t: move(2, 3) }),
          rect(73, 89, 18, 78, 9, { fill: { stops: ['#fffdf6', '#f1dfb9', '#d6bc8a'] }, stroke: '#b48a4a', sw: 1.2 }),
          circle(82, 98, 4.5, { fill: round(tone('#ee4232')) }),
        ], { t: turn(deg, 82, 128) }),
      ], { t: press }),
      rect(144, 96, 78, 68, 16, { fill: lit(BRASS) }),
      ...recess(150, 102, 66, 56, 11, { down: true, stops: ['#1b0d10', '#3a1c20'] }),
      group([
        shade(183, 155, 22, 3.5, 0.6 * fall),
        ...cap(183, lerp(70, 135, fall), 21, '#38bdf8', k * 200),
      ], { clip: box(150, 102, 66, 56, 11), o: k > 0 ? 1 : 0 }),
      rect(152, 104, 62, 18, 9, { fill: { down: true, stops: [['#ffffff', 0, 0.18], ['#ffffff', 1, 0]] } }),
      ...range(4).map((i) => { const g = part(k, 0.5 + i * 0.08, 1); return path(star(...polar(183, 134, 20 + 14 * g, -60 + i * 40), 4, 5 * hump(g) + (k === 1 ? 2.5 : 0), 1.2), { fill: '#fff3b0', o: k > 0.5 ? 1 : 0 }); }),
    ];
  },
};

/** The colour a room's light takes from cold to warm. */
const room = (v: number) => (v < 0.5 ? mix('#2f6fd8', '#7d55b4', v * 2) : mix('#7d55b4', '#ec6a2c', v * 2 - 1));
/** A thermostat: the scale runs from ice blue to hot orange, a snowflake becomes a sun and the room's light warms. */
export const temperature: KnobLook = {
  w: 220, h: 206, showsValue: true, bleed: 160,
  stage: { dark: true, fill: { angle: 120, stops: ['#4a4f6e', '#363a54', '#272a3e'] } },
  draw(f) {
    const [X, Y] = [110, 100];
    const v = clamp(f.v);
    const hot = heat(v);
    const deg = angle(f);
    const { num, unit } = parts(f);
    const sun: Shape[] = [circle(X, 68, 5.5, { fill: '#ff9a2e' }), ...range(8).map((i) => line(...polar(X, 68, 8.5, i * 45), ...polar(X, 68, 11.5, i * 45), '#ff9a2e', 2.2))];
    const snow = range(3).flatMap((i) => [line(...polar(X, 68, 10, i * 60), ...polar(X, 68, 10, i * 60 + 180), '#3b8ef0', 2.2)]);
    return [
      // The room's light: a wide wash, cold blue to warm orange, that fades out long before the scene's edge.
      circle(X, Y, 300, { fill: { radial: true, stops: [[room(v), 0, 0.95], [room(v), 0.45, 0.75], [room(v), 0.75, 0.3], [room(v), 1, 0]] } }),
      shade(X, Y + 90, 86, 12, 0.5),
      circle(X, Y, 92, { fill: { angle: 75, stops: ['#2a3a62', '#111a33', '#070c1c'] } }),
      circle(X, Y, 91.3, { stroke: { angle: 70, stops: [['#ffffff', 0, 0.4], ['#ffffff', 1, 0]] }, sw: 1.2 }),
      ...ticks(X, Y, 74, 86, 48, 270, (i) => (i / 48 <= v + 0.004 ? heat(i / 48) : '#2a3656'), 2.4),
      group(ticks(X, Y, 74, 86, 48, 270, (i) => (i / 48 <= v + 0.004 ? heat(i / 48) : 'none'), 3), { blur: 3, o: 0.7 }),
      ...relief(X, Y, 66, 0.5, '#000000'),
      circle(X, Y + f.press * 1.5, 66, { fill: round(['#ffffff', '#f3f6fa', '#c8d1de']) }),
      circle(X, Y + f.press * 1.5, 65.3, { stroke: { angle: 60, stops: [['#ffffff', 0, 1], ['#7e8aa0', 1, 0.6]] }, sw: 1.4 }),
      group(snow, { o: 1 - v }), group(sun, { o: v }),
      label(X - 6, Y + 18 + f.press * 1.5, 38, num, '#1b2440'),
      label(X + 8 + num.length * 11, Y - 2 + f.press * 1.5, 11, unit, '#1b2440', { anchor: 'start' }),
      line(X - 9, Y + 32, X + 9, Y + 32, hot, 3),
      ...[[-148, '#3b8ef0'], [148, '#ff9a2e']].map(([a, c]) => circle(...polar(X, Y, 98, a as number), 3, { fill: c as string })),
      glow(...polar(X, Y, 80, deg), 14, '#ffffff', 0.8),
      circle(...polar(X, Y, 80, deg), 5.5, { fill: '#ffffff', stroke: hot, sw: 2 }),
    ];
  },
};

/** A wooden valve amplifier: a brass knob, a VU meter whose needle swings past and settles, and sound rings on both sides.
 *  For loudness. */
export const amplifier: KnobLook = {
  w: 260, h: 204, centre: [130, 138], showsValue: true, sound: 'thud', bleed: 10,
  stage: { dark: true, fill: { radial: true, x: 0.5, y: 0.45, r: 0.8, stops: ['#5c3419', '#2e180a', '#140a04'] },
    draw: (w, h) => [path(range(260).map((i) => { const c = i % 20; return disc(c < 10 ? 12 + c * 7 : w - 12 - (c - 10) * 7, 14 + Math.floor(i / 20) * 14, 2); }).join(''), { fill: '#000000', o: 0.35 })] },
  draw(f) {
    const v = clamp(f.v);
    const deg = angle(f);
    const [X, Y] = [130, 138];
    const needle = lerp(-42, 42, clamp(v + clamp(f.vel * 0.09, -0.2, 0.2) + (f.still ? 0 : Math.sin(f.t * 6) * 0.02 * v), -0.05, 1.08));
    const peak = part(v, 0.8, 1);
    const boom = end(f) < 1 ? end(f) : 0;
    const window = box(80, 22, 100, 54, 6);
    const waves = range(3).flatMap((i) => {
      const r = 96 + i * 11 + (f.still ? 0 : Math.sin(f.t * 7 - i) * 2 * v);
      const o = clamp(v * 3 - i);
      return [245, 65].flatMap((a) => [
        group([path(arc(X, 112, r, a, a + 50), { stroke: GOLD[1], sw: 5 })], { blur: 4, o: o * 0.6 }),
        path(arc(X, 112, r, a, a + 50), { stroke: GOLD[0], sw: 3, o }),
      ]);
    });
    return [
      ...waves,
      ...[245, 65].map((a) => path(arc(X, 112, lerp(100, 150, boom), a - 5, a + 55), { stroke: GOLD[0], sw: 4 * (1 - boom), o: boom > 0 ? 1 - boom : 0 })),
      shade(X, 198, 84, 8, 0.7),
      rect(58, 4, 144, 194, 20, { fill: lit(WOOD) }),
      ...range(6).map((i) => path(`M${62 + i * 24} 8C${70 + i * 24} 70 ${56 + i * 24} 130 ${66 + i * 24} 194`, { stroke: '#2a1406', sw: 1.2, o: 0.25 })),
      rect(58.7, 4.7, 142.6, 192.6, 19.3, { stroke: { down: true, stops: [['#ffffff', 0, 0.35], ['#000000', 1, 0.4]] }, sw: 1.4 }),
      ...recess(68, 14, 124, 174, 12, { down: true, stops: ['#1f1b16', '#0c0a08'] }),
      ...[[76, 22], [184, 22], [76, 180], [184, 180]].flatMap(([x, y]) => screw(x, y, 2.6)),
      path(window, { fill: { down: true, stops: ['#fff1c4', '#f0d48e', '#d9b468'] } }),
      group([
        ...ticks(X, 98, 50, 56, 10, 84, (i) => (i > 7 ? '#c8352a' : '#3a2a14'), 1.4),
        path(arc(X, 98, 59, 25, 42), { stroke: '#c8352a', sw: 3 }),
        ...[['-20', -42], ['-5', -14], ['0', 14], ['+3', 42]].map(([s, a]) => { const [x, y] = polar(X, 98, 64, a as number); return label(x, y + 2, 6, s as string, '#3a2a14', { face: 'mono' }); }),
        label(X, 72, 8, 'VU', '#3a2a14', { face: 'serif' }),
        line(...polar(X, 98, 12, needle + 2), ...polar(X, 98, 60, needle), '#000000', 2.5, { o: 0.15, t: move(2, 2) }),
        line(...polar(X, 98, 12, needle), ...polar(X, 98, 60, needle), '#1a1208', 1.8),
        rect(X - 14, 64, 28, 14, 3, { fill: '#2a2014' }),
      ], { clip: window }),
      ...glass(80, 22, 100, 54, 6),
      glow(172, 84, 10, '#ff3a2a', peak), circle(172, 84, 2.6, { fill: peak > 0.5 ? '#ff5a3c' : '#4a1a10' }),
      ...range(12).map((i) => { const a = -135 + (i * 270) / 11; return circle(...polar(X, Y, 43, a), 2, { fill: a <= deg + 1 ? GOLD[0] : '#6a5226' }); }),
      shade(X, Y + 34, 36, 7, 0.8),
      group([
        circle(X, Y + 4, 35, { fill: '#000000', o: 0.5 }),
        path(cog(X, Y, 40, 36, 33, deg), { fill: lit(BRASS) }),
        ...spun(X, Y, 31, BRASS),
        line(...polar(X, Y, 11, deg), ...polar(X, Y, 27, deg), '#3a2408', 4),
      ], { t: scaleAt(X, Y, 1 - f.press * 0.03) }),
    ];
  },
};

/** A heavy spun-steel flywheel: flick it and it coasts to a stop (use with `fling`), the angle printed below. For angles. */
export const flywheel: KnobLook = {
  w: 220, h: 210, centre: [110, 94], sweep: 360, showsValue: true, sound: 'whoosh', bleed: 10,
  stage: { fill: { angle: 120, stops: ['#eaf2fd', '#d3e3f7', '#bcd3ef'] }, draw: (w, h) => stripes(w, h, '#ffffff', 0.3, 30) },
  draw(f) {
    const [X, Y] = [110, 94];
    const deg = angle(f, 360);
    const trail = clamp(f.vel * 120, -220, 220);
    const [hx, hy] = polar(X, Y, 48, deg);
    const HANDLE = tone('#ff6326');
    return [
      shade(X, Y + 90, 86, 11, 0.3, '#2b4a74'),
      circle(X, Y, 92, { fill: round(['#ffffff', '#eef3f9', '#bcc9da']) }),
      circle(X, Y, 91.3, { stroke: { angle: 60, stops: [['#ffffff', 0, 1], ['#8193ab', 1, 0.5]] }, sw: 1.4 }),
      ...range(72).map((i) => line(...polar(X, Y, i % 6 ? 84 : 81, i * 5), ...polar(X, Y, 88, i * 5), i % 6 ? '#a9b6c8' : '#6c7d95', i % 6 ? 1 : 1.8)),
      rect(X - 2, Y - 92, 4, 10, 2, { fill: '#ff4a2a' }),
      circle(X, Y, 78, { fill: { angle: 70, stops: ['#7e8a9a', '#c7d0dc'] } }),
      ...spun(X, Y, 76, ['#ffffff', '#b8c2cf', '#6a7484']),
      group([path(arc(X, Y, 48, deg - Math.max(0, trail), deg - Math.min(0, trail)), { stroke: HANDLE[1], sw: 24 })], { blur: 5, o: Math.abs(trail) > 4 ? 0.45 : 0 }),
      shade(hx + 3, hy + 6, 16, 12, 0.45, '#1c2433'),
      circle(hx, hy, 15, { fill: lit(['#ffffff', '#cfd6e0', '#7a8496']) }),
      ...ball(hx, hy, 12, HANDLE),
      ...ball(X, Y, 8, ['#e8edf3', '#8a95a6', '#3a4352']),
      label(X, 204, 16, f.text, '#2c3e58', { face: 'mono' }),
    ];
  },
};

/** A record that keeps spinning: turn it to scrub and the tone arm moves across; the time is printed below. For a
 *  position in a recording. */
export const vinyl: KnobLook = {
  w: 220, h: 210, centre: [106, 96], sweep: 720, showsValue: true, bleed: 10,
  stage: { dark: true, fill: { radial: true, x: 0.48, y: 0.45, r: 0.8, stops: ['#2c2439', '#16111e', '#08060c'] },
    draw: (w, h) => range(10).map((i) => circle(w * 0.48, h * 0.42, 110 + i * 26, { stroke: '#ffffff', sw: 1, o: 0.035 })) },
  draw(f) {
    const [X, Y] = [106, 96];
    const spin = clamp(f.v, -0.1, 1.1) * 720 + f.over * 14 + (f.still ? 0 : f.t * 198);
    const [nx, ny] = polar(X, Y, lerp(74, 38, clamp(f.v)), 46);
    const [px, py] = [196, 20];
    const LABEL: Tone = ['#f5dfa6', '#c9a25a', '#7a5a26'];
    return [
      ...range(64).map((i) => circle(...polar(X, Y, 91, i * 5.625), 1.1, { fill: GOLD[0], o: i % 4 ? 0.35 : 0.8 })),
      shade(X, Y + 84, 82, 10, 0.8),
      circle(X, Y, 82, { fill: { radial: true, stops: ['#2a2a30', '#101013', '#040405'] } }),
      ...range(16).map((i) => circle(X, Y, 36 + i * 2.8, { stroke: '#ffffff', sw: 0.7, o: i % 3 ? 0.05 : 0.1 })),
      group([group([
        path(wedge(X, Y, 82, -62, -22), { fill: '#ffffff', o: 0.22 }),
        path(wedge(X, Y, 82, 118, 158), { fill: '#ffffff', o: 0.14 }),
      ], { blur: 6 })], { clip: disc(X, Y, 82) }),
      circle(X, Y, 81.3, { stroke: '#ffffff', sw: 1, o: 0.15 }),
      group([
        circle(X, Y, 31, { fill: round(LABEL) }),
        circle(X, Y, 24, { stroke: '#7a5a26', sw: 0.8, o: 0.6 }),
        path(arc(X, Y, 27.5, -60, 60), { stroke: '#6a4a1c', sw: 1.4, o: 0.7 }),
        rect(X - 10, Y + 9, 20, 4, 2, { fill: '#6a4a1c', o: 0.7 }),
        circle(X, Y - 15, 3, { fill: '#c8352a' }),
      ], { t: turn(spin, X, Y) }),
      ...ball(X, Y, 3.5, STEEL),
      ...ball(px, py, 12, STEEL),
      line(px, py, nx, ny, '#000000', 5, { o: 0.35, t: move(3, 5) }),
      line(px, py, nx, ny, { angle: 0, stops: ['#ffffff', '#9aa3b1'] }, 4),
      group([
        rect(-7, -12, 14, 24, 3, { fill: lit(tone('#ff5a2a')) }),
        rect(-4, 8, 8, 6, 1.5, { fill: '#2a2a30' }),
      ], { t: `translate(${n2(nx)} ${n2(ny)}) rotate(${n2(Math.atan2(ny - py, nx - px) * 57.3 - 90)})` }),
      ...lettering(X, 204, 15, f.text, GOLD[0], { face: 'mono' }),
    ];
  },
};

/** A clockwork spring in a wooden frame winds tighter around a brass gear; full turns the gauge green with a tick. For
 *  charging up. */
export const windup: KnobLook = {
  w: 220, h: 210, centre: [110, 120], showsValue: true, sound: 'chime', bleed: 10,
  stage: { fill: { angle: 70, stops: ['#fcf2de', '#f3e1bd', '#e8cf9f'] }, draw: (w, h) => stripes(w, h, '#ffffff', 0.32) },
  draw(f) {
    const [X, Y] = [110, 120];
    const v = clamp(f.v);
    const deg = angle(f);
    const full = end(f);
    const turns = 2.5 + v * 3.5;
    const spiral = poly(range(120).map((i) => polar(X, Y, 6 + (i / 119) * 32, deg + (i / 119) * turns * 360)), false);
    const gauge = full > 0 ? '#2fb560' : GOLD[1];
    return [
      shade(X, 204, 90, 8, 0.35, '#5a3a10'),
      rect(26, 6, 168, 196, 24, { fill: lit(tone('#5a3519')) }),
      rect(26.7, 6.7, 166.6, 194.6, 23.3, { stroke: { down: true, stops: [['#ffffff', 0, 0.35], ['#000000', 1, 0.3]] }, sw: 1.4 }),
      rect(38, 18, 144, 172, 14, { fill: { down: true, stops: ['#e9e1d2', '#fbf8f1', '#f3ede1'] } }),
      rect(38, 18, 144, 12, 10, { fill: { down: true, stops: [['#000000', 0, 0.22], ['#000000', 1, 0]] } }),
      path(arc(X, Y, 76, -48, 48), { stroke: '#e6dcc8', sw: 7 }),
      path(arc(X, Y, 76, -48, -48 + 96 * v), { stroke: gauge, sw: 7, o: v > 0.005 ? 1 : 0 }),
      label(X, 36, 13, f.text.replace(' ', ''), full > 0 ? '#1f8a45' : '#7a4a12', { face: 'mono' }),
      ...range(6).map((i) => { const [x, y] = polar(X, 34, 18 + 34 * easeBack(full), -80 + i * 32); return path(star(x, y, 4, 5 * hump(full) + (full === 1 ? 2 : 0), 1.3), { fill: i % 2 ? GOLD[1] : '#2fb560', o: full > 0 ? 1 : 0 }); }),
      path(cog(X + 2, Y + 4, 18, 62, 54, deg), { fill: '#5a3a10', o: 0.5 }),
      path(cog(X, Y, 18, 62, 54, deg), { fill: { angle: 70, stops: [BRASS[0], BRASS[1], BRASS[2]] }, stroke: '#7d5218', sw: 1.2 }),
      ...range(6).map((i) => circle(...polar(X, Y, 49, deg + i * 60 + 30), 3, { fill: '#7d5218', o: 0.6 })),
      circle(X, Y, 43, { fill: round(['#f3dea0', '#c9a25a', '#7a5a26']) }),
      circle(X, Y, 42, { fill: { radial: true, stops: [['#000000', 0.8, 0], ['#000000', 1, 0.35]] } }),
      path(spiral, { stroke: '#2b2118', sw: 2.3 }),
      ...ball(X, Y, 6, STEEL),
      ...ball(...polar(X, Y, 58, deg), 5, tone('#ff6a2b')),
      tick(X + 52, 52, 14, '#2fb560', part(full, 0.2, 0.7)),
    ];
  },
};

/** A photo straightened on a half-circle ruler: an orange bead on the ruler tilts the horizon. For angles, as in
 *  straightening. */
export const level: KnobLook = {
  w: 260, h: 206, centre: [130, 200], sweep: 180, showsValue: true, bleed: 10,
  stage: { dark: true, fill: { angle: 90, stops: ['#2d2f2b', '#1f201d', '#161714'] } },
  draw(f) {
    const [X, Y] = [130, 200];
    const deg = angle(f, 180);
    const tilt = (clamp(f.v) - 0.5) * 20;
    const [bx, by] = polar(X, Y, 70, deg);
    const ORANGE = tone('#f39a4b');
    const photo = box(30, 10, 200, 104, 8);
    return [
      rect(24, 4, 212, 116, 13, { fill: '#0c0d0b', stroke: '#3a3c36', sw: 1 }),
      group([group([
        rect(0, -20, 260, 160, 0, { fill: { down: true, stops: ['#f3b98a', '#f6d2ad', '#f3dfc4'] } }),
        glow(170, 50, 40, '#ffb36b', 0.7), circle(170, 50, 17, { fill: '#ef8d4c' }),
        path(poly([[0, 96], [40, 70], [80, 84], [120, 58], [170, 86], [210, 66], [260, 88], [260, 140], [0, 140]]), { fill: '#8fb3a6' }),
        path(poly([[0, 110], [50, 84], [96, 100], [140, 78], [190, 104], [260, 86], [260, 140], [0, 140]]), { fill: '#4a7a6c' }),
        path(poly([[0, 124], [70, 102], [130, 116], [200, 98], [260, 112], [260, 140], [0, 140]]), { fill: '#2b5248' }),
      ], { t: `${turn(tilt, 130, 62)} ${scaleAt(130, 62, 1.25)}` })], { clip: photo }),
      ...[96.7, 163.3].map((x) => line(x, 10, x, 114, '#ffffff', 0.8, { o: 0.35 })),
      ...[44.7, 79.3].map((y) => line(30, y, 230, y, '#ffffff', 0.8, { o: 0.35 })),
      line(30, 62, 230, 62, '#ffffff', 1.2, { dash: '5 4', o: 0.8 }),
      ...ticks(X, Y, 62, 70, 24, 180, (i) => (i === 12 ? '#f4f1ea' : '#6d706a'), 1.6, -90),
      path(arc(X, Y, 70, Math.min(0, deg), Math.max(0, deg)), { stroke: ORANGE[1], sw: 2.5, o: Math.abs(deg) > 1 ? 1 : 0 }),
      glow(bx, by, 20, ORANGE[1], 0.7),
      ...ball(bx, by, 7.5, ORANGE),
      label(X, 166, 7, 'ANGLE', '#8d9088', { face: 'mono', spacing: 1.5 }),
      label(X, 190, 19, f.text, '#f4f1ea'),
    ];
  },
};

/** A brushed-aluminium lamp control: the spun knob lights an orange arc and the desk lamp in the window brightens. For
 *  brightness. */
export const lamp: KnobLook = {
  w: 260, h: 192, centre: [84, 104], showsValue: true, bleed: 10,
  stage: { fill: { angle: 90, stops: ['#eef1f4', '#dde2e7', '#cdd3da'] } },
  draw(f) {
    const [X, Y] = [84, 104];
    const v = clamp(f.v);
    const deg = angle(f);
    const ALU: Tone = ['#ffffff', '#d8dde3', '#a3abb6'];
    const room = box(160, 28, 84, 108, 10);
    return [
      shade(130, 184, 122, 9, 0.3, '#3a4452'),
      rect(6, 8, 248, 172, 18, { fill: brushed(ALU, 12) }),
      rect(6.7, 8.7, 246.6, 170.6, 17.3, { stroke: { down: true, stops: [['#ffffff', 0, 1], ['#6f7884', 1, 0.6]] }, sw: 1.4 }),
      ...[[18, 20], [242, 20], [18, 168], [242, 168]].flatMap(([x, y]) => screw(x, y, 2.6)),
      ...ticks(X, Y, 64, 70, 30, 270, (i) => (i / 30 <= v + 0.004 ? '#c97a2e' : '#9aa2ad'), 1.6),
      group([path(arc(X, Y, 58, -135, deg), { stroke: '#ff9a3c', sw: 6 })], { blur: 4, o: v > 0.005 ? 0.7 : 0 }),
      path(arc(X, Y, 58, -135, deg), { stroke: '#f2a352', sw: 3.5, o: v > 0.005 ? 1 : 0 }),
      shade(X + 3, Y + 12, 54, 50, 0.45, '#2b3440'),
      group([
        circle(X, Y, 53, { fill: { angle: 70, stops: ['#f4f6f8', '#8f98a4', '#5c6470'] } }),
        ...spun(X, Y, 49, ALU),
        line(...polar(X, Y, 30, deg), ...polar(X, Y, 44, deg), '#4a525e', 3),
      ], { t: scaleAt(X, Y, 1 - f.press * 0.03) }),
      ...recess(160, 28, 84, 108, 10, { down: true, stops: ['#3d4652', '#272d35'] }),
      group([
        glow(202, 92, 70, '#ffdc9c', v * 0.45),
        path(`M191 64L172 128H232L213 64Z`, { fill: { down: true, stops: [['#fff1c8', 0, 0.95], ['#ffe3a0', 1, 0.05]] }, o: v }),
        glow(202, 127, 40, '#ffe7b0', v),
        ellipse(202, 126, 18, 4, { fill: '#2a2f36' }),
        rect(200, 64, 4, 62, 2, { fill: { stops: ['#3a414b', '#6d7682', '#2a2f36'] } }),
        ellipse(202, 61, 18, 5, { fill: lit(['#5a626e', '#2c323b', '#15181d']) }),
        ellipse(202, 64, 12, 2.5, { fill: '#fff6dc', o: 0.3 + v * 0.7 }),
      ], { clip: room }),
      label(244, 160, 18, f.text.replace(' ', ''), '#2d3440', { anchor: 'end' }),
      label(160, 160, 7, 'LIGHT', '#6f7884', { anchor: 'start', face: 'mono', spacing: 1.2 }),
    ];
  },
};

/** A gas tap feeds a burner: the blue flame grows as you turn the brass lever. For heat. */
export const burner: KnobLook = {
  w: 240, h: 196, centre: [66, 124], sweep: 180, bleed: 20,
  stage: { dark: true, fill: { angle: 90, stops: ['#2c3e46', '#1d2a31', '#141d22'] },
    draw: (w, h) => [...range(12).map((i) => line(i * 28, 0, i * 28, h * 0.78, '#ffffff', 1, { o: 0.05 })), ...range(6).map((i) => line(0, i * 28, w, i * 28, '#ffffff', 1, { o: 0.05 })),
      rect(0, h * 0.78, w, h * 0.22, 0, { fill: { down: true, stops: ['#5a3a22', '#3a2414'] } })] },
  draw(f) {
    const v = clamp(f.v);
    const deg = angle(f, 180);
    const sway = f.still ? 0 : (Math.sin(f.t * 11) * 2 + Math.sin(f.t * 17) * 1.4) * v;
    const [FX, FY] = [180, 78];
    const flame = (w: number, h: number) =>
      `M${n2(FX - w)} ${FY}C${n2(FX - w)} ${n2(FY - h * 0.5)} ${n2(FX - 2)} ${n2(FY - h * 0.7)} ${n2(FX + sway)} ${n2(FY - h)}C${n2(FX + 2)} ${n2(FY - h * 0.7)} ${n2(FX + w)} ${n2(FY - h * 0.5)} ${n2(FX + w)} ${FY}A${n2(w)} ${n2(w * 0.6)} 0 0 1 ${n2(FX - w)} ${FY}Z`;
    const h = lerp(6, 64, v) + (f.still ? 0 : Math.sin(f.t * 9) * 2 * v);
    const on = v > 0.02 ? 1 : 0;
    return [
      shade(150, 172, 90, 8, 0.6),
      path(`M66 150C66 176 120 176 140 166S160 160 168 160`, { stroke: '#8a2a14', sw: 9 }),
      path(`M66 150C66 176 120 176 140 166S160 160 168 160`, { stroke: '#e0582c', sw: 7 }),
      path(`M64 152C66 170 110 172 136 164`, { stroke: '#ffb08a', sw: 1.6, o: 0.6 }),
      rect(150, 156, 60, 14, 6, { fill: lit(INK) }),
      rect(171, FY, 18, 80, 3, { fill: brushed(STEEL, 0) }),
      rect(167, 118, 26, 10, 3, { fill: brushed(BRASS, 0) }),
      glow(FX, FY - h * 0.4, 30 + h * 0.6, '#5aa8ff', 0.6 * v),
      group([path(flame(9 + 6 * v, h), { fill: '#ff9d2e' })], { blur: 3, o: on * 0.6 }),
      path(flame(8 + 5 * v, h * 0.95), { fill: { down: true, stops: [['#ffd36b', 0, 0.9], ['#ff7a2e', 0.6, 0.8], ['#3b6fe0', 1, 0.9]] }, o: on }),
      path(flame(4 + 3 * v, h * 0.5), { fill: { down: true, stops: ['#bfe3ff', '#3b6fe0'] }, o: on }),
      rect(0, 112, 66, 22, 0, { fill: brushed(BRASS, 90) }),
      shade(68, 132, 44, 40, 0.6),
      circle(66, 124, 42, { fill: brushed(STEEL, 50) }),
      circle(66, 124, 41.3, { stroke: { down: true, stops: [['#ffffff', 0, 0.9], ['#000000', 1, 0.35]] }, sw: 1.4 }),
      ...ticks(66, 124, 32, 38, 4, 180, (i) => (i === 0 ? '#d8452a' : '#3d4654'), 2, -90),
      shade(68, 130, 30, 28, 0.6),
      circle(66, 124, 24, { fill: lit(BRASS) }),
      group([
        rect(56, 82, 20, 84, 10, { fill: '#000000', o: 0.3, t: move(2, 4) }),
        rect(56, 82, 20, 84, 10, { fill: { stops: [BRASS[1], BRASS[0], BRASS[1], BRASS[2]] } }),
        circle(66, 90, 3, { fill: '#5a3a10' }),
      ], { t: turn(deg, 66, 124) }),
      ...ball(66, 124, 10, BRASS),
    ];
  },
};

/** A dark industrial receiver: the knob slides an orange needle along the band, the frequency glows in the display and a
 *  lamp lights on a station. For picking along a scale. */
export const tuner: KnobLook = {
  w: 260, h: 178, centre: [218, 92], showsValue: true, bleed: 10,
  stage: { dark: true, fill: { radial: true, x: 0.5, y: 0.4, r: 0.8, stops: ['#303237', '#1d1e22', '#111214'] } },
  draw(f) {
    const v = clamp(f.v);
    const deg = angle(f);
    const signal = Math.max(...[0.18, 0.47, 0.81].map((s) => clamp(1 - Math.abs(v - s) * 14)));
    const { num, unit } = parts(f);
    const nx = 30 + v * 136;
    const ORANGE = '#ff9a4a';
    return [
      shade(130, 172, 124, 8, 0.7),
      rect(6, 8, 248, 160, 18, { fill: lit(['#3c3e44', '#2a2c31', '#1b1c20']) }),
      rect(6.7, 8.7, 246.6, 158.6, 17.3, { stroke: { down: true, stops: [['#ffffff', 0, 0.22], ['#000000', 1, 0.4]] }, sw: 1.4 }),
      ...recess(18, 22, 158, 80, 10, { down: true, stops: ['#0a0a0b', '#17171a'] }),
      label(28, 36, 6.5, 'STATION', '#b8743a', { anchor: 'start', face: 'mono', spacing: 1 }),
      glow(164, 34, 10, ORANGE, signal), circle(164, 34, 2.4, { fill: signal > 0.5 ? ORANGE : '#4a3020' }),
      ...lettering(28, 74, 30, num, ORANGE, { anchor: 'start', face: 'mono' }),
      label(32 + num.length * 18, 74, 8, unit, '#c98a5a', { anchor: 'start', face: 'mono' }),
      ...range(35).map((i) => line(30 + i * 4, 82, 30 + i * 4, i % 4 ? 86 : 89, '#6a5a4e', 1)),
      ...range(5).map((i) => label(30 + i * 34, 97, 5.5, String(88 + i * 5), '#7a6a5e', { face: 'mono' })),
      group([line(nx, 78, nx, 92, ORANGE, 3)], { blur: 2.5 }), line(nx, 78, nx, 92, ORANGE, 1.6),
      rect(18, 110, 158, 46, 8, { fill: '#121316' }),
      ...range(5 * 30).map((i) => circle(24 + (i % 30) * 5.1, 116 + Math.floor(i / 30) * 8.4, 1.2 + signal * 0.3 * (f.still ? 1 : 0.5 + 0.5 * Math.sin(f.t * 8 + i)), { fill: '#33353c' })),
      circle(236, 22, 2.2, { fill: ORANGE, o: 0.8 }),
      ...ticks(218, 92, 32, 36, 20, 270, (i) => (i / 20 <= v + 0.004 ? '#c98a5a' : '#4e5058'), 1.2),
      shade(220, 104, 30, 26, 0.7),
      group([
        path(cog(218, 92, 48, 29, 27.5, deg), { fill: '#0f1012' }),
        circle(218, 92, 27, { fill: { radial: true, x: 0.35, y: 0.25, r: 0.85, stops: ['#55585f', '#2a2c31', '#121316'] } }),
        circle(218, 92, 26.3, { stroke: { angle: 60, stops: [['#ffffff', 0, 0.35], ['#000000', 1, 0.3]] }, sw: 1.2 }),
        line(...polar(218, 92, 10, deg), ...polar(218, 92, 22, deg), '#ffb070', 2.6),
      ], { t: scaleAt(218, 92, 1 - f.press * 0.04) }),
      label(218, 140, 6, 'TUNE', '#8a8c94', { face: 'mono', spacing: 1 }),
    ];
  },
};

/** A walnut radio with brass knobs: the tuning knob moves a red needle across a backlit band and the frequency changes on
 *  the green display. For picking along a scale. */
export const radio: KnobLook = {
  w: 260, h: 184, centre: [164, 128], showsValue: true, bleed: 10,
  stage: { fill: { angle: 80, stops: ['#f3e9d5', '#e8d9bb', '#dccaa6'] } },
  draw(f) {
    const v = clamp(f.v);
    const deg = angle(f);
    const { num, unit } = parts(f);
    const signal = Math.max(...[0.22, 0.55, 0.86].map((s) => clamp(1 - Math.abs(v - s) * 12)));
    const lcd = box(132, 30, 106, 54, 5);
    return [
      shade(130, 178, 120, 7, 0.4, '#4a2a10'),
      rect(30, 166, 26, 10, 3, { fill: '#2a1a0e' }), rect(204, 166, 26, 10, 3, { fill: '#2a1a0e' }),
      rect(4, 10, 252, 160, 22, { fill: lit(tone('#8a4b26')) }),
      ...range(8).map((i) => path(`M8 ${18 + i * 20}C80 ${12 + i * 20} 170 ${28 + i * 20} 252 ${16 + i * 20}`, { stroke: '#3a1a08', sw: 1, o: 0.22 })),
      rect(4.7, 10.7, 250.6, 158.6, 21.3, { stroke: { down: true, stops: [['#ffffff', 0, 0.4], ['#000000', 1, 0.4]] }, sw: 1.4 }),
      ...recess(14, 20, 232, 140, 13, { down: true, stops: ['#3e3026', '#2a2019'] }),
      rect(24, 32, 96, 112, 6, { fill: '#5a4838', stroke: '#1e160f', sw: 1.5 }),
      group([
        ...range(33).map((i) => line(24 + i * 3, 32, 24 + i * 3, 144, '#2a1e14', 1.2, { o: 0.55 })),
        ...range(38).map((i) => line(24, 32 + i * 3, 120, 32 + i * 3, '#8a7458', 0.8, { o: 0.4 })),
      ], { clip: box(24, 32, 96, 112, 6) }),
      rect(128, 26, 114, 62, 8, { fill: lit(BRASS) }),
      path(lcd, { fill: { down: true, stops: [mix('#c4d29a', '#e6f2b8', signal), '#9fb276'] } }),
      group([
        label(140, 60, 22, num, '#2b3620', { anchor: 'start', face: 'mono' }),
        label(144 + num.length * 13.2, 60, 7, unit, '#3e4a2e', { anchor: 'start', face: 'mono' }),
        ...range(23).map((i) => line(140 + i * 4, 68, 140 + i * 4, i % 4 ? 72 : 75, '#3e4a2e', 0.9)),
        line(140 + v * 88, 64, 140 + v * 88, 80, '#c8352a', 1.6),
      ], { clip: lcd }),
      rect(133, 31, 104, 16, 4, { fill: { down: true, stops: [['#ffffff', 0, 0.35], ['#ffffff', 1, 0]] } }),
      circle(232, 22, 2.4, { fill: signal > 0.5 ? '#ffb340' : '#5a3a1a' }), glow(232, 22, 9, '#ffb340', signal),
      ...[[164, deg], [216, -30]].flatMap(([x, d]) => [
        shade(x + 2, 140, 22, 7, 0.7),
        group([
          path(cog(x, 128, 36, 20, 18.5, d), { fill: lit(BRASS) }),
          ...spun(x, 128, 18, BRASS),
          line(...polar(x, 128, 6, d), ...polar(x, 128, 15, d), '#4a2e0c', 2.4),
        ], { t: x === 164 ? scaleAt(x, 128, 1 - f.press * 0.04) : undefined }),
      ]),
      label(164, 156, 7, 'TUNING', '#d8c39c', { face: 'serif', spacing: 1 }),
      label(216, 156, 7, 'VOLUME', '#d8c39c', { face: 'serif', spacing: 1 }),
    ];
  },
};

/** A bead on a ring of fine ticks round a disc of smoked glass; the ticks it passes shimmer and it swings past the value
 *  and settles back. For gain either way from zero. */
export const bead: KnobLook = {
  w: 220, h: 200, showsValue: true, bleed: 20,
  stage: { dark: true, fill: '#07080c',
    draw: (w, h) => [glow(w * 0.3, h * 0.3, w * 0.45, '#3a5cff', 0.22), glow(w * 0.72, h * 0.72, w * 0.45, '#ff4fa3', 0.16)] },
  draw(f) {
    const [X, Y] = [110, 100];
    const deg = angle(f);
    const swing = deg + clamp(f.vel * 26, -30, 30);
    const hues = ['#5b8cff', '#7c5cff', '#d45cff', '#ff5ca8', '#ffb35c'];
    const hue = (k: number) => { const s = k * (hues.length - 1); const i = Math.min(hues.length - 2, Math.floor(s)); return mix(hues[i], hues[i + 1], s - i); };
    const passed = (i: number) => i / 60 <= clamp(f.v) + 0.004;
    const { num, unit } = parts(f);
    const [sx, sy] = polar(X, Y, 90, deg);
    return [
      ...ticks(X, Y, 80, 88, 60, 270, (i) => (passed(i) ? hue(i / 60) : '#262833'), 1.4),
      group(ticks(X, Y, 80, 88, 60, 270, (i) => (passed(i) ? hue(i / 60) : 'none'), 2.4), { blur: 3 }),
      group([circle(X, Y + 6, 68, { fill: '#000000' })], { blur: 10 }),
      circle(X, Y, 68, { fill: { radial: true, x: 0.4, y: 0.32, r: 0.8, stops: ['#2a2c38', '#15161d', '#0a0b0f'] } }),
      circle(X, Y, 67.3, { stroke: { angle: 60, stops: [['#ffffff', 0, 0.4], ['#ffffff', 0.5, 0.04], ['#b48cff', 1, 0.25]] }, sw: 1.4 }),
      path(wedge(X, Y, 66, -70, -20), { fill: '#ffffff', o: 0.04 }),
      glow(...polar(X, Y, 56, swing), 12, '#ffffff', 0.7),
      ...ball(...polar(X, Y, 56, swing), 4.5, ['#ffffff', '#e8ecf5', '#9aa3b8']),
      glow(sx, sy, 14, '#ffb35c', 0.8), path(star(sx, sy, 4, 6, 1.2), { fill: '#fff1d6' }),
      label(X, Y - 18, 7, 'GAIN', '#8a8fa3', { face: 'mono', spacing: 2 }),
      label(X, Y + 12, 30, num, '#f2f3f7'),
      label(X, Y + 30, 7.5, unit, '#8a8fa3', { face: 'mono' }),
    ];
  },
};

/** Soft white plastic: a grip bar clicks between a few stops round the top, and the chosen one sinks into the wall while
 *  the others stand out. For 2 to 6 named choices. */
export const selector: KnobLook = {
  w: 220, h: 200, centre: [110, 108], sweep: 180, showsValue: true, bleed: 16,
  stage: { fill: { angle: 70, stops: ['#f5f7fa', '#e9edf2', '#dde2e9'] } },
  draw(f) {
    const [X, Y] = [110, 108];
    const n = clamp(Math.round(f.n) || 3, 1, 6);
    const deg = angle(f, 180);
    const on = Math.round(clamp(f.v) * n);
    const lift = 1 - f.press * 0.6;
    return [
      // A soft groove round the top that the stops sit in.
      path(arc(X, Y, 86, -94, 94), { stroke: '#cfd5de', sw: 20 }),
      path(arc(X, Y, 86, -94, 94), { stroke: { down: true, stops: ['#d6dce4', '#f7f9fb'] }, sw: 17 }),
      ...range(n + 1).flatMap((i) => {
        const [x, y] = polar(X, Y, 86, -90 + (i * 180) / n);
        return i === on
          ? [glow(x, y, 18, '#5b8cff', 0.45), circle(x, y, 7.5, { fill: { down: true, stops: ['#2f3d58', '#5a6e94'] } }), circle(x, y - 2, 2.5, { fill: '#cfe0ff', o: 0.8 })]
          : [...relief(x, y, 7, 0.35), circle(x, y, 7, { fill: { angle: 50, stops: ['#ffffff', '#e6eaf0', '#cfd6e0'] } })];
      }),
      ...relief(X, Y, 62, lift),
      circle(X, Y, 62, { fill: { angle: 50, stops: ['#ffffff', '#f0f2f6', '#dde2ea'] } }),
      circle(X, Y, 61.3, { stroke: { angle: 50, stops: [['#ffffff', 0, 1], ['#ffffff', 0.5, 0], ['#a7b0bf', 1, 0.6]] }, sw: 1.4 }),
      group([
        group([rect(X - 12, Y - 52, 24, 104, 12, { fill: '#8d97a8', o: 0.5, t: move(3, 5) })], { blur: 4 }),
        rect(X - 12, Y - 52, 24, 104, 12, { fill: { stops: ['#ffffff', '#f3f5f8', '#d6dce6'] } }),
        rect(X - 11.3, Y - 51.3, 22.6, 102.6, 11.3, { stroke: { angle: 50, stops: [['#ffffff', 0, 1], ['#a7b0bf', 1, 0.6]] }, sw: 1.2 }),
        circle(X, Y - 40, 4, { fill: '#4a5a78' }),
      ], { t: turn(deg, X, Y) }),
      label(X, 194, 14, f.text, '#3f4a5c'),
    ];
  },
};
