// Figures drawn from data (packages/shared Figure): sketch options, graphs, vector, field-line and ray diagrams, and
// diagrams to label in practice questions. Everything is drawn with theme tokens, so a figure reads in dark and light,
// and it scales with its container (a 320-wide viewBox). Text inside is plain, never Markdown.
import type { FigItem, FigPoint, FigTone, Figure as FigureData } from '@app/shared';
import { cx } from './cx';

const W = 320;
const PAD = 14;

const STROKE: Record<FigTone, string> = {
  ink: 'stroke-ink',
  muted: 'stroke-muted',
  brand: 'stroke-brand-ink',
  good: 'stroke-success',
  weak: 'stroke-weak',
  cold: 'stroke-atom-n-2',
};
const FILL: Record<FigTone, string> = {
  ink: 'fill-ink',
  muted: 'fill-muted',
  brand: 'fill-brand-ink',
  good: 'fill-success',
  weak: 'fill-weak',
  cold: 'fill-atom-n-2',
};

/** Data → viewBox coordinates. */
function scale(f: FigureData) {
  const h = f.h ?? 200;
  const [x0, x1] = f.x;
  const [y0, y1] = f.y;
  const sx = (x: number) => PAD + ((x - x0) / (x1 - x0 || 1)) * (W - 2 * PAD);
  const sy = (y: number) => PAD + ((y1 - y) / (y1 - y0 || 1)) * (h - 2 * PAD);
  return { h, sx, sy, kx: (W - 2 * PAD) / (x1 - x0 || 1), ky: (h - 2 * PAD) / (y1 - y0 || 1) };
}

/** An arrowhead at `to`, pointing away from `from` (viewBox coordinates). */
function head(from: [number, number], to: [number, number], size = 7) {
  const a = Math.atan2(to[1] - from[1], to[0] - from[0]);
  const p = (d: number) => `${to[0] - size * Math.cos(a - d)},${to[1] - size * Math.sin(a - d)}`;
  return `${to[0]},${to[1]} ${p(0.45)} ${p(-0.45)}`;
}

function Item({ it, s }: { it: FigItem; s: ReturnType<typeof scale> }) {
  const P = (p: FigPoint): [number, number] => [s.sx(p[0]), s.sy(p[1])];
  switch (it.t) {
    case 'path': {
      const d = it.pts.map((p, i) => `${i ? 'L' : 'M'}${s.sx(p[0]).toFixed(1)},${s.sy(p[1]).toFixed(1)}`).join(' ') + (it.close ? ' Z' : '');
      return (
        <path
          d={d}
          className={cx(STROKE[it.tone ?? 'brand'], it.fill ? FILL[it.tone ?? 'brand'] : 'fill-none')}
          strokeWidth={it.w ?? 2}
          strokeDasharray={it.dash ? '5 4' : undefined}
          strokeLinejoin="round"
          strokeLinecap="round"
          fillOpacity={it.fill ? 0.15 : undefined}
        />
      );
    }
    case 'arrow': {
      const a = P(it.from);
      const b = P(it.to);
      const tone = it.tone ?? 'ink';
      return (
        <g>
          <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} className={STROKE[tone]} strokeWidth={it.w ?? 2} strokeDasharray={it.dash ? '5 4' : undefined} strokeLinecap="round" />
          <polygon points={head(a, b)} className={FILL[tone]} />
        </g>
      );
    }
    case 'dot': {
      const [x, y] = P(it.at);
      const tone = it.tone ?? 'ink';
      return <circle cx={x} cy={y} r={it.px ?? 3.5} className={cx(STROKE[tone], it.open ? 'fill-surface' : FILL[tone])} strokeWidth={1.5} />;
    }
    case 'ellipse': {
      const [x, y] = P(it.at);
      const tone = it.tone ?? 'ink';
      return (
        <ellipse
          cx={x}
          cy={y}
          rx={Math.abs(it.rx * s.kx)}
          ry={Math.abs((it.ry ?? it.rx) * s.ky)}
          className={cx(STROKE[tone], it.fill ? FILL[tone] : 'fill-none')}
          fillOpacity={it.fill ? 0.12 : undefined}
          strokeWidth={it.w ?? 1.75}
          strokeDasharray={it.dash ? '5 4' : undefined}
        />
      );
    }
    case 'text': {
      const [x, y] = P(it.at);
      return (
        <text x={x + (it.dx ?? 0)} y={y + (it.dy ?? 0)} textAnchor={it.anchor ?? 'middle'} dominantBaseline="middle" fontSize={it.small ? 10 : 12} className={FILL[it.tone ?? 'ink']}>
          {it.text}
        </text>
      );
    }
    case 'marker': {
      const [x, y] = P(it.at);
      const to = it.to ? P(it.to) : null;
      return (
        <g>
          {to && <line x1={x} y1={y} x2={to[0]} y2={to[1]} className="stroke-ink-2" strokeWidth={1.25} />}
          {to && <circle cx={to[0]} cy={to[1]} r={2} className="fill-ink-2" />}
          {/* r 10 and 12px numbers: still about 18px and 11px on a 390px phone, where the figure is ~290px wide. */}
          <circle cx={x} cy={y} r={10} className="fill-brand stroke-surface" strokeWidth={1.5} />
          <text x={x} y={y + 0.5} textAnchor="middle" dominantBaseline="middle" fontSize={12} fontWeight={700} className="fill-on-brand">
            {it.n}
          </text>
        </g>
      );
    }
  }
}

function Axes({ f, s }: { f: FigureData; s: ReturnType<typeof scale> }) {
  if (!f.axes) return null;
  const labels = f.axes === true ? {} : f.axes;
  const clamp = (v: number, [a, b]: [number, number]) => Math.min(Math.max(v, Math.min(a, b)), Math.max(a, b));
  const y0 = s.sy(clamp(0, f.y));
  const x0 = s.sx(clamp(0, f.x));
  const left = PAD - 4;
  const right = W - PAD + 4;
  const top = PAD - 4;
  const bottom = s.h - PAD + 4;
  return (
    <g aria-hidden>
      <line x1={left} y1={y0} x2={right} y2={y0} className="stroke-muted" strokeWidth={1.25} />
      <polygon points={head([left, y0], [right, y0], 6)} className="fill-muted" />
      <line x1={x0} y1={bottom} x2={x0} y2={top} className="stroke-muted" strokeWidth={1.25} />
      <polygon points={head([x0, bottom], [x0, top], 6)} className="fill-muted" />
      {labels.x && (
        <text x={right - 2} y={y0 - 9} textAnchor="end" fontSize={11} className="fill-muted">
          {labels.x}
        </text>
      )}
      {labels.y && (
        <text x={x0 + 8} y={top + 6} textAnchor="start" fontSize={11} className="fill-muted">
          {labels.y}
        </text>
      )}
    </g>
  );
}

/** One figure. `compact` is for answer tiles: no outer frame, smaller cap on width. */
export function Figure({ figure: f, compact = false, className }: { figure: FigureData; compact?: boolean; className?: string }) {
  const s = scale(f);
  return (
    <svg
      role="img"
      aria-label={f.alt}
      viewBox={`0 0 ${W} ${s.h}`}
      className={cx('block h-auto w-full font-sans', compact ? 'max-w-[320px]' : 'max-w-[480px]', className)}
    >
      <Axes f={f} s={s} />
      {f.items.map((it, i) => (
        <Item key={i} it={it} s={s} />
      ))}
    </svg>
  );
}
