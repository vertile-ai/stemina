// Workstream C: practice sets, marking, hints, Mina asides.
import type { AttemptResponse, Figure, QuestionKind, StepResult } from '../content';
import type { SubjectArea } from '../areas';

/** A question as the learner sees it: no answer, no marking scheme. */
export interface QuestionView {
  id: string;
  kind: QuestionKind;
  courseName: string;
  area: SubjectArea;
  conceptId: string;
  conceptName: string;
  difficulty: number;
  marks: number;
  stem: string;
  /** Answer tiles: MCQ options, or a numeric question's options (then the tiles are the input). */
  options?: string[];
  unit?: string;
  /** Significant figures the final answer should have, when the question asks for them. */
  sigFigs?: number;
  /** A figure under the stem (graph, field or circuit diagram). */
  figure?: Figure;
  /** "Select the correct sketch": one figure per option, in option order. */
  optionFigures?: Figure[];
  /** Label questions: the terms to choose from, and how many markers the figure has. */
  terms?: string[];
  markers?: number;
  hintsAvailable: number;
}

/** POST /api/practice/sessions */
export interface StartPracticeInput {
  courseId: string;
  conceptId?: string;
  /** adaptive = "Fix weak spots first" (a mix of the lowest concepts); concept = one concept; review = questions you got
   *  wrong before; challenge = questions the learner is predicted to get right about half the time (target P 0.5). */
  mode: 'adaptive' | 'concept' | 'review' | 'challenge';
  size?: number;
  /** An exact set, in order (e.g. "Retry mistakes" from a summary). Ids outside the course are ignored; at most 10. */
  questionIds?: string[];
}

/** One answered question of the set, in order. */
export interface PracticeAnswered {
  questionId: string;
  correct: boolean;
  marksAwarded: number;
  marksTotal: number;
  /** The learner's thumbs up or down on this question, if any. */
  vote: QuestionVote | null;
}

export interface PracticeSessionView {
  id: string;
  courseId: string;
  courseName: string;
  mode: StartPracticeInput['mode'];
  index: number; // 0-based question being answered (= answered.length while the current question is open)
  total: number;
  question: QuestionView | null; // null once every question is answered
  /** Why the recommender picked the current question, in the learner's words ("Due for review"), with the reason's
   *  RECOMMEND_ICON when it has one; null when it was picked at the learner's level with no special reason. */
  reason: { text: string; icon?: string } | null;
  /** Hints left in this set (2, +1 from a starter companion in its own subject). */
  hintsLeft: number;
  /** Hints already shown for the current question, in order. */
  hints: string[];
  answered: PracticeAnswered[];
  /** Mina's opening line for the current question: the latest diagnosis on this concept, or '' when there is none. */
  mina: MinaAsideReply;
  completed: boolean;
  summary: PracticeSummary | null;
}

/** POST /api/practice/sessions/:id/hint */
export interface HintResult {
  hint: string;
  hints: string[];
  hintsLeft: number;
}

/** POST /api/practice/sessions/:id/answer */
export interface AnswerInput {
  questionId: string;
  response: AttemptResponse;
  timeMs?: number;
}

export interface MarkResult {
  correct: boolean;
  marksAwarded: number;
  marksTotal: number;
  steps: StepResult[];
  /** One-line feedback ("You converted to concentration first — the step you missed last time."). */
  feedback: string;
  /** Extra notes from marking: unit or significant-figure deductions. */
  notes: string[];
  correctAnswer: string;
  /** The option index that was right, for MCQ-style tiles. */
  correctIndex: number | null;
  /** Label questions: the right term index for each marker, in marker order. */
  correctLabels?: number[];
  solution: string;
  concept: { id: string; name: string };
  xp: number;
  /** Mina's line and chips now that the answer is in ("Why is B wrong?", "Harder one"). */
  mina: MinaAsideReply;
  /** The learner's earlier thumbs up or down on this question (from another set), if any. */
  vote: QuestionVote | null;
}

/** Thumbs up or down on a question once its answer is shown (Play and Classes, table question_feedback). */
export type QuestionVote = 'up' | 'down';

/** Why a question got a thumbs down. Classes (plain JS) keeps a copy in apps/classes-server and apps/classes-web. */
export const QUESTION_FEEDBACK_REASONS = [
  { code: 'wrong_answer', label: 'The answer or marking is wrong' },
  { code: 'unclear', label: 'The question is unclear' },
  { code: 'bad_solution', label: "The solution doesn't help" },
  { code: 'display', label: 'Something displays wrong (maths, image, typo)' },
  { code: 'difficulty', label: 'Too hard or too easy for this level' },
  { code: 'other', label: 'Something else' },
] as const;
export type QuestionFeedbackReason = (typeof QUESTION_FEEDBACK_REASONS)[number]['code'];
export const QUESTION_FEEDBACK_COMMENT_MAX = 1000;

/** POST /api/practice/feedback: allowed once the learner has answered the question. Reasons and comment are for a
 *  down vote; an up vote clears them. */
export interface QuestionFeedbackInput {
  questionId: string;
  vote: QuestionVote;
  reasons?: QuestionFeedbackReason[];
  comment?: string;
  sessionId?: string;
}
export interface QuestionFeedbackResult {
  questionId: string;
  vote: QuestionVote;
}

/** POST /api/practice/sessions/:id/finish (also in PracticeSessionView once completed). */
export interface PracticeSummary {
  correct: number;
  total: number;
  marksAwarded: number;
  marksTotal: number;
  xp: number;
  /** Mastery change per concept practised, first score → last score. */
  concepts: { id: string; name: string; before: number | null; after: number }[];
  /** What to work on next, from this set's mistakes (null when there were none). */
  diagnosis: string | null;
  /** A starter companion unlocked by finishing a first set in its subject. */
  companionUnlocked: string | null;
}

/** GET /api/practice: what the launcher shows. */
export interface PracticeHome {
  stamina: import('./arena').StaminaView;
  courses: {
    id: string;
    name: string;
    shortName: string;
    area: SubjectArea;
    questions: number;
    concepts: { id: string; code: string; name: string; score: number | null; questions: number; trend: number }[];
  }[];
  /** Lowest started concepts across the learner's courses (weak spots first). */
  weak: { conceptId: string; courseId: string; name: string; score: number; area: SubjectArea; note: string | null }[];
  recent: { id: string; courseName: string; area: SubjectArea; title: string; correct: number; total: number; xp: number; completedAt: string | null }[];
  hintsPerSet: number;
}

/** Where a wrong answer was given: a practice set, a ranked or friendly Arena match, or an Ask Mina bank question. */
export type MistakeSource = 'practice' | 'arena' | 'mina';

/** One question the learner got wrong (GET /api/practice/mistakes), newest mistake first. */
export interface MistakeEntry {
  /** The question as practice shows it (stem, options, figures). */
  question: QuestionView;
  course: { id: string; name: string };
  topic: { id: string; name: string };
  /** The topic's stage in the learner's curriculum order (packages/content/orders.ts): 'Year 11', 'Year 12', 'Beyond
   *  the syllabus' (IB 'Standard level', 'Higher level'); null when the order does not list the topic. */
  stage: string | null;
  concept: { id: string; name: string };
  /** The answer as the practice reveal shows it (MarkResult): "B. 2.1 M⁻²", or the model answer for worked questions. */
  correctAnswer: string;
  correctIndex: number | null;
  correctLabels?: number[];
  /** The worked solution; '' for Arena questions, which are never explained (practice never shows them either). */
  solution: string;
  lastWrongAt: string;
  wrongCount: number;
  sources: MistakeSource[];
  /** The option picked the last time it was wrong; null when it was not a tile question or the Arena round timed out. */
  lastChoice: number | null;
  /** The last wrong answer as typed, for numeric answers without tiles (practice, Ask Mina); null otherwise. */
  lastAnswer: string | null;
  /** A correct answer to the same question came after the last mistake. */
  resolved: boolean;
}

/** GET /api/practice/mistakes: `total` counts every question with a mistake; `items` holds the latest 200. */
export interface MistakesView {
  total: number;
  items: MistakeEntry[];
}

/** POST /api/mina/aside */
export interface MinaAsideInput {
  text: string;
  context: { lessonId?: string; questionId?: string; sessionId?: string };
}
export interface MinaAsideReply {
  text: string;
  suggestions: string[];
  /** Model answers only: REP charged and the remaining REP balance. */
  repCost?: number;
  repBalance?: number;
  /** Mina swapped in a harder question for the rest of the set ("Harder one"). */
  swapped?: boolean;
}
