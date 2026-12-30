// Arena rules, from design/play/boards/Arena.dc.html (rules panel and its applyResult). Pure functions with no I/O, so
// the server applies them and every client can preview them. Workstream D owns this file.
//
//  - Placements: 5 matches in a new subject decide the starting rank; until then matched by mastery score.
//  - Divisions: Bronze to Diamond each have IV → I. Reach 100 LP to move up a division.
//  - Promotion series: at 100 LP in division I, win 2 of 3 to enter the next tier; lose 2 and return to 70 LP.
//  - Demotion shield: after moving up a tier, 3 protected games.
//  - Master and above: no divisions, just LP. Challenger is the top 200 per subject in each curriculum.
//  - Season end: rewards go to the highest tier; next season everyone drops one tier and plays 3 placements.
//  - Match: 5 rounds, 20 s each, 4 options. Correct = 50 + 50 × (time left ÷ 20), wrong = 0. Ties → faster total.

export const TIERS = ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Master', 'Challenger'] as const;
export type Tier = (typeof TIERS)[number];
export const DIVISIONS = ['IV', 'III', 'II', 'I'] as const;
export type Division = (typeof DIVISIONS)[number];

/** Share of players per tier, shown in the ladder chart (percent). */
export const TIER_SHARE: Record<Tier, number> = { Bronze: 18, Silver: 27, Gold: 26, Platinum: 16, Diamond: 9, Master: 3, Challenger: 1 };

export const ROUNDS = 5;
export const ROUND_SECONDS = 20;
export const WIN_LP = 21;
export const LOSS_LP = 17;
export const PLACEMENT_GAMES = 5;
export const SEASON_PLACEMENT_GAMES = 3;
export const SHIELD_GAMES = 3;
export const PROMO_FAIL_LP = 70;
export const CHALLENGER_SLOTS = 200;
/** Challenger also needs this much LP in Master, so a thin ladder does not make every Master a Challenger. */
export const CHALLENGER_MIN_LP = 1000;

/** Challenger or Master for a Master+ player at this position (0-based) on the Master+ ladder. */
export const masterTier = (pos: number, lp: number): Tier => (pos < CHALLENGER_SLOTS && lp >= CHALLENGER_MIN_LP ? 'Challenger' : 'Master');

export interface RankState {
  tier: Tier | null; // null while placing
  division: Division | null; // null for Master and Challenger
  lp: number;
  wins: number;
  losses: number;
  placement?: { wins: number; losses: number; of: number };
  promo?: { wins: number; losses: number };
  shield?: number;
  /** After a season reset: the tier placements start from (one below last season's). */
  seedTier?: Tier;
}

export interface ArenaScope {
  /** 'course' = whole course; 'topics' = a broad half-course group (ranked) or any topic list (friendlies). */
  kind: 'course' | 'topics' | 'concepts';
  ids: string[];
  label: string;
}

export interface ArenaAnswer {
  round: number;
  choice: number | null; // null = ran out of time
  timeMs: number;
  correct: boolean;
  points: number;
  /** Server time (epoch ms) the answer was recorded; the next round can start no later than at + NEXT_ROUND_MS. */
  at?: number;
  /** The time the browser claimed (clamped to 0..10 min), kept next to the time the server measured so a cheating client shows up. */
  clientMs?: number;
}

export const newRank = (placementGames = PLACEMENT_GAMES): RankState => ({ tier: null, division: null, lp: 0, wins: 0, losses: 0, placement: { wins: 0, losses: 0, of: placementGames } });

export const roundPoints = (correct: boolean, timeMs: number) => {
  if (!correct) return 0;
  const left = Math.max(0, ROUND_SECONDS - timeMs / 1000);
  return 50 + Math.round((50 * left) / ROUND_SECONDS);
};

export const rankLabel = (r: RankState) => (r.tier ? (r.division ? `${r.tier} ${r.division}` : r.tier) : 'Unranked');
export const rankImage = (tier: Tier | null) => `/assets/rank-${(tier ?? 'Bronze').toLowerCase()}.png`;
export const stageOf = (r: RankState): 'placement' | 'promo' | 'normal' => (!r.tier ? 'placement' : r.promo ? 'promo' : 'normal');

/** One number that sorts every rank: tier, division and LP. Master+ sort by LP alone above Diamond I. */
export const ladderScore = (r: RankState) => {
  if (!r.tier) return 0;
  const t = TIERS.indexOf(r.tier);
  if (t >= 5) return 5 * 400 + r.lp;
  return t * 400 + DIVISIONS.indexOf(r.division ?? 'IV') * 100 + Math.min(r.lp, 100);
};

export type ResultKind = 'lp' | 'divUp' | 'promoStart' | 'promo' | 'promoted' | 'promoFail' | 'place' | 'placed';

export interface RankedOutcome {
  rank: RankState;
  kind: ResultKind;
  /** LP change shown on the result screen (includes the companion bonus). */
  delta: number;
  bonus: number;
  promoted: boolean;
}

/**
 * Apply one ranked result. `companionBonus` is the equipped companion's LP perk for this subject (0.2 for a starter
 * in its own subject); `placedAt` decides the starting rank from placement wins when placements finish.
 */
export function applyRankedResult(
  before: RankState,
  win: boolean,
  opts: {
    companionBonus?: number;
    /** Flat LP added to a win by the carried companion (Dig +3, Sage +5 on a streak). */
    flatBonus?: number;
    /** The carried companion makes this loss free (Frost and friends: first loss of the day in their subject). */
    lossFree?: boolean;
    placedAt?: (wins: number, of: number) => { tier: Tier; division: Division | null; lp: number };
  } = {},
): RankedOutcome {
  const x: RankState = structuredClone(before);
  x.wins += win ? 1 : 0;
  x.losses += win ? 0 : 1;

  if (!x.tier) {
    const p = x.placement ?? { wins: 0, losses: 0, of: PLACEMENT_GAMES };
    p[win ? 'wins' : 'losses'] += 1;
    x.placement = p;
    if (p.wins + p.losses >= p.of) {
      const placed = (opts.placedAt ?? (x.seedTier ? seasonPlacement(x.seedTier) : defaultPlacement))(p.wins, p.of);
      Object.assign(x, placed);
      delete x.placement;
      delete x.seedTier;
      return { rank: x, kind: 'placed', delta: 0, bonus: 0, promoted: true };
    }
    return { rank: x, kind: 'place', delta: 0, bonus: 0, promoted: false };
  }

  if (x.promo) {
    x.promo[win ? 'wins' : 'losses'] += 1;
    if (x.promo.wins >= 2) {
      const next = TIERS[TIERS.indexOf(x.tier) + 1];
      Object.assign(x, { tier: next, division: TIERS.indexOf(next) >= 5 ? null : 'IV', lp: 0, shield: SHIELD_GAMES });
      delete x.promo;
      return { rank: x, kind: 'promoted', delta: 0, bonus: 0, promoted: true };
    }
    if (x.promo.losses >= 2) {
      x.lp = PROMO_FAIL_LP;
      delete x.promo;
      return { rank: x, kind: 'promoFail', delta: 0, bonus: 0, promoted: false };
    }
    return { rank: x, kind: 'promo', delta: 0, bonus: 0, promoted: false };
  }

  const bonus = win ? Math.round(WIN_LP * (opts.companionBonus ?? 0)) + (opts.flatBonus ?? 0) : 0;
  let delta = win ? WIN_LP + bonus : opts.lossFree ? 0 : -LOSS_LP;
  let kind: ResultKind = 'lp';
  if (x.shield) {
    x.shield -= 1;
    if (!win) delta = Math.max(delta, -x.lp); // a shielded loss cannot drop below 0 LP in the tier
  }
  x.lp += delta;
  const masterPlus = TIERS.indexOf(x.tier) >= 5;
  if (!masterPlus && x.lp >= 100) {
    if (x.division === 'I') {
      x.lp = 100;
      x.promo = { wins: 0, losses: 0 };
      kind = 'promoStart';
    } else {
      x.division = DIVISIONS[DIVISIONS.indexOf(x.division ?? 'IV') + 1];
      x.lp -= 100;
      kind = 'divUp';
    }
  }
  if (x.lp < 0) x.lp = 0;
  if (!x.shield) delete x.shield;
  return { rank: x, kind, delta, bonus, promoted: false };
}

/** Board rule: a winning placement record (3 of 5, 2 of 3) → Gold III, else Silver III, at 40 LP. */
export const defaultPlacement = (wins: number, of: number): { tier: Tier; division: Division; lp: number } => ({
  tier: wins > of / 2 ? 'Gold' : 'Silver',
  division: 'III',
  lp: 40,
});

/** Season reset: drop one tier, keep division IV, and play SEASON_PLACEMENT_GAMES placements. */
export const seasonReset = (r: RankState): RankState => {
  if (!r.tier) return newRank();
  const t = Math.max(0, TIERS.indexOf(r.tier) - 1);
  return { tier: null, division: null, lp: 0, wins: 0, losses: 0, placement: { wins: 0, losses: 0, of: SEASON_PLACEMENT_GAMES }, seedTier: TIERS[t] };
};

/** Season rewards by tier (the Season panel). */
export const SEASON_REWARDS: { tier: Tier; reward: string }[] = [
  { tier: 'Silver', reward: 'Season {n} badge on your profile' },
  { tier: 'Gold', reward: 'Gold profile border' },
  { tier: 'Platinum', reward: 'Animated border + name colour' },
  { tier: 'Diamond', reward: '“Diamond scholar” title' },
  { tier: 'Master', reward: 'Season hall of fame' },
];

/** Season placements start from the seed tier: a winning record → seed tier III, otherwise IV, at 40 LP. */
export const seasonPlacement =
  (seedTier: Tier) =>
  (wins: number, of: number): { tier: Tier; division: Division | null; lp: number } =>
    TIERS.indexOf(seedTier) >= 5 ? { tier: 'Master', division: null, lp: wins > of / 2 ? 40 : 0 } : { tier: seedTier, division: wins > of / 2 ? 'III' : 'IV', lp: 40 };

/** Reward text for a season ("Season 4 badge on your profile"). */
export const seasonRewardText = (reward: string, seasonNumber: number) => reward.replace('{n}', String(seasonNumber));

// ---------------------------------------------------------------------------------------------------------------
// Matchmaking and the live match. The server owns every clock below; clients only count down from server times.

/** "Accept within 10 s": round 1 starts on its own this long after the match is found. */
export const ACCEPT_MS = 10_000;
/** After answering, the next round starts on its own after this long if the player does not press Next. */
export const NEXT_ROUND_MS = 15_000;
/** Friend challenges expire after 10 minutes. */
export const CHALLENGE_TTL_MS = 10 * 60_000;
/** Answers that arrive this much after the 20 s are still accepted (network); the time is capped at 20 s. */
export const ANSWER_GRACE_MS = 1_500;
/** Latency allowance: a client may report up to this much less time than the server measured, never more. */
export const LATENCY_ALLOWANCE_MS = 500;

/** MMR window for pairing two queued players: about ±1 division to start, widening by 25 per second waited. */
export const mmrWindow = (waitedMs: number) => 100 + Math.floor(Math.max(0, waitedMs) / 1000) * 25;

/** Win, loss or draw by total score; ties go to the faster total time. */
export const matchOutcome = (me: { score: number; timeMs: number }, opp: { score: number; timeMs: number }): 'win' | 'loss' | 'draw' =>
  me.score !== opp.score ? (me.score > opp.score ? 'win' : 'loss') : me.timeMs !== opp.timeMs ? (me.timeMs < opp.timeMs ? 'win' : 'loss') : 'draw';

/** Elo on the hidden matchmaking rating. */
export const eloUpdate = (mine: number, theirs: number, score: 0 | 0.5 | 1, k = 32) => Math.round(mine + k * (score - 1 / (1 + 10 ** ((theirs - mine) / 400))));

/** A starting MMR from mastery (0–100) for learners still in placements: "matched by mastery score". */
export const mmrFromMastery = (avgMastery: number | null) => Math.round(700 + 6 * (avgMastery ?? 50));

/** Small seeded PRNG (mulberry32 over a string hash), so ghost runs are reproducible in tests. */
export function seededRandom(seed: string) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Chance a simulated ghost at this MMR answers a round correctly. */
export const ghostAccuracy = (mmr: number) => Math.max(0.35, Math.min(0.92, 0.5 + (mmr - 1000) / 1600));

/** A simulated opponent at an MMR: answers for each round, given each question's correct option index. */
export function simulateGhost(seed: string, mmr: number, keys: number[], optionCounts: number[] = keys.map(() => 4)): ArenaAnswer[] {
  const rnd = seededRandom(seed);
  const p = ghostAccuracy(mmr);
  return keys.map((key, i) => {
    const correct = rnd() < p;
    const n = optionCounts[i] ?? 4;
    const wrong = (key + 1 + Math.floor(rnd() * (n - 1))) % n;
    const timeMs = Math.round(2500 + rnd() * (correct ? 9000 : 13000));
    return { round: i + 1, choice: correct ? key : wrong, timeMs, correct, points: roundPoints(correct, timeMs) };
  });
}

/** Replay a stored real run on new questions: same right/wrong pattern and timing, mapped to these answer keys. */
export function replayGhost(seed: string, run: ArenaAnswer[], keys: number[], optionCounts: number[] = keys.map(() => 4)): ArenaAnswer[] {
  const rnd = seededRandom(seed);
  return keys.map((key, i) => {
    const src = run[i] ?? run[run.length - 1];
    const n = optionCounts[i] ?? 4;
    if (!src || src.choice == null) return { round: i + 1, choice: null, timeMs: ROUND_SECONDS * 1000, correct: false, points: 0 };
    const correct = src.correct;
    const choice = correct ? key : (key + 1 + Math.floor(rnd() * (n - 1))) % n;
    return { round: i + 1, choice, timeMs: src.timeMs, correct, points: roundPoints(correct, src.timeMs) };
  });
}

// ---------------------------------------------------------------------------------------------------------------
/**
 * The computer player's answers a live player can see by `now`: each once its answer time has passed since the live
 * player started that round (`roundStarts`, epoch ms), in order, as a live opponent's answers arrive.
 */
export function botAnswersShown(answers: ArenaAnswer[], roundStarts: number[], now: number): ArenaAnswer[] {
  const shown: ArenaAnswer[] = [];
  for (const a of answers) {
    const start = roundStarts[a.round - 1];
    if (start == null || now < start + a.timeMs) break;
    shown.push(a);
  }
  return shown;
}

/** "Gold II ± 1 division", or "by mastery score" while placing (the queue line). */
export const matchingLine = (r: RankState) => (!r.tier ? 'by mastery score' : r.division ? `${rankLabel(r)} ± 1 division` : `${r.tier} players`);

/** The next rank up from a promo series ("Gold IV"), for "Win 2 to reach Gold IV". */
export const promoTarget = (r: RankState) => {
  if (!r.tier) return null;
  const next = TIERS[TIERS.indexOf(r.tier) + 1];
  return next ? (TIERS.indexOf(next) >= 5 ? next : `${next} IV`) : null;
};

/** Top share of players at or above a tier ("Top 26%"), from TIER_SHARE. */
export const topShare = (tier: Tier) => TIERS.slice(TIERS.indexOf(tier)).reduce((a, t) => a + TIER_SHARE[t], 0);

// ---------------------------------------------------------------------------------------------------------------
/** Practice sets and Arena matches each use 1 stamina. It refills at the learner's local midnight. */
export const DAILY_STAMINA = 5;
export const OUT_OF_STAMINA = 'You have used all 5 stamina for today. Each practice set or battle uses 1, and it refills at midnight.';
export const staminaLeft = (battlesToday: number) => Math.max(0, DAILY_STAMINA - battlesToday);

/** Leaderboard rows listed; the viewer's own row is added below them only when it is further down. */
export const LEADERBOARD_TOP = 10;
export function leaderboardTop<R extends { pos: number }>(rows: R[], mine: R | null, top = LEADERBOARD_TOP): { rows: R[]; me: R | null } {
  return { rows: rows.slice(0, top), me: mine && mine.pos > top ? mine : null };
}
