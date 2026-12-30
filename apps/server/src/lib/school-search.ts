import type { SchoolResult } from '@app/shared';
import { sql } from '../db';

export const AU_STATE_NAMES: Record<string, string> = {
  'South Australia': 'SA', 'Northern Territory': 'NT', Victoria: 'VIC', 'New South Wales': 'NSW', Queensland: 'QLD',
  'Western Australia': 'WA', Tasmania: 'TAS', 'Australian Capital Territory': 'ACT',
};
const capitals: Record<string, string> = {
  SA: 'Adelaide', NT: 'Darwin', VIC: 'Melbourne', NSW: 'Sydney', QLD: 'Brisbane', WA: 'Perth', TAS: 'Hobart', ACT: 'Canberra',
};
const places = Object.entries(AU_STATE_NAMES).flatMap(([region, code]) =>
  [region, code, capitals[code]].map((place) => ({ suffix: ' ' + place.toLowerCase(), region })));

export function schoolKey(input: string) {
  return input.toLowerCase().replace(/\bsaint\b/g, 'st').replace(/^saint(?=[a-z]{2})/, 'st')
    .replace(/^st\./, 'st ').replace(/[.'’‘`]/g, '').replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/^(st \p{L}+) s\b/u, '$1s');
}

export async function searchSchools(input: string, nearby?: string) {
  const full = schoolKey(input);
  if (full.length < 3) return [];
  // A typed location takes precedence over proximity. Preserve exact names like "SEDA College NT".
  const place = places.find(({ suffix }) => full.length >= suffix.length + 3 && full.endsWith(suffix));
  const q = place ? full.slice(0, -place.suffix.length) : full;
  const region = place?.region ?? nearby;
  const prefix = q + '%';
  const words = q.replaceAll(' ', '% ') + '%';
  // Matching a whole phrase such as "Clare High School" against the trigram index also scans
  // thousands of unrelated high schools. Narrow international candidates by the first name word.
  const term = q.split(' ').find((word) => word.length >= 3 && !['the', 'and', 'for', 'high', 'school', 'college'].includes(word));
  // In Adelaide the unqualified short name refers to the boys' college. "Girls" and other qualifiers still win.
  const compact = q.replaceAll(' ', '');
  const preferCollege = compact.startsWith('stpe') && 'stpeterscollege'.startsWith(compact);
  // Search Australian aliases and suburbs locally in the directory. Use the name trigram index for the
  // much larger international list. All states compete for the same 12 places after ranking.
  return sql<SchoolResult[]>`
    with candidates as (
      select id, name, region, country, suburb, priority, search_name as key,
        ${q} = any(aliases) as alias, ${full} = any(aliases) as full_alias,
        exists (select from unnest(aliases) term where term like ${words}) as qualified
      from school_directory where suburb is not null
      union all
      select id, name, region, country, suburb, priority, lower(translate(name, '.''’', '')), false, false, false
      from school_directory where country <> 'AU' and (name ilike ${prefix} ${term ? sql`or ${term} <% name` : sql``})
    ), picks as (
      select props->>'schoolId' as school_id, count(*) as clicks
      from client_events where app = 'play' and name = 'school_pick' and path = '/onboarding'
        and actor_id is not null and ts >= now() - interval '30 days'
      group by 1
    )
    select id, name, country, region, suburb from candidates
    left join picks on school_id = id::text
    where key like ${prefix} or qualified or word_similarity(${q}, key) >= 0.55
    order by
      ${place ? sql`(key = ${full}) desc, full_alias desc, (key like ${full + '%'}) desc,` : sql``}
      (country = 'AU' and (key = ${q} or alias)) desc,
      -- Let a close local spelling of a single name compete with a prefix elsewhere.
      -- A qualifier such as "Catholic" must still beat an unrelated local fuzzy match.
      (key like ${prefix} or qualified or
        (${!q.includes(' ') && q.length >= 6} and left(key, 4) = left(${q}, 4) and word_similarity(${q}, key) >= 0.7)) desc,
      (country = 'AU' and region = ${region ?? ''}) desc,
      (${preferCollege} and id = 8176930) desc,
      (key = ${q}) desc,
      (key like ${prefix}) desc, qualified desc, (country = 'AU') desc,
      case when key like ${prefix} or alias then 0 else floor(word_similarity(${q}, key) * 8) end desc,
      priority + coalesce(clicks, 0) desc,
      similarity(key, ${q}) desc, name, id
    limit 12`;
}
