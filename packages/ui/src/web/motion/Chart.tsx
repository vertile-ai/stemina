// Charts that draw in and can be read point by point (../../motion/charts.ts draws them, title and picked value included).
// The picture is hidden from screen readers; they get the same numbers as a table, and the picked point as a slider (line)
// or radio buttons (bars).
import { useEffect, useMemo, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { cx } from '../cx';
import { bars, curve, indexAt, type ChartData, type ChartLook } from '../../motion/charts';
import { useOnce, useSpring } from '../../motion/hooks';
import { easeInOut, lerp, type Scene } from '../../motion/scene';
import { SceneView, useStill, useWidth } from './Scene';
import { play } from './sound';

export interface Point { label: string; value: number }
const toText = (n: number) => n.toLocaleString();

/** 0 to 1 once after mounting: the chart draws in. */
function useDrawIn(still: boolean) {
  const [run, setRun] = useState(0);
  useEffect(() => setRun(1), []);
  return useOnce(run, 900, still);
}
/** Values that glide to new data instead of jumping. Point counts must match; a new count starts fresh. */
function useMorph(values: number[], still: boolean) {
  const [m, setM] = useState({ from: values, to: values, n: 0 });
  if (m.to !== values && m.to.join() !== values.join()) setM({ from: m.to, to: values, n: m.n + 1 });
  const k = easeInOut(useOnce(m.n, 520, still));
  return m.from.length === values.length && m.n ? values.map((v, i) => lerp(m.from[i], v, k)) : values;
}
const asScene = (look: ChartLook, d: ChartData): Scene => ({ h: look.h, bleed: look.bleed, draw: (f) => look.plot(f, d) });
/** A pick by hand ticks; one the chart makes itself is silent. */
const pickTo = (set: (i: number) => void, from: number, to: number) => { if (to !== from) play('tick'); set(to); };

function Table({ label, data, format }: { label: string; data: Point[]; format: (n: number) => string }) {
  return (
    <table className="sr-only">
      <caption>{label}</caption>
      <tbody>{data.map((p) => <tr key={p.label}><th scope="row">{p.label}</th><td>{format(p.value)}</td></tr>)}</tbody>
    </table>
  );
}

/** A line (`charts.curve` or `charts.lines`) with its title and the picked value on its panel. Drag or hover along it, or
 *  focus it and use the arrow keys; the value follows. New data moves the line to its new shape. */
export function LineChart({ data, label, look = curve, format = toText, className }: { data: Point[]; label: string; look?: ChartLook; format?: (n: number) => string; className?: string }) {
  const still = useStill();
  const [ref, width] = useWidth<HTMLDivElement>(320);
  const [at, setAt] = useState(data.length - 1);
  const [drag, setDrag] = useState<number | null>(null);
  const values = useMorph(useMemo(() => data.map((p) => p.value), [data]), still);
  const drawn = useDrawIn(still);
  const i = Math.min(at, data.length - 1);
  const pos = useSpring(i, still || drag !== null, { stiffness: 420, damping: 32 });
  const press = useSpring(drag !== null ? 1 : 0, still);
  const scene = useMemo(() => asScene(look, { values, labels: data.map((p) => p.label), title: label }), [look, values, data, label]);
  const read = (e: PointerEvent<HTMLDivElement>) => {
    const x = indexAt(e.clientX - e.currentTarget.getBoundingClientRect().left, width, data.length);
    setDrag(x);
    pickTo(setAt, i, Math.round(x));
  };
  const keys = (e: KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? data.length - 1 : by ? i + by : null;
    if (next === null) return;
    e.preventDefault();
    pickTo(setAt, i, Math.max(0, Math.min(data.length - 1, next)));
  };
  return (
    <figure className={className}>
      <figcaption className="sr-only">{label}</figcaption>
      <div ref={ref} role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={data.length - 1} aria-valuenow={i}
        aria-valuetext={`${data[i].label}: ${format(data[i].value)}`} onKeyDown={keys}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); read(e); }}
        onPointerMove={(e) => { if (drag !== null || e.pointerType === 'mouse') read(e); }}
        onPointerUp={() => setDrag(null)} onPointerCancel={() => setDrag(null)} onPointerLeave={(e) => e.pointerType === 'mouse' && setDrag(null)}
        className="cursor-crosshair touch-pan-y rounded-12 outline-offset-4 outline-brand-ink focus-visible:outline-3">
        <SceneView scene={scene} frame={{ v: drawn, v2: drag ?? pos.v, press: press.v, text: format(data[i].value) }} className="block" />
      </div>
      <Table label={label} data={data} format={format} />
    </figure>
  );
}

/** Bars that grow one after another; tap a bar or use the arrow keys to pick it and read its value. */
export function BarChart({ data, label, look = bars, format = toText, className }: { data: Point[]; label: string; look?: ChartLook; format?: (n: number) => string; className?: string }) {
  const still = useStill();
  const [at, setAt] = useState(() => data.reduce((m, p, k) => (p.value > data[m].value ? k : m), 0));
  const drawn = useDrawIn(still);
  const pos = useSpring(at, still, { stiffness: 380, damping: 28 });
  const scene = useMemo(() => asScene(look, { values: data.map((p) => p.value), labels: data.map((p) => p.label), title: label }), [look, data, label]);
  const keys = (e: KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
    if (!by) return;
    e.preventDefault();
    const next = (at + by + data.length) % data.length;
    pickTo(setAt, at, next);
    (e.currentTarget.children[next] as HTMLElement | undefined)?.focus();
  };
  return (
    <figure className={className}>
      <figcaption className="sr-only">{label}</figcaption>
      <div className="relative">
        <SceneView scene={scene} frame={{ v: drawn, v2: pos.v, text: format(data[at].value) }} className="block" />
        <div role="radiogroup" aria-label={label} onKeyDown={keys} className="absolute inset-x-2.5 inset-y-0 flex">
          {data.map((p, k) => (
            <button key={p.label} type="button" role="radio" aria-checked={k === at} aria-label={`${p.label}: ${format(p.value)}`} tabIndex={k === at ? 0 : -1}
              onClick={() => pickTo(setAt, at, k)} className={cx('flex-1 rounded-12 outline-offset-2 outline-brand-ink focus-visible:outline-3')} />
          ))}
        </div>
      </div>
    </figure>
  );
}
