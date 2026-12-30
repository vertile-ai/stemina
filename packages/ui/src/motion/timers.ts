// Timer and clock scenes, for <Timer look={…}>, <FocusDial> and <Clock look={…}> on both platforms, and the maths they share.
// Timer frame: `v` the share of time left (moving smoothly between seconds), `n` whole seconds left, `text` the reading,
// `v2` the finish (0 until the time is up, then 0 to 1 once), `press` a finger on the dial.
// Clock frame: `n` seconds since midnight, `v2` the previous reading, `v` 0 to 1 through the change, `text` "08:15".
// A change of one second is a tick; a bigger one (next hour, another city) is a jump and the clock shows the time passing.
import { useEffect, useRef, useState } from 'react';
import { useFrames } from './hooks';
import { BRASS, brushed, confetti, glow, GOLD, INK, lit, RED, recess, ripple, round, screw, shade, shine, slab, STEEL, tone, WOOD, type Tone } from './material';
import { disc, arc, box, circle, clamp, easeBack, easeInOut, easeOut, ellipse, group, hump, label, lerp, line, mix, move, n2, part, path, polar, poly, rand, range, rays, rect, scaleAt, star, turn, type Frame, type Scene, type Shape } from './scene';

/** "20 s" under a minute's total, else "4:05". */
export const timeText = (seconds: number, total: number) => {
  const s = Math.max(0, Math.ceil(seconds));
  return total < 60 ? `${s} s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
/** What a screen reader hears, only at a few moments: halfway, 10 s, 5 s and the end. Null otherwise. */
export function timerNews(seconds: number, total: number) {
  if (seconds <= 0) return "Time's up";
  const marks = [10, 5, ...(total >= 30 ? [Math.round(total / 2)] : [])];
  return marks.includes(seconds) && seconds < total ? `${timeText(seconds, total)} left` : null;
}
/** A Date as a clock frame: seconds since midnight and the "08:15" reading. */
export function dayTime(d: Date) {
  const n = d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds();
  return { n, text: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` };
}
/** The last seconds, drawn in the weak colour. */
export const HURRY = 5;
/** Length of a timer's finish in ms. */
export const FINISH = 1600;

/** What a countdown's picture shows. While `running` it burns on from the last whole number the caller sent and reaches the
 *  next one as that arrives, so picture and number end together. Paused or reset, it glides to the number. */
export function useSmoothSeconds(seconds: number, running: boolean, still: boolean) {
  const live = useRef(seconds);
  const since = useRef(0);
  const [shown, setShown] = useState(seconds);
  useEffect(() => { since.current = performance.now(); }, [seconds, running]);
  const burning = running && seconds > 0;
  useFrames(!still && (burning || shown !== seconds), (dt) => {
    const to = burning ? seconds - Math.min(1, (performance.now() - since.current) / 1000) : seconds;
    const d = to - live.current;
    live.current = Math.abs(d) < 0.02 ? to : live.current + d * Math.min(1, dt * 10);
    setShown(live.current);
    return burning || live.current !== seconds;
  });
  if (still) live.current = seconds;
  return still ? seconds : shown;
}

const hot = (f: Frame) => f.n <= HURRY && f.n > 0;
/** Plain reading text: the stage's ink, the weak colour in the last seconds. */
const ink = (f: Frame) => (hot(f) ? f.c.weak : f.c.ink);
const SAND: Tone = ['#fff0c4', '#f0cf86', '#d2a250'];
const COPPER: Tone = ['#ffc8a0', '#cf7c47', '#76381a'];

// ── Timers ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** A firework's fuse burns towards the rocket; when the spark gets there the rocket goes up and bursts. For Arena rounds. */
export const fuse: Scene = {
  h: 136, bleed: 30, idle: true, sound: 'zap',
  stage: {
    fill: { down: true, stops: ['#151a3a', '#2a2452', '#40295a'] }, dark: true,
    draw: (w, h) => [...range(26).map((i) => circle(rand(i, 3) * w, rand(i, 4) * h * 0.7, 0.6 + rand(i, 5) * 1.2, { fill: '#ffffff', o: 0.25 + rand(i, 6) * 0.5 })),
      rect(0, h - 26, w, 26, 0, { fill: { down: true, stops: [['#000000', 0, 0], ['#000000', 1, 0.35]] } })],
  },
  draw(f) {
    const end = f.v2;
    const x0 = 62;
    const x1 = Math.max(x0 + 1, f.w - 16);
    const cy = (x: number) => 112 + Math.sin((x - x0) * 0.05) * 6 - Math.max(0, 1 - (x - x0) / 30) * 8;
    const d = `M${range(Math.ceil((x1 - x0) / 5) + 1).map((i) => { const x = Math.min(x1, x0 + i * 5); return `${n2(x)} ${n2(cy(x))}`; }).join('L')}`;
    const sx = lerp(x0, x1, clamp(f.v));
    const sy = cy(sx);
    const lit = f.v > 0.002 && !end;
    const flick = f.still ? 1 : 1 + Math.sin(f.t * 31) * 0.18 + Math.sin(f.t * 53) * 0.1;
    const up = easeInOut(part(end, 0, 0.5)) ** 1.6;
    const boom = part(end, 0.42, 1);
    const rx = 36;
    const ry = 104 - up * 200;
    const rocket = group([
      ...(up > 0 ? [glow(rx, ry + 14, 22, '#ff8a2a', 0.9), path(`M${rx - 6} ${ry + 8}Q${rx} ${ry + 40 + flick * 6} ${rx + 6} ${ry + 8}Z`, { fill: { down: true, stops: ['#fff3c4', '#ff9a2e', ['#ff4d1a', 1, 0]] } })] : []),
      line(rx, ry + 6, rx, ry + 30, '#c9a46a', 2.4),
      path(`M${rx - 11} ${ry - 4}L${rx - 18} ${ry + 10}L${rx - 11} ${ry + 6}Z`, { fill: GOLD[2] }),
      path(`M${rx + 11} ${ry - 4}L${rx + 18} ${ry + 10}L${rx + 11} ${ry + 6}Z`, { fill: GOLD[2] }),
      rect(rx - 11, ry - 38, 22, 44, 3, { fill: { stops: [[RED[2], 0], [RED[0], 0.35], [RED[1], 0.6], [RED[2], 1]] } }),
      ...[-28, -14].map((y) => rect(rx - 11, ry + y, 22, 5, 0, { fill: { stops: ['#d9d4c8', '#ffffff', '#b9b2a2'] } })),
      path(`M${rx - 12} ${ry - 37}L${rx} ${ry - 58}L${rx + 12} ${ry - 37}Z`, { fill: { stops: [GOLD[2], GOLD[0], GOLD[1], GOLD[2]] } }),
    ]);
    const sparks = lit && !f.still ? range(9).map((i) => {
      const p = (f.t * 2.4 + rand(i)) % 1;
      const [px, py] = polar(sx, sy, p * (14 + rand(i, 2) * 14) * flick, -70 + rand(i, 3) * 140);
      return circle(px, py + p * p * 10, 1.6 * (1 - p) + 0.4, { fill: i % 3 ? '#ffd35a' : '#ffffff', o: 1 - p });
    }) : [];
    return [
      label(f.w / 2 + 22, 54, 40, f.n > 0 ? f.text : "Time's up", ink(f), { spacing: -1, t: scaleAt(f.w / 2 + 22, 40, 1 + hump(part(end, 0.42, 0.75)) * 0.22) }),
      shade(rx, 134, 22 * (1 - up), 4, 0.5),
      group([path(d, { stroke: '#2e2a33', sw: 2.2, dash: '1.5 4', o: 0.8 })], { clip: box(sx, 0, f.w + 40, 200, 0) }),
      group([
        path(d, { stroke: '#000000', sw: 7, o: 0.35, t: move(0, 2) }),
        path(d, { stroke: '#7a5530', sw: 6 }),
        path(d, { stroke: '#d7ac6a', sw: 6, dash: '2.2 3.6' }),
        path(d, { stroke: '#ffffff', sw: 1.2, o: 0.3, t: move(0, -1.6) }),
      ], { clip: box(-40, 0, sx + 40, 200, 0) }),
      rocket,
      ...(lit ? [glow(sx, sy, 30 * flick * (hot(f) ? 1.4 : 1), '#ff9a1f', 0.95), path(star(sx, sy, 8, 11 * flick, 3.5, f.t * 500), { fill: '#ffd45c' }), circle(sx, sy, 3.6, { fill: '#fffbe6' }), ...sparks] : []),
      ...(boom > 0 && boom < 1 ? [glow(rx + 40, 6, 90, '#ffcf5a', 0.7 * (1 - boom)), ...rays(rx + 40, 6, 26, boom, '#ffe08a', 14, 3), ...confetti(rx + 40, 6, boom, 110, 30)] : []),
    ];
  },
};

/** An ice-blue light runs down a ring of fine ticks on dark glass, a bead of light at its end. A plain countdown. */
export const ring: Scene = {
  w: 220, h: 206, bleed: 30, sound: 'chime',
  stage: { fill: { radial: true, y: 0.62, r: 0.8, stops: ['#0f2d36', '#08161b', '#030608'] }, dark: true },
  draw(f) {
    const [cx, cy, R] = [110, 103, 88];
    const v = clamp(f.v);
    const e = f.v2;
    const [bx, by] = polar(cx, cy, R - 6, v * 360);
    const done = f.n <= 0;
    const ice = { angle: 90, stops: ['#a5f9ff', '#22d3ee', '#0e9fb4'] };
    return [
      glow(cx, cy + 56, 76, '#22d3ee', 0.55 + hump(part(e, 0, 0.6)) * 0.4),
      circle(cx, cy + 3, R, { fill: '#000000', o: 0.6 }),
      circle(cx, cy, R, { fill: { radial: true, x: 0.45, y: 0.3, r: 0.8, stops: ['#22313a', '#11191e', '#070a0c'] }, stroke: { down: true, stops: [['#ffffff', 0, 0.4], ['#ffffff', 0.5, 0.04], ['#67e8f9', 1, 0.3]] }, sw: 1.5 }),
      ...range(72).map((i) => {
        const big = i % 6 === 0;
        const [a, b] = polar(cx, cy, R - 14, i * 5);
        const [c, d] = polar(cx, cy, R - (big ? 22 : 18), i * 5);
        return line(a, b, c, d, i / 72 < v ? '#a5f3fc' : '#ffffff', big ? 1.6 : 1, { o: i / 72 < v ? 0.85 : 0.18 });
      }),
      circle(cx, cy, R - 6, { stroke: '#ffffff', sw: 4, o: 0.06 }),
      group([path(arc(cx, cy, R - 6, 0, v * 360), { stroke: ice, sw: 6 })], { blur: 5, o: 0.9 }),
      path(arc(cx, cy, R - 6, 0, v * 360), { stroke: ice, sw: 3.5 }),
      ...(v > 0.002 ? [glow(bx, by, 22, '#5eead4', 0.9), circle(bx, by, 5.5, { fill: '#ffffff', stroke: '#67e8f9', sw: 2 })] : []),
      label(cx, cy + 14, 40, done ? '0:00' : f.text, '#effeff', { spacing: -1 }),
      label(cx, cy + 38, 9, done ? 'TIME UP' : 'REMAINING', '#67e8f9', { face: 'mono', spacing: 2.5, o: 0.8 }),
      ripple(cx, cy, R - 6, R + 34, part(e, 0, 0.7), '#67e8f9', 5),
      ripple(cx, cy, R - 6, R + 34, part(e, 0.25, 0.95), '#a5f3fc', 3),
    ];
  },
};

/** A plum device: a lilac dial whose 36 lime segments go out as a pink needle sweeps, beside a mono readout. A quick drill. */
export const segments: Scene = {
  w: 264, h: 150, bleed: 30, sound: 'chime',
  stage: { fill: { angle: 120, stops: ['#fdf8ef', '#f4ead9'] } },
  draw(f) {
    const v = clamp(f.v);
    const e = f.v2;
    const flash = e > 0 && e < 0.5 ? Math.floor(e * 4) % 2 === 0 : false;
    const [cx, cy] = [72, 72];
    const needle = f.n <= 0 ? 360 * easeBack(part(e, 0, 0.3)) : v * 360;
    const time = `${String(Math.floor(f.n / 60)).padStart(2, '0')}:${String(Math.max(0, f.n) % 60).padStart(2, '0')}`;
    return [
      shade(132, 142, 120, 9, 0.35, '#3a2140'),
      ...slab(8, 10, 248, 124, 34, ['#4c3956', '#342639', '#1d1421'], 7),
      ripple(cx, cy, 50, 86, part(e, 0, 0.8), '#dae990', 5),
      circle(cx, cy, 53, { fill: round(tone('#bba4e9')) }),
      circle(cx, cy, 46, { fill: { radial: true, stops: ['#2e2134', '#1c1420'] }, stroke: '#000000', sw: 1.5 }),
      ...range(36).map((i) => {
        const [a, b] = polar(cx, cy, 35, i * 10 + 5);
        const [c, d] = polar(cx, cy, 42, i * 10 + 5);
        const on = f.n <= 0 ? flash : i < v * 36;
        return line(a, b, c, d, on ? '#dae990' : '#4a3a52', 5.5);
      }),
      ...range(12).map((i) => { const [a, b] = polar(cx, cy, 27, i * 30); return circle(a, b, 1.3, { fill: '#bba4e9', o: 0.7 }); }),
      group([line(0, 8, 0, -34, '#000000', 3.5, { o: 0.3, t: move(1, 2) }), line(0, 8, 0, -34, '#f1a1b5', 3)], { t: `${move(cx, cy)} ${turn(needle)}` }),
      ...[circle(cx, cy, 6, { fill: round(tone('#f1a1b5')) }), circle(cx, cy, 2, { fill: '#342639' })],
      label(142, 50, 10, 'TIMER', '#bba4e9', { face: 'mono', anchor: 'start', spacing: 3 }),
      label(140, 92, 34, time, f.n <= 0 ? '#dae990' : '#fbf5ea', { face: 'mono', anchor: 'start', spacing: -1 }),
      rect(142, 106, 96, 6, 3, { fill: '#4a3a52' }),
      rect(142, 106, 96 * v, 6, 3, { fill: '#dae990' }),
    ];
  },
};

/** Brass and glass with sand `k` in the top bulb (1 full, 0 run out), centred on x, y, turned `deg` and lifted `lift`. */
function sandglass(x: number, y: number, k: number, deg: number, lift: number, t: number, flowing: boolean): Shape[] {
  const bulb = 'M-31 -58C-31 -24 -5 -10 -4.5 0C-5 10 -31 24 -31 58H31C31 24 5 10 4.5 0C5 -10 31 -24 31 -58Z';
  const top = -6 - 46 * Math.sqrt(clamp(k));
  const hb = 46 * Math.sqrt(1 - clamp(k));
  const sand = { down: true, stops: SAND } as const;
  const plate = (py: number) => [rect(-48, py, 96, 11, 5, { fill: lit(BRASS) }), rect(-48, py, 96, 3, 2, { fill: '#ffffff', o: 0.35 })];
  return [
    shade(x, y + 84, 52 * (1 - lift / 90), 7, 0.4 * (1 + lift / 60)),
    group([
      path(bulb, { fill: { stops: [['#dff4ff', 0, 0.32], ['#dff4ff', 0.5, 0.1], ['#dff4ff', 1, 0.24]] } }),
      group([
        path(`M-34 ${n2(top)}Q0 ${n2(top + 7 * k)} 34 ${n2(top)}V0H-34Z`, { fill: sand, o: k > 0.004 ? 1 : 0 }),
        path(`M-34 60V${n2(58 - hb * 0.5)}Q0 ${n2(58 - hb * 1.3)} 34 ${n2(58 - hb * 0.5)}V60Z`, { fill: sand }),
        ...(flowing ? [line(0, -2, 0, 58 - hb * 1.05, SAND[1], 1.2), ...range(4).map((i) => circle(rand(i) - 0.5, ((t * 1.6 + i / 4) % 1) * (56 - hb), 0.9, { fill: '#fbe3a6' }))] : []),
      ], { clip: bulb }),
      path(bulb, { stroke: '#3a2a10', sw: 3, o: 0.18 }),
      path(bulb, { stroke: { stops: [['#ffffff', 0, 0.85], ['#ffffff', 0.45, 0.2], ['#ffffff', 1, 0.6]] }, sw: 1.8 }),
      path('M-24 -50C-24 -30 -12 -18 -8 -10', { stroke: '#ffffff', sw: 3, o: 0.55 }),
      path('M-24 50C-24 32 -14 20 -9 12', { stroke: '#ffffff', sw: 2, o: 0.3 }),
      ...[-40, 40].map((cx) => rect(cx - 3, -64, 6, 128, 3, { fill: brushed(BRASS, 0) })),
      ...plate(-73), ...plate(62),
      ...[-40, 40].flatMap((cx) => [circle(cx, -75, 3.4, { fill: round(BRASS) }), circle(cx, 75, 3.4, { fill: round(BRASS) })]),
    ], { t: `${move(x, y + lift)} ${turn(deg)}` }),
  ];
}

/** Sand runs from the top bulb to the bottom; at the end the last grains land and the glass glints. For short calm waits. */
export const hourglass: Scene = {
  w: 220, h: 180, bleed: 20, idle: true, sound: 'thud',
  stage: { fill: { radial: true, y: 0.3, r: 0.9, stops: ['#5a3a6e', '#33203f', '#1a1022'] }, dark: true },
  draw(f) {
    const e = f.v2;
    const k = clamp(f.v);
    const puff = part(e, 0, 0.8);
    return [
      ...sandglass(74, 86, k, 0, 0, f.t, k > 0.003 && !f.still),
      ...(puff > 0 && puff < 1 ? range(10).map((i) => {
        const [px, py] = polar(74, 140, 8 + 22 * easeOut(puff), -90 + (i - 4.5) * 16);
        return circle(px, py, 1.6 + rand(i) * 1.4, { fill: SAND[0], o: 0.9 * (1 - puff) });
      }) : []),
      path(star(96, 34, 4, 13 * hump(part(e, 0.25, 0.8)), 2.4), { fill: '#ffffff' }),
      label(170, 98, 26, f.n > 0 ? f.text : 'Done', ink(f), { t: scaleAt(170, 90, 1 + hump(part(e, 0, 0.4)) * 0.2) }),
    ];
  },
};

/** A burette on a stand drips into a flask; with the last drop the flask turns pink, a titration's end point. */
export const burette: Scene = {
  w: 220, h: 220, bleed: 12, idle: true, sound: 'drop',
  stage: {
    fill: { down: true, stops: ['#f1f5f8', '#dde6ee'] },
    draw: (w, h) => [
      ...range(Math.ceil(w / 28)).map((i) => line(i * 28, 0, i * 28, h, '#ffffff', 1, { o: 0.6 })),
      ...range(Math.ceil(h / 28)).map((i) => line(0, i * 28, w, i * 28, '#ffffff', 1, { o: 0.6 })),
    ],
  },
  draw(f) {
    const v = clamp(f.v);
    const e = f.v2;
    const x = 100;
    const level = lerp(112, 16, v);
    const flaskTop = lerp(198, 182, 1 - v);
    const period = hot(f) ? 0.45 : 0.8;
    const p = (f.t / period) % 1;
    const dripping = v > 0.002 && !e && !f.still;
    const last = part(e, 0, 0.35);
    const pink = easeOut(part(e, 0.3, 1));
    const flask = `M${x - 9} 160V174L${x - 32} 199Q${x - 35} 206 ${x - 27} 206H${x + 27}Q${x + 35} 206 ${x + 32} 199L${x + 9} 174V160Z`;
    const dropY = dripping ? (p < 0.55 ? 150 : lerp(150, flaskTop, ((p - 0.55) / 0.45) ** 2)) : lerp(150, flaskTop, last ** 2);
    const dropR = dripping ? (p < 0.55 ? 1.5 + p * 3 : 3.2) : 3.4;
    return [
      ...slab(18, 196, 64, 10, 4, INK, 3),
      rect(44, 8, 6, 190, 3, { fill: brushed(STEEL, 0) }),
      rect(44, 46, 50, 7, 3, { fill: lit(STEEL) }),
      rect(x - 12, 41, 24, 16, 4, { fill: lit(INK) }),
      shade(x, 208, 40, 5, 0.3),
      rect(x - 8, 6, 16, 114, 5, { fill: { stops: [['#ffffff', 0, 0.5], ['#ffffff', 0.4, 0.1], ['#ffffff', 1, 0.35]] } }),
      group([
        rect(x - 8, level, 16, 120 - level, 0, { fill: { stops: ['#3e34b8', '#7a70f0', '#4c42c6'] } }),
        ellipse(x, level, 8, 2.2, { fill: '#2b2390' }),
      ], { clip: box(x - 8, 6, 16, 114, 5) }),
      ...range(11).map((i) => line(x + 2, 14 + i * 9.6, x + (i % 5 ? 6 : 8), 14 + i * 9.6, '#4a5568', 0.9)),
      ...[0, 5, 10].map((i) => label(x + 14, 16.5 + i * 9.6, 6, String(i * 5), '#4a5568', { face: 'mono', anchor: 'start' })),
      rect(x - 8, 6, 16, 114, 5, { stroke: { stops: [['#ffffff', 0, 0.9], ['#9aa8b6', 0.5, 0.6], ['#ffffff', 1, 0.8]] }, sw: 1.4 }),
      rect(x - 6, 12, 3, 96, 1.5, { fill: '#ffffff', o: 0.7 }),
      rect(x - 4, 120, 8, 16, 2, { fill: { stops: ['#dfe7ef', '#ffffff', '#b8c4d0'] } }),
      ellipse(x, 127, 12, 3.6, { fill: { down: true, stops: ['#6fa2ff', '#2f6fd6', '#1d4fa8'] } }),
      path(`M${x - 3} 136L${x - 1} 149H${x + 1}L${x + 3} 136Z`, { fill: '#c9d6e2', stroke: '#9fb0c0', sw: 0.8 }),
      group([
        rect(x - 40, flaskTop, 80, 40, 0, { fill: mix('#d9ecff', '#ff4f9a', pink), o: 0.85 }),
        circle(x, flaskTop + 4, 46 * pink, { fill: '#ff2f86', o: 0.55 * pink }),
        ellipse(x, flaskTop, 30, 2, { fill: '#ffffff', o: 0.6 }),
      ], { clip: flask }),
      path(flask, { fill: { stops: [['#ffffff', 0, 0.35], ['#ffffff', 0.45, 0.05], ['#ffffff', 1, 0.25]] }, stroke: { stops: [['#ffffff', 0, 0.95], ['#8fa1b3', 0.5, 0.8], ['#ffffff', 1, 0.9]] }, sw: 1.6 }),
      path(`M${x - 22} 198L${x - 7} 178`, { stroke: '#ffffff', sw: 2.4, o: 0.6 }),
      ...(dripping || (last > 0 && last < 1) ? [path(`M${x} ${n2(dropY - dropR * 1.8)}Q${x + dropR} ${n2(dropY)} ${x} ${n2(dropY + dropR)}Q${x - dropR} ${n2(dropY)} ${x} ${n2(dropY - dropR * 1.8)}Z`, { fill: '#5b51e0' })] : []),
      ...(dripping && p < 0.3 ? [ellipse(x, flaskTop, 6 + p * 40, 1.5, { stroke: '#5b51e0', sw: 1, o: 0.6 * (1 - p / 0.3) })] : []),
      ...range(6).map((i) => { const [sx, sy] = polar(x, flaskTop + 14, 22 + 10 * easeOut(part(e, 0.35, 0.9)), i * 60 + 30); return path(star(sx, sy, 4, 5 * hump(part(e, 0.35, 0.9)), 1.2), { fill: '#ff4f9a' }); }),
      label(176, 78, 24, f.n > 0 ? f.text : 'End', ink(f), { face: 'mono' }),
      label(176, 96, 9, f.n > 0 ? 'TO GO' : 'POINT', f.c.muted, { face: 'mono', spacing: 2 }),
    ];
  },
};

/** A cream enamel dial: a red arc runs to a red knob, the minutes in the middle. Drag it to set a focus session. */
export const focus: Scene = {
  w: 200, h: 200, bleed: 14, sound: 'chime',
  stage: { fill: { radial: true, x: 0.4, y: 0.3, r: 0.9, stops: ['#fbf8f1', '#f1ebdf', '#e3d9c6'] } },
  draw(f) {
    const [cx, cy, R] = [100, 96, 84];
    const v = clamp(f.v);
    const [kx, ky] = polar(cx, cy, R - 22, v * 360);
    const k = 9 * (1 + f.press * 0.3);
    return [
      shade(cx, cy + R + 4, R * 0.9, 10, 0.3, '#5a4630'),
      circle(cx, cy + 5, R, { fill: '#d6cab5' }),
      circle(cx, cy, R, { fill: { radial: true, x: 0.38, y: 0.28, r: 0.85, stops: ['#fffefa', '#f5efe4', '#e0d6c4'] } }),
      circle(cx, cy, R - 1, { stroke: { down: true, stops: [['#ffffff', 0, 0.9], ['#ffffff', 0.5, 0], ['#8c7a5c', 1, 0.25]] }, sw: 2 }),
      circle(cx, cy, R - 30, { stroke: { down: true, stops: [['#8c7a5c', 0, 0.25], ['#ffffff', 1, 0.9]] }, sw: 2 }),
      ...range(60).map((i) => {
        const [a, b] = polar(cx, cy, R - 6, i * 6);
        const [c, d] = polar(cx, cy, R - (i % 5 ? 10 : 13), i * 6);
        return line(a, b, c, d, i % 5 ? '#c4b8a3' : '#8a7c66', i % 5 ? 1 : 2);
      }),
      circle(cx, cy, R - 22, { stroke: '#000000', sw: 5, o: 0.05 }),
      path(arc(cx, cy, R - 22, 0, v * 360), { stroke: { down: true, stops: ['#ff5a4c', '#d42a22'] }, sw: 5 }),
      ripple(cx, cy, R - 22, R + 20, part(f.v2, 0, 0.8), '#e2342d', 4),
      shade(kx + 1, ky + 4, k, k * 0.6, 0.35),
      circle(kx, ky, k, { fill: round(RED) }),
      ellipse(kx - k * 0.3, ky - k * 0.4, k * 0.35, k * 0.2, { fill: '#ffffff', o: 0.7 }),
      label(cx, cy + 12, 36, f.text, '#2b2620', { spacing: -1 }),
      label(cx, cy + 34, 8.5, f.n > 0 ? 'FOCUS TIME' : 'DONE', '#9a8c76', { face: 'mono', spacing: 2.4 }),
    ];
  },
};

/** A small cream capsule with a red ring and the time, to float at the top of a page while you work. */
export const pill: Scene = {
  w: 150, h: 52, bleed: 10,
  stage: focus.stage,
  draw(f) {
    const v = clamp(f.v);
    return [
      shade(75, 50, 64, 5, 0.3, '#5a4630'),
      ...slab(3, 5, 144, 38, 19, ['#ffffff', '#fbf7ef', '#cfc3ad'], 4),
      circle(25, 24, 11, { stroke: '#e6ddcf', sw: 4 }),
      path(arc(25, 24, 11, 0, v * 360), { stroke: '#e2342d', sw: 4 }),
      circle(25, 24, 3, { fill: '#e2342d' }),
      label(90, 30, 17, f.text, '#2b2620', { face: 'mono' }),
    ];
  },
};

// ── Clocks ──────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface ClockLook extends Scene {
  /** Length of a change in ms, at most 1000 so it ends before the next second. */
  ms?: number;
}
const W = 260;
const H = 176;
const hms = (n: number) => [Math.floor(n / 3600) % 24, Math.floor(n / 60) % 60, Math.floor(n) % 60];
const two = (n: number) => String(n).padStart(2, '0');
const jump = (f: Frame) => Math.abs(f.n - f.v2) > 2;
/** The time the hands show: on a jump the hands run through the time between, else the reading. */
const sweep = (f: Frame) => (f.still || !jump(f) ? f.n : lerp(f.v2, f.n, easeInOut(clamp(f.v))));
/** The second hand: it jumps to its mark and springs past it. */
const tickSec = (f: Frame) => (f.still ? f.n % 60 : (f.v2 % 60) + ((((f.n - f.v2) % 60) + 60) % 60) * easeBack(part(f.v, 0, jump(f) ? 0.9 : 0.45)));
/** How far the change into a new minute has gone, 1 when no minute changed. */
const minuteTurn = (f: Frame) => (!f.still && Math.floor(f.n / 60) !== Math.floor(f.v2 / 60) ? clamp(f.v) : 1);
/** Seconds since the hour began, running smoothly through the first seconds. */
const intoHour = (f: Frame) => (f.n % 3600) + (f.still ? 9 : clamp(f.v));

/** A tapered hand with its shadow, at `deg`. */
const hand = (x: number, y: number, deg: number, len: number, tail: number, w: number, fill: string): Shape[] => {
  const d = poly([[-w / 2, tail], [-w * 0.3, -len], [0, -len - w * 0.6], [w * 0.3, -len], [w / 2, tail]]);
  return [path(d, { fill: '#000000', o: 0.25, t: `${move(x + 1.5, y + 3)} ${turn(deg)}` }), path(d, { fill, t: `${move(x, y)} ${turn(deg)}` })];
};
const secondHand = (x: number, y: number, deg: number, len: number, color: string): Shape[] =>
  [0, 1].map((s) => group([line(0, 16, 0, -len, s ? color : '#000000', 1.8), circle(0, 11, 3.6, { fill: s ? color : '#000000' })], { o: s ? 1 : 0.22, t: `${move(x + (s ? 0 : 1.5), y + (s ? 0 : 3))} ${turn(deg)}` }));
/** White enamel, a little darker at the rim. */
const enamel = (x: number, y: number, r: number): Shape[] => [
  circle(x, y, r, { fill: { radial: true, x: 0.42, y: 0.36, r: 0.72, stops: ['#ffffff', '#f6f4ef', '#dcd7cd'] } }),
  circle(x, y, r - 1.5, { stroke: { down: true, stops: [['#000000', 0, 0.3], ['#000000', 0.45, 0], ['#ffffff', 1, 0.7]] }, sw: 3 }),
];
/** The glass over a face: one curved reflection on the upper left. */
const glint = (x: number, y: number, r: number, o = 0.45): Shape =>
  path(`M${n2(x - r * 0.86)} ${n2(y + r * 0.1)}A${n2(r * 0.9)} ${n2(r * 0.9)} 0 0 1 ${n2(x + r * 0.3)} ${n2(y - r * 0.82)}A${n2(r * 1.05)} ${n2(r * 1.05)} 0 0 0 ${n2(x - r * 0.86)} ${n2(y + r * 0.1)}Z`,
    { fill: { angle: 60, stops: [['#ffffff', 0, 0.9], ['#ffffff', 1, 0]] }, o });
const numerals = (x: number, y: number, r: number, size: number, color: string, pop: number, at: number): Shape[] =>
  range(12).map((i) => {
    const [px, py] = polar(x, y, r, (i + 1) * 30);
    return label(px, py + size * 0.36, size, String(i + 1), color, { t: (i + 1) % 12 === at ? scaleAt(px, py, 1 + pop * 0.45) : undefined });
  });

/** A white enamel wall clock in a steel ring. The red second hand jumps, springs past its mark and bumps the number it
 *  lands on; on a jump the hands run round. */
export const wall: ClockLook = {
  w: W, h: H, bleed: 12, ms: 900, sound: 'tick',
  stage: {
    fill: { angle: 115, stops: ['#f7f9fc', '#e1eaf6', '#cddcf0'] },
    draw: (w, h) => range(Math.ceil(w / 40) + 8).map((i) => line(i * 40 - 220, h + 10, i * 40, -10, '#ffffff', 16, { o: 0.4 })),
  },
  draw(f) {
    const [cx, cy, r] = [130, 86, 70];
    const T = sweep(f);
    const S = tickSec(f);
    const sec = Math.round(f.n % 60);
    const pop = f.still ? 0 : hump(part(f.v, 0.1, 0.55));
    return [
      group([circle(cx + 5, cy + 9, r + 8, { fill: '#1d2c4a' })], { blur: 7, o: 0.3 }),
      circle(cx, cy, r + 8, { fill: brushed(STEEL, 60) }),
      circle(cx, cy, r + 2.5, { fill: '#7c8596' }),
      ...enamel(cx, cy, r + 1),
      ...range(60).map((i) => {
        const big = i % 5 === 0;
        const out = i === sec ? pop * 4 : 0;
        const [a, b] = polar(cx, cy, r - 4 + out, i * 6);
        const [c, d] = polar(cx, cy, r - (big ? 11 : 7) + out, i * 6);
        return line(a, b, c, d, i === sec && pop > 0.1 ? '#e0322b' : '#2a3142', big ? 2.6 : 1);
      }),
      ...numerals(cx, cy, r - 20, 12.5, '#232a38', sec % 5 === 0 ? pop : 0, sec / 5),
      label(cx, cy + 26, 6.5, 'QUARTZ', '#8a93a6', { face: 'mono', spacing: 2 }),
      ...hand(cx, cy, ((T / 3600) % 12) * 30, r * 0.5, 12, 7, '#1d2433'),
      ...hand(cx, cy, ((T / 60) % 60) * 6, r * 0.76, 14, 5, '#1d2433'),
      ...secondHand(cx, cy, S * 6, r * 0.82, '#e0322b'),
      circle(cx, cy, 5, { fill: round(RED) }), circle(cx, cy, 1.8, { fill: '#ffffff' }),
      glint(cx, cy, r),
    ];
  },
};

/** Black flip cards with thickness in a dark case; the top half of a changed card folds down over the new digit. On a
 *  jump the hour card falls first, then the minutes. */
export const flip: ClockLook = {
  w: W, h: H, bleed: 12, ms: 900, sound: 'click',
  stage: { fill: { radial: true, x: 0.5, y: 0.3, r: 0.9, stops: ['#ffb36c', '#f68a3b', '#d65f1d'] } },
  draw(f) {
    const [h, m] = hms(f.n);
    const [ph, pm] = hms(f.v2);
    const big = jump(f);
    const card = (x: number, now: string, was: string, k: number): Shape[] => {
      const moving = now !== was && k < 1 && !f.still;
      const half = (top: boolean, text: string, sy = 1, dim = 0): Shape => group([
        rect(x, top ? 42 : 89, 100, 46, 9, { fill: { down: true, stops: top ? ['#3b3d45', '#2a2c32'] : ['#25262b', '#18191d'] } }),
        group([label(x + 50, 111, 68, text, '#f4f2ea', { spacing: -3 })], { clip: box(x, top ? 42 : 89, 100, 46, 1) }),
        rect(x, top ? 42 : 89, 100, 46, 9, { fill: '#000000', o: dim }),
        ...(top ? [rect(x + 2, 43, 96, 2, 1, { fill: '#ffffff', o: 0.12 })] : []),
      ], { t: sy === 1 ? undefined : scaleAt(x, 88, 1, Math.max(0.001, sy)) });
      return [
        rect(x + 4, 92, 92, 50, 8, { fill: '#0a0a0c' }),
        rect(x + 2, 92, 96, 47, 8, { fill: '#2c2d33' }),
        rect(x + 1, 92, 98, 45, 8, { fill: '#121316' }),
        half(true, now),
        half(false, moving ? was : now, 1, moving && k < 0.5 ? 0.4 * k * 2 : 0),
        ...(moving ? [k < 0.5 ? half(true, was, 1 - k * 2, k) : half(false, now, (k - 0.5) * 2, (1 - k) * 0.9)] : []),
        rect(x, 87, 100, 2, 0, { fill: '#050506' }),
        ...[x - 4, x + 99].map((px) => rect(px, 82, 5, 12, 2, { fill: lit(STEEL) })),
      ];
    };
    return [
      shade(130, 164, 118, 11, 0.45, '#5a2300'),
      ...slab(12, 28, 236, 124, 24, ['#3a3c44', '#1f2025', '#0b0b0d'], 10),
      rect(20, 36, 220, 108, 17, { fill: '#08080a' }),
      ...card(24, two(h), two(ph), part(f.v, 0, big ? 0.65 : 0.6)),
      ...card(136, two(m), two(pm), part(f.v, big ? 0.3 : 0, big ? 0.95 : 0.6)),
      ...screw(24, 160, 2.6), ...screw(236, 160, 2.6),
    ];
  },
};

/** The sky at a time of day: dark blue at night, peach at sunrise and sunset, blue at noon. `up` is the sun's height. */
const sky = (up: number) => {
  const dawn = ['#6b5fae', '#ffab7e'];
  const far = up < 0 ? ['#141a44', '#2c3576'] : ['#3d95e6', '#bfe3f8'];
  const k = up < 0 ? clamp(-up * 3) : clamp(up * 2.2);
  return [mix(dawn[0], far[0], k), mix(dawn[1], far[1], k)];
};
/** The sun's place for a day fraction `d`: rising at 6, highest at noon, setting at 18; `up` is -1 to 1. */
const sunAt = (d: number, x: number, y: number, rx: number, ry: number) => {
  const a = (d - 0.25) * Math.PI * 2;
  return { x: x - rx * Math.cos(a), y: y - ry * Math.sin(a), up: Math.sin(a) };
};

/** A round window in a brass frame: the sun rises from behind layered hills over water, then the moon. On a jump the sun
 *  climbs and the sky changes colour. */
export const sunrise: ClockLook = {
  w: W, h: H, bleed: 10, ms: 1000, sound: 'chime',
  stage: { fill: { angle: 100, stops: ['#7a69b0', '#c28aa6', '#f4b78b'] } },
  draw(f) {
    const [cx, cy, r] = [130, 84, 76];
    const d = (sweep(f) / 86400) % 1;
    const sun = sunAt(d, cx, cy + 22, r * 0.72, r * 0.9);
    const moon = sunAt((d + 0.5) % 1, cx, cy + 22, r * 0.72, r * 0.9);
    const [top, low] = sky(sun.up);
    const day = clamp(sun.up * 2 + 0.3);
    const win = `M${cx} ${cy - r}a${r} ${r} 0 1 0 0.01 0z`;
    const hill = (c: string, o = 1) => ({ fill: c, o });
    return [
      shade(cx, cy + r + 10, r * 0.9, 8, 0.3, '#4a2a50'),
      circle(cx, cy + 4, r + 8, { fill: BRASS[2] }),
      group([
        rect(cx - r, cy - r, r * 2, r * 2, 0, { fill: { down: true, stops: [top, low] } }),
        ...range(14).map((i) => circle(cx - r + rand(i, 7) * r * 2, cy - r + rand(i, 8) * r, 0.9, { fill: '#ffffff', o: clamp(-sun.up * 3) * (0.4 + rand(i) * 0.6) })),
        glow(sun.x, sun.y, 44, '#ffd27a', 0.8),
        circle(sun.x, sun.y, 13, { fill: { radial: true, stops: ['#fff6c8', '#ffd45a', '#ffad33'] } }),
        circle(moon.x, moon.y, 11, { fill: { radial: true, x: 0.35, y: 0.3, stops: ['#ffffff', '#e4e7f6', '#b9bfdc'] }, o: clamp(-sun.up * 4 + 0.3) }),
        ...[0, 1].map((i) => { const cxl = cx - 40 + ((d * 900 + i * 80) % 160) - 30; return group([ellipse(cxl, cy - 30 + i * 18, 22, 6, hill('#ffffff')), ellipse(cxl + 10, cy - 34 + i * 18, 12, 6, hill('#ffffff'))], { o: 0.5 + day * 0.3 }); }),
        ...(day > 0.3 ? [0, 1].map((i) => path(`M${cx + 18 + i * 14} ${cy - 22 - i * 6}q4 -4 7 0q3 -4 7 0`, { stroke: '#3a3060', sw: 1.4, o: day * 0.8 })) : []),
        path(`M${cx - r} ${cy + 22}L${cx - 50} ${cy - 2}L${cx - 22} ${cy + 12}L${cx + 10} ${cy - 14}L${cx + 46} ${cy + 10}L${cx + r} ${cy - 2}V${cy + 30}H${cx - r}Z`, hill(mix('#8a7cc4', '#7fa9d6', day), 0.9)),
        path(`M${cx - r} ${cy + 30}Q${cx - 30} ${cy + 4} ${cx + 4} ${cy + 22}T${cx + r} ${cy + 16}V${cy + 34}H${cx - r}Z`, hill(mix('#5d4f99', '#4f7fb0', day))),
        rect(cx - r, cy + 30, r * 2, 20, 0, { fill: { down: true, stops: [mix(low, '#7b6db8', 0.4), mix(top, '#2c2660', 0.5)] } }),
        ...range(5).map((i) => line(sun.x - 14 + i * 2 - i * i, cy + 34 + i * 3.4, sun.x + 14 - i * 2 + i * i, cy + 34 + i * 3.4, '#fff0b8', 1.4, { o: clamp(sun.up * 3 + 0.4) * (0.8 - i * 0.14) })),
        path(`M${cx - r} ${cy + 46}Q${cx - 20} ${cy + 36} ${cx + 30} ${cy + 46}T${cx + r} ${cy + 44}V${cy + r}H${cx - r}Z`, hill('#2a2150')),
      ], { clip: win }),
      circle(cx, cy, r, { stroke: brushed(BRASS, 50), sw: 8 }),
      circle(cx, cy, r - 4, { stroke: '#000000', sw: 1.5, o: 0.35 }),
      glint(cx, cy, r - 4, 0.3),
      label(cx, cy + 66, 21, f.text, '#ffffff', { spacing: -0.5 }),
    ];
  },
};

/** A planet's track on deep blue: a glowing arc fills through the hour, a light runs round for the seconds and a small
 *  ringed planet moves through the day. At a new hour the arc closes and light bursts from the top. */
export const orbit: ClockLook = {
  w: W, h: H, bleed: 14, ms: 1000, sound: 'chime',
  stage: {
    fill: { radial: true, y: 0.4, r: 0.85, stops: ['#2c3080', '#161a4c', '#090b24'] }, dark: true,
    draw: (w, h) => range(40).map((i) => circle(rand(i, 11) * w, rand(i, 12) * h, 0.5 + rand(i, 13) * 1.1, { fill: '#ffffff', o: 0.2 + rand(i, 14) * 0.6 })),
  },
  draw(f) {
    const [cx, cy, R] = [130, 86, 62];
    const T = sweep(f);
    const into = f.n % 3600;
    const frac = (T % 3600) / 3600;
    const burst = jump(f) && into < 2 ? clamp(f.v) : 0;
    const [hx, hy] = polar(cx, cy, R, frac * 360);
    const S = tickSec(f);
    const [sx, sy] = polar(cx, cy, R + 11, S * 6);
    const pa = (T / 3600) * 30 + 200;
    const [px, py] = [cx + Math.cos((pa * Math.PI) / 180) * 102, cy + Math.sin((pa * Math.PI) / 180) * 30];
    const band = { angle: 0, stops: ['#7b5cff', '#e45fd0', '#ffb347'] };
    return [
      ellipse(cx, cy, 102, 30, { stroke: '#a9b4ff', sw: 1, dash: '2 5', o: 0.35 }),
      ...(py < cy ? [...planet(px, py)] : []),
      circle(cx, cy, R - 8, { fill: { radial: true, x: 0.4, y: 0.3, stops: ['#262a6e', '#12153f', '#0a0c28'] }, stroke: { down: true, stops: [['#ffffff', 0, 0.4], ['#ffffff', 1, 0.05]] }, sw: 1.2 }),
      circle(cx, cy, R, { stroke: '#ffffff', sw: 4, o: 0.1 }),
      group([path(arc(cx, cy, R, 0, frac * 360), { stroke: band, sw: 6 })], { blur: 5, o: 0.8 }),
      path(arc(cx, cy, R, 0, frac * 360), { stroke: band, sw: 4 }),
      ...range(4).map((i) => { const [a, b] = polar(cx, cy, R, i * 90); return circle(a, b, 2.6, { fill: frac * 4 >= i ? '#ffe2b0' : '#4a4f8f' }); }),
      glow(hx, hy, 16, '#ffc27a', 0.9), circle(hx, hy, 4, { fill: '#fff4dc' }),
      path(arc(cx, cy, R + 11, S * 6 - 30, S * 6), { stroke: { stops: [['#67e8f9', 0, 0], ['#67e8f9', 1, 0.7]] }, sw: 2 }),
      glow(sx, sy, 9, '#67e8f9', 0.9), circle(sx, sy, 2.2, { fill: '#ecfeff' }),
      ...(py >= cy ? [...planet(px, py)] : []),
      glow(cx, cy - R, 70, '#ffd48a', 0.9 * hump(burst)), ripple(cx, cy - R, 4, 60, burst, '#ffe2b0', 4), ...rays(cx, cy - R, 10, burst, '#ffe2b0', 12, 2),
      label(cx, cy + 9, 27, f.text, '#ffffff', { spacing: -0.5 }),
      label(cx, cy + 27, 9, `:${two(f.n % 60)}`, '#a9b4ff', { face: 'mono', spacing: 1 }),
    ];
  },
};
const planet = (x: number, y: number): Shape[] => [
  glow(x, y, 16, '#ffb860', 0.4),
  path(`M${x - 15} ${y}A15 4.5 0 0 0 ${x + 15} ${y}`, { stroke: '#ffd9a0', sw: 1.8, t: turn(-18, x, y) }),
  circle(x, y, 7, { fill: round(tone('#e69a52')) }),
  path(`M${x - 15} ${y}A15 4.5 0 0 1 ${x + 15} ${y}`, { stroke: '#ffd9a0', sw: 1.8, t: turn(-18, x, y), o: 0.6 }),
];

/** Four glass tubes on a walnut base, copper at their feet and a wire mesh inside; a changed digit fades out as the new
 *  one lights up with a flash. */
export const tubes: ClockLook = {
  w: W, h: H, bleed: 10, ms: 900, sound: 'click',
  stage: { fill: { radial: true, y: 0.3, r: 0.9, stops: ['#6a3a22', '#3a1d10', '#1a0c06'] }, dark: true },
  draw(f) {
    const [h, m] = hms(f.n);
    const [ph, pm] = hms(f.v2);
    const now = two(h) + two(m);
    const was = two(ph) + two(pm);
    const k = f.still ? 1 : easeInOut(part(f.v, 0, 0.7));
    const tube = (x: number, i: number): Shape[] => {
      const hw = 22;
      const env = `M${x - hw} 132V${30 + hw}A${hw} ${hw} 0 0 1 ${x + hw} ${30 + hw}V132Z`;
      const changed = now[i] !== was[i] && !f.still;
      const at = `translate(${x - 14.4} 60) scale(1.2)`;
      const wire = (text: string, look: { stroke: string; sw: number; o?: number }) => path(WIRE[+text], { ...look, t: at });
      const digit = (text: string, o: number, flash = 0): Shape[] => o <= 0 ? [] : [
        group([wire(text, { stroke: '#ff5a00', sw: 5 })], { blur: 4, o: o * (0.85 + flash) }),
        wire(text, { stroke: '#ff9a3c', sw: 2.6, o }),
        wire(text, { stroke: mix('#ffe7a8', '#ffffff', flash), sw: 1.1, o }),
      ];
      return [
        glow(x, 96, 46, '#ff7a1a', 0.3),
        path(env, { fill: { stops: ['#1c0c05', '#2e1609', '#1c0c05'] } }),
        group([
          ...range(10).map((j) => line(x - hw + j * 6, 30, x - hw + j * 6 - 26, 132, '#a8673c', 0.5)),
          ...range(10).map((j) => line(x - hw + j * 6 - 26, 30, x - hw + j * 6, 132, '#a8673c', 0.5)),
        ], { clip: env, o: 0.35 }),
        wire('8', { stroke: '#6b3a1e', sw: 1, o: 0.55 }), wire('0', { stroke: '#6b3a1e', sw: 1, o: 0.45 }),
        ...digit(was[i], changed ? 1 - k : 0),
        ...digit(now[i], changed ? k : 1, changed ? hump(k) * 0.9 : 0),
        path(env, { stroke: { stops: [['#ffffff', 0, 0.55], ['#ffffff', 0.3, 0.06], ['#ffffff', 0.8, 0.12], ['#ffffff', 1, 0.5]] }, sw: 1.6 }),
        rect(x - hw + 5, 44, 4, 70, 2, { fill: { down: true, stops: [['#ffffff', 0, 0.55], ['#ffffff', 1, 0]] } }),
        rect(x - hw - 2, 120, hw * 2 + 4, 16, 3, { fill: brushed(COPPER, 90) }),
        line(x - hw - 2, 126, x + hw + 2, 126, COPPER[2], 1, { o: 0.6 }),
      ];
    };
    const blink = f.n % 2 ? 0.25 : 1;
    return [
      shade(130, 168, 122, 9, 0.6),
      ...slab(10, 130, 240, 28, 8, WOOD, 8),
      ...range(6).map((i) => path(`M${14 + i * 2} ${136 + i * 3.6}Q${80 + i * 9} ${132 + i * 3} ${150} ${137 + i * 3.4}T${246} ${135 + i * 3.6}`, { stroke: WOOD[2], sw: 0.8, o: 0.35 })),
      rect(96, 146, 68, 6, 2, { fill: lit(BRASS) }),
      ...range(8).map((i) => line(102 + i * 8, 148, 102 + i * 8, 150.5, BRASS[2], 1.2)),
      ...[40, 88, 172, 220].flatMap((x, i) => tube(x, i)),
      ...[66, 96].flatMap((y) => [circle(130, y, 6.5, { fill: '#1c0c05', stroke: '#ffffff', sw: 0.8, o: 0.9 }), glow(130, y, 12, '#ff7a1a', 0.7 * blink), circle(130, y, 2.4, { fill: '#ffc27a', o: blink })]),
    ];
  },
};

// Nixie digits as one bent wire each, in a 24 by 40 box.
const WIRE = ['M12 0C26 0 26 40 12 40C-2 40 -2 0 12 0Z', 'M7 6L13 0V40', 'M2 9C2 -2 22 -2 22 10C22 20 2 28 2 40H22',
  'M2 4C8 -1 22 -1 22 10C22 18 14 19 10 19C16 19 23 22 23 30C23 42 6 42 1 36', 'M17 40V0L1 28H24', 'M21 0H4L2 18C8 14 23 14 23 27C23 41 6 42 1 36',
  'M19 2C10 -2 2 8 2 24C2 36 8 40 12 40C19 40 23 35 23 28C23 20 18 16 12 16C7 16 3 19 2 24', 'M1 0H23L9 40',
  'M12 19C4 19 3 14 3 10C3 3 8 0 12 0C16 0 21 3 21 10C21 14 20 19 12 19C4 19 2 24 2 29C2 36 7 40 12 40C17 40 22 36 22 29C22 24 20 19 12 19Z',
  'M5 38C14 42 22 32 22 16C22 4 16 0 12 0C5 0 1 5 1 12C1 20 6 24 12 24C17 24 21 21 22 16'];
// 5 by 7 dot digits, one string of rows per digit.
const DOTS = ['01110100011001110101110011000101110', '00100011000010000100001000010001110', '01110100010000100010001000100011111', '11110000010000101110000010000111110',
  '00010001100101010010111110001000010', '11111100001111000001000011000101110', '00110010001000011110100011000101110', '11111000010001000100010000100001000',
  '01110100011000101110100011000101110', '01110100011000101111000010001001100'];
/** A mint bezel round a dark screen of amber LEDs; only the digits that change roll down to the new one. */
export const dots: ClockLook = {
  w: W, h: H, bleed: 10, ms: 800, sound: 'tick',
  stage: { fill: { radial: true, y: 0.35, r: 0.9, stops: ['#e9fbf3', '#c8eedf', '#a2dcc6'] } },
  draw(f) {
    const [h, m] = hms(f.n);
    const [ph, pm] = hms(f.v2);
    const now = two(h) + two(m);
    const was = two(ph) + two(pm);
    const k = f.still ? 1 : easeOut(part(f.v, 0, 0.75));
    const P = 7;
    const y0 = 66;
    const screen = box(24, 42, 212, 86, 14);
    // One path a digit for the glow, the lamps and the light on each lamp.
    const lamps = (x0: number, d: string, dy: number, r: number, by = 0) => range(35).filter((i) => DOTS[+d][i] === '1').map((i) => disc(x0 + (i % 5) * P + by, y0 + Math.floor(i / 5) * P + dy + by, r)).join('');
    const digit = (x0: number, d: string, dy: number, glowing: boolean): Shape[] => glowing
      ? [path(lamps(x0, d, dy, 4.2), { fill: '#ff9a1a' })]
      : [path(lamps(x0, d, dy, 2.6), { fill: '#f59a22' }), path(lamps(x0, d, dy, 1.2, -0.7), { fill: '#fff0c4' })];
    const xs = [38, 76, 152, 190];
    const lit = (glowing: boolean) => xs.flatMap((x, i) => now[i] !== was[i] && k < 1
      ? [...digit(x, was[i], k * P * 8, glowing), ...digit(x, now[i], (k - 1) * P * 8, glowing)]
      : digit(x, now[i], 0, glowing));
    const colon = f.n % 2 ? 0.25 : 1;
    return [
      shade(130, 158, 116, 9, 0.35, '#1f5a46'),
      ...slab(10, 28, 240, 116, 28, ['#f2fffa', '#b4e8d5', '#6fb69c'], 10),
      ...recess(24, 42, 212, 86, 14, { radial: true, r: 0.8, stops: ['#16201d', '#0a100e'] }),
      group([
        path([...xs.flatMap((x) => range(35).map((i) => disc(x + (i % 5) * P, y0 + Math.floor(i / 5) * P, 2.3))), ...[2, 4].map((r) => disc(126, y0 + r * P, 2.3))].join(''), { fill: '#2a2a20' }),
        group([group(lit(true), { blur: 3, o: 0.55 }), ...lit(false)], { clip: box(24, y0 - 5, 212, 52, 4) }),
        ...[2, 4].map((r) => circle(126, y0 + r * P, 2.6, { fill: '#ffb43c', o: colon })),
      ], { clip: screen }),
      shine(`M30 46H150L96 124H30Z`, 0.08),
      ...range(5).map((i) => circle(118 + i * 6, 136, 1.4, { fill: '#4f9a80' })),
    ];
  },
};

/** Brass plates and columns hold a double glass bulb. The sand counts the seconds; at each new minute the glass rises,
 *  turns over and taps down. */
export const sandClock: ClockLook = {
  w: W, h: H, bleed: 14, ms: 1000, idle: true, sound: 'thud',
  stage: { fill: { radial: true, y: 0.35, r: 0.85, stops: ['#2a7278', '#16474d', '#0a2328'] }, dark: true },
  draw(f) {
    const turnK = minuteTurn(f);
    const turning = turnK < 1;
    const secs = (f.n % 60) - 1 + (f.still ? 1 : part(f.v, 0, 0.8));
    const deg = turning ? 180 * easeInOut(part(turnK, 0.1, 0.75)) : 0;
    const lift = turning ? -28 * hump(part(turnK, 0, 0.82)) + Math.sin(part(turnK, 0.82, 1) * Math.PI * 2) * 2 * (1 - part(turnK, 0.82, 1)) : 0;
    return [
      glow(84, 90, 90, '#5fd1c9', 0.18),
      ...sandglass(84, 86, turning ? 0 : 1 - clamp(secs / 60), deg, lift, f.t, !turning && !f.still),
      label(202, 92, 26, f.text, f.c.ink, { spacing: -0.5 }),
      label(202, 110, 10, `:${two(f.n % 60)}`, f.c.muted, { face: 'mono', spacing: 1 }),
    ];
  },
};

/** The flat-toothed outline of a cog. */
function cog(x: number, y: number, r: number, teeth: number, deg: number) {
  const s = 360 / teeth;
  return poly(range(teeth).flatMap((i) => {
    const a = deg + i * s;
    return [polar(x, y, r - 2, a - s * 0.5), polar(x, y, r - 2, a - s * 0.24), polar(x, y, r + 2.6, a - s * 0.14), polar(x, y, r + 2.6, a + s * 0.14), polar(x, y, r - 2, a + s * 0.24)];
  }));
}
const gear = (x: number, y: number, r: number, teeth: number, deg: number, t: Tone): Shape[] => [
  path(cog(x + 1, y + 2, r, teeth, deg), { fill: '#000000', o: 0.5 }),
  path(cog(x, y, r, teeth, deg), { fill: brushed(t, 30) }),
  circle(x, y, r * 0.62, { fill: '#0a0b0e' }),
  ...range(4).map((i) => { const [a, b] = polar(x, y, r * 0.66, deg + i * 90); return line(x, y, a, b, t[1], Math.max(2, r * 0.14)); }),
  circle(x, y, r * 0.2, { fill: round(t) }),
  circle(x, y, 2.4, { fill: round(tone('#d81b3c')) }), circle(x - 0.7, y - 0.7, 0.7, { fill: '#ffffff' }),
];

/** A wristwatch with an open dial: brass and steel gears turn behind the hands and the balance wheel swings. On a jump
 *  the gears race round. */
export const gears: ClockLook = {
  w: W, h: H, bleed: 12, ms: 900, idle: true, sound: 'tick',
  stage: { fill: { radial: true, y: 0.4, r: 0.85, stops: ['#3c3f48', '#22242a', '#101114'] }, dark: true },
  draw(f) {
    const [cx, cy, r] = [130, 88, 58];
    const T = sweep(f);
    const S = tickSec(f);
    const g = (jump(f) ? T : Math.floor(f.n / 60) * 60 + S) * 6;
    const bal = f.still ? 0 : Math.sin(f.t * Math.PI * 5) * 140;
    const strap = (y: number, up: boolean) => [
      path(up ? `M${cx - 30} ${y}L${cx - 34} -14H${cx + 34}L${cx + 30} ${y}Z` : `M${cx - 30} ${y}L${cx - 32} ${H - 10}Q${cx} ${H - 2} ${cx + 32} ${H - 10}L${cx + 30} ${y}Z`, { fill: { stops: ['#2a1c16', '#4a3226', '#2a1c16'] } }),
      line(cx - 25, up ? -10 : y + 4, cx - 25, up ? y - 4 : H - 12, '#c9a37a', 1, { dash: '3 3', o: 0.6 }),
      line(cx + 25, up ? -10 : y + 4, cx + 25, up ? y - 4 : H - 12, '#c9a37a', 1, { dash: '3 3', o: 0.6 }),
    ];
    return [
      ...strap(cy - 50, true), ...strap(cy + 50, false),
      ...[-1, 1].flatMap((sx) => [rect(cx + sx * 34 - 7, cy - 66, 14, 132, 6, { fill: brushed(STEEL, 90) })]),
      group([circle(cx + 3, cy + 7, r + 14, { fill: '#000000' })], { blur: 6, o: 0.6 }),
      rect(cx + r + 10, cy - 9, 12, 18, 3, { fill: brushed(STEEL, 90) }),
      ...range(5).map((i) => line(cx + r + 12 + i * 2, cy - 8, cx + r + 12 + i * 2, cy + 8, '#5b6372', 0.8)),
      circle(cx, cy, r + 13, { fill: brushed(STEEL, 50) }),
      circle(cx, cy, r + 6, { fill: { radial: true, stops: ['#3a3f49', '#1c1f25'] } }),
      ...range(60).map((i) => { const [a, b] = polar(cx, cy, r + 5, i * 6); const [c, d] = polar(cx, cy, r + 2, i * 6); return line(a, b, c, d, '#9aa3b2', i % 5 ? 0.6 : 1.4); }),
      circle(cx, cy, r, { fill: { radial: true, x: 0.4, y: 0.3, stops: ['#1b1d23', '#0c0d10'] } }),
      group([
        ...gear(cx + 34, cy - 18, 14, 11, -g * 2.2, STEEL),
        ...gear(cx - 40, cy + 12, 16, 12, g * 1.9 + 5, STEEL),
        ...gear(cx - 12, cy + 24, 30, 24, -g, BRASS),
        ...gear(cx + 28, cy + 22, 21, 16, g * (30 / 21) + 4, STEEL),
        ...gear(cx + 10, cy - 24, 18, 14, g * 1.6 + 3, BRASS),
        ...gear(cx + 40, cy + 2, 10, 8, -g * 3 + 9, BRASS),
        circle(cx - 20, cy - 20, 15, { stroke: brushed(tone('#c8463a'), 30), sw: 3, t: turn(bal, cx - 20, cy - 20) }),
        ...range(3).map((i) => { const [a, b] = polar(cx - 20, cy - 20, 15, bal + i * 120); return line(cx - 20, cy - 20, a, b, '#c8463a', 1.6); }),
        path(`M${cx - 20} ${cy - 20}m-6 0a6 6 0 1 0 12 0a6 6 0 1 0 -12 0`, { stroke: '#d9b46a', sw: 0.8, t: turn(bal * 0.5, cx - 20, cy - 20) }),
        circle(cx - 20, cy - 20, 2.2, { fill: round(tone('#d81b3c')) }),
      ], { clip: `M${cx} ${cy - r}a${r} ${r} 0 1 0 0.01 0z` }),
      ...range(12).map((i) => { const [a, b] = polar(cx, cy, r - 4, i * 30); const [c, d] = polar(cx, cy, r - (i % 3 ? 10 : 14), i * 30); return line(a, b, c, d, '#eef3ea', i % 3 ? 2.2 : 3.4); }),
      ...hand(cx, cy, ((T / 3600) % 12) * 30, r * 0.5, 10, 6, '#e8ece6'),
      ...hand(cx, cy, ((T / 60) % 60) * 6, r * 0.78, 12, 4.5, '#e8ece6'),
      ...secondHand(cx, cy, S * 6, r * 0.86, '#ff4a3a'),
      circle(cx, cy, 4, { fill: round(STEEL) }),
      glint(cx, cy, r + 4, 0.35),
    ];
  },
};

/** A carved wooden house under a red roof; the brass pendulum swings, and on the hour the door opens and the bird calls
 *  twice. */
export const cuckoo: ClockLook = {
  w: W, h: 196, bleed: 12, ms: 1000, idle: true, sound: 'pop',
  stage: {
    fill: { angle: 120, stops: ['#fdf0dc', '#f6dcb2', '#eec38c'] },
    draw: (w, h) => range(Math.ceil(w / 36) + 8).map((i) => line(i * 36 - 220, h + 10, i * 36, -10, '#ffffff', 12, { o: 0.25 })),
  },
  draw(f) {
    const cx = 130;
    const u = intoHour(f);
    const out = u < 3.4 ? easeBack(part(u, 0, 0.5)) * (1 - easeInOut(part(u, 2.8, 3.4))) : 0;
    const call = (Math.abs(u - 1) < 0.35 ? hump((u - 0.65) / 0.7) : 0) + (Math.abs(u - 2) < 0.35 ? hump((u - 1.65) / 0.7) : 0);
    const swing = f.still ? 0 : Math.sin(f.t * Math.PI) * 15;
    const [h, m] = hms(f.n);
    const wood = { stops: [WOOD[2], WOOD[0], WOOD[1], WOOD[2]] };
    const open = easeOut(part(u, 0, 0.3)) * (out > 0.02 ? 1 : 0);
    return [
      shade(cx, 192, 56, 5, 0.3, '#6a3a10'),
      ...[cx - 40, cx + 40].flatMap((x, i) => {
        const y = 150 + i * 10;
        return [
          line(x, 138, x, y, '#6e5420', 1.4, { dash: '2.5 1.5' }),
          shade(x + 2, y + 30, 6, 2, 0.25, '#6a3a10'),
          path(`M${x - 5} ${y}C${x - 8} ${y + 8} ${x - 6} ${y + 20} ${x} ${y + 26}C${x + 6} ${y + 20} ${x + 8} ${y + 8} ${x + 5} ${y}Z`, { fill: { stops: [BRASS[2], BRASS[0], BRASS[1], BRASS[2]] } }),
          ...range(4).map((j) => path(`M${x - 5 + j * 0.4} ${y + 5 + j * 5}q${5 - j * 0.4} 3 ${10 - j * 0.8} 0`, { stroke: BRASS[2], sw: 0.8, o: 0.7 })),
          rect(x - 3, y - 3, 6, 4, 1.5, { fill: lit(BRASS) }),
        ];
      }),
      group([
        rect(-1.5, 0, 3, 42, 1.5, { fill: brushed(BRASS, 0) }),
        circle(0, 46, 10, { fill: round(BRASS) }), circle(-3, 43, 3, { fill: '#ffffff', o: 0.6 }),
      ], { t: `${move(cx, 134)} ${turn(swing)}` }),
      path(`M${cx - 60} 74L${cx} 22L${cx + 60} 74Z`, { fill: wood }),
      rect(cx - 52, 70, 104, 64, 4, { fill: wood }),
      ...range(5).map((i) => line(cx - 34 + i * 17, 74, cx - 34 + i * 17, 132, WOOD[2], 1, { o: 0.45 })),
      rect(cx - 56, 130, 112, 9, 4, { fill: lit(WOOD) }),
      ...range(8).map((i) => path(`M${cx - 52 + i * 13} 139q6.5 9 13 0`, { fill: WOOD[1], stroke: WOOD[2], sw: 0.8 })),
      rect(cx - 15, 38, 30, 28, 7, { fill: '#1f0e06' }),
      path(`M${cx - 15} 38H${cx + 15}V66H${cx - 15}Z`, { fill: lit(WOOD), stroke: WOOD[2], sw: 1, t: scaleAt(cx - 15, 52, Math.max(0.06, 1 - open * 0.94), 1) }),
      path(`M${cx - 74} 70L${cx} 6L${cx + 74} 70L${cx + 64} 76L${cx} 20L${cx - 64} 76Z`, { fill: { down: true, stops: ['#f0473a', '#c62a22', '#8a1712'] } }),
      ...range(4).flatMap((row) => range(3 + row * 2).map((i) => {
        const y = 18 + row * 12;
        const half = (3 + row * 2) / 2;
        return path(`M${cx + (i - half) * 10} ${y}q5 7 10 0`, { stroke: '#7a120c', sw: 0.9, o: 0.5 });
      })),
      line(cx - 74, 70, cx, 6, '#ffffff', 1.5, { o: 0.35 }),
      circle(cx, 8, 4.5, { fill: round(GOLD) }),
      group([
        path('M12 2L20 -2L17 8Z', { fill: '#d98a12' }),
        ellipse(4, 6, 11, 8, { fill: round(tone('#ffc93c')) }),
        circle(-6, -1, 7.5, { fill: round(tone('#ffd65a')) }),
        path(`M-13 -2L${-21 - call * 2} ${-4 - call * 3}L-13 ${1}Z`, { fill: '#ff7a1a' }),
        path(`M-13 0L${-20 - call} ${2 + call * 4}L-13 2Z`, { fill: '#d9530a' }),
        circle(-8, -3, 1.8, { fill: '#2a1a10' }), circle(-8.6, -3.6, 0.6, { fill: '#ffffff' }),
        path('M0 4Q8 1 12 8Q6 11 0 4Z', { fill: '#e89a14' }),
        ...(call > 0.2 ? [0, 1].map((i) => path(`M${-26 - i * 6} ${-8 - i * 3}q-4 7 0 14`, { stroke: '#7a3a10', sw: 1.6, o: call })) : []),
      ], { t: `${move(cx - out * 26, 52 + out * 8)} ${scaleAt(0, 4, 0.5 + out * 1.45)}`, o: out > 0.02 ? 1 : 0 }),
      circle(cx, 103, 30, { fill: lit(WOOD) }),
      ...enamel(cx, 103, 26),
      ...range(12).map((i) => { const [a, b] = polar(cx, 103, 23, i * 30); const [c, d] = polar(cx, 103, i % 3 ? 20.5 : 18.5, i * 30); return line(a, b, c, d, '#3a2a1a', i % 3 ? 1 : 2); }),
      ...hand(cx, 103, (h % 12) * 30 + m / 2, 12, 4, 3.6, '#2a1a10'),
      ...hand(cx, 103, m * 6 + (f.n % 60) / 10, 18, 5, 2.6, '#2a1a10'),
      circle(cx, 103, 2.4, { fill: round(BRASS) }),
      glint(cx, 103, 26, 0.4),
    ];
  },
};

/** A cartoon twin-bell alarm clock: hours and minutes on coloured tiles that drop in when they change; on the hour the
 *  hammer rings the bells and the clock shakes. */
export const alarm: ClockLook = {
  w: W, h: H, bleed: 16, ms: 800, idle: true, sound: 'chime',
  stage: { fill: { radial: true, y: 0.4, r: 0.85, stops: ['#ffe680', '#ffcf3c', '#f7a91a'] } },
  draw(f) {
    const [h, m] = hms(f.n);
    const [ph, pm] = hms(f.v2);
    const u = intoHour(f);
    const ringing = !f.still && u < 3;
    const fade = 1 - part(u, 2.2, 3);
    const hit = ringing ? Math.sin(f.t * 48) : 0;
    const shake = ringing ? Math.sin(f.t * 61) * 3 * fade : 0;
    const k = f.still ? 1 : part(f.v, 0, 0.8);
    const OUT = '#1b1a1f';
    const COLORS = ['#fff4dc', '#ff5a36', '#9be7c8', '#ffd23c', '#b9a6ff'];
    const bell = (x: number, a: number) => group([
      path(`M${x - 26} 40a26 26 0 0 1 52 0Z`, { fill: round(STEEL), stroke: OUT, sw: 4 }),
      path(`M${x - 14} 26a16 16 0 0 1 14 -7`, { stroke: '#ffffff', sw: 3, o: 0.8 }),
      circle(x, 12, 4, { fill: OUT }),
    ], { t: turn(a, x, 40) });
    const tile = (x: number, now: number, was: number, minute: number) => {
      const changed = now !== was && k < 1;
      const drop = changed ? (1 - easeBack(k)) * -24 : 0;
      const color = COLORS[minute % 5];
      return [
        rect(x, 66, 88, 64, 12, { fill: OUT }),
        group([
          rect(x, 60, 88, 64, 12, { fill: { down: true, stops: [mix(color, '#ffffff', 0.3), color, mix(color, '#000000', 0.12)] }, stroke: OUT, sw: 4 }),
          label(x + 44, 108, 46, two(now), color === '#ff5a36' ? '#ffffff' : OUT, { spacing: -2 }),
        ], { t: move(0, drop), o: changed ? clamp(k * 3) : 1 }),
      ];
    };
    return [
      shade(130, 168, 100, 9, 0.35, '#8a5000'),
      group([
        bell(66, -24 + (ringing ? hit * 10 : 0)), bell(194, 24 - (ringing ? hit * 10 : 0)),
        path('M96 24Q130 -2 164 24', { stroke: OUT, sw: 5 }),
        group([line(130, 30, 130, 12, OUT, 3), circle(130, 10, 4.5, { fill: OUT })], { t: turn(hit * 22, 130, 30) }),
        ...[[86, 136, 70, 158], [174, 136, 190, 158]].map(([a, b, c, d]) => line(a, b, c, d, OUT, 7)),
        rect(24, 48, 212, 98, 26, { fill: { down: true, stops: ['#ffffff', '#f4efe4'] }, stroke: OUT, sw: 4.5 }),
        rect(34, 54, 192, 8, 4, { fill: '#ffffff', o: 0.9 }),
        ...tile(34, h, ph, h), ...tile(138, m, pm, m + 1),
        circle(130, 84, 4, { fill: OUT, o: f.n % 2 ? 0.25 : 1 }), circle(130, 104, 4, { fill: OUT, o: f.n % 2 ? 0.25 : 1 }),
        ...(ringing ? [40, 220].flatMap((x, i) => range(3).map((j) => {
          const [a, b] = polar(x, 26, 30, (i ? 50 : -50) + (j - 1) * 28);
          const [c, d] = polar(x, 26, 40, (i ? 50 : -50) + (j - 1) * 28);
          return line(a, b, c, d, OUT, 3.5, { o: fade * (0.5 + 0.5 * Math.abs(hit)) });
        })) : []),
      ], { t: turn(shake, 130, 150) }),
    ];
  },
};

/** A dark glass card: the time with its seconds over glowing violet ridges, the sun or the moon where it is in that
 *  city's sky. Switching city slides the sun or moon across. */
export const glowClock: ClockLook = {
  w: W, h: H, bleed: 20, ms: 1000,
  stage: { fill: { radial: true, y: 0.85, r: 0.9, stops: ['#231637', '#0e0a16', '#050408'] }, dark: true },
  draw(f) {
    const [x, y, w, h] = [16, 10, 228, 152];
    const d = (sweep(f) / 86400) % 1;
    const sun = sunAt(d, x + w / 2, y + h - 30, w * 0.38, h * 0.3);
    const moon = sunAt((d + 0.5) % 1, x + w / 2, y + h - 30, w * 0.38, h * 0.3);
    const night = clamp(-sun.up * 3 + 0.5);
    const card = box(x, y, w, h, 22);
    const ridge = (base: number, amp: number, ph: number, c: string, o: number): Shape[] => {
      const pts = range(13).map((i) => [x + (w * i) / 12, base - Math.abs(Math.sin(i * 0.9 + ph)) * amp - Math.sin(i * 2.3 + ph) * amp * 0.3] as [number, number]);
      const top = `M${pts.map(([a, b]) => `${n2(a)} ${n2(b)}`).join('L')}`;
      return [path(`${top}V${y + h}H${x}Z`, { fill: { down: true, stops: [[c, 0, o], ['#140c24', 1, o]] } }), path(top, { stroke: mix(c, '#ffffff', 0.4), sw: 1, o: 0.7 })];
    };
    const [hh, mm, ss] = hms(f.n);
    return [
      shade(130, y + h, 120, 34, 0.75, '#8b5cf6'),
      rect(x, y + 4, w, h, 22, { fill: '#000000', o: 0.5 }),
      group([
        rect(x, y, w, h, 0, { fill: { down: true, stops: [mix('#1c1530', '#2c3f7a', 1 - night), mix('#2a1c48', '#c58aa0', 1 - night)] } }),
        ...range(18).map((i) => circle(x + rand(i, 21) * w, y + rand(i, 22) * h * 0.6, 0.8, { fill: '#ffffff', o: night * (0.3 + rand(i) * 0.6) })),
        glow(sun.x, sun.y, 50, '#ff9a3c', 0.8), circle(sun.x, sun.y, 13, { fill: { radial: true, stops: ['#fff0c4', '#ffb347', '#ff7a1a'] } }),
        glow(moon.x, moon.y, 46, '#b69cff', 0.7), circle(moon.x, moon.y, 12, { fill: { radial: true, x: 0.35, y: 0.3, stops: ['#ffffff', '#d9ccff', '#9b85e0'] } }),
        ...ridge(y + h - 46, 18, 0.4, '#7c5ce0', 0.75),
        ...ridge(y + h - 30, 16, 2.1, '#6040c0', 0.85),
        ...ridge(y + h - 14, 12, 4.2, '#3c2585', 0.95),
      ], { clip: card }),
      rect(x, y, w, h, 22, { fill: { down: true, stops: [['#ffffff', 0, 0.12], ['#ffffff', 0.4, 0], ['#ffffff', 1, 0.04]] }, stroke: { down: true, stops: [['#ffffff', 0, 0.45], ['#ffffff', 0.5, 0.08], ['#b69cff', 1, 0.4]] }, sw: 1.4 }),
      label(x + 22, y + 58, 40, `${two(hh)}:${two(mm)}`, '#ffffff', { anchor: 'start', spacing: -1 }),
      label(x + 136, y + 58, 16, `:${two(ss)}`, '#c9b8ff', { anchor: 'start', face: 'mono' }),
      circle(x + 26, y + 22, 3, { fill: night > 0.5 ? '#b69cff' : '#ffb347' }),
      label(x + 34, y + 25.5, 9, night > 0.5 ? 'NIGHT' : 'DAY', '#d9d0f0', { anchor: 'start', face: 'mono', spacing: 2 }),
    ];
  },
};
