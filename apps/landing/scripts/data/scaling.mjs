// Scaling data from the admissions centres' published PDFs, written to src/data as JSON.
// Run: node scripts/data/scaling.mjs   (needs pdftotext from poppler on PATH)
//   SATAC  → sace-2025.json   aggregate → ATAR, every 0.05
//   VTAC   → vce-2025.json    study score → scaled score per study, and aggregate → ATAR
//   TISC   → wace-2025.json   scaled score distribution per course, and TEA → ATAR
//   TASC   → tce-2025.json    course score range per award per course, and TE score → ATAR
//   UAC    → hsc.json        Table A3 percentiles per course for five years, and Table A9 aggregate → ATAR
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const HSC_YEARS = [2025, 2024, 2023, 2022, 2021];
// Course names that are spelled or wrapped differently between reports.
const HSC_NAMES = { 'English EALD': 'English EAL/D', 'Information Processes &': 'Information Processes & Technology' };
const SOURCES = {
  sace: 'https://www.satac.edu.au/assets/files/fact-sheet/sacentcet_universityaggregatetoatar_2025.pdf',
  vce: 'https://vtac.edu.au/files/pdf/reports/scaling-report-25.pdf',
  qce: 'https://qtac-files.s3.ap-southeast-2.amazonaws.com/ATAR_Report_2025.pdf',
  wace: 'https://www.tisc.edu.au/static-fixed/statistics/scaling/course-subjects-statistics-summary-specified-percentiles-2025.pdf',
  waceAtar: 'https://www.tisc.edu.au/static/guide/atar-about.tisc',
  tce: 'https://www.tasc.tas.gov.au/wp-content/uploads/2025/12/2025-TASC-Course-Scaling.pdf',
  tceAtar: 'https://www.tasc.tas.gov.au/wp-content/uploads/2025/12/2025-TES-to-ATAR-Conversion-Report.pdf',
  hsc: (year) => `https://uac.edu.au/assets/documents/scaling-reports/scaling-report-${year}-nsw-hsc.pdf`,
};

const dir = mkdtempSync(join(tmpdir(), 'stemina-scaling-'));
async function pdfText(name, url) {
  const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 stemina-data-build' } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const file = join(dir, `${name}.pdf`);
  writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  return execFileSync('pdftotext', ['-layout', file, '-'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}
const write = (name, data) => writeFileSync(new URL(`../../src/data/${name}`, import.meta.url), JSON.stringify(data));
const num = (s) => Number(s.replace(/,/g, ''));

// ---- SACE ----------------------------------------------------------------------------------------------------
{
  const text = await pdfText('sace', SOURCES.sace);
  const table = new Map();
  for (const m of text.matchAll(/(\d{1,2}\.\d{2})\s+(\d{1,2}\.\d{2})(?=\s|$)/g)) table.set(Number(m[1]), Number(m[2]));
  const atar = [...table].sort((a, b) => b[0] - a[0]);
  if (atar[0][0] !== 90 || atar[0][1] !== 99.95) throw new Error('SACE table did not parse from 90.00 → 99.95');
  write('sace-2025.json', { year: 2025, source: SOURCES.sace, atar });
  console.log('sace', atar.length, 'rows', atar[0], atar.at(-1));
}

// ---- VCE -----------------------------------------------------------------------------------------------------
{
  const text = await pdfText('vce', SOURCES.vce);
  const [scalingPart, atarPart] = text.split('Scaled Aggregate to ATAR Table');
  const row = /^(\s*)(\S+)(\s+)(\S.*?)\s+(\d+\.\d)\s+(\d+\.\d)((?:\s+\d+){7})\s*$/;
  const studies = [];
  let group = '';
  let topIndent = Infinity;
  for (const line of scalingPart.split('\n')) {
    const heading = line.match(/^\s+([A-Z][A-Za-z &]+):\s*$/);
    if (heading) {
      group = heading[1];
      continue;
    }
    const m = line.match(row);
    if (!m) continue;
    const indent = m[1].length + m[2].length + m[3].length;
    topIndent = Math.min(topIndent, indent);
    let name = m[4].trim();
    if (indent > topIndent && group && group !== 'Languages' && !name.toLowerCase().includes(group.slice(0, 5).toLowerCase())) name = `${group}: ${name}`;
    if (indent <= topIndent) group = '';
    // scaled[i] is the scaled score for a study score of 20 + 5i
    studies.push({ code: m[2], name, mean: Number(m[5]), scaled: m[7].trim().split(/\s+/).map(Number) });
  }
  const atar = [...atarPart.matchAll(/^\s+(\d{2}\.\d{2})\s+(\d+\.\d{2})\s*$/gm)].map((m) => [Number(m[1]), Number(m[2])]);
  if (studies.length < 60 || atar.length < 30) throw new Error(`VCE parse too small: ${studies.length} studies, ${atar.length} ATAR rows`);
  write('vce-2025.json', { year: 2025, source: SOURCES.vce, studies, atar });
  console.log('vce', studies.length, 'studies', atar.length, 'ATAR rows', studies.find((s) => s.code === 'CH'));
}

// ---- QCE -----------------------------------------------------------------------------------------------------
// QTAC's ATAR Report gives, per subject, the raw and scaled result at the 25th, 50th, 75th, 90th and 99th percentiles.
// It does not publish how a Tertiary Entrance Aggregate converts to an ATAR, so there is no ATAR table to extract.
{
  const text = await pdfText('qce', SOURCES.qce);
  const part = (from, to) => {
    const start = text.indexOf(from);
    return text.slice(start, text.indexOf(to, start));
  };
  const rows = (section, rawPattern) => {
    const out = [];
    let raw = null;
    let subject = null;
    for (const line of section.split('\n')) {
      const r = line.match(new RegExp(`^\\s*Raw((?:\\s+${rawPattern}){5})\\s*$`));
      const s = line.match(/^\s*Scaled((?:\s+\d+\.\d{2}){5})\s*$/);
      const n = line.match(/^\s*(\d{4})\s+(\S.*?)\s*$/);
      if (r) raw = r[1].trim().split(/\s+/);
      else if (n) subject = { code: n[1], name: n[2].replace(/\s+/g, ' ') };
      else if (s && raw && subject) {
        out.push({ ...subject, raw, scaled: s[1].trim().split(/\s+/).map(Number) });
        raw = subject = null;
      }
    }
    return out;
  };
  const general = [
    ...rows(part('Table 6: Distribution', 'Table 7: Distribution'), '\\d+'),
    // Senior External Examination subjects share names with General ones (Chinese), so label them.
    ...rows(part('Table 7: Distribution', 'Table 8: Distribution'), '\\d+').map((r) => ({ ...r, name: `${r.name} (Senior External Examination)` })),
  ].map((r) => ({ ...r, raw: r.raw.map(Number) }));
  // Applied subjects are scaled by letter grade; the report shows the grade and its scaled result at each percentile.
  const applied = rows(part('Table 8: Distribution', 'Table 9: Scaled results'), '[A-E]').map((r) => ({
    code: r.code,
    name: r.name,
    grades: Object.fromEntries(r.raw.map((grade, i) => [grade, r.scaled[i]])),
  }));
  const vet = [...part('Table 9: Scaled results', 'Tertiary Entrance Aggregate').matchAll(/^\s*\S+\s+((?:Certificate \d|Diploma|Advanced Diploma))\s+(\d+\.\d{2})\s*$/gm)].map(
    (m) => ({ level: m[1], scaled: Number(m[2]) }),
  );
  if (general.length < 40 || applied.length < 10 || vet.length < 2) {
    throw new Error(`QCE parse too small: ${general.length} general, ${applied.length} applied, ${vet.length} VET`);
  }
  write('qce-2025.json', { year: 2025, source: SOURCES.qce, percentiles: [25, 50, 75, 90, 99], general, applied, vet });
  console.log('qce', general.length, 'general', applied.length, 'applied', vet, general.find((g) => g.name === 'Chemistry'), applied[0]);
}

// ---- WACE ----------------------------------------------------------------------------------------------------
// TISC publishes how scaled scores were distributed in each course, not how a mark turns into a scaled score.
// The TEA → ATAR table is the "TEA/ATAR summary table" on TISC's ATAR page: 50 rows of (ATAR, minimum TEA).
{
  const text = await pdfText('wace', SOURCES.wace);
  const n = '\\s+(\\d+\\.\\d)';
  const row = new RegExp(`^(\\S.*?)\\s{2,}([\\d,]+)(?:${n}${n}${n}${n}(?:${n}${n}${n}${n})?)?\\s*$`);
  const courses = new Map();
  for (const line of text.split('\n')) {
    const m = line.match(row);
    if (!m) continue;
    const [mean, sd, min, max, p90, p75, p50, p25] = m.slice(3).map((v) => (v === undefined ? undefined : Number(v)));
    // Under 5 students only the count is reported; under 50 the percentiles are left out.
    courses.set(m[1], { name: m[1], students: num(m[2]), mean, sd, min, max, p90, p75, p50, p25 });
  }
  const page = await (await fetch(SOURCES.waceAtar, { headers: { 'user-agent': 'Mozilla/5.0 stemina-data-build' } })).text();
  const start = page.indexOf('TEA/ATAR summary table');
  const table = page.slice(start, page.indexOf('</table>', start));
  const year = Number(page.slice(start - 40, start).match(/(20\d\d)\s*$/)?.[1]);
  const atar = [...table.matchAll(/>(\d{2}\.\d{2})<\/td>\s*<td[^>]*>(\d{2,3}\.\d)<\/td>/g)].map((m) => [Number(m[1]), Number(m[2])]);
  if (courses.size < 70 || atar.length < 40 || year !== 2025) {
    throw new Error(`WACE parse failed: ${courses.size} courses, ${atar.length} ATAR rows, table year ${year}`);
  }
  write('wace-2025.json', { year, source: SOURCES.wace, atarSource: SOURCES.waceAtar, courses: [...courses.values()], atar });
  console.log('wace', courses.size, 'courses', atar.length, 'ATAR rows', courses.get('Chemistry'), atar[0], atar.at(-1));
}

// ---- TCE -----------------------------------------------------------------------------------------------------
// TASC publishes the range of course scores each award earned in each course, and a TE score → ATAR table.
{
  const lines = (await pdfText('tce', SOURCES.tce)).split('\n');
  const courses = [];
  lines.forEach((line, i) => {
    // Code, name, then: LA/PA count, and for SA, CA, HA and EA the minimum, maximum and count, then the average.
    const m = line.match(/^\s*([A-Z]{3}\d{6})\s+(.*?)((?:\s+(?:nr|\d+(?:\.\d)?)){14})\s*$/);
    if (!m) return;
    const v = m[3].trim().split(/\s+/).map(Number);
    // Long names wrap onto the lines above and below the numbers.
    const name = (m[2].trim() || `${lines[i - 1].trim()} ${lines[i + 1].trim()}`).replace(/\s+/g, ' ');
    courses.push({ code: m[1], name, awards: { SA: [v[1], v[2]], CA: [v[4], v[5]], HA: [v[7], v[8]], EA: [v[10], v[11]] } });
  });
  const table = new Map();
  for (const m of (await pdfText('tce-atar', SOURCES.tceAtar)).matchAll(/(?<![\d.])(\d{1,3})\s+(\d{1,2}\.\d{2})(?![\d.])/g)) {
    table.set(Number(m[1]), Number(m[2]));
  }
  const atar = [...table].sort((a, b) => a[0] - b[0]);
  if (courses.length < 45 || atar.length !== 126 || table.get(130) !== 99.95) {
    throw new Error(`TCE parse failed: ${courses.length} courses, ${atar.length} ATAR rows`);
  }
  write('tce-2025.json', { year: 2025, source: SOURCES.tce, atarSource: SOURCES.tceAtar, courses, atar });
  console.log('tce', courses.length, 'courses', atar.length, 'ATAR rows', courses.find((c) => c.code === 'CHM415115'), courses.filter((c) => c.name.includes('  ') || c.name.length > 34));
}

// ---- HSC -----------------------------------------------------------------------------------------------------
{
  const courses = new Map();
  let atar;
  for (const year of HSC_YEARS) {
    const text = await pdfText(`hsc-${year}`, SOURCES.hsc(year));
    let pending = null;
    let count = 0;
    // Table A3 rows: a course line (name, candidature, HSC, numbers) followed by its Scaled line.
    for (const line of text.split('\n')) {
      const hsc = line.match(/^\s*(\S.*?)\s+([\d,]+)\s+HSC((?:\s+\d+\.\d)+)\s*$/i);
      if (hsc) {
        const name = hsc[1].trim().replace(/\s+/g, ' ');
        // "Mathematics Advanced – 2 unit only" is a sub-group of Mathematics Advanced, not a course.
        pending = /2.unit.only/i.test(name) ? null : { name: HSC_NAMES[name] ?? name, hsc: hsc[3].trim().split(/\s+/).map(Number) };
        continue;
      }
      // The 2024 report abbreviates the label to "sca".
      const scaled = line.match(/^\s*sca(?:led)?((?:\s+\d+\.\d)+)\s*$/i);
      if (scaled && pending) {
        const s = scaled[1].trim().split(/\s+/).map(Number);
        // Columns: mean, SD, max, then P99 P90 P75 P50 P25 when the course has 40 or more students.
        const pick = (v) => (v.length >= 8 ? [v[2], ...v.slice(3, 8)] : [v[2]]);
        const entry = courses.get(pending.name) ?? { name: pending.name, years: {} };
        entry.years[year] = { hsc: pick(pending.hsc), scaled: pick(s), mean: [pending.hsc[0], s[0]] };
        courses.set(pending.name, entry);
        pending = null;
        count++;
      }
    }
    if (count < 80) throw new Error(`HSC ${year}: only ${count} courses parsed from Table A3`);
    console.log('hsc', year, count, 'courses');

    if (year === HSC_YEARS[0]) {
      const page = text.split('\f').findLast((p) => /Table A9\s+Relationship between the ATAR and aggregates/.test(p));
      const years = page.match(/ATAR((?:\s+20\d\d){5})/)[1].trim().split(/\s+/).map(Number);
      atar = Object.fromEntries(years.map((y) => [y, []]));
      for (const m of page.matchAll(/^\s+(\d{2}\.\d{2})((?:\s+\d{3}\.\d){5})\s*$/gm)) {
        m[2].trim().split(/\s+/).forEach((agg, i) => atar[years[i]].push([Number(m[1]), num(agg)]));
      }
      if (atar[year].length < 10) throw new Error('HSC Table A9 did not parse');
    }
  }
  const list = [...courses.values()].sort((a, b) => a.name.localeCompare(b.name));
  write('hsc.json', { years: HSC_YEARS, source: SOURCES.hsc('YEAR'), atar, courses: list });
  console.log('hsc', list.length, 'courses overall', JSON.stringify(list.find((c) => c.name === 'Chemistry').years[2025]), atar[2025][0]);
}
