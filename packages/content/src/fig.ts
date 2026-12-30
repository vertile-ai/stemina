// Builders for figures (review R10): graphs for "select the correct sketch", vector, field-line and ray diagrams, and
// diagrams with numbered markers for label questions. They return plain Figure data (packages/shared content.ts) that
// the web app draws with theme colours (apps/web/src/ui/Figure.tsx). Coordinates are data units, y up.
import type { FigItem, FigPoint, FigTone, Figure } from '@app/shared';

/** A figure: window, items, description. Axes are on unless `axes: false`. */
export function fig(alt: string, x: [number, number], y: [number, number], items: FigItem[], opts: { axes?: Figure['axes'] | false; h?: number } = {}): Figure {
  return { alt, x, y, ...(opts.h ? { h: opts.h } : {}), ...(opts.axes === false ? {} : { axes: opts.axes ?? true }), items };
}

/**
 * The graph of f on [a, b] as one or more paths, clipped to the y window (split where f leaves it, so asymptotes
 * are not joined across). `n` samples.
 */
export function plot(f: (x: number) => number, [a, b]: [number, number], y: [number, number], opts: { tone?: FigTone; dash?: boolean; n?: number; w?: number } = {}): FigItem[] {
  const n = opts.n ?? 120;
  const [lo, hi] = y;
  const pad = (hi - lo) * 0.02;
  const out: FigItem[] = [];
  let cur: FigPoint[] = [];
  const flush = () => {
    if (cur.length > 1) out.push({ t: 'path', pts: cur, ...(opts.tone ? { tone: opts.tone } : {}), ...(opts.dash ? { dash: true } : {}), ...(opts.w ? { w: opts.w } : {}) });
    cur = [];
  };
  for (let i = 0; i <= n; i++) {
    const x = a + ((b - a) * i) / n;
    const v = f(x);
    if (!Number.isFinite(v) || v < lo - pad || v > hi + pad) {
      flush();
      continue;
    }
    cur.push([round(x), round(v)]);
  }
  flush();
  return out;
}

const round = (v: number) => Math.round(v * 1000) / 1000;

export const line = (from: FigPoint, to: FigPoint, tone: FigTone = 'ink', dash = false): FigItem => ({ t: 'path', pts: [from, to], tone, ...(dash ? { dash: true } : {}) });
export const arrow = (from: FigPoint, to: FigPoint, tone: FigTone = 'ink', w?: number): FigItem => ({ t: 'arrow', from, to, tone, ...(w ? { w } : {}) });
export const dot = (at: FigPoint, tone: FigTone = 'ink', open = false): FigItem => ({ t: 'dot', at, tone, ...(open ? { open: true } : {}) });
export const text = (at: FigPoint, s: string, opts: { tone?: FigTone; anchor?: 'start' | 'middle' | 'end'; dx?: number; dy?: number; small?: boolean } = {}): FigItem => ({ t: 'text', at, text: s, ...opts });
export const marker = (n: number, at: FigPoint, to?: FigPoint): FigItem => ({ t: 'marker', at, n, ...(to ? { to } : {}) });
export const ellipse = (at: FigPoint, rx: number, ry?: number, opts: { tone?: FigTone; fill?: boolean; dash?: boolean; w?: number } = {}): FigItem => ({ t: 'ellipse', at, rx, ...(ry != null ? { ry } : {}), ...opts });
export const rect = (x0: number, y0: number, x1: number, y1: number, tone: FigTone = 'ink', fill = false): FigItem => ({ t: 'path', pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], close: true, tone, ...(fill ? { fill: true } : {}) });
export const poly = (pts: FigPoint[], tone: FigTone = 'ink', opts: { close?: boolean; fill?: boolean; dash?: boolean; w?: number } = {}): FigItem => ({ t: 'path', pts, tone, ...opts });

/** A dashed vertical or horizontal guide (asymptote, period marker). */
export const vline = (x: number, y: [number, number], tone: FigTone = 'muted'): FigItem => line([x, y[0]], [x, y[1]], tone, true);
export const hline = (y: number, x: [number, number], tone: FigTone = 'muted'): FigItem => line([x[0], y], [x[1], y], tone, true);

/** A small tick label on an axis: `text` at (x, 0) below the axis, or at (0, y) left of it. */
export const xTick = (x: number, s: string): FigItem[] => [text([x, 0], s, { dy: 11, small: true, tone: 'muted' })];
export const yTick = (y: number, s: string): FigItem[] => [text([0, y], s, { dx: -6, anchor: 'end', small: true, tone: 'muted' })];
