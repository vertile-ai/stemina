import { X } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { HSC_COURSES, HSC_YEARS, QCE_GENERAL, QCE_YEAR, VCE_ATAR_TABLE, VCE_STUDIES, VCE_YEAR, hscCurve, interpolate, qceCurve, vceCurve } from '../lib/atar';
import { Section, Select, fine } from '../ui';

type Point = [number, number];
type Series = { name: string; points: Point[] };
const STROKES = ['stroke-s1', 'stroke-s2', 'stroke-s3', 'stroke-s4', 'stroke-s5', 'stroke-s6'];
const DOTS = ['bg-s1', 'bg-s2', 'bg-s3', 'bg-s4', 'bg-s5', 'bg-s6'];
const MAX_SERIES = STROKES.length;

/** Line chart of mark against scaled mark. The dashed diagonal is where a mark would sit with no scaling. */
function Chart(props: { series: Series[]; x: [number, number]; y: [number, number]; xLabel: string; yLabel: string; ticks: number }) {
  // The chart is drawn at its real pixel width, so axis text stays the same size on a phone as on a desktop.
  const frame = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(640);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setW(Math.max(Math.round(entry.contentRect.width), 280)));
    observer.observe(frame.current!);
    return () => observer.disconnect();
  }, []);
  const H = W < 480 ? 280 : 340;
  const box = { left: 44, right: 12, top: 22, bottom: 44 };
  const sx = (v: number) => box.left + ((v - props.x[0]) / (props.x[1] - props.x[0])) * (W - box.left - box.right);
  const sy = (v: number) => H - box.bottom - ((v - props.y[0]) / (props.y[1] - props.y[0])) * (H - box.top - box.bottom);
  const steps = (range: [number, number]) => Array.from({ length: Math.floor((range[1] - range[0]) / props.ticks) + 1 }, (_, i) => range[0] + i * props.ticks);
  const label = `${props.yLabel} against ${props.xLabel.toLowerCase()} for ${props.series.map((s) => s.name).join(', ')}`;

  return (
    <div ref={frame}>
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={label} className="block">
      {steps(props.y).map((v) => (
        <g key={v}>
          <line x1={box.left} x2={W - box.right} y1={sy(v)} y2={sy(v)} className={v === props.y[0] ? 'stroke-ink' : 'stroke-line-2'} />
          <text x={box.left - 8} y={sy(v) + 4} textAnchor="end" className="fill-muted text-xs">
            {v}
          </text>
        </g>
      ))}
      {steps(props.x).map((v) => (
        <text key={v} x={sx(v)} y={H - box.bottom + 18} textAnchor="middle" className="fill-muted text-xs">
          {v}
        </text>
      ))}
      <text x={(box.left + W - box.right) / 2} y={H - 6} textAnchor="middle" className="fill-ink-2 text-xs">
        {props.xLabel}
      </text>
      <text x={box.left} y={12} className="fill-ink-2 text-xs">
        {props.yLabel}
      </text>
      <line x1={sx(props.x[0])} y1={sy(props.x[0])} x2={sx(props.x[1])} y2={sy(props.x[1])} strokeDasharray="4 4" className="stroke-muted" />
      {props.series.map((s, i) => (
        <polyline
          key={s.name}
          fill="none"
          strokeWidth={2.5}
          strokeLinejoin="round"
          className={STROKES[i]}
          points={s.points.map(([x, y]) => `${sx(x)},${sy(y)}`).join(' ')}
        />
      ))}
    </svg>
    </div>
  );
}

function ScalingExplorer(props: {
  storageNote: string;
  options: readonly string[];
  initial: string[];
  curve: (name: string) => Point[] | null;
  x: [number, number];
  y: [number, number];
  xLabel: string;
  /** Mark at which the legend quotes each subject's scaled value. */
  quoteAt: number;
  controls?: ReactNode;
  side?: ReactNode;
}) {
  const [picked, setPicked] = useState(props.initial);
  const series = picked.flatMap((name) => {
    const points = props.curve(name);
    if (!points) return [];
    // Sample every half mark across the chart's range; the published points all sit on half marks.
    const count = (props.x[1] - props.x[0]) * 2 + 1;
    return [{ name, points: Array.from({ length: count }, (_, i): Point => [props.x[0] + i / 2, interpolate(points, props.x[0] + i / 2)]) }];
  });

  return (
    <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-10">
      <figure className="min-w-0">
        <Chart series={series} x={props.x} y={props.y} xLabel={props.xLabel} yLabel="Scaled" ticks={props.x[1] - props.x[0] > 26 ? 10 : 5} />
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5">
          {series.map((s, i) => (
            <li key={s.name} className="flex items-center gap-1.5">
              <span aria-hidden className={`h-2.5 w-2.5 rounded-pill ${DOTS[i]}`} />
              <span className="font-semibold">{s.name}</span>
              <span className="text-ink-2">{interpolate(s.points, props.quoteAt).toFixed(1)}</span>
              <button
                type="button"
                aria-label={`Remove ${s.name} from the chart`}
                onClick={() => setPicked(picked.filter((p) => p !== s.name))}
                className="grid h-6 w-6 place-items-center text-muted hover:text-ink"
              >
                <X size={14} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
        <figcaption className={fine}>{props.storageNote}</figcaption>
      </figure>
      <div className="min-w-0">
        <div className="flex flex-col gap-2">
          {props.controls}
          {picked.length < MAX_SERIES && (
            <Select
              label="Add a subject to the chart"
              value=""
              onChange={(name) => name && setPicked([...picked, name])}
              options={props.options.filter((o) => !picked.includes(o))}
              placeholder="Add a subject to compare"
            />
          )}
        </div>
        {props.side}
      </div>
    </div>
  );
}

export function HscScaling() {
  const [year, setYear] = useState(HSC_YEARS[0]);
  return (
    <Section id="scaling" title="How courses scaled" intro="The same mark is worth more in a course with a stronger cohort.">
      <ScalingExplorer
        key={year}
        options={HSC_COURSES}
        initial={['Mathematics Extension 2', 'Chemistry', 'English Advanced', 'Biology', 'Business Studies']}
        curve={(name) => hscCurve(name, year)}
        x={[25, 50]}
        y={[0, 50]}
        xLabel="HSC mark per unit"
        quoteAt={45}
        storageNote={`Source: UAC, Report on the Scaling of the ${year} NSW HSC, Table A3. Numbers after each course are the scaled mark at an HSC mark of 45 per unit (90 in a 2-unit course). Dashed line: no scaling.`}
        controls={<Select label="Year" value={String(year)} onChange={(v) => setYear(Number(v))} options={HSC_YEARS.map(String)} />}
        side={
          <p className={fine}>
            UAC publishes each course’s marks at six points: the top mark and the 99th, 90th, 75th, 50th and 25th percentiles. The
            lines join those points.
          </p>
        }
      />
    </Section>
  );
}

export function QceScaling() {
  return (
    <Section id="scaling" title="How subjects scaled" intro="The same result is worth more in a subject with a stronger cohort.">
      <ScalingExplorer
        options={QCE_GENERAL}
        initial={['Specialist Mathematics', 'Mathematical Methods', 'Chemistry', 'English', 'General Mathematics']}
        curve={qceCurve}
        x={[50, 100]}
        y={[0, 100]}
        xLabel="Subject result out of 100"
        quoteAt={85}
        storageNote={`Source: QTAC ATAR Report ${QCE_YEAR}, Tables 6 and 7. Numbers after each subject are the scaled result at a raw result of 85. Lines are flat outside the 25th to 99th percentiles, where QTAC publishes nothing. Dashed line: no scaling.`}
        side={
          <p className={fine}>
            QTAC publishes each General subject at five points: the 25th, 50th, 75th, 90th and 99th percentiles. The lines join those
            points.
          </p>
        }
      />
    </Section>
  );
}

export function VceScaling() {
  const rows = VCE_ATAR_TABLE.filter(([atar]) => [99.9, 99, 95, 90, 80, 70, 60, 50].includes(atar)).reverse();
  return (
    <Section id="scaling" title="How studies scaled" intro="The same study score is worth more in a study with a stronger cohort.">
      <ScalingExplorer
        options={VCE_STUDIES}
        initial={['Specialist Mathematics', 'Mathematical Methods', 'Chemistry', 'English', 'Food Studies']}
        curve={vceCurve}
        x={[20, 50]}
        y={[10, 55]}
        xLabel="Study score"
        quoteAt={40}
        storageNote={`Source: VTAC Scaling Report ${VCE_YEAR}. Numbers after each study are the scaled score at a study score of 40. Dashed line: no scaling.`}
        side={
          <>
            <table className="mt-5 w-full">
              <thead>
                <tr className="border-b-2 border-ink text-xs text-muted">
                  <th className="py-2 text-left font-semibold">ATAR</th>
                  <th className="py-2 text-right font-semibold">Minimum aggregate</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(([atar, aggregate]) => (
                  <tr key={atar} className="border-b border-line-2">
                    <td className="py-2 font-semibold">{atar.toFixed(2)}</td>
                    <td className="py-2 text-right text-ink-2">{aggregate.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className={fine}>VCE {VCE_YEAR} aggregate to ATAR, from the same report.</p>
          </>
        }
      />
    </Section>
  );
}
