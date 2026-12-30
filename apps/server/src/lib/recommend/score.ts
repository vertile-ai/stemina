// Concept and question scoring (docs/recommender-plan.md section 5). Pure, unit-tested in
// apps/server/test/recommend-score.test.ts. Every score carries `reason`: its largest term, so each pick is explainable.
// Forgetting and recent misses do not enter the score: they make a concept a repair candidate (repairOf), which takes
// one slot ahead of the forward ranking (repairFirst).
import { daysToExam } from '@app/shared';
import { interestIdsOfTopic } from '../interests';
import { type Learner, type Placement, calendarFit, conceptCode } from './calendar-fit';
import type { TutorMark, TutorSignals } from './classes';

export const DAY = 86_400_000;

/** Hand-set weights of the forward ranking. w_rec is the "practised in the last day" penalty. */
export const WEIGHTS = { cal: 0.3, gap: 0.25, exam: 0.1, int: 0.05, rec: 0.2 } as const;

/** Exam pressure 0–1: rises linearly over the last six weeks before the exam, 0 when there is none or it is past. */
export const examPressure = (days: number | null) => (days == null || days > 42 ? 0 : 1 - Math.max(0, days) / 42);

export interface ConceptInput {
  /** calendarFit 0–1, or null when the school year is unknown (the calendar term is left out). */
  fit: number | null;
  /** Mean predicted P(correct) over the concept's questions. */
  pBar: number;
  /** The learner has evidence on the concept (a mastery score or an answer). */
  started: boolean;
  /** In the learner's exam scope, and days to that exam (null: none). */
  examScope: boolean;
  daysToExam: number | null;
  /** 1 for a topic the learner said they like, 0 otherwise. */
  interest: number;
  practisedInLastDay: boolean;
}

/** Calendar fit of a concept placed by the Classes tutor (classes.ts); syllabus fits are 1.0 current, 0.6 earlier this
 * year, 0.4 next (calendar-fit.ts). */
const TUTOR_FIT = { current: 1.3, 'earlier-this-year': 0.7, next: 0.6 } as const;
/** In an area where the tutor placed concepts, the syllabus fit of the others is scaled by this: the tutor's real
 * sequence replaces the syllabus estimate in that subject, so a tutor 'next' (0.6) outranks a syllabus 'current'
 * (1.0 × 0.5). */
const UNTAUGHT_IN_TUTOR_AREA = 0.5;

export type ConceptReason = 'calendar' | 'gap' | 'due' | 'recent-errors' | 'tutor-marks' | 'exam' | 'interest';

/**
 * conceptScore, the forward ranking. Near the exam w_cal falls by up to half as examPressure rises. The gap term is
 * 1 − P̄ only on concepts the learner has started; unstarted ones get a flat 0.5, so the hardest unstarted concepts do
 * not rise to the top (ties then fall to teaching order, rankConcepts). Its reason is never 'due' or 'recent-errors'.
 */
export function conceptScore(c: ConceptInput): { score: number; reason: ConceptReason } {
  const pressure = examPressure(c.daysToExam);
  const terms: [ConceptReason, number][] = [
    ...(c.fit == null ? [] : [['calendar', WEIGHTS.cal * (1 - 0.5 * pressure) * c.fit] as [ConceptReason, number]]),
    ['gap', WEIGHTS.gap * (c.started ? 1 - c.pBar : 0.5)],
    ['exam', WEIGHTS.exam * (c.examScope ? pressure : 0)],
    ['interest', WEIGHTS.int * c.interest],
  ];
  const score = terms.reduce((a, [, v]) => a + v, 0) - (c.practisedInLastDay ? WEIGHTS.rec : 0);
  return { score, reason: terms.reduce((a, b) => (b[1] > a[1] ? b : a))[0] };
}

export type Repair = { reason: 'recent-errors'; wrong: number } | ({ reason: 'tutor-marks' } & TutorMark) | { reason: 'due'; overdueDays: number };

/**
 * Whether a concept needs repair now: 2 or more wrong answers on it in the last 14 days with its latest answer still
 * wrong ('recent-errors'), a Classes tutor mark under 60% in the last 6 weeks ('tutor-marks', classes.ts), or its FSRS
 * card due (now ≥ card.due) on a concept mastered once ('due'). Null otherwise.
 */
export function repairOf(c: { wrong14: number; latestWrong: boolean; masteredOnce: boolean; due: Date | null; tutorMark?: TutorMark }, now: Date): Repair | null {
  if (c.wrong14 >= 2 && c.latestWrong) return { reason: 'recent-errors', wrong: c.wrong14 };
  if (c.tutorMark) return { reason: 'tutor-marks', ...c.tutorMark };
  if (c.masteredOnce && c.due && now.getTime() >= c.due.getTime()) return { reason: 'due', overdueDays: (now.getTime() - c.due.getTime()) / DAY };
  return null;
}

/** Repair urgency, most urgent first: recent errors by wrong count, then tutor marks (lowest share first), then due
 * concepts by days overdue. */
const urgency = (r: Repair) => (r.reason === 'recent-errors' ? 1e6 + r.wrong : r.reason === 'tutor-marks' ? 1e5 + 1 - r.mark / r.total : r.overdueDays);

/** The most urgent repair candidate of a ranking (ties: the better forward rank), or null. */
export function bestRepair<T extends { repair: Repair | null }>(ranked: T[]): T | null {
  let best: T | null = null;
  for (const r of ranked) if (r.repair && (!best || urgency(r.repair) > urgency(best.repair!))) best = r;
  return best;
}

/** What the surfaces show (Dashboard next step, map top 3, Mina chips): the best repair candidate first, with its
 * repair reason, then the forward ranking without it. */
export function repairFirst<T extends { repair: Repair | null; reason: ConceptReason }>(ranked: T[]): T[] {
  const best = bestRepair(ranked);
  return best ? [{ ...best, reason: best.repair!.reason }, ...ranked.filter((r) => r !== best)] : ranked;
}

/** Prerequisite gate: every earlier concept of the topic at mastery ≥ 40, unless the concept is in the current unit. */
export const passesGate = (prerequisiteScores: (number | null)[], inCurrentUnit: boolean) =>
  inCurrentUnit || prerequisiteScores.every((s) => s != null && s >= 40);

/** Target P(correct): 0.70; 0.80 after two misses in a row; 0.50 in challenge mode. */
export const targetFor = (o: { challenge?: boolean; lastTwoWrong?: boolean }) => (o.challenge ? 0.5 : o.lastTwoWrong ? 0.8 : 0.7);

/** Mina's "harder one": 0.15 below the previous question's P(correct) (capped at 0.70), never under 0.20; 0.50 with no
 * previous P. Each "harder one" in a row steps down again. */
export const harderTarget = (previousP: number | undefined) => (previousP == null ? targetFor({ challenge: true }) : Math.max(0.2, Math.min(previousP, 0.7) - 0.15));

export interface QuestionInput {
  p: number;
  target: number;
  dueWrong: boolean;
  seenInLast3Days: boolean;
  newKind: boolean;
}

export type QuestionReason = 'due-wrong-answer' | 'new-kind' | 'difficulty-fit' | 'seen-recently';

/**
 * questionScore = −|P − target| + 0.3·[due wrong answer] − 0.5·[seen in last 3 days] + 0.1·[kind not used this session].
 * A due wrong answer is never penalised for being seen recently: it is due because it was seen.
 */
export function questionScore(q: QuestionInput): { score: number; reason: QuestionReason } {
  const terms: [QuestionReason, number][] = [
    ['difficulty-fit', -Math.abs(q.p - q.target)],
    ['due-wrong-answer', q.dueWrong ? 0.3 : 0],
    ['seen-recently', q.seenInLast3Days && !q.dueWrong ? -0.5 : 0],
    ['new-kind', q.newKind ? 0.1 : 0],
  ];
  const score = terms.reduce((a, [, v]) => a + v, 0);
  const positive = terms.filter(([, v]) => v > 0);
  return { score, reason: positive.length ? positive.reduce((a, b) => (b[1] > a[1] ? b : a))[0] : 'difficulty-fit' };
}

/** Days until a wrongly answered question comes back: after the miss, then after each right answer on or after due. */
export const RETEST_DAYS = [1, 3, 7];

/**
 * When a wrongly answered question is due again, from the learner's answers to it (oldest first). A wrong answer makes
 * it due 1 day later; a right answer on or after the due time moves it on to 3, then 7 days later, then closes it. Any
 * wrong answer starts again at 1 day; right answers before it is due do not count. Null when nothing is open.
 */
export function wrongDueAt(history: { correct: boolean; at: Date }[]): Date | null {
  let due: Date | null = null;
  let stage = 0;
  for (const a of history) {
    if (!a.correct) {
      stage = 0;
      due = new Date(a.at.getTime() + RETEST_DAYS[0] * DAY);
    } else if (due && a.at.getTime() >= due.getTime()) {
      stage++;
      due = stage < RETEST_DAYS.length ? new Date(a.at.getTime() + RETEST_DAYS[stage] * DAY) : null;
    }
  }
  return due;
}

export interface Candidate {
  id: string;
  conceptId: string;
  kind: string;
  p: number;
  dueWrong: boolean;
  seenInLast3Days: boolean;
}

export interface Pick extends Candidate {
  score: number;
  reason: string;
}

/**
 * Up to `n` questions by questionScore, one at a time so "kind not used this session" sees the earlier picks. Skips
 * `taken` ids (and adds the picks to it); `perConcept` caps the picks per concept across the set (`counts`). Ties are
 * broken at random so repeated sets differ.
 */
export function pickByScore(
  pool: Candidate[],
  n: number,
  o: { target: number; taken: Set<string>; kinds: Set<string>; perConcept?: number; counts?: Map<string, number> },
  rand = Math.random,
): Pick[] {
  const out: Pick[] = [];
  while (out.length < n) {
    let best: Pick | null = null;
    let bestRank = -Infinity;
    for (const c of pool) {
      if (o.taken.has(c.id)) continue;
      if (o.perConcept != null && (o.counts?.get(c.conceptId) ?? 0) >= o.perConcept) continue;
      const s = questionScore({ p: c.p, target: o.target, dueWrong: c.dueWrong, seenInLast3Days: c.seenInLast3Days, newKind: !o.kinds.has(c.kind) });
      const rank = s.score + rand() * 0.02;
      if (rank > bestRank) [best, bestRank] = [{ ...c, ...s }, rank];
    }
    if (!best) break;
    out.push(best);
    o.taken.add(best.id);
    o.kinds.add(best.kind);
    o.counts?.set(best.conceptId, (o.counts.get(best.conceptId) ?? 0) + 1);
  }
  return out;
}

/**
 * The forward ranking of a course for a learner, best first, with each concept's reason and repair candidacy
 * (repairOf). `cs` is in teaching order (concepts.sort_order: topic order, then the topic's concepts), which breaks
 * ties. Concepts with no question in `pool` are left out; gated concepts (passesGate) come after every open one.
 * `history` is oldest first and needs at least the last 14 days; `attempted` (concepts ever answered) defaults to the
 * concepts in `history`. `l.tutor` (classes.ts): a concept the Classes tutor taught or has coming up takes that relation
 * in place of its syllabus placement (it is the learner's real teaching sequence), with TUTOR_FIT; in an area (course)
 * with any tutor relation, the other concepts' syllabus fit is halved; tutor marks make a concept a repair candidate.
 */
export function rankConcepts(
  l: Learner & { interestTopicIds: string[]; tutor?: TutorSignals },
  cs: { id: string; topicId: string }[],
  mastery: Map<string, number>,
  pool: Candidate[],
  history: { questionId: string; correct: boolean; at: Date }[],
  conceptOf: Map<string, string>,
  now: Date,
  placements?: Record<string, Placement[]>,
  reviews?: Map<string, { due: Date | null; mastered: boolean }>,
  attempted?: Set<string>,
) {
  const wrong14 = history.filter((a) => !a.correct && now.getTime() - a.at.getTime() < 14 * DAY);
  const lastDay = new Set(history.filter((a) => now.getTime() - a.at.getTime() < DAY).map((a) => conceptOf.get(a.questionId)));
  const answered: Set<string | undefined> = attempted ?? new Set(history.map((a) => conceptOf.get(a.questionId)));
  const latestCorrect = new Map(history.map((a) => [conceptOf.get(a.questionId), a.correct]));
  const practised = new Set(pool.map((q) => q.conceptId));
  const areaOf = (id: string) => id.split('/')[0];
  const tutorAreas = new Set([...(l.tutor?.relation.keys() ?? [])].map(areaOf));
  const ranked = [];
  for (const [order, c] of cs.entries()) {
    const qs = pool.filter((q) => q.conceptId === c.id);
    if (!qs.length) continue;
    const m = mastery.get(c.id) ?? null;
    const placed = calendarFit(l, c.topicId, conceptCode(c.id), now, m, placements);
    const taught = l.tutor?.relation.get(c.id);
    const cal = taught
      ? { ...placed, relation: taught, fit: TUTOR_FIT[taught] }
      : placed.fit != null && tutorAreas.has(areaOf(c.id))
        ? { ...placed, fit: placed.fit * UNTAUGHT_IN_TUTOR_AREA }
        : placed;
    // Earlier concepts of the same topic that have questions in the pool (others cannot be mastered here).
    const prerequisites = cs.slice(0, order).filter((x) => x.topicId === c.topicId && practised.has(x.id)).map((x) => mastery.get(x.id) ?? null);
    const days = l.state ? cal.examSubjects.map((s) => daysToExam(l.state!, s, now)).filter((d): d is number => d != null) : [];
    const review = reviews?.get(c.id);
    // Distinct questions missed, so a question answered wrong many times counts once ("You missed 2 of these").
    const wrong = new Set(wrong14.filter((a) => conceptOf.get(a.questionId) === c.id).map((a) => a.questionId)).size;
    const nearestExam = days.length ? Math.min(...days) : null;
    const s = conceptScore({
      fit: cal.fit,
      pBar: qs.reduce((a, q) => a + q.p, 0) / qs.length,
      started: m != null || answered.has(c.id),
      examScope: days.length > 0,
      daysToExam: nearestExam,
      interest: interestIdsOfTopic(c.topicId).some((id) => l.interestTopicIds.includes(id)) ? 1 : 0,
      practisedInLastDay: lastDay.has(c.id),
    });
    const repair = repairOf({ wrong14: wrong, latestWrong: latestCorrect.get(c.id) === false, masteredOnce: review?.mastered ?? false, due: review?.due ?? null, tutorMark: l.tutor?.marks.get(c.id) }, now);
    ranked.push({ id: c.id, order, relation: cal.relation, tutor: !!taught, started: m != null || answered.has(c.id), wrong, daysToExam: nearestExam, ...s, repair, gate: passesGate(prerequisites, cal.relation === 'current') });
  }
  ranked.sort((a, b) => b.score - a.score || a.order - b.order);
  // ALEKS's outer fringe: open concepts first, then gated ones, each best-scored first.
  return [...ranked.filter((c) => c.gate), ...ranked.filter((c) => !c.gate)];
}

/** `tutor`: the relation comes from the Classes tutor (classes.ts); `repair` carries the tutor's mark for 'tutor-marks'. */
type ReasonInput = { reason: ConceptReason; relation: string; started: boolean; wrong: number; daysToExam: number | null; tutor?: boolean; repair?: Repair | null };

const markOf = (r: Repair | null | undefined) => (r?.reason === 'tutor-marks' ? `${+r.mark.toFixed(1)}/${+r.total.toFixed(1)}` : '');

/**
 * The learner-facing line for a recommended concept (Dashboard next step, map badge, Mina chips): short, plain, no
 * jargon. `wrong`: wrong answers on it in the last 14 days; `daysToExam`: to the nearest exam it is in scope for.
 */
export function reasonText(c: ReasonInput): string {
  switch (c.reason) {
    case 'due':
      return 'Due for review';
    case 'recent-errors':
      return c.wrong === 1 ? 'You missed one of these recently' : `You missed ${c.wrong} of these recently`;
    case 'tutor-marks':
      return `Your tutor marked this ${markOf(c.repair)}`;
    case 'exam': {
      const d = c.daysToExam ?? 0;
      return d <= 0 ? 'Exam today' : d === 1 ? 'Exam tomorrow' : d < 14 ? `Exam in ${d} days` : `Exam in ${Math.round(d / 7)} weeks`;
    }
    case 'calendar':
      if (c.tutor) return c.relation === 'current' ? 'Your tutor covered this recently' : c.relation === 'earlier-this-year' ? 'Your tutor covered this earlier' : 'Coming up with your tutor';
      return c.relation === 'current'
        ? 'Your class is likely on this now'
        : c.relation === 'earlier-this-year'
          ? 'Your class has likely covered this'
          : c.relation === 'next'
            ? 'Coming up in class soon'
            : 'From an earlier year, worth a refresh';
    case 'interest':
      return 'A topic you said you like';
    case 'gap':
      return c.started ? "You're still building this one" : 'Next on your map';
  }
}

/** The same reason in the learner's own voice, for the prompt a Mina chip sends ("It's due for review"). */
export function askText(c: ReasonInput): string {
  switch (c.reason) {
    case 'due':
      return "It's due for review";
    case 'recent-errors':
      return c.wrong === 1 ? 'I missed one of these recently' : `I missed ${c.wrong} of these recently`;
    case 'tutor-marks':
      return `My tutor marked it ${markOf(c.repair)}`;
    case 'exam':
      return `My exam is ${reasonText(c).slice('Exam '.length)}`;
    case 'calendar':
      if (c.tutor) return c.relation === 'current' ? 'My tutor covered it recently' : c.relation === 'earlier-this-year' ? 'My tutor covered it earlier' : "It's coming up with my tutor";
      return c.relation === 'current'
        ? 'My class is likely on it now'
        : c.relation === 'earlier-this-year'
          ? 'My class has likely covered it'
          : c.relation === 'next'
            ? "It's coming up in class soon"
            : "It's from an earlier year and I want a refresh";
    case 'interest':
      return 'I like this topic';
    case 'gap':
      return c.started ? "I'm still building it" : "It's next on my map";
  }
}
