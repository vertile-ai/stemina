// School league: 5 v 5 weekly fixtures inside a division, double round robin. Owner: workstream D.
// A learner joins their school with its join code (no browsing strangers). Team matches never move personal LP;
// answers still count as mastery evidence. Absent teammates and the rival team play their recorded ghost runs.
import { type LeagueView, type RosterPlayer, type Tier, rankLabel } from '@app/shared';
import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { HTTPException } from 'hono/http-exception';
import { badRequest, notFound } from '../context';
import { db } from '../db';
import { arenaMatchPlayers, arenaMatches, arenaRatings, courses, leagueFixtures, leagueTeams, profiles, schools } from '../schema';
import { ONLINE_MS, courseById, currentSeason, getRating, pickQuestions, presenceOf } from './arena';
import { notDeleted } from './account';
import { recordFor } from './audit';
import { equippedCompanion } from './companions';
import { addDays, dayIn, newId } from './ids';
import { type NewPlayer, createMatch, deleteMatch, ghostPlayer, recentQuestionIds } from './match';
import { atLocal, roundRobin, tableOrder } from './schedule';
import { requireStamina } from './stamina';

export { atLocal, roundRobin };

const TZ = 'Australia/Adelaide';
const ROSTER = 5;
/** How long a started, unfinished team match holds its fixture (a full match takes about three minutes). */
export const FIXTURE_HOLD_MS = 10 * 60_000;



/**
 * Fixtures for one division: a double round robin, one week apart, 4:00 pm local, starting with `firstDay`.
 * Does nothing when the division already has fixtures. `order` lets the seed fix which pairing lands in which week.
 */
export async function ensureFixtures(seasonId: string, courseId: string, division: number, firstDay = dayIn(TZ), order?: string[]) {
  await db.transaction(async (tx) => {
    // The first views of a new season arrive together: one of them writes the fixtures, the others wait and find them.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`fixtures:${seasonId}:${courseId}:${division}`}))`);
    const [any] = await tx.select({ id: leagueFixtures.id }).from(leagueFixtures).where(and(eq(leagueFixtures.seasonId, seasonId), eq(leagueFixtures.courseId, courseId), eq(leagueFixtures.division, division))).limit(1);
    if (any) return;
    const teams = await tx.select().from(leagueTeams).where(and(eq(leagueTeams.seasonId, seasonId), eq(leagueTeams.courseId, courseId), eq(leagueTeams.division, division)));
    if (teams.length < 2) return;
    const ids = order ?? teams.map((t) => t.schoolId).sort();
    const values = roundRobin(ids).flatMap((pairs, w) =>
      pairs.map(([home, away]) => ({ id: newId(), seasonId, courseId, division, week: w + 1, homeSchoolId: home, awaySchoolId: away, scheduledAt: atLocal(addDays(firstDay, 7 * w), '16:00'), played: false })),
    );
    await tx.insert(leagueFixtures).values(values);
  });
}

export async function joinSchool(uid: string, code: string) {
  const [s] = await db.select().from(schools).where(eq(schools.joinCode, code.trim().toUpperCase()));
  if (!s) throw badRequest('No school has that code. Check it with your teacher.');
  const [p] = await db.select().from(profiles).where(eq(profiles.userId, uid));
  await db.update(profiles).set({ schoolId: s.id, state: p?.state ?? s.state }).where(eq(profiles.userId, uid));
  // A team for each of the learner's subjects (joining the lowest division) and a seat on it while there is room.
  const season = await currentSeason();
  for (const courseId of p?.courseIds ?? []) {
    const [team] = await db.select().from(leagueTeams).where(and(eq(leagueTeams.seasonId, season.id), eq(leagueTeams.schoolId, s.id), eq(leagueTeams.courseId, courseId)));
    if (!team) {
      const [low] = await db.select({ d: sql<number>`coalesce(max(${leagueTeams.division}), 1)::int` }).from(leagueTeams).where(and(eq(leagueTeams.seasonId, season.id), eq(leagueTeams.courseId, courseId)));
      await db.insert(leagueTeams).values({ seasonId: season.id, schoolId: s.id, courseId, division: low?.d ?? 1, rosterUserIds: [uid] }).onConflictDoNothing();
    } else if (!team.rosterUserIds.includes(uid) && team.rosterUserIds.length < ROSTER + 2) {
      await db
        .update(leagueTeams)
        .set({ rosterUserIds: [...team.rosterUserIds, uid] })
        .where(and(eq(leagueTeams.seasonId, season.id), eq(leagueTeams.schoolId, s.id), eq(leagueTeams.courseId, courseId)));
    }
  }
  return s;
}

/** A school's players for a course: the roster first (captain = first), then other members by rank. */
async function squad(schoolId: string, courseId: string, seasonId: string, roster: string[]) {
  const members = await db
    .select({ userId: profiles.userId, handle: profiles.handle, courseIds: profiles.courseIds })
    .from(profiles)
    // A deleted account leaves the squad, even while its id is still on the team's roster.
    .where(and(eq(profiles.schoolId, schoolId), notDeleted(profiles.userId)));
  const inCourse = members.filter((m) => m.courseIds.includes(courseId) || roster.includes(m.userId));
  const ratings = inCourse.length
    ? await db.select().from(arenaRatings).where(and(eq(arenaRatings.courseId, courseId), eq(arenaRatings.seasonId, seasonId), inArray(arenaRatings.userId, inCourse.map((m) => m.userId))))
    : [];
  const score = (id: string) => ratings.find((r) => r.userId === id)?.ladderScore ?? -1;
  inCourse.sort((a, b) => {
    const ra = roster.indexOf(a.userId);
    const rb = roster.indexOf(b.userId);
    if (ra >= 0 || rb >= 0) return (ra < 0 ? 99 : ra) - (rb < 0 ? 99 : rb);
    return score(b.userId) - score(a.userId);
  });
  return inCourse.map((m) => ({ ...m, rank: ratings.find((r) => r.userId === m.userId)?.rank ?? null }));
}

/** Five seats: the learner always plays; the rest of the roster in order. */
const seats = <T extends { userId: string }>(players: T[], uid: string | null) => {
  const me = players.find((p) => p.userId === uid);
  return [...(me ? [me] : []), ...players.filter((p) => p.userId !== uid)].slice(0, ROSTER);
};

export async function leagueView(uid: string, courseParam?: string): Promise<LeagueView> {
  const [p] = await db.select().from(profiles).where(eq(profiles.userId, uid));
  const season = await currentSeason();
  const school = p?.schoolId ? (await db.select().from(schools).where(eq(schools.id, p.schoolId)))[0] : undefined;
  const myTeams = school ? await db.select().from(leagueTeams).where(and(eq(leagueTeams.seasonId, season.id), eq(leagueTeams.schoolId, school.id))) : [];
  const courseRows = p?.courseIds.length ? await db.select().from(courses).where(inArray(courses.id, p.courseIds)) : [];
  const leagueCourses = (p?.courseIds ?? []).filter((id) => myTeams.some((t) => t.courseId === id)).map((id) => ({ courseId: id, shortName: courseRows.find((c) => c.id === id)?.shortName ?? id }));
  const courseId = leagueCourses.find((c) => c.courseId === courseParam)?.courseId ?? leagueCourses[0]?.courseId ?? null;
  const course = courseId ? await courseById(courseId) : null;
  const team = myTeams.find((t) => t.courseId === courseId);
  const base: LeagueView = { courseId, courseName: course?.name ?? null, state: school?.state ?? p?.state ?? null, school: school ? { id: school.id, name: school.name, joinCode: school.joinCode } : null, division: team?.division ?? 1, week: 1, table: [], nextFixture: null, courses: leagueCourses };
  if (!school || !team || !courseId) return base;
  await ensureFixtures(season.id, courseId, team.division);
  const table = await db
    .select({ schoolId: leagueTeams.schoolId, name: schools.name, wins: leagueTeams.wins, losses: leagueTeams.losses, points: leagueTeams.points })
    .from(leagueTeams)
    .innerJoin(schools, eq(schools.id, leagueTeams.schoolId))
    .where(and(eq(leagueTeams.seasonId, season.id), eq(leagueTeams.courseId, courseId), eq(leagueTeams.division, team.division)));
  table.sort(tableOrder);
  const [fx] = await db
    .select()
    .from(leagueFixtures)
    .where(
      and(
        eq(leagueFixtures.seasonId, season.id),
        eq(leagueFixtures.courseId, courseId),
        eq(leagueFixtures.played, false),
        sql`(${leagueFixtures.homeSchoolId} = ${school.id} or ${leagueFixtures.awaySchoolId} = ${school.id})`,
      ),
    )
    .orderBy(asc(leagueFixtures.week))
    .limit(1);
  const [lastPlayed] = await db
    .select({ week: leagueFixtures.week })
    .from(leagueFixtures)
    .where(and(eq(leagueFixtures.seasonId, season.id), eq(leagueFixtures.courseId, courseId), eq(leagueFixtures.played, true), sql`(${leagueFixtures.homeSchoolId} = ${school.id} or ${leagueFixtures.awaySchoolId} = ${school.id})`))
    .orderBy(desc(leagueFixtures.week))
    .limit(1);
  let nextFixture: LeagueView['nextFixture'] = null;
  if (fx) {
    const names = new Map(table.map((t) => [t.schoolId, t.name]));
    const players = seats(await squad(school.id, courseId, season.id, team.rosterUserIds), uid);
    const seen = await presenceOf(players.map((x) => x.userId));
    const roster: RosterPlayer[] = players.map((x) => ({
      userId: x.userId,
      handle: x.handle,
      rank: x.rank ? rankLabel(x.rank) : 'Unranked',
      tier: (x.rank?.tier as Tier | null) ?? null,
      captain: team.rosterUserIds[0] === x.userId,
      me: x.userId === uid,
      ready: x.userId === uid || Date.now() - (seen.get(x.userId)?.getTime() ?? 0) < ONLINE_MS,
    }));
    const home = names.get(fx.homeSchoolId) ?? '';
    const away = names.get(fx.awaySchoolId) ?? '';
    nextFixture = {
      id: fx.id,
      week: fx.week,
      home,
      away,
      opponent: fx.homeSchoolId === school.id ? away : home,
      scheduledAt: fx.scheduledAt.toISOString(),
      open: dayIn(TZ, fx.scheduledAt) <= dayIn(TZ),
      roster,
    };
  }
  return { ...base, week: fx?.week ?? (lastPlayed?.week ?? 0) + 1, table: table.map((t) => ({ ...t, me: t.schoolId === school.id })), nextFixture };
}

/** Start the team match for a fixture: the learner live, their four teammates and the rival five as ghost runs. */
export async function startTeamMatch(uid: string, fixtureId: string) {
  const [fx] = await db.select().from(leagueFixtures).where(eq(leagueFixtures.id, fixtureId));
  if (!fx) throw notFound('Fixture');
  const [p] = await db.select().from(profiles).where(eq(profiles.userId, uid));
  const mine = p?.schoolId;
  if (!mine || (mine !== fx.homeSchoolId && mine !== fx.awaySchoolId)) throw badRequest('This fixture is not your school’s');
  if (fx.played) throw badRequest('This fixture has been played');
  if (dayIn(TZ, fx.scheduledAt) > dayIn(TZ)) throw badRequest('This fixture opens on its match day');
  // One live match per fixture. Pressing Play again returns your own running match; a teammate's running match blocks
  // (it would score the fixture twice); a match abandoned for FIXTURE_HOLD_MS no longer holds the fixture.
  if (fx.matchId) {
    const [cur] = await db.select().from(arenaMatches).where(eq(arenaMatches.id, fx.matchId));
    // An abandoned match is replaced for everyone, its own player included, so it never comes back after a teammate
    // has taken the fixture over.
    if (cur && cur.status !== 'finished' && Date.now() - cur.createdAt.getTime() < FIXTURE_HOLD_MS) {
      const [mine] = await db.select({ u: arenaMatchPlayers.userId }).from(arenaMatchPlayers).where(and(eq(arenaMatchPlayers.matchId, cur.id), eq(arenaMatchPlayers.userId, uid), eq(arenaMatchPlayers.ghost, false)));
      if (mine) return cur.id;
      throw new HTTPException(409, { message: 'A teammate is playing this fixture right now' });
    }
  }
  // A new team match is a battle for the learner who starts it (1 stamina); resuming their own one above is free.
  await requireStamina(uid);
  const season = await currentSeason();
  const rival = mine === fx.homeSchoolId ? fx.awaySchoolId : fx.homeSchoolId;
  const teamOf = async (schoolId: string) => (await db.select().from(leagueTeams).where(and(eq(leagueTeams.seasonId, fx.seasonId), eq(leagueTeams.schoolId, schoolId), eq(leagueTeams.courseId, fx.courseId))))[0];
  const [myTeam, theirTeam] = [await teamOf(mine), await teamOf(rival)];
  const ours = seats(await squad(mine, fx.courseId, season.id, myTeam?.rosterUserIds ?? []), uid).filter((x) => x.userId !== uid);
  const theirs = seats(await squad(rival, fx.courseId, season.id, theirTeam?.rosterUserIds ?? []), null);
  const scope = { kind: 'course' as const, ids: [fx.courseId], label: 'Whole course' };
  const qs = await pickQuestions(fx.courseId, scope, await recentQuestionIds(uid, fx.courseId));
  if (!qs.length) throw badRequest('This subject has no Arena questions yet');
  const me: NewPlayer = { userId: uid, side: 'a', ghost: false, rankBefore: (await getRating(uid, fx.courseId, season.id)).rank, companionId: await equippedCompanion(uid) };
  const players = [me];
  for (const x of ours) players.push(await ghostPlayer(x.userId, 'a', fx.courseId, season.id, qs));
  for (const x of theirs) players.push(await ghostPlayer(x.userId, 'b', fx.courseId, season.id, qs));
  const id = await createMatch({ kind: 'team', courseId: fx.courseId, seasonId: season.id, scope, stage: 'league', fixtureId: fx.id, questions: qs, players });
  // Claim the fixture for this match only if nobody else claimed it since we read it (compare and set on match_id).
  const [won] = await db
    .update(leagueFixtures)
    .set({ matchId: id })
    .where(and(eq(leagueFixtures.id, fx.id), eq(leagueFixtures.played, false), fx.matchId ? eq(leagueFixtures.matchId, fx.matchId) : isNull(leagueFixtures.matchId)))
    .returning({ id: leagueFixtures.id });
  if (!won) {
    await deleteMatch(id);
    throw new HTTPException(409, { message: 'A teammate just started this fixture' });
  }
  recordFor(uid, { action: 'arena.match_found', targetType: 'match', targetId: id, status: 200, meta: { kind: 'team', courseId: fx.courseId, fixtureId: fx.id, side: 'a', opponent: 'ghost' } });
  return id;
}
