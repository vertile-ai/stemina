// Motifs for the material studies (../web/motion/ArtTile.tsx): each finish draws one object made of its own material, and
// selecting it makes that object do something in character. Also the layout studies' drawn objects: a blueprint of a
// button, a button pulled apart into its layers, and an enamel pin. Fixed colours: they are objects, not interface.
// For a finish, `f.v` is the selection on a spring (it may pass 1) and `f.press` the time since it was selected, 0 to 1.
import { BRASS, round, shade, shine } from './material';
import { circle, clamp, ellipse, group, hump, label, lerp, line, move, n2, part, path, poly, polar, range, rect, scaleAt, star, tick, turn, type Scene, type Shape } from './scene';

const S = 120;
const finish = (draw: Scene['draw']): Scene => ({ w: S, h: S, draw });

/** A dash that draws a path of about `len` px in as `k` goes 0 to 1. */
const drawn = (len: number, k: number) => ({ dash: `${n2(len)} ${n2(len)}`, dashOffset: n2(len * (1 - clamp(k))), o: k > 0 ? 1 : 0 });
/** Points to a closed path; never empty. */
const closed = (pts: [number, number][]) => (pts.length > 2 ? poly(pts) : 'M0 0Z');

const bauhaus = finish((f) => {
  const k = clamp(f.v);
  return [
    rect(lerp(14, 60, k), 14, 46, 92, 0, { fill: '#d8342a' }),
    group([path('M60 14A46 46 0 0 1 60 106Z', { fill: '#1f4fb8' })], { t: turn(180 * f.v, 60, 60) }),
    circle(60, 60, 20 * (1 + 0.25 * hump(f.press)), { fill: '#f2b51b' }),
    rect(14, 110, 92 * (0.3 + 0.7 * k), 4, 0, { fill: '#161616' }),
  ];
});

const brutal = finish((f) => {
  const k = clamp(f.v);
  const burst = star(56, 56, 10, 46, 34, 9);
  const dx = 8 * f.v;
  return [
    path(burst, { fill: '#111111', t: move(8, 8) }),
    group([
      path(burst, { fill: '#ffd23f', stroke: '#111111', sw: 4 }),
      group([path('M42 70L70 42M48 42H70V64', { stroke: '#111111', sw: 7 })], { t: turn(45 * k, 56, 56) }),
    ], { t: `${move(dx, dx)} ${turn(lerp(-8, 4, k), 56, 56)}` }),
  ];
});

const PETAL: [string, string, string] = ['#ffd0de', '#ff7aa2', '#cf4677'];
const clay = finish((f) => {
  // A squash on landing, then two smaller rebounds.
  const sq = f.press > 0 && f.press < 1 ? Math.sin(f.press * Math.PI * 3) * (1 - f.press) * 0.22 : 0;
  const petals = range(5).flatMap((i) => {
    const [x, y] = polar(60, 56, 25, i * 72 + 36 * clamp(f.v));
    return [
      circle(x, y + 2, 21, { fill: '#b23a68' }),
      circle(x, y, 21, { fill: round(PETAL) }),
      ellipse(x - 6, y - 8, 7, 4, { fill: '#ffffff', o: 0.55, t: turn(-30, x - 6, y - 8) }),
    ];
  });
  return [
    shade(60, 106, 40 * (1 + sq), 7, 0.35, '#5a2e9c'),
    group([
      ...petals,
      circle(60, 58, 15, { fill: '#c98a12' }),
      circle(60, 56, 15, { fill: round(['#fff0a8', '#ffc83d', '#d98c0a']) }),
      ellipse(55, 50, 5, 3, { fill: '#ffffff', o: 0.7 }),
    ], { t: scaleAt(60, 104, 1 + sq, 1 - sq) }),
  ];
});

const HEART = 'M60 94C22 68 20 36 42 32C52 30 58 37 60 44C62 37 68 30 78 32C100 36 98 68 60 94Z';
const neon = finish((f) => {
  // Lights with two short stutters, under three flashes a second; at once with reduced motion.
  const k = f.press;
  const on = f.v > 0.5 && (f.still || k >= 0.72 || (k > 0.08 && k < 0.24) || (k > 0.4 && k < 0.54));
  const clips = [[40, 33], [80, 33], [60, 93]].map(([x, y]) => rect(x - 4, y - 3, 8, 6, 2, { fill: '#3b3550' }));
  return on
    ? [
      group([path(HEART, { stroke: '#ff4fd8', sw: 11 })], { blur: 6, o: 0.9 }),
      path(HEART, { stroke: '#ff7ae6', sw: 5 }),
      path(HEART, { stroke: '#fff0fb', sw: 1.6 }),
      ...clips,
    ]
    : [path(HEART, { stroke: '#4c3d66', sw: 5 }), path(HEART, { stroke: '#6d5a8f', sw: 1.2, o: 0.6 }), ...clips];
});

const editorial = finish((f) => {
  const k = clamp(f.v);
  return [
    circle(60, 58, 48, { stroke: '#161616', sw: 0.8, o: 0.35 }),
    ...range(28).map((i) => {
      const [x1, y1] = polar(60, 58, 34, i * (360 / 28));
      const [x2, y2] = polar(60, 58, 47, i * (360 / 28));
      return line(x1, y1, x2, y2, '#161616', 1, drawn(13, part(k, i / 40, i / 40 + 0.3)));
    }),
    label(60, 84, 76, 'A', '#161616', { face: 'serif' }),
    rect(40, 96, 40 * k, 3, 0, { fill: '#c8102e' }),
    label(60, 116, 8, 'PLATE VII', '#161616', { face: 'mono', spacing: 2, o: 0.7 }),
  ];
});

const STRIPES = ['#ff6fb5', '#ffd36a', '#6aa8ff', '#7ee0c3'];
const bands = (): Shape[] => range(16).map((i) => rect(4 + i * 7, 8, 7, 104, 0, { fill: STRIPES[i % 4] }));
const glass = finish((f) => {
  const x = lerp(42, 78, f.v);
  const lens = `M${n2(x - 30)} 60a30 30 0 1 0 60 0a30 30 0 1 0 -60 0Z`;
  return [
    group(bands(), { clip: 'M4 8H116V112H4Z', o: 0.85 }),
    shade(x + 4, 96, 30, 8, 0.3, '#2b2f6a'),
    // Inside the lens the bands are magnified and bent.
    group([group(bands(), { t: scaleAt(x, 60, 1.7, 1.15) })], { clip: lens }),
    circle(x, 60, 30, { fill: { radial: true, x: 0.35, y: 0.3, r: 0.75, stops: [['#ffffff', 0, 0.55], ['#ffffff', 0.5, 0.06], ['#3a4a9a', 1, 0.25]] } }),
    circle(x, 60, 30, { stroke: { angle: 60, stops: [['#ffffff', 0, 1], ['#ffffff', 0.5, 0.25], ['#c9d6ff', 1, 0.9]] }, sw: 2.5 }),
    path(`M${n2(x - 20)} 48A24 24 0 0 1 ${n2(x - 4)} 36`, { stroke: '#ffffff', sw: 3, o: 0.9 }),
  ];
});

const minimal = finish((f) => {
  const k = clamp(f.v);
  const [dx, dy] = polar(60, 60, 36, 359.9 * k);
  return [
    circle(60, 60, 36, { stroke: '#161616', sw: 1.2, o: 0.25 }),
    ...(k > 0.01 ? [path(`M60 24A36 36 0 ${k > 0.5 ? 1 : 0} 1 ${n2(dx)} ${n2(dy)}`, { stroke: '#161616', sw: 2.4 })] : []),
    circle(dx, dy, 5, { fill: '#161616' }),
    tick(60, 60, 20, '#161616', part(f.press, 0.3, 0.7) * (f.v > 0.5 ? 1 : 0)),
  ];
});

const soft = finish((f) => {
  const deg = lerp(-130, 110, clamp(f.v));
  const [ix, iy] = polar(60, 60, 15, deg);
  return [
    group([circle(66, 66, 42, { fill: '#a3acbe' })], { blur: 6, o: 0.8 }),
    group([circle(54, 54, 42, { fill: '#ffffff' })], { blur: 6 }),
    circle(60, 60, 42, { fill: { angle: 45, stops: ['#f2f4f8', '#d9dde6'] } }),
    circle(60, 60, 32, { fill: { angle: 45, stops: ['#d4d8e1', '#f3f5f9'] } }),
    ...range(11).map((i) => {
      const a = -130 + i * 24;
      const [x, y] = polar(60, 60, 37, a);
      return circle(x, y, 1.8, { fill: a <= deg + 1 ? '#4f7cff' : '#b4bccb' });
    }),
    group([circle(62, 63, 23, { fill: '#a9b1c2' })], { blur: 3 }),
    circle(60, 60, 23, { fill: { angle: 45, stops: ['#fbfcfe', '#dde1ea'] } }),
    circle(ix, iy, 3, { fill: '#4f7cff' }),
  ];
});

// A slime in 10 by 9 pixels: outline, body, light, eye, glint.
const SLIME = ['...XXXX...', '..XGGGGX..', '.XGWWGGGX.', 'XGWGGGGGGX', 'XGEEGGEEGX', 'XGEWGGEWGX', 'XGGGGGGGGX', 'XGGGGGGGGX', '.XXXXXXXX.'];
const PIX: Record<string, string> = { X: '#173b2a', G: '#5cf27a', W: '#c9ffd2', E: '#14122b' };
const pixel = finish((f) => {
  const k = f.v > 0.5 ? f.press : 0;
  // Steps of 4 px, so the jump moves like a sprite.
  const up = Math.round((hump(k) * 30) / 4) * 4;
  const land = k > 0.8 && k < 1 ? 4 : 0;
  const px = 7;
  return [
    rect(60 - 28 + up / 2, 100, 56 - up, 6, 0, { fill: '#000000', o: 0.35 }),
    group(SLIME.flatMap((row, y) => [...row].flatMap((ch, x) => (PIX[ch] ? [rect(25 + x * px, 34 + y * px, px, px, 0, { fill: PIX[ch] })] : []))),
      { t: `${move(0, -up + land)} ${scaleAt(60, 97, 1 + land / 40, 1 - land / 40)}` }),
    ...(up > 12 ? [rect(56, 14, 8, 8, 0, { fill: '#ffe15c' }), rect(48, 18, 4, 4, 0, { fill: '#ffe15c' }), rect(68, 18, 4, 4, 0, { fill: '#ffe15c' })] : []),
  ];
});

const BULB = 'M60 18C42 18 32 31 32 45C32 56 39 62 44 70C46 74 46 78 46 80H74C74 78 74 74 76 70C81 62 88 56 88 45C88 31 78 18 60 18Z';
const zig = range(10).map((i): [number, number] => [i % 2 ? 84 : 36, 24 + i * 5.6]);
const ZIG = `M${zig.map(([x, y]) => `${x} ${n2(y)}`).join('L')}`;
const sketch = finish((f) => {
  const k = clamp(f.v);
  return [
    group([path(ZIG, { stroke: '#ffd23f', sw: 7, ...drawn(460, k) })], { clip: BULB }),
    group(range(9).map((i) => line(58 + i * 5, 80, 88 + i * 5, 26, '#2b2b2b', 0.9, { o: 0.55 })), { clip: BULB, o: 1 - k * 0.6 }),
    path(BULB, { stroke: '#2b2b2b', sw: 1.8 }),
    path(BULB, { stroke: '#2b2b2b', sw: 0.9, o: 0.5, t: move(1.4, -1) }),
    path('M52 70C52 58 56 50 60 50C64 50 68 58 68 70', { stroke: '#2b2b2b', sw: 1.2 }),
    path('M46 84H74M47 90H73M50 96H70M55 102H65', { stroke: '#2b2b2b', sw: 1.6 }),
    ...range(7).map((i) => {
      const a = -90 + i * 30;
      const [x1, y1] = polar(60, 45, 34, a);
      const [x2, y2] = polar(60, 45, 44, a);
      return line(x1, y1, x2, y2, '#2b2b2b', 1.6, drawn(10, part(f.press, i * 0.06, i * 0.06 + 0.3) * (f.v > 0.5 ? 1 : 0)));
    }),
  ];
});

const swiss = finish((f) => {
  const k = clamp(f.v);
  return [
    ...range(5).map((i) => line(12 + i * 24, 12, 12 + i * 24, 108, '#161616', 0.6, { o: 0.25 })),
    ...range(5).map((i) => line(12, 12 + i * 24, 108, 12 + i * 24, '#161616', 0.6, { o: 0.25 })),
    circle(lerp(36, 84, k), lerp(36, 84, k), 22, { fill: '#e2231a' }),
    group([rect(54, 12, 12, 96, 0, { fill: '#161616' })], { t: turn(-90 * f.v, 60, 60) }),
  ];
});

const blob = (r: number, phase: number) => closed(range(72).map((i) => {
  const a = (i / 72) * Math.PI * 2;
  const k = 1 + 0.13 * Math.sin(3 * a + phase) + 0.07 * Math.sin(5 * a - phase * 1.3);
  return [60 + Math.cos(a) * r * k, 58 + Math.sin(a) * r * k];
}));
const chrome = finish((f) => {
  const d = blob(36, 0.6 + f.v * Math.PI * 1.1);
  const s = part(f.press, 0.4, 1) * (f.v > 0.5 ? 1 : 0);
  return [
    shade(60, 104, 34, 6, 0.35, '#3a2a6a'),
    path(d, { fill: { angle: 100, stops: ['#ffffff', ['#9aa6c0', 0.28], ['#2c3446', 0.46], ['#f2f5fb', 0.56], ['#7d88a1', 0.78], '#ffffff'] } }),
    path(d, { stroke: { angle: 30, stops: ['#ff9de4', '#9fd8ff', '#ffe29a'] }, sw: 2, o: 0.8 }),
    shine('M40 40C46 30 58 26 68 28C58 32 50 38 44 48Z', 0.85),
    ...(s > 0 && s < 1 ? [path(star(86, 30, 4, 10 * hump(s), 2.4), { fill: '#ffffff' })] : []),
  ];
});

/** The twelve finishes, one object each. */
export const finishes = { bauhaus, brutal, clay, cyber: neon, editorial, glass, minimal, soft, pixel, sketch, swiss, chrome };

// ——— Layout studies ———

const LINE = '#eaf2ff';
const arrow = (x: number, y: number, deg: number, o: number): Shape => path('M0 0L-7 -3.5L-7 3.5Z', { fill: LINE, o, t: `${move(x, y)} ${turn(deg)}` });

/** A large button drawn as a blueprint: its height, corner radius and edge come in as dimension lines and callouts while
 *  `f.v` goes 0 to 1. `f.text` holds the three sizes, comma-separated ("52,16,4"). */
export const blueprint: Scene = {
  w: 320,
  h: 190,
  sound: 'tick',
  draw(f) {
    const [hgt = '52', rad = '16', edge = '4'] = (f.text || '').split(',').map((s) => s.trim().replace('px', '')).filter(Boolean);
    const [x, y, w, h, r] = [62, 52, 160, 52, 16];
    const a = part(f.v, 0, 0.45);
    const b = part(f.v, 0.3, 0.75);
    const c = part(f.v, 0.55, 1);
    return [
      rect(x, y + 4, w, h, r, { stroke: LINE, sw: 1.2, o: 0.55, dash: '4 3' }),
      rect(x, y, w, h, r, { fill: { down: true, stops: [['#ffffff', 0, 0.14], ['#ffffff', 1, 0.04]] }, stroke: LINE, sw: 1.6 }),
      label(x + w / 2, y + h / 2 + 5, 14, 'Continue', LINE, { face: 'mono', spacing: 1 }),
      line(x + 8, y + h / 2, x + w - 8, y + h / 2, LINE, 0.6, { o: 0.25, dash: '6 4' }),
      line(x + w / 2, y + 6, x + w / 2, y + h - 6, LINE, 0.6, { o: 0.25, dash: '6 4' }),
      // Height.
      path(`M${x + w + 4} ${y}H${x + w + 40}M${x + w + 4} ${y + h}H${x + w + 40}`, { stroke: LINE, sw: 0.8, ...drawn(40, a) }),
      path(`M${x + w + 30} ${y}V${y + h}`, { stroke: LINE, sw: 1.2, ...drawn(h, part(a, 0.3, 1)) }),
      arrow(x + w + 30, y, -90, part(a, 0.6, 1)), arrow(x + w + 30, y + h, 90, part(a, 0.6, 1)),
      label(x + w + 52, y + h / 2 + 5, 14, hgt, LINE, { face: 'mono', o: part(a, 0.7, 1) }),
      // Radius.
      path(`M${x} ${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}`, { stroke: '#ffd166', sw: 2.4, ...drawn(26, b) }),
      path(`M${n2(x + r - r * 0.707)} ${n2(y + r - r * 0.707)}L${x - 14} ${y - 26}H${x - 50}`, { stroke: LINE, sw: 1, ...drawn(80, part(b, 0.2, 1)) }),
      circle(x + r - r * 0.707, y + r - r * 0.707, 2.4, { fill: LINE, o: part(b, 0.1, 0.3) }),
      label(x - 50, y - 32, 13, `R ${rad}`, LINE, { face: 'mono', anchor: 'start', o: part(b, 0.7, 1) }),
      // Edge.
      path(`M${x + 34} ${y + h}V${y + h + 26}M${x + 34} ${y + h + 4}H${x + 10}`, { stroke: LINE, sw: 0.8, ...drawn(50, c) }),
      arrow(x + 34, y + h, -90, part(c, 0.4, 0.8)), arrow(x + 34, y + h + 4, 90, part(c, 0.4, 0.8)),
      path(`M${x + 34} ${y + h + 26}H${x + 80}`, { stroke: LINE, sw: 1, ...drawn(46, part(c, 0.3, 1)) }),
      label(x + 86, y + h + 31, 13, `EDGE ${edge}`, LINE, { face: 'mono', anchor: 'start', o: part(c, 0.7, 1) }),
      // Title block.
      rect(f.w - 112, f.h - 34, 104, 26, 0, { stroke: LINE, sw: 1, o: 0.6 }),
      label(f.w - 104, f.h - 17, 9, 'BUTTON · LARGE', LINE, { face: 'mono', anchor: 'start', spacing: 1, o: 0.8 }),
    ];
  },
};

/** A point on a layer seen from above at an angle: `x`, `y` on the layer, lifted `z`. */
const iso = (x: number, y: number, z: number, cx = 120, cy = 150): [number, number] => {
  const c = Math.SQRT1_2;
  return [cx + (x - y) * c, cy + (x + y) * c * 0.5 - z];
};
const plate = (hw: number, hh: number, z: number) => closed([iso(-hw, -hh, z), iso(hw, -hh, z), iso(hw, hh, z), iso(-hw, hh, z)]);
const LAYERS = ['Glow', 'Shadow', 'Edge', 'Face'];
/** A button pulled apart into its layers, in perspective; names and leader lines come in as they separate. `f.v` 0 is
 *  the whole button, 1 fully apart. */
export const exploded: Scene = {
  w: 320,
  h: 230,
  draw(f) {
    const k = clamp(f.v);
    const z = (i: number) => [-2, 0, 6, 12][i] + i * 34 * k;
    const [hw, hh] = [56, 37];
    const names = LAYERS.map((name, i) => {
      const [px, py] = iso(hw, -hh, z(i));
      const o = part(k, 0.15 + i * 0.12, 0.4 + i * 0.12);
      return group([
        path(`M${n2(px + 4)} ${n2(py)}H236`, { stroke: '#ffe066', sw: 1, dash: '3 3' }),
        circle(px + 2, py, 2.4, { fill: '#ffe066' }),
        label(242, py + 4, 12, name.toUpperCase(), '#ffffff', { face: 'mono', anchor: 'start', spacing: 1.2 }),
      ], { o });
    });
    const edge = z(2);
    return [
      line(...iso(-hw, hh, z(0)), iso(-hw, hh, z(3))[0], iso(-hw, hh, z(3))[1], '#ffffff', 0.8, { o: 0.3 * k, dash: '2 4' }),
      group([path(plate(hw + 10, hh + 10, z(0)), { fill: '#ff8a5c' })], { blur: 10, o: 0.75 }),
      group([path(plate(hw, hh, z(1)), { fill: '#06120d' })], { blur: 3, o: 0.55 }),
      // The edge is a slab: its two sides, then its top.
      path(closed([iso(hw, -hh, edge), iso(hw, hh, edge), iso(-hw, hh, edge), iso(-hw, hh, edge - 8), iso(hw, hh, edge - 8), iso(hw, -hh, edge - 8)]), { fill: '#8f2f17' }),
      path(plate(hw, hh, edge), { fill: '#b8452a' }),
      path(plate(hw, hh, z(3)), { fill: { angle: 120, stops: ['#ffb08a', '#ff7a4a', '#f2643a'] }, stroke: '#ffd2bd', sw: 1 }),
      group([label(0, 6, 18, 'GO', '#ffffff')], { t: `${move(...iso(0, 0, z(3)))} matrix(0.707 0.354 -0.707 0.354 0 0)` }),
      ...names,
    ];
  },
};

/** An enamel pin on cloth. `f.v` 0 is lifted, its needle showing; 1 pinned flat (a spring, so it bounces); `f.press` the
 *  finger on it; `f.text` the word on it. */
export const pin: Scene = {
  w: 200,
  h: 200,
  sound: 'clunk',
  draw(f) {
    const v = f.v;
    const lift = 1 - v;
    const [cx, cy] = [100, 96 - 12 * lift];
    const s = 1 - 0.05 * f.press - 0.03 * Math.max(0, v - 1) * 10;
    const needle = clamp(lift);
    return [
      group([circle(100 + 4 + 14 * lift, 100 + 6 + 16 * lift, 62, { fill: '#2a1d10' })], { blur: 3 + 8 * lift, o: 0.45 - 0.15 * lift }),
      ...(needle > 0.02 ? [line(132, 140, 132 + 34 * needle, 140 + 34 * needle, { angle: 45, stops: ['#ffffff', '#8b93a3'] }, 2.4)] : []),
      group([
        circle(cx, cy, 62, { fill: round(BRASS) }),
        circle(cx, cy, 62, { stroke: { angle: 60, stops: [['#ffffff', 0, 0.9], ['#7d5218', 1, 0.9]] }, sw: 2 }),
        circle(cx, cy, 51, { fill: '#7d5218' }),
        circle(cx, cy, 49, { fill: { radial: true, x: 0.4, y: 0.3, r: 0.8, stops: ['#ff6a5c', '#e2413b', '#a8221f'] } }),
        path(star(cx, cy - 10, 5, 22, 9), { fill: { down: true, stops: ['#fffdf5', '#f1e6cc'] }, stroke: '#7d5218', sw: 1.6 }),
        label(cx, cy + 30, 15, f.text || 'PIN IT', '#fffdf5', { spacing: 1 }),
        shine(`M${cx - 40} ${cy - 18}C${cx - 36} ${cy - 40} ${cx - 14} ${cy - 50} ${cx + 8} ${cy - 46}C${cx - 16} ${cy - 38} ${cx - 30} ${cy - 30} ${cx - 34} ${cy - 10}Z`, 0.6),
        circle(cx + 30, cy - 34, 3, { fill: '#ffffff', o: 0.8 }),
      ], { t: `${turn(lerp(4, -10, clamp(lift)), cx, cy)} ${scaleAt(cx, cy, s)}` }),
    ];
  },
};
