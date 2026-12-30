// Matchmaking. Owner: workstream D.
//  Ranked: pair two queued learners in the same course and scope whose MMRs are within a window that widens the
//  longer either has waited.
//  Friendly: a challenge is a queue row with friendId; the friend accepting it pairs the two at once. Unranked.
//  Pairing claims both queue rows with one conditional UPDATE (match_id IS NULL), so two pollers cannot pair the
//  same learner twice; the loser of a race deletes the match it made.
import {
  type ArenaScope,
  CHALLENGE_TTL_MS,
  type QueueStatus,
  companionArenaLine,
  matchingLine,
  mmrWindow,
  stageOf,
} from '@app/shared';
import { and, eq, gt, inArray, isNull, ne } from 'drizzle-orm';
import { badRequest } from '../context';
import { db } from '../db';
import { arenaQueue, friendships, profiles } from '../schema';
import { courseById, courseTopics, currentSeason, friendlyScopes, getRating, pickQuestions, rankedScopes, resolveScope } from './arena';
import { notDeleted } from './account';
import { recordFor } from './audit';
import { equippedCompanion } from './companions';
import { type NewPlayer, createMatch, deleteMatch, ghostPlayer, recentQuestionIds } from './match';
import { requireStamina } from './stamina';

type QueueRow = typeof arenaQueue.$inferSelect;

export async function enqueue(uid: string, input: { courseId: string; kind: 'ranked' | 'friend'; scope?: ArenaScope; friendId?: string }) {
  // Each battle uses 1 stamina (lib/stamina.ts): a ranked match, a challenge sent, a challenge accepted.
  await requireStamina(uid);
  const [p] = await db.select().from(profiles).where(eq(profiles.userId, uid));
  // Accepting a challenge: the challenger's course and scope win.
  if (input.kind === 'friend') {
    if (!input.friendId) throw badRequest('Pick a friend to challenge');
    const [f] = await db.select().from(friendships).where(and(eq(friendships.userId, uid), eq(friendships.friendId, input.friendId), eq(friendships.status, 'accepted'), notDeleted(friendships.friendId)));
    if (!f) throw badRequest('You can only challenge friends');
    const challenge = await incomingChallenge(uid, input.friendId);
    if (challenge) input = { ...input, courseId: challenge.courseId, scope: challenge.scope };
  }
  if (!p?.courseIds.includes(input.courseId) && input.kind === 'ranked') throw badRequest('Pick one of your subjects');
  const course = await courseById(input.courseId);
  if (!course) throw badRequest('Unknown subject');
  const ts = await courseTopics(course.id);
  const season = await currentSeason();
  const rating = await getRating(uid, course.id, season.id);
  // Placement and promotion games always use the whole course.
  const scope =
    input.kind === 'ranked'
      ? stageOf(rating.rank) === 'normal'
        ? resolveScope(rankedScopes(course, ts), input.scope)
        : rankedScopes(course, ts)[0]
      : resolveScope(friendlyScopes(course, ts), input.scope);
  const row = { userId: uid, courseId: course.id, kind: input.kind, scope: { kind: scope.kind, ids: scope.ids, label: scope.label }, friendId: input.kind === 'friend' ? input.friendId! : null, mmr: rating.mmr, enqueuedAt: new Date(), matchId: null };
  await db.insert(arenaQueue).values(row).onConflictDoUpdate({ target: arenaQueue.userId, set: row });
  return pollQueue(uid);
}

export const leaveQueue = (uid: string) => db.delete(arenaQueue).where(and(eq(arenaQueue.userId, uid), isNull(arenaQueue.matchId)));

async function incomingChallenge(uid: string, from: string) {
  const [c] = await db
    .select()
    .from(arenaQueue)
    .where(and(eq(arenaQueue.userId, from), eq(arenaQueue.friendId, uid), eq(arenaQueue.kind, 'friend'), isNull(arenaQueue.matchId), gt(arenaQueue.enqueuedAt, new Date(Date.now() - CHALLENGE_TTL_MS))));
  return c;
}

/** Challenges waiting for this learner (not expired). */
export const challengesFor = (uid: string) =>
  db
    .select()
    .from(arenaQueue)
    .where(and(eq(arenaQueue.friendId, uid), eq(arenaQueue.kind, 'friend'), isNull(arenaQueue.matchId), gt(arenaQueue.enqueuedAt, new Date(Date.now() - CHALLENGE_TTL_MS))));

/** Claim the given queue rows for a match; true only if every row was still free. Rolls back a partial claim. */
async function claim(userIds: string[], matchId: string) {
  const got = await db
    .update(arenaQueue)
    .set({ matchId })
    .where(and(inArray(arenaQueue.userId, userIds), isNull(arenaQueue.matchId)))
    .returning({ userId: arenaQueue.userId });
  if (got.length === userIds.length) return true;
  if (got.length) await db.update(arenaQueue).set({ matchId: null }).where(and(inArray(arenaQueue.userId, got.map((g) => g.userId)), eq(arenaQueue.matchId, matchId)));
  await deleteMatch(matchId);
  return false;
}

async function livePlayer(uid: string, side: 'a' | 'b', courseId: string, seasonId: string): Promise<NewPlayer> {
  const rating = await getRating(uid, courseId, seasonId);
  return { userId: uid, side, ghost: false, rankBefore: rating.rank, companionId: await equippedCompanion(uid) };
}

async function makeDuel(me: QueueRow, other: { live: QueueRow } | { ghostOf: string; runMatchId: string | null }) {
  const season = await currentSeason();
  const avoid = await recentQuestionIds(me.userId, me.courseId);
  const qs = await pickQuestions(me.courseId, me.scope, avoid);
  if (!qs.length) throw badRequest('This subject has no Arena questions yet');
  const a = await livePlayer(me.userId, 'a', me.courseId, season.id);
  const b =
    'live' in other
      ? await livePlayer(other.live.userId, 'b', me.courseId, season.id)
      : await ghostPlayer(other.ghostOf, 'b', me.courseId, season.id, qs, other.runMatchId);
  const stage = me.kind === 'friend' ? 'friendly' : a.rankBefore ? stageOf(a.rankBefore) : 'normal';
  const id = await createMatch({ kind: me.kind === 'friend' ? 'friend' : 'ranked', courseId: me.courseId, seasonId: season.id, scope: me.scope, stage, questions: qs, players: [a, b] });
  if (!(await claim('live' in other ? [me.userId, other.live.userId] : [me.userId], id))) return null;
  // The match exists for each live player (a poller can pair someone who is not in the request).
  for (const [who, side] of [[me.userId, 'a'], ...('live' in other ? [[other.live.userId, 'b']] : [])] as [string, string][]) {
    recordFor(who, { action: 'arena.match_found', targetType: 'match', targetId: id, status: 200, meta: { kind: me.kind, courseId: me.courseId, scope: me.scope.label, side, opponent: 'live' in other ? 'player' : 'ghost' } });
  }
  return id;
}

/** Try to pair; allow the friend's ghost when the wait is over (or `forceGhost`). */
export async function pollQueue(uid: string, forceGhost = false): Promise<QueueStatus> {
  const [me] = await db.select().from(arenaQueue).where(eq(arenaQueue.userId, uid));
  if (!me) return status(null, null);
  if (me.matchId) {
    await db.delete(arenaQueue).where(eq(arenaQueue.userId, uid));
    return status(me, me.matchId);
  }
  const waited = Date.now() - me.enqueuedAt.getTime();
  if (me.kind === 'friend') {
    if (waited > 10 * 60_000 && !forceGhost) {
      await db.delete(arenaQueue).where(eq(arenaQueue.userId, uid));
      return status(null, null);
    }
    const back = await incomingChallenge(uid, me.friendId!);
    if (back) {
      // Both challenged each other: the earlier challenge decides course and scope.
      const first = back.enqueuedAt < me.enqueuedAt ? back : me;
      const id = await makeDuel({ ...me, courseId: first.courseId, scope: first.scope }, { live: back });
      if (id) {
        await db.delete(arenaQueue).where(eq(arenaQueue.userId, uid));
        return status(me, id);
      }
    }
    if (forceGhost) {
      const id = await makeDuel(me, { ghostOf: me.friendId!, runMatchId: null });
      if (id) {
        await db.delete(arenaQueue).where(eq(arenaQueue.userId, uid));
        return status(me, id);
      }
    }
    return status(me, null);
  }
  const others = await db
    .select()
    .from(arenaQueue)
    .where(and(eq(arenaQueue.courseId, me.courseId), eq(arenaQueue.kind, 'ranked'), isNull(arenaQueue.matchId), ne(arenaQueue.userId, uid)));
  const fit = others
    .filter((o) => o.scope.label === me.scope.label && Math.abs(o.mmr - me.mmr) <= mmrWindow(Math.max(waited, Date.now() - o.enqueuedAt.getTime())))
    .sort((x, y) => Math.abs(x.mmr - me.mmr) - Math.abs(y.mmr - me.mmr));
  for (const o of fit) {
    const id = await makeDuel(me, { live: o });
    if (id) {
      await db.delete(arenaQueue).where(eq(arenaQueue.userId, uid)); // the other learner's row keeps the id for their poll
      return status(me, id);
    }
  }
  return status(me, null);
}

async function status(row: QueueRow | null, matchId: string | null): Promise<QueueStatus> {
  const now = new Date();
  if (!row) return { queued: false, since: null, matchId: null, kind: null, courseId: null, title: 'Not in the queue', line: '', companion: null, serverNow: now.toISOString(), expiresAt: null, friendHandle: null };
  const course = await courseById(row.courseId);
  const season = await currentSeason();
  const rating = await getRating(row.userId, row.courseId, season.id);
  const compId = await equippedCompanion(row.userId);
  const [friend] = row.friendId ? await db.select({ handle: profiles.handle }).from(profiles).where(eq(profiles.userId, row.friendId)) : [];
  const friendly = row.kind === 'friend';
  return {
    queued: !matchId,
    since: row.enqueuedAt.toISOString(),
    matchId,
    kind: row.kind,
    courseId: row.courseId,
    title: friendly ? `Waiting for ${friend?.handle ?? 'your friend'}…` : 'Finding an opponent…',
    line: friendly ? `${course.name}, ${row.scope.label}, friendly, no LP` : `${course.name}, ${row.scope.label}, matching ${matchingLine(rating.rank)}`,
    companion: compId ? { id: compId, line: companionArenaLine(compId, course.area, row.kind) ?? '' } : null,
    serverNow: now.toISOString(),
    expiresAt: friendly ? new Date(row.enqueuedAt.getTime() + CHALLENGE_TTL_MS).toISOString() : null,
    friendHandle: friend?.handle ?? null,
  };
}
