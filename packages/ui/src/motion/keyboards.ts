// Typing keyboards, for <TypingScene look={…}>: a display that shows what is typed and a keyboard whose keys go down as
// they are typed, by the real keyboard or by a tap on the drawn one. A frame carries `vel` 1 while Shift is on, `text` (what is typed), `v` the
// field's focus (0 to 1), `press` a pulse from 1 to 0 after each key, `over` -1 to 0 after a delete and `v2` the
// reaction to Enter (0 to 1, it plays while between). The real text input lies over `screen`.
import { confetti, glow, round, shade, slab, type Tone } from './material';
import { disc, erase, box, circle, clamp, easeBack, easeOut, ellipse, group, hump, label, lerp, line, mix, n2, path, polar, rand, range, rays, rect, scaleAt, turn, type Frame, type Paint, type Scene, type Shape } from './scene';

export interface KeyboardLook extends Scene {
  w: number;
  /** Top of the keyboard's first row. */
  top: number;
  /** Where the text input lies: x, y, width, height. */
  screen: [number, number, number, number];
}
interface Key { k: string; x: number; y: number; w: number; h: number }

/** The keys, laid out from `top` within x 22 to 278, as on a phone: three rows of letters, the last between Shift and
 *  Delete, then punctuation, space and Enter. The rows end 127 below `top`; keys are
 *  as wide as ten to a row allows, and taller than wide for a thumb. */
const PLATE: [number, number] = [10, 280];
function layout(top: number): Key[] {
  const g = 3;
  const kw = (272 - 9 * g) / 10;
  const h = 28;
  const p = kw + g;
  const x0 = 14;
  const row = (s: string, x: number, y: number) => [...s].map((k, i) => ({ k, x: x + i * p, y, w: kw, h }));
  return [
    ...row('qwertyuiop', x0, top), ...row('asdfghjkl', x0 + p / 2, top + 33),
    { k: '⇧', x: x0, y: top + 66, w: p * 1.5 - g, h }, ...row('zxcvbnm', x0 + p * 1.5, top + 66), { k: '⌫', x: x0 + p * 8.5, y: top + 66, w: p * 1.5 - g, h },
    ...row(',.', x0, top + 99), { k: ' ', x: x0 + p * 2, y: top + 99, w: p * 5 - g, h }, { k: '⏎', x: x0 + p * 7, y: top + 99, w: p * 3 - g, h },
  ];
}
/** The plate the keys sit in, with an even margin round them. */
const plate = (top: number, fill: Paint, stroke?: string) => rect(PLATE[0], top - 8, PLATE[1], 143, 14, { fill, stroke, sw: 1 });
/** The key under a point in the scene's own units, or nothing. */
export const keyAt = (look: KeyboardLook, x: number, y: number) =>
  layout(look.top).find((k) => x >= k.x - 1.5 && x <= k.x + k.w + 1.5 && y >= k.y - 2.5 && y <= k.y + k.h + 2.5)?.k;

/** How far a key is down: the last letter typed, Delete after a delete, Enter after Enter. */
function down(k: string, f: Frame) {
  if (k === '⌫') return -f.over;
  if (k === '⏎') return hump(f.v2);
  if (k === '⇧') return f.vel;
  const last = f.text.slice(-1).toLowerCase();
  return last === k && f.over === 0 ? f.press : 0;
}
const live = (f: Frame) => (f.v2 > 0 && f.v2 < 1 ? f.v2 : 0);
const shown = (k: string) => (k === ' ' ? '' : k.toUpperCase());

/** A key's name with its middle at `y`; Shift, Delete and Enter are drawn, as fonts have them thin or tiny. */
const name = (key: Key, y: number, ink: string, face?: 'serif' | 'mono'): Shape => {
  const x = key.x + key.w / 2;
  if (key.k === '⇧') return path(`M${n2(x)} ${n2(y - 6)}l6.5 6.5h-3.5v5h-6v-5h-3.5Z`, { stroke: ink, sw: 1.5 });
  if (key.k === '⌫') return erase(x, y, ink);
  if (key.k === '⏎') return path(`M${n2(x + 7)} ${n2(y - 5)}v5h-14m4.5-4.5l-4.5 4.5l4.5 4.5`, { stroke: ink, sw: 1.8 });
  return label(x, y + 4.6, 13, shown(key.k), ink, { face });
};

/** A keyboard of slab keys: each key's side shrinks as it goes down and light spills out under it. */
function board(f: Frame, top: number, cap: Tone, lit: (k: string) => Tone, ink: string, glowColor: string, face?: 'serif' | 'mono'): Shape[] {
  const keys = layout(top);
  const up = keys.filter((key) => down(key.k, f) <= 0.02);
  // Keys at rest: a row of them shares one path per part, as a gradient that runs down looks the same on each.
  const rows = [...new Set(up.map((key) => key.y))].flatMap((y) => {
    const row = up.filter((key) => key.y === y);
    const part = (dy: number, inset: number, r: number) => row.map((key) => box(key.x + inset, y + dy, key.w - 2 * inset, key.h - 3 - 2 * inset, r)).join('');
    return [
      path(part(3.5, 0, 5), { fill: cap[2] }),
      path(part(0, 0, 5), { fill: { down: true, stops: [[mix(cap[0], cap[1], 0.35), 0], [cap[1], 0.5], [mix(cap[1], cap[2], 0.3), 1]] } }),
      path(part(1, 1, 4), { stroke: { down: true, stops: [['#ffffff', 0, 0.75], ['#ffffff', 0.35, 0.1], ['#000000', 1, 0.12]] }, sw: 1.5 }),
      ...row.map((key) => name(key, y + 12.5, ink, face)),
    ];
  });
  return [...rows, ...keys.filter((key) => !up.includes(key)).flatMap((key) => {
    const d = clamp(down(key.k, f));
    const depth = 3.5 - d * 2.5;
    const y = key.y + (3.5 - depth);
    return [
      glow(key.x + key.w / 2, key.y + key.h, Math.min(key.w, 30) + 6, glowColor, 0.7 * d),
      ...slab(key.x, y, key.w, key.h - 3, 5, d > 0.05 ? lit(key.k) : cap, depth),
      name(key, y + 12.5, ink, face),
    ];
  })];
}
/** What is typed fits a line `width` wide: its end shows. */
const tail = (text: string, step: number, width: number) => [...text].slice(-Math.max(1, Math.floor(width / step)));
const HINT = 'Tap here and type';

const heart = (x: number, y: number, s: number) =>
  `M${n2(x)} ${n2(y + 6 * s)}C${n2(x - 9 * s)} ${n2(y)} ${n2(x - 7 * s)} ${n2(y - 7 * s)} ${n2(x)} ${n2(y - 3 * s)}C${n2(x + 7 * s)} ${n2(y - 7 * s)} ${n2(x + 9 * s)} ${n2(y)} ${n2(x)} ${n2(y + 6 * s)}Z`;

/** A typewriter: round black keys in chrome rings, a typebar that rises to strike, letters inked on a sheet of paper.
 *  Enter swings the carriage back with a ding. */
/** Round keys in chrome rings, dished so the light falls on their lower edge. Keys at rest share one path per part. */
function typeKeys(f: Frame): Shape[] {
  const cap = (key: Key, y: number, inset: number) => {
    const w = Math.max(key.w, 25);
    const r = 12.5 - inset;
    return box(key.x + key.w / 2 - w / 2 + inset, y - r, w - 2 * inset, 2 * r, r);
  };
  const parts = (keys: Key[], y: number, color: Tone, ink = '#f4efe4'): Shape[] => [
    path(keys.map((key) => cap(key, y + 2, 0)).join(''), { fill: '#6b5f49', o: 0.35 }),
    path(keys.map((key) => cap(key, y, 0)).join(''), { fill: { down: true, stops: ['#f1f3f7', '#7d8594'] } }),
    path(keys.map((key) => cap(key, y, 2)).join(''), { fill: { down: true, stops: [color[2], color[1], color[0]] } }),
    ...keys.map((key) => name(key, y, ink, 'serif')),
  ];
  const keys = layout(132);
  const up = keys.filter((key) => key.k !== '⌫' && down(key.k, f) <= 0.02);
  return [
    ...[...new Set(up.map((key) => key.y))].flatMap((y) => parts(up.filter((key) => key.y === y), y + 14, INK_KEY)),
    ...keys.filter((key) => !up.includes(key)).flatMap((key) => {
      const d = clamp(down(key.k, f));
      // Shift stays down and turns ivory while it is on.
      if (key.k === '⇧') return parts([key], key.y + 16, ['#fffaf0', '#efe2c2', '#c9b487'], '#2a2118');
      return [glow(key.x + key.w / 2, key.y + key.h, Math.min(key.w, 30) + 4, '#ffcf7a', 0.6 * d), ...parts([key], key.y + 14 + d * 2, key.k === '⌫' ? ['#e57a7a', '#a8232d', '#5c0c12'] : INK_KEY)];
    }),
  ];
}
const INK_KEY: Tone = ['#5b5e66', '#22242a', '#050608'];
export const typewriter: KeyboardLook = {
  w: 300, h: 267, top: 132, screen: [50, 10, 200, 80], bleed: 10, sound: 'click',
  stage: { fill: { radial: true, y: 0.3, r: 0.9, stops: ['#fffdf8', '#f1ebdf', '#ddd3c1'] } },
  draw(f) {
    const b = live(f);
    const swing = -26 * hump(b);
    const letters = tail(f.text, 16, 176);
    const strike = f.over === 0 ? hump(f.press) : 0;
    const bar = (f.text.toLowerCase().charCodeAt(f.text.length - 1) || 0) % 21;
    return [
      group([
        shade(150, 96, 108, 6, 0.25, '#5a4a2a'),
        rect(50, 4, 200, 90, 3, { fill: { down: true, stops: ['#ffffff', '#f7f3ea'] } }),
        line(62, 30, 238, 30, '#e7ded0', 1),
        ...(letters.length ? letters.map((ch, i) => {
          const last = i === letters.length - 1;
          return label(150 - (letters.length * 16) / 2 + 16 * (i + 0.5), 62 + (last ? f.press * 1.5 : 0), 24, ch, '#1d1b18', { face: 'mono', o: last ? 1 - f.press * 0.45 : 1 });
        }) : [label(150, 60, 15, HINT, '#a79d8b', { face: 'serif' })]),
        ...(f.v > 0.5 ? [line(150 + (letters.length * 16) / 2 + 3, 42, 150 + (letters.length * 16) / 2 + 3, 68, '#1d1b18', 1.6)] : []),
      ], { t: `translate(${n2(swing)} 0)` }),
      rect(36, 92, 228, 14, 7, { fill: { down: true, stops: ['#3a3c42', '#0c0d10', '#2a2b30'] } }),
      ...[30, 270].flatMap((x) => [circle(x, 99, 9, { fill: round(['#ffffff', '#b9c2d0', '#5d6676']) }), circle(x, 99, 3, { fill: '#5d6676' })]),
      ...range(21).map((i) => {
        const x = 62 + i * 8.8;
        const s = i === bar ? strike : 0;
        return line(x, 126, lerp(x, 150, s), lerp(110, 96, s), s > 0.05 ? '#5d6676' : '#9aa2b0', 1.6);
      }),
      rect(50, 124, 200, 4, 2, { fill: { down: true, stops: ['#ffffff', '#8b93a1'] } }),
      ...rays(262, 14, 8, b, '#c99a2e', 8, 2),
      ...typeKeys(f),
    ];
  },
};

/** A calico cat lies on the keyboard and watches the letters; it nods at each key and a heart pops on Enter. */
const CAP: Tone = ['#ffffff', '#fbf8fe', '#c3b2df'];
const PINK: Tone = ['#ffd6e0', '#ff9fb6', '#d9607e'];
function kitty(f: Frame, top: number): Shape[] {
  const cx = lerp(96, 214, clamp(f.text.length / 12));
  const b = live(f);
  const nod = f.press * 3;
  const hy = top - 30 + nod - hump(b) * 4;
  const happy = b > 0;
  const squint = f.over < 0;
  const head = `M${cx - 25} ${hy}a25 22 0 1 0 50 0a25 22 0 1 0 -50 0Z`;
  const eye = (x: number) => happy
    ? path(`M${x - 4} ${hy + 2}q4 -5 8 0`, { stroke: '#3b2a2a', sw: 2 })
    : group([ellipse(x, hy + 1, 3.6, squint ? 1.2 : 4.4, { fill: '#2c2124' }), circle(x + 1.2, hy - 1, 1.2, { fill: '#ffffff' })]);
  return [
    path(`M${cx + 22} ${top - 8}q22 -6 18 -30`, { stroke: '#f0a35e', sw: 7, t: turn(-f.press * 10, cx + 22, top - 8) }),
    ellipse(cx, top - 10, 32, 14, { fill: '#ffffff' }),
    group([
      path(`M${cx - 22} ${hy - 10}L${cx - 18} ${hy - 32}L${cx - 4} ${hy - 19}Z`, { fill: '#ffffff' }),
      path(`M${cx + 22} ${hy - 10}L${cx + 18} ${hy - 32}L${cx + 4} ${hy - 19}Z`, { fill: '#f0a35e' }),
      path(`M${cx - 19} ${hy - 14}L${cx - 17} ${hy - 26}L${cx - 9} ${hy - 19}Z`, { fill: '#ffc2cf' }),
      path(head, { fill: { radial: true, x: 0.4, y: 0.3, stops: ['#ffffff', '#fdf7f2', '#ead9cb'] } }),
      group([ellipse(cx + 16, hy - 12, 20, 15, { fill: '#f0a35e' }), ellipse(cx - 20, hy + 10, 8, 6, { fill: '#5a4136' })], { clip: head }),
      eye(cx - 9), eye(cx + 9),
      ellipse(cx - 15, hy + 8, 4, 2.4, { fill: '#ff9fb6', o: 0.6 }), ellipse(cx + 15, hy + 8, 4, 2.4, { fill: '#ff9fb6', o: 0.6 }),
      path(`M${cx - 1.6} ${hy + 5}h3.2l-1.6 2Z`, { fill: '#e0708a' }),
      path(`M${cx - 4} ${hy + 8}q2 2.4 4 0q2 2.4 4 0`, { stroke: '#3b2a2a', sw: 1.3 }),
      ...[-1, 1].flatMap((s) => [line(cx + s * 12, hy + 6, cx + s * 30, hy + 3, '#c9b5a6', 1), line(cx + s * 12, hy + 9, cx + s * 30, hy + 10, '#c9b5a6', 1)]),
    ], { t: turn((f.text.length % 2 ? 1 : -1) * f.press * 6, cx, hy + 20) }),
    ...[-14, 14].flatMap((dx, i) => {
      const y = top - 7 + (i === f.text.length % 2 ? f.press * 3 : 0);
      return [ellipse(cx + dx, y, 9, 6, { fill: '#ffffff', stroke: '#e7d9ce', sw: 1 }), line(cx + dx - 2.5, y + 1, cx + dx - 2.5, y + 4, '#d8c4b6', 1), line(cx + dx + 2.5, y + 1, cx + dx + 2.5, y + 4, '#d8c4b6', 1)];
    }),
    ...(b ? [path(heart(cx + 26, hy - 30 - b * 22, 1.4 + b * 0.5), { fill: '#ff6f91', o: 1 - b * 0.8 }), path(heart(cx - 30, hy - 22 - b * 16, 0.9), { fill: '#ff9fb6', o: 1 - b })] : []),
  ];
}
export const cat: KeyboardLook = {
  w: 300, h: 267, top: 122, screen: [22, 16, 256, 44], bleed: 10, sound: 'pop',
  stage: { fill: { angle: 35, stops: ['#efe3fb', '#f6e6f2', '#fde9df'] } },
  draw(f) {
    const letters = tail(f.text, 19, 226);
    const x0 = 36;
    return [
      shade(150, 263, 136, 6, 0.25, '#6b4a8a'),
      rect(4, 6, 292, 257, 22, { fill: { down: true, stops: ['#ffffff', '#fbf7fd'] }, stroke: '#eadff5', sw: 1 }),
      rect(22, 16, 256, 44, 12, { fill: '#fffaf7', stroke: f.v > 0.5 ? '#f290aa' : '#eadbe6', sw: 2 }),
      ...(letters.length ? letters.map((ch, i) => label(x0 + 19 * (i + 0.5), 46, 20, ch, i === letters.length - 1 ? '#e2587a' : '#3b2a33', {
        face: 'serif', t: i === letters.length - 1 ? scaleAt(x0 + 19 * (i + 0.5), 38, 1 + f.press * 0.3) : undefined,
      })) : [label(150, 44, 14, HINT, '#c2aebb', { face: 'serif' })]),
      ...(f.v > 0.5 ? [line(x0 + 19 * letters.length + 2, 27, x0 + 19 * letters.length + 2, 50, '#e2587a', 2)] : []),
      plate(122, { down: true, stops: ['#e9def6', '#d9cbee'] }),
      ...board(f, 122, CAP, () => PINK, '#7d6a99', '#ff9fb6'),
      ...kitty(f, 122),
    ];
  },
};

/** Each letter is set in a serif and grows a flower from its top; Enter throws petals. */
const PETALS = ['#e2503c', '#8c6bd9', '#f2a93b', '#d94f8a', '#4f8fd9', '#f06b4f'];
const LEAF: Tone = ['#f2fbe8', '#e9f3dd', '#a9bd92'];
const SPROUT: Tone = ['#d8f0c4', '#9fd27a', '#5c9a3c'];
export const garden: KeyboardLook = {
  w: 300, h: 267, top: 126, screen: [16, 66, 268, 48], bleed: 10, sound: 'tick',
  stage: { fill: { radial: true, y: 0.35, r: 0.9, stops: ['#fffbee', '#f5eed9', '#e6dcc0'] } },
  draw(f) {
    const letters = tail(f.text, 29, 250);
    const x0 = 150 - (letters.length * 29) / 2;
    const b = live(f);
    return [
      line(16, 112, 284, 112, '#c8bb98', 1),
      ...letters.flatMap((ch, i) => {
        const x = x0 + 29 * (i + 0.5);
        const color = PETALS[(ch.toLowerCase().charCodeAt(0) || 0) % PETALS.length];
        const grow = i === letters.length - 1 ? easeOut(1 - f.press) : 1;
        const tall = (30 + rand(i, 4) * 32) * grow;
        const top = 80 - tall;
        const sway = Math.sin(i * 1.7) * 2;
        return [
          label(x, 108, 26, ch.toUpperCase(), '#24432c', { face: 'serif' }),
          ...(ch.trim() ? [
            path(`M${n2(x)} 80Q${n2(x - 3)} ${n2(80 - tall / 2)} ${n2(x + sway)} ${n2(top)}`, { stroke: '#3f7a46', sw: 2 }),
            ellipse(x + 4, 80 - tall * 0.4, 5 * grow, 2.2 * grow, { fill: '#4f9455', t: turn(-35, x + 4, 80 - tall * 0.4) }),
            ellipse(x - 4, 80 - tall * 0.65, 4.5 * grow, 2 * grow, { fill: '#4f9455', t: turn(35, x - 4, 80 - tall * 0.65) }),
            group([
              ...range(6).map((p) => { const [px, py] = polar(x + sway, top, 7, p * 60 + i * 17); return circle(px, py, 6, { fill: { radial: true, x: 0.4, y: 0.35, stops: ['#ffffff', color] } }); }),
              circle(x + sway, top, 4.4, { fill: round(['#fff3b0', '#f5c133', '#b7830a']) }),
            ], { t: scaleAt(x + sway, top, easeBack(grow)) }),
          ] : []),
        ];
      }),
      ...(letters.length ? [] : [
        label(150, 104, 15, HINT, '#a89a76', { face: 'serif' }),
        ...[26, 54, 246, 274].flatMap((x, i) => [line(x, 112, x, 96 - i % 2 * 6, '#3f7a46', 2), ellipse(x - 4, 98 - i % 2 * 6, 4.5, 2, { fill: '#4f9455', t: turn(30, x - 4, 98 - i % 2 * 6) }), ellipse(x + 4, 101 - i % 2 * 6, 4.5, 2, { fill: '#4f9455', t: turn(-30, x + 4, 101 - i % 2 * 6) })]),
      ]),
      ...(f.v > 0.5 ? [line(x0 + 29 * letters.length + 3, 84, x0 + 29 * letters.length + 3, 110, '#24432c', 1.6)] : []),
      ...confetti(150, 50, b, 120, 20, PETALS),
      shade(150, 263, 140, 6, 0.2, '#5a6b3a'),
      plate(126, { down: true, stops: ['#edf3e4', '#dce8cf'] }, '#cbd9bb'),
      ...board(f, 126, LEAF, () => SPROUT, '#56704a', '#b6e08f', 'serif'),
    ];
  },
};

/** Each letter is a lit tile and a note on a staff, higher for later letters; Enter plays them back with a sweep. */
const NOTES = ['#4fe3c1', '#5aa8ff', '#b98bff', '#ffd35a', '#ff6f9e', '#7dffb0'];
const toneOf = (ch: string) => NOTES[(ch.toLowerCase().charCodeAt(0) || 0) % NOTES.length];
const SLATE_KEY: Tone = ['#46507a', '#262d48', '#10142a'];
export const melody: KeyboardLook = {
  w: 300, h: 267, top: 124, screen: [18, 14, 264, 40], bleed: 10, sound: 'tick',
  stage: { fill: { radial: true, y: 0.2, r: 1, stops: ['#22336a', '#111a3a', '#070b1c'] }, dark: true, draw: (w, h) => range(26).map((i) => circle(rand(i, 7) * w, rand(i, 8) * h, 0.6 + rand(i, 9), { fill: '#ffffff', o: 0.25 + rand(i, 3) * 0.4 })) },
  draw(f) {
    const tiles = tail(f.text.replace(/\s/g, ''), 66, 264).slice(-4);
    const notes = tail(f.text, 24, 220);
    const b = live(f);
    const head = lerp(40, 270, b);
    return [
      rect(4, 6, 292, 255, 18, { fill: { down: true, stops: ['#1a2342', '#0c1122'] }, stroke: { down: true, stops: [['#5aa8ff', 0, 0.5], ['#ffd35a', 1, 0.35]] }, sw: 1.2 }),
      ...range(4).flatMap((i) => {
        const x = 18 + i * 66;
        const ch = tiles[i];
        const c = ch ? toneOf(ch) : '#3a4466';
        if (!f.text) return [];
        const last = ch && i === tiles.length - 1;
        return [
          ...(ch ? [glow(x + 30, 34, 34, c, last ? 0.35 + f.press * 0.4 : 0.2)] : []),
          rect(x, 14, 60, 40, 9, { fill: { down: true, stops: [['#ffffff', 0, ch ? 0.16 : 0.05], ['#ffffff', 1, 0.02]] }, stroke: c, sw: ch ? 1.6 : 1 }),
          ...(ch ? [label(x + 30, 41, 22, ch, '#ffffff', { t: last ? scaleAt(x + 30, 34, 1 + f.press * 0.25) : undefined })] : []),
        ];
      }),
      ...(f.text ? [] : [label(150, 39, 13, HINT, '#7f8ab3')]),
      ...range(5).map((i) => line(26, 70 + i * 8, 284, 70 + i * 8, '#3a4570', 1)),
      label(32, 104, 40, '𝄞', '#8f9bc4', { face: 'serif' }),
      ...(b ? [rect(head - 9, 62, 18, 48, 6, { fill: { stops: [['#ffffff', 0, 0], ['#ffffff', 0.5, 0.25], ['#ffffff', 1, 0]] } })] : []),
      ...notes.flatMap((ch, i) => {
        if (!/[a-z0-9]/i.test(ch)) return [];
        const x = 58 + i * 24;
        const y = 102 - ((ch.toLowerCase().charCodeAt(0) - 48) % 9) * 4;
        const c = toneOf(ch);
        const hit = b ? clamp(1 - Math.abs(head - x) / 22) : 0;
        const pop = 1 + (i === notes.length - 1 ? f.press * 0.5 : 0) + hit * 0.4;
        return [glow(x, y, 12 + hit * 10, c, 0.4 + hit * 0.5), group([line(x + 5, y, x + 5, y - 22, c, 1.8), ellipse(x, y, 5.6, 4.2, { fill: c, t: turn(-20, x, y) })], { t: scaleAt(x, y, pop) })];
      }),
      plate(124, { down: true, stops: ['#121931', '#0b1022'] }, '#26304f'),
      ...board(f, 124, SLATE_KEY, (k) => { const c = toneOf(k); return [c, c, '#10142a']; }, '#c3cbe8', '#5aa8ff'),
    ];
  },
};

// A 5 by 7 dot font for the laser display: seven rows of five bits per letter, as hex pairs.
const DOTS: Record<string, string> = {
  a: '0e11111f111111', b: '1e11111e11111e', c: '0e11101010110e', d: '1e11111111111e', e: '1f10101e10101f', f: '1f10101e101010',
  g: '0e11101711110f', h: '1111111f111111', i: '0e04040404040e', j: '0702020202120c', k: '11121418141211', l: '1010101010101f',
  m: '111b1515111111', n: '11111915131111', o: '0e11111111110e', p: '1e11111e101010', q: '0e11111115120d', r: '1e11111e141211',
  s: '0f10100e01011e', t: '1f040404040404', u: '1111111111110e', v: '11111111110a04', w: '1111111515150a', x: '11110a040a1111',
  y: '1111110a040404', z: '1f01020408101f', 0: '0e11131519110e', 1: '040c040404040e', 2: '0e11010204081f', 3: '1f02040201110e',
  4: '02060a121f0202', 5: '1f101e0101110e', 6: '0608101e11110e', 7: '1f010204080808', 8: '0e11110e11110e', 9: '0e11110f01020c',
};
/** Lit dots of one letter, its top left at x, y, dots `p` apart. */
const glyph = (ch: string, x: number, y: number, p: number): string => {
  const rows = DOTS[ch.toLowerCase()];
  if (!rows) return '';
  return range(35).filter((i) => (parseInt(rows.slice(Math.floor(i / 5) * 2, Math.floor(i / 5) * 2 + 2), 16) >> (4 - (i % 5))) & 1)
    .map((i) => disc(x + (i % 5) * p, y + Math.floor(i / 5) * p, p * 0.36)).join('');
};
const GREEN_KEY: Tone = ['#4f826a', '#244a39', '#0e241a'];
const BEAM = '#8dffbd';
export const laser: KeyboardLook = {
  w: 300, h: 267, top: 116, screen: [20, 16, 260, 84], bleed: 12, sound: 'zap',
  stage: { fill: { radial: true, y: 0.4, r: 0.9, stops: ['#16402f', '#0a2219', '#040d09'] }, dark: true },
  draw(f) {
    const chars = tail(f.text, 28, 232);
    const x0 = 32;
    const p = 5;
    const last = chars.length - 1;
    const keys = layout(116);
    const pressed = keys.find((k) => down(k.k, f) > 0.05 && k.k.length === 1 && !/[⌫⏎]/.test(k.k));
    const tx = x0 + Math.max(0, last) * 28 + 10;
    const beam = pressed && f.press > 0.08 && last >= 0;
    const b = live(f);
    const lit = path(chars.map((ch, i) => glyph(ch, x0 + i * 28, 40, p)).join(''), { fill: BEAM });
    return [
      shade(150, 263, 140, 7, 0.5),
      rect(4, 6, 292, 255, 18, { fill: { down: true, stops: ['#21453a', '#102a20'] }, stroke: { down: true, stops: [['#ffffff', 0, 0.25], ['#ffffff', 1, 0.02]] }, sw: 1.2 }),
      rect(20, 16, 260, 84, 10, { fill: { down: true, stops: ['#020a06', '#071a10'] }, stroke: '#2c5a44', sw: 1 }),
      ...range(16).map((j) => line(24, 20 + j * 5, 276, 22 + j * 5, '#1d4532', 1.4, { dash: '0 5' })),
      ...(last >= 0 ? [group([lit], { blur: 3 }), lit] : []),
      ...(f.over < 0 ? [rect(x0 + (last + 1) * 28 - 4, 34, 28, 44, 4, { fill: '#ff4d4d', o: -f.over * 0.5 })] : []),
      ...(b ? [rect(20, lerp(16, 92, b), 260, 6, 3, { fill: BEAM, o: 0.5 * (1 - b) })] : []),
      ...(chars.length ? [] : [label(150, 62, 13, HINT.toUpperCase(), '#3f8a63', { face: 'mono', spacing: 1 })]),
      ...(f.v > 0.5 ? [rect(x0 + chars.length * 28, 40, 3, 31, 1, { fill: BEAM, o: 0.8 })] : []),
      plate(116, { down: true, stops: ['#0d2219', '#143327'] }),
      ...board(f, 116, GREEN_KEY, (k) => (k === '⏎' ? ['#ffc28a', '#f2752e', '#9c3f0c'] : ['#c4ffdd', '#4fd68e', '#1f7a4c']), '#a8e6c4', BEAM, 'mono'),
      ...(beam ? [
        group([path(`M${n2(pressed.x + pressed.w / 2)} ${pressed.y}Q${n2((pressed.x + tx) / 2 + 30)} 100 ${n2(tx)} 72`, { stroke: BEAM, sw: 5 })], { blur: 3, o: f.press }),
        path(`M${n2(pressed.x + pressed.w / 2)} ${pressed.y}Q${n2((pressed.x + tx) / 2 + 30)} 100 ${n2(tx)} 72`, { stroke: '#ffffff', sw: 1.6, o: f.press }),
        ...rays(tx, 56, 14, 1 - f.press, BEAM, 8, 2),
      ] : []),
    ];
  },
};

/** A cartoon typewriter that types on its own body: a gloved hand reaches for each key while a foot taps, the letters land
 *  on its sheet, and Enter makes it hop with both arms up. It has no keyboard of its own to tap: the whole character is the
 *  field, so a tap brings up the device's keyboard. */
const LINE = '#2b211c';
const TEAL = '#4f8f8a';
const CREAM = '#f7e6b8';
export const buddy: KeyboardLook = {
  w: 300, h: 236, top: 1000, screen: [56, 8, 188, 214], bleed: 10, sound: 'click',
  stage: { fill: { radial: true, y: 0.4, r: 0.9, stops: ['#fbe9bf', '#f3d9a0', '#e8c784'] } },
  draw(f) {
    const b = live(f);
    const hop = -12 * hump(b);
    const oops = f.over < 0;
    const shake = oops ? Math.sin(-f.over * 18) * 3 * -f.over : 0;
    const letters = tail(f.text.toUpperCase(), 12, 104);
    const x0 = 160 - letters.length * 6;
    const code = f.text.toLowerCase().charCodeAt(f.text.length - 1) || 0;
    const slot = code % 9;
    const tap = f.over === 0 && f.text ? hump(f.press) : 0;
    const keyX = (i: number) => (i < 5 ? 156 + i * 15 : 163 + (i - 5) * 15);
    const keyY = (i: number) => (i < 5 ? 110 : 124);
    // The right hand rests over the keys and dips onto the key of the last letter.
    const rest: [number, number] = [214, 94];
    const at: [number, number] = [keyX(slot), keyY(slot) - 4];
    const hand: [number, number] = b ? [256, 40 - 10 * hump(b)] : [lerp(rest[0], at[0], tap), lerp(rest[1], at[1], tap)];
    const wave = b ? [44, 40 - 10 * hump(b)] : [62 + Math.sin(f.t * 3) * 3, 82];
    const look = f.text ? (at[0] - 150) / 60 : 0;
    const foot = f.text.length % 2;
    const glove = (x: number, y: number) => group([
      circle(x, y, 7, { fill: '#fffaf0', stroke: LINE, sw: 2 }),
      ...[-5, 0, 5].map((dx) => ellipse(x + dx, y - 6, 2.4, 3.4, { fill: '#fffaf0', stroke: LINE, sw: 1.6 })),
    ]);
    const body = group([
      // Sheet of paper with the letters typed so far; it rides up on Enter.
      group([
        rect(100, 10, 120, 70, 4, { fill: CREAM, stroke: LINE, sw: 2.5 }),
        ...range(3).map((i) => line(110, 19 + i * 6, i === 2 ? 130 : 142, 19 + i * 6, '#c9b48a', 1)),
        ...(letters.length
          ? letters.map((ch, i) => label(x0 + 12 * (i + 0.5), 56 + (i === letters.length - 1 ? f.press * 2 : 0), 17, ch, LINE, { face: 'mono' }))
          : [label(160, 54, 11, HINT, '#9c8a66', { face: 'serif' })]),
        ...(f.v > 0.5 ? [line(x0 + 12 * letters.length + 1, 44, x0 + 12 * letters.length + 1, 61, LINE, 1.6)] : []),
      ], { t: `translate(0 ${n2(-8 * hump(b))})` }),
      // Roller and knobs.
      rect(78, 74, 164, 15, 7.5, { fill: '#2f5d5a', stroke: LINE, sw: 2.5 }),
      ellipse(76, 81, 7, 10, { fill: TEAL, stroke: LINE, sw: 2.5 }), ellipse(244, 81, 7, 10, { fill: TEAL, stroke: LINE, sw: 2.5 }),
      // The body, a rounded trapezoid.
      path('M88 88L232 88L252 150Q255 162 242 162L78 162Q65 162 68 150Z', { fill: { down: true, stops: ['#5fa29c', TEAL] }, stroke: LINE, sw: 3 }),
      // Face: eyes follow the hand, close in a smile on Enter, squeeze shut after a delete.
      ...[108, 126].flatMap((x) => b
        ? [path(`M${x - 6} 112q6 -7 12 0`, { stroke: LINE, sw: 2.4 })]
        : [
            ellipse(x, 110, 6.5, oops ? 1.6 : 8, { fill: '#fffaf0', stroke: LINE, sw: 2 }),
            ...(oops ? [] : [circle(x + 2 + clamp(look, -1, 1) * 2, 112, 2.8, { fill: LINE })]),
          ]),
      b ? path('M108 126q9 9 18 0Z', { fill: '#b33a3a', stroke: LINE, sw: 2 })
        : oops ? circle(117, 128, 3, { fill: LINE }) : path('M110 126q7 5 14 0', { stroke: LINE, sw: 2.2 }),
      // Keys: two rows of round caps and a space bar; the one under the hand goes down.
      ...range(10).map((i) => {
        const d = i === slot && tap > 0.4 ? 1.5 : 0;
        return i === 9
          ? rect(160, 136 + d, 66, 6, 3, { fill: '#2f5d5a', stroke: LINE, sw: 1.6 })
          : ellipse(keyX(i), keyY(i) + d, 5.6, 4.2, { fill: d ? '#e6cf96' : CREAM, stroke: LINE, sw: 1.6 });
      }),
      // Arms: rubber hoses from the shoulders to the gloves.
      path(`M236 96Q${n2(hand[0] + 30)} ${n2(hand[1] - 24)} ${n2(hand[0])} ${n2(hand[1] + 4)}`, { stroke: LINE, sw: 4 }),
      path(`M84 100Q${n2(wave[0] - 8)} ${n2(wave[1] + 18)} ${n2(wave[0])} ${n2(wave[1] + 4)}`, { stroke: LINE, sw: 4 }),
      glove(hand[0], hand[1]), glove(wave[0], wave[1]),
    ], { t: `translate(${n2(shake)} ${n2(hop)})` });
    // Legs and shoes; one foot taps with each key and both kick out on Enter.
    const leg = (x: number, side: number, lift: number) => [
      path(`M${x} 160Q${n2(x + side * 2)} 172 ${n2(x + side * 6)} ${n2(186 - lift)}`, { stroke: LINE, sw: 4 }),
      ellipse(x + side * 12, 190 - lift, 17, 8, { fill: '#3a2a22', stroke: LINE, sw: 2, t: turn(-side * lift * 1.5, x + side * 6, 190 - lift) }),
      ellipse(x + side * 16, 187 - lift, 5, 2, { fill: '#ffffff', o: 0.35 }),
    ];
    return [
      ...range(16).map((i) => line(70 + i * 11, 200, 64 + i * 11, 206, '#c9a866', 1.4)),
      ellipse(150, 200, 100 - 6 * hump(b), 5, { fill: '#000000', o: 0.08 }),
      ...leg(104, -1, (foot === 0 ? tap * 7 : 0) + 6 * hump(b)),
      ...leg(212, 1, (foot === 1 ? tap * 7 : 0) + 6 * hump(b)),
      ...(b ? rays(160, 40 + hop, 70, b, '#c9622e', 12, 3) : []),
      body,
      ...(b ? [label(150, 228 - 4 * hump(b), 18, 'TA-DA!', '#c9622e', { face: 'serif', o: 1 - b * 0.5, t: scaleAt(150, 222, 0.8 + 0.3 * easeBack(clamp(b * 3))) })] : []),
    ];
  },
};
