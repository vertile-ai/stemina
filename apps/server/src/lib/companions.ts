// Companion collection. Owner: workstream D. Unlocks come from learning events (practice sets, mastered topics,
// streaks, friend wins, league matches); nothing is ever sold. Progress is recomputed from what the learner has
// done (refreshCompanions) and never goes down, so a dot point that slips below mastered later keeps its credit.
import { COMPANIONS, type CompanionDef, type CompanionView, DEFAULT_COMPANION_NAME, MASTERY } from '@app/shared';
import { and, countDistinct, eq, gte, inArray, isNotNull, sql } from 'drizzle-orm';
import { db } from '../db';
import { arenaMatchPlayers, arenaMatches, courses, dimensions, practiceSessions, profiles, conceptMastery, concepts, topics, userCompanions } from '../schema';

export async function grantCompanion(userId: string, companionId: string) {
  const def = COMPANIONS.find((c) => c.id === companionId);
  if (!def) throw new Error(`Unknown companion ${companionId}`);
  await db
    .insert(userCompanions)
    .values({ userId, companionId, progress: def.goal, unlockedAt: new Date() })
    .onConflictDoUpdate({ target: [userCompanions.userId, userCompanions.companionId], set: { progress: def.goal, unlockedAt: new Date() } });
}

/** Progress toward one companion's unlock, from the learner's data. */
async function measure(userId: string, def: CompanionDef, ctx: { courseIds: string[]; longestStreak: number; streakDays: number }): Promise<number> {
  const u = def.unlock;
  switch (u.kind) {
    case 'starter': {
      // A finished practice set in the subject area (the default companion is granted at onboarding).
      const [r] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(practiceSessions)
        .innerJoin(courses, eq(courses.id, practiceSessions.courseId))
        .where(and(eq(practiceSessions.userId, userId), isNotNull(practiceSessions.completedAt), eq(courses.area, u.area)));
      return (r?.n ?? 0) > 0 ? 1 : 0;
    }
    case 'master-topic': {
      // The learner's course in that area (first one they picked); dot points (concepts) of topic N at mastered.
      const own = ctx.courseIds.length ? await db.select({ id: courses.id }).from(courses).where(and(inArray(courses.id, ctx.courseIds), eq(courses.area, u.area))) : [];
      const courseId = ctx.courseIds.find((id) => own.some((c) => c.id === id));
      if (!courseId) return 0;
      const [r] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(conceptMastery)
        .innerJoin(concepts, eq(concepts.id, conceptMastery.conceptId))
        .innerJoin(dimensions, eq(dimensions.id, concepts.dimensionId))
        .innerJoin(topics, eq(topics.id, dimensions.topicId))
        .where(and(eq(conceptMastery.userId, userId), eq(topics.courseId, courseId), eq(topics.number, u.topicNumber), gte(conceptMastery.score, MASTERY.MASTERED)));
      return r?.n ?? 0;
    }
    case 'streak':
      return Math.max(ctx.longestStreak, ctx.streakDays);
    case 'friends-beaten': {
      // Distinct friends beaten in friend duels (live or their ghost run).
      const opp = db
        .select({ matchId: arenaMatchPlayers.matchId, userId: arenaMatchPlayers.userId })
        .from(arenaMatchPlayers)
        .as('opp');
      const [r] = await db
        .select({ n: countDistinct(opp.userId) })
        .from(arenaMatchPlayers)
        .innerJoin(arenaMatches, eq(arenaMatches.id, arenaMatchPlayers.matchId))
        .innerJoin(opp, and(eq(opp.matchId, arenaMatchPlayers.matchId), sql`${opp.userId} <> ${arenaMatchPlayers.userId}`))
        .where(and(eq(arenaMatchPlayers.userId, userId), eq(arenaMatches.kind, 'friend'), eq(arenaMatchPlayers.result, 'win'), eq(arenaMatchPlayers.ghost, false)));
      return Number(r?.n ?? 0);
    }
    case 'league-matches': {
      const [r] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(arenaMatchPlayers)
        .innerJoin(arenaMatches, eq(arenaMatches.id, arenaMatchPlayers.matchId))
        .where(and(eq(arenaMatchPlayers.userId, userId), eq(arenaMatches.kind, 'team'), eq(arenaMatchPlayers.ghost, false), isNotNull(arenaMatchPlayers.result)));
      return r?.n ?? 0;
    }
  }
}

/** Recompute progress for every companion; unlock those that reached their goal. Returns the newly unlocked ids. */
export async function refreshCompanions(userId: string): Promise<string[]> {
  const [p] = await db.select().from(profiles).where(eq(profiles.userId, userId));
  if (!p) return [];
  const rows = await db.select().from(userCompanions).where(eq(userCompanions.userId, userId));
  const ctx = { courseIds: p.courseIds, longestStreak: p.longestStreak, streakDays: p.streakDays };
  const unlocked: string[] = [];
  for (const def of COMPANIONS) {
    const row = rows.find((r) => r.companionId === def.id);
    if (row?.unlockedAt) continue;
    const progress = Math.min(def.goal, Math.max(row?.progress ?? 0, await measure(userId, def, ctx)));
    if (row && progress === row.progress) continue;
    if (!row && progress === 0) continue;
    const unlockedAt = progress >= def.goal ? new Date() : null;
    await db
      .insert(userCompanions)
      .values({ userId, companionId: def.id, progress, unlockedAt })
      .onConflictDoUpdate({ target: [userCompanions.userId, userCompanions.companionId], set: { progress, unlockedAt } });
    if (unlockedAt) unlocked.push(def.id);
  }
  // A learner without a carried companion carries the first one they own.
  if (!p.equippedCompanionId && unlocked.length) await db.update(profiles).set({ equippedCompanionId: unlocked[0] }).where(eq(profiles.userId, userId));
  return unlocked;
}

export async function listCompanions(userId: string): Promise<CompanionView[]> {
  const rows = await db.select().from(userCompanions).where(eq(userCompanions.userId, userId));
  const [p] = await db.select({ eq: profiles.equippedCompanionId }).from(profiles).where(eq(profiles.userId, userId));
  return COMPANIONS.map((c) => {
    const r = rows.find((x) => x.companionId === c.id);
    return {
      id: c.id,
      name: c.name,
      species: c.species,
      area: c.area,
      tier: c.tier,
      howToEarn: c.howToEarn,
      arenaPerk: c.arenaPerk,
      learnPerk: c.learnPerk,
      goTo: c.goTo,
      progress: Math.min(r?.progress ?? 0, c.goal),
      goal: c.goal,
      owned: !!r?.unlockedAt,
      equipped: p?.eq === c.id && !!r?.unlockedAt,
      customName: r?.name ?? null,
    };
  });
}

export async function ownsCompanion(userId: string, companionId: string) {
  const [r] = await db.select().from(userCompanions).where(and(eq(userCompanions.userId, userId), eq(userCompanions.companionId, companionId)));
  return !!r?.unlockedAt;
}

/** The carried companion, only if the learner still owns it. */
export async function equippedCompanion(userId: string): Promise<string | null> {
  const [p] = await db.select({ eq: profiles.equippedCompanionId }).from(profiles).where(eq(profiles.userId, userId));
  if (!p?.eq) return null;
  return (await ownsCompanion(userId, p.eq)) ? p.eq : null;
}

/** Who the AI tutor is for this learner: the carried, still-owned companion's custom name (else the default) and
 *  species. Default name and no species when nothing is carried. */
export async function companionPersona(userId: string): Promise<{ name: string; species?: string }> {
  const [p] = await db.select({ eq: profiles.equippedCompanionId }).from(profiles).where(eq(profiles.userId, userId));
  if (!p?.eq) return { name: DEFAULT_COMPANION_NAME };
  const [r] = await db.select().from(userCompanions).where(and(eq(userCompanions.userId, userId), eq(userCompanions.companionId, p.eq)));
  if (!r?.unlockedAt) return { name: DEFAULT_COMPANION_NAME };
  return { name: r.name ?? DEFAULT_COMPANION_NAME, species: COMPANIONS.find((c) => c.id === p.eq)?.species };
}
