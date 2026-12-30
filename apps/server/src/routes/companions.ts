// Workstream D: the companion collection. Contracts: packages/shared/src/api/arena.ts (CompanionView).
// Companions are earned by learning, never sold: there is no purchase endpoint, on purpose.
import { DEFAULT_COMPANION_NAME, normalizeCompanionName } from '@app/shared';
import { and, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { type AppEnv, badRequest, jsonBody, userId } from '../context';
import { db } from '../db';
import { touchPresence } from '../lib/arena';
import { listCompanions, ownsCompanion, refreshCompanions } from '../lib/companions';
import { profiles, userCompanions } from '../schema';

export const companions = new Hono<AppEnv>();

companions.get('/companions', async (c) => {
  const uid = userId(c);
  await touchPresence(uid);
  await refreshCompanions(uid); // progress from practice, mastery, streaks, duels and league matches
  return c.json(await listCompanions(uid));
});

companions.post('/companions/:id/equip', async (c) => {
  const uid = userId(c);
  const id = c.req.param('id');
  if (!(await ownsCompanion(uid, id))) throw badRequest('Unlock this companion first');
  await db.update(profiles).set({ equippedCompanionId: id }).where(eq(profiles.userId, uid));
  return c.json(await listCompanions(uid));
});

// The learner's own name for a companion; the AI tutor goes by it while that companion is carried.
companions.patch('/companions/:id', async (c) => {
  const uid = userId(c);
  const id = c.req.param('id');
  if (!(await ownsCompanion(uid, id))) throw badRequest('Unlock this companion first');
  const raw = (await jsonBody<{ name: string | null }>(c)).name;
  if (raw === undefined) throw badRequest('Send a name, or null to clear it');
  let name: string | null = null;
  if (raw !== null && !(typeof raw === 'string' && !raw.trim())) {
    name = normalizeCompanionName(raw);
    if (!name) throw badRequest('Use 1 to 20 letters, numbers, spaces, hyphens or apostrophes');
    if (name === DEFAULT_COMPANION_NAME) name = null; // the default is not a custom name
  }
  await db.update(userCompanions).set({ name }).where(and(eq(userCompanions.userId, uid), eq(userCompanions.companionId, id)));
  return c.json(await listCompanions(uid));
});
