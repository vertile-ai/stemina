// Owner: workstream D (Arena: ranked, friends, school league, seasons, leaderboards).
// Rules are in packages/shared/src/arena.ts (tiers, divisions, LP, promotion series, shields, placements); the
// server applies them in apps/server/src/lib/arena.ts. Tables here only hold state.
import { boolean, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import type { ArenaAnswer, ArenaScope, RankState } from '@app/shared';
import { user } from './auth';
import { courses } from './catalog';

export const seasons = pgTable('seasons', {
  id: text('id').primaryKey(), // 's4'
  number: integer('number').notNull().unique(),
  startsAt: timestamp('starts_at').notNull(),
  endsAt: timestamp('ends_at').notNull(),
});

/** A learner's rank in one course for one season. tier = null while placements are running. */
export const arenaRatings = pgTable(
  'arena_ratings',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    courseId: text('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    seasonId: text('season_id')
      .notNull()
      .references(() => seasons.id, { onDelete: 'cascade' }),
    /** Visible rank: tier, division, LP, W/L, placement and promotion progress, shield games. */
    rank: jsonb('rank').$type<RankState>().notNull(),
    /** Hidden matchmaking rating; placements seed it from mastery. Leaderboards sort by `ladderScore`. */
    mmr: integer('mmr').notNull().default(1000),
    /** Monotonic sort key for leaderboards: tier, division and LP folded into one number. */
    ladderScore: integer('ladder_score').notNull().default(0),
    peakTier: text('peak_tier'),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.courseId, t.seasonId] }),
    index('arena_ratings_ladder_idx').on(t.courseId, t.seasonId, t.ladderScore),
  ],
);

/** Learners waiting for a ranked or friendly match. One row per learner at most. */
export const arenaQueue = pgTable('arena_queue', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  courseId: text('course_id')
    .notNull()
    .references(() => courses.id, { onDelete: 'cascade' }),
  kind: text('kind').$type<'ranked' | 'friend'>().notNull(),
  scope: jsonb('scope').$type<ArenaScope>().notNull(),
  /** For friendlies: the invited friend. */
  friendId: text('friend_id'),
  mmr: integer('mmr').notNull(),
  enqueuedAt: timestamp('enqueued_at').notNull().defaultNow(),
  /** Set on both rows when the pair is made; the learner's next poll picks it up and the row is removed. */
  matchId: text('match_id'),
});

/** When each learner was last active in the Arena (friends list: Online, Last seen 2 h ago). */
export const arenaPresence = pgTable('arena_presence', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  seenAt: timestamp('seen_at').notNull().defaultNow(),
});

/** One match: 5 rounds, 20 s each, single choice from 4. Team matches are 5 v 5 on the same questions. */
export const arenaMatches = pgTable(
  'arena_matches',
  {
    id: text('id').primaryKey(),
    kind: text('kind').$type<'ranked' | 'friend' | 'team'>().notNull(),
    courseId: text('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    seasonId: text('season_id')
      .notNull()
      .references(() => seasons.id, { onDelete: 'cascade' }),
    scope: jsonb('scope').$type<ArenaScope>().notNull(),
    questionIds: jsonb('question_ids').$type<string[]>().notNull(),
    /** 'placement', 'promo' or 'normal' for ranked matches, fixed when the match is made. */
    stage: text('stage').$type<'placement' | 'promo' | 'normal' | 'friendly' | 'league'>().notNull(),
    status: text('status').$type<'found' | 'live' | 'finished' | 'abandoned'>().notNull(),
    fixtureId: text('fixture_id'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    startedAt: timestamp('started_at'),
    finishedAt: timestamp('finished_at'),
  },
  (t) => [index('arena_matches_course_idx').on(t.courseId, t.createdAt)],
);

export const arenaMatchPlayers = pgTable(
  'arena_match_players',
  {
    matchId: text('match_id')
      .notNull()
      .references(() => arenaMatches.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    side: text('side').$type<'a' | 'b'>().notNull(),
    /** A ghost replays a real past player's recorded answers when no live opponent is found in time. */
    ghostOfMatchId: text('ghost_of_match_id'),
    answers: jsonb('answers').$type<ArenaAnswer[]>().notNull().default([]),
    score: integer('score').notNull().default(0),
    totalTimeMs: integer('total_time_ms').notNull().default(0),
    result: text('result').$type<'win' | 'loss' | 'draw'>(),
    lpDelta: integer('lp_delta'),
    rankBefore: jsonb('rank_before').$type<RankState>(),
    rankAfter: jsonb('rank_after').$type<RankState>(),
    companionId: text('companion_id'),
    /** Server start time (epoch ms) of each round this player has started; the server owns the clock. */
    roundStarts: jsonb('round_starts').$type<number[]>().notNull().default([]),
    /** Not a live player: a replayed or simulated run (answers are stored up front, revealed as the match goes). */
    ghost: boolean('ghost').notNull().default(false),
    /** A ghost shown like a live opponent in a ranked match: unlabelled, each answer only once its time has passed
     *  in playback order. */
    paced: boolean('paced').notNull().default(false),
    /** Result details for the result screen: outcome kind, companion bonus, XP and companions unlocked. */
    outcomeKind: text('outcome_kind'),
    bonus: integer('bonus'),
    xp: integer('xp'),
    unlocked: jsonb('unlocked').$type<string[]>(),
  },
  (t) => [primaryKey({ columns: [t.matchId, t.userId] }), index('arena_match_players_user_idx').on(t.userId)],
);

/** Season rewards granted at the learner's highest tier (badge, border, title, hall of fame). */
export const seasonRewards = pgTable(
  'season_rewards',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    seasonId: text('season_id')
      .notNull()
      .references(() => seasons.id, { onDelete: 'cascade' }),
    tier: text('tier').notNull(),
    grantedAt: timestamp('granted_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.seasonId, t.tier] })],
);

// Friends: added by friend code only; friendlies allow narrow scopes and never move LP.
export const friendships = pgTable(
  'friendships',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    friendId: text('friend_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    /** Requests are one row from the requester with status 'pending'; accepting writes the mirror row. */
    status: text('status').$type<'pending' | 'accepted'>().notNull(),
    wins: integer('wins').notNull().default(0),
    losses: integer('losses').notNull().default(0),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.friendId] }), index('friendships_friend_idx').on(t.friendId)],
);

// School league: schools play 5 v 5 weekly fixtures inside a division for the season.
export const schools = pgTable(
  'schools',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    state: text('state').notNull(),
    suburb: text('suburb'),
    /** Join code a teacher or captain shares; learners never pick a school from a list of strangers. */
    joinCode: text('join_code').notNull().unique(),
  },
  (t) => [uniqueIndex('schools_name_state_idx').on(t.name, t.state)],
);

export const leagueTeams = pgTable(
  'league_teams',
  {
    seasonId: text('season_id')
      .notNull()
      .references(() => seasons.id, { onDelete: 'cascade' }),
    schoolId: text('school_id')
      .notNull()
      .references(() => schools.id, { onDelete: 'cascade' }),
    courseId: text('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    division: integer('division').notNull().default(1),
    wins: integer('wins').notNull().default(0),
    losses: integer('losses').notNull().default(0),
    points: integer('points').notNull().default(0),
    /** Up to 5 learners from the school play each fixture. */
    rosterUserIds: jsonb('roster_user_ids').$type<string[]>().notNull().default([]),
  },
  (t) => [primaryKey({ columns: [t.seasonId, t.schoolId, t.courseId] })],
);

export const leagueFixtures = pgTable(
  'league_fixtures',
  {
    id: text('id').primaryKey(),
    seasonId: text('season_id')
      .notNull()
      .references(() => seasons.id, { onDelete: 'cascade' }),
    courseId: text('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    division: integer('division').notNull(),
    week: integer('week').notNull(),
    homeSchoolId: text('home_school_id')
      .notNull()
      .references(() => schools.id, { onDelete: 'cascade' }),
    awaySchoolId: text('away_school_id')
      .notNull()
      .references(() => schools.id, { onDelete: 'cascade' }),
    matchId: text('match_id'),
    homeScore: integer('home_score'),
    awayScore: integer('away_score'),
    played: boolean('played').notNull().default(false),
    scheduledAt: timestamp('scheduled_at').notNull(),
  },
  (t) => [index('league_fixtures_season_idx').on(t.seasonId, t.courseId, t.week)],
);
