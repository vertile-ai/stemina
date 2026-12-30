// Workstream D: Arena and companions. Request and response bodies of /api/arena/*, /api/friends, /api/league,
// /api/school and /api/companions.
import type { ArenaAnswer, ArenaScope, RankState, ResultKind, Tier } from '../arena';
import type { SubjectArea } from '../areas';

export interface CourseRank {
  courseId: string;
  name: string;
  shortName: string;
  area: SubjectArea;
  rank: RankState;
  label: string; // 'Silver I', 'Unranked'
  /** Ranked scopes offered for this course (whole course and halves), with players at the learner's tier. */
  scopes: (ArenaScope & { hint: string; pool: number })[];
  /** Arena questions in the course; 0 means the Arena is not open for it yet. */
  questions: number;
}

/** GET /api/arena */
export interface ArenaOverview {
  /** `name` is set for a special season ('Christmas'), null for an ordinary one. */
  season: { id: string; number: number; name: string | null; endsAt: string; daysLeft: number };
  ranks: CourseRank[];
  rewards: { tier: string; reward: string; status: 'Unlocked' | 'Next' | 'Locked' }[];
  /** A match the learner is in right now (resume it), or the queue they are waiting in. */
  activeMatchId: string | null;
  queued: boolean;
  /** The carried companion, for the queue and result lines. */
  companionId: string | null;
  /** Battles the learner can still start today. */
  stamina: StaminaView;
}

/** DAILY_STAMINA battles a day; `resetsAt` is the learner's next local midnight. */
export interface StaminaView {
  left: number;
  max: number;
  resetsAt: string;
}

export type LeaderboardScope = 'school' | 'state' | 'national' | 'friends';

export interface LeaderboardRow {
  pos: number;
  handle: string;
  place: string;
  tier: Tier | null;
  label: string;
  lp: number;
  me: boolean;
}

/** GET /api/arena/leaderboard?course=…&scope=school|state|national|friends */
export interface LeaderboardView {
  scope: LeaderboardScope;
  /** 'SA' for the state tab. */
  stateLabel: string | null;
  rows: LeaderboardRow[];
  /** The learner's own row when it is not in `rows`. */
  me: (LeaderboardRow & { me: true }) | null;
  /** Why the board is empty ("Join your school to see the school ladder"). */
  emptyReason: string | null;
}

/** POST /api/arena/queue */
export interface QueueInput {
  courseId: string;
  kind: 'ranked' | 'friend' | 'team';
  /** Ranked: one of the course's scopes (by label). Friendlies: whole course or any topic list. */
  scope?: ArenaScope;
  /** Friendlies: the friend challenged (or the challenger, to accept). */
  friendId?: string;
  /** Team: the league fixture to play. */
  fixtureId?: string;
}

/** GET /api/arena/queue: poll until `matchId` is set. */
export interface QueueStatus {
  queued: boolean;
  since: string | null;
  matchId: string | null;
  kind: 'ranked' | 'friend' | 'team' | null;
  courseId: string | null;
  /** 'Finding an opponent…', 'Waiting for mito_mia…' */
  title: string;
  /** 'Chemistry, Whole course, matching Gold II ± 1 division' */
  line: string;
  companion: { id: string; line: string } | null;
  /** Server time, so clients can show how long they have waited. */
  serverNow: string;
  /** When a friend challenge expires (ISO). */
  expiresAt: string | null;
  friendHandle: string | null;
}

export interface ArenaQuestionView {
  round: number;
  tag: string; // 'Topic 2, Equilibrium'
  stem: string;
  options: string[];
  /** When this round started on the server; clients count 20 s down from here. */
  startedAt: string;
  endsAt: string;
}

export interface MatchSide {
  handle: string;
  companionId: string | null;
  rank: string;
  tier: Tier | null;
  score: number;
  answered: boolean;
  answers: ArenaAnswer[];
  /** A recorded or simulated run, not a live player. */
  ghost: boolean;
}

/** GET /api/arena/matches/:id (and every SSE `state` event) */
export interface MatchView {
  id: string;
  kind: 'ranked' | 'friend' | 'team';
  stage: 'placement' | 'promo' | 'normal' | 'friendly' | 'league';
  courseId: string;
  courseName: string;
  scopeLabel: string;
  status: 'found' | 'live' | 'finished' | 'abandoned';
  serverNow: string;
  /** Round 1 starts on its own at this time if the learner has not pressed Start. */
  autoStartAt: string | null;
  /** 'Placement match 2 of 5', 'Promotion series, game 2 of 3', 'School league, week 5', 'Friendly, no LP change'. */
  stageLabel: string | null;
  me: MatchSide;
  opponent: MatchSide;
  /** The learner's current round (1–5); 6 once all five are answered. */
  round: number;
  question: ArenaQuestionView | null;
  /** Revealed after the learner answered (or ran out of time) this round. */
  reveal: {
    round: number;
    /** The revealed round's question, so the reveal survives a reload. */
    tag: string;
    stem: string;
    options: string[];
    answer: number;
    mine: ArenaAnswer;
    theirs: ArenaAnswer | null;
    teamTheirs: number | null;
  } | null;
  /** The next round starts on its own at this time if the learner does not press Next. */
  nextAt: string | null;
  /** Tags of the rounds played so far, for the result's round list. */
  tags: string[];
  /** School league matches: both teams. */
  team: {
    mine: { name: string; score: number; answered: number; players: number };
    theirs: { name: string; score: number; answered: number; players: number };
    week: number;
  } | null;
  companion: { id: string; name: string; line: string } | null;
  /** Set when the match is finished (and the learner has played all five rounds). */
  result: {
    outcome: 'win' | 'loss' | 'draw';
    kind: ResultKind | 'friendly' | 'league';
    delta: number;
    bonus: number;
    rankBefore: RankState | null;
    rankAfter: RankState | null;
    /** 'Silver I' after the match. */
    rankAfterLabel: string;
    xp: number;
    /** Companions this match unlocked. */
    unlocked: { id: string; name: string }[];
    /** League: position after the match ("Now 2nd in Division 2") and league points. */
    league: { position: number; division: number; points: number; record: string } | null;
  } | null;
  /** The learner finished all rounds; waiting for a live opponent to finish. */
  waitingForOpponent: boolean;
}

/** POST /api/arena/matches/:id/answer */
export interface ArenaAnswerInput {
  round: number;
  choice: number | null;
  timeMs: number;
}

export interface FriendView {
  userId: string;
  handle: string;
  status: 'online' | 'in-match' | 'offline';
  lastSeen: string | null;
  /** Rank label per course id ('Silver II', 'Unranked'). */
  ranks: Record<string, string>;
  h2h: { wins: number; losses: number };
  pending: 'incoming' | 'outgoing' | null;
}

export interface ChallengeView {
  fromUserId: string;
  fromHandle: string;
  courseId: string;
  courseName: string;
  scopeLabel: string;
  expiresAt: string;
}

/** GET /api/friends */
export interface FriendsView {
  friendCode: string;
  friends: FriendView[];
  incoming: FriendView[];
  outgoing: FriendView[];
  challenges: ChallengeView[];
  /** The learner's courses with friendly scopes (whole course, each topic). */
  courses: { courseId: string; name: string; shortName: string; scopes: ArenaScope[] }[];
}

/** POST /api/friends */
export interface FriendRequestInput {
  code: string;
}

export interface RosterPlayer {
  userId: string;
  handle: string;
  rank: string;
  tier: Tier | null;
  captain: boolean;
  me: boolean;
  ready: boolean;
}

/** GET /api/league?course=… */
export interface LeagueView {
  courseId: string | null;
  courseName: string | null;
  state: string | null;
  school: { id: string; name: string; joinCode: string } | null;
  division: number;
  week: number;
  table: { schoolId: string; name: string; wins: number; losses: number; points: number; me: boolean }[];
  nextFixture: {
    id: string;
    week: number;
    home: string;
    away: string;
    opponent: string;
    scheduledAt: string;
    /** Open to play now (on or after its day, not played yet). */
    open: boolean;
    roster: RosterPlayer[];
  } | null;
  /** The learner's courses that have a league (tabs). */
  courses: { courseId: string; shortName: string }[];
}

/** POST /api/school/join */
export interface JoinSchoolInput {
  code: string;
}

/** GET /api/companions */
export interface CompanionView {
  id: string;
  name: string;
  species: string;
  area: SubjectArea | 'all';
  tier: 'starter' | 'mastery' | 'legend';
  howToEarn: string;
  arenaPerk: string;
  learnPerk: string;
  goTo: string;
  progress: number;
  goal: number;
  owned: boolean;
  equipped: boolean;
  /** The learner's own name for this companion (the AI tutor's name while carried); null means DEFAULT_COMPANION_NAME. */
  customName: string | null;
}
