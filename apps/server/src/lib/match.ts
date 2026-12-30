// The live Arena match. Owner: workstream D.
//
// The server owns the clock and the scoring. Each player has their own round clock (`roundStarts`): a round starts
// when the player presses Start/Next (or on its own after ACCEPT_MS / NEXT_ROUND_MS), the question is only sent
// once its round has started, and the answer time is measured here (the client's figure is only trusted within a
// small latency allowance below the server's). A round with no answer 20 s after it started is recorded as a
// timeout by `settle`, which every read runs, so a player who closes the tab still finishes in bounded time.
// Answers are appended with a length check (`jsonb_array_length = round − 1`), so a double submit cannot score twice.
//
// Ghosts (friend and league ghost runs) are stored with all
// five answers up front and revealed as the learner plays: "has answered" once the learner's round clock passes the
// ghost's answer time.
import {
  ACCEPT_MS,
  ANSWER_GRACE_MS,
  type ArenaAnswer,
  type ArenaAnswerInput,
  type ArenaScope,
  COMPANIONS,
  LATENCY_ALLOWANCE_MS,
  type MatchView,
  NEXT_ROUND_MS,
  ROUNDS,
  ROUND_SECONDS,
  type RankState,
  type Tier,
  XP,
  applyRankedResult,
  botAnswersShown,
  companionArenaLine,
  companionArenaPerk,
  eloUpdate,
  matchOutcome,
  rankLabel,
  replayGhost,
  roundPoints,
  simulateGhost,
  stageOf,
} from '@app/shared';
import { and, desc, eq, gte, inArray, isNotNull, ne, sql } from 'drizzle-orm';
import { HTTPException } from 'hono/http-exception';
import { notFound } from '../context';
import { db } from '../db';
import { arenaMatchPlayers, arenaMatches, arenaRatings, friendships, leagueFixtures, leagueTeams, profiles, schools, user } from '../schema';
import { type ArenaQuestion, arenaQuestions, courseById, getRating, saveRating } from './arena';
import { equippedCompanion, refreshCompanions } from './companions';
import { annotate, recordFor } from './audit';
import { dayIn, newId } from './ids';
import { applyMastery } from './mastery';
import * as progress from './progress';

type MatchRow = typeof arenaMatches.$inferSelect;
type PlayerRow = typeof arenaMatchPlayers.$inferSelect;
const ROUND_MS = ROUND_SECONDS * 1000;
const conflict = (message: string) => new HTTPException(409, { message });

// Questions rarely change while the server runs; keep the ones matches use.
const qcache = new Map<string, ArenaQuestion>();
export async function questionsOf(ids: string[]): Promise<ArenaQuestion[]> {
  const missing = [...new Set(ids.filter((id) => !qcache.has(id)))];
  if (missing.length) for (const q of await arenaQuestions({ courseId: '', ids: missing })) qcache.set(q.id, q);
  return ids.map((id) => {
    const q = qcache.get(id);
    if (!q) throw new Error(`Arena question ${id} is gone`);
    return q;
  });
}

const sum = (xs: ArenaAnswer[], f: (a: ArenaAnswer) => number) => xs.reduce((s, a) => s + f(a), 0);

// ---------------------------------------------------------------------------------------------------------------
// Creating matches and ghosts

export interface NewPlayer {
  userId: string;
  side: 'a' | 'b';
  ghost: boolean;
  /** Shown like a live opponent (arena_match_players.paced): paced replays. */
  paced?: boolean;
  ghostOfMatchId?: string | null;
  answers?: ArenaAnswer[];
  rankBefore: RankState | null;
  companionId?: string | null;
}

export async function createMatch(input: {
  kind: MatchRow['kind'];
  courseId: string;
  seasonId: string;
  scope: ArenaScope;
  stage: MatchRow['stage'];
  fixtureId?: string | null;
  questions: ArenaQuestion[];
  players: NewPlayer[];
}): Promise<string> {
  const id = newId();
  for (const q of input.questions) qcache.set(q.id, q);
  await db.insert(arenaMatches).values({
    id,
    kind: input.kind,
    courseId: input.courseId,
    seasonId: input.seasonId,
    scope: input.scope,
    questionIds: input.questions.map((q) => q.id),
    stage: input.stage,
    status: 'found',
    fixtureId: input.fixtureId ?? null,
  });
  await db.insert(arenaMatchPlayers).values(
    input.players.map((p) => {
      const answers = p.answers ?? [];
      return {
        matchId: id,
        userId: p.userId,
        side: p.side,
        ghost: p.ghost,
        paced: p.paced ?? false,
        ghostOfMatchId: p.ghostOfMatchId ?? null,
        answers,
        score: sum(answers, (a) => a.points),
        totalTimeMs: sum(answers, (a) => a.timeMs),
        rankBefore: p.rankBefore,
        companionId: p.companionId ?? null,
      };
    }),
  );
  return id;
}

export const deleteMatch = (id: string) => db.delete(arenaMatches).where(eq(arenaMatches.id, id));

/** The ghost of one user on these questions: a replay of their run (given, or their latest), else simulated at their MMR. */
export async function ghostPlayer(userId: string, side: 'a' | 'b', courseId: string, seasonId: string, qs: ArenaQuestion[], runMatchId?: string | null): Promise<NewPlayer> {
  const rating = await getRating(userId, courseId, seasonId);
  const keys = qs.map((q) => q.answer);
  const counts = qs.map((q) => q.options.length);
  const [run] = runMatchId
    ? await db.select().from(arenaMatchPlayers).where(and(eq(arenaMatchPlayers.matchId, runMatchId), eq(arenaMatchPlayers.userId, userId)))
    : await db
        .select({ matchId: arenaMatchPlayers.matchId, answers: arenaMatchPlayers.answers })
        .from(arenaMatchPlayers)
        .innerJoin(arenaMatches, eq(arenaMatches.id, arenaMatchPlayers.matchId))
        .where(and(eq(arenaMatchPlayers.userId, userId), eq(arenaMatches.courseId, courseId), eq(arenaMatches.status, 'finished'), eq(arenaMatchPlayers.ghost, false), sql`jsonb_array_length(${arenaMatchPlayers.answers}) = ${ROUNDS}`))
        .orderBy(desc(arenaMatches.finishedAt))
        .limit(1);
  const seed = `${userId}:${qs.map((q) => q.id).join(',')}:${Date.now()}`;
  const answers = run ? replayGhost(seed, run.answers, keys, counts) : simulateGhost(seed, rating.mmr, keys, counts);
  return { userId, side, ghost: true, ghostOfMatchId: run?.matchId ?? null, answers, rankBefore: rating.rank };
}

// ---------------------------------------------------------------------------------------------------------------
// Clock: auto-start and timeouts

async function load(matchId: string) {
  const [m] = await db.select().from(arenaMatches).where(eq(arenaMatches.id, matchId));
  if (!m) throw notFound('Match');
  const players = await db.select().from(arenaMatchPlayers).where(eq(arenaMatchPlayers.matchId, matchId));
  return { m, players };
}

/** When round r (1-based) of a player starts at the latest: Start/Next pressed, or on its own. */
const autoStart = (m: MatchRow, answers: ArenaAnswer[], r: number) => (r === 1 ? m.createdAt.getTime() + ACCEPT_MS : (answers[r - 2]?.at ?? Date.now()) + NEXT_ROUND_MS);

/** Record auto-starts and timeouts that are due for every live player. Mutates `players` to the stored state. */
async function settle(m: MatchRow, players: PlayerRow[], now = Date.now()) {
  if (m.status === 'finished') return;
  for (const p of players) {
    if (p.ghost || p.answers.length >= ROUNDS) continue;
    const answers = [...p.answers];
    const starts = [...p.roundStarts];
    let changed = false;
    const timedOut: number[] = [];
    while (answers.length < ROUNDS) {
      const r = answers.length + 1;
      if (starts.length < r) {
        const at = autoStart(m, answers, r);
        if (now < at) break;
        starts.push(at);
        changed = true;
      }
      const start = starts[r - 1];
      if (now < start + ROUND_MS + ANSWER_GRACE_MS) break;
      answers.push({ round: r, choice: null, timeMs: ROUND_MS, correct: false, points: 0, at: start + ROUND_MS });
      timedOut.push(r);
      changed = true;
    }
    // A round that ran out of time is recorded once, by whichever request settled it, for the player who missed it.
    if (changed && (await writePlayer(m.id, p, answers, starts))) {
      for (const round of timedOut) recordFor(p.userId, { action: 'arena.round_timeout', targetType: 'match', targetId: m.id, status: 200, meta: { round, kind: m.kind, courseId: m.courseId } });
    }
  }
  if (m.status === 'found' && players.some((p) => !p.ghost && p.roundStarts.length)) {
    await db.update(arenaMatches).set({ status: 'live', startedAt: new Date() }).where(and(eq(arenaMatches.id, m.id), eq(arenaMatches.status, 'found')));
    m.status = 'live';
  }
}

/** Write a player's answers and round clock if nobody else changed them meanwhile; refresh `p` either way. */
async function writePlayer(matchId: string, p: PlayerRow, answers: ArenaAnswer[], starts: number[]) {
  const [row] = await db
    .update(arenaMatchPlayers)
    .set({ answers, roundStarts: starts, score: sum(answers, (a) => a.points), totalTimeMs: sum(answers, (a) => a.timeMs) })
    .where(
      and(
        eq(arenaMatchPlayers.matchId, matchId),
        eq(arenaMatchPlayers.userId, p.userId),
        sql`jsonb_array_length(${arenaMatchPlayers.answers}) = ${p.answers.length}`,
        sql`jsonb_array_length(${arenaMatchPlayers.roundStarts}) = ${p.roundStarts.length}`,
      ),
    )
    .returning();
  if (row) {
    Object.assign(p, row);
    return true;
  }
  const [fresh] = await db.select().from(arenaMatchPlayers).where(and(eq(arenaMatchPlayers.matchId, matchId), eq(arenaMatchPlayers.userId, p.userId)));
  if (fresh) Object.assign(p, fresh);
  return false;
}

const meIn = (players: PlayerRow[], uid: string) => {
  const me = players.find((p) => p.userId === uid && !p.ghost);
  if (!me) throw notFound('Match');
  return me;
};

const rankedBot = (m: MatchRow, p: PlayerRow) => p.ghost && m.kind === 'ranked' && p.paced;

const botShown = (players: PlayerRow[], bot: PlayerRow, now: number) => botAnswersShown(bot.answers, players.find((p) => !p.ghost)?.roundStarts ?? [], now);

/** Every player is done: live players answered (or timed out) all rounds, a ranked computer player's last answer is due. */
const allDone = (m: MatchRow, players: PlayerRow[], now = Date.now()) =>
  players.every((p) => (rankedBot(m, p) ? botShown(players, p, now).length >= ROUNDS : p.ghost || p.answers.length >= ROUNDS));

// ---------------------------------------------------------------------------------------------------------------
// Player actions

/** Start (round 1) or Next (rounds 2–5). Idempotent: a round already running is left alone. */
export async function startRound(matchId: string, uid: string) {
  const { m, players } = await load(matchId);
  await settle(m, players);
  const me = meIn(players, uid);
  const r = me.answers.length + 1;
  let started = false;
  if (m.status !== 'finished' && r <= ROUNDS && me.roundStarts.length < r) {
    started = await writePlayer(m.id, me, me.answers, [...me.roundStarts, Date.now()]);
    await settle(m, players);
  }
  annotate({ round: r, started, kind: m.kind, courseId: m.courseId });
  return view(m.id, uid);
}

export async function submitAnswer(matchId: string, uid: string, input: ArenaAnswerInput) {
  const { m, players } = await load(matchId);
  const now = Date.now();
  await settle(m, players, now);
  const me = meIn(players, uid);
  const r = me.answers.length + 1;
  if (m.status === 'finished' || r > ROUNDS) throw conflict('This match is over');
  if (input.round !== r) throw conflict(input.round < r ? 'You already answered that round' : 'That round has not started');
  const start = me.roundStarts[r - 1];
  if (start == null) throw conflict('That round has not started');
  const [q] = await questionsOf([m.questionIds[r - 1]]);
  const elapsed = now - start;
  // Server time decides; the client's own figure counts only if it is a little lower (network delay), never higher.
  const client = Number.isFinite(input.timeMs) ? Number(input.timeMs) : elapsed;
  const timeMs = Math.round(Math.max(0, Math.min(ROUND_MS, Math.max(elapsed - LATENCY_ALLOWANCE_MS, Math.min(client, elapsed)))));
  const choice = Number.isInteger(input.choice) && (input.choice as number) >= 0 && (input.choice as number) < q.options.length ? (input.choice as number) : null;
  const correct = choice === q.answer;
  const answer: ArenaAnswer = { round: r, choice, timeMs, correct, points: roundPoints(correct, timeMs), at: now, clientMs: Number.isFinite(input.timeMs) ? Math.round(Math.max(0, Math.min(600_000, Number(input.timeMs)))) : undefined };
  if (!(await writePlayer(m.id, me, [...me.answers, answer], me.roundStarts))) throw conflict('You already answered that round');
  if (allDone(m, players)) {
    await finalize(m.id);
  }
  return view(m.id, uid);
}

// ---------------------------------------------------------------------------------------------------------------
// Results

async function finalize(matchId: string) {
  const [m] = await db
    .update(arenaMatches)
    .set({ status: 'finished', finishedAt: new Date() })
    .where(and(eq(arenaMatches.id, matchId), ne(arenaMatches.status, 'finished')))
    .returning();
  if (!m) return; // someone else finished it
  const players = await db.select().from(arenaMatchPlayers).where(eq(arenaMatchPlayers.matchId, matchId));
  const qs = await questionsOf(m.questionIds);
  if (m.kind === 'team') return finalizeTeam(m, players, qs);
  for (const p of players.filter((x) => !x.ghost)) {
    const opp = players.find((x) => x.side !== p.side)!;
    await finishDuel(m, p, opp, qs);
  }
}

/** Ranked results in this course this season, newest first: the win streak and today's losses for companion perks. */
async function recentRanked(userId: string, courseId: string, seasonId: string, excludeMatch: string) {
  return db
    .select({ result: arenaMatchPlayers.result, at: arenaMatches.finishedAt })
    .from(arenaMatchPlayers)
    .innerJoin(arenaMatches, eq(arenaMatches.id, arenaMatchPlayers.matchId))
    .where(
      and(
        eq(arenaMatchPlayers.userId, userId),
        eq(arenaMatches.courseId, courseId),
        eq(arenaMatches.seasonId, seasonId),
        eq(arenaMatches.kind, 'ranked'),
        eq(arenaMatchPlayers.ghost, false),
        isNotNull(arenaMatchPlayers.result),
        ne(arenaMatches.id, excludeMatch),
      ),
    )
    .orderBy(desc(arenaMatches.finishedAt))
    .limit(20);
}

async function finishDuel(m: MatchRow, p: PlayerRow, opp: PlayerRow, qs: ArenaQuestion[]) {
  const outcome = matchOutcome({ score: p.score, timeMs: p.totalTimeMs }, { score: opp.score, timeMs: opp.totalTimeMs });
  const course = await courseById(m.courseId);
  const companionId = await equippedCompanion(p.userId);
  const prof = await progress.getProfile(p.userId);
  let kind: string = 'friendly';
  let delta = 0;
  let bonus = 0;
  let rankBefore: RankState | null = p.rankBefore;
  let rankAfter: RankState | null = p.rankBefore;
  let xp: number = XP.friendlyMatch;
  let mmrBefore: number | null = null;
  let mmrAfter: number | null = null;
  if (m.kind === 'ranked') {
    const rating = await getRating(p.userId, m.courseId, m.seasonId);
    const recent = await recentRanked(p.userId, m.courseId, m.seasonId, m.id);
    const today = dayIn(prof?.timeZone ?? 'Australia/Adelaide');
    const winStreakBefore = recent.findIndex((x) => x.result !== 'win');
    const perk = companionArenaPerk(companionId, {
      area: course.area,
      kind: 'ranked',
      winStreakBefore: winStreakBefore < 0 ? recent.length : winStreakBefore,
      lossesToday: recent.filter((x) => x.result === 'loss' && x.at && dayIn(prof?.timeZone ?? 'Australia/Adelaide', x.at) === today).length,
    });
    rankBefore = rating.rank;
    if (outcome === 'draw') {
      kind = 'lp';
      rankAfter = rating.rank;
    } else {
      const out = applyRankedResult(rating.rank, outcome === 'win', { companionBonus: perk.lpFraction, flatBonus: perk.flatLp, lossFree: perk.lossFree });
      ({ kind, delta, bonus } = out);
      rankAfter = out.rank;
    }
    const oppMmr = (await getRating(opp.userId, m.courseId, m.seasonId)).mmr;
    // A computer opponent's record counts the match; its tier, LP, MMR and ladder score stay put.
    if (rankedBot(m, opp) && outcome !== 'draw') {
      const field = outcome === 'win' ? 'losses' : 'wins';
      await db
        .update(arenaRatings)
        .set({ rank: sql`jsonb_set(${arenaRatings.rank}, ${`{${field}}`}::text[], to_jsonb(coalesce((${arenaRatings.rank}->>${field})::int, 0) + 1))` })
        .where(and(eq(arenaRatings.userId, opp.userId), eq(arenaRatings.courseId, m.courseId), eq(arenaRatings.seasonId, m.seasonId)));
    }
    mmrBefore = rating.mmr;
    mmrAfter = eloUpdate(rating.mmr, oppMmr, outcome === 'win' ? 1 : outcome === 'draw' ? 0.5 : 0);
    await saveRating(p.userId, m.courseId, m.seasonId, rankAfter, mmrAfter, rating.peakTier);
    xp = outcome === 'win' ? XP.arenaWin : XP.arenaLoss;
  } else {
    xp = XP.friendlyMatch * companionArenaPerk(companionId, { area: course.area, kind: 'friend', winStreakBefore: 0, lossesToday: 0 }).xpMultiplier;
    if (outcome !== 'draw')
      await db
        .update(friendships)
        .set(outcome === 'win' ? { wins: sql`${friendships.wins} + 1` } : { losses: sql`${friendships.losses} + 1` })
        .where(and(eq(friendships.userId, p.userId), eq(friendships.friendId, opp.userId)));
  }
  await db
    .update(arenaMatchPlayers)
    .set({ result: outcome, lpDelta: delta, rankBefore, rankAfter, outcomeKind: kind, bonus, companionId })
    .where(and(eq(arenaMatchPlayers.matchId, m.id), eq(arenaMatchPlayers.userId, p.userId)));
  await afterMatch(m, p, qs, xp, m.kind === 'ranked' && outcome === 'win');
  auditFinish(m, p, outcome, { oppScore: opp.score, oppGhost: opp.ghost, lpDelta: delta, outcomeKind: kind });
  if (m.kind === 'ranked' && rankBefore && rankAfter) {
    const at = (r: RankState) => ({ tier: r.tier, division: r.division, lp: r.lp });
    recordFor(p.userId, {
      action: 'arena.rating_change', targetType: 'match', targetId: m.id, status: 200,
      meta: { courseId: m.courseId, seasonId: m.seasonId, before: at(rankBefore), after: at(rankAfter), lpDelta: delta, bonus, mmrBefore, mmrAfter, outcome, outcomeKind: kind },
    });
  }
}

/** One audit row per live player when their match is over, plus a forfeit row when they answered nothing. */
function auditFinish(m: MatchRow, p: PlayerRow, result: string, extra: Record<string, unknown>) {
  const forfeit = p.answers.length > 0 && p.answers.every((a) => a.choice == null);
  recordFor(p.userId, {
    action: 'arena.match_finish', targetType: 'match', targetId: m.id, status: 200,
    meta: { kind: m.kind, courseId: m.courseId, seasonId: m.seasonId, result, score: p.score, totalTimeMs: p.totalTimeMs, rounds: p.answers.length, correct: p.answers.filter((a) => a.correct).length, forfeit, ...extra },
  });
  if (forfeit) recordFor(p.userId, { action: 'arena.forfeit', targetType: 'match', targetId: m.id, status: 200, meta: { kind: m.kind, courseId: m.courseId, result } });
}

/** XP, study day, mastery per concept for answered rounds, quests and companion progress; then the row is complete. */
async function afterMatch(m: MatchRow, p: PlayerRow, qs: ArenaQuestion[], baseXp: number, rankedWin: boolean) {
  const xp = await progress.awardXp(p.userId, baseXp, 'arena', m.id); // with the companion boost
  await progress.recordStudy(p.userId, { questions: p.answers.length });
  const answered = p.answers.flatMap((a) => {
    const q = qs[a.round - 1];
    return q && a.choice != null ? [{ conceptId: q.conceptId, performance: a.correct ? 1 : 0, difficulty: q.difficulty, weight: 0.5 }] : [];
  });
  for (const conceptId of new Set(answered.map((a) => a.conceptId))) {
    const answers = answered.filter((a) => a.conceptId === conceptId);
    await applyMastery(p.userId, conceptId, { source: 'arena', ref: m.id, answers });
  }
  await progress.advanceQuest(p.userId, 'arena-match', 1);
  if (rankedWin) await progress.advanceQuest(p.userId, 'arena-win', 1);
  const unlocked = await refreshCompanions(p.userId);
  await db.update(arenaMatchPlayers).set({ xp, unlocked }).where(and(eq(arenaMatchPlayers.matchId, m.id), eq(arenaMatchPlayers.userId, p.userId)));
}

/** Team score: every player's points, with the live player's own points scaled by Cap (+20% team points). */
const teamScore = (players: PlayerRow[], side: 'a' | 'b', rounds: number, mult: Map<string, number>) =>
  players.filter((p) => p.side === side).reduce((s, p) => s + Math.round(sum(p.answers.filter((a) => a.round <= rounds), (a) => a.points) * (mult.get(p.userId) ?? 1)), 0);
const teamTime = (players: PlayerRow[], side: 'a' | 'b') => players.filter((p) => p.side === side).reduce((s, p) => s + p.totalTimeMs, 0);

async function teamMultipliers(m: MatchRow, players: PlayerRow[]) {
  const course = await courseById(m.courseId);
  const mult = new Map<string, number>();
  for (const p of players.filter((x) => !x.ghost)) mult.set(p.userId, companionArenaPerk(p.companionId, { area: course.area, kind: 'team', winStreakBefore: 0, lossesToday: 0 }).teamMultiplier);
  return mult;
}

async function finalizeTeam(m: MatchRow, players: PlayerRow[], qs: ArenaQuestion[]) {
  const [fx] = m.fixtureId ? await db.select().from(leagueFixtures).where(eq(leagueFixtures.id, m.fixtureId)) : [];
  const mult = await teamMultipliers(m, players);
  const a = teamScore(players, 'a', ROUNDS, mult);
  const b = teamScore(players, 'b', ROUNDS, mult);
  const outcomeA = matchOutcome({ score: a, timeMs: teamTime(players, 'a') }, { score: b, timeMs: teamTime(players, 'b') });
  const live = players.find((p) => !p.ghost);
  // Only the match holding the fixture scores it, once: an abandoned match that a teammate replaced, or a second
  // finish, must not add league points again.
  const [scored] = fx
    ? await db
        .update(leagueFixtures)
        .set({ played: true, matchId: m.id })
        .where(and(eq(leagueFixtures.id, fx.id), eq(leagueFixtures.played, false), eq(leagueFixtures.matchId, m.id)))
        .returning({ id: leagueFixtures.id })
    : [];
  if (fx && live && scored) {
    const [prof] = await db.select({ schoolId: profiles.schoolId }).from(profiles).where(eq(profiles.userId, live.userId));
    const sideASchool = prof?.schoolId === fx.awaySchoolId ? fx.awaySchoolId : fx.homeSchoolId;
    const sideBSchool = sideASchool === fx.homeSchoolId ? fx.awaySchoolId : fx.homeSchoolId;
    const bump = async (schoolId: string, o: 'win' | 'loss' | 'draw') =>
      db
        .update(leagueTeams)
        .set(o === 'win' ? { wins: sql`${leagueTeams.wins} + 1`, points: sql`${leagueTeams.points} + 3` } : o === 'loss' ? { losses: sql`${leagueTeams.losses} + 1` } : { points: sql`${leagueTeams.points} + 1` })
        .where(and(eq(leagueTeams.seasonId, fx.seasonId), eq(leagueTeams.schoolId, schoolId), eq(leagueTeams.courseId, fx.courseId)));
    await bump(sideASchool, outcomeA);
    await bump(sideBSchool, outcomeA === 'win' ? 'loss' : outcomeA === 'loss' ? 'win' : 'draw');
    const homeIsA = sideASchool === fx.homeSchoolId;
    await db
      .update(leagueFixtures)
      .set({ homeScore: homeIsA ? a : b, awayScore: homeIsA ? b : a })
      .where(eq(leagueFixtures.id, fx.id));
  }
  for (const p of players.filter((x) => !x.ghost)) {
    const o = p.side === 'a' ? outcomeA : outcomeA === 'win' ? 'loss' : outcomeA === 'loss' ? 'win' : 'draw';
    await db
      .update(arenaMatchPlayers)
      .set({ result: o, lpDelta: 0, outcomeKind: 'league', bonus: 0 })
      .where(and(eq(arenaMatchPlayers.matchId, m.id), eq(arenaMatchPlayers.userId, p.userId)));
    await afterMatch(m, p, qs, o === 'win' ? XP.arenaWin : XP.arenaLoss, false);
    auditFinish(m, p, o, { teamScoreA: a, teamScoreB: b, side: p.side });
  }
}

// ---------------------------------------------------------------------------------------------------------------
// The view one learner sees

const iso = (ms: number) => new Date(ms).toISOString();

export async function view(matchId: string, uid: string): Promise<MatchView> {
  const { m, players: stored } = await load(matchId);
  const now = Date.now();
  await settle(m, stored, now);
  if (m.status !== 'finished' && allDone(m, stored, now)) {
    await finalize(m.id);
    return view(matchId, uid);
  }
  // From here a ranked computer player looks like a live opponent: only the answers it has "given" so far.
  const players = stored.map((p) => (rankedBot(m, p) ? { ...p, ghost: false, answers: botShown(stored, p, now) } : p));
  const me = meIn(players, uid);
  const qs = await questionsOf(m.questionIds);
  const course = await courseById(m.courseId);
  const ids = players.map((p) => p.userId);
  // A deleted account keeps its place in past matches without its handle, until it is erased (no player row left).
  const handles = new Map((await db.select({ id: profiles.userId, handle: profiles.handle, deletedAt: user.deletedAt }).from(profiles).innerJoin(user, eq(user.id, profiles.userId)).where(inArray(profiles.userId, ids))).map((r) => [r.id, r.deletedAt ? 'Deleted player' : r.handle]));

  const revealed = me.answers.length; // rounds the learner has answered or timed out
  const r = Math.min(revealed + 1, ROUNDS + 1);
  const myStart = r <= ROUNDS ? me.roundStarts[r - 1] : undefined;
  const running = m.status !== 'finished' && myStart != null;
  // Only what the round showed: no server timestamps or client-claimed times, which a simulated run has none of.
  const bare = ({ round, choice, timeMs, correct, points }: ArenaAnswer): ArenaAnswer => ({ round, choice, timeMs, correct, points });
  const visible = (p: PlayerRow) => p.answers.filter((a) => a.round <= revealed).map(bare);
  const answeredNow = (p: PlayerRow) => {
    if (!running || myStart == null) return false;
    if (!p.ghost) return p.answers.length >= r;
    // A ghost round that ran out (choice null, timeMs = the round limit) shows as done at the limit.
    const a = p.answers[r - 1];
    return !!a && now - myStart >= a.timeMs;
  };
  const side = (p: PlayerRow | undefined, handle?: string): MatchView['me'] => ({
    handle: handle ?? (p ? (handles.get(p.userId) ?? 'player') : 'Deleted player'),
    companionId: p?.companionId ?? null,
    rank: p ? rankLabel(p.rankBefore ?? { tier: null, division: null, lp: 0, wins: 0, losses: 0 }) : '',
    tier: (p?.rankBefore?.tier as Tier | null) ?? null,
    score: p ? sum(visible(p), (a) => a.points) : 0,
    answered: p ? answeredNow(p) : false,
    answers: p ? visible(p) : [],
    ghost: !!p?.ghost,
  });

  let team: MatchView['team'] = null;
  let opponent: MatchView['opponent'];
  let teamTheirs: number | null = null;
  const [fx] = m.kind === 'team' && m.fixtureId ? await db.select().from(leagueFixtures).where(eq(leagueFixtures.id, m.fixtureId)) : [];
  if (m.kind === 'team') {
    const mult = await teamMultipliers(m, players);
    const [prof] = await db.select({ schoolId: profiles.schoolId }).from(profiles).where(eq(profiles.userId, uid));
    const names = new Map((await db.select({ id: schools.id, name: schools.name }).from(schools).where(inArray(schools.id, fx ? [fx.homeSchoolId, fx.awaySchoolId] : ['-']))).map((s) => [s.id, s.name]));
    const mineId = fx && prof?.schoolId === fx.awaySchoolId ? fx.awaySchoolId : fx?.homeSchoolId;
    const theirsId = fx && mineId === fx.homeSchoolId ? fx.awaySchoolId : fx?.homeSchoolId;
    const mySide = me.side;
    const theirSide = mySide === 'a' ? 'b' : 'a';
    const count = (s: 'a' | 'b') => players.filter((p) => p.side === s);
    team = {
      mine: { name: names.get(mineId ?? '') ?? 'Your school', score: teamScore(players, mySide, revealed, mult), answered: count(mySide).filter(answeredNow).length, players: count(mySide).length },
      theirs: { name: names.get(theirsId ?? '') ?? 'Rivals', score: teamScore(players, theirSide, revealed, mult), answered: count(theirSide).filter(answeredNow).length, players: count(theirSide).length },
      week: fx?.week ?? 1,
    };
    opponent = { ...side(undefined, team.theirs.name), score: team.theirs.score, answered: team.theirs.answered === team.theirs.players };
    if (revealed) teamTheirs = count(theirSide).reduce((s, p) => s + (p.answers[revealed - 1]?.points ?? 0), 0);
  } else {
    opponent = side(players.find((p) => p.side !== me.side));
  }

  const lastMine = me.answers[revealed - 1];
  const opp = players.find((p) => p.side !== me.side);
  const oppLast = opp?.answers.find((a) => a.round === revealed && (opp.ghost || opp.answers.length >= revealed));
  const reveal: MatchView['reveal'] =
    !running && revealed > 0 && lastMine
      ? { round: revealed, tag: qs[revealed - 1].tag, stem: qs[revealed - 1].stem, options: qs[revealed - 1].options, answer: qs[revealed - 1].answer, mine: bare(lastMine), theirs: m.kind === 'team' || !oppLast ? null : bare(oppLast), teamTheirs }
      : null;

  const rb = me.rankBefore;
  const stage: MatchView['stage'] = m.kind === 'friend' ? 'friendly' : m.kind === 'team' ? 'league' : rb ? stageOf(rb) : 'normal';
  const stageLabel =
    stage === 'friendly'
      ? 'Friendly, no LP change'
      : stage === 'league'
        ? `School league, week ${fx?.week ?? 1}`
        : stage === 'placement' && rb?.placement
          ? `Placement match ${rb.placement.wins + rb.placement.losses + 1} of ${rb.placement.of}`
          : stage === 'promo' && rb?.promo
            ? `Promotion series, game ${rb.promo.wins + rb.promo.losses + 1} of 3`
            : null;

  const comp = COMPANIONS.find((c) => c.id === me.companionId);
  let league: NonNullable<MatchView['result']>['league'] = null;
  if (m.kind === 'team' && fx && me.result) {
    const [prof] = await db.select({ schoolId: profiles.schoolId }).from(profiles).where(eq(profiles.userId, uid));
    const [mine] = await db.select().from(leagueTeams).where(and(eq(leagueTeams.seasonId, fx.seasonId), eq(leagueTeams.courseId, fx.courseId), eq(leagueTeams.schoolId, prof?.schoolId ?? '')));
    if (mine) {
      const table = await db.select().from(leagueTeams).where(and(eq(leagueTeams.seasonId, fx.seasonId), eq(leagueTeams.courseId, fx.courseId), eq(leagueTeams.division, mine.division)));
      table.sort((x, y) => y.points - x.points || y.wins - x.wins);
      league = { position: table.findIndex((t) => t.schoolId === mine.schoolId) + 1, division: mine.division, points: me.result === 'win' ? 3 : me.result === 'draw' ? 1 : 0, record: `${mine.wins}–${mine.losses}` };
    }
  }
  // A result is shown once afterMatch has written XP; rows written elsewhere (seeded history) carry no outcomeKind.
  const done = !!me.result && (me.xp != null || me.outcomeKind == null);
  return {
    id: m.id,
    kind: m.kind,
    stage,
    courseId: m.courseId,
    courseName: course?.name ?? '',
    scopeLabel: m.scope.label,
    status: m.status,
    serverNow: iso(now),
    autoStartAt: revealed === 0 && myStart == null && m.status !== 'finished' ? iso(m.createdAt.getTime() + ACCEPT_MS) : null,
    stageLabel,
    me: side(me),
    opponent,
    round: r,
    question:
      running && myStart != null && r <= ROUNDS
        ? { round: r, tag: qs[r - 1].tag, stem: qs[r - 1].stem, options: qs[r - 1].options, startedAt: iso(myStart), endsAt: iso(myStart + ROUND_MS) }
        : null,
    reveal,
    nextAt: reveal && revealed < ROUNDS && m.status !== 'finished' ? iso((lastMine?.at ?? now) + NEXT_ROUND_MS) : null,
    tags: qs.slice(0, Math.max(revealed, running ? r : 0)).map((q) => q.tag),
    team,
    companion: comp && course ? { id: comp.id, name: comp.name, line: companionArenaLine(comp.id, course.area, m.kind) ?? '' } : null,
    result: done
      ? {
          outcome: me.result!,
          kind: (me.outcomeKind ?? 'lp') as NonNullable<MatchView['result']>['kind'],
          delta: me.lpDelta ?? 0,
          bonus: me.bonus ?? 0,
          rankBefore: me.rankBefore,
          rankAfter: me.rankAfter,
          rankAfterLabel: me.rankAfter ? rankLabel(me.rankAfter) : rankLabel(me.rankBefore ?? { tier: null, division: null, lp: 0, wins: 0, losses: 0 }),
          xp: me.xp ?? 0,
          unlocked: (me.unlocked ?? []).map((id) => ({ id, name: COMPANIONS.find((c) => c.id === id)?.name ?? id })),
          league,
        }
      : null,
    waitingForOpponent: revealed >= ROUNDS && !done,
  };
}

/** The live match a learner is in (found or live, not finished), if any. */
export async function activeMatchOf(uid: string): Promise<string | null> {
  const [row] = await db
    .select({ id: arenaMatches.id })
    .from(arenaMatchPlayers)
    .innerJoin(arenaMatches, eq(arenaMatches.id, arenaMatchPlayers.matchId))
    .where(and(eq(arenaMatchPlayers.userId, uid), eq(arenaMatchPlayers.ghost, false), inArray(arenaMatches.status, ['found', 'live']), gte(arenaMatches.createdAt, new Date(Date.now() - 30 * 60_000))))
    .orderBy(desc(arenaMatches.createdAt))
    .limit(1);
  if (!row) return null;
  // Settle it: an abandoned match finishes here (timeouts), so it does not block the next one.
  const v = await view(row.id, uid);
  return v.status === 'finished' ? null : row.id;
}

/** Question ids a learner saw in their last few matches in a course (to avoid repeats). */
export async function recentQuestionIds(uid: string, courseId: string) {
  const rows = await db
    .select({ ids: arenaMatches.questionIds })
    .from(arenaMatchPlayers)
    .innerJoin(arenaMatches, eq(arenaMatches.id, arenaMatchPlayers.matchId))
    .where(and(eq(arenaMatchPlayers.userId, uid), eq(arenaMatches.courseId, courseId)))
    .orderBy(desc(arenaMatches.createdAt))
    .limit(6);
  return new Set(rows.flatMap((r) => r.ids));
}
