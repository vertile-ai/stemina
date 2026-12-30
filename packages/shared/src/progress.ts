// XP, levels, streaks and quests. Pure rules; the server applies them in apps/server/src/lib/progress.ts.
// Board: "Level 14 · 1,240 / 1,500 XP to level 15", so going from level n to n+1 costs 100 + 100n XP.

export const xpToNext = (level: number) => 100 + 100 * level;

/** Total XP needed to reach `level` from level 1 at 0 XP. */
export const xpForLevel = (level: number) => {
  let t = 0;
  for (let n = 1; n < level; n++) t += xpToNext(n);
  return t;
};

/** Study `minutes` on each of `days` days, in a row when `consecutive`. A seasonal skin counts only the learner's
 *  local days `from` to `lastDay` inclusive. Once earned, a skin stays earned. */
export interface SkinRule {
  days: number;
  minutes: number;
  consecutive?: boolean;
  from?: string;
  lastDay?: string;
}

/** Days earned toward a skin, capped at the goal. A broken run restarts, unless an earlier run already reached it. */
export function skinDays(rule: SkinRule, studied: { day: string; minutes: number }[], today: string): number {
  const days = studied
    .filter((d) => d.minutes >= rule.minutes && (!rule.from || d.day >= rule.from) && (!rule.lastDay || d.day <= rule.lastDay))
    .map((d) => Date.parse(d.day) / 86_400_000)
    .sort((a, b) => a - b);
  if (!rule.consecutive) return Math.min(rule.days, days.length);
  let run = 0;
  let last = -Infinity;
  for (const day of days) {
    run = day === last + 1 ? run + 1 : 1;
    if (run >= rule.days) return rule.days;
    last = day;
  }
  return last >= Date.parse(today) / 86_400_000 - 1 ? run : 0;
}

export interface LevelInfo {
  level: number;
  /** XP earned inside the current level, and what the level costs. */
  into: number;
  need: number;
  percent: number;
}

export const levelOf = (xp: number): LevelInfo => {
  let level = 1;
  let rest = Math.max(0, xp);
  while (rest >= xpToNext(level)) rest -= xpToNext(level++);
  const need = xpToNext(level);
  return { level, into: rest, need, percent: Math.floor((rest / need) * 100) };
};

/** Reputation (REP) pays for Mina answers. One US dollar of model usage costs 1,000 REP before the multiplier. */
export const REP_PER_USD = 1000;

/** USD per 1M tokens, from Sub2API's model pricing table (group rate multiplier 1.0). `input` is uncached input. */
export interface ModelPrice {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

export const MODEL_PRICING: Record<string, ModelPrice> = {
  'claude-haiku-5-5': { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
  'gpt-6-luna': { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
  'gpt-6.1-terra': { input: 1, output: 5, cacheRead: 0.05, cacheWrite: 1.25 },
  'gemini-3.8-flash': { input: 0.75, output: 3.75, cacheRead: 0.075, cacheWrite: 0.75 },
  'gpt-6.2-sol': { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  'gpt-6.2-astra': { input: 8, output: 40, cacheRead: 0.4, cacheWrite: 10 },
};

/** Model used for pricing when a model id is not in MODEL_PRICING. */
export const DEFAULT_PRICED_MODEL = 'claude-haiku-5-5';

/** Per-model REP multiplier on top of the cost: the one number to tune per model. 1 = charge exactly the cost. */
export const REP_MULTIPLIER: Record<string, number> = {
  'claude-haiku-5-5': 1,
  'gpt-6-luna': 1,
  'gpt-6.1-terra': 1,
  'gemini-3.8-flash': 1,
  'gpt-6.2-sol': 1,
  'gpt-6.2-astra': 1,
};

/** Token usage of one model call. `input` is uncached input only; cache reads and writes are counted apart. */
export interface AiUsage {
  model: string;
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

/** The MODEL_PRICING key for a model id: exact, without a provider prefix or date suffix, or with "5.5" spelled
 *  "5-5" (and back). Null when the model is not priced. */
export function pricedModel(model: string): string | null {
  const base = model.trim().toLowerCase().replace(/^.*\//, '').replace(/-\d{8}$/, '');
  for (const id of [base, base.replace(/(\d)\.(\d)/g, '$1-$2'), base.replace(/(\d)-(\d)(?!\d)/g, '$1.$2')]) if (MODEL_PRICING[id]) return id;
  return null;
}

const warnedModels = new Set<string>();

/** REP for one AI call: its USD cost × REP_PER_USD × the model's REP_MULTIPLIER. Fractional; the server deducts whole
 *  REP and carries the rest (no minimum per call). An unknown model is priced as DEFAULT_PRICED_MODEL, with a warning. */
export function aiRepCost({ model, input, output, cacheRead, cacheWrite }: AiUsage): number {
  let id = pricedModel(model);
  if (!id) {
    if (!warnedModels.has(model)) {
      warnedModels.add(model);
      console.warn(`aiRepCost: no price for model "${model}", charging as ${DEFAULT_PRICED_MODEL}`);
    }
    id = DEFAULT_PRICED_MODEL;
  }
  const p = MODEL_PRICING[id];
  const n = (x: number) => Math.max(0, x || 0);
  const usd = (n(input) * p.input + n(output) * p.output + n(cacheRead) * p.cacheRead + n(cacheWrite) * p.cacheWrite) / 1_000_000;
  return usd * REP_PER_USD * (REP_MULTIPLIER[id] ?? 1);
}

/** XP rewards. Lessons carry their own `xp`; these are the defaults and the per-event amounts. */
export const XP = {
  lessonDefault: 120,
  practiceCorrectMark: 10,
  practiceSetComplete: 30,
  arenaWin: 40,
  arenaLoss: 15,
  friendlyMatch: 20,
  dailyQuest: 50,
} as const;

export interface QuestDef {
  key: string;
  period: 'day' | 'week';
  label: string;
  goal: number;
  xp: number;
  /** What counts toward it; the server increments progress on these events. */
  counts: 'lesson' | 'practice-set' | 'questions' | 'arena-match' | 'arena-win' | 'minutes';
}

export const QUESTS: QuestDef[] = [
  { key: 'day-lesson', period: 'day', label: 'Finish a lesson', goal: 1, xp: 50, counts: 'lesson' },
  { key: 'day-questions', period: 'day', label: 'Answer 10 questions', goal: 10, xp: 50, counts: 'questions' },
  { key: 'day-arena', period: 'day', label: 'Play an Arena match', goal: 1, xp: 50, counts: 'arena-match' },
  { key: 'week-minutes', period: 'week', label: 'Learn for 2 hours this week', goal: 120, xp: 200, counts: 'minutes' },
  { key: 'week-wins', period: 'week', label: 'Win 5 ranked matches', goal: 5, xp: 200, counts: 'arena-win' },
];

/** Mastery thresholds: below WEAK shows in the weak colour; MASTERED counts as "mastered" for unlocks. */
export const MASTERY = { WEAK: 50, MASTERED: 80 } as const;

/** What advances a quest. Server events map onto these in lib/progress.ts (advanceQuest). */
export type QuestKind = QuestDef['counts'];

/** The first day of the quest's period that contains `day` (YYYY-MM-DD): the day itself, or that week's Monday. */
export const questPeriodStart = (day: string, period: QuestDef['period']) => {
  if (period === 'day') return day;
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
};

/** Quests that a `kind` event moves forward. */
export const questsFor = (kind: QuestKind) => QUESTS.filter((q) => q.counts === kind);

/** Progress after adding `n`, capped at the goal so a finished quest stays finished. */
export const nextQuestProgress = (progress: number, n: number, goal: number) => Math.min(goal, Math.max(0, progress) + Math.max(0, Math.round(n)));
