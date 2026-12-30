// Pointer and text scenes, for <PointerPad look={…}> on both platforms, and the surfaces that answer the pointer. The pad
// passes where the pointer (or finger, or a given point such as a text caret) is: `v` across and `v2` down, 0 to 1,
// followed by a soft spring. With no pointer the pad moves the point by itself, a slow demonstration. `press` is how
// present it is, `n` counts taps and `over` is a tap's bounce: a wobble from 1 that dies out.
import { ball, brushed, glow, round, shade, shine, STEEL, WOOD, type Tone } from './material';
import { box, circle, clamp, disc, dotGrid, easeInOut, easeOut, ellipse, group, hump, label, lerp, line, mix, move, n2, part, path, rand, range, rect, scaleAt, star, turn, type Frame, type Paint, type Scene, type Shape } from './scene';

/** Where character `i` of `n` is as keyed text rolls in, `k` 0 to 1: up from below and tipped back, one after another. */
export function rollIn(k: number, i: number, n: number) {
  const start = (i / Math.max(1, n)) * 0.6;
  const e = easeOut(part(k, start, start + 0.4));
  return { y: (1 - e) * 0.6, deg: (1 - e) * -24, o: clamp(e * 1.6) };
}
/** Keyed text takes longer the more characters it has, up to 1.2 s. */
export const rollMs = (n: number) => Math.min(1200, 360 + n * 28);

/** Where the pad's point wanders with no pointer over it, `t` in seconds: a slow figure that crosses the whole pad. */
export const demoPoint = (t: number): [number, number] => [0.5 + 0.36 * Math.sin(t * 1.1), 0.5 + 0.28 * Math.sin(t * 1.7 + 0.6)];

const HEAD: Tone = ['#4f7564', '#223a2f', '#0b1712'];
/** A glossy dark ceramic head whose glass eyes follow the point; the head leans toward it and the antenna ball sways.
 *  Taps bounce it and cycle the mood: watching, happy, surprised. For a companion that pays attention. */
export const buddy: Scene = {
  h: 170, bleed: 10, idle: true,
  stage: { fill: { radial: true, y: 0.3, r: 0.9, stops: ['#fbf8f1', '#f2ece0', '#e6ddcb'] }, draw: (w, h) => [glow(w / 2, h * 0.45, Math.max(w, h) * 0.5, '#ffffff', 0.7)] },
  draw(f) {
    const cx = f.w / 2;
    const gx = (f.v - 0.5) * 2;
    const gy = (f.v2 - 0.5) * 2;
    const mood = f.n % 3;
    const sway = f.still ? 0 : Math.sin(f.t * 2.2) * 3;
    const squish = 1 + f.over * 0.14;
    const eye = (x: number): Shape[] => mood === 1
      ? [path(`M${n2(x - 11)} 98q11-13 22 0`, { stroke: '#f4fbf7', sw: 5 })]
      : [
        circle(x, 96, 16, { fill: { radial: true, x: 0.4, y: 0.3, r: 0.8, stops: ['#ffffff', '#eef2f0', '#b9c6c0'] } }),
        circle(x + gx * 6, 96 + gy * 6, mood === 2 ? 10 : 8, { fill: { radial: true, x: 0.4, y: 0.35, stops: ['#2c3a34', '#070b09'] } }),
        circle(x + gx * 6 + 3, 92.5 + gy * 6, 2.6, { fill: '#ffffff' }),
        circle(x + gx * 6 - 2, 99 + gy * 6, 1.2, { fill: '#ffffff', o: 0.7 }),
      ];
    const ax = cx + sway + gx * 6;
    return [
      shade(cx, 160, 52 - f.over * 6, 8, 0.35, '#3b3020'),
      group([
        line(cx, 52, ax, 26, '#6d7b75', 3.5), line(cx - 0.8, 52, ax - 0.8, 26, '#c9d4cf', 1),
        ...ball(ax, 21, 8, ['#ff9b8a', '#e0412f', '#8a1a10']),
        rect(cx - 58, 54, 116, 98, 38, { fill: HEAD[2] }),
        rect(cx - 58, 48, 116, 98, 38, { fill: { radial: true, x: 0.35, y: 0.25, r: 0.85, stops: [[HEAD[0], 0], [HEAD[1], 0.55], [HEAD[2], 1]] } }),
        rect(cx - 56.5, 49.5, 113, 95, 36.5, { stroke: { down: true, stops: [['#ffffff', 0, 0.45], ['#ffffff', 0.3, 0], ['#000000', 1, 0.3]] }, sw: 1.5 }),
        shine(`M${cx - 44} 66Q${cx - 40} 54 ${cx - 20} 54H${cx + 6}Q${cx - 26} 60 ${cx - 40} 84Z`, 0.45),
        ...eye(cx - 25 + gx * 4), ...eye(cx + 25 + gx * 4),
        ...(mood === 1 ? [circle(cx - 42 + gx * 4, 116, 7, { fill: '#ff8fa0', o: 0.55 }), circle(cx + 42 + gx * 4, 116, 7, { fill: '#ff8fa0', o: 0.55 })] : []),
        mood === 2
          ? ellipse(cx + gx * 4, 126, 5, 6, { fill: '#0b1712', stroke: '#9fb8ad', sw: 1.5 })
          : path(`M${n2(cx - 10 + gx * 4)} 124q10 ${mood === 1 ? 10 : 6} 20 0`, { stroke: '#e8f2ed', sw: 3.5 }),
      ], { t: `${scaleAt(cx, 152, squish, 2 - squish)} ${turn(gx * 6, cx, 150)}` }),
    ];
  },
};

/** The letters of `f.text` on a deep green poster: the one nearest the point widens and turns coral while its neighbours
 *  narrow, and the word keeps its width. Each letter is pressed into the paper. For a playful heading. */
export const squash: Scene = {
  h: 110,
  stage: { fill: { radial: true, y: 0.4, r: 0.9, stops: ['#2a4a3b', '#1b3328', '#0f1f18'] }, dark: true, draw: (w, h) => [path(range(Math.round((w * h) / 70)).map((i) => disc(rand(i, 3) * w, rand(i, 4) * h, 0.7)).join(''), { fill: '#ffffff', o: 0.05 })] },
  draw(f) {
    const chars = [...f.text];
    const n = chars.length || 1;
    const at = f.v * (n - 1);
    // Rough glyph widths, so narrow letters get narrow cells; the scene cannot measure the font.
    const glyph = chars.map((ch) => (/[iljtfrI1.,' ]/.test(ch) ? 0.55 : /[mwMW]/.test(ch) ? 1.4 : 1));
    const weight = chars.map((_, i) => glyph[i] * (1 + 0.65 * f.press * Math.exp(-((i - at) ** 2) / 0.7)));
    const total = weight.reduce((a, b) => a + b, 0);
    const natural = glyph.reduce((a, b) => a + b, 0);
    const size = Math.min(64, (f.w * 0.9) / (natural * 0.64));
    const width = natural * size * 0.64;
    const base = 52 + size * 0.36;
    let x = (f.w - width) / 2;
    return chars.flatMap((ch, i) => {
      const cell = width * (weight[i] / total);
      const mid = x + cell / 2;
      x += cell;
      const sx = (weight[i] / glyph[i]) * (natural / total);
      const warm = clamp((weight[i] / glyph[i] - 1) / 0.5);
      const t = scaleAt(mid, base, sx, lerp(1, 0.94, clamp(sx - 1)));
      return [
        label(mid + 2, base + 3, size, ch, '#07120d', { t, o: 0.6 }),
        label(mid, base, size, ch, mix('#f3ead8', '#f2876a', warm), { t, spacing: -1 }),
      ];
    });
  },
};

const SLIDE = '#e7f3d6';
/** Plant cells stained on a glass slide. */
function cells(f: Frame): Shape[] {
  const cols = Math.ceil(f.w / 44) + 1;
  const all = range(cols * 5).map((i) => ({ i, r: Math.floor(i / cols), x: (i % cols) * 44 + (Math.floor(i / cols) % 2) * 22, y: 14 + Math.floor(i / cols) * 38 }));
  // One path per part, a row at a time for the walls: the light down a row falls the same on each cell.
  const nucleus = (dx: number, r: number) => all.map(({ i, x, y }) => disc(x - 6 + rand(i) * 12 + dx, y - 3 + rand(i, 2) * 6 + dx, r)).join('');
  return [
    ...range(5).map((r) => path(all.filter((c) => c.r === r).map((c) => box(c.x - 19, c.y - 16, 38, 32, 9)).join(''), { fill: { down: true, stops: ['#c9ef9f', '#8fcf5e', '#5e9e34'] }, stroke: '#3f7a22', sw: 2 })),
    path(nucleus(0, 5.5), { fill: '#7a4fdc' }), path(nucleus(-1.4, 2.6), { fill: '#b79cff' }),
    path(all.flatMap(({ i, x, y }) => range(3).map((j) => disc(x - 11 + rand(i, j + 3) * 22, y - 9 + rand(i, j + 6) * 18, 2))).join(''), { fill: '#2f7a18' }),
  ];
}
/** A brass-and-steel hand lens over a glass slide of plant cells: it follows the point, shows the cells under it at twice
 *  the size and casts its shadow on the slide. For looking closer at a diagram. */
export const magnifier: Scene = {
  // Room for the lens rim and handle when the lens is at the slide's edge: the phone draws only the box and its bleed.
  h: 180, bleed: 76,
  stage: { fill: { angle: 70, stops: ['#5a4030', '#3d2b20', '#2a1d15'] }, dark: true, draw: (w, h) => range(Math.ceil(h / 7)).map((i) => line(0, i * 7 + rand(i) * 3, w, i * 7 + rand(i, 2) * 3, i % 3 ? '#7a563c' : '#20150f', 1.5, { o: 0.35 })) },
  draw(f) {
    const x = f.v * f.w;
    const y = f.v2 * 180;
    const r = 44 * easeOut(clamp(f.press));
    const slide = box(0, 0, f.w, 180, 14);
    return [
      rect(3, 6, f.w, 180, 14, { fill: '#000000', o: 0.35 }),
      group([rect(0, 0, f.w, 180, 0, { fill: SLIDE }), ...cells(f), rect(0, 0, f.w, 180, 0, { fill: { angle: 60, stops: [['#ffffff', 0, 0.35], ['#ffffff', 0.4, 0], ['#ffffff', 1, 0.15]] } })], { clip: slide }),
      rect(0.75, 0.75, f.w - 1.5, 178.5, 13.5, { stroke: { angle: 60, stops: [['#ffffff', 0, 0.9], ['#ffffff', 0.5, 0.2], ['#ffffff', 1, 0.6]] }, sw: 1.5 }),
      ...(r < 1 ? [] : [
        group([
          ellipse(x + 10, y + 14, r * 1.05, r, { fill: '#1e3312', o: 0.25 }),
          line(x + r * 0.8 + 10, y + r * 0.8 + 14, x + r * 1.5 + 10, y + r * 1.5 + 14, '#1e3312', 14, { o: 0.25 }),
        ], { blur: 4, clip: slide }),
        line(x + r * 0.72, y + r * 0.72, x + r * 1.55, y + r * 1.55, WOOD[2], 13),
        line(x + r * 0.72, y + r * 0.72, x + r * 1.55, y + r * 1.55, WOOD[1], 10),
        line(x + r * 0.72 - 2, y + r * 0.72, x + r * 1.55 - 2, y + r * 1.55, WOOD[0], 3, { o: 0.7 }),
        group([rect(0, 0, f.w, 180, 0, { fill: SLIDE }), group(cells(f), { t: scaleAt(x, y, 2) })], { clip: box(x - r, y - r, 2 * r, 2 * r, r) }),
        circle(x, y, r, { fill: { radial: true, x: 0.3, y: 0.25, r: 0.9, stops: [['#ffffff', 0, 0.35], ['#ffffff', 0.5, 0], ['#bfe0ff', 1, 0.25]] } }),
        circle(x, y, r + 4, { stroke: brushed(STEEL, 50), sw: 8 }),
        circle(x, y, r + 8, { stroke: '#3a404c', sw: 1.2, o: 0.7 }),
        path(`M${n2(x - r * 0.62)} ${n2(y - r * 0.32)}A${n2(r * 0.7)} ${n2(r * 0.7)} 0 0 1 ${n2(x - r * 0.1)} ${n2(y - r * 0.68)}`, { stroke: '#ffffff', sw: 4, o: 0.65 }),
      ]),
    ];
  },
};

const CURSOR = 'M0 0L0 17L4.5 12.5L8 20L11 18.6L7.6 11.4L13.5 11.4Z';
const SWARM = ['#d8452f', '#e0a21a', '#2e8b8b', '#5b6bd6', '#c2417a', '#3f8f4f'];
/** Classmates' cursors wander a sheet of paper; when the point arrives they gather into an even ring around it and
 *  circle it together. For showing who else is here. */
export const swarm: Scene = {
  h: 180, idle: true,
  stage: { fill: { angle: 75, stops: ['#f7f2e7', '#ebe2cf'] }, draw: (w, h) => range(Math.ceil(h / 24)).map((i) => line(0, 12 + i * 24, w, 12 + i * 24, '#2c4a3e', 1, { o: 0.07 })) },
  draw(f) {
    const n = 14;
    // The ring stays inside the sheet.
    const px = clamp(f.v * f.w, 56, f.w - 56);
    const py = clamp(f.v2 * 180, 54, 126);
    const g = easeOut(clamp(f.press));
    const spin = f.still ? 0 : f.t * 40;
    const at = range(n).map((i): [number, number, number] => {
      const wx = rand(i) * (f.w - 30) + 10 + (f.still ? 0 : Math.sin(f.t * 0.9 + i) * 10);
      const wy = rand(i, 2) * 150 + 10 + (f.still ? 0 : Math.cos(f.t * 0.7 + i * 2) * 8);
      const a = ((i / n) * 360 + spin) * (Math.PI / 180);
      // Each cursor arrives a little after the one before, so the ring closes like a crowd, not a snap.
      const k = part(g, (i / n) * 0.3, (i / n) * 0.3 + 0.7);
      return [lerp(wx, px + Math.cos(a) * 46, k), lerp(wy, py + Math.sin(a) * 46, k), lerp(-20, (a * 180) / Math.PI - 135, k)];
    });
    return [
      group([circle(px, py + 4, 18, { fill: '#2c4a3e', o: 0.2 * g })], { blur: 3 }),
      group([
        rect(px - 17, py - 15, 34, 30, 12, { fill: round(HEAD) }),
        ...[-7, 7].flatMap((dx) => [circle(px + dx, py - 1, 5, { fill: '#ffffff' }), circle(px + dx + 1, py - 0.5, 2.6, { fill: '#0b1712' })]),
      ], { o: g, t: scaleAt(px, py, 0.6 + 0.4 * g) }),
      ...at.map(([x, y, face]) => path(CURSOR, { fill: '#2c3a30', o: 0.22, t: `translate(${n2(x + 2)} ${n2(y + 3)}) ${turn(face)}` })),
      ...at.map(([x, y, face], i) => path(CURSOR, { fill: SWARM[i % SWARM.length], stroke: '#ffffff', sw: 1.6, t: `translate(${n2(x)} ${n2(y)}) ${turn(face)}` })),
    ];
  },
};

/** A small photo print: sky, two ridges and a low sun, on white card with a caption line. */
function print(x: number, y: number, w: number, h: number, lifted: number): Shape[] {
  const ph = h - 18;
  return [
    rect(x + 1 + lifted * 3, y + 3 + lifted * 6, w, h, 3, { fill: '#3a2e1c', o: 0.18 + lifted * 0.1 }),
    rect(x, y, w, h, 3, { fill: '#fffdf8' }),
    group([
      rect(x + 4, y + 4, w - 8, ph - 4, 0, { fill: { down: true, stops: ['#cfe4dc', '#eef3e6'] } }),
      circle(x + w * 0.68, y + ph * 0.42, 6, { fill: '#e0874a' }),
      path(`M${x + 4} ${y + ph}L${x + w * 0.35} ${y + ph * 0.5}L${x + w * 0.55} ${y + ph * 0.78}L${x + w * 0.75} ${y + ph * 0.55}L${x + w - 4} ${y + ph}Z`, { fill: '#6f8f7d' }),
      path(`M${x + 4} ${y + ph}L${x + w * 0.2} ${y + ph * 0.75}L${x + w * 0.5} ${y + ph}Z`, { fill: '#4b6b5a' }),
    ], { clip: box(x + 4, y + 4, w - 8, ph - 4, 1) }),
    rect(x + 6, y + h - 10, w * 0.45, 3, 1.5, { fill: '#b9b0a0' }),
  ];
}
/** A photo print follows the point along a row; near the next evenly spaced place it snaps there and red guides show the
 *  equal gap. Each tap leaves a copy; the fourth clears the row. For laying things out evenly. */
export const snap: Scene = {
  h: 140,
  stage: { fill: { angle: 70, stops: ['#f6f1e5', '#ece3d0'] } },
  draw(f) {
    const cw = Math.min(64, (f.w - 36) / 4);
    const step = Math.max(cw + 12, (f.w - cw) / 3);
    // Two prints are laid out to start with, so the guides show as soon as the third comes near its place.
    const copies = (f.n + 2) % 4;
    const free = clamp(f.v * f.w - cw / 2, 0, f.w - cw);
    const slot = copies * step;
    const near = Math.abs(free - slot) < 22 && f.press > 0.5;
    const x = near ? slot : free;
    const red = '#e0533d';
    return [
      // The places still to fill.
      ...range(4 - copies).map((i) => rect((copies + i) * step + 1, 45, cw - 2, cw * 1.12 - 2, 4, { fill: '#ffffff', o: 0.35 })),
      ...range(4 - copies).map((i) => rect((copies + i) * step + 1, 45, cw - 2, cw * 1.12 - 2, 4, { stroke: '#b7a98c', sw: 1.4, dash: '5 4' })),
      ...range(copies).flatMap((i) => print(i * step, 44, cw, cw * 1.12, 0)),
      ...(near && copies > 0 ? [
        line(slot - step + cw, 28, slot, 28, red, 1.5),
        line(slot - step + cw, 23, slot - step + cw, 33, red, 1.5),
        line(slot, 23, slot, 33, red, 1.5),
        label(slot - step / 2 + cw / 2, 20, 10, `${Math.round(step - cw)} px`, red, { face: 'mono' }),
        line(slot + cw / 2, 6, slot + cw / 2, 134, red, 1, { dash: '4 4' }),
        line(0, 44, f.w, 44, red, 1, { dash: '4 4', o: 0.7 }),
      ] : []),
      group(print(x, 44, cw, cw * 1.12, 1 - hump(clamp(f.over)) * 0.3), { t: `${move(0, -6 * clamp(f.press))} ${turn(near ? 0 : f.vel * 0.02, x + cw / 2, 80)}` }),
    ];
  },
};

const FILM = ['#ffb3d9', '#c7a6ff', '#8fe7ff', '#b8ffe6', '#fff0b3'];
/** A pearly ring floats in the dark. The pointer tilts it and moves the light: a bright ridge runs round the top of its
 *  tube, the film's colours slide round it like on a soap bubble, and its underside falls into shade. */
export const iridescent: Scene = {
  h: 208,
  stage: { fill: { radial: true, y: 0.45, r: 0.85, stops: ['#1a2440', '#0b1020', '#04060c'] }, dark: true },
  draw(f) {
    const cx = f.w / 2;
    const cy = 100;
    const R = Math.min(62, f.w * 0.22);
    const tube = R * 0.46;
    const tilt = lerp(0.32, 0.72, f.v2);
    const spin = (f.v - 0.5) * 1.2;
    // The tube is a row of discs round the ring, back to front, in flat film colours; the light is laid over the whole.
    // The film colour follows depth (and the pointer), not the angle: discs that overlap at the same depth on either side
    // of the back or the front are then the same colour, so no seam shows where the two sides meet.
    const discs = range(64).map((i) => {
      const a = (i / 64) * Math.PI * 2 + spin;
      const depth = Math.sin(a);
      const at = (((depth + 1) * 0.75 + f.v * 0.6 + f.v2 * 0.4 + 1) * FILM.length) % FILM.length;
      const c = mix(FILM[Math.floor(at)], FILM[(Math.floor(at) + 1) % FILM.length], at % 1);
      return { depth, x: cx + Math.cos(a) * R, y: cy + depth * R * tilt, r: tube * (1 + depth * 0.06), c: mix(c, '#2a2f6b', 0.3 - depth * 0.15) };
    }).sort((p, q) => p.depth - q.depth);
    // Drops of the same film ride round the ring: the pointer sends them round, half in front of it and half behind.
    const drops = range(6).map((i) => {
      const a = (i / 6) * Math.PI * 2 + f.v * 5 + f.v2 * 1.5;
      const depth = Math.sin(a);
      return { depth, d: group(ball(cx + Math.cos(a) * R * 1.72, cy + depth * R * 1.72 * tilt, (4 + (i % 3) * 2) * (1 + depth * 0.3), ['#ffffff', FILM[i % FILM.length], '#4a4fa0'])) };
    });
    const body = discs.map((d) => `M${n2(d.x - d.r)} ${n2(d.y)}a${n2(d.r)} ${n2(d.r)} 0 1 0 ${n2(2 * d.r)} 0a${n2(d.r)} ${n2(d.r)} 0 1 0 ${n2(-2 * d.r)} 0Z`).join('');
    const toward = Math.atan2(f.v2 * 208 - cy, f.v * f.w - cx);
    const [sx, sy] = [cx + Math.cos(toward) * R, cy + Math.sin(toward) * R * tilt - tube * 0.45];
    return [
      // Soft lights kept inside the box, which is all the phone draws.
      glow(clamp(f.v * f.w, 90, f.w - 90), clamp(f.v2 * 208, 90, 118), 90, '#6f7dff', 0.25),
      shade(cx, cy + R * tilt + tube + 34, R * 1.4, 10, 0.5),
      glow(cx, cy, Math.min(R * 2.4, cy, cx), '#b48cff', 0.3),
      ...drops.filter((d) => d.depth <= 0).map((d) => d.d),
      ...discs.map((d) => circle(d.x, d.y, d.r, { fill: d.c })),
      group([
        group([
          ellipse(cx, cy + tube * 0.62, R, R * tilt, { stroke: '#0a0f2a', sw: tube * 0.9, o: 0.6 }),
          ellipse(cx, cy - tube * 0.5, R, R * tilt, { stroke: '#ffffff', sw: tube * 0.45, o: 0.55 }),
          circle(sx, sy, tube * 0.7, { fill: '#ffffff', o: 0.9 }),
        ], { blur: 7 }),
        rect(cx - R - tube, cy - R - tube, 2 * (R + tube), 2 * (R + tube), 0, { fill: { angle: 30 + f.v * 60, stops: [['#ff8fd0', 0, 0.25], ['#8fe7ff', 0.35, 0], ['#c7a6ff', 0.65, 0.25], ['#b8ffe6', 1, 0]] } }),
      ], { clip: body }),
      ...drops.filter((d) => d.depth > 0).map((d) => d.d),
    ];
  },
};

/** A hanging sheet of silk in broad folds, lit by coloured lights that drift behind it; the pointer lifts a fold and
 *  pulls the lights along. Each fold is shaded by how it faces the light, with a narrow sheen on its crest. */
export const silk: Scene = {
  h: 208, idle: true,
  stage: { fill: '#05060a', dark: true },
  draw(f) {
    const t = f.still ? 0 : f.t;
    const H = 208;
    const dx = (f.v - 0.5) * f.w;
    const lights: [number, string][] = [
      [f.w * (0.22 + 0.1 * Math.sin(t * 0.5)) + dx * 0.3, '#ff4fae'],
      [f.w * (0.75 + 0.1 * Math.cos(t * 0.4)) + dx * 0.2, '#4f86ff'],
      [f.w * 0.5 + dx * 0.5, '#33e0c4'],
    ];
    const px = f.w / 2 + dx;
    // The slope across the cloth: three broad waves and the fold the pointer lifts.
    const slope = (x: number) => {
      const g = (x - px) / 60;
      return 0.8 * Math.cos(x * 0.045 + t * 0.4) + 0.5 * Math.cos(x * 0.1 - t * 0.3 + 1)
        - (f.v2 - 0.2) * 60 * f.press * (2 * g / 60) * Math.exp(-g * g);
    };
    // The cloth is one smooth run of colour across, a little wider than the box so its sway never bares an edge.
    const [x0, cw] = [-16, f.w + 32];
    const stops = range(49).map((j): [string, number] => {
      const x = x0 + (j / 48) * cw;
      const s = slope(x);
      // Light from the upper left: a fold facing it is lit, one turned away falls into shadow.
      const lit = clamp(0.5 - s * 0.6);
      const sheen = Math.max(0, 1 - Math.abs(s + 0.5) * 5) ** 2;
      const near = lights.map(([lx]) => Math.exp(-(((x - lx) / 110) ** 2)));
      const sum = near[0] + near[1] + near[2] || 1;
      const tint = mix(mix(lights[0][1], lights[1][1], near[1] / (near[0] + near[1] || 1)), lights[2][1], near[2] / sum);
      return [mix(mix('#14111f', tint, 0.14 + lit * (0.34 + 0.5 * Math.min(1, sum))), '#ffffff', sheen * 0.5), n2(j / 48)];
    });
    // It sways: eight slabs, each slanted so that it meets the next.
    const sway = (y: number) => 12 * Math.sin(y * 0.018 + t * 0.5);
    const slab = H / 8;
    return [group([
      ...range(8).map((m) => {
        const y = m * slab;
        const lean = (sway(y + slab) - sway(y)) / slab;
        return rect(x0, y - 0.5, cw, slab + 1, 0, { fill: { stops }, t: `matrix(1 0 ${lean.toFixed(4)} 1 ${n2(sway(y) - lean * y)} 0)` });
      }),
      rect(0, 0, f.w, H, 0, { fill: { down: true, stops: [['#05060a', 0, 0.7], ['#05060a', 0.3, 0], ['#05060a', 0.75, 0], ['#05060a', 1, 0.8]] } }),
    ], { clip: box(0, 0, f.w, H, 16) })];
  },
};

/** The sky's colours at day, sunset and night: top, horizon. */
const SKY: [string, string][] = [['#4fa8ec', '#d9f0ff'], ['#5b4a9e', '#ffab6b'], ['#060a24', '#28305e']];
const at3 = (k: number, pick: (i: number) => string) => k < 0.5 ? mix(pick(0), pick(1), k * 2) : mix(pick(1), pick(2), k * 2 - 1);
/** A valley with a lake from day through sunset to night, `v` 0 to 1: the sun sinks behind the ridges, the haze warms, the
 *  stars and a moon come out and the lake mirrors it all. For scrubbing through time. */
export const valley: Scene = {
  h: 256,
  draw(f) {
    const k = clamp(f.v);
    const w = f.w;
    const H = 256;
    const sun = lerp(56, 190, part(k, 0, 0.62));
    const night = part(k, 0.55, 1);
    const ridge = (y: number, amp: number, seed: number, fill: string): Shape =>
      // A ridge line from a few waves of different lengths, so it reads as rock, not as a pattern.
      path(`M0 ${H}${range(41).map((i) => { const u = i / 40; return `L${n2(w * u)} ${n2(y - amp * (0.55 + 0.3 * Math.sin(u * 7 + seed) + 0.15 * Math.sin(u * 19 + seed * 3) + 0.08 * Math.abs(Math.sin(u * 43 + seed))))}`; }).join('')}L${w} ${H}Z`, { fill });
    const sky: Paint = { down: true, stops: [at3(k, (i) => SKY[i][0]), at3(k, (i) => SKY[i][1])] };
    return [group([
      rect(0, 0, w, H, 0, { fill: sky }),
      ...range(60).map((i) => circle(rand(i, 2) * w, rand(i, 3) * 120, 0.6 + rand(i, 4) * 1.1, { fill: '#ffffff', o: night * (0.4 + rand(i, 5) * 0.6) })),
      glow(w * 0.78, 52, 50, '#c9d6ff', 0.5 * night), circle(w * 0.78, 52, 11, { fill: '#f1f3ff', o: night }), circle(w * 0.78 + 4, 49, 9, { fill: at3(k, (i) => SKY[i][0]), o: night }),
      glow(w * 0.32, sun, 110, at3(k, (i) => ['#fff7cf', '#ff8a3d', '#ff8a3d'][i]), 0.7 * (1 - night)),
      circle(w * 0.32, sun, 18, { fill: at3(k, (i) => ['#fffbe6', '#ffb25a', '#ff7a3d'][i]) }),
      ridge(150, 64, 1, at3(k, (i) => ['#9cc3d8', '#b07fa0', '#2a2d58'][i])),
      ridge(170, 50, 2, at3(k, (i) => ['#6f9e86', '#7a4e78', '#1b1d40'][i])),
      ridge(186, 34, 3, at3(k, (i) => ['#47785d', '#4e2f55', '#10112a'][i])),
      rect(0, 196, w, 60, 0, { fill: { down: true, stops: [at3(k, (i) => SKY[i][1]), at3(k, (i) => SKY[i][0])] } }),
      ...range(9).map((i) => line(w * (0.18 + rand(i) * 0.3), 204 + i * 5, w * (0.3 + rand(i) * 0.3), 204 + i * 5, at3(k, (j) => ['#fffbe6', '#ffb25a', '#c9d6ff'][j]), 1.5, { o: 0.5 - i * 0.04 })),
      rect(0, 0, w, H, 0, { fill: { down: true, stops: [['#ffffff', 0, 0], ['#ffffff', 0.7, 0.12 * (1 - night)], ['#ffffff', 0.76, 0]] } }),
    ], { clip: box(0, 0, w, H, 16) })];
  },
};

/** One classmate's cursor with their name on a tag beside it; `down` presses it a little, as in a click or a drag. */
function mate(x: number, y: number, name: string, color: string, down: number): Shape[] {
  const tw = name.length * 7 + 14;
  return [group([
    path(CURSOR, { fill: '#000000', o: 0.25, t: `${move(1.5, 2.5)}` }),
    path(CURSOR, { fill: color, stroke: '#ffffff', sw: 1.6 }),
    rect(13, 16, tw, 18, 9, { fill: color }),
    label(13 + tw / 2, 29, 11, name, '#ffffff', { face: 'mono' }),
  ], { t: `${move(x, y)} ${scaleAt(0, 0, 1 - down * 0.12)}` })];
}

/** Three classmates make a card together: one drags out the frame, one brings in the heading, one colours the button;
 *  then the card is done and their cursors rest round it. `text` is the heading. For group work and shared drafts. */
export const together: Scene & { ms: number } = {
  h: 220, ms: 3600, sound: 'pop',
  stage: {
    fill: '#eef0f4',
    draw: (w, h) => dotGrid(w, h, 16, 0.9, '#a9b0bf'),
  },
  draw(f) {
    const v = f.v === 0 ? 1 : f.v;
    const cx = f.w / 2;
    const half = Math.max(60, Math.min(116, f.w / 2 - 44));
    const [x0, y0, x1, y1] = [cx - half, 30, cx + half, 178];
    const heading = f.text || 'Lab report';
    // Who does what, and when.
    const drag = easeInOut(part(v, 0.04, 0.3));
    const bring = easeInOut(part(v, 0.32, 0.54));
    const type = part(v, 0.5, 0.64);
    const click = part(v, 0.58, 0.66);
    const paint = easeOut(part(v, 0.66, 0.8));
    const done = part(v, 0.8, 1);
    const park = easeInOut(done);
    const fx = lerp(x0, x1, drag);
    const fy = lerp(y0, y1, drag);
    const framed = v >= 0.3;
    const [hx, hy] = [lerp(x0 + 40, x0 + 18, bring), lerp(212, y0 + 36, bring)];
    const [bx, by, bw, bh] = [x0 + 18, y1 - 46, 104, 30];
    const card = scaleAt(cx, (y0 + y1) / 2, 1 + hump(done) * 0.03 - f.press * 0.02);
    // Each cursor goes from where its job ends to its resting place by the card.
    const a = [lerp(fx, x1 - 6, park), lerp(fy, y1 + 4, park)];
    const b = v < 0.32 ? [lerp(f.w - 84, hx + 60, easeInOut(part(v, 0.1, 0.32))), lerp(120, hy - 14, easeInOut(part(v, 0.1, 0.32)))] : [lerp(hx + 60, x1 - 40, park), lerp(hy - 14, y0 + 16, park)];
    const c = v < 0.58 ? [lerp(16, bx + bw / 2, easeInOut(part(v, 0.2, 0.58))), lerp(120, by + bh / 2, easeInOut(part(v, 0.2, 0.58)))] : [lerp(bx + bw / 2 + paint * 30, bx + bw + 10, park), lerp(by + bh / 2, by + bh + 2, park)];
    const sel = '#4a7cf0';
    return [
      // The frame while it is being dragged: a dashed selection with handles.
      ...(drag > 0 && !framed ? [
        rect(Math.min(x0, fx), Math.min(y0, fy), Math.abs(fx - x0), Math.abs(fy - y0), 4, { fill: '#4a7cf0', o: 0.08, stroke: sel, sw: 1.5, dash: '5 4' }),
        ...[[x0, y0], [fx, y0], [x0, fy], [fx, fy]].map(([x, y]) => rect(x - 3.5, y - 3.5, 7, 7, 1.5, { fill: '#ffffff', stroke: sel, sw: 1.5 })),
      ] : []),
      ...(framed ? [group([
        rect(x0 + 2, y0 + 8, x1 - x0, y1 - y0, 14, { fill: '#1d2433', o: 0.12 }),
        rect(x0, y0, x1 - x0, y1 - y0, 14, { fill: { down: true, stops: ['#ffffff', '#f7f8fb'] }, stroke: '#d5dae4', sw: 1 }),
        // The heading block, dragged in.
        label(hx, hy, 19, heading, '#1d2433', { anchor: 'start', spacing: -0.3 }),
        // Two lines of body, typed in.
        rect(x0 + 18, y0 + 52, (x1 - x0 - 36) * part(type, 0, 0.6), 7, 3.5, { fill: '#c9cfdb' }),
        rect(x0 + 18, y0 + 66, (x1 - x0 - 70) * part(type, 0.4, 1), 7, 3.5, { fill: '#c9cfdb' }),
        // The button: grey, then a click, then the colour runs across it.
        group([
          rect(bx, by, bw, bh, 15, { fill: '#e3e7ee' }),
          rect(bx, by, bw * paint, bh, 15, { fill: { down: true, stops: ['#3aa58c', '#2a8571'] } }),
          label(bx + bw / 2, by + 20, 13, 'Share', paint > 0.5 ? '#ffffff' : '#7b8496', { face: 'mono' }),
        ], { t: scaleAt(bx + bw / 2, by + bh / 2, 1 - hump(click) * 0.06) }),
      ], { t: card })] : []),
      ...(done > 0 && done < 1 ? [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y], i) =>
        path(star(x, y, 4, 8 * hump(part(done, i * 0.08, 0.6 + i * 0.08)) + 0.01, 2.2 * hump(part(done, i * 0.08, 0.6 + i * 0.08)) + 0.01), { fill: '#ffcf4a' })) : []),
      ...mate(a[0], a[1], 'Mia', '#d8452f', drag > 0 && drag < 1 ? 1 : 0),
      ...mate(b[0], b[1], 'Leo', '#5b6bd6', bring > 0 && bring < 1 ? 1 : 0),
      ...mate(c[0], c[1], 'Ava', '#2e8b6b', hump(click)),
    ];
  },
};

