// Counter scenes, for <Quantity look={…}> on both platforms: a whole number with a key on each side. The component lays
// real buttons over the keys (`keys`) and passes the state as a `Count`; `countScene` turns a look and a count into a
// scene. Every look shows the number itself, so the value never depends on colour.
import { glow, shade } from './material';
import { box, circle, clamp, easeBack, easeInOut, easeOut, ellipse, group, hump, label, lerp, line, move, n2, part, path, range, rect, scaleAt, turn, type Frame, type Scene, type Shape, type Sound, type StageLook } from './scene';

export interface Count {
  value: number;
  /** The value before the latest change. */
  from: number;
  min: number;
  max: number;
  /** Progress of the latest change, 0 to 1 (1 when settled). */
  k: number;
  /** The key held down: -1, 1, or 0 for none; `press` how deep, 0 to 1. */
  key: number;
  press: number;
  /** `drag` looks: the handle's pull, -1 to 1 (past ±0.65 it counts). `scale` looks: the lens's place, 0 to 1. */
  drag: number;
  /** Seconds a key has been held. */
  hold: number;
}
/** A touch area in scene px: x, y, width, height. */
export type Area = [number, number, number, number];
export interface QuantityLook {
  w: number;
  h: number;
  bleed?: number;
  stage: StageLook;
  sound: Sound;
  keys: { minus: Area; plus: Area; value: Area };
  /** `drag`: the value's handle is pulled sideways. `scale`: the value is picked by tapping or dragging along a scale. */
  mode?: 'drag' | 'scale';
  draw: (f: Frame, q: Count) => Shape[];
}
export const countScene = (look: QuantityLook, q: Count): Scene => ({ w: look.w, h: look.h, bleed: look.bleed, draw: (f) => look.draw(f, q) });

const W = 280, H = 150, CY = 75;
const dir = (q: Count) => Math.sign(q.value - q.from);
/** How far key `s` is held in. */
const held = (q: Count, s: number) => (q.key === s ? q.press : 0);
const usable = (q: Count, s: number) => (s < 0 ? q.value > q.min : q.value < q.max);
/** A plus or minus sign of bars. */
const sign = (x: number, y: number, s: number, size: number, color: string, sw = size * 0.16): Shape[] => [
  line(x - size / 2, y, x + size / 2, y, color, sw),
  ...(s > 0 ? [line(x, y - size / 2, x, y + size / 2, color, sw)] : []),
];
const pad = (n: number, len: number) => String(n).padStart(len, ' ');
/** The number, each changed digit rolling in from below (or above when it went down) inside a window. */
function rolling(q: Count, x: number, y: number, size: number, fill: string, k = easeOut(q.k)): Shape[] {
  const len = Math.max(String(q.value).length, String(q.from).length);
  const [to, was] = [pad(q.value, len), pad(q.from, len)];
  const dw = size * 0.6, d = dir(q) || 1, travel = size;
  return [group([...to].flatMap((ch, i) => {
    const cx = x + (i - (len - 1) / 2) * dw;
    if (ch === was[i] || k >= 1) return [label(cx, y + size * 0.36, size, ch, fill)];
    return [
      label(cx, y + size * 0.36 - travel * d * k, size, was[i], fill, { o: 1 - k }),
      label(cx, y + size * 0.36 + travel * d * (1 - k), size, ch, fill, { o: k }),
    ];
  }), { clip: box(x - (len * dw) / 2 - 6, y - size * 0.46, len * dw + 12, size * 0.92, 2) })];
}

/** White enamel capsule, a white key and a black one; the digits roll. The default. */
export const roll: QuantityLook = {
  w: W, h: H, bleed: 20, sound: 'tick',
  stage: { fill: { angle: 50, stops: ['#fcfcfb', '#e4e5e8'] } },
  keys: { minus: [22, 39, 72, 72], plus: [186, 39, 72, 72], value: [100, 40, 80, 70] },
  draw(f, q) {
    const key = (s: number, x: number, dark: boolean) => {
      const p = held(q, s), y = CY + p * 2.5, o = usable(q, s) ? 1 : 0.45;
      return group([
        shade(x, CY + 34, 30, 7, 0.3 * (1 - p * 0.5)),
        circle(x, y, 33, { fill: dark ? { angle: 70, stops: ['#3a3c40', '#0b0c0e'] } : { angle: 65, stops: ['#ffffff', '#e9eaee'] } }),
        circle(x, y, 32, { stroke: { down: true, stops: dark ? [['#ffffff', 0, 0.45], ['#ffffff', 0.5, 0]] : [['#ffffff', 0, 1], ['#9aa0ad', 1, 0.5]] }, sw: 1.5 }),
        ...sign(x, y, s, 22, dark ? '#ffffff' : '#14161a', 3.4),
      ], { o, t: scaleAt(x, y, 1 - p * 0.03) });
    };
    return [
      group([rect(14, 38, 252, 84, 42, { fill: '#1e2030', o: 0.28 })], { blur: 10, t: move(0, 8) }),
      rect(14, 33, 252, 84, 42, { fill: { angle: 60, stops: ['#ffffff', '#e2e2e5'] } }),
      rect(15, 34, 250, 82, 41, { stroke: { down: true, stops: [['#ffffff', 0, 1], ['#000000', 1, 0.1]] }, sw: 2 }),
      key(-1, 58, false), key(1, 222, true),
      ...rolling(q, 140, CY, 52, '#14161a'),
    ];
  },
};

const ORANGE = (deg = 0) => ({ radial: true as const, x: 0.32, y: 0.22, r: 0.8, stops: [deg < 0 ? '#ffb04a' : deg > 0 ? '#ff7a6a' : '#ff943d', deg < 0 ? '#ff7a12' : deg > 0 ? '#ff3d2a' : '#ff5010', '#c82b01'] });
/** Three drops of orange gel. A small drop pulls out of a key and flows into the number on a liquid neck, or out of it.
 *  For playful counts. */
export const drop: QuantityLook = {
  w: W, h: H, bleed: 20, sound: 'drop',
  stage: { fill: { radial: true, x: 0.28, y: 0.1, r: 1, stops: ['#fff9f0', '#ffdcc5'] } },
  keys: { minus: [28, 43, 64, 64], plus: [188, 43, 64, 64], value: [96, 31, 88, 88] },
  draw(f, q) {
    const d = dir(q), k = q.k < 1 ? q.k : 0;
    // Into the number from the plus key, or out of the number into the minus key.
    const [x0, x1] = d > 0 ? [220, 140] : [140, 60];
    const e = easeInOut(k);
    const dx = lerp(x0, x1, e), dy = CY - hump(k) * 16;
    const dr = k ? 15 * (1 - hump(e) * 0.2) : 0;
    const swell = d > 0 ? hump(part(k, 0.7, 1)) * 5 : hump(part(k, 0, 0.3)) * -3;
    const p = (s: number) => 1 - held(q, s) * 0.1;
    const highlight = (x: number, y: number, r: number) => ellipse(x - r * 0.48, y - r * 0.5, r * 0.22, r * 0.12, { fill: '#fff7c9', o: 0.8, t: turn(-40, x - r * 0.48, y - r * 0.5) });
    return [
      ...[[60, 26], [140, 40], [220, 26]].map(([x, r]) => shade(x, CY + r + 6, r, 6, 0.35, '#b13b0a')),
      group([
        circle(60, CY, 26 * p(-1), { fill: ORANGE(-1) }),
        circle(220, CY, 26 * p(1), { fill: ORANGE(1) }),
        circle(140, CY, 40 + swell, { fill: ORANGE() }),
        ...(k ? [circle(dx, dy, dr, { fill: ORANGE(d) })] : []),
      ], { goo: 5 }),
      highlight(60, CY, 26), highlight(220, CY, 26), highlight(140, CY, 40 + swell),
      ...(k ? [highlight(dx, dy, dr)] : []),
      group(sign(60, CY, -1, 18, '#ffffff', 3.4), { o: usable(q, -1) ? 1 : 0.5 }),
      group(sign(220, CY, 1, 18, '#ffffff', 3.4), { o: usable(q, 1) ? 1 : 0.5 }),
      ...rolling(q, 140, CY, 40, '#ffffff'),
    ];
  },
};

/** A graphite station board: two hinged leaves per digit fall to show the new number, and the key used lights amber. */
export const flip: QuantityLook = {
  w: W, h: H, bleed: 20, sound: 'click',
  stage: { fill: { radial: true, x: 0.35, y: 0, r: 1, stops: ['#43464e', '#24262a', '#0c0d10'] }, dark: true },
  keys: { minus: [18, 41, 56, 66], plus: [206, 41, 56, 66], value: [84, 30, 112, 90] },
  draw(f, q) {
    const k = q.k, d = dir(q);
    const [to, was] = [String(q.value).padStart(2, '0'), String(q.from).padStart(2, '0')];
    const key = (s: number, x: number) => {
      const p = held(q, s), lit = Math.max(p, d === s ? 1 - part(k, 0.3, 1) : 0);
      return group([
        rect(x - 30, 39, 60, 72, 13, { fill: '#08090c' }),
        rect(x - 27, 41 + p * 3, 54, 64, 11, { fill: { angle: 75, stops: ['#4a4c53', '#292a2f'] } }),
        rect(x - 26, 42 + p * 3, 52, 62, 10, { stroke: { down: true, stops: [['#ffffff', 0, 0.25], ['#000000', 1, 0.4]] }, sw: 1.5 }),
        ...sign(x, 70 + p * 3, s, 18, lit > 0.3 ? '#ffba53' : '#f9f1e3', 3),
        rect(x - 8, 92 + p * 3, 16, 2.4, 1.2, { fill: lit > 0.05 ? '#ffba53' : '#ffffff', o: lit > 0.05 ? 1 : 0.24 }),
        glow(x, 93 + p * 3, 16, '#ff9a1a', lit * 0.8),
      ], { o: usable(q, s) ? 1 : 0.55 });
    };
    const leaf = (x: number, ch: string, top: boolean, sy = 1, dim = 0): Shape => group([
      rect(x - 25, 38, 50, 74, 5, { fill: top ? { down: true, stops: ['#3c3f45', '#23252a'] } : { down: true, stops: ['#1b1d21', '#141518'] } }),
      label(x, 96, 60, ch, '#fff9ee', { spacing: -2 }),
      rect(x - 25, 38, 50, 74, 5, { fill: '#000000', o: dim }),
    ], { clip: top ? box(x - 25, 38, 50, 37, 0.1) : box(x - 25, 75, 50, 37, 0.1), t: `translate(0 75) scale(1 ${n2(Math.max(0.001, sy))}) translate(0 -75)` });
    const wheel = (i: number) => {
      const x = 113 + i * 54, ch = to[i], old = was[i];
      const parts = ch === old || k >= 1
        ? [leaf(x, ch, true), leaf(x, ch, false)]
        : k < 0.5
          ? [leaf(x, ch, true), leaf(x, old, false), leaf(x, old, true, Math.cos(k * Math.PI), k)]
          : [leaf(x, ch, true), leaf(x, old, false, 1, 0.3 * (1 - k)), leaf(x, ch, false, -Math.cos(k * Math.PI), 1 - k)];
      return [
        rect(x - 27, 36, 54, 78, 6, { fill: '#000000' }),
        ...parts,
        rect(x - 27, 74, 54, 2, 0, { fill: '#000000' }),
        ...[x - 27, x + 25].map((px) => rect(px, 71, 2, 8, 1, { fill: { down: true, stops: ['#82735f', '#fff5d8', '#80745f'] } })),
      ];
    };
    return [
      group([rect(8, 26, 264, 108, 26, { fill: '#000000', o: 0.6 })], { blur: 12, t: move(0, 10) }),
      rect(8, 24, 264, 108, 26, { fill: '#07080a' }),
      rect(8, 20, 264, 108, 26, { fill: { angle: 26, stops: [['#4f5157', 0], ['#36383e', 0.35], ['#1c1d21', 0.65], ['#131417', 1]] } }),
      rect(9, 21, 262, 106, 25, { stroke: { down: true, stops: [['#ffffff', 0, 0.45], ['#ffffff', 0.2, 0], ['#000000', 1, 0.5]] }, sw: 1.5 }),
      rect(80, 30, 120, 90, 11, { fill: '#0a0b0d' }),
      ...wheel(0), ...wheel(1),
      key(-1, 46), key(1, 234),
    ];
  },
};

/** A blue handle on a graduated rail: pull it sideways past the mark and let go, and it springs back one up or down. */
export const drag: QuantityLook = {
  w: W, h: H, bleed: 30, sound: 'spring', mode: 'drag',
  stage: { fill: { angle: 65, stops: ['#f5f8ff', '#d3e0f5'] } },
  keys: { minus: [14, 47, 52, 56], plus: [214, 47, 52, 56], value: [66, 40, 148, 70] },
  draw(f, q) {
    const off = q.drag * 52, armed = Math.abs(q.drag) >= 0.65;
    const hx = 140 + off;
    const ink = '#354e75';
    return [
      group([rect(10, 46, 260, 70, 35, { fill: '#254c95', o: 0.3 })], { blur: 10, t: move(0, 9) }),
      rect(6, 37, 268, 76, 38, { fill: '#ffffff' }),
      rect(10, 41, 260, 68, 34, { fill: { down: true, stops: ['#b0c3de', '#e4ecf9', '#f6f9ff'] } }),
      group([group([rect(2, 37, 276, 80, 40, { stroke: '#47639a', sw: 10, o: 0.3 })], { blur: 4 })], { clip: box(10, 41, 260, 68, 34) }),
      // The scale slides with the handle, like a tape.
      group(range(41).map((i) => {
        const x = 40 + i * 5 + (off % 5), major = (i - Math.round(off / 5)) % 6 === 0;
        return line(x, CY - (major ? 11 : 6), x, CY + (major ? 11 : 6), '#4a70a9', 1.4, { o: major ? 0.75 : 0.5 });
      }), { clip: box(66, 50, 148, 50, 4) }),
      ...sign(40, CY, -1, 18, ink, 2.8), ...sign(240, CY, 1, 18, ink, 2.8),
      ...(armed ? [glow(hx, CY, 60, '#3d7cff', 0.8)] : []),
      group([
        group([ellipse(hx, CY + 28, 26, 6, { fill: '#0e3789', o: 0.4 })], { blur: 4 }),
        rect(hx - 30, CY - 29, 60, 58, 21, { fill: { angle: 60, stops: ['#669fff', '#2458d6', '#0c338f'] } }),
        rect(hx - 29, CY - 28, 58, 56, 20, { stroke: { down: true, stops: [['#f5fdff', 0, 0.7], ['#ffffff', 0.4, 0], ['#07297c', 1, 0.6]] }, sw: 2 }),
        ...rolling(q, hx, CY, 28, '#ffffff'),
      ], { t: scaleAt(hx, CY, armed ? 1.1 : 1) }),
    ];
  },
};

/** Hold either key and it repeats, faster and faster; the key lights and a bar fills as it speeds up. For long ranges. */
export const hold: QuantityLook = {
  w: W, h: H, bleed: 30, sound: 'tick',
  stage: { fill: { radial: true, x: 0.17, y: 0.1, r: 1.1, stops: ['#243526', '#0f1713', '#060d0b'] }, dark: true },
  keys: { minus: [16, 39, 72, 72], plus: [192, 39, 72, 72], value: [96, 30, 88, 90] },
  draw(f, q) {
    const ramp = q.key ? clamp(q.hold / 1.7) : 0;
    const key = (s: number, x: number) => {
      const on = q.key === s, p = held(q, s);
      return group([
        ...(on ? [glow(x, CY, 60, '#9aff41', 0.5)] : []),
        circle(x, CY, 36, { fill: '#111a15' }),
        circle(x, CY, 36, { stroke: on ? '#adff2f' : '#405c43', sw: 2 }),
        circle(x, CY + p * 2, 29, { fill: { angle: 50, stops: ['#2f3830', '#1d2322'] } }),
        circle(x, CY + p * 2, 28.5, { stroke: '#ffffff', sw: 1, o: 0.14 }),
        ...sign(x, CY + p * 2, s, 20, on ? '#adff2f' : '#faFff7', 2.8),
      ], { o: usable(q, s) ? 1 : 0.5 });
    };
    return [
      key(-1, 52), key(1, 228),
      ...rolling(q, 140, CY - 6, 62, '#f4fff0'),
      ...range(10).map((i) => rect(102 + i * 8, CY + 34, 5, 4, 1, { fill: '#adff2f', o: i / 10 < ramp ? 1 : 0.16 })),
      ...(ramp ? [group([rect(102, CY + 33, 78 * ramp, 6, 2, { fill: '#a0eb4f', o: 0.6 })], { blur: 4 })] : []),
    ];
  },
};

/** An ivory panel with a rocker switch: press its top to go up, its bottom to go down, and it tilts under the finger. */
export const rocker: QuantityLook = {
  w: W, h: 160, bleed: 30, sound: 'click',
  stage: { fill: { angle: 45, stops: ['#f9f4ec', '#d0c8b9'] } },
  keys: { minus: [160, 82, 64, 52], plus: [160, 28, 64, 52], value: [56, 30, 96, 100] },
  draw(f, q) {
    const tilt = q.key * q.press;
    const [rx, ry, rw, rh] = [162, 30, 60, 100];
    const half = (top: boolean) => {
      const down = top ? Math.max(0, tilt) : Math.max(0, -tilt);
      const y = top ? ry : ry + rh / 2, s = top ? 1 : -1;
      return group([
        rect(rx, y, rw, rh / 2, top ? 10 : 10, { fill: { down: true, stops: down > 0.2 ? ['#d9d3c6', '#efe9dc'] : top ? ['#fdfcf6', '#e9e5db'] : ['#f5f1e8', '#b8b2a8'] } }),
        ...sign(rx + rw / 2, y + rh / 4 + down * 2, s, 16, '#2b2824', 3),
      ], { o: usable(q, s) ? 1 : 0.5 });
    };
    return [
      group([rect(44, 26, 196, 124, 26, { fill: '#36291c', o: 0.35 })], { blur: 12, t: move(0, 10) }),
      rect(44, 22, 196, 124, 26, { fill: '#aea9a3' }),
      rect(44, 16, 196, 124, 26, { fill: { angle: 65, stops: ['#fffdf7', '#d6d1c9'] } }),
      rect(45, 17, 194, 122, 25, { stroke: { down: true, stops: [['#ffffff', 0, 1], ['#665b50', 1, 0.2]] }, sw: 2 }),
      rect(64, 34, 14, 5, 2.5, { fill: { down: true, stops: ['#982f0c', '#ff7429'] } }),
      ...rolling(q, 106, 80, 64, '#2b2824'),
      ...range(6).map((i) => line(88 + i * 7, 122, 92 + i * 7, 116, '#827765', 1.2, { o: 0.7 })),
      rect(rx - 5, ry - 6, rw + 10, rh + 12, 15, { fill: '#433d38' }),
      rect(rx - 5, ry - 9, rw + 10, rh + 12, 15, { fill: '#222120', o: 0.7 }),
      group([half(true), half(false)], { t: `translate(0 ${ry + rh / 2}) scale(1 ${n2(1 - Math.abs(tilt) * 0.03)}) translate(0 ${-(ry + rh / 2)})` }),
      ...range(4).map((i) => line(rx + 20, ry + rh / 2 - 3 + i * 2, rx + 40, ry + rh / 2 - 3 + i * 2, '#978f84', 0.8)),
    ];
  },
};

/** A stack of lacquered blue cards: each one added drops onto the pile, each one taken lifts off. For counting things. */
export const stack: QuantityLook = {
  w: W, h: H, bleed: 60, sound: 'thud',
  stage: { fill: { angle: 45, stops: ['#eff5ff', '#bfcce5'] } },
  keys: { minus: [12, 45, 60, 60], plus: [208, 45, 60, 60], value: [88, 30, 104, 90] },
  draw(f, q) {
    const k = q.k < 1 ? q.k : 1, d = dir(q);
    const card = (y: number, s = 1, text = '', t?: string, o = 1) => group([
      rect(90, y + 4, 100, 66, 13, { fill: '#19306a' }),
      rect(90, y, 100, 66, 13, { fill: { angle: 75, stops: ['#5e87f9', '#2246ac'] } }),
      rect(91, y + 1, 98, 64, 12, { stroke: { down: true, stops: [['#ffffff', 0, 0.75], ['#ffffff', 0.4, 0.05], ['#000000', 1, 0.2]] }, sw: 1.5 }),
      path(`M${150} ${y}L176 ${y}L148 ${y + 66}L122 ${y + 66}Z`, { fill: '#ecfbff', o: 0.14 }),
      ...(text ? [label(140, y + 47, 42, text, '#ffffff')] : []),
    ], { t: [scaleAt(140, y + 33, s), t].filter(Boolean).join(' '), o });
    const under = Math.min(q.value - (d > 0 && k < 1 ? 1 : 0), 5);
    const key = (s: number, x: number) => {
      const p = held(q, s);
      return group([
        shade(x, CY + 30, 24, 6, 0.3, '#20386e'),
        circle(x, CY + p * 2, 26, { fill: { angle: 65, stops: ['#ffffff', '#e8ebf2'] } }),
        circle(x, CY + p * 2, 25, { stroke: '#ffffff', sw: 1.5 }),
        ...sign(x, CY + p * 2, s, 16, '#1c305d', 3),
      ], { o: usable(q, s) ? 1 : 0.45 });
    };
    const e = easeBack(k), lift = easeOut(k);
    return [
      shade(140, 122, 70, 10, 0.3, '#20386e'),
      ...range(Math.max(0, under - 1)).reverse().map((i) => card(42 + (i + 1) * 7, 1 - (i + 1) * 0.025)),
      card(42, 1, d > 0 && k < 1 ? String(q.from) : String(q.value)),
      ...(d > 0 && k < 1 ? [card(42, lerp(0.63, 1, e), String(q.value), `translate(${n2(70 * (1 - e))} ${n2(-60 * (1 - e))}) ${turn(16 * (1 - e), 140, 75)}`, clamp(k * 3))] : []),
      ...(d < 0 && k < 1 ? [card(42, lerp(1, 0.55, lift), String(q.from), `translate(${n2(-80 * lift)} ${n2(-60 * lift)}) ${turn(-18 * lift, 140, 75)}`, 1 - lift)] : []),
      key(-1, 42), key(1, 238),
    ];
  },
};

// Five columns by seven rows, a bit per lamp, left lamp first.
const GLYPHS = [
  [14, 17, 19, 21, 25, 17, 14], [4, 12, 4, 4, 4, 4, 14], [14, 17, 1, 2, 4, 8, 31], [30, 1, 1, 14, 1, 1, 30], [2, 6, 10, 18, 31, 2, 2],
  [31, 16, 16, 30, 1, 1, 30], [6, 8, 16, 30, 17, 17, 14], [31, 1, 2, 4, 8, 8, 8], [14, 17, 17, 14, 17, 17, 14], [14, 17, 17, 15, 1, 2, 12],
];
const AMBER = '#ffba53';
/** Amber lamps behind smoked glass; a new number takes over row by row from the top. For scores and timers. */
export const matrix: QuantityLook = {
  w: W, h: H, bleed: 30, sound: 'tick',
  stage: { fill: { radial: true, x: 0.65, y: 0, r: 1, stops: ['#3e2e1f', '#232120', '#111011'] }, dark: true },
  keys: { minus: [16, 43, 58, 64], plus: [206, 43, 58, 64], value: [84, 36, 112, 78] },
  draw(f, q) {
    const [to, was] = [String(q.value).padStart(2, '0'), String(q.from).padStart(2, '0')];
    const lamps = (lit: boolean) => [0, 1].flatMap((i) => range(7).flatMap((row) => {
      const ch = q.k > row / 8 ? to[i] : was[i];
      return range(5).filter((col) => ((GLYPHS[+ch][row] >> (4 - col)) & 1) === (lit ? 1 : 0))
        .map((col) => circle(98 + i * 52 + col * 9.5, 46 + row * 9.5, 3.7, { fill: lit ? AMBER : '#29251f' }));
    }));
    const key = (s: number, x: number) => {
      const p = held(q, s), c = p > 0.3 ? AMBER : '#f9f0db';
      const dots = s < 0 ? range(5).map((i) => [x - 12 + i * 6, CY]) : [...range(5).map((i) => [x - 12 + i * 6, CY]), [x, CY - 12], [x, CY - 6], [x, CY + 6], [x, CY + 12]];
      return group([
        rect(x - 29, 43 + p * 2, 58, 64, 11, { fill: { down: true, stops: ['#3a3837', '#181717'] } }),
        rect(x - 28, 44 + p * 2, 56, 62, 10, { stroke: { down: true, stops: [['#ffffff', 0, 0.25], ['#000000', 1, 0.3]] }, sw: 1.5 }),
        ...dots.map(([dx, dy]) => circle(dx, dy + p * 2, 1.8, { fill: c })),
      ], { o: usable(q, s) ? 1 : 0.5 });
    };
    return [
      group([rect(10, 32, 260, 96, 20, { fill: '#000000', o: 0.6 })], { blur: 12, t: move(0, 10) }),
      rect(6, 25, 268, 100, 22, { fill: '#363534' }),
      rect(7, 26, 266, 98, 21, { stroke: { down: true, stops: [['#ffffff', 0, 0.32], ['#000000', 1, 0.5]] }, sw: 1.5 }),
      rect(14, 33, 252, 84, 16, { fill: { angle: 45, stops: ['#1b1a19', '#080809'] } }),
      ...lamps(false),
      group(lamps(true), { blur: 3, o: 0.8 }),
      ...lamps(true),
      key(-1, 45), key(1, 235),
    ];
  },
};

/** A mint capsule that folds away to just its plus key at zero, and opens again when you add one. For a cart or a basket. */
export const capsule: QuantityLook = {
  w: W, h: H, bleed: 20, sound: 'pop',
  stage: { fill: { angle: 55, stops: ['#e3f5eb', '#a5d1bf'] } },
  keys: { minus: [34, 43, 64, 64], plus: [182, 43, 64, 64], value: [100, 43, 80, 64] },
  draw(f, q) {
    const k = easeInOut(q.k < 1 ? q.k : 1);
    const shut = q.value === q.min ? (q.from > q.min ? k : 1) : q.from === q.min && q.value > q.min ? 1 - k : 0;
    const w = lerp(232, 72, shut), x = 140 - w / 2, right = x + w;
    const p = (s: number) => held(q, s) * 2;
    return [
      group([rect(x, CY - 30, w, 68, 34, { fill: '#0a4638', o: 0.3 })], { blur: 9, t: move(0, 8) }),
      rect(x, CY - 36, w, 72, 36, { fill: { angle: 74, stops: ['#ffffff', '#eafaf1'] } }),
      rect(x + 1, CY - 35, w - 2, 70, 35, { stroke: { down: true, stops: [['#ffffff', 0, 1], ['#0f4436', 1, 0.15]] }, sw: 1.5 }),
      group([
        circle(x + 36, CY + p(-1), 26, { fill: '#d3ede3' }),
        ...sign(x + 36, CY + p(-1), -1, 16, '#083d30', 3),
        ...rolling(q, 140, CY, 40, '#083d30'),
      ], { o: 1 - clamp(shut * 2.5), clip: box(x, CY - 36, w, 72, 36) }),
      circle(right - 36, CY + 2 + p(1), 27, { fill: '#004d3c', o: 0.35 }),
      circle(right - 36, CY + p(1), 27, { fill: { angle: 50, stops: ['#2aa279', '#00614d'] } }),
      circle(right - 36, CY + p(1), 26, { stroke: { down: true, stops: [['#ffffff', 0, 0.5], ['#ffffff', 0.5, 0]] }, sw: 1.5 }),
      ...sign(right - 36, CY + p(1), 1, 18, '#ffffff', 3.2),
    ];
  },
};

/** A glass bar with a lens that slides over a short scale and magnifies the number under it. For a few neighbouring
 *  values, such as 1 to 5. */
export const glassScale: QuantityLook = {
  w: W, h: H, bleed: 40, sound: 'tick', mode: 'scale',
  stage: {
    fill: { angle: 35, stops: ['#162a4f', '#101126'] }, dark: true,
    draw: (w, h) => [glow(w * 0.35, h * 0.6, w * 0.6, '#395d9c', 0.9)],
  },
  keys: { minus: [14, 47, 56, 56], plus: [210, 47, 56, 56], value: [70, 40, 140, 70] },
  draw(f, q) {
    const n = Math.max(1, q.max - q.min);
    const at = (v: number) => lerp(86, 194, (v - q.min) / n);
    const lx = lerp(86, 194, q.drag), r = 23;
    const marks = (big: boolean) => range(n + 1).map((i) => label(at(q.min + i), CY + (big ? 9 : 6), big ? 25 : 17, String(q.min + i), big ? '#192f5b' : '#eef4ff'));
    const key = (s: number, x: number) => {
      const p = held(q, s);
      return group([
        circle(x, CY + p * 2, 26, { fill: '#e1f0ff', o: 0.14 + p * 0.1 }),
        circle(x, CY + p * 2, 25.5, { stroke: { down: true, stops: [['#f5fcff', 0, 0.6], ['#c8e4ff', 1, 0.3]] }, sw: 1.5 }),
        ...sign(x, CY + p * 2, s, 16, '#eef4ff', 2.6),
      ], { o: usable(q, s) ? 1 : 0.45 });
    };
    return [
      group([rect(10, 46, 260, 70, 35, { fill: '#060c1f', o: 0.5 })], { blur: 14, t: move(0, 8) }),
      rect(10, 38, 260, 74, 37, { fill: { angle: 75, stops: [['#dff6ff', 0, 0.24], ['#a4cbff', 0.53, 0.07], ['#e8f4ff', 1, 0.14]] } }),
      rect(10.5, 38.5, 259, 73, 36.5, { stroke: { down: true, stops: [['#ffffff', 0, 0.6], ['#e0f0ff', 0.5, 0.3], ['#c4dbff', 1, 0.45]] }, sw: 1.5 }),
      ...range(Math.round(108 / 6) + 1).flatMap((i) => [line(86 + i * 6, 48, 86 + i * 6, 53, '#e0f0ff', 1, { o: 0.6 }), line(86 + i * 6, 97, 86 + i * 6, 102, '#e0f0ff', 1, { o: 0.6 })]),
      ...marks(false),
      key(-1, 42), key(1, 238),
      glow(lx, CY, 50, '#619eff', 0.7),
      ellipse(lx, CY + 24, 20, 5, { fill: '#051851', o: 0.4 }),
      circle(lx, CY, r, { fill: { radial: true, x: 0.3, y: 0.25, r: 0.9, stops: ['#ffffff', '#cbdeff', '#8cafee', '#ffffff'] }, t: scaleAt(lx, CY, 1 + q.press * 0.09) }),
      // What is under the lens, seen bigger.
      group(marks(true), { clip: `M${n2(lx - r)} ${CY}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`, t: scaleAt(lx, CY, 1.12 + q.press * 0.09) }),
      ellipse(lx - 8, CY - 12, 7, 4, { fill: '#ffffff', o: 0.8, t: turn(-30, lx - 8, CY - 12) }),
    ];
  },
};
