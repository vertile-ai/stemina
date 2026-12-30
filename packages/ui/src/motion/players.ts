// Player scenes, for <Player look={…}> on both platforms: an audio narration's device. A look is the picture above the
// controls (frame: `v` how far through, 0 to 1, `n` the length in seconds, `press` how much it is playing, eased so things
// spin down, `t` a clock that runs while it plays), plus the device's body behind everything (`panel`), its play key
// and its seek bar. Also the control glyphs, drawn here because the icon font has no pause.
import { brushed, glow, lit, round, shade, STEEL, tone, type Tone } from './material';
import { arc, box, circle, clamp, ellipse, group, line, move, n2, path, polar, rand, range, rect, turn, type Paint, type Scene, type Shape, type StageLook } from './scene';
import type { SliderLook } from './sliders';

/** "1:05". */
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export interface PlayerLook extends Scene {
  /** The device's body, drawn behind the whole player and inset for its shadow. */
  panel: StageLook;
  /** The round play key; `v` is 1 while playing, `press` the finger on it. */
  key: Scene;
  track: SliderLook;
}

/** Play turning into pause as `k` goes 0 to 1: the triangle splits into two bars. In a 28 box at x, y. */
const glyph = (x: number, y: number, k: number, ink: string): Shape[] => {
  const l = `M${n2(8 + k)} 6L${n2(8 + k)} 22L${n2(14 - k * 2.5)} ${n2(18.5 + k * 3.5)}L${n2(14 - k * 2.5)} ${n2(9.5 - k * 3.5)}Z`;
  const r = `M${n2(14 + k * 2.5)} ${n2(9.5 - k * 3.5)}L${n2(14 + k * 2.5)} ${n2(18.5 + k * 3.5)}L${n2(22 - k * 2)} ${n2(14 + k * 8)}L${n2(22 - k * 2)} ${n2(14 - k * 8)}Z`;
  return [path(l, { fill: ink, stroke: ink, sw: 2, t: move(x, y) }), path(r, { fill: ink, stroke: ink, sw: 2, t: move(x, y) })];
};
/** A round key of a material that sinks under the finger. */
const key = (t: Tone, ink: string, soft = false): Scene => ({
  w: 60, h: 60, bleed: 10,
  draw(f) {
    const d = clamp(f.press) * 2.5;
    return [
      ...(soft ? [circle(26, 26, 26, { fill: '#ffffff', o: 0.9 - d * 0.2 }), group([circle(34, 36, 25, { fill: '#9aa69c' })], { blur: 5, o: 0.6 - d * 0.15 })]
        : [shade(30, 56, 22 - d * 2, 5, 0.4)]),
      circle(30, 32, 25, { fill: t[2] }),
      circle(30, 30 + d, 25, { fill: round(t) }),
      circle(30, 30 + d, 24, { stroke: { down: true, stops: [['#ffffff', 0, 0.75], ['#ffffff', 0.5, 0], ['#000000', 1, 0.15]] }, sw: 1.5 }),
      ...glyph(16, 16 + d, clamp(f.v), ink),
    ];
  },
});
/** A seek bar: the played part in `fill` over `rest`, under a round knob. */
const track = (fill: Paint, rest: Paint, knob: Tone, h = 6): SliderLook => ({
  h: 30, pad: 10,
  draw(f) {
    const x = 10 + clamp(f.v) * (f.w - 20);
    const r = 8 + f.press * 1.5;
    return [
      rect(10, 15 - h / 2, f.w - 20, h, h / 2, { fill: rest }),
      rect(10, 15 - h / 2, Math.max(h, x - 10), h, h / 2, { fill }),
      shade(x + 1, 22, r, 3.5, 0.35),
      circle(x, 15, r, { fill: round(knob) }),
      circle(x - r * 0.3, 15 - r * 0.35, r * 0.3, { fill: '#ffffff', o: 0.6 }),
    ];
  },
});
/** The device's body: a soft shadow, the face and a lit rim. */
const panel = (body: Paint, opts: { dark?: boolean; rim?: string; shadow?: string; under?: string; more?: (w: number, h: number) => Shape[] } = {}): StageLook => ({
  fill: 'transparent', dark: opts.dark,
  draw: (w, h) => [
    ...(opts.under ? [shade(w / 2, h - 13, w * 0.44, 12, 0.95, opts.under)] : []),
    group([rect(14, 20, w - 28, h - 30, 22, { fill: opts.shadow ?? '#1a1420' })], { blur: 9, o: 0.4 }),
    rect(8, 8, w - 16, h - 20, 24, { fill: body }),
    rect(8.75, 8.75, w - 17.5, h - 21.5, 23.5, { stroke: { down: true, stops: [[opts.rim ?? '#ffffff', 0, 0.7], [opts.rim ?? '#ffffff', 0.4, 0.08], ['#000000', 1, 0.15]] }, sw: 1.5 }),
    ...(opts.under ? [shade(w / 2, h - 12, w * 0.38, 9, 0.4, opts.under)] : []),
    ...(opts.more?.(w, h) ?? []),
  ],
});
/** A spoken phrase's loudness at bar `i`: louder in the middle of each burst, quieter between them. */
const loud = (i: number) => 0.3 + 0.7 * Math.abs(Math.sin(i * 0.37)) * (0.5 + rand(i) * 0.5);
const breathe = (i: number, t: number, press: number, still: boolean) => (still ? 0 : Math.sin(t * 9 + i * 1.3) * 0.18 * press);

const GREEN = '#376653';
/** A soft console: a recessed groove of 33 wave lines, deep green where played. The default look. */
export const bars: PlayerLook = {
  stage: { fill: '#e7e7e3' },
  h: 92,
  panel: panel('#e7e7e3', { shadow: '#7f8c82' }),
  key: key(['#ffffff', '#ecece8', '#c9cdc6'], GREEN, true),
  track: track(GREEN, { down: true, stops: ['#c9ccc4', '#f1f2ee'] }, ['#ffffff', '#f2f2ee', '#c4c8c0']),
  draw(f) {
    const x = clamp(f.v) * f.w;
    return [
      rect(0, 4, f.w, 84, 22, { fill: { down: true, stops: ['#d6d8d0', '#eceee8'] } }),
      rect(0.75, 4.75, f.w - 1.5, 82.5, 21, { stroke: { down: true, stops: [['#6f7c72', 0, 0.45], ['#ffffff', 1, 0.95]] }, sw: 1.5 }),
      ...range(33).map((i) => {
        const bx = 16 + (i * (f.w - 32)) / 32;
        const h = Math.max(6, (loud(i) + breathe(i, f.t, f.press, f.still)) * 58);
        return line(bx, 46 - h / 2, bx, 46 + h / 2, bx < x ? GREEN : '#a9b8ae', 3);
      }),
    ];
  },
};

const PLUM = '#322438';
const LIME = '#dae990';
/** A black record with a three-petal pink label turns under a tone arm; a lime spectrum dances beside it. */
export const disc: PlayerLook = {
  stage: { fill: { angle: 120, stops: ['#fbf4e8', '#f1e4cf'] } },
  h: 128, bleed: 6,
  panel: panel(PLUM, { dark: true, rim: '#bba4e9', shadow: '#1a0f1e' }),
  key: key(tone(LIME), PLUM),
  track: track(LIME, '#4a3a52', tone('#bba4e9'), 5),
  draw(f) {
    const [cx, cy, r] = [62, 64, 58];
    const deg = (clamp(f.v) * f.n * 200) % 360;
    const arm = -26 + 26 * clamp(f.press);
    const x0 = 136;
    return [
      shade(cx, cy + r + 2, r * 0.9, 5, 0.5),
      circle(cx, cy, r, { fill: { radial: true, stops: ['#2a2a30', '#141418', '#0b0b0e'] } }),
      ...range(9).map((i) => circle(cx, cy, 24 + i * 3.6, { stroke: '#000000', sw: 0.8, o: 0.6 })),
      path(`M${cx} ${cy}L${polar(cx, cy, r, -40)}A${r} ${r} 0 0 1 ${polar(cx, cy, r, -10)}Z`, { fill: { radial: true, stops: [['#ffffff', 0, 0], ['#ffffff', 1, 0.16]] } }),
      path(`M${cx} ${cy}L${polar(cx, cy, r, 140)}A${r} ${r} 0 0 1 ${polar(cx, cy, r, 170)}Z`, { fill: { radial: true, stops: [['#ffffff', 0, 0], ['#ffffff', 1, 0.12]] } }),
      group([
        circle(cx, cy, 21, { fill: round(tone('#f1a1b5')) }),
        ...range(3).map((i) => path(`M${cx} ${cy}Q${polar(cx, cy, 20, i * 120 - 30)} ${polar(cx, cy, 17, i * 120 + 12)}Q${polar(cx, cy, 9, i * 120 + 30)} ${cx} ${cy}Z`, { fill: PLUM })),
        circle(cx, cy, 3, { fill: '#e7d9ea' }),
      ], { t: turn(deg, cx, cy) }),
      ...range(16).map((i) => {
        const bx = x0 + i * ((f.w - x0 - 6) / 15);
        const h = Math.max(4, (loud(i * 3) * 0.7 + (f.still ? 0 : Math.abs(Math.sin(f.t * 7 + i * 0.8)) * 0.5 * f.press)) * 56);
        return line(bx, 98, bx, 98 - h, i / 15 < clamp(f.v) ? LIME : '#5a4a62', 3);
      }),
      group([
        circle(0, 0, 8, { fill: round(STEEL) }),
        path('M0 0L-6 58L-18 76', { stroke: '#000000', sw: 4, o: 0.3, t: move(2, 3) }),
        path('M0 0L-6 58L-18 76', { stroke: brushed(STEEL, 90), sw: 3.5 }),
        rect(-25, 72, 14, 9, 2, { fill: lit(STEEL), t: turn(35, -18, 76) }),
      ], { t: `${move(cx + 54, 6)} ${turn(arm)}` }),
    ];
  },
};

/** A silver-blue disc in a frosted ice case: a light sweeps its face as it turns. */
export const frost: PlayerLook = {
  stage: { fill: { angle: 120, stops: ['#f2f8fc', '#dcebf4'] } },
  h: 124, bleed: 6,
  panel: panel({ angle: 115, stops: ['#eef8fd', '#bfe2f2', '#8cc5e0'] }, { shadow: '#2a6d92' }),
  key: key(['#ffffff', '#d6edf8', '#8cbdd6'], '#174a66'),
  track: track({ stops: ['#4aa8d8', '#1d6fa0'] }, { down: true, stops: ['#a9cfe2', '#ffffff'] }, ['#ffffff', '#dbe6ee', '#8a9bab'], 5),
  draw(f) {
    const [cx, cy, r] = [f.w / 2, 60, 54];
    const deg = (clamp(f.v) * f.n * 145) % 360;
    return [
      shade(cx, cy + r + 4, r * 0.9, 6, 0.35, '#1b4f6e'),
      circle(cx, cy, r + 2, { fill: '#7fb3cc' }),
      circle(cx, cy, r, { fill: brushed(['#ffffff', '#b8d4e4', '#6d9ab5'], 35) }),
      group([
        ...range(6).map((i) => circle(cx, cy, 22 + i * 5.5, { stroke: '#ffffff', sw: 0.6, o: 0.5 })),
        path(arc(cx, cy, 44, 20, 80), { stroke: '#4f86a6', sw: 2, o: 0.6 }),
        path(arc(cx, cy, 38, 200, 230), { stroke: '#4f86a6', sw: 1.4, o: 0.5 }),
      ], { t: turn(deg, cx, cy) }),
      path(`M${cx} ${cy}L${polar(cx, cy, r, -50)}A${r} ${r} 0 0 1 ${polar(cx, cy, r, -20)}Z`, { fill: { radial: true, stops: [['#ffffff', 0, 0], ['#ffffff', 1, 0.75]] } }),
      path(`M${cx} ${cy}L${polar(cx, cy, r, 130)}A${r} ${r} 0 0 1 ${polar(cx, cy, r, 160)}Z`, { fill: { radial: true, stops: [['#ffffff', 0, 0], ['#ffffff', 1, 0.5]] } }),
      circle(cx, cy, 17, { fill: { radial: true, stops: ['#ffffff', '#d9ecf6'] }, stroke: '#8ab4ca', sw: 1 }),
      circle(cx, cy, 7, { fill: '#9cc9e0', stroke: '#ffffff', sw: 1.5 }),
      circle(cx, cy, r, { stroke: { down: true, stops: [['#ffffff', 0, 0.95], ['#ffffff', 1, 0.2]] }, sw: 1.4 }),
    ];
  },
};

/** Smoky glass with a soft colour cover that drifts while it plays; a light runs round the cover's edge. */
export const cover: PlayerLook = {
  stage: { fill: { radial: true, y: 0.8, stops: ['#1a1530', '#08080d'] }, dark: true },
  h: 96, idle: true,
  panel: panel({ down: true, stops: ['#26272f', '#101116'] }, { dark: true, rim: '#c9c3ff', shadow: '#000000', under: '#8b5cf6' }),
  key: key(['#ffffff', '#f1f1f4', '#b9bac4'], '#111218'),
  track: track('#ffffff', '#3a3b46', ['#ffffff', '#eeeef2', '#a9aab6'], 4),
  draw(f) {
    const s = 88;
    const drift = f.still ? 0 : f.t * f.press;
    const blob = (i: number, c: string) => circle(s / 2 + Math.cos(drift * 0.8 + i * 2.1) * 22, 4 + s / 2 + Math.sin(drift * 0.6 + i * 2.1) * 22, 34, { fill: c });
    const p = ((f.still ? 0.1 : f.t * 0.22) % 1) * 4;
    const side = Math.floor(p);
    const k = p - side;
    const [lx, ly] = [[k * s, 4], [s, 4 + k * s], [s - k * s, 4 + s], [0, 4 + s - k * s]][side];
    const x0 = s + 18;
    const x = x0 + clamp(f.v) * (f.w - x0);
    return [
      group([rect(4, 12, s - 8, s - 4, 18, { fill: '#000000' })], { blur: 7, o: 0.6 }),
      group([
        rect(0, 4, s, s, 0, { fill: '#ff8fb1' }),
        group([blob(0, '#7c5cff'), blob(1, '#ffcf6a'), blob(2, '#38bdf8')], { blur: 14 }),
      ], { clip: box(0, 4, s, s, 18) }),
      rect(0, 4, s, s, 18, { fill: { angle: 60, stops: [['#ffffff', 0, 0.45], ['#ffffff', 0.4, 0], ['#ffffff', 1, 0.08]] }, stroke: { down: true, stops: [['#ffffff', 0, 0.7], ['#ffffff', 1, 0.1]] }, sw: 1.2 }),
      glow(lx, ly, 22, '#c9c3ff', 0.9), circle(lx, ly, 2.4, { fill: '#ffffff' }),
      ...range(26).map((i) => {
        const bx = x0 + (i * (f.w - x0)) / 25;
        const h = Math.max(3, (loud(i * 2 + 5) + breathe(i, f.t, f.press, f.still)) * 46);
        return line(bx, 50 - h / 2, bx, 50 + h / 2, '#ffffff', 2.4, { o: bx <= x ? 0.95 : 0.28 });
      }),
      line(x, 18, x, 82, '#c9c3ff', 1.5, { o: 0.8 }),
    ];
  },
};

/** Hundreds of fine threads of light make a silk flower that turns while it plays. */
export const thread: PlayerLook = {
  stage: { fill: { radial: true, y: 0.8, stops: ['#2a0f22', '#070508'] }, dark: true },
  h: 140, bleed: 6, idle: true,
  panel: panel({ down: true, stops: ['#1f1720', '#0e0a10'] }, { dark: true, rim: '#ffb3d9', shadow: '#000000', under: '#ff4fa8' }),
  key: key(['#ffffff', '#f6eef3', '#c4b0bd'], '#1a1016'),
  track: track({ stops: ['#ff8fc8', '#ff4fa8'] }, '#3a2a36', ['#ffffff', '#ffe3f1', '#d08ab0'], 4),
  draw(f) {
    const [cx, cy] = [f.w / 2, 70];
    const spin = (f.still ? 0 : f.t * 9) + clamp(f.v) * 120;
    const bloom = 0.82 + 0.18 * clamp(f.press);
    const colors = ['#ff7ab8', '#ff4fa8', '#c86bff', '#ffd1e8'];
    return [
      glow(cx, cy, 70, '#ff4fa8', 0.35),
      group(range(84).map((i) => {
        const petal = i % 6;
        const j = Math.floor(i / 6);
        const a = petal * 60 + (j - 7) * 2.4;
        const r = (56 + rand(i, 3) * 14) * bloom;
        const [tx, ty] = polar(cx, cy, r, a);
        const [ax, ay] = polar(cx, cy, r * 0.75, a - 26 + j);
        const [bx, by] = polar(cx, cy, r * 0.75, a + 26 - j);
        return path(`M${cx} ${cy}Q${n2(ax)} ${n2(ay)} ${n2(tx)} ${n2(ty)}Q${n2(bx)} ${n2(by)} ${cx} ${cy}`, { stroke: colors[i % 4], sw: 0.9, o: 0.4 });
      }), { t: turn(spin, cx, cy) }),
      glow(cx, cy, 22, '#ffd1e8', 0.9),
      circle(cx, cy, 4, { fill: '#ffffff' }),
    ];
  },
};

const BROWN = '#3a2418';
/** A film projector with a face: two reels turn on top and a beam of light flickers out of the lens while it plays. */
export const projector: PlayerLook = {
  stage: { fill: { radial: true, y: 0.4, stops: ['#fff1c8', '#f3d38a'] } },
  h: 132, bleed: 8, idle: true,
  panel: panel({ down: true, stops: ['#fbe9b8', '#f1d48e'] }, { rim: '#ffffff', shadow: '#8a5a1a' }),
  key: key(tone('#e8452c'), '#fff3d6'),
  track: track('#e8452c', '#e3c27a', tone('#f0b429'), 5),
  draw(f) {
    const cx = f.w / 2 - 14;
    const deg = clamp(f.v) * f.n * 90 + (f.still ? 0 : f.t * 120 * f.press);
    const flick = f.still ? 1 : 0.75 + Math.sin(f.t * 23) * 0.12 + Math.sin(f.t * 41) * 0.08;
    const reel = (x: number, y: number, r: number, d: number): Shape[] => [
      circle(x, y + 2, r, { fill: BROWN }),
      circle(x, y, r, { fill: round(tone('#a9c2b2')), stroke: BROWN, sw: 2.5 }),
      group(range(5).map((i) => { const [hx, hy] = polar(x, y, r * 0.55, i * 72); return circle(hx, hy, r * 0.22, { fill: '#2f5b5a', stroke: BROWN, sw: 1.5 }); }), { t: turn(d, x, y) }),
      circle(x, y, r * 0.18, { fill: round(tone('#f0b429')), stroke: BROWN, sw: 1.5 }),
    ];
    const eye = (x: number) => [ellipse(x, 92, 6, 7.5, { fill: '#ffffff', stroke: BROWN, sw: 1.8 }), circle(x + 2, 93, 3, { fill: BROWN })];
    return [
      path(`M${cx + 66} 82L${f.w + 12} 48V128L${cx + 66} 100Z`, { fill: { stops: [['#fff6d0', 0, 0.85], ['#fff6d0', 1, 0]] }, o: clamp(f.press) * flick }),
      shade(cx, 128, 62, 5, 0.35, '#5a3a10'),
      path(`M${cx - 26} 40L${cx - 14} 70M${cx + 26} 34L${cx + 14} 70`, { stroke: BROWN, sw: 2 }),
      ...reel(cx - 26, 38, 26, deg),
      ...reel(cx + 26, 32, 30, -deg * 0.9),
      line(cx - 30, 116, cx - 34, 126, BROWN, 4), line(cx + 30, 116, cx + 34, 126, BROWN, 4),
      rect(cx - 56, 66, 112, 52, 14, { fill: { down: true, stops: ['#3f8584', '#2f6b6a', '#245654'] }, stroke: BROWN, sw: 3 }),
      rect(cx - 48, 72, 6, 30, 3, { fill: '#ffffff', o: 0.25 }),
      rect(cx - 30, 78, 52, 32, 9, { fill: '#7fb6a8', stroke: BROWN, sw: 2 }),
      ...eye(cx - 14), ...eye(cx + 6),
      path(`M${cx - 10} 103Q${cx - 4} 107 ${cx + 2} 103`, { stroke: BROWN, sw: 1.8 }),
      rect(cx + 54, 80, 16, 22, 4, { fill: lit(tone('#f0b429')), stroke: BROWN, sw: 2.5 }),
      circle(cx + 72, 91, 9, { fill: { radial: true, x: 0.35, y: 0.3, stops: ['#ffffff', '#cfe8f0', '#6a9aa8'] }, stroke: BROWN, sw: 2.5 }),
      glow(cx + 74, 91, 18, '#fff3b0', clamp(f.press) * flick),
    ];
  },
};

function skipLook(ahead: boolean): Scene {
  return {
    w: 28, h: 28,
    draw(f) {
      const flip = ahead ? '' : 'translate(28 0) scale(-1 1)';
      return [
        group([path(arc(14, 15, 9, 60, 360), { stroke: f.c.ink, sw: 2.4 }), path('M13 1.6L19 6L13 10.4Z', { fill: f.c.ink, stroke: f.c.ink, sw: 1.2 })], { t: flip || undefined, o: 0.85 }),
        { k: 'text', x: 14, y: 18.5, size: 9, text: '5', anchor: 'middle', fill: f.c.ink },
      ];
    },
  };
}
/** Back and ahead five seconds: a round arrow with a 5, in the stage's ink. */
export const back5 = skipLook(false);
export const ahead5 = skipLook(true);
