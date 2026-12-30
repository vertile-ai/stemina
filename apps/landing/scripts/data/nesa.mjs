// NSW honour roll: per-school and per-course top-band counts for one HSC year, from NESA's published merit lists.
// Run: node scripts/data/nesa.mjs 2025           →  src/data/nsw-honour-2025.json
//      node scripts/data/nesa.mjs --all          →  every year with a live Distinguished Achievers index
// Only totals are kept; student names never leave NESA's site.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const NSW = 'https://www.nsw.gov.au';
const UA = { headers: { 'user-agent': 'Mozilla/5.0 stemina-data-build' } };

async function get(url) {
  const res = await fetch(url, UA);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res;
}

/** Discover Top Achievers CSV paths from NESA's official list page. */
async function topAchieversCsvPaths() {
  const html = await (await get(`${NSW}/education-and-training/nesa/awards-and-events/hsc-merit-lists/top-achievers-course`)).text();
  const paths = {};
  for (const m of html.matchAll(/href="([^"]*?(\d{4})-hsc-top-achievers-in-course\.csv)"/gi)) {
    paths[m[2]] = m[1].startsWith('http') ? new URL(m[1]).pathname : m[1];
  }
  return paths;
}

function parseCsvLine(line) {
  return [...line.matchAll(/("([^"]|"")*"|[^,]*)(,|$)/g)].map((m) => m[1].replace(/^"|"$/g, '').replace(/""/g, '"'));
}

async function buildYear(year, csvPath) {
  // Distinguished Achievers: the search index behind NESA's own list page, one row per student per top-band course.
  const query = {
    size: 0,
    track_total_hits: true,
    aggs: {
      schools: {
        terms: { field: 'main_school_name.keyword', size: 2000 },
        aggs: {
          students: {
            cardinality: {
              script: { lang: 'painless', source: "doc['last_name.keyword'].value + '|' + doc['first_name.keyword'].value" },
            },
          },
          courses: { terms: { field: 'top_band_courses.keyword', size: 500 } },
        },
      },
      courses: { terms: { field: 'top_band_courses.keyword', size: 500 } },
    },
  };
  const search = new URL(`${NSW}/api/v1/elasticsearch/prod_nesa_${year}_hsc_distinguished_achievers/_search`);
  search.searchParams.set('source_content_type', 'application/json');
  search.searchParams.set('source', JSON.stringify(query));
  const da = await (await get(search)).json();
  if (!da.aggregations) {
    const err = da.error?.reason ?? JSON.stringify(da).slice(0, 300);
    throw new Error(`No aggregations for ${year}: ${err}`);
  }

  if (!csvPath) throw new Error(`No Top Achievers CSV path for ${year}`);
  const csv = (await (await get(NSW + csvPath)).text()).replace(/^\uFEFF/, '').trim().split(/\r?\n/).slice(1);
  const ranksBySchool = new Map();
  const ranksByCourse = new Map();
  for (const line of csv) {
    const f = parseCsvLine(line);
    const [courseNumber, , , , , school] = f;
    if (!school) continue;
    ranksBySchool.set(school, (ranksBySchool.get(school) ?? 0) + 1);
    ranksByCourse.set(courseNumber, (ranksByCourse.get(courseNumber) ?? 0) + 1);
  }

  const parseCourse = (key) => {
    const [code, ...name] = String(key).split(' - ');
    return { code, name: name.join(' - ') };
  };

  const schools = da.aggregations.schools.buckets
    .map((b) => ({
      name: b.key,
      topBand: b.doc_count,
      students: b.students.value,
      stateRanks: ranksBySchool.get(b.key) ?? 0,
      courses: b.courses.buckets.map((c) => {
        const { code, name } = parseCourse(c.key);
        return { code, name, topBand: c.doc_count };
      }),
    }))
    .sort((a, b) => b.topBand - a.topBand || a.name.localeCompare(b.name));

  const courses = da.aggregations.courses.buckets
    .map((b) => {
      const { code, name } = parseCourse(b.key);
      return { code, name, topBand: b.doc_count, stateRanks: ranksByCourse.get(code) ?? 0 };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const out = {
    year: Number(year),
    source: 'NESA HSC merit lists: Distinguished Achievers and Top Achievers in Course',
    totals: { topBand: da.hits.total.value, stateRanks: csv.length, courses: courses.length, schools: schools.length },
    schools,
    courses,
  };
  writeFileSync(new URL(`../../src/data/nsw-honour-${year}.json`, import.meta.url), JSON.stringify(out));
  console.log(year, out.totals, schools.slice(0, 3).map((s) => s.name));
  return out;
}

const csvPaths = await topAchieversCsvPaths();
const args = process.argv.slice(2);
const all = args.includes('--all');
const years = all
  ? Object.keys(csvPaths)
      .map(Number)
      .sort((a, b) => b - a)
  : [Number(args[0] ?? '2025')];

const failed = [];
for (const year of years) {
  try {
    await buildYear(year, csvPaths[year]);
  } catch (err) {
    if (all) {
      console.warn(`Skipping ${year}: ${err.message}`);
      failed.push(year);
    } else {
      throw err;
    }
  }
}
if (all) console.log('Built years with Distinguished Achievers data. Skipped:', failed.join(', ') || 'none');


function writeDerived(skipped) {
  const dir = new URL('../../src/data/', import.meta.url);
  const files = readdirSync(dir)
    .filter((name) => /^nsw-honour-\d{4}\.json$/.test(name))
    .sort()
    .reverse();
  const editions = [];
  const hist = new Map();
  const years = [];
  for (const name of files) {
    const d = JSON.parse(readFileSync(new URL(name, dir), 'utf8'));
    years.push(d.year);
    editions.push({ year: d.year, totals: d.totals, source: d.source });
    for (const s of d.schools) {
      if (!s.courses) continue;
      let school = hist.get(s.name);
      if (!school) {
        school = new Map();
        hist.set(s.name, school);
      }
      for (const c of s.courses) {
        let course = school.get(c.name);
        if (!course) {
          course = {};
          school.set(c.name, course);
        }
        course[d.year] = c.topBand;
      }
    }
  }
  const yearsSorted = [...new Set(years)].sort((a, b) => b - a);
  const schools = {};
  for (const [name, courses] of hist) {
    const packed = {};
    for (const [course, byYear] of courses) {
      packed[course] = yearsSorted.map((y) => byYear[y] ?? 0);
    }
    schools[name] = packed;
  }
  writeFileSync(new URL('nsw-honour-index.json', dir), JSON.stringify({ years: yearsSorted, unavailable: skipped, editions }));
  writeFileSync(new URL('nsw-band6-history.json', dir), JSON.stringify({ years: yearsSorted, schools }));
  // Per-school course counts live in nsw-band6-history.json; drop them from the year files so the honour-roll chunk stays small.
  for (const name of files) {
    const d = JSON.parse(readFileSync(new URL(name, dir), 'utf8'));
    for (const s of d.schools) delete s.courses;
    writeFileSync(new URL(name, dir), JSON.stringify(d));
  }
  console.log('Wrote nsw-honour-index.json and nsw-band6-history.json for', yearsSorted.join(', '));
}

if (all) writeDerived(failed);
