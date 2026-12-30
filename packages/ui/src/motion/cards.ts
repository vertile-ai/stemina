// Card motion, shared by the card components on both platforms (../web/motion/Cards.tsx, ../native/motion/Cards.tsx):
// the maths that places, throws, tilts and reveals cards, and the few pictures drawn as scenes. The cards themselves are
// ordinary layout with real children, so only these numbers are shared.
import { DARK } from '../tokens';
import { box, circle, clamp, easeBack, ellipse, group, line, lerp, mix, n2, part, path, polar, poly, rand, range, rect, scaleAt, star, tick, label, type Paint, type Scene, type Shape, type StageLook } from './scene';

/** The material and layout studies' drawn objects. */
export * as motifs from './motifs';

// ——— CardStack ———

/** How many cards show behind the top one. */
export const STACK_DEPTH = 3;
/** Where the card `depth` places under the top one rests: a little lower and smaller, hidden past STACK_DEPTH. */
export const stackPlace = (depth: number) => ({ y: Math.min(depth, STACK_DEPTH) * 10, scale: 1 - Math.min(depth, STACK_DEPTH) * 0.05, o: depth > STACK_DEPTH ? 0 : 1 });
/** Where a dragged top card is drawn: it follows the finger and leans with it. */
export const dragPlace = (dx: number, dy: number) => ({ x: dx, y: dy * 0.25, rot: dx / 18 });
/** -1 or 1 when a drag of `dx` px at `vx` px/s on a card `w` wide throws the card away, else 0 (it springs back). */
export const throwOf = (dx: number, vx: number, w: number) =>
  Math.abs(dx) > w * 0.3 || (Math.abs(vx) > 500 && Math.sign(vx) === Math.sign(dx)) ? Math.sign(dx || vx) : 0;
/** Where a thrown card flies before it tucks in at the back. */
export const flyPlace = (dir: number, w: number) => ({ x: dir * w * 1.15, y: 24, rot: dir * 16 });
/** The pile's order as a ring: how many cards above the bottom of the ring card `i` sits when `top` is on top. */
export const depthOf = (i: number, top: number, n: number) => (((i - top) % n) + n) % n;

// ——— CardFan ———

/** Arc: an arch of cards with the focus on top. Ring: a carousel seen from the front. Spotlight: a row, the focus big. */
export type FanLayout = 'arc' | 'ring' | 'spotlight';
/** Card and stage size for each layout. */
export const FAN: Record<FanLayout, { w: number; h: number; stage: number }> = {
  arc: { w: 112, h: 140, stage: 270 },
  ring: { w: 132, h: 172, stage: 220 },
  spotlight: { w: 148, h: 196, stage: 236 },
};
export interface Place { x: number; y: number; rot: number; scale: number; squash: number; z: number; dim: number }
/** Where the card `d` places from the focus rests (d can be fractional while the fan moves), on a stage `w` wide. */
export function fanPlace(layout: FanLayout, d: number, w: number): Place {
  const far = Math.abs(d);
  if (layout === 'arc') {
    // On a circle whose top is the focus: the radius grows with the stage, the step keeps cards just apart.
    const r = Math.max(260, w * 0.8);
    const a = (d * FAN.arc.w * 0.9) / r;
    return { x: Math.sin(a) * r, y: (1 - Math.cos(a)) * r + 4, rot: (a * 180) / Math.PI, scale: lerp(1.08, 0.86, clamp(far)), squash: 1, z: 100 - far * 10, dim: clamp(far) * 0.35 };
  }
  if (layout === 'ring') {
    // Seven cards round a drum: the side ones turn away (squash) and shrink; the back half hides.
    const a = (d * 2 * Math.PI) / 7;
    const front = Math.cos(a);
    return { x: Math.sin(a) * Math.min(w * 0.36, 230), y: (1 - front) * 8, rot: 0, scale: lerp(0.7, 1, (front + 1) / 2), squash: Math.max(0.15, front), z: 100 + front * 50, dim: front < -0.1 ? 1 : (1 - front) * 0.4 };
  }
  // The first neighbour stands clear of the big focus card; the rest overlap more closely.
  const gap = FAN.spotlight.w * 0.62;
  const x = Math.sign(d) * (far < 1 ? far * gap * 1.25 : gap * 1.25 + (far - 1) * gap);
  return { x, y: clamp(far) * 18, rot: 0, scale: lerp(1, 0.72, clamp(far)), squash: 1, z: 100 - far * 10, dim: clamp(far) * 0.45 };
}
/** The nearest index after a drag lets go: the fan carries on a little with the throw, like a wheel. */
export const settleIndex = (at: number, vel: number, n: number, wrap: boolean) => {
  const i = Math.round(at + vel * 0.18);
  return wrap ? i : clamp(i, 0, n - 1);
};
/** The shortest signed distance from the focus `at` to card `i` (around the ring when `wrap`). */
export const fanOffset = (i: number, at: number, n: number, wrap: boolean) => {
  if (!wrap) return i - at;
  const d = (((i - at) % n) + n) % n;
  return d > n / 2 ? d - n : d;
};

// ——— TiltCard ———

/** Most a card leans, degrees. */
export const TILT = 9;
/** The lean towards a pointer at `px`, `py` across the card (each -1 to 1): the near edge dips. */
export const tiltOf = (px: number, py: number) => ({ rx: -clamp(py, -1, 1) * TILT, ry: clamp(px, -1, 1) * TILT });
/** How far a layer at `depth` (0 the card, 1 the front) floats for a lean, px: front layers move most. */
export const layerShift = (rx: number, ry: number, depth: number) => ({ x: (ry / TILT) * depth * 10, y: (-rx / TILT) * depth * 10 });

// ——— RevealCard ———

export type Edge = 'left' | 'right' | 'top' | 'bottom';
/** The edge nearest a point inside a `w` by `h` box: where the pointer came in or went out. */
export function edgeOf(x: number, y: number, w: number, h: number): Edge {
  const d = { left: x / w, right: 1 - x / w, top: y / h, bottom: 1 - y / h };
  return (Object.keys(d) as Edge[]).reduce((a, b) => (d[b] < d[a] ? b : a));
}
/** The direction to an edge, as a unit step: the cover sits one step out that way while hidden. */
export const edgeStep = (e: Edge): [number, number] => ({ left: [-1, 0], right: [1, 0], top: [0, -1], bottom: [0, 1] } as const)[e] as [number, number];

// ——— ChoiceCards and RegroupList ———

/** A selection plate and moving rows overshoot a little, then settle. Web transitions use this curve. */
export const SETTLE = 'cubic-bezier(.34,1.4,.64,1)';
/** For things that move past each other: no overshoot, or one lands on its neighbour. */
export const GLIDE = 'cubic-bezier(.22,1,.36,1)';
export const SETTLE_MS = 380;

// ——— DealIn ———

/** Each card leaves the pile this long after the one before. */
export const DEAL_GAP = 70;
/** How card `i` lies on the pile before it is dealt: turned a little this way or that. */
export const pileTurn = (i: number) => (rand(i, 7) - 0.5) * 40;

// ——— Pictures ———

/** The handle a CompareSlider drags: a white round grip on the button's darker edge, arrows both ways. It swells while
 *  held (`press`). */
export const handle: Scene = {
  w: 44, h: 44, bleed: 6,
  draw(f) {
    const edge = f.c.lineStrong;
    return [group([
      circle(22, 25, 18, { fill: edge }),
      circle(22, 22, 18, { fill: '#ffffff', stroke: edge, sw: 2.5 }),
      path(poly([[17, 16], [11, 22], [17, 28]], false), { stroke: f.c.brandInk, sw: 3.4 }),
      path(poly([[27, 16], [33, 22], [27, 28]], false), { stroke: f.c.brandInk, sw: 3.4 }),
    ], { t: scaleAt(22, 22, 1 + f.press * 0.15) })];
  },
};

/** Copper metal in copper(II) sulfate: blue and clean before (`v` 0), the nail coated brown in a pale green solution
 *  after (`v` 1). A before/after picture for a CompareSlider. */
export const displacement: Scene = {
  h: 190, idle: true,
  draw(f) {
    const v = clamp(f.v);
    const mid = f.w / 2;
    const liquid = mix('#2f7fe0', '#9fd8a8', v);
    const flask = `M${mid - 22} 30V78L${mid - 62} 160Q${mid - 66} 172 ${mid - 54} 172H${mid + 54}Q${mid + 66} 172 ${mid + 62} 160L${mid + 22} 78V30`;
    const surface = 104;
    return [
      rect(0, 0, f.w, 190, 0, { fill: f.c.inset }),
      line(0, 176, f.w, 176, f.c.lineStrong, 4),
      group([
        rect(mid - 80, surface, 160, 80, 0, { fill: liquid }),
        ...range(6).map((i) => circle(mid - 40 + rand(i) * 80, 168 - ((f.t * 30 + i * 37) % 60), 2.2 + rand(i, 2) * 2, { fill: '#ffffff', o: v * 0.7 })),
        ...range(7).map((i) => ellipse(mid - 45 + i * 15, 169, 6, 3, { fill: '#a0522d', o: v })),
      ], { clip: `${flask}Z` }),
      // The iron nail: grey, then coated with copper.
      rect(mid - 5, 18, 10, 128, 4, { fill: mix('#8d97a8', '#b8622f', v), stroke: f.c.ink, sw: 2.5 }),
      rect(mid - 12, 14, 24, 8, 3, { fill: mix('#8d97a8', '#b8622f', v * 0.4), stroke: f.c.ink, sw: 2.5 }),
      path(flask, { stroke: f.c.ink, sw: 3.5 }),
      line(mid - 28, 30, mid + 28, 30, f.c.ink, 3.5),
    ];
  },
};

/** Orbits round a nucleus, slowly turning: the back layer of a learner pass. */
export const orbits: Scene = {
  h: 220, idle: true,
  draw(f) {
    const x = f.w / 2;
    const y = 96;
    const spin = f.t * 30;
    return [
      ...[0, 60, 120].map((deg) => ellipse(x, y, 78, 26, { stroke: DARK.onBanner, sw: 2.5, o: 0.45, t: `rotate(${deg} ${x} ${y})` })),
      ...[0, 60, 120].map((deg, i) => {
        const a = ((spin * (1 + i * 0.3) + i * 120) * Math.PI) / 180;
        return circle(x + Math.cos(a) * 78, y + Math.sin(a) * 26, 5, { fill: DARK.onBanner, t: `rotate(${deg} ${x} ${y})` });
      }),
    ];
  },
};

/** The light on a leaning card, `w` by `h`: a soft spot that slides against the lean (`f.v` across, `f.over` down, -1 to
 *  1) and shows while a finger is on it (`f.press`, 0 to 1). The web draws the same light in CSS (.ui-glare). */
export const glare = (w: number, h: number): Scene => ({
  w, h,
  draw: (f) => (f.press <= 0.01 ? [] : [circle(w * (0.5 - f.v * 0.45), h * (0.5 + f.over * 0.45), Math.max(w, h) * 0.7,
    { fill: { radial: true, stops: [['#ffffff', 0, 0.42], ['#ffffff', 0.5, 0.12], ['#ffffff', 1, 0]] }, o: clamp(f.press) })]),
});

/** Frosted choice cards on a dark or coloured stage (native ChoiceCards `glass`; the web's .ui-choice-glass). */
export const GLASS = { fill: 'rgba(255,255,255,0.14)', edge: 'rgba(255,255,255,0.45)', on: 'rgba(255,255,255,0.34)', frame: '#ffffff' };

// ——— Card pictures ———
// Drawn scenes for cards: six places to look at, and the card objects themselves (a printed photo card, a holographic
// pass, a postcard, a placard). They keep their colours in every look and fill their width. In a card that leans, `f.v`
// and `f.over` are the lean (-1 to 1 across and down).

export type View = 'ridge' | 'coast' | 'dusk' | 'night' | 'aurora' | 'meadow';
export const VIEWS: View[] = ['ridge', 'coast', 'dusk', 'night', 'aurora', 'meadow'];
/** A hill line across `w` at height `y`, `amp` high, ending at `bottom`. */
const hills = (w: number, y: number, amp: number, bottom: number, seed: number, n = 6) =>
  poly([[0, bottom], ...range(n + 1).map((i): [number, number] => [(w * i) / n, y - amp * (0.3 + 0.7 * rand(i, seed))]), [w, bottom]]);
/** Sharp peaks: alternate high and low points. */
const peaks = (w: number, y: number, amp: number, bottom: number, seed: number, n = 7) =>
  poly([[0, bottom], ...range(n * 2 + 1).map((i): [number, number] => [(w * i) / (n * 2), y - (i % 2 ? amp * (0.55 + 0.45 * rand(i, seed)) : amp * 0.15 * rand(i, seed + 1))]), [w, bottom]]);

/** One of the six views in a `w` by `h` box. `grade` 0 is the flat, grey raw shot; 1 the finished colour. `dx`, `dy` move
 *  the far layers a little against the near ones, for depth when the card leans. */
export function view(kind: View, w: number, h: number, grade = 1, dx = 0, dy = 0): Shape[] {
  const g = (c: string) => (grade >= 1 ? c : mix(mix(c, '#8f8a84', 0.6 * (1 - grade)), '#c9c4bc', 0.25 * (1 - grade)));
  const far = (k: number) => `translate(${n2(dx * k)} ${n2(dy * k)})`;
  const sky = (a: string, b: string, c = b) => rect(-20, -20, w + 40, h + 40, 0, { fill: { down: true, stops: [g(a), g(b), g(c)] } });
  const sun = (x: number, y: number, r: number, color: string, halo: string) => group([circle(x, y, r * 3.2, { fill: { radial: true, stops: [[g(halo), 0, 0.55], [g(halo), 1, 0]] } }), circle(x, y, r, { fill: g(color) })], { t: far(1) });
  switch (kind) {
    case 'ridge': return [
      sky('#f9e3c6', '#f5c7a0', '#efb48f'), sun(w * 0.62, h * 0.36, h * 0.11, '#f3965a', '#ffd8a8'),
      path(peaks(w, h * 0.58, h * 0.3, h, 3), { fill: g('#9db4a2'), t: far(0.7) }),
      path(peaks(w, h * 0.68, h * 0.26, h, 7, 5), { fill: g('#6f8f7d'), t: far(0.4) }),
      rect(-20, h * 0.72, w + 40, h, 0, { fill: { down: true, stops: [g('#a9c4ba'), g('#7fa395')] } }),
      ...range(5).map((i) => line(w * (0.2 + rand(i, 4) * 0.5), h * (0.76 + i * 0.045), w * (0.32 + rand(i, 4) * 0.5), h * (0.76 + i * 0.045), g('#fbe7cf'), 1.5, { o: 0.7 })),
      path(hills(w, h * 0.86, h * 0.1, h, 9, 4), { fill: g('#35554b') }),
    ];
    case 'coast': return [
      sky('#bfe6f7', '#e6f6fc'), sun(w * 0.8, h * 0.22, h * 0.07, '#fff6d6', '#ffffff'),
      ...range(3).map((i) => ellipse(w * (0.2 + i * 0.25), h * (0.18 + rand(i, 2) * 0.1), w * 0.09, h * 0.035, { fill: '#ffffff', o: 0.85, t: far(0.8) })),
      rect(-20, h * 0.52, w + 40, h, 0, { fill: { down: true, stops: [g('#3aa8cf'), g('#146a8c')] } }),
      ...range(5).map((i) => path(`M${n2(w * (0.08 + rand(i, 6) * 0.4))} ${n2(h * (0.58 + i * 0.035))}q${n2(w * 0.04)} -4 ${n2(w * 0.08)} 0`, { stroke: '#ffffff', sw: 1.6, o: 0.6 })),
      path(`M${n2(w * 0.55)} ${h}L${n2(w * 0.62)} ${n2(h * 0.42)}L${n2(w * 0.74)} ${n2(h * 0.36)}L${n2(w * 0.86)} ${n2(h * 0.46)}L${n2(w + 20)} ${n2(h * 0.4)}V${h}Z`, { fill: { angle: 0, stops: [g('#e6c49c'), g('#b98b62')] } }),
      path(`M${n2(w * 0.62)} ${n2(h * 0.42)}L${n2(w * 0.7)} ${n2(h * 0.62)}L${n2(w * 0.66)} ${h}H${n2(w * 0.55)}Z`, { fill: g('#9a6f4b'), o: 0.6 }),
      ...range(2).map((i) => path(`M${n2(w * (0.3 + i * 0.1))} ${n2(h * (0.3 + i * 0.05))}q4 -4 8 0q4 -4 8 0`, { stroke: g('#2b3a44'), sw: 1.6, t: far(1.2) })),
    ];
    case 'dusk': return [
      sky('#2c2456', '#8a4f8c', '#f39a6d'), sun(w * 0.3, h * 0.62, h * 0.12, '#ffc58a', '#ff9a6b'),
      ...range(9).map((i) => {
        const bw = w * (0.08 + rand(i, 3) * 0.06);
        const bx = (w * i) / 8 - bw / 2;
        const bh = h * (0.25 + rand(i, 8) * 0.35);
        return group([
          rect(bx, h - bh, bw, bh, 1, { fill: g(i % 2 ? '#241d3f' : '#1b1532') }),
          ...range(Math.floor(bh / 12)).flatMap((r) => range(2).map((c) => rect(bx + bw * (0.22 + c * 0.38), h - bh + 6 + r * 12, bw * 0.18, 5, 1, { fill: g('#ffcf7a'), o: rand(i * 31 + r * 3 + c, 5) > 0.45 ? 0.9 : 0.12 }))),
        ], { t: far(i % 2 ? 0.3 : 0) });
      }),
    ];
    case 'night': return [
      sky('#0b1230', '#1f2a5c', '#3a3f78'),
      ...range(26).map((i) => circle(w * rand(i, 1), h * rand(i, 2) * 0.6, 0.6 + rand(i, 3) * 1.1, { fill: '#ffffff', o: 0.5 + rand(i, 4) * 0.5, t: far(1.3) })),
      sun(w * 0.72, h * 0.28, h * 0.09, '#fbf3d5', '#c9d3ff'),
      path(hills(w, h * 0.7, h * 0.12, h, 2, 3), { fill: { down: true, stops: [g('#4a4a86'), g('#2c2b5c')] }, t: far(0.4) }),
      path(hills(w, h * 0.84, h * 0.14, h, 5, 3), { fill: { down: true, stops: [g('#33326a'), g('#1a1940')] } }),
    ];
    case 'aurora': return [
      sky('#061a2a', '#0e3448', '#1c4a5c'),
      ...range(3).map((i) => path(`M-20 ${n2(h * (0.2 + i * 0.1))}C${n2(w * 0.3)} ${n2(h * (0.05 + i * 0.12))} ${n2(w * 0.6)} ${n2(h * (0.45 + i * 0.05))} ${w + 20} ${n2(h * (0.18 + i * 0.08))}`,
        { stroke: { stops: [[g('#42f5b0'), 0, 0], [g(i === 1 ? '#8be9ff' : '#42f5b0'), 0.5, 0.8], [g('#a78bfa'), 1, 0]] }, sw: h * 0.09, o: 0.6, t: far(1) })),
      ...range(18).map((i) => circle(w * rand(i, 7), h * rand(i, 8) * 0.5, 0.8, { fill: '#ffffff', o: 0.7 })),
      path(peaks(w, h * 0.74, h * 0.32, h, 11, 4), { fill: g('#dfe9f0'), t: far(0.4) }),
      path(peaks(w, h * 0.74, h * 0.32, h, 11, 4), { fill: g('#6f8fa6'), o: 0.55, t: `${far(0.4)} translate(${n2(w * 0.06)} 0)` }),
      path(hills(w, h * 0.9, h * 0.08, h, 4, 5), { fill: g('#0b2433') }),
    ];
    default: return [
      sky('#bde3ff', '#f3fbff'), sun(w * 0.2, h * 0.24, h * 0.08, '#fff2b0', '#ffffff'),
      path(hills(w, h * 0.6, h * 0.14, h, 3, 3), { fill: g('#9fd17d'), t: far(0.5) }),
      path(hills(w, h * 0.74, h * 0.16, h, 8, 3), { fill: { down: true, stops: [g('#6fbf55'), g('#3f9441')] } }),
      ...range(16).map((i) => circle(w * rand(i, 9), h * (0.82 + rand(i, 3) * 0.16), 2.2 + rand(i, 4) * 1.6, { fill: g(i % 3 ? '#ffd23f' : '#ffffff') })),
    ];
  }
}
/** A view as a scene of its own, to fill a card or a poster. `f.v` 1 shows it raw (for a before/after); `f.v2` and
 *  `f.over` shift its far layers. */
export const scenery = (kind: View, h = 180): Scene => ({ h, draw: (f) => [group(view(kind, f.w, f.h, 1 - clamp(f.v), f.v2 * 6, f.over * 6), { clip: `M0 0H${f.w}V${f.h}H0Z` })] });

const PAPER = ['#fffdf7', '#f8f2e5', '#efe6d3'];

/** A printed photo card on cream stock with a red ribbon tab; the photo's far layers slide against the near ones as the
 *  card leans. `f.text` is the title. For <TiltScene> in a TiltCard. */
export const photoCard: Scene = {
  h: 236,
  draw(f) {
    const { w, h } = f;
    const pw = w - 24;
    const ph = h * 0.62;
    const clip = box(0, 0, pw, ph, 8);
    return [
      rect(0, 0, w, h, 14, { fill: { down: true, stops: PAPER } }),
      ...range(40).map((i) => circle(w * rand(i, 21), h * rand(i, 22), 0.6, { fill: '#8a7a5a', o: 0.18 })),
      group([group(view('ridge', pw + 24, ph + 16, 1, -f.v * 7, -f.over * 5), { t: `translate(${n2(-12 - f.v * 4)} ${n2(-8 - f.over * 3)})` })], { clip, t: 'translate(12 12)' }),
      path(clip, { stroke: '#000000', sw: 1, o: 0.12, t: 'translate(12 12)' }),
      // A tab of red ribbon, folded over the top edge.
      path(`M${w - 46} 4h20v40l-10-8l-10 8Z`, { fill: { down: true, stops: ['#e0483c', '#b8291f'] } }),
      path(`M${w - 46} 4h20l-3-4h-14Z`, { fill: '#7f1a13' }),
      label(18, ph + 46, 21, f.text || 'Order of light', '#24231f', { anchor: 'start', face: 'serif', spacing: -0.4 }),
      label(18, ph + 66, 9.5, 'PHOTOGRAPHY · NO. 01', '#8b857a', { anchor: 'start', face: 'mono', spacing: 1 }),
      path(`M${w - 34} ${ph + 56}h14m-5 -5l5 5l-5 5`, { stroke: '#24231f', sw: 1.8 }),
      line(18, ph + 26, w - 18, ph + 26, '#d9cfbb', 1),
    ];
  },
};

/** A holographic pass in smoked glass: a rainbow seal and a metal rim whose light slides round as the card leans. When
 *  `f.v2` goes to 1 a white receipt pops out from under the seal. */
export const pass: Scene = {
  w: 190, h: 262, bleed: 30, sound: 'chime',
  draw(f) {
    const lean = f.v;
    const k = clamp(f.v2);
    const pop = easeBack(k);
    const a = 35 + lean * 70 + f.over * 30;
    const holo = (o: number): Paint => ({ angle: a, stops: [['#ff9ad5', 0, o], ['#ffd27a', 0.25, o], ['#7ee0ff', 0.5, o], ['#a78bfa', 0.75, o], ['#ff9ad5', 1, o]] });
    const sx = 95;
    const sy = 96;
    return [
      rect(6, 6, 178, 250, 20, { fill: { angle: 110, stops: ['#5b4b78', '#3a2f55', '#231c38'] } }),
      rect(6, 6, 178, 250, 20, { fill: { angle: a + 90, stops: [['#ffffff', 0, 0], ['#ffffff', 0.45, 0.14], ['#ffffff', 0.55, 0], ['#ffffff', 1, 0]] } }),
      rect(6.75, 6.75, 176.5, 248.5, 19.5, { stroke: { angle: a, stops: [['#ffffff', 0, 0.95], ['#c7b8ff', 0.3, 0.4], ['#ffb8e3', 0.55, 0.9], ['#9ff0ff', 0.8, 0.5], ['#ffffff', 1, 0.9]] }, sw: 1.8 }),
      label(22, 32, 9, 'LUMA', '#d9d0f2', { anchor: 'start', face: 'mono', spacing: 2 }),
      label(168, 32, 9, 'NO. 0412', '#d9d0f2', { anchor: 'end', face: 'mono', spacing: 1 }),
      // The receipt slides out from under the seal before the seal is drawn over it.
      group([
        rect(sx - 44, sy, 88, 28, 4, { fill: '#ffffff' }),
        ...range(11).map((i) => circle(sx - 40 + i * 8, sy + 28, 2.6, { fill: '#ffffff' })),
        tick(sx - 34, sy + 18, 11, '#2f9e6b', part(k, 0.5, 1)),
        label(sx + 9, sy + 22, 9, 'COLLECTED', '#2b2440', { face: 'mono', spacing: 1 }),
      ], { t: `translate(0 ${n2(pop * 36)})`, o: k > 0.02 ? 1 : 0 }),
      circle(sx, sy + 3, 47, { fill: '#000000', o: 0.3 }),
      circle(sx, sy, 46, { fill: { angle: a + 40, stops: ['#ff9ad5', '#ffd27a', '#7ee0ff', '#a78bfa', '#ff9ad5'] } }),
      circle(sx, sy, 46, { fill: { radial: true, x: 0.5 + lean * 0.25, y: 0.35 + f.over * 0.2, r: 0.6, stops: [['#ffffff', 0, 0.85], ['#ffffff', 0.4, 0.1], ['#3a2f55', 1, 0.35]] } }),
      ...range(36).map((i) => {
        const [x1, y1] = polar(sx, sy, 40, i * 10);
        const [x2, y2] = polar(sx, sy, i % 3 ? 43 : 45, i * 10);
        return line(x1, y1, x2, y2, '#ffffff', 1, { o: 0.55 });
      }),
      circle(sx, sy, 29, { stroke: holo(0.9), sw: 2.5 }),
      circle(sx, sy, 22, { fill: { angle: -a, stops: ['#ffe3f4', '#d8f7ff', '#efe0ff'] } }),
      path(star(sx, sy, 8, 13, 5, lean * 20), { fill: holo(1) }),
      circle(sx, sy, 46, { stroke: { angle: a, stops: [['#ffffff', 0, 1], ['#ffffff', 0.5, 0.15], ['#ffffff', 1, 0.8]] }, sw: 1.5 }),
      label(22, 190, 19, 'Prism Pass', '#ffffff', { anchor: 'start', spacing: -0.3 }),
      label(22, 207, 9, 'ROW F · SEAT 12', '#bfb3e0', { anchor: 'start', face: 'mono', spacing: 1.2 }),
      ...range(28).map((i) => rect(22 + i * 5, 222, rand(i, 3) > 0.5 ? 2.5 : 1.2, 20, 0, { fill: '#e9e3ff', o: 0.75 })),
      rect(160, 222, 12, 20, 2, { fill: holo(0.9) }),
    ];
  },
};

/** The picture side of a postcard: a photo in a white border, a stamp with a perforated edge and a greeting. */
export const postcardFront: Scene = {
  h: 200,
  draw(f) {
    const { w, h } = f;
    return [
      rect(0, 0, w, h, 6, { fill: { down: true, stops: PAPER } }),
      group(view('coast', w - 20, h - 20), { clip: box(0, 0, w - 20, h - 20, 3), t: 'translate(10 10)' }),
      label(24, h - 26, 30, 'Greetings', '#ffffff', { anchor: 'start', face: 'serif', spacing: -0.5, o: 0.95 }),
      label(26, h - 50, 10, 'FROM THE COAST', '#ffffff', { anchor: 'start', face: 'mono', spacing: 2 }),
    ];
  },
};
/** The message side: lines for the address, a stamp, a round postmark, and a note in a hand. `f.text` is the note. */
export const postcardBack: Scene = {
  h: 200,
  draw(f) {
    const { w, h } = f;
    const mid = w * 0.56;
    const words = (f.text || 'Swam before breakfast. The water was glass. See you soon.').split(' ');
    // The note wraps by count: about 18 letters a line in this hand.
    const rows: string[] = [];
    for (const word of words) { const last = rows[rows.length - 1]; if (last && last.length + word.length < 18) rows[rows.length - 1] = `${last} ${word}`; else rows.push(word); }
    const sx = w - 62;
    return [
      rect(0, 0, w, h, 6, { fill: { down: true, stops: PAPER } }),
      line(mid, 22, mid, h - 22, '#c9bfa9', 1.5),
      ...rows.slice(0, 5).map((r, i) => label(18, 44 + i * 24, 15, r, '#2a3a6a', { anchor: 'start', face: 'serif', t: `rotate(-2 18 ${44 + i * 24})` })),
      ...range(3).map((i) => line(mid + 14, 112 + i * 24, w - 18, 112 + i * 24, '#c9bfa9', 1)),
      label(mid + 16, 106, 13, 'J. Rivers', '#2a3a6a', { anchor: 'start', face: 'serif' }),
      label(mid + 16, 130, 13, '12 Bay Road', '#2a3a6a', { anchor: 'start', face: 'serif' }),
      // The stamp, with a scalloped edge cut by its perforation.
      rect(sx - 2, 14, 48, 58, 2, { fill: '#ffffff' }),
      ...range(6).flatMap((i) => [circle(sx - 2 + i * 9.6, 14, 2.2, { fill: PAPER[1] }), circle(sx - 2 + i * 9.6, 72, 2.2, { fill: PAPER[1] })]),
      group(view('coast', 40, 50), { clip: box(0, 0, 40, 50, 1), t: `translate(${sx + 2} 18)` }),
      label(sx + 38, 64, 8, '45c', '#ffffff', { anchor: 'end' }),
      // The postmark: a ring with the town and wavy cancel lines over the stamp's edge.
      group([
        circle(sx - 20, 50, 20, { stroke: '#3b3b55', sw: 1.6 }),
        circle(sx - 20, 50, 15, { stroke: '#3b3b55', sw: 0.8 }),
        label(sx - 20, 53, 7, 'BAY · 03', '#3b3b55', { face: 'mono' }),
        ...range(4).map((i) => path(`M${sx - 4} ${40 + i * 6}q6 -4 12 0t12 0t12 0`, { stroke: '#3b3b55', sw: 1.3 })),
      ], { o: 0.75, t: 'rotate(-8 140 50)' }),
    ];
  },
};

/** A painted placard for the edge reveal: blocky letters on blue card with a red corner. `f.text` is the word. */
export const placard: Scene = {
  h: 190,
  draw(f) {
    const { w, h } = f;
    const word = f.text || 'SUNSET';
    const size = Math.min(40, (w - 60) / (word.length * 0.66));
    return [
      rect(0, 0, w, h, 6, { fill: { down: true, stops: ['#aab8e4', '#94a6dc'] } }),
      ...range(70).map((i) => circle(w * rand(i, 31), h * rand(i, 32), 0.8, { fill: '#ffffff', o: 0.25 })),
      path(`M0 0H44L0 44Z`, { fill: '#e8553d' }),
      rect(w - 58, h - 14, 36, 6, 0, { fill: '#e8553d' }), rect(w - 22, h - 14, 12, 6, 0, { fill: '#ffc83d' }),
      label(w / 2 + 2, h / 2 + size * 0.38 + 2, size, word, '#1b1b1b', { spacing: 3, o: 0.35 }),
      label(w / 2, h / 2 + size * 0.38, size, word, '#fff6d8', { spacing: 3, face: 'serif' }),
      label(w / 2, h - 22, 9, 'TOUCH TO REVEAL', '#1b1b1b', { face: 'mono', spacing: 1.5, o: 0.6 }),
    ];
  },
};

// ——— Places ———
// The stage each card, gallery and finish stands on in a catalogue: a light, a surface and a pattern of its own.
const dotGrid = (step: number, color: string, o: number, r = 1) => (w: number, h: number) =>
  range(Math.ceil(w / step) * Math.ceil(h / step)).map((i) => circle(step / 2 + (i % Math.ceil(w / step)) * step, step / 2 + Math.floor(i / Math.ceil(w / step)) * step, r, { fill: color, o }));
const ruled = (step: number, color: string, o: number, cross = true) => (w: number, h: number) => [
  ...range(Math.ceil(h / step)).map((i) => line(0, i * step + 0.5, w, i * step + 0.5, color, 1, { o })),
  ...(cross ? range(Math.ceil(w / step)).map((i) => line(i * step + 0.5, 0, i * step + 0.5, h, color, 1, { o })) : []),
];
/** A floor under a sweep of studio paper: the light pools where the object stands. */
const floor = (color: string, o: number) => (w: number, h: number) => [ellipse(w / 2, h * 0.86, w * 0.42, h * 0.12, { fill: { radial: true, stops: [[color, 0, o], [color, 1, 0]] } })];
const blobs = (spots: [x: number, y: number, r: number, color: string, o: number][]) => (w: number, h: number) =>
  spots.map(([x, y, r, color, o]) => circle(w * x, h * y, r, { fill: { radial: true, stops: [[color, 0, o], [color, 0.6, o * 0.3], [color, 1, 0]] } }));
const radial = (stops: string[], y = 0.35, r = 0.85): Paint => ({ radial: true, y, r, stops });

export const stages = {
  /** Swipe stack: plum velvet under a spotlight. */
  velvet: { fill: radial(['#3a2f5c', '#1d1830', '#0c0a14'], 0.3), dark: true, draw: floor('#000000', 0.55) },
  /** Light studies: a grey studio sweep. */
  studio: { fill: radial(['#ffffff', '#eceef1', '#cfd4db'], 0.3), draw: floor('#3a4150', 0.22) },
  /** Photo card: warm cream with a soft light from the left. */
  cream: { fill: { angle: 120, stops: ['#fffaf2', '#f4ecdf', '#e6dac6'] }, draw: floor('#5a4630', 0.18) },
  /** Pass: dusk haze, lit by soft coloured lamps. */
  haze: { fill: radial(['#2a2440', '#14111f', '#07060c'], 0.4), dark: true, draw: blobs([[0.2, 0.3, 120, '#ff8ad8', 0.35], [0.85, 0.75, 130, '#6ad8ff', 0.3], [0.6, 0.1, 90, '#b08cff', 0.3]]) },
  /** Expanding story: a reading desk of warm paper. */
  desk: { fill: { down: true, stops: ['#f7f0e1', '#efe4cf'] }, draw: ruled(28, '#b49a6a', 0.14, false) },
  /** Compare: a darkroom with a red safelight. */
  darkroom: { fill: radial(['#4a1d1d', '#220c0e', '#0d0506'], 0.15), dark: true, draw: blobs([[0.5, 0, 160, '#ff3b2f', 0.25]]) },
  /** Plans: cobalt, with light through glass. */
  cobalt: { fill: { angle: 120, stops: ['#3d5bff', '#2140e6', '#1328a8'] }, dark: true, draw: blobs([[0.15, 0.2, 140, '#8fb0ff', 0.45], [0.9, 0.9, 120, '#7a5cff', 0.4]]) },
  /** Postcard: an oak desk. */
  oak: {
    fill: { angle: 95, stops: ['#a86f3f', '#8b5a32', '#6e4426'] },
    draw: (w: number, h: number) => range(Math.ceil(h / 7)).map((i) => path(`M0 ${i * 7 + rand(i, 3) * 4}C${w * 0.3} ${i * 7 - 3 + rand(i, 4) * 6} ${w * 0.6} ${i * 7 + 3} ${w} ${i * 7 + rand(i, 5) * 4}`, { stroke: i % 3 ? '#5b3518' : '#c38a55', sw: 0.8 + rand(i, 6), o: 0.35 })),
  },
  /** Edge reveal: a concrete wall. */
  concrete: { fill: { angle: 100, stops: ['#d9d6cf', '#c8c4bb', '#b9b4aa'] }, draw: (w: number, h: number) => range(160).map((i) => circle(w * rand(i, 41), h * rand(i, 42), 0.6 + rand(i, 43) * 1.4, { fill: rand(i, 44) > 0.5 ? '#ffffff' : '#7a756b', o: 0.3 })) },
  /** Watchlist: an old cinema's poster paper. */
  cinema: { fill: radial(['#fbe9c2', '#f4dca9', '#e8c98d'], 0.3), draw: dotGrid(10, '#a0662a', 0.08, 1.2) },
  /** Arc: a bright gallery wall with a floor. */
  gallery: { fill: { down: true, stops: ['#ffffff', '#f3f3f6', '#e3e4ea'] }, draw: floor('#1d2030', 0.16) },
  /** Ring: a hot orange room. */
  ember: { fill: radial(['#ff8a4c', '#f0582a', '#c63c14'], 0.4), dark: true },
  /** Spotlight: a cool grey room with a cone of light. */
  spot: {
    fill: { down: true, stops: ['#2b2f38', '#1a1d24'] }, dark: true,
    draw: (w: number, h: number) => [path(`M${w * 0.42} 0H${w * 0.58}L${w * 0.82} ${h}H${w * 0.18}Z`, { fill: { down: true, stops: [['#ffffff', 0, 0.16], ['#ffffff', 1, 0.02]] } }), ...floor('#ffffff', 0.12)(w, h)],
  },
  /** Focus tasks: a cork board. */
  cork: { fill: { angle: 80, stops: ['#c9935c', '#b98149', '#a66f3c'] }, draw: (w: number, h: number) => range(220).map((i) => circle(w * rand(i, 51), h * rand(i, 52), 0.8 + rand(i, 53) * 1.6, { fill: rand(i, 54) > 0.5 ? '#7a4b22' : '#e3b07a', o: 0.45 })) },
  /** Dealing: green felt on a card table. */
  felt: { fill: radial(['#1f7a4a', '#13573a', '#0a3022'], 0.45, 0.9), dark: true, draw: (w: number, h: number) => range(300).map((i) => circle(w * rand(i, 61), h * rand(i, 62), 0.5, { fill: '#000000', o: 0.25 })) },
  /** Scroll gallery: a dark viewing room. */
  screen: { fill: { down: true, stops: ['#16171c', '#0b0c10'] }, dark: true, draw: ruled(40, '#ffffff', 0.04) },
} satisfies Record<string, StageLook>;

/** A finish and a layout study each stand in a place that suits them. */
export const studies = {
  bauhaus: { fill: '#efe6d2', draw: (w: number, h: number) => [circle(w * 0.12, h * 0.2, 60, { fill: '#d8342a', o: 0.14 }), rect(w * 0.78, h * 0.55, 90, 90, 0, { fill: '#1f4fb8', o: 0.12, t: `rotate(12 ${w * 0.78} ${h * 0.55})` }), path(`M${w * 0.1} ${h}L${w * 0.25} ${h * 0.7}L${w * 0.4} ${h}Z`, { fill: '#f2b51b', o: 0.2 })] },
  brutal: { fill: '#f4efe2', draw: ruled(22, '#111111', 0.1) },
  clay: { fill: radial(['#fbf0ff', '#efdcff', '#d6bff2'], 0.35), draw: floor('#7c4fc0', 0.2) },
  cyber: {
    fill: { down: true, stops: ['#0a0716', '#120a2a', '#05040b'] }, dark: true,
    draw: (w: number, h: number) => [...range(12).map((i) => line(w / 2, h * 0.45, (w * (i - 1)) / 10 * 1.6 - w * 0.3, h, '#ff3ad8', 1, { o: 0.25 })), ...range(6).map((i) => line(0, h * 0.45 + (h * 0.55 * (i + 1) ** 2) / 36, w, h * 0.45 + (h * 0.55 * (i + 1) ** 2) / 36, '#38e1ff', 1, { o: 0.25 }))],
  },
  editorial: { fill: '#f1ede4', draw: (w: number, h: number) => range(3).flatMap((c) => range(Math.floor(h / 9)).map((i) => rect(12 + c * (w / 3), 10 + i * 9, w / 3 - 24 - rand(i + c * 50, 3) * 30, 3, 1, { fill: '#2b2b2b', o: 0.07 }))) },
  glass: { fill: '#eef0ff', draw: blobs([[0.2, 0.25, 130, '#ff7ac6', 0.55], [0.8, 0.3, 120, '#6aa8ff', 0.55], [0.55, 0.95, 140, '#ffd36a', 0.5]]) },
  minimal: { fill: '#fafafa', draw: (w: number, h: number) => [line(0, h * 0.78, w, h * 0.78, '#111111', 1, { o: 0.08 })] },
  soft: { fill: '#e6e8ee' },
  pixel: { fill: '#1b1d33', dark: true, draw: (w: number, h: number) => [...ruled(8, '#ffffff', 0.05)(w, h), ...range(24).map((i) => rect(Math.floor(rand(i, 71) * w / 8) * 8, Math.floor(rand(i, 72) * h / 8) * 8, 8, 8, 0, { fill: ['#ff5c8a', '#5cf2ff', '#ffe15c'][i % 3], o: 0.35 }))] },
  sketch: { fill: '#fbfbf5', draw: ruled(16, '#3f7fd6', 0.14) },
  swiss: { fill: '#f3f1ec', draw: (w: number, h: number) => [rect(0, 0, w * 0.08, h, 0, { fill: '#e2231a' }), ...ruled(40, '#111111', 0.07)(w, h)] },
  chrome: { fill: { angle: 140, stops: ['#cfe0ff', '#e9d6ff', '#ffd6ef'] }, draw: (w: number, h: number) => range(7).map((i) => path(star(w * rand(i, 81), h * rand(i, 82), 4, 8 + rand(i, 83) * 8, 1.6), { fill: '#ffffff', o: 0.8 })) },
  wall: { fill: { down: true, stops: ['#f1efea', '#e4e1da'] }, draw: (w: number, h: number) => [rect(0, 8, w, 3, 0, { fill: '#b9b2a4' }), ...floor('#3b3326', 0.12)(w, h)] },
  print: { fill: radial(['#fffdf8', '#f2ede3', '#ddd5c6'], 0.3), draw: floor('#3b3326', 0.25) },
  stripes: {
    fill: radial(['#4a6a92', '#34507a', '#22385a'], 0.4), dark: true,
    draw: (w: number, h: number) => range(Math.ceil((w + h) / 5)).map((i) => line(i * 5 - h, h, i * 5, 0, i % 2 ? '#8fb0d8' : '#16243a', 1, { o: 0.22 })),
  },
  board: { fill: '#f7f2e4', draw: dotGrid(14, '#111111', 0.14, 1) },
  ledger: { fill: '#f9f4e6', draw: ruled(24, '#2a4d8f', 0.12, false) },
  slate: { fill: radial(['#3a3f4b', '#252932', '#15171c'], 0.3), dark: true, draw: floor('#000000', 0.5) },
  bench: { fill: radial(['#ffffff', '#eef0f3', '#d8dce3'], 0.3), draw: floor('#2b3340', 0.18) },
  reading: {
    fill: { angle: 95, stops: ['#5e3c24', '#4b2e1a', '#3a2213'] }, dark: true,
    draw: (w: number, h: number) => [...range(Math.ceil(h / 6)).map((i) => path(`M0 ${i * 6 + rand(i, 7) * 3}C${w * 0.35} ${i * 6 - 2 + rand(i, 8) * 5} ${w * 0.65} ${i * 6 + 2} ${w} ${i * 6 + rand(i, 9) * 3}`, { stroke: i % 4 ? '#2a170b' : '#8a5a34', sw: 0.6 + rand(i, 10), o: 0.4 })), ...floor('#ffd9a0', 0.12)(w, h)],
  },
  blueprint: { fill: { angle: 120, stops: ['#2456a6', '#1c4288', '#14306a'] }, dark: true, draw: (w: number, h: number) => [...ruled(12, '#ffffff', 0.06)(w, h), ...ruled(60, '#ffffff', 0.12)(w, h)] },
  mat: { fill: '#2c6a55', dark: true, draw: (w: number, h: number) => [...ruled(10, '#ffffff', 0.06)(w, h), ...ruled(50, '#ffe066', 0.16)(w, h)] },
} satisfies Record<string, StageLook>;
