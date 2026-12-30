// The 12 companions from design/play/boards/Companions.dc.html. Earned by learning, never sold. Perks are applied by the
// server (Arena LP bonus in lib/arena.ts, practice hints in lib/practice.ts); the text here is what the UI shows.
import type { SubjectArea } from './areas';

export type CompanionTier = 'starter' | 'mastery' | 'legend';

/** How progress toward an unlock is counted; the server updates it in lib/companions.ts. */
export type UnlockRule =
  | { kind: 'starter'; area: SubjectArea } // finish a first practice set in the area (the default companion is also granted at onboarding)
  | { kind: 'master-topic'; area: SubjectArea; topicNumber: number } // master every dot point in a topic
  | { kind: 'streak'; days: number }
  | { kind: 'friends-beaten'; count: number }
  | { kind: 'league-matches'; count: number };

export interface CompanionDef {
  id: string; // also the image name: /assets/comp-<id>.png
  name: string;
  species: string;
  area: SubjectArea | 'all';
  tier: CompanionTier;
  howToEarn: string;
  goal: number;
  unlock: UnlockRule;
  arenaPerk: string;
  learnPerk: string;
  /** Where the "go earn it" button points (app route). */
  goTo: '/practice' | '/learn' | '/home' | '/arena';
}

const starter = (id: string, name: string, species: string, area: SubjectArea, label: string): CompanionDef => ({
  id, name, species, area, tier: 'starter', goal: 1, unlock: { kind: 'starter', area },
  howToEarn: `Finish your first ${label} practice set`,
  arenaPerk: `+20% LP on ${label} ranked wins`, learnPerk: `+1 hint in every ${label} practice set`, goTo: '/practice',
});

export const COMPANIONS: CompanionDef[] = [
  starter('platypus', 'Pip', 'Platypus', 'chemistry', 'Chemistry'),
  starter('koala', 'Kora', 'Koala', 'maths', 'Maths'),
  starter('quokka', 'Quinn', 'Quokka', 'physics', 'Physics'),
  starter('echidna', 'Echo', 'Echidna', 'biology', 'Biology'),
  { id: 'penguin', name: 'Frost', species: 'Little penguin', area: 'chemistry', tier: 'mastery', goal: 3, unlock: { kind: 'master-topic', area: 'chemistry', topicNumber: 1 }, howToEarn: 'Master every dot point in Atomic structure and the periodic table', arenaPerk: 'First Chemistry ranked loss each day costs 0 LP', learnPerk: 'Exam-hard challenge questions in Chemistry', goTo: '/learn' },
  { id: 'wombat', name: 'Dig', species: 'Wombat', area: 'chemistry', tier: 'mastery', goal: 2, unlock: { kind: 'master-topic', area: 'chemistry', topicNumber: 4 }, howToEarn: 'Master every dot point in Energy in reactions', arenaPerk: '+3 LP on every Chemistry ranked win', learnPerk: 'Timed speed-drill mode for any subject', goTo: '/learn' },
  { id: 'dingo', name: 'Dash', species: 'Dingo', area: 'maths', tier: 'mastery', goal: 5, unlock: { kind: 'master-topic', area: 'maths', topicNumber: 1 }, howToEarn: 'Master every dot point in Functions and graphs', arenaPerk: 'First Maths ranked loss each day costs 0 LP', learnPerk: 'Exam-hard challenge questions in Maths', goTo: '/learn' },
  { id: 'possum', name: 'Spark', species: 'Brushtail possum', area: 'physics', tier: 'mastery', goal: 3, unlock: { kind: 'master-topic', area: 'physics', topicNumber: 2 }, howToEarn: 'Master every dot point in Forces, energy and momentum', arenaPerk: 'First Physics ranked loss each day costs 0 LP', learnPerk: 'Exam-hard challenge questions in Physics', goTo: '/learn' },
  { id: 'axolotl', name: 'Lotl', species: 'Axolotl', area: 'biology', tier: 'mastery', goal: 4, unlock: { kind: 'master-topic', area: 'biology', topicNumber: 1 }, howToEarn: 'Master every dot point in Cells', arenaPerk: 'First Biology ranked loss each day costs 0 LP', learnPerk: 'Exam-hard challenge questions in Biology', goTo: '/learn' },
  { id: 'kookaburra', name: 'Sage', species: 'Kookaburra', area: 'all', tier: 'legend', goal: 7, unlock: { kind: 'streak', days: 7 }, howToEarn: 'Study 7 days in a row', arenaPerk: '+5 LP per ranked win while on a 3-win streak', learnPerk: 'One retry per practice set before the answer is shown', goTo: '/home' },
  { id: 'cockatoo', name: 'Cleo', species: 'Cockatoo', area: 'all', tier: 'legend', goal: 5, unlock: { kind: 'friends-beaten', count: 5 }, howToEarn: 'Beat 5 different friends in duels', arenaPerk: 'Double XP from friend duels', learnPerk: 'Build custom quizzes from chosen dot points and send them to friends', goTo: '/arena' },
  { id: 'kangaroo', name: 'Cap', species: 'Kangaroo', area: 'all', tier: 'legend', goal: 10, unlock: { kind: 'league-matches', count: 10 }, howToEarn: 'Play 10 school league matches', arenaPerk: '+20% team points in school league matches', learnPerk: 'Create shared practice sets for your school team', goTo: '/arena' },
];

export const STARTER_IDS = ['platypus', 'koala', 'quokka', 'echidna'] as const;
export const companionImage = (id: string) => `/assets/comp-${id}.png`;
export const companionMotion = (id: string, motion: 'idle' | 'victory') => `/assets/comp-${id}-${motion}.webp`;
/** The companion every new learner starts with. */
export const DEFAULT_COMPANION_ID = 'koala';

/** The AI tutor's name when the carried companion has no name of the learner's own. */
export const DEFAULT_COMPANION_NAME = 'Mina';

/** A learner's name for a companion, or null if it is not allowed. Strict on purpose: the name goes into the AI
 *  system prompt. 1–20 letters, digits, spaces, hyphens and apostrophes; runs of spaces collapse to one, while a
 *  newline or tab inside the name rejects it. */
export function normalizeCompanionName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw.trim().replace(/ +/g, ' ');
  if (name.length < 1 || name.length > 20) return null;
  return /^[\p{L}\p{N} '’-]+$/u.test(name) ? name : null;
}

const AREA_LABEL: Record<SubjectArea, string> = { chemistry: 'Chemistry', maths: 'Maths', physics: 'Physics', biology: 'Biology' };
export const areaLabel = (a: SubjectArea | 'all') => (a === 'all' ? 'All subjects' : AREA_LABEL[a]);

/** What the carried companion does in one Arena match. Pure: the server passes the context it read from the DB. */
export interface ArenaPerk {
  /** Fraction of the win LP added (starters in their own subject: 0.2). */
  lpFraction: number;
  /** Flat LP added to a ranked win. */
  flatLp: number;
  /** This ranked loss costs 0 LP. */
  lossFree: boolean;
  /** XP multiplier for the match (Cleo doubles friend-duel XP). */
  xpMultiplier: number;
  /** Multiplier on the learner's own points in the team total (Cap: 1.2). */
  teamMultiplier: number;
}

export interface ArenaPerkContext {
  area: SubjectArea;
  kind: 'ranked' | 'friend' | 'team';
  /** Consecutive ranked wins in this course before this match. */
  winStreakBefore: number;
  /** Ranked losses in this course earlier today (the learner's day). */
  lossesToday: number;
}

const NO_PERK: ArenaPerk = { lpFraction: 0, flatLp: 0, lossFree: false, xpMultiplier: 1, teamMultiplier: 1 };

export function companionArenaPerk(companionId: string | null | undefined, ctx: ArenaPerkContext): ArenaPerk {
  const c = COMPANIONS.find((x) => x.id === companionId);
  if (!c) return NO_PERK;
  const own = c.area === ctx.area;
  if (ctx.kind === 'friend') return c.id === 'cockatoo' ? { ...NO_PERK, xpMultiplier: 2 } : NO_PERK;
  if (ctx.kind === 'team') return c.id === 'kangaroo' ? { ...NO_PERK, teamMultiplier: 1.2 } : NO_PERK;
  if (c.tier === 'starter') return own ? { ...NO_PERK, lpFraction: 0.2 } : NO_PERK;
  if (c.id === 'wombat') return own ? { ...NO_PERK, flatLp: 3 } : NO_PERK;
  if (c.id === 'kookaburra') return ctx.winStreakBefore >= 2 ? { ...NO_PERK, flatLp: 5 } : NO_PERK;
  if (c.tier === 'mastery') return own && ctx.lossesToday === 0 ? { ...NO_PERK, lossFree: true } : NO_PERK;
  return NO_PERK;
}

/** The line under the queue spinner: "Pip, +20% LP if you win", "Pip, no bonus in Physics", "Pip rides along". */
export function companionArenaLine(companionId: string | null | undefined, area: SubjectArea, kind: 'ranked' | 'friend' | 'team'): string | null {
  const c = COMPANIONS.find((x) => x.id === companionId);
  if (!c) return null;
  const own = c.area === area;
  if (kind === 'friend') return c.id === 'cockatoo' ? `${c.name}, double XP from this duel` : `${c.name} rides along`;
  if (kind === 'team') return c.id === 'kangaroo' ? `${c.name}, +20% team points` : `${c.name} rides along`;
  if (c.tier === 'starter') return own ? `${c.name}, +20% LP if you win` : `${c.name}, no bonus in ${AREA_LABEL[area]}`;
  if (c.id === 'wombat') return own ? `${c.name}, +3 LP if you win` : `${c.name}, no bonus in ${AREA_LABEL[area]}`;
  if (c.id === 'kookaburra') return `${c.name}, +5 LP per win on a 3-win streak`;
  if (c.tier === 'mastery') return own ? `${c.name}, your first ${AREA_LABEL[area]} loss today costs 0 LP` : `${c.name}, no bonus in ${AREA_LABEL[area]}`;
  return `${c.name} rides along`;
}

/** Where a locked companion's "go earn it" button points, and its label (Companions board). */
export const GO_LABEL: Record<CompanionDef['goTo'], string> = { '/practice': 'Start a practice set', '/learn': 'Open mastery', '/home': 'Keep your streak', '/arena': 'Go to the Arena' };

/** Every unlocked companion adds this many percent to XP earned (12 companions: +24%). */
export const XP_BOOST_PER_COMPANION = 2;

/** The XP boost in percent for `unlockedCount` companions. */
export const xpBoostPercent = (unlockedCount: number) => XP_BOOST_PER_COMPANION * Math.max(0, Math.floor(unlockedCount));

/** XP actually granted for a `base` award with `unlockedCount` companions unlocked: rounded up. Integer maths, so
 *  50 XP with 12 companions is exactly 62, not 63 from a float error. Applied once, in the server's XP grant. */
export const xpWithBoost = (base: number, unlockedCount: number) => (base <= 0 ? base : Math.ceil((base * (100 + xpBoostPercent(unlockedCount))) / 100));

/** Mina wears the carried companion; with none carried, the default companion. */
export const minaLook = (equippedCompanionId: string | null | undefined) => (equippedCompanionId && COMPANIONS.some((c) => c.id === equippedCompanionId) ? equippedCompanionId : DEFAULT_COMPANION_ID);

/** How Mina's AI answers are phrased; the rule-based answers do not change. */
export const TUTOR_STYLES = ['coach', 'socratic', 'direct'] as const;
export type TutorStyle = (typeof TUTOR_STYLES)[number];
export const isTutorStyle = (s: unknown): s is TutorStyle => typeof s === 'string' && (TUTOR_STYLES as readonly string[]).includes(s);
