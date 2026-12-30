// Shared stamina: each Arena battle or Practice set started uses one of the learner's daily allowance.
// No table of its own: a battle the learner started is an arena_match_players row with ghost = false whose match was
// created since their local midnight (profile time zone, default Adelaide). That covers ranked matches, friendlies
// (sending a challenge, accepting one, playing the friend's ghost run) and school-team matches. Opponents who are not
// live (teammates' and rivals' runs) spend nothing.
// Checked when a battle is started: joining the queue (lib/queue.ts enqueue) and a new team match (lib/league.ts).
import { DAILY_STAMINA, OUT_OF_STAMINA, type StaminaView, staminaLeft } from '@app/shared';
import { and, count, eq, gte } from 'drizzle-orm';
import { HTTPException } from 'hono/http-exception';
import { db } from '../db';
import { arenaMatchPlayers, arenaMatches, practiceSessions, profiles } from '../schema';
import { localDayWindow } from './schedule';

const DEFAULT_ZONE = 'Australia/Adelaide';

function zoneOf(timeZone: string | null | undefined) {
  if (!timeZone) return DEFAULT_ZONE;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return timeZone;
  } catch {
    return DEFAULT_ZONE;
  }
}

export async function staminaOf(uid: string, now = new Date()): Promise<StaminaView> {
  const [p] = await db.select({ timeZone: profiles.timeZone }).from(profiles).where(eq(profiles.userId, uid));
  const { start, end } = localDayWindow(now, zoneOf(p?.timeZone));
  const [{ n }] = await db
    .select({ n: count() })
    .from(arenaMatchPlayers)
    .innerJoin(arenaMatches, eq(arenaMatches.id, arenaMatchPlayers.matchId))
    .where(and(eq(arenaMatchPlayers.userId, uid), eq(arenaMatchPlayers.ghost, false), gte(arenaMatches.createdAt, start)));
  const [{ sets }] = await db
    .select({ sets: count() })
    .from(practiceSessions)
    .where(and(eq(practiceSessions.userId, uid), gte(practiceSessions.startedAt, start)));
  return { left: staminaLeft(n + sets), max: DAILY_STAMINA, resetsAt: end.toISOString() };
}

/** 409 with OUT_OF_STAMINA when the learner has no stamina left today. */
export async function requireStamina(uid: string) {
  if ((await staminaOf(uid)).left <= 0) throw new HTTPException(409, { message: OUT_OF_STAMINA });
}
