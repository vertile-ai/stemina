// Button scenes, for the motion buttons on both platforms (../web/motion/ActionButton.tsx, PressButton.tsx and their phone
// twins). Each draws a whole button as an object with its own material and place (`stage`), on a 280 × 180 board, so the
// component around it is only a real button. A frame carries `press` (finger down), `v` the button's own progress and
// `text` its words; what `v`, `v2` and `n` mean is said per scene. Materials keep their colours in every look.
import { BRASS, brushed, confetti, glow, GOLD, lit, ripple, round, shade, shine, slab, STEEL, type Tone } from './material';
import { arc, box, circle, clamp, dotGrid, easeBack, easeInOut, easeOut, ellipse, group, hump, label, lerp, line, mix, move, n2, part, path, polar, rand, range, rays, rect, scaleAt, star, tick, turn, type Paint, type Scene, type Shape } from './scene';

/** A box on the board: x, y, width, height. */
export type Box = [number, number, number, number];
export interface ButtonLook extends Scene {
  w: number;
  h: number;
  /** Length of the finishing moment in ms. */
  ms?: number;
  /** Where the drawn button is: only this box takes the finger, the board around it does not. */
  hit: Box;
  /** The drawn button is a pill, so its focus ring is one too. */
  pill?: boolean;
}
/** Where `hit` lies over the drawn board, as an absolutely placed style (web and phone). */
export const spot = ([x, y, w, h]: Box, look: { w: number; h: number }) => ({
  position: 'absolute' as const,
  left: `${(x / look.w) * 100}%` as const, top: `${(y / look.h) * 100}%` as const,
  width: `${(w / look.w) * 100}%` as const, height: `${(h / look.h) * 100}%` as const,
});
const W = 280;
const H = 180;
const CX = W / 2;
const CY = H / 2;
const board = { w: W, h: H, bleed: 40 } as const;
const pill = (x: number, y: number, w: number, h: number) => box(x, y, w, h, h / 2);
/** A box with its own radius at each corner: top left, top right, bottom right, bottom left. */
const corners = (x: number, y: number, w: number, h: number, [a, b, c, d]: number[]) =>
  `M${n2(x + a)} ${n2(y)}H${n2(x + w - b)}Q${n2(x + w)} ${n2(y)} ${n2(x + w)} ${n2(y + b)}V${n2(y + h - c)}Q${n2(x + w)} ${n2(y + h)} ${n2(x + w - c)} ${n2(y + h)}`
  + `H${n2(x + d)}Q${n2(x)} ${n2(y + h)} ${n2(x)} ${n2(y + h - d)}V${n2(y + a)}Q${n2(x)} ${n2(y)} ${n2(x + a)} ${n2(y)}Z`;
/** Small stars scattered over a dark stage. */
const sky = (w: number, h: number, n: number, color = '#ffffff'): Shape[] =>
  range(n).map((i) => circle(rand(i, 7) * w, rand(i, 8) * h, 0.6 + rand(i, 9) * 1.2, { fill: color, o: 0.25 + rand(i, 3) * 0.5 }));
/** A gloss along the top of a pill. */
const topGloss = (x: number, y: number, w: number, h: number, o = 0.5) => shine(pill(x + h * 0.3, y + 3, w - h * 0.6, h * 0.42), o);

/** Short lines thrown off every side of a button that has just landed. Full width of the button, `v` 0 to 1; nothing at
 *  rest. Laid over AnswerButton. */
export const answerRays: Scene = {
  h: 56, bleed: 28,
  draw(f) {
    const k = f.v;
    if (k <= 0 || k >= 1) return [];
    const out = 5 + easeOut(k) * 13;
    const len = 3 + 9 * (1 - k);
    const look = { o: 1 - k * k };
    return [
      ...[0.12, 0.31, 0.5, 0.69, 0.88].flatMap((p) => {
        const x = p * f.w;
        const lean = (p - 0.5) * 0.6;
        return [line(x, -out, x + lean * len, -out - len, f.c.success, 3.4, look), line(x, 56 + out, x + lean * len, 56 + out + len, f.c.success, 3.4, look)];
      }),
      line(-out, 28, -out - len, 28, f.c.success, 3.4, look),
      line(f.w + out, 28, f.w + out + len, 28, f.c.success, 3.4, look),
    ];
  },
};

// ---- Held: the fill is `v` (0 to 1 while held), the landing `v2` (0 to 1 once done). ----

/** A paper plane in its folded facets, nose to the right, about 50 px long. */
const planeFacets = (t: string, o = 1): Shape => group([
  path('M26-4L-22-15L-4 2Z', { fill: { angle: 70, stops: ['#ffffff', '#e4ebff'] } }),
  path('M26-4L-4 2L-13 17Z', { fill: { angle: 70, stops: ['#c6d4ff', '#8fa6f6'] } }),
  path('M26-4L-4 2L-1 9Z', { fill: '#6c7fd8' }),
], { t, o });
/** Hold to launch: light fills the dark capsule and the percent counts up; at the top a paper plane unfolds and flies off
 *  towards you, and the capsule reads sent. */
export const launch: ButtonLook = {
  ...board, bleed: 70, ms: 1100, sound: 'whoosh', hit: [30, 58, 220, 64], pill: true,
  stage: { fill: { radial: true, x: 0.5, y: 0.45, r: 0.85, stops: ['#2c2850', '#14141f', '#07070c'] }, dark: true, draw: (w, h) => sky(w, h, 26, '#c9c6ff') },
  draw(f) {
    const k = clamp(f.v);
    const fly = f.v2;
    const fl = easeOut(part(fly, 0, 0.25));
    const [x, y, w, h] = [30, 58, 220, 64];
    const sink = f.press * 2;
    const inner = box(x + 2.5, y + 2.5 + sink, w - 5, h - 5, h / 2 - 2.5);
    const flash = hump(part(fly, 0, 0.35));
    const sent = fly > 0.45;
    const busy = k > 0.01 && !sent;
    // The plane unfolds out of its icon, then swoops past you, up and to the right, growing as it comes.
    const go = part(fly, 0.22, 0.85) ** 2;
    const [px, py] = [lerp(lerp(x + 40, CX - 30, fl), W + 120, go), lerp(lerp(y + h / 2 + sink, y - 6, fl), -110, go)];
    const size = 0.5 + 1.3 * easeOut(part(fly, 0, 0.25)) + 3 * go;
    return [
      shade(CX, y + h + 16, 124, 13, 0.7),
      glow(CX, y + h / 2, 170, '#7b6bff', 0.18 + 0.3 * k + 0.4 * flash),
      path(pill(x, y + sink, w, h), { fill: { angle: 10, stops: ['#5a98ff', '#b9a0ff', '#ffd9a0'] } }),
      path(inner, { fill: { down: true, stops: ['#2a2b40', '#11111b', '#191928'] } }),
      group([
        rect(x, y, w * k, h + 8, 0, { fill: { stops: [['#2f5bff', 0, 0.1], ['#6e63ff', 0.75, 0.5], ['#d2b0ff', 1, 0.85]] } }),
        rect(x + w * k - 2.5, y, 2.5, h + 8, 0, { fill: '#ffffff', o: busy ? 0.9 : 0 }),
        glow(x + w * k, y + h / 2 + sink, 40, '#c7b6ff', busy ? 0.7 : 0),
      ], { clip: inner }),
      path(pill(x + 1, y + 1 + sink, w - 2, h - 2), { stroke: { down: true, stops: [['#ffffff', 0, 0.5], ['#ffffff', 0.5, 0], ['#ffffff', 1, 0.15]] }, sw: 1.2 }),
      topGloss(x, y + sink, w, h, 0.12),
      ...(sent
        ? [tick(x + 74, y + h / 2 + sink, 20, '#9effd8', part(fly, 0.45, 0.8)), label(x + 128, y + h / 2 + 6 + sink, 18, f.text, '#ffffff', { o: part(fly, 0.45, 0.7) })]
        : [
          label(busy ? CX + 14 : x + 124, y + h / 2 + 6 + sink, busy ? 20 : 18, busy ? `${Math.round(k * 100)} %` : f.text, '#ffffff', busy ? { face: 'mono' } : {}),
        ]),
      // The dotted path it flew, then the plane: an icon in the capsule, a folded plane once it flies.
      path(`M${x + 40} ${y + h / 2 + sink}Q${CX - 40} ${y - 10} ${n2(px)} ${n2(py)}`, { stroke: '#d9d4ff', sw: 2, dash: '2 7', o: fly > 0 ? 0.8 * (1 - part(fly, 0.6, 1)) : 0 }),
      group([planeFacets(`${move(px + 6, py + 14)} ${turn(-22 - k * 14 + fl * 8)} scale(${n2(size)})`, 0.35)], { blur: 3 + go * 6 }),
      planeFacets(`${move(px, py)} ${turn(-22 - k * 14 + fl * 8)} scale(${n2(size)})`, fly >= 1 ? 0 : 1),
    ];
  },
};

const ENERGY = ['#3fe0ff', '#b44dff', '#ff5fa2', '#ffc46b'];
/** Hold to charge: coloured energy pours in from the left behind frosted glass and the percent follows; full, it shivers,
 *  draws in, and lets go with a tick and a spark. */
export const charge: ButtonLook = {
  ...board, ms: 900, sound: 'zap', hit: [28, 56, 224, 68], pill: true,
  stage: {
    fill: { radial: true, x: 0.5, y: 0.5, r: 0.9, stops: ['#131420', '#0a0a12', '#050508'] }, dark: true,
    draw: (w, h) => [glow(w * 0.2, h * 0.3, 140, '#2a6bff', 0.25), glow(w * 0.85, h * 0.75, 150, '#ff5f8a', 0.2)],
  },
  draw(f) {
    const k = clamp(f.v);
    const land = f.v2;
    const done = land > 0;
    const shiver = f.still || done ? 0 : part(k, 0.8, 1) * Math.sin(f.t * 70) * 1.4;
    const squeeze = 1 - hump(part(land, 0, 0.35)) * 0.05;
    const [x, y, w, h] = [28, 56, 224, 68];
    const sink = f.press * 3;
    const inner = box(x + 3, y + 3 + sink, w - 6, h - 6, h / 2 - 3);
    const fill = done ? 1 : k;
    const [sx, sy] = polar(x + w - 20, y + 10, 70 * easeOut(part(land, 0.2, 0.8)), 45);
    return [
      shade(CX, y + h + 14, 120, 12, 0.8),
      glow(CX, y + h / 2, 160, ENERGY[1], 0.12 + 0.3 * fill),
      group([
        path(pill(x, y + sink, w, h), { fill: { angle: 20, stops: ['#5b6a8a', '#2b2f45', '#6b4b72', '#b48a5a'] } }),
        path(inner, { fill: { down: true, stops: ['#232637', '#141622', '#1c1e2c'] } }),
        group([
          rect(x - 20, y, (w + 20) * fill + 20, h + 10, 0, { fill: { stops: ENERGY } }),
          // The leading edge burns brighter.
          group([ellipse(x + w * fill, y + h / 2 + sink, 14, h * 0.55, { fill: '#ffffff', o: done ? 0 : 0.8 })], { blur: 6 }),
          // Frosted glass over the energy: soft bands and a pale haze.
          rect(x, y, w, h + 10, 0, { fill: { down: true, stops: [['#ffffff', 0, 0.28], ['#ffffff', 0.45, 0.04], ['#000000', 1, 0.25]] } }),
          ...range(9).map((i) => line(x + 20 + i * 24, y, x + 6 + i * 24, y + h + 8, '#ffffff', 5, { o: 0.05 })),
        ], { clip: inner }),
        path(pill(x + 1.5, y + 1.5 + sink, w - 3, h - 3), { stroke: { down: true, stops: [['#ffffff', 0, 0.55], ['#ffffff', 0.5, 0.05], ['#ffffff', 1, 0.25]] }, sw: 1.4 }),
        // A spark runs along the rim while it charges.
        ...(k > 0 && !done ? [glow(x + 34 + (w - 68) * ((f.t * 0.9) % 1), y + 2 + sink, 12, '#ffffff', 0.9)] : []),
        done
          ? group([tick(CX - 44, y + h / 2 + sink, 20, '#ffffff', part(land, 0.25, 0.7)), label(CX + 12, y + h / 2 + 6 + sink, 19, f.text, '#ffffff')], { o: part(land, 0.2, 0.45) })
          : label(CX, y + h / 2 + 7 + sink, k > 0.005 ? 22 : 18, k > 0.005 ? `${Math.round(k * 100)} %` : f.text, '#ffffff', k > 0.005 ? { face: 'mono' } : {}),
      ], { t: `${move(shiver, 0)} ${scaleAt(CX, y + h / 2, squeeze)}` }),
      line(x + w - 20, y + 10, sx, sy, '#e8c8ff', 1.5, { o: done ? 1 - part(land, 0.6, 1) : 0 }),
      glow(sx, sy, 10, '#ffffff', done ? 1 - part(land, 0.7, 1) : 0),
      ...rays(CX, y + h / 2, 70, part(land, 0.1, 0.6), '#ffd9a8', 14, 2),
    ];
  },
};

/** Hold the enamel seal: a red ring runs round it with the percent in the middle; full, it is stamped green with a tick
 *  and the week's tally beside it goes up by one. `n` is the tally before this one (of 4). */
export const ring: ButtonLook = {
  ...board, ms: 800, sound: 'thud', hit: [18, 36, 232, 108],
  stage: { fill: { angle: 80, stops: ['#fbf7ee', '#efe7d6'] }, draw: (w, h) => range(Math.ceil(h / 18)).map((i) => line(0, i * 18 + 9, w, i * 18 + 9, '#d9ccb2', 1, { o: 0.5 })) },
  draw(f) {
    const k = clamp(f.v);
    const land = f.v2;
    const done = land > 0;
    const [x, y, r] = [196, 90, 54];
    const stamp = hump(part(land, 0, 0.4));
    const sink = f.press * 3 - stamp * 2;
    const before = Math.max(0, Math.min(3, f.n || 3));
    const count = done ? before + 1 : before;
    const enamel: Tone = done ? ['#4c8a6c', '#1f4d3b', '#0f2a20'] : ['#f3f4ee', '#cfd5c8', '#97a091'];
    return [
      // The week's tally on a card at the left.
      shade(68, 140, 56, 8, 0.25, '#6b5330'),
      ...slab(18, 44, 100, 92, 12, ['#ffffff', '#fffdf6', '#d8ccb2'], 4),
      label(30, 92, 34, String(count), '#1b2a24', { anchor: 'start', face: 'mono', t: scaleAt(44, 80, 1 + hump(part(land, 0.3, 0.7)) * 0.25) }),
      label(56, 92, 16, '/ 4', '#7b7464', { anchor: 'start', face: 'mono' }),
      ...range(4).flatMap((i) => {
        const on = i < count;
        const cx = 34 + i * 23;
        return [rect(cx - 9, 104, 18, 18, 5, { fill: on ? (i === before && done ? '#1f4d3b' : '#3d4a42') : '#ebe4d4' }), ...(on ? [tick(cx, 113, 9, '#f6f1e2', i === before && done ? part(land, 0.4, 0.8) : 1)] : [])];
      }),
      // The seal: a ceramic disc in a rim, ringed by its progress.
      shade(x, y + r + 12, r * 0.95, 9, 0.35, '#5a4320'),
      circle(x, y, r + 12, { fill: '#e6ddca' }),
      circle(x, y, r + 12, { stroke: { down: true, stops: [['#ffffff', 0, 0.9], ['#000000', 1, 0.1]] }, sw: 1.5 }),
      path(arc(x, y, r + 6, 0, (done ? 1 : k) * 360), { stroke: done ? '#2f7a57' : '#d8352a', sw: 5, o: k > 0.01 || done ? 1 : 0 }),
      group([
        circle(x, y + 5, r - 2, { fill: enamel[2] }),
        circle(x, y + sink, r - 2, { fill: round(enamel) }),
        circle(x, y + sink, r - 7, { stroke: done ? '#f6e7b8' : '#ffffff', sw: 1.5, o: done ? 0.6 : 0.7, dash: done ? '3 4' : undefined }),
        ellipse(x - 18, y - 26 + sink, 18, 7, { fill: '#ffffff', o: 0.45, t: turn(-28, x - 18, y - 26) }),
        done
          ? tick(x, y - 4 + sink, 40, '#f6efd8', part(land, 0.1, 0.5))
          : label(x, y + 5 + sink, k > 0.01 ? 26 : 18, k > 0.01 ? String(Math.round(k * 100)) : f.text, '#2c3a31', k > 0.01 ? { face: 'mono' } : {}),
        label(x, y + 26 + sink, 10, done ? f.text.toUpperCase() : k > 0.01 ? '%' : '', done ? '#f6efd8' : '#55605a', { spacing: 1.5, face: 'mono' }),
      ], { t: scaleAt(x, y + r, 1 + stamp * 0.06, 1 - stamp * 0.08) }),
      ripple(x, y, r, r + 40, part(land, 0.05, 0.6), '#2f7a57', 4),
    ];
  },
};

// ---- Tapped. ----

/** A latex balloon that swells with each tap, its shine stretching over the bigger surface, and pops into torn rubber and
 *  confetti. `v` how full (0, 1/3, 2/3 on a springy fill), `v2` the pop; after it a small pill reads `text`. */
export const balloon: ButtonLook = {
  ...board, bleed: 60, ms: 1100, sound: 'pop', idle: true, hit: [56, 46, 168, 66], pill: true,
  stage: { fill: { radial: true, x: 0.5, y: 0.4, r: 0.85, stops: ['#fff6f4', '#ffdfe1', '#f9bcc6'] } },
  draw(f) {
    const pop = f.v2;
    const k = Math.max(0, f.v);
    const latex: Tone = ['#ff8aa5', '#f2194f', '#a3002e'];
    if (pop > 0) {
      const b = easeOut(pop);
      return [
        circle(CX, 78, 40 + 120 * b, { fill: '#ffffff', o: 0.7 * (1 - part(pop, 0, 0.25)) }),
        ...range(9).map((i) => {
          const a = i * 40 + rand(i, 3) * 20;
          const [x, y] = polar(CX, 78, 20 + b * (70 + rand(i) * 40), a);
          const s = 8 + rand(i, 2) * 8;
          return path(`M${-s} 0Q0 ${-s * 0.9} ${s} 0Q0 ${-s * 0.3} ${-s} 0Z`, { fill: latex[i % 3 === 0 ? 2 : 1], t: `${move(x, y + pop * pop * 50)} ${turn(a + pop * 300)}`, o: 1 - part(pop, 0.55, 0.85) });
        }),
        ...confetti(CX, 78, pop, 140, 46),
        group([
          shade(CX, 126, 70, 8, 0.3, '#7a1030'),
          ...slab(CX - 72, 92, 144, 44, 22, ['#4a4d59', '#24262e', '#0d0e13'], 4),
          tick(CX - 42, 114, 15, '#7dffc4', part(pop, 0.45, 0.8)), label(CX + 10, 120, 17, f.text, '#ffffff'),
        ], { o: part(pop, 0.3, 0.45), t: scaleAt(CX, 114, easeBack(part(pop, 0.3, 0.7))) }),
      ];
    }
    const tense = f.still ? 0 : part(k, 0.55, 0.75) * Math.sin(f.t * 55) * 0.9;
    const rx = lerp(74, 120, k) * (1 + f.press * 0.05) + tense;
    const ry = lerp(26, 50, k) * (1 - f.press * 0.07);
    const cy = 82 - k * 10;
    const sway = f.still ? 0 : Math.sin(f.t * 2.2) * 4;
    return [
      shade(CX, 170, rx * 0.8, 7, 0.22, '#9a1238'),
      path(`M${CX} ${n2(cy + ry + 6)}q-7 14 ${n2(2 + sway * 0.5)} 26t${n2(-3 + sway)} 30`, { stroke: '#c9455e', sw: 1.6 }),
      path(`M${CX - 6} ${n2(cy + ry + 7)}l6 -9 6 9q-6 3 -12 0z`, { fill: latex[2] }),
      rect(CX - rx, cy - ry, rx * 2, ry * 2, ry, { fill: { radial: true, x: 0.36, y: 0.24, r: 0.9, stops: [[latex[0], 0], [latex[1], 0.45], [latex[2], 1]] } }),
      // The shine stretches and drifts out with the surface as it fills.
      ellipse(CX - rx * 0.52, cy - ry * 0.48, rx * 0.26, ry * 0.18, { fill: '#ffffff', o: 0.7, t: turn(-8, CX - rx * 0.52, cy - ry * 0.48) }),
      circle(CX - rx * 0.2, cy - ry * 0.6, 2.5 + k * 2, { fill: '#ffffff', o: 0.8 }),
      path(`M${n2(CX + rx * 0.72)} ${n2(cy - ry * 0.2)}Q${n2(CX + rx * 0.82)} ${n2(cy + ry * 0.2)} ${n2(CX + rx * 0.62)} ${n2(cy + ry * 0.55)}`, { stroke: '#ffffff', sw: 2, o: 0.25 }),
      label(CX, cy + 7 + k * 2, lerp(18, 26, k), f.text, '#ffffff'),
    ];
  },
};

/** A shredder: the draft sits in its slot; pressed, the rollers pull it in and red and white strips fall into a pile under
 *  it, which stays. Then the button reads done. `v` 0 to 1 once. */
export const shred: ButtonLook = {
  ...board, bleed: 50, ms: 1500, sound: 'tear', hit: [40, 64, 200, 54],
  stage: { fill: { radial: true, x: 0.5, y: 0.4, r: 0.9, stops: ['#ffffff', '#f6f0ec', '#e6dbd4'] } },
  draw(f) {
    const k = f.v;
    const busy = k > 0.04 && k < 0.85;
    const done = k >= 0.85;
    const sink = f.press * 4 + (busy ? 2 : 0);
    const [x, y, w, h] = [40, 64, 200, 54];
    const top = lerp(-8, 80, easeInOut(part(k, 0.06, 0.66)));
    const red: Tone = ['#ff7a72', '#ee2f2a', '#a8120f'];
    const page = group([
      rect(CX - 32, top + 2, 64, 82, 4, { fill: '#000000', o: 0.08 }),
      path(`M${CX - 32} ${top + 4}q0 -4 4 -4h44l16 16v66h-64Z`, { fill: { down: true, stops: ['#ffffff', '#f4f1ef'] }, stroke: '#e5d9d4', sw: 1 }),
      path(`M${CX + 16} ${top}l16 16h-12q-4 0 -4 -4Z`, { fill: '#ffb4aa' }),
      line(CX - 22, top + 14, CX - 6, top + 14, red[1], 4),
      ...range(5).map((i) => line(CX - 22, top + 26 + i * 8, i === 4 ? CX + 4 : CX + 22, top + 26 + i * 8, '#c3cbd8', 2)),
    ], { clip: box(CX - 60, -40, 120, y + 12 + 40, 0.1) });
    // Strips leave the slot one by one and land in a heap that stays.
    const strips = range(30).map((i) => {
      const out = part(k, 0.16 + i * 0.016, 0.3 + i * 0.016);
      const fall = part(k, 0.3 + i * 0.016, 0.44 + i * 0.016);
      // The heap: wider at the bottom, later strips on top.
      const spread = 1 - (i / 30) * 0.6;
      const [lx, ly] = [CX + (rand(i) - 0.5) * 150 * spread, 172 - (i / 30) * 16 - rand(i, 2) * 6];
      const sx = CX - 36 + (i % 10) * 8;
      const len = 22 + rand(i, 3) * 16;
      const px = lerp(sx, lx, easeOut(fall));
      const py = lerp(y + h - len / 2 + len * out, ly, fall * fall);
      return rect(px - 3.5, py - len / 2, 7, len, 1.5, { fill: i % 2 ? '#ffffff' : red[1], stroke: i % 2 ? '#dccfca' : red[2], sw: 0.8, o: out > 0 ? 1 : 0, t: turn(lerp(0, (rand(i, 5) - 0.5) * 70 + (i % 3 ? 90 : 30), fall), px, py) });
    });
    const face: Tone = busy ? red : ['#ffffff', '#fff5f4', '#f2c9c5'];
    const ink = busy ? '#ffffff' : done ? '#2b3140' : red[1];
    return [
      shade(CX, 176, 90 * part(k, 0.3, 0.8), 7, 0.3, '#7c2a1a'),
      ...strips,
      page,
      shade(CX, y + h + 10, 110, 10, 0.3, '#7c2a1a'),
      ...slab(x, y + sink, w, h, 16, face, 6 - sink * 0.8),
      rect(x, y + sink, w, h, 16, { stroke: busy ? red[2] : done ? '#e3d6d2' : '#f6a29c', sw: 1.5 }),
      // The slot with its rollers' teeth turning.
      rect(CX - 40, y + 7 + sink, 80, 7, 3.5, { fill: '#2a1715' }),
      line(CX - 36, y + 10.5 + sink, CX + 36, y + 10.5 + sink, '#8a7a76', 3, { dash: '2 3', dashOffset: k * 120 }),
      ...(done
        ? [tick(x + 46, y + 32, 18, '#1fae6b', part(k, 0.85, 1)), label(CX + 12, y + 38, 18, f.text, ink)]
        : [path('M-8 -6h16M-4-6v-2.5h8V-6M-6-3l1.5 11h9L6-3', { stroke: ink, sw: 2.2, t: move(x + 44, y + 33 + sink) }), label(CX + 14, y + 39 + sink, 18, f.text, ink)]),
    ];
  },
};

/** Where ShareButton's three beads sit, out of the scene's 280px, and their height. */
export const BEADS = [62, 140, 218];
export const BEAD_Y = 90;
const icons = {
  link: (x: number, y: number, c: string): Shape[] => [
    rect(x - 11, y - 4.5, 13, 9, 4.5, { stroke: c, sw: 2.6, t: turn(-35, x, y) }), rect(x - 2, y - 4.5, 13, 9, 4.5, { stroke: c, sw: 2.6, t: turn(-35, x, y) }),
  ],
  copy: (x: number, y: number, c: string): Shape[] => [rect(x - 8, y - 9, 12, 14, 3, { stroke: c, sw: 2.4 }), rect(x - 3, y - 4, 12, 14, 3, { fill: '#d9dde6', stroke: c, sw: 2.4 })],
  heart: (x: number, y: number, c: string): Shape[] => [path(`M${x} ${y + 8}C${x - 13} ${y - 1} ${x - 7} ${y - 11} ${x} ${y - 4}C${x + 7} ${y - 11} ${x + 13} ${y - 1} ${x} ${y + 8}Z`, { fill: c })],
  share: (x: number, y: number, c: string): Shape[] => [
    circle(x - 7, y, 3.2, { fill: c }), circle(x + 6, y - 7, 3.2, { fill: c }), circle(x + 6, y + 7, 3.2, { fill: c }),
    line(x - 7, y, x + 6, y - 7, c, 2.2), line(x - 7, y, x + 6, y + 7, c, 2.2),
  ],
};
const BEAD_ICON = [icons.link, icons.copy, icons.heart];
const BEAD_LIGHT = ['#5fb8ff', '#b28bff', '#ff3d6e'];
const MERCURY: Tone = ['#ffffff', '#b8c0ce', '#4d5566'];
/** Liquid mercury: the pill pulls apart into three beads joined by thinning necks that snap; picking one lights it and the
 *  beads run back together into a pill that shows the choice. `v` 0 closed to 1 open, `n` the bead picked (1 to 3, 0
 *  none), `v2` the light of a pick. */
export const mercury: ButtonLook = {
  ...board, sound: 'drop', hit: [36, 60, 208, 60], pill: true,
  stage: { fill: { radial: true, x: 0.5, y: 0.5, r: 0.85, stops: ['#262144', '#121122', '#08080f'] }, dark: true, draw: (w, h) => [glow(w / 2, h / 2, 150, '#6a5cff', 0.18), ...sky(w, h, 14, '#a9a2ff')] },
  draw(f) {
    const k = clamp(f.v);
    const pick = f.n;
    const lightUp = f.v2 > 0 && f.v2 < 1 ? f.v2 : 0;
    const xs = BEADS.map((b) => lerp(CX, b, f.v));
    const r = lerp(30, 26, k);
    // The body between the beads: as long as the pill at first, then a neck that thins to nothing.
    const half = Math.max(xs[2] - CX, 74 * (1 - part(k, 0, 0.3)));
    const neck = lerp(60, 0, part(k, 0.05, 0.62));
    const sink = f.press * 3;
    const y = BEAD_Y + sink;
    // One silhouette, melted together where the shapes are close: the necks come from the goo.
    const body = (c: Paint) => group([
      ...(neck > 1 ? [rect(CX - half - neck / 2, y - neck / 2, half * 2 + neck, neck, neck / 2, { fill: c })] : []),
      ...xs.map((x) => circle(x, y, r, { fill: c })),
    ], { goo: 9 });
    const apart = part(k, 0.6, 0.9);
    const chosen = pick > 0 ? BEAD_LIGHT[pick - 1] : '#c9c3ff';
    return [
      shade(CX, y + 46, 110, 10, 0.7),
      glow(CX, y, 150, chosen, pick ? 0.3 : 0.12),
      group([body(MERCURY[2])], { t: move(0, 3) }),
      body({ down: true, stops: ['#f4f6fa', MERCURY[1], '#6d7586', '#a9b1c0'] }),
      // Light on the metal: a gloss on the closed pill, then a crisp ball on each bead once apart.
      topGloss(CX - 104, y - 30, 208, 60, 0.8 * (1 - part(k, 0, 0.15))),
      ...xs.flatMap((x) => [
        circle(x, y, r, { fill: round(MERCURY), o: apart }),
        ellipse(x - r * 0.3, y - r * 0.45, r * 0.38, r * 0.18, { fill: '#ffffff', o: 0.85 * apart, t: turn(-20, x - r * 0.3, y - r * 0.45) }),
        path(arc(x, y, r - 1, 120, 240), { stroke: '#ffffff', sw: 1.5, o: 0.35 * apart }),
      ]),
      ...(k > 0.5 ? xs.flatMap((x, i) => [
        ...(pick === i + 1 ? [glow(x, y, 50, BEAD_LIGHT[i], 0.6 + 0.4 * hump(lightUp)), ripple(x, y, r, r + 30, lightUp, BEAD_LIGHT[i], 3)] : []),
        group(BEAD_ICON[i](x, y, pick === i + 1 ? BEAD_LIGHT[i] : '#2b3040'), { o: part(k, 0.7, 1) }),
      ]) : []),
      group([
        ...(pick ? BEAD_ICON[pick - 1](CX - 54, y, BEAD_LIGHT[pick - 1]) : icons.share(CX - 54, y, '#2b3040')),
        label(CX + 14, y + 6, 18, f.text, '#1f2430'),
      ], { o: 1 - part(k, 0, 0.25) }),
      path(pill(CX - 104, y - 30, 208, 60), { stroke: { angle: 0, stops: ['#7aa8ff', '#e1d6ff', chosen] }, sw: 1.5, o: pick ? 0.9 * (1 - part(Math.abs(f.v), 0, 0.1)) : 0 }),
    ];
  },
};

/** A window on the sky: at night a moon and stars; tapped, day opens out from the moon as a ring of light, the moon turns
 *  into the sun and clouds drift in. `v` 0 night to 1 day. */
export const daynight: ButtonLook = {
  ...board, sound: 'chime', idle: true, hit: [26, 50, 228, 80], pill: true,
  stage: { fill: { down: true, stops: ['#1d2550', '#5a4f86', '#e7a98c'] }, dark: true, draw: (w, h) => [...sky(w, h * 0.5, 18), path(`M0 ${h}V${h - 26}Q${w * 0.3} ${h - 48} ${w * 0.6} ${h - 30}T${w} ${h - 34}V${h}Z`, { fill: '#2b2240', o: 0.55 })] },
  draw(f) {
    const k = clamp(f.v);
    const day = easeInOut(k);
    const [x, y, w, h] = [26, 50, 228, 80];
    const sink = f.press * 3;
    const win = pill(x, y + sink, w, h);
    const [kx, ky] = [x + 42, y + h / 2 + sink];
    const spin = f.t * 12;
    return [
      shade(CX, y + h + 14, 120, 11, 0.5),
      glow(kx, ky, 120, '#ffd36b', 0.5 * day),
      ripple(kx, ky, 30, 200, k > 0.02 && k < 0.98 ? k : 0, '#fff1c4', 6),
      path(pill(x - 5, y - 5 + sink, w + 10, h + 10), { fill: { down: true, stops: ['#f3f1ff', '#a9a6c4', '#5e5a7a'] } }),
      group([
        rect(x, y, w, h + 6, 0, { fill: { down: true, stops: ['#0e1838', '#1c2d5e'] } }),
        ...range(16).map((i) => circle(x + 70 + rand(i, 2) * (w - 80), y + 8 + rand(i, 3) * (h - 16), 0.8 + rand(i, 4), { fill: '#ffffff', o: (0.4 + 0.6 * Math.abs(Math.sin(f.t * 1.5 + i))) * (1 - day) })),
        circle(kx, ky, lerp(0, 250, day), { fill: { down: true, stops: ['#7cc4ff', '#bfe2ff', '#ffe6c4'] } }),
        ...[[150, 64, 1], [205, 102, 0.8]].map(([cx, cy, s], i) => group([
          ellipse(0, 6, 24, 9, { fill: '#ffffff' }), circle(-8, 0, 10, { fill: '#ffffff' }), circle(6, -2, 13, { fill: '#ffffff' }),
        ], { t: `${move(cx + (1 - day) * 90 + Math.sin(f.t * 0.6 + i) * 3, cy + sink)} scale(${s})`, o: day * 0.92 })),
      ], { clip: win }),
      path(win, { stroke: { down: true, stops: [['#000000', 0, 0.45], ['#ffffff', 1, 0.5]] }, sw: 2 }),
      // Sun rays, then the knob: a moon whose shadow slides off as it turns into the sun.
      ...range(12).map((i) => {
        const [a, b] = polar(kx, ky, 26 + day * 2, i * 30 + spin);
        const [c, d] = polar(kx, ky, 26 + day * 12, i * 30 + spin);
        return line(a, b, c, d, '#ffcf4a', 3, { o: day });
      }),
      group([
        circle(kx, ky, 21, { fill: round(['#fffbe6', '#efe6c4', '#b8ab82']) }),
        circle(kx - 6, ky - 4, 3, { fill: '#cbbf98', o: 1 - day }), circle(kx + 5, ky + 6, 2.2, { fill: '#cbbf98', o: 1 - day }),
        circle(kx, ky, 21, { fill: round(GOLD), o: day }),
        circle(kx + lerp(10, 40, day), ky - lerp(8, 30, day), 18, { fill: '#16224a', o: 1 - day }),
      ], { clip: `M${kx - 22} ${ky}a22 22 0 1 0 44 0a22 22 0 1 0 -44 0Z` }),
      ellipse(kx - 7, ky - 10, 7, 3.5, { fill: '#ffffff', o: 0.6, t: turn(-30, kx - 7, ky - 10) }),
      label(x + 140, y + h / 2 + 7 + sink, 20, f.text, day > 0.5 ? '#3b2a1a' : '#ffffff'),
      topGloss(x, y + sink, w, h, 0.18),
    ];
  },
};

/** A hard-shell key in print: a coloured face over its solid black shadow. `dx` how far the face sits into its shadow,
 *  `lift` how high above the floor; lifted, the shadow stays on the floor, smaller, softer and lighter. */
function hardKey(f: { text: string }, x: number, y: number, w: number, h: number, dx: number, lift: number, face: string, icon: Shape[], flip = 1): Shape[] {
  const depth = 9;
  const fx = x + dx;
  const fy = y + dx - lift;
  const l = clamp(lift / 30);
  const [sw, sh] = [w * (1 - l * 0.3), h * (1 - l * 0.4)];
  return [
    group([rect(x + depth + (w - sw) / 2, y + depth + (h - sh), sw, sh, 10 + l * 20, { fill: '#141416' })], { o: 1 - l * 0.82, blur: l * 8 }),
    group([
      rect(fx, fy, w, h, 10, { fill: face }),
      rect(fx, fy, w, h, 10, { stroke: '#141416', sw: 3 }),
      line(fx + 8, fy + 5, fx + w - 10, fy + 5, '#ffffff', 2.5, { o: 0.45 }),
      group(icon, { t: move(fx, fy) }),
      label(fx + w / 2 + 12, fy + h / 2 + 7, 20, f.text, '#141416', { spacing: 0.3 }),
    ], { t: scaleAt(fx + w / 2, fy + h / 2, 1, flip) }),
  ];
}
const BOLT = 'M3-9L-5 2H1L-2 10L6-2H0Z';

/** A hard-shell key: pressed, the face closes on its shadow; done, it jumps, slams back with two bounces and rays, and
 *  flips over to green. `v` 0 to 1 once. */
export const slam: ButtonLook = {
  ...board, bleed: 50, ms: 1100, sound: 'thud', hit: [36, 56, 209, 73],
  stage: {
    fill: { radial: true, x: 0.5, y: 0.5, r: 0.85, stops: ['#fff7d6', '#ffe486', '#f9c93c'] },
    draw: (w, h) => range(24).map((i) => path(`M${w / 2} ${h / 2}L${polar(w / 2, h / 2, 400, i * 15 - 2)}L${polar(w / 2, h / 2, 400, i * 15 + 2)}Z`, { fill: '#ffffff', o: 0.18 })),
  },
  draw(f) {
    const k = f.v;
    // Up, down hard, a big bounce and a small one.
    const lift = k < 0.18 ? 30 * easeOut(k / 0.18) : k < 0.3 ? 30 * (1 - part(k, 0.18, 0.3) ** 2) : k < 0.5 ? 12 * hump(part(k, 0.3, 0.5)) : 4 * hump(part(k, 0.5, 0.64));
    const flipK = part(k, 0.12, 0.34);
    const done = flipK >= 0.5;
    const squash = hump(part(k, 0.28, 0.38));
    const press = k > 0 ? 0 : f.press;
    const [x, y, w, h] = [36, 56, 200, 64];
    return [
      ...rays(CX + 4, y + h / 2 + 4, 100, part(k, 0.3, 0.62), '#141416', 14, 3),
      // It turns over in the air, never thinner than three quarters, so it stays a key.
      group(hardKey(f, x, y, w, h, press * 8, lift, done ? '#3ee6a4' : '#ffe14b',
        done ? [tick(30, h / 2, 18, '#141416', part(k, 0.3, 0.5))] : [path(BOLT, { fill: '#141416', t: `${move(30, h / 2)} scale(1.3)` })], 0.75 + 0.25 * Math.abs(Math.cos(flipK * Math.PI))),
      { t: scaleAt(CX, y + h + 9, 1 + squash * 0.05, 1 - squash * 0.08) }),
    ];
  },
};

/** The ends of a magnet, as an icon. */
const MAGNET = 'M-7-8V0a7 7 0 0 0 14 0V-8';
/** Iron filings on the board: each needle lies along the field of a bar magnet at x, y, so all of them turn as the cap is
 *  dragged; near it they are longer and brighter. Four brightnesses, one path each, keep it light. */
function filings(x: number, y: number, pull: number, on: number, press: number): Shape[] {
  const lines = ['', '', '', ''];
  for (let gx = -62; gx <= 342; gx += 19) for (let gy = -62; gy <= 242; gy += 19) {
    const [rx, ry] = [gx - x, gy - y];
    if (Math.abs(rx) < 100 && Math.abs(ry) < 37) continue;
    const near = clamp(1.25 - Math.hypot(rx * 0.75, ry) / 150);
    const a = Math.atan2(3 * rx * ry, 2 * rx * rx - ry * ry);
    const l = 2.5 + near * (4 + pull * 3 + on * 2.5 + press * 2);
    const [ex, ey] = [Math.cos(a) * l, Math.sin(a) * l];
    lines[Math.min(3, Math.floor(near * 4))] += `M${n2(gx - ex)} ${n2(gy - ey)}L${n2(gx + ex)} ${n2(gy + ey)}`;
  }
  return lines.flatMap((d, i) => (d ? [path(d, { stroke: on > 0.5 ? '#7ef0d0' : '#8fb4ff', sw: 1.2 + i * 0.35, o: [0.16, 0.34, 0.6, 0.9][i] })] : []));
}
/** An electromagnet's cap: iron filings and field rings turn towards it and the cap stretches away from its seat on a neck of goo,
 *  the words a little further than the plate. `v`, `v2` the pull as parts of 60 px (-1 to 1), `n` attached (0 to 1). */
export const magnet: ButtonLook = {
  ...board, bleed: 70, sound: 'clunk', hit: [48, 61, 184, 58], pill: true,
  stage: { fill: { radial: true, x: 0.5, y: 0.5, r: 0.9, stops: ['#142256', '#0a1236', '#050819'] }, dark: true },
  draw(f) {
    const [dx, dy] = [f.v * 60, f.v2 * 60];
    const pull = clamp(Math.hypot(f.v, f.v2));
    const on = clamp(f.n);
    const [cx, cy] = [CX + dx, CY + dy];
    const [w, h] = [184, 58];
    const blue: Paint3 = on > 0.5 ? ['#7ef0d0', '#18c08f', '#0b7a63'] : ['#68c8ff', '#2e5aff', '#3b1fd8'];
    return [
      ...filings(cx, cy, pull, on, f.press),
      // The field: rings centred between the seat and the cap, brighter as it pulls.
      ...range(7).map((i) => {
        const t = i / 7;
        return ellipse(lerp(cx, CX, t), lerp(cy, CY, t), 104 + i * 22, 50 + i * 13, { stroke: '#4a7bff', sw: 1.2, o: (0.32 - i * 0.035) * (0.6 + pull + on * 0.4) });
      }),
      glow(cx, cy, 120, blue[1], 0.35 + 0.3 * pull + 0.2 * on),
      shade(CX, CY + 44, 80 * (1 - pull * 0.4), 9, 0.6),
      // The seat's blob and the cap melt into one body: pulled, it shows as a neck.
      path(pill(CX - w / 2, CY - h / 2, w, h), { stroke: '#6f93ff', sw: 1.5, dash: '5 6', o: pull * 0.8 }),
      group([circle(CX, CY, 28 * (1 - pull * 0.3), { fill: blue[2] }), rect(cx - w / 2, cy - h / 2, w, h, h / 2, { fill: blue[2] })], { goo: 10, o: pull > 0.05 ? 1 : 0 }),
      group([
        rect(cx - w / 2, cy - h / 2 + 4, w, h, h / 2, { fill: blue[2] }),
        rect(cx - w / 2, cy - h / 2 + f.press * 3, w, h, h / 2, { fill: { angle: 15, stops: blue } }),
        topGloss(cx - w / 2, cy - h / 2 + f.press * 3, w, h, 0.45),
        path(pill(cx - w / 2 + 1, cy - h / 2 + 1 + f.press * 3, w - 2, h - 2), { stroke: { down: true, stops: [['#ffffff', 0, 0.7], ['#ffffff', 0.5, 0.05], ['#ffffff', 1, 0.3]] }, sw: 1.3 }),
        group([
          path(MAGNET, { stroke: '#ffffff', sw: 4.5, t: `${move(cx - 52 + dx * 0.15, cy + dy * 0.15 + f.press * 3)} ${turn(180 * on)}` }),
          ...[-1, 1].map((s) => line(cx - 52 + s * 7 + dx * 0.15, cy - 8 + dy * 0.15 + f.press * 3, cx - 52 + s * 7 + dx * 0.15, cy - 3 + dy * 0.15 + f.press * 3, s < 0 ? '#ff6b6b' : '#d8e4ff', 4.5, { o: 1 - on })),
          label(cx + 14 + dx * 0.15, cy + 6 + dy * 0.15 + f.press * 3, 18, f.text, '#ffffff'),
        ]),
      ], { t: scaleAt(cx, cy, 1 + pull * 0.06, 1 - pull * 0.04) }),
      ripple(cx, cy, 40, 130, on > 0.02 && on < 0.98 ? on : 0, '#7ef0d0', 3),
    ];
  },
};
type Paint3 = [string, string, string];

/** Space opens in the page, the button is pulled into a black hole's disc of light and gone to a point; then it comes
 *  back as done. `v` 0 to 1 once. */
export const blackhole: ButtonLook = {
  ...board, bleed: 20, ms: 2400, sound: 'whoosh', hit: [50, 62, 180, 56], pill: true,
  stage: { fill: { radial: true, stops: ['#ffffff', '#ecedf2'] }, draw: (w, h) => [...range(Math.ceil(w / 24)).map((i) => line(i * 24, 0, i * 24, h, '#28354f', 1, { o: 0.07 })), ...range(Math.ceil(h / 24)).map((i) => line(0, i * 24, w, i * 24, '#28354f', 1, { o: 0.07 }))] },
  draw(f) {
    const k = f.v;
    const [x, y, w, h] = [50, 62, 180, 56];
    const button = (text: string, ink: string, icon: Shape[]) => [
      shade(CX, y + h + 10, 92, 9, 0.35),
      ...slab(x, y + f.press * 3, w, h, h / 2, ['#4a4d5c', '#1b1c25', '#06060a'], 5 - f.press * 3),
      ...icon, label(CX + 10, y + h / 2 + 6 + f.press * 3, 18, text, ink),
    ];
    if (k <= 0) return button(f.text, '#ffffff', [circle(x + 34, y + h / 2 + f.press * 3, 7, { fill: '#000000', stroke: '#ffb347', sw: 2 })]);
    const space = easeOut(part(k, 0.02, 0.25)) * (1 - easeInOut(part(k, 0.78, 0.95)));
    const disc = easeOut(part(k, 0.12, 0.38)) * (1 - easeInOut(part(k, 0.6, 0.72)));
    const eat = easeInOut(part(k, 0.1, 0.58));
    const back = part(k, 0.82, 1);
    const spin = k * 1400;
    const ring = (o: number, front: boolean): Shape => group([
      ellipse(CX, CY, 96, 20, { stroke: { stops: ['#ff7a1a', '#ffe29a', '#ff9a3d', '#ffe29a', '#ff7a1a'] }, sw: 9, o }),
      ellipse(CX, CY, 96, 20, { stroke: '#fff6dc', sw: 2, dash: '14 22', dashOffset: -spin * (front ? 1 : -1), o }),
    ], { clip: front ? `M0 ${CY}H${W}V${H}H0Z` : `M0 0H${W}V${CY}H0Z`, t: turn(-10, CX, CY) });
    return [
      group([
        circle(CX, CY, 190 * space, { fill: { radial: true, stops: ['#1e2546', '#0b0e1e', '#030409'] } }),
        group(sky(W, H, 40), { o: space }),
      ], { clip: box(0, 0, W, H, 22) }),
      group([
        glow(CX, CY, 140, '#ff8a2a', 0.5),
        ring(0.9, false),
        group([circle(CX, CY, 30, { stroke: '#ffd27a', sw: 6 })], { blur: 4 }),
        circle(CX, CY, 28, { fill: '#000000' }),
        circle(CX, CY, 29, { stroke: '#fff1c8', sw: 1.6 }),
        // The far side of the disc, bent over the top by the hole's gravity.
        path(arc(CX, CY, 38, -80, 80), { stroke: '#ffcf7a', sw: 4, o: 0.8 }),
        ring(1, true),
      ], { t: scaleAt(CX, CY, disc), o: disc > 0.01 ? 1 : 0 }),
      // The button stretches, spirals in and is gone.
      group(button(f.text, '#ffffff', []), {
        t: `${turn(eat * 300, CX, CY)} ${scaleAt(CX, CY, (1 - eat) * (1 + eat * 0.6), 1 - eat)}`,
        o: eat >= 1 ? 0 : 1 - part(eat, 0.8, 1),
      }),
      path(star(CX, CY, 4, 26 * hump(part(k, 0.66, 0.86)), 3 * hump(part(k, 0.66, 0.86))), { fill: '#fff6dc' }),
      glow(CX, CY, 30, '#ffd27a', hump(part(k, 0.64, 0.9))),
      group(button(f.text, '#ffffff', [tick(x + 34, y + h / 2 + f.press * 3, 16, '#ffcf6b', part(back, 0.3, 0.8))]), { o: part(back, 0, 0.3), t: scaleAt(CX, CY, easeBack(back)) }),
    ];
  },
};

/** A glossy white pill with a gold cup that hops away from the pointer, streaking, then gives in and turns green with a
 *  sweep of light. `v` where it sits (-1 to 1 of 55 px), `vel` its speed, `n` caught (0 to 1), `v2` the sweep. */
export const claim: ButtonLook = {
  ...board, sound: 'coin', hit: [55, 61, 170, 58], pill: true,
  stage: { fill: { radial: true, x: 0.5, y: 0.45, r: 0.8, stops: ['#ffffff', '#f1f3f6', '#dde1e8'] } },
  draw(f) {
    const cx = CX + f.v * 55;
    const on = clamp(f.n);
    const [w, h, y] = [170, 58, 61];
    const x = cx - w / 2;
    const stretch = Math.min(0.18, Math.abs(f.vel) * 0.03);
    const trail = Math.sign(f.vel) * -1;
    const wipe = f.v2 > 0 && f.v2 < 1 ? f.v2 : 0;
    return [
      shade(cx, y + h + 12, 84, 10, 0.25),
      ...range(3).map((i) => line(cx + trail * (w / 2 + 10 + i * 10), y + 16 + i * 13, cx + trail * (w / 2 + 34 + i * 16), y + 16 + i * 13, '#9aa3b4', 2.4, { o: stretch * 4 * (1 - i * 0.2) })),
      group([
        ...slab(x, y + f.press * 3, w, h, h / 2, ['#ffffff', '#ffffff', '#cdd3de'], 5 - f.press * 3),
        group([...slab(x, y + f.press * 3, w, h, h / 2, ['#7af0bd', '#14b77a', '#0a7a52'], 5 - f.press * 3)], { o: on }),
        group([rect(x - 40 + (w + 80) * wipe, y, 18, h + 8, 0, { fill: '#ffffff', o: 0.75, t: turn(20, x + (w + 80) * wipe - 31, y + h / 2) })], { clip: pill(x, y + f.press * 3, w, h) }),
        // The cup, or a tick once caught.
        group([
          path('M-8-8H8V-2A8 8 0 0 1-8-2Z', { fill: lit(GOLD) }), path('M-8-6H-12V-3A4 4 0 0 0-7 1M8-6H12V-3A4 4 0 0 1 7 1', { stroke: GOLD[2], sw: 2 }),
          rect(-2, 4, 4, 5, 1, { fill: GOLD[2] }), rect(-6, 9, 12, 3, 1.5, { fill: lit(BRASS) }),
        ], { t: move(x + 34, y + h / 2 + f.press * 3), o: 1 - on }),
        tick(x + 34, y + h / 2 + f.press * 3, 18, '#ffffff', on),
        label(cx + 14, y + h / 2 + 6 + f.press * 3, 18, f.text, on > 0.5 ? '#ffffff' : '#1c1f27'),
      ], { t: scaleAt(cx, y + h / 2, 1 + stretch, 1 - stretch * 0.6) }),
      ...(on > 0.02 && on < 0.98 ? range(6).map((i) => { const [a, b] = polar(cx, y + h / 2, 70 + on * 30, i * 60 + 20); return path(star(a, b, 4, 7 * hump(on), 2), { fill: '#ffc83d' }); }) : []),
    ];
  },
};

/** A paper with a red folded corner and lines, for the glass to magnify. */
const doc = (x: number, y: number): Shape[] => [
  path(`M${x - 15} ${y - 20}h22l8 8v32h-30Z`, { fill: '#ffffff' }), path(`M${x + 7} ${y - 20}l8 8h-8Z`, { fill: '#ff5a4f' }),
  line(x - 10, y - 12, x + 1, y - 12, '#ff5a4f', 2.4), ...range(4).map((i) => line(x - 10, y - 4 + i * 6, x + (i === 3 ? 2 : 10), y - 4 + i * 6, '#a9b4c8', 1.6)),
];
/** A ribbon of coloured light, for the glass to sit on. `zoom` magnifies it about the middle. */
const ribbon = (zoom = 1, o = 1): Shape => group(range(34).map((i) => path(`M-80 ${126 + i * 1.7}C70 ${176 + i * 2.4} 200 ${8 + i * 1.9} 360 ${36 + i * 1.4}`,
  { stroke: { stops: ['#2638d6', '#37c7ff', '#8342fc', '#eb67da', '#ffba84'] }, sw: 1.3, o: (1 - i / 44) * o })), { t: scaleAt(CX, CY, zoom) });
/** A lens of liquid glass on a ribbon of light, with a paper under it: held, the glass swells and the paper and the light
 *  inside come up sharp and large. */
export const lens: ButtonLook = {
  ...board, bleed: 80, sound: 'whoosh', hit: [40, 58, 200, 64], pill: true,
  stage: { fill: { radial: true, x: 0.38, y: 0.5, r: 0.9, stops: ['#2a2e5c', '#15152f', '#0b0b1c'] }, dark: true },
  draw(f) {
    const p = clamp(f.press);
    const [x, y, w, h] = [40, 58, 200, 64];
    const glassPath = pill(x, y, w, h);
    return [
      group([ribbon()], { blur: 0.4 }),
      group([ribbon(1, 0.8)], { blur: 9, o: 0.6 }),
      group([
        shade(CX, y + h + 10, 100, 10, 0.5),
        group([
          rect(x, y, w, h, 0, { fill: '#0f1130', o: 0.35 }),
          group([ribbon(1.25 + 0.6 * p)], { t: move(0, -6) }),
          group(doc(CX, CY), { t: scaleAt(CX, CY, 0.75 + 1 * p), blur: 1.4 * (1 - p), o: part(p, 0.1, 0.6) }),
        ], { clip: glassPath }),
        rect(x, y, w, h, h / 2, { fill: { angle: 70, stops: [['#ffffff', 0, 0.28], ['#ffffff', 0.45, 0.03], ['#ffffff', 1, 0.16]] } }),
        shine(pill(x + 26, y + 5, w - 52, h * 0.34), 0.35),
        path(pill(x + 1, y + 1, w - 2, h - 2), { stroke: { stops: [['#a4e6ff', 0, 0.9], ['#ffffff', 0.5, 0.3], ['#ffc8f3', 1, 0.8]] }, sw: 2.2 }),
        path(`M${x + 24} ${y + h - 6}H${x + w - 24}`, { stroke: '#e4f6ff', sw: 2, o: 0.6 }),
        group([
          circle(x + 36, CY - 1, 7, { stroke: '#ffffff', sw: 2.2 }), line(x + 41, CY + 4, x + 46, CY + 9, '#ffffff', 2.6),
          label(CX + 14, CY + 6, 17, f.text, '#ffffff'),
        ], { o: 1 - part(p, 0, 0.5) }),
      ], { t: scaleAt(CX, CY, 1 + 0.12 * p) }),
    ];
  },
};

/** A wireframe of stacked rings, twisting with `a` degrees. */
const wire = (x: number, y: number, a: number): Shape[] => range(10).map((i) => {
  const t = i / 9;
  return ellipse(x + Math.sin((a + i * 18) * Math.PI / 180) * 6 * t, y - 26 + t * 50, 6 + 22 * Math.sin(t * Math.PI * 0.9 + 0.2), 4 + 3 * t, { stroke: '#bba4e9', sw: 1.4, o: 0.5 + 0.5 * t, t: turn(-14 + a * 0.05, x, y) });
});
/** A plum console with a lime export key beside a turning wireframe: the key sinks and narrows, a bar runs through it and
 *  the save arrow turns into a tick. `v` 0 to 1 once. */
export const exporter: ButtonLook = {
  ...board, ms: 1500, sound: 'click', hit: [12, 38, 256, 108],
  stage: { fill: { angle: 70, stops: ['#fdf8ef', '#f4ead8'] }, draw: (w, h) => [circle(w, 0, 46, { fill: '#f1a1b5', o: 0.35 }), circle(0, h, 56, { fill: '#bba4e9', o: 0.3 })] },
  draw(f) {
    const k = f.v;
    const busy = k > 0 && k < 0.72;
    const done = k >= 0.72;
    const [x, y, w, h] = [12, 38, 256, 108];
    const [kx, ky, kw, kh] = [100 + f.press * 3, 56 + f.press * 5, 156 - f.press * 6, 72 - f.press * 8];
    const bar = part(k, 0.05, 0.7);
    return [
      shade(CX, y + h + 8, 130, 10, 0.3, '#3a2140'),
      path(corners(x, y + 6, w, h, [46, 34, 54, 30]), { fill: '#1d1322' }),
      path(corners(x, y, w, h, [46, 34, 54, 30]), { fill: { down: true, stops: ['#46334e', '#322438', '#2a1d30'] } }),
      path(corners(x + 1, y + 1, w - 2, h - 2, [45, 33, 53, 29]), { stroke: { down: true, stops: [['#ffffff', 0, 0.25], ['#ffffff', 0.4, 0]] }, sw: 1.5 }),
      // The wireframe in its gridded window.
      circle(56, CY, 36, { fill: '#251a2b' }),
      ...range(5).map((i) => line(30 + i * 13, CY - 32, 30 + i * 13, CY + 32, '#f1a1b5', 0.8, { o: 0.35 })),
      ...range(5).map((i) => line(22, CY - 26 + i * 13, 90, CY - 26 + i * 13, '#f1a1b5', 0.8, { o: 0.35 })),
      group(wire(56, CY, k * 540 + (busy && !f.still ? f.t * 120 : 0)), { clip: `M20 ${CY}a36 36 0 1 0 72 0a36 36 0 1 0 -72 0Z` }),
      ...range(3).map((i) => circle(222 + i * 10, 140, 2.4, { fill: i === 0 && (busy || done) ? '#dae990' : '#f1a1b5', o: 0.8 })),
      // The key: a lime face on its own edge, the corner at the bottom left sharper.
      path(corners(kx, ky + 7 - f.press * 4, kw, kh, [34, 34, 34, 12]), { fill: '#9aab4c' }),
      path(corners(kx, ky, kw, kh, [34, 34, 34, 12]), { fill: { down: true, stops: ['#eef7b6', '#dae990', '#c8d877'] } }),
      group([rect(kx, ky, kw * bar, kh, 0, { fill: { down: true, stops: ['#c4d66a', '#a9bd4a'] } }), rect(kx + kw * bar - 3, ky, 3, kh, 0, { fill: '#ffffff', o: 0.8 })], { clip: corners(kx, ky, kw, kh, [34, 34, 34, 12]), o: busy ? 1 : 0 }),
      line(kx + 18, ky + 6, kx + kw - 20, ky + 6, '#ffffff', 3, { o: 0.6 }),
      label(kx + 16, ky + kh / 2 + 6, 17, f.text, '#2a1d30', { anchor: 'start' }),
      done
        ? tick(kx + kw - 26, ky + kh / 2, 18, '#2a1d30', part(k, 0.72, 0.95))
        : path('M0-9V5M-6-1L0 5L6-1M-8 10H8', { stroke: '#2a1d30', sw: 2.6, t: move(kx + kw - 26, ky + kh / 2 + (busy && !f.still ? Math.sin(f.t * 12) * 2 : 0)) }),
    ];
  },
};

/** A ticket's outline: rounded corners and a half-round notch in each side. */
const ticketPath = (x: number, y: number, w: number, h: number, r: number, n: number) => {
  const m = y + h / 2;
  return `M${x + r} ${y}H${x + w - r}a${r} ${r} 0 0 1 ${r} ${r}V${m - n}a${n} ${n} 0 0 0 0 ${2 * n}V${y + h - r}a${r} ${r} 0 0 1 ${-r} ${r}H${x + r}a${r} ${r} 0 0 1 ${-r} ${-r}V${m + n}a${n} ${n} 0 0 0 0 ${-2 * n}V${y + r}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
};
/** The torn edge along the perforation at `x`. */
const tear = (x: number, y: number, h: number, side: 1 | -1) =>
  `M${x} ${y}${range(9).map((i) => `L${n2(x + (i % 2 ? 3 : -2) * side)} ${n2(y + ((i + 1) * h) / 9)}`).join('')}`;
/** A printed admission ticket on card: pressed it squashes; joined, it gives a jolt, the stub tears off along its
 *  perforation and tumbles away, and an ink stamp lands on what is left. `v` 0 to 1 once. */
export const ticket: ButtonLook = {
  ...board, bleed: 60, ms: 1300, sound: 'tear', hit: [26, 46, 228, 92],
  stage: { fill: { radial: true, x: 0.5, y: 0.4, r: 0.9, stops: ['#fbe7b8', '#f3d595', '#e6bb6c'] }, draw: (w, h) => dotGrid(w, h, 12, 1.4, '#b9823a', 0.16, 6) },
  draw(f) {
    const k = f.v;
    const [x, y, w, h] = [26, 46, 228, 92];
    const cut = 196;
    const torn = easeOut(part(k, 0.18, 0.9));
    const jolt = hump(part(k, 0, 0.22));
    const stamp = part(k, 0.42, 0.56);
    const red: Tone = ['#f0735a', '#d6452e', '#8f2414'];
    const cream = '#fbeed2';
    const card = (clip: string, extra: Shape[]) => group([
      path(ticketPath(x, y + 5, w, h, 10, 12), { fill: red[2] }),
      path(ticketPath(x, y, w, h, 10, 12), { fill: { down: true, stops: [red[0], red[1], mix(red[1], red[2], 0.5)] } }),
      path(ticketPath(x + 7, y + 7, w - 14, h - 14, 6, 7), { stroke: cream, sw: 1.5, o: 0.85 }),
      ...extra,
    ], { clip });
    const left = `M${x - 10} ${y - 10}H${cut}${tear(cut, y - 10, h + 30, 1).slice(`M${cut} ${y - 10}`.length)}V${y + h + 20}H${x - 10}Z`;
    const right = `M${W + 10} ${y - 10}H${cut}${tear(cut, y - 10, h + 30, 1).slice(`M${cut} ${y - 10}`.length)}V${y + h + 20}H${W + 10}Z`;
    const press = f.press * 3;
    return [
      shade(CX - torn * 20, y + h + 16, 110, 10, 0.35, '#7a4a10'),
      group([
        card(k > 0.18 ? left : box(x - 10, y - 10, w + 20, h + 30, 0.1), [
          label(x + 70, y + 28, 11, 'ADMIT ONE', cream, { face: 'serif', spacing: 3 }),
          // A longer name gets smaller letters, so it stays between the notch and the stamp.
          label(x + 72, y + 60, Math.min(24, 180 / Math.max(1, f.text.length)), f.text, '#fff8e8', { face: 'serif' }),
          line(x + 32, y + 72, x + 120, y + 72, cream, 1.2, { o: 0.7 }),
          ...[x + 28, x + 132].map((sx) => path(star(sx, y + 46, 5, 6, 2.6), { fill: cream, o: 1 - stamp })),
          line(cut, y + 6, cut, y + h - 6, cream, 2, { dash: '2 5', o: 1 - part(k, 0.16, 0.2) }),
        ]),
        group([
          tick(0, 0, 24, '#173a7a', part(k, 0.5, 0.7)),
          circle(0, 0, 21, { stroke: '#173a7a', sw: 3 }), circle(0, 0, 16.5, { stroke: '#173a7a', sw: 1.2 }),
        ], { t: `${move(x + 150, y + 46)} ${turn(-14)} scale(${n2(lerp(1.8, 1, easeOut(stamp)))})`, o: stamp > 0 ? 0.85 : 0 }),
      ], { t: `${scaleAt(CX, y + h, 1 + jolt * 0.03, 1 - jolt * 0.1)} ${move(0, press)}` }),
      group([
        card(right, [label(0, 0, 12, 'No. 0042', cream, { face: 'mono', t: `${move(cut + 24, y + h / 2)} ${turn(-90)}` })]),
      ], { t: `${move(torn * 40 + jolt * 2, torn * torn * 110 + press)} ${turn(torn * 50, cut, y + h)}`, o: 1 - part(k, 0.78, 0.95) }),
    ];
  },
};

/** A neon-yellow key in print with a plus block: pressed, it closes on its black shadow and the plus gives a spin; added,
 *  pink, cyan and green blocks crash in from the side to fill the block and the plus turns into a tick. `v` 0 to 1 follows
 *  added. */
export const addTick: ButtonLook = {
  ...board, sound: 'clunk', hit: [30, 58, 219, 69],
  stage: { fill: { angle: 80, stops: ['#fbf8ee', '#f1ead6'] } },
  draw(f) {
    const k = clamp(f.v);
    const [x, y, w, h] = [30, 58, 212, 62];
    const d = f.press * 7;
    const [fx, fy] = [x + d, y + d];
    const bx = fx + w - h;
    // The blocks arrive one after another, from the right, with a jagged leading edge.
    const blocks: [number, number, string, number][] = [[0, 0, '#ff8fc8', 0], [h / 2, 0, '#7fe07a', 0.15], [0, h / 2, '#55d6e0', 0.3], [h / 2, h / 2, '#ffe14b', 0.45]];
    return [
      rect(x + 7, y + 7, w, h, 4, { fill: '#141416' }),
      rect(fx, fy, w, h, 4, { fill: '#e6f53a' }),
      group(blocks.map(([bx0, by0, c, at]) => {
        const s = easeOut(part(k, at * 0.6, at * 0.6 + 0.5));
        return rect(bx + bx0 + (1 - s) * 120, fy + by0, h / 2, h / 2, 0, { fill: c, o: s > 0 ? 1 : 0 });
      }), { clip: box(bx, fy, h, h, 0.1) }),
      ...(k > 0.5 ? [line(bx, fy + h / 2, bx + h, fy + h / 2, '#141416', 2.5), line(bx + h / 2, fy, bx + h / 2, fy + h, '#141416', 2.5)] : []),
      rect(fx, fy, w, h, 4, { stroke: '#141416', sw: 3 }),
      line(bx, fy, bx, fy + h, '#141416', 3),
      line(fx + 8, fy + 6, bx - 10, fy + 6, '#ffffff', 2.5, { o: 0.55 }),
      label(fx + (w - h) / 2, fy + h / 2 + 7, 20, f.text, '#141416'),
      group([line(0, -11, 0, 11, '#141416', 4), line(-11, 0, 11, 0, '#141416', 4)],
        { t: `${move(bx + h / 2, fy + h / 2)} ${turn(k * 135 + hump(f.press) * 30)} scale(${n2(1 - part(k, 0.3, 0.6))})` }),
      group([circle(0, 0, 15, { fill: '#ffffff' }), tick(0, 0, 18, '#141416', part(k, 0.5, 1))], { t: `${move(bx + h / 2, fy + h / 2)} scale(${n2(easeBack(part(k, 0.45, 0.9)))})`, o: k > 0.45 ? 1 : 0 }),
    ];
  },
};

/** A clipboard on a desk with a code on its paper: copied, the code is selected, a copy of the paper lifts off and a green
 *  badge lands on the clip. `v` 0 to 1 once. */
export const clipboard: ButtonLook = {
  ...board, ms: 1100, sound: 'click', hit: [46, 26, 188, 140],
  stage: { fill: { angle: 90, stops: ['#b57a48', '#9a6035', '#7d4a27'] }, dark: true, draw: (w, h) => range(14).map((i) => path(`M0 ${i * 15 + 4}C${w * 0.3} ${i * 15 + 4 + rand(i) * 8} ${w * 0.6} ${i * 15 - 4 + rand(i, 2) * 8} ${w} ${i * 15 + 6}`, { stroke: '#5a3016', sw: 1 + rand(i, 3) * 1.5, o: 0.25 })) },
  draw(f) {
    const k = f.v;
    const lift = part(k, 0.15, 0.75);
    const sel = easeOut(part(k, 0, 0.25));
    const sink = f.press * 2;
    const code = label(CX, 110, 32, f.text, '#1d2433', { face: 'mono', spacing: 3 });
    const paper = (o: number, t?: string, top: Shape[] = []) => group([
      rect(62, 46, 156, 108, 3, { fill: { down: true, stops: ['#ffffff', '#f5f3ee'] } }),
      ...range(3).map((i) => line(76, 124 + i * 9, i === 2 ? 150 : 204, 124 + i * 9, '#d3d8e2', 1.6)),
      ...top,
    ], { o, t });
    return [
      shade(CX, 170, 110, 9, 0.5, '#2a1404'),
      ...slab(46, 26, 188, 140, 12, ['#d9ab74', '#c08a52', '#7f5126'], 6),
      group([paper(1)], { t: move(0, sink) }),
      rect(CX - 72, 82 + sink, 144 * sel, 36, 5, { fill: '#9cc8ff', o: k > 0 ? 0.7 * (1 - part(k, 0.8, 1)) : 0 }),
      group([code], { t: move(0, sink) }),
      paper(k > 0 ? 1 - lift : 0, `${move(lift * 30, -lift * 46)} ${turn(lift * 10, CX, 100)} ${scaleAt(CX, 100, 1 + lift * 0.1)}`, [code]),
      // The steel clip, riveted.
      shade(CX, 50, 44, 6, 0.4),
      path('M110 18H170L176 44H104Z', { fill: brushed(STEEL, 90) }),
      rect(122, 10, 36, 14, 7, { fill: 'none', stroke: brushed(STEEL, 90), sw: 4 }),
      circle(116, 36, 2.6, { fill: STEEL[2] }), circle(164, 36, 2.6, { fill: STEEL[2] }),
      group([circle(0, 0, 15, { fill: round(['#7af0bd', '#14b77a', '#0a7a52']) }), tick(0, 0, 16, '#ffffff', part(k, 0.55, 0.9))],
        { t: `${move(188, 30)} scale(${n2(easeBack(part(k, 0.45, 0.8)))})`, o: k > 0.45 ? 1 : 0 }),
    ];
  },
};

// ---- PressButton finishes: one press, drawn at the original's level of material. ----

export interface PressLook extends ButtonLook { finish: 'frost' | 'mono' | 'soft' }
/** A thick keycap of blue ice: it sinks a little, spreads a little, and a glint runs over it. */
export const frost: PressLook = {
  ...board, finish: 'frost', sound: 'click', hit: [30, 46, 220, 90], pill: true,
  stage: { fill: { angle: 120, stops: ['#f3f9fd', '#e3f0f8', '#d3e6f2'] }, draw: (w, h) => range(10).map((i) => path(star(rand(i, 2) * w, rand(i, 3) * h, 6, 5 + rand(i) * 5, 1), { fill: '#ffffff', o: 0.7 })) },
  draw(f) {
    const p = f.press;
    const [x, y, w, h] = [30, 46, 220, 78];
    const depth = 12 - p * 7;
    const top = y + (12 - depth);
    return [
      shade(CX, y + h + 18, 120 + p * 6, 12, 0.35 - p * 0.1, '#2f6a92'),
      group([
        rect(x, top + depth, w, h, 32, { fill: { down: true, stops: ['#4f98c6', '#2f6f9c'] } }),
        rect(x, top, w, h, 32, { fill: { down: true, stops: ['#dff4ff', '#a9def6', '#79bde3'] } }),
        rect(x + 2, top + 2, w - 4, h - 4, 30, { stroke: { down: true, stops: [['#ffffff', 0, 0.95], ['#ffffff', 0.4, 0.1], ['#ffffff', 1, 0.45]] }, sw: 2 }),
        shine(pill(x + 24, top + 6, w - 48, 22), 0.55),
        ...[[x + 30, top + 18], [x + w - 34, top + h - 22]].map(([a, b]) => path(star(a, b, 6, 5, 1), { fill: '#ffffff', o: 0.8 })),
        path(BOLT, { stroke: '#123e52', sw: 2, fill: 'none', t: `${move(x + 54, top + h / 2)} scale(1.6)` }),
        label(CX + 18, top + h / 2 + 8, 22, f.text, '#123e52'),
      ], { t: scaleAt(CX, y + h + 12, 1 + p * 0.02, 1 - p * 0.035) }),
    ];
  },
};
/** A black key in a white case with a lip under it, as in print: it drops and flattens onto the lip. */
export const mono: PressLook = {
  ...board, finish: 'mono', sound: 'click', hit: [24, 36, 236, 114],
  stage: { fill: { radial: true, stops: ['#ffffff', '#f2f2f2'] } },
  draw(f) {
    const p = f.press;
    const [x, y, w, h] = [24, 36, 232, 108];
    const lip = 6 - p * 5;
    return [
      rect(x + 4, y + 6, w, h, 2, { fill: '#171717' }),
      rect(x, y, w, h, 2, { fill: '#ffffff', stroke: '#171717', sw: 2.5 }),
      line(x + 10, y + h - 10, x + w - 10, y + h - 10, '#bdbdbd', 1),
      rect(x + 22, y + 22 + 6, w - 44, 62, 1, { fill: '#5a5a5a' }),
      group([
        rect(x + 22, y + 22, w - 44, 62, 1, { fill: '#171717' }),
        line(x + 28, y + 26, x + w - 28, y + 26, '#ffffff', 1, { o: 0.25 }),
        label(CX, y + 22 + 40, 28, f.text, '#ffffff'),
      ], { t: `${move(0, 6 - lip)} ${scaleAt(CX, y + 84, 1, 1 - p * 0.06)}` }),
    ];
  },
};
/** A soft keycap in a hollow of the same grey: lit from the top left, it sinks into the hollow and its shadow closes up;
 *  a green light on the base shows it is down. */
export const soft: PressLook = {
  ...board, finish: 'soft', sound: 'click', hit: [18, 36, 244, 116],
  stage: { fill: '#e7e7e3' },
  draw(f) {
    const p = f.press;
    const [x, y, w, h] = [18, 36, 244, 116];
    const [cx, cy, cw, ch] = [38, 52 + p * 8, 204, 72];
    return [
      group([rect(x - 6, y - 6, w, h, 40, { fill: '#ffffff', o: 0.9 })], { blur: 8 }),
      group([rect(x + 8, y + 10, w, h, 40, { fill: '#a7ad9f', o: 0.55 })], { blur: 10 }),
      rect(x, y, w, h, 40, { fill: '#e7e7e3' }),
      rect(x + 10, y + 10, w - 20, h - 20, 32, { fill: { down: true, stops: ['#cfd0ca', '#e2e2de', '#f4f4f1'] } }),
      group([rect(cx + 6 - p * 4, cy + 10 - p * 7, cw, ch, 26, { fill: '#8f9888', o: 0.5 - p * 0.15 })], { blur: 9 - p * 6 }),
      group([
        rect(cx, cy, cw, ch, 26, { fill: { angle: 35, stops: ['#fbfbf8', '#ecece8', '#d9dad4'] } }),
        rect(cx + 1, cy + 1, cw - 2, ch - 2, 25, { stroke: { angle: 35, stops: [['#ffffff', 0, 1], ['#ffffff', 0.5, 0.2], ['#9aa093', 1, 0.4]] }, sw: 1.5 }),
        label(CX, cy + ch / 2 + 8, 24, f.text, '#2f443b'),
      ], { t: scaleAt(CX, cy + ch, 1, 1 - p * 0.085) }),
      circle(CX, y + h - 12, 3, { fill: p > 0.4 ? '#3fa877' : '#c4c6bf' }),
      glow(CX, y + h - 12, 10, '#3fa877', p > 0.4 ? 0.8 : 0),
    ];
  },
};

