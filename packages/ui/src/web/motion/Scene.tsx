// Draws a motion scene (../../motion/scene.ts) as SVG. The picture is hidden from screen readers: the control around it
// carries the name and the value.
import { Fragment, useEffect, useId, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode, type SVGProps } from 'react';
import { DARK, type Colors } from '../../tokens';
import { ends, GOO, rect, type Frame, type Paint, type Scene, type Shape, type StageLook } from '../../motion/scene';
import { cx } from '../cx';
import { usePausedClock } from '../../motion/hooks';

/** Every token as its CSS variable, so scenes follow the look with no script. The fallback covers the tokens that are the
 *  same in every look and so have no variable. */
export const cssColors = Object.fromEntries(Object.entries(DARK).map(([k, v]) =>
  [k, `var(--color-${k.replace(/([A-Z0-9])/g, (m) => `-${m.toLowerCase()}`)}, ${v})`])) as Colors;

const query = '(prefers-reduced-motion: reduce)';
const watch = (cb: () => void) => {
  const m = matchMedia(query);
  m.addEventListener('change', cb);
  return () => m.removeEventListener('change', cb);
};
export const useStill = () => useSyncExternalStore(watch, () => matchMedia(query).matches);

/** The element's width, for scenes that fill their container. */
export function useWidth<E extends Element>(fallback: number) {
  const ref = useRef<E>(null);
  const [w, setW] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const o = new ResizeObserver(([e]) => setW(e.contentRect.width || fallback));
    o.observe(el);
    return () => o.disconnect();
  }, [fallback]);
  return [ref, w] as const;
}

function draw(shapes: Shape[], id: string): ReactNode {
  return shapes.map((s, i) => {
    const key = `${id}-${i}`;
    if (s.k === 'g') {
      const inner = draw(s.c, key);
      const soft = s.blur || s.goo;
      return (
        <Fragment key={i}>
          {s.clip && <clipPath id={key}><path d={s.clip} /></clipPath>}
          {!!soft && (
            <filter id={`${key}f`} x="-50%" y="-50%" width="200%" height="200%" colorInterpolationFilters="sRGB">
              <feGaussianBlur stdDeviation={soft} />
              {s.goo && <feColorMatrix values={GOO} />}
            </filter>
          )}
          <g transform={s.t} opacity={s.o} filter={soft ? `url(#${key}f)` : undefined}>{s.clip ? <g clipPath={`url(#${key})`}>{inner}</g> : inner}</g>
        </Fragment>
      );
    }
    const [fill, defs] = paint(s.fill, key);
    const [stroke, more] = paint(s.stroke, `${key}s`);
    const look: SVGProps<SVGElement> = {
      fill, stroke: s.stroke && stroke, strokeWidth: s.sw, strokeLinecap: s.stroke ? 'round' : undefined, strokeLinejoin: s.stroke ? 'round' : undefined,
      strokeDasharray: s.dash, strokeDashoffset: s.dashOffset, opacity: s.o, transform: s.t,
    };
    return <Fragment key={i}>{defs}{more}{shape(s, look as never)}</Fragment>;
  });
}
function paint(p: Paint | undefined, id: string): [string, ReactNode] {
  if (!p) return ['none', null];
  if (typeof p === 'string') return [p, null];
  const stops = p.stops.map((s, i) => {
    const [color, at, o] = typeof s === 'string' ? [s, i / Math.max(1, p.stops.length - 1)] : s;
    return <stop key={i} offset={at} stopColor={color} stopOpacity={o} />;
  });
  return [`url(#${id})`, 'radial' in p
    ? <radialGradient id={id} cx={p.x ?? 0.5} cy={p.y ?? 0.5} r={p.r ?? 0.5}>{stops}</radialGradient>
    : <linearGradient id={id} {...ends(p)}>{stops}</linearGradient>];
}
const FACE = { mono: 'ui-monospace, Menlo, monospace', serif: 'Georgia, serif' };
function shape(s: Exclude<Shape, { k: 'g' }>, look: object) {
  switch (s.k) {
    case 'path': return <path d={s.d} {...look} />;
    case 'circle': return <circle cx={s.x} cy={s.y} r={s.r} {...look} />;
    case 'ellipse': return <ellipse cx={s.x} cy={s.y} rx={s.rx} ry={s.ry} {...look} />;
    case 'rect': return <rect x={s.x} y={s.y} width={s.w} height={s.h} rx={s.r} {...look} />;
    case 'img': return <image href={String(s.src)} x={s.x} y={s.y} width={s.w} height={s.h} {...look} />;
    case 'text': return (
      <text x={s.x} y={s.y} fontSize={s.size} textAnchor={s.anchor} fontWeight={700} {...look}
        letterSpacing={s.spacing} className={s.display ? 'font-display tabular-nums' : 'font-sans tabular-nums'} style={s.face && { fontFamily: FACE[s.face] }}>{s.text}</text>
    );
  }
}

export type FrameProps = Partial<Omit<Frame, 'w' | 'h' | 'c' | 'still'>>;
/** One frame of a scene. `t` defaults to a clock that runs only for scenes with `idle`, or while `playing`,
 *  and stops where it is. */
export function SceneView({ scene, frame = {}, playing, width, height, className }: {
  scene: Scene; frame?: FrameProps; playing?: boolean;
  /** Drawn size in px; a scene with a natural size keeps its proportions. */
  width?: number; height?: number; className?: string;
}) {
  const id = useId();
  const still = useStill();
  const [ref, measured] = useWidth<SVGSVGElement>(320);
  const clock = usePausedClock(!still && frame.t === undefined && !!(scene.idle || playing));
  const w = scene.w ?? width ?? measured;
  const f: Frame = { v: 0, vel: 0, press: 0, over: 0, v2: 0, n: 0, text: '', img: {}, ...frame, t: still ? 0 : frame.t ?? clock, w, h: scene.h, c: cssColors, still };
  return (
    <svg ref={ref} aria-hidden viewBox={`0 0 ${w} ${scene.h}`} width={width ?? (scene.w ? (height ? (height * scene.w) / scene.h : scene.w) : '100%')}
      height={height ?? (scene.w && width ? (width * scene.h) / scene.w : scene.h)} overflow="visible" className={className}>
      {draw(scene.draw(f), id)}
    </svg>
  );
}

/** A component on its scene's own background (`look.stage`). Its text and controls take the light or dark colours that are
 *  readable there, whatever look the page has. */
export function Stage({ look, className, style, children }: { look: StageLook; className?: string; style?: CSSProperties; children?: ReactNode }) {
  const id = useId();
  const [ref, [w, h]] = useSize();
  return (
    <div ref={ref} data-stage={look.dark ? 'dark' : 'light'} className={cx('relative isolate overflow-hidden text-ink', className)} style={style}>
      <svg aria-hidden width={w} height={h} className="absolute inset-0 -z-10">
        {draw([rect(0, 0, w, h, 0, { fill: look.fill }), ...(look.draw?.(w, h) ?? [])], id)}
      </svg>
      {children}
    </div>
  );
}
function useSize() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, set] = useState<[number, number]>([320, 240]);
  useEffect(() => {
    const o = new ResizeObserver(([e]) => set([e.borderBoxSize[0].inlineSize, e.borderBoxSize[0].blockSize]));
    if (ref.current) o.observe(ref.current);
    return () => o.disconnect();
  }, []);
  return [ref, size] as const;
}
