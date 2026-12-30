// Public catalogue: Play's four courses, one per subject area. No sign-in needed (the marketing page and onboarding
// preview use it).
import { AREA_ICON, type CourseSummary } from '@app/shared';
import { asc, eq, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { db } from '../db';
import { flag } from '../flags';
import { courses, user } from '../schema';

export const catalog = new Hono();

export const christmasSkinEnabled = () => flag('play.christmas-skin', false);

// The static landing site can offer the same previews as Play without a session or an OFREP key.
catalog.get('/skins', async (c) => {
  c.header('Cache-Control', 'no-store');
  return c.json({ christmasSkin: await christmasSkinEnabled() });
});

catalog.get('/enrolment', async (c) => {
  const [stats] = await db.select({
    total: sql<number>`count(*)::int`,
    atMidnight: sql<number>`count(*) filter (where ${user.createdAt} < current_date)::int`,
  }).from(user);
  return c.json(stats);
});

catalog.get('/catalog', async (c) => {
  const rows = await db.select().from(courses).orderBy(asc(courses.sortOrder));
  return c.json<CourseSummary[]>(rows.map((r) => ({ id: r.id, name: r.name, shortName: r.shortName, area: r.area, icon: AREA_ICON[r.area], available: true })));
});
