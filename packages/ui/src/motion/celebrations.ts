// Celebration scenes, for <Celebration look={…}> (a one-shot picture over a screen) and <CelebrationButton look={…}> (the
// object itself, pressed to set it off) on both platforms. `v` runs 0 to 1 once (linear; each scene eases its own parts),
// `press` is the finger on the button, `text` and `n` come from the caller. Each fills its container's width. At `v` 1
// every scene is at rest and says what it is: the loaded cannon, the firework on its tube, the finished molecule.
import { useEffect, useRef, useState } from 'react';
import { ball, glow, GOLD, lit, PARTY, ripple, round, shade, shine, slab, tone, WOOD, type Tone } from './material';
import { box, circle, clamp, disc, dotGrid, easeBack, easeInOut, easeOut, ellipse, group, hump, label, lerp, line, mix, move, n2, part, path, polar, poly, rand, range, rect, scaleAt, seg, star, tick, turn, type Paint, type Scene, type Shape } from './scene';

export interface CelebrationLook extends Scene {
  /** How long it plays. */
  ms: number;
  /** The moment, 0 to 1, shown and faded out when a press cannot play it (reduced motion). Defaults to `PEAK`. */
  peak?: number;
}
// `idle` looks move a little at rest: the button passes the seconds since it appeared as `v2`.

/** Progress 0 to 1 of one play, from mount and again whenever `play` changes. 1 at once with reduced motion. */
export function usePlay(play: unknown, ms: number, still: boolean, onDone?: () => void) {
  const [k, setK] = useState(still ? 1 : 0);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (still) { setK(1); done.current?.(); return; }
    let id = 0;
    let start = 0;
    const step = (now: number) => {
      start ||= now;
      const p = Math.min(1, (now - start) / ms);
      setK(p);
      if (p < 1) id = requestAnimationFrame(step);
      else done.current?.();
    };
    setK(0);
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [play, ms, still]);
  return k;
}

/** With reduced motion a press cannot play the scene, so the button shows the scene at its peak (`PEAK`) over the
 *  resting picture and fades it out: feedback without movement. Returns that peak picture's opacity, 0 when hidden. */
export function useStillFade(run: number, still: boolean) {
  const k = usePlay(still ? run : 0, 900, false);
  return still && run ? 1 - k : 0;
}
export const PEAK = 0.4;

const H = 200;
const TAU = Math.PI * 2;
/** Where a piece thrown at `vx`, `vy` px/s is after `t` s, falling at `g` px/s² through air that slows it by `k` per s:
 *  fast at first, then drifting down at `g / k`, as paper and sparks do. */
function fly(t: number, vx: number, vy: number, k: number, g: number): [number, number] {
  const e = (1 - Math.exp(-k * t)) / k;
  return [vx * e, (vy - g / k) * e + (g / k) * t];
}
/** The instant something goes off: light over the whole frame and a white-hot core, `k` 0 to 1. */
/** The largest radius a soft light at x, y can have and still fade out before the edge of what the phone draws: the
 *  scene's box and its `bleed` (react-native-svg cuts off everything past it). */
const room = (f: { w: number; h: number }, x: number, y: number, r: number, bleed: number) =>
  Math.max(0, Math.min(r, (Math.min(x, f.w - x, y, f.h - y) + bleed) / 0.72));
const flash = (x: number, y: number, k: number, color: string, r = 170): Shape[] =>
  k > 0 && k < 1 ? [glow(x, y, r, color, 0.6 * (1 - k)), glow(x, y, r * 0.3, '#ffffff', 1 - k)] : [];
/** A firework's burst `t` s after it opens: stars thrown out round x, y, each trailing light, slowing in the air and
 *  drooping as they burn out. */
/** Sparks drawn as one path per colour: every tail, then every head over them. */
function tracers(n: number, fade: number, at: (i: number) => { tail: string; head: string; c: string; tip: string }): Shape[] {
  const tails = new Map<string, string>();
  const heads = new Map<string, string>();
  for (let i = 0; i < n; i++) {
    const s = at(i);
    tails.set(s.c, (tails.get(s.c) ?? '') + s.tail);
    heads.set(s.tip, (heads.get(s.tip) ?? '') + s.head);
  }
  return [...[...tails].map(([c, d]) => path(d, { stroke: c, sw: 2.2, o: 0.6 * fade })), ...[...heads].map(([c, d]) => path(d, { fill: c, o: fade }))];
}
function burst(x: number, y: number, t: number, n: number, speed: number, colors: string[], seed: number, life = 1.8): Shape[] {
  if (t <= 0 || t >= life) return [];
  const fade = 1 - part(t, life * 0.4, life);
  return [
    glow(x, y + t * 12, speed * 0.8, colors[0], 0.4 * fade),
    ...tracers(n, fade, (i) => {
      const a = (i / n) * TAU + rand(i, seed) * 0.3;
      const sp = speed * (0.6 + 0.5 * rand(i, seed + 1));
      const at = (s: number) => fly(Math.max(0, s), Math.cos(a) * sp, Math.sin(a) * sp, 2.3, 80);
      const [x1, y1] = at(t - 0.14);
      const [x2, y2] = at(t);
      const c = colors[i % colors.length];
      return { tail: seg(x + x1, y + y1, x + x2, y + y2), head: disc(x + x2, y + y2, 1.3 + rand(i, seed + 2) * 1.2), c, tip: i % 3 ? '#ffffff' : c };
    }),
  ];
}
/** A four-pointed glint. */
const glint = (x: number, y: number, r: number, color = '#ffffff', o = 1): Shape => path(star(x, y, 4, r, r * 0.22), { fill: color, o });
/** Dust of light scattered over a dark stage. */
const dust = (w: number, h: number, n: number, color: string, seed: number): Shape[] =>
  // Four brightnesses, one path each.
  range(4).map((k) => path(range(n).filter((i) => Math.floor(rand(i, seed + 3) * 4) === k).map((i) => disc(rand(i, seed) * w, rand(i, seed + 1) * h, 0.5 + rand(i, seed + 2) * 1.2)).join(''), { fill: color, o: 0.28 + k * 0.15 }));

// Molecules for levelling up, drawn as ball-and-stick models. Positions in bond lengths; bonds are [from, to, order].
type El = 'H' | 'C' | 'N' | 'O';
interface Molecule { name: string; atoms: [El, number, number][]; bonds: [number, number, number][]; ring?: boolean }
const hexagon = range(6).map((i) => polar(0, 0, 1, i * 60));
export const MOLECULES: Molecule[] = [
  { name: 'Water', atoms: [['O', 0, -0.3], ['H', -0.79, 0.31], ['H', 0.79, 0.31]], bonds: [[0, 1, 1], [0, 2, 1]] },
  { name: 'Carbon dioxide', atoms: [['O', -1.2, 0], ['C', 0, 0], ['O', 1.2, 0]], bonds: [[0, 1, 2], [1, 2, 2]] },
  { name: 'Ammonia', atoms: [['N', 0, -0.35], ['H', -0.95, 0.2], ['H', 0.95, 0.2], ['H', 0, 0.65]], bonds: [[0, 1, 1], [0, 2, 1], [0, 3, 1]] },
  { name: 'Methane', atoms: [['C', 0, 0], ['H', 0, -1], ['H', 1, 0], ['H', 0, 1], ['H', -1, 0]], bonds: [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1]] },
  { name: 'Ethene', atoms: [['C', -0.62, 0], ['C', 0.62, 0], ['H', -1.15, -0.85], ['H', -1.15, 0.85], ['H', 1.15, -0.85], ['H', 1.15, 0.85]], bonds: [[0, 1, 2], [0, 2, 1], [0, 3, 1], [1, 4, 1], [1, 5, 1]] },
  {
    name: 'Benzene', ring: true,
    atoms: [...hexagon.map(([x, y]) => ['C', x, y] as [El, number, number]), ...hexagon.map(([x, y]) => ['H', x * 1.75, y * 1.75] as [El, number, number])],
    bonds: [...range(6).map((i) => [i, (i + 1) % 6, i % 2 ? 1 : 2] as [number, number, number]), ...range(6).map((i) => [i, i + 6, 1] as [number, number, number])],
  },
];
/** CPK colours, the chemist's convention, as glossy balls that read on any surface. */
const ATOM: Record<El, Tone> = { H: ['#ffffff', '#e6eaf1', '#98a2b3'], C: ['#7d8697', '#3d4350', '#15171d'], N: ['#a9c2ff', '#3b6fe0', '#173a8f'], O: ['#ffb3b0', '#e5484d', '#8c1820'] };
/** The level on a gold pill, or a coin in a ring: sans 700 in dark brown, readable up to three digits. */
function medal(x: number, y: number, text: string, k: number, coin = false): Shape[] {
  if (!text) return [];
  const w = coin ? 54 : 36 + text.length * 15;
  const h = coin ? 54 : 38;
  const size = coin ? (text.length > 2 ? 20 : 25) : 24;
  return [group([
    rect(x - w / 2, y - h / 2 + 4, w, h, h / 2, { fill: GOLD[2] }),
    rect(x - w / 2, y - h / 2, w, h, h / 2, { fill: lit(GOLD) }),
    rect(x - w / 2 + 1.5, y - h / 2 + 1.5, w - 3, h - 3, h / 2 - 1.5, { stroke: { down: true, stops: [['#ffffff', 0, 0.95], ['#ffffff', 0.5, 0], ['#7a3c00', 1, 0.3]] }, sw: 1.5 }),
    shine(box(x - w / 2 + 9, y - h / 2 + 3, w - 18, h * 0.32, h * 0.16), 0.6),
    label(x, y + size * 0.36, size, text, '#5a2c00', { spacing: -0.5 }),
  ], { t: scaleAt(x, y, easeBack(k)), o: k > 0 ? 1 : 0 })];
}
/** A bond as `order` grey sticks side by side with a stick's width between them, so single, double and triple bonds can be
 *  counted at a glance. Each stick is one solid grey with a soft line of light, no dark edges. It draws in as `k` goes 0
 *  to 1, a glint at its tip. */
function bond(x1: number, y1: number, x2: number, y2: number, k: number, order: number): Shape[] {
  if (k <= 0) return [];
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const [nx, ny] = [(y1 - y2) / len, (x2 - x1) / len];
  const sw = order > 1 ? 4.5 : 6;
  return range(order).flatMap((i) => {
    const off = (i - (order - 1) / 2) * sw * 2;
    const [ax, ay] = [x1 + nx * off, y1 + ny * off];
    const [ex, ey] = [lerp(ax, x2 + nx * off, k), lerp(ay, y2 + ny * off, k)];
    return [
      line(ax, ay, ex, ey, '#7f8898', sw),
      line(ax - nx * sw * 0.15, ay - ny * sw * 0.15, ex - nx * sw * 0.15, ey - ny * sw * 0.15, '#e9edf3', sw * 0.35, { o: 0.55 }),
      ...(k < 1 ? [glow(ex, ey, 12, '#fff3c4'), circle(ex, ey, 2, { fill: '#ffffff' })] : []),
    ];
  });
}

/** Scattered atoms fly together into a ball-and-stick molecule, the bonds draw in with light, it flashes and throws out
 *  sparks, and the new level pops up on a gold pill. For levelling up: pass the level as `text` (1 to 3 digits) and as `n`
 *  to pick the molecule. */
export const molecule: CelebrationLook = {
  h: H, ms: 2000, bleed: 36, sound: 'chime', peak: 0.64,
  stage: {
    fill: { radial: true, y: 0.4, r: 0.85, stops: ['#f4f8ff', '#dfe8f8', '#c3d2ee'] },
    draw: (w, h) => range(Math.ceil(w / 52) * Math.ceil(h / 45) + 8).map((i) => {
      const cols = Math.ceil(w / 52) + 1;
      const x = (i % cols) * 52 + (Math.floor(i / cols) % 2) * 26;
      return path(poly(range(6).map((j) => polar(x, Math.floor(i / cols) * 45, 18, j * 60))), { stroke: '#7d93c4', sw: 1.2, o: 0.14 });
    }),
  },
  draw(f) {
    const m = MOLECULES[Math.abs(Math.floor(f.n)) % MOLECULES.length];
    const cx = f.w / 2;
    const s = m.ring ? 50 : 54;
    // Centre the molecule in the room above the pill (the ring holds the number itself).
    const ys = m.atoms.map(([, , y]) => y);
    const cy = m.ring ? 100 : 70 - ((Math.min(...ys) + Math.max(...ys)) / 2) * s;
    const pos = m.atoms.map(([, x, y], i): [number, number] => {
      const k = easeBack(part(f.v, i * 0.025, 0.38 + i * 0.025));
      const [sx, sy] = polar(cx, cy, 100 + rand(i) * 40, rand(i, 2) * 360);
      return [lerp(sx, cx + x * s, k), lerp(sy, cy + y * s, k)];
    });
    const drawn = part(f.v, 0.38, 0.58);
    const done = part(f.v, 0.56, 1);
    const t = done * 0.88;
    const pop = part(f.v, 0.6, 0.8);
    const k = (1 - f.press * 0.07) * (1 + hump(part(done, 0, 0.3)) * 0.07);
    const bottom = cy + Math.max(...ys) * s;
    // The ring of light starts at the molecule's edge and stays inside the room the phone draws (the box and its bleed).
    const edge = Math.max(...m.atoms.map(([el, x, y]) => Math.hypot(x, y) * s + (el === 'H' ? 12 : 19)));
    const ring = (k: number) => lerp(edge * 0.85, Math.min(edge + 30, cy + 30), easeOut(k));
    return [
      shade(cx, 190, 92, 9, 0.16 * clamp(f.v * 4)),
      ...flash(cx, cy, part(done, 0, 0.45), '#ffd36b', Math.min(edge + 30, cy + 30)),
      ripple(cx, cy, ring(0), ring(1), part(done, 0, 0.55), '#ffb21f', 4),
      group([
        ...m.bonds.flatMap(([a, b, order]) => {
          const [x1, y1] = pos[a];
          const [x2, y2] = pos[b];
          return bond(x1, y1, x2, y2, drawn, order);
        }),
        ...m.atoms.flatMap(([el], i) => {
          const [x, y] = pos[i];
          const r = el === 'H' ? 12 : 19;
          return [group([
            circle(x + 1.5, y + 3, r, { fill: '#0b1530', o: 0.22 }),
            ...ball(x, y, r, ATOM[el]),
            label(x + 1, y + (el === 'H' ? 4.5 : 6), el === 'H' ? 12 : 17, el, el === 'H' ? '#3d4350' : '#ffffff'),
          ], { o: clamp(f.v * 6) })];
        }),
      ], { t: scaleAt(cx, cy, k) }),
      ...range(t > 0 && t < 0.88 ? 28 : 0).map((i) => {
        // Sparks ride out on the ring, a little behind or ahead of it.
        const [x, y] = polar(0, 0, ring(part(t, 0, 0.6)) - 6 + rand(i, 3) * 14, i * 12.86 + rand(i, 4) * 10);
        const fade = 1 - part(t, 0.4, 0.88);
        return i % 3 ? glint(cx + x, cy + y, 8 * fade + 1, i % 2 ? '#ffd24a' : '#ffffff') : circle(cx + x, cy + y, 3.2 * fade, { fill: round(ATOM[(['O', 'N', 'H'] as El[])[i % 3]]) });
      }),
      ...medal(cx, m.ring ? cy : Math.min(160, bottom + 46), f.text, pop, m.ring),
    ];
  },
};

/** A tabby's foreleg leans in from the top corner, presses into wet sand and draws back out of view, leaving a heart-pad
 *  print with `text` beside it: the print is the resting picture. For a perfect set. */
export const paw: CelebrationLook = {
  h: H, ms: 1600, sound: 'thud',
  stage: {
    fill: { angle: 70, stops: ['#f7e6c4', '#efd29e', '#e0b877'] },
    draw: (w, h) => ['#9c7440', '#ffffff'].map((fill, k) => path(range(Math.round((w * h) / 180)).map((i) => disc(rand(2 * i + k, 7) * w, rand(2 * i + k, 8) * h, 0.6 + rand(2 * i + k, 9))).join(''), { fill, o: 0.18 })),
  },
  draw(f) {
    const cx = f.w / 2 - (f.text ? 34 : 0);
    const cy = 106;
    const down = easeInOut(part(f.v, 0.05, 0.3)) - easeInOut(part(f.v, 0.5, 0.86));
    const hit = part(f.v, 0.28, 0.5);
    // At rest the print is there; a new press smooths the sand, and the paw leaves a fresh print where it touches.
    const printed = f.v === 0 ? 1 : f.v < 0.29 ? 1 - part(f.v, 0, 0.12) : part(f.v, 0.29, 0.31);
    const sand: { fill: Paint } = { fill: { down: true, stops: [['#8a5d28', 0, 0.75], ['#c9995a', 1, 0.6]] } };
    const print = group([
      path(heartPad(cx, cy + 6, 1.15), sand),
      path(heartPad(cx, cy + 7.5, 1.1), { stroke: '#fff4dc', sw: 1.5, o: 0.6 }),
      ...[[-25, -13, -24], [-9, -27, -8], [9, -27, 8], [25, -13, 24]].flatMap(([dx, dy, a]) => {
        const [x, y] = [cx + dx * 1.15, cy + dy * 1.15];
        return [ellipse(x, y, 8, 10.5, { ...sand, t: turn(a, x, y) }), ellipse(x, y + 1.5, 7, 9.5, { stroke: '#fff4dc', sw: 1.2, o: 0.5, t: turn(a, x, y) })];
      }),
    ], { o: printed, t: scaleAt(cx, cy, (1 + hump(hit) * 0.04) * (1 - f.press * 0.04)) });
    // The leg, drawn round the middle of its paw and pointing up, leans 30 degrees and slides along its own length.
    const leg = 'M-16 -22C-18 -60 -26 -120 -32 -230H32C26 -120 18 -60 16 -22Z';
    const fur: Paint = { stops: [['#b8661f', 0], ['#f2a456', 0.25], ['#ffd29a', 0.5], ['#f2a456', 0.75], ['#b8661f', 1]] };
    const reach = (1 - down) * 240;
    return [
      print,
      ...range(f.v > 0.3 && f.v < 0.75 ? 14 : 0).map((i) => {
        const [dx, dy] = fly(part(f.v, 0.3, 0.75) * 0.9, ...polar(0, 0, 160 + rand(i) * 90, i * 26 + rand(i, 2) * 10), 3, 260);
        return circle(cx + dx, cy + 20 + dy, 2 + rand(i, 3) * 2, { fill: '#d8b27a', o: 1 - part(f.v, 0.5, 0.75) });
      }),
      label(f.w / 2 + 52, cy + 14, 34, f.text, '#7a4a17', { spacing: -0.5, o: f.v === 0 ? 1 : part(f.v, 0.4, 0.6) }),
      shade(cx, cy + 22, 44, 12, 0.4 * down * down, '#5c3a12'),
      group([
        path(leg, { fill: fur }),
        // Soft stripes that wrap round the leg, kept inside it.
        group(range(4).map((i) => path(`M-30 ${-196 + i * 38}Q0 ${-178 + i * 38} 30 ${-196 + i * 38}`, { stroke: '#c0661f', sw: 11, o: 0.3 })), { clip: leg, blur: 3 }),
        ellipse(0, 2, 29, 23, { fill: { radial: true, x: 0.4, y: 0.3, r: 0.8, stops: ['#ffe3bd', '#f6ad5e', '#c26f27'] } }),
        // Short toe lines on the front of the paw.
        ...[-11, 0, 11].map((x) => path(`M${x} 10Q${x + 1} 17 ${x} 23`, { stroke: '#9a5418', sw: 2, o: 0.7 })),
      ], { t: `${move(cx + reach * 0.5, cy - reach * 0.866)} rotate(30) ${scaleAt(0, 0, 1 + hump(hit) * 0.05, 1 - hump(hit) * 0.06)}` }),
    ];
  },
};
/** A heart-shaped main pad, `s` times the size of a cat's. */
const heartPad = (x: number, y: number, s: number) => {
  const p = (a: number, b: number) => `${n2(x + a * s)} ${n2(y + b * s)}`;
  return `M${p(0, 20)}C${p(-28, 12)} ${p(-26, -14)} ${p(-12, -12)}C${p(-6, -11)} ${p(0, -6)} ${p(0, -3)}C${p(0, -6)} ${p(6, -11)} ${p(12, -12)}C${p(26, -14)} ${p(28, 12)} ${p(0, 20)}Z`;
};

/** A wooden rubber stamp thumps down on a cinema ticket, "THUNK!", and leaves a red tick in its box. `text` goes on the
 *  ticket. For "checked", "done" and passes. */
export const stamp: CelebrationLook = {
  h: H, ms: 1500, sound: 'thud',
  stage: {
    fill: { radial: true, r: 0.9, stops: ['#fbefd2', '#f4ddb0', '#e8c78c'] },
    draw: (w, h) => dotGrid(w, h, 12, 1.4, '#b8864a', 0.16),
  },
  draw(f) {
    const cx = f.w / 2;
    const cy = 112;
    const down = easeInOut(part(f.v, 0.05, 0.28));
    const up = easeInOut(part(f.v, 0.45, 0.8));
    const hit = part(f.v, 0.27, 0.45);
    const inked = f.v > 0.28 || f.v === 0 ? 1 : 0;
    const ink = '#d23a2a';
    const teal = tone('#3d8d99');
    const word = part(f.v, 0.28, 0.75);
    // The stamp waits above the ticket's box, comes down on it and goes back to rest off to the right.
    const sx = cx + 38 + lerp(30, 0, down) + up * 46;
    const sy = cy - 6 + lerp(-62, 0, down) - up * 26 - f.press * -6;
    return [
      shade(cx, 172, 100, 10, 0.3, '#6b3d0e'),
      group([
        ...slab(cx - 92, cy - 44, 184, 84, 10, teal, 6),
        // Notches cut into the ticket's sides, a perforation and the admit text.
        circle(cx - 92, cy - 2, 10, { fill: '#f3dcae' }), circle(cx + 92, cy - 2, 10, { fill: '#f3dcae' }),
        line(cx + 46, cy - 38, cx + 46, cy + 34, '#cfeef2', 2, { dash: '4 5', o: 0.7 }),
        label(cx - 44, cy - 16, 11, 'ADMIT ONE', '#e8f7f8', { face: 'serif', spacing: 1.5 }),
        label(cx - 44, cy + 14, 22, (f.text || 'Pass').toUpperCase(), '#ffffff', { face: 'serif', spacing: 1 }),
        rect(cx + 56, cy - 18, 30, 30, 4, { fill: '#fff8e8', stroke: '#1f5560', sw: 2.5 }),
        group([tick(cx + 71, cy - 3, 30, ink, 1)], { o: inked, t: scaleAt(cx + 71, cy - 3, 1 + hump(hit) * 0.25) }),
      ], { t: `${turn(-4, cx, cy)} ${move(0, hump(hit) * 3)}` }),
      ...range(hit > 0 && hit < 1 ? 8 : 0).map((i) => { const [x1, y1] = polar(cx + 71, cy - 3, 26 + 18 * easeOut(hit), i * 45); const [x2, y2] = polar(cx + 71, cy - 3, 34 + 26 * easeOut(hit), i * 45); return line(x1, y1, x2, y2, '#3a2412', 3, { o: 1 - hit }); }),
      label(cx - 50, 50, 26, 'THUNK!', word < 0.6 ? '#3a2412' : '#a88a5c', { face: 'serif', spacing: 1, o: word > 0 && word < 1 ? 1 : 0, t: `${turn(-8, cx - 50, 40)} ${scaleAt(cx - 50, 40, 0.7 + 0.3 * easeBack(part(word, 0, 0.3)))}` }),
      shade(sx + 2, cy + 6, 26, 7, 0.35 * down * (1 - up)),
      group([
        rect(sx - 20, sy - 2, 40, 12, 3, { fill: ink }),
        ...slab(sx - 22, sy - 16, 44, 14, 4, WOOD, 3),
        rect(sx - 6, sy - 46, 12, 32, 5, { fill: { stops: [[WOOD[2], 0], [WOOD[0], 0.4], [WOOD[1], 0.7], [WOOD[2], 1]] } }),
        ...ball(sx, sy - 54, 14, ['#ff8f7a', '#d23a2a', '#7e1610']),
      ], { t: `${turn(lerp(18, 0, down) + up * 10, sx, sy)} ${scaleAt(sx, sy + 10, 1 + hump(hit) * 0.08, 1 - hump(hit) * 0.12)}` }),
    ];
  },
};

const CONFETTI = ['#ff4d6d', '#ffc83d', '#38bdf8', '#7c5cff', '#2dd4a7', '#ff8a3d'];
/** A gold party popper fires: a bang of light and a fan of paper, streamers and stars that slow in the air, flutter down
 *  turning over and settle on the floor. */
export const confetti: CelebrationLook = {
  h: H, ms: 2800, bleed: 20, sound: 'pop',
  stage: {
    fill: { radial: true, y: 0.3, r: 0.9, stops: ['#fff7da', '#ffe49e', '#ffc65e'] },
    draw: (w, h) => range(Math.ceil(w / 28) + 10).map((i) => line(i * 28 - 200, h + 10, i * 28, -10, '#ffffff', 10, { o: 0.13 })),
  },
  draw(f) {
    const cx = f.w / 2;
    const floor = H - 6;
    const t = f.v * 2.8;
    const shot = f.v > 0 && f.v < 1;
    const kick = hump(part(f.v, 0, 0.08));
    const settle = 1 - part(f.v, 0.88, 1);
    const pieces = range(shot ? 110 : 0).map((i) => {
      const z = 0.55 + rand(i, 9) * 0.9;
      const a = ((rand(i) - 0.5) * 80 - 90) * (Math.PI / 180);
      const sp = (420 + rand(i, 2) * 380) * (0.75 + z * 0.25);
      const [dx, dy] = fly(t, Math.cos(a) * sp, Math.sin(a) * sp, 2.6, 320);
      const x = cx + dx + Math.sin(t * 5 + i) * 10 * part(t, 0.3, 1.2);
      const y = Math.min(floor - rand(i, 4) * 6, 128 + dy);
      const landed = y >= floor - 6.5;
      const c = CONFETTI[i % CONFETTI.length];
      const s = (3 + rand(i, 3) * 3) * z;
      const look = { fill: c, o: settle };
      if (i % 9 === 0) return path(star(x, y, 5, s * 1.4, s * 0.6, t * 200 * (i % 2 ? 1 : -1)), look);
      if (i % 4 === 0) return circle(x, y, s * 0.55, look);
      // The paper turns over as it falls, so its width runs through zero; on the floor it lies flat.
      return rect(x - s, y - s * 0.4, s * 2, s * 0.8, 1, { ...look, t: `${turn(rand(i, 5) * 360 + (landed ? 0 : t * 300 * (i % 2 ? 1 : -1)), x, y)} ${scaleAt(x, y, landed ? 1 : Math.cos(t * 9 + i), 1)}` });
    });
    const streamers = range(shot ? 7 : 0).map((i) => {
      const a = ((i / 6 - 0.5) * 70 - 90) * (Math.PI / 180);
      const pts = range(12).map((j): [number, number] => {
        const [dx, dy] = fly(Math.max(0, t - j * 0.05), Math.cos(a) * 520, Math.sin(a) * 520, 2.8, 260);
        return [cx + dx + Math.sin(j * 1.3 + t * 6 + i) * 7, Math.min(floor, 128 + dy)];
      });
      return path(`M${pts.map(([x, y]) => `${n2(x)} ${n2(y)}`).join('L')}`, { stroke: CONFETTI[(i * 2) % 6], sw: 3, o: 1 - part(t, 1.2, 2) });
    });
    const cone = (o = 1) => group([
      path(`M${cx} 196L${cx - 22} 150H${cx + 22}Z`, { fill: { stops: [[GOLD[2], 0], [GOLD[0], 0.35], [GOLD[1], 0.6], [GOLD[2], 1]] } }),
      ...range(4).map((i) => path(`M${n2(cx - 22 + i * 8.5)} 150L${n2(cx - 14 + i * 8.5)} 150L${n2(cx + 4 - i * 2.5)} 190Z`, { fill: '#e5364f', o: 0.8 })),
      ellipse(cx, 150, 22, 6, { fill: '#7a3c00' }),
      // The paper tuft sticking out of a loaded popper.
      ...range(f.v === 0 || f.v >= 0.9 ? 7 : 0).map((i) => rect(cx - 16 + i * 5, 138 + (i % 3) * 3, 4, 12, 1, { fill: CONFETTI[i % 6], t: turn((i - 3) * 9, cx - 14 + i * 5, 150) })),
    ], { o });
    return [
      shade(cx, 196, 44, 6, 0.4),
      ...flash(cx, 128, part(f.v, 0.02, 0.12), '#fff2b0', room(f, cx, 128, 170, 20)),
      group(pieces.filter((_, i) => rand(i, 9) < 0.35), { blur: 1 }),
      ...streamers,
      ...pieces.filter((_, i) => rand(i, 9) >= 0.35),
      group([cone()], { t: `${scaleAt(cx, 196, 1.45 * (1 + kick * 0.08), 1.45 * (1 - f.press * 0.12 - kick * 0.14))} ${turn(-8, cx, 196)}` }),
      ...range(shot ? 4 : 0).map((i) => circle(cx - 14 + i * 9, 122 - part(f.v, 0, 0.4) * 40 - i * 6, 8 + part(f.v, 0, 0.4) * 14, { fill: '#ffffff', o: 0.5 * (1 - part(f.v, 0, 0.4)) })),
    ];
  },
};

const roofs = (w: number) => range(Math.ceil(w / 22)).map((i) => [i * 22 - 6, 16 + rand(i, 4) * 14, 26 + rand(i, 5) * 46]);
const night = (w: number, h: number): Shape[] => [
  ...dust(w, h * 0.6, Math.round(w / 6), '#ffffff', 3),
  glow(w * 0.82, h * 0.2, 60, '#9fb6ff', 0.25), circle(w * 0.82, h * 0.2, 9, { fill: '#f3f0ff' }),
  // The roofs are one path, and so are the lit windows.
  path(roofs(w).map(([x, bw, bh]) => box(x, h - bh, bw, bh, 1)).join(''), { fill: '#0a0f24' }),
  path(roofs(w).flatMap(([x, bw, bh], i) => range(Math.floor(bh / 9)).flatMap((r) => [3, bw - 7].flatMap((dx, j) =>
    (rand(i * 31 + r * 2 + j, 6) > 0.6 ? [box(x + dx, h - bh + 5 + r * 9, 3, 4, 0.5)] : [])))).join(''), { fill: '#ffd27a', o: 0.8 }),
];
/** Three shells leave a mortar rack on a rooftop and open over the city: a flash, then stars that trail, droop and burn
 *  out. For big wins. */
export const fireworks: CelebrationLook = {
  h: H, ms: 3400, bleed: 40, sound: 'whoosh',
  stage: { fill: { down: true, stops: ['#070d26', '#16205a', '#3b2f6b'] }, dark: true, draw: night },
  draw(f) {
    const cx = f.w / 2;
    const t = f.v * 3.4;
    const colors = [['#ffd34d', '#fff1b8', '#ff9a3d'], ['#ff5c8a', '#ffd1e0', '#ff2d55'], ['#5ce1ff', '#e0fbff', '#7c8cff']];
    const tubes = [-26, 0, 26];
    const shells = tubes.map((dx, r) => {
      const launch = 0.05 + r * 0.42;
      const up = part(t, launch, launch + 0.55);
      const [bx, by] = [cx + dx * 3.2, 48 + (r % 2) * 22];
      const x0 = cx + dx * 1.4;
      const sx = lerp(x0, bx, easeOut(up));
      const sy = lerp(134, by, easeOut(up));
      return [
        ...(up > 0 && up < 1 ? [
          ...range(6).map((j) => circle(lerp(x0, bx, easeOut(clamp(up - j * 0.05))) + Math.sin(j * 3 + t * 20) * 1.5, lerp(134, by, easeOut(clamp(up - j * 0.05))) + j * 2, 2 - j * 0.25, { fill: '#ffd8a0', o: 1 - j * 0.15 })),
          glow(sx, sy, 14, '#ffcc80'),
        ] : []),
        ...flash(bx, by, part(t, launch + 0.55, launch + 0.75), colors[r][2], room(f, bx, by, 150, 40)),
        ...burst(bx, by, t - launch - 0.55, 46, 150, colors[r], r * 7 + 1, 1.9),
        // A second ring of glitter that opens a beat later and falls slowly.
        ...burst(bx, by, t - launch - 0.75, 18, 70, ['#fff1c4'], r * 7 + 3, 1.6),
        ...flash(x0, 132, part(t, launch, launch + 0.15), '#ffcc80', 60),
      ];
    }).flat();
    const kick = (r: number) => hump(part(t, 0.05 + r * 0.42, 0.2 + r * 0.42));
    return [
      ...shells,
      ...range(f.v > 0 && f.v < 1 ? 5 : 0).map((i) => circle(cx - 20 + i * 10 + Math.sin(t + i) * 6, 140 - t * 12 - i * 4, 10 + t * 5, { fill: '#c9c4e6', o: 0.18 * (1 - part(t, 2, 3.4)) })),
      rect(cx - 74, 178, 148, 30, 3, { fill: '#05081a' }),
      shade(cx, 179, 62, 6, 0.6),
      group(tubes.flatMap((dx, r) => {
        const x = cx + dx;
        const h = 32 - kick(r) * 4 - f.press * 3;
        const body: Tone = [['#ff8a8a', '#7dd3fc', '#ffe08a'][r], ['#d63a3a', '#2a86c9', '#e0a21a'][r], ['#7a1414', '#123f6b', '#7a4a00'][r]];
        return [
          rect(x - 10, 178 - h, 20, h, 2, { fill: { stops: [[body[2], 0], [body[0], 0.35], [body[1], 0.65], [body[2], 1]] } }),
          rect(x - 10.5, 178 - h + 6, 21, 3, 1, { fill: { stops: [['#8a5a10', 0], ['#ffe9a8', 0.4], ['#a87414', 1]] } }),
          ellipse(x, 178 - h, 10, 3, { fill: '#1a0d06' }),
          // A shell sits in each tube until it is fired, and is back once the show is over.
          ...(t < 0.05 + r * 0.42 || f.v >= 1 ? [circle(x, 177 - h, 5.5, { fill: round(['#ffe1a8', '#c98a3a', '#5a3410']) })] : []),
        ];
      }), { t: scaleAt(cx, 178, 1.4) }),
      // The lit fuse of the rack: the thing to press.
      ...(f.v === 0 || f.v >= 1 ? [line(cx + 52, 176, cx + 62, 160, '#c9b48a', 2), glow(cx + 62, 159, 14, '#ffb347', 0.9), circle(cx + 62, 159, 2.4, { fill: '#fff4d0' })] : []),
    ];
  },
};

/** A dandelion on a bendy stem: a gust spins its head and the seeds burst into a storm of coloured petals that drift and
 *  fall; then new seeds grow back. For a fresh start or a new term. */
export const seeds: CelebrationLook = {
  h: H, ms: 3200, bleed: 20, idle: true, sound: 'whoosh',
  stage: {
    fill: { down: true, stops: ['#dff2fb', '#bfe2f2', '#a3d3e6'] },
    draw: (w, h) => range(Math.ceil(w / 5)).map((i) => path(`M${i * 5} ${h}q${n2(rand(i) * 6 - 3)} ${n2(-8 - rand(i, 2) * 16)} ${n2(rand(i, 3) * 8 - 4)} ${n2(-14 - rand(i, 4) * 18)}`, { stroke: i % 3 ? '#6fae6a' : '#4f8f4c', sw: 2 })),
  },
  draw(f) {
    const cx = f.w / 2;
    const t = f.v * 3.2;
    const gust = part(f.v, 0.08, 0.3);
    // At rest it sways in light air and lets a seed go now and then.
    const air = Math.sin(f.v2 * 1.4) * 5 + Math.sin(f.v2 * 0.6) * 3;
    const bend = air + f.press * 16 + hump(gust) * 22 - Math.sin(part(f.v, 0.3, 0.6) * Math.PI * 3) * (1 - part(f.v, 0.3, 0.6)) * 10;
    const hx = cx - 10 + bend;
    const hy = 70 + Math.abs(bend) * 0.15;
    const spin = easeOut(gust) * 160 + air * 0.8;
    const gone = f.v === 0 ? 0 : part(f.v, 0.12, 0.34);
    const grow = f.v === 0 ? 1 : easeOut(part(f.v, 0.7, 1));
    // One path for the stalks and one per brightness of tuft.
    const stalks: string[] = [];
    const tufts = ['', '', '', ''];
    range(64).forEach((i) => {
      // Seeds let go one by one in the gust and grow back at the end.
      const on = rand(i, 7) >= gone ? 1 : grow;
      if (on <= 0) return;
      const a = i * (360 / 64) + spin + rand(i) * 5;
      const r = (34 + rand(i, 2) * 5) * on;
      const [ex, ey] = polar(hx, hy, r, a);
      // Seeds on the near side of the ball are brighter; the ball reads round.
      const near = 0.5 + 0.5 * Math.cos(((a - 315) * Math.PI) / 180);
      stalks.push(seg(hx, hy, ex, ey));
      tufts[Math.min(3, Math.floor(near * 4))] += range(5).map((j) => seg(ex, ey, ...polar(ex, ey, 7 * on, a - 60 + j * 30))).join('');
    });
    const head = [path(stalks.join(''), { stroke: '#f4f8fb', sw: 1, o: 0.7 }), ...tufts.flatMap((d, i) => (d ? [path(d, { stroke: '#ffffff', sw: 1, o: 0.52 + i * 0.14 })] : []))];
    const storm = range(f.v > 0 && f.v < 1 ? 90 : 0).map((i) => {
      const z = 0.5 + rand(i, 9);
      const at = rand(i, 5) * 0.5;
      const s = Math.max(0, t - 0.35 - at);
      const [dx, dy] = fly(s, (120 + rand(i, 2) * 260) * z, (rand(i, 3) - 0.75) * 260, 1.6, 50);
      const [x0, y0] = polar(hx, hy, 30, rand(i) * 360);
      const x = x0 + dx + Math.sin(s * 3 + i) * 12 * s;
      const y = y0 + dy;
      const o = s > 0 ? 1 - part(s, 1.6, 2.6) : 0;
      if (i % 6 === 0) return group([line(x, y, x - 4, y + 9, '#8a7a60', 1), path(range(5).map((j) => seg(x, y, ...polar(x, y, 5, -60 + j * 30 + s * 40))).join(''), { stroke: '#ffffff', sw: 1 })], { o });
      return path('M0 0C-3-3-3-8 0-11C3-8 3-3 0 0Z', { fill: PARTY[i % 5], o, t: `${move(x, y)} rotate(${n2(rand(i, 4) * 360 + s * 260)}) scale(${n2(z * 0.8)} ${n2(z * 0.8 * Math.cos(s * 7 + i))})` });
    });
    const loose = (f.v2 % 5) / 5;
    const [lx, ly] = [hx + 26 + loose * f.w * 0.42, hy - 14 - Math.sin(loose * 5) * 12 - loose * 34];
    return [
      group([line(lx, ly, lx - 4, ly + 9, '#8a7a60', 1), path(range(5).map((j) => seg(lx, ly, ...polar(lx, ly, 6, -60 + j * 30 + Math.sin(f.v2 * 2) * 20))).join(''), { stroke: '#ffffff', sw: 1.2 })], { o: f.v2 && (f.v === 0 || f.v >= 1) ? hump(loose) : 0 }),
      shade(cx, 196, 30, 4, 0.25, '#1f5130'),
      path(`M${cx} 200C${n2(cx - 4)} 160 ${n2(hx + bend * 0.2)} 120 ${n2(hx)} ${n2(hy + 22)}`, { stroke: '#4c8a45', sw: 4 }),
      path(`M${cx} 200C${n2(cx - 4)} 160 ${n2(hx + bend * 0.2)} 120 ${n2(hx)} ${n2(hy + 22)}`, { stroke: '#a6d79a', sw: 1.2, t: move(-1, 0) }),
      path(`M${cx} 190q-26-8-34-30q22 4 34 22Z`, { fill: { angle: 120, stops: ['#79b86e', '#3f7a3a'] } }),
      group(storm.filter((_, i) => rand(i, 9) < 0.7), { o: 0.8 }),
      glow(hx, hy, 48, '#ffffff', 0.5),
      group(head),
      ...ball(hx, hy, 7, ['#d8c9a8', '#a8916a', '#6b5638']),
      ...storm.filter((_, i) => rand(i, 9) >= 0.7),
    ];
  },
};

const PETAL = (s: number) => `M0 0C${n2(-16 * s)} ${n2(-12 * s)} ${n2(-14 * s)} ${n2(-40 * s)} 0 ${n2(-50 * s)}C${n2(14 * s)} ${n2(-40 * s)} ${n2(16 * s)} ${n2(-12 * s)} 0 0Z`;
/** A flower of lit wire: it folds into a bud, then opens wide with a flash and lets pollen of light drift up. For finishing
 *  a topic. */
export const bloom: CelebrationLook = {
  h: H, ms: 2600, bleed: 20, sound: 'chime',
  stage: { fill: { radial: true, y: 0.4, r: 0.8, stops: ['#1d2236', '#0d101c', '#05060c'] }, dark: true, draw: (w, h) => range(12).map((i) => glow(rand(i, 3) * w, rand(i, 4) * h, 10 + rand(i, 5) * 22, '#9fb4ff', 0.12 + rand(i, 6) * 0.14)) },
  draw(f) {
    const cx = f.w / 2;
    const cy = 92;
    const shut = easeInOut(part(f.v, 0, 0.18));
    const open = easeBack(part(f.v, 0.22, 0.62));
    const k = f.v === 0 ? 1 : f.v < 0.22 ? 1 - shut : open;
    const t = f.v * 2.6;
    const lit = 0.65 + 0.35 * hump(part(f.v, 0.4, 0.9)) - f.press * 0.2;
    const petals = range(6).flatMap((i) => {
      const a = i * 60 + 30 * (1 - k);
      const spread = lerp(0.12, 1, k);
      const s = lerp(0.62, 1, k);
      const veins = range(7).map((j) => {
        const u = (j - 3) / 3;
        return path(`M0 0C${n2(u * 14 * s * spread * 1.6)} ${n2(-16 * s)} ${n2(u * 12 * s * spread * 1.6)} ${n2(-38 * s)} 0 ${n2(-50 * s)}`, { stroke: '#ffe6f2', sw: 0.8, o: 0.55 });
      });
      return [group([path(PETAL(s), { fill: { down: true, stops: [['#ff9cc8', 0, 0.35], ['#ffffff', 1, 0.05]] }, stroke: '#ffd9ec', sw: 1.4 }), ...veins],
        { t: `${move(cx, cy)} rotate(${n2(a * spread)}) scale(${n2(spread * 0.9 + 0.1)} 1)` })];
    });
    return [
      path(`M${cx} 200C${cx - 18} 160 ${cx + 12} 130 ${cx} ${cy}`, { stroke: '#a8f0c8', sw: 1.6, o: 0.8 }),
      path(`M${cx - 4} 168q-30-6-36-28q24 2 36 24Z`, { stroke: '#a8f0c8', sw: 1.2, fill: '#a8f0c8', o: 0.25 }),
      glow(cx, cy, 110, '#ff7ab8', 0.45 * lit),
      ...flash(cx, cy, part(f.v, 0.42, 0.62), '#ffc1e0', room(f, cx, cy, 150, 20)),
      group(petals, { blur: 3, o: 0.8 * lit }),
      group(petals, { o: lit }),
      glow(cx, cy, 22, '#fff3c4', lit), circle(cx, cy, 5, { fill: '#fffbe8' }),
      ...range(f.v > 0.4 && f.v < 1 ? 26 : 0).map((i) => {
        const s = Math.max(0, t - 1.1 - rand(i) * 0.4);
        const [dx, dy] = fly(s, ...polar(0, 0, 70 + rand(i, 2) * 90, rand(i, 3) * 360), 1.8, -24);
        return glint(cx + dx + Math.sin(s * 2 + i) * 8, cy + dy, 2.5 + rand(i, 4) * 3, i % 2 ? '#ffe2f0' : '#fff6c8', s > 0 ? 1 - part(s, 0.8, 1.4) : 0);
      }),
    ];
  },
};

// A four-pointed spark and a pointer, both as eight points, so one can turn into the other.
const SPARK = range(8).map((i) => polar(0, 0, i % 2 ? 3 : 11, i * 45));
const POINTER: [number, number][] = [[0, -11], [8, 4], [3, 3.5], [6, 11], [3, 12], [0, 5.5], [-3.5, 9], [-7, 5]];
const CURSORS = ['#d8452f', '#e0a21a', '#2e8b8b', '#5b6bd6', '#c2417a', '#3f8f4f'];
/** A deep green button on paper: pressed, it fires short rays and eighteen sparks that turn into coloured pointers, hover
 *  round it and fly back in. For a first try or a new feature. */
export const sparks: CelebrationLook = {
  h: H, ms: 2200, bleed: 30, sound: 'zap',
  stage: {
    fill: { angle: 80, stops: ['#f6f1e6', '#ece4d2'] },
    draw: (w, h) => [...range(Math.ceil(w / 20)).map((i) => line(i * 20, 0, i * 20, h, '#2c4a3e', 1, { o: 0.06 })), ...range(Math.ceil(h / 20)).map((i) => line(0, i * 20, w, i * 20, '#2c4a3e', 1, { o: 0.06 }))],
  },
  draw(f) {
    const cx = f.w / 2;
    const cy = 104;
    const t = f.v * 2.2;
    const out = part(f.v, 0.06, 0.4);
    const back = easeInOut(part(f.v, 0.75, 0.97));
    const morph = part(f.v, 0.18, 0.42);
    const sink = f.press * 4 + hump(part(f.v, 0, 0.1)) * 4;
    return [
      ...range(out > 0 && out < 1 ? 36 : 0).map((i) => {
        const a = i * 10;
        const [x1, y1] = polar(cx, cy, 44 + easeOut(out) * 50, a);
        const [x2, y2] = polar(cx, cy, 54 + easeOut(out) * 80, a);
        return line(x1, y1 * 0.9 + cy * 0.1, x2, y2 * 0.9 + cy * 0.1, CURSORS[i % 6], 2, { o: 1 - out });
      }),
      shade(cx, cy + 34, 64, 8, 0.3, '#2c4a3e'),
      ...slab(cx - 58, cy - 22 + sink, 116, 44, 22, ['#4f8f74', '#24563f', '#0f2c20'], 7 - sink),
      tick(cx, cy + sink, 24, '#f6f1e6'),
      ...range(f.v > 0 && f.v < 1 ? 18 : 0).map((i) => {
        const a = i * 20 + 10;
        const [dx, dy] = fly(Math.min(t, 0.9), ...polar(0, 0, 260 + rand(i) * 140, a), 3.4, 0);
        const hover = Math.sin(t * 3 + i) * 3;
        const [x, y] = [lerp(cx + dx, cx, back), lerp(cy + dy * 0.8 + hover, cy, back)];
        const pts = SPARK.map(([sx, sy], j) => [lerp(sx, POINTER[j][0], morph), lerp(sy, POINTER[j][1], morph)] as [number, number]);
        const face = (a + 180) * morph - 30 * morph;
        return group([
          path(poly(pts), { fill: '#1d2a24', o: 0.25 * morph, t: `${move(x + 2, y + 3)} rotate(${n2(face)})` }),
          path(poly(pts), { fill: CURSORS[i % 6], stroke: '#ffffff', sw: 1.5 * morph, t: `${move(x, y)} rotate(${n2(face)})` }),
        ], { o: 1 - part(f.v, 0.9, 0.97) });
      }),
      // A pointer waits by the button at rest.
      ...(f.v === 0 || f.v >= 0.97 ? [
        path(poly(POINTER), { fill: '#1d2a24', o: 0.25, t: `${move(cx + 50, cy + 30)} rotate(-25)` }),
        path(poly(POINTER), { fill: '#d8452f', stroke: '#ffffff', sw: 1.5, t: `${move(cx + 48, cy + 27)} rotate(-25)` }),
      ] : []),
    ];
  },
};

/** Coloured pointers break from a ring, scatter and fly in along curves to write `text` in ink, which is underlined with
 *  a flourish and sealed in red wax. For a name or a title, signed off. */
export const signature: CelebrationLook = {
  h: H, ms: 2800, bleed: 20, sound: 'tear',
  stage: {
    fill: { angle: 80, stops: ['#fdfaf1', '#f3ecdb'] },
    draw: (w, h) => [...range(Math.ceil(h / 22)).map((i) => line(0, 30 + i * 22, w, 30 + i * 22, '#7fa6d6', 1, { o: 0.35 })), line(30, 0, 30, h, '#e0707a', 1.2, { o: 0.6 })],
  },
  draw(f) {
    const cx = f.w / 2;
    const cy = 104;
    const text = f.text || 'Signed';
    const tw = Math.min(f.w - 60, Math.max(70, text.length * 20));
    const t = f.v * 2.8;
    const write = f.v === 0 ? 1 : easeInOut(part(f.v, 0.35, 0.78));
    const seal = easeBack(part(f.v, 0.8, 0.92));
    const flourish = `M${n2(cx - tw / 2 - 6)} ${cy + 16}C${n2(cx - tw / 4)} ${cy + 26} ${n2(cx + tw / 4)} ${cy + 8} ${n2(cx + tw / 2 + 4)} ${cy + 18}C${n2(cx + tw / 2 + 14)} ${cy + 22} ${n2(cx + tw / 2 + 6)} ${cy + 30} ${n2(cx + tw / 2 - 8)} ${cy + 26}`;
    const sx = cx + tw / 2 + 18;
    return [
      group([label(cx, cy, 36, text, '#1f2a5a', { face: 'serif', spacing: -0.5 }), path(flourish, { stroke: '#1f2a5a', sw: 2.2 })],
        { clip: `M${n2(cx - tw / 2 - 20)} ${cy - 50}h${n2((tw + 60) * write)}v100h${n2(-(tw + 60) * write)}z` }),
      ...range(f.v > 0 && f.v < 0.9 ? 18 : 0).map((i) => {
        const out = easeOut(part(f.v, 0, 0.22));
        const home = easeInOut(part(f.v, 0.22, 0.6));
        const [rx, ry] = polar(cx, cy, 34 + out * (60 + rand(i) * 30), i * 20);
        const [lx, ly] = [cx - tw / 2 + (tw * i) / 17, cy + 10 - Math.sin(i * 1.7) * 18];
        // Each pointer follows a curve that bows out to one side on its way in.
        const bow = Math.sin(home * Math.PI) * (i % 2 ? 30 : -30);
        const x = lerp(rx, lx, home) + bow;
        const y = lerp(ry, ly, home) + bow * 0.4;
        return group([
          path(poly(POINTER), { fill: '#1f2a5a', o: 0.18, t: `${move(x + 2, y + 3)} rotate(${n2(-20 + t * 30)})` }),
          path(poly(POINTER), { fill: CURSORS[i % 6], stroke: '#ffffff', sw: 1.4, t: `${move(x, y)} rotate(${n2(-20 + t * 30)})` }),
        ], { o: 1 - part(f.v, 0.72, 0.88) });
      }),
      group([
        circle(sx + 1, cy + 4, 15, { fill: '#5a0c0c', o: 0.3 }),
        path(star(sx, cy, 12, 16, 13.5), { fill: round(['#ff7f6e', '#c0262d', '#6e0d12']) }),
        circle(sx, cy, 9.5, { stroke: '#7a1015', sw: 1.4, o: 0.7 }),
        label(sx, cy + 4, 11, '✓', '#ffd2c8', { face: 'serif' }),
      ], { o: f.v === 0 || seal > 0 ? 1 : 0, t: scaleAt(sx, cy, f.v === 0 ? 1 : lerp(1.6, 1, seal)) }),
    ];
  },
};

/** Embers swirl in out of the dark and twist into a glowing ribbon ring round `text`, which pops with a flash. For
 *  streaks and milestones. */
export const ribbon: CelebrationLook = {
  h: H, ms: 2400, bleed: 20, sound: 'chime',
  stage: { fill: { radial: true, r: 0.75, stops: ['#2a2430', '#140f18', '#060408'] }, dark: true, draw: (w, h) => dust(w, h, 50, '#ffcf9a', 11) },
  draw(f) {
    const cx = f.w / 2;
    const cy = H / 2;
    const R = 62;
    const form = f.v === 0 ? 1 : easeInOut(part(f.v, 0.25, 0.62));
    const pop = f.v === 0 ? 1 : part(f.v, 0.6, 0.8);
    const phase = f.v * 2.4 + 0.4;
    // Two wide silk bands twist once round the ring, a quarter turn apart. Across its width each band is brightest in
    // the middle and fades at the edges; where it turns edge-on to us it narrows and glows.
    const W = 17 * form;
    const at = (th: number, psi: number, u: number): [number, number] => {
      const r = (R + u * W * Math.cos(psi)) * (1 + 0.07 * Math.cos(3 * th)) * lerp(1.8, 1, form);
      return [cx + r * Math.cos(th), cy + r * Math.sin(th) * 0.92 - u * W * 0.5 * Math.sin(psi)];
    };
    const N = 32;
    const across = [-1, -0.4, 0.4, 1];
    const bands = range(2).flatMap((i) => range(N).flatMap((j) => {
      const [t0, t1] = [(j / N) * TAU, ((j + 1) / N) * TAU];
      const [p0, p1] = [t0 + phase * form + (i * Math.PI) / 2, t1 + phase * form + (i * Math.PI) / 2];
      const edgeOn = 1 - Math.abs(Math.cos((p0 + p1) / 2));
      return range(3).map((m) => {
        const [u0, u1] = [across[m], across[m + 1]];
        const core = m === 1 ? 1 : 0.45;
        return path(poly([at(t0, p0, u0), at(t1, p1, u0), at(t1, p1, u1), at(t0, p0, u1)]), {
          fill: mix(i ? '#ff7a45' : '#ffb15c', '#fff4e2', edgeOn * 0.8), o: (0.18 + 0.3 * core + 0.4 * edgeOn * core) * form,
        });
      });
    }));
    return [
      glow(cx, cy, room(f, cx, cy, 120, 20), '#ff9a4d', 0.35 * form),
      ...bands,
      ...range(form < 1 ? 70 : 0).map((i) => {
        const k = easeInOut(part(f.v, rand(i) * 0.2, 0.45 + rand(i) * 0.15));
        const [x, y] = polar(cx, cy, lerp(Math.min(f.w / 2, 160) * (0.7 + rand(i, 2) * 0.5), R, k), i * 37 + (1 - k) * 220);
        return circle(x, y, 1 + rand(i, 3) * 1.6, { fill: i % 3 ? '#ffd9a8' : '#ff9a4d', o: (1 - form) * 0.9 + 0.1 });
      }),
      ...flash(cx, cy, part(f.v, 0.6, 0.78), '#ffcf9a', room(f, cx, cy, 140, 20)),
      label(cx, cy + 14, 40, f.text, '#fff4e6', { spacing: -1, t: scaleAt(cx, cy, easeBack(pop)), o: pop > 0 ? 1 : 0 }),
    ];
  },
};

/** One bird: a body and two wings that flap with `flap` -1 to 1; perched, the wings fold. Faces right. */
function bird(x: number, y: number, s: number, flap: number, perched: boolean, fill: string): Shape[] {
  // Perched: an upright body standing on the wire at y, a round head with a beak, and the tail hanging below the wire.
  if (perched) return [
    path(`M${n2(x - 2 * s)} ${n2(y - 2 * s)}L${n2(x - 6 * s)} ${n2(y + 9 * s)}L${n2(x - 1 * s)} ${n2(y + 8 * s)}L${n2(x + 2 * s)} ${n2(y - 1 * s)}Z`, { fill }),
    ellipse(x, y - 7 * s, 5 * s, 7.5 * s, { fill, t: turn(12, x, y - 7 * s) }),
    circle(x + 2 * s, y - 15 * s, 3.8 * s, { fill }),
    path(`M${n2(x + 5.5 * s)} ${n2(y - 16 * s)}L${n2(x + 9 * s)} ${n2(y - 15 * s)}L${n2(x + 5.5 * s)} ${n2(y - 14 * s)}Z`, { fill }),
    line(x - 1 * s, y - 1 * s, x - 1 * s, y + 0.5 * s, fill, 1.2 * s),
    line(x + 2 * s, y - 1 * s, x + 2 * s, y + 0.5 * s, fill, 1.2 * s),
  ];
  const w = flap * 10 * s;
  return [
    ellipse(x, y, 7 * s, 2.6 * s, { fill }),
    path(`M${n2(x - 2 * s)} ${n2(y)}Q${n2(x - 8 * s)} ${n2(y - w - 4 * s)} ${n2(x - 15 * s)} ${n2(y - w * 1.3)}Q${n2(x - 8 * s)} ${n2(y - w * 0.4)} ${n2(x + 2 * s)} ${n2(y + s)}Z`, { fill }),
    path(`M${n2(x)} ${n2(y)}Q${n2(x + 5 * s)} ${n2(y - w - 4 * s)} ${n2(x + 13 * s)} ${n2(y - w * 1.2)}Q${n2(x + 6 * s)} ${n2(y - w * 0.4)} ${n2(x + 3 * s)} ${n2(y + s)}Z`, { fill, o: 0.85 }),
    circle(x + 7 * s, y - 1 * s, 2.2 * s, { fill }),
  ];
}
/** Birds on a wire at dusk: petals blow in and turn into birds, the perched ones take off, the flock loops past and
 *  lands again. For setting work free: handing in, sharing. */
const DUSK = ['#f6b7a4', '#e8898c', '#c77a9e', '#8f7bb8', '#ffcf94'];
export const birds: CelebrationLook = {
  h: H, ms: 3200, bleed: 20, idle: true, sound: 'whoosh',
  stage: {
    fill: { down: true, stops: ['#7f86c4', '#e9a2a0', '#ffd2a0'] },
    draw: (w, h) => [glow(w * 0.3, h * 0.82, 90, '#fff0c2', 0.8), circle(w * 0.3, h * 0.82, 22, { fill: '#fff3d6' }), path(`M0 ${h}V${h - 26}Q${w * 0.3} ${h - 46} ${w * 0.6} ${h - 28}T${w} ${h - 34}V${h}Z`, { fill: '#4b3a5e', o: 0.7 })],
  },
  draw(f) {
    const t = f.v * 3.2;
    // The height of the sagging wire drawn below, so the birds stand on it.
    const wire = (x: number) => { const k = x / (f.w || 1); return 108 + 92 * k * (1 - k); };
    const ink = '#2c2140';
    const perch = range(6).map((i) => f.w * (0.16 + i * 0.135) + rand(i) * 8);
    return [
      path(`M-10 108Q${f.w / 2} 154 ${f.w + 10} 108`, { stroke: '#2c2140', sw: 1.6, o: 0.8 }),
      line(f.w * 0.04, 100, f.w * 0.04, 200, '#2c2140', 5), line(f.w * 0.96, 100, f.w * 0.96, 200, '#2c2140', 5),
      ...perch.flatMap((px, i) => {
        const k = part(f.v, 0.08 + i * 0.03, 0.88 + i * 0.015);
        const flying = k > 0 && k < 1;
        // A loop out over the frame and back to the same spot on the wire, nearer (bigger) at the top of it.
        const dir = i % 2 ? 1 : -1;
        const x = px + Math.sin(k * TAU) * f.w * 0.28 * dir;
        const y = wire(px) - Math.sin(k * Math.PI) * (80 + rand(i, 2) * 20);
        const s = 1 + Math.sin(k * Math.PI) * 0.5;
        if (flying) return bird(x, y, s, Math.sin(t * 18 + i), false, ink);
        // Perched, each looks the other way now and then and gives a small hop.
        const face = clamp(Math.sin(f.v2 * 0.7 + i * 2.3) * 8 + (i % 2 ? 4 : -4) + 5, -1, 1) || 1;
        const hop = Math.max(0, Math.sin(f.v2 * 1.3 + i * 1.9)) ** 14 * 6;
        return [group(bird(x, y - hop, s, 0, true, ink), { t: scaleAt(x, y, face, 1) })];
      }),
      ...range(f.v > 0 && f.v < 1 ? 14 : 0).flatMap((i) => {
        const k = part(f.v, rand(i) * 0.15, 0.7 + rand(i) * 0.2);
        const turnTo = part(k, 0.25, 0.45);
        const x = lerp(-20, f.w + 30, k) + Math.sin(k * 6 + i) * 10;
        const y = 30 + rand(i, 2) * 60 - k * 20;
        const s = 0.5 + rand(i, 3) * 0.3;
        return [
          group([path('M0 0C-4-4-4-10 0-13C4-10 4-4 0 0Z', { fill: DUSK[i % 5], t: `${move(x, y)} rotate(${n2(k * 400 + i * 30)})` })], { o: 1 - turnTo }),
          group(bird(x, y, s, Math.sin(t * 20 + i * 2), false, '#4a3a63'), { o: turnTo * (1 - part(k, 0.9, 1)) }),
        ];
      }),
    ];
  },
};

/** One snowflake: six arms with side branches. */
const flake = (x: number, y: number, r: number, deg: number, color: string, o: number): Shape => {
  const arms = range(6).map((i) => deg + i * 60);
  const twigs = arms.flatMap((a) => { const [mx, my] = polar(x, y, r * 0.55, a); return [-45, 45].map((d) => seg(mx, my, ...polar(mx, my, r * 0.35, a + d))); });
  return group([path(arms.map((a) => seg(x, y, ...polar(x, y, r, a))).join(''), { stroke: color, sw: r * 0.2 }), path(twigs.join(''), { stroke: color, sw: r * 0.16 })], { o });
};
/** A snow globe on a wooden base: it shakes, the snow inside swirls up round a little pine and falls slowly back, while
 *  big flakes drift past outside. For winter and quiet wins. */
export const snow: CelebrationLook = {
  h: H, ms: 3600, bleed: 20, sound: 'chime',
  stage: { fill: { radial: true, y: 0.35, r: 0.85, stops: ['#35598f', '#183056', '#0a1428'] }, dark: true, draw: (w, h) => dust(w, h, 40, '#d8e8ff', 5) },
  draw(f) {
    const cx = f.w / 2;
    const cy = 92;
    const R = 62;
    const t = f.v * 3.6;
    const shake = Math.sin(t * 22) * (1 - part(f.v, 0, 0.22)) * (f.v > 0 ? 9 : 0) + f.press * -4;
    const inside = (k: number) => path(range(46).map((i) => {
      // Lifted by the shake, the snow settles back on the mound over the play.
      const swirl = 1 - easeInOut(part(k, 0.05 + rand(i) * 0.1, 0.75 + rand(i, 2) * 0.25));
      const a = rand(i, 3) * TAU + t * 1.2 * swirl;
      const r = (12 + rand(i, 4) * 40) * swirl;
      const x = cx + Math.cos(a) * r + (rand(i, 5) - 0.5) * 70 * (1 - swirl);
      const y = cy + 34 - 5 * (1 - swirl) * rand(i, 6) + (Math.sin(a) * r - 30 * swirl) ;
      return disc(x, y, 1.2 + rand(i, 7) * 1.4);
    }).join(''), { fill: '#ffffff', o: 0.9 });
    const k = f.v === 0 ? 1 : f.v;
    return [
      shade(cx, 188, 74, 9, 0.6),
      ...range(f.v > 0 && f.v < 1 ? 22 : 0).map((i) => {
        const z = 0.5 + rand(i, 2);
        const y = -20 + ((t * 30 * z + rand(i) * 240) % 240);
        return flake(rand(i, 3) * f.w + Math.sin(t + i) * 10, y, 4 + 5 * z, t * 40 + i * 20, '#e6f1ff', 0.6 * hump(part(f.v, 0, 1)) * (z > 1 ? 1 : 0.6));
      }),
      group([
        path(`M${cx - 52} 152L${cx - 62} 184H${cx + 62}L${cx + 52} 152Z`, { fill: { stops: [[WOOD[2], 0], [WOOD[0], 0.3], [WOOD[1], 0.6], [WOOD[2], 1]] } }),
        rect(cx - 58, 166, 116, 5, 2, { fill: { stops: [['#8a5a10', 0], ['#ffe9a8', 0.4], ['#a87414', 1]] } }),
        group([
          circle(cx, cy, R, { fill: { radial: true, x: 0.5, y: 0.35, r: 0.7, stops: ['#3d6aa8', '#1d3a6b'] } }),
          path(`M${cx - R} ${cy + 44}Q${cx} ${cy + 22} ${cx + R} ${cy + 44}V${cy + R}H${cx - R}Z`, { fill: { down: true, stops: ['#ffffff', '#c9dcf2'] } }),
          ...[0, 1, 2].map((j) => path(`M${cx - 4} ${cy - 28 + j * 16}L${cx - 22 + j * -4} ${cy - 2 + j * 16}H${cx + 14 + j * 4}Z`, { fill: { angle: 0, stops: ['#3f8a55', '#1d5a33'] } })),
          rect(cx - 7, cy + 30, 6, 8, 1, { fill: '#6b4422' }),
          ...[0, 1, 2].map((j) => path(`M${cx - 4} ${cy - 28 + j * 16}L${cx - 14 + j * -2} ${cy - 14 + j * 16}H${cx + 6}Z`, { fill: '#ffffff', o: 0.8 })),
          glint(cx - 4, cy - 32, 5, '#ffe08a'),
          rect(cx + 18, cy + 22, 20, 16, 2, { fill: '#c0503a' }), path(`M${cx + 15} ${cy + 23}L${cx + 28} ${cy + 12}L${cx + 41} ${cy + 23}Z`, { fill: '#ffffff' }),
          rect(cx + 25, cy + 27, 6, 6, 1, { fill: '#ffd27a' }), glow(cx + 28, cy + 30, 14, '#ffd27a', 0.6),
          inside(k),
        ], { clip: box(cx - R, cy - R, 2 * R, 2 * R, R) }),
        circle(cx, cy, R, { fill: { radial: true, x: 0.3, y: 0.25, r: 0.9, stops: [['#ffffff', 0, 0.35], ['#ffffff', 0.45, 0.04], ['#bfe0ff', 1, 0.3]] }, stroke: { angle: 60, stops: [['#ffffff', 0, 0.9], ['#ffffff', 0.5, 0.15], ['#ffffff', 1, 0.6]] }, sw: 2 }),
        path(`M${cx - R * 0.72} ${cy - R * 0.2}A${R * 0.75} ${R * 0.75} 0 0 1 ${cx - R * 0.1} ${cy - R * 0.74}`, { stroke: '#ffffff', sw: 5, o: 0.55 }),
      ], { t: turn(shake, cx, 184) }),
    ];
  },
};

const ICE: Tone = ['#ffffff', '#b8e4ff', '#4f9fd8'];
/** One arm of the crystal as a prism: a lit face and a shaded face meeting along its ridge. */
function prism(x: number, y: number, len: number, w: number, deg: number): Shape[] {
  if (len < 1) return [];
  const [tx, ty] = polar(x, y, len, deg);
  const [lx, ly] = polar(x, y, w, deg - 90);
  const [rx, ry] = polar(x, y, w, deg + 90);
  return [path(poly([[x, y], [lx, ly], [tx, ty]]), { fill: ICE[0], o: 0.95 }), path(poly([[x, y], [rx, ry], [tx, ty]]), { fill: ICE[1] }), line(x, y, tx, ty, ICE[2], 0.8, { o: 0.6 })];
}
/** An ice crystal shatters into shards, grows back from a seed arm by arm, and flashes with frost when it is whole. For
 *  mastering a skill. */
export const crystal: CelebrationLook = {
  h: H, ms: 2400, bleed: 10, sound: 'chime',
  stage: { fill: { radial: true, y: 0.4, r: 0.85, stops: ['#f0f9ff', '#c6e6fb', '#8fc3ea'] }, draw: (w, h) => range(14).map((i) => flake(rand(i, 2) * w, rand(i, 3) * h, 5 + rand(i, 4) * 8, i * 17, '#ffffff', 0.35)) },
  draw(f) {
    const cx = f.w / 2;
    const cy = H / 2 - 4;
    const whole = f.v === 0 || f.v >= 1;
    const arm = whole ? 1 : easeOut(part(f.v, 0.18, 0.6));
    const side = whole ? 1 : easeOut(part(f.v, 0.4, 0.78));
    const shatter = part(f.v, 0, 0.3);
    const k = 1 - f.press * 0.06;
    return [
      glow(cx, cy, 120, '#ffffff', 0.5),
      shade(cx, 192, 60, 6, 0.18, '#1d4f80'),
      ...range(shatter > 0 && shatter < 1 ? 24 : 0).map((i) => {
        const [dx, dy] = fly(shatter * 0.9, ...polar(0, 0, 220 + rand(i) * 160, i * 15), 3, 160);
        return path(poly([[0, -6], [3, 2], [-3, 3]]), { fill: i % 2 ? ICE[0] : ICE[1], stroke: ICE[2], sw: 0.6, o: 1 - shatter, t: `${move(cx + dx, cy + dy)} rotate(${n2(i * 40 + shatter * 300)})` });
      }),
      group([
        ...range(6).flatMap((i) => {
          const a = i * 60;
          return [
            ...prism(cx, cy, 76 * arm, 6, a),
            ...[0.36, 0.62].flatMap((at, j) => {
              const [mx, my] = polar(cx, cy, 76 * at, a);
              return arm >= at ? [-55, 55].flatMap((d) => prism(mx, my, (j ? 18 : 26) * side, 3.2, a + d)) : [];
            }),
          ];
        }),
        path(star(cx, cy, 6, 15 * Math.max(arm, 0.3), 13 * Math.max(arm, 0.3), 30), { fill: { radial: true, stops: ['#ffffff', ICE[1]] }, stroke: ICE[2], sw: 1 }),
      ], { t: scaleAt(cx, cy, k), o: shatter > 0 && shatter < 0.3 ? 0 : 1 }),
      ...flash(cx, cy, part(f.v, 0.78, 0.92), '#ffffff', room(f, cx, cy, 120, 10)),
      ...range(5).map((i) => {
        const [x, y] = polar(cx, cy, 50 + (i % 2) * 34, i * 72 + 20);
        const g = whole ? 0.55 : hump(part(f.v, 0.78 + i * 0.03, 0.98));
        return glint(x, y, 9 * g, '#ffffff', g > 0 ? 1 : 0);
      }),
    ];
  },
};

/** Points along a tick: the mark the constellation draws. */
const MARK: [number, number][] = [[-52, -4], [-34, 12], [-18, 28], [2, 10], [20, -8], [38, -24], [56, -40]];
/** A tick drawn in stars on deep space: it scatters into dust, the dust spirals back into the stars, the lines between
 *  them draw in and every star flares. */
export const constellation: CelebrationLook = {
  ms: 2400, h: H, idle: true, sound: 'chime',
  stage: { fill: { radial: true, r: 0.85, stops: ['#1d2660', '#0b1033', '#040616'] }, dark: true, draw: (w, h) => [...dust(w, h, Math.round(w / 3), '#cfe0ff', 21), glow(w * 0.7, h * 0.3, 90, '#6d5bd0', 0.25)] },
  draw(f) {
    const cx = f.w / 2;
    const cy = H / 2 + 4;
    const whole = f.v === 0 || f.v >= 1;
    const home = whole ? 1 : easeInOut(part(f.v, 0.2, 0.62));
    const lines = whole ? 1 : part(f.v, 0.55, 0.78);
    const flare = hump(part(f.v, 0.75, 1));
    // At rest the stars twinkle and one falls every six seconds.
    const twinkle = (i: number) => (f.v2 ? Math.sin(f.v2 * 2.2 + i * 1.9) * 0.28 : 0);
    const fall = part((f.v2 % 6) / 6, 0.7, 0.84);
    const [fx, fy] = [f.w * (0.18 + fall * 0.42), 22 + fall * 46];
    const pts = MARK.map(([x, y]) => [cx + x * 1.3, cy + y * 1.3] as [number, number]);
    return [
      ...pts.slice(1).map(([x, y], i) => {
        const [x0, y0] = pts[i];
        const k = clamp(lines * 6 - i);
        return line(x0, y0, lerp(x0, x, k), lerp(y0, y, k), '#9fc0ff', 1.4, { o: k > 0 ? 0.65 : 0 });
      }),
      ...range(whole ? 0 : 90).map((i) => {
        const [tx, ty] = pts[i % pts.length];
        const [sx, sy] = [rand(i, 4) * f.w, rand(i, 5) * H];
        const out = easeOut(part(f.v, 0, 0.2));
        const [ox, oy] = [lerp(tx, sx, out), lerp(ty, sy, out)];
        const a = (1 - home) * 3 + i;
        const r = Math.hypot(sx - tx, sy - ty) * (1 - home) * 0.3;
        return circle(lerp(ox, tx, home) + Math.cos(a) * r, lerp(oy, ty, home) + Math.sin(a) * r, 0.8 + rand(i) * 1.4, { fill: i % 4 ? '#dfe9ff' : '#ffd88a', o: 0.9 - home * 0.6 });
      }),
      ...pts.flatMap(([x, y], i) => {
        const big = i % 3 === 0;
        const g = whole ? 1 : part(f.v, 0.5 + i * 0.03, 0.7 + i * 0.03);
        return [glow(x, y, (big ? 26 : 16) * (1 + flare + twinkle(i)), '#a9c4ff', (0.8 + twinkle(i) * 0.6) * g), circle(x, y, big ? 3.2 : 2.2, { fill: '#ffffff', o: g }), ...(big ? [glint(x, y, 11 * g * (1 + flare * 0.6 + twinkle(i) * 1.4), '#ffffff', g)] : [])];
      }),
      line(fx - 34 * hump(fall), fy - 12 * hump(fall), fx, fy, '#ffffff', 1.6, { o: whole ? hump(fall) : 0 }),
    ];
  },
};

/** A spiral galaxy, tilted: it winds up fast as dust streams into its arms, its core flares, and it slows back to rest. */
export const vortex: CelebrationLook = {
  ms: 2800, h: H, idle: true, sound: 'whoosh',
  stage: { fill: { radial: true, r: 0.8, stops: ['#3d1d63', '#1a0b33', '#08030f'] }, dark: true, draw: (w, h) => dust(w, h, Math.round(w / 4), '#f0d8ff', 31) },
  draw(f) {
    const cx = f.w / 2;
    const cy = H / 2;
    const spin = easeOut(f.v) * TAU * 1.5 + 0.3 + f.v2 * 0.12;
    const pull = f.v > 0 && f.v < 1 ? 1 - easeOut(part(f.v, 0, 0.5)) : 0;
    const flare = hump(part(f.v, 0.5, 0.9));
    // The stars turn slowly at rest. One path per colour and side; `haze` is the soft light round half of them.
    const stars = new Map<string, string>();
    const haze = new Map<string, string>();
    range(260).forEach((i) => {
      const r = 6 + rand(i) ** 0.8 * 92;
      const a = r / 22 + (i % 2) * Math.PI + (rand(i, 2) - 0.5) * 0.6 + spin;
      const rr = r * (1 + pull * (1 + rand(i, 3)));
      const [x, y] = [Math.cos(a) * rr, Math.sin(a) * rr * 0.5];
      const near = y > 0;
      const c = r < 30 ? '#ffe7c2' : i % 3 ? '#c9b6ff' : '#ff9ad5';
      const R = (0.7 + rand(i, 4) * 1.5) * (near ? 1.25 : 0.9);
      const key = `${c}${near ? 0.95 : 0.6}`;
      stars.set(key, (stars.get(key) ?? '') + disc(cx + x, cy + y, R));
      if (i % 2 === 0) haze.set(c, (haze.get(c) ?? '') + disc(cx + x, cy + y, R * 3));
    });
    return [
      glow(cx, cy, 120, '#9a5cff', 0.35),
      group([...haze].map(([fill, d]) => path(d, { fill })), { blur: 4, o: 0.6 }),
      ...[...stars].map(([key, d]) => path(d, { fill: key.slice(0, 7), o: +key.slice(7) })),
      glow(cx, cy, 40 * (1 + flare * 1.2) * (1 - f.press * 0.3), '#ffe0b0', 0.95),
      ellipse(cx, cy, 9 + flare * 4, 5 + flare * 2, { fill: '#fffaf0' }),
      ...(flare > 0.2 ? [glint(cx, cy, 30 * flare, '#ffffff', flare)] : []),
    ];
  },
};

/** Neurons and the links between them: a signal runs from the first along each link, lighting every cell it reaches,
 *  and the last one fires with a ring of sparks. */
export const signal: CelebrationLook = {
  ms: 2400, h: H, bleed: 30, sound: 'zap',
  stage: { fill: { radial: true, r: 0.85, stops: ['#11474b', '#082a2d', '#021416'] }, dark: true, draw: (w, h) => range(Math.ceil(w / 16)).map((i) => line(i * 16, 0, i * 16, h, '#5fe0d0', 1, { o: 0.04 })) },
  draw(f) {
    // Cells in layers, left to right; the signal reaches each layer in turn.
    const nodes = NET.map(([x, y]): [number, number] => [20 + x * (f.w - 40), 22 + y * 156]);
    const at = f.v === 0 ? -1 : f.v * 5.2;
    const teal: Tone = ['#b9fff3', '#2bb8a6', '#0b4f48'];
    const bright: Tone = ['#ffffff', '#7dffe8', '#18a08d'];
    const layer = (i: number) => Math.round(NET[i][0] * 4);
    return [
      ...nodes.flatMap(([x, y], i) => range(4).map((j) => line(x, y, ...polar(x, y, 14 + rand(i * 4 + j, 3) * 10, rand(i * 4 + j, 4) * 360), '#1d6f66', 1.5))),
      ...LINKS.flatMap(([a, b]) => {
        const [[x0, y0], [x, y]] = [nodes[a], nodes[b]];
        const k = clamp(at - layer(a));
        const d = `M${n2(x0)} ${n2(y0)}C${n2((x0 + x) / 2)} ${n2(y0)} ${n2((x0 + x) / 2)} ${n2(y)} ${n2(x)} ${n2(y)}`;
        const len = Math.hypot(x - x0, y - y0) * 1.15;
        const [px, py] = [lerp(x0, x, easeInOut(k)), lerp(y0, y, k)];
        return [
          path(d, { stroke: '#1d6f66', sw: 3 }),
          path(d, { stroke: '#7dffe8', sw: 2.4, dash: `${n2(len)}`, dashOffset: n2(len * (1 - k)), o: k > 0 ? 0.9 : 0 }),
          ...(k > 0 && k < 1 ? [glow(px, py, 16, '#b9fff3'), circle(px, py, 2.5, { fill: '#ffffff' })] : []),
        ];
      }),
      ...nodes.flatMap(([x, y], i) => {
        const on = f.v >= 1 ? 1 : clamp(at - layer(i) + 1);
        const last = i === nodes.length - 1;
        const fire = last ? part(f.v, 0.82, 1) : 0;
        const r = last ? 12 : 8;
        return [
          glow(x, y, room(f, x, y, 26 + fire * 70, 30), '#5fe0d0', 0.6 * on),
          ...ball(x, y, r, teal),
          group(ball(x, y, r, bright), { o: on }),
          ripple(x, y, 10, 36, part(at - layer(i) + 1, 0, 1), '#b9fff3', 2),
          ...range(fire > 0 && fire < 1 ? 12 : 0).map((j) => { const [sx, sy] = polar(x, y, 16 + easeOut(fire) * 46, j * 30); return glint(sx, sy, 6 * (1 - fire), '#e6fffb'); }),
        ];
      }),
    ];
  },
};
/** The network: cells as [layer 0 to 1, height 0 to 1], and the links between them. */
const NET: [number, number][] = [[0, 0.5], [0.25, 0.2], [0.25, 0.78], [0.5, 0.08], [0.5, 0.45], [0.5, 0.9], [0.75, 0.28], [0.75, 0.7], [1, 0.5]];
const LINKS: [number, number][] = [[0, 1], [0, 2], [1, 3], [1, 4], [2, 4], [2, 5], [3, 6], [4, 6], [4, 7], [5, 7], [6, 8], [7, 8]];

/** A glass orb with a light inside: it gathers itself in, then sends out shells of light that open like spheres. */
export const pulse: CelebrationLook = {
  ms: 2200, h: H, bleed: 36, sound: 'pop',
  stage: { fill: { radial: true, r: 0.8, stops: ['#2c3240', '#151922', '#07080b'] }, dark: true, draw: (w, h) => [shade(w / 2, h * 0.9, w * 0.4, 10, 0.5)] },
  draw(f) {
    const cx = f.w / 2;
    const cy = 96;
    const gather = hump(part(f.v, 0, 0.16)) + f.press * 0.6;
    const shells = range(f.v > 0 && f.v < 1 ? 4 : 0).flatMap((i) => {
      const k = part(f.v, 0.12 + i * 0.1, 0.72 + i * 0.07);
      if (k <= 0 || k >= 1) return [];
      const r = 26 + easeOut(k) * 92;
      const o = (1 - k) * 0.9;
      return [
        circle(cx, cy, r, { stroke: '#8fe9ff', sw: 2.5 * (1 - k) + 0.5, o }),
        ellipse(cx, cy, r, r * 0.32, { stroke: '#cdf6ff', sw: 1.2, o: o * 0.7 }),
        ellipse(cx, cy, r * 0.32, r, { stroke: '#cdf6ff', sw: 1.2, o: o * 0.5 }),
      ];
    });
    const core = 1 + hump(part(f.v, 0.12, 0.5)) * 0.8;
    const steel: Paint = { stops: [['#3a3f4a', 0], ['#c9d1dc', 0.35], ['#6b7383', 0.7], ['#262a33', 1]] };
    return [
      shade(cx, 182, 50, 7, 0.6),
      // A steel stand whose cup holds the orb: the back of the cup ring is behind it, the front in front.
      path(`M${cx - 30} 182L${cx - 13} 132H${cx + 13}L${cx + 30} 182Z`, { fill: steel }),
      ellipse(cx, cy + 26, 27, 8, { fill: '#1b1f27' }),
      glow(cx, cy, 70 * core, '#3fd6ff', 0.45),
      ...shells,
      ...flash(cx, cy, part(f.v, 0.12, 0.3), '#8fe9ff', 120),
      group([
        circle(cx, cy, 34, { fill: { radial: true, x: 0.5, y: 0.55, r: 0.6, stops: [['#e9fbff', 0], ['#4fd2ff', 0.35], ['#0b3d63', 1]] } }),
        glow(cx, cy + 4, 20 * core, '#ffffff', 0.9),
        circle(cx, cy, 34, { stroke: { angle: 60, stops: [['#ffffff', 0, 0.9], ['#ffffff', 0.5, 0.1], ['#9fe8ff', 1, 0.6]] }, sw: 1.6 }),
        ellipse(cx - 12, cy - 16, 11, 6, { fill: '#ffffff', o: 0.7, t: turn(-35, cx - 12, cy - 16) }),
      ], { t: scaleAt(cx, cy, 1 - gather * 0.12) }),
      path(`M${cx - 28} ${cy + 24}A28 9 0 0 0 ${cx + 28} ${cy + 24}L${cx + 22} ${cy + 36}Q${cx} ${cy + 46} ${cx - 22} ${cy + 36}Z`, { fill: steel }),
      path(`M${cx - 27} ${cy + 25}A27 8 0 0 0 ${cx + 27} ${cy + 25}`, { stroke: '#eef3f8', sw: 1.4, o: 0.8 }),
      ellipse(cx, cy + 30, 18, 4, { fill: '#3fd6ff', o: 0.25 * core }),
    ];
  },
};
