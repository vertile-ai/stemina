// Volume scenes: more <Slider> looks (see ./sliders.ts), each an object that makes or shows sound and answers the slide.
// Every object is as wide as its container and carries its own rail, so the thumb sits under the finger: the value runs
// from `pad` to `w - pad`. The objects keep their colours in every look.
import { BRASS, brushed, glass, glow, INK, lit, recess, ripple, round, screw, shade, slab, STEEL, WOOD, type Tone } from './material';
import type { SliderLook } from './sliders';
import { arc, box, circle, clamp, disc, dotGrid, easeBack, ellipse, group, hump, label, lerp, line, mix, move, n2, part, path, polar, poly, rand, range, rect, turn, type Frame, type Shape } from './scene';

const at = (f: Frame, pad: number) => pad + clamp(f.v) * (f.w - 2 * pad);
/** Seconds of the clock, or 0 when still: the clock only runs while the slider is held or playing. */
const time = (f: Frame) => (f.still ? 0 : f.t);
const PAPER: Tone = ['#ffffff', '#f3f0ea', '#c9c2b6'];
/** A small brass cap that slides in a slot. */
const brassCap = (x: number, y: number, press: number): Shape[] => [
  shade(x, y + 12, 12, 3.5, 0.5),
  group([
    rect(x - 9, y - 11, 18, 24, 4, { fill: BRASS[2] }),
    rect(x - 9, y - 12, 18, 23, 4, { fill: brushed(BRASS, 0) }),
    line(x, y - 8, x, y + 7, '#5a3a10', 2),
  ], { t: `translate(${n2(x)} ${n2(y)}) scale(${n2(1 + press * 0.08)}) translate(${n2(-x)} ${n2(-y)})` }),
];
const speaker = (x: number, y: number, s: number, look: { fill: string; stroke?: string; sw?: number }) =>
  path(poly([[x - 7 * s, y - 4 * s], [x - 2 * s, y - 4 * s], [x + 5 * s, y - 10 * s], [x + 5 * s, y + 10 * s], [x - 2 * s, y + 4 * s], [x - 7 * s, y + 4 * s]]), look);

/** A white speaker box with a round dot grille: the holes open with the volume and pulse while you slide; a red mute
 *  key at zero. */
export const grille: SliderLook = {
  h: 172, pad: 52, readout: true,
  stage: { fill: { angle: 80, stops: ['#f4f0e8', '#e4ddcf'] } },
  draw(f) {
    const { w } = f;
    const x = at(f, 52);
    const v = clamp(f.v);
    const t = time(f);
    const cx = w / 2;
    const muted = f.v < 0.005;
    const holes: Shape[] = [];
    for (let gy = -6; gy <= 6; gy++) for (let gx = -6; gx <= 6; gx++) {
      const d = Math.hypot(gx, gy);
      if (d > 6.3) continue;
      const pulse = f.press * v * 0.8 * (0.5 + 0.5 * Math.sin(t * 10 - d * 0.9));
      holes.push(circle(cx + gx * 7.2, 64 + gy * 7.2, 1.3 + v * 0.9 + pulse, { fill: '#2b2925' }));
    }
    return [
      shade(cx, 166, w * 0.46, 8, 0.35),
      ...slab(0, 4, w, 152, 24, PAPER, 6),
      circle(cx, 64, 50, { fill: { radial: true, x: 0.4, y: 0.3, stops: ['#fbfaf7', '#e9e5dd'] }, stroke: { down: true, stops: [['#000000', 0, 0.12], ['#ffffff', 1, 0.9]] }, sw: 2 }),
      ...holes,
      ...slab(12, 120, 28, 24, 7, muted ? ['#ff8a72', '#e8402a', '#a8240f'] : PAPER, 3),
      speaker(24, 132, 0.7, { fill: muted ? '#ffffff' : '#5a554d' }),
      line(33, 127, 37, 137, muted ? '#ffffff' : '#5a554d', 1.6, { o: muted ? 1 : 0 }),
      ...recess(46, 129, w - 92, 6, 3, { down: true, stops: ['#c8c1b4', '#ddd7cc'] }),
      group([rect(46, 129, w - 92, 6, 3, { fill: '#e8402a' })], { clip: box(45, 128, Math.max(6, x - 45), 8, 3) }),
      shade(x, 140, 9, 2.5, 0.4),
      circle(x, 132, 7, { fill: round(PAPER), stroke: '#c9c2b6', sw: 0.8 }),
      label(w - 26, 136, 11, muted ? 'MUTE' : f.text, muted ? '#e8402a' : '#7d776c', { face: 'mono' }),
    ];
  },
};

/** A sage box with a thick black outline: the speaker sends out more waves and the six blocks fill; at the top a red
 *  "LOUD!" sticker slams on and the box shakes. */
export const loud: SliderLook = {
  h: 172, pad: 30, bleed: 14, readout: true,
  stage: { fill: { angle: 80, stops: ['#f5efe2', '#e9e0cc'] } },
  draw(f) {
    const { w } = f;
    const x = at(f, 30);
    const v = clamp(f.v);
    const top = part(v, 0.97, 1);
    const ink = '#1a1a1a';
    const shake = top === 1 && !f.still ? Math.sin(f.t * 70) * 2 * f.press : 0;
    const bw = (w - 36) / 6;
    const sx = w * 0.34;
    return [group([
      rect(8, 12, w - 10, 148, 16, { fill: ink }),
      rect(2, 4, w - 10, 148, 16, { fill: { down: true, stops: ['#b7d0bf', '#97b6a2'] }, stroke: ink, sw: 3.5 }),
      speaker(sx, 60, 2.2, { fill: '#f6c445', stroke: ink, sw: 3.5 }),
      ...range(3).map((i) => path(arc(sx + 12, 60, 16 + i * 11, 45, 135), { stroke: i === 2 && top ? '#e5412d' : ink, sw: 4, o: v > i / 3 + 0.05 ? 1 : 0.15 })),
      rect(14, 108, w - 34, 30, 7, { fill: '#f7f3ea', stroke: ink, sw: 3 }),
      ...range(6).map((i) => rect(18 + i * bw, 112, bw - 4, 22, 4, { fill: (i + 0.5) / 6 <= v + 0.02 ? (i > 3 ? '#e5412d' : '#f6c445') : '#e8e2d4', stroke: ink, sw: 2.5 })),
      rect(x - 4, 102, 10, 42, 3, { fill: ink }),
      rect(x - 6, 100, 10, 42, 3, { fill: '#ffffff', stroke: ink, sw: 2.5 }),
      label(w - 26, 34, 13, f.text, ink, { face: 'mono', anchor: 'end' }),
    ], { t: move(shake, 0) }),
    group([rect(-30, -13, 60, 26, 5, { fill: ink, t: move(3, 3) }), rect(-30, -13, 60, 26, 5, { fill: '#e5412d', stroke: ink, sw: 2.5 }), label(0, 6, 15, 'LOUD!', '#ffffff')],
      { t: `${move(w - 48, 66)} ${turn(-12)} scale(${n2(easeBack(top))})`, o: top ? 1 : 0 }),
    ];
  },
};

/** A VU meter in a wooden cabinet: a needle on a cream face swings with the level and shivers in the red. For decibels. */
export const meter: SliderLook = {
  h: 178, pad: 34, readout: true,
  stage: { fill: { radial: true, y: 0.4, r: 0.9, stops: ['#3b2616', '#170d06'] }, dark: true },
  draw(f) {
    const { w } = f;
    const x = at(f, 34);
    const v = clamp(f.v);
    const red = part(v, 0.78, 1);
    const cx = w / 2;
    const py = 120;
    const shiver = red > 0 && !f.still ? Math.sin(f.t * 47) * 1.6 * red : 0;
    const deg = lerp(-50, 50, v) + shiver;
    const face = box(16, 16, w - 32, 96, 10);
    const ink = '#2a1d12';
    return [
      shade(cx, 172, w * 0.46, 7, 0.6),
      ...slab(0, 4, w, 160, 18, WOOD, 7),
      ...range(6).map((i) => path(`M8 ${30 + i * 24}Q${w / 2} ${24 + i * 24 + Math.sin(i) * 8} ${w - 8} ${32 + i * 24}`, { stroke: '#2e1608', sw: 1.2, o: 0.35 })),
      ...recess(16, 16, w - 32, 96, 10, { down: true, stops: ['#fcf3da', '#ecd9ab'] }),
      group([
        path(arc(cx, py, 84, -50, 50), { stroke: ink, sw: 1.4 }),
        path(arc(cx, py, 80, 30, 50), { stroke: '#cf3a28', sw: 6 }),
        ...range(21).map((i) => { const a = -50 + i * 5; const [x1, y1] = polar(cx, py, 84, a); const [x2, y2] = polar(cx, py, i % 5 ? 78 : 72, a); return line(x1, y1, x2, y2, a > 30 ? '#cf3a28' : ink, i % 5 ? 1 : 1.8); }),
        label(22, 104, 11, 'VU', ink, { face: 'serif', anchor: 'start' }),
        label(w - 22, 104, 11, f.text, ink, { face: 'mono', anchor: 'end' }),
        circle(w - 28, 26, 3.5, { fill: '#ff4b2b', o: 0.25 + 0.75 * red }),
        glow(w - 28, 26, 12, '#ff4b2b', red * 0.8),
        line(cx, py, ...polar(cx, py, 90, deg), '#1a120c', 1.6),
      ], { clip: face }),
      ...glass(16, 16, w - 32, 96, 10),
      ellipse(cx, 112, 14, 6, { fill: lit(INK) }),
      ...recess(24, 135, w - 48, 6, 3),
      ...brassCap(x, 138, f.press),
    ];
  },
};

/** A studio channel strip: a brushed metal fader cap in a slot between two rows of level lights. */
export const fader: SliderLook = {
  h: 152, pad: 32, readout: true,
  stage: { fill: { radial: true, y: 0.4, r: 0.9, stops: ['#1f2228', '#0a0b0d'] }, dark: true },
  draw(f) {
    const { w } = f;
    const x = at(f, 32);
    const v = clamp(f.v);
    const t = time(f);
    const n = Math.floor((w - 36) / 9);
    const leds = (y: number, row: number) => {
      const level = v * (0.86 + 0.14 * Math.sin(t * 11 + row * 2));
      return range(n).map((i) => {
        const k = i / n;
        const color = k > 0.86 ? '#ff4a3a' : k > 0.68 ? '#ffd23b' : '#3ee08f';
        return rect(18 + i * 9, y, 6, 8, 1.5, k < level ? { fill: color } : { fill: mix(color, '#000000', 0.78) });
      });
    };
    return [
      shade(w / 2, 146, w * 0.46, 6, 0.6),
      rect(0, 4, w, 138, 14, { fill: brushed(['#4a4f5a', '#2a2e36', '#15171b'], 90), stroke: '#4d525c', sw: 1 }),
      ...[12, w - 12].flatMap((sx) => [...screw(sx, 14, 2.6), ...screw(sx, 132, 2.6, 80)]),
      group(leds(18, 0), { blur: 3, o: 0.5 }), ...leds(18, 0),
      ...range(11).map((i) => line(at({ ...f, v: i / 10 }, 32), 42, at({ ...f, v: i / 10 }, 32), i % 5 ? 46 : 40, '#8d93a0', 1.2)),
      ...recess(20, 60, w - 40, 8, 4),
      shade(x, 82, 16, 4, 0.7),
      rect(x - 12, 46, 24, 38, 5, { fill: STEEL[2] }),
      rect(x - 12, 44, 24, 37, 5, { fill: brushed(STEEL, 90) }),
      ...[-6, 6].map((d) => rect(x - 11, 62 + d, 22, 2, 1, { fill: '#5d6575', o: 0.6 })),
      line(x - 11, 62, x + 11, 62, '#ffffff', 2),
      group(leds(98, 1), { blur: 3, o: 0.5 }), ...leds(98, 1),
      ...recess(16, 114, 64, 18, 4, '#0b1a12'),
      label(48, 127, 11, f.text, '#5dff9e', { face: 'mono' }),
    ];
  },
};

/** A brass tuning fork on its wooden sounding box: the little mallet swings in and strikes it when the value changes,
 *  the prongs hum and rings of sound grow with the volume. */
export const fork: SliderLook = {
  h: 216, pad: 32, readout: true, idle: true,
  stage: { fill: { angle: 80, stops: ['#f7f2e8', '#e7ddc9'] } },
  draw(f) {
    const { w } = f;
    const x = at(f, 32);
    const v = clamp(f.v);
    const t = time(f);
    const cx = w / 2;
    const strike = clamp(Math.abs(f.vel) * 8 + f.press * 0.3);
    const hum = (0.4 + strike) * (0.4 + v) * 1.4 * Math.sin(t * 70);
    const metal = { stops: [BRASS[2], BRASS[0], BRASS[1], BRASS[2]] };
    // Prongs are rects: a gradient across a straight line has no box to spread over.
    const prong = (side: 1 | -1) => rect(cx + side * (11 + hum) - 4, 20, 8, 86, 4, { fill: metal });
    const swing = lerp(35, 0, strike);
    return [
      ...range(3).flatMap((i) => {
        const k = f.still ? 0.5 : (t * 0.8 + i / 3) % 1;
        const r = 30 + (i * 14 + k * 14) * (0.5 + v);
        const o = (0.25 + 0.75 * v) * (1 - k) * 0.7;
        return [path(arc(cx, 62, r, 45, 135), { stroke: '#b78a3a', sw: 2.2, o }), path(arc(cx, 62, r, 225, 315), { stroke: '#b78a3a', sw: 2.2, o })];
      }),
      glow(cx, 62, 56, '#ffd27a', 0.2 + 0.3 * v * strike),
      shade(cx, 168, 96, 7, 0.4),
      ...slab(cx - 82, 124, 164, 38, 8, WOOD, 7),
      ...range(4).map((i) => path(`M${cx - 76} ${130 + i * 7}Q${cx} ${127 + i * 8} ${cx + 76} ${131 + i * 7}`, { stroke: '#3d1e0a', sw: 1, o: 0.3 })),
      ellipse(cx, 144, 22, 8, { fill: { down: true, stops: ['#1a0c04', '#3a1d0a'] } }),
      rect(cx - 14, 116, 28, 10, 3, { fill: lit(BRASS) }),
      rect(cx - 4, 100, 8, 18, 3, { fill: metal }),
      path(`M${n2(cx - 11 - hum)} 104Q${n2(cx - 11)} 118 ${cx} 118Q${n2(cx + 11)} 118 ${n2(cx + 11 + hum)} 104`, { stroke: metal, sw: 8 }),
      prong(-1), prong(1),
      line(cx - 13 - hum, 26, cx - 13 - hum, 98, '#ffffff', 1.6, { o: 0.6 }),
      // The mallet hangs from a post on the box and swings in to the right prong.
      group([
        line(cx + 70, 124, cx + 30, 58, { stops: [WOOD[2], WOOD[0]] }, 4),
        circle(cx + 28, 55, 8, { fill: round(['#ffd6c8', '#c8442f', '#7a1f12']) }),
      ], { t: turn(swing, cx + 70, 124) }),
      circle(cx + 70, 124, 4, { fill: round(BRASS) }),
      label(cx, 150, 11, f.text, '#f6dfc0', { face: 'mono' }),
      ...recess(22, 192, w - 44, 6, 3, { down: true, stops: ['#bfae8c', '#d9ccb0'] }),
      ...brassCap(x, 195, f.press),
    ];
  },
};

/** A round glass jar on a brass foot fills with golden liquid under a head of foam; the liquid sloshes when the thumb
 *  moves. For amounts. */
export const beaker: SliderLook = {
  h: 206, pad: 32, readout: true,
  stage: { fill: { angle: 80, stops: ['#f8f2e6', '#e8dcc4'] } },
  draw(f) {
    const { w } = f;
    const x = at(f, 32);
    const v = clamp(f.v);
    const t = time(f);
    const cx = w / 2;
    const jw = 112;
    const jx = cx - jw / 2;
    const jar = box(jx, 18, jw, 136, 26);
    const top = lerp(148, 36, v);
    // The surface tips against the movement and ripples while it settles.
    const tilt = clamp(-f.vel * 0.18, -0.28, 0.28);
    const amp = 1.5 + clamp(Math.abs(f.vel) * 1.2, 0, 4);
    let surface = `M${jx - 2} 160V${n2(top - tilt * jw / 2)}`;
    for (let i = 0; i <= 16; i++) {
      const px = jx + (jw * i) / 16;
      surface += `L${n2(px)} ${n2(top + tilt * (px - cx) + Math.sin(i * 0.8 + t * 5) * amp)}`;
    }
    surface += 'V160Z';
    return [
      shade(cx, 178, 74, 7, 0.4),
      rect(jx, 18, jw, 136, 26, { fill: '#ffffff', o: 0.32 }),
      group([
        path(surface, { fill: { down: true, stops: ['#f8cc63', '#d9951f', '#b8740f'] }, o: part(v, 0, 0.02) }),
        ...range(12).map((i) => {
          const rise = (t * (0.2 + rand(i, 2) * 0.3) + rand(i, 3)) % 1;
          const by = lerp(150, top + 8, rise);
          return circle(jx + 10 + rand(i) * (jw - 20), by, 1 + rand(i, 4) * 2, { fill: '#fff4cf', o: by > top + 6 ? 0.7 : 0 });
        }),
        ...range(9).map((i) => { const px = jx + i * 14; return circle(px, top - 1 + tilt * (px - cx) + Math.sin(i * 2.1) * 1.5, 7 + rand(i, 7) * 3, { fill: { radial: true, x: 0.4, y: 0.3, stops: ['#ffffff', '#f5ead2'] }, o: part(v, 0, 0.05) }); }),
      ], { clip: jar }),
      ...range(6).map((i) => line(jx + jw - 14, 140 - i * 20, jx + jw - (i % 2 ? 20 : 26), 140 - i * 20, '#8a6a32', 1.2, { o: 0.6 })),
      ...glass(jx, 18, jw, 136, 26),
      rect(jx - 6, 10, jw + 12, 12, 6, { fill: { down: true, stops: [['#ffffff', 0, 0.85], ['#cfd6dc', 1, 0.6]] }, stroke: '#ffffff', sw: 1 }),
      ...slab(jx + 6, 152, jw - 12, 16, 7, BRASS, 5),
      label(cx, 164, 11, f.text, '#4a2c08', { face: 'mono' }),
      ...recess(22, 189, w - 44, 6, 3, { down: true, stops: ['#bfae8c', '#d9ccb0'] }),
      shade(x, 199, 10, 3, 0.5),
      circle(x, 192, 8, { fill: round(BRASS) }),
      ellipse(x - 2.5, 189, 3, 1.6, { fill: '#ffffff', o: 0.7 }),
    ];
  },
};

/** A wooden shutter: horizontal blades in a white frame turn open one after another from the bottom up as the value
 *  rises, and warm light pours through the gaps on to the surface in front. */
export const louvers: SliderLook = {
  h: 206, pad: 32, readout: true,
  stage: { fill: { angle: 80, stops: ['#f3efe8', '#ddd5c7'] } },
  draw(f) {
    const { w } = f;
    const x = at(f, 32);
    const v = clamp(f.v);
    const fw = Math.min(w - 16, 230);
    const fx = (w - fw) / 2;
    const n = 7;
    const top = 16;
    const pitch = 15;
    const bottom = top + n * pitch;
    const opens = range(n).map((i) => clamp(v * n - (n - 1 - i)));
    const light = v;
    return [
      // The light that falls through the open blades lies in bands on the floor in front.
      group(range(n).map((i) => {
        const y0 = 150 + i * 2.6;
        return path(poly([[fx + 18, y0], [fx + fw - 18, y0], [fx + fw + 26, y0 + 10], [fx - 26, y0 + 10]]), { fill: '#ffc861', o: 0.5 * opens[i] });
      }), { blur: 4 }),
      shade(w / 2, 146, fw * 0.55, 6, 0.35),
      ...slab(fx, 4, fw, 140, 14, PAPER, 6),
      ...recess(fx + 12, top, fw - 24, bottom - top, 4, { down: true, stops: ['#fffbe8', '#ffe29a', '#ffc861'] }),
      glow(w / 2, (top + bottom) / 2, fw * 0.55, '#fff2c4', 0.55 * light),
      ...range(n).flatMap((i) => {
        const o = opens[i];
        const cy = top + (i + 0.5) * pitch;
        // A blade turned edge-on shows less of its face; its shadow below thins as it opens.
        const hgt = lerp(pitch + 2, 5, o);
        return [
          rect(fx + 13, cy - hgt / 2 + 3, fw - 26, hgt, hgt / 2, { fill: '#5a2c0c', o: 0.35 * (1 - o) }),
          rect(fx + 13, cy - hgt / 2, fw - 26, hgt, Math.min(5, hgt / 2), { fill: { down: true, stops: [WOOD[0], mix(WOOD[0], WOOD[1], 0.4), WOOD[1], WOOD[2]] } }),
          rect(fx + 18, cy - hgt / 2 + 1, fw - 36, Math.max(1, hgt * 0.22), 1, { fill: '#ffffff', o: 0.35 }),
        ];
      }),
      rect(fx + 12, top, fw - 24, 5, 2, { fill: '#000000', o: 0.18 }),
      line(w / 2, top + 2, w / 2, bottom - 2, '#e9e3d8', 3),
      label(w / 2, 138, 11, f.text, '#8a8274', { face: 'mono' }),
      ...recess(24, 186, w - 48, 6, 3, { down: true, stops: ['#bdb6aa', '#d8d2c6'] }),
      shade(x, 199, 12, 3, 0.4),
      ...slab(x - 10, 178, 20, 18, 5, PAPER, 3),
      line(x, 182, x, 192, '#a69d8f', 1.6),
    ];
  },
};

/** A black panel of warm level lights: every column bounces, higher as it gets louder, red at the top; the reading on
 *  its own plate and a brass fader under it. */
export const spectrum: SliderLook = {
  h: 180, pad: 32, readout: true,
  stage: { fill: { radial: true, y: 0.4, r: 0.9, stops: ['#1d1e23', '#08080a'] }, dark: true },
  draw(f) {
    const { w } = f;
    const x = at(f, 32);
    const v = clamp(f.v);
    const t = time(f);
    const cols = Math.floor((w - 40) / 12);
    const gap = (w - 40) / cols;
    const rows = 9;
    // One path per colour of dot: unlit, lit and over the line.
    const by = ['', '', ''];
    range(cols).forEach((i) => {
      const level = v * (0.5 + 0.5 * rand(i)) * (0.75 + 0.25 * Math.sin(t * (6 + rand(i, 2) * 6) + i));
      const lit = Math.round(level * rows);
      range(rows).forEach((r) => { by[r >= lit ? 0 : r === lit - 1 && r > 5 ? 2 : 1] += disc(20 + (i + 0.5) * gap, 108 - r * 10, 3.3); });
    });
    const dots = by.map((d, i) => path(d, { fill: ['#2a2620', '#ffe3a8', '#ff4b3a'][i] })).filter((_, i) => by[i]);
    return [
      shade(w / 2, 174, w * 0.46, 7, 0.6),
      rect(0, 4, w, 164, 16, { fill: lit(['#3a3c44', '#1f2026', '#0c0d10']), stroke: '#44464f', sw: 1 }),
      ...recess(12, 16, w - 24, 102, 8, '#060607'),
      group(dots.slice(1), { blur: 2.5, o: 0.6 }), ...dots,
      ...recess(w / 2 - 30, 124, 60, 18, 4, '#140f08'),
      label(w / 2, 137, 11, f.text, '#ffcf7a', { face: 'mono' }),
      ...recess(22, 151, w - 44, 6, 3),
      ...brassCap(x, 154, f.press),
    ];
  },
};

/** A string between two brass pegs on a black plate: it rings all the time, wider as it gets louder, with a blurred
 *  ghost of its swing; the bridge slides along it. For pitch or volume. */
export const string: SliderLook = {
  h: 140, pad: 36, readout: true, idle: true,
  stage: { fill: { radial: true, y: 0.5, r: 0.9, stops: ['#1b1c21', '#070709'] }, dark: true },
  draw(f) {
    const { w } = f;
    const x = at(f, 36);
    const v = clamp(f.v);
    const t = time(f);
    const amp = 2 + 9 * v + clamp(Math.abs(f.vel) * 1.4 + f.press * 1.5, 0, 4);
    const y = 66;
    // A standing wave: fixed at the peg and the bridge, swinging in between. `k` picks the moment of the swing.
    const wave = (x1: number, x2: number, k: number) => {
      let d = `M${n2(x1)} ${y}`;
      for (let i = 1; i <= 20; i++) d += `L${n2(lerp(x1, x2, i / 20))} ${n2(y + amp * Math.sin((i / 20) * Math.PI) * k)}`;
      return d;
    };
    const k = f.still ? 0 : Math.sin(t * 38);
    const k2 = f.still ? 0 : Math.sin(t * 52 + 1);
    return [
      shade(w / 2, 132, w * 0.46, 6, 0.6),
      rect(0, 12, w, 112, 18, { fill: lit(['#3a3c44', '#1e1f25', '#0c0c0f']), stroke: '#44464f', sw: 1 }),
      ...recess(12, 28, w - 24, 76, 12, { down: true, stops: ['#060608', '#141519'] }),
      ...range(9).map((i) => line(lerp(36, w - 36, i / 8), 34, lerp(36, w - 36, i / 8), i % 4 ? 38 : 42, '#4a4c55', 1.2)),
      group([path(wave(22, x, 1), { stroke: '#e9c46a', sw: 2 }), path(wave(22, x, -1), { stroke: '#e9c46a', sw: 2 })], { blur: 3, o: 0.35 }),
      group([path(wave(x, w - 22, 0.6), { stroke: '#b4bac6', sw: 1.6 }), path(wave(x, w - 22, -0.6), { stroke: '#b4bac6', sw: 1.6 })], { blur: 2, o: 0.25 }),
      group([path(wave(22, x, k), { stroke: '#e9c46a', sw: 4 })], { blur: 4, o: 0.5 }),
      path(wave(22, x, k), { stroke: '#f0cf7a', sw: 3 }),
      path(wave(x, w - 22, k2 * 0.6), { stroke: '#b4bac6', sw: 2 }),
      ...[22, w - 22].flatMap((px) => [circle(px, y + 1.5, 8.5, { fill: BRASS[2] }), circle(px, y, 8.5, { fill: round(BRASS) }), circle(px, y, 2.5, { fill: '#5a3a10' })]),
      shade(x, y + 15, 10, 3, 0.7),
      rect(x - 6, y - 14, 12, 28, 3, { fill: BRASS[2] }),
      rect(x - 6, y - 15, 12, 27, 3, { fill: brushed(BRASS, 0) }),
      label(w / 2, 117, 11, f.text, '#c9a85a', { face: 'mono' }),
    ];
  },
};

/** A big woofer in a metal ring: its cone pumps in and out all the time, harder and with golden rings of air that spread
 *  wider as it gets louder; a gold arc round it shows the level. */
export const woofer: SliderLook = {
  h: 226, pad: 32, readout: true, idle: true,
  stage: { fill: { radial: true, y: 0.42, r: 0.9, stops: ['#24262d', '#0b0c0f', '#050506'] }, dark: true },
  draw(f) {
    const { w } = f;
    const x = at(f, 32);
    const v = clamp(f.v);
    const t = time(f);
    const cx = w / 2;
    const cy = 92;
    const R = Math.min(80, w * 0.3);
    const beat = Math.sin(t * 12);
    const pump = 1 + beat * (0.015 + 0.045 * v);
    const gold = { stops: ['#ffe39a', '#c88a2a'] };
    return [
      ...range(3).map((i) => {
        const k = f.still ? 0.5 : (t * 0.9 + i / 3) % 1;
        return ripple(cx, cy, R, R * (1.1 + 0.5 * v), k, '#e0b867', 2.4);
      }).map((s) => group([s], { o: 0.25 + 0.75 * v })),
      path(arc(cx, cy, R + 9, -135, 135), { stroke: '#2a2c33', sw: 4 }),
      group([path(arc(cx, cy, R + 9, -135, -135 + 270 * v), { stroke: gold, sw: 4 })], { blur: 5, o: 0.6 }),
      path(arc(cx, cy, R + 9, -135, -135 + 270 * v), { stroke: gold, sw: 4 }),
      shade(cx, cy + R + 2, R, 6, 0.6),
      circle(cx, cy, R, { fill: brushed(['#6c717c', '#3a3e46', '#16181c'], 50), stroke: '#0a0a0c', sw: 1.5 }),
      ...range(6).flatMap((i) => screw(...polar(cx, cy, R - 6, 30 + i * 60), 2.6, i * 40)),
      // The rubber surround rolls with the cone.
      circle(cx, cy, R * 0.86, { fill: { radial: true, stops: ['#0c0c0e', '#1b1c20', '#050506'] } }),
      circle(cx, cy, R * 0.8 * (1 + beat * 0.012 * (0.3 + v)), { stroke: { angle: 60, stops: [['#ffffff', 0, 0.35], ['#ffffff', 0.5, 0.05], ['#ffffff', 1, 0.2]] }, sw: R * 0.09 }),
      group([
        circle(cx, cy, R * 0.72, { fill: { radial: true, x: 0.42, y: 0.38, stops: ['#43464f', '#1c1e23', '#0b0c0e'] } }),
        ...range(4).map((i) => circle(cx, cy, R * (0.34 + i * 0.09), { stroke: '#ffffff', sw: 1, o: 0.06 })),
        shade(cx + 3, cy + 5, R * 0.3, R * 0.3, 0.6),
        circle(cx, cy, R * 0.25, { fill: round(BRASS) }),
        ellipse(cx - R * 0.08, cy - R * 0.1, R * 0.1, R * 0.05, { fill: '#ffffff', o: 0.7 }),
      ], { t: `translate(${n2(cx)} ${n2(cy)}) scale(${n2(pump)}) translate(${n2(-cx)} ${n2(-cy)})` }),
      label(cx, cy + R + 18, 12, f.text, '#e0bd74', { face: 'mono' }),
      ...recess(20, 209, w - 40, 6, 3),
      group([rect(20, 209, w - 40, 6, 3, { fill: gold })], { clip: box(19, 208, Math.max(6, x - 19), 8, 3) }),
      ...brassCap(x, 212, f.press),
    ];
  },
};

/** A rubber-hose gramophone horn on a paper stage: its eyes watch the thumb, its glove pushes it, notes pour out of
 *  the bell, and at the top it shouts "ZIP!". */
export const horn: SliderLook = {
  h: 180, pad: 34, bleed: 12, readout: true,
  stage: {
    fill: { angle: 80, stops: ['#f9e8bd', '#efd394'] },
    draw: (w, h) => dotGrid(w, h, 12, 1.1, '#c9a25a', 0.25),
  },
  draw(f) {
    const { w } = f;
    const x = at(f, 34);
    const v = clamp(f.v);
    const t = time(f);
    const ink = '#3a2418';
    const top = part(v, 0.97, 1);
    const bob = f.still ? 0 : Math.sin(t * 13) * 2 * f.press;
    const hx = w * 0.5 - 30;
    const hy = 96 + bob;
    // The horn: a tube from the mouthpiece on the left, widening up to the bell on the upper right.
    const tube = `M${hx - 46} ${hy + 10}C${hx - 20} ${hy + 14} ${hx + 20} ${hy + 4} ${hx + 44} ${hy - 30}L${hx + 66} ${hy - 4}C${hx + 30} ${hy + 26} ${hx - 10} ${hy + 30} ${hx - 46} ${hy + 22}Z`;
    const look = clamp((x - hx) / 40, -3, 3);
    const notes = Math.round(v * 3);
    return [
      shade(hx + 10, hy + 40, 80, 7, 0.3, '#6a4310'),
      path(`M${hx - 6} ${hy + 24}C${hx + 4} ${hy + 46} ${x - 20} ${hy + 30} ${x} ${132}`, { stroke: ink, sw: 4 }),
      group([
      path(tube, { fill: { angle: 70, stops: ['#ffd27a', '#e8a93a', '#b8761a'] }, stroke: ink, sw: 3 }),
      ellipse(hx + 58, hy - 22, 16, 30, { fill: '#e8a93a', stroke: ink, sw: 3, t: turn(-40, hx + 58, hy - 22) }),
      ellipse(hx + 60, hy - 24, 10, 22, { fill: { radial: true, stops: ['#5a120c', '#a8322a'] }, t: turn(-40, hx + 60, hy - 24) }),
      rect(hx - 54, hy + 9, 10, 14, 3, { fill: '#e8a93a', stroke: ink, sw: 2.5 }),
      ...[-14, 2].flatMap((d) => [ellipse(hx + d, hy + 12, 6.5, 8, { fill: '#ffffff', stroke: ink, sw: 2 }), circle(hx + d + look * 0.8, hy + 13, 2.8, { fill: ink })]),
      path(`M${hx - 12} ${hy + 25}q5 4 10 0`, { stroke: ink, sw: 2 }),
      ], { t: `translate(${hx} ${hy}) scale(1.3) translate(${-hx} ${-hy})` }),
      ...range(3).map((i) => {
        const k = f.still ? 0.4 : (t * 0.7 + i / 3) % 1;
        const [nx, ny] = [hx + 96 + k * 26 + i * 8, hy - 50 - k * 26 + Math.sin(k * 6 + i) * 4];
        return group([circle(nx, ny, 4, { fill: ink }), line(nx + 3.6, ny, nx + 3.6, ny - 13, ink, 2), line(nx + 3.6, ny - 13, nx + 9, ny - 10, ink, 2)], { o: i < notes ? hump(k) * 0.9 + 0.1 : 0 });
      }),
      rect(6, 142, w - 12, 20, 10, { fill: '#2f6f73', stroke: ink, sw: 3 }),
      group([rect(6, 142, w - 12, 20, 10, { fill: '#d8442f' })], { clip: box(7, 141, Math.max(10, x - 7), 22, 10) }),
      rect(9, 145, w - 18, 5, 2.5, { fill: '#ffffff', o: 0.3 }),
      rect(x - 7, 136, 14, 32, 4, { fill: '#fff3dc', stroke: ink, sw: 2.5 }),
      circle(x, 132, 9, { fill: '#ffffff', stroke: ink, sw: 2.5 }),
      path(`M${x - 4} ${128}v6M${x} ${127}v7M${x + 4} ${128}v6`, { stroke: ink, sw: 1.4 }),
      label(12, 34, 22, f.text.replace(' ', ''), ink, { face: 'serif', anchor: 'start' }),
      group([label(0, 0, 20, 'ZIP!', '#d8442f', { face: 'serif' }), line(-20, 6, 18, 6, '#d8442f', 2)], { t: `${move(w * 0.4, 32)} ${turn(-12)} scale(${n2(easeBack(top))})`, o: top ? 1 : 0 }),
    ];
  },
};

/** A ripple print on a plum card redraws with thicker lines as you slide along the lime track. For line width. */
export const thickness: SliderLook = {
  h: 156, pad: 36, readout: true,
  stage: { fill: '#faf4e9' },
  draw(f) {
    const { w } = f;
    const x = at(f, 36);
    const v = clamp(f.v);
    const sw = lerp(1, 5, v);
    const ring = (r: number, i: number) => poly(range(37).map((k) => polar(60, 62, r + Math.sin(k * 0.7 + i) * r * 0.08, k * 10)));
    return [
      shade(w / 2, 150, w * 0.46, 6, 0.3, '#322438'),
      rect(0, 4, w, 142, 22, { fill: { down: true, stops: ['#3d2c44', '#2c1f31'] } }),
      rect(1, 5, w - 2, 140, 21, { stroke: { down: true, stops: [['#ffffff', 0, 0.18], ['#ffffff', 1, 0]] }, sw: 1.5 }),
      group(range(5).map((i) => path(ring(8 + i * 8, i), { stroke: i % 2 ? '#bba4e9' : '#f1a1b5', sw })), { clip: box(16, 16, 92, 92, 14) }),
      rect(16, 16, 92, 92, 14, { stroke: '#f1a1b5', sw: 1, o: 0.3 }),
      label(w - 18, 66, 30, f.text.split(' ')[0], '#dae990', { face: 'mono', anchor: 'end' }),
      label(w - 18, 86, 11, 'PT', '#bba4e9', { face: 'mono', anchor: 'end' }),
      rect(20, 114, w - 40, 14, 7, { fill: '#dae990' }),
      group([rect(20, 114, w - 40, 14, 7, { fill: '#bba4e9' })], { clip: box(19, 113, Math.max(14, x - 19), 16, 7) }),
      ...range(7).map((i) => circle(lerp(36, w - 36, i / 6), 121, 1.8, { fill: '#322438', o: 0.45 })),
      shade(x, 134, 9, 3, 0.6),
      rect(x - 6, 104, 12, 34, 6, { fill: { stops: ['#ffffff', '#e4e0ea'] }, stroke: '#322438', sw: 1 }),
      line(x, 113, x, 129, '#bba4e9', 2),
    ];
  },
};
