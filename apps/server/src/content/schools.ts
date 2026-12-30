import { createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { createGunzip, gunzipSync } from 'node:zlib';
import search from '../../data/au-search.json' with { type: 'json' };
import { sql } from '../db';
import { schoolKey } from '../lib/school-search';

interface AustralianSchool {
  id: number;
  acaraId: number;
  name: string;
  suburb: string;
  region: string;
  secondary: boolean;
}

async function australianSchools() {
  const data = await readFile(new URL('../../data/au-schools.json.gz', import.meta.url));
  const schools: AustralianSchool[] = JSON.parse(gunzipSync(data).toString());
  const aliases: Record<number, string[]> = search.aliases;
  return schools.map(({ acaraId, secondary, ...school }) => {
    const name = schoolKey(school.name);
    const terms = new Set((aliases[acaraId] ?? []).map(schoolKey));
    terms.add(schoolKey(`${school.name} ${school.suburb}`));
    if (name.startsWith('the ')) terms.add(name.slice(4));
    if (name.startsWith('st ')) {
      terms.add(name.replace('st ', 'st'));
      // "St Peter College" and "St Peter's College" refer to the same school.
      if (/['’]s\b/i.test(school.name)) terms.add(schoolKey(school.name.replace(/['’]s\b/gi, '')));
    }
    if (secondary) {
      const initials = name.split(' ').filter((word) => !['and', 'at', 'for', 'of', 'the'].includes(word)).map((word) => word[0]).join('');
      if (initials.length >= 3) terms.add(initials);
    }
    for (const term of [...terms]) {
      // Initials alone can describe several schools, e.g. MLC Kew and MLC Claremont.
      if (!term.includes(' ')) terms.add(`${term} ${schoolKey(school.suburb)}`);
      else if (term.startsWith('st ')) terms.add(term.replaceAll(' ', ''));
    }
    // A small head start in the absence of picks, measured in the same units as recent selections.
    const priority = acaraId in search.featured ? 3 : secondary ? 1 : 0;
    return { ...school, search_name: name, aliases: [...terms], priority };
  });
}

export async function loadSchools() {
  await sql.begin(async (tx) => {
    const existing = await tx`select id from school_directory limit 1`;
    if (!existing.length) {
      const input = createReadStream(new URL('../../data/schools.csv.gz', import.meta.url));
      const output = await tx`copy school_directory (id, name, region, country) from stdin with (format csv, force_not_null (region))`.writable();
      await pipeline(input, createGunzip(), output);
    }
    // Unmatched GeoNames records keep their IDs for saved profiles, but only the Australian list has suburbs.
    const schools = await australianSchools();
    await tx`insert into school_directory as d (id, name, region, country, suburb, search_name, aliases, priority)
      select id, name, region, 'AU', suburb, search_name, aliases, priority
      from jsonb_to_recordset(${JSON.stringify(schools)}::jsonb) as s(
        id int, name text, region text, suburb text, search_name text, aliases text[], priority int)
      on conflict (id) do update set name = excluded.name, region = excluded.region, suburb = excluded.suburb,
        search_name = excluded.search_name, aliases = excluded.aliases, priority = excluded.priority
      where (d.name, d.region, d.suburb, d.search_name, d.aliases, d.priority) is distinct from
            (excluded.name, excluded.region, excluded.suburb, excluded.search_name, excluded.aliases, excluded.priority)`;
  });
}
