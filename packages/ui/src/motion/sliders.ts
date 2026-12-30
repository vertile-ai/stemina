// Slider scenes, for <Slider look={…}> on both platforms. Each fills its container's width and draws one object whose
// thumb travels between `pad` and `w - pad`: the input under the scene maps the finger to that same span. Objects keep
// their own colours in every look; only `drop`'s groove follows the page, because products show it on plain panels.
import { HEAT, heat } from './colors';
import { BRASS, glow, INK, recess, round, shade, slab, STEEL, tone, WATER, type Tone } from './material';
import { arc, box, circle, clamp, easeBack, ellipse, group, hump, label, lerp, line, mix, move, n2, part, path, polar, poly, rand, range, rect, rays, scaleAt, star, turn, type Frame, type Scene, type Shape } from './scene';

export interface SliderLook extends Scene {
  /** Half the thumb's width: the value runs from `pad` to `w - pad`. */
  pad: number;
  /** The scene prints the value, so the label row shows only the label. */
  readout?: boolean;
}
const at = (f: Frame, pad: number, v = f.v) => pad + clamp(v) * (f.w - 2 * pad);
const WHITE: Tone = ['#ffffff', '#eef1f6', '#a9b2c3'];

/** A glossy round thumb with its contact shadow, and a coloured core. It swells a little under the finger. */
function cap(x: number, y: number, r: number, t: Tone, press: number, core?: string): Shape[] {
  return [
    shade(x, y + r * 0.85, r * 1.15, r * 0.42, 0.45),
    group([
      circle(x, y + r * 0.12, r, { fill: t[2] }),
      circle(x, y, r, { fill: round(t) }),
      ellipse(x - r * 0.28, y - r * 0.46, r * 0.4, r * 0.18, { fill: '#ffffff', o: 0.85 }),
      ...(core ? [circle(x, y, r * 0.4, { fill: core, stroke: { down: true, stops: [['#000000', 0, 0.3], ['#ffffff', 1, 0.7]] }, sw: 1.2 })] : []),
    ], { t: scaleAt(x, y, 1 + press * 0.12) }),
  ];
}
/** A value pill with a point at the bottom (`y` is its middle), in mono print. */
function tag(x: number, y: number, text: string, fill: string, ink: string, size = 12): Shape[] {
  const w = Math.max(34, text.length * size * 0.62 + 16);
  const s = w / 2 - 14;
  return [
    shade(x, y + 15, w * 0.45, 4, 0.25),
    path(`M${n2(x - w / 2 + 8)} ${y - 10}h${n2(w - 16)}a8 8 0 0 1 8 8v4a8 8 0 0 1 -8 8h${n2(-s)}l-6 6l-6 -6h${n2(-s)}a8 8 0 0 1 -8 -8v-4a8 8 0 0 1 8 -8z`, { fill }),
    label(x, y + size * 0.36, size, text, ink, { face: 'mono' }),
  ];
}
/** The fill of a track up to `x`, with a line of light along its top. */
function fillTo(x0: number, y: number, w: number, h: number, x: number, fill: Parameters<typeof rect>[5]['fill']): Shape {
  return group([
    rect(x0, y - h / 2, w, h, h / 2, { fill }),
    rect(x0 + 2, y - h / 2 + 1, w - 4, h * 0.38, h / 4, { fill: '#ffffff', o: 0.35 }),
  ], { clip: box(x0 - 1, y - h / 2 - 1, Math.max(h, x - x0 + 1), h + 2, h / 2) });
}

/** A teardrop whose point sits at 0, 0: a round head of radius 30 on a tapered neck. */
const PIN = 'M0 0C-5-10-30-26-30-47a30 30 0 0 1 60 0C30-26 5-10 0 0Z';
function dropLook(hot: boolean): SliderLook {
  return {
    h: 124, pad: 18, bleed: 20, readout: true,
    stage: hot ? {
      fill: { angle: 90, stops: ['#fbf8ff', '#efeaf8'] },
      draw: (w, h) => [glow(w * 0.1, h * 0.7, h * 0.55, '#5f8dff', 0.22), glow(w * 0.92, h * 0.6, h * 0.6, '#ff6a5a', 0.28)],
    } : undefined,
    draw(f) {
      const y = 104;
      const x = at(f, 18) + f.over * 9;
      const v = clamp(f.v);
      const t: Tone = hot ? tone(heat(v)) : WATER;
      const thin = 12 * (1 - Math.abs(f.over) * 0.4);
      const text = f.text.replace(' ', '');
      // Like a drop of liquid, it leans back against the movement and stretches with speed.
      const lean = clamp(-f.vel * 16, -26, 26);
      const stretch = clamp(Math.abs(f.vel) * 0.12, 0, 0.18);
      const grow = 1 + f.press * 0.06;
      return [
        ...recess(0, y - thin / 2, f.w, thin, thin / 2, f.c.track),
        fillTo(0, y, f.w, thin, x, hot ? { stops: HEAT } : { stops: [WATER[0], WATER[1]] }),
        group([
          shade(0, -1, 12, 3.5, 0.35),
          path(PIN, { fill: t[2], t: move(0, 2) }),
          path(PIN, { fill: { radial: true, x: 0.36, y: 0.3, r: 0.85, stops: [[t[0], 0], [t[1], 0.55], [t[2], 1]] } }),
          ellipse(-12, -62, 9, 5, { fill: '#ffffff', o: 0.55, t: turn(-32, -12, -62) }),
          circle(16, -36, 2.4, { fill: '#ffffff', o: 0.5 }),
          label(0, -41.5, text.length > 5 ? 13 : 15, text, '#ffffff', { face: 'mono' }),
        ], { t: `${move(x, y - 15)} ${turn(lean)} scale(${n2((1 - stretch * 0.5) * grow)} ${n2((1 + stretch) * grow)})` }),
        ...cap(x, y, 14, WHITE, f.press, t[1]),
      ];
    },
  };
}
/** A droplet over the thumb carries the value, leans back and stretches with speed. The default look. */
export const drop = dropLook(false);
/** The droplet on a cold to hot track, for temperature. */
export const heatDrop = dropLook(true);

/** A frosted ice slab with a groove, a silver cap, a speaker and the number. For volume. */
export const ice: SliderLook = {
  h: 100, pad: 60, readout: true,
  stage: { fill: { angle: 70, stops: ['#f5fafd', '#dfedf5'] }, draw: (w, h) => [glow(w * 0.3, h * 0.2, h * 0.7, '#ffffff', 0.9)] },
  draw(f) {
    const { w } = f;
    const x = at(f, 60);
    const y = 48;
    const v = clamp(f.v);
    const ink = '#123e52';
    return [
      shade(w / 2, 88, w * 0.48, 9, 0.4, '#2a5d78'),
      ...slab(2, 16, w - 4, 64, 24, ['#f2fbff', '#a9d8ec', '#4f8fb0'], 6),
      rect(10, 19, w - 20, 22, 14, { fill: { down: true, stops: [['#ffffff', 0, 0.7], ['#ffffff', 1, 0]] } }),
      path(poly([[19, y - 5], [24, y - 5], [31, y - 11], [31, y + 11], [24, y + 5], [19, y + 5]]), { fill: ink }),
      ...range(3).map((i) => path(arc(31, y, 5 + i * 4.5, 50, 130), { stroke: ink, sw: 2, o: v > i / 3 ? 0.9 : 0.2 })),
      ...recess(50, y - 4, w - 100, 8, 4, { down: true, stops: ['#1f5670', '#2f7393'] }),
      fillTo(50, y, w - 100, 8, x, { stops: ['#5cc4ec', '#dff6ff'] }),
      ...cap(x, y, 11, ['#ffffff', '#d4e9f4', '#7aa6bf'], f.press),
      label(w - 26, y + 6, 16, f.text.split(' ')[0], ink),
    ];
  },
};

/** Sound bars in a dark glass bar; bars near the thumb stretch and passed ones light up, and the backlight under the
 *  glass grows with the value. For volume or brightness. */
export const wave: SliderLook = {
  h: 116, pad: 28, readout: true,
  stage: { fill: { radial: true, y: 0.7, r: 0.9, stops: ['#24123a', '#0c0818', '#050409'] }, dark: true },
  draw(f) {
    const x = at(f, 28);
    const v = clamp(f.v);
    const n = Math.max(12, Math.floor((f.w - 56) / 6));
    const gap = (f.w - 56) / (n - 1);
    return [
      group([ellipse(f.w / 2, 96, f.w * 0.46, 14, { fill: { stops: ['#4f7bff', '#ff3d8b'] } })], { blur: 14, o: 0.25 + 0.65 * v }),
      rect(0, 48, f.w, 44, 22, { fill: { down: true, stops: [['#ffffff', 0, 0.16], ['#ffffff', 0.5, 0.04], ['#ff6aa8', 1, 0.16]] }, stroke: { down: true, stops: [['#ffffff', 0, 0.5], ['#ffffff', 0.6, 0.1], ['#ff8cc0', 1, 0.5]] }, sw: 1.2 }),
      rect(16, 51, f.w - 32, 8, 4, { fill: '#ffffff', o: 0.12 }),
      ...range(n).map((i) => {
        const bx = 28 + i * gap;
        const near = Math.exp(-(((bx - x) / 34) ** 2)) * (9 + 8 * f.press);
        const h = 4 + rand(i) * 9 + near + (f.still ? 0 : Math.sin(f.t * 8 + i * 1.7) * 2.2 * f.press);
        return line(bx, 70 - h / 2, bx, 70 + h / 2, bx <= x ? mix('#45d4ff', '#c06bff', i / n) : '#ffffff', 2.6, { o: bx <= x ? 1 : 0.25 });
      }),
      group([rect(x - 8, 40, 16, 60, 8, { fill: '#ff6aa8' })], { blur: 8, o: 0.5 * f.press }),
      shade(x, 101, 12, 3, 0.6),
      rect(x - 7, 42, 14, 56, 7, { fill: { stops: ['#ffffff', '#dfe3ee'] } }),
      rect(x - 4, 45, 3, 48, 1.5, { fill: '#ffffff' }),
      ...tag(x, 22, f.text, '#ffffff', '#1a0f2c'),
    ];
  },
};

/** A rubber band between two brass pegs: the thumb lifts it while held, it snaps back and wobbles. */
export const elastic: SliderLook = {
  h: 116, pad: 30, readout: true,
  stage: { fill: { angle: 80, stops: ['#f7f3ff', '#e7defb'] } },
  draw(f) {
    const x = at(f, 30) + f.over * 14;
    const y = 82 - f.press * 26 + clamp(f.vel * 1.4, -7, 7);
    const sw = 8 - f.press * 2.4 - Math.abs(f.over) * 3;
    // The band sags a little at rest; a gradient stroke also needs a box with some height.
    const left = `M14 82Q${n2((14 + x) / 2)} 86 ${n2(x)} ${n2(y)}`;
    const right = `M${n2(x)} ${n2(y)}Q${n2((x + f.w - 14) / 2)} 86 ${f.w - 14} 82`;
    const over = Math.abs(f.over) > 0.05;
    return [
      shade(f.w / 2, 104, f.w * 0.45, 5, 0.18, '#3c2a7a'),
      group([path(left + right.slice(right.indexOf('Q')), { stroke: '#3c2a7a', sw })], { blur: 3, o: 0.2, t: move(0, 8) }),
      path(right, { stroke: { down: true, stops: ['#d9d3ea', '#a79fc2'] }, sw }),
      path(left, { stroke: { stops: ['#3d7bff', '#8b5cff'] }, sw }),
      path(left, { stroke: '#ffffff', sw: sw * 0.25, o: 0.5, t: move(0, -sw * 0.22) }),
      ...[14, f.w - 14].flatMap((px) => [shade(px, 100, 11, 3.5, 0.45), rect(px - 3, 82, 6, 18, 3, { fill: { stops: [BRASS[0], BRASS[1], BRASS[2]] } }), circle(px, 82, 8, { fill: round(BRASS) }), circle(px - 2.5, 79.5, 2.2, { fill: '#ffffff', o: 0.8 })]),
      ...cap(x, y, 15, WHITE, f.press, over ? '#ff4d5e' : '#6a5cff'),
      ...tag(x, y - 34, f.text, over ? '#ff4d5e' : '#2a2140', '#ffffff'),
    ];
  },
};

/** A big glass lens over a ruler lit by a glowing band magnifies the marks under it. The ruler reads 0 to 100. */
export const lens: SliderLook = {
  h: 136, pad: 34, readout: true,
  stage: {
    fill: { radial: true, y: 0.5, r: 0.9, stops: ['#1a2656', '#0b1030', '#060818'] }, dark: true,
    draw: (w, h) => [...range(Math.ceil(w / 18)).map((i) => line(i * 18, 0, i * 18, h, '#8fb0ff', 1, { o: 0.07 })), ...range(Math.ceil(h / 18)).map((i) => line(0, i * 18, w, i * 18, '#8fb0ff', 1, { o: 0.07 }))],
  },
  draw(f) {
    const x = at(f, 34);
    const y = 84;
    const n = 40;
    const gap = (f.w - 68) / n;
    const color = (tx: number) => mix('#5f9bff', '#ff6fb4', clamp(tx / f.w));
    const tick = (tx: number, i: number, k: number, sw: number) => line(tx, y, tx, y - (i % 10 ? (i % 5 ? 9 : 14) : 20) * k, color(tx), sw);
    const ruler = range(n + 1).map((i) => tick(34 + i * gap, i, 1, 1.6));
    const mag = range(n + 1).map((i) => { const tx = 34 + i * gap; return tick(x + (tx - x) * 2.3, i, 1.9, 2.6); });
    const r = 40;
    const cy = y - 12;
    const band = { stops: ['#3d6dff', '#9a5cff', '#ff4f9e'] };
    return [
      group([rect(24, y - 26, f.w - 48, 30, 15, { fill: band })], { blur: 14, o: 0.55 }),
      rect(34, y - 22, f.w - 68, 22, 6, { fill: band, o: 0.14 }),
      group(ruler, { blur: 3, o: 0.8 }), ...ruler,
      rect(34, y, f.w - 68, 2, 1, { fill: band }),
      ...[0, 25, 50, 75, 100].map((s) => label(at(f, 34, s / 100), y + 17, 10, String(s), '#a9b8e8', { face: 'mono' })),
      shade(x, cy + r + 10, r * 0.9, 6, 0.6),
      circle(x, cy, r, { fill: '#0a1233', o: 0.78 }),
      group([...mag, line(x, cy - r, x, cy + r, '#ffffff', 1.2, { o: 0.6 })], { clip: `M${n2(x - r + 1)} ${cy}a${r - 1} ${r - 1} 0 1 0 ${2 * r - 2} 0a${r - 1} ${r - 1} 0 1 0 ${-(2 * r - 2)} 0z` }),
      circle(x, cy, r, { fill: { radial: true, x: 0.32, y: 0.25, r: 0.9, stops: [['#ffffff', 0, 0.28], ['#ffffff', 0.5, 0.04], ['#9fb8ff', 1, 0.18]] }, stroke: { angle: 60, stops: [['#ffffff', 0, 0.95], ['#ffffff', 0.5, 0.25], ['#c4b5ff', 1, 0.8]] }, sw: 3 }),
      path(arc(x, cy, r - 7, 290, 340), { stroke: '#ffffff', sw: 3.5, o: 0.7 }),
      ...tag(x, 16, f.text, '#ffffff', '#0b1230'),
    ];
  },
};

/** A glossy ball with a face rolls along the track from cross to happy. For "how sure are you?". */
export const mood: SliderLook = {
  h: 116, pad: 30, readout: true,
  stage: { fill: { angle: 75, stops: ['#fff3e6', '#fcdcc3'] } },
  draw(f) {
    const x = at(f, 30);
    const v = clamp(f.v);
    const face = v < 0.5 ? mix('#ff8a3d', '#ffc93c', v * 2) : mix('#ffc93c', '#34c46e', v * 2 - 1);
    const y = 76;
    const look = clamp(f.vel * 2, -3, 3);
    const bend = lerp(-7, 8, v);
    const ink = '#3a2414';
    const sq = clamp(Math.abs(f.vel) * 0.05, 0, 0.12);
    return [
      ...recess(0, y - 6, f.w, 12, 6, { down: true, stops: ['#e9c7aa', '#f6dcc6'] }),
      fillTo(0, y, f.w, 12, x, { stops: ['#ff8a3d', face] }),
      ...range(6).map((i) => circle(at(f, 30, i / 5), y, 2, { fill: '#ffffff', o: 0.7 })),
      shade(x, y + 22, 22, 5, 0.35, '#7a3a10'),
      group([
        circle(x, y - 6, 24, { fill: round(tone(face)) }),
        ellipse(x - 10 + look, y - 9, 3, 3.8, { fill: ink }), ellipse(x + 8 + look, y - 9, 3, 3.8, { fill: ink }),
        line(x - 14 + look, y - 17 + (1 - v) * 3, x - 6 + look, y - 16 - (1 - v) * 2, ink, 2.2, { o: clamp(1 - v * 2.5) }),
        line(x + 4 + look, y - 16 - (1 - v) * 2, x + 12 + look, y - 17 + (1 - v) * 3, ink, 2.2, { o: clamp(1 - v * 2.5) }),
        path(`M${n2(x - 8 + look)} ${n2(y + 2 - bend / 3)}Q${n2(x + look)} ${n2(y + 2 + bend)} ${n2(x + 8 + look)} ${n2(y + 2 - bend / 3)}`, { stroke: ink, sw: 2.6 }),
        ellipse(x - 15 + look, y - 1, 4, 2.5, { fill: '#ff5f7a', o: clamp(v * 2 - 1) * 0.7 }), ellipse(x + 13 + look, y - 1, 4, 2.5, { fill: '#ff5f7a', o: clamp(v * 2 - 1) * 0.7 }),
        ellipse(x - 9, y - 22, 8, 4, { fill: '#ffffff', o: 0.7, t: turn(-25, x - 9, y - 22) }),
      ], { t: `${turn(clamp(f.vel * 16, -18, 18), x, y - 6)} ${scaleAt(x, y + 18, 1 + sq, 1 - sq)}` }),
      ...tag(x, 26, f.text, ink, '#ffffff'),
    ];
  },
};

/** A glowing line with stops that pull a glass capsule in, with a ring of light as it lands, and the stops' names under
 *  them, the current one brightest. Give one name per stop, for 3 to 7 choices. */
export const detents = (names: string[]): SliderLook => ({
  h: 112, pad: 28, readout: true, sound: 'tick',
  stage: { fill: { radial: true, y: 0.45, r: 0.9, stops: ['#14254a', '#08101f', '#04070e'] }, dark: true },
  draw(f) {
    const x = at(f, 28);
    const n = names.length > 1 ? names.length - 1 : clamp(f.n || 4, 2, 10);
    const y = 50;
    const k = clamp(f.v) * n;
    // 1 on a stop, 0 between stops: the capsule glows as it lands.
    const near = clamp(1 - Math.abs(k - Math.round(k)) / 0.3);
    const lit = { stops: ['#38a8ff', '#8a7dff'] };
    return [
      line(28, y, f.w - 28, y, '#243250', 4),
      group([line(28, y, x, y, '#5aa0ff', 6)], { blur: 5, o: 0.7 }),
      rect(26, y - 2, Math.max(4, x - 26), 4, 2, { fill: lit }),
      ...range(n + 1).map((i) => { const p = at(f, 28, i / n); return circle(p, y, p <= x + 1 ? 4.5 : 3.5, { fill: p <= x + 1 ? '#bfe0ff' : '#3a4a6e' }); }),
      ...(names.length > 1
        ? names.map((s, i) => label(at(f, 28, i / n), y + 40, i === Math.round(k) ? 14 : 11, s, i === Math.round(k) ? '#ffffff' : '#6f80a8', { face: 'mono' }))
        : [label(x, y + 40, 13, f.text, '#ffffff', { face: 'mono' })]),
      circle(x, y, lerp(16, 26, near), { stroke: '#7fc4ff', sw: 2, o: near * 0.6 * (0.4 + 0.6 * f.press) }),
      group([rect(x - 13, y - 18, 26, 36, 11, { fill: '#5aa0ff' })], { blur: 10, o: 0.35 + 0.3 * near }),
      shade(x, y + 22, 14, 4, 0.6),
      rect(x - 11, y - 16, 22, 32, 10, { fill: { down: true, stops: ['#ffffff', '#dbe6f7'] }, stroke: '#ffffff', sw: 1 }),
      ...[-4, 0, 4].map((d) => line(x + d, y - 6, x + d, y + 6, '#6d86b0', 1.6)),
    ];
  },
});
/** Detents without names: the current value shows under the capsule. Pass `n` stops with the slider's step. */
export const snap = detents([]);

/** The sky itself: night with stars at the start, dusk in the middle, a warm day at the end, past the scene's edges so it
 *  fills the place it is shown in; the moon in the glass track turns into the sun. For brightness. */
export const daylight: SliderLook = {
  h: 156, pad: 36, bleed: 120, readout: true,
  stage: { fill: { down: true, stops: ['#4b5aa0', '#f29a78'] } },
  draw(f) {
    const { w } = f;
    const x = at(f, 36);
    const v = clamp(f.v);
    const sky = (a: string, b: string, c: string) => (v < 0.5 ? mix(a, b, v * 2) : mix(b, c, v * 2 - 1));
    const top = sky('#081133', '#4b5aa0', '#ffcf8a');
    const bottom = sky('#24387a', '#f29a78', '#fff4e2');
    const hill = sky('#0d1736', '#5b4a78', '#f0c58e');
    const y = 112;
    const B = 120;
    return [
      rect(-B, -B, w + 2 * B, 156 + 2 * B, 0, { fill: { down: true, stops: [top, bottom] } }),
      glow(lerp(-20, w + 20, v), lerp(150, -10, hump(v * 0.5 + 0.25) * v + (1 - v) * 0.2), 140, v > 0.5 ? '#ffe2a0' : '#9fb4ff', 0.25 + 0.3 * v),
      ...range(26).map((i) => circle(-60 + rand(i) * (w + 120), -40 + rand(i, 2) * 120, 0.8 + rand(i, 3) * 1.3, { fill: '#ffffff', o: clamp(1 - v * 2.4) * (0.5 + 0.5 * rand(i, 4)) })),
      ...range(4).map((i) => group([ellipse(0, 0, 26, 8, { fill: '#ffffff' }), ellipse(12, -6, 14, 8, { fill: '#ffffff' })], { o: 0.7 * hump(v * 0.9 + 0.05), t: move(-20 + i * (w + 40) / 3 + v * 18, -6 + (i % 2) * 20) })),
      path(`M${-B} 176Q${w * 0.25} 132 ${w * 0.55} 160T${w + B} 150V${156 + B}H${-B}Z`, { fill: hill }),
      rect(14, y - 18, w - 28, 36, 18, { fill: '#ffffff', o: 0.16 + 0.45 * v, stroke: '#ffffff', sw: 1.2 }),
      group([rect(14, y - 18, w - 28, 36, 18, { fill: { stops: [['#ffe6a8', 0, 0.2], ['#ffb447', 1, 0.9]] } })], { clip: box(14, y - 18, Math.max(36, x + 4), 36, 18), o: v }),
      glow(x, y, 34, v > 0.5 ? '#ffb020' : '#c9d4ff', 0.5),
      group([
        ...range(8).map((i) => { const [a, b] = polar(x, y, 15, i * 45); const [p, q] = polar(x, y, 15 + 5 * v, i * 45); return line(a, b, p, q, '#ff9d1c', 3, { o: clamp(v * 2 - 0.6) }); }),
        circle(x, y, 13, { fill: round(['#ffffff', '#e4e8f4', '#9aa4c4']) }),
        circle(x - 4, y - 3, 2.6, { fill: '#c3cadf' }), circle(x + 4, y + 3, 3.2, { fill: '#c3cadf' }), circle(x - 2, y + 6, 1.7, { fill: '#c3cadf' }),
        circle(x, y, 13, { fill: round(['#fff3b0', '#ffc233', '#e07a00']), o: clamp(v * 2 - 0.6) }),
      ], { t: turn(v * 140, x, y) }),
      label(w / 2, 50, 26, f.text, v < 0.6 ? '#ffffff' : '#8a4a12', { face: 'mono' }),
    ];
  },
};

/** Chunky blocks with black outlines fill one by one; at the top they turn green and a FULL stamp slams on. */
export const blocks: SliderLook = {
  h: 116, pad: 30, bleed: 16, readout: true, sound: 'tick',
  stage: {
    fill: '#f7f0dc',
    draw: (w, h) => [...range(Math.ceil(w / 14)).map((i) => line(i * 14, 0, i * 14, h, '#e4d8b8', 1)), ...range(Math.ceil(h / 14)).map((i) => line(0, i * 14, w, i * 14, '#e4d8b8', 1))],
  },
  draw(f) {
    const x = at(f, 30);
    const n = clamp(f.n || 10, 3, 12);
    const full = part(clamp(f.v), 0.985, 1);
    const ink = '#1b1b1b';
    const segW = (f.w - 24) / n;
    const shake = full === 1 && !f.still ? Math.sin(f.t * 60) * 1.6 * f.press : 0;
    return [group([
      rect(10, 48, f.w - 14, 38, 8, { fill: ink }),
      rect(4, 42, f.w - 14, 38, 8, { fill: '#ffffff', stroke: ink, sw: 3 }),
      ...range(n).map((i) => {
        const sx = 8 + i * segW;
        return rect(sx + 2, 46, segW - 4, 30, 4, { fill: (i + 0.5) / n <= clamp(f.v) ? (full ? '#35e08c' : '#ffd83b') : '#f1ece0', stroke: ink, sw: 2 });
      }),
      rect(x - 8, 38, 22, 52, 5, { fill: ink }),
      rect(x - 11, 34, 22, 52, 5, { fill: '#ffffff', stroke: ink, sw: 3 }),
      ...[-4, 0, 4].map((d) => line(x + d, 50, x + d, 70, ink, 2.2)),
      ...rays(x, 60, 34, full * f.press > 0.2 ? (f.t * 2) % 1 : 0, ink, 10, 2.5),
    ], { t: move(f.over * 6 + shake, 0) }),
    label(8, 24, 14, f.text, ink, { face: 'mono', anchor: 'start' }),
    group([rect(-26, -12, 52, 24, 4, { fill: ink }), label(0, 5, 13, 'FULL', '#35e08c')], { t: `${move(f.w - 34, 22)} ${turn(-8)} scale(${n2(easeBack(full))})`, o: full ? 1 : 0 }),
    ];
  },
};

/** Two steel rings hold a lit band between them. Use with <RangeSlider>. */
export const band: SliderLook = {
  h: 100, pad: 18, readout: true,
  stage: {
    fill: { angle: 120, stops: ['#1d1f26', '#0b0c10'] }, dark: true,
    draw: (w, h) => range(Math.ceil((w + h) / 38)).map((i) => line(i * 38 - h, h, i * 38, 0, '#ffffff', 14, { o: 0.025 })),
  },
  draw(f) {
    const a = at(f, 18, f.v2);
    const b = at(f, 18);
    const y = 64;
    const ring = (x: number) => [shade(x, y + 14, 15, 4, 0.7), circle(x, y + 1.5, 14, { fill: STEEL[2] }), circle(x, y, 14, { fill: round(STEEL) }), circle(x, y, 6.5, { fill: { down: true, stops: ['#050608', '#2a2d36'] } }), ellipse(x - 4, y - 8, 5, 2.4, { fill: '#ffffff', o: 0.9 })];
    return [
      ...recess(0, y - 5, f.w, 10, 5),
      group([rect(a, y - 6, b - a, 12, 0, { fill: '#ffffff' })], { blur: 6, o: 0.35 }),
      rect(a, y - 4, b - a, 8, 0, { fill: { down: true, stops: ['#ffffff', '#c9ced9'] } }),
      ...ring(a), ...ring(b),
      ...tag((a + b) / 2, 24, f.text, '#f2f3f6', '#15161b'),
    ];
  },
};

/** A white plank tips like a seesaw under a black ball that rolls to the value. */
export const seesaw: SliderLook = {
  h: 140, pad: 22, bleed: 10, readout: true,
  stage: { fill: { angle: 80, stops: ['#f0fbf5', '#d4f0e2'] } },
  draw(f) {
    const v = clamp(f.v);
    const mid = f.w / 2;
    const x = at(f, 22);
    const tilt = lerp(-1, 1, v) * 9 * (150 / Math.max(150, f.w / 2));
    const [hx, hy] = polar(x, 75, 8, v * 900);
    return [
      shade(mid, 128, f.w * 0.42, 8, 0.25, '#1d5c43'),
      path(poly([[mid, 94], [mid - 18, 126], [mid + 18, 126]]), { fill: { angle: 60, stops: ['#4a5260', '#1a1d24'] }, stroke: '#1a1d24', sw: 3 }),
      group([
        rect(4, 92, f.w - 8, 6, 3, { fill: '#b9c7c0' }),
        rect(4, 86, f.w - 8, 10, 5, { fill: { down: true, stops: ['#ffffff', '#e5ece8'] } }),
        fillTo(4, 91, f.w - 8, 10, x, { stops: ['#11b77a', '#3fe3a0'] }),
        shade(x, 87, 12, 3, 0.4),
        circle(x, 75, 13, { fill: round(INK) }),
        circle(hx, hy, 1.8, { fill: '#ffffff', o: 0.5 }),
        ellipse(x - 4, 70, 4.5, 2.6, { fill: '#ffffff', o: 0.8, t: turn(-30, x - 4, 70) }),
        ...tag(x, 44, f.text, '#14a86a', '#ffffff'),
      ], { t: turn(tilt, mid, 94) }),
    ];
  },
};

/** A photo in a camera editor: the landscape brightens and darkens as you slide, and the track fills from the middle.
 *  For values either way from zero. */
export const balance: SliderLook = {
  h: 170, pad: 26, readout: true,
  stage: { fill: { radial: true, y: 0.4, r: 0.9, stops: ['#2b2622', '#100f0e'] }, dark: true },
  draw(f) {
    const v = clamp(f.v);
    const x = at(f, 26);
    const mid = f.w / 2;
    const y = 152;
    return [
      ...photo(f.w, [rect(0, 0, f.w, 112, 0, { fill: v > 0.5 ? '#ffffff' : '#000000', o: Math.abs(v - 0.5) * 1.3 })]),
      label(4, 134, 15, f.text, '#ffffff', { face: 'mono', anchor: 'start' }),
      label(f.w - 4, 134, 11, 'EV', '#a39a90', { face: 'mono', anchor: 'end' }),
      line(26, y, f.w - 26, y, '#4a4540', 3),
      ...range(9).map((i) => line(at(f, 26, i / 8), y - 4, at(f, 26, i / 8), y + 4, '#5a544e', 1.4)),
      line(mid, y - 7, mid, y + 7, '#cfc6bc', 2),
      line(mid, y, x, y, '#ffa552', 3.4),
      ...cap(x, y, 8, ['#ffd8a8', '#ff9a3c', '#b85a10'], f.press),
    ];
  },
};

/** The same editor's white balance: the ruler slides under a fixed pointer and the photo cools or warms. For long ranges. */
export const dial: SliderLook = {
  h: 170, pad: 0, readout: true, sound: 'tick',
  stage: { fill: { radial: true, y: 0.4, r: 0.9, stops: ['#1f262b', '#0a0d0f'] }, dark: true },
  draw(f) {
    const v = clamp(f.v);
    const mid = f.w / 2;
    const n = clamp(f.n || 40, 10, 100);
    const tw = f.text.length * 7.4 + 14;
    return [
      ...photo(f.w, [rect(0, 0, f.w, 112, 0, { fill: v < 0.5 ? '#3d7dff' : '#ff8a2a', o: Math.abs(v - 0.5) * 0.75 })]),
      rect(f.w - tw - 8, 8, tw, 22, 11, { fill: '#000000', o: 0.55 }),
      label(f.w - 8 - tw / 2, 23, 12, f.text, '#ffffff', { face: 'mono' }),
      group(range(n + 1).map((i) => {
        const x = mid + (i - f.v * n) * 9;
        const far = clamp(Math.abs(x - mid) / mid);
        return line(x, 160, x, i % 5 ? 148 : 138, mix('#6aa2ff', '#ffb35c', i / n), i % 5 ? 1.4 : 2, { o: 1 - far * far });
      }), { clip: box(0, 126, f.w, 40, 6) }),
      path(poly([[mid - 6, 126], [mid + 6, 126], [mid, 134]]), { fill: '#ffffff' }),
      line(mid, 130, mid, 162, '#ffffff', 2),
    ];
  },
};
/** A landscape photo with a sun and two ridges, and `over` laid on top (the edit). */
function photo(w: number, over: Shape[]): Shape[] {
  return [
    shade(w / 2, 114, w * 0.48, 6, 0.6),
    group([
      rect(0, 0, w, 112, 0, { fill: { down: true, stops: ['#f2c69a', '#f8e0c4'] } }),
      circle(w * 0.64, 42, 20, { fill: '#f0975a' }),
      path(poly([[0, 78], [w * 0.18, 52], [w * 0.36, 70], [w * 0.56, 44], [w * 0.8, 72], [w, 56], [w, 112], [0, 112]]), { fill: '#86a59a' }),
      path(poly([[0, 96], [w * 0.22, 74], [w * 0.42, 92], [w * 0.66, 70], [w, 98], [w, 112], [0, 112]]), { fill: '#2f5a50' }),
      ...over,
    ], { clip: box(0, 0, w, 112, 12) }),
    rect(0.5, 0.5, w - 1, 111, 12, { stroke: '#ffffff', sw: 1, o: 0.15 }),
  ];
}

/** Gold stars light up one by one. For ratings. */
export const stars: SliderLook = {
  h: 56, pad: 22, bleed: 8, readout: true, sound: 'tick',
  draw(f) {
    const n = clamp(f.n || 4, 2, 9);
    return range(n + 1).flatMap((i) => {
      const x = at(f, 22, i / n);
      const lit = clamp(f.v * n - i + 1);
      const d = star(x, 26, 5, 18, 8.6);
      return [shade(x, 46, 14, 3, 0.25), group([
        path(d, { fill: f.c.track, stroke: f.c.lineStrong, sw: 2 }),
        path(d, { fill: round(['#fff3b0', '#ffc233', '#d97a00']), stroke: '#c46a00', sw: 2, o: lit }),
      ], { t: scaleAt(x, 26, 1 + hump(lit) * 0.3) })];
    });
  },
};
