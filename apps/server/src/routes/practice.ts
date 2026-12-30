// Workstream C: practice sets, marking, hints and Mina. Contracts: packages/shared/src/api/practice.ts.
//   marking   lib/marking.ts (deterministic; optional LLM refinement of worked answers with AI_API_KEY)
//   mastery   lib/mastery.ts applyMastery per concept on finishing, with a diagnosis note
//   XP        lib/progress.ts awardXp per answer (+ a bonus on finishing), recordStudy for questions and minutes
//   Mina      an AI answer paid in REP (lib/mina.ts prompt, lib/ai.ts)
import {
  COMPANIONS,
  type AttemptResponse,
  MINA_ERRORS,
  type AnswerInput,
  type HintResult,
  type MarkResult,
  type MinaAsideInput,
  type MinaAsideReply,
  type MistakeEntry,
  type MistakesView,
  type MistakeSource,
  type PracticeHome,
  type PracticeSessionView,
  type PracticeSummary,
  QUESTION_FEEDBACK_COMMENT_MAX,
  QUESTION_FEEDBACK_REASONS,
  type QuestionFeedbackInput,
  type QuestionFeedbackResult,
  type QuestionView,
  type QuestionVote,
  type StartPracticeInput,
} from '@app/shared';
import { and, asc, desc, eq, gte, inArray, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { type AppEnv, aiOff, badRequest, jsonBody, notFound, optString, userId } from '../context';
import { db } from '../db';
import { aiConfigured, chatCompletionWithUsage } from '../lib/ai';
import { annotate, audited } from '../lib/audit';
import { auditEnum, auditId } from '../lib/audit-clean';
import { companionPersona, grantCompanion, ownsCompanion } from '../lib/companions';
import { newId } from '../lib/ids';
import { orderIdFor, stageOf, topicSlugOf } from '../lib/curriculum-order';
import { answerKey, mark, refineWorked } from '../lib/marking';
import { applyMastery, latestDiagnosis, conceptTrends, weakSpots } from '../lib/mastery';
import { practicePerformance } from '../lib/mastery-model';
import { outcome } from '../lib/recommend/elo';
import { applyElo, learnerFrom, loadLearner } from '../lib/recommend/model';
import { byYear, yearDistance } from '../lib/recommend/year-order';
import { recordReviews } from '../lib/recommend/review';
import { pickPractice, servedReason } from '../lib/recommend/practice';
import { letter, minaAiPrompt, minaSystemPrompt, suggestionsFor, type MinaContext } from '../lib/mina';
import * as progress from '../lib/progress';
import { aiUsage, chargeAiRep } from '../lib/rep-spend';
import { requireStamina, staminaOf } from '../lib/stamina';
import { arenaMatches, arenaMatchPlayers, attempts, courses, dimensions, lessons, minaMessages, practiceSessions, profiles, questionFeedback, questions, conceptMastery, concepts, recommendationLog, topics } from '../schema';

export const practice = new Hono<AppEnv>();

type QuestionRow = typeof questions.$inferSelect;
type SessionRow = typeof practiceSessions.$inferSelect;

const ANSWER_KINDS = ['mcq', 'numeric', 'worked', 'label'] as const satisfies readonly AttemptResponse['kind'][]; // for the audit row of a refused answer
const SET_SIZE = 5;
const BASE_HINTS = 2;
const FINISH_XP = 20;
const PERFECT_XP = 10;

/** The equipped companion adds a hint in its own subject (COMPANIONS learnPerk "+1 hint"). */
async function hintsFor(uid: string, area: string) {
  const [p] = await db.select({ eq: profiles.equippedCompanionId }).from(profiles).where(eq(profiles.userId, uid));
  const comp = COMPANIONS.find((c) => c.id === p?.eq);
  return BASE_HINTS + (comp && comp.tier === 'starter' && comp.area === area ? 1 : 0);
}

/* ---------- picking questions ---------- */

/**
 * Practice draws only from the practice pool. Questions flagged `arena` are the Arena's pool: practice never draws,
 * shows or explains them, so nobody can rehearse ranked questions (with their solutions) in practice first.
 */
export const practicePool = eq(questions.arena, false);

/* ---------- views ---------- */

async function loadSession(uid: string, id: string) {
  const [s] = await db.select().from(practiceSessions).where(and(eq(practiceSessions.id, id), eq(practiceSessions.userId, uid)));
  if (!s) throw notFound('Practice set');
  return s;
}

const sessionAttempts = (id: string) => db.select().from(attempts).where(eq(attempts.sessionId, id)).orderBy(asc(attempts.createdAt));

async function questionMeta(q: QuestionRow) {
  const [meta] = await db
    .select({ conceptName: concepts.name, courseName: courses.name, area: courses.area })
    .from(concepts)
    .innerJoin(courses, eq(courses.id, concepts.courseId))
    .where(eq(concepts.id, q.conceptId));
  return meta;
}

export function questionView(q: QuestionRow, meta: { conceptName: string; courseName: string; area: QuestionView['area'] }): QuestionView {
  const b = q.body;
  return {
    id: q.id,
    kind: q.kind,
    courseName: meta.courseName,
    area: meta.area,
    conceptId: q.conceptId,
    conceptName: meta.conceptName,
    difficulty: q.difficulty,
    marks: q.marks,
    stem: q.stem,
    options: b.kind === 'mcq' ? b.options : b.kind === 'numeric' ? b.options : undefined,
    unit: b.kind === 'numeric' ? b.unit : undefined,
    sigFigs: b.kind === 'numeric' ? b.sigFigs : undefined,
    ...(b.figure ? { figure: b.figure } : {}),
    ...(b.kind === 'mcq' && b.optionFigures ? { optionFigures: b.optionFigures } : {}),
    ...(b.kind === 'label' ? { terms: b.terms, markers: b.answer.length } : {}),
    hintsAvailable: q.hints.length,
  };
}

/** The learner's thumbs up/down on these questions (Play), by question id. */
async function votesFor(uid: string, questionIds: string[]) {
  const rows = questionIds.length
    ? await db.select({ questionId: questionFeedback.questionId, vote: questionFeedback.vote }).from(questionFeedback)
        .where(and(eq(questionFeedback.app, 'play'), eq(questionFeedback.userId, uid), inArray(questionFeedback.questionId, questionIds)))
    : [];
  return new Map(rows.map((r) => [r.questionId, r.vote]));
}

const hintsLeft = (s: SessionRow) => Math.max(0, s.hintsAllowed - Object.values(s.hintsUsed).reduce((a, b) => a + b, 0));

async function sessionView(uid: string, s: SessionRow): Promise<PracticeSessionView> {
  const done = await sessionAttempts(s.id);
  const votes = await votesFor(uid, done.map((a) => a.questionId));
  const [course] = await db.select().from(courses).where(eq(courses.id, s.courseId));
  const index = Math.min(done.length, s.questionIds.length);
  const qid = s.completedAt ? null : (s.questionIds[index] ?? null);
  const [q] = qid ? await db.select().from(questions).where(and(eq(questions.id, qid), practicePool)) : [];
  let view: QuestionView | null = null;
  let reason: PracticeSessionView['reason'] = null;
  let mina: MinaAsideReply = { text: 'Nice work on this set.', suggestions: [] };
  const shown = q ? (s.hintsUsed[q.id] ?? 0) : 0;
  if (q) {
    const meta = await questionMeta(q);
    view = questionView(q, meta);
    // Why the recommender served it (a question swapped in by Mina has no row and shows no reason).
    const [served] = await db.select({ reason: recommendationLog.reason }).from(recommendationLog)
      .where(and(eq(recommendationLog.userId, uid), eq(recommendationLog.sessionId, s.id), eq(recommendationLog.itemId, q.id))).limit(1);
    reason = served ? servedReason(served.reason) : null;
    const diag = await latestDiagnosis(uid, { conceptIds: [q.conceptId] });
    // Mina opens with the latest diagnosis on this concept, or says nothing until asked.
    mina = { text: diag?.note ?? '', suggestions: suggestionsFor({ question: { kind: q.kind, stem: q.stem, body: q.body, hints: q.hints, solution: q.solution, conceptName: meta.conceptName }, answered: null }) };
  }
  return {
    id: s.id,
    courseId: s.courseId,
    courseName: course?.name ?? '',
    mode: s.mode,
    index,
    total: s.questionIds.length,
    question: view,
    reason,
    hintsLeft: hintsLeft(s),
    hints: q ? q.hints.slice(0, shown) : [],
    answered: done.map((a) => ({ questionId: a.questionId, correct: a.correct, marksAwarded: a.marksAwarded, marksTotal: a.marksTotal, vote: votes.get(a.questionId) ?? null })),
    mina,
    completed: !!s.completedAt,
    summary: s.summary ?? null,
  };
}

/* ---------- launcher ---------- */

practice.get('/practice/worksheet', async (c) => {
  const sessionId = c.req.query('session');
  const session = sessionId ? await loadSession(userId(c), sessionId) : undefined;
  const courseId = session?.courseId ?? c.req.query('course') ?? '';
  // `skill` is the old name of the parameter (renamed to concept in Nov 2026), still accepted from older clients.
  const conceptId = c.req.query('concept') ?? c.req.query('skill');
  const [profile] = await db.select({ courses: profiles.courseIds }).from(profiles).where(eq(profiles.userId, userId(c)));
  if (!session && !profile?.courses.includes(courseId)) throw notFound('Course');
  const rows = await db.select({ question: questions, conceptName: concepts.name, courseName: courses.name, area: courses.area })
    .from(questions).innerJoin(concepts, eq(concepts.id, questions.conceptId)).innerJoin(courses, eq(courses.id, questions.courseId))
    .where(and(practicePool, eq(questions.courseId, courseId), conceptId ? eq(questions.conceptId, conceptId) : undefined,
      session ? inArray(questions.id, session.questionIds) : undefined))
    .orderBy(concepts.sortOrder, questions.id);
  if (session) rows.sort((a, b) => session.questionIds.indexOf(a.question.id) - session.questionIds.indexOf(b.question.id));
  return c.json<QuestionView[]>(rows.map(row => questionView(row.question, row)));
});

practice.get('/practice', async (c) => {
  const uid = userId(c);
  const [p] = await db.select().from(profiles).where(eq(profiles.userId, uid));
  const courseIds = p?.courseIds ?? [];
  const cs = courseIds.length ? await db.select().from(courses).where(inArray(courses.id, courseIds)) : [];
  const ordered = courseIds.map((id) => cs.find((x) => x.id === id)).filter((x) => !!x);
  const sk = ordered.length ? await db.select().from(concepts).where(inArray(concepts.courseId, ordered.map((x) => x.id))).orderBy(asc(concepts.sortOrder)) : [];
  const counts = ordered.length
    ? await db.select({ conceptId: questions.conceptId, n: sql<number>`count(*)::int` }).from(questions).where(and(inArray(questions.courseId, ordered.map((x) => x.id)), practicePool)).groupBy(questions.conceptId)
    : [];
  const scores = sk.length ? await db.select().from(conceptMastery).where(and(eq(conceptMastery.userId, uid), inArray(conceptMastery.conceptId, sk.map((s) => s.id)))) : [];
  const trends = await conceptTrends(uid, sk.map((s) => s.id));
  // The learner's school year first, like the Dashboard's next step; every concept stays listed.
  const topicOf = new Map(sk.length ? (await db.select({ id: dimensions.id, topicId: dimensions.topicId }).from(dimensions).where(inArray(dimensions.id, [...new Set(sk.map((s) => s.dimensionId))]))).map((d) => [d.id, d.topicId]) : []);
  const now = new Date();
  const learner = learnerFrom(p, null, now);
  const distance = new Map(sk.map((s) => [s.id, yearDistance(learner, topicOf.get(s.dimensionId) ?? '', s.id, now)]));
  const weak = await weakSpots(uid, ordered.map((x) => x.id), 3);
  const recent = await db
    .select({ s: practiceSessions, courseName: courses.name, area: courses.area, conceptName: concepts.name })
    .from(practiceSessions)
    .innerJoin(courses, eq(courses.id, practiceSessions.courseId))
    .leftJoin(concepts, eq(concepts.id, practiceSessions.conceptId))
    .where(eq(practiceSessions.userId, uid))
    .orderBy(desc(practiceSessions.startedAt))
    .limit(5);
  const modeTitle = { adaptive: 'Weak spots mix', review: 'Review mistakes', challenge: 'Challenge set', concept: 'Concept set' } as const;
  return c.json<PracticeHome>({
    courses: ordered.map((x) => {
      const items = byYear(sk.filter((s) => s.courseId === x.id), (s) => distance.get(s.id) ?? 0)
        .map((s) => ({ id: s.id, code: s.code, name: s.name, score: scores.find((m) => m.conceptId === s.id)?.score ?? null, questions: counts.find((n) => n.conceptId === s.id)?.n ?? 0, trend: trends.get(s.id) ?? 0 }));
      return { id: x.id, name: x.name, shortName: x.shortName, area: x.area, questions: items.reduce((a, s) => a + s.questions, 0), concepts: items };
    }),
    weak: weak.map((w) => ({ conceptId: w.conceptId, courseId: w.courseId, name: w.name, score: w.score, area: w.area, note: w.note })),
    recent: recent.map((r) => ({
      id: r.s.id,
      courseName: r.courseName,
      area: r.area,
      title: r.conceptName ?? modeTitle[r.s.mode],
      correct: r.s.summary?.correct ?? 0,
      total: r.s.questionIds.length,
      xp: r.s.summary?.xp ?? r.s.xpEarned,
      completedAt: r.s.completedAt?.toISOString() ?? null,
    })),
    hintsPerSet: BASE_HINTS,
    stamina: await staminaOf(uid),
  });
});

/* ---------- mistakes ---------- */

const MISTAKES_MAX = 500;

/** What the learner typed, for the "Your answer" line: numeric answers as typed (or value and unit). Tile picks are
 *  shown as the picked option; worked and label answers are not one value, so they have none. */
function answerText(r: AttemptResponse): string | null {
  if (r.kind !== 'numeric') return null;
  return r.raw?.trim() || `${r.value}${r.unit ? ` ${r.unit}` : ''}`;
}

/** Every question the learner got wrong in practice, Ask Mina (attempts without a set) and finished Arena matches. */
practice.get('/practice/mistakes', async (c) => {
  const uid = userId(c);
  const [tries, played, [profile]] = await Promise.all([
    db.select({ questionId: attempts.questionId, correct: attempts.correct, choice: attempts.choice, response: attempts.response, sessionId: attempts.sessionId, at: attempts.createdAt })
      .from(attempts).where(eq(attempts.userId, uid)),
    db.select({ answers: arenaMatchPlayers.answers, questionIds: arenaMatches.questionIds, finishedAt: arenaMatches.finishedAt, createdAt: arenaMatches.createdAt })
      .from(arenaMatchPlayers).innerJoin(arenaMatches, eq(arenaMatches.id, arenaMatchPlayers.matchId))
      .where(and(eq(arenaMatchPlayers.userId, uid), eq(arenaMatchPlayers.ghost, false), eq(arenaMatches.status, 'finished'))),
    db.select({ state: profiles.state }).from(profiles).where(eq(profiles.userId, uid)),
  ]);
  const orderId = orderIdFor(profile?.state);
  type Event = { questionId: string; at: number; correct: boolean; choice: number | null; answer: string | null; source: MistakeSource };
  const events: Event[] = tries.map((a) => ({ questionId: a.questionId, at: a.at.getTime(), correct: a.correct, choice: a.choice, answer: answerText(a.response), source: a.sessionId ? 'practice' : 'mina' }));
  for (const m of played) {
    const fallback = (m.finishedAt ?? m.createdAt).getTime();
    for (const a of m.answers) {
      const questionId = m.questionIds[a.round - 1];
      if (questionId) events.push({ questionId, at: a.at ?? fallback, correct: a.correct, choice: a.choice, answer: null, source: 'arena' });
    }
  }
  events.sort((a, b) => a.at - b.at);
  const byQuestion = new Map<string, { last: Event; count: number; sources: Set<MistakeSource>; resolved: boolean }>();
  for (const e of events) {
    const cur = byQuestion.get(e.questionId);
    if (!e.correct) {
      if (cur) Object.assign(cur, { last: e, count: cur.count + 1, resolved: false }).sources.add(e.source);
      else byQuestion.set(e.questionId, { last: e, count: 1, sources: new Set([e.source]), resolved: false });
    } else if (cur) cur.resolved = true;
  }
  const all = [...byQuestion.entries()].sort((a, b) => b[1].last.at - a[1].last.at);
  const wrong = all.slice(0, MISTAKES_MAX);
  if (!wrong.length) return c.json<MistakesView>({ total: 0, items: [] });
  const rows = await db
    .select({ question: questions, conceptName: concepts.name, courseName: courses.name, area: courses.area, topicName: topics.name })
    .from(questions).innerJoin(concepts, eq(concepts.id, questions.conceptId)).innerJoin(courses, eq(courses.id, questions.courseId)).innerJoin(topics, eq(topics.id, questions.topicId))
    .where(inArray(questions.id, wrong.map(([id]) => id)));
  const byId = new Map(rows.map((r) => [r.question.id, r]));
  const items: MistakeEntry[] = wrong.flatMap(([id, w]) => {
    const r = byId.get(id);
    if (!r) return [];
    const q = r.question;
    const key = answerKey(q.body);
    return [{
      question: questionView(q, r),
      course: { id: q.courseId, name: r.courseName },
      topic: { id: q.topicId, name: r.topicName },
      stage: stageOf(orderId, q.courseId, topicSlugOf(q.topicId) ?? ''),
      concept: { id: q.conceptId, name: r.conceptName },
      correctAnswer: answerLabel(key.correctIndex, key.correctAnswer),
      correctIndex: key.correctIndex,
      ...(q.body.kind === 'label' ? { correctLabels: q.body.answer } : {}),
      solution: q.arena ? '' : q.solution,
      lastWrongAt: new Date(w.last.at).toISOString(),
      wrongCount: w.count,
      sources: [w.last.source, ...[...w.sources].filter((s) => s !== w.last.source)], // the last mistake's first
      lastChoice: w.last.choice,
      lastAnswer: w.last.answer,
      resolved: w.resolved,
    }];
  });
  return c.json<MistakesView>({ total: all.length, items });
});

/* ---------- a set ---------- */

practice.post('/practice/sessions', async (c) => {
  const uid = userId(c);
  const b = (await jsonBody<StartPracticeInput>(c)) as StartPracticeInput;
  // Older clients still send the pre-rename names (skillId, mode 'skill'); read them as conceptId and mode 'concept'.
  const legacy = b as Omit<StartPracticeInput, 'mode'> & { mode: string; skillId?: string };
  if (legacy.mode === 'skill') b.mode = 'concept';
  if (b.conceptId == null && legacy.skillId != null) b.conceptId = legacy.skillId;
  if (!['adaptive', 'concept', 'review', 'challenge'].includes(b.mode)) throw badRequest('Unknown practice mode');
  optString(b.courseId, 'courseId');
  optString(b.conceptId, 'conceptId');
  let courseId = b.courseId;
  if (b.conceptId) {
    const [s] = await db.select().from(concepts).where(eq(concepts.id, b.conceptId));
    if (!s) throw notFound('Concept');
    courseId = s.courseId;
  }
  const [course] = courseId ? await db.select().from(courses).where(eq(courses.id, courseId)) : [];
  if (!course) throw notFound('Course');
  if (b.questionIds != null && (!Array.isArray(b.questionIds) || b.questionIds.some((id) => typeof id !== 'string'))) throw badRequest('questionIds must be a list of question ids');
  const size = Math.max(1, Math.min(10, Math.round(Number.isFinite(b.size) ? b.size! : SET_SIZE)));
  if (b.mode === 'concept' && !b.conceptId && !b.questionIds?.length) throw badRequest('Pick a concept');
  await requireStamina(uid);
  // The recommender (lib/recommend): explicit questionIds as given, else concepts and questions by score.
  const sessionId = newId();
  const { ids, conceptId } = await pickPractice(uid, { ...b, courseId }, size, sessionId);
  if (!ids.length) throw badRequest(`No practice questions for ${course.name} yet`);
  const [s] = await db
    .insert(practiceSessions)
    .values({ id: sessionId, userId: uid, courseId, conceptId, mode: b.mode, questionIds: ids, hintsAllowed: await hintsFor(uid, course.area) })
    .returning();
  return c.json<PracticeSessionView>(await sessionView(uid, s), 201);
});

practice.get('/practice/sessions/:id', async (c) => {
  const uid = userId(c);
  return c.json<PracticeSessionView>(await sessionView(uid, await loadSession(uid, c.req.param('id'))));
});

/** The open question of a set (the one after the answered ones), or a 400 when the set is done. */
async function currentQuestion(s: SessionRow) {
  if (s.completedAt) throw badRequest('This practice set is finished');
  const done = await sessionAttempts(s.id);
  const qid = s.questionIds[done.length];
  if (!qid) throw badRequest('Every question in this set is answered');
  const [q] = await db.select().from(questions).where(and(eq(questions.id, qid), practicePool));
  if (!q) throw notFound('Question');
  return { q, done };
}

practice.post('/practice/sessions/:id/hint', async (c) => {
  const uid = userId(c);
  const s = await loadSession(uid, c.req.param('id'));
  const { q } = await currentQuestion(s);
  const shown = s.hintsUsed[q.id] ?? 0;
  if (shown >= q.hints.length) throw badRequest(q.hints.length ? 'That was the last hint for this question' : 'No hints for this question');
  if (hintsLeft(s) <= 0) throw badRequest('No hints left in this set');
  const hintsUsed = { ...s.hintsUsed, [q.id]: shown + 1 };
  // Conditional update, so two quick taps cannot spend the same hint twice.
  const [updated] = await db
    .update(practiceSessions)
    .set({ hintsUsed })
    .where(and(eq(practiceSessions.id, s.id), sql`${practiceSessions.hintsUsed} = ${JSON.stringify(s.hintsUsed)}::jsonb`))
    .returning();
  if (!updated) throw badRequest('Hint already shown, refresh the set');
  return c.json<HintResult>({ hint: q.hints[shown], hints: q.hints.slice(0, shown + 1), hintsLeft: hintsLeft(updated) });
});

/** The answer as the correct-answer line shows it: "B. 2.1 M⁻²" for tiles. */
const answerLabel = (correctIndex: number | null, text: string) => (correctIndex != null ? `${letter(correctIndex)}. ${text}` : text);

// Accepted answers are not audited: each is already a row in `attempts` (who, question, correct, marks, time), and one audit
// row per question was a third of a session's audit rows. Refused ones are (a bad or repeated answer is worth a trace).
practice.post('/practice/sessions/:id/answer', audited({
  action: 'attempt.submit',
  when: ({ status }) => (status ?? 0) >= 400,
  target: ({ params }) => ({ type: 'practice_session', id: params?.id }),
  record: { questionId: ({ body }) => auditId(body?.questionId), kind: ({ body }) => auditEnum(body?.response?.kind, ANSWER_KINDS) },
}), async (c) => {
  const uid = userId(c);
  const b = (await jsonBody<AnswerInput>(c)) as AnswerInput;
  const s = await loadSession(uid, c.req.param('id'));
  // One read of the answers decides everything below, so a repeat of an answer that already landed (double tap,
  // retry) is always a 409: with two reads, the first answer could commit in between and the open question would
  // have moved on, which read as a 400. Simultaneous inserts are caught by the unique index further down.
  const answered = await sessionAttempts(s.id);
  if (answered.some((a) => a.questionId === b.questionId)) throw new HTTPException(409, { message: 'This question was already answered' });
  if (s.completedAt) throw badRequest('This practice set is finished');
  const openId = s.questionIds[answered.length];
  if (!openId) throw badRequest('Every question in this set is answered');
  if (b.questionId !== openId) throw badRequest('That question is not the open one in this set');
  const [q] = await db.select().from(questions).where(and(eq(questions.id, openId), practicePool));
  if (!q) throw notFound('Question');
  if (!b.response || !['mcq', 'numeric', 'worked', 'label'].includes(b.response.kind)) throw badRequest('Missing answer');
  if (b.response.kind === 'label' && (!Array.isArray(b.response.choices) || b.response.choices.length > 20 || !b.response.choices.every((c) => Number.isInteger(c) && c >= -1 && c < 100))) throw badRequest('Missing answer');
  const meta = await questionMeta(q);
  let m = mark({ kind: q.kind, marks: q.marks, body: q.body, steps: q.steps }, b.response);
  if (q.kind === 'worked' && !aiOff(c)) m = await refineWorked({ kind: q.kind, marks: q.marks, body: q.body, steps: q.steps, stem: q.stem }, b.response.working ?? '', m);

  const [previous, sameQuestion] = await Promise.all([
    // What went wrong last time on this concept, for the diagnosis note and the feedback line.
    db
      .select({ a: attempts })
      .from(attempts)
      .innerJoin(questions, eq(questions.id, attempts.questionId))
      .where(and(eq(attempts.userId, uid), eq(questions.conceptId, q.conceptId)))
      .orderBy(desc(attempts.createdAt))
      .limit(6),
    // This question's own history (the last six tries), for "the step you missed last week".
    db.select({ a: attempts }).from(attempts).where(and(eq(attempts.userId, uid), eq(attempts.questionId, q.id))).orderBy(desc(attempts.createdAt)).limit(6),
  ]);
  const hints = s.hintsUsed[q.id] ?? 0;
  const timeMs = b.timeMs != null ? Math.max(0, Math.min(3_600_000, Math.round(b.timeMs))) : null;

  // Insert first: the unique (session, question) index lets exactly one of two simultaneous submits through, and the
  // others get a 409 (before, a double tap could delete both attempts and lose the answer).
  const [row] = await db
    .insert(attempts)
    .values({ id: newId(), sessionId: s.id, userId: uid, questionId: q.id, response: b.response, correct: m.correct, marksAwarded: m.marksAwarded, marksTotal: m.marksTotal, stepResults: m.steps, hintsUsed: hints, choice: m.choice, timeMs })
    .onConflictDoNothing()
    .returning();
  if (!row) throw new HTTPException(409, { message: 'This question was already answered' });
  await learnFromAnswer(uid, q, row);

  const repeatChoice = m.choice != null && !m.correct && previous.some((p) => p.a.questionId === q.id && p.a.choice === m.choice);
  const history = [...sameQuestion, ...previous.filter((p) => !sameQuestion.some((x) => x.a.id === p.a.id))];
  const missedBefore = history.flatMap((p) => p.a.stepResults.filter((r) => r.awarded < r.marks).map((r) => r.text));
  const fixedStep = m.correct ? m.steps.find((st) => st.awarded === st.marks && missedBefore.includes(st.text) && st.text !== 'Correct answer') : undefined;
  // How often and how recently the fixed step was missed ("twice", "last week").
  const misses = fixedStep ? history.filter((p) => p.a.stepResults.some((r) => r.text === fixedStep.text && r.awarded < r.marks)) : [];
  const timesWord = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
  const whenMissed = misses.length ? missedWhen(misses[0].a.createdAt) : 'before';

  let note: string | undefined;
  if (!m.correct) {
    // Only a specific slip becomes the diagnosis (Dashboard "next" reason, weak-spot notes); a generic miss does not.
    const missed = m.steps.find((st) => st.awarded < st.marks && st.text !== 'Correct answer');
    const why = m.whyWrong ?? (missed ? `This step earned ${missed.awarded}/${missed.marks} marks: ${missed.text}` : null);
    note = repeatChoice ? `You picked ${letter(m.choice!)} again. ${why ?? ''}`.trim() : (why ?? undefined);
  } else if (m.notes.length) note = m.notes[0];
  const xp = await progress.awardXp(uid, m.marksAwarded * 5 + (m.correct ? 5 : 0), 'practice', s.id); // with the companion boost
  await db.update(practiceSessions).set({ xpEarned: sql`${practiceSessions.xpEarned} + ${xp}` }).where(eq(practiceSessions.id, s.id));
  await progress.recordStudy(uid, { questions: 1 }); // also advances the 'questions' quest (ws/a)

  const feedback = m.correct
    ? fixedStep
      ? `You got “${fixedStep.text}” this time — the step you missed ${whenMissed}.`
      : m.notes.length
        ? `Right answer. ${m.notes.join(' ')}`
        : m.marksTotal > 1
          ? 'Full marks. Every step is there.'
          : hints
            ? 'Correct. Next time try it without the hint.'
            : 'Correct.'
    : (m.whyWrong ?? (m.marksAwarded ? 'Some method marks, but the final answer is off. Check the worked solution.' : 'Not quite. Work through the solution below.'));

  const minaQuestion = { kind: q.kind, stem: q.stem, body: q.body, hints: q.hints, solution: q.solution, conceptName: meta.conceptName };
  const priorNote = previous.length ? (await latestDiagnosis(uid, { conceptIds: [q.conceptId] }))?.note : null;
  const mina = {
    text: m.correct
      ? fixedStep
        ? `You missed “${fixedStep.text}” ${timesWord(misses.length)} before. Keep doing that step first.`
        : (priorNote && priorNote !== note ? priorNote : 'Nice. Ask for a harder one if that felt easy.')
      : (note ?? 'Open the worked solution and find the first line that differs from yours.'),
    suggestions: suggestionsFor({ question: minaQuestion, answered: { correct: m.correct, choice: m.choice } }),
  };

  return c.json<MarkResult>({
    mina,
    correct: m.correct,
    marksAwarded: m.marksAwarded,
    marksTotal: m.marksTotal,
    steps: m.steps,
    feedback: repeatChoice ? `You picked ${letter(m.choice!)} again. ${feedback}` : feedback,
    notes: m.notes,
    correctAnswer: answerLabel(m.correctIndex, m.correctAnswer),
    correctIndex: m.correctIndex,
    ...(m.correctLabels ? { correctLabels: m.correctLabels } : {}),
    solution: q.solution,
    concept: { id: q.conceptId, name: meta.conceptName },
    xp,
    vote: (await votesFor(uid, [q.id])).get(q.id) ?? null,
  });
});

/**
 * The recommender's Elo model learns from every saved answer (θ_c, θ_k, b_q); the mastery score waits for the finish
 * of a practice set. Used by practice and by Ask Mina's bank questions (routes/mina.ts). The attempt is already saved,
 * so a failed update is logged and the answer is still marked.
 */
export async function learnFromAnswer(uid: string, q: QuestionRow, a: { id: string; marksAwarded: number; marksTotal: number; hintsUsed: number }) {
  try {
    const [[m0], l] = await Promise.all([
      db.select({ score: conceptMastery.score }).from(conceptMastery).where(and(eq(conceptMastery.userId, uid), eq(conceptMastery.conceptId, q.conceptId))),
      loadLearner(uid),
    ]);
    await applyElo(uid, l, q, outcome(a.marksAwarded, a.marksTotal, a.hintsUsed), m0?.score ?? null);
  } catch (e) {
    console.error('Elo update failed for attempt', a.id, e);
  }
}

/** Thumbs up or down on a question the learner has answered (its answer and marking are on screen). */
practice.post('/practice/feedback', async (c) => {
  const uid = userId(c);
  const b = (await jsonBody<QuestionFeedbackInput>(c)) as QuestionFeedbackInput;
  const questionId = optString(b.questionId, 'questionId');
  if (!questionId) throw badRequest('questionId is required');
  if (b.vote !== 'up' && b.vote !== 'down') throw badRequest('vote must be up or down');
  const vote: QuestionVote = b.vote;
  const codes: string[] = QUESTION_FEEDBACK_REASONS.map((r) => r.code);
  if (b.reasons != null && (!Array.isArray(b.reasons) || b.reasons.some((r) => !codes.includes(r)))) throw badRequest('Unknown reason');
  const comment = optString(b.comment, 'comment')?.trim() || null;
  if (comment && comment.length > QUESTION_FEEDBACK_COMMENT_MAX) throw badRequest(`Keep the comment under ${QUESTION_FEEDBACK_COMMENT_MAX} characters`);
  const sessionId = optString(b.sessionId, 'sessionId');
  const [q] = await db.select({ id: questions.id }).from(questions).where(eq(questions.id, questionId));
  if (!q) throw notFound('Question');
  const [answered] = await db.select({ id: attempts.id }).from(attempts).where(and(eq(attempts.userId, uid), eq(attempts.questionId, q.id))).limit(1);
  if (!answered) throw badRequest('Answer the question first');
  // An up vote clears any reasons and comment from an earlier down vote.
  const reasons = vote === 'down' ? [...new Set(b.reasons ?? [])] : [];
  const values = { reasons, comment: vote === 'down' ? comment : null, context: sessionId ? { sessionId } : {} };
  await db
    .insert(questionFeedback)
    .values({ id: newId(), app: 'play', questionId: q.id, userId: uid, vote, ...values })
    .onConflictDoUpdate({ target: [questionFeedback.app, questionFeedback.userId, questionFeedback.questionId], set: { vote, ...values, updatedAt: new Date() } });
  return c.json<QuestionFeedbackResult>({ questionId: q.id, vote });
});

practice.post('/practice/sessions/:id/finish', audited({
  action: 'practice.finish',
  // The screen asks twice (on the last Next and on its own effect) and the second call only returns the stored summary:
  // one row per set, written by the call that actually finished it. Failures are always recorded.
  when: ({ request, status }) => (status ?? 0) >= 400 || request.extra?.first === true,
  target: ({ params }) => ({ type: 'practice_session', id: params?.id }),
}), async (c) => {
  const uid = userId(c);
  const s = await loadSession(uid, c.req.param('id'));
  if (s.completedAt && s.summary) return c.json<PracticeSummary>(s.summary);
  const done = await sessionAttempts(s.id);
  if (!done.length) throw badRequest('Answer at least one question first');
  const qs = await db.select({ id: questions.id, conceptId: questions.conceptId, topicId: questions.topicId, conceptName: concepts.name, difficulty: questions.difficulty, kind: questions.kind, marks: questions.marks, body: questions.body, steps: questions.steps }).from(questions).innerJoin(concepts, eq(concepts.id, questions.conceptId)).where(inArray(questions.id, done.map((d) => d.questionId)));
  const [course] = await db.select().from(courses).where(eq(courses.id, s.courseId));

  // Claim the finish first so a double tap cannot pay the bonus twice.
  const [claimed] = await db
    .update(practiceSessions)
    .set({ completedAt: new Date() })
    .where(and(eq(practiceSessions.id, s.id), sql`${practiceSessions.completedAt} is null`))
    .returning();
  if (!claimed) return c.json<PracticeSummary>(await finishedSummary(uid, s.id));
  annotate({ first: true });

  const all = done.length === s.questionIds.length;
  const correct = done.filter((d) => d.correct).length;
  const bonus = all ? await progress.awardXp(uid, FINISH_XP + (correct === done.length ? PERFECT_XP : 0), 'practice', s.id) : 0;
  const minutes = Math.round(done.reduce((a, d) => a + (d.timeMs ?? 0), 0) / 60_000);
  if (minutes) await progress.recordStudy(uid, { minutes: Math.min(60, minutes) }); // also advances 'minutes'
  if (all) await progress.advanceQuest(uid, 'practice-set'); // the 'practice-set' daily quest (workstream A)

  // Mastery change per concept: the first "before" and the last "after" of this set's events.
  const ev = await db.execute<{ concept_id: string; delta: number; score_after: number }>(
    sql`select concept_id, delta, score_after from mastery_events where user_id = ${uid} and ref = ${s.id} and source = 'practice' order by created_at asc`,
  );
  const conceptsOut = new Map<string, { id: string; name: string; before: number | null; after: number }>();
  for (const e of ev) {
    const name = qs.find((x) => x.conceptId === e.concept_id)?.conceptName ?? '';
    const cur = conceptsOut.get(e.concept_id);
    if (!cur) conceptsOut.set(e.concept_id, { id: e.concept_id, name, before: e.score_after - e.delta === 0 ? null : e.score_after - e.delta, after: e.score_after });
    else cur.after = e.score_after;
  }
  const answered = done.map((attempt) => ({ attempt, q: qs.find((q) => q.id === attempt.questionId)! }));
  for (const conceptId of new Set(answered.map((item) => item.q.conceptId))) {
    const group = answered.filter((item) => item.q.conceptId === conceptId);
    // An open set from before session settlement may already have scored its first answers.
    const pending = group.slice(ev.filter((e) => e.concept_id === conceptId).length);
    if (!pending.length) continue;
    let note: string | undefined;
    for (const { attempt, q } of pending) {
      if (attempt.choice != null) continue;
      const marking = mark(q, attempt.response);
      const missed = attempt.stepResults.find((st) => st.awarded < st.marks && st.text !== 'Correct answer');
      const feedback = attempt.correct ? marking.notes[0] : marking.whyWrong ?? (missed ? `This step earned ${missed.awarded}/${missed.marks} marks: ${missed.text}` : undefined);
      if (feedback) note = feedback;
    }
    const result = await applyMastery(uid, conceptId, {
      source: 'practice', ref: s.id, note,
      answers: pending.map(({ attempt: a, q }) => ({
        performance: practicePerformance(a.marksAwarded, a.marksTotal, a.hintsUsed), difficulty: q.difficulty,
      })),
    });
    const first = conceptsOut.get(conceptId);
    conceptsOut.set(conceptId, { id: conceptId, name: group[0].q.conceptName, before: first ? first.before : result.before, after: result.after });
  }
  // FSRS: each concept touched in the set is one review, graded from its share of marks in the set with the same hint
  // discount as Elo (outcome). Mastery is already settled and the set claimed, so a failed update is logged and the
  // summary still returns.
  try {
    await recordReviews(uid, await loadLearner(uid), [...new Set(answered.map((x) => x.q.conceptId))].map((conceptId) => {
      const group = answered.filter((x) => x.q.conceptId === conceptId);
      const total = group.reduce((a, x) => a + x.attempt.marksTotal, 0);
      const earned = group.reduce((a, x) => a + outcome(x.attempt.marksAwarded, x.attempt.marksTotal, x.attempt.hintsUsed) * x.attempt.marksTotal, 0);
      return { conceptId, topicId: group[0].q.topicId, performance: total ? earned / total : 0, mastery: conceptsOut.get(conceptId)?.after ?? 0 };
    }));
  } catch (e) {
    console.error('FSRS review failed for practice set', s.id, e);
  }
  const diag = await latestDiagnosis(uid, { conceptIds: [...new Set(qs.map((x) => x.conceptId))] });
  const wrongConcepts = done.filter((d) => !d.correct).map((d) => qs.find((x) => x.id === d.questionId)?.conceptName);
  const diagnosis = wrongConcepts.length ? (diag && diag.at.getTime() >= s.startedAt.getTime() ? diag.note : `Revisit ${wrongConcepts[0]}.`) : null;

  let companionUnlocked: string | null = null;
  const starter = COMPANIONS.find((x) => x.tier === 'starter' && x.area === course?.area);
  if (starter && all && !(await ownsCompanion(uid, starter.id))) {
    await grantCompanion(uid, starter.id);
    companionUnlocked = starter.id;
  }

  const summary: PracticeSummary = {
    correct,
    total: s.questionIds.length,
    marksAwarded: done.reduce((a, d) => a + d.marksAwarded, 0),
    marksTotal: done.reduce((a, d) => a + d.marksTotal, 0),
    xp: claimed.xpEarned + bonus,
    concepts: [...conceptsOut.values()],
    diagnosis,
    companionUnlocked,
  };
  await db.update(practiceSessions).set({ summary, xpEarned: summary.xp }).where(eq(practiceSessions.id, s.id));
  return c.json<PracticeSummary>(summary);
});

/** The summary of a set another request is finishing right now: it is written a moment after the claim, so wait for
 *  it (a double tap on Finish used to get `null` back and the summary screen broke). */
async function finishedSummary(uid: string, id: string): Promise<PracticeSummary> {
  for (let i = 0; i < 50; i++) {
    const s = await loadSession(uid, id);
    if (s.summary) return s.summary;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new HTTPException(409, { message: 'This set is still being finished, try again' });
}

/** "earlier today", "yesterday", "last week": when a step was last missed, for the feedback line. */
export function missedWhen(at: Date, now = new Date()): string {
  const days = Math.floor((now.getTime() - at.getTime()) / 86_400_000);
  return days < 1 ? 'earlier today' : days < 2 ? 'yesterday' : days < 5 ? 'a few days ago' : days < 14 ? 'last week' : 'before';
}

/* ---------- Mina ---------- */

/** Swap the next unanswered question of the set for a harder (or easier) one on the same concept. */
async function swapNext(s: SessionRow, current: QuestionRow, done: number, harder: boolean) {
  const position = done + 1; // the question after the open one (0-based index done + 1)
  const target = s.questionIds[position] ? await db.select().from(questions).where(eq(questions.id, s.questionIds[position])) : [];
  const base = target[0] ?? current;
  const pool = await db.select().from(questions).where(and(eq(questions.conceptId, current.conceptId), practicePool));
  const cands = pool
    .filter((q) => !s.questionIds.includes(q.id) && (harder ? q.difficulty > Math.max(base.difficulty, current.difficulty) : q.difficulty < Math.min(base.difficulty, current.difficulty)))
    .sort((a, b) => (harder ? a.difficulty - b.difficulty : b.difficulty - a.difficulty));
  const pick = cands[0];
  if (!pick) return { done: false };
  const ids = [...s.questionIds];
  if (position < ids.length) ids[position] = pick.id;
  else ids.push(pick.id);
  await db.update(practiceSessions).set({ questionIds: ids }).where(eq(practiceSessions.id, s.id));
  return { done: true, difficulty: pick.difficulty, position: position + 1 };
}

/** What Mina knows about the learner when no question or lesson is in view (dashboard aside, Ask Mina). */
export async function generalContext(uid: string): Promise<NonNullable<MinaContext['general']>> {
  const [p] = await db.select({ courseIds: profiles.courseIds }).from(profiles).where(eq(profiles.userId, uid));
  const courseIds = p?.courseIds ?? [];
  const [weak] = await weakSpots(uid, courseIds, 1);
  const diag = await latestDiagnosis(uid, { courseIds });
  const diagConcept = diag ? (await db.select({ name: concepts.name }).from(concepts).where(eq(concepts.id, diag.conceptId)))[0]?.name : undefined;
  const ls = courseIds.length ? await db.select({ title: lessons.title, sections: lessons.sections }).from(lessons).where(inArray(lessons.courseId, courseIds)) : [];
  return { weakest: weak ? { name: weak.name, score: weak.score } : null, diagnosis: diag && diagConcept ? { conceptName: diagConcept, note: diag.note } : null, lessons: ls };
}

practice.post('/mina/aside', audited({
  action: 'mina.aside',
  readResult: true,
  target: ({ body, request }) => ({ type: 'context', id: body?.context?.questionId ?? body?.context?.lessonId ?? body?.context?.sessionId ?? request.extra?.contextKind }),
  record: {
    context: ({ body, request }) => request.extra?.contextKind ?? (body?.context?.sessionId ? 'practice' : body?.context?.questionId ? 'question' : body?.context?.lessonId ? 'lesson' : 'dashboard'),
    courseId: ({ request }) => request.extra?.courseId,
    conceptId: ({ request }) => request.extra?.conceptId,
    textLength: ({ body }) => (typeof body?.text === 'string' ? body.text.trim().length : undefined),
    swapped: ({ request }) => request.extra?.swapped,
    model: ({ request }) => request.extra?.ai?.model,
    latencyMs: ({ request }) => request.extra?.ai?.latencyMs,
    inputTokens: ({ request }) => request.extra?.ai?.inputTokens,
    outputTokens: ({ request }) => request.extra?.ai?.outputTokens,
    finish: ({ request }) => request.extra?.ai?.finish,
    repCost: 'result.repCost',
    failure: ({ status }) => (status && status >= 400 ? status : undefined),
  },
}), async (c) => {
  const uid = userId(c);
  const b = (await jsonBody<MinaAsideInput>(c)) as MinaAsideInput;
  const text = (optString(b.text, 'text') ?? '').trim().slice(0, 500);
  if (b.context != null && typeof b.context !== 'object') throw badRequest('context must be an object');
  for (const f of ['sessionId', 'questionId', 'lessonId'] as const) optString(b.context?.[f], f);
  if (!text) throw badRequest('Ask Mina something');
  const ctx: MinaContext = {};
  let swap: { done: boolean; difficulty?: number; position?: number } | undefined;
  let harder = true;

  let qRow: QuestionRow | undefined;
  if (b.context?.sessionId) {
    const s = await loadSession(uid, b.context.sessionId);
    const done = await sessionAttempts(s.id);
    // The question in view: the one just answered (feedback showing) or the open one.
    const viewing = b.context.questionId && s.questionIds.includes(b.context.questionId) ? b.context.questionId : s.questionIds[Math.min(done.length, s.questionIds.length - 1)];
    [qRow] = await db.select().from(questions).where(and(eq(questions.id, viewing), practicePool));
    const attempt = done.find((d) => d.questionId === viewing);
    ctx.answered = attempt ? { correct: attempt.correct, choice: attempt.choice } : null;
    ctx.hintsShown = s.hintsUsed[viewing] ?? 0;
    ctx.hintsLeft = hintsLeft(s);
    const intent = /\b(harder|challenge|tougher|more difficult|easier|simpler|too hard)\b/i.exec(text);
    if (intent && qRow && !s.completedAt) {
      harder = !/easier|simpler|too hard/i.test(intent[0]);
      const answeredCount = done.length - (attempt ? 1 : 0);
      swap = await swapNext(s, qRow, answeredCount, harder);
    }
  } else if (b.context?.questionId) {
    [qRow] = await db.select().from(questions).where(and(eq(questions.id, b.context.questionId), practicePool));
    // Arena questions (and unknown ids) are never explained, before any model call.
    if (!qRow) throw notFound('Question');
    ctx.answered = null;
  } else if (!b.context?.lessonId) {
    // "Ask Mina" on the dashboard: no question or lesson in view, so Mina works from the learner's mastery and the lessons.
    ctx.general = await generalContext(uid);
  }
  if (qRow) {
    const meta = await questionMeta(qRow);
    ctx.question = { kind: qRow.kind, stem: qRow.stem, body: qRow.body, hints: qRow.hints, solution: qRow.solution, conceptName: meta.conceptName };
    ctx.diagnosis = (await latestDiagnosis(uid, { conceptIds: [qRow.conceptId] }))?.note ?? null;
  }
  const lessonId = b.context?.lessonId ?? (qRow ? (await db.select({ id: lessons.id }).from(lessons).where(eq(lessons.conceptId, qRow.conceptId)).limit(1))[0]?.id : undefined);
  if (lessonId) {
    const [l] = await db.select({ title: lessons.title, sections: lessons.sections }).from(lessons).where(eq(lessons.id, lessonId));
    if (l) ctx.lesson = l;
  }
  annotate({ contextKind: b.context?.sessionId ? 'practice' : b.context?.questionId ? 'question' : b.context?.lessonId ? 'lesson' : 'dashboard', courseId: qRow?.courseId, conceptId: qRow?.conceptId, swapped: Boolean(swap?.done) });
  const suggestions = suggestionsFor(ctx);
  const context = { lessonId: b.context?.lessonId, questionId: qRow?.id, sessionId: b.context?.sessionId };
  const store = (reply: string, usage?: { tokens: number; repCost: number }) =>
    db.insert(minaMessages).values([
      { id: newId(), userId: uid, context, role: 'user', text },
      { id: newId(), userId: uid, context, role: 'mina', text: reply, tokens: usage?.tokens, repCost: usage?.repCost },
    ]);
  // "Harder one" / "Easier one" is an action on the set, not a question: confirm it without the model.
  if (swap) {
    const line = !swap.done
      ? harder
        ? 'This set already has the hardest questions I have on this concept. Nice.'
        : 'These are already the gentlest questions I have on this concept.'
      : `Done. Question ${swap.position} is now ${harder ? 'a harder' : 'an easier'} one (difficulty ${swap.difficulty} of 5).`;
    await store(line);
    return c.json<MinaAsideReply>({ text: line, suggestions, ...(swap.done ? { swapped: true } : {}) });
  }

  if (aiOff(c) || !aiConfigured()) throw new HTTPException(503, { message: MINA_ERRORS.unavailable });
  const [p] = await db.select({ balance: profiles.repBalance, tutorStyle: profiles.tutorStyle }).from(profiles).where(eq(profiles.userId, uid));
  if ((p?.balance ?? 0) < 1) throw new HTTPException(402, { message: MINA_ERRORS.needsRep });
  const ai = await chatCompletionWithUsage({ system: minaSystemPrompt(p!.tutorStyle), persona: await companionPersona(uid), user: minaAiPrompt(text, ctx), temperature: 0.3, maxTokens: 500, timeoutMs: 20000 });
  // A failed call is neither stored nor charged.
  if (!ai) throw new HTTPException(502, { message: MINA_ERRORS.failed });
  // Priced like Ask Mina. Only whole REP leave the balance.
  const { repCost, repBalance } = await chargeAiRep(uid, aiUsage(ai));
  const reply: MinaAsideReply = { text: ai.text.trim(), suggestions, repCost, repBalance };
  await store(reply.text, { tokens: ai.totalTokens, repCost });
  return c.json<MinaAsideReply>(reply);
});
