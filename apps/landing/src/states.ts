// The certificates the site covers, with what each state's authorities publish.
// Each `publishes` flag was checked against the authority's own site or report in November 2026; `note` says what was found.
export const ATAR_BASE = '/tools/atar-calculator';
export const SOURCES_PATH = `${ATAR_BASE}/sources`;

export type StateKey = 'nsw' | 'vic' | 'qld' | 'sace' | 'wa' | 'tas' | 'act';

export type StateInfo = {
  key: StateKey;
  path: string;
  /** Tab label, e.g. "NSW" + "HSC". */
  region: string;
  certificate: string;
  centre: string;
  /** Whether a working calculator exists on this site yet. */
  live: boolean;
  /** scaling: per-subject scaling data. aggregate: a table turning the aggregate into an ATAR. honour: a list of top results by school. */
  publishes: { scaling: boolean; aggregate: boolean; honour: boolean };
  note: string;
};

export const STATES: StateInfo[] = [
  {
    key: 'nsw',
    path: `${ATAR_BASE}/nsw`,
    region: 'NSW',
    certificate: 'HSC',
    centre: 'UAC',
    live: true,
    publishes: { scaling: true, aggregate: true, honour: true },
    note: 'UAC publishes a scaling report each year; NESA publishes merit lists by student, school and course.',
  },
  {
    key: 'vic',
    path: `${ATAR_BASE}/vic`,
    region: 'VIC',
    certificate: 'VCE',
    centre: 'VTAC',
    live: true,
    publishes: { scaling: true, aggregate: true, honour: true },
    note: 'VTAC publishes a scaling report with the aggregate table; VCAA lists study scores of 40 and above by school.',
  },
  {
    key: 'qld',
    path: `${ATAR_BASE}/qld`,
    region: 'QLD',
    certificate: 'QCE',
    centre: 'QTAC',
    live: true,
    publishes: { scaling: true, aggregate: false, honour: false },
    note: 'QTAC’s ATAR Report gives scaled results per subject but no table from aggregate to ATAR. QCAA names award winners only.',
  },
  {
    key: 'sace',
    path: `${ATAR_BASE}/sa`,
    region: 'SA · NT',
    certificate: 'SACE',
    centre: 'SATAC',
    live: true,
    publishes: { scaling: false, aggregate: true, honour: false },
    note: 'SATAC publishes the aggregate to ATAR table and no subject scaling. The SACE Board names merit winners only.',
  },
  {
    key: 'wa',
    path: `${ATAR_BASE}/wa`,
    region: 'WA',
    certificate: 'WACE',
    centre: 'TISC',
    live: true,
    publishes: { scaling: true, aggregate: true, honour: true },
    note: 'TISC publishes how scaled scores were spread in each course and a TEA to ATAR table, but not how a mark becomes a scaled score. SCSA publishes exhibitions and awards by school.',
  },
  {
    key: 'tas',
    path: `${ATAR_BASE}/tas`,
    region: 'TAS',
    certificate: 'TCE',
    centre: 'TASC',
    live: true,
    publishes: { scaling: true, aggregate: true, honour: false },
    note: 'TASC publishes the course scores each award earned and a TE score to ATAR conversion report. It names award winners and the top 100 scores only.',
  },
  {
    key: 'act',
    path: `${ATAR_BASE}/act`,
    region: 'ACT',
    certificate: 'BSSS',
    centre: 'UAC',
    live: true,
    publishes: { scaling: false, aggregate: false, honour: false },
    note: 'Courses are scaled within each college. The aggregate is converted to an ATAR with a table from the NSW/ACT Scaling Committee that is not published.',
  },
];

/** What the page calls its calculator: ACT has no ATAR table, QLD none from aggregate to ATAR. */
export const calculatorLabel = (state: StateInfo) =>
  state.key === 'act' ? 'aggregate calculator' : state.publishes.aggregate || !state.live ? 'ATAR calculator' : 'scaling calculator';

export const stateForPath =(path: string) => STATES.find((s) => s.path === path.replace(/\/$/, '')) ?? STATES[0];
