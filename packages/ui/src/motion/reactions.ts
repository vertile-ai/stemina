// Reaction scenes, for <Reaction look={…}> (a like, favourite or bookmark toggle) and <Rating> on both platforms. A frame
// carries: `v` the pressed state on a spring (it overshoots 1 a little), `v2` the burst after turning on or adding one
// (0 to 1, it only plays while it is between), `press` the finger held down, `n` the count and `text` the count as shown.
// The small ones (like, favourite, bookmark) sit in a row of controls; the others are objects that carry their own count.
import { useEffect, useRef, useState } from 'react';
import { useOnce } from './hooks';
import { BRASS, brushed, confetti, glass, glow, GOLD, INK, lit, PARTY, RED, recess, ripple, round, screw, shade, shine, slab, SLATE, STEEL, tone, WATER, type Tone } from './material';
import { arc, box, circle, clamp, disc, easeBack, easeInOut, easeOut, ellipse, group, hump, label, lerp, line, mix, move, n2, part, path, polar, rand, range, rect, scaleAt, star, turn, water, type Frame, type Scene, type Shape } from './scene';

export interface ReactionLook extends Scene {
  w: number;
  /** Drawn width in px, when it differs from `w`. */
  size?: number;
  /** The scene draws the count itself, so the button leaves it out. */
  showsCount?: boolean;
  /** Length of the burst in ms. */
  ms?: number;
}
/** The burst's progress while it plays, else 0. */
const live = (f: Frame) => (f.v2 > 0 && f.v2 < 1 ? f.v2 : 0);
/** A heart centred on x, y, `s` wide on each side of the middle. */
export function heart(x: number, y: number, s: number) {
  const p = (a: number, b: number) => `${n2(x + a * s)} ${n2(y + b * s)}`;
  return `M${p(0, 0.86)}C${p(-0.42, 0.56)} ${p(-1, 0.2)} ${p(-1, -0.33)}C${p(-1, -0.88)} ${p(-0.32, -1.06)} ${p(0, -0.5)}`
    + `C${p(0.32, -1.06)} ${p(1, -0.88)} ${p(1, -0.33)}C${p(1, 0.2)} ${p(0.42, 0.56)} ${p(0, 0.86)}Z`;
}
/** One side of the heart, from its tip to the dip on top, for tubes that light from the tip. */
const halfHeart = (x: number, y: number, s: number, side: 1 | -1) => {
  const p = (a: number, b: number) => `${n2(x + a * s * side)} ${n2(y + b * s)}`;
  return `M${p(0, 0.86)}C${p(0.42, 0.56)} ${p(1, 0.2)} ${p(1, -0.33)}C${p(1, -0.88)} ${p(0.32, -1.06)} ${p(0, -0.5)}`;
};
/** A blown-up, glossy heart. */
const gloss = (x: number, y: number, s: number, t: Tone, o = 1): Shape =>
  group([
    path(heart(x, y + s * 0.07, s), { fill: t[2] }),
    path(heart(x, y, s), { fill: { radial: true, x: 0.32, y: 0.22, r: 0.86, stops: [[t[0], 0], [t[1], 0.42], [t[2], 1]] } }),
    path(heart(x, y - s * 0.02, s * 0.93), { stroke: { down: true, stops: [['#ffffff', 0, 0.65], ['#ffffff', 0.4, 0], ['#ffffff', 1, 0.22]] }, sw: s * 0.05 }),
    ellipse(x - s * 0.5, y - s * 0.5, s * 0.25, s * 0.13, { fill: { down: true, stops: [['#ffffff', 0, 0.95], ['#ffffff', 1, 0.25]] }, t: turn(-38, x - s * 0.5, y - s * 0.5) }),
    circle(x - s * 0.74, y - s * 0.18, s * 0.05, { fill: '#ffffff', o: 0.8 }),
  ], { o });
/** Grey glass that turns red as `on` goes 0 to 1. */
const twoTone = (x: number, y: number, s: number, on: number): Shape[] => [gloss(x, y, s, SLATE), gloss(x, y, s, RED, clamp(on))];
/** The count on a small plate under an object. */
const plate = (f: Frame, x: number, y: number, dark = false): Shape[] => {
  const w = 46 + f.text.length * 9;
  return [
    shade(x, y + 15, w * 0.6, 9, 0.22),
    rect(x - w / 2, y - 13, w, 26, 13, { fill: dark ? '#1c1430' : '#ffffff', stroke: dark ? '#4a3b72' : undefined, sw: 1 }),
    path(heart(x - w / 2 + 18, y + 0.5, 7), clamp(f.v) > 0.5 ? { fill: RED[1] } : { stroke: dark ? '#a79bc7' : '#6b7488', sw: 1.8 }),
    label(x + 10, y + 5, 15, f.text, dark ? '#ffffff' : '#262b38'),
  ];
};

// The small ones: a glossy object in a 96 square, drawn at 48.
const S = 48;
/** A glossy heart: it dips under the finger, jumps, and sparks fly off. The default like. */
export const like: ReactionLook = {
  w: 96, h: 96, size: 48, bleed: 50, sound: 'pop',
  stage: { fill: { radial: true, x: 0.5, y: 0.4, r: 0.8, stops: ['#fff6f6', '#ffdbe0', '#f6b9c6'] } },
  draw(f) {
    const b = live(f);
    const k = 1 - f.press * 0.14 + Math.sin(b * Math.PI * 3) * (1 - b) * 0.26;
    return [
      glow(S, S, 62, RED[1], 0.42 * clamp(f.v)), shade(S, 86, 26, 6, 0.3, '#7a1030'),
      ripple(S, S, 26, 58, part(b, 0, 0.7), RED[1], 6),
      ...range(b ? 10 : 0).map((i) => {
        const [x, y] = polar(S, S, lerp(30, 60, easeOut(b)), i * 36 + 12);
        return i % 2 ? circle(x, y, 4 * (1 - b), { fill: PARTY[i % 5] }) : path(heart(x, y, 7 * (1 - b)), { fill: RED[1] });
      }),
      group(twoTone(S, S + 1, 34, f.v), { t: scaleAt(S, 80, k, 2 - k) }),
    ];
  },
};
/** A gold star that spins a turn and lands with a glint. For favourites and "must see". */
export const favourite: ReactionLook = {
  w: 96, h: 96, size: 48, bleed: 40, sound: 'chime',
  stage: { fill: { radial: true, y: 0.4, r: 0.8, stops: ['#2f4fa8', '#1a2c6c', '#0c1537'] }, dark: true },
  draw(f) {
    const on = clamp(f.v);
    const b = live(f);
    const face = (t: Tone, o: number) => group([
      path(star(S, S + 5, 5, 38, 19), { fill: t[2], stroke: t[2], sw: 6 }),
      path(star(S, S, 5, 38, 19), { fill: round(t), stroke: round(t), sw: 6 }),
      // Every point is folded along its ridge: one side in light, one in shade.
      ...range(5).flatMap((i) => {
        const tip = polar(S, S, 38, i * 72);
        return [path(`M${S} ${S}L${tip}L${polar(S, S, 19, i * 72 - 36)}Z`, { fill: '#ffffff', o: 0.32 }), path(`M${S} ${S}L${tip}L${polar(S, S, 19, i * 72 + 36)}Z`, { fill: t[2], o: 0.2 })];
      }),
    ], { o });
    const glint = part(b, 0.45, 1);
    return [
      glow(S, S, 74, GOLD[1], 0.5 * on), shade(S, 90, 28, 5, 0.35),
      group([face(SLATE, 1), face(GOLD, on)], { t: `${turn((1 - f.v) * -144, S, S)} ${scaleAt(S, S, 1 - f.press * 0.12 + hump(b) * 0.18)}` }),
      ...range(b ? 6 : 0).map((i) => { const [x, y] = polar(S, S, 40 + 26 * easeOut(b), i * 60 + 30); return path(star(x, y, 4, 9 * (1 - b), 2.4 * (1 - b)), { fill: GOLD[0] }); }),
      path(star(S + 22, S - 26, 4, 15 * hump(glint), 2.5 * hump(glint)), { fill: '#ffffff' }),
    ];
  },
};
/** A silk ribbon drops out of the page and swings. For saving. */
export const bookmark: ReactionLook = {
  w: 96, h: 96, size: 48, bleed: 30, sound: 'whoosh',
  stage: { fill: { angle: 70, stops: ['#fbf5e8', '#ecdfc6'] } },
  draw(f) {
    const b = live(f);
    const low = lerp(46, 82, f.v) + f.press * 5;
    const sway = Math.sin(b * 11) * (1 - b) * 7;
    const d = `M32 14H64L${n2(64 + sway)} ${n2(low)}L${n2(48 + sway)} ${n2(low - 13)}L${n2(32 + sway)} ${n2(low)}Z`;
    const silk = (t: Tone, o: number) => group([
      path(d, { fill: { stops: [[t[1], 0], [t[0], 0.3], [t[1], 0.52], [t[2], 1]] } }),
      path(d, { fill: { down: true, stops: [['#000000', 0, 0.4], ['#000000', 0.22, 0]] } }),
    ], { o });
    return [
      ...slab(12, 6, 72, 82, 9, ['#ffffff', '#f7f2e7', '#c9bda3'], 5),
      ...range(4).map((i) => line(22, 32 + i * 13, 74, 32 + i * 13, '#d9cfbb', 3)),
      group([path(d, { fill: '#5a2a10', o: 0.3, t: move(3, 5) })], { blur: 2 }),
      silk(SLATE, 1), silk(tone('#e4572e'), clamp(f.v)),
      rect(26, 10, 44, 6, 3, { fill: { down: true, stops: ['#b9ab8f', '#efe6d3'] } }),
    ];
  },
};

// The objects, each on a 260 by 190 board.
const W = 260;
const H = 190;
const CX = W / 2;
const board = { w: W, h: H, bleed: 60, showsCount: true } as const;

/** A pill of soft plastic: the heart squashes under the finger, leaps out over the count, and drops back in. */
export const jelly: ReactionLook = {
  ...board, ms: 1100, sound: 'pop',
  stage: { fill: { angle: 60, stops: ['#f4f0fb', '#e6e9f8', '#d6def3'] } },
  draw(f) {
    const b = live(f);
    const up = hump(part(b, 0, 0.62));
    const land = part(b, 0.6, 1);
    const wob = Math.sin(land * Math.PI * 4) * (1 - land) * (land ? 0.2 : 0) + f.press * 0.16;
    const x = 78;
    const y = 95 - up * 58;
    return [
      glow(x, y, 120, RED[1], 0.35 * up), shade(CX, 142, 104, 12, 0.3, '#31406f'),
      ...slab(36, 62 + f.press * 3, 188, 66, 33, ['#ffffff', '#ffffff', '#c3cce3'], 8 - f.press * 3),
      ripple(x, 37, 20, 100, part(b, 0.18, 0.8), RED[1], 5),
      ...confetti(x, 40, part(b, 0.2, 1), 78, 26),
      shade(x, 119, 20 * (1 - up * 0.4), 4, 0.28 * (1 - up * 0.6), '#7a1030'),
      group(twoTone(x, y, 25, f.v), { t: scaleAt(x, y + 22, (1 + wob) * (1 + up * 0.75), (1 - wob) * (1 + up * 0.75)) }),
      label(164, 107, 34, f.text, clamp(f.v) > 0.5 ? '#e0234a' : '#2a3042', { spacing: -1, t: scaleAt(164, 95, 1 + hump(part(b, 0.05, 0.35)) * 0.16) }),
    ];
  },
};

const PIXELS = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
/** A handheld console: the pixel heart fills row by row and the score goes up. */
export const pixel: ReactionLook = {
  ...board, ms: 1000, sound: 'coin', idle: true,
  stage: { fill: { radial: true, r: 0.75, stops: ['#4a2f9e', '#281561', '#150a38'] }, dark: true },
  draw(f) {
    const on = clamp(f.v);
    const b = live(f);
    const fill = b ? part(b, 0, 0.6) : on;
    const s = 11;
    const x0 = CX - 3.5 * s;
    return [
      shade(CX, 180, 104, 12, 0.5), glow(CX, 85, 130, '#ff3d6e', 0.3 * on),
      ...slab(42, 10, 176, 156, 20, tone('#8a63f0'), 9),
      ...recess(56, 24, 148, 116, 10, { radial: true, r: 0.8, stops: ['#1d1440', '#0b0820'] }),
      ...[[70, 40], [82, 88], [66, 112], [78, 62], [190, 36], [178, 72], [194, 98], [186, 122], [74, 126]].map(([x, y], i) => {
        const lit = 0.35 + 0.65 * Math.abs(Math.sin(f.t * 1.6 + i * 1.7));
        return path(star(x, y, 4, 5, 1.4), { fill: i % 3 ? '#8f7be0' : '#ffd75e', o: lit });
      }),
      group(PIXELS.flatMap((row, r) => [...row].flatMap((c, i) => {
        if (c !== '#') return [];
        const now = clamp(fill * 7 - (5 - r));
        const [x, y] = [x0 + i * s, 36 + r * s];
        const shadeOf = r === 0 || i === 0 ? '#ff7d92' : r > 3 || i === 6 ? '#c3143f' : '#f7304f';
        return [
          rect(x, y, s - 1, s - 1, 1, { fill: '#3a2d68' }),
          rect(x, y, s - 1, s - 1, 1, { fill: r === 1 && i === 1 ? '#ffffff' : shadeOf, o: now, t: scaleAt(x + s / 2, y + s / 2, 0.5 + 0.5 * now) }),
        ];
      })), { t: move(0, -Math.round(hump(part(b, 0.55, 0.85)) * 2) * 4) }),
      label(CX, 128, 20, `×${f.text}`, clamp(f.v) > 0.5 ? '#ffd75e' : '#a493e6', { face: 'mono', spacing: 1 }),
      ...range(b ? 14 : 0).map((i) => {
        const [x, y] = polar(CX, 68, 34 + 70 * easeOut(part(b, 0.5, 1)), (i * 360) / 14);
        return rect(Math.round(x / 4) * 4, Math.round(y / 4) * 4, 5, 5, 0, { fill: PARTY[i % 5], o: hump(part(b, 0.48, 1)) });
      }),
      group(range(28).map((i) => line(58, 26 + i * 4, 202, 26 + i * 4, '#000000', 1, { o: 0.16 })), { clip: box(56, 24, 148, 116, 10) }),
      shine('M62 26H128L84 138H62Z', 0.1),
      ...range(3).map((i) => circle(CX - 12 + i * 12, 153, 2.4, { fill: on * 3 > i ? ['#ff5c7c', '#ffd75e', '#5dffb0'][i] : '#4c30a0' })),
      ...range(4).map((i) => line(178 + i * 6, 149, 178 + i * 6, 157, '#5b38bd', 2.4)),
    ];
  },
};

/** A cat's paw reaches in and stamps a paw print on the card. */
export const paw: ReactionLook = {
  ...board, ms: 1150, sound: 'thud',
  stage: { fill: { radial: true, r: 0.9, stops: ['#ffe0bf', '#fbc08d', '#ef9a62'] }, draw: (w, h) => range(Math.ceil(w / 26) + 14).map((i) => line(i * 26 - 320, h + 10, i * 26, -10, '#ffffff', 9, { o: 0.09 })) },
  draw(f) {
    const b = live(f);
    const down = b ? easeInOut(part(b, 0, 0.26)) - easeInOut(part(b, 0.42, 0.78)) : f.press * 0.25;
    const inked = b ? part(b, 0.26, 0.3) : clamp(f.v);
    const bump = hump(part(b, 0.24, 0.5)) * 3;
    const y = lerp(-64, 4, down);
    const fur = tone('#ffe2bd');
    const print = (ink: string, o: number) => group([
      path(heart(100, 108, 21), { fill: ink }),
      ...[[-25, -13, -24], [-9, -27, -8], [9, -27, 8], [25, -13, 24]].map(([dx, dy, a]) => ellipse(100 + dx, 104 + dy, 7, 9.5, { fill: ink, t: turn(a, 100 + dx, 104 + dy) })),
    ], { o });
    return [
      shade(CX, 160, 100, 13, 0.35, '#7c3410'),
      group([
        rect(48, 48, 164, 100, 10, { fill: '#e9d3ae', t: turn(5, CX, 98) }), rect(48, 47, 164, 100, 10, { fill: '#f6e6c8', t: turn(2.4, CX, 98) }),
        ...slab(46, 44, 168, 100, 10, ['#ffffff', '#fffaf0', '#dcc7a0'], 4),
        rect(53, 51, 154, 86, 6, { stroke: '#eadabb', sw: 1.5 }),
        print('#e8dcc6', 1), print('#e5364f', inked),
        ...(inked > 0.5 ? [circle(93, 106, 2, { fill: '#7d1024' }), circle(107, 106, 2, { fill: '#7d1024' }), path('M96 111Q100 115 104 111', { stroke: '#7d1024', sw: 2 })] : []),
        label(170, 109, 30, f.text, inked > 0.5 ? '#d42945' : '#6f5a45', { spacing: -0.5 }),
      ], { t: `${turn(-3, CX, 95)} ${move(0, bump)}` }),
      ...confetti(100, 96, part(b, 0.27, 0.95), 74, 16, ['#ff8a3d', '#ffc83d', '#e5364f']),
      shade(100, 122, 40, 12, 0.4 * down),
      group([
        path('M66-90H134V34C134 62 118 74 100 74S66 62 66 34Z', { fill: { stops: [[fur[2], 0], [fur[1], 0.22], [fur[0], 0.5], [fur[1], 0.8], ['#dba877', 1]] } }),
        ...range(3).map((i) => path(`M${76 + i * 18}-34q7 8 14 0`, { stroke: '#e0a465', sw: 5, o: 0.7 })),
        rect(62, -12, 76, 15, 7, { fill: lit(RED) }), circle(100, 6, 8, { fill: round(BRASS) }), line(95, 7, 105, 7, '#6b4210', 1.6),
        ...[78, 93, 108, 122].map((x, i) => ellipse(x, 66 + (i === 1 || i === 2 ? 5 : 0), 10, 12, { fill: round([fur[0], fur[1], '#e5b283']) })),
      ], { t: move(0, y) }),
    ];
  },
};

/** A glass tube bent into a heart: current climbs both sides from the tip until they meet and it lights up. */
export const circuit: ReactionLook = {
  ...board, ms: 1000, sound: 'zap', idle: true,
  stage: { fill: { radial: true, r: 0.8, stops: ['#1b1634', '#100d22', '#08070f'] }, dark: true, draw: (w, h) => range(w / 14).map((i) => line(i * 14, 0, i * 14, h, '#ffffff', 1, { o: 0.022 })) },
  draw(f) {
    const b = live(f);
    const run = b ? easeInOut(part(b, 0, 0.62)) : clamp(f.v);
    const full = b ? part(b, 0.6, 0.66) * (b < 0.8 && Math.sin(b * 90) > 0.6 ? 0.55 : 1) : part(clamp(f.v), 0.9, 1);
    const hum = f.still ? 1 : 0.94 + 0.06 * Math.sin(f.t * 9);
    const [y, s, len] = [74, 46, 152];
    const tube = (color: string, sw: number, o = 1): Shape[] => run < 0.01 ? [] : ([1, -1] as const).map((d) =>
      path(halfHeart(CX, y, s, d), { stroke: color, sw, dash: `${len} 400`, dashOffset: n2(len * (1 - run)), o }));
    return [
      glow(CX, y, 190, '#ff1f5a', 0.5 * full * hum),
      path('M-60 92C-10 60 10 118 52 92M208 92C250 66 270 118 320 90', { stroke: '#05040a', sw: 6 }), path('M-60 90C-10 58 10 116 52 90M208 90C250 64 270 116 320 88', { stroke: '#3b3556', sw: 1.5 }),
      shade(CX, 178, 92, 11, 0.7), ...slab(56, 4, 148, 164, 22, ['#4b4668', '#231f38', '#0d0b18'], 7),
      ...[[70, 18], [190, 18], [70, 154], [190, 154]].flatMap(([a, c], i) => screw(a, c, 3.4, i * 40)),
      group([glow(CX, y, 90, '#ff1f5a', 0.75 * full * hum)], { clip: box(56, 4, 148, 164, 22) }),
      path(heart(CX, y + 5, s), { stroke: '#000000', sw: 11, o: 0.35 }),
      path(heart(CX, y, s), { stroke: '#4a4560', sw: 10 }), path(heart(CX, y, s), { stroke: '#211d33', sw: 7 }), path(heart(CX - 1, y - 2, s), { stroke: '#ffffff', sw: 1.2, o: 0.28 }),
      group(tube('#ff1f5a', 17, 0.95 * hum), { blur: 7 }), ...tube('#ff2f64', 9), ...tube('#ff9db3', 5), ...tube('#fff3f5', 2.4),
      ...[[-32, -36], [32, -36], [-41, 12], [41, 12]].map(([dx, dy]) => rect(CX + dx - 3, y + dy - 6, 6, 12, 2, { fill: brushed(STEEL, 0), t: turn(dx > 0 ? 40 : -40, CX + dx, y + dy) })),
      ...(b && run < 1 ? range(10).map((i) => { const [x, z] = polar(CX + (i % 2 ? 1 : -1) * lerp(8, 46, hump(run)), lerp(y + 38, y - 34, run), 6 + rand(i, b * 40 | 0) * 14, i * 47); return circle(x, z, 1.8, { fill: '#ffffff' }); }) : []),
      label(CX, 150, 20, f.text, mix('#69617f', '#ffd9e1', full), { spacing: 2 }),
    ];
  },
};

/** The desk counter that turns over: each new like flips its flaps, with a party at a round number. It shows the count itself. */
export const flip: ReactionLook = {
  ...board, w: 300, ms: 1100, sound: 'clunk',
  stage: { fill: { radial: true, x: 0.4, y: 0.3, r: 0.95, stops: ['#ffd25e', '#fbad2e', '#e9841a'] } },
  draw(f) {
    const on = clamp(f.v);
    const b = live(f);
    const now = f.text.padStart(5, ' ');
    // The count before: one less after liking, one more after taking it back.
    const before = String(f.n + (f.v > 0.5 ? -1 : 1)).padStart(now.length, ' ').slice(-now.length);
    const [cw, ch, y0] = [30, 56, 60];
    const mid = y0 + ch / 2;
    const cell = (i: number): Shape[] => {
      const x = 105 + i * (cw + 3);
      const [d, old] = [now[i], before[i]];
      const k = d === old || !b ? 1 : part(b, 0.06 * (now.length - 1 - i), 0.34 + 0.06 * (now.length - 1 - i));
      const half = (s: string, top: boolean, t?: string) => group([
        rect(x, y0, cw, ch, 5, { fill: { down: true, stops: top ? ['#4a4d57', '#2a2c34'] : ['#22242b', '#363943'] } }),
        label(x + cw / 2, mid + 14, 40, s, '#fff8ea', { spacing: -1 }),
      ], { clip: top ? `M${x} ${y0}h${cw}v${ch / 2 - 0.7}h-${cw}z` : `M${x} ${mid + 0.7}h${cw}v${ch / 2}h-${cw}z`, t });
      return [
        half(d, true), half(k < 1 ? old : d, false),
        ...(k < 1 ? [k < 0.5 ? half(old, true, scaleAt(x, mid, 1, Math.cos(k * Math.PI))) : half(d, false, scaleAt(x, mid, 1, -Math.cos(k * Math.PI)))] : []),
        rect(x - 1, mid - 5, 3, 10, 1, { fill: brushed(BRASS, 90) }), rect(x + cw - 2, mid - 5, 3, 10, 1, { fill: brushed(BRASS, 90) }),
      ];
    };
    const round10 = f.v > 0.5 && f.n > 0 && f.n % 1000 === 0;
    const dip = f.press * 3;
    return [
      shade(150, 158, 138, 14, 0.4, '#7a3c00'),
      ...slab(22, 38, 256, 102, 20, ['#fffdf5', '#f7ecd2', '#c3a976'], 9),
      ...[[34, 50], [266, 50], [34, 128], [266, 128]].flatMap(([a, c], i) => screw(a, c, 2.8, i * 55)),
      ...recess(98, 52, 172, 72, 9), ...range(now.length).flatMap(cell),
      circle(61, 90, 28, { fill: brushed(STEEL) }), circle(61, 90, 23, { fill: '#3a1218' }),
      circle(61, 92, 21, { fill: RED[2] }), circle(61, 88 + dip, 21, { fill: round(RED) }),
      path(heart(61, 89 + dip, 11), { fill: '#fff4ec', o: 0.55 + 0.45 * on }), ellipse(54, 77 + dip, 8, 3.6, { fill: '#ffffff', o: 0.5, t: turn(-24, 54, 77) }),
      ...range(3).map((i) => circle(50 + i * 11, 50, 2.6, { fill: on ? '#ff4d3d' : '#8d6f4a' })), ...range(6).map((i) => line(48 + i * 5, 127, 48 + i * 5, 132, '#a58c5e', 2)),
      ...confetti(186, 54, round10 ? part(b, 0.3, 1) : 0, 120, 40),
    ];
  },
};

/** A drop falls into a glass heart; the water rises, sloshes and settles with bubbles in it. */
export const flask: ReactionLook = {
  ...board, ms: 1300, sound: 'drop', idle: true,
  stage: { fill: { angle: 50, stops: ['#c9f0fb', '#e4f8fc', '#9adbec'] }, draw: (w, h) => range(12).map((i) => circle(rand(i, 3) * w, rand(i, 4) * h, 4 + rand(i, 5) * 9, { fill: { radial: true, x: 0.35, y: 0.3, stops: [['#ffffff', 0, 0.8], ['#ffffff', 0.6, 0.1], ['#4fb9dd', 1, 0.35]] } })) },
  draw(f) {
    const b = live(f);
    const fall = part(b, 0, 0.24);
    const up = b ? easeOut(part(b, 0.24, 0.85)) : clamp(f.v);
    const slosh = b ? 5 * part(b, 0.24, 0.3) * (1 - b) : 0;
    const [y, s] = [76, 62];
    const top = lerp(y + 40, y - 34, up);
    const d = heart(CX, y, s);
    const drop = 'M0-13C6-4 9 1 9 6a9 9 0 0 1-18 0C-9 1-6-4 0-13Z';
    const wave = f.t * 2.4 + b * 12;
    return [
      shade(CX, 152, 58, 9, 0.3, '#0b5b86'), glow(CX, 146, 60, '#53d3ff', 0.4 * up),
      path(d, { fill: { radial: true, x: 0.4, y: 0.3, r: 0.85, stops: [['#ffffff', 0, 0.75], ['#d3f3fc', 0.55, 0.35], ['#4fb4dd', 1, 0.5]] } }),
      group([
        path(water(CX - s, s * 2, top - 3, y + s, slosh + 1.6, wave + 2), { fill: WATER[0], o: 0.55 }),
        path(water(CX - s, s * 2, top, y + s, slosh + 1.8, wave), { fill: { down: true, stops: [WATER[0], WATER[1], WATER[2]] } }),
        ...range(9).map((i) => {
          const k = (f.t * (0.16 + rand(i) * 0.12) + rand(i, 2)) % 1;
          return circle(CX + (rand(i, 3) - 0.5) * s * 1.2, lerp(y + s * 0.8, top + 4, k), 1.4 + rand(i, 4) * 2.6, { stroke: '#ffffff', sw: 1, o: 0.75 * hump(k) * part(up, 0.2, 0.5) });
        }),
        ellipse(CX, top, 26 * hump(part(b, 0.22, 0.6)), 4, { stroke: '#ffffff', sw: 2, o: 0.8 }),
      ], { clip: d }),
      path(d, { stroke: { angle: 60, stops: ['#ffffff', '#6fc6e8', '#ffffff', '#3ba0cc'] }, sw: 4.5 }), path(heart(CX, y, s * 0.92), { stroke: { angle: 60, stops: [['#ffffff', 0, 0.9], ['#ffffff', 0.4, 0], ['#ffffff', 1, 0.5]] }, sw: 2.4 }),
      ellipse(CX, y - 30, 13, 4.5, { fill: '#2b88b5', stroke: '#e9fbff', sw: 2.4 }),
      path(`M${CX - 48} ${y - 14}C${CX - 50} ${y - 34} ${CX - 40} ${y - 44} ${CX - 26} ${y - 45}`, { stroke: '#ffffff', sw: 7, o: 0.85 }), circle(CX - 46, y - 1, 3, { fill: '#ffffff', o: 0.85 }),
      group([path(drop, { fill: { radial: true, x: 0.35, y: 0.5, stops: ['#b8f0ff', '#2aa6f2', '#0a5cc0'] } }), ellipse(-3, 6, 2, 3.4, { fill: '#ffffff', o: 0.8 })],
        { t: move(CX, fall ? lerp(-8, top - 8, fall * fall) : -8 + f.press * 5), o: b && fall >= 1 ? part(b, 0.75, 1) : 1 }),
      ...range(b ? 7 : 0).map((i) => { const k = part(b, 0.23, 0.6); return circle(CX + (i - 3) * 8 * k, y - 32 - hump(k) * (14 + rand(i) * 16), 2.6, { fill: WATER[1], o: k > 0 && k < 1 ? 1 : 0 }); }),
      ...plate(f, CX, 168),
    ];
  },
};

/** A thumb shot up out of a steel ring on a spring. */
export const spring: ReactionLook = {
  ...board, ms: 1100, sound: 'spring',
  stage: { fill: { radial: true, y: 0.42, r: 0.75, stops: ['#3f7bff', '#1c4be0', '#10249c'] }, dark: true, draw: (w, h) => range(5).map((i) => ellipse(w / 2, h * 0.72, 90 + i * 52, 34 + i * 20, { stroke: '#ffffff', sw: 1, o: 0.09 })) },
  draw(f) {
    const b = live(f);
    const rise = b ? 1 + Math.sin(b * Math.PI * 5) * (1 - b) ** 1.5 * 0.42 - (1 - part(b, 0, 0.12)) : clamp(f.v, 0, 1.3);
    const top = lerp(140, 84, rise) + f.press * 7;
    const show = clamp(rise * 1.6);
    const skin = tone('#ffc02e');
    const coils = 6;
    const c = (i: number) => lerp(150, top + 8, i / coils);
    return [
      shade(CX, 168, 96, 14, 0.5, '#050a3a'), glow(CX, 120, 120, '#6fa0ff', 0.3 * show),
      ellipse(CX, 156, 74, 20, { fill: STEEL[2] }), ellipse(CX, 148, 74, 20, { fill: brushed(STEEL, 0) }), ellipse(CX, 147, 58, 14, { fill: { down: true, stops: ['#0a1140', '#2b3f9c'] } }),
      ...range(3).map((i) => circle(CX - 12 + i * 12, 169, 2.6, { fill: show > 0.5 ? '#ffe27a' : '#3a4460' })),
      ...range(coils).flatMap((i) => [
        path(`M${CX - 20} ${n2(c(i))}Q${CX} ${n2(lerp(c(i), c(i + 1), 0.5) - 5)} ${CX + 20} ${n2(c(i + 1))}`, { stroke: '#5a6684', sw: 5 }),
        path(`M${CX + 20} ${n2(c(i))}Q${CX} ${n2(c(i) + 9)} ${CX - 20} ${n2(c(i))}`, { stroke: brushed(STEEL, 0), sw: 5.5 }),
      ]),
      ellipse(CX, top + 9, 47, 13, { fill: '#a83c05' }), ellipse(CX, top + 2, 47, 13, { fill: { angle: 20, stops: ['#ffb16a', '#ff7a1f', '#e35a08'] } }), ellipse(CX, top + 1, 38, 9, { stroke: '#ffffff', sw: 1.4, o: 0.35 }),
      group([path(heart(CX, top + 1, 13), { fill: '#fff1e2', o: 1 - show, t: scaleAt(CX, top + 1, 1, 0.5) })]),
      group([
        rect(CX - 33, top - 40, 17, 40, 4, { fill: lit(RED) }), path(heart(CX - 24.5, top - 20, 5), { fill: '#ffffff' }),
        path(`M${CX - 16} ${top - 38}C${CX - 6} ${top - 42} ${CX - 3} ${top - 56} ${CX - 3} ${top - 68}C${CX - 3} ${top - 80} ${CX + 13} ${top - 78} ${CX + 13} ${top - 62}C${CX + 13} ${top - 54} ${CX + 10} ${top - 46} ${CX + 10} ${top - 44}H${CX + 24}V${top - 2}H${CX - 16}Z`, { fill: lit(skin) }),
        ...range(4).map((i) => rect(CX + 4 - (i === 3 ? 1 : 0), top - 45 + i * 11, 30 - Math.abs(i - 1) * 2.4, 11.5, 5.8, { fill: { down: true, stops: [skin[0], skin[1], '#e08a08'] } })),
        ellipse(CX + 2, top - 67, 2.6, 7, { fill: '#ffffff', o: 0.65, t: turn(8, CX + 2, top - 67) }),
      ], { o: clamp(show * 3 - 0.6), t: scaleAt(CX, top, 0.4 + 0.6 * show) }),
      ...confetti(CX, 60, part(b, 0.08, 0.95), 104, 26),
      label(CX + 72, 66 - 18 * easeOut(b), 26, '+1', '#ffe27a', { o: b ? 1 - part(b, 0.7, 1) : 0, t: turn(8, CX + 72, 60) }),
      label(CX + 100, 164, 20, f.text, '#ffffff', { o: 0.95 }),
    ];
  },
};

/** Hold to draw the golden arrow back; let go and it goes through the heart, which turns red and trembles. */
export const arrow: ReactionLook = {
  ...board, ms: 1200, sound: 'whoosh',
  stage: { fill: { radial: true, r: 0.8, stops: ['#fff3ec', '#ffd3d6', '#f9aebb'] } },
  draw(f) {
    const b = live(f);
    const [x, y] = [CX, 72];
    const flight = b ? easeOut(part(b, 0, 0.2)) : clamp(f.v);
    const hit = part(b, 0.1, 0.16);
    const on = b ? hit : clamp(f.v);
    const quiver = b > 0.2 ? Math.sin(b * 70) * (1 - b) * 3 : 0;
    const beat = 1 + hump(part(b, 0.1, 0.4)) * 0.2 + hump(part(b, 0.45, 0.7)) * 0.08;
    const d = lerp(-124, 0, flight) - f.press * 16;
    // Drawn along x with its middle at 0, then turned to fly up and to the right.
    const shaft: Shape[] = [
      line(-66, 1.5, 58, 1.5, GOLD[2], 6), line(-66, 0, 58, 0, { down: true, stops: [GOLD[0], GOLD[1]] }, 5), line(-64, -1.2, 56, -1.2, '#fff4c8', 1.4),
      path('M54-11L86 0L54 11L61 0Z', { fill: lit(GOLD), stroke: GOLD[2], sw: 1.4 }), path('M61 0L86 0L54-11Z', { fill: '#ffffff', o: 0.4 }),
      ...range(3).flatMap((i) => [path(`M${-50 - i * 10} 0l-12-13h9l12 13z`, { fill: lit(tone('#25b7c9')) }), path(`M${-50 - i * 10} 0l-12 13h9l12-13z`, { fill: lit(tone('#128aa8')) })]),
    ];
    const fly = `${move(x + d * 0.82, y - d * 0.57)} ${turn(-35 + quiver)}`;
    const rim = `M${x - 200} ${y - 200}H${x + 14}L${x - 34} ${y + 200}H${x - 200}Z`;
    return [
      ...range(24).map((i) => { const [a, c] = polar(x, y, 66, i * 15 + f.press * 20); const [e, g] = polar(x, y, i % 6 ? 62 : 57, i * 15 + f.press * 20); return line(a, c, e, g, '#c99a5b', i % 6 ? 1 : 2.2, { o: 0.6 }); }),
      path(arc(x, y, 72, 0, 359), { stroke: '#ffffff', sw: 2, o: 0.8 }), glow(x, y, 96, RED[1], 0.3 * on), shade(x, 136, 40, 7, 0.3, '#8c2440'),
      ripple(x, y, 40, 110, part(b, 0.12, 0.6), RED[1], 6),
      group(shaft, { t: fly }),
      group(twoTone(x, y, 46, on), { t: scaleAt(x, y, beat) }),
      group([group(shaft, { t: fly })], { clip: rim }),
      ...confetti(x, y, part(b, 0.12, 0.95), 96, 24, ['#ff4d6d', '#ffc83d', '#ff9fb0', '#25b7c9']),
      ...range(b ? 6 : 0).map((i) => { const k = part(b, 0.12, 1); const [a, c] = polar(x, y, 44 + 50 * easeOut(k), i * 60 + 15); return gloss(a, c - 12 * k, 8 * (1 - k * 0.5), RED, 1 - k); }),
      ...plate(f, x, 166),
    ];
  },
};

// Bead places inside the heart, in staggered rows.
const BEADS = range(15).flatMap((r) => range(15).map((c) => [(c - 7 + (r % 2) / 2) * 7.6, (r - 7) * 6.8] as const)).filter(([x, y]) => {
  const [a, b] = [x / 47, -(y - 5) / 43];
  return (a * a + b * b - 0.8) ** 3 - a * a * b ** 3 * 1.1 < 0;
});
/** Beads with a shaded side and a highlight; the shading of them all is one path, and so are the highlights. */
const beadShapes = (all: { x: number; y: number; r: number; color: string }[]): Shape[] => [
  ...all.map((b) => circle(b.x, b.y, b.r, { fill: b.color })),
  path(all.map((b) => disc(b.x + b.r * 0.2, b.y + b.r * 0.25, b.r * 0.78)).join(''), { fill: '#000000', o: 0.16 }),
  path(all.map((b) => disc(b.x - b.r * 0.3, b.y - b.r * 0.35, b.r * 0.34)).join(''), { fill: '#ffffff', o: 0.85 }),
];
/** Loose steel beads fly together into a heart when the magnet comes on. */
export const beads: ReactionLook = {
  ...board, ms: 1300, sound: 'tick', idle: true,
  stage: { fill: { radial: true, r: 0.8, stops: ['#3a1c4d', '#1f1031', '#0f0819'] }, dark: true },
  draw(f) {
    const b = live(f);
    const on = clamp(f.v);
    return [
      glow(CX, 72, 120, '#e33b86', 0.18 + 0.32 * on),
      ripple(CX, 72, 90, 20, part(b, 0, 0.35), '#ff7ab5', 3),
      ...beadShapes(BEADS.map(([bx, by], i) => {
        const a = rand(i) * 360 + f.t * (4 + rand(i, 9) * 5);
        const [sx, sy] = polar(CX, 72, 58 + rand(i, 2) * 56, a);
        const k = b ? easeBack(part(b, rand(i, 3) * 0.28, 0.5 + rand(i, 3) * 0.28)) : on;
        const [x, y] = [lerp(sx, CX + bx, k), lerp(72 + (sy - 72) * 0.62, 72 + by, k) + f.press * 2];
        const r = lerp(2.2 + rand(i, 4) * 1.4, 4, clamp(k));
        const color = mix(mix('#ff5a5f', '#c94bd8', clamp((bx + 50) / 100)), '#5b3bb8', clamp((y - 72) / 110));
        return { x, y, r, color };
      })),
      ...plate(f, CX, 160, true),
    ];
  },
};

/** Hold to keep adding: hearts of every colour stream out of the button while the finger stays down. Use with `repeat`. */
export const stream: ReactionLook = {
  ...board, ms: 900, sound: 'pop',
  stage: { fill: { angle: 40, stops: ['#ffe3ee', '#f3dcfb', '#e2dcff'] } },
  draw(f) {
    const b = live(f);
    const flow = Math.max(f.press, b ? 1 - b : 0);
    const y = 116 + f.press * 4;
    return [
      shade(CX, 164, 92, 12, 0.35, '#8a1744'),
      ...(f.still ? [] : range(16).map((i) => {
        const k = ((f.t + f.v2 * 0.9) * (0.75 + rand(i, 6) * 0.35) + i / 16) % 1;
        const x = CX - 34 + Math.sin(k * 5 + i * 2.1) * (10 + 26 * k) + (rand(i, 7) - 0.5) * 110 * k;
        return group([gloss(x, 96 - k * 108, 7 + rand(i, 8) * 9, i % 3 ? RED : tone(PARTY[i % 5]))], { o: flow * hump(Math.min(1, k * 1.15)) ** 0.6, t: turn(Math.sin(k * 7 + i) * 18, x, 96 - k * 108) });
      })),
      ...slab(40, y - 30, 180, 60, 30, ['#ff8fa3', '#f7365a', '#ad0c39'], 9 - f.press * 4),
      shine(box(52, y - 26, 156, 17, 8), 0.4),
      group([gloss(82, y, 19, ['#ffffff', '#fff0ee', '#f4b9c0'])], { t: scaleAt(82, y, 1 + hump(b * 2) * 0.2 - f.press * 0.1) }),
      label(154, y + 11, 30, f.text, '#ffffff', { spacing: -0.5, t: scaleAt(154, y, 1 + hump(b * 2.4) * 0.14) }),
    ];
  },
};

/** One star of a <Rating>: a gold star that hops while it lights up. */
export const ratingStar: Scene = {
  w: 44, h: 44, bleed: 12,
  draw(f) {
    const on = clamp(f.v);
    const hop = clamp(f.vel, 0, 14) * 0.7;
    const y = 22 - hop;
    const face = (t: Tone, o: number) => group([
      path(star(22, y + 3, 5, 16, 8), { fill: t[2], stroke: t[2], sw: 4 }), path(star(22, y, 5, 16, 8), { fill: round(t), stroke: round(t), sw: 4 }),
      ...range(5).map((i) => path(`M22 ${n2(y)}L${polar(22, y, 16, i * 72)}L${polar(22, y, 8, i * 72 - 36)}Z`, { fill: '#ffffff', o: 0.3 })),
    ], { o });
    return [glow(22, 22, 30, GOLD[1], 0.45 * on), shade(22, 41, 12, 2.6, 0.3), group([face(SLATE, 1), face(GOLD, on)], { t: turn(clamp(f.vel, 0, 14) * 1.5, 22, y) })];
  },
};

/** The burst after turning on or adding one, for `v2`: it restarts when `pressed` turns on or `count` goes up while
 *  pressed. Shared by both platforms' <Reaction>. */
export function useBurst(pressed: boolean, count: number | undefined, still: boolean, ms = 700) {
  const [run, setRun] = useState(0);
  const last = useRef({ pressed, count });
  useEffect(() => {
    const was = last.current;
    if (pressed && (!was.pressed || (count ?? 0) > (was.count ?? 0))) setRun((r) => r + 1);
    last.current = { pressed, count };
  }, [pressed, count]);
  return useOnce(run, ms, still);
}
