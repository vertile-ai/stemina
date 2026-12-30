// Pull-to-refresh scenes, for <PullToRefresh look={…}> on both platforms. Each draws the header above the list: at rest
// the top `peek` px show, so the scene already says what it is; pulled down, the list uncovers the rest. Frame: `v` how far
// pulled (1 = let go to refresh, a little more while overpulled), `press` 0 to 1 while refreshing, `t` seconds since the
// learner let go (0 while pulling). Every object keeps its own colours in every look: the header is a little place of
// its own, not page chrome.
import { ball, BRASS, brushed, confetti, glow, GOLD, lit, PARTY, RED, ripple, round, shade, shine, slab, STEEL, WOOD, type Tone } from './material';
import { arc, circle, clamp, dotGrid, easeBack, easeInOut, easeOut, ellipse, group, hump, label, lerp, line, move, n2, part, path, polar, poly, rand, range, rays, rect, scaleAt, star, tick, turn, type Frame, type Paint, type Scene, type Shape } from './scene';

export interface PullLook extends Scene {
  /** Height that shows at rest, above the list. */
  peek: number;
}
/** Finger travel in px that arms the refresh. The same for every look: each header is this much taller than its peek, so
 *  on the phone, where the pull is plain scrolling, the finger travels exactly this far too. */
export const TRIGGER = 110;
const PEEK = 58;
const H = PEEK + TRIGGER;
/** Room for the overpull below the header. */
const B = 48;
const base = { h: H, peek: PEEK, bleed: B };
/** `v` for a finger `dy` px down; past the trigger the pull stiffens and stops near 1.3. */
export const rubber = (dy: number) => {
  const k = Math.max(0, dy) / TRIGGER;
  return k <= 1 ? k : 1 + 0.3 * (1 - Math.exp(-(k - 1) * 2));
};
/** The release animation always plays this long, even when the refresh is faster. */
export const MIN_SHOW = 1.4;

/** The list's top edge: the bottom of what shows. */
const edge = (f: Frame) => PEEK + Math.max(0, f.v) * TRIGGER;
const pulled = (f: Frame) => clamp(f.v);
/** Let go (with reduced motion there is no clock, so "refreshing" stands for it). */
const gone = (f: Frame) => (f.still ? f.press > 0 : f.t > 0);
/** Seconds since release; with reduced motion, long after, so every scene shows its end state at once. */
const time = (f: Frame) => (f.still ? (f.press > 0 ? 5 : 0) : f.t);
/** Pulled all the way and still held: the scene shows that letting go will refresh. */
const ready = (f: Frame) => !gone(f) && f.v >= 1;
/** A finish from `from` to `to` s after release, 0 to 1. It fades with `press`, so the scene is back at rest by the time
 *  the header has closed. */
const after = (f: Frame, from: number, to: number) => (f.still ? f.press : f.t > 0 ? Math.min(part(f.t, from, to), clamp(f.press * 1.6)) : 0);
/** A running phase: the clock while refreshing, the pull while pulling. */
const phase = (f: Frame, speed: number) => (f.still ? 0 : f.t * speed + f.v * 3);
/** Scale for a hero that grows from its peek size to its full size as the header opens. */
const grow = (f: Frame, from = 0.6) => lerp(from, 1, pulled(f));

const room = (f: Frame, fill: Paint): Shape => rect(-B, -B, f.w + 2 * B, H + 2 * B, 0, { fill });
const sky = (f: Frame, top: string, bottom: string) => room(f, { down: true, stops: [top, bottom] });
/** Stars that twinkle while the scene runs. */
const stars = (f: Frame, n: number, color = '#ffffff', seed = 3): Shape[] =>
  range(n).map((i) => path(star(rand(i, seed) * f.w, rand(i, seed + 1) * (H - 20) + 4, 4, 1.4 + rand(i, seed + 2) * 2.2, 0.5), {
    fill: color, o: 0.35 + 0.55 * Math.abs(Math.sin(phase(f, 2) + i * 1.7)),
  }));
/** A puffy cloud lit from above, `s` its scale. */
function cloud(x: number, y: number, s: number, o = 1, shadow = '#b9d3ec'): Shape {
  const puffs: [number, number, number][] = [[-24, 3, 13], [-9, -7, 17], [10, -9, 19], [26, 1, 13]];
  return group([
    rect(x - 34 * s, y + 2 * s, 68 * s, 13 * s, 6.5 * s, { fill: shadow }),
    ...puffs.map(([a, b, r]) => circle(x + a * s, y + (b + 2.5) * s, r * s, { fill: shadow })),
    rect(x - 34 * s, y, 68 * s, 12 * s, 6 * s, { fill: '#ffffff' }),
    ...puffs.map(([a, b, r]) => circle(x + a * s, y + b * s, r * s, { fill: { radial: true, x: 0.4, y: 0.28, r: 0.75, stops: ['#ffffff', ['#ffffff', 0.55], [shadow, 1, 0.9]] } })),
  ], { o });
}
/** A sea from `y` down: a smooth swell, its body lit at the top, and foam along the crest. */
function sea(f: Frame, y: number, amp: number, ph: number, [top, deep]: [string, string], waves = 2.2, foam = 0.75): Shape[] {
  const pts = range(41).map((i): [number, number] => [-B + ((f.w + 2 * B) * i) / 40, y + Math.sin((i / 40) * Math.PI * 2 * waves + ph) * amp]);
  const crest = pts.map(([x, py], i) => `${i ? 'L' : 'M'}${n2(x)} ${n2(py)}`).join('');
  return [
    path(`${crest}V${H + B}H${-B}Z`, { fill: { down: true, stops: [[top, 0], [deep, 0.6]] } }),
    path(crest, { stroke: '#ffffff', sw: 3, o: foam }),
  ];
}
/** Drops thrown out of a point and falling back. */
const splash = (x: number, y: number, k: number, color: string, n = 9, spread = 46): Shape[] =>
  k <= 0 || k >= 1 ? [] : range(n).map((i) => {
    const dx = (i / (n - 1) - 0.5) * 2 * spread * (0.6 + rand(i, 8) * 0.5) * easeOut(k);
    const dy = -(30 + rand(i, 9) * 26) * hump(k * 0.9);
    return circle(x + dx, y + dy, (2.2 + rand(i, 7) * 2) * (1 - k * 0.5), { fill: color, o: 1 - part(k, 0.7, 1) });
  });
/** A white arrow that turns over when the pull is ready, the shared cue for "let go now". */
const cue = (x: number, y: number, s: number, flip: number, color = '#ffffff', o = 1): Shape =>
  group([line(x, y - 8 * s, x, y + 8 * s, color, 3.2 * s), path(`M${n2(x - 6.5 * s)} ${n2(y + 2 * s)}L${n2(x)} ${n2(y + 8.5 * s)}L${n2(x + 6.5 * s)} ${n2(y + 2 * s)}`, { stroke: color, sw: 3.2 * s })],
    { t: turn(flip * 180, x, y), o });
const flipOf = (f: Frame) => part(f.v, 0.88, 1);

/** A blue jelly drop hangs from the top. Pulled, it stretches on a liquid neck and the sky deepens; let go, the neck snaps,
 *  the drop bounces up and its arrow spins into a tick. */
export const jelly: PullLook = {
  ...base, sound: 'pop',
  stage: { fill: { radial: true, x: 0.5, y: 0.25, r: 0.9, stops: ['#e2ecff', '#b3c9f6', '#86a5ea'] } },
  draw(f) {
    const cx = f.w / 2;
    const e = edge(f);
    const k = pulled(f);
    const t = time(f);
    const off = gone(f);
    const r = 19 + 5 * k;
    const hang = lerp(30, e - r - 18, k);
    const pop = part(t, 0, 0.45);
    const by = off ? lerp(e - r - 18, e * 0.5, easeBack(pop)) : hang;
    const neck = off ? 1 - part(t, 0, 0.07) : 1;
    const nw = lerp(15, 4, k);
    const squash = off ? Math.sin(pop * Math.PI * 3) * (1 - pop) * 0.16 : -k * 0.06;
    const deep = off ? Math.max(0, f.press) : k;
    const done = after(f, 0.16, 0.42);
    const blue: Tone = ['#9cc6ff', '#2f7bff', '#1440b8'];
    return [
      sky(f, '#e6efff', '#b6ccf7'),
      { ...room(f, { down: true, stops: ['#1d4fc9', '#0a1d63'] }), o: 0.92 * deep },
      ...stars(f, 16, '#cfe0ff').map((s) => ({ ...s, o: (s.o ?? 1) * deep })),
      glow(cx, by, 90, '#6fb0ff', 0.55 * Math.max(deep * 0.6, done)),
      // The reservoir along the top edge and the neck that pulls out of it.
      path(`M${-B} ${-B}H${f.w + B}V2C${n2(cx + 60)} 2 ${n2(cx + 34)} 12 ${n2(cx + 26)} 12H${n2(cx - 26)}C${n2(cx - 34)} 12 ${n2(cx - 60)} 2 ${-B} 2Z`, { fill: { down: true, stops: [['#5b9dff', 0.6], ['#2f6ef0', 1]] } }),
      path(`M${n2(cx - 26)} 10C${n2(cx - 22)} ${n2(by * 0.45)} ${n2(cx - nw)} ${n2(by - r * 1.2)} ${n2(cx - r * 0.72)} ${n2(by - r * 0.4)}H${n2(cx + r * 0.72)}C${n2(cx + nw)} ${n2(by - r * 1.2)} ${n2(cx + 22)} ${n2(by * 0.45)} ${n2(cx + 26)} 10Z`,
        { fill: { stops: [['#8fc0ff', 0], ['#2f7bff', 0.45], ['#1847c8', 1]] }, o: neck }),
      line(cx - nw * 0.5 - 6, 16, cx - nw * 0.4 - 2, by - r, '#ffffff', 2, { o: 0.5 * neck }),
      shade(cx, e - 6, 30, 5, 0.25 * k, '#0a1d63'),
      group([
        circle(cx, by + 2.5, r, { fill: blue[2] }),
        circle(cx, by, r, { fill: round(blue) }),
        ellipse(cx - r * 0.36, by - r * 0.48, r * 0.36, r * 0.2, { fill: '#ffffff', o: 0.8, t: turn(-30, cx - r * 0.36, by - r * 0.48) }),
        circle(cx + r * 0.5, by + r * 0.42, r * 0.1, { fill: '#ffffff', o: 0.5 }),
      ], { t: scaleAt(cx, by + r, 1 + squash, 1 - squash) }),
      cue(cx, by, r / 22, flipOf(f), '#ffffff', 1 - part(t, 0.06, 0.18)),
      group([cue(cx, by, r / 22, 1)], { t: turn(t * 900 * (1 - part(t, 0, 0.18)), cx, by), o: off && t < 0.18 ? 1 : 0 }),
      tick(cx, by + 1, r * 1.05, '#ffffff', done),
      ripple(cx, by, r, r * 3.2, part(t, 0.05, 0.6), '#bcd9ff', 4),
      ...rays(cx, by, r + 4, part(t, 0.08, 0.5), '#dceaff', 10, 2.5),
    ];
  },
};

/** A rubber duck rides the swell. Pulling presses it down and raises the waves; let go and it surfs up off a crest with a
 *  splash and a leaping fish, then bobs. */
export const duck: PullLook = {
  ...base, sound: 'drop',
  stage: { fill: { angle: 80, stops: ['#fff3cf', '#ffdf98', '#ffcb73'] } },
  draw(f) {
    const cx = f.w / 2;
    const e = edge(f);
    const k = pulled(f);
    const t = time(f);
    const off = gone(f);
    const s = grow(f, 0.62);
    const jump = off ? hump(part(t, 0, 0.62)) : 0;
    const ph = phase(f, 3);
    const amp = 3 + k * 6 + jump * 4 + 2 * f.press;
    const wl = e - 26 * s;
    const bobY = f.still ? 0 : Math.sin(f.t * 4) * 2.5 * f.press;
    const y = wl + 4 * s + k * 7 * s * (off ? 0 : 1) - jump * 64 + bobY;
    const tilt = off ? -22 * hump(part(t, 0, 0.36)) + 14 * hump(part(t, 0.36, 0.7)) : -k * 6;
    const fish = part(t, 0.1, 0.7);
    return [
      sky(f, '#7fd3ff', '#cdefff'),
      cloud(cx - 92, 18, 0.62), cloud(cx + 88, 12, 0.5), cloud(cx + 30, 40 + k * 20, 0.4, 0.9),
      ...sea(f, wl - 8 * s - k * 6, amp * 1.3, ph + 1.4, ['#3b9ef0', '#1d64c4'], 1.6, 0.5),
      shade(cx, wl + 2, 34 * s, 5 * s, 0.25 * (1 - jump)),
      group([rubberDuck(0, 0)], { t: `${move(cx, y)} scale(${n2(s)}) ${turn(tilt)}` }),
      ...sea(f, wl, amp, ph, ['#5fc0ff', '#2a7fe0'], 2.4),
      // The fish leaps in an arc beside the duck.
      group([fishShape(0, 0, 0.8, '#ff9a3c')], { t: `${move(cx + lerp(40, 92, fish) * s, wl - hump(fish) * 46)} ${turn(lerp(-50, 70, fish))}`, o: fish > 0 && fish < 1 ? 1 : 0 }),
      ...splash(cx, wl, part(t, 0, 0.5), '#ffffff', 11, 50),
      ...splash(cx + 6, wl, part(t, 0.55, 0.95), '#dff3ff', 7, 30),
    ];
  },
};
function rubberDuck(x: number, y: number): Shape {
  const yellow: Tone = ['#fff7b0', '#ffd23a', '#e2930c'];
  return group([
    path(`M${x - 34} ${y - 22}C${x - 40} ${y - 36} ${x - 30} ${y - 34} ${x - 24} ${y - 26}Z`, { fill: yellow[1] }),
    ellipse(x - 2, y - 14, 33, 20, { fill: round(yellow) }),
    path(`M${x - 22} ${y - 18}C${x - 14} ${y - 4} ${x + 8} ${y - 6} ${x + 8} ${y - 16}C${x - 2} ${y - 12} ${x - 14} ${y - 13} ${x - 22} ${y - 18}Z`, { fill: yellow[2], o: 0.45 }),
    circle(x + 14, y - 38, 16, { fill: round(yellow) }),
    path(`M${x + 26} ${y - 39}Q${x + 42} ${y - 40} ${x + 40} ${y - 33}Q${x + 33} ${y - 29} ${x + 26} ${y - 32}Z`, { fill: { down: true, stops: ['#ffb14a', '#f06a12'] } }),
    circle(x + 18, y - 42, 3.2, { fill: '#1d1a16' }), circle(x + 19, y - 43.2, 1.1, { fill: '#ffffff' }),
    circle(x + 20, y - 33, 4, { fill: '#ff7a8a', o: 0.45 }),
    ellipse(x + 6, y - 46, 6, 3, { fill: '#ffffff', o: 0.7, t: turn(-28, x + 6, y - 46) }),
  ]);
}
function fishShape(x: number, y: number, s: number, color: string): Shape {
  return group([
    path(`M${x - 18 * s} ${y}C${x - 8 * s} ${y - 11 * s} ${x + 12 * s} ${y - 10 * s} ${x + 18 * s} ${y}C${x + 12 * s} ${y + 10 * s} ${x - 8 * s} ${y + 11 * s} ${x - 18 * s} ${y}Z`, { fill: { down: true, stops: [color, '#ffffff'] } }),
    path(`M${x - 16 * s} ${y}L${x - 28 * s} ${y - 9 * s}L${x - 26 * s} ${y + 9 * s}Z`, { fill: color }),
    circle(x + 10 * s, y - 2 * s, 2 * s, { fill: '#1d1a16' }),
  ]);
}

/** An orange cat fishes off a pier. Pulling bends the rod and drags the float under; let go and a fish flies out on the
 *  line, flinging drops, and the cat beams. */
export const fishing: PullLook = {
  ...base, sound: 'whoosh',
  stage: { fill: { angle: 75, stops: ['#ffe2cc', '#ffc2a8', '#ffa894'] } },
  draw(f) {
    const cx = f.w / 2;
    const e = edge(f);
    const k = pulled(f);
    const t = time(f);
    const off = gone(f);
    const s = grow(f, 0.62);
    const wl = e - 20 * s;
    const ph = phase(f, 2.4);
    const catX = cx + 62 * s;
    const hand: [number, number] = [catX - 20 * s, wl - 36 * s];
    const reel = off ? easeOut(part(t, 0, 0.45)) : 0;
    const bend = off ? lerp(k, 0, easeBack(part(t, 0, 0.5))) : k;
    const tip: [number, number] = [cx - 54 * s, lerp(wl - 92 * s, wl - 64 * s, bend)];
    const ctrl: [number, number] = [lerp(hand[0], tip[0], 0.5), lerp(hand[1] - 30 * s, tip[1] - 6 * s, bend)];
    const swing = f.still ? 0 : Math.sin(f.t * 6) * 16 * (1 - part(t, 0.4, 2));
    const under = off ? 0 : k;
    const end: [number, number] = reel ? [tip[0] + Math.sin((swing * Math.PI) / 180) * 30, lerp(wl + 10, tip[1] + 34 * s, reel)] : [tip[0], wl + under * 16];
    const happy = after(f, 0.3, 0.5);
    return [
      sky(f, '#ff9e7a', '#ffd6a6'),
      circle(cx - 70, wl - 6, 26, { fill: { radial: true, stops: ['#fff6c8', '#ffd36a'] } }),
      glow(cx - 70, wl - 6, 70, '#ffe7a0', 0.6),
      ...sea(f, wl, 2.5 + k * 1.5, ph, ['#3f9be0', '#1b4f9a'], 2.6, 0.6),
      // The pier: two posts and a plank, the cat sits on its end.
      rect(catX - 30 * s, wl - 14 * s, 80 * s, 9 * s, 3 * s, { fill: lit(WOOD) }),
      rect(catX - 22 * s, wl - 6 * s, 7 * s, 40 * s, 2, { fill: WOOD[2] }), rect(catX + 30 * s, wl - 6 * s, 7 * s, 40 * s, 2, { fill: WOOD[2] }),
      group([kitty(0, 0, happy)], { t: `${move(catX + 4 * s, wl - 14 * s)} scale(${n2(s)})` }),
      path(`M${n2(hand[0])} ${n2(hand[1])}Q${n2(ctrl[0])} ${n2(ctrl[1])} ${n2(tip[0])} ${n2(tip[1])}`, { stroke: { stops: ['#5a3418', '#c98a4a'] }, sw: 3 * s }),
      line(tip[0], tip[1], end[0], end[1], '#ffffff', 1.2, { o: 0.85 }),
      reel
        ? group([fishShape(0, 0, 0.75 * s, '#3b8cff')], { t: `${move(end[0], end[1] + 12 * s)} ${turn(90 + swing)}` })
        : group([
          path(`M${n2(end[0] - 5)} ${n2(end[1])}a5 5 0 0 1 10 0Z`, { fill: '#ff4d4d' }), path(`M${n2(end[0] - 5)} ${n2(end[1])}a5 5 0 0 0 10 0Z`, { fill: '#ffffff' }),
        ]),
      ...splash(tip[0], wl, part(t, 0, 0.5), '#d9f1ff', 9, 34),
      ...range(5).map((i) => {
        const p = part(t, 0.2 + i * 0.05, 0.75 + i * 0.05);
        return circle(end[0] + (i - 2) * 9 * p, end[1] + 10 + 40 * p * p, 2, { fill: '#cfeaff', o: p > 0 && p < 1 ? 1 : 0 });
      }),
    ];
  },
};
function kitty(x: number, y: number, happy: number): Shape {
  const fur: Tone = ['#ffc98a', '#ff9a3c', '#cf6418'];
  const eye = (ex: number) => happy > 0.5
    ? path(`M${ex - 3} ${y - 45}Q${ex} ${y - 49} ${ex + 3} ${y - 45}`, { stroke: '#2a1a10', sw: 1.8 })
    : group([circle(ex, y - 46, 2.6, { fill: '#2a1a10' }), circle(ex + 0.8, y - 47, 0.9, { fill: '#ffffff' })]);
  return group([
    path(`M${x + 16} ${y - 6}C${x + 34} ${y - 4} ${x + 34} ${y - 30} ${x + 24} ${y - 34}`, { stroke: fur[1], sw: 7 }),
    ellipse(x, y - 18, 19, 20, { fill: round(fur) }),
    ellipse(x - 5, y - 12, 10, 12, { fill: '#fff1dc' }),
    path(`M${x - 22} ${y - 54}L${x - 18} ${y - 70}L${x - 8} ${y - 58}Z`, { fill: fur[1] }), path(`M${x + 2} ${y - 58}L${x + 10} ${y - 71}L${x + 12} ${y - 54}Z`, { fill: fur[1] }),
    path(`M${x - 19} ${y - 57}L${x - 17} ${y - 65}L${x - 12} ${y - 58}Z`, { fill: '#ffb3b8' }),
    ellipse(x - 6, y - 44, 19, 15, { fill: round(fur) }),
    ...[-12, -6, 0].map((dx) => line(x + dx, y - 58, x + dx + 1, y - 53, fur[2], 2)),
    eye(x - 14), eye(x - 2),
    path(`M${x - 9} ${y - 41}l2 2l2 -2Z`, { fill: '#ff7a8a' }),
    line(x - 26, y - 42, x - 17, y - 41, '#ffffff', 1), line(x - 26, y - 38, x - 17, y - 39, '#ffffff', 1),
    circle(x - 16, y - 38, 3, { fill: '#ff7a8a', o: 0.4 * happy }),
    circle(x - 20, y - 22, 5.5, { fill: round(fur) }),
  ]);
}

/** A glass bulb hangs in a dark room on a bead chain. Pulled, the chain stretches and the filament warms; let go, the
 *  chain snaps back, the lamp swings and light floods the room, and it stays lit while the refresh runs. */
export const lamp: PullLook = {
  ...base, sound: 'click',
  stage: { fill: { radial: true, x: 0.5, y: 0.2, r: 0.9, stops: ['#3a3470', '#221f4a', '#141230'] }, dark: true },
  draw(f) {
    const cx = f.w / 2;
    const e = edge(f);
    const k = pulled(f);
    const t = time(f);
    const off = gone(f);
    const on = after(f, 0.08, 0.3);
    const lx = cx - 26;
    const by = 30;
    // The lamp swings from the ceiling after the tug, then settles.
    const swing = off && !f.still ? Math.sin(t * 5.2) * 16 * Math.exp(-t * 1.1) : -k * 4;
    const chainEnd = off ? lerp(e - 22, by + 12, easeBack(part(t, 0, 0.3))) : lerp(by + 14, e - 22, k);
    const chainX = lx + 22 + (off ? Math.sin(t * 9) * 8 * Math.exp(-t * 2) : 0);
    const warm = Math.max(on, ready(f) ? 0.45 : k * 0.25);
    const beads = range(Math.max(2, Math.floor((chainEnd - by) / 6))).map((i, _, all) => {
      const p = (i + 1) / all.length;
      return circle(lerp(lx + 12, chainX, p), lerp(by - 4, chainEnd, p), 1.8, { fill: round(BRASS) });
    });
    return [
      sky(f, '#191735', '#2c2756'),
      ...stars(f, 10, '#8f88c9'),
      // Warm light fills the room.
      { ...room(f, { radial: true, x: 0.42, y: 0.25, r: 0.75, stops: [['#ffd27a', 0], ['#ff9f43', 0.45], ['#5b3a6e', 1]] }), o: 0.9 * on },
      shade(lx, e - 8, 70, 10, 0.35 * on, '#ffe1a0'),
      group([
        line(lx, -B, lx, by - 24, '#0e0d1c', 2),
        glow(lx, by + 24, 130, '#ffcf6a', 0.8 * warm),
        // The bulb, drawn small and scaled up from its socket.
        group([
          rect(lx - 9, by - 26, 18, 16, 3, { fill: brushed(BRASS, 0) }),
          ...range(3).map((i) => line(lx - 9, by - 22 + i * 4, lx + 9, by - 22 + i * 4, BRASS[2], 1)),
          circle(lx, by + 6, 18, { fill: { radial: true, x: 0.4, y: 0.35, r: 0.7, stops: [['#ffffff', 0, 0.3], ['#ffffff', 1, 0.08]] }, stroke: '#ffffff', sw: 1.2, o: 0.9 }),
          circle(lx, by + 6, 18, { fill: { radial: true, x: 0.5, y: 0.5, r: 0.6, stops: ['#fffbe6', '#ffe08a', '#ffb43c'] }, o: warm }),
          path(`M${lx - 5} ${by - 10}L${lx - 5} ${by + 2}L${lx - 2.5} ${by + 7}L${lx} ${by + 2}L${lx + 2.5} ${by + 7}L${lx + 5} ${by + 2}L${lx + 5} ${by - 10}`, { stroke: warm > 0.3 ? '#fff3c0' : '#a08a6a', sw: 1.3 }),
          shine(`M${lx - 12} ${by - 2}Q${lx - 13} ${by + 10} ${lx - 6} ${by + 17}Q${lx - 15} ${by + 12} ${lx - 12} ${by - 2}Z`, 0.7),
        ], { t: scaleAt(lx, by - 26, 1.4) }),
        ...beads,
        path(`M${n2(chainX - 3)} ${n2(chainEnd)}h6l-1 9h-4Z`, { fill: lit(BRASS) }),
      ], { t: turn(swing, lx, -B) }),
    ];
  },
};

/** A gumball machine full of capsules. Pulling turns its brass knob; let go and a big capsule pops out of the chute,
 *  bounces twice, rolls out to the middle and cracks open, and a smiling star springs out. */
export const capsule: PullLook = {
  ...base, sound: 'clunk',
  stage: { fill: { angle: 70, stops: ['#ffe5d6', '#ffc8b6', '#ffb0a6'] } },
  draw(f) {
    const cx = f.w / 2;
    const k = pulled(f);
    const t = time(f);
    const off = gone(f);
    const mx = cx - 66;
    const floor = 152;
    const cr = 14;
    // Two bounces, then a roll out to the middle, then it cracks.
    const hop = part(t, 0, 0.6);
    const roll = part(t, 0, 0.95);
    const capX = lerp(mx + 36, cx + 26, easeOut(roll));
    const capY = floor - cr - Math.abs(Math.cos(hop * Math.PI * 2.5)) * 34 * (1 - hop) ** 1.3;
    const open = after(f, 0.95, 1.15);
    const star1 = after(f, 1, 1.4);
    const spin = ((capX - (mx + 36)) / cr) * (180 / Math.PI);
    const red: Tone = ['#ff8a8a', '#ef3b48', '#a8162a'];
    const balls = range(16).map((i) => {
      const a = rand(i, 4) * Math.PI * 2;
      const d = Math.sqrt(rand(i, 5)) * 24;
      return [mx + Math.cos(a) * d, 50 + Math.sin(a) * d * 0.7, PARTY[i % 5]] as const;
    });
    // Drawn at 1 and scaled up from the floor, so the globe may run off the top at rest.
    const machine = group([
      ...slab(mx - 36, 76, 72, 70, 12, red, 6),
      ...slab(mx - 9, 126, 30, 18, 6, ['#5a2030', '#2b0f18', '#14060b'], 0),
      circle(mx, 104, 13, { fill: round(GOLD) }),
      group([rect(mx - 3, 92, 6, 24, 3, { fill: lit(BRASS) })], { t: turn(k * 270 + (off ? 90 * easeOut(part(t, 0, 0.3)) : 0), mx, 104) }),
      circle(mx, 104, 4, { fill: round(BRASS) }),
      rect(mx - 22, 72, 44, 8, 4, { fill: lit(red) }),
      circle(mx, 44, 34, { fill: { radial: true, x: 0.4, y: 0.35, r: 0.8, stops: [['#ffffff', 0, 0.5], ['#e9f4ff', 1, 0.25]] } }),
      ...balls.map(([x, y, c], i) => group(ball(x, y + (off ? 0 : Math.sin(k * 6 + i) * k * 2), 8, ['#ffffff', c, c]))),
      circle(mx, 44, 34, { stroke: '#ffffff', sw: 2, o: 0.8 }),
      shine(`M${mx - 24} ${30}Q${mx - 22} ${14} ${mx - 6} ${12}Q${mx - 18} ${20} ${mx - 20} ${36}Z`, 0.85),
    ], { t: scaleAt(mx, floor, 1.4) });
    return [
      sky(f, '#ffcdb8', '#ffe9dc'),
      ...range(8).map((i) => circle(rand(i, 6) * f.w, rand(i, 7) * 120 + 6, 2 + rand(i, 8) * 2, { fill: '#ffffff', o: 0.6 })),
      rect(-B, floor, f.w + 2 * B, 40, 0, { fill: { down: true, stops: ['#f2a892', '#ffd9cb'] } }),
      shade(mx, floor, 70, 8, 0.3, '#8a3020'),
      machine,
      ...(off ? [
        shade(capX, floor, cr * 1.1, 3.5, 0.35 * (1 - (floor - cr - capY) / 40), '#8a3020'),
        group([
          path(`M${n2(capX - cr)} ${n2(capY)}a${cr} ${cr} 0 0 1 ${cr * 2} 0Z`, { fill: round(['#9fd8ff', '#38a0ff', '#1460c0']), t: open ? `${move(-10 * open, -14 * open)} ${turn(-50 * open, capX - cr, capY)}` : undefined }),
          path(`M${n2(capX - cr)} ${n2(capY)}a${cr} ${cr} 0 0 0 ${cr * 2} 0Z`, { fill: round(['#ffffff', '#f2eee8', '#c9c2b8']) }),
          rect(capX - cr, capY - 1.2, cr * 2, 2.4, 1.2, { fill: '#1460c0', o: 1 - open }),
          ellipse(capX - cr * 0.4, capY - cr * 0.55, cr * 0.3, cr * 0.16, { fill: '#ffffff', o: 0.8 * (1 - open) }),
        ], { t: turn(open ? 0 : spin, capX, capY) }),
        glow(capX, floor - 46, 54, '#ffe066', 0.7 * star1),
        group([path(star(capX, floor - 46, 5, 24, 12), { fill: round(GOLD), stroke: GOLD[2], sw: 1.5 }),
          circle(capX - 6, floor - 47, 2, { fill: '#3a2410' }), circle(capX + 6, floor - 47, 2, { fill: '#3a2410' }),
          path(`M${n2(capX - 5)} ${n2(floor - 41)}q5 5 10 0`, { stroke: '#3a2410', sw: 1.6 })],
          { t: `${move(0, (1 - easeBack(star1)) * 30)} ${scaleAt(capX, floor - 46, easeBack(star1))}`, o: star1 > 0 ? 1 : 0 }),
        ...confetti(capX, floor - 46, part(t, 1.02, 1.7), 64, 18),
      ] : []),
    ];
  },
};

/** An ellipse as a path, for clips. */
const oval = (x: number, y: number, rx: number, ry: number) => `M${n2(x - rx)} ${n2(y)}a${n2(rx)} ${n2(ry)} 0 1 0 ${n2(rx * 2)} 0a${n2(rx)} ${n2(ry)} 0 1 0 ${n2(-rx * 2)} 0Z`;
/** An espresso machine's chrome group head and portafilter. Pulling starts two thin streams; let go and they pour thick
 *  and glossy for over a second, splashing into the cup, which fills to a crema heart under rising steam. */
export const coffee: PullLook = {
  ...base, sound: 'drop',
  stage: { fill: { angle: 70, stops: ['#f1dcc6', '#ddb796', '#c99772'] } },
  draw(f) {
    const cx = f.w / 2;
    const e = edge(f);
    const k = pulled(f);
    const t = time(f);
    const off = gone(f);
    const s = grow(f, 0.7);
    const spout = 58;
    const base = e - 8;
    const cw = 36 * s;
    const cupTop = base - 50 * s;
    const pour = after(f, 0, 1.1);
    const fill = clamp(0.18 * part(k, 0.5, 1) + 0.82 * pour);
    const heart = after(f, 0.9, 1.3);
    const steam = after(f, 1, 1.5);
    // Two streams from the spouts: thin while pulling past half way, thick for 1.2 s after release, then the tail falls.
    const flow = off ? (t < 1.2 || f.still ? 1 : 0) : part(k, 0.5, 0.9) * 0.45;
    const tail = off && !f.still ? Math.max(0, t - 1.2) * 500 : 0;
    const surface = lerp(cupTop + 4 * s, cupTop + 1.5 * s, fill);
    const cupOpacity = part(cupTop, spout + 4, spout + 20);
    const ph = phase(f, 2);
    const stream = (x0: number, x1: number): Shape => {
      const w = lerp(1.2, 3.4, flow);
      const top = spout + 4 + tail;
      return path(`M${n2(x0 - w)} ${n2(top)}L${n2(x0 + w)} ${n2(top)}L${n2(x1 + w * 0.8)} ${n2(surface)}L${n2(x1 - w * 0.8)} ${n2(surface)}Z`,
        { fill: { stops: ['#c98450', '#6a3818', '#3a1d0a'] }, o: flow > 0.02 && top < surface ? 1 : 0 });
    };
    const chrome: Tone = ['#ffffff', '#c3cad6', '#5d6576'];
    return [
      sky(f, '#c58e66', '#ead2bb'),
      ...range(9).map((i) => {
        const x = rand(i, 3) * f.w;
        const y = rand(i, 4) * 150 + 6;
        return group([ellipse(x, y, 5, 3.5, { fill: { down: true, stops: ['#7a4a2a', '#3d2212'] } }), path(`M${n2(x - 4)} ${n2(y)}q4 -1.5 8 0`, { stroke: '#2a160a', sw: 0.8 })], { t: turn(rand(i, 5) * 180, x, y), o: 0.6 });
      }),
      // The machine's belly, the round chrome group head and the portafilter with its handle and two spouts.
      rect(-B, -B, f.w + 2 * B, B + 6, 0, { fill: { down: true, stops: ['#2c2622', '#4a403a'] } }),
      rect(cx - 40, 2, 80, 12, 4, { fill: brushed(chrome, 0) }),
      path(`M${n2(cx - 34)} 14H${n2(cx + 34)}L${n2(cx + 30)} 30H${n2(cx - 30)}Z`, { fill: brushed(chrome, 0) }),
      line(cx - 33, 18, cx + 33, 18, '#ffffff', 1.2, { o: 0.7 }),
      path(`M${n2(cx + 24)} 33L${n2(cx + 112)} 22L${n2(cx + 114)} 34L${n2(cx + 26)} 44Z`, { fill: { down: true, stops: ['#4a4650', '#141218'] } }),
      line(cx + 34, 35, cx + 108, 25, '#ffffff', 1, { o: 0.3 }),
      path(`M${n2(cx - 32)} 30H${n2(cx + 32)}V36Q${n2(cx + 30)} 50 ${n2(cx)} 50Q${n2(cx - 30)} 50 ${n2(cx - 32)} 36Z`, { fill: brushed(chrome, 0) }),
      ellipse(cx - 14, 38, 6, 2.5, { fill: '#ffffff', o: 0.7 }),
      rect(cx - 13, 48, 26, 5, 2.5, { fill: brushed(chrome, 0) }),
      ...[-1, 1].map((d) => path(`M${n2(cx + d * 8 - 3)} 52H${n2(cx + d * 8 + 3)}L${n2(cx + d * 8 + 2)} ${spout + 2}H${n2(cx + d * 8 - 2)}Z`, { fill: brushed(chrome, 0) })),
      shade(cx, 54, 50, 6, 0.25, '#2a160a'),
      // The cup: china, opaque; the coffee only shows inside the rim.
      group([
        shade(cx, base + 2, cw * 1.5, 7 * s, 0.4, '#3d2212'),
        ellipse(cx, base, cw * 1.35, 8 * s, { fill: { down: true, stops: ['#ffffff', '#d9d1c8'] } }),
        path(`M${n2(cx + cw * 0.85)} ${n2(cupTop + 12 * s)}c${n2(18 * s)} 0 ${n2(18 * s)} ${n2(22 * s)} 0 ${n2(22 * s)}`, { stroke: '#e9e4de', sw: 6 * s }),
        path(`M${n2(cx - cw)} ${n2(cupTop)}L${n2(cx - cw * 0.8)} ${n2(base - 8 * s)}Q${n2(cx)} ${n2(base + 2 * s)} ${n2(cx + cw * 0.8)} ${n2(base - 8 * s)}L${n2(cx + cw)} ${n2(cupTop)}Z`,
          { fill: { stops: [['#ffffff', 0], ['#f6f2ee', 0.35], ['#cfc6bc', 1]] } }),
        ellipse(cx, cupTop, cw, 7 * s, { fill: '#e8e1d9' }),
        group([
          ellipse(cx, cupTop + 1, cw - 3 * s, 5.6 * s, { fill: { down: true, stops: ['#bdb3a8', '#efe9e2'] } }),
          ellipse(cx, surface + 3 * s * (1 - fill), cw - 3 * s, 5.6 * s, { fill: { radial: true, stops: ['#d89a5a', '#a8642e', '#5a3018'] }, o: fill > 0.02 ? 1 : 0 }),
          path(`M${n2(cx)} ${n2(surface + 4 * s)}c${n2(-9 * s)} ${n2(-6 * s)} ${n2(-13 * s)} ${n2(1 * s)} 0 ${n2(4 * s)}c${n2(13 * s)} ${n2(-3 * s)} ${n2(9 * s)} ${n2(-10 * s)} 0 ${n2(-4 * s)}Z`, { fill: '#fff4e2', o: heart }),
        ], { clip: oval(cx, cupTop + 0.5, cw - 3 * s, 5.6 * s) }),
        shine(`M${n2(cx - cw * 0.86)} ${n2(cupTop + 6 * s)}L${n2(cx - cw * 0.7)} ${n2(base - 12 * s)}L${n2(cx - cw * 0.58)} ${n2(base - 12 * s)}L${n2(cx - cw * 0.72)} ${n2(cupTop + 6 * s)}Z`, 0.8),
      ], { o: cupOpacity }),
      stream(cx - 8, cx - 4), stream(cx + 8, cx + 4),
      ...splash(cx, surface, flow > 0.5 && t < 1.25 ? (t * 3) % 1 : 0, '#7a4020', 6, 16),
      ...range(3).map((i) => {
        const x = cx + (i - 1) * 12 * s;
        const w = Math.sin(ph + i * 2) * 4;
        return path(`M${n2(x)} ${n2(cupTop - 6)}c${n2(-6 + w)} -8 ${n2(6 + w)} -14 0 -24c${n2(-6 - w)} -8 ${n2(4)} -14 0 -20`, { stroke: '#ffffff', sw: 3, o: steam * (0.55 - i * 0.1) });
      }),
    ];
  },
};

/** A rocket sits in a slingshot. Pulling stretches the bands; let go, the pouch snaps back and the rocket shoots off on a
 *  flame, leaving its smoke as clouds. */
export const rocket: PullLook = {
  ...base, sound: 'whoosh',
  stage: { fill: { radial: true, x: 0.5, y: 0.3, r: 0.9, stops: ['#5b48b8', '#33287a', '#1b1546'] }, dark: true },
  draw(f) {
    const cx = f.w / 2;
    const e = edge(f);
    const k = pulled(f);
    const t = time(f);
    const off = gone(f);
    const rest = 50;
    const pouch = off ? rest + (e - 30 - rest) * Math.cos(t * 15) * Math.exp(-t * 6) : lerp(rest, e - 30, k);
    const fly = off ? Math.min(easeInOut(part(t, 0, 0.5)), f.still ? 1 : clamp(f.press * 2.5)) : 0;
    const ry = lerp(off ? e - 30 : pouch, -170, fly);
    const smoke = after(f, 0.05, 0.6);
    const posts = (side: -1 | 1) => {
      const x = cx + side * 74;
      return [
        path(`M${n2(x - side * 4)} ${H + B}L${n2(x)} 16`, { stroke: { stops: [WOOD[2], WOOD[0], WOOD[1]] }, sw: 9 }),
        circle(x, 16, 5.5, { fill: round(WOOD) }),
      ];
    };
    const band = (side: -1 | 1): Shape => path(`M${n2(cx + side * 74)} 16Q${n2(cx + side * 34)} ${n2((16 + pouch) / 2 + 6)} ${n2(cx + side * 14)} ${n2(pouch)}`, { stroke: '#ff7a59', sw: 3.5 });
    return [
      sky(f, '#1e1850', '#4a3a9a'),
      ...stars(f, 22, '#ffffff'),
      ...posts(-1), ...posts(1),
      band(-1), band(1),
      path(`M${n2(cx - 16)} ${n2(pouch - 4)}Q${n2(cx)} ${n2(pouch + 8)} ${n2(cx + 16)} ${n2(pouch - 4)}L${n2(cx + 14)} ${n2(pouch + 2)}Q${n2(cx)} ${n2(pouch + 12)} ${n2(cx - 14)} ${n2(pouch + 2)}Z`, { fill: { down: true, stops: ['#8a4a26', '#4a2410'] } }),
      // The flame and the rocket.
      path(`M${n2(cx - 7)} ${n2(ry)}Q${n2(cx)} ${n2(ry + 30 + 40 * fly)} ${n2(cx + 7)} ${n2(ry)}Z`, { fill: { down: true, stops: ['#fff6b0', '#ffb030', ['#ff5a2a', 1, 0]] }, o: off ? 1 : ready(f) ? 0.6 : 0 }),
      group([spaceship(cx, ry)], { t: ready(f) && !f.still ? move(Math.sin(f.v * 90) * 0.8, 0) : undefined }),
      ...range(4).map((i) => cloud(cx + (i - 1.5) * 44, e - 18 - (i % 2) * 10, 0.4 + smoke * 0.35, smoke, '#c8bfe8')),
      path(star(cx, 26, 4, 14 * hump(part(t, 0.4, 0.9)), 3), { fill: '#fff4c0' }),
    ];
  },
};
function spaceship(x: number, base: number): Shape {
  const y = base - 46;
  const red: Tone = ['#ff9a8a', '#ef3b3b', '#a01818'];
  return group([
    path(`M${x - 11} ${y + 32}L${x - 20} ${y + 46}L${x - 9} ${y + 42}Z`, { fill: lit(red) }),
    path(`M${x + 11} ${y + 32}L${x + 20} ${y + 46}L${x + 9} ${y + 42}Z`, { fill: lit(red) }),
    path(`M${x} ${y}C${x + 14} ${y + 10} ${x + 13} ${y + 34} ${x + 9} ${y + 44}H${x - 9}C${x - 13} ${y + 34} ${x - 14} ${y + 10} ${x} ${y}Z`, { fill: { stops: [['#ffffff', 0], ['#eef0f6', 0.4], ['#a9b0c4', 1]] } }),
    path(`M${x} ${y}C${x + 7} ${y + 5} ${x + 10} ${y + 10} ${x + 11.5} ${y + 14}H${x - 11.5}C${x - 10} ${y + 10} ${x - 7} ${y + 5} ${x} ${y}Z`, { fill: lit(red) }),
    circle(x, y + 24, 6, { fill: round(BRASS) }),
    circle(x, y + 24, 4.2, { fill: { radial: true, x: 0.35, y: 0.3, stops: ['#c8f0ff', '#3aa0e8', '#14508a'] } }),
    rect(x - 2, y + 40, 4, 8, 2, { fill: '#6a7080' }),
  ]);
}

/** A cloud with a face. Pulling makes it rain; let go and it splits in two, and a rainbow grows out of the halves. */
export const rainbow: PullLook = {
  ...base, sound: 'chime',
  stage: { fill: { angle: 80, stops: ['#e2fbff', '#bdf0f6', '#9fe3ee'] } },
  draw(f) {
    const cx = f.w / 2;
    const e = edge(f);
    const k = pulled(f);
    const t = time(f);
    const split = after(f, 0, 0.35);
    const rise = after(f, 0.25, 0.9);
    const cy = e * 0.42;
    const s = grow(f, 0.7);
    const bands = ['#ff5e5e', '#ff9f43', '#ffd93d', '#5ed27a', '#45b4ff', '#7b6cff'];
    const rcx = cx;
    const rcy = e - 6;
    const face = (x: number, y: number, sc: number, mood: number) => group([
      ...(mood > 0.5
        ? [-1, 1].map((d) => path(`M${n2(x + d * 7 * sc - 3 * sc)} ${n2(y)}q${n2(3 * sc)} ${n2(-3 * sc)} ${n2(6 * sc)} 0`, { stroke: '#3a4a66', sw: 1.6 }))
        : [-1, 1].map((d) => ellipse(x + d * 7 * sc, y, 1.8 * sc, 2.4 * sc, { fill: '#3a4a66' }))),
      path(`M${n2(x - 3 * sc)} ${n2(y + 5 * sc)}q${n2(3 * sc)} ${n2(3 * sc)} ${n2(6 * sc)} 0`, { stroke: '#3a4a66', sw: 1.4 }),
      circle(x - 12 * sc, y + 4 * sc, 2.6 * sc, { fill: '#ff8fa3', o: 0.6 }), circle(x + 12 * sc, y + 4 * sc, 2.6 * sc, { fill: '#ff8fa3', o: 0.6 }),
    ]);
    return [
      sky(f, '#8fdcf0', '#d8f7fb'),
      cloud(cx - 100, 20, 0.42, 0.8), cloud(cx + 104, 30, 0.36, 0.8),
      // The sun comes out.
      glow(cx + 92, 26, 50, '#fff3a0', rise),
      ...range(8).map((i) => line(...polar(cx + 92, 26, 18, i * 45 + t * 40), ...polar(cx + 92, 26, 24, i * 45 + t * 40), '#ffc93d', 2.5, { o: rise })),
      circle(cx + 92, 26, 13 * rise, { fill: round(GOLD) }),
      // Each side grows along the arc out of its cloud half, and they meet at the top. The clip hides the feet behind the clouds.
      group([-90, 90].flatMap((foot) => bands.map((c, i) => path(arc(rcx, rcy, 82 - i * 7.5, ...((foot < 0 ? [foot, foot * (1 - easeOut(rise)) + 0.5] : [foot * (1 - easeOut(rise)) - 0.5, foot]) as [number, number])), { stroke: c, sw: 7.6 }))),
        { clip: `M${-B} ${-B}H${f.w + B}V${n2(rcy - 8)}H${-B}Z`, o: rise > 0 ? 1 : 0 }),
      // Rain while pulling.
      ...range(10).map((i) => {
        const x = cx + (rand(i, 2) - 0.5) * 70 * s;
        const fall = (k * 2.4 + rand(i, 3)) % 1;
        const y = cy + 16 * s + fall * (e - cy - 16 * s);
        return line(x, y, x - 1.5, y + 7, '#4aa8e8', 2.2, { o: k > 0.15 && !gone(f) ? 0.85 : 0 });
      }),
      // The cloud and, once let go, its two halves.
      ...(split > 0
        ? [-1, 1].map((d) => {
          const x = lerp(cx + d * 16, rcx + d * 76, easeOut(split));
          const y = lerp(cy, rcy - 10, easeOut(split));
          return group([cloud(x, y, 0.62), face(x, y + 2, 0.7, 1)]);
        })
        : [cloud(cx, cy, s), face(cx, cy + 2 * s, s, ready(f) ? 1 : 0)]),
    ];
  },
};

/** A record on a platter, its tonearm parked to the side. Pulling swings the arm over; at the trigger the needle hovers
 *  above the outer groove; let go and it drops with a bounce, light runs round the grooves and the record plays. */
export const vinyl: PullLook = {
  ...base, sound: 'click',
  stage: { fill: { radial: true, x: 0.5, y: 0.3, r: 0.9, stops: ['#4a3470', '#2c1f4a', '#170f2c'] }, dark: true },
  draw(f) {
    const cx = f.w / 2;
    const k = pulled(f);
    const t = time(f);
    const off = gone(f);
    const play = after(f, 0.15, 0.35);
    const rx = cx - 12;
    const ry = 72;
    const r = 56;
    const spin = f.still ? 0 : (t * 260 + k * 40) % 360;
    const pivot: [number, number] = [cx + 70, 20];
    // 26° puts the needle over the outer groove (the arm is 92 long, pivoted 82 right of and 52 above the spindle).
    // After the refresh the arm swings home as the header closes.
    const angle = off ? lerp(26, 29, part(t, 0.3, 3)) * (f.still || f.t < 0.5 ? 1 : clamp(f.press * 1.6)) : lerp(0, 26, easeInOut(k));
    const land = part(t, 0, 0.35);
    const lift = off ? 12 * Math.abs(Math.cos(land * Math.PI * 1.5)) * (1 - land) ** 1.5 : 12 * part(k, 0.55, 1);
    const head = polar(pivot[0], pivot[1], 92, 180 + angle);
    const flash = off ? part(t, 0.12, 0.95) : 0;
    const bars = (x0: number, dir: number) => range(7).map((i) => {
      const hgt = 6 + play * (10 + 22 * Math.abs(Math.sin(f.t * (5 + i) + i * 1.3)));
      const x = x0 + dir * i * 7;
      return rect(x - 2, ry - hgt / 2, 4, hgt, 2, { fill: { down: true, stops: ['#ff7ad9', '#ff4f8b'] }, o: 0.35 + 0.65 * play });
    });
    return [
      sky(f, '#1c1336', '#3a2766'),
      ...bars(14, 1), ...bars(f.w - 14, -1),
      shade(rx, ry + r + 4, r * 0.9, 8, 0.5),
      circle(rx, ry, r + 6, { fill: brushed(['#5a5d6a', '#2c2e36', '#16171c'], 30) }),
      circle(rx, ry, r, { fill: { radial: true, stops: ['#2a2a30', '#111114', '#050507'] } }),
      ...range(9).map((i) => circle(rx, ry, r - 6 - i * 4.4, { stroke: '#2c2c34', sw: 0.8 })),
      // Fixed reflections: the light stays where it is while the record turns.
      path(`M${rx} ${ry}L${n2(polar(rx, ry, r, -60)[0])} ${n2(polar(rx, ry, r, -60)[1])}A${r} ${r} 0 0 1 ${n2(polar(rx, ry, r, -30)[0])} ${n2(polar(rx, ry, r, -30)[1])}Z`, { fill: '#ffffff', o: 0.12 }),
      path(`M${rx} ${ry}L${n2(polar(rx, ry, r, 120)[0])} ${n2(polar(rx, ry, r, 120)[1])}A${r} ${r} 0 0 1 ${n2(polar(rx, ry, r, 150)[0])} ${n2(polar(rx, ry, r, 150)[1])}Z`, { fill: '#ffffff', o: 0.08 }),
      group([
        circle(rx, ry, 17, { fill: round(['#ff8a7a', '#e8402e', '#9a1a10']) }),
        rect(rx - 10, ry - 9, 20, 3, 1.5, { fill: '#fff1e0', o: 0.85 }),
        circle(rx + 9, ry + 8, 2, { fill: '#fff1e0', o: 0.8 }),
      ], { t: turn(spin, rx, ry) }),
      circle(rx, ry, 2.5, { fill: round(STEEL) }),
      // Light runs round the grooves as the needle lands.
      group(range(3).map((i) => path(arc(rx, ry, r - 8 - i * 12, flash * 700 + i * 40, flash * 700 + i * 40 + 70), { stroke: i === 1 ? '#ffb3e6' : '#ffffff', sw: 2.2 })),
        { blur: 1.2, o: 0.9 * hump(flash) }),
      // The rest the arm is parked on, then the arm: its shadow stays on the record while the head hovers above it.
      rect(pivot[0] - 5, 108, 10, 14, 3, { fill: lit(['#6a6e7c', '#3a3e4a', '#1c1e26']) }),
      circle(pivot[0], pivot[1], 11, { fill: round(STEEL) }), circle(pivot[0], pivot[1], 5, { fill: '#3a3e4a' }),
      line(pivot[0] + 4, pivot[1] - 6, pivot[0] + 10, pivot[1] - 16, '#8a90a0', 6),
      group([line(pivot[0], pivot[1], head[0] + 3, head[1] + 3, '#000000', 4), rect(head[0] - 7, head[1] - 9, 14, 18, 3, { fill: '#000000', t: turn(angle, head[0], head[1]) })],
        { blur: 1.5 + lift * 0.2, o: 0.7 - lift * 0.02, t: move(2 + lift * 0.3, 2 + lift * 0.3) }),
      group([
        line(pivot[0], pivot[1], head[0], head[1], { stops: ['#ffffff', '#9aa2b4'] }, 4),
        rect(head[0] - 8, head[1] - 10, 16, 20, 3, { fill: lit(['#6a6e7c', '#2a2c34', '#121318']), stroke: '#9aa2b4', sw: 1, t: turn(angle, head[0], head[1]) }),
        circle(head[0], head[1], 1.8, { fill: '#ffffff', o: ready(f) ? 1 : 0.5 }),
      ], { t: move(0, -lift) }),
      glow(head[0], head[1] + 2, 16, '#ffffff', 0.6 * hump(part(t, 0.08, 0.3))),
      ...range(3).map((i) => {
        const p = (phase(f, 0.6) + i / 3) % 1;
        const x = rx + 56 + i * 10;
        return label(x + Math.sin(p * 6) * 6, ry - 10 - p * 50, 14, '♪', '#ffd0f0', { o: play * hump(p) });
      }),
    ];
  },
};

/** A pixel sprite: one square of `p` px for every letter of `map`, coloured by `colors`; '.' is empty. */
const pixels = (map: string[], colors: Record<string, string>, x: number, y: number, p: number): Shape[] =>
  map.flatMap((row, j) => [...row].flatMap((ch, i) => (ch === '.' ? [] : [rect(x + i * p, y + j * p, p + 0.4, p + 0.4, 0, { fill: colors[ch] })])));
const FROG = ['..EE....EE..', '.E##E..E##E.', '.E##E..E##E.', 'GGEEGGGGEEGG', 'GHGGGGGGGGDG', 'GMMMMMMMMMMG', 'GGLLLLLLLLDG', '.GLLLLLLLLD.', 'GD.D....D.DD'];
const COIN = ['.YYYY.', 'YYWYYO', 'YWYYYO', 'YYYYYO', 'YYYYOO', '.OOOO.'];
const PIX = { E: '#1f6b34', G: '#5ad16e', H: '#9cf0a0', D: '#3aa154', L: '#c8f5a8', M: '#7a1f2e', W: '#ffffff', P: '#141414', Y: '#ffd23a', O: '#c88a10', T: '#ff5a8a' };
/** A pixel frog on a lily pad eyes a gold coin. Pulling makes it crouch and look; let go and its tongue shoots out,
 *  snatches the coin and reels it in. The default. */
export const leap: PullLook = {
  ...base, sound: 'coin',
  stage: { fill: { angle: 80, stops: ['#e4fbe9', '#bff0cd', '#97e2b2'] } },
  draw(f) {
    const cx = f.w / 2;
    const e = edge(f);
    const k = pulled(f);
    const t = time(f);
    const off = gone(f);
    const p = Math.round(lerp(3.4, 5, k) * 2) / 2;
    const padTop = Math.round(e - 18);
    const fx = cx - 26;
    const top = padTop - 9 * p;
    const bob = f.still ? 0 : Math.round(Math.sin(f.t * 4) * 2);
    const coin: [number, number] = [cx + 70, Math.round(lerp(14, 40, k)) + (off ? 0 : bob)];
    const mouth: [number, number] = [fx + 2 * p, top + 5.5 * p];
    // The tongue: out to the coin, then back in with it.
    const out = off ? (t < 0.22 ? easeOut(part(t, 0.04, 0.22)) : 1 - easeInOut(part(t, 0.24, 0.42))) : ready(f) ? 0.08 : 0;
    const tip: [number, number] = [lerp(mouth[0], coin[0] + 3 * p, out), lerp(mouth[1], coin[1] + 3 * p, out)];
    const caught = off && t >= 0.22;
    const eaten = off && t >= 0.42;
    const coinAt: [number, number] = caught ? [tip[0] - 3 * p, tip[1] - 3 * p] : coin;
    const look = k > 0.45 || off ? 'WP' : 'PW';
    const frog = FROG.map((row) => row.replace(/##/g, look));
    const steps = Math.max(0, Math.round(Math.hypot(tip[0] - mouth[0], tip[1] - mouth[1]) / (p * 0.8)));
    const crouch = off ? 0 : k;
    const hop = off ? Math.round(hump(part(t, 0.42, 0.62)) * 8) : 0;
    const pond = (y: number, c: string, w: number) => rect(-B, y, f.w + 2 * B, w, 0, { fill: c });
    return [
      ...['#9be7ff', '#b2eefc', '#c9f4f8', '#ddf9f1', '#ecfcf2'].map((c, i) => pond(i ? i * 26 : -B, c, i ? 26 : B + 26)),
      ...[[cx - 104, 18], [cx + 30, 8], [cx + 96, 30]].flatMap(([x, y]) => pixels(['.WWW..', 'WWWWWW', '.WWWW.'], { W: '#ffffff' }, Math.round(x), y, 4)),
      // Reeds with cattails, in pixels.
      ...[[-112, 9], [-98, 12], [96, 11], [110, 8]].flatMap(([dx, n], i) => [
        rect(cx + dx, padTop - n * 4 + 6, 3, n * 4, 0, { fill: i % 2 ? '#2f8a58' : '#3aa66a' }),
        rect(cx + dx - 1, padTop - n * 4 - 4, 5, 10, 0, { fill: '#8a5228' }),
      ]),
      pond(padTop - 2, '#3fbfa0', H + B),
      ...range(9).map((i) => rect(Math.round(cx - 120 + i * 30 + ((phase(f, 8) | 0) % 6)), padTop + 6 + (i % 2) * 8, 10, 2, 0, { fill: '#8de8cf' })),
      pond(padTop + 24, '#2fa58c', H + B),
      // The lily pad, a notch cut out of it, and a pink flower.
      ...pixels(['..PPPPPPPPPP..', 'PPPPPPPPPPPPPP', '.PPPPPPPPPPPP.', '...PPPPPPPP...'], { P: '#2e9e52' }, Math.round(fx - 7 * p), padTop - p * 0.5, p),
      rect(fx - 5 * p, padTop - p * 0.5, 10 * p, p * 0.6, 0, { fill: '#6fdc84' }),
      ...pixels(['.K.K.', 'KKKKK', '.KYK.'], { K: '#ff8fb8', Y: '#ffd23a' }, Math.round(cx + 52), padTop + 8, 3),
      ...pixels(['.PPPP.', 'PPPPPP'], { P: '#2e9e52' }, Math.round(cx - 90), padTop + 10, 4),
      group(pixels(frog, PIX, fx - 6 * p, top, p), { t: `${move(0, -hop)} ${scaleAt(fx, padTop, 1 + crouch * 0.1, 1 - crouch * 0.16)}` }),
      // The tongue, square by square, and its round tip.
      ...range(steps).map((i) => rect(lerp(mouth[0], tip[0], i / Math.max(1, steps)) - p / 2, lerp(mouth[1], tip[1], i / Math.max(1, steps)) - p / 2 - hop, p, p, 0, { fill: PIX.T })),
      ...(out > 0 ? [rect(tip[0] - p, tip[1] - p - hop, p * 2, p * 2, p * 0.4, { fill: '#ff86a8' })] : []),
      glow(coin[0] + 3 * p, coin[1] + 3 * p, 34, '#ffe066', !off ? (ready(f) ? 0.7 : 0.25 * k) : 0),
      group(pixels(COIN, PIX, coinAt[0], coinAt[1], p), { o: eaten ? 0 : 1, t: off ? undefined : scaleAt(coin[0] + 3 * p, coin[1], Math.abs(Math.cos(phase(f, 3))) * 0.3 + 0.7, 1) }),
      ...rays(coin[0] + 3 * p, coin[1] + 3 * p, 12, part(t, 0.2, 0.45), '#ffd23a', 8, 3),
      label(fx, top - 8 - 16 * part(t, 0.42, 1), 16, '+1', '#c26a04', { face: 'mono', o: hump(part(t, 0.42, 1.2)) }),
    ];
  },
};

/** A retro paper card hangs from a clip. Pulling stretches it and winds an ink arrow round; let go, it springs back
 *  wobbling and a red stamp thumps a tick onto it. */
export const paper: PullLook = {
  ...base, sound: 'thud',
  stage: { fill: { angle: 80, stops: ['#fbefd2', '#f2dcae'] }, draw: (w, h) => dotGrid(w, h, 14, 1.1, '#c9a873', 0.35) },
  draw(f) {
    const cx = f.w / 2;
    const e = edge(f);
    const k = pulled(f);
    const t = time(f);
    const off = gone(f);
    const ink = '#3b2416';
    const wob = off && !f.still ? Math.sin(t * 16) * 8 * Math.exp(-t * 5) : 0;
    const top = 8;
    const bottom = e - 12 + wob;
    const bow = k * 10 + wob * 0.6;
    const w = 150;
    const ay = lerp(top, bottom, 0.6);
    const ar = lerp(9, 20, k);
    const stamp = after(f, 0.25, 0.42);
    const turnTo = off ? k * 320 + easeOut(part(t, 0, 0.3)) * 400 : k * 320;
    const card = `M${n2(cx - w / 2)} ${top}H${n2(cx + w / 2)}V${n2(bottom)}Q${n2(cx)} ${n2(bottom + bow)} ${n2(cx - w / 2)} ${n2(bottom)}Z`;
    return [
      sky(f, '#f7e9c8', '#efd8a8'),
      path(card, { fill: ink, t: move(5, 5) }),
      path(card, { fill: { down: true, stops: ['#fffaf0', '#f8ecd2'] }, stroke: ink, sw: 2.5 }),
      rect(cx - w / 2, top, w, 18, 0, { fill: '#2f6b6e', stroke: ink, sw: 2.5 }),
      ...[0, 1, 2].map((i) => circle(cx - w / 2 + 12 + i * 7, top + 9, 2, { fill: '#f2c14e' })),
      rect(cx + 18, top + 5, 46, 8, 4, { fill: '#d8432e' }),
      ...range(3).map((i) => line(cx - w / 2 + 14, ay + 18 + i * 9, cx + w / 2 - 14 - i * 18, ay + 18 + i * 9, '#d9c39a', 2, { o: clamp((bottom - (ay + 22 + i * 9)) / 10) })),
      // The ink arrow winds round, then the stamp lands.
      group([
        path(arc(cx, ay, ar, 20, 20 + lerp(60, 300, k)), { stroke: ready(f) ? '#d8432e' : ink, sw: 3 }),
        path(`M${n2(polar(cx, ay, ar, 20 + lerp(60, 300, k))[0])} ${n2(polar(cx, ay, ar, 20 + lerp(60, 300, k))[1])}m-5 -3l5 3l-1 6`, { stroke: ready(f) ? '#d8432e' : ink, sw: 3 }),
      ], { t: turn(turnTo, cx, ay), o: 1 - stamp }),
      group([
        circle(cx, ay, 22, { stroke: '#d8432e', sw: 3.5 }), circle(cx, ay, 17, { stroke: '#d8432e', sw: 1.2 }),
        tick(cx, ay, 20, '#d8432e', part(stamp, 0.4, 1)),
        ...range(6).map((i) => circle(...polar(cx, ay, 28 + rand(i, 3) * 6, i * 60 + 20), 1.6, { fill: '#d8432e' })),
      ], { t: `${turn(-14, cx, ay)} ${scaleAt(cx, ay, lerp(1.8, 1, easeOut(stamp)))}`, o: stamp }),
      // The clip that holds it.
      rect(cx - 16, -B, 32, B + 14, 5, { fill: brushed(STEEL, 0), stroke: ink, sw: 2 }),
      circle(cx, 4, 3, { fill: ink }),
    ];
  },
};

/** A fishing float on a lake. Pulling pushes it under; let go and buoyancy pops it out of the water with a splash. */
export const buoy: PullLook = {
  ...base, sound: 'drop',
  stage: { fill: { angle: 80, stops: ['#ffe7c4', '#c9e6f2', '#8cc7e6'] } },
  draw(f) {
    const cx = f.w / 2;
    const e = edge(f);
    const k = pulled(f);
    const t = time(f);
    const off = gone(f);
    const surface = 42;
    const deep = lerp(surface, e - 34, k);
    let y = deep;
    if (off) y = t < 0.12 ? lerp(e - 34, surface, t / 0.12) : surface - 32 * hump(part(t, 0.12, 0.66)) + (f.still ? 0 : Math.sin(t * 6) * 3 * Math.exp(-(t - 0.66) * 1.5) * (t > 0.66 ? 1 : 0));
    const ph = phase(f, 2);
    const dip = off ? 0 : k * 6;
    const floatR = 17;
    const bed = Math.max(e - 12, surface + 80);
    const red: Tone = ['#ff9a8a', '#ee3b30', '#a51a14'];
    const body = group([
      line(cx, y - floatR - 16, cx, y - floatR, '#2a2a30', 2.5), circle(cx, y - floatR - 17, 2.5, { fill: '#ffd23a' }),
      path(`M${n2(cx - floatR)} ${n2(y)}a${floatR} ${floatR} 0 0 1 ${floatR * 2} 0Z`, { fill: round(red) }),
      path(`M${n2(cx - floatR)} ${n2(y)}a${floatR} ${floatR} 0 0 0 ${floatR * 2} 0Z`, { fill: round(['#ffffff', '#f2f2f2', '#b8bcc6']) }),
      rect(cx - floatR, y - 1.5, floatR * 2, 3, 1.5, { fill: '#2a2a30' }),
      ellipse(cx - 5, y - 8, 4, 2.4, { fill: '#ffffff', o: 0.75 }),
    ]);
    return [
      sky(f, '#ffc89a', '#ffe9c8'),
      circle(cx + 80, 18, 12, { fill: '#fff4d6', o: 0.9 }),
      line(cx, y + floatR, cx, H + B, '#ffffff', 1, { o: 0.5 }),
      body,
      // The water in front: the float shows through it, tinted.
      path(`M${-B} ${surface}Q${n2(cx - 30)} ${surface} ${n2(cx - 18)} ${n2(surface + dip)}T${n2(cx + 18)} ${n2(surface + dip)}Q${n2(cx + 30)} ${surface} ${f.w + B} ${surface}V${H + B}H${-B}Z`,
        { fill: { down: true, stops: [['#4fb3e8', 0], ['#1d6fb8', 0.45], ['#0c3a78', 1]] }, o: 0.82 }),
      ...sea(f, surface, 1.4, ph, ['#6cc6f0', '#4fb3e8'], 3, 0.8).slice(1),
      ...range(6).map((i) => {
        const by = lerp(y, surface, ((k * 2 + rand(i, 2)) % 1));
        return circle(cx + (rand(i, 3) - 0.5) * 22, by, 1.6 + rand(i, 4) * 1.6, { stroke: '#ffffff', sw: 1, o: k > 0.1 && !off ? 0.7 : 0 });
      }),
      // The lake bed: sand and weed, seen once the header is open (it never rises above the water).
      path(`M${-B} ${n2(bed + 2)}Q${n2(cx - 40)} ${n2(bed - 8)} ${n2(cx + 10)} ${n2(bed)}T${f.w + B} ${n2(bed - 2)}V${H + B}H${-B}Z`, { fill: { down: true, stops: ['#d9b77a', '#a57d45'] } }),
      ...[-96, -80, 70, 88, 100].map((dx, i) => path(`M${n2(cx + dx)} ${n2(bed)}q${n2(-8 + Math.sin(phase(f, 1.5) + i) * 4)} -16 0 -30q${n2(8)} -12 0 -24`, { stroke: i % 2 ? '#2f8f5a' : '#3fae6e', sw: 4, o: 0.9 })),
      group([fishShape(0, 0, 0.6, '#ffb347')], { t: `${move(cx - 70 + ((phase(f, 14) % (f.w + 80))), bed - 32)}`, o: 0.85 }),
      ...splash(cx, surface, part(t, 0.1, 0.55), '#e6f6ff', 10, 40),
      ellipse(cx, surface, lerp(10, 70, part(t, 0.6, 1.4)), lerp(2, 8, part(t, 0.6, 1.4)), { stroke: '#ffffff', sw: 1.5, o: off ? 0.7 * (1 - part(t, 0.6, 1.4)) : 0 }),
      glow(cx, y, 40, '#ffffff', ready(f) ? 0.35 : 0),
    ];
  },
};

/** A horseshoe magnet on a string. Pulling lowers it over a heap of paper clips, which stand up to meet it; let go and it
 *  springs up with a chain of clips swinging from it. */
export const magnet: PullLook = {
  ...base, sound: 'clunk',
  stage: { fill: { angle: 80, stops: ['#eef1f6', '#d8dee8', '#c2cada'] } },
  draw(f) {
    const cx = f.w / 2;
    const e = edge(f);
    const k = pulled(f);
    const t = time(f);
    const off = gone(f);
    const bench = Math.max(e - 16, 120);
    const my = off ? lerp(bench - 40, e * 0.42, easeBack(part(t, 0, 0.45))) : lerp(40, bench - 40, k);
    const swing = off && !f.still ? Math.sin(t * 6) * 14 * Math.exp(-t * 1.4) : 0;
    const lift = k * k;
    const clip = (x: number, y: number, deg: number): Shape => group([
      path(`M${n2(x - 9)} ${n2(y - 2.5)}h15a2.5 2.5 0 0 1 0 5h-15a2 2 0 0 1 0 -4h12`, { stroke: { stops: [STEEL[2], STEEL[0], STEEL[1]] }, sw: 1.6 }),
    ], { t: turn(deg, x, y) });
    const chain = off ? range(3).map((i) => clip(cx - 12 + 3 * Math.sin(i), my + 27 + i * 16, 90)) : [];
    return [
      sky(f, '#e6ebf3', '#f7f9fc'),
      // Field lines, stronger as the magnet comes near.
      ...range(3).map((i) => path(`M${n2(cx - 12)} ${n2(my + 14)}C${n2(cx - 40 - i * 14)} ${n2(my + 30 + i * 12)} ${n2(cx + 40 + i * 14)} ${n2(my + 30 + i * 12)} ${n2(cx + 12)} ${n2(my + 14)}`, { stroke: '#7b6cff', sw: 1.2, dash: '3 4', dashOffset: -phase(f, 10), o: off ? 0 : lift * 0.6 })),
      ...slab(cx - 100, bench, 200, 14, 4, WOOD, 6),
      ...range(4).map((i) => line(cx - 92 + i * 50, bench + 4, cx - 70 + i * 50, bench + 4, WOOD[0], 1, { o: 0.6 })),
      ...range(6).map((i) => {
        const x = cx - 36 + i * 14 + (rand(i, 2) - 0.5) * 6;
        const stand = clamp(lift * 1.3 - Math.abs(i - 2.5) * 0.12);
        // The middle three ride up on the magnet.
        return off && i >= 2 && i <= 4 ? group([]) : clip(x, bench - 3 - stand * 6, lerp((rand(i, 3) - 0.5) * 30, 90, stand));
      }),
      line(cx, -B, cx, my - 18, '#4a4f5c', 1.5),
      group([
        path(`M${cx - 12} ${n2(my + 12)}V${n2(my)}a12 12 0 0 1 24 0V${n2(my + 12)}`, { stroke: lit(RED), sw: 11 }),
        path(`M${cx - 12} ${n2(my + 12)}V${n2(my)}a12 12 0 0 1 24 0V${n2(my + 12)}`, { stroke: '#ffffff', sw: 2, o: 0.35, t: move(-2.5, -1) }),
        rect(cx - 17.5, my + 11, 11, 7, 1.5, { fill: brushed(STEEL, 0) }), rect(cx + 6.5, my + 11, 11, 7, 1.5, { fill: brushed(STEEL, 0) }),
        ...chain,
      ], { t: `${turn(swing, cx, my - 18)} ${scaleAt(cx, my, 1.35)}` }),
      ...rays(cx, my + 20, 12, part(t, 0, 0.35), '#7b6cff', 8, 2),
      glow(cx, my + 16, 36, '#b3a8ff', ready(f) ? 0.6 : 0),
    ];
  },
};

/** A burette over a flask. Pulling swells a drop at the tip; let go, it falls, and the solution blooms pink from where it
 *  lands. */
export const titrate: PullLook = {
  ...base, sound: 'drop',
  stage: { fill: { angle: 80, stops: ['#f4f8fd', '#dfe9f5', '#cbdaec'] } },
  draw(f) {
    const cx = f.w / 2;
    const e = edge(f);
    const k = pulled(f);
    const t = time(f);
    const off = gone(f);
    const s = grow(f, 0.6);
    const bottom = e - 8;
    const p = (a: number, b: number) => `${n2(cx + a * s)} ${n2(bottom + b * s)}`;
    const mouth = bottom - 76 * s;
    const level = bottom - 28 * s;
    const tipY = mouth + 6 * s;
    const fall = off ? part(t, 0, 0.22) : 0;
    const dropR = off ? 3.5 : lerp(1.5, 4.5, k);
    const dropY = lerp(tipY + dropR, level, fall * fall);
    const pink = after(f, 0.2, 0.75);
    const flask = `M${p(-9, -76)}V${p(-9, -54).split(' ')[1]}L${p(-36, -6)}Q${p(-38, 0)} ${p(-30, 0)}L${p(30, 0)}Q${p(38, 0)} ${p(36, -6)}L${p(9, -54)}V${p(9, -76).split(' ')[1]}Z`;
    const liquid = `M${p(-26, -28)}L${p(-36, -6)}Q${p(-38, 0)} ${p(-30, 0)}L${p(30, 0)}Q${p(38, 0)} ${p(36, -6)}L${p(26, -28)}Z`;
    return [
      sky(f, '#e4edf7', '#f7fbff'),
      ...range(12).map((i) => line(-B + i * 36, -B, -B + i * 36, H + B, '#c8d6e8', 1, { o: 0.5 })),
      shade(cx, bottom + 1, 44 * s, 5 * s, 0.3, '#2a3a5a'),
      // The flask: glass, then the solution inside it.
      path(liquid, { fill: { down: true, stops: ['#eaf3ff', '#cfe2f7'] } }),
      group([path(liquid, { fill: { down: true, stops: ['#ff7cc0', '#e0328a'] } })], { o: pink }),
      circle(cx, level + 6 * s, lerp(0, 40, part(t, 0.2, 0.5)) * s, { fill: { radial: true, stops: [['#ff4fa3', 0, 0.9], ['#ff4fa3', 1, 0]] }, o: off ? 1 - pink : 0 }),
      path(flask, { fill: { angle: 0, stops: [['#ffffff', 0, 0.55], ['#ffffff', 0.4, 0.08], ['#ffffff', 1, 0.3]] }, stroke: '#9fb4cc', sw: 1.6 }),
      shine(`M${p(-24, -26)}L${p(-30, -8)}L${p(-26, -8)}L${p(-20, -26)}Z`, 0.8),
      path(`M${p(-12, -76)}L${p(12, -76)}`, { stroke: '#9fb4cc', sw: 3 }),
      // The burette: a graduated glass tube with a stopcock.
      rect(cx - 6, -B, 12, tipY - 18 + B, 3, { fill: { stops: [['#ffffff', 0, 0.9], ['#dbe8f5', 0.5, 0.6], ['#b8cbe0', 1, 0.9]] }, stroke: '#9fb4cc', sw: 1.2 }),
      rect(cx - 4, -B, 8, tipY - 22 + B, 2, { fill: '#d6e6fa' }),
      ...range(8).map((i) => line(cx - 6, tipY - 26 - i * 8, cx - 1, tipY - 26 - i * 8, '#6a809a', 1)),
      rect(cx - 12, tipY - 16, 24, 6, 3, { fill: lit(['#6a7282', '#3a404c', '#1c2028']) }),
      path(`M${cx - 3} ${n2(tipY - 10)}L${cx - 1} ${n2(tipY)}H${cx + 1}L${cx + 3} ${n2(tipY - 10)}Z`, { fill: '#c8d8ea', stroke: '#9fb4cc', sw: 1 }),
      circle(cx, dropY, dropR, { fill: { radial: true, x: 0.35, y: 0.3, stops: ['#ffffff', '#cfe4ff', '#8fb6e8'] }, o: fall < 1 ? 1 : 0 }),
      ripple(cx, level, 3, 22 * s, part(t, 0.22, 0.6), '#ffffff', 2),
      glow(cx, level, 60, '#ff7cc0', 0.5 * pink),
    ];
  },
};

/** A glass prism in the dark. Pulling brightens the beam that enters it; let go and the spectrum fans out wide. */
export const prism: PullLook = {
  ...base, sound: 'chime',
  stage: { fill: { radial: true, x: 0.5, y: 0.35, r: 0.9, stops: ['#2a2d4e', '#171a33', '#0b0c1c'] }, dark: true },
  draw(f) {
    const cx = f.w / 2;
    const e = edge(f);
    const k = pulled(f);
    const t = time(f);
    const fan = Math.max(ready(f) ? 0.25 : k * 0.15, easeBack(after(f, 0, 0.5)));
    const py = e * 0.5 + 2;
    const sz = lerp(22, 42, k);
    const a: [number, number] = [cx, py - sz];
    const b: [number, number] = [cx - sz * 0.9, py + sz * 0.6];
    const c: [number, number] = [cx + sz * 0.9, py + sz * 0.6];
    const inPt: [number, number] = [lerp(a[0], b[0], 0.55), lerp(a[1], b[1], 0.55)];
    const outPt: [number, number] = [lerp(a[0], c[0], 0.6), lerp(a[1], c[1], 0.6)];
    const colours = ['#ff4b4b', '#ff9a2e', '#ffe23a', '#4ade80', '#38bdf8', '#7c5cff'];
    const far = f.w + B;
    const spread = lerp(6, 64, fan);
    return [
      sky(f, '#0d0e20', '#22254a'),
      ...stars(f, 12, '#8088c0'),
      rect(cx - 20, py + sz * 0.6, 40, 8, 3, { fill: lit(['#4a4e68', '#2a2d42', '#14152a']) }),
      shade(cx, py + sz * 0.6 + 10, 40, 4, 0.5),
      path(`M${-B} ${n2(inPt[1] + 14)}L${n2(inPt[0])} ${n2(inPt[1] - 1.5)}L${n2(inPt[0])} ${n2(inPt[1] + 1.5)}L${-B} ${n2(inPt[1] + 18)}Z`, { fill: '#ffffff', o: 0.25 + 0.75 * k }),
      glow(inPt[0], inPt[1], 22, '#ffffff', k),
      ...colours.map((col, i) => {
        const y0 = outPt[1] + (i - 2.5) * 0.8;
        const y1 = outPt[1] + 6 + (i - 2.5) * spread * 0.28 + spread * 0.5;
        const y2 = y1 + spread * 0.28;
        return path(`M${n2(outPt[0])} ${n2(y0)}L${n2(far)} ${n2(y1)}L${n2(far)} ${n2(y2)}Z`, { fill: { stops: [[col, 0, 0.95], [col, 1, 0.5]] }, o: clamp(0.15 + fan) });
      }),
      path(poly([a, b, c]), { fill: { angle: 120, stops: [['#ffffff', 0, 0.45], ['#9fd8ff', 0.5, 0.15], ['#ffffff', 1, 0.3]] }, stroke: { angle: 60, stops: [['#ffffff', 0, 1], ['#bfe6ff', 1, 0.4]] }, sw: 1.8 }),
      line(a[0] - 2, a[1] + 6, lerp(a[0], b[0], 0.7), lerp(a[1], b[1], 0.7), '#ffffff', 2, { o: 0.7 }),
      ...range(5).map((i) => path(star(far - 30 - rand(i, 2) * 60, outPt[1] + (rand(i, 3) - 0.2) * spread, 4, 5 * hump(part(t, 0.3 + i * 0.08, 0.8 + i * 0.08)), 1.2), { fill: '#ffffff' })),
    ];
  },
};

/** A beaker on a magnetic stirrer. Pulling spins the stir bar and digs a vortex; let go and dye swirls through the
 *  water while it spins. */
export const stirrer: PullLook = {
  ...base, sound: 'spring',
  stage: { fill: { angle: 80, stops: ['#eef6f4', '#d4ebe6', '#bfe0d9'] } },
  draw(f) {
    const cx = f.w / 2;
    const e = edge(f);
    const k = pulled(f);
    const t = time(f);
    const off = gone(f);
    const s = grow(f, 0.6);
    const plate = e - 6;
    const bTop = plate - 16 * s - 72 * s;
    const bBot = plate - 16 * s;
    const bw = 38 * s;
    const speed = off ? Math.max(f.press, 0.2) : k;
    const ang = f.still ? 0.6 : f.t * 18 + k * 10;
    const vortex = (4 + 14 * speed) * s;
    const top = bTop + 14 * s;
    const dye = after(f, 0, 0.7);
    const water: Paint = { down: true, stops: ['#d8f2ff', '#a8dcf5'] };
    const surface = `M${n2(cx - bw + 2)} ${n2(top)}C${n2(cx - bw * 0.4)} ${n2(top)} ${n2(cx - 5 * s)} ${n2(top + vortex)} ${n2(cx)} ${n2(top + vortex)}C${n2(cx + 5 * s)} ${n2(top + vortex)} ${n2(cx + bw * 0.4)} ${n2(top)} ${n2(cx + bw - 2)} ${n2(top)}`;
    const body = `${surface}V${n2(bBot - 3)}H${n2(cx - bw + 2)}Z`;
    return [
      sky(f, '#dff0ec', '#f6fbfa'),
      // The stirrer plate.
      ...slab(cx - 58 * s, plate - 16 * s, 116 * s, 16 * s, 4 * s, STEEL, 4 * s),
      circle(cx + 40 * s, plate - 8 * s, 4 * s, { fill: round(INKISH) }),
      circle(cx - 42 * s, plate - 8 * s, 2.2 * s, { fill: off || k > 0.05 ? '#3ee08a' : '#6a7282' }),
      // The water, the dye in it and the bar.
      path(body, { fill: water }),
      group([path(body, { fill: { down: true, stops: ['#b07cff', '#6a3ad8'] } })], { o: dye * 0.85 }),
      ...range(3).map((i) => path(`M${n2(cx - bw * (0.8 - i * 0.2))} ${n2(lerp(top + 8 * s, bBot - 10 * s, i / 3))}q${n2(bw * (0.8 - i * 0.2))} ${n2(8 * s)} ${n2(bw * 2 * (0.8 - i * 0.2))} 0`, { stroke: '#ffffff', sw: 1.4, o: speed * 0.5, dash: '6 6', dashOffset: -ang * 6 })),
      group([path(`M${n2(cx - 14 * s)} ${n2(top + 6 * s)}q${n2(14 * s)} ${n2(26 * s)} ${n2(28 * s)} ${n2(40 * s)}`, { stroke: '#d6a8ff', sw: 3 * s, o: 0.8 })], { t: turn(ang * 20, cx, (top + bBot) / 2), o: off ? (1 - dye) * after(f, 0, 0.2) : 0 }),
      ellipse(cx, bBot - 6 * s, 14 * s * Math.abs(Math.cos(ang)) + 4 * s, 3.5 * s, { fill: { down: true, stops: ['#ffffff', '#c8ccd6'] }, stroke: '#9aa0ae', sw: 0.8 }),
      path(surface, { stroke: '#ffffff', sw: 1.6, o: 0.9 }),
      // The beaker glass, with its lip and marks.
      path(`M${n2(cx - bw)} ${n2(bTop)}V${n2(bBot - 4 * s)}Q${n2(cx - bw)} ${n2(bBot)} ${n2(cx - bw + 4 * s)} ${n2(bBot)}H${n2(cx + bw - 4 * s)}Q${n2(cx + bw)} ${n2(bBot)} ${n2(cx + bw)} ${n2(bBot - 4 * s)}V${n2(bTop)}`,
        { fill: { angle: 0, stops: [['#ffffff', 0, 0.4], ['#ffffff', 0.4, 0.05], ['#ffffff', 1, 0.25]] }, stroke: '#9ab8b0', sw: 1.8 }),
      path(`M${n2(cx - bw - 4 * s)} ${n2(bTop)}H${n2(cx + bw)}`, { stroke: '#9ab8b0', sw: 2.4 }),
      ...range(3).map((i) => line(cx + bw - 12 * s, bTop + 22 * s + i * 12 * s, cx + bw - 4 * s, bTop + 22 * s + i * 12 * s, '#7a9890', 1.2)),
      shine(`M${n2(cx - bw + 5 * s)} ${n2(bTop + 6 * s)}h${n2(5 * s)}V${n2(bBot - 8 * s)}h${n2(-5 * s)}Z`, 0.7),
      ...range(5).map((i) => {
        const p = (phase(f, 1.2) + rand(i, 2)) % 1;
        return circle(cx + (rand(i, 3) - 0.5) * bw * 1.4, lerp(bBot - 8 * s, top + 4, p), (1.2 + rand(i, 4)) * s, { stroke: '#ffffff', sw: 0.8, o: speed * hump(p) });
      }),
    ];
  },
};
const INKISH: Tone = ['#5a606e', '#2c3038', '#121418'];

/** A unit circle on graph paper. Pulling turns its radius to the top and starts the curve; let go and it spins on, rolling
 *  a sine wave out across the page. */
export const sine: PullLook = {
  ...base, sound: 'chime',
  stage: { fill: { angle: 80, stops: ['#fbfcff', '#e6ecfb', '#cfdaf4'] } },
  draw(f) {
    const e = edge(f);
    const k = pulled(f);
    const t = time(f);
    const off = gone(f);
    const cy = e * 0.5 + 1;
    const r = lerp(19, 46, k);
    const cx = Math.max(r + 22, f.w * 0.22);
    const x0 = cx + r + lerp(12, 22, k);
    const end = f.w + B;
    // The angle in radians: a quarter turn at the trigger, then one turn every 1.4 s.
    const a = (Math.PI / 2) * k + (f.still ? 0 : t * 4.5);
    const px = cx + r * Math.cos(a);
    const py = cy - r * Math.sin(a);
    const wave = lerp(70, 96, k);
    // The curve leaves the circle at x0 and runs right: what the angle was, that far back.
    const out = off ? lerp(wave / 4, end - x0, easeOut(part(t, 0, 0.7))) : Math.max(1, (a / (2 * Math.PI)) * wave);
    const pts = range(Math.ceil(out / 4) + 1).map((i): [number, number] => {
      const x = Math.min(out, i * 4);
      return [x0 + x, cy - r * Math.sin(a - (x / wave) * 2 * Math.PI)];
    });
    const curve = poly(pts, false);
    const hot = after(f, 0, 0.5);
    const violet: Tone = ['#b7a2ff', '#6a4bf0', '#3a1fae'];
    const orange: Tone = ['#ffd09a', '#ff8a1f', '#c04e00'];
    const grid = 14;
    const lines = (every: number) => [
      ...range(Math.ceil((f.w + 2 * B) / (grid * every))).map((i) => `M${n2(cx - Math.ceil((cx + B) / (grid * every)) * grid * every + i * grid * every)} ${-B}V${H + B}`),
      ...range(Math.ceil((H + 2 * B) / (grid * every)) + 2).map((i) => `M${-B} ${n2(cy + (i - 6) * grid * every)}H${end}`),
    ].join('');
    return [
      sky(f, '#fafbff', '#e8eefc'),
      path(lines(1), { stroke: '#c3d0ee', sw: 0.7, o: 0.6 }),
      path(lines(5), { stroke: '#9fb2e0', sw: 1, o: 0.6 }),
      // The axes: along the middle, and up where the curve starts.
      line(-B, cy, end, cy, '#5b6a94', 1.6),
      line(x0, cy - r - 9, x0, cy + r + 9, '#5b6a94', 1.6),
      ...range(Math.ceil((end - x0) / (wave / 2))).slice(1).map((i) => line(x0 + (i * wave) / 2, cy - 3.5, x0 + (i * wave) / 2, cy + 3.5, '#5b6a94', 1.6)),
      // The circle, the angle swept so far and the height that the curve copies.
      circle(cx, cy, r, { fill: { radial: true, x: 0.35, y: 0.3, r: 0.8, stops: [['#ffffff', 0, 0.95], ['#dcd4ff', 1, 0.75]] } }),
      path(`M${n2(cx)} ${n2(cy)}L${n2(cx + r * 0.42)} ${n2(cy)}${range(13).map((i) => { const b = ((a % (2 * Math.PI)) * i) / 12; return `L${n2(cx + r * 0.42 * Math.cos(b))} ${n2(cy - r * 0.42 * Math.sin(b))}`; }).join('')}Z`, { fill: '#ffb14a', o: 0.55 }),
      line(px, cy, px, py, '#ff8a1f', 2, { dash: '3 5', o: 0.9 }),
      circle(cx, cy, r, { stroke: { angle: 60, stops: [violet[0], violet[1], violet[2]] }, sw: lerp(3, 5, k) }),
      line(cx, cy, px, py, violet[2], lerp(2.4, 3.6, k)),
      circle(cx, cy, lerp(2.4, 3.6, k), { fill: violet[2] }),
      line(px, py, x0, py, '#ff8a1f', 1.6, { dash: '3 5', o: 0.35 + 0.65 * k }),
      // The curve, with its light and the area under it.
      path(`${curve}L${n2(x0 + out)} ${n2(cy)}L${n2(x0)} ${n2(cy)}Z`, { fill: '#6a4bf0', o: 0.1 + 0.06 * hot }),
      path(curve, { stroke: '#6a4bf0', sw: lerp(7, 13, k), o: 0.14 + 0.12 * hot }),
      path(curve, { stroke: { stops: [violet[1], '#3b82ff', '#19b8e6'] }, sw: lerp(3, 5, k) }),
      glow(px, py, 24, '#ff8a1f', 0.3 * k + (ready(f) ? 0.4 : 0) + 0.2 * hot),
      ...ball(px, py, lerp(4, 7, k), orange),
      ...ball(x0, py, lerp(3.4, 5.6, k), orange),
      ripple(px, py, 6, 40, part(t, 0, 0.5), '#ff8a1f', 3),
    ];
  },
};

/** A cell under the microscope, its chromosomes lined up. Pulling stretches it while the spindle draws the two sets apart;
 *  let go and it pinches in two, each half with a nucleus of its own. */
export const mitosis: PullLook = {
  ...base, sound: 'pop',
  stage: { fill: { radial: true, x: 0.5, y: 0.4, r: 0.9, stops: ['#f2fff4', '#cdf0d6', '#9bd8b0'] } },
  draw(f) {
    const cx = f.w / 2;
    const e = edge(f);
    const k = pulled(f);
    const t = time(f);
    const off = gone(f);
    const cy = e * 0.5 + 1;
    const split = off ? easeBack(part(t, 0, 0.45)) : 0;
    const wob = off && !f.still ? Math.sin(t * 7) * 0.05 * Math.exp(-part(t, 0.3, 3) * 1.2) : 0;
    const R = lerp(lerp(23, 47, k), 41, clamp(split));
    // Half the distance between the two halves' middles.
    const d = lerp(k * R * 0.62, R + 13, split);
    // The waist between them: full while round, then thinner until it lets go.
    const w = R * lerp(1, 0.66, k) * (1 - part(t, 0.02, 0.24));
    const joined = !off || part(t, 0.02, 0.24) < 1;
    const s = R / 47;
    const skin = (grow: number) => {
      const q = R + grow;
      if (d < 1) return `M${n2(cx - q)} ${n2(cy)}a${n2(q)} ${n2(q)} 0 1 0 ${n2(2 * q)} 0a${n2(q)} ${n2(q)} 0 1 0 ${n2(-2 * q)} 0Z`;
      const h = w + grow;
      return `M${n2(cx - d)} ${n2(cy - q)}C${n2(cx - d * 0.35)} ${n2(cy - q)} ${n2(cx - d * 0.45)} ${n2(cy - h)} ${n2(cx)} ${n2(cy - h)}S${n2(cx + d * 0.35)} ${n2(cy - q)} ${n2(cx + d)} ${n2(cy - q)}`
        + `A${n2(q)} ${n2(q)} 0 0 1 ${n2(cx + d)} ${n2(cy + q)}C${n2(cx + d * 0.35)} ${n2(cy + q)} ${n2(cx + d * 0.45)} ${n2(cy + h)} ${n2(cx)} ${n2(cy + h)}S${n2(cx - d * 0.35)} ${n2(cy + q)} ${n2(cx - d)} ${n2(cy + q)}A${n2(q)} ${n2(q)} 0 0 1 ${n2(cx - d)} ${n2(cy - q)}Z`;
    };
    const jelly = (): Paint => ({ down: true, stops: ['#c9f7d2', '#7fe0a0', '#3fbf7c'] });
    const nucleus = after(f, 0.3, 0.65);
    const apart = off ? d : k * R * 0.95;
    const loose = 1 - nucleus;
    const poles = off ? d + R * 0.35 : R * 0.72 + d;
    const colours = ['#ff4f8b', '#7c5cff', '#ff9a2e', '#2f8bff'];
    const rows = colours.map((c, i) => ({ c, y: (i - 1.5) * 15 * s }));
    // One arm of an X at rest, bent towards its pole once the spindle draws it.
    const arm = (side: number, y: number) => {
      const x = cx + side * (apart + 2.4 * s);
      const b = lerp(1, 5.5, clamp(apart / 14)) * s;
      const near = lerp(1, 0.45, clamp(apart / R));
      return `M${n2(x - side * b)} ${n2(cy + y * near - 6 * s)}Q${n2(x + side * b)} ${n2(cy + y * near)} ${n2(x - side * b)} ${n2(cy + y * near + 6 * s)}`;
    };
    const sides = [-1, 1];
    const body = (side: number) => `translate(${n2(cx + side * d)} ${n2(cy)}) scale(${n2(1 + wob * side)} ${n2(1 - wob * side)})`;
    return [
      sky(f, '#eafbee', '#c4ecd0'),
      // Out of focus neighbours.
      ...range(7).map((i) => {
        const x = f.w * rand(i, 5);
        const y = H * rand(i, 9);
        const q = 8 + rand(i, 7) * 16;
        return circle(x, y, q, { fill: '#8fdcab', stroke: '#6cc78f', sw: 1.5, o: Math.abs(x - cx) < 120 ? 0 : 0.35 });
      }),
      ...(joined ? [
        path(skin(3), { fill: '#2a9d62', o: 0.25, t: move(0, 3) }),
        path(skin(2), { fill: '#2fae6d' }),
        path(skin(-1.5), { fill: jelly() }),
      ] : sides.map((side) => group([
        circle(0, 3, R + 3, { fill: '#2a9d62', o: 0.25 }), circle(0, 0, R + 2, { fill: '#2fae6d' }), circle(0, 0, R - 1.5, { fill: jelly() }),
      ], { t: body(side) }))),
      // Little organelles that go with their half.
      ...sides.flatMap((side) => range(4).map((i) => {
        const [x, y] = polar(cx + side * d, cy, R * 0.72, (side > 0 ? 20 : 200) + i * 44);
        return ellipse(x, y, 4.4 * s, 2.4 * s, { fill: '#2fae6d', o: 0.55, t: turn(rand(i, side + 4) * 180, x, y) });
      })),
      // The spindle, from each pole to the chromosomes.
      ...sides.flatMap((side) => rows.map((q) => path(`M${n2(cx + side * poles)} ${n2(cy)}Q${n2(cx + side * (poles + apart) * 0.5)} ${n2(cy + q.y * 1.15)} ${n2(cx + side * apart)} ${n2(cy + q.y * lerp(1, 0.45, clamp(apart / R)))}`, { stroke: '#ffffff', sw: 1.2, o: 0.8 * (1 - part(t, 0, 0.2)) }))),
      ...sides.map((side) => circle(cx + side * poles, cy, 2.6 * s, { fill: '#ffffff', o: 0.95 * (1 - part(t, 0, 0.2)) })),
      ...sides.flatMap((side) => rows.map((q) => path(arm(side, q.y), { stroke: q.c, sw: 5 * s, o: loose }))),
      // The new nuclei.
      ...sides.flatMap((side) => [
        circle(cx + side * d, cy, 17 * s * lerp(0.6, 1, nucleus), { fill: round(['#d9b8ff', '#8a55f0', '#5526b8']), o: nucleus }),
        circle(cx + side * d + 4 * s, cy + 3 * s, 5 * s, { fill: '#4a1ca8', o: 0.6 * nucleus }),
        ellipse(cx + side * d - 6 * s, cy - 8 * s, 5 * s, 3 * s, { fill: '#ffffff', o: 0.6 * nucleus, t: turn(-30, cx + side * d - 6 * s, cy - 8 * s) }),
      ]),
      // Light on the membrane.
      ...sides.map((side) => ellipse(cx + side * d - R * (d < R * 0.5 ? 0.36 * -side * side : 0.36) - (d < R * 0.5 ? R * 0.72 : 0), cy - R * 0.62, R * 0.2, R * 0.1, { fill: '#ffffff', o: side < 0 || d > R * 0.5 ? 0.85 : 0, t: turn(-32, cx + side * d - R * 0.36, cy - R * 0.62) })),
      ...sides.map((side) => ripple(cx + side * d, cy, R, R * 1.7, part(t, 0.3, 0.9), '#2fae6d', 3)),
    ];
  },
};
