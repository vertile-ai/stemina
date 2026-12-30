// Chart scenes, for <LineChart> and <BarChart> on both platforms. Each look is a whole object: its own panel (plum enamel,
// frosted glass, printed paper) with the title, the picked value, axes and the plot, in fixed colours so it reads the same
// on a light or dark page. `f.v` is how far it has drawn in (0 to 1), `f.v2` the point or bar picked (an index, sprung, so
// it can sit between two), `f.press` the finger or pointer on it and `f.text` the picked value as read.
import { glow, shade } from './material';
import { circle, clamp, easeBack, easeOut, group, label, lerp, line, n2, part, path, range, rect, type Frame, type Shape, type StageLook } from './scene';

export interface ChartData { values: number[]; labels: string[]; title?: string }
export interface ChartLook {
  h: number;
  bleed?: number;
  stage?: StageLook;
  plot: (f: Frame, d: ChartData) => Shape[];
}
/** The plot area of a line chart, inside its panel. */
const PLOT = { l: 46, r: 24, t: 84, b: 40 };
/** The index under an x position in px, for scrubbing. */
export const indexAt = (x: number, w: number, n: number) => clamp((x - PLOT.l) / (w - PLOT.l - PLOT.r)) * (n - 1);

/** A round top for the scale: a round step of a power of ten, above the largest value. */
export function niceMax(values: number[]) {
  const top = Math.max(1, ...values) * 1.08;
  const p = 10 ** Math.floor(Math.log10(top));
  return [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((m) => m * p).find((m) => m >= top) ?? top;
}
/** An axis number, short: 9000 is 9k. */
const tickText = (n: number) => (n >= 1000 ? `${n2(n / 1000)}k` : String(n2(n)));

/** A point on a Catmull-Rom curve through the values, at index `i` (fractions fall between points). */
function curveY(vals: number[], i: number) {
  const k = Math.min(vals.length - 2, Math.max(0, Math.floor(i)));
  const t = clamp(i - k);
  const [p0, p1, p2, p3] = [vals[Math.max(0, k - 1)], vals[k], vals[k + 1], vals[Math.min(vals.length - 1, k + 2)]];
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
}
const lineY = (vals: number[], i: number) => {
  const k = Math.min(vals.length - 2, Math.max(0, Math.floor(i)));
  return vals[k] + (vals[k + 1] - vals[k]) * clamp(i - k);
};

interface Ink {
  /** Panel: its face, edge below, the line of light on top. */
  face: string[]; edge: string; rim: string;
  title: string; value: string; axis: string; grid: string;
  line: [string, string]; area: string;
  marker: string; tag: string; tagText: string;
  dot?: string;
}
/** The panel, its header (title and the picked value) and a line through the data that draws itself from the left. */
function lineChart(smooth: boolean, ink: Ink, stage: StageLook): ChartLook {
  return {
    h: 236, bleed: 8, stage,
    plot(f, d) {
      const n = d.values.length;
      if (n < 2) return [];
      const max = niceMax(d.values);
      const right = f.w - PLOT.r;
      const base = f.h - PLOT.b;
      const x = (i: number) => PLOT.l + (i / (n - 1)) * (right - PLOT.l);
      const y = (v: number) => base - (v / max) * (base - PLOT.t);
      const yAt = (i: number) => y((smooth ? curveY : lineY)(d.values, i));
      const at = clamp(f.v2, 0, n - 1);
      const drawn = easeOut(clamp(f.v));
      // The line ends where it has drawn to, and its head carries a spark while it draws.
      const end = drawn * (n - 1);
      const steps = smooth ? range(Math.ceil(end * 10) + 1).map((s) => Math.min(end, s / 10)) : [...range(Math.floor(end) + 1), end];
      const pts = steps.map((i) => [x(i), yAt(i)] as const);
      const d1 = `M${pts.map(([px, py]) => `${n2(px)} ${n2(py)}`).join('L')}`;
      const area = `${d1}L${n2(x(end))} ${base}L${n2(x(0))} ${base}Z`;
      const mx = x(at);
      const my = yAt(at);
      const shown = part(f.v, 0.75, 1);
      const tag = Math.max(48, f.text.length * 8 + 20);
      const tx = clamp(mx - tag / 2, PLOT.l - 20, f.w - tag - 8);
      const ty = clamp(my - 44 - f.press * 4, PLOT.t - 22, base);
      const pick = Math.round(at);
      return [
        // The panel: a shadow on the floor, the edge, the face and the light on its upper edge.
        shade(f.w / 2, f.h - 4, f.w * 0.46, 9, 0.28),
        rect(4, 10, f.w - 8, f.h - 16, 22, { fill: ink.edge }),
        rect(4, 4, f.w - 8, f.h - 16, 22, { fill: { down: true, stops: ink.face } }),
        rect(5, 5, f.w - 10, f.h - 18, 21, { stroke: { down: true, stops: [[ink.rim, 0, 0.9], [ink.rim, 0.3, 0.05], [ink.rim, 1, 0]] }, sw: 1.5 }),
        label(22, 32, 12, d.title ?? '', ink.title, { anchor: 'start', spacing: 0.4 }),
        label(22, 62, 26, f.text, ink.value, { anchor: 'start', face: 'mono', spacing: -0.5 }),
        rect(right - 52, 22, 52, 24, 12, { fill: ink.tag }),
        label(right - 26, 38.5, 12, d.labels[pick] ?? '', ink.tagText),
        // Axes: values up the side, the days along the bottom.
        ...range(5).flatMap((i) => [
          line(PLOT.l, y((max * i) / 4), right, y((max * i) / 4), ink.grid, 1, { dash: i ? '3 5' : undefined }),
          label(PLOT.l - 10, y((max * i) / 4) + 4, 10, tickText((max * i) / 4), ink.axis, { anchor: 'end', face: 'mono', o: i % 2 ? 0 : 1 }),
        ]),
        ...d.labels.map((l, i) => label(x(i), f.h - 20, 10.5, l, i === pick ? ink.value : ink.axis, { face: 'mono' })),
        path(area, { fill: { down: true, stops: [[ink.area, 0, 0.55], [ink.area, 1, 0]] } }),
        path(d1, { stroke: ink.line[0], sw: 6, o: 0.18 }),
        path(d1, { stroke: { stops: ink.line }, sw: 3.2 }),
        ...(smooth ? [] : d.values.flatMap((v, i) => (i <= end + 0.01 ? [circle(x(i), y(v), 4.5, { fill: ink.dot ?? '#ffffff', stroke: ink.line[1], sw: 2.5 })] : []))),
        ...(drawn < 1 ? [glow(x(end), yAt(end), 16, ink.marker, 0.9), circle(x(end), yAt(end), 3.5, { fill: '#ffffff' })] : []),
        // The picked point: a guide down to the axis, a ring on the line and its value in a tag above.
        group([
          line(mx, my + 10, mx, base, ink.marker, 1.5, { dash: '3 4' }),
          glow(mx, my, 22 + f.press * 6, ink.marker, 0.55),
          circle(mx, my, 8 + f.press * 2, { fill: ink.marker }),
          circle(mx, my, 3.5, { fill: ink.face[ink.face.length - 1] }),
          rect(tx, ty, tag, 26, 9, { fill: ink.tag }),
          path(`M${n2(mx - 6)} ${n2(ty + 25)}L${n2(mx)} ${n2(ty + 32)}L${n2(mx + 6)} ${n2(ty + 25)}Z`, { fill: ink.tag, o: Math.abs(mx - (tx + tag / 2)) < tag / 2 - 8 ? 1 : 0 }),
          label(tx + tag / 2, ty + 17.5, 13, f.text, ink.tagText, { face: 'mono' }),
        ], { o: shown }),
      ];
    },
  };
}

/** A pink curve on a plum enamel panel, read with a lime marker. Drag along it, or use the arrow keys, to read any day. */
export const curve = lineChart(true, {
  face: ['#3d2c45', '#322438', '#2a1d30'], edge: '#1a1020', rim: '#ffffff',
  title: '#c9b6d4', value: '#ffffff', axis: '#9b88a6', grid: '#54435c',
  line: ['#f6b6c6', '#e98aa3'], area: '#f1a1b5', marker: '#dae990', tag: '#dae990', tagText: '#322438',
}, {
  fill: { radial: true, x: 0.5, y: 0.35, r: 0.85, stops: ['#fffaf1', '#faf4e9', '#efe4d2'] },
  draw: (w, h) => range(Math.ceil(w / 22) * Math.ceil(h / 22)).map((i) => circle(11 + (i % Math.ceil(w / 22)) * 22, 11 + Math.floor(i / Math.ceil(w / 22)) * 22, 1.1, { fill: '#322438', o: 0.12 })),
});
/** Straight segments with a dot on every point on frosted glass; switching data moves the points to their new places. */
export const lines = lineChart(false, {
  face: ['#ffffff', '#f2f8fc', '#e2eef6'], edge: '#b9cfde', rim: '#ffffff',
  title: '#4d7186', value: '#123e52', axis: '#7f9bab', grid: '#cddde8',
  line: ['#9cc0d8', '#2d6f98'], area: '#5f9ac0', marker: '#2d6f98', tag: '#123e52', tagText: '#ffffff', dot: '#ffffff',
}, {
  fill: { angle: 120, stops: ['#f4f9fc', '#dcebf4', '#c4dbea'] },
  draw: (w, h) => [glow(w * 0.18, h * 0.2, 120, '#ffffff', 0.9), glow(w * 0.88, h * 0.95, 140, '#a9cde4', 0.6)],
});

const PAPER = '#fbf6e7';
const BLACK = '#161616';
/** Bars on a printed card with a hard shadow. The bars grow from one baseline, one after another; the picked one turns
 *  from cobalt to coral and lifts with its value in a box above. For counts by group. */
export const bars: ChartLook = {
  h: 224, bleed: 8,
  stage: {
    fill: '#f3ecd8',
    draw: (w, h) => [...range(Math.ceil(w / 24)).map((i) => line(i * 24, 0, i * 24, h, '#c9bd9c', 1, { o: 0.45 })), ...range(Math.ceil(h / 24)).map((i) => line(0, i * 24, w, i * 24, '#c9bd9c', 1, { o: 0.45 }))],
  },
  plot(f, d) {
    const n = d.values.length;
    const max = niceMax(d.values);
    const l = 10;
    const slot = (f.w - l * 2) / Math.max(1, n);
    const bw = Math.min(46, slot * 0.5);
    const top = 78;
    const base = f.h - 48;
    const pick = Math.round(clamp(f.v2, 0, n - 1));
    return [
      rect(10, 10, f.w - 16, f.h - 16, 4, { fill: BLACK }),
      rect(4, 4, f.w - 16, f.h - 16, 4, { fill: PAPER, stroke: BLACK, sw: 2.5 }),
      label(20, 32, 15, d.title ?? '', BLACK, { anchor: 'start' }),
      rect(f.w - 30 - (d.labels[pick]?.length ?? 0) * 7.5 - 24, 18, (d.labels[pick]?.length ?? 0) * 7.5 + 24, 22, 2, { fill: '#ff6a4d', stroke: BLACK, sw: 2 }),
      label(f.w - 30 - ((d.labels[pick]?.length ?? 0) * 7.5 + 24) / 2, 33.5, 11, (d.labels[pick] ?? '').toUpperCase(), BLACK, { face: 'mono' }),
      line(20, 46, f.w - 28, 46, BLACK, 1.5),
      ...d.values.flatMap((v, i) => {
        const x = l + slot * (i + 0.5);
        const on = clamp(1 - Math.abs(f.v2 - i));
        const grow = easeBack(part(f.v, i * 0.12, i * 0.12 + 0.55));
        const h = Math.max(4, (v / max) * (base - top)) * grow;
        const lift = on * 5;
        const color = on > 0.5 ? '#ff6a4d' : '#2747e0';
        return [
          rect(x - bw / 2 + 4, base - h + 4 - lift, bw, h + lift - 4, 0, { fill: BLACK }),
          rect(x - bw / 2, base - h - lift, bw, h, 0, { fill: color, stroke: BLACK, sw: 2.5 }),
          rect(x - bw / 2 + 4, base - h - lift + 4, 5, Math.max(0, h - 8), 0, { fill: '#ffffff', o: 0.28 }),
          label(x, f.h - 26, 10.5, d.labels[i].toUpperCase(), BLACK, { face: 'mono', o: lerp(0.6, 1, on) }),
          group([
            rect(x - (f.text.length * 8 + 16) / 2, base - h - lift - 34, f.text.length * 8 + 16, 24, 2, { fill: BLACK }),
            label(x, base - h - lift - 17, 13, f.text, '#ffffff', { face: 'mono' }),
          ], { o: on * part(f.v, 0.6, 1) }),
        ];
      }),
      line(16, base + 1, f.w - 24, base + 1, BLACK, 3),
    ];
  },
};
