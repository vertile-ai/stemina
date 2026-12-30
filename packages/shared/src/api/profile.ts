// Workstream A: profile, onboarding, home dashboard, quests, tutoring. Request and response bodies of /api/*.
import type { SubjectArea } from '../areas';
import type { Tier } from '../arena';
import type { TutorStyle } from '../companions';
import type { LevelInfo, SkinRule } from '../progress';

/** Newest first. Play and the public preview feature the same release. */
const SKIN_RELEASES = [
  { id: 'christmas', name: 'Aussie Christmas', rule: { days: 3, minutes: 10, from: '2026-12-23', lastDay: '2027-01-04' } },
  { id: 'island', name: 'Sunrail Island', rule: { days: 3, minutes: 5, consecutive: true } },
] as const satisfies { id: string; name: string; rule: SkinRule }[];

/** 'Study 10 min a day on any 3 days, 23 Dec to 4 Jan' */
export function skinRuleText({ days, minutes, consecutive, from, lastDay }: SkinRule) {
  const date = (day: string) => new Date(day).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return `Study ${minutes} min a day ${consecutive ? `for ${days} days in a row` : `on any ${days} days`}${from && lastDay ? `, ${date(from)} to ${date(lastDay)}` : ''}`;
}

/** A seasonal skin can no longer be earned after its last day. */
export const skinEnded = (rule: SkinRule, now = new Date()) => !!rule.lastDay && now.toLocaleDateString('en-CA') > rule.lastDay;

/** The two starter choices use the Classic skin with the corresponding profile theme. */
const STARTER_MODES = [
  { id: 'dark', name: 'Dark Mode' },
  { id: 'light', name: 'Light Mode' },
] as const;

export function skinCatalog(christmasSkin = false) {
  const releases = SKIN_RELEASES.filter(s => s.id !== 'christmas' || christmasSkin);
  // Stop promoting a seasonal skin when it ends. Learners who earned it keep it.
  const latest = releases.find(s => !skinEnded(s.rule)) ?? releases[0];
  return { releases, latest, choices: [...STARTER_MODES, ...releases] };
}

export type ReleaseSkin = (typeof SKIN_RELEASES)[number]['id'];
export type Skin = 'classic' | ReleaseSkin;

export interface ProfileView {
  handle: string;
  friendCode: string;
  region: 'au' | 'intl' | null;
  /** 'Year 12', from the school year */
  courseLabel: string | null;
  /** The four area courses (AREA_COURSE_IDS) for everyone. */
  courseIds: string[];
  state: string | null;
  schoolId: string | null;
  schoolName: string | null;
  schoolDirectoryId: number | null;
  schoolYear: number | null;
  /** Subjects the learner picked at onboarding. */
  interestAreas: SubjectArea[];
  /** Coarse topics picked at onboarding ('mathematics/calculus', 'physics/motion'). */
  interestTopicIds: string[];
  /** Senior subjects (SENIOR_SUBJECTS ids, the state's system), Years 11–12 only. */
  seniorSubjectIds: string[];
  equippedCompanionId: string | null;
  /** The AI tutor's name: the carried companion's custom name, else DEFAULT_COMPANION_NAME. */
  companionName: string;
  /** How Mina's AI answers are phrased. */
  tutorStyle: TutorStyle;
  /** Lifetime earned XP (levels, leaderboards). */
  xp: number;
  /** Reputation (REP) available for Mina answers. */
  repBalance: number;
  level: LevelInfo;
  streakDays: number;
  studiedToday: boolean;
  theme: 'dark' | 'light' | 'system';
  skin: Skin;
  /** Days earned toward each release skin (SkinRule). */
  skinDays: Record<ReleaseSkin, number>;
  onboarded: boolean;
}

/** GET /api/me */
export interface Me {
  flags: { floatingCompanion: boolean; christmasSkin: boolean };
  user: { id: string; name: string; email: string | null };
  org: { id: string; name: string };
  role: { key: string; name: string; permissions: string[] };
  /** Product-scoped Vertile hosted page for managing verified sign-in emails. */
  accountEmailsUrl?: string;
  profile: ProfileView;
}

/** DELETE /api/account closes the learner's account. Support can bring it back for this many days; then a daily job
 *  (apps/server/src/lib/erase-accounts.ts) erases it for good. The privacy policy states the same number. */
export const ACCOUNT_ERASE_DAYS = 30;
/** While the account is closed, every signed-in request and every new sign-in answers 403 with this code and message. */
export const ACCOUNT_DELETED = 'ACCOUNT_DELETED';
export const ACCOUNT_DELETED_MESSAGE = `This account was deleted. To get it back, email hello@stemina.com.au within ${ACCOUNT_ERASE_DAYS} days of deleting it.`;

/** GET /api/email-reminders and PUT { on }: reminder emails to the person's current contact address (none: email null). */
export interface EmailReminders {
  on: boolean;
  email: string | null;
}

/** GET /api/catalog (public) returns CourseSummary[]: the four area courses, in catalogue order. */
export interface CourseSummary {
  id: string;
  name: string;
  shortName: string;
  area: SubjectArea;
  icon: string;
  /** True once the course's content is loaded. */
  available: boolean;
}

/** POST /api/onboarding */
export interface OnboardingInput {
  schoolName: string;
  schoolDirectoryId?: number;
  /** 7 to 12. */
  schoolYear: number;
  /** Optional. Subjects do not limit what a learner can study; they only shape suggestions and progress. */
  interestAreas?: SubjectArea[];
  /** Optional coarse topics (InterestTopic ids), each in a picked area. */
  interestTopicIds?: string[];
  /** Optional senior subjects (SENIOR_SUBJECTS ids) of the school's state system; kept only for Years 11–12. */
  seniorSubjectIds?: string[];
  timeZone?: string;
}

export interface SchoolResult {
  id: number;
  name: string;
  suburb: string | null;
  region: string;
  country: string;
}

/** GET /api/onboarding/topics: coarse topics a learner can say they like. Maths uses its strands ('Calculus'),
 * science its catalogue topics ('Motion'). */
export interface InterestTopic {
  id: string; // 'mathematics/calculus', 'physics/motion'
  name: string;
  area: SubjectArea;
}

/** GET /api/home/suggestions: chips under the Home composer; clicking one sends `prompt` to Mina. */
export interface HomeSuggestion {
  label: string;
  prompt: string;
  area: SubjectArea | null;
  /** A recommended concept's chip: the icon of why it is recommended (RECOMMEND_ICON). Others show the area icon. */
  icon?: string;
}

/** The icon of each recommendation reason (server lib/recommend/score.ts ConceptReason), shown on Mina's chips and on
 * the practice set's reason line; 'due-wrong-answer' is a question reason, used only there. */
export const RECOMMEND_ICON = {
  due: 'history',
  'recent-errors': 'replay',
  'tutor-marks': 'edit_note',
  exam: 'event',
  calendar: 'school',
  interest: 'favorite',
  gap: 'trending_up',
  'due-wrong-answer': 'refresh',
} as const;
export interface HomeSuggestions {
  suggestions: HomeSuggestion[];
}

/** PATCH /api/profile */
export interface ProfilePatch {
  theme?: 'dark' | 'light' | 'system';
  skin?: Skin;
  handle?: string;
  name?: string;
  state?: string;
  /** IANA zone the streak day is counted in ('Australia/Adelaide'). */
  timeZone?: string;
  tutorStyle?: TutorStyle;
  /** Senior subjects (SENIOR_SUBJECTS ids) of the learner's state system. */
  seniorSubjectIds?: string[];
}

/** GET /api/profile/badges. Completed activities by course and earned Arena season badges. */
export interface ProfileBadges {
  activities: Record<string, number>;
  seasons: { number: number; tier: Tier }[];
}

/** POST /api/quests/:key/claim */
export interface QuestClaimResult {
  xp: number;
  level: LevelInfo;
}

export interface QuestView {
  key: string;
  label: string;
  period: 'day' | 'week';
  progress: number;
  goal: number;
  xp: number;
  done: boolean;
  claimed: boolean;
}

/** GET /api/home: everything the dashboard board shows. */
export interface HomeSummary {
  name: string;
  courseLabel: string | null;
  streakDays: number;
  level: LevelInfo;
  /** Reputation (REP) available for Mina answers. */
  repBalance: number;
  /** The recommended next lesson ("Next step, Chemistry, 14 min"), from the top recommended concept; `reason` is the
   * recommendation's one-line reason ("Due for review"). */
  next: { lessonId: string; conceptId: string; title: string; courseName: string; area: SubjectArea; minutes: number; xp: number; reason: string;
    /** Due for review or recently missed: practice comes first, the lesson second. */ repair: boolean } | null;
  /** The most recent unfinished lesson. */
  continue: { lessonId: string; title: string; percent: number; minutesLeft: number } | null;
  /** Lowest-scoring started concepts ("Fix these first"). */
  weak: { conceptId: string; name: string; score: number; area: SubjectArea; courseId: string }[];
  /** Mastery per enrolled course, in the learner's order. `available` is false while a course has no content yet. */
  courses: { courseId: string; name: string; area: SubjectArea; score: number | null; available: boolean }[];
  week: { minutes: number; questions: number; conceptsUp: number; arenaWins: number; arenaLosses: number; days: { day: string; minutes: number }[] };
  quests: QuestView[];
  companion: { id: string; name: string; perk: string } | null;
}

/** POST /api/tutoring/requests */
export interface TutoringRequestInput {
  courseIds: string[];
  times: string[];
  email: string;
  parentEmail?: string;
  notes?: string;
  shareMastery: boolean;
}

export type TutoringStatus = 'new' | 'contacted' | 'matched' | 'closed';

/** A sent request as its learner sees it (GET /api/tutoring/requests/mine). */
export interface TutoringRequestMine {
  id: string;
  courseNames: string[];
  times: string[];
  status: TutoringStatus;
  createdAt: string;
}

/** A request in the staff list (GET /api/tutoring/requests, needs tutoring.manage). */
export interface TutoringRequestView {
  tutor: 'me' | 'other' | null;
  id: string;
  learner: { name: string; handle: string; courseLabel: string | null };
  courses: { id: string; name: string; score: number | null }[];
  times: string[];
  email: string;
  parentEmail: string | null;
  notes: string | null;
  shareMastery: boolean;
  /** Weakest started concepts, only when the learner shared their mastery map. */
  weak: { name: string; score: number }[];
  status: TutoringStatus;
  createdAt: string;
}

/** The times the Tutoring board offers. */
export const TUTORING_TIMES = ['Weekday afternoons', 'Weekday evenings', 'Saturday', 'Sunday'] as const;

/** POST /api/classes/link: the one-time code from Classes' "Practise on Play" (Play's /link/classes#code=…). */
export interface ClassesLinkInput {
  code: string;
}

export interface ClassesLinkResult {
  linked: true;
}
