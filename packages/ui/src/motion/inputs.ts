// Inputs that answer every key and tap: the date and search maths both platforms share, and the drawn parts of the fields
// (code cells, keycaps, the display, day cards, check boxes and the panels the fields sit on). The fields themselves are
// each platform's own text inputs (../web/motion/Inputs.tsx, ../native/motion/Inputs.tsx), laid over these drawings.
// The typing keyboards are in ./keyboards.ts. Every material keeps its colours in the light and the dark page.
import { glow, recess, round, shade, slab, type Tone } from './material';
import { erase, circle, clamp, easeBack, easeOut, ellipse, group, hump, label, lerp, line, mix, n2, path, rand, range, rect, scaleAt, tick, type Scene, type Shape, type StageLook } from './scene';

export { buddy, cat as companion, garden, keyAt, laser, melody, typewriter, type KeyboardLook } from './keyboards';

// Dates. Days are local dates at midnight.
export const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
/** Six weeks from the Monday on or before the 1st, so every month has the same height. */
export function monthGrid(year: number, month: number) {
  const first = new Date(year, month, 1);
  const start = addDays(first, -((first.getDay() + 6) % 7));
  return range(42).map((i) => addDays(start, i));
}
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const weekday = (d: Date) => WEEKDAYS[(d.getDay() + 6) % 7];
export const monthName = (d: Date) => d.toLocaleDateString('en-AU', { month: 'long', year: 'numeric' });
export const fullDate = (d: Date) => d.toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' });

/** Search: items whose label holds every word of the query, in any order and case. */
export interface SearchItem { id: string; label: string; hint?: string }
export const matches = (item: SearchItem, query: string) =>
  query.toLowerCase().split(/\s+/).filter(Boolean).every((w) => `${item.label} ${item.hint ?? ''}`.toLowerCase().includes(w));

/** A character count that warns in the last tenth before the limit. */
export const countTone = (n: number, max: number) => (n > max ? 'weak' : n > max * 0.9 ? 'warn' : 'muted');

// Panels. A field or list sits on a panel drawn to its own size (<Stage look={…}>), so the material grows with what it
// holds. `dark` panels give the text on them the dark look's colours. The panel leaves its edges for its shadow.
const panel = (dark: boolean, draw: (w: number, h: number) => Shape[]): StageLook => ({ fill: 'transparent', dark, draw });
/** A soft white line along the top edge of a panel, where the light catches it. */
const rim = (w: number, h: number, r: number, o = 0.7): Shape =>
  rect(4.5, 4.5, w - 9, h - 11, r, { stroke: { down: true, stops: [['#ffffff', 0, o], ['#ffffff', 0.3, 0.05], ['#ffffff', 1, 0]] }, sw: 1.5 });

/** Thick dark glass with a coloured light behind its lower edge. */
const glassPanel = (tint: string, r = 22) => panel(true, (w, h) => [
  group([rect(22, h - 26, w - 44, 18, 9, { fill: tint, o: 0.8 })], { blur: 12 }),
  rect(4, 4, w - 8, h - 10, r, { fill: { down: true, stops: ['#22202e', '#0f0e16'] }, stroke: { down: true, stops: [['#ffffff', 0, 0.32], ['#ffffff', 0.55, 0.05], [tint, 1, 0.9]] }, sw: 1.2 }),
  rect(5, 5, w - 10, Math.min(36, h / 3), r - 1, { fill: { down: true, stops: [['#ffffff', 0, 0.1], ['#ffffff', 1, 0]] } }),
]);
const IRIS = '#8f7bff';
const ROSE = '#ff6f9e';
/** The to-do card: glass lit violet from below. */
export const glowCard = glassPanel(IRIS);
/** The month card: glass lit rose from below. */
export const roseCard = glassPanel(ROSE);
/** Glossy blue ice, thick and rounded. */
export const iceCard = panel(false, (w, h) => [
  shade(w / 2, h - 6, w * 0.46, 8, 0.3, '#14466e'),
  rect(4, 9, w - 8, h - 14, 22, { fill: '#5b9fc4' }),
  rect(4, 4, w - 8, h - 14, 22, { fill: { angle: 70, stops: ['#e8f8fe', '#b4e0f2', '#86c4e0'] } }),
  rim(w, h, 21, 0.95),
  ellipse(w * 0.3, 14, w * 0.22, 5, { fill: '#ffffff', o: 0.45 }),
]);
/** A plum card with a soft sheen, for the drawing tools. */
export const plumCard = panel(true, (w, h) => [
  shade(w / 2, h - 4, w * 0.48, 7, 0.35, '#1a0f1e'),
  rect(4, 4, w - 8, h - 10, 24, { fill: { angle: 70, stops: ['#45304b', '#2e1f33', '#24182a'] } }),
  rim(w, h, 23, 0.25),
]);
/** Soft clay: raised by light from the upper left and shade at the lower right. */
const clay = (base: string, dark: string, r: number) => panel(false, (w, h) => [
  group([rect(10, 12, w - 16, h - 18, r, { fill: dark, o: 0.55 })], { blur: 7 }),
  group([rect(4, 4, w - 16, h - 18, r, { fill: '#ffffff', o: 0.9 })], { blur: 5 }),
  rect(6, 6, w - 14, h - 16, r, { fill: { angle: 45, stops: [mix(base, '#ffffff', 0.35), base] } }),
]);
/** Soft sage clay, for settings. */
export const clayCard = clay('#e3e8df', '#a3ad9d', 20);
/** One porcelain tile, raised, for one wheel of a date. */
export const tile = panel(false, (w, h) => [
  ...clay('#f2eee6', '#bdb19c', 18).draw!(w, h),
  rect(10, h / 2 - 22, w - 22, 40, 12, { fill: { down: true, stops: ['#e4dccd', '#f7f3ec'] }, stroke: { down: true, stops: [['#a89a80', 0, 0.6], ['#ffffff', 1, 0.9]] }, sw: 1.2 }),
]);
/** A calculator's body: warm grey plastic with a moulded edge. */
export const calcBody = panel(true, (w, h) => [
  shade(w / 2, h - 5, w * 0.48, 8, 0.45),
  rect(4, 8, w - 8, h - 13, 22, { fill: '#1d1f24' }),
  rect(4, 4, w - 8, h - 14, 22, { fill: { down: true, stops: ['#4d5059', '#363940', '#2b2d33'] } }),
  rim(w, h, 21, 0.35),
]);
/** The counter's housing: deep green glass, darker at the top and bottom like a drum. */
export const drum = panel(true, (w, h) => [
  shade(w / 2, h - 4, w * 0.46, 8, 0.4, '#0b2418'),
  rect(4, 4, w - 8, h - 10, 22, { fill: { down: true, stops: ['#0d2a1d', '#2a6a4c', '#327a58', '#2a6a4c', '#0d2a1d'] }, stroke: '#0b2418', sw: 1 }),
  rect(12, h / 2 - 27, w - 24, 50, 12, { fill: { down: true, stops: [['#ffffff', 0, 0.16], ['#ffffff', 1, 0.04]] }, stroke: { down: true, stops: [['#ffffff', 0, 0.5], ['#ffffff', 1, 0.1]] }, sw: 1 }),
  rim(w, h, 21, 0.35),
]);
/** The lit band that glides to the chosen row of a list on rose glass (`roseCard`). */
export const roseBand = panel(true, (w, h) => [
  group([rect(8, 6, w - 16, h - 12, (h - 12) / 2, { fill: ROSE, o: 0.6 })], { blur: 7 }),
  rect(2, 3, w - 4, h - 6, (h - 6) / 2, { fill: { angle: 0, stops: [['#ffffff', 0, 0.24], ['#ffffff', 1, 0.06]] }, stroke: '#ffffff', sw: 1, o: 0.9 }),
]);

/** The parts of a text field: the panel it sits on (optional) and its own well. A `shadow` lies under the well, which
 *  drops onto it while the field has focus; `strips` draws results as outlined strips that drop in one by one; `payoff`
 *  plays across the top of the card when a result is picked (`f.v` 0 to 1). */
export interface FieldLook { card?: StageLook; well: StageLook; /** The well's corner radius, which the focus ring follows. */ round: number; /** The well of a search field while it is in use. */ lit?: StageLook; shadow?: StageLook; strips?: boolean; payoff?: Scene }
/** A crack of light that runs across the ice and frosts over as it fades. */
const frost: Scene = {
  h: 72,
  draw(f) {
    if (f.v <= 0 || f.v >= 1) return [];
    const reveal = f.w * easeOut(clamp(f.v * 1.7));
    const fade = 1 - clamp((f.v - 0.55) / 0.45);
    const pts = range(13).map((i) => [8 + (i / 12) * (f.w - 16), 34 + (rand(i, 3) - 0.5) * 20]);
    const crack = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${n2(x)} ${n2(y)}`).join('');
    const twigs = pts.slice(1, -1).filter((_, i) => i % 2 === 0).map(([x, y], i) =>
      `M${n2(x)} ${n2(y)}l${n2(8 + rand(i, 5) * 8)} ${n2((i % 2 ? 1 : -1) * (8 + rand(i, 6) * 8))}`).join('');
    const clip = `M0 0H${n2(reveal)}V${f.h}H0Z`;
    return [
      group([
        group([path(crack, { stroke: '#ffffff', sw: 5 })], { blur: 4, o: 0.7 }),
        path(crack, { stroke: '#ffffff', sw: 1.4 }),
        path(twigs, { stroke: '#ffffff', sw: 1.2, o: 0.8 }),
        ...pts.map(([x, y], i) => circle(x, y, 1.5 + rand(i, 9) * 2, { fill: '#ffffff', o: 0.9 })),
      ], { clip, o: fade }),
      rect(reveal - 40, 6, 40, f.h - 12, 20, { fill: { angle: 0, stops: [['#ffffff', 0, 0], ['#ffffff', 1, 0.35 * fade]] } }),
    ];
  },
};
/** A field cut into deep blue ice. */
export const iceField: FieldLook = {
  round: 24,
  card: iceCard,
  payoff: frost,
  well: panel(true, (w, h) => [
    rect(0, 0, w, h, h / 2, { fill: { down: true, stops: ['#0e3a5c', '#225f88'] } }),
    rect(1, 1, w - 2, h - 2, h / 2 - 1, { stroke: { down: true, stops: [['#000000', 0, 0.4], ['#ffffff', 1, 0.6]] }, sw: 1.5 }),
  ]),
};
/** A cream box with a hard black shadow, as printed. */
export const brutField: FieldLook = {
  round: 4,
  well: panel(false, (w, h) => [rect(1.25, 1.25, w - 2.5, h - 2.5, 2, { fill: '#fffbea', stroke: '#141414', sw: 2.5 })]),
  lit: panel(false, (w, h) => [rect(1.25, 1.25, w - 2.5, h - 2.5, 2, { fill: '#ffd93b', stroke: '#141414', sw: 2.5 })]),
  shadow: panel(false, (w, h) => [rect(0, 0, w, h, 2, { fill: '#141414' })]),
  strips: true,
};
/** A lime well in a plum card. */
export const plumField: FieldLook = {
  round: 16,
  card: plumCard,
  well: panel(false, (w, h) => [
    rect(0, 0, w, h, 16, { fill: { down: true, stops: ['#e2f29d', '#cfe57f'] } }),
    rect(1, 1, w - 2, h - 2, 15, { stroke: { down: true, stops: [['#ffffff', 0, 0.8], ['#7a8c2c', 1, 0.5]] }, sw: 1.5 }),
  ]),
};
/** A capsule of dark glass, lit violet. */
export const glowField: FieldLook = { round: 26, well: glassPanel(IRIS, 26) };

// Checks and dots: `f.v` 0 to 1 is how checked, already sprung by the component; `f.press` is the finger on it.

const GREEN: Tone = ['#8ef0b4', '#22b366', '#0f7a43'];
const SAGE: Tone = ['#7fbf9c', '#2f7a57', '#1b4a34'];
/** The tick waits for the box to fill. */
const part2 = (k: number) => clamp((k - 0.35) / 0.65);
const press = (x: number, y: number, f: { press: number }, k: number, pop = 0.1) => scaleAt(x, y, 1 - f.press * 0.12 + hump(k) * pop);

/** A box pressed into the surface that fills with green gloss while its tick draws. The default checkbox. */
export const tickBox: Scene = {
  w: 28, h: 28, bleed: 6,
  draw(f) {
    const k = clamp(f.v);
    return [group([
      ...recess(3, 3, 22, 22, 7, { down: true, stops: ['#dfe3ea', '#ffffff'] }),
      group([rect(2, 4, 24, 23, 7, { fill: GREEN[2] }), rect(2, 2, 24, 23, 7, { fill: round(GREEN) }), ellipse(9, 7, 5, 2.4, { fill: '#ffffff', o: 0.6 })], { o: clamp(k * 2) }),
      tick(14, 14, 15, '#ffffff', part2(k)),
    ], { t: press(14, 14, f, k) })];
  },
};
/** A hollow ring of glass that lights up with a tick and a ring of light. For the to-do card. */
export const glowTick: Scene = {
  w: 30, h: 30, bleed: 14,
  draw(f) {
    const k = clamp(f.v);
    return [
      glow(15, 15, 20, IRIS, 0.6 * k),
      circle(15, 15, lerp(12, 24, easeOut(k)), { stroke: IRIS, sw: 2 * (1 - k), o: k > 0.02 && k < 0.98 ? 1 - k : 0 }),
      group([
        circle(15, 15, 12, { fill: { down: true, stops: [['#ffffff', 0, 0.12], ['#ffffff', 1, 0.02]] }, stroke: { down: true, stops: [['#ffffff', 0, 0.75], ['#ffffff', 1, 0.25]] }, sw: 1.6 }),
        circle(15, 15, 12, { fill: { radial: true, x: 0.35, y: 0.3, stops: ['#c9bcff', IRIS, '#5a43d6'] }, o: clamp(k * 1.6) }),
        tick(15, 15.5, 13, '#ffffff', part2(k)),
      ], { t: press(15, 15, f, k, 0.14) }),
    ];
  },
};
/** A square pressed into soft clay that fills with deep green. */
export const clayBox: Scene = {
  w: 28, h: 28, bleed: 6,
  draw(f) {
    const k = clamp(f.v);
    return [group([
      group([rect(3, 3, 22, 22, 7, { fill: '#9aa494' })], { blur: 1.5 }),
      rect(4.5, 4.5, 21, 21, 6, { fill: { angle: 45, stops: ['#d3d9cf', '#eef1ec'] } }),
      rect(3, 3, 22, 22, 7, { fill: round(SAGE), o: clamp(k * 2) }),
      tick(14, 14, 14, '#ffffff', part2(k)),
    ], { t: press(14, 14, f, k) })];
  },
};
/** A round hollow in soft clay; a green bead drops into it. */
export const clayDot: Scene = {
  w: 28, h: 28, bleed: 6,
  draw(f) {
    const k = clamp(f.v);
    return [group([
      group([circle(13.5, 13.5, 11, { fill: '#9aa494' })], { blur: 1.5 }),
      circle(14.5, 14.5, 10.5, { fill: { angle: 45, stops: ['#d3d9cf', '#eef1ec'] } }),
      group([circle(14, 14, 6.5, { fill: round(SAGE) }), circle(12, 11.5, 2, { fill: '#ffffff', o: 0.7 })], { t: scaleAt(14, 14, easeBack(k)), o: k > 0.02 ? 1 : 0 }),
    ], { t: press(14, 14, f, k, 0) })];
  },
};
/** A round hollow with a glossy bead that pops in. The default radio dot. */
export const radioDot: Scene = {
  w: 28, h: 28, bleed: 6,
  draw(f) {
    const k = clamp(f.v);
    return [group([
      circle(14, 14, 12, { fill: { down: true, stops: [['#000000', 0, 0.3], ['#ffffff', 1, 0.5]] } }),
      circle(14, 14, 10.5, { fill: { down: true, stops: ['#dfe3ea', '#ffffff'] } }),
      group([circle(14, 14, 7, { fill: round(GREEN) }), circle(11.8, 11.5, 2.2, { fill: '#ffffff', o: 0.7 })], { t: scaleAt(14, 14, easeBack(k)), o: k > 0.02 ? 1 : 0 }),
    ], { t: press(14, 14, f, k, 0) })];
  },
};

/** A ring of light on rose glass, for the city list: hollow when off, a white dot in it when chosen. */
export const roseDot: Scene = {
  w: 28, h: 28, bleed: 6,
  draw(f) {
    const k = clamp(f.v);
    return [group([
      circle(14, 14, 9, { stroke: '#ffffff', sw: 2, o: 0.55 + k * 0.45 }),
      glow(14, 14, 12, ROSE, k * 0.8),
      circle(14, 14, 4.5, { fill: '#ffffff', t: scaleAt(14, 14, easeBack(k)), o: k > 0.02 ? 1 : 0 }),
    ], { t: press(14, 14, f, k, 0) })];
  },
};

/** Cells of dark glass for a one-time code. `f.text` the code, `f.n` its length, `f.v2` focus (0 to 1), `f.v` how far
 *  done (sprung: a light runs across and the rims go rainbow), `f.press` a pulse after each digit. */
export const RAINBOW = ['#ff9a5a', '#ff6f9e', '#b98bff', '#5aa8ff', '#4fe3c1', '#ffd35a'];
export const codeCells: Scene = {
  h: 96, bleed: 20,
  draw(f) {
    const n = f.n || 6;
    const gap = 8;
    const cw = Math.min(46, (f.w - gap * (n - 1)) / n);
    const ch = 58;
    const all = n * cw + (n - 1) * gap;
    const x0 = (f.w - all) / 2;
    const y = 6;
    const done = clamp(f.v);
    const typed = f.text.length;
    const at = Math.min(typed, n - 1);
    const sweep = lerp(x0 - 60, x0 + all + 60, done);
    return [
      ...range(n).flatMap((i) => {
        const x = x0 + i * (cw + gap);
        const on = i < typed;
        const c = RAINBOW[i % RAINBOW.length];
        const pop = on && i === typed - 1 ? 1 + f.press * 0.25 : 1;
        return [
          ...(on ? [glow(x + cw / 2, y + ch - 4, cw * 0.8, c, 0.3 + done * 0.35)] : []),
          rect(x, y, cw, ch, 11, { fill: { down: true, stops: ['#1d1e2a', '#0b0c12'] }, stroke: on ? { down: true, stops: [[c, 0, 1], [c, 1, 0.35]] } : { down: true, stops: [['#ffffff', 0, 0.3], ['#ffffff', 1, 0.06]] }, sw: 1.5 }),
          rect(x + 2, y + 2, cw - 4, ch * 0.42, 9, { fill: { down: true, stops: [['#ffffff', 0, 0.12], ['#ffffff', 1, 0]] } }),
          ...(on ? [label(x + cw / 2, y + ch / 2 + 9, 26, f.text[i], '#ffffff', { face: 'mono', t: scaleAt(x + cw / 2, y + ch / 2, pop) })] : []),
          ...(i === at && typed < n ? [
            rect(x - 2.5, y - 2.5, cw + 5, ch + 5, 13, { stroke: '#ffffff', sw: 2, o: f.v2 }),
            line(x + cw / 2, y + 18, x + cw / 2, y + ch - 18, '#ffffff', 2, { o: f.v2 }),
          ] : []),
        ];
      }),
      group([rect(sweep - 26, y - 4, 52, ch + 8, 0, { fill: { stops: [['#ffffff', 0, 0], ['#ffffff', 0.5, 0.55], ['#ffffff', 1, 0]] } })],
        { clip: `M${x0} ${y}h${all}v${ch}h${-all}Z`, o: hump(done) }),
      rect(x0 - 7, y - 7, all + 14, ch + 14, 16, { stroke: { stops: RAINBOW }, sw: 1.5, o: done }),
      label(f.w / 2, 90, 12, done > 0.5 ? '✓ CODE COMPLETE' : `ENTER THE ${n}-DIGIT CODE`, done > 0.5 ? '#bff5df' : '#9a9cb8', { face: 'mono', spacing: 1.5 }),
    ];
  },
};

/** One calculator keycap. `f.text` its label, `f.n` 1 for a function key (orange), `f.press` the finger: the cap sinks into
 *  its well and light spills out under it. */
const IVORY: Tone = ['#fffaf0', '#ece3cf', '#b9ab8e'];
const ORANGE: Tone = ['#ffc58a', '#f2852e', '#b65310'];
export const keycap: Scene = {
  w: 72, h: 58, bleed: 10,
  draw(f) {
    const fn = f.n === 1;
    const p = clamp(f.press);
    const depth = 7 - p * 5;
    const y = 4 + (7 - depth);
    return [
      ...recess(2, 7, 68, 48, 13, { down: true, stops: ['#0d0e11', '#202228'] }),
      glow(36, 50, 34, fn ? '#ffb070' : '#fff1c9', 0.55 * p),
      ...slab(6, y, 60, 39, 11, fn ? ORANGE : IVORY, depth),
      f.text === '⌫' ? erase(36, y + 19.5, '#ffffff', 1.5) : label(36, y + 27, 21, f.text, fn ? '#ffffff' : '#3b3128', { face: 'mono' }),
    ];
  },
};
/** A calculator's display: grey-green liquid crystal behind glass. `f.text` the number and, after a space, its unit, `f.press` a pulse as a digit lands. */
export const lcd: Scene = {
  h: 66, bleed: 4,
  draw(f) {
    // Every character sits in its own slot over an unlit 8, as on a segment display, so the 8s line up with the digits.
    // The unit stands smaller at the right; the slots shrink rather than drop a digit.
    const [number = '', unit = ''] = f.text.split(' ');
    const right = f.w - 18 - (unit ? unit.length * 11 + 8 : 0);
    const chars = [...(number || '0')];
    const slots = Math.max(chars.length, Math.floor((right - 18) / 22));
    const step = (right - 18) / slots;
    const size = Math.min(34, step * 1.55);
    const at = (i: number) => right - step * (i + 0.5);
    return [
      ...recess(2, 3, f.w - 4, 60, 12, { down: true, stops: ['#9fb184', '#c3d0a4'] }),
      ...range(slots).map((i) => label(at(i), 46, size, '8', '#1f2a14', { face: 'mono', o: 0.07 })),
      group(chars.map((ch, i) => label(at(chars.length - 1 - i), 46, size, ch, '#1f2a14', { face: 'mono', o: f.text ? 1 : 0.4 })), { t: scaleAt(right, 34, 1 + f.press * 0.06) }),
      ...(unit ? [label(f.w - 18, 46, 18, unit, '#1f2a14', { anchor: 'end', face: 'mono' })] : []),
      path(`M6 6H${f.w * 0.55}L${f.w * 0.42} 60H6Z`, { fill: { angle: 60, stops: [['#ffffff', 0, 0.3], ['#ffffff', 1, 0]] } }),
    ];
  },
};

/** A day on a paper card. `f.text` "Mon 5", `f.v` chosen (sprung): the card turns white with a red frame and a red line. */
const RED = '#c8333b';
export const dayCard: Scene = {
  w: 56, h: 86, bleed: 8,
  draw(f) {
    const k = clamp(f.v);
    const [wd, date] = f.text.split(' ');
    return [
      shade(28, 82, 24, 5, 0.22 + k * 0.15, '#5a4220'),
      rect(3, 4, 50, 76, 10, { fill: '#d8cbb0' }),
      rect(3, 2, 50, 76, 10, { fill: { down: true, stops: ['#fbf6ea', '#ede3cf'] } }),
      rect(3, 2, 50, 76, 10, { fill: '#ffffff', stroke: RED, sw: 2.5, o: k }),
      label(28, 22, 11, wd.toUpperCase(), k > 0.5 ? RED : '#8c7f69', { spacing: 0.5 }),
      label(28, 56, 30, date, '#2a231c', { face: 'serif' }),
      line(18, 66, 38, 66, RED, 2.5, { o: k, dash: '20', dashOffset: 20 * (1 - k) }),
    ];
  },
};
/** The chosen day's glass bead, lit rose. `f.v` pops it in. */
export const dayBead: Scene = {
  w: 40, h: 40, bleed: 10,
  draw(f) {
    const k = clamp(f.v);
    return [group([
      glow(20, 22, 26, ROSE, 0.7),
      circle(20, 20, 17, { fill: { radial: true, x: 0.35, y: 0.28, stops: ['#ffc2d6', ROSE, '#b8306a'] }, stroke: '#ffffff', sw: 1, o: 0.95 }),
      ellipse(14, 12, 6, 3, { fill: '#ffffff', o: 0.55 }),
    ], { t: scaleAt(20, 20, easeBack(k)), o: k > 0.02 ? 1 : 0 })];
  },
};

/** The place each field is shown in: its light and background. */
const dots = (color: string, o: number) => (w: number, h: number) =>
  range(Math.ceil(w / 14) * Math.ceil(h / 14)).map((i) => circle((i % Math.ceil(w / 14)) * 14 + 7, Math.floor(i / Math.ceil(w / 14)) * 14 + 7, 1, { fill: color, o }));
export const stages: Record<string, StageLook> = {
  code: { fill: '#06070b', dark: true, draw: (w, h) => [group([circle(w * 0.25, h * 0.3, 70, { fill: '#5a3cff', o: 0.35 }), circle(w * 0.8, h * 0.75, 80, { fill: '#0fb5a0', o: 0.25 })], { blur: 40 })] },
  caption: { fill: { down: true, stops: ['#fbf4e6', '#f1e6d0'] }, draw: dots('#8a6f8f', 0.18) },
  calculator: { fill: { radial: true, y: 0.3, r: 0.9, stops: ['#eceae4', '#cfccc2'] } },
  ice: { fill: { angle: 120, stops: ['#cfe9fb', '#eaf6fc', '#d7d2f6'] } },
  brut: { fill: '#fbf6e6', draw: (w, h) => [...dots('#141414', 0.22)(w, h), rect(w - 70, h - 46, 52, 22, 0, { fill: '#e4f45a', stroke: '#141414', sw: 2 }), rect(18, 20, 22, 22, 0, { fill: '#2f42e8', stroke: '#141414', sw: 2 })] },
  tasks: { fill: '#07070c', dark: true, draw: (w, h) => [group([circle(w * 0.7, h * 0.2, 80, { fill: '#6a4cff', o: 0.4 }), circle(w * 0.2, h * 0.9, 70, { fill: '#ff4f8b', o: 0.22 })], { blur: 44 })] },
  settings: { fill: { down: true, stops: ['#eef1eb', '#dde3d8'] } },
  week: { fill: { down: true, stops: ['#f7f2e7', '#ece2cf'] }, draw: dots('#8c7f69', 0.16) },
  reps: { fill: { radial: true, y: 0.4, r: 0.9, stops: ['#f4f0e4', '#dfe7d9'] } },
  city: { fill: '#0b0709', dark: true, draw: (w, h) => [group([circle(w * 0.5, h * 0.85, 90, { fill: '#ff4f86', o: 0.35 })], { blur: 44 })] },
  month: { fill: '#0a070b', dark: true, draw: (w, h) => [group([circle(w * 0.3, h * 0.2, 80, { fill: '#ff6f9e', o: 0.3 }), circle(w * 0.8, h, 80, { fill: '#9a5cff', o: 0.25 })], { blur: 44 })] },
  wheels: { fill: { angle: 45, stops: ['#e9e6dc', '#d9d3c4'] } },
};
