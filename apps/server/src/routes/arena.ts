// Workstream D: Arena (ranked, friends, school league), seasons and leaderboards.
// Contracts: packages/shared/src/api/arena.ts. Rules: packages/shared/src/arena.ts. Matches: lib/match.ts,
// matchmaking: lib/queue.ts, league: lib/league.ts.
import {
  ROUNDS,
  type ArenaAnswerInput,
  type ArenaScope,
  type ArenaOverview,
  type FriendView,
  type FriendsView,
  type LeaderboardRow,
  type LeaderboardScope,
  type LeaderboardView,
  type QueueInput,
  type RankState,
  LEADERBOARD_TOP,
  SEASON_REWARDS,
  TIERS,
  type Tier,
  leaderboardTop,
  rankLabel,
  seasonRewardText,
} from '@app/shared';
import { and, count, desc, eq, gt, inArray, or, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { type AppEnv, badRequest, jsonBody, notFound, optString, requirePermission, userId } from '../context';
import { db } from '../db';
import { notDeleted } from '../lib/account';
import { audited } from '../lib/audit';
import { auditInt, auditMs } from '../lib/audit-clean';
import {
  ONLINE_MS,
  arenaQuestionCount,
  courseTopics,
  currentSeason,
  endSeasonNow,
  friendlyScopes,
  getRating,
  presenceOf,
  rankedScopes,
  seasonName,
  touchPresence,
} from '../lib/arena';
import { equippedCompanion } from '../lib/companions';
import { joinSchool, leagueView, startTeamMatch } from '../lib/league';
import { activeMatchOf, startRound, submitAnswer, view } from '../lib/match';
import { getProfile } from '../lib/progress';
import { staminaOf } from '../lib/stamina';
import { learnerFrom } from '../lib/recommend/model';
import { byYear, nearest, yearDistance } from '../lib/recommend/year-order';
import { challengesFor, enqueue, leaveQueue, pollQueue } from '../lib/queue';
import { arenaMatchPlayers, arenaMatches, arenaQueue, arenaRatings, concepts, courses, dimensions, friendships, profiles, schools } from '../schema';

export const arena = new Hono<AppEnv>();

// Everything here counts as being around in the Arena (friends list "Online").
arena.use('/arena/*', async (c, next) => {
  await touchPresence(userId(c));
  await next();
});
arena.use('/friends/*', async (c, next) => {
  await touchPresence(userId(c));
  await next();
});

const UNRANKED: RankState = { tier: null, division: null, lp: 0, wins: 0, losses: 0 };

/**
 * Topic scopes with the learner's school year first, like the Dashboard's next step: a scope ranks by its nearest
 * concept (lib/recommend/year-order.ts). The first scope ('Whole course') stays first; every scope stays listed, and
 * the queue matches scopes by label, so the order is only what the learner sees.
 */
async function yearFirst<S extends ArenaScope>(p: Awaited<ReturnType<typeof getProfile>>, courseId: string, scopes: S[]): Promise<S[]> {
  const now = new Date();
  const learner = learnerFrom(p ?? undefined, null, now);
  if (!learner.schoolYear || scopes.length < 3) return scopes;
  const cs = await db.select({ id: concepts.id, topicId: dimensions.topicId }).from(concepts).innerJoin(dimensions, eq(dimensions.id, concepts.dimensionId)).where(eq(concepts.courseId, courseId));
  const topic = new Map<string, number>();
  for (const k of cs) topic.set(k.topicId, Math.min(topic.get(k.topicId) ?? Infinity, yearDistance(learner, k.topicId, k.id, now)));
  const [whole, ...rest] = scopes;
  return [whole!, ...byYear(rest, (s) => nearest(s.ids.flatMap((id) => (topic.has(id) ? [topic.get(id)!] : []))))];
}

arena.get('/arena', async (c) => {
  const uid = userId(c);
  const p = await getProfile(uid);
  const season = await currentSeason();
  const enrolled = p?.courseIds.length ? await db.select().from(courses).where(inArray(courses.id, p.courseIds)) : [];
  enrolled.sort((a, b) => p!.courseIds.indexOf(a.id) - p!.courseIds.indexOf(b.id));
  const ranks = await Promise.all(
    enrolled.map(async (course) => {
      const { rank } = await getRating(uid, course.id, season.id);
      const ts = await courseTopics(course.id);
      const [{ n }] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(arenaRatings)
        .where(and(eq(arenaRatings.courseId, course.id), eq(arenaRatings.seasonId, season.id), rank.tier ? sql`${arenaRatings.rank}->>'tier' = ${rank.tier}` : sql`true`));
      const scopes = (await yearFirst(p, course.id, rankedScopes(course, ts))).map((s, i) => ({ ...s, pool: i === 0 ? n : Math.round(n * (s.ids.length / Math.max(1, ts.length))) }));
      return { courseId: course.id, name: course.name, shortName: course.shortName, area: course.area, rank, label: rankLabel(rank), scopes, questions: await arenaQuestionCount(course.id) };
    }),
  );
  // Rewards follow the highest tier reached this season in any subject.
  const peaks = await db.select({ peak: arenaRatings.peakTier, rank: arenaRatings.rank }).from(arenaRatings).where(and(eq(arenaRatings.userId, uid), eq(arenaRatings.seasonId, season.id)));
  const peak = Math.max(-1, ...peaks.map((r) => Math.max(r.peak ? TIERS.indexOf(r.peak as Tier) : -1, r.rank.tier ? TIERS.indexOf(r.rank.tier) : -1)));
  const [queued] = await db.select({ u: arenaQueue.userId }).from(arenaQueue).where(eq(arenaQueue.userId, uid));
  return c.json<ArenaOverview>({
    season: { id: season.id, number: season.number, name: seasonName(season), endsAt: season.endsAt.toISOString(), daysLeft: Math.max(0, Math.ceil((season.endsAt.getTime() - Date.now()) / 86400000)) },
    ranks,
    rewards: SEASON_REWARDS.map((r) => {
      const i = TIERS.indexOf(r.tier);
      return { tier: r.tier, reward: seasonRewardText(r.reward, season.number), status: peak >= i ? 'Unlocked' : peak + 1 === i ? 'Next' : 'Locked' };
    }),
    activeMatchId: await activeMatchOf(uid),
    queued: !!queued,
    companionId: await equippedCompanion(uid),
    stamina: await staminaOf(uid),
  });
});

arena.get('/arena/leaderboard', async (c) => {
  const uid = userId(c);
  const courseId = c.req.query('course');
  const scope = (['school', 'state', 'national', 'friends'].includes(c.req.query('scope') ?? '') ? c.req.query('scope') : 'state') as LeaderboardScope;
  if (!courseId) throw badRequest('course is required');
  const me = await getProfile(uid);
  const season = await currentSeason();
  const base = { scope, stateLabel: me?.state ?? null };
  // Deleted accounts leave every ladder, and the count of who is ahead below.
  const where = [eq(arenaRatings.courseId, courseId), eq(arenaRatings.seasonId, season.id), notDeleted(arenaRatings.userId)];
  if (scope === 'school') {
    if (!me?.schoolId) return c.json<LeaderboardView>({ ...base, rows: [], me: null, emptyReason: 'Join your school in School team to see your school’s ladder.' });
    where.push(eq(profiles.schoolId, me.schoolId));
  }
  if (scope === 'state') {
    if (!me?.state) return c.json<LeaderboardView>({ ...base, rows: [], me: null, emptyReason: 'Set your state in your profile to see the state ladder.' });
    where.push(eq(profiles.state, me.state));
  }
  if (scope === 'friends') {
    const fs = await db.select({ id: friendships.friendId }).from(friendships).where(and(eq(friendships.userId, uid), eq(friendships.status, 'accepted')));
    where.push(inArray(arenaRatings.userId, [uid, ...fs.map((f) => f.id)]));
  }
  const rows = await db
    .select({ userId: arenaRatings.userId, rank: arenaRatings.rank, score: arenaRatings.ladderScore, handle: profiles.handle, state: profiles.state, suburb: schools.suburb })
    .from(arenaRatings)
    .innerJoin(profiles, eq(profiles.userId, arenaRatings.userId))
    .leftJoin(schools, eq(schools.id, profiles.schoolId))
    .where(and(...where))
    .orderBy(desc(arenaRatings.ladderScore), profiles.handle)
    .limit(200);
  const place = (r: (typeof rows)[number]) => {
    const p = scope === 'national' ? (r.state ?? '') : scope === 'school' ? 'Your school' : scope === 'friends' ? (r.userId === uid ? '' : 'Friend') : (r.suburb ?? r.state ?? '');
    return r.userId === uid ? [p, 'you'].filter(Boolean).join(', ') : p;
  };
  const shaped: LeaderboardRow[] = rows.map((r, i) => ({ pos: i + 1, handle: r.handle, place: place(r), tier: (r.rank.tier as Tier | null) ?? null, label: rankLabel(r.rank), lp: r.rank.lp, me: r.userId === uid }));
  let mine = shaped.find((r) => r.me) ?? null;
  if (!mine) {
    // Below the first 200: count who is ahead.
    const [own] = await db.select().from(arenaRatings).where(and(eq(arenaRatings.userId, uid), eq(arenaRatings.courseId, courseId), eq(arenaRatings.seasonId, season.id)));
    if (own && me) {
      const [{ ahead }] = await db
        .select({ ahead: count() })
        .from(arenaRatings)
        .innerJoin(profiles, eq(profiles.userId, arenaRatings.userId))
        .where(and(...where, gt(arenaRatings.ladderScore, own.ladderScore)));
      const r = { userId: uid, rank: own.rank, score: own.ladderScore, handle: me.handle, state: me.state, suburb: null };
      mine = { pos: ahead + 1, handle: me.handle, place: place(r), tier: (own.rank.tier as Tier | null) ?? null, label: rankLabel(own.rank), lp: own.rank.lp, me: true };
    }
  }
  // Every scope (school, state, national, friends) lists the top LEADERBOARD_TOP; the viewer's row follows when lower.
  const top = leaderboardTop(shaped, mine, LEADERBOARD_TOP);
  return c.json<LeaderboardView>({ ...base, rows: top.rows, me: top.me ? { ...top.me, me: true } : null, emptyReason: shaped.length ? null : 'Nobody is ranked here yet this season.' });
});

// Matchmaking: queue → found → live rounds → result. Ghosts when nobody is online.
arena.post('/arena/queue', audited({
  action: 'arena.queue_join',
  readResult: true,
  target: ({ result, body }) => ({ type: 'queue', id: result?.matchId ?? body?.courseId ?? body?.fixtureId }),
  // Which queue and what came back; never the learner's name or friend handle.
  record: { kind: ({ body }) => body?.kind ?? 'ranked', courseId: ({ body }) => body?.courseId, scope: ({ body }) => body?.scope?.kind ?? body?.scope, hasFriend: ({ body }) => Boolean(body?.friendId), queued: 'result.queued', matchId: 'result.matchId' },
}), async (c) => {
  const uid = userId(c);
  const body = await c.req.json<QueueInput>().catch(() => null);
  if (!body?.courseId && body?.kind !== 'team') throw badRequest('courseId is required');
  if ((await activeMatchOf(uid)) && body?.kind !== 'team') throw badRequest('Finish your current match first');
  if (body!.kind === 'team') {
    if (!body!.fixtureId) throw badRequest('fixtureId is required');
    const matchId = await startTeamMatch(uid, body!.fixtureId);
    return c.json({ ...(await pollQueue(uid)), queued: false, matchId, kind: 'team' as const });
  }
  return c.json(await enqueue(uid, { courseId: body!.courseId, kind: body!.kind === 'friend' ? 'friend' : 'ranked', scope: body!.scope, friendId: body!.friendId }));
});
arena.get('/arena/queue', async (c) => c.json(await pollQueue(userId(c))));
/** Skip the wait: play a ghost now (ranked), or the challenged friend's ghost run (friendly). */
arena.post('/arena/queue/ghost', audited({ action: 'arena.queue_ghost', readResult: true, target: ({ result }) => ({ type: 'match', id: result?.matchId }), record: { kind: 'result.kind', courseId: 'result.courseId' } }), async (c) => c.json(await pollQueue(userId(c), true)));
arena.delete('/arena/queue', audited({ action: 'arena.queue_leave', record: {} }), async (c) => {
  await leaveQueue(userId(c));
  return c.json(await pollQueue(userId(c)));
});

arena.get('/arena/matches/:id', async (c) => c.json(await view(c.req.param('id'), userId(c))));
/** Start round 1 (the found screen's Start) or the next round (Next round). The server stamps the time. */
arena.post('/arena/matches/:id/next', audited({
  action: 'arena.match_start',
  // Only the start of the match: Start pressed twice, or after the auto-start, changes nothing and is not recorded again.
  // Later rounds and every answer are not audited: arena_match_players.answers and round_starts already keep, per player,
  // each round's choice, correctness, points, time and server timestamp (and it was a row per round, the bulk of a match).
  when: ({ request, status }) => status === 200 && request.extra?.started === true && request.extra?.round === 1,
  target: ({ params }) => ({ type: 'match', id: params?.id }),
  record: { round: ({ request }) => request.extra?.round, kind: ({ request }) => request.extra?.kind, courseId: ({ request }) => request.extra?.courseId },
}), async (c) => c.json(await startRound(c.req.param('id'), userId(c))));
// Accepted answers are not audited: arena_match_players.answers keeps each round's choice, correctness, points, the time
// the server measured (`timeMs`), the time the client claimed (`clientMs`) and a server timestamp. Refused ones are
// (400/403/409: a wrong round, a repeat, a finished match are what a tampering client looks like).
arena.post('/arena/matches/:id/answer', audited({
  action: 'arena.answer',
  when: ({ status }) => (status ?? 0) >= 400,
  target: ({ params }) => ({ type: 'match', id: params?.id }),
  record: { round: ({ body }) => auditInt(body?.round, 1, ROUNDS), clientMs: ({ body }) => auditMs(body?.timeMs) },
}), async (c) => {
  const body = await c.req.json<ArenaAnswerInput>().catch(() => null);
  if (!body || !Number.isInteger(body.round)) throw badRequest('round is required');
  return c.json(await submitAnswer(c.req.param('id'), userId(c), body));
});
/** SSE: `state` events carry the MatchView whenever it changes (opponent answered, round timed out, result). */
arena.get('/arena/matches/:id/events', audited({
  action: 'arena.stream',
  target: ({ params }) => ({ type: 'match', id: params?.id }),
  // Written when the stream ends: how long it was open and whether the client left or the match ended.
  record: { end: ({ stream }) => stream?.reason, durationMs: ({ stream }) => stream?.durationMs, firstEventMs: ({ stream }) => stream?.firstChunkMs, chunks: ({ stream }) => stream?.chunks, bytes: ({ stream }) => stream?.bytes },
}), async (c) => {
  const uid = userId(c);
  const id = c.req.param('id');
  await view(id, uid); // 404 before the stream opens
  // Proxies (Vercel's rewrite, nginx) must pass events through as they come, not buffer the stream. The client falls
  // back to polling when no event arrives.
  c.header('X-Accel-Buffering', 'no');
  c.header('Cache-Control', 'no-cache, no-transform');
  return streamSSE(c, async (stream) => {
    let open = true;
    let last = '';
    let quiet = 0;
    stream.onAbort(() => {
      open = false;
    });
    while (open) {
      const v = await view(id, uid).catch(() => null);
      if (!v) break;
      const key = JSON.stringify({ ...v, serverNow: '' });
      if (key !== last) {
        last = key;
        quiet = 0;
        await stream.writeSSE({ event: 'state', data: JSON.stringify(v) });
      } else if (++quiet % 30 === 0) await stream.writeSSE({ event: 'ping', data: v.serverNow });
      if (v.status === 'finished' && (v.result || !v.waitingForOpponent)) break;
      await touchPresence(uid);
      await stream.sleep(500);
    }
  });
});

/** Ops: end the season now (rewards, then the reset on next use). */
arena.post('/arena/seasons/roll', audited({ action: 'arena.season_end', readResult: true, target: ({ result }) => ({ type: 'season', id: result?.season?.id }), record: { number: 'result.season.number' } }), async (c) => {
  requirePermission(c.get('member'), 'arena.manage');
  const s = await endSeasonNow();
  return c.json({ season: { id: s.id, number: s.number, startsAt: s.startsAt.toISOString(), endsAt: s.endsAt.toISOString() } });
});

// Friends: added by friend code only (no search), so strangers cannot find learners.
async function friendViews(uid: string, ids: string[], courseIds: string[]): Promise<Map<string, Omit<FriendView, 'pending' | 'h2h'>>> {
  if (!ids.length) return new Map();
  const season = await currentSeason();
  // A deleted account has no view, so it drops out of friends, requests and challenges.
  const people = await db.select({ id: profiles.userId, handle: profiles.handle }).from(profiles).where(and(inArray(profiles.userId, ids), notDeleted(profiles.userId)));
  const ratings = courseIds.length ? await db.select().from(arenaRatings).where(and(inArray(arenaRatings.userId, ids), inArray(arenaRatings.courseId, courseIds), eq(arenaRatings.seasonId, season.id))) : [];
  const seen = await presenceOf(ids);
  const live = await db
    .select({ userId: arenaMatchPlayers.userId })
    .from(arenaMatchPlayers)
    .innerJoin(arenaMatches, eq(arenaMatches.id, arenaMatchPlayers.matchId))
    .where(and(inArray(arenaMatchPlayers.userId, ids), eq(arenaMatchPlayers.ghost, false), inArray(arenaMatches.status, ['found', 'live']), gt(arenaMatches.createdAt, new Date(Date.now() - 5 * 60_000))));
  return new Map(
    people.map((p) => {
      const at = seen.get(p.id) ?? null;
      const status: FriendView['status'] = live.some((l) => l.userId === p.id) ? 'in-match' : at && Date.now() - at.getTime() < ONLINE_MS ? 'online' : 'offline';
      return [p.id, { userId: p.id, handle: p.handle, status, lastSeen: at?.toISOString() ?? null, ranks: Object.fromEntries(courseIds.map((cid) => [cid, rankLabel(ratings.find((r) => r.userId === p.id && r.courseId === cid)?.rank ?? UNRANKED)])) }];
    }),
  );
}

arena.get('/friends', async (c) => {
  const uid = userId(c);
  await touchPresence(uid);
  const me = await getProfile(uid);
  const courseIds = me?.courseIds ?? [];
  const mine = await db.select().from(friendships).where(eq(friendships.userId, uid));
  const incomingRows = await db.select().from(friendships).where(and(eq(friendships.friendId, uid), eq(friendships.status, 'pending')));
  const views = await friendViews(uid, [...mine.map((f) => f.friendId), ...incomingRows.map((f) => f.userId)], courseIds);
  const pick = (id: string, extra: Pick<FriendView, 'pending' | 'h2h'>) => (views.get(id) ? { ...views.get(id)!, ...extra } : null);
  const friends = mine.filter((f) => f.status === 'accepted').flatMap((f) => pick(f.friendId, { pending: null, h2h: { wins: f.wins, losses: f.losses } }) ?? []);
  const order = { online: 0, 'in-match': 1, offline: 2 };
  friends.sort((a, b) => order[a.status] - order[b.status] || (b.lastSeen ?? '').localeCompare(a.lastSeen ?? '') || a.handle.localeCompare(b.handle));
  const enrolled = courseIds.length ? await db.select().from(courses).where(inArray(courses.id, courseIds)) : [];
  enrolled.sort((a, b) => courseIds.indexOf(a.id) - courseIds.indexOf(b.id));
  const challenges = await challengesFor(uid);
  const handles = new Map((challenges.length ? await db.select({ id: profiles.userId, handle: profiles.handle }).from(profiles).where(inArray(profiles.userId, challenges.map((x) => x.userId))) : []).map((r) => [r.id, r.handle]));
  const allCourses = challenges.length ? await db.select().from(courses).where(inArray(courses.id, challenges.map((x) => x.courseId))) : [];
  return c.json<FriendsView>({
    friendCode: me?.friendCode ?? '',
    friends,
    incoming: incomingRows.flatMap((f) => pick(f.userId, { pending: 'incoming', h2h: { wins: 0, losses: 0 } }) ?? []),
    outgoing: mine.filter((f) => f.status === 'pending').flatMap((f) => pick(f.friendId, { pending: 'outgoing', h2h: { wins: 0, losses: 0 } }) ?? []),
    challenges: challenges.map((x) => ({
      fromUserId: x.userId,
      fromHandle: handles.get(x.userId) ?? 'friend',
      courseId: x.courseId,
      courseName: allCourses.find((k) => k.id === x.courseId)?.name ?? x.courseId,
      scopeLabel: x.scope.label,
      expiresAt: new Date(x.enqueuedAt.getTime() + 10 * 60_000).toISOString(),
    })),
    courses: await Promise.all(enrolled.map(async (k) => ({ courseId: k.id, name: k.name, shortName: k.shortName, scopes: await yearFirst(me, k.id, friendlyScopes(k, await courseTopics(k.id))) }))),
  });
});

arena.post('/friends', audited({ action: 'friend.add', readResult: true, record: { status: 'result.status' } }), async (c) => {
  const uid = userId(c);
  const { code } = await jsonBody<{ code?: string }>(c);
  const clean = (optString(code, 'code') ?? '').trim().toUpperCase();
  if (!clean) throw badRequest('Enter a friend code');
  const [them] = await db.select().from(profiles).where(and(eq(profiles.friendCode, clean), notDeleted(profiles.userId)));
  if (!them) throw badRequest('No one has that friend code');
  if (them.userId === uid) throw badRequest('That is your own code');
  const [existing] = await db.select().from(friendships).where(and(eq(friendships.userId, uid), eq(friendships.friendId, them.userId)));
  if (existing?.status === 'accepted') throw badRequest(`You and ${them.handle} are already friends`);
  const [theirs] = await db.select().from(friendships).where(and(eq(friendships.userId, them.userId), eq(friendships.friendId, uid)));
  if (theirs) {
    // They asked first: adding them back accepts.
    await db.update(friendships).set({ status: 'accepted' }).where(and(eq(friendships.userId, them.userId), eq(friendships.friendId, uid)));
    await db.insert(friendships).values({ userId: uid, friendId: them.userId, status: 'accepted' }).onConflictDoUpdate({ target: [friendships.userId, friendships.friendId], set: { status: 'accepted' } });
    return c.json({ status: 'accepted' as const, handle: them.handle });
  }
  await db.insert(friendships).values({ userId: uid, friendId: them.userId, status: 'pending' }).onConflictDoNothing();
  return c.json({ status: 'pending' as const, handle: them.handle });
});

arena.post('/friends/:id/accept', audited({ action: 'friend.accept', target: ({ params }) => ({ type: 'user', id: params?.id, subject: params?.id }) }), async (c) => {
  const uid = userId(c);
  const from = c.req.param('id');
  const [req] = await db.select().from(friendships).where(and(eq(friendships.userId, from), eq(friendships.friendId, uid), notDeleted(friendships.userId)));
  if (!req) throw notFound('Friend request');
  await db.update(friendships).set({ status: 'accepted' }).where(and(eq(friendships.userId, from), eq(friendships.friendId, uid)));
  await db.insert(friendships).values({ userId: uid, friendId: from, status: 'accepted' }).onConflictDoUpdate({ target: [friendships.userId, friendships.friendId], set: { status: 'accepted' } });
  return c.json({ ok: true });
});

/** Decline a request, cancel your own, or unfriend: both directions go. */
arena.delete('/friends/:id', audited({ action: 'friend.remove', target: ({ params }) => ({ type: 'user', id: params?.id, subject: params?.id }) }), async (c) => {
  const uid = userId(c);
  const other = c.req.param('id');
  await db.delete(friendships).where(or(and(eq(friendships.userId, uid), eq(friendships.friendId, other)), and(eq(friendships.userId, other), eq(friendships.friendId, uid))));
  await db.delete(arenaQueue).where(or(and(eq(arenaQueue.userId, other), eq(arenaQueue.friendId, uid)), and(eq(arenaQueue.userId, uid), eq(arenaQueue.friendId, other))));
  return c.json({ ok: true });
});

// School league.
arena.get('/league', async (c) => {
  await touchPresence(userId(c));
  return c.json(await leagueView(userId(c), c.req.query('course')));
});
arena.post('/school/join', audited({ action: 'arena.school_join', record: {} }), async (c) => {
  const { code } = await jsonBody<{ code?: string }>(c);
  if (!optString(code, 'code')?.trim()) throw badRequest('Enter your school’s join code');
  await joinSchool(userId(c), code!);
  return c.json(await leagueView(userId(c)));
});
