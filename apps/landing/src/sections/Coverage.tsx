import { Check, Minus } from 'lucide-react';
import { STATES } from '../states';
import { Section, fine } from '../ui';

type Tile = {
  key: string;
  region: string;
  certificate: string;
  centre: string;
  path: string;
  live: boolean;
  publishes: { scaling: boolean; aggregate: boolean; honour: boolean };
  note: string;
  place: string;
};

const byKey = Object.fromEntries(STATES.map((s) => [s.key, s]));

// NT and SA share the SACE calculator (both go through SATAC) but publish under different certificates, so they get their own tiles.
const TILES: Tile[] = [
  {
    key: 'qld',
    region: 'QLD',
    certificate: byKey.qld.certificate,
    centre: byKey.qld.centre,
    path: byKey.qld.path,
    live: byKey.qld.live,
    publishes: byKey.qld.publishes,
    note: byKey.qld.note,
    place: 'md:col-start-3 md:row-start-1',
  },
  {
    key: 'wa',
    region: 'WA',
    certificate: byKey.wa.certificate,
    centre: byKey.wa.centre,
    path: byKey.wa.path,
    live: byKey.wa.live,
    publishes: byKey.wa.publishes,
    note: byKey.wa.note,
    place: 'md:col-start-1 md:row-start-2',
  },
  {
    key: 'sa',
    region: 'SA',
    certificate: 'SACE',
    centre: 'SATAC',
    path: byKey.sace.path,
    live: true,
    publishes: { scaling: false, aggregate: true, honour: false },
    note: 'SATAC publishes the aggregate to ATAR table and no subject scaling. The SACE Board names merit winners only.',
    place: 'md:col-start-2 md:row-start-2',
  },
  {
    key: 'nsw',
    region: 'NSW',
    certificate: byKey.nsw.certificate,
    centre: byKey.nsw.centre,
    path: byKey.nsw.path,
    live: byKey.nsw.live,
    publishes: byKey.nsw.publishes,
    note: byKey.nsw.note,
    place: 'md:col-start-3 md:row-start-2',
  },
  {
    key: 'act',
    region: 'ACT',
    certificate: byKey.act.certificate,
    centre: byKey.act.centre,
    path: byKey.act.path,
    live: byKey.act.live,
    publishes: byKey.act.publishes,
    note: byKey.act.note,
    place: 'md:col-start-4 md:row-start-2',
  },
  {
    key: 'nt',
    region: 'NT',
    certificate: 'NTCET',
    centre: 'via SATAC',
    path: byKey.sace.path,
    live: true,
    publishes: { scaling: false, aggregate: true, honour: false },
    note: 'NT students sit the NTCET. SATAC calculates the ATAR with the same aggregate table as SACE, and does not publish subject scaling.',
    place: 'md:col-start-2 md:row-start-1',
  },
  {
    key: 'vic',
    region: 'VIC',
    certificate: byKey.vic.certificate,
    centre: byKey.vic.centre,
    path: byKey.vic.path,
    live: byKey.vic.live,
    publishes: byKey.vic.publishes,
    note: byKey.vic.note,
    place: 'md:col-start-3 md:row-start-3',
  },
  {
    key: 'tas',
    region: 'TAS',
    certificate: byKey.tas.certificate,
    centre: byKey.tas.centre,
    path: byKey.tas.path,
    live: byKey.tas.live,
    publishes: byKey.tas.publishes,
    note: byKey.tas.note,
    place: 'md:col-start-4 md:row-start-3',
  },
];

const ROWS: [keyof Tile['publishes'], string][] = [
  ['scaling', 'Subject scaling'],
  ['aggregate', 'Aggregate to ATAR'],
  ['honour', 'Honour roll'],
];

export default function Coverage({ onNavigate }: { onNavigate: (path: string) => void }) {
  return (
    <Section id="coverage" title="What each state publishes" intro="Official figures only. Where a state publishes nothing, I note it here.">
      <ul className="mt-6 grid grid-cols-2 gap-2.5 md:grid-cols-4">
        {TILES.map((s) => (
          <li
            key={s.key}
            className={`rounded-sm border bg-paper p-3.5 ${s.publishes.scaling && s.publishes.aggregate ? 'border-line' : 'border-bad'} ${s.place}`}
          >
            <h3 className="text-lg leading-tight font-extrabold tracking-tight">{s.region}</h3>
            <p className="mb-2.5 text-xs text-muted">
              {s.certificate} · {s.centre}
            </p>
            <ul className="flex flex-col gap-1 text-sm">
              {ROWS.map(([key, label]) => (
                <li key={key} className={`flex items-start gap-1.5 ${s.publishes[key] ? 'text-ink-2' : 'text-muted'}`}>
                  {s.publishes[key] ? <Check aria-hidden size={15} className="mt-0.5 shrink-0 text-good" /> : <Minus aria-hidden size={15} className="mt-0.5 shrink-0 text-bad" />}
                  <span>
                    {label}
                    <span className="sr-only">{s.publishes[key] ? ': published' : ': not published'}</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-2.5 text-xs text-muted">{s.note}</p>
            <a
              href={s.path}
              onClick={(e) => (e.preventDefault(), onNavigate(s.path))}
              className="mt-3 inline-block text-sm font-semibold whitespace-nowrap underline"
            >
              {s.live ? 'Open calculator' : 'Not on Stemina yet'}
            </a>
          </li>
        ))}
      </ul>
      <p className={fine}>
        “Honour roll” means a public list of top results by school, not an awards list. Where a state has no aggregate to ATAR
        table we show the aggregate and stop there. SATAC does not publish subject scaling for SA and the NT; the SACE calculator
        works from your Tertiary Entrance Statement instead.
      </p>
    </Section>
  );
}
