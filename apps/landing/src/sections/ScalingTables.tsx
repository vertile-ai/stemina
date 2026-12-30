// Scaling as published in WA and TAS, where the authorities give tables of outcomes rather than mark-to-scaled curves.
import { type ReactNode, useState } from 'react';
import { TCE_AWARDS, TCE_STATISTICS, TCE_YEAR, WACE_STATISTICS, WACE_YEAR } from '../lib/atar';
import { Section, button, fine } from '../ui';

const FIRST = 15;
const headBase = 'px-3 py-2.5 text-xs font-semibold whitespace-nowrap text-muted';
const head = `${headBase} text-right`;
const cell = 'px-3 py-2.5 text-right whitespace-nowrap text-ink-2';
const one = (v: number | undefined) => (v === undefined ? '' : v.toFixed(1));

function Table(props: { head: ReactNode; rows: ReactNode[]; source: string }) {
  const [all, setAll] = useState(false);
  return (
    <>
      <div className="mt-6 overflow-x-auto rounded-sm border border-line bg-paper">
        <table className="w-full">
          <thead>
            <tr className="border-b-2 border-ink">{props.head}</tr>
          </thead>
          <tbody>{all ? props.rows : props.rows.slice(0, FIRST)}</tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          Showing {all ? props.rows.length : FIRST} of {props.rows.length} courses.
        </p>
        <button type="button" className={button} onClick={() => setAll(!all)}>
          {all ? 'Show fewer' : 'Show all'}
        </button>
      </div>
      <p className={fine}>{props.source}</p>
    </>
  );
}

export function WaceScaling() {
  // Courses under five students report only a head count, so there is nothing to show for them.
  // Courses with 50 or more students, which have the full row, come before the small ones.
  const courses = WACE_STATISTICS.filter((c) => c.mean !== undefined).sort(
    (a, b) => Number(b.p50 !== undefined) - Number(a.p50 !== undefined) || b.mean! - a.mean!,
  );
  return (
    <Section id="scaling" title="How courses scaled" intro="Scaled scores in each course, highest average first. The average across all courses is 60.">
      <Table
        head={
          <>
            <th className={`${headBase} text-left`}>Course</th>
            <th className={`${head} hidden sm:table-cell`}>Students</th>
            <th className={head}>Average</th>
            <th className={`${head} hidden md:table-cell`}>Bottom quarter below</th>
            <th className={head}>Median</th>
            <th className={`${head} hidden md:table-cell`}>Top quarter above</th>
            <th className={head}>Top 10% above</th>
            <th className={`${head} hidden sm:table-cell`}>Highest</th>
          </>
        }
        rows={courses.map((c) => (
          <tr key={c.name} className="border-b border-line-2 last:border-b-0">
            <td className="px-3 py-2.5 font-semibold">{c.name}</td>
            <td className={`${cell} hidden sm:table-cell`}>{c.students.toLocaleString('en-AU')}</td>
            <td className={cell}>{one(c.mean)}</td>
            <td className={`${cell} hidden md:table-cell`}>{one(c.p25)}</td>
            <td className={cell}>{one(c.p50)}</td>
            <td className={`${cell} hidden md:table-cell`}>{one(c.p75)}</td>
            <td className={cell}>{one(c.p90)}</td>
            <td className={`${cell} hidden sm:table-cell`}>{one(c.max)}</td>
          </tr>
        ))}
        source={`Source: TISC, ${WACE_YEAR} Course Statistics Summary, scaled scores for specific percentiles. TISC leaves out the percentiles for courses with fewer than 50 students.`}
      />
    </Section>
  );
}

export function TceScaling() {
  const courses = [...TCE_STATISTICS].sort((a, b) => b.awards.EA[1] - a.awards.EA[1]);
  return (
    <Section id="scaling" title="How courses scaled" intro="The course scores each award earned, highest top score first. The same award is worth more in a course with a stronger cohort.">
      <Table
        head={
          <>
            <th className={`${headBase} text-left`}>Course</th>
            {TCE_AWARDS.map((award) => (
              <th key={award} className={`${head} ${award === 'SA' ? 'hidden sm:table-cell' : ''}`}>
                {award}
              </th>
            ))}
          </>
        }
        rows={courses.map((c) => (
          <tr key={c.code} className="border-b border-line-2 last:border-b-0">
            <td className="px-3 py-2.5 font-semibold">{c.name}</td>
            {TCE_AWARDS.map((award) => (
              <td key={award} className={`${cell} ${award === 'SA' ? 'hidden sm:table-cell' : ''}`}>
                {c.awards[award][0].toFixed(1)} – {c.awards[award][1].toFixed(1)}
              </td>
            ))}
          </tr>
        ))}
        source={`Source: TASC, ${TCE_YEAR} Course Scaling Information. EA is Exceptional Achievement, HA High Achievement, CA Commendable Achievement and SA Satisfactory Achievement.`}
      />
    </Section>
  );
}
