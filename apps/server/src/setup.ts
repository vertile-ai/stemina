// What every environment needs before anyone signs in, development and production alike. Safe to run again.
//   - the learner org and its roles (packages/shared DEFAULT_ROLES)
//   - the course content (packages/content, through content/load.ts)
//   - the first Arena season, when there is none (later seasons start on their own: lib/arena.ts currentSeason).
//     Production starts at Season 1 on its first release; the development seed passes the boards' Season 4.
// seed.ts runs this and then adds test sign-ins and demo data; release.ts runs it on every production deploy.
import { DEFAULT_ROLES, LEARNER_ORG } from '@app/shared';
import { loadSchools } from './content/schools';
import { loadContent } from './content/load';
import { db } from './db';
import { SEASON_WEEKS } from './lib/arena';
import { orgs, roles, seasons } from './schema';

export interface SeasonSeed {
  id: string;
  number: number;
  startsAt: Date;
  endsAt: Date;
}

/** Production: Season 1 starts at the first release and runs SEASON_WEEKS weeks. */
export function firstSeason(now = new Date()): SeasonSeed {
  return { id: 's1', number: 1, startsAt: now, endsAt: new Date(now.getTime() + SEASON_WEEKS * 7 * 24 * 60 * 60 * 1000) };
}

/** Development demo: Season 4 with 39 days left, as on the Arena board. Relative to today, so the demo never expires. */
const demoEnd = Date.now() + 39 * 24 * 60 * 60 * 1000;
export const DEMO_SEASON: SeasonSeed = { id: 's4', number: 4, startsAt: new Date(demoEnd - SEASON_WEEKS * 7 * 24 * 60 * 60 * 1000), endsAt: new Date(demoEnd) };

export async function seedBase(log: (line: string) => void = console.log, season: SeasonSeed = firstSeason()) {
  await db.insert(orgs).values(LEARNER_ORG).onConflictDoNothing();
  for (const r of DEFAULT_ROLES)
    await db.insert(roles).values({ orgId: LEARNER_ORG.id, ...r }).onConflictDoUpdate({ target: [roles.orgId, roles.key], set: { name: r.name, permissions: r.permissions } });

  await loadSchools();
  await loadContent();

  // Only when there is no season yet: a running production database already rolls its own.
  const [any] = await db.select({ id: seasons.id }).from(seasons).limit(1);
  if (!any) {
    await db.insert(seasons).values(season).onConflictDoNothing();
    log(`started Arena season ${season.number}`);
  }
  return season;
}
