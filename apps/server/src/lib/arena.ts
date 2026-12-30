// Arena state: seasons (with the season reset and rewards), ratings, presence, question pools and scopes.
// Owner: workstream D. The live match is in lib/match.ts, the school league in lib/league.ts.
// Rules (tiers, LP, promos, shields, placements) are pure functions in packages/shared/src/arena.ts.
import {
  type ArenaScope,
  type RankState,
  SEASON_REWARDS,
  TIERS,
  type Tier,
  ladderScore,
  masterTier,
  mmrFromMastery,
  newRank,
  seasonReset,
} from '@app/shared';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../db';
import { recordAudit } from './audit';
import { leagueMoves } from './schedule';
import { topicDisplay } from './topics';
import { arenaPresence, arenaRatings, courses, dimensions, leagueTeams, questions, schools, seasonRewards, seasons, conceptMastery, concepts, topics } from '../schema';

type Season = typeof seasons.$inferSelect;
const DAY = 86_400_000;
/** A new season runs 12 weeks from the end of the last one. */
export const SEASON_WEEKS = 12;

/**
 * The season running now. When the latest season has ended, the next one starts here (lazily, on the first request
 * after the end): rewards for the ended season are granted at each learner's peak tier, and ratings reset on first
 * use in the new season (getRating).
 */
export async function currentSeason(now = new Date()): Promise<Season> {
  const [latest] = await db.select().from(seasons).orderBy(desc(seasons.number)).limit(1);
  if (!latest) throw new Error('No Arena season: run the seed');
  if (latest.endsAt > now) {
    if (latest.startsAt <= now) return latest;
    const [prev] = await db.select().from(seasons).where(sql`${seasons.number} < ${latest.number}`).orderBy(desc(seasons.number)).limit(1);
    return prev ?? latest;
  }
  return rollSeason(latest, now);
}

async function rollSeason(ended: Season, now: Date): Promise<Season> {
  const rewards = await grantSeasonRewards(ended);
  let startsAt = ended.endsAt;
  let number = ended.number;
  let endsAt = startsAt;
  do {
    number += 1;
    startsAt = endsAt;
    endsAt = new Date(startsAt.getTime() + SEASON_WEEKS * 7 * DAY);
  } while (endsAt <= now);
  const started = await db.transaction((tx) => openSeason(tx, ended, { number, startsAt, endsAt }));
  // Concurrent first requests after the end: only the one whose insert won opened the season (and records it); the
  // others waited on its unique key and now read the committed season with its teams.
  const [s] = started ? [started] : await db.select().from(seasons).where(eq(seasons.number, number));
  // Automatic and lazy: whoever made the first request after the end triggered it, so it is recorded as the system's.
  if (started) recordAudit({ action: 'arena.season_roll', actorId: null, actorRole: null, ip: null, userAgent: null, sessionRef: null, route: null, targetType: 'season', targetId: s.id, status: 200, meta: { ended: ended.number, started: number, rewardsGranted: rewards } });
  return s;
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Insert the next season and, only when this call inserted it, carry the ended season's school teams over in the same
 * transaction: same school, course and roster, a clean record, and the season-end division moves (leagueMoves).
 * Returns the new season, or undefined when it already existed.
 */
async function openSeason(tx: Tx, ended: Season, next: { number: number; startsAt: Date; endsAt: Date }) {
  const [s] = await tx.insert(seasons).values({ id: `s${next.number}`, ...next }).onConflictDoNothing().returning();
  if (!s) return undefined;
  const teams = await tx
    .select({ schoolId: leagueTeams.schoolId, courseId: leagueTeams.courseId, division: leagueTeams.division, wins: leagueTeams.wins, losses: leagueTeams.losses, points: leagueTeams.points, rosterUserIds: leagueTeams.rosterUserIds, name: schools.name })
    .from(leagueTeams)
    .innerJoin(schools, eq(schools.id, leagueTeams.schoolId))
    .where(eq(leagueTeams.seasonId, ended.id));
  const values = [...new Set(teams.map((t) => t.courseId))].flatMap((courseId) =>
    [...leagueMoves(teams.filter((t) => t.courseId === courseId))].map(([t, division]) => ({ seasonId: s.id, schoolId: t.schoolId, courseId, division, rosterUserIds: t.rosterUserIds })),
  );
  for (let i = 0; i < values.length; i += 500) await tx.insert(leagueTeams).values(values.slice(i, i + 500));
  return s;
}

/** The Christmas season (Adelaide time), ending with the Christmas skin. Its name comes from this end date. */
export const CHRISTMAS_SEASON = { name: 'Christmas', startsAt: new Date('2026-12-25T00:00:00+10:30'), endsAt: new Date('2027-01-05T00:00:00+10:30') };

/** A special season's name ('Christmas'), or null for an ordinary season. */
export const seasonName = (s: Pick<Season, 'endsAt'>) => (s.endsAt.getTime() === CHRISTMAS_SEASON.endsAt.getTime() ? CHRISTMAS_SEASON.name : null);

/**
 * Release step, idempotent: inside the Christmas window, end the running season now (rewards as usual, teams carried)
 * and start the Christmas season, which ends at CHRISTMAS_SEASON.endsAt; after that currentSeason rolls into an
 * ordinary season. Does nothing outside the window or when the Christmas season is already running. Returns the
 * season it started, or null.
 */
export async function startChristmasSeason(now = new Date()): Promise<Season | null> {
  if (now < CHRISTMAS_SEASON.startsAt || now >= CHRISTMAS_SEASON.endsAt) return null;
  const cur = await currentSeason(now);
  if (seasonName(cur)) return null;
  const rewards = await grantSeasonRewards(cur);
  // One transaction: end the running season (only if nobody changed it since we read it) and open the next, so a
  // request in between never sees an ended season and rolls an ordinary one instead.
  const started = await db.transaction(async (tx) => {
    const [ended] = await tx.update(seasons).set({ endsAt: now }).where(and(eq(seasons.id, cur.id), eq(seasons.endsAt, cur.endsAt))).returning();
    if (!ended) return undefined;
    const s = await openSeason(tx, ended, { number: ended.number + 1, startsAt: now, endsAt: CHRISTMAS_SEASON.endsAt });
    if (!s) throw new Error(`Season ${ended.number + 1} already exists; cannot start the Christmas season`);
    return s;
  });
  if (!started) return null;
  recordAudit({ action: 'arena.season_roll', actorId: null, actorRole: null, ip: null, userAgent: null, sessionRef: null, route: null, targetType: 'season', targetId: started.id, status: 200, meta: { ended: cur.number, started: started.number, rewardsGranted: rewards, name: CHRISTMAS_SEASON.name } });
  return started;
}

/** Season end: every reward up to the learner's highest tier in any course (the Season panel's ticks). */
export async function grantSeasonRewards(season: Season) {
  const rows = await db.select({ userId: arenaRatings.userId, peak: arenaRatings.peakTier }).from(arenaRatings).where(eq(arenaRatings.seasonId, season.id));
  const peak = new Map<string, number>();
  for (const r of rows) {
    const i = r.peak ? TIERS.indexOf(r.peak as Tier) : -1;
    if (i > (peak.get(r.userId) ?? -1)) peak.set(r.userId, i);
  }
  const values = [...peak].flatMap(([userId, p]) => SEASON_REWARDS.filter((x) => TIERS.indexOf(x.tier) <= p).map((x) => ({ userId, seasonId: season.id, tier: x.tier })));
  for (let i = 0; i < values.length; i += 500) await db.insert(seasonRewards).values(values.slice(i, i + 500)).onConflictDoNothing();
  return values.length;
}

/** Ops (arena.manage): end the running season now; the next request starts the new one. */
export async function endSeasonNow() {
  const s = await currentSeason();
  await db.update(seasons).set({ endsAt: new Date() }).where(eq(seasons.id, s.id));
  return currentSeason(new Date(Date.now() + 1));
}

export interface Rating {
  rank: RankState;
  mmr: number;
  peakTier: Tier | null;
  exists: boolean;
}

/**
 * A learner's rating in one course this season. No row yet: last season's rank after the reset (down one tier,
 * 3 placements) with its MMR pulled a quarter back to 1000, or a new rank seeded from mastery.
 */
export async function getRating(userId: string, courseId: string, seasonId: string): Promise<Rating> {
  const [r] = await db.select().from(arenaRatings).where(and(eq(arenaRatings.userId, userId), eq(arenaRatings.courseId, courseId), eq(arenaRatings.seasonId, seasonId)));
  if (r) return { rank: r.rank, mmr: r.mmr, peakTier: (r.peakTier as Tier | null) ?? null, exists: true };
  const [prev] = await db
    .select({ rank: arenaRatings.rank, mmr: arenaRatings.mmr })
    .from(arenaRatings)
    .innerJoin(seasons, eq(seasons.id, arenaRatings.seasonId))
    .where(and(eq(arenaRatings.userId, userId), eq(arenaRatings.courseId, courseId)))
    .orderBy(desc(seasons.number))
    .limit(1);
  if (prev) return { rank: seasonReset(prev.rank), mmr: Math.round(1000 + (prev.mmr - 1000) * 0.75), peakTier: null, exists: false };
  return { rank: newRank(), mmr: mmrFromMastery(await courseMastery(userId, courseId)), peakTier: null, exists: false };
}

export const getRank = async (userId: string, courseId: string, seasonId: string) => (await getRating(userId, courseId, seasonId)).rank;

export async function saveRating(userId: string, courseId: string, seasonId: string, rank: RankState, mmr: number, peakTier: Tier | null) {
  const peak = rank.tier && (!peakTier || TIERS.indexOf(rank.tier) > TIERS.indexOf(peakTier)) ? rank.tier : peakTier;
  const set = { rank, mmr, ladderScore: ladderScore(rank), peakTier: peak, updatedAt: new Date() };
  await db
    .insert(arenaRatings)
    .values({ userId, courseId, seasonId, ...set })
    .onConflictDoUpdate({ target: [arenaRatings.userId, arenaRatings.courseId, arenaRatings.seasonId], set });
  if (rank.tier && TIERS.indexOf(rank.tier) >= 5) await refreshChallenger(courseId, seasonId);
}

/** Challenger is the top CHALLENGER_SLOTS by LP among Master+ (with CHALLENGER_MIN_LP); everyone else there is Master. */
export async function refreshChallenger(courseId: string, seasonId: string) {
  const rows = await db
    .select({ userId: arenaRatings.userId, rank: arenaRatings.rank })
    .from(arenaRatings)
    .where(and(eq(arenaRatings.courseId, courseId), eq(arenaRatings.seasonId, seasonId), sql`${arenaRatings.rank}->>'tier' in ('Master','Challenger')`))
    .orderBy(desc(arenaRatings.ladderScore));
  for (const [i, r] of rows.entries()) {
    const want = masterTier(i, r.rank.lp);
    if (r.rank.tier !== want) {
      const rank = { ...r.rank, tier: want, division: null };
      await db
        .update(arenaRatings)
        .set({ rank, peakTier: want === 'Challenger' ? 'Challenger' : sql`coalesce(${arenaRatings.peakTier}, 'Master')` })
        .where(and(eq(arenaRatings.userId, r.userId), eq(arenaRatings.courseId, courseId), eq(arenaRatings.seasonId, seasonId)));
    }
  }
}

/** Average mastery (0–100) over the learner's started concepts in a course, or null. */
export async function courseMastery(userId: string, courseId: string) {
  const [r] = await db
    .select({ avg: sql<number | null>`avg(${conceptMastery.score})::float` })
    .from(conceptMastery)
    .innerJoin(concepts, eq(concepts.id, conceptMastery.conceptId))
    .where(and(eq(conceptMastery.userId, userId), eq(concepts.courseId, courseId)));
  return r?.avg ?? null;
}

// Presence: "Online", "In a match", "Last seen 2 h ago". Updated by Arena, friends, league and companion requests.
const seen = new Map<string, number>();
export const ONLINE_MS = 3 * 60_000;
export async function touchPresence(userId: string) {
  const now = Date.now();
  if ((seen.get(userId) ?? 0) > now - 30_000) return;
  seen.set(userId, now);
  await db.insert(arenaPresence).values({ userId, seenAt: new Date(now) }).onConflictDoUpdate({ target: arenaPresence.userId, set: { seenAt: new Date(now) } });
}

export async function presenceOf(userIds: string[]) {
  if (!userIds.length) return new Map<string, Date>();
  const rows = await db.select().from(arenaPresence).where(inArray(arenaPresence.userId, userIds));
  return new Map(rows.map((r) => [r.userId, r.seenAt]));
}

// Scopes. Ranked scopes stay broad (whole course or the course's halves) so every pool has players; friendlies may
// pick any single topic. The server resolves scopes itself and never trusts the ids a client sends.
export type CourseRow = typeof courses.$inferSelect;
export type TopicRow = typeof topics.$inferSelect;

/** Where a topic comes in its course: its first dimension's place on the mastery map. */
const topicOrder = sql<number>`(select min(d.sort_order) from ${dimensions} d where d.topic_id = ${topics.id})`;
/** A course's topics in course order (the mastery map's). */
export const courseTopics = (courseId: string) => db.select().from(topics).where(eq(topics.courseId, courseId)).orderBy(topicOrder, asc(topics.number));

export function rankedScopes(course: CourseRow, ts: TopicRow[]): (ArenaScope & { hint: string })[] {
  const d = topicDisplay(ts);
  const whole = { kind: 'course' as const, ids: [course.id], label: 'Whole course', hint: `All ${ts.length} topics mixed` };
  // A mapped course keeps its source's scopes (one whose topics the course does not teach is dropped), listed in
  // course order.
  const halves = course.arenaScopes
    .map((s) => ({ kind: 'topics' as const, ids: ts.filter((t) => s.topics.includes(t.number)).map((t) => t.id), label: d.text(s.label, s.topics), hint: d.text(s.hint, s.topics), first: Math.min(...s.topics.map(d.n)) }))
    .filter((s) => s.ids.length)
    .sort((a, b) => a.first - b.first)
    .map(({ first: _, ...s }) => s);
  return [whole, ...halves];
}

export function friendlyScopes(course: CourseRow, ts: TopicRow[]): ArenaScope[] {
  const d = topicDisplay(ts);
  return [{ kind: 'course', ids: [course.id], label: 'Whole course' }, ...ts.map((t) => ({ kind: 'topics' as const, ids: [t.id], label: `Topic ${d.n(t.number)}, ${t.name}` }))];
}

/** Match a scope a client sent against the server's list (by label); unknown scopes fall back to the whole course. */
export const resolveScope = <S extends ArenaScope>(list: S[], sent?: ArenaScope | null): S => list.find((s) => s.label === sent?.label) ?? list[0];

export interface ArenaQuestion {
  difficulty: number;
  id: string;
  conceptId: string;
  topicId: string;
  stem: string;
  options: string[];
  answer: number;
  tag: string;
}

/** A topic's position in its course, in course order (topicDisplay, in SQL). */
export const topicPosition = sql<number>`(select count(*)::int from ${topics} t2 where t2.course_id = ${topics.courseId} and (select min(d2.sort_order) from ${dimensions} d2 where d2.topic_id = t2.id) <= ${topicOrder})`;

/** Arena questions (single-answer MCQs marked arena: true), with their "Topic 2, Equilibrium" tag. */
export async function arenaQuestions(where: { courseId: string; ids?: string[] }): Promise<ArenaQuestion[]> {
  const rows = await db
    .select({ id: questions.id, conceptId: questions.conceptId, topicId: questions.topicId, stem: questions.stem, body: questions.body, difficulty: questions.difficulty, topic: topicPosition, dim: dimensions.name })
    .from(questions)
    .innerJoin(concepts, eq(concepts.id, questions.conceptId))
    .innerJoin(dimensions, eq(dimensions.id, concepts.dimensionId))
    .innerJoin(topics, eq(topics.id, questions.topicId))
    .where(where.ids ? inArray(questions.id, where.ids) : and(eq(questions.courseId, where.courseId), eq(questions.arena, true), eq(questions.kind, 'mcq')));
  return rows.flatMap((r) => (r.body.kind === 'mcq' ? [{ difficulty: r.difficulty, id: r.id, conceptId: r.conceptId, topicId: r.topicId, stem: r.stem, options: r.body.options, answer: r.body.answer, tag: `Topic ${r.topic}, ${r.dim}` }] : []));
}

export const arenaQuestionCount = async (courseId: string) =>
  (await db.select({ n: sql<number>`count(*)::int` }).from(questions).where(and(eq(questions.courseId, courseId), eq(questions.arena, true), eq(questions.kind, 'mcq'))))[0]?.n ?? 0;

const shuffle = <T>(xs: T[]) => {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/**
 * Five questions for a match: from the scope first, avoiding ones the players saw recently when the pool allows,
 * topped up from the whole course when a scope is thin. Repeats only when the course has fewer than five.
 */
export async function pickQuestions(courseId: string, scope: ArenaScope, avoid: Set<string>, n = 5): Promise<ArenaQuestion[]> {
  const all = await arenaQuestions({ courseId });
  if (!all.length) return [];
  const inScope = scope.kind === 'topics' ? all.filter((q) => scope.ids.includes(q.topicId)) : scope.kind === 'concepts' ? all.filter((q) => scope.ids.includes(q.conceptId)) : all;
  const order = (xs: ArenaQuestion[]) => [...shuffle(xs.filter((q) => !avoid.has(q.id))), ...shuffle(xs.filter((q) => avoid.has(q.id)))];
  const picked: ArenaQuestion[] = [];
  for (const q of [...order(inScope), ...order(all.filter((q) => !inScope.includes(q)))]) if (picked.length < n) picked.push(q);
  while (picked.length < n) picked.push(all[picked.length % all.length]);
  return picked;
}

export const courseById = async (id: string) => (await db.select().from(courses).where(eq(courses.id, id)))[0];
