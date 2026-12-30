// Progress scenes, for <ProgressArt look={…}> on both platforms. Each is an object with its own material and place
// (`stage`), draws its own readout, travels with weight when the value jumps, and has a finishing moment at the end.
// The frame carries:
//   v      the value 0 to 1 on a soft spring (it can pass 1 a little)    vel  its speed, for waves, sag and swing
//   press  a drop falling in, 0 to 1, before the value moves (looks with `fall`); nothing to draw at 0 or 1
//   v2     the finish, 0 to 1, from the moment the drawn value reaches the end; 1 while full
//   n      the total: 100 for a percentage, else the number of questions    text  "60%" or "3/5"
// Bars fill their container's width; rings and the flask have a natural size. useProgressFrame turns props into a frame.
import { useEffect, useState } from 'react';
import { useOnce, useSpring } from './hooks';
import { ball, BRASS, glow, lit, recess, ripple, round, screw, shade, shine, slab, STEEL, tone, type Tone } from './material';
import { seg, arc, box, circle, clamp, dotGrid, easeBack, easeOut, ellipse, group, hump, label, lerp, line, mix, move, n2, part, path, polar, poly, rand, range, rect, scaleAt, star, tick, turn, water, type Frame, type Scene, type Shape } from './scene';

export interface ProgressLook extends Scene {
  /** Milliseconds a drop takes to fall in before the value moves; the scene draws it with `press`. */
  fall?: number;
}

/** The frame for a progress scene: a soft spring carries the value to the new one (after the drop lands, for looks with
 *  `fall`), and the finish plays once when the drawn value arrives at the end. `moving` keeps the scene's clock running
 *  only while something moves. */
export function useProgressFrame(value: number, total: number, look: ProgressLook, still: boolean, follow = false) {
  const [landed, setLanded] = useState(value);
  const rising = !!look.fall && value > landed;
  useEffect(() => { if (!look.fall || value < landed) setLanded(value); }, [value, landed, look.fall]);
  const fall = useOnce(rising ? value : 0, look.fall ?? 1, still, () => setLanded(value));
  const at = rising ? landed : value;
  // Soft and a little underdamped: a jump from 60 to 100 travels for most of a second and settles with a small overshoot.
  // While a finger drags the object (`follow`) it stays close under the finger instead.
  const v = useSpring(clamp(at / total), still, follow ? { stiffness: 600, damping: 50 } : { stiffness: 18, damping: 8 });
  const full = at >= total && v.v > 0.98;
  const finish = useOnce(full, 1600, still);
  const shown = clamp(v.v);
  const text = total === 100 ? `${Math.round(shown * 100)}%` : `${Math.round(shown * total)}/${total}`;
  return {
    frame: { v: v.v, vel: v.vel, press: rising ? fall : 0, v2: finish, n: total, text },
    moving: v.vel !== 0 || rising || (finish > 0 && finish < 1),
    full,
  };
}

/** The value as a percentage, for objects that always read in percent. */
const pct = (f: Frame) => `${Math.round(clamp(f.v) * 100)}%`;
/** Shown only while the value is above zero. */
const some = (f: Frame) => (f.v > 0.004 ? 1 : 0);
/** Part of the finish, 0 to 1. */
const fin = (f: Frame, from: number, to: number) => part(f.v2, from, to);
/** Pieces to draw: one per question when there are few, else tenths. */
const pieces = (f: Frame, most: number) => (f.n > 1 && f.n <= most ? f.n : 10);
/** The readout centred above an object. */
const readout = (f: Frame, y: number, size: number, fill: string, look: Parameters<typeof label>[5] = {}) => label(f.w / 2, y, size, pct(f), fill, look);
/** Sparks thrown from a point, each on its own short loop, falling as they go. `up` aims them (0 is up). */
function sparks(x: number, y: number, t: number, n: number, reach: number, color: string, seed: number, up = 0, spread = 150): Shape[] {
  return range(n).map((i) => {
    const k = (t * (1.3 + rand(i, seed) * 1.4) + rand(i, seed + 1)) % 1;
    const a = up - spread / 2 + rand(i, seed + 2) * spread;
    const [px, py] = polar(x, y, reach * (0.4 + 0.6 * rand(i, seed + 3)) * k, a);
    const [qx, qy] = polar(x, y, reach * (0.4 + 0.6 * rand(i, seed + 3)) * Math.max(0, k - 0.12), a);
    const g = 26 * k * k;
    return line(qx, qy + g * 0.7, px, py + g, color, 1.4, { o: 1 - k });
  });
}
/** Debris flying out of a point once, as `k` goes 0 to 1. */
const burst = (x: number, y: number, k: number, n: number, reach: number, color: string, sw = 2, trail = 0.15): Shape[] =>
  k <= 0 || k >= 1 ? [] : range(n).map((i) => {
    const a = (i * 360) / n + rand(i, 9) * 20;
    const r = reach * (0.5 + 0.5 * rand(i, 8));
    const [x1, y1] = polar(x, y, r * easeOut(k), a);
    const [x2, y2] = polar(x, y, r * easeOut(Math.max(0, k - trail)), a);
    return line(x2, y2 + 20 * k * k, x1, y1 + 24 * k * k, color, sw, { o: 1 - k });
  });

// Glow ---------------------------------------------------------------------------------------------------------------
const IRIS: Tone = ['#ece6ff', '#9d84ff', '#5236e8'];
/** A thin slab of dark glass; a light runs along the track inside it, brightest at the end. Full, the light runs on into
 *  the glass's corner. The default. */
export const bar: ProgressLook = {
  h: 112, bleed: 30, sound: 'chime',
  stage: { fill: { radial: true, x: 0.5, y: 0.5, r: 0.85, stops: ['#1c1734', '#0c0a16', '#040406'] }, dark: true },
  draw(f) {
    const [L, R, T, B] = [6, f.w - 6, 18, 98];
    const [tl, tr, ty, th] = [L + 18, R - 18, 66, 12];
    const x = tl + th / 2 + clamp(f.v, 0, 1.01) * (tr - tl - th);
    const on = some(f);
    const run = fin(f, 0, 0.6);
    const r = 24;
    // From the right side's middle, up into the top right corner and along the top.
    const start = R - L - 2 * r + (Math.PI * r) / 2 + (B - T) / 2 - r;
    const per = 2 * (R - L + B - T - 4 * r) + 2 * Math.PI * r;
    const head = start - run * 150;
    return [
      shade(f.w / 2, B + 8, (R - L) * 0.45, 8, 0.7),
      ellipse((tl + x) / 2, B - 2, (x - tl) / 2 + 26, 22, { fill: { radial: true, stops: [[IRIS[1], 0, 0.75], [IRIS[1], 0.45, 0.35], [IRIS[1], 1, 0]] }, o: on }),
      rect(L, T, R - L, B - T, r, { fill: { down: true, stops: [['#ffffff', 0, 0.13], ['#ffffff', 0.5, 0.04], ['#ffffff', 1, 0.08]] }, stroke: { down: true, stops: [['#ffffff', 0, 0.55], ['#ffffff', 0.5, 0.1], ['#ffffff', 1, 0.3]] }, sw: 1.2 }),
      rect(tl, ty, tr - tl, th, th / 2, { fill: '#000000', o: 0.55, stroke: '#ffffff', sw: 0.8 }),
      group([rect(tl, ty, Math.max(th, x - tl + th / 2), th, th / 2, { fill: IRIS[1] })], { blur: 6, o: on }),
      rect(tl, ty, Math.max(th, x - tl + th / 2), th, th / 2, { fill: { stops: [[IRIS[2], 0], [IRIS[1], 0.7], [IRIS[0], 1]] }, o: on }),
      line(tl + 6, ty + 3.5, Math.max(tl + 6, x - 6), ty + 3.5, '#ffffff', 1.6, { o: 0.4 * on }),
      glow(x, ty + th / 2, 34, IRIS[0], 0.9 * on * (1 - run)),
      circle(x, ty + th / 2, 4, { fill: '#ffffff', o: on * (1 - run) }),
      group([path(box(L, T, R - L, B - T, r), { stroke: '#d8ccff', sw: 3, dash: `46 ${n2(per)}`, dashOffset: n2(46 - head) })], { blur: 2, o: hump(run) }),
      path(box(L, T, R - L, B - T, r), { stroke: '#ffffff', sw: 1.4, dash: `30 ${n2(per)}`, dashOffset: n2(30 - head), o: hump(run) }),
      label(tl, 52, 24, pct(f), '#ffffff', { anchor: 'start' }),
      tick(tr - 8, 45, 16, '#d8ccff', fin(f, 0.3, 0.7)),
    ];
  },
};

// Liquid tube --------------------------------------------------------------------------------------------------------
/** A borosilicate glass tube with knurled caps: a brass valve fills it with a sea-blue wave and rising bubbles. Full, a
 *  spring vent on the right pops up and throws a drop. */
export const tube: ProgressLook = {
  h: 136, bleed: 30, idle: true, sound: 'drop',
  stage: { fill: { down: true, stops: ['#f8fbfe', '#e8f0f7', '#d5e2ee'] }, draw: (w, h) => [rect(0, h * 0.74, w, h * 0.26, 0, { fill: { down: true, stops: [['#b9cddf', 0, 0.55], ['#b9cddf', 1, 0]] } })] },
  draw(f) {
    const [L, R, T, H] = [36, f.w - 30, 64, 40];
    const M = T + H / 2;
    const x = L + 6 + clamp(f.v, 0, 1.01) * (R - L - 10);
    const [on, t] = [some(f), f.t];
    const lean = clamp(f.vel * 18, -8, 8);
    const ripple = 1.4 + Math.min(4, Math.abs(f.vel) * 10);
    const liquid = (dx: number, phase: number) => {
      const top = range(17).map((i): [number, number] => [L + ((x + dx - L) * i) / 16, T + 4 + Math.sin(i * 0.8 + t * 4 + phase) * 1.4]);
      const front = range(9).map((i): [number, number] => [x + dx + Math.sin(i * 1.1 + t * 7 + phase) * ripple + (0.5 - i / 8) * lean, T + 4 + ((H - 4) * i) / 8]);
      return poly([[L - 4, T + H + 4], [L - 4, T + 4], ...top, ...front, [x + dx, T + H + 4]]);
    };
    const lift = 9 * easeBack(fin(f, 0, 0.3));
    const d = fin(f, 0.12, 0.85);
    const [dx, dy] = [R - 13 + 22 * d, T - 22 - lift + 54 * d * d - 44 * d];
    const cap = (cx: number) => [
      rect(cx - 8, T - 5, 16, H + 10, 4, { fill: { stops: ['#7b8594', '#eef1f5', '#b9c2d0', '#6f7888'] } }),
      ...range(6).map((i) => line(cx - 6 + i * 2.4, T - 3, cx - 6 + i * 2.4, T + H + 3, '#4b5361', 0.6, { o: 0.45 })),
    ];
    return [
      group([ellipse(lerp(L, x, 0.5), T + H + 22, (x - L) * 0.55, 6, { fill: '#2ad6d0' })], { blur: 6, o: 0.35 * on }),
      shade(f.w / 2, T + H + 14, (R - L) * 0.5, 6, 0.28, '#20405e'),
      rect(L, T, R - L, H, H / 2, { fill: { down: true, stops: [['#ffffff', 0, 0.85], ['#e3edf6', 0.6, 0.55], ['#ffffff', 1, 0.8]] } }),
      group([
        path(liquid(4, 2), { fill: '#7fdcff', o: 0.55 * on }),
        path(liquid(0, 0), { fill: { stops: ['#1166ff', '#14b8ee', '#22e6b4'] }, o: on }),
        ...range(18).map((i) => {
          const bx = L + 6 + rand(i) * (R - L - 12);
          const k = (t * (0.25 + rand(i, 2) * 0.4) + rand(i, 3)) % 1;
          return circle(bx + Math.sin(k * 9 + i) * 1.5, T + H - 3 - k * (H - 8), 0.8 + rand(i, 4) * 1.6, { fill: '#ffffff', o: bx < x - 4 ? 0.75 * (1 - k * 0.5) : 0 });
        }),
        ...range(25).map((i) => line(L + 10 + i * ((R - L - 20) / 24), T + H - 2, L + 10 + i * ((R - L - 20) / 24), T + H - (i % 5 ? 5 : 9), '#6f93b3', 0.9, { o: 0.7 })),
      ], { clip: box(L, T, R - L, H, H / 2) }),
      line(L + 14, T + 5, R - 14, T + 5, '#ffffff', 3, { o: 0.9 }),
      line(L + 14, T + H - 4, R - 14, T + H - 4, '#ffffff', 1.2, { o: 0.55 }),
      rect(L, T, R - L, H, H / 2, { stroke: { down: true, stops: ['#c7d7e6', '#8eaac2'] }, sw: 1.4 }),
      // The brass valve on the left.
      rect(L - 30, M - 4.5, 22, 9, 2, { fill: lit(BRASS) }),
      rect(L - 31, M - 7, 5, 14, 1.5, { fill: lit(BRASS) }),
      rect(L - 22, M - 15, 4, 11, 1, { fill: lit(BRASS) }),
      ellipse(L - 20, M - 16, 9, 2.8, { fill: lit(BRASS), stroke: BRASS[2], sw: 0.8 }),
      ...cap(L), ...cap(R),
      // The spring vent and its drop.
      rect(R - 19, T - 6, 12, 5, 1.5, { fill: lit(STEEL) }),
      rect(R - 14.5, T - 13 - lift, 3, 8 + lift, 1, { fill: lit(STEEL) }),
      rect(R - 18, T - 16 - lift, 10, 4, 2, { fill: f.v2 > 0 ? '#1fd3b0' : lit(STEEL) }),
      group([path('M0 -6C0 -6 -4 -1 -4 1.5A4 4 0 0 0 4 1.5C4 -1 0 -6 0 -6Z', { fill: { down: true, stops: ['#9ff5e6', '#18c9b0'] } }), circle(-1.3, 0.5, 1, { fill: '#ffffff' })],
        { t: move(dx, dy), o: d > 0 && d < 1 ? 1 : 0 }),
      readout(f, 40, 26, f.v2 > 0 ? '#0ea893' : '#1d2b45'),
    ];
  },
};

// Fuse ---------------------------------------------------------------------------------------------------------------
/** A hemp fuse burns along a forged-iron groove with a white-hot spark, smoke and bouncing sparks; at the end it hits a
 *  brass detonator, which bursts in a ring of fire and throws off its cap. */
export const fuse: ProgressLook = {
  h: 132, bleed: 44, idle: true, sound: 'thud',
  stage: { fill: { radial: true, x: 0.5, y: 0.62, r: 0.9, stops: ['#2e1d11', '#150e09', '#070504'] }, dark: true },
  draw(f) {
    const [L, R, T, B] = [6, f.w - 6, 60, 114];
    const M = (T + B) / 2;
    const a = L + 20;
    const cx = R - 28;
    const x = a + clamp(f.v) * (cx - 14 - a);
    const burning = some(f) * (1 - fin(f, 0, 0.06));
    const fly = fin(f, 0.04, 0.8);
    const hop = -70 * 4 * fly * (1 - fly);
    const flash = hump(fin(f, 0, 0.3));
    const capShapes = [
      rect(cx - 15, M - 15, 30, 30, 5, { fill: lit(BRASS), stroke: '#6b4512', sw: 1 }),
      group(range(8).map((i) => path(poly([[cx - 26 + i * 8, M + 12], [cx - 21 + i * 8, M + 12], [cx - 13 + i * 8, M - 12], [cx - 18 + i * 8, M - 12]]), { fill: '#1d1a16' })),
        { clip: box(cx - 10, M - 9, 20, 18, 2) }),
      rect(cx - 10, M - 9, 20, 18, 2, { stroke: '#7d5218', sw: 1 }),
      line(cx - 12, M - 13, cx + 12, M - 13, '#fff0c0', 1.2, { o: 0.7 }),
      circle(cx + 10, M - 11, 1.8, { fill: burning ? '#ff3b2f' : '#5a1410' }),
    ];
    return [
      glow(x, M, 110, '#ff7a1a', 0.4 * burning),
      glow(cx, M, 150, '#ff8a2a', flash),
      shade(f.w / 2, B + 6, (R - L) * 0.5, 7, 0.7),
      ...slab(L, T, R - L, B - T, 10, ['#5b5550', '#35312d', '#1a1816'], 4),
      rect(L + 14, T + 5, R - L - 28, 3.5, 1.5, { fill: lit(tone('#b8733a')) }),
      rect(L + 14, B - 8.5, R - L - 28, 3.5, 1.5, { fill: lit(tone('#b8733a')) }),
      ...[[L + 7, T + 7], [R - 7, T + 7], [L + 7, B - 7], [R - 7, B - 7]].flatMap(([sx, sy]) => screw(sx, sy, 2.6)),
      ...recess(a - 8, M - 9, cx - a - 6, 18, 9),
      group([line(a, M, x, M, '#ff6a10', 8)], { blur: 5, o: 0.9 * some(f) }),
      // A gradient needs a box with height, so lines that carry one are thin rects.
      rect(a, M - 2.5, Math.max(0, x - a), 5, 2.5, { fill: { stops: [['#c2400c', 0], ['#ff7a1c', 0.7], ['#ffd27a', 1]] }, o: some(f) }),
      line(a, M - 1.2, x, M - 1.2, '#fff1c0', 1, { o: 0.6 * some(f) }),
      rect(x, M - 4, Math.max(0, cx - 16 - x), 8, 4, { fill: { down: true, stops: ['#ecca8e', '#b88d52', '#6e4e26'] } }),
      ...range(Math.max(0, Math.floor((cx - 16 - x) / 4))).map((i) => line(x + 3 + i * 4, M - 3.5, x + 5.5 + i * 4, M + 3.5, '#6e4e26', 1.2, { o: 0.75 })),
      group(range(5).map((i) => {
        const k = (f.t * 0.45 + i / 5) % 1;
        return circle(x - 8 * k + Math.sin(k * 6 + i) * 4, M - 10 - k * 44, 3 + k * 9, { fill: '#a49d94', o: 0.4 * (1 - k) });
      }), { blur: 3, o: burning }),
      group([
        ...sparks(x, M, f.t, 18, 40, '#ffd27a', 3, 0, 300),
        glow(x, M, 20, '#fff1c0'),
        path(star(x, M, 8, 10, 3, f.t * 600), { fill: '#fff6d8' }),
        circle(x, M, 3, { fill: '#ffffff' }),
      ], { o: burning }),
      rect(cx - 17, M - 17, 34, 34, 6, { fill: '#100c09' }),
      group(capShapes, { t: `${move(fly * 10, hop)} ${turn(fly * 360, cx, M)}` }),
      // The blast, about 700 ms: a white-hot flash, a thick ring of fire, sparks with trails and a puff of smoke.
      group(range(8).map((i) => {
        const k = fin(f, 0.08, 0.6);
        const [px, py] = polar(cx, M, 10 + 26 * easeOut(k) * (0.6 + 0.4 * rand(i, 11)), i * 45 + 20);
        return circle(px, py - 14 * k, 6 + 14 * easeOut(k), { fill: '#6d6259', o: 0.55 * hump(k) });
      }), { blur: 4 }),
      group([circle(cx, M, lerp(8, 58, easeOut(fin(f, 0, 0.35))), { stroke: '#ff7a1a', sw: 16 * (1 - fin(f, 0, 0.35)) + 0.5 })], { blur: 3, o: 1 - fin(f, 0.2, 0.35) }),
      circle(cx, M, lerp(8, 58, easeOut(fin(f, 0, 0.35))), { stroke: { radial: true, stops: [['#fff1c0', 0.8], ['#ff9a2a', 0.95], ['#d8460c', 1]] }, sw: 9 * (1 - fin(f, 0, 0.35)) + 0.3, o: 1 - fin(f, 0.25, 0.35) }),
      glow(cx, M, 70, '#ffffff', hump(fin(f, 0, 0.16))),
      circle(cx, M, 16 * hump(fin(f, 0, 0.12)), { fill: '#ffffff' }),
      ...burst(cx, M, fin(f, 0, 0.45), 24, 90, '#ffd27a', 2.2, 0.3),
      ...burst(cx, M, fin(f, 0.02, 0.4), 12, 60, '#ffffff', 1.4, 0.25),
      readout(f, 38, 24, f.v2 > 0 ? '#ffd66b' : '#ffbf73', { face: 'mono' }),
    ];
  },
};

// Zipper -------------------------------------------------------------------------------------------------------------
/** A brass zip on stitched denim: the teeth mesh behind the slider and open into a V of canvas lining ahead of it, and the
 *  leather pull swings with speed. Full, the slider hits the top stop, bounces and glints. */
export const zipper: ProgressLook = {
  h: 132, bleed: 30, sound: 'click',
  stage: { fill: { angle: 120, stops: ['#32568d', '#243f6d', '#172a4c'] }, dark: true, draw: (w, h) => [path(range(Math.ceil((w + h) / 5)).map((i) => seg(i * 5 - h, h, i * 5, 0)).join(''), { stroke: '#ffffff', sw: 1, o: 0.05 })] },
  draw(f) {
    const [L, R, T, B] = [6, f.w - 6, 52, 116];
    const M = (T + B) / 2;
    const [a, e] = [L + 18, R - 18];
    const knock = hump(fin(f, 0, 0.3));
    const sx = a + 34 + clamp(f.v) * (e - a - 46) - knock * 5;
    const open = Math.min(18, (e - sx) * 0.14);
    const swing = clamp(f.vel * 70, -28, 28) + Math.sin(f.v2 * Math.PI * 4) * (1 - f.v2) * 22 * (f.v2 > 0 ? 1 : 0);
    const pitch = 5.2;
    const spread = (tx: number) => clamp((tx - sx) / Math.max(1, e - sx)) * open;
    const teeth = range(Math.floor((e - a) / pitch)).map((i) => {
      const tx = a + i * pitch;
      const up = i % 2 === 0;
      const o = spread(tx);
      const y = tx < sx ? M + (up ? -5.8 : -3.2) : up ? M - 11 - o : M + 2 + o;
      return rect(tx, y, 4.4, 9, 1.4, { fill: { down: true, stops: ['#fff0b8', '#e2b45a', '#8a5f1c'] } });
    });
    const glint = fin(f, 0.2, 0.8);
    return [
      shade(f.w / 2, B + 4, (R - L) * 0.5, 6, 0.5),
      rect(L, T, R - L, B - T, 10, { fill: { down: true, stops: ['#22406e', '#1a3258', '#142744'] }, stroke: '#0d1a30', sw: 1 }),
      ...[T + 5, T + 9, B - 9, B - 5].map((y) => line(L + 8, y, R - 8, y, '#e7b85e', 1.1, { dash: '4 3' })),
      ...[[L + 8, T + 16], [R - 8, T + 16], [L + 8, B - 16], [R - 8, B - 16]].flatMap(([x, y]) => [circle(x, y + 0.8, 3.6, { fill: '#000000', o: 0.35 }), circle(x, y, 3.4, { fill: round(tone('#c0713f')) })]),
      // Tapes: closed behind the slider, opening ahead of it.
      rect(a - 4, M - 11, sx - a + 4, 22, 3, { fill: '#0f1b31' }),
      path(poly([[sx, M - 11], [e + 4, M - 16 - open], [e + 4, M + 16 + open], [sx, M + 11]]), { fill: '#0f1b31' }),
      path(poly([[sx, M], [e + 4, M - open + 1], [e + 4, M + open - 1]]), { fill: '#efe5cf' }),
      group(range(Math.ceil((e - sx) / 5) + 1).map((i) => path(`M${n2(sx + i * 5)} ${M - 16}L${n2(sx + i * 5 + 3)} ${M}L${n2(sx + i * 5)} ${M + 16}`, { stroke: '#c9b994', sw: 0.9 })),
        { clip: poly([[sx, M], [e + 4, M - open + 1], [e + 4, M + open - 1]]) }),
      ...teeth,
      rect(e + 2, M - 12, 7, 24, 1.5, { fill: lit(BRASS) }),
      // The slider: narrow end out of the closed teeth, wide end over the open ones.
      group([
        path(`M${n2(sx - 16)} ${M - 7}L${n2(sx + 8)} ${M - 12}Q${n2(sx + 14)} ${M - 12} ${n2(sx + 14)} ${M - 6}V${M + 6}Q${n2(sx + 14)} ${M + 12} ${n2(sx + 8)} ${M + 12}L${n2(sx - 16)} ${M + 7}Z`, { fill: lit(BRASS), stroke: '#6b4512', sw: 0.8 }),
        path(`M${n2(sx - 10)} ${M - 3.5}L${n2(sx + 8)} ${M - 6}V${M + 6}L${n2(sx - 10)} ${M + 3.5}Z`, { fill: '#ffffff', o: 0.22 }),
        group([
          rect(sx - 44, M - 6.5, 36, 13, 6.5, { fill: { down: true, stops: ['#e19a5c', '#b4652c', '#733712'] } }),
          rect(sx - 42, M - 4.5, 32, 9, 4.5, { stroke: '#f3c79a', sw: 0.8, dash: '2 2', o: 0.8 }),
          circle(sx - 36, M, 2.4, { fill: '#3b1a07' }),
          circle(sx - 8, M, 3.4, { fill: lit(BRASS) }),
        ], { t: turn(swing, sx - 8, M) }),
      ], { t: scaleAt(sx, M, 1.3) }),
      glow(sx + 4, M - 8, 26, '#fff4c8', hump(glint)),
      path(star(sx + 4, M - 8, 4, 12 * hump(glint), 2 * hump(glint)), { fill: '#ffffff' }),
      readout(f, 38, 24, f.v2 > 0 ? '#ffd66b' : '#eef3ff', { face: 'mono' }),
    ];
  },
};

// Ink brush ----------------------------------------------------------------------------------------------------------
const INKC = '#15120f';
/** A wolf-hair brush paints a dry, seven-strand stroke across a mounted scroll; full, it lifts off the paper and a red seal
 *  stamps the right corner. */
export const brush: ProgressLook = {
  h: 136, bleed: 60, sound: 'thud',
  stage: {
    fill: { radial: true, x: 0.5, y: 0.4, r: 0.9, stops: ['#fffdf4', '#f3ead8', '#e2d3b7'] },
    draw: (w, h) => range(30).map((i) => path(`M${n2(rand(i) * w)} ${n2(rand(i, 2) * h)}q${n2(8 + rand(i, 3) * 14)} ${n2(-4 + rand(i, 4) * 8)} ${n2(18 + rand(i, 5) * 22)} ${n2(-2 + rand(i, 6) * 4)}`, { stroke: '#a8895f', sw: 0.6, o: 0.2 })),
  },
  draw(f) {
    const [L, R, T, B] = [16, f.w - 16, 58, 118];
    const M = (T + B) / 2;
    const [a, e] = [L + 10, R - 10];
    const x = a + 8 + clamp(f.v) * (e - a - 16);
    const lift = easeOut(fin(f, 0, 0.35));
    const stamp = fin(f, 0.3, 0.52);
    const on = some(f);
    const step = 5;
    const strand = (j: number) => {
      const y0 = M - 12 + j * 4;
      const edge = j === 0 || j === 6;
      const pts = range(Math.max(2, Math.floor((x - a - 8) / step)) + 1).map((i): [number, number] => [Math.min(x, a + 8 + i * step), y0 + Math.sin(i * 0.35 + j) * 0.9 + (rand(i, j + 1) - 0.5) * 1.2]);
      // Edge strands run dry: long gaps of bare paper, the flying white of a fast stroke.
      return path(poly(pts, false), { stroke: INKC, sw: edge ? 2.6 : 4.6, dash: edge ? `${n2(14 + rand(j) * 20)} ${n2(6 + rand(j, 2) * 10)}` : `${n2(60 + rand(j) * 80)} ${n2(1 + rand(j, 2) * 3)}`, o: edge ? 0.75 : 0.95 });
    };
    const sx = e - 24;
    return [
      shade(f.w / 2, B + 6, (R - L) * 0.5, 7, 0.3, '#5a3a1a'),
      rect(L, T, R - L, B - T, 2, { fill: { down: true, stops: ['#efe2c4', '#dfcca5'] } }),
      group(range(Math.ceil((R - L) / 8)).map((i) => path(star(L + 4 + i * 8, T + 3, 4, 2, 0.8), { fill: '#b79763', o: 0.45 })), {}),
      rect(a, T + 6, e - a, B - T - 12, 1, { fill: '#fbf7ec' }),
      rect(a + 3, T + 9, e - a - 6, B - T - 18, 0, { stroke: '#c0392b', sw: 0.9 }),
      rect(a + 5.5, T + 11.5, e - a - 11, B - T - 23, 0, { stroke: '#c0392b', sw: 0.5, o: 0.7 }),
      ...range(7).map((i) => line(a + ((e - a) * (i + 1)) / 8, T + 12, a + ((e - a) * (i + 1)) / 8, B - 12, '#e6d9bd', 0.6)),
      ...[L - 2, R + 2].flatMap((rx) => [
        rect(rx - 4, T - 8, 8, B - T + 16, 3, { fill: { stops: ['#2a1208', '#7a3f1e', '#3b1d0e'] } }),
        rect(rx - 5, T - 13, 10, 6, 2.5, { fill: { stops: ['#c9bb9b', '#f7f0de', '#cfc0a0'] } }),
        rect(rx - 5, B + 7, 10, 6, 2.5, { fill: { stops: ['#c9bb9b', '#f7f0de', '#cfc0a0'] } }),
      ]),
      group([rect(a + 6, M - 12, x - a - 4, 24, 12, { fill: '#3b342e' })], { blur: 4, o: 0.22 * on }),
      group([...range(7).map(strand), ellipse(x - 2, M, 4.5, 13, { fill: INKC }),
        ...range(9).map((i) => circle(a + 14 + rand(i, 3) * (x - a - 20), M + (rand(i, 4) > 0.5 ? 13 : -13) + rand(i, 5) * 3, 0.6 + rand(i, 6), { fill: INKC, o: x - a > 30 ? 0.7 : 0 }))], { o: on }),
      group([
        line(4, -6, 34, -62, '#c79a55', 5),
        line(5, -9, 33, -60, '#efc887', 1.6, { o: 0.7 }),
        ...[-24, -42].map((k) => line(4 + (k / -62) * 30 - 2.5, -6 + k * 0.9, 4 + (k / -62) * 30 + 3, -6 + k * 0.9 + 1.5, '#8a6230', 1.5)),
        path('M-1 4C-4 -2 -1 -8 3 -11L8 -7C7 -1 3 3 -1 4Z', { fill: INKC }),
      ], { t: `${move(x, M + 4 - lift * 30)} ${turn(lift * 12)}`, o: 1 - fin(f, 0.2, 0.45) }),
      group([
        rect(sx - 14, M - 14, 28, 28, 2.5, { fill: '#c0302a' }),
        rect(sx - 11, M - 11, 22, 22, 1.5, { stroke: '#f6e5d6', sw: 1.3 }),
        tick(sx, M + 0.5, 15, '#f6e5d6'),
        ...range(5).map((i) => circle(sx - 14 + rand(i, 7) * 28, M - 14 + rand(i, 8) * 28, 0.6 + rand(i, 9) * 0.8, { fill: '#c0302a', o: stamp >= 1 ? 0.8 : 0 })),
      ], { t: `${scaleAt(sx, M, lerp(1.8, 1, easeOut(stamp)))} ${turn(-6, sx, M)}`, o: stamp > 0 ? Math.min(1, stamp * 4) : 0 }),
      readout(f, 40, 28, f.v2 > 0 ? '#b8322a' : '#2a2420', { face: 'serif' }),
    ];
  },
};

// Building blocks ----------------------------------------------------------------------------------------------------
const LEGO = ['#ef3b3b', '#1f6fe5', '#22b24c', '#ff8a1c'];
const OUTLINE = '#1a1712';
/** A toy baseplate with a slot per answer: bricks drop in from above as the value passes them, squash and puff dust on
 *  landing; the last one is gold. Full, the row hops in a wave and 8-bit stars fly. */
export const bricks: ProgressLook = {
  h: 140, bleed: 60, sound: 'pop',
  stage: {
    fill: { radial: true, x: 0.5, y: 0.45, r: 0.9, stops: ['#fff3a6', '#ffe15a', '#ffcb22'] },
    draw: (w, h) => dotGrid(w, h, 9, 0.9, '#b37a00', 0.2),
  },
  draw(f) {
    const n = pieces(f, 12);
    const [L, R, T, B] = [8, f.w - 14, 68, 124];
    const gw = (R - L - 10) / n;
    const [top, bh] = [T + 12, B - T - 20];
    const stars = fin(f, 0.05, 0.85);
    const brick = (i: number): Shape[] => {
      const lt = clamp(f.v * n - i);
      if (lt <= 0) return [];
      const land = clamp((f.v * n - i - 1) * 2.5);
      const k = hump(land) * 0.16;
      const hop = -12 * hump(clamp(f.v2 * 1.8 - (i / n) * 0.8));
      const bx = L + 5 + i * gw + 1.5;
      const bw = gw - 3;
      const base = i === n - 1 ? '#ffc21a' : LEGO[i % 4];
      const [hi, lo] = [mix(base, '#ffffff', 0.35), mix(base, '#000000', 0.35)];
      return [
        group([
          ...[0.28, 0.72].flatMap((p) => [rect(bx + bw * p - bw * 0.13, top - 4, bw * 0.26, 5, 1.5, { fill: lo, stroke: OUTLINE, sw: 1 }), ellipse(bx + bw * p, top - 4, bw * 0.13, 1.5, { fill: hi })]),
          rect(bx, top, bw, bh, 3, { fill: lo, stroke: OUTLINE, sw: 1.2 }),
          rect(bx, top, bw, bh - 3.5, 3, { fill: { down: true, stops: [hi, base, base] } }),
          line(bx + 2.5, top + 3, bx + bw - 2.5, top + 3, '#ffffff', 1.4, { o: 0.65 }),
        ], { t: `${move(0, -80 * (1 - lt) ** 2 + hop)} ${scaleAt(bx + bw / 2, top + bh, 1 + k * 0.6, 1 - k)}` }),
        ...(land > 0 && land < 1 ? [-1, 1].map((s) => circle(bx + bw / 2 + s * (bw / 2 + 2 + 5 * land), top + bh - 3, 2.5 + 3 * land, { fill: '#ffffff', stroke: OUTLINE, sw: 1, o: 1 - land })) : []),
      ];
    };
    return [
      rect(L + 5, T + 5, R - L, B - T, 10, { fill: OUTLINE }),
      rect(L, T, R - L, B - T, 10, { fill: '#fffaeb', stroke: OUTLINE, sw: 3 }),
      ...range(n).flatMap((i) => [rect(L + 5 + i * gw + 2, top - 2, gw - 4, bh + 2, 3, { fill: '#efe8d2' }), circle(L + 5 + (i + 0.5) * gw, top + bh / 2, 2.2, { fill: '#dcd3b8' })]),
      ...range(n).flatMap(brick),
      ...range(stars > 0 && stars < 1 ? 16 : 0).map((i) => {
        const [px, py] = polar(f.w / 2, T + 6, 26 + (f.w * 0.32) * easeOut(stars) * (0.6 + 0.4 * rand(i)), -80 + (i / 15) * 160);
        return rect(Math.round(px / 3) * 3, Math.round((py + 30 * stars * stars) / 3) * 3, 6, 6, 0, { fill: [...LEGO, '#ffc21a'][i % 5], stroke: OUTLINE, sw: 1, o: 1 - part(stars, 0.7, 1) });
      }),
      group([
        label(f.w / 2 + 2.5, 46.5, 30, pct(f), OUTLINE),
        label(f.w / 2, 44, 30, pct(f), f.v2 > 0 ? '#ff3b30' : '#ffffff'),
      ], { t: scaleAt(f.w / 2, 34, 1 + hump(fin(f, 0, 0.35)) * 0.25) }),
    ];
  },
};

// Laser --------------------------------------------------------------------------------------------------------------
const COPPER: Tone = ['#ffc39a', '#c8743f', '#6b3112'];
/** A CNC laser head rides twin rails and burns a white-hot line into a titanium slot; it glows orange and cools to deep red
 *  behind, with sparks at the beam. Full, the beam flares through the end, switches off and the line cools. */
export const laser: ProgressLook = {
  h: 144, bleed: 44, idle: true, sound: 'zap',
  stage: { fill: { radial: true, x: 0.45, y: 0.35, r: 0.9, stops: ['#1c2c3b', '#0b131b', '#04070a'] }, dark: true },
  draw(f) {
    const [L, R] = [6, f.w - 6];
    const [a, e] = [L + 16, R - 16];
    const [sy, sh] = [82, 14];
    const M = sy + sh / 2;
    const x = a + 2 + clamp(f.v) * (e - a - 4);
    const flare = hump(fin(f, 0, 0.35));
    const on = some(f) * (1 - fin(f, 0.3, 0.45));
    const cool = fin(f, 0.3, 1);
    return [group([
      ...[24, 34].map((y) => rect(L, y - 1.5, R - L, 3, 1.5, { fill: { down: true, stops: ['#e6ecf2', '#7b8796', '#3a434e'] } })),
      line(L, 29, R, 29, '#8796a6', 2.2, { dash: '1.4 1.8' }),
      shade(f.w / 2, 116, (R - L) * 0.5, 6, 0.7),
      ...slab(L, 70, R - L, 38, 9, ['#5e6974', '#39424c', '#1d2329'], 4),
      ...range(Math.floor((R - L - 28) / 6)).map((i) => line(L + 14 + i * 6, 73, L + 14 + i * 6, i % 5 ? 75.5 : 77.5, '#b4c0cc', 0.8, { o: 0.6 })),
      ...screw(L + 8, 102, 2.4), ...screw(R - 8, 102, 2.4),
      ...recess(a, sy, e - a, sh, 6, '#07090c'),
      group([rect(a, sy, Math.max(sh, x - a), sh, 6, { fill: { stops: [['#4a0d04', 0], ['#b2300c', 0.55], ['#ff7a1e', 0.86], ['#fff3cf', 1]] } }),
        rect(a, sy, Math.max(sh, x - a), sh, 6, { fill: { stops: ['#5a1606', '#b9461a', '#e89a48'] }, o: cool })], { o: some(f) }),
      group([rect(Math.max(a, x - 40), sy + 2, Math.min(40, x - a), sh - 4, 5, { fill: '#ff8a3a' })], { blur: 5, o: 0.8 * on }),
      group([line(x, 52, x, M, '#5fdcff', 9 + flare * 22)], { blur: 4, o: 0.9 * on }),
      line(x, 52, x, M, '#bdf1ff', 4 + flare * 6, { o: on }),
      line(x, 52, x, M, '#ffffff', 1.8, { o: on }),
      glow(x, M, 26 + flare * 30, '#c6f3ff', on),
      glow(x, M, 18, '#ffb070', 0.8 * on),
      circle(x + 13, M, 1.6, { fill: '#ff2a2a', o: on * (1 - flare) }), glow(x + 13, M, 6, '#ff2a2a', 0.8 * on * (1 - flare)),
      group(sparks(x, M, f.t, 16, 30 + flare * 20, '#ffd890', 4, 0, 200), { o: on }),
      // The end: sparks spray back along the slot and the cut spot cools slowly, white to orange to dark red.
      ...range(26).map((i) => {
        const k = fin(f, 0.04 + rand(i, 12) * 0.12, 0.5 + rand(i, 13) * 0.2);
        const far = (30 + rand(i, 14) * (e - a) * 0.45) * easeOut(k);
        const [px, py] = [e - far, M - (10 + rand(i, 15) * 26) * Math.sin(k * Math.PI * 0.9)];
        return line(px + 7 * (1 - k), py + 2, px, py, rand(i, 16) > 0.5 ? '#ffe2a8' : '#ff9a3a', 1.6, { o: k > 0 && k < 1 ? 1 - k : 0 });
      }),
      glow(e, M, 34 + flare * 60, '#c6f3ff', flare),
      glow(e - 4, M, 30, mix('#ffd9a0', '#c2300c', cool), 0.9 * (1 - cool) * some(f) * (f.v2 > 0 ? 1 : 0)),
      ellipse(e - 5, M, 6, 4, { fill: mix('#fff6dc', '#7a1a06', cool), o: (1 - cool * 0.7) * (f.v2 > 0 ? 1 : 0) }),
      // The head on its carriage.
      group([
        rect(x - 18, 18, 36, 22, 4, { fill: lit(['#59626d', '#2d343c', '#151a1f']), stroke: '#0b0e12', sw: 1 }),
        ...range(6).map((i) => line(x - 12 + i * 4.8, 21, x - 12 + i * 4.8, 37, '#3fd8ff', 1.6, { o: 0.85 })),
        rect(x - 7, 40, 14, 5, 1.5, { fill: lit(STEEL) }),
        path(`M${n2(x - 6)} 45L${n2(x + 6)} 45L${n2(x + 2.5)} 53L${n2(x - 2.5)} 53Z`, { fill: lit(COPPER) }),
      ], { t: move(0, -4 * cool) }),
    ], { t: move(0, 26) }),
      readout(f, 28, 22, f.v2 > 0 ? '#ffc27a' : '#7fe3ff', { face: 'mono' }),
    ];
  },
};

// Split flaps --------------------------------------------------------------------------------------------------------
/** Black anodised flip cards in an aluminium housing: each folds over from dark "00" to orange with its number as the
 *  value passes it, and a ratchet turns at the side. Full, the status light turns green and a sheen runs across. */
export const flaps: ProgressLook = {
  h: 132, bleed: 24, sound: 'chime',
  stage: { fill: { angle: 120, stops: ['#f5f2ed', '#e7e2d9', '#d6cfc2'] } },
  draw(f) {
    const n = pieces(f, 12);
    const [L, R, T, B] = [6, f.w - 14, 54, 118];
    const H = (T + B) / 2;
    const [a, e] = [L + 18, R - 8];
    const gw = (e - a) / n;
    const [ct, cb] = [T + 9, B - 9];
    const num = (i: number) => String(f.n > 1 && f.n <= 12 ? i + 1 : Math.round(((i + 1) * 100) / n));
    const size = gw < 24 ? 10 : 13;
    const face = (i: number, on: boolean, half: 'top' | 'bottom', x: number, w: number) => group([
      rect(x, ct, w, cb - ct, 3, { fill: { down: true, stops: on ? ['#ff8442', '#ff5a1f', '#de3f0e'] : ['#3d3f44', '#2b2d31', '#1f2125'] } }),
      label(x + w / 2, H + size * 0.36, on && num(i).length > 2 ? size * 0.78 : size, on ? num(i) : '00', on ? '#ffffff' : '#595c63', { face: 'mono' }),
    ], { clip: half === 'top' ? `M${n2(x)} ${ct}H${n2(x + w)}V${H}H${n2(x)}Z` : `M${n2(x)} ${H}H${n2(x + w)}V${cb}H${n2(x)}Z` });
    const sheen = fin(f, 0.1, 0.8);
    const done = f.v2 > 0;
    return [
      shade(f.w / 2, B + 6, (R - L) * 0.5, 7, 0.4),
      glow(f.w / 2, B, (R - L) * 0.45, '#ff6a2a', 0.3 * hump(fin(f, 0, 0.8))),
      path(star(R, H, 12, 14, 10.5, f.v * 540), { fill: round(STEEL), stroke: '#555d69', sw: 0.8 }),
      circle(R, H, 4, { fill: '#3a3f47' }),
      ...slab(L, T, R - L, B - T, 10, ['#4a4c52', '#222327', '#0c0c0e'], 4),
      circle(L + 9, T + 8, 2.2, { fill: done ? '#3ddc84' : '#ff6a2a' }),
      glow(L + 9, T + 8, 9, done ? '#3ddc84' : '#ff6a2a', 0.8),
      ...range(n).flatMap((i) => {
        const k = clamp(f.v * n - i);
        const x = a + i * gw + 1.5;
        const w = gw - 3;
        const shapes = [face(i, k > 0, 'top', x, w), face(i, k >= 1, 'bottom', x, w)];
        if (k > 0 && k < 0.5) shapes.push(group([face(i, false, 'top', x, w), rect(x, ct, w, H - ct, 0, { fill: '#000000', o: k })], { t: scaleAt(x + w / 2, H, 1, Math.cos(k * Math.PI)) }));
        if (k >= 0.5 && k < 1) shapes.push(group([face(i, true, 'bottom', x, w), rect(x, H, w, cb - H, 0, { fill: '#000000', o: 1 - k })], { t: scaleAt(x + w / 2, H, 1, -Math.cos(k * Math.PI)) }));
        return [...shapes, line(x, H, x + w, H, '#000000', 1, { o: 0.7 }), line(x, ct + 0.8, x + w, ct + 0.8, '#ffffff', 0.8, { o: 0.25 })];
      }),
      group([path(poly([[lerp(a - 30, e + 10, sheen), ct], [lerp(a - 30, e + 10, sheen) + 16, ct], [lerp(a - 30, e + 10, sheen) + 6, cb], [lerp(a - 30, e + 10, sheen) - 10, cb]]), { fill: '#ffffff', o: 0.35 * hump(sheen) })],
        { clip: `M${a} ${ct}H${n2(e)}V${cb}H${a}Z` }),
      readout(f, 38, 26, done ? '#f0541c' : '#1d1d1f'),
    ];
  },
};

// Lava ---------------------------------------------------------------------------------------------------------------
/** An armoured glass chamber fills with layered lava under a dark crust, glowing on the bench; its pressure gauge climbs
 *  into the red and shakes. Full, the two relief valves flip open and blow steam. */
export const lava: ProgressLook = {
  h: 140, bleed: 50, idle: true, sound: 'whoosh',
  stage: { fill: { radial: true, x: 0.5, y: 0.58, r: 0.9, stops: ['#43160a', '#1e0905', '#0b0302'] }, dark: true },
  draw(f) {
    const [L, R, T, B] = [56, f.w - 18, 66, 112];
    const M = (T + B) / 2;
    const x = L + clamp(f.v) * (R - L - 4);
    const [on, t] = [some(f), f.still ? 0 : f.t];
    const valve = 75 * hump(fin(f, 0.02, 0.9));
    const hot = clamp((f.v - 0.8) / 0.2);
    const shake = f.still ? 0 : Math.sin(t * 55) * (hot * 3 + hump(f.v2) * 7);
    const needle = lerp(-125, 125, clamp(f.v)) + shake;
    const [gx, gy] = [26, M];
    const [nx, ny] = polar(gx, gy, 14, needle);
    // Each jet is a stream of puffs: shot out narrow, widening, curling to one side and thinning out as they go.
    const steam = (y: number, dir: number) => group(range(8).flatMap((i) => {
      // A puff leaves the valve every 1/16 s while it vents (the first 0.8 s) and lives 0.45 s, so a jet always holds a
      // chain of puffs: young and narrow at the valve, old and wide at the far end.
      const tt = f.v2 * 1.6;
      const k = (tt / 0.45 + i / 8) % 1;
      const born = tt - k * 0.45;
      if (f.v2 <= 0 || f.v2 >= 1 || born < 0 || born > 0.8) return [];
      const curl = Math.sin(k * 3.2 + i * 0.7) * 10 * k * k + 12 * k * k;
      const [px, py, r] = [R - 7 + curl, y + dir * (3 + 42 * easeOut(k)), 3 + 15 * k];
      const o = k > 0 && k < 1 ? 0.75 * Math.min(1, k * 8) * (1 - k) ** 1.3 : 0;
      return [circle(px, py, r, { fill: '#f6f3f0', o }), circle(px + r * 0.55, py - dir * r * 0.35, r * 0.7, { fill: '#ffffff', o: o * 0.8 })];
    }), { blur: 3 });
    const chimney = (y: number, dir: number) => [
      rect(R - 12, dir < 0 ? y - 12 : y, 10, 12, 2, { fill: lit(['#7a7068', '#45403b', '#211d1a']) }),
      rect(R - 15, dir < 0 ? y - 15 : y + 12, 16, 3.5, 1.5, { fill: lit(['#9c8f84', '#5c544d', '#2b2622']), t: turn(-dir * valve, R - 15, dir < 0 ? y - 13 : y + 13.5) }),
    ];
    return [
      glow(lerp(L, x, 0.5), M, (x - L) * 0.6 + 50, '#ff5a14', 0.5 * on),
      shade(f.w / 2, B + 12, (R - L) * 0.6, 7, 0.7),
      rect(gx + 18, M - 3.5, L - 24 - gx, 7, 2, { fill: { down: true, stops: ['#a69b92', '#57504a', '#25211e'] } }),
      ...chimney(T - 8, -1), ...chimney(B + 8, 1),
      ...slab(L - 7, T - 8, R - L + 14, B - T + 16, 12, ['#5a4f49', '#2f2825', '#140f0d'], 4),
      ...recess(L, T, R - L, B - T, 8, '#170704'),
      group([
        rect(L, T, x - L, B - T, 0, { fill: { stops: ['#7a1503', '#d9440c', '#ff9a2a'] } }),
        path(water(L, x - L, T + 9, B, 2.4, t * 2), { fill: '#ff7a1c', o: 0.75 }),
        path(water(L, x - L, T + 17, B, 2, -t * 2.6 + 1), { fill: '#ffb347', o: 0.6 }),
        path(water(L, x - L, T + 26, B, 1.6, t * 3 + 2), { fill: '#ffe08a', o: 0.45 }),
        ...range(10).map((i) => {
          const px = L + ((rand(i) * (R - L) + t * (8 + rand(i, 2) * 10)) % Math.max(1, x - L));
          return circle(px, T + 12 + rand(i, 3) * (B - T - 16), 1.2 + rand(i, 4) * 1.6, { fill: '#fff2c4', o: 0.9 * on });
        }),
        // Plates of cooled crust drift in the melt, cracked with light.
        ...range(Math.max(0, Math.floor((x - L) / 34))).flatMap((i) => {
          const px = L + 8 + ((i * 34 + rand(i, 6) * 12 + t * 4) % Math.max(1, x - L - 22));
          const py = T + 8 + rand(i, 7) * (B - T - 22);
          const w = 10 + rand(i, 5) * 8;
          return [path(poly([[px, py], [px + w, py - 1.5], [px + w + 2, py + 3.5], [px + w * 0.6, py + 6], [px - 2, py + 4.5]]), { fill: '#6b1d08', o: 0.6 }),
            path(`M${n2(px + 2)} ${n2(py + 2)}L${n2(px + w * 0.5)} ${n2(py + 2.5)}L${n2(px + w * 0.7)} ${n2(py + 5)}`, { stroke: '#ffd27a', sw: 0.7, o: 0.8 })];
        }),
        rect(x - 6, T, 6, B - T, 0, { fill: { stops: [['#fff1c0', 0, 0], ['#fff1c0', 1, 0.85]] }, o: on }),
      ], { clip: box(L, T, R - L, B - T, 8) }),
      ...range(6).map((i) => { const rx = L + ((R - L) * (i + 1)) / 7; return path(`M${n2(rx + 7)} ${T}L${n2(rx - 7)} ${B}`, { stroke: '#1e1613', sw: 4 }); }),
      ...range(6).map((i) => { const rx = L + ((R - L) * (i + 1)) / 7; return path(`M${n2(rx + 8.5)} ${T}L${n2(rx - 5.5)} ${B}`, { stroke: '#8a7a70', sw: 0.8, o: 0.5 }); }),
      line(L + 8, T + 4, R - 8, T + 4, '#ffffff', 2, { o: 0.22 }),
      circle(gx, gy + 1.5, 22, { fill: '#000000', o: 0.4 }),
      circle(gx, gy, 21, { fill: round(STEEL) }),
      circle(gx, gy, 17, { fill: { radial: true, stops: ['#2b211c', '#120c09'] } }),
      ...range(9).map((i) => { const [x1, y1] = polar(gx, gy, 15, -125 + i * 31.25); const [x2, y2] = polar(gx, gy, 12.5, -125 + i * 31.25); return line(x1, y1, x2, y2, '#d8cfc6', 1); }),
      path(arc(gx, gy, 13, 70, 125), { stroke: '#ff3a1a', sw: 3 }),
      line(gx, gy, nx, ny, '#ff6a3a', 2),
      circle(gx, gy, 2.6, { fill: lit(STEEL) }),
      ellipse(gx - 6, gy - 8, 7, 3, { fill: '#ffffff', o: 0.15, t: turn(-30, gx - 6, gy - 8) }),
      steam(T - 20, -1), steam(B + 20, 1),
      readout(f, 36, 24, f.v2 > 0 ? '#ffd27a' : '#ff9a4a', { face: 'mono' }),
    ];
  },
};

// Jelly --------------------------------------------------------------------------------------------------------------
/** Two-tone berry jelly with peach cubes fills a crystal dessert trough, squashing as it moves; full, it wobbles with an
 *  underdamped "duang" and flicks out syrup drops. */
export const jelly: ProgressLook = {
  h: 126, bleed: 44, sound: 'spring',
  stage: { fill: { down: true, stops: ['#fff5f8', '#ffe2eb', '#ffd0de'] }, draw: (w, h) => [rect(0, h * 0.66, w, h * 0.34, 0, { fill: '#ffbcd0', o: 0.35 })] },
  draw(f) {
    const [L, R, T, B] = [8, f.w - 8, 58, 108];
    const M = (T + B) / 2;
    const [a, top, hh] = [L + 6, T + 6, B - T - 12];
    const x = a + Math.max(hh, clamp(f.v, 0, 1.01) * (R - a - 6));
    const k = f.v2;
    const wob = f.still || k <= 0 || k >= 1 ? 0 : Math.sin(k * Math.PI * 7) * (1 - k) * 0.14;
    const squash = clamp(Math.abs(f.vel) * 0.12, 0, 0.14);
    const d = fin(f, 0.05, 0.8);
    return [
      shade(f.w / 2, B + 7, (R - L) * 0.5, 7, 0.25, '#b0305a'),
      rect(L, T, R - L, B - T, (B - T) / 2, { fill: { down: true, stops: [['#ffffff', 0, 0.95], ['#ffeef3', 1, 0.75]] }, stroke: { down: true, stops: ['#ffffff', '#f0aac0'] }, sw: 1.5 }),
      rect(L + 3, T + 3, R - L - 6, B - T - 6, (B - T - 6) / 2, { fill: { down: true, stops: [['#d65a85', 0, 0.2], ['#d65a85', 0.45, 0]] } }),
      group([
        rect(a, top, x - a, hh, hh / 2, { fill: { down: true, stops: ['#ff8fb8', '#ff3f86', '#dc1767'] } }),
        rect(a + 3, top + hh * 0.52, x - a - 6, hh * 0.42, hh * 0.21, { fill: '#ff74a6', o: 0.45 }),
        ...range(7).map((i) => { const cx = a + 10 + rand(i, 3) * (x - a - 20); return rect(cx - 2.5, top + 6 + rand(i, 4) * (hh - 12), 5, 5, 1, { fill: '#ffe5ec', o: cx < x - 8 ? 0.6 : 0, t: turn(rand(i, 5) * 90, cx, M) }); }),
        ...range(14).map((i) => { const cx = a + 8 + rand(i, 6) * (x - a - 16); return circle(cx, top + 4 + rand(i, 7) * (hh - 8), 0.8 + rand(i, 8), { fill: '#ffffff', o: cx < x - 6 ? 0.7 : 0 }); }),
        rect(a + 7, top + 3, Math.max(0, x - a - 18), 3.5, 1.75, { fill: '#ffffff', o: 0.75 }),
        ellipse(x - 9, top + 6, 4.5, 2.4, { fill: '#ffffff', o: 0.95 }),
      ], { t: scaleAt(a, M, 1 + wob * 0.4 + squash * 0.3, 1 - wob - squash), o: some(f) }),
      line(L + 16, T + 4, R - 22, T + 4, '#ffffff', 2, { o: 0.9 }),
      ...range(d > 0 && d < 1 ? 5 : 0).flatMap((i) => {
        const [dx, dy] = polar(x, M, 34 * easeOut(d) * (0.6 + 0.4 * rand(i)), -60 + i * 30);
        const look = { o: 1 - part(d, 0.7, 1) };
        return [circle(dx, dy + 40 * d * d, 3.6, { fill: '#ff3f86', ...look }), circle(dx - 1.2, dy + 40 * d * d - 1.2, 1, { fill: '#ffffff', ...look })];
      }),
      group([readout(f, 40, 26, '#e0306e')], { t: scaleAt(f.w / 2, 32, 1 + hump(fin(f, 0, 0.3)) * 0.18) }),
    ];
  },
};

// Equalizer ----------------------------------------------------------------------------------------------------------
const CYBER = ['#22e4ff', '#8b5cff', '#ff3d9a'];
const hue = (k: number) => (k < 0.5 ? mix(CYBER[0], CYBER[1], k * 2) : mix(CYBER[1], CYBER[2], k * 2 - 1));
/** A glass case over a perspective grid: 24 LED columns light cyan to violet to pink with floating peak caps and a floor
 *  reflection. Full, every column stands tall and a double holographic ring runs out. */
export const levels: ProgressLook = {
  h: 130, bleed: 30, sound: 'zap',
  stage: {
    fill: { radial: true, x: 0.5, y: 0.3, r: 0.9, stops: ['#2b2062', '#130d2e', '#07050f'] }, dark: true,
    draw: (w, h) => {
      const hz = h * 0.7;
      return [
        ...range(13).map((i) => line(w / 2 + (i - 6) * 14, hz, w / 2 + (i - 6) * 90, h, '#7a5cff', 1, { o: 0.25 })),
        ...range(6).map((i) => line(0, hz + (h - hz) * (i / 5) ** 1.8, w, hz + (h - hz) * (i / 5) ** 1.8, '#7a5cff', 1, { o: 0.25 })),
      ];
    },
  },
  draw(f) {
    const n = 24;
    const rows = 8;
    const [L, R, T, B] = [14, f.w - 14, 52, 98];
    const gw = (R - L - 16) / n;
    const cell = (B - T - 12) / rows;
    const tall = easeOut(fin(f, 0, 0.3));
    const flash = hump(fin(f, 0.04, 0.22));
    const levelOf = (i: number) => {
      const k = clamp(f.v * n - i);
      if (k <= 0) return 0;
      const shape = 0.5 + 0.5 * Math.abs(Math.sin(i * 0.62 + 0.5)) * (0.7 + 0.3 * rand(i));
      const jig = f.still ? 0 : Math.min(0.3, Math.abs(f.vel) * 0.6) * Math.sin(f.t * 18 + i * 1.3);
      return clamp(lerp(shape, 1, tall) * (0.5 + 0.5 * k) + jig) * rows;
    };
    // One path per colour: the dark cells together, and each column's lit cells.
    const cells = (i: number, from: number, to: number, dx: number) => range(Math.max(0, to - from)).map((j) =>
      box(L + 8 + i * gw + dx + 0.8, B - 6 - (from + j + 1) * cell + 0.8, gw - 1.6, cell - 1.4, 0.8)).join('');
    const lit = range(n).map((i) => Math.round(levelOf(i)));
    const columns: Shape[] = [
      path(lit.map((l, i) => cells(i, l, rows, 0)).join(''), { fill: '#1b1740' }),
      ...lit.flatMap((l, i) => (l ? [path(cells(i, 0, l, 0), { fill: hue(i / (n - 1)) })] : [])),
    ];
    const ghost = (dx: number, color: string) => path(lit.map((l, i) => cells(i, 0, l, dx)).join(''), { fill: color, o: 0.55 * flash });
    const caps = range(n).map((i) => rect(L + 8 + i * gw + 0.8, B - 6 - Math.max(levelOf(i), 0.4) * cell - 3.5, gw - 1.6, 1.6, 0.8, { fill: '#ffffff', o: levelOf(i) > 0 ? 0.9 : 0 }));
    const shock = (k: number, color: string) => rect(L, T, R - L, B - T, 6, { stroke: color, sw: 2 * (1 - k) + 0.3, o: k > 0 && k < 1 ? 1 - k : 0, t: scaleAt(f.w / 2, (T + B) / 2, 1 + 0.12 * k, 1 + 0.6 * k) });
    return [
      group([group(columns, { t: `translate(0 ${2 * B + 6}) scale(1 -1)` })], { o: 0.22 }),
      rect(L, B + 3, R - L, 26, 0, { fill: { down: true, stops: [['#07050f', 0, 0], ['#07050f', 1, 1]] } }),
      group([rect(L, T, R - L, B - T, 6, { stroke: '#3fe0ff', sw: 3 })], { blur: 6, o: 0.45 + 0.4 * f.v2 }),
      rect(L, T, R - L, B - T, 6, { fill: '#0c0a22', o: 0.9, stroke: '#3fe0ff', sw: 1.4 }),
      rect(L + 4, T + 4, R - L - 8, B - T - 8, 4, { stroke: '#3fe0ff', sw: 0.8, o: 0.35 }),
      ...columns,
      ...(flash > 0 ? [ghost(-3, '#ff2a6a'), ghost(3, '#2ad8ff')] : []),
      ...caps,
      shine(`M${L + 6} ${T + 2}H${n2(R - 6)}L${n2(R - 40)} ${T + 14}H${L + 6}Z`, 0.08),
      ...[[L - 6, T - 6, 1, 1], [R + 6, T - 6, -1, 1], [L - 6, B + 6, 1, -1], [R + 6, B + 6, -1, -1]].map(([x, y, sx, sy]) =>
        path(`M${x} ${y + sy * 9}V${y}H${x + sx * 9}`, { stroke: '#6fe8ff', sw: 1.4, t: scaleAt(f.w / 2, (T + B) / 2, 1 + 0.04 * hump(fin(f, 0, 0.5))) })),
      shock(fin(f, 0, 0.6), '#3fe0ff'), shock(fin(f, 0.12, 0.75), '#ff3d9a'),
      group([readout(f, 36, 22, '#3fe0ff', { face: 'mono' })], { blur: 5, o: 0.7 }),
      readout(f, 36, 22, '#ffffff', { face: 'mono' }),
    ];
  },
};

// Sound track --------------------------------------------------------------------------------------------------------
const PANEL: Tone = ['#3a6b54', '#1f4434', '#10261c'];
/** A green audio panel: the waveform lights up to a red playhead on an elastic track that sags with speed. Full, the
 *  track twangs like a plucked string and the waveform jumps. For listening tasks. */
export const wave: ProgressLook = {
  h: 138, bleed: 24, sound: 'spring',
  stage: { fill: { angle: 100, stops: ['#fbf7ef', '#efe8db', '#e2d9c6'] } },
  draw(f) {
    const [L, R, T, B] = [6, f.w - 6, 12, 124];
    const [a, e] = [L + 16, R - 16];
    const x = a + clamp(f.v) * (e - a);
    const WM = T + 54;
    const ty = B - 22;
    const pluck = f.v2 > 0 && f.v2 < 1 ? Math.sin(f.v2 * Math.PI * 9) * (1 - f.v2) * 9 : 0;
    const sag = clamp(-f.vel * 14, -9, 9) + pluck;
    const count = Math.floor((e - a) / 5);
    return [
      shade(f.w / 2, B + 8, (R - L) * 0.5, 8, 0.35),
      ...slab(L, T, R - L, B - T, 16, PANEL, 6),
      label(a, T + 22, 13, 'Rain', '#f3ecd9', { anchor: 'start' }),
      label(a + 36, T + 22, 9, 'AMBIENT', '#a9c2b2', { anchor: 'start', face: 'mono', spacing: 1 }),
      label(e, T + 23, 15, pct(f), '#f3ecd9', { anchor: 'end', face: 'mono' }),
      ...range(count).map((i) => {
        const bx = a + 2 + i * 5;
        const env = (0.35 + 0.65 * Math.abs(Math.sin(i * 0.23))) * (0.55 + 0.45 * rand(i)) * (0.55 + 0.45 * Math.sin(i * 0.07 + 1.2));
        const jump = 1 + 0.5 * hump(clamp(f.v2 * 2 - (i / count) * 1.2));
        const h = (6 + 34 * env) * jump;
        const played = bx < x;
        return line(bx, WM - h / 2, bx, WM + h / 2, played ? (i % 7 === 3 ? '#e9a166' : '#efe6cf') : '#7f9f8e', 2.2, { o: played ? 1 : 0.45 });
      }),
      path(`M${a} ${ty}Q${n2((x + e) / 2)} ${n2(ty + sag)} ${n2(e)} ${ty}`, { stroke: '#a8bcae', sw: 1.4, o: 0.7 }),
      path(`M${a} ${ty}Q${n2((a + x) / 2)} ${n2(ty + sag * 1.2)} ${n2(x)} ${n2(ty + sag)}`, { stroke: '#e0302a', sw: 2.4, o: x > a + 1 ? 1 : 0 }),
      shade(x, ty + sag + 9, 8, 2.5, 0.5),
      ...ball(x, ty + sag, 7, ['#ff8d8a', '#e0302a', '#97140f']),
    ];
  },
};

// Export -------------------------------------------------------------------------------------------------------------
const PLUM = '#322438';
/** A plum button-shaped shell: lime fills the lavender pill behind its label and percentage; full, the lime washes away,
 *  the label says it is done and a tick draws in. For saving and exporting. */
export const pill: ProgressLook = {
  h: 108, bleed: 20, sound: 'chime',
  stage: {
    fill: '#faf4e9',
    draw: (w, h) => [
      circle(w * 0.1, h * 0.16, 24, { fill: '#f1a1b5', o: 0.6 }),
      path(poly([[w * 0.86, h * 0.04], [w * 0.97, h * 0.26], [w * 0.75, h * 0.26]]), { fill: '#dae990' }),
      circle(w * 0.9, h * 0.86, 15, { stroke: '#bba4e9', sw: 6 }),
      rect(w * 0.06, h * 0.8, 22, 22, 3, { fill: '#bba4e9', o: 0.6, t: turn(18, w * 0.06 + 11, h * 0.8 + 11) }),
    ],
  },
  draw(f) {
    const [L, R, T, B] = [4, f.w - 4, 22, 90];
    const [iL, iR, iT, iB] = [L + 8, R - 8, T + 8, B - 8];
    const mid = (iT + iB) / 2;
    const x = iL + clamp(f.v) * (iR - iL);
    const wash = fin(f, 0.05, 0.5);
    const k = hump(fin(f, 0, 0.35));
    const done = f.v2 > 0;
    return [group([
      rect(L, T + 6, R - L, B - T, 34, { fill: '#1b121f' }),
      rect(L, T, R - L, B - T, 34, { fill: PLUM }),
      line(L + 30, T + 3, R - 30, T + 3, '#ffffff', 1.2, { o: 0.18 }),
      rect(iL, iT, iR - iL, iB - iT, 26, { fill: '#bba4e9' }),
      group([rect(iL, iT, x - iL, iB - iT, 0, { fill: '#dae990' }), line(x, iT, x, iB, '#b6c56a', 2)], { clip: box(iL, iT, iR - iL, iB - iT, 26), o: some(f) * (1 - wash) }),
      ripple(iR - 30, mid, 6, 70, wash, '#f4f8d8', 4),
      label(iL + 22, mid + 7, 19, done ? 'Exported' : 'Exporting', PLUM, { anchor: 'start' }),
      label(iR - 22, mid + 5, 15, pct(f), PLUM, { anchor: 'end', face: 'mono', o: 1 - fin(f, 0, 0.25) }),
      tick(iR - 32, mid, 22, PLUM, fin(f, 0.2, 0.6)),
    ], { t: scaleAt(f.w / 2, (T + B) / 2, 1 + k * 0.04, 1 + k * 0.08) })];
  },
};

// Ink oval -----------------------------------------------------------------------------------------------------------
const COBALT = '#2633d6';
const BRUT = '#161412';
/** A brutalist card with a hard offset shadow: a cobalt bar fills its box while a pen circles the card in a loose oval.
 *  Full, the card is pressed into its shadow, a second stroke crosses the oval and it reads "Saved". */
export const inkOval: ProgressLook = {
  h: 138, bleed: 16, sound: 'thud',
  stage: { fill: '#fbf6e8', draw: (w, h) => dotGrid(w, h, 14, 0.9, '#d2c6a8') },
  draw(f) {
    const cx = f.w / 2;
    const [cL, cR, cT, cB] = [24, f.w - 28, 40, 102];
    const press = hump(fin(f, 0, 0.3)) * 5;
    const oval = (v: number, offset: number) => 'M' + range(73).map((i) => {
      const a = ((i / 72) * clamp(v) - 0.27) * Math.PI * 2;
      const x = Math.cos(a) * (cx - 3 + offset) + cx;
      return `${n2(x)} ${n2(Math.sin(a) * (60 - offset) - (x - cx) * 0.04 + 71 + Math.cos(a * 3) * 1.6)}`;
    }).join('L');
    const bw = cR - cL - 32;
    return [
      path(oval(f.v, 0), { stroke: COBALT, sw: 1.6, o: some(f) }),
      path(oval(fin(f, 0, 0.45), 5), { stroke: COBALT, sw: 1.1, o: f.v2 > 0 ? 1 : 0 }),
      rect(cL + 6, cT + 6, cR - cL, cB - cT, 1, { fill: BRUT }),
      group([
        rect(cL, cT, cR - cL, cB - cT, 1, { fill: '#fdf8ec', stroke: BRUT, sw: 2.5 }),
        label(cL + 16, cT + 25, 16, f.v2 > 0 ? 'Saved' : 'Saving', BRUT, { anchor: 'start' }),
        label(cR - 16, cT + 25, 15, pct(f), BRUT, { anchor: 'end', face: 'mono' }),
        rect(cL + 16, cT + 36, bw, 13, 0, { fill: '#ffffff', stroke: BRUT, sw: 2 }),
        rect(cL + 17, cT + 37, clamp(f.v) * (bw - 2), 11, 0, { fill: COBALT }),
        line(cL + 17 + clamp(f.v) * (bw - 2), cT + 37, cL + 17 + clamp(f.v) * (bw - 2), cT + 48, '#ffffff', 1.6, { o: some(f) * (f.v < 0.99 ? 1 : 0) }),
      ], { t: move(press, press) }),
    ];
  },
};

// Milestones ---------------------------------------------------------------------------------------------------------
const ICE = '#123e52';
/** A frosted ice-blue card: a glossy silver-blue bar fills its dark groove, and a milestone badge ticks at each quarter
 *  (or each question). Full, a frost sheen runs along the bar and it reads "Ready". */
export const steps: ProgressLook = {
  h: 132, bleed: 16, sound: 'chime',
  stage: { fill: { angle: 120, stops: ['#f5fafd', '#e3eff6', '#cfe2ee'] } },
  draw(f) {
    const n = f.n > 1 && f.n <= 8 ? f.n : 4;
    const [L, R, T, B] = [6, f.w - 6, 6, 120];
    const [gL, gR, gT, gh] = [L + 16, R - 16, T + 44, 20];
    const x = gL + 2 + clamp(f.v, 0, 1.01) * (gR - gL - 4);
    const sheen = fin(f, 0.05, 0.7);
    return [
      shade(f.w / 2, B + 6, (R - L) * 0.45, 7, 0.3, '#2c6a8a'),
      ...slab(L, T, R - L, B - T, 22, ['#d7f1fb', '#93cde6', '#4892b8'], 5),
      shine(`M${L + 12} ${T + 4}H${n2(R * 0.6)}L${n2(R * 0.4)} ${T + 30}H${L + 8}Z`, 0.35),
      label(gL + 2, T + 30, 15, f.v2 > 0 ? 'Ready' : 'Loading', ICE, { anchor: 'start' }),
      label(gR - 2, T + 31, 20, pct(f), ICE, { anchor: 'end' }),
      rect(gL - 1, gT - 1, gR - gL + 2, gh + 2, (gh + 2) / 2, { fill: '#ffffff', o: 0.6 }),
      rect(gL, gT, gR - gL, gh, gh / 2, { fill: { down: true, stops: ['#16506d', '#2a6f90'] } }),
      group([
        rect(gL + 2, gT + 2, Math.max(gh - 4, x - gL - 2), gh - 4, (gh - 4) / 2, { fill: { down: true, stops: ['#f4fcff', '#a9dbf0', '#3f8fb7'] } }),
        line(gL + 9, gT + 5.5, Math.max(gL + 9, x - 7), gT + 5.5, '#ffffff', 2, { o: 0.9 }),
        path(poly([[lerp(gL - 30, gR, sheen), gT], [lerp(gL - 30, gR, sheen) + 14, gT], [lerp(gL - 30, gR, sheen) + 4, gT + gh], [lerp(gL - 30, gR, sheen) - 10, gT + gh]]), { fill: '#ffffff', o: 0.8 * hump(sheen) }),
      ], { clip: box(gL + 2, gT + 2, gR - gL - 4, gh - 4, (gh - 4) / 2), o: some(f) }),
      ...range(n).flatMap((i) => {
        const k = clamp((f.v * n - i - 1) * 8 + 1);
        const [px, py] = [gL + 10 + i * 30, T + 92];
        return [group([
          circle(px, py + 1, 11, { fill: '#ffffff', o: 0.5 }),
          circle(px, py, 11, { fill: k > 0 ? { down: true, stops: ['#2a6f90', '#123e52'] } : { down: true, stops: ['#5f9bb8', '#86bdd6'] }, o: k > 0 ? 1 : 0.7 }),
          tick(px, py, 12, '#ffffff', k),
        ], { t: scaleAt(px, py, 1 + hump(k) * 0.35 + hump(clamp(f.v2 * 2 - i * 0.2)) * 0.15) })];
      }),
    ];
  },
};

// Three steps --------------------------------------------------------------------------------------------------------
const MONO = '#171717';
const STAGES = ['Load', 'Sort', 'Ready'];
/** A white monochrome panel with a big percentage and a thin black line over a grey one; its three stages invert to black
 *  chips as the line reaches them. */
export const stages: ProgressLook = {
  h: 130, bleed: 12, sound: 'tick',
  stage: { fill: { down: true, stops: ['#fcfcfc', '#f2f2f2'] } },
  draw(f) {
    const [L, R, T, B] = [6, f.w - 6, 8, 118];
    const [a, e, y] = [L + 18, R - 18, T + 64];
    const x = a + clamp(f.v) * (e - a);
    const k = hump(fin(f, 0, 0.4));
    return [
      rect(L, T + 3, R - L, B - T, 10, { fill: MONO }),
      rect(L, T, R - L, B - T, 10, { fill: '#ffffff', stroke: MONO, sw: 1.5 }),
      label(a, T + 22, 9, 'PROGRESS', '#8a8a8a', { anchor: 'start', face: 'mono', spacing: 1.5 }),
      label(a, T + 50, 30, pct(f), MONO, { anchor: 'start', spacing: -1 }),
      line(a, y, e, y, '#bdbdbd', 1.2),
      line(a, y, Math.max(a, x), y, MONO, 2.4 + k * 2, { o: some(f) }),
      circle(x, y, 3, { fill: MONO, o: some(f) * (1 - f.v2) }),
      ...STAGES.flatMap((name, i) => {
        // Each name lights as the line reaches it: the first from the start, the last only at the end.
        const on = clamp((f.v - i / 2) * 30 + 1);
        const w = name.length * 7.4 + 22;
        const cx = [a + w / 2 - 2, (a + e) / 2, e - w / 2 + 2][i];
        return [
          rect(cx - w / 2, y + 12, w, 22, 11, { fill: MONO, o: on, t: scaleAt(cx, y + 23, 0.9 + 0.1 * on + hump(on) * 0.12) }),
          circle(cx - w / 2 + 11, y + 23, 2.4, { fill: on > 0.5 ? '#ffffff' : '#bdbdbd' }),
          label(cx + 5, y + 27.5, 12, name, on > 0.5 ? '#ffffff' : '#6b6b6b'),
        ];
      }),
    ];
  },
};

// Segments -----------------------------------------------------------------------------------------------------------
const MOSS = '#376653';
/** A soft neumorphic tile: a deep-green ring of pieces, one per question, is drawn from twelve o'clock in a pressed groove
 *  around a raised core. Full, the core pops and a ring of light runs out. */
export const segments: ProgressLook = {
  w: 220, h: 176, bleed: 24, sound: 'chime',
  stage: { fill: { radial: true, x: 0.3, y: 0.2, r: 1, stops: ['#f1f1ee', '#e7e7e3', '#dadad4'] } },
  draw(f) {
    const n = pieces(f, 12);
    const [C, Y, r] = [110, 96, 44];
    const gap = n > 8 ? 7 : 9;
    const k = hump(fin(f, 0, 0.35));
    return [
      group([rect(28, 10, 164, 158, 38, { fill: '#b6bbae' })], { blur: 10, t: move(8, 9) }),
      group([rect(28, 10, 164, 158, 38, { fill: '#ffffff' })], { blur: 9, t: move(-7, -7) }),
      rect(28, 10, 164, 158, 38, { fill: { angle: 45, stops: ['#efefeb', '#e3e3de'] } }),
      label(46, 36, 12, f.v2 > 0 ? 'All ready' : 'Loading', '#2f443b', { anchor: 'start' }),
      circle(C, Y, r, { stroke: { down: true, stops: ['#c9cbc3', '#f6f6f3'] }, sw: 16 }),
      ...range(n).flatMap((i) => {
        const from = (i * 360) / n + gap / 2;
        const to = ((i + 1) * 360) / n - gap / 2;
        const p = clamp(f.v * n - i);
        return [path(arc(C, Y, r, from, lerp(from, to, p)), { stroke: { down: true, stops: ['#4b8a6f', MOSS] }, sw: 8 + hump(p) * 3, o: p > 0 ? 1 : 0 })];
      }),
      group([
        circle(C + 4, Y + 5, 32, { fill: '#b9beb1', o: 0.6 }),
        circle(C, Y, 32, { fill: { angle: 45, stops: ['#fafaf8', '#dcdcd6'] } }),
        label(C, Y + 7, 20, f.text, '#2f443b'),
      ], { t: scaleAt(C, Y, 1 + k * 0.08) }),
      ripple(C, Y, r, r + 30, fin(f, 0.05, 0.7), MOSS, 3),
    ];
  },
};

// Orbit --------------------------------------------------------------------------------------------------------------
const RAINBOW = ['#ffb347', '#ff5fa2', '#9b6bff', '#3fb6ff', '#5ff0c8'];
const rainbow = (k: number) => { const s = clamp(k) * (RAINBOW.length - 1); const i = Math.min(RAINBOW.length - 2, Math.floor(s)); return mix(RAINBOW[i], RAINBOW[i + 1], s - i); };
/** A smoked-glass disc with a thin light rail at its rim: a ball of light runs round and lights an iridescent arc behind it
 *  while the number counts. Full, the number turns into a white tick and the ball flies off. For syncing. */
export const ring: ProgressLook = {
  w: 200, h: 180, bleed: 50, sound: 'chime',
  stage: { fill: { radial: true, x: 0.5, y: 0.45, r: 0.8, stops: ['#161821', '#090a0f', '#030305'] }, dark: true },
  draw(f) {
    const [C, Y, r] = [100, 88, 66];
    const deg = clamp(f.v) * 359.5;
    const off = fin(f, 0.3, 0.9);
    const [bx, by] = polar(C, Y, r + 60 * off * off, deg + 50 * off);
    const pieces = Math.ceil(deg / 10);
    const arcs = (sw: number) => range(pieces).map((i) => path(arc(C, Y, r, i * 10, Math.min(deg, i * 10 + 10.5)), { stroke: rainbow((i * 10) / 360), sw }));
    const check = easeBack(fin(f, 0.12, 0.45));
    return [
      shade(C, Y + 78, 62, 8, 0.8),
      circle(C, Y, r - 3, { fill: { radial: true, x: 0.4, y: 0.35, r: 0.75, stops: ['#2e3039', '#15161c', '#08090c'] } }),
      circle(C, Y, r - 3, { stroke: '#ffffff', sw: 1, o: 0.16 }),
      path(arc(C, Y, r - 9, -80, 10), { stroke: '#ffffff', sw: 3, o: 0.12 }),
      circle(C, Y, r, { stroke: '#ffffff', sw: 1.5, o: 0.1 }),
      group(arcs(6), { blur: 4, o: 0.8 * some(f) }),
      ...arcs(2.6).map((s) => ({ ...s, o: some(f) })),
      glow(bx, by, 22, '#ffffff', some(f) * (1 - off)),
      circle(bx, by, 3.6, { fill: '#ffffff', o: some(f) * (1 - off) }),
      group([
        label(C - 4, Y + 10, 34, String(Math.round(clamp(f.v) * 100)), '#ffffff'),
        label(C + 4 + String(Math.round(clamp(f.v) * 100)).length * 9.5, Y - 2, 10, '%', '#9aa0ad'),
      ], { o: 1 - fin(f, 0, 0.2) }),
      circle(C, Y - 3, 17 * check, { fill: '#ffffff' }),
      tick(C, Y - 3, 18, '#15161c', fin(f, 0.3, 0.6)),
      label(C, Y + 30, 7.5, f.v2 > 0 ? 'SYNCED' : 'SYNCING', '#8f95a3', { face: 'mono', spacing: 2 }),
    ];
  },
};

// Flask --------------------------------------------------------------------------------------------------------------
const FLASK = 'M62 22V74L22 164Q14 184 34 184H126Q146 184 138 164L98 74V22Z';
/** An Erlenmeyer flask of clear glass with a paper label, marked with one line per question: a drop falls in for each
 *  right answer and the water rises with a wave; full, it bubbles and ticks. For practice sets of 3 to 10 questions. */
export const flask: ProgressLook = {
  w: 150, h: 180, bleed: 16, fall: 420, sound: 'drop',
  stage: { fill: { down: true, stops: ['#f2f7fa', '#e2ecf2', '#d2dfe8'] }, draw: (w, h) => [rect(0, h * 0.8, w, h * 0.2, 0, { fill: '#c3d3df', o: 0.5 })] },
  draw(f) {
    // Drawn on a 160 × 200 grid, scaled to 128 × 160.
    const y = 184 - clamp(f.v, 0, 1.04) * 104;
    const amp = Math.min(9, Math.abs(f.vel) * 30);
    const marks = f.n > 1 && f.n <= 12 ? f.n : 4;
    const wall = (yy: number) => 98 + ((yy - 74) / 90) * 40;
    const k = hump(fin(f, 0, 0.4));
    return [shade(75, 168, 56, 6, 0.35, '#2a4a62'), group([
      path(FLASK, { fill: { angle: 0, stops: [['#ffffff', 0, 0.75], ['#ffffff', 0.5, 0.35], ['#ffffff', 1, 0.6]] } }),
      group([
        path(water(0, 160, y + 4, 200, amp * 1.3, -f.t * 4 + 2), { fill: '#8fe3ff', o: some(f) }),
        path(water(0, 160, y, 200, amp, f.t * 5), { fill: { down: true, stops: ['#3fb6f5', '#1f7fe0', '#0d55b8'] }, o: some(f) }),
        ...range(10).map((i) => {
          const b = fin(f, i * 0.05, i * 0.05 + 0.5);
          return circle(44 + rand(i) * 72, lerp(182, y + 8, b), 2.5 + rand(i, 2) * 3.5, { fill: '#ffffff', o: hump(b) * 0.85 });
        }),
        ...range(marks - 1).map((i) => { const yy = 184 - ((i + 1) / marks) * 104; return line(wall(yy) - 18, yy, wall(yy) - 6, yy, '#5a7890', 2.5); }),
      ], { clip: FLASK }),
      path('M66 30V76L32 150', { stroke: '#ffffff', sw: 5, o: 0.7 }),
      path(FLASK, { stroke: { angle: 0, stops: ['#7f9bb2', '#c9d9e6', '#7f9bb2'] }, sw: 4 }),
      rect(54, 14, 52, 10, 4, { fill: lit(['#ffffff', '#d7e3ec', '#8ea6ba']) }),
      group([
        rect(54, 126, 52, 28, 3, { fill: '#fbf8f0', stroke: '#d8cfb8', sw: 1 }),
        label(80, 146, 16, f.text, '#2b3645', { face: 'mono' }),
      ], { o: 1 - fin(f, 0.2, 0.4) }),
      group([circle(80, 140, 18, { fill: '#ffffff' }), tick(80, 140, 26, '#1f7fe0', fin(f, 0.3, 0.65))], { o: fin(f, 0.2, 0.4) }),
      ...(f.press > 0 && f.press < 1 ? [path('M0 -15C0 -15 -9 -3 -9 3a9 9 0 0 0 18 0C9 -3 0 -15 0 -15Z', { fill: { down: true, stops: ['#8fe3ff', '#1f7fe0'] }, t: move(80, lerp(-14, y - 6, f.press ** 2)) })] : []),
    ], { t: `translate(11 6) scale(0.8) ${scaleAt(80, 184, 1 - k * 0.05, 1 + k * 0.06)}` })];
  },
};
