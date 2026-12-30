// Loader scenes, for <Loader look={…}> on both platforms. Each is an object on its own stage that keeps moving while
// loading: `t` is the seconds spent loading, `v` how far it has come (it creeps towards 95% and runs to 100% at the
// finish), `v2` the finish, 0 to 1 once `done` turns on. The clock stops where it is when the finish ends, so the last
// frame stays put. With reduced motion `t` stays 0, `still` is set and `v` is 60%: the pose then is the still picture.
import { useRef } from 'react';
import { useOnce, usePausedClock } from './hooks';
import { ball, brushed, glow, INK, lit, RED, recess, ripple, round, shade, shine, slab, STEEL, tone, WOOD, type Tone } from './material';
import { arc, circle, clamp, dotGrid, easeBack, easeInOut, easeOut, ellipse, group, hump, label, lerp, line, mix, move, n2, part, path, polar, poly, rand, range, rect, scaleAt, star, tick, turn, water, type Frame, type Paint, type Scene, type Shape } from './scene';

export interface LoaderLook extends Scene {
  w: number;
  /** Length of the finish in ms. */
  ms?: number;
}

/** How far a wait of `t` seconds has come: quick at first, then slower, never quite done. */
const progress = (t: number) => 0.95 * (1 - Math.exp(-t / 6));

/** The loop's clock, the progress and the finish. The clock runs until the finish has played, and starts again from 0
 *  when `done` turns off. */
export function useLoaderFrame(done: boolean, still: boolean, ms = 900) {
  const finish = useOnce(done, ms, still);
  const clock = usePausedClock(!still && !(done && finish >= 1));
  const start = useRef(0);
  const was = useRef(done);
  if (was.current !== done) {
    was.current = done;
    if (!done) start.current = clock;
  }
  const t = clock - start.current;
  return { t, v: still ? (done ? 1 : 0.6) : lerp(progress(t), 1, easeOut(finish)), v2: finish };
}

// Every scene is drawn in the same box, so the family lines up.
const W = 240;
const H = 136;
const CX = W / 2;
const box240 = { w: W, h: H, bleed: 20 } as const;
/** Where `t` is in a loop of `s` seconds, 0 to 1. */
const loop = (t: number, s: number, delay = 0) => ((((t - delay) / s) % 1) + 1) % 1;
const pct = (v: number) => `${Math.round(clamp(v) * 100)}%`;
/** Where a wheel turning `speed` degrees a second is; once the finish starts it slows to a stop over `stop` seconds. */
function coast(f: Frame, ms: number, speed: number, stop: number) {
  const e = (f.v2 * ms) / 1000;
  const s = Math.min(e, stop);
  return speed * (f.t - e + s - (s * s) / (2 * stop));
}
const sparkle = (x: number, y: number, r: number, fill = '#ffffff', o = 1): Shape => path(star(x, y, 4, r, r * 0.28), { fill, o });
/** A rim of light round a rounded box: bright on top, a little on the lower edge. */
const rim = (x: number, y: number, w: number, h: number, r: number, o = 0.8): Shape =>
  rect(x + 1, y + 1, w - 2, h - 2, Math.max(0, r - 1), { stroke: { down: true, stops: [['#ffffff', 0, o], ['#ffffff', 0.35, 0], ['#ffffff', 1, o * 0.3]] }, sw: 1.5 });

const BEADS = [tone('#3d7bff'), tone('#9a5cff'), tone('#ff9440')];
const GREEN = tone('#21c063');
/** Ball `i` of three that bounce in turn: how high it is, 0 to 1, and how flat (its width grows and its height shrinks by
 *  `sq`). `land` brings it to rest. */
function bounce(f: Frame, i: number, land: number) {
  const p = loop(f.t, 1.2, i * 0.2);
  const a = part(p, 0, 0.62);
  return {
    up: f.still ? 0 : 4 * a * (1 - a) * (1 - land),
    sq: f.still ? 0 : (hump(part(p, 0.62, 0.8)) * 0.26 - hump(part(p, 0, 0.12)) * 0.12) * (1 - land),
  };
}
/** Three glossy beads bounce in turn out of a porcelain trough. Done: they drop in and turn green, and the trough closes
 *  round them into one green button with a tick. The default. */
export const dots: LoaderLook = {
  ...box240, ms: 1300, sound: 'pop',
  stage: { fill: { radial: true, y: 0.42, r: 0.8, stops: ['#ffffff', '#eef3fb', '#d6e0f0'] } },
  draw(f) {
    const land = easeInOut(part(f.v2, 0, 0.3));
    const close = easeInOut(part(f.v2, 0.35, 0.68));
    const pop = part(f.v2, 0.62, 1);
    const half = lerp(78, 34, close);
    const r = lerp(30, 34, close);
    const s = 1 + 0.1 * hump(pop);
    return [
      shade(CX, 114, half + 16, 9, 0.32, '#2c3e66'),
      ripple(CX, 74, 34, 64, pop, GREEN[1], 3),
      group([
        rect(CX - half, 46, half * 2, 64, r, { fill: '#a7b4cb' }),
        rect(CX - half, 40, half * 2, 64, r, { fill: lit(['#ffffff', '#f2f5fa', '#d0d9e8']) }),
        rect(CX - half, 40, half * 2, 64, r, { fill: lit(GREEN), o: close }),
        rim(CX - half, 40, half * 2, 64, r),
        // The groove the beads sit in, shaded on its upper lip.
        group([
          rect(CX - half + 12, 60, half * 2 - 24, 28, 14, { fill: { down: true, stops: ['#c2ccde', '#eef2f8'] } }),
          rect(CX - half + 12, 60, half * 2 - 24, 10, 8, { fill: { down: true, stops: [['#4a5a7a', 0, 0.22], ['#4a5a7a', 1, 0]] } }),
        ], { o: 1 - close }),
        ...range(3).flatMap((i) => {
          const { up, sq } = bounce(f, i, land);
          const x = lerp(CX + (i - 1) * 36, CX, close);
          const k = 1 - close;
          const green = part(f.v2, 0.08 + i * 0.08, 0.22 + i * 0.08);
          return k <= 0 ? [] : [
            ellipse(x, 86, 10 * (1 - up * 0.5) * k, 2.6 * k, { fill: '#26324a', o: 0.3 * (1 - up * 0.6) }),
            group([...ball(0, -12, 12, BEADS[i]), group(ball(0, -12, 12, GREEN), { o: green })],
              { t: `${move(x, 86 - up * 46)} scale(${n2((1 + sq) * k)} ${n2((1 - sq) * k)})` }),
          ];
        }),
        ellipse(CX - 14, 52, 13, 5, { fill: '#ffffff', o: 0.6 * close, t: turn(-20, CX - 14, 52) }),
        tick(CX, 74, 36, '#ffffff', part(f.v2, 0.62, 0.95)),
      ], { t: scaleAt(CX, 72, s) }),
    ];
  },
};

/** The bouncing balls over something from a school subject. Done: the balls land, hop once together and turn green, and
 *  the middle one carries a tick. `y` is where a ball rests and `dip` how far
 *  what is under it gives way; `back` and `front` are drawn behind and before the balls. */
function bouncers({ y, r = 12, gap = 36, high = 46, balls = BEADS, dip = () => 0, back, front }: {
  y: number; r?: number; gap?: number; high?: number; balls?: Tone[]; dip?: (b: { up: number; sq: number }) => number;
  back: (f: Frame, b: { up: number; sq: number }[]) => Shape[]; front?: (f: Frame, b: { up: number; sq: number }[]) => Shape[];
}): LoaderLook['draw'] {
  return (f) => {
    const land = easeInOut(part(f.v2, 0, 0.3));
    const cheer = hump(part(f.v2, 0.4, 0.75)) * 0.6;
    const b = range(3).map((i) => { const { up, sq } = bounce(f, i, land); return { up: up + cheer, sq }; });
    return [
      ...back(f, b),
      ...range(3).flatMap((i) => [
        group([...ball(0, -r, r, balls[i]), group(ball(0, -r, r, GREEN), { o: part(f.v2, 0.4 + i * 0.05, 0.6 + i * 0.05) })],
          { t: `${move(CX + (i - 1) * gap, y + dip(b[i]) - b[i].up * high)} scale(${n2(1 + b[i].sq)} ${n2(1 - b[i].sq)})` }),
        ripple(CX + (i - 1) * gap, y + dip(b[i]) - r, r, r * 1.9, part(f.v2, 0.7, 1), GREEN[1], 3),
      ]),
      ...(front?.(f, b) ?? []),
      tick(CX, y + dip(b[1]) - r - b[1].up * high, r * 1.15, '#ffffff', part(f.v2, 0.6, 0.85)),
    ];
  };
}

/** Maths: the balls bounce along a wooden ruler, each on its own whole number. */
export const ruler: LoaderLook = {
  ...box240, ms: 1300, sound: 'click',
  stage: { fill: { angle: 80, stops: ['#fbfcff', '#e6ecfb', '#cfdaf4'] } },
  draw: bouncers({
    y: 80, gap: 48,
    back: (_, b) => {
      const [x, y, w, h] = [CX - 88, 80, 176, 32];
      const cm = 24;
      const at = (i: number) => x + 16 + i * cm;
      return [
        shade(CX, 120, 100, 7, 0.3, '#3a2a10'),
        ...slab(x, y, w, h, 5, ['#ffe9b0', '#f7c65a', '#b97a1c'], 5),
        ...range(3).map((i) => path(`M${x + 4} ${y + 9 + i * 8}q${w / 4} ${i % 2 ? 3 : -3} ${w / 2} 0t${w / 2 - 8} 0`, { stroke: '#d9992f', sw: 1, o: 0.35 })),
        path(range(6).flatMap((i) => range(4).map((j) => `M${n2(at(i) + ((j + 1) * cm) / 5)} ${y + 1}v5`)).join(''), { stroke: '#7a4a0a', sw: 1.1, o: 0.8 }),
        path(range(7).map((i) => `M${at(i)} ${y + 1}v10`).join(''), { stroke: '#5e3706', sw: 1.8 }),
        ...range(7).map((i) => label(at(i), y + 24, 11, String(i), '#5e3706', { display: true })),
        ...b.map((q, i) => ellipse(CX + (i - 1) * 48, y + 1.5, 11 * (1 - q.up * 0.5), 2.4, { fill: '#5e3706', o: 0.35 * (1 - q.up * 0.7) })),
      ];
    },
  }),
};

/** Where a free spring's pad is, and how far a ball presses it down. */
const SPRING = 73;
const give = (b: { up: number; sq: number }) => 6 * (1 - part(b.up, 0, 0.12)) + Math.max(0, b.sq) * 40;
/** Physics: each ball lands on a coil spring, squeezes it and is thrown up again. */
export const springs: LoaderLook = {
  ...box240, ms: 1300, sound: 'spring',
  stage: { fill: { radial: true, y: 0.42, r: 0.8, stops: ['#f7fbff', '#d8e6f8', '#aec6e6'] } },
  draw: bouncers({
    y: SPRING, gap: 48, dip: give,
    back: () => [
      shade(CX, 121, 96, 7, 0.32, '#1c2c4a'),
      ...slab(CX - 84, 106, 168, 10, 5, STEEL, 4),
    ],
    front: (_, b) => b.flatMap((q, i) => {
      const x = CX + (i - 1) * 48;
      const y = SPRING + give(q);
      const n = 4;
      const step = (101 - y) / n;
      // Each turn goes across in front, then back behind.
      const turns = (d: (y0: number) => string) => range(n).map((j) => d(y + 5 + j * step)).join('');
      const near = turns((y0) => `M${x - 11} ${n2(y0)}Q${x} ${n2(y0 + 3)} ${x + 11} ${n2(y0 + step / 2)}`);
      return [
        path(turns((y0) => `M${x + 11} ${n2(y0 + step / 2)}Q${x} ${n2(y0 + step)} ${x - 11} ${n2(y0 + step)}`), { stroke: '#5c6880', sw: 3 }),
        path(near, { stroke: '#39435a', sw: 4.6 }),
        path(near, { stroke: { stops: ['#8d9ab2', '#ffffff', '#8d9ab2'] }, sw: 2.8 }),
        ...slab(x - 15, y, 30, 4, 2, RED, 2),
      ];
    }),
  }),
};

/** Chemistry: the balls hop in and out of three test tubes in a rack. */
export const tubes: LoaderLook = {
  ...box240, ms: 1300, sound: 'drop',
  stage: { fill: { angle: 80, stops: ['#f4fbff', '#dcedf5', '#c0dbe8'] } },
  draw: bouncers({
    y: 96, r: 10, gap: 44, high: 74,
    back: (f, b) => [
      shade(CX, 122, 90, 7, 0.3, '#2a2010'),
      // The rack stands behind the tubes, so the balls stay in sight.
      ...slab(CX - 82, 70, 164, 8, 4, WOOD, 3),
      ...[-82, 74].flatMap((x) => slab(CX + x, 64, 8, 52, 3, WOOD, 3)),
      ...slab(CX - 86, 112, 172, 8, 4, WOOD, 3),
      ...b.flatMap((q, i) => {
        const x = CX + (i - 1) * 44;
        const lift = (1 - part(q.up, 0, 0.35)) * 3;
        return [
          path(`M${x - 13} 58V104a13 13 0 0 0 26 0V58Z`, { fill: '#f4fbff', o: 0.82 }),
          path(`M${x - 12} ${n2(84 - lift)}q6 ${n2(Math.sin(f.t * 5 + i) * 2)} 12 0t12 0V104a12 12 0 0 1 -24 0Z`, { fill: { down: true, stops: [BEADS[i][0], BEADS[i][1]] }, o: 0.75 }),
          ...range(3).map((j) => { const p = loop(f.t, 1.5, j * 0.5 + i * 0.3); return circle(x + (rand(j, i + 2) - 0.5) * 14, lerp(108, 88, p), 1.6, { fill: '#ffffff', o: f.still ? 0 : 0.8 * hump(p) }); }),
        ];
      }),
    ],
    front: () => [
      ...range(3).flatMap((i) => {
        const x = CX + (i - 1) * 44;
        return [
          path(`M${x - 13} 58V104a13 13 0 0 0 26 0V58`, { fill: { angle: 0, stops: [['#ffffff', 0, 0.45], ['#ffffff', 0.35, 0], ['#ffffff', 1, 0.25]] }, stroke: '#86a8bc', sw: 1.8 }),
          rect(x - 16, 54, 32, 5, 2.5, { fill: '#e8f4fa', stroke: '#86a8bc', sw: 1.4 }),
          rect(x - 9, 64, 3, 34, 1.5, { fill: '#ffffff', o: 0.85 }),
        ];
      }),
    ],
  }),
};

const PEAS = [tone('#86cc2f'), tone('#6fbf28'), tone('#97d63c')];
/** Biology: three peas hop in an open pod. */
export const pod: LoaderLook = {
  ...box240, ms: 1300, sound: 'pop',
  stage: { fill: { radial: true, y: 0.42, r: 0.8, stops: ['#fbfff2', '#e2f3cd', '#bfe0a0'] } },
  draw: bouncers({
    y: 93, r: 13, gap: 38, balls: PEAS,
    back: (_, b) => [
      shade(CX, 120, 88, 7, 0.3, '#1e3a10'),
      // The stalk with its cap, then the back shell and its hollow.
      path(`M${CX - 86} 78C${CX - 98} 72 ${CX - 102} 62 ${CX - 98} 52`, { stroke: '#4c8a22', sw: 5 }),
      path(`M${CX + 90} 74q10 -4 12 -14`, { stroke: '#4c8a22', sw: 2.6 }),
      path(`M${CX - 90} 76C${CX - 50} 62 ${CX + 50} 62 ${CX + 92} 74C${CX + 66} 104 ${CX - 60} 108 ${CX - 90} 76Z`, { fill: { down: true, stops: ['#5fa52a', '#2f6d14'] } }),
      path(`M${CX - 80} 77C${CX - 46} 68 ${CX + 46} 68 ${CX + 80} 76C${CX + 56} 98 ${CX - 54} 101 ${CX - 80} 77Z`, { fill: { down: true, stops: ['#2f6d14', '#4c8f20'] } }),
      ...b.map((q, i) => ellipse(CX + (i - 1) * 38, 92, 12 * (1 - q.up * 0.4), 3, { fill: '#173d08', o: 0.45 * (1 - q.up * 0.6) })),
    ],
    front: () => [
      path(`M${CX - 90} 76C${CX - 56} 92 ${CX + 56} 92 ${CX + 92} 74C${CX + 74} 126 ${CX - 66} 130 ${CX - 90} 76Z`, { fill: { down: true, stops: [['#b6e85e', 0], ['#7cc534', 0.45], ['#458f1c', 1]] } }),
      path(`M${CX - 90} 76C${CX - 56} 92 ${CX + 56} 92 ${CX + 92} 74`, { stroke: '#e2ffa6', sw: 2.4, o: 0.9 }),
      path(`M${CX - 62} 98C${CX - 30} 112 ${CX + 34} 111 ${CX + 64} 96`, { stroke: '#ffffff', sw: 3, o: 0.28 }),
      path(`M${CX - 94} 70q12 -4 16 6q-6 10 -14 6q-6 -4 -2 -12Z`, { fill: lit(['#9ad84a', '#5da828', '#35730f']) }),
    ],
  }),
};

const FIRE = ['#ff5a1f', '#ffb238', '#ffe7a0'];
const fire = (k: number) => (k < 0.7 ? mix(FIRE[0], FIRE[1], k / 0.7) : mix(FIRE[1], FIRE[2], (k - 0.7) / 0.3));
/** A dark dial with a ring of light that runs round as the number climbs. Done: the ring closes, flares out, and the
 *  number gives way to a gold tick. */
export const ring: LoaderLook = {
  ...box240, ms: 1300, sound: 'chime',
  stage: {
    fill: { radial: true, y: 0.45, r: 0.8, stops: ['#2d2f68', '#17183e', '#0a0a1f'] }, dark: true,
    draw: (w, h) => [ellipse(w / 2, h * 0.88, w * 0.42, 30, { fill: { radial: true, stops: [['#7a5cff', 0, 0.28], ['#7a5cff', 1, 0]] } })],
  },
  draw(f) {
    const cy = 68;
    const R = 52;
    const sweep = Math.max(6, clamp(f.v) * 359.5);
    const flare = part(f.v2, 0.25, 0.85);
    const end = part(f.v2, 0.5, 1);
    const [hx, hy] = polar(CX, cy, R, sweep);
    const band = loop(f.t, 1.3) * sweep;
    return [
      shade(CX, 132, 64, 6, 0.5),
      glow(CX, cy, 100, '#ffb238', 0.5 * hump(flare) + 0.22 * end),
      circle(CX, cy, 66, { fill: round(['#4d5088', '#262852', '#10112a']) }),
      circle(CX, cy, 65, { stroke: { down: true, stops: [['#ffffff', 0, 0.45], ['#ffffff', 0.5, 0.02], ['#ffffff', 1, 0.15]] }, sw: 1.5 }),
      ...range(60).map((i) => {
        const on = i * 6 <= sweep;
        return line(...polar(CX, cy, 60.5, i * 6), ...polar(CX, cy, i % 5 ? 62.5 : 64, i * 6), on ? '#ffc35a' : '#8f93c8', i % 5 ? 1 : 1.6, { o: on ? 0.9 : 0.35 });
      }),
      circle(CX, cy, R, { stroke: '#07071a', sw: 10 }),
      circle(CX, cy, R + 5.5, { stroke: '#ffffff', sw: 1, o: 0.08 }),
      circle(CX, cy, 44, { fill: { radial: true, x: 0.4, y: 0.3, stops: ['#23265a', '#0d0e26'] } }),
      group([path(arc(CX, cy, R, 0, sweep), { stroke: '#ff8a1f', sw: 12 })], { blur: 6, o: 0.75 }),
      ...range(Math.ceil(sweep / 7.5)).map((i) => path(arc(CX, cy, R, i * 7.5, Math.min(sweep, i * 7.5 + 8)), { stroke: fire((i * 7.5) / sweep), sw: 7 })),
      // A brighter band runs along the lit arc to the head, so the light never stands still.
      f.still || f.v2 > 0 ? group([]) : path(arc(CX, cy, R, Math.max(0, band - 24), band), { stroke: '#fff3c8', sw: 3, o: 0.65 }),
      glow(hx, hy, 20 + 3 * Math.sin(f.t * 9), '#ffd36b', 0.95 * (1 - end)),
      circle(hx, hy, 4.5, { fill: '#ffffff', o: 1 - end }),
      ripple(CX, cy, R, R + 40, flare, '#ffd36b', 4),
      label(CX, cy + 9, 26, pct(f.v), '#ffffff', { o: 1 - part(f.v2, 0.42, 0.56) }),
      tick(CX, cy + 1, 38, '#ffd36b', part(f.v2, 0.55, 0.95)),
    ];
  },
};

/** A snowflake with six branched arms. */
function snowflake(x: number, y: number, r: number) {
  let d = '';
  for (let i = 0; i < 6; i++) {
    const a = i * 60;
    const [ex, ey] = polar(x, y, r, a);
    const [mx, my] = polar(x, y, r * 0.55, a);
    const [lx, ly] = polar(mx, my, r * 0.32, a - 45);
    const [rx, ry] = polar(mx, my, r * 0.32, a + 45);
    d += `M${n2(x)} ${n2(y)}L${n2(ex)} ${n2(ey)}M${n2(mx)} ${n2(my)}L${n2(lx)} ${n2(ly)}M${n2(mx)} ${n2(my)}L${n2(rx)} ${n2(ry)}`;
  }
  return d;
}
/** A capsule of clear ice with a groove that a silver arc spins round. Done: the arc closes and a snowflake freezes
 *  in the ring. */
export const ice: LoaderLook = {
  ...box240, ms: 1300,
  stage: {
    fill: { angle: 90, stops: ['#f5fafd', '#dceaf4'] },
    draw: (w, h) => range(18).map((i) => sparkle(rand(i, 7) * w, rand(i, 8) * h, 2 + rand(i, 9) * 4, '#ffffff', 0.9)),
  },
  draw(f) {
    const [x, y, w, h, r] = [74, 0, 92, 130, 46];
    const cy = 48;
    const R = 29;
    const close = easeOut(part(f.v2, 0, 0.35));
    const flake = easeBack(part(f.v2, 0.3, 0.75));
    const a = f.t * 400;
    const len = lerp(250, 359.5, close);
    const [hx, hy] = polar(CX, cy, R, a + len);
    return [
      shade(CX, 134, 54, 6, 0.4, '#2d6f93'),
      rect(x, y + 6, w, h, r, { fill: '#5d9cc0' }),
      rect(x, y, w, h, r, { fill: { angle: 70, stops: [['#f4fcff', 0], ['#bfe5f6', 0.45], ['#7fbedd', 1]] } }),
      // Facets and cracks seen through the ice.
      path(poly([[x + 8, 88], [x + 50, 72], [x + 30, 122]]), { fill: '#ffffff', o: 0.22 }),
      path(poly([[x + 58, 94], [x + 84, 82], [x + 80, 118]]), { fill: '#4e94bd', o: 0.16 }),
      path(`M${x + 14} 34L${x + 30} 48L${x + 26} 62M${x + 30} 48L${x + 44} 44`, { stroke: '#ffffff', sw: 1, o: 0.55 }),
      rect(x, y, w, h, r, { fill: '#ffffff', o: 0.3 * part(f.v2, 0.4, 1) }),
      rim(x, y, w, h, r, 0.95),
      shine(`M${x + 12} 46C${x + 10} 70 ${x + 10} 94 ${x + 16} 116L${x + 21} 114C${x + 16} 92 ${x + 16} 70 ${x + 18} 48Z`, 0.75),
      // The groove: shaded on its upper side, lit on its lower lip.
      circle(CX, cy, R, { stroke: { down: true, stops: ['#2c6a8f', '#9fd0e6'] }, sw: 11 }),
      circle(CX, cy, R + 6.5, { stroke: '#ffffff', sw: 1.2, o: 0.7 }),
      path(arc(CX, cy + 1.5, R, a, a + len), { stroke: '#174a6a', sw: 6.5, o: 0.45 }),
      path(arc(CX, cy, R, a, a + len), { stroke: { angle: 90, stops: ['#ffffff', '#d8f1fc', '#8fcdea'] }, sw: 6.5 }),
      glow(hx, hy, 10, '#ffffff', 1 - close),
      group([glow(CX, cy, 26, '#ffffff', 0.9), path(snowflake(CX, cy + 1, 19), { stroke: '#ffffff', sw: 3.4 }), path(snowflake(CX, cy, 19), { stroke: '#2a78a8', sw: 2.6 })],
        { t: `${scaleAt(CX, cy, flake)} ${turn(flake * 30, CX, cy)}`, o: flake > 0 ? 1 : 0 }),
      ...range(4).map((i) => { const k = part(f.v2, 0.5 + i * 0.08, 1); return sparkle(...polar(CX, cy, 36 + 6 * i, 40 + i * 90), 6 * hump(k)); }),
      label(CX, 108, 16, pct(f.v), '#123e52', { face: 'mono' }),
    ];
  },
};

const CANDY = [tone('#ff4fa3'), tone('#2fb6ff'), tone('#a35cff')];
/** The jelly's dome, standing on `by`. */
const dome = (by: number, hw: number, ht: number) =>
  `M${CX - hw} ${by}C${CX - hw - 2} ${by - ht * 0.55} ${CX - hw * 0.62} ${by - ht} ${CX} ${by - ht}C${CX + hw * 0.62} ${by - ht} ${CX + hw + 2} ${by - ht * 0.55} ${CX + hw} ${by}Q${CX} ${by + 7} ${CX - hw} ${by}Z`;
/** A see-through jelly opens its mouth for the candy that drops on its head, swallows it and wobbles. Done: it shuts its
 *  eyes, hops for joy and lands with a squish. */
export const cell: LoaderLook = {
  ...box240, ms: 1400, sound: 'pop',
  stage: { fill: { radial: true, y: 0.4, r: 0.8, stops: ['#fffaf0', '#fde8bf', '#f6cf86'] } },
  draw(f) {
    const P = 1.5;
    const p = f.still ? 0.9 : loop(f.t, P);
    const n = Math.floor(f.t / P);
    const live = f.v2 > 0 ? 0 : 1;
    const hit = part(p, 0.45, 1);
    const crouch = hump(part(f.v2, 0, 0.2));
    const hop = hump(part(f.v2, 0.15, 0.55));
    const landed = part(f.v2, 0.55, 1);
    const sq = (hit > 0 ? Math.sin(hit * Math.PI * 3) * (1 - hit) * 0.14 * live : 0) + crouch * 0.14
      + (landed > 0 ? Math.sin(landed * Math.PI * 3) * (1 - landed) * 0.18 : 0) - hop * 0.08;
    const by = 118;
    const top = by - 74;
    const open = live * hump(part(p, 0.15, 0.5));
    const happy = f.v2 > 0.12;
    const blink = !happy && loop(f.t, 3.1) > 0.95;
    const candy = CANDY[n % 3];
    const fall = part(p, 0, 0.45);
    const sink = part(p, 0.45, 0.95);
    const pop = part(f.v2, 0.5, 1);
    return [
      shade(CX, 122, 62 * (1 - hop * 0.35), 8, 0.3 * (1 - hop * 0.5), '#b4441a'),
      ellipse(CX, 120, 44, 5, { fill: '#ff7a3c', o: 0.22 * (1 - hop) }),
      group([
        path(dome(by, 50, 74), { fill: { radial: true, x: 0.38, y: 0.3, r: 0.8, stops: [['#ffb892', 0], ['#ff5b3d', 0.55], ['#cf2a2e', 1]] }, o: 0.94 }),
        // Light through the jelly gathers at its foot; the swallowed candy sinks and fades inside.
        ellipse(CX, by - 12, 34, 10, { fill: { radial: true, stops: [['#ffd9a8', 0, 0.85], ['#ffd9a8', 1, 0]] } }),
        circle(CX + 3, lerp(top + 10, by - 26, easeOut(sink)), 7 * (1 - sink * 0.5), { fill: candy[1], o: 0.7 * (1 - sink) * live * (sink > 0 ? 1 : 0) }),
        path(dome(by, 50, 74), { stroke: { down: true, stops: [['#ffffff', 0, 0.7], ['#ffffff', 0.45, 0], ['#ffe0c0', 1, 0.5]] }, sw: 2 }),
        ellipse(CX - 25, top + 20, 13, 7, { fill: { down: true, stops: [['#ffffff', 0, 0.95], ['#ffffff', 1, 0.35]] }, t: turn(-32, CX - 25, top + 20) }),
        circle(CX - 37, top + 34, 2.6, { fill: '#ffffff', o: 0.8 }),
        ellipse(CX - 27, by - 27, 8, 4.5, { fill: '#ff8fa0', o: happy ? 0.8 : 0.5 }),
        ellipse(CX + 27, by - 27, 8, 4.5, { fill: '#ff8fa0', o: happy ? 0.8 : 0.5 }),
        ...[-15, 15].flatMap((dx) => happy
          ? [path(`M${CX + dx - 5} ${by - 34}q5 -6 10 0`, { stroke: '#4a1710', sw: 3 })]
          : [ellipse(CX + dx, by - 35, 4.2, blink ? 0.8 : 5.4, { fill: '#3a120c' }), circle(CX + dx + 1.4, by - 37, 1.5, { fill: '#ffffff', o: blink ? 0 : 1 })]),
        happy
          ? path(`M${CX - 9} ${by - 23}q9 10 18 0Z`, { fill: '#7a1616', stroke: '#7a1616', sw: 2 })
          : open > 0.05
            ? group([ellipse(CX, by - 21, 4 + open * 2, 2 + open * 5, { fill: '#6e1414' }), ellipse(CX, by - 18 + open * 2, 3 * open, 1.6 * open, { fill: '#ff8a8a' })])
            : path(`M${CX - 6} ${by - 22}q6 5 12 0`, { stroke: '#5a1510', sw: 2.6 }),
      ], { t: `${move(0, -hop * 28)} ${scaleAt(CX, by, 1 + sq, 1 - sq)}` }),
      fall < 1 && live ? group(ball(CX + 3, lerp(-18, top - 6, fall * fall), 8, candy)) : group([]),
      ...range(4).map((i) => sparkle(...polar(CX, 78, 66 + (i % 2) * 8, -60 + i * 40), 7 * easeBack(pop), '#ffc23d')),
    ];
  },
};

/** A cassette winds its tape from reel to reel as the counter runs. Done: the reels coast to a stop with a click and an
 *  orange play key lights up in the window. */
export const tape: LoaderLook = {
  ...box240, ms: 1100, sound: 'click',
  stage: { fill: { radial: true, x: 0.44, y: 0.4, r: 0.75, stops: ['#644c3c', '#231e1f', '#141318'] }, dark: true },
  draw(f) {
    const v = clamp(f.v);
    const spin = coast(f, 1100, 172, 0.45);
    const jolt = hump(part(f.v2, 0.4, 0.52));
    const play = part(f.v2, 0.5, 0.85);
    const reel = (x: number, fill: number): Shape[] => [
      circle(x, 57, 31, { fill: '#161415', stroke: '#615346', sw: 0.7 }),
      circle(x, 57, 19 + 11 * fill, { fill: { radial: true, stops: ['#81543d', '#5a3828', '#3b251c'] }, stroke: '#916845', sw: 0.6 }),
      circle(x, 57, 18.5, { fill: round(['#fffaf0', '#e5dfd2', '#b8b0a0']), stroke: '#201b19', sw: 1.4 }),
      circle(x, 57, 7.5, { fill: '#29282c', stroke: '#a48f7a', sw: 1.4 }),
      circle(x, 57, 2.8, { fill: '#aba89b' }),
      group(range(6).map((i) => circle(...polar(x, 57, 13, i * 60), 3.6, { fill: '#26212a' })), { t: turn(spin, x, 57) }),
    ];
    const mark = 30 + 146 * v;
    return [
      shade(CX, 128, 108, 9, 0.6),
      group([
        rect(2, 6, 200, 115, 15, { fill: '#695f56' }),
        rect(2, 1, 200, 115, 15, { fill: { down: true, stops: ['#fff9e9', '#eee4d7', '#c1b4a3'] } }),
        rim(2, 1, 200, 115, 15, 1),
        ...[12, 192].flatMap((x) => [12, 105].flatMap((y) => [
          circle(x, y, 3.6, { fill: '#544944', stroke: '#fffcf0', sw: 0.8 }),
          line(x - 1.4, y + 1.4, x + 1.4, y - 1.4, '#e7dfcd', 1.2),
        ])),
        ...range(3).map((i) => rect(150 + i * 11, 9, 9, 5, 0.7, { fill: ['#e7612a', '#bd401e', '#372f27'][i] })),
        label(46, 15, 9, 'TYPE I', '#4e443d', { face: 'mono' }),
        line(76, 12, 134, 12, '#9e8f7b', 1),
        rect(12, 21, 180, 70, 11, { fill: { down: true, stops: ['#0d0d0f', '#292422', '#171412'] }, stroke: '#817368', sw: 1.8 }),
        ...reel(58, 1 - v), ...reel(146, v),
        rect(94, 37, 16, 40, 6, { fill: '#08090c', stroke: '#494442', sw: 1 }),
        ...range(5).map((i) => rect(97, 68 - i * 6, 10, 4, 0.8,
          { fill: f.v2 > 0 ? (i < 2 * (1 - f.v2) ? '#ff9c3a' : '#372d29') : i <= 2 + Math.sin(f.t * 7) * 1.6 ? (i > 3 ? '#ff4c26' : '#ff9c3a') : '#372d29' })),
        group([
          glow(102, 57, 34, '#ff7a2a', 0.8),
          circle(102, 58.5, 15, { fill: '#7a2a0c' }),
          circle(102, 57, 15, { fill: round(tone('#ff6a2a')) }),
          path('M98 50L109 57L98 64Z', { fill: '#ffffff', stroke: '#ffffff', sw: 2 }),
        ], { t: scaleAt(102, 57, easeBack(play)), o: play > 0 ? 1 : 0 }),
        shine('M16 25H120L96 50H16Z', 0.08),
        line(30, 103, 176, 103, '#766d62', 4),
        line(30, 103, mark, 103, '#ed5529', 4),
        rect(mark - 3, 98, 6, 10, 1.5, { fill: '#19191c' }),
      ], { t: `${move(8, 2 + jolt * 1.5)} scale(1.1 1.1)` }),
    ];
  },
};

const STEP = 1.1;
/** One card of a split-flap counter turning from `a` to `b`: the top flap falls on its hinge, `k` 0 to 1. */
function flap(x: number, y: number, a: string, b: string, k: number): Shape[] {
  const half = (ch: string, top: boolean, t?: string): Shape => group([
    rect(x, y, 40, 58, 6, { fill: { down: true, stops: top ? ['#4c505e', '#353842'] : ['#2c2e36', '#1c1e24'] } }),
    label(x + 20, y + 44, 42, ch, '#ffffff'),
  ], { clip: top ? `M${x} ${y}h40v29h-40Z` : `M${x} ${y + 29}h40v29h-40Z`, t });
  const fold = (s: number) => scaleAt(x + 20, y + 29, 1, Math.max(0.02, s));
  return [
    half(b, true), half(a, false),
    k < 0.5 ? half(a, true, fold(1 - k * 2)) : half(b, false, fold((k - 0.5) * 2)),
    rect(x, y + 28, 40, 2, 0, { fill: '#0a0b0e' }),
    rect(x - 2, y + 25, 3, 8, 1, { fill: lit(STEEL) }), rect(x + 39, y + 25, 3, 8, 1, { fill: lit(STEEL) }),
  ];
}
/** A graphite split-flap counter clacks through the percent. Done: it flips to 100% with a jolt and its lamps light. */
export const flip: LoaderLook = {
  ...box240, ms: 1200, sound: 'click',
  stage: { fill: { radial: true, y: 0.38, r: 0.8, stops: ['#ffb54a', '#f7891d', '#d8620b'] } },
  draw(f) {
    const step = (i: number) => Math.round(progress(Math.max(0, i) * STEP) * 100);
    const tl = f.t - f.v2 * 1.2;
    const i = Math.floor(tl / STEP);
    const [from, to, k] = f.still ? [Math.round(f.v * 100), Math.round(f.v * 100), 1]
      : f.v2 > 0 ? [step(i), 100, part(f.v2, 0, 0.3)] : [step(i - 1), step(i), part(loop(f.t, STEP), 0, 0.3)];
    const digits = (n: number) => `${String(n).padStart(3, '0')}%`;
    const [a, b] = [digits(from), digits(to)];
    const jolt = hump(part(f.v2, 0.28, 0.4));
    return [
      shade(CX, 124, 108, 9, 0.4, '#5a2400'),
      glow(CX, 66, 150, '#fff3c0', 0.7 * hump(part(f.v2, 0.25, 0.9))),
      group([
        ...slab(22, 20, 196, 94, 16, INK, 7),
        ...recess(30, 28, 180, 66, 9),
        ...range(4).flatMap((j) => flap(34 + j * 44, 32, a[j], b[j], a[j] === b[j] ? 1 : k)),
        shine('M32 30H208V40H32Z', 0.1),
        ...range(3).flatMap((j) => {
          const on = f.v2 > 0 ? part(f.v2, 0.4 + j * 0.12, 0.5 + j * 0.12) : f.still ? 0 : (Math.floor(f.t / 0.45) % 3 === j ? 0.55 : 0);
          return [circle(CX - 14 + j * 14, 104, 2.8, { fill: '#121318' }), glow(CX - 14 + j * 14, 104, 9, '#3ee08a', on), circle(CX - 14 + j * 14, 104, 2.2, { fill: '#3ee08a', o: on })];
        }),
      ], { t: move(0, jolt * 2) }),
    ];
  },
};

/** Drops fall inside a glass globe at different spots; each one splashes, ripples out and lifts the water. Done: it
 *  fills to the brim and the globe lights up from within. */
export const drops: LoaderLook = {
  ...box240, ms: 1400, sound: 'drop',
  stage: {
    fill: { radial: true, y: 0.4, r: 0.85, stops: ['#2a66d9', '#123a9c', '#081a52'] }, dark: true,
    draw: (w, h) => range(12).map((i) => circle(rand(i, 11) * w, rand(i, 12) * h, 2 + rand(i, 13) * 5, { stroke: '#9fd4ff', sw: 1, o: 0.2 })),
  },
  draw(f) {
    const cy = 66;
    const R = 56;
    const P = 1.2;
    const p = f.still ? 0.9 : loop(f.t, P);
    const n = Math.floor(f.t / P);
    const live = !f.still && f.v2 === 0;
    const surf = cy + R - clamp(f.v) * 2 * R;
    const x = CX + [-22, 16, -4][n % 3];
    const fall = part(p, 0.2, 0.55);
    const after = part(p, 0.55, 1);
    const amp = live ? 1.5 + 3 * hump(after) : 1.2;
    const dy = lerp(cy - R + 14, surf, fall * fall);
    const lightUp = part(f.v2, 0.4, 1);
    return [
      glow(CX, cy, R + 34, '#59c2ff', 0.25 + 0.4 * lightUp),
      shade(CX, cy + R + 8, 44, 5, 0.5),
      circle(CX, cy, R, { fill: { radial: true, x: 0.4, y: 0.35, stops: [['#ffffff', 0, 0.12], ['#ffffff', 1, 0.03]] } }),
      group([
        path(water(CX - R, R * 2, surf + 2, cy + R + 4, amp * 1.3, -f.t * 4), { fill: '#62ccff', o: 0.75 }),
        path(water(CX - R, R * 2, surf, cy + R + 4, amp, f.t * 5), { fill: { down: true, stops: ['#47b2ff', '#1a6fe0', '#0b3fa8'] } }),
        ...range(4).map((j) => {
          const k = loop(f.t, 2.2, j * 0.55);
          return circle(CX - 24 + j * 16 + Math.sin(f.t * 3 + j) * 2, lerp(cy + R - 6, surf + 6, k), 1.6 + (j % 2), { stroke: '#d8f3ff', sw: 1, o: live && surf + 6 < cy + R - 6 ? 0.6 * hump(k) : 0 });
        }),
        ...(live ? [
          path(`M${x} ${dy - 9}C${x} ${dy - 9} ${x - 5} ${dy - 1} ${x - 5} ${dy + 1.5}a5 5 0 0 0 10 0C${x + 5} ${dy - 1} ${x} ${dy - 9} ${x} ${dy - 9}Z`,
            { fill: { angle: 60, stops: ['#d8f4ff', '#4fb8ff', '#1a6fe0'] }, o: after > 0 ? 0 : 1, t: scaleAt(x, cy - R + 14, Math.max(0.05, part(p, 0, 0.2))) }),
          circle(x - 1.6, dy - 1, 1.3, { fill: '#ffffff', o: after === 0 ? 0.9 : 0 }),
          ellipse(x, surf, lerp(3, 28, easeOut(after)), lerp(1, 4, after), { stroke: '#d6f1ff', sw: 1.4, o: after > 0 ? 1 - after : 0 }),
          ...range(3).map((j) => { const k = part(p, 0.55, 0.85); return circle(x + (j - 1) * 11 * k, surf - 20 * 4 * k * (1 - k), 1.8 * (1 - k), { fill: '#d8f4ff', o: k > 0 && k < 1 ? 1 : 0 }); }),
        ] : []),
      ], { clip: `M${CX - R + 2} ${cy}a${R - 2} ${R - 2} 0 1 0 ${2 * (R - 2)} 0a${R - 2} ${R - 2} 0 1 0 ${-2 * (R - 2)} 0Z` }),
      circle(CX, cy, R, { stroke: { angle: 60, stops: [['#ffffff', 0, 0.95], ['#ffffff', 0.5, 0.18], ['#ffffff', 1, 0.6]] }, sw: 2.5 }),
      path(arc(CX, cy, R - 8, -72, -18), { stroke: '#ffffff', sw: 4.5, o: 0.6 }),
      circle(CX + 30, cy - 34, 3, { fill: '#ffffff', o: 0.7 }),
      ripple(CX, cy, R, R + 30, part(f.v2, 0.35, 0.85), '#9fe0ff', 3),
      sparkle(CX - 30, cy - 36, 12 * hump(part(f.v2, 0.6, 1))),
      label(CX + 1, cy + 9, 24, pct(f.v), '#062a66', { o: 0.35 }),
      label(CX, cy + 8, 24, pct(f.v), '#ffffff'),
    ];
  },
};

const BRICKS = [tone('#ff4b4b'), tone('#7b5cff'), tone('#22c58b')];
/** A toy brick: a thick rounded slab with four studs. */
const brick = (x: number, y: number, t: Tone): Shape[] => [
  ...slab(x, y, 46, 38, 8, t, 7),
  ...[[13, 12], [33, 12], [13, 27], [33, 27]].flatMap(([dx, dy]) => [
    circle(x + dx, y + dy + 1.8, 6.4, { fill: t[2] }),
    circle(x + dx, y + dy, 6, { fill: round(t) }),
    ellipse(x + dx - 2, y + dy - 2.4, 2.4, 1.3, { fill: '#ffffff', o: 0.7 }),
  ]),
];
/** Three bricks tumble in turn into their numbered slots with a bump. Done: they all lock in and a seal stamps on top. */
export const blocks: LoaderLook = {
  ...box240, ms: 1200, sound: 'clunk',
  stage: {
    fill: { radial: true, y: 0.4, r: 0.85, stops: ['#fff6b8', '#ffdc5a', '#f4b41f'] },
    draw: (w, h) => dotGrid(w, h, 18, 1.2, '#ffffff', 0.25),
  },
  draw(f) {
    // The loop holds where it was once the finish starts, so a brick that is in stays in.
    const c = f.still ? 0.5 : loop(f.t - f.v2 * 1.2, 3.6);
    const out = f.v2 > 0 ? 0 : part(c, 0.86, 1);
    const seal = part(f.v2, 0.5, 0.85);
    return [
      shade(CX, 126, 100, 8, 0.32, '#8a5a00'),
      ...slab(30, 70, 180, 48, 14, ['#ffffff', '#f6efe2', '#cdbfa6'], 8),
      ...range(3).flatMap((i) => {
        const sx = 39 + i * 56;
        return [
          rect(sx, 78, 50, 32, 8, { fill: { down: true, stops: ['#d3c6ad', '#efe6d4'] } }),
          rect(sx, 78, 50, 9, 6, { fill: { down: true, stops: [['#5a4520', 0, 0.25], ['#5a4520', 1, 0]] } }),
          label(sx + 25, 100, 14, String(i + 1), '#b5a68a'),
        ];
      }),
      ...range(3).flatMap((i) => {
        const at = 0.04 + i * 0.22;
        const k = Math.max(part(c, at, at + 0.14), part(f.v2, i * 0.1, i * 0.1 + 0.22));
        const shown = f.v2 > 0 || c >= at - 0.04;
        if (!shown) return [];
        const bump = -6 * hump(part(Math.max(part(c, at + 0.14, at + 0.22), part(f.v2, i * 0.1 + 0.22, i * 0.1 + 0.32)), 0, 1));
        const y = lerp(-52, 0, k * k) + bump - out * 18;
        const x = 41 + i * 56;
        return [
          ellipse(x + 23, 84, 22 * (0.5 + k * 0.5), 4, { fill: '#5a4520', o: 0.3 * k * (1 - out) }),
          group(brick(x, 58, BRICKS[i]), { t: `${move(0, y)} ${turn((1 - k) * -24, x + 23, 77)}`, o: Math.max(part(c, at - 0.04, at) * (1 - out), part(f.v2, i * 0.1, i * 0.1 + 0.06)) }),
        ];
      }),
      group([
        shade(CX, 70, 22, 4, 0.3),
        path(star(CX, 42, 14, 24, 20), { fill: '#1fae62' }),
        path(star(CX, 40, 14, 24, 20), { fill: round(['#ffffff', '#f4f7f2', '#cfd9cc']) }),
        tick(CX, 40, 24, '#1fae62', part(f.v2, 0.62, 0.95)),
      ], { t: `${scaleAt(CX, 40, easeBack(seal))} ${turn((1 - seal) * -40, CX, 40)}`, o: seal > 0 ? 1 : 0 }),
    ];
  },
};

// The three echoes sit on the corners of a tick, so finding them draws it.
const ECHOES: [number, number][] = [[23, 45.5], [38, 60.5], [66.5, 29]];
const MINT = '#55ffbd';
/** A green glass radar sweeps and finds three echoes in turn, each with a ring and a ping. Done: the sweep stops,
 *  brackets close in, and the echoes join into a tick. */
export const radar: LoaderLook = {
  ...box240, ms: 1300, sound: 'chime',
  stage: {
    fill: { radial: true, r: 0.8, stops: ['#12403a', '#06241f', '#021414'] }, dark: true,
    draw: (w, h) => [
      ...range(Math.ceil(w / 29)).map((i) => line(i * 29, 0, i * 29, h, '#86efd4', 1, { o: 0.05 })),
      ...range(Math.ceil(h / 29)).map((i) => line(0, i * 29, w, i * 29, '#86efd4', 1, { o: 0.05 })),
    ],
  },
  draw(f) {
    const a = f.still ? 325 : coast(f, 1300, 160, 0.5) % 360;
    const fin = part(f.v2, 0, 0.65);
    const lock = easeOut(part(f.v2, 0.1, 0.5));
    const sweep = range(22).map((i) => {
      const [x, y] = polar(44, 44, 36, a - i * 3);
      const [x1, y1] = polar(44, 44, 36, a - i * 3 - 3.5);
      return path(poly([[44, 44], [x, y], [x1, y1]]), { fill: MINT, o: 0.67 * (1 - i / 22) ** 2 });
    });
    const s = lerp(30, 20, lock);
    return [
      shade(CX, 134, 66, 6, 0.6),
      glow(CX, 68, 90, MINT, 0.12 + 0.12 * part(f.v2, 0.5, 1)),
      circle(CX, 68, 67, { fill: brushed(['#7d8d89', '#38443f', '#141b19'], 60) }),
      circle(CX, 68, 66, { stroke: { down: true, stops: [['#ffffff', 0, 0.4], ['#ffffff', 1, 0.05]] }, sw: 1.2 }),
      group([
        circle(44, 44, 37, { fill: { radial: true, stops: ['#0a2e28', '#051d1a'] }, stroke: '#22865c', sw: 0.5 }),
        ...[8, 16, 24, 32].map((r) => circle(44, 44, r, { stroke: '#268a69', sw: 0.35, dash: '1.2 1.6', o: 0.73 })),
        ...range(8).map((i) => line(44, 44, ...polar(44, 44, 37, i * 45), '#21795b', 0.35, { o: 0.64 })),
        ...range(60).map((i) => line(...polar(44, 44, 39, 6 * i), ...polar(44, 44, i % 5 ? 39.8 : 41.5, 6 * i), MINT, i % 5 ? 0.4 : 0.75, { o: i % 5 ? 0.55 : 0.95 })),
        ...range(4).map((i) => path(arc(44, 44, 43, i * 90 - 9, i * 90 + 9), { stroke: MINT, sw: 0.7 })),
        group([...sweep, line(44, 44, ...polar(44, 44, 36, a), '#afffe2', 0.85)], { o: 1 - fin }),
        ...ECHOES.flatMap(([x, y]) => {
          const elapsed = (a - (Math.atan2(x - 44, 44 - y) * 180) / Math.PI + 360) % 360;
          const fade = Math.max(0.23, 1 - elapsed / 320, fin);
          return [glow(x, y, 6, MINT, fade * 0.6), circle(x, y, 1.7, { fill: MINT, o: fade }), circle(x, y, 2.2 + elapsed / 14, { stroke: MINT, sw: 0.56, o: (1 - part(elapsed, 0, 72)) * (1 - fin) })];
        }),
        // Lock-on brackets close in round the target.
        ...range(4).map((i) => {
          const [sx, sy] = [i % 2 ? 1 : -1, i < 2 ? -1 : 1];
          const [x, y] = [44 + sx * s, 44 + sy * s];
          return path(`M${n2(x)} ${n2(y - sy * 7)}L${n2(x)} ${n2(y)}L${n2(x - sx * 7)} ${n2(y)}`, { stroke: MINT, sw: 1, o: lock * (1 - 0.6 * part(f.v2, 0.6, 1)) });
        }),
        tick(44, 44, 48, MINT, fin),
        label(44, 77, 5.4, 'LOCKED', MINT, { face: 'mono', spacing: 0.8, o: part(f.v2, 0.6, 1) }),
      ], { t: `${move(52, 0)} scale(1.545)` }),
      path(arc(CX, 68, 50, -60, -15), { stroke: '#ffffff', sw: 5, o: 0.08 }),
    ];
  },
};

const HUES = ['#ff5fa2', '#ff7f6b', '#ffa24c', '#ffd04a', '#c6e05a', '#5fd88f', '#3fd0c9', '#45b4ff', '#5b8cff', '#7c6dff', '#a66bff', '#e06bd8'];
const PETAL = 'M0 -12C-17 -21 -19 -46 0 -63C19 -46 17 -21 0 -12Z';
/** A bud of twelve see-through petals opens one petal at a time round a pearl that reads the percent. Done: the
 *  flower blooms wide and the pearl shows a tick. */
export const petals: LoaderLook = {
  ...box240, ms: 1500,
  stage: {
    fill: { radial: true, y: 0.45, r: 0.85, stops: ['#ffffff', '#f8f0fa', '#ecdff3'] },
    draw: (w, h) => [group([circle(w * 0.28, h * 0.72, 60, { fill: '#ffc7e4', o: 0.55 }), circle(w * 0.74, h * 0.3, 56, { fill: '#c9d8ff', o: 0.55 }), circle(w * 0.62, h * 0.85, 40, { fill: '#fff0b8', o: 0.6 })], { blur: 30 })],
  },
  draw(f) {
    const cy = 68;
    const open = clamp(f.v) * 12;
    const bloom = easeBack(part(f.v2, 0.2, 0.7));
    const spin = f.t * 8 + bloom * 18;
    return [
      glow(CX, cy, 80, '#ffffff', 0.5 + 0.4 * hump(part(f.v2, 0.2, 0.9))),
      shade(CX, 130, 56, 6, 0.18, '#6a3d8a'),
      ...range(12).map((i) => {
        const k = easeBack(clamp(open - i));
        const breathe = 1 + 0.03 * Math.sin(f.t * 2.4 + i * 0.6);
        const s = lerp(0.32, 1, k) * breathe * (1 + 0.14 * bloom);
        const hue = HUES[i];
        return group([
          path(PETAL, { fill: { down: true, stops: [[hue, 0, 0.88], [mix(hue, '#ffffff', 0.45), 0.65, 0.6], ['#ffffff', 1, 0.5]] } }),
          path(PETAL, { stroke: '#ffffff', sw: 1.1, o: 0.7 }),
          line(0, -17, 0, -52, '#ffffff', 1, { o: 0.35 }),
        ], { t: `${move(CX, cy)} ${turn(i * 30 + spin)} scale(${n2(lerp(0.5, 1, k) * (1 + 0.1 * bloom))} ${n2(s)})` });
      }),
      circle(CX + 1, cy + 3, 21, { fill: '#6a3d8a', o: 0.2 }),
      circle(CX, cy, 21, { fill: { radial: true, x: 0.36, y: 0.3, r: 0.8, stops: ['#ffffff', '#f3eef9', '#cbbfe0'] } }),
      circle(CX, cy, 20.5, { stroke: { angle: 45, stops: ['#ffd1ec', '#d4e6ff', '#fff3c4'] }, sw: 1.6 }),
      ellipse(CX - 7, cy - 9, 7, 3.5, { fill: '#ffffff', o: 0.9, t: turn(-30, CX - 7, cy - 9) }),
      label(CX, cy + 4.5, 12, pct(f.v), '#5a4672', { o: 1 - part(f.v2, 0.5, 0.62) }),
      tick(CX, cy + 1, 18, '#7c6dff', part(f.v2, 0.6, 0.95)),
      ...range(6).map((i) => { const k = part(f.v2, 0.4, 1); return sparkle(...polar(CX, cy, 34 + 46 * easeOut(k), i * 60 + 15), 5 * hump(k), HUES[i * 2]); }),
    ];
  },
};

// Lit across, so the body reads as round.
const SILVER: Paint = { angle: 0, stops: [['#8d97ad', 0], ['#e9edf4', 0.25], ['#ffffff', 0.42], ['#d6dce8', 0.7], ['#7b859b', 1]] };
const ROCKET_RED: Paint = { angle: 0, stops: [['#9c1028', 0], ['#ff5a6a', 0.3], ['#ff8d97', 0.45], ['#e8324a', 0.7], ['#8c0f24', 1]] };
const BODY = 'M120 18C134 30 140 52 138 86L102 86C100 52 106 30 120 18Z';
const LAMPS = ['#ff6b5a', '#ffc23d', '#3ddc84'];
const puff = (x: number, y: number, r: number, o = 1): Shape =>
  circle(x, y, r, { fill: { radial: true, x: 0.42, y: 0.36, stops: [['#ffffff', 0, 0.95], ['#d3d8e6', 0.65, 0.9], ['#9aa2b8', 1, 0]] }, o });
/** A rocket idles on its pad under the stars while three lamps light in turn. Done: it fires, smoke rolls out over the
 *  pad and it climbs away to the top of the sky, smaller as it goes, on a long flame. */
export const rocket: LoaderLook = {
  ...box240, bleed: 30, ms: 1900, sound: 'whoosh',
  stage: {
    fill: { radial: true, y: 0.3, r: 0.9, stops: ['#26346f', '#131b47', '#070b22'] }, dark: true,
    draw: (w, h) => range(44).map((i) => circle(rand(i, 21) * w, rand(i, 22) * h, 0.5 + rand(i, 23) * 1.2, { fill: '#ffffff', o: 0.25 + rand(i, 24) * 0.6 })),
  },
  draw(f) {
    const ign = part(f.v2, 0, 0.25);
    const climb = part(f.v2, 0.22, 1);
    const lift = climb * climb * (3 - 2 * climb);
    const shake = f.still ? 0 : Math.sin(f.t * 40) * (0.4 + 1.4 * ign * (1 - lift));
    const len = f.v2 > 0 ? lerp(lerp(14, 42, ign), 70, lift) : 12 + 3 * Math.sin(f.t * 30) + 2 * Math.sin(f.t * 47);
    const lamps = clamp(f.v) * 3;
    const smoke = (side: -1 | 1) => range(7).map((j) => {
      const k = easeOut(part(f.v2, 0.08 + j * 0.03, 0.95));
      return puff(CX + side * (12 + 100 * k * (0.35 + j * 0.1)), 116 - 8 * k * rand(j, side + 3), 7 + 18 * k * (0.6 + rand(j, side + 5) * 0.5), k > 0 ? 1 : 0);
    });
    const ship: Shape[] = [
      glow(CX, 94 + len * 0.5, len * 0.7 + 16, '#ff8a2a', 0.75),
      path(`M110 92C110 ${92 + len * 0.4} 116 ${92 + len * 0.8} 120 ${92 + len}C124 ${92 + len * 0.8} 130 ${92 + len * 0.4} 130 92Z`,
        { fill: { down: true, stops: [['#ffd25a', 0], ['#ff7a1a', 0.5], ['#ff3d1a', 1, 0]] } }),
      path(`M114 92C114 ${92 + len * 0.3} 118 ${92 + len * 0.55} 120 ${92 + len * 0.65}C122 ${92 + len * 0.55} 126 ${92 + len * 0.3} 126 92Z`, { fill: '#fff6d6' }),
      path('M108 86L132 86L128 94L112 94Z', { fill: lit(['#9aa3b5', '#5d6577', '#2e3340']) }),
      path('M104 64C92 72 88 86 90 98L104 88Z', { fill: ROCKET_RED }),
      path('M136 64C148 72 152 86 150 98L136 88Z', { fill: ROCKET_RED }),
      path(BODY, { fill: SILVER }),
      group([rect(96, 10, 48, 30, 0, { fill: ROCKET_RED }), rect(96, 39, 48, 2, 0, { fill: '#7a0c1e', o: 0.5 })], { clip: BODY }),
      line(103, 74, 137, 74, '#8e98ad', 1),
      circle(CX, 54, 9.5, { fill: round(STEEL) }),
      circle(CX, 54, 7, { fill: { radial: true, x: 0.38, y: 0.32, stops: ['#c4f0ff', '#3aa0f0', '#0b4fa8'] } }),
      ellipse(CX - 2.5, 51, 2.6, 1.6, { fill: '#ffffff', o: 0.9 }),
      rect(117.5, 78, 5, 20, 2.5, { fill: ROCKET_RED }),
    ];
    return [
      ...range(5).map((i) => line(30 + i * 45, -20 + ((lift * 200 + i * 37) % 160), 30 + i * 45, -2 + ((lift * 200 + i * 37) % 160), '#ffffff', 1.2, { o: 0.4 * hump(climb) })),
      // Idling, wisps of vapour curl off the pad.
      ...(f.v2 > 0 || f.still ? [] : range(4).map((j) => { const k = loop(f.t, 2, j * 0.5); const side = j % 2 ? 1 : -1; return puff(CX + side * (20 + k * 18), 112 - k * 7, 5 + k * 5, 0.75 * hump(k)); })),
      // The pad is in front of the ship, so the idling flame plays on it and the climbing flame rises from behind it.
      group(ship, { t: `${move(shake, -lift * 40)} ${scaleAt(CX, 104, 1.14 - 0.38 * lift)}` }),
      ...slab(76, 104, 88, 12, 5, ['#5a6580', '#353c52', '#1c2133'], 5),
      ...range(3).flatMap((i) => {
        const on = f.v2 > 0 ? 1 : clamp(lamps - i);
        const x = 89 + i * 22;
        return [rect(x - 8, 108, 16, 4, 2, { fill: '#10131f' }), glow(x, 110, 12, LAMPS[i], 0.7 * on), rect(x - 8, 108, 16, 4, 2, { fill: LAMPS[i], o: on })];
      }),
      ...smoke(-1), ...smoke(1),
    ];
  },
};

/** Three ink bars on a white key fade in turn. Done: the key clicks down and the bars swing into one black tick. */
export const pulse: LoaderLook = {
  ...box240, ms: 900, sound: 'tick',
  stage: {
    fill: '#fafafa',
    draw: (w, h) => [...range(w / 16).map((i) => line(i * 16, 0, i * 16, h, '#000000', 1, { o: 0.04 })), ...range(h / 16).map((i) => line(0, i * 16, w, i * 16, '#000000', 1, { o: 0.04 }))],
  },
  draw(f) {
    const dip = 3 * hump(part(f.v2, 0, 0.35));
    const k = easeInOut(part(f.v2, 0.12, 0.75));
    const y = 66 + dip;
    const A: [number, number] = [CX - 26, y];
    const B: [number, number] = [CX - 9, y + 17];
    const C: [number, number] = [CX + 27, y - 19];
    const M: [number, number] = [lerp(B[0], C[0], 0.45), lerp(B[1], C[1], 0.45)];
    const goal = [[A, B], [B, M], [M, C]];
    return [
      shade(CX, 124, 94, 6, 0.18),
      rect(34, 22, 172, 96, 10, { fill: '#171717' }),
      rect(34, 16 + dip, 172, 96, 10, { fill: '#ffffff', stroke: '#171717', sw: 2.5 }),
      ...range(3).map((i) => {
        const x = CX + (i - 1) * 40;
        const o = f.still ? 0.35 + i * 0.3 : 0.2 + 0.8 * (0.5 + 0.5 * Math.cos(2 * Math.PI * (f.t / 0.9 - i / 3)));
        const [[gx1, gy1], [gx2, gy2]] = goal[i];
        return line(lerp(x - 7, gx1, k), lerp(y, gy1, k), lerp(x + 7, gx2, k), lerp(y, gy2, k), '#171717', lerp(12, 11, k), { o: lerp(o, 1, k) });
      }),
    ];
  },
};

/** Twelve green strokes chase round a soft, raised key. Done: the strokes draw in, the key sinks into the surface and
 *  a deep green tick is pressed into it. */
export const spokes: LoaderLook = {
  ...box240, ms: 1100,
  stage: { fill: { radial: true, r: 0.8, stops: ['#efefeb', '#e7e7e3', '#dadad4'] } },
  draw(f) {
    const s = 116;
    const [x, y, r] = [CX - s / 2, 10, 34];
    const cy = y + s / 2;
    const sink = easeInOut(part(f.v2, 0.15, 0.55));
    const gone = easeInOut(part(f.v2, 0, 0.35));
    const head = f.t * 12;
    return [
      group([rect(x + 8, y + 10, s, s, r, { fill: '#9fa497' })], { blur: 9, o: 0.6 * (1 - sink * 0.75) }),
      group([rect(x - 7, y - 7, s, s, r, { fill: '#ffffff' })], { blur: 8, o: 0.95 * (1 - sink * 0.6) }),
      rect(x, y, s, s, r, { fill: { angle: 45, stops: ['#f6f6f3', '#dcddd7'] } }),
      // Sunk, the face is lit the other way round and its rim is in shade at the top left.
      rect(x, y, s, s, r, { fill: { angle: 45, stops: ['#d5d6d0', '#f1f1ee'] }, o: sink }),
      rect(x + 2, y + 2, s - 4, s - 4, r - 2, { stroke: { angle: 45, stops: [['#8f9488', 0, 0.55], ['#ffffff', 1, 0.9]] }, sw: 4, o: sink }),
      group(range(12).map((i) => {
        const d = ((((i - head) % 12) + 12) % 12) / 11;
        return line(...polar(CX, cy, 29, i * 30), ...polar(CX, cy, 38, i * 30), '#376653', 4.5, { o: f.still ? 0.25 + (i / 12) * 0.75 : 0.15 + 0.85 * (1 - d) });
      }), { t: scaleAt(CX, cy, 1 - gone * 0.7), o: 1 - gone }),
      tick(CX, cy + 2.5, 40, '#ffffff', part(f.v2, 0.45, 0.9)),
      tick(CX, cy + 1, 40, '#2f5a48', part(f.v2, 0.45, 0.9)),
    ];
  },
};
