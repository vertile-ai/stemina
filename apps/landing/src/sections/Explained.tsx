// How each state's ATAR is worked out, in prose, with the aggregate each ATAR needed read from the published table.
// The rules are the ones the calculators apply (lib/atar.ts); the numbers come from the same data files.
import type { ReactNode } from 'react';
import {
  HSC_ATAR_TABLES,
  HSC_YEARS,
  QCE_SOURCE,
  QCE_VET_SCALED,
  QCE_YEAR,
  SACE_SOURCE,
  SACE_YEAR,
  TCE_ATAR_SOURCE,
  TCE_ATAR_TABLE,
  TCE_YEAR,
  VCE_ATAR_TABLE,
  VCE_SOURCE,
  VCE_YEAR,
  WACE_ATAR_SOURCE,
  WACE_ATAR_TABLE,
  WACE_MAX_TEA,
  WACE_YEAR,
  hscSource,
  saceAggregateFor,
} from '../lib/atar';
import type { StateKey } from '../states';
import { Section, fine } from '../ui';

type Table = { caption: string; columns: string[]; rows: string[][] };
type Content = {
  title: string;
  lead: string;
  steps: string[];
  /** A requirement or a worked example, after the steps. */
  after?: string;
  table?: Table;
  source: { label: string; href?: string; note: string };
};

const ATARS = [99.95, 99.9, 99, 98, 95, 90, 85, 80, 75, 70, 65, 60, 50];
const EACH_YEAR = 'The table is recalculated every year, so these figures shift a little from one year to the next.';
/** The rows of a published [ATAR, lowest aggregate] table at the ATARs above, highest first. */
const pick = (table: number[][]) => table.filter(([atar]) => ATARS.includes(atar)).sort((a, b) => b[0] - a[0]);
/** "In 2025, an aggregate of 370.70 gave an ATAR of 90.00.", or nothing when the table has no row at 90. */
const at90 = (year: number, what: string, table: number[][], digits: number) => {
  const row = table.find(([atar]) => atar === 90);
  return row ? ` In ${year}, ${what} of ${row[1].toFixed(digits)} gave an ATAR of 90.00.` : '';
};

function nsw(): Content {
  const year = Math.max(...HSC_YEARS);
  const table = HSC_ATAR_TABLES[year];
  return {
    title: 'How the HSC ATAR is calculated',
    lead: `An HSC ATAR comes from your aggregate: the scaled marks of your best 10 units, added up to a score out of 500. UAC converts that aggregate to an ATAR.${at90(year, 'an aggregate', table, 1)}`,
    steps: [
      'UAC turns every HSC mark into a scaled mark out of 50 for each unit. How a course scales depends on how its students went in all their other courses.',
      'Your best 2 units of English count first.',
      'The best 8 units from everything else are added. These can include more English.',
      'The 10 units add up to your aggregate out of 500, and UAC’s table gives the ATAR for it.',
    ],
    after: 'You need at least 10 units, including 2 units of English.',
    table: {
      caption: `The aggregate each ATAR needed in ${year}`,
      columns: ['ATAR', 'Lowest aggregate, out of 500', 'Average scaled mark per unit, out of 50'],
      rows: pick(table).map(([atar, aggregate]) => [atar.toFixed(2), aggregate.toFixed(1), (aggregate / 10).toFixed(1)]),
    },
    source: { label: `UAC, Report on the Scaling of the ${year} NSW HSC`, href: hscSource(year), note: EACH_YEAR },
  };
}

function vic(): Content {
  return {
    title: 'How the VCE ATAR is calculated',
    lead: `A VCE ATAR comes from your aggregate: the scaled scores of your primary four studies, plus 10% of a fifth and a sixth. VTAC converts that aggregate to an ATAR.${at90(VCE_YEAR, 'an aggregate', VCE_ATAR_TABLE, 2)}`,
    steps: [
      'VTAC turns each study score, which is out of 50, into a scaled score. Scaling adjusts for how strong the competition was in that study.',
      'Your primary four are your best scaled score from an English study (English, English as an Additional Language, English Language or Literature) and your next best three.',
      'A fifth and a sixth study each add 10% of their scaled score.',
      'The total is your aggregate, and VTAC’s table gives the ATAR for it.',
    ],
    after: 'You need an English study and at least four scaled scores.',
    table: {
      caption: `The aggregate each ATAR needed in ${VCE_YEAR}`,
      columns: ['ATAR', 'Lowest aggregate'],
      rows: pick(VCE_ATAR_TABLE).map(([atar, aggregate]) => [atar.toFixed(2), aggregate.toFixed(2)]),
    },
    source: { label: `VTAC, Scaling Report ${VCE_YEAR}`, href: VCE_SOURCE, note: EACH_YEAR },
  };
}

function qld(): Content {
  return {
    title: 'How the Queensland ATAR is calculated',
    lead: 'A Queensland ATAR comes from your Tertiary Entrance Aggregate (TEA): the sum of your best five scaled subject results. QTAC publishes how each subject scales but not the table that turns a TEA into an ATAR, so this page stops at the TEA.',
    steps: [
      'QTAC turns each subject result into a scaled result. A General subject is scaled from its result out of 100, and an Applied subject from its grade.',
      'Your TEA is your best five scaled results: five General subjects, or four General subjects plus one Applied subject or one VET qualification at Certificate III or higher.',
      'QTAC ranks every TEA to give each student an ATAR.',
    ],
    after: 'You must also pass an English subject with a C or better. It does not have to be one of your five.',
    table: {
      caption: `What a VET qualification scaled to in ${QCE_YEAR}`,
      columns: ['Qualification', 'Scaled result'],
      rows: QCE_VET_SCALED.map((v) => [v.level, v.scaled.toFixed(2)]),
    },
    source: { label: `QTAC, ATAR Report ${QCE_YEAR}`, href: QCE_SOURCE, note: 'Scaling is recalculated every year.' },
  };
}

function sace(): Content {
  const rows = ATARS.map((atar) => [atar, saceAggregateFor(atar)] as const).filter((r): r is readonly [number, number] => r[1] !== null && r[0] !== 99.9);
  const for90 = saceAggregateFor(90);
  return {
    title: 'How the SACE ATAR is calculated',
    lead: `A SACE ATAR comes from your university aggregate: the scaled scores of your best 90 credits of Stage 2 study, added up to a score out of 90. SATAC converts that aggregate to an ATAR with a table it publishes each year.${for90 === null ? '' : ` In ${SACE_YEAR}, an aggregate of ${for90.toFixed(2)} gave an ATAR of 90.00.`}`,
    steps: [
      'Every subject gets a scaled score: out of 20 for a 20-credit subject and out of 10 for a 10-credit subject. Your scaled scores are printed on your Tertiary Entrance Statement.',
      'The first 60 credits are your three best 20-credit Tertiary Admissions Subjects (TAS). Two 10-credit TAS from the same learning area can count together in place of one of them.',
      'The last 30 credits, the flexible option, are the best scores from what is left: a 20-credit TAS in full, half of a 20-credit TAS, a 10-credit TAS, or up to 20 credits of Recognised Studies.',
      'The two parts add up to your university aggregate, and SATAC’s table gives the ATAR for it.',
    ],
    table: {
      caption: `The university aggregate each ATAR needed in ${SACE_YEAR}`,
      columns: ['ATAR', 'Lowest aggregate, out of 90', 'Average per 20-credit subject, out of 20'],
      rows: rows.map(([atar, aggregate]) => [atar.toFixed(2), aggregate.toFixed(2), (aggregate / 4.5).toFixed(1)]),
    },
    source: { label: `SATAC, ${SACE_YEAR} university aggregate to ATAR table`, href: SACE_SOURCE, note: EACH_YEAR },
  };
}

function wa(): Content {
  return {
    title: 'How the WACE ATAR is calculated',
    lead: `A WA ATAR comes from your Tertiary Entrance Aggregate (TEA): your best four scaled scores plus bonuses, up to ${WACE_MAX_TEA}. TISC converts that TEA to an ATAR.${at90(WACE_YEAR, 'a TEA', WACE_ATAR_TABLE, 1)}`,
    steps: [
      'Every ATAR course gives you a scaled score out of 100.',
      'Your best four scaled scores are added. No more than two mathematics courses can be among them, and some pairs of courses cannot both count, for example Chemistry and Integrated Science.',
      'A language other than English adds 10% of its scaled score. Mathematics Methods and Mathematics Specialist each add 10% of theirs. The bonuses apply whether or not the course is in your best four.',
      'The total is your TEA, and TISC’s table gives the ATAR for it.',
    ],
    table: {
      caption: `The TEA each ATAR needed in ${WACE_YEAR}`,
      columns: ['ATAR', `Lowest TEA, out of ${WACE_MAX_TEA}`],
      rows: pick(WACE_ATAR_TABLE).map(([atar, tea]) => [atar.toFixed(2), tea.toFixed(1)]),
    },
    source: { label: `TISC, TEA to ATAR summary table, ${WACE_YEAR}`, href: WACE_ATAR_SOURCE, note: EACH_YEAR },
  };
}

function tas(): Content {
  // TASC lists an ATAR for each whole TE score, so each row is the lowest whole score that reached the ATAR.
  const rows = ATARS.filter((atar) => atar !== 99.9).flatMap((atar) => {
    const row = TCE_ATAR_TABLE.find(([, a]) => a >= atar);
    return row ? [[atar, row[0], row[1]] as const] : [];
  });
  const for90 = rows.find(([atar]) => atar === 90);
  return {
    title: 'How the Tasmanian ATAR is calculated',
    lead: `A Tasmanian ATAR comes from your Tertiary Entrance (TE) score: the sum of your best five course scores. TASC converts that TE score to an ATAR.${for90 ? ` In ${TCE_YEAR}, a TE score of ${for90[1]} gave an ATAR of ${for90[2].toFixed(2)}.` : ''}`,
    steps: [
      'Each course gives you an award: EA, HA, CA or SA. TASC turns the award into a course score, and the same award is worth more in a course with a stronger cohort.',
      'Your TE score is the sum of your best five course scores. If you completed four courses, the four count.',
      'TASC’s conversion table gives the ATAR for your TE score.',
    ],
    table: {
      caption: `The TE score each ATAR needed in ${TCE_YEAR}`,
      columns: ['ATAR of at least', 'Lowest whole TE score', 'ATAR at that score'],
      rows: rows.map(([atar, te, actual]) => [atar.toFixed(2), String(te), actual.toFixed(2)]),
    },
    source: { label: `TASC, ${TCE_YEAR} TE Score to ATAR Conversion Report`, href: TCE_ATAR_SOURCE, note: EACH_YEAR },
  };
}

function act(): Content {
  return {
    title: 'How the ACT ATAR is calculated',
    lead: 'An ACT ATAR comes from your Aggregate Score: your best three scaled scores from major courses, plus 0.6 of your next best scaled score. The table that turns an Aggregate Score into an ATAR is not published, so this page stops at the aggregate.',
    steps: [
      'Your college scales the scores of your T and H courses, using its students’ results in the ACT Scaling Test (AST). Your scaled scores are on your Tertiary Entrance Statement.',
      'Your best three scaled scores from major courses count in full.',
      'Your next best scaled score, from a major or a minor, counts at 0.6.',
      'The total is your Aggregate Score, which is converted to an ATAR with a table from the NSW/ACT Scaling Committee.',
    ],
    after: 'For example, majors of 80, 75 and 70 and a fourth score of 65 make 80 + 75 + 70 + 39 = 264.',
    source: { label: 'ACT Board of Senior Secondary Studies and UAC', note: 'The ATAR conversion table is not published.' },
  };
}

const CONTENT: Record<StateKey, () => Content> = { nsw, vic, qld, sace, wa, tas, act };
const headBase = 'px-3 py-2.5 text-xs font-semibold text-muted';
const cell = 'px-3 py-2.5 text-right whitespace-nowrap text-ink-2';

export default function Explained({ state }: { state: StateKey }) {
  const c = CONTENT[state]();
  const source: ReactNode = c.source.href ? (
    <a href={c.source.href} className="underline underline-offset-4">
      {c.source.label}
    </a>
  ) : (
    c.source.label
  );
  return (
    <Section id="how" wash title={c.title}>
      <div className="mt-4 max-w-[680px] text-ink-2">
        <p>{c.lead}</p>
        <ol className="mt-4 list-decimal space-y-2 pl-5">
          {c.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        {c.after && <p className="mt-4">{c.after}</p>}
      </div>

      {c.table && (
        <>
          <h3 className="mt-8 text-md font-semibold">{c.table.caption}</h3>
          <div className="mt-3 max-w-[680px] overflow-x-auto rounded-sm border border-line bg-paper">
            <table className="w-full">
              <thead>
                <tr className="border-b-2 border-ink">
                  {c.table.columns.map((column, i) => (
                    <th key={column} className={`${headBase} ${i === 0 ? 'text-left' : 'text-right'}`}>
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {c.table.rows.map((row) => (
                  <tr key={row[0]} className="border-b border-line-2 last:border-b-0">
                    {row.map((value, i) => (
                      <td key={i} className={i === 0 ? 'px-3 py-2.5 font-semibold' : cell}>
                        {value}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <p className={c.table ? fine : `${fine} max-w-[680px]`}>
        Source: {source}. {c.source.note}
      </p>
    </Section>
  );
}
