// Each study reward grants lifetime XP for levels and the same amount of REP for Mina. Also tracks xp_events, study_days and
// user_quests. Owner: workstream A. Other workstreams call these; they do not write those tables.
//
// Quests advance from these events:
//   recordStudy({ questions })      → 'questions'      (automatic)
//   recordStudy({ minutes })        → 'minutes'        (automatic)
//   awardXp(…, 'lesson', lessonId)  → 'lesson'         (automatic, B's /lessons/:id/complete)
//   advanceQuest(userId, 'practice-set')               C, when a practice set finishes
//   advanceQuest(userId, 'arena-match') and 'arena-win' D, when a match finishes (wins: ranked only)
import { AREA_COURSE_IDS, DEFAULT_COMPANION_NAME, type ProfileView, QUESTS, type QuestKind, type QuestView, type ReleaseSkin, effectiveSchoolYear, levelOf, nextQuestProgress, questPeriodStart, questsFor, skinCatalog, skinDays, xpWithBoost } from '@app/shared';
import { and, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { db } from '../db';
import { profiles, studyDays, userCompanions, userQuests, xpEvents } from '../schema';
import { neutralHandle } from './handles';
import { addDays, dayIn, newId, shortCode } from './ids';

type ProfileRow = typeof profiles.$inferSelect;

/** Create the profile for a new sign-in (called from the better-auth user hook and the seed), with all four courses. */
export async function ensureProfile(userId: string, _email?: string) {
  const [existing] = await db.select().from(profiles).where(eq(profiles.userId, userId));
  if (existing) return existing;
  // A neutral public handle, never from the email (the Privacy page: "never your name or email"); lib/handles.ts.
  for (let i = 0; i < 20; i++) {
    const handle = neutralHandle();
    const [row] = await db.insert(profiles).values({ userId, handle, friendCode: shortCode(6), courseIds: AREA_COURSE_IDS }).onConflictDoNothing().returning();
    if (row) return row;
    const [again] = await db.select().from(profiles).where(eq(profiles.userId, userId));
    if (again) return again;
  }
  throw new Error('Could not create a unique handle');
}

/** `companionName`: the AI tutor's name (companionPersona); pass it wherever the view reaches the client. */
export function profileView(p: ProfileRow, companionName = DEFAULT_COMPANION_NAME, christmasSkin = false, earned: ProfileView['skinDays'] = { christmas: 0, island: 0 }): ProfileView {
  const today = dayIn(p.timeZone);
  // This year's school year, so the onboarding form (which re-saves it) and the year shown move on each January.
  const schoolYear = effectiveSchoolYear(p.schoolYear, p.onboardedAt, new Date(), p.timeZone);
  return {
    handle: p.handle,
    friendCode: p.friendCode,
    region: p.region ?? null,
    schoolName: p.schoolName,
    schoolDirectoryId: p.schoolDirectoryId,
    schoolYear,
    interestAreas: p.interestAreas,
    interestTopicIds: p.interestTopicIds,
    seniorSubjectIds: p.seniorSubjectIds,
    courseLabel: schoolYear ? `Year ${schoolYear}` : null,
    courseIds: p.courseIds,
    state: p.state,
    schoolId: p.schoolId,
    equippedCompanionId: p.equippedCompanionId,
    companionName,
    tutorStyle: p.tutorStyle,
    xp: p.xp,
    repBalance: p.repBalance,
    level: levelOf(p.xp),
    streakDays: currentStreak(p, today),
    studiedToday: p.lastStudyDay === today,
    theme: p.theme,
    // Turning off the release hides it without erasing the learner's equipped skin.
    skin: p.skin === 'christmas' && !christmasSkin ? 'classic' : p.skin,
    skinDays: earned,
    onboarded: !!p.onboardedAt,
  };
}

/** Days earned toward each release skin, from the learner's recorded study minutes. */
export async function earnedSkinDays(p: ProfileRow) {
  const studied = await db.select({ day: studyDays.day, minutes: studyDays.minutes }).from(studyDays).where(eq(studyDays.userId, p.userId));
  const today = dayIn(p.timeZone);
  return Object.fromEntries(skinCatalog(true).releases.map((s) => [s.id, skinDays(s.rule, studied, today)])) as Record<ReleaseSkin, number>;
}

/** A streak survives until the end of the day after the last study day. */
const currentStreak = (p: ProfileRow, today: string) =>
  p.lastStudyDay && (p.lastStudyDay === today || p.lastStudyDay === addDays(today, -1)) ? p.streakDays : 0;

export async function getProfile(userId: string) {
  const [p] = await db.select().from(profiles).where(eq(profiles.userId, userId));
  return p;
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** `base` XP plus the companion boost (+2% per unlocked companion, xpWithBoost). Both grants below call it once;
 *  callers pass the base amount and never boost it themselves. Spends (Mina's AI answers) do not come through here. */
async function boosted(tx: Tx, userId: string, base: number) {
  const [r] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(userCompanions)
    .where(and(eq(userCompanions.userId, userId), isNotNull(userCompanions.unlockedAt)));
  return xpWithBoost(base, r?.n ?? 0);
}

/** Grant boosted XP and matching REP. Count the XP towards today's study and return the amount granted. */
export async function awardXp(userId: string, base: number, reason: (typeof xpEvents.$inferInsert)['reason'], ref?: string) {
  if (base <= 0) return 0;
  const amount = await db.transaction(async (tx) => {
    const amount = await boosted(tx, userId, base);
    await tx.insert(xpEvents).values({ id: newId(), userId, amount, reason, ref });
    await tx
      .update(profiles)
      .set({ xp: sql`${profiles.xp} + ${amount}`, repBalance: sql`${profiles.repBalance} + ${amount}` })
      .where(eq(profiles.userId, userId));
    return amount;
  });
  await recordStudy(userId, { xp: amount });
  if (reason === 'lesson') await advanceQuest(userId, 'lesson', 1);
  return amount;
}

/** Count minutes, questions or XP toward today, and extend the streak on the first activity of the day. */
export async function recordStudy(userId: string, add: { minutes?: number; questions?: number; xp?: number }) {
  const p = await getProfile(userId);
  if (!p) return;
  const today = dayIn(p.timeZone);
  await db
    .insert(studyDays)
    .values({ userId, day: today, minutes: add.minutes ?? 0, questions: add.questions ?? 0, xp: add.xp ?? 0 })
    .onConflictDoUpdate({
      target: [studyDays.userId, studyDays.day],
      set: {
        minutes: sql`${studyDays.minutes} + ${add.minutes ?? 0}`,
        questions: sql`${studyDays.questions} + ${add.questions ?? 0}`,
        xp: sql`${studyDays.xp} + ${add.xp ?? 0}`,
      },
    });
  if (add.questions) await advanceQuest(userId, 'questions', add.questions, today);
  if (add.minutes) await advanceQuest(userId, 'minutes', add.minutes, today);
  if (p.lastStudyDay === today) return;
  const streak = p.lastStudyDay === addDays(today, -1) ? p.streakDays + 1 : 1;
  await db
    .update(profiles)
    .set({ lastStudyDay: today, streakDays: streak, longestStreak: Math.max(p.longestStreak, streak) })
    .where(eq(profiles.userId, userId));
}

/** The learner's local day, from their profile's time zone. */
async function todayFor(userId: string) {
  const p = await getProfile(userId);
  return p ? dayIn(p.timeZone) : null;
}

/** Move every quest that counts `kind` forward by `n` in its current period (today, or this week). */
export async function advanceQuest(userId: string, kind: QuestKind, n = 1, today?: string) {
  const defs = questsFor(kind);
  if (!defs.length || n <= 0) return;
  const day = today ?? (await todayFor(userId));
  if (!day) return;
  for (const q of defs) {
    const periodStart = questPeriodStart(day, q.period);
    await db
      .insert(userQuests)
      .values({ userId, questKey: q.key, periodStart, progress: nextQuestProgress(0, n, q.goal), goal: q.goal })
      .onConflictDoUpdate({
        target: [userQuests.userId, userQuests.questKey, userQuests.periodStart],
        set: { progress: sql`least(${userQuests.goal}, ${userQuests.progress} + ${Math.round(n)})` },
      });
  }
}

/** Every quest with this period's progress, for the dashboard. */
export async function questViews(userId: string, today: string): Promise<QuestView[]> {
  const rows = await db
    .select()
    .from(userQuests)
    .where(and(eq(userQuests.userId, userId), inArray(userQuests.periodStart, [questPeriodStart(today, 'day'), questPeriodStart(today, 'week')])));
  return QUESTS.map((q) => {
    const r = rows.find((x) => x.questKey === q.key && x.periodStart === questPeriodStart(today, q.period));
    const progress = Math.min(q.goal, r?.progress ?? 0);
    return { key: q.key, label: q.label, period: q.period, progress, goal: q.goal, xp: q.xp, done: progress >= q.goal, claimed: !!r?.claimedAt };
  });
}

/** Grant a finished quest's boosted XP and matching REP once. A repeat claim returns zero XP. */
export async function claimQuest(userId: string, key: string) {
  const q = QUESTS.find((x) => x.key === key);
  if (!q) return { error: 'Unknown quest' as const };
  const day = await todayFor(userId);
  if (!day) return { error: 'Unknown quest' as const };
  const periodStart = questPeriodStart(day, q.period);
  // One transaction: the claim, its XP event and the XP total land together or not at all. The conditional update is
  // the guard: only one request can set claimed_at on a finished, unclaimed row.
  const claimed = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(userQuests)
      .set({ claimedAt: new Date() })
      .where(and(eq(userQuests.userId, userId), eq(userQuests.questKey, key), eq(userQuests.periodStart, periodStart), isNull(userQuests.claimedAt), sql`${userQuests.progress} >= ${userQuests.goal}`))
      .returning();
    if (!row) return 0;
    const amount = await boosted(tx, userId, q.xp);
    await tx.insert(xpEvents).values({ id: newId(), userId, amount, reason: 'quest', ref: `${key}:${periodStart}` });
    await tx.update(profiles).set({ xp: sql`${profiles.xp} + ${amount}`, repBalance: sql`${profiles.repBalance} + ${amount}` }).where(eq(profiles.userId, userId));
    return amount;
  });
  if (!claimed) {
    const [existing] = await db.select().from(userQuests).where(and(eq(userQuests.userId, userId), eq(userQuests.questKey, key), eq(userQuests.periodStart, periodStart)));
    return existing?.claimedAt ? { xp: 0 } : { error: 'Finish the quest first' as const };
  }
  await recordStudy(userId, { xp: claimed });
  return { xp: claimed };
}
