// Switch scenes, for <Switch> (a row of settings) and <SwitchArt> (the switch as the hero, on its own stage) on both
// platforms. A frame carries: `v` the spring that follows `checked` (0 off, 1 on; it passes the ends a little while it
// settles, or follows the finger while dragged), `vel` its speed, `press` how hard it is held (the lamp: how far its cord is
// pulled), and `n` 1 when it stands on its stage: only then may it light the room around it. Every look shows the state by
// shape as well as colour: a mark, a word, a sun or moon, a light.
import type { SpringOptions } from './hooks';
import { BRASS, brushed, glow, round, screw, shade, STEEL, type Tone } from './material';
import { arc, box, circle, clamp, dotGrid, easeOut, ellipse, group, hump, label, lerp, line, mix, move, n2, part, path, poly, rand, range, rays, rect, scaleAt, tick, turn, type Frame, type Paint, type Scene, type Shape } from './scene';

export interface SwitchLook extends Scene {
  w: number;
  /** Drawn width in a row of settings, when it differs from `w`. */
  size?: number;
  /** The spring `v` follows, when it differs from a snappy switch's. */
  spring?: SpringOptions;
  /** Pulled down, like a cord, instead of slid sideways. */
  pull?: boolean;
}

// The hero switches share one size: a 200 × 100 track in a 240 × 130 box, its knob travelling 100 px.
const W = 240, H = 130, X = 20, Y = 15, TW = 200, TH = 100;
const knobX = (f: Frame) => lerp(70, 170, f.v);
/** Room around the scene that light may spill into. */
const ROOM = 240;
/** Light that fills the room around the switch while it stands on its stage. */
const room = (f: Frame, fill: Paint, o: number): Shape[] =>
  f.n && o > 0.002 ? [rect(-ROOM, -ROOM, W + 2 * ROOM, H + 2 * ROOM, 0, { fill, o })] : [];
/** A soft shadow inside a rounded hole, darkest under its top edge. */
const inner = (x: number, y: number, w: number, h: number, r: number, o = 0.35, d = 7, color = '#000000'): Shape =>
  group([group([rect(x - d, y - d * 0.4, w + 2 * d, h + 2 * d, r + d, { stroke: color, sw: d * 2, o })], { blur: d * 0.7 })], { clip: box(x, y, w, h, r) });
/** A soft shadow a raised shape casts, offset down. */
const drop = (x: number, y: number, w: number, h: number, r: number, o = 0.3, d = 6, color = '#000000'): Shape =>
  group([rect(x, y + d * 0.6, w, h, r, { fill: color, o })], { blur: d });
const glowRing = (x: number, y: number, r: number, color: string, o: number): Shape[] =>
  [1, 2, 3].map((i) => circle(x, y, r + i * 13, { fill: color, o: o * (0.3 - i * 0.06) }));

/** A flat pill with a stretchy white knob and an I / O mark. The default look, for any setting in a row. */
export const pill: SwitchLook = {
  w: 60, h: 38,
  draw(f) {
    const k = clamp(f.v);
    const grow = clamp(Math.abs(f.vel) * 0.05, 0, 0.45) * 26 + f.press * 4;
    const left = lerp(18, 42, f.v) - 13 - (f.vel < 0 ? grow : grow * 0.3);
    return [
      rect(0, 5, 60, 32, 16, { fill: f.c.lineStrong }), rect(0, 5, 60, 32, 16, { fill: f.c.brandShadow, o: k }),
      rect(0, 2, 60, 32, 16, { fill: f.c.track }), rect(0, 2, 60, 32, 16, { fill: f.c.brand, o: k }),
      line(17, 13, 17, 23, f.c.onBrand, 3, { o: k }),
      circle(44, 18, 5, { stroke: f.c.muted, sw: 2.5, o: 1 - k }),
      rect(left, 7.5, 26 + grow * 1.3, 26, 13, { fill: f.c.lineStrong }),
      rect(left, 5, 26 + grow * 1.3, 26, 13, { fill: '#ffffff', stroke: f.c.lineStrong, sw: 1.5 }),
    ];
  },
};

/** The sun rolls across a blue sky, the clouds sink away and it turns into the moon among stars; the room goes dark. For
 *  dark mode: on is night. */
export const sky: SwitchLook = {
  w: W, h: H, size: 76, bleed: ROOM, sound: 'whoosh',
  stage: { fill: { angle: 70, stops: ['#75bdfa', '#cfeaff', '#e8f6ff'] } },
  draw(f) {
    const k = clamp(f.v), x = knobX(f), y = 65;
    const clip = box(X, Y, TW, TH, 50);
    const cloud = (dy: number, color: string, pts: number[][]) => group(pts.map(([cx, cy, r]) => circle(cx, cy + dy, r, { fill: color })));
    return [
      ...room(f, { radial: true, x: 0.5, y: 0.45, r: 0.75, stops: ['#3d4d84', '#18234f', '#0b1230'] }, k),
      shade(W / 2, Y + TH + 8, 110, 14, 0.28, '#1a4470'),
      rect(X - 3, Y - 3, TW + 6, TH + 6, 53, { fill: { down: true, stops: [['#ffffff', 0, 0.95], ['#ffffff', 1, 0.55]] } }),
      group([
        rect(X, Y, TW, TH, 50, { fill: { down: true, stops: ['#2085df', '#7dccfd'] } }),
        // Bands of sunlight, centred on the sun, move with it.
        ...[150, 112, 78].map((r, i) => circle(x, y, r, { fill: '#ffffff', o: (0.08 + i * 0.05) * (1 - k) })),
        group([
          rect(X, Y, TW, TH, 50, { fill: { down: true, stops: ['#09153c', '#293267'] } }),
          ...range(14).map((i) => circle(X + 14 + rand(i) * 120, Y + 12 + rand(i, 2) * 76, 0.8 + rand(i, 3) * 1.6, { fill: '#ffffff', o: 0.5 + rand(i, 4) * 0.5 })),
        ], { o: k, t: move(0, -18 * (1 - k)) }),
        ...[120, 92, 66].map((r, i) => circle(x, y, r, { fill: '#d2deff', o: (0.04 + i * 0.03) * k })),
        cloud(70 * easeOut(k), '#c1defb', [[212, 88, 34], [180, 104, 26], [152, 114, 22], [124, 122, 20]]),
        cloud(80 * easeOut(k), '#ffffff', [[220, 104, 30], [192, 114, 24], [164, 122, 20]]),
        inner(X, Y, TW, TH, 50, 0.4, 9, '#001137'),
      ], { clip }),
      // The sun, then the moon fading in over it.
      circle(x + 3, y + 6, 42, { fill: '#000000', o: 0.22 }),
      circle(x, y, 42, { fill: { radial: true, x: 0.37, y: 0.32, r: 0.75, stops: [['#fff8a2', 0], ['#ffc929', 0.5], ['#eb730d', 1]] } }),
      group([
        circle(x, y, 42, { fill: { angle: 50, stops: ['#ffffff', '#bcc3da'] } }),
        ...[[12, -10, 9], [-11, 9, 7], [10, 18, 4], [-16, -14, 4]].map(([dx, dy, r]) => circle(x + dx, y + dy, r, { fill: { angle: 50, stops: ['#a2a7bb', '#c9cee0'] } })),
      ], { o: k, t: turn(-40 * (1 - k), x, y) }),
      ellipse(x - 13, y - 22, 14, 7, { fill: '#ffffff', o: 0.6, t: turn(-30, x - 13, y - 22) }),
    ];
  },
};

/** A toggle lever on a brushed steel plate flips over with a clunk and lights the lamp beside it. For sound, power and
 *  other "real" settings. */
export const metal: SwitchLook = {
  w: W, h: H, size: 84, bleed: 60, sound: 'clunk',
  stage: { fill: { radial: true, x: 0.5, y: 0.1, r: 0.95, stops: ['#4a4b52', '#1f2026', '#0d0e12'] }, dark: true },
  draw(f) {
    const k = clamp(f.v);
    const [px, py] = [78, 68];
    const deg = lerp(-56, 56, f.v);
    const a = (deg * Math.PI) / 180;
    const [tx, ty] = [px + Math.sin(a) * 50, py - Math.cos(a) * 24 - 6 + f.press * 3];
    const plate = [16, 14, 208, 104, 10] as const;
    return [
      shade(W / 2, 128, 120, 14, 0.7),
      rect(16, 20, 208, 104, 10, { fill: '#4e4b46' }),
      rect(...plate, { fill: brushed(['#ffffff', '#c9c4ba', '#8e8b85'], 125) }),
      group(range(26).map((i) => line(16, 18 + i * 4, 224, 18 + i * 4, '#000000', 0.6, { o: 0.07 })), { clip: box(...plate) }),
      rect(17, 15, 206, 102, 9, { stroke: { down: true, stops: [['#ffffff', 0, 0.9], ['#ffffff', 0.5, 0.1], ['#000000', 1, 0.25]] }, sw: 1.5 }),
      ...[[28, 26], [212, 26], [28, 106], [212, 106]].flatMap(([sx, sy], i) => screw(sx, sy, 4, 30 + i * 50)),
      // The bakelite socket.
      circle(px, py + 2, 35, { fill: '#000000', o: 0.35 }),
      circle(px, py, 33, { fill: { angle: 135, stops: ['#b8b8b8', '#2a2a2e', '#5a5a60', '#111114'] } }),
      circle(px, py, 27, { fill: { radial: true, stops: [['#000000', 0.6], ['#36383a', 0.8], ['#111111', 1]] } }),
      circle(px, py, 12, { fill: '#060607' }),
      // The lamp, its bezel and its light.
      circle(172, 68, 20, { fill: '#212223' }),
      circle(172, 70, 20, { fill: '#000000', o: 0.3 }),
      circle(172, 68, 15, { fill: { radial: true, stops: ['#5f271a', '#1b0d0a'] } }),
      circle(172, 68, 15, { fill: { radial: true, stops: ['#ffd28a', '#ff7a1a', '#c21800'] }, o: k }),
      glow(172, 68, 70, '#ff5a1a', 0.75 * k),
      ellipse(167, 62, 5, 3, { fill: '#ffffff', o: 0.75 }),
      // The lever's shadow, the rod and its ball.
      line(px + 6, py + 8, tx + 10, ty + 16, '#000000', 9, { o: 0.25 }),
      line(px, py, tx, ty, '#16161a', 11),
      line(px, py, tx, ty, '#8d9098', 7),
      line(px - 1.5, py - 1.5, tx - 1.5, ty - 1.5, '#ffffff', 2.4, { o: 0.75 }),
      circle(px, py, 8, { fill: round(['#9a9ca2', '#3b3c40', '#101012']) }),
      shade(tx + 6, ty + 16, 14, 6, 0.4),
      circle(tx, ty, 13, { fill: { radial: true, x: 0.31, y: 0.27, r: 0.85, stops: [['#ffffff', 0], ['#c0c0c0', 0.15], ['#424242', 0.5], ['#000000', 0.7], ['#b0b0b0', 1]] } }),
    ];
  },
};

const PINK: Tone = ['#ff8db2', '#eb1f62', '#a00937'];
const MINT: Tone = ['#86f2c4', '#14b87c', '#057049'];
/** A jelly ball squashes as it bounces across a gel rail, and both turn from pink to mint. For playful settings such as
 *  sounds. */
export const jelly: SwitchLook = {
  w: W, h: H, size: 76, bleed: ROOM, sound: 'pop',
  stage: { fill: { radial: true, x: 0.46, y: 0.32, r: 0.8, stops: ['#fff7f7', '#f9ccd8'] } },
  draw(f) {
    const k = clamp(f.v), x = knobX(f), y = 65;
    // Squash along the way it moves, then wobble as the spring passes the end.
    const sq = clamp(Math.abs(f.vel) * 0.035 + Math.abs(f.v - k) * 2.2, 0, 0.28);
    const gel = (top: string, mid: string, low: string, o = 1) => rect(X, Y, TW, TH, 50, { fill: { angle: 75, stops: [[top, 0], [mid, 0.65], [low, 1]] }, o });
    const ballTone = (t: Tone, o = 1) => circle(x, y, 42, { fill: { radial: true, x: 0.46, y: 0.33, r: 0.7, stops: [[t[0], 0], [t[1], 0.56], [t[2], 1]] }, o });
    return [
      ...room(f, { radial: true, x: 0.5, y: 0.4, r: 0.8, stops: ['#f1fff8', '#c6f0dc'] }, k),
      shade(W / 2, Y + TH + 8, 110, 14, 0.22, '#cf386c'),
      rect(X - 3, Y - 3, TW + 6, TH + 6, 53, { fill: '#ffffff' }),
      gel('#fff6f8', '#ffc0cf', '#ffe2ec'), gel('#f2fff9', '#a6ecd0', '#dcfaee', k),
      inner(X, Y, TW, TH, 50, 0.25, 8, mix('#ff95b2', '#3fc896', k)),
      rect(X + 4, Y + 3, TW - 8, TH - 6, 47, { stroke: { down: true, stops: [['#ffffff', 0, 0.9], ['#ffffff', 0.4, 0]] }, sw: 3 }),
      shade(x, y + 40, 40 * (1 + sq), 9, 0.45, mix('#b0093a', '#05603e', k)),
      group([
        ballTone(PINK), ballTone(MINT, k),
        ellipse(x - 14, y - 22, 13, 8, { fill: '#ffffff', o: 0.9, t: turn(-28, x - 14, y - 22) }),
        ...[[16, 14, 3.4], [-12, 8, 2.4], [10, -12, 1.8], [-4, 22, 1.6]].map(([dx, dy, r]) => circle(x + dx, y + dy, r, { fill: '#ffffff', o: 0.7 })),
        path(`M${n2(x - 20)} ${n2(y + 14)}Q${n2(x - 8)} ${n2(y + 30)} ${n2(x + 14)} ${n2(y + 24)}`, { stroke: '#ffffff', sw: 3, o: 0.55 }),
      ], { t: scaleAt(x, y + 42, 1 + sq, 1 - sq * 0.8) }),
    ];
  },
};

const WORD = 'LIQUID';
/** A glass lens on a frosted rail. Behind the rail the word blurs; under the lens it swells and splits into colour. */
export const glass: SwitchLook = {
  w: W, h: H, size: 80, bleed: ROOM, sound: 'click',
  stage: {
    fill: '#0e112b', dark: true,
    draw: (w, h) => [glow(w * 0.24, h * 0.46, w * 0.55, '#069ccf', 0.95), glow(w * 0.76, h * 0.5, w * 0.55, '#de3f93', 0.9)],
  },
  draw(f) {
    const k = clamp(f.v), x = knobX(f), y = 65;
    const r = 42, sx = 1 + f.press * 0.08, sy = 1 - f.press * 0.08;
    const word = (look: { o?: number; fill?: string } = {}, t?: string) =>
      label(W / 2, 88, 66, WORD, look.fill ?? '#f0f8ff', { o: look.o ?? 1, spacing: -2, t });
    const track = box(X, Y, TW, TH, 50);
    return [
      // The word belongs to the stage: drawn only there, sharp outside the rail and frosted inside it.
      ...(f.n ? [word({ o: 0.3 })] : []),
      drop(X, Y + 6, TW, TH, 50, 0.45, 12, '#070a1f'),
      group([
        ...(f.n ? [group([word({ o: 0.5 })], { blur: 4 })] : []),
        rect(X, Y, TW, TH, 50, { fill: { angle: 60, stops: [['#e6f5ff', 0, 0.34], ['#e5f9ff', 1, 0.08]] } }),
        rect(X, Y, TW, TH, 50, { fill: '#5fe0ff', o: 0.16 * k }),
        inner(X, Y, TW, TH, 50, 0.5, 6, '#ffffff'),
      ], { clip: track }),
      rect(X, Y, TW, TH, 50, { stroke: { angle: 60, stops: [['#ffffff', 0, 0.95], ['#d1e6ff', 0.5, 0.25], ['#d1e6ff', 1, 0.8]] }, sw: 2 }),
      // The lens: its shadow, then what is behind it seen bigger and split into colour.
      ellipse(x + 2, y + 30, r * 0.9, 12, { fill: '#0a1137', o: 0.4 }),
      group([
        circle(x, y, r + 2, { fill: '#0e112b', o: 0.35 }),
        circle(x, y, r, { fill: { radial: true, x: 0.3, y: 0.3, r: 0.9, stops: [['#9fe9ff', 0, 0.3], ['#6d7cff', 0.7, 0.12], ['#ff6fc0', 1, 0.35]] } }),
        ...(f.n ? [
          word({ fill: '#5ff2ff', o: 0.6 }, scaleAt(x - 2.5, y, 1.45)),
          word({ fill: '#ff6ad0', o: 0.6 }, scaleAt(x + 2.5, y, 1.45)),
          word({ fill: '#ffffff', o: 0.85 }, scaleAt(x, y, 1.45)),
        ] : [path(`M${n2(x - 60)} ${n2(y + 10)}Q${n2(x)} ${n2(y - 30)} ${n2(x + 60)} ${n2(y + 10)}`, { stroke: '#ffffff', sw: 3, o: 0.5 })]),
      ], { clip: `M${n2(x - r)} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`, t: scaleAt(x, y, sx, sy) }),
      group([
        circle(x, y, r, { fill: { radial: true, x: 0.33, y: 0.2, r: 0.7, stops: [['#ffffff', 0, 0.85], ['#ffffff', 0.15, 0], ['#72ddff', 1, 0.35]] } }),
        circle(x, y, r - 1, { stroke: { angle: 60, stops: [['#ffffff', 0, 1], ['#ffffff', 0.45, 0.2], ['#d1ffff', 1, 0.95]] }, sw: 3 }),
        path(arc(x, y, r - 7, 210, 330), { stroke: '#ffffff', sw: 4, o: 0.75 }),
        path(arc(x, y, r - 6, 100, 160), { stroke: '#c9f4ff', sw: 2.5, o: 0.6 }),
      ], { t: scaleAt(x, y, sx, sy) }),
    ];
  },
};

/** A pendant lamp with a pull cord. Pull it down and let go: the cord springs back and swings, and the lamp lights the room
 *  below it. For hints. */
export const lamp: SwitchLook = {
  w: W, h: 160, size: 72, bleed: ROOM, sound: 'click', pull: true, spring: { stiffness: 110, damping: 6 },
  stage: { fill: { angle: 55, stops: ['#22242c', '#0b0c12'] }, dark: true },
  draw(f) {
    const k = clamp(f.v);
    const cx = W / 2, rim = 64, h = 160;
    const swing = clamp(f.vel * 3.2, -16, 16);
    const end = 124 + f.press * 30;
    return [
      ...(f.n ? [
        rect(-ROOM, -ROOM, W + 2 * ROOM, h + 2 * ROOM, 0, { fill: { radial: true, x: 0.5, y: 0.85, r: 0.7, stops: ['#7a5628', '#2b241f', '#16151a'] }, o: k }),
        path(`M${cx - 26} ${rim}L${cx + 26} ${rim}L${cx + 200} ${h + ROOM}L${cx - 200} ${h + ROOM}Z`,
          { fill: { down: true, stops: [['#ffe28c', 0, 0.75], ['#ffa52e', 0.35, 0.28], ['#ffa52e', 1, 0]] }, o: k }),
        ...range(16).map((i) => {
          const d = rand(i, 7), side = (rand(i, 8) - 0.5) * d;
          return circle(cx + side * 240, rim + 24 + d * 200, 0.8 + rand(i, 9) * 1.2, { fill: '#ffe7b0', o: k * (0.3 + rand(i, 3) * 0.5) });
        }),
      ] : []),
      line(cx, f.n ? -ROOM : 0, cx, 12, '#9a8e73', 1.6),
      rect(cx - 7, 6, 14, 10, 3, { fill: brushed(BRASS, 0) }),
      // The shade: a dark enamel dome, lit inside when on.
      path(`M${cx - 48} ${rim}C${cx - 48} 32 ${cx - 24} 15 ${cx} 15C${cx + 24} 15 ${cx + 48} 32 ${cx + 48} ${rim}Z`, { fill: { angle: 14, stops: [['#1d1f28', 0], ['#4c5262', 0.28], ['#23242e', 0.63], ['#0f0f13', 1]] } }),
      path(`M${cx - 37} 44C${cx - 30} 29 ${cx - 16} 21 ${cx} 20`, { stroke: '#ffffff', sw: 2.2, o: 0.22 }),
      ellipse(cx, rim, 50, 6, { fill: '#08080b' }),
      ellipse(cx, rim, 45, 4.2, { fill: { radial: true, stops: ['#fff6c8', '#ffcc55', '#a06a1a'] }, o: k }),
      circle(cx, rim + 5, 10, { fill: { radial: true, x: 0.4, y: 0.35, stops: ['#d9d9d9', '#7d7d7d'] } }),
      circle(cx, rim + 5, 10, { fill: { radial: true, x: 0.4, y: 0.35, stops: ['#ffffff', '#fff2a8', '#ffc840'] }, o: k }),
      glow(cx, rim + 5, 50, '#ffd36b', 0.9 * k),
      // The cord and its brass weight.
      group([
        line(cx, rim + 5, cx, end, '#cfc4a8', 1.5),
        rect(cx - 5.5, end, 11, 17, 3.5, { fill: brushed(BRASS, 0) }),
        ...range(4).map((i) => line(cx - 5, end + 4 + i * 3, cx + 5, end + 4 + i * 3, '#3a2408', 0.8, { o: 0.45 })),
        circle(cx, end + 17, 2.6, { fill: BRASS[2] }),
      ], { t: turn(swing, cx, rim + 5) }),
    ];
  },
};

/** A white knob on a grey rail that turns green, with an I / O mark. Plain and familiar. */
export const classic: SwitchLook = {
  w: W, h: H, size: 64, bleed: 30, sound: 'click',
  stage: { fill: { angle: 60, stops: ['#ffffff', '#dee1ea'] } },
  draw(f) {
    const k = clamp(f.v), x = knobX(f), y = 65;
    const grow = f.press * 16 + clamp(Math.abs(f.vel) * 1.5, 0, 14);
    const left = x - 42 - (f.v > 0.5 ? grow : 0);
    return [
      shade(W / 2, Y + TH + 8, 105, 12, 0.18, '#18254a'),
      rect(X, Y, TW, TH, 50, { fill: '#d5dae2' }),
      rect(X, Y, TW, TH, 50, { fill: { down: true, stops: ['#22b957', '#3ad672'] }, o: k }),
      inner(X, Y, TW, TH, 50, 0.22, 8, '#23293a'),
      circle(182, 65, 11, { stroke: '#aab0be', sw: 4, o: 1 - k }),
      rect(55, 52, 5, 26, 2.5, { fill: '#ffffff', o: k }),
      drop(left, y - 42, 84 + grow, 84, 42, 0.28, 6),
      rect(left, y - 42, 84 + grow, 84, 42, { fill: { angle: 55, stops: ['#ffffff', '#f2f3f7', '#e4e6ec'] } }),
      rect(left + 1, y - 41, 82 + grow, 82, 41, { stroke: { down: true, stops: [['#ffffff', 0, 1], ['#c8ccd6', 1, 0.6]] }, sw: 1.5 }),
    ];
  },
};

const halftone = (w: number, h: number) => dotGrid(w, h, 7, 1, '#d49c20', 0.4, 3.5);
/** A chunky printed block: an offset black shadow, a hatched rail that turns violet and a knob that lands with a tick and
 *  a burst. For agreeing and marking done. */
export const block: SwitchLook = {
  w: W, h: H, size: 76, bleed: 40, sound: 'clunk',
  stage: { fill: '#ffe143', draw: halftone },
  draw(f) {
    const k = clamp(f.v), x = lerp(28, 124, f.v), y = 24;
    const s = 88, dip = f.press * 3;
    const hatch = (color: string, o = 1) => group(range(22).map((i) => line(X + i * 12 - 60, Y + TH, X + i * 12, Y, color, 3)), { o });
    return [
      rect(X + 7, Y + 8, TW, TH, 10, { fill: '#000000' }),
      group([
        rect(X, Y, TW, TH, 10, { fill: '#ffffff' }), hatch('#d6d4d3'),
        rect(X, Y, TW, TH, 10, { fill: '#8d5cff', o: k }), hatch('#a986ff', k),
      ], { clip: box(X, Y, TW, TH, 10) }),
      rect(X, Y, TW, TH, 10, { stroke: '#000000', sw: 5 }),
      ...rays(x + s / 2, y + s / 2, 58, part(f.v, 0.55, 1), '#000000', 12, 4),
      rect(x + 3, y + 4, s, s, 8, { fill: '#000000' }),
      group([
        rect(x, y, s, s, 8, { fill: mix('#f63667', '#ffffff', k), stroke: '#000000', sw: 5 }),
        circle(x + s / 2, y + s / 2, 16, { stroke: '#ffffff', sw: 7, o: 1 - k }),
        tick(x + s / 2, y + s / 2 + 2, 40, '#000000', part(f.v, 0.55, 1)),
      ], { t: move(dip, dip) }),
    ];
  },
};

const pixelFrame = (x: number, y: number, w: number, h: number, s: number) =>
  poly([[x + s, y], [x + w - s, y], [x + w - s, y + s], [x + w, y + s], [x + w, y + h - s], [x + w - s, y + h - s], [x + w - s, y + h], [x + s, y + h], [x + s, y + h - s], [x, y + h - s], [x, y + s], [x + s, y + s]]);
const brackets = (w: number, h: number) => [[16, 16, 1, 1], [w - 16, 16, -1, 1], [16, h - 16, 1, -1], [w - 16, h - 16, -1, -1]].map(([x, y, sx, sy]) =>
  path(`M${x} ${y + sy * 14}V${y}H${x + sx * 14}`, { stroke: '#5b6699', sw: 3 }));
/** A handheld game's switch: square pixels, a knob that jumps in steps, a 0 that becomes a 1. For sync and downloads. */
export const pixel: SwitchLook = {
  w: W, h: H, size: 80, bleed: 20, sound: 'tick',
  stage: {
    fill: '#0b0e22', dark: true,
    draw: (w, h) => [...range(Math.ceil(h / 4)).map((i) => rect(0, i * 4, w, 1, 0, { fill: '#4d5cff', o: 0.08 })), ...brackets(w, h)],
  },
  draw(f) {
    const step = Math.round(clamp(f.v) * 4) / 4;
    const on = step > 0.5;
    const x = lerp(38, 132, step), y = 33 + f.press * 3;
    const px = 6;
    return [
      path(pixelFrame(X - px, Y + 6, TW + 2 * px, TH + 2 * px, px), { fill: '#05040c' }),
      path(pixelFrame(X - px, Y - px, TW + 2 * px, TH + 2 * px, px), { fill: '#0a0712' }),
      rect(X, Y, TW, TH, 0, { fill: on ? '#0c6166' : '#682242' }),
      rect(X, Y + TH - 8, TW, 8, 0, { fill: on ? '#3ae0d0' : '#f65e7b' }),
      rect(X, Y, TW, 6, 0, { fill: '#000000', o: 0.3 }),
      // The mark: a 1 bar on the left when on, a hollow 0 on the right when off.
      on ? rect(52, 42, 12, 46, 0, { fill: '#7affd8' }) : path('M166 42h24v46h-24zM175 51v28h6v-28z', { fill: '#ff8f9f' }),
      rect(x - 6, y + 6, 76, 64, 0, { fill: '#000000', o: 0.5 }),
      path(pixelFrame(x - px, y - px, 70 + 2 * px, 58 + 2 * px, px), { fill: '#000000' }),
      rect(x, y, 70, 58, 0, { fill: '#faf0e6' }),
      rect(x, y + 46, 70, 12, 0, { fill: '#8db1be' }),
      ...[0, 1, 2].map((i) => rect(x + 20 + i * 12, y + 13, 6, 26, 0, { fill: '#5688a1' })),
    ];
  },
};

/** A split-flap card on a dark housing flips from OFF to a red ON that lights the wall. For reminders and alerts. */
export const flap: SwitchLook = {
  w: W, h: H, size: 80, bleed: ROOM, sound: 'clunk', spring: { stiffness: 200, damping: 26 },
  stage: { fill: { radial: true, x: 0.5, y: 0.2, r: 0.9, stops: ['#2e323e', '#14161d', '#0a0b0f'] }, dark: true },
  draw(f) {
    const k = clamp(f.v);
    const [cx, cy, cw, ch] = [44, 31, 152, 68];
    const mid = cy + ch / 2;
    const card = (on: boolean, top: boolean, sy = 1): Shape => group([
      rect(cx, cy, cw, ch, 6, { fill: on ? { down: true, stops: ['#ff5a45', '#d8261b'] } : { down: true, stops: ['#3c3f4b', '#23252d'] } }),
      label(W / 2, cy + 50, 44, on ? 'ON' : 'OFF', on ? '#ffffff' : '#b9bcc6', { spacing: 3 }),
    ], {
      clip: top ? box(cx, cy, cw, ch / 2, 0.1) : box(cx, mid, cw, ch / 2, 0.1),
      t: `translate(0 ${mid}) scale(1 ${n2(Math.max(0.001, sy))}) translate(0 ${-mid})`,
    });
    const first = k < 0.5;
    const turnK = first ? Math.cos(k * Math.PI) : -Math.cos(k * Math.PI);
    return [
      ...room(f, { radial: true, x: 0.5, y: 0.45, r: 0.5, stops: [['#ff3b24', 0, 0.32], ['#ff3b24', 1, 0]] }, k),
      shade(W / 2, 118, 112, 14, 0.8),
      rect(22, 17, 196, 100, 14, { fill: '#08090c' }),
      rect(22, 13, 196, 100, 14, { fill: { down: true, stops: ['#3a3d49', '#1a1b21'] } }),
      rect(23, 14, 194, 98, 13, { stroke: { down: true, stops: [['#ffffff', 0, 0.35], ['#ffffff', 0.3, 0], ['#000000', 1, 0.4]] }, sw: 1.5 }),
      rect(cx - 6, cy - 6, cw + 12, ch + 12, 9, { fill: '#07080a' }),
      glow(W / 2, mid, 120, '#ff3b24', 0.35 * k),
      card(true, true), card(false, false),
      first ? card(false, true, turnK) : card(true, false, turnK),
      // A shadow falls on the half the flap is about to cover.
      rect(cx, first ? mid : cy, cw, ch / 2, 0, { fill: '#000000', o: 0.35 * hump(k) }),
      rect(cx, mid - 1, cw, 2, 0, { fill: '#000000', o: 0.7 }),
      ...[cx - 8, cx + cw + 8].map((px) => rect(px - 3, mid - 9, 6, 18, 2, { fill: brushed(BRASS, 90) })),
    ];
  },
};

const CYAN = '#0ae9ff', MAGENTA = '#ff4fd8';
/** A neon outline with a glowing core that races across, leaving a beam behind it, and changes colour. For game screens. */
export const circuit: SwitchLook = {
  w: W, h: H, size: 80, bleed: 40, sound: 'zap',
  stage: {
    fill: { radial: true, x: 0.5, y: 0.5, r: 0.8, stops: ['#0b2034', '#040c18'] }, dark: true,
    draw: (w, h) => [
      ...range(Math.ceil(w / 24)).map((i) => rect(i * 24, 0, 1, h, 0, { fill: '#2ad8ff', o: 0.06 })),
      ...range(Math.ceil(h / 24)).map((i) => rect(0, i * 24, w, 1, 0, { fill: '#2ad8ff', o: 0.06 })),
      circle(w / 2, h / 2, h * 0.62, { stroke: '#2ad8ff', sw: 1, o: 0.18 }),
    ],
  },
  draw(f) {
    const k = clamp(f.v), x = knobX(f), y = 65;
    const ink = mix(CYAN, MAGENTA, k);
    const r = 14;
    return [
      group([rect(X, Y + 10, TW, TH - 20, r, { stroke: ink, sw: 6 })], { blur: 6, o: 0.7 }),
      rect(X, Y + 10, TW, TH - 20, r, { fill: '#031321', o: 0.9 }),
      rect(X, Y + 10, TW, TH - 20, r, { fill: { radial: true, stops: [[ink, 0, 0.18], [ink, 1, 0]] } }),
      line(X + 24, y, X + TW - 24, y, ink, 1, { o: 0.4 }),
      // The beam the core leaves behind it.
      rect(X + 24, y - 3, Math.max(0, x - X - 24), 6, 3, { fill: { stops: [[CYAN, 0, 0], [ink, 1, 0.9]] } }),
      rect(X, Y + 10, TW, TH - 20, r, { stroke: ink, sw: 2.5 }),
      ...[[X - 7, Y + 3, 1, 1], [X + TW + 7, Y + 3, -1, 1], [X - 7, Y + TH - 3, 1, -1], [X + TW + 7, Y + TH - 3, -1, -1]].map(([bx, by, sx, sy]) =>
        path(`M${bx} ${by + sy * 14}V${by}H${bx + sx * 14}`, { stroke: ink, sw: 2.5, o: 0.8 })),
      glow(x, y, 46 + f.press * 6, ink, 0.9),
      circle(x, y, 13, { fill: { radial: true, stops: [['#ffffff', 0], ['#ffffff', 0.35], [ink, 1]] } }),
      circle(x, y, 27, { stroke: ink, sw: 2.5, dash: '6 5', t: turn(f.v * 180, x, y) }),
    ];
  },
};

const ICE: Tone = ['#d4f3ff', '#7cc6e6', '#3f8fb8'];
/** A thick slab of ice-blue enamel: a silver cap slides along a dark slot and the word beside it turns. For calm
 *  settings. */
export const ice: SwitchLook = {
  w: W, h: H, size: 84, bleed: 30, sound: 'click',
  stage: { fill: { angle: 70, stops: ['#f4faff', '#e3f0f8'] } },
  draw(f) {
    const x = lerp(36, 94, f.v), y = 40 + f.press * 2;
    const on = f.v > 0.5;
    return [
      shade(W / 2, 116, 118, 12, 0.3, '#2b6f95'),
      rect(8, 26, 224, 86, 32, { fill: ICE[2] }),
      rect(8, 18, 224, 86, 32, { fill: { angle: 80, stops: [[ICE[0], 0], [ICE[1], 0.55], ['#5aa9d1', 1]] } }),
      rect(9, 19, 222, 84, 31, { stroke: { down: true, stops: [['#ffffff', 0, 0.95], ['#ffffff', 0.3, 0.1], ['#1d5d80', 1, 0.3]] }, sw: 2 }),
      // The slot.
      rect(22, 32, 136, 58, 29, { fill: { down: true, stops: ['#103e57', '#2a7296'] } }),
      inner(22, 32, 136, 58, 29, 0.55, 7),
      rect(22, 32, 136, 58, 29, { stroke: { down: true, stops: [['#000000', 0, 0.2], ['#bfeaff', 1, 0.9]] }, sw: 2 }),
      // The cap.
      drop(x, y + 2, 64, 46, 22, 0.45, 4, '#04243a'),
      rect(x, y, 64, 46, 22, { fill: { angle: 35, stops: ['#f2fbff', '#a6dcf3', '#5aaed6', '#c9eeff'] } }),
      rect(x + 1, y + 1, 62, 44, 21, { stroke: { down: true, stops: [['#ffffff', 0, 1], ['#ffffff', 0.5, 0.2], ['#1e6d96', 1, 0.6]] }, sw: 2 }),
      rect(x + 8, y + 5, 30, 10, 5, { fill: '#ffffff', o: 0.55 }),
      ...[-6, 0, 6].map((d) => rect(x + 31 + d, y + 13, 2, 20, 1, { fill: '#2e7aa3', o: 0.7 })),
      label(196, 74, 26, on ? 'ON' : 'OFF', '#123e52', { o: Math.abs(clamp(f.v) - 0.5) * 2, spacing: 1 }),
    ];
  },
};

const PANEL = '#e7e7e3';
/** A soft raised panel: the power button sinks into its socket, its symbol turns green and the panel reads On. For
 *  starting a focus session or a timer. */
export const power: SwitchLook = {
  w: W, h: H, size: 84, bleed: 30, sound: 'click',
  stage: { fill: { radial: true, x: 0.4, y: 0.3, r: 0.9, stops: ['#f1f1ee', PANEL, '#d9dad5'] } },
  draw(f) {
    const k = clamp(f.v);
    const sink = Math.max(k, f.press) * 3;
    const [cx, cy] = [66, 65];
    const ink = mix('#2f443b', '#2f8a63', k);
    return [
      group([rect(12, 14, 216, 102, 44, { fill: '#a9ada3', o: 0.7 })], { blur: 10, t: move(7, 8) }),
      group([rect(12, 14, 216, 102, 44, { fill: '#ffffff' })], { blur: 9, t: move(-6, -6) }),
      rect(12, 14, 216, 102, 44, { fill: { angle: 45, stops: ['#eeeeea', PANEL, '#dddeda'] } }),
      // The socket: a groove, dark at the top.
      circle(cx, cy, 40, { fill: { down: true, stops: ['#cfd0cb', '#f3f3f0'] } }),
      inner(cx - 40, cy - 40, 80, 80, 40, 0.18, 6, '#59604f'),
      // The button: raised when off, pressed in and hollow when on.
      group([circle(cx, cy + 4 - sink, 30, { fill: '#8e9488', o: 0.5 * (1 - k) })], { blur: 4 }),
      circle(cx, cy + sink, 30, { fill: { angle: 50, stops: k > 0.5 ? ['#d9dad5', '#f0f0ec'] : ['#f5f5f2', '#dcddd8'] } }),
      circle(cx, cy + sink, 29, { stroke: { angle: 50, stops: k > 0.5 ? [['#9ea398', 0, 0.5], ['#ffffff', 1, 0.9]] : [['#ffffff', 0, 1], ['#a7ab9f', 1, 0.5]] }, sw: 1.5 }),
      glow(cx, cy + sink, 34, '#5fd39a', 0.45 * k),
      path(arc(cx, cy + sink, 12, 38, 322), { stroke: ink, sw: 3.4 }),
      line(cx, cy + sink - 16, cx, cy + sink - 3, ink, 3.4),
      label(122, 60, 22, 'Power', '#2f443b', { anchor: 'start' }),
      label(122, 86, 16, k > 0.5 ? 'On' : 'Standby', k > 0.5 ? '#2f7a58' : '#6f7a73', { anchor: 'start' }),
    ];
  },
};
