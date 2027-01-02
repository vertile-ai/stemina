// Ask Mina: the full-page tutor chat. Contracts: packages/shared/src/api/mina.ts.
// An answer is typed blocks (idea, worked example, quick check, practice question), written by the model with the
// mina-teach prompt (strict JSON schema in lib/mina-output.ts) on AI_MODEL and paid in REP
// at the model cost (lib/rep-spend.ts) like an aside (POST /api/mina/aside). No key: 503; no REP: 402; a failed call or an answer that does not
// parse: 502, not charged. Rows live in mina_messages with a conversation id; Mina's row keeps the full blocks, answers included, so questions are marked here. No XP is awarded for answers; an answer to a bank question is an attempt and moves the recommender's Elo model like a practice answer.
// The model also tags the conversation's concept from the catalogue (`concept`), used while the conversation has none; while
// it has one, question blocks are served from that concept's bank questions (lib/mina-bank.ts) and fall back to the
// model's own.
// Prompt caching (Claude path): the system prompt starts with mina-teach and the concept catalogue, the same bytes for
// every learner and turn, with a cache breakpoint after it (`cachedSystem`); the schema is the same on every turn too.
// Everything about the learner comes after. Cache reads are charged at their (much lower) price: lib/rep-spend.ts.
import {
  MINA_ERRORS,
  MINA_FILE_BYTES,
  effectiveSchoolYear,
  publicMinaBlocks,
  type MinaAnswerInput,
  type MinaAnswerResult,
  type MinaStoredBlock,
  type MinaTurn,
  type MinaTurnInput,
  type HomeSuggestion,
  type HomeSuggestions,
  type SubjectArea,
  AREA_COURSES,
} from '@app/shared';
import { and, asc, desc, eq, gte, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { minaFileParts, minaUserContent } from '../lib/mina-attachments';
import { HTTPException } from 'hono/http-exception';
import { loadPrompt } from '../ai/prompts';
import { type AppEnv, aiOff, badRequest, jsonBody, notFound, optString, userId } from '../context';
import { db } from '../db';
import { type ChatMessage, aiConfigured, chatCompletionWithUsage, unwrapJsonText } from '../lib/ai';
import { annotate, audited, recordAudit } from '../lib/audit';
import { log } from '../../../classes-server/observability.mjs';
import { companionPersona } from '../lib/companions';
import { dayIn, newId } from '../lib/ids';
import { INTEREST_TOPICS, fallbackSuggestions } from '../lib/interests';
import { TUTOR_STYLE_PROMPT, recentActivityLines } from '../lib/mina';
import { bankBlock, pickBankQuestion } from '../lib/mina-bank';
import { MINA_SCHEMA_WITH_CONCEPT, parseMinaReply } from '../lib/mina-output';
import { recommendConcepts } from '../lib/recommend/concepts';
import { loadLearner, predictor } from '../lib/recommend/model';
import { type Served, logServed } from '../lib/recommend/practice';
import { harderTarget, targetFor } from '../lib/recommend/score';
import { aiUsage, chargeAiRep } from '../lib/rep-spend';
import { attempts, courses, dimensions, lessonProgress, lessons, minaMessages, profiles, questions, conceptMastery, concepts, topics } from '../schema';
import { mark } from '../lib/marking';
import { generalContext, learnFromAnswer, practicePool } from './practice';

export const mina = new Hono<AppEnv>();

const HISTORY = 8;

/** The concept catalogue in the cached system prefix so the model can tag a conversation's concept: one line per concept (a
 *  number and the name) under its course and topic. Numbers, not concept codes, as they cost far fewer tokens (about
 *  3.9k for all 234 concepts). Built once from the DB; concepts change only with `content:load`. */
let catalogue: Promise<{ text: string; ids: string[] }> | null = null;
function conceptCatalogue() {
  catalogue ??= db
    .select({ id: concepts.id, name: concepts.name, topic: topics.name, course: courses.shortName })
    .from(concepts)
    .innerJoin(dimensions, eq(dimensions.id, concepts.dimensionId))
    .innerJoin(topics, eq(topics.id, dimensions.topicId))
    .innerJoin(courses, eq(courses.id, concepts.courseId))
    .orderBy(asc(courses.sortOrder), asc(topics.number), asc(concepts.sortOrder))
    .then((rows) => {
      const lines: string[] = [];
      let course = '';
      let topic = '';
      rows.forEach((r, i) => {
        if (r.course !== course) lines.push(`# ${(course = r.course)}`);
        if (r.topic !== topic) lines.push(`## ${(topic = r.topic)}`);
        lines.push(`${i + 1} ${r.name}`);
      });
      return { text: lines.join('\n'), ids: rows.map((r) => r.id) };
    })
    .catch((e) => {
      catalogue = null;
      throw e;
    });
  return catalogue;
}

/** What an Ask Mina turn leaves in the audit log: sizes, ids, model, timing, outcome. Never the question or the reply. */
const AI_META = {
  model: ({ request }: { request: { extra?: Record<string, any> } }) => request.extra?.ai?.model,
  latencyMs: ({ request }: { request: { extra?: Record<string, any> } }) => request.extra?.ai?.latencyMs,
  inputTokens: ({ request }: { request: { extra?: Record<string, any> } }) => request.extra?.ai?.inputTokens,
  outputTokens: ({ request }: { request: { extra?: Record<string, any> } }) => request.extra?.ai?.outputTokens,
  cacheReadTokens: ({ request }: { request: { extra?: Record<string, any> } }) => request.extra?.ai?.cacheReadTokens,
  cacheWriteTokens: ({ request }: { request: { extra?: Record<string, any> } }) => request.extra?.ai?.cacheWriteTokens,
  finish: ({ request }: { request: { extra?: Record<string, any> } }) => request.extra?.ai?.finish,
};

mina.post('/mina', bodyLimit({ maxSize: MINA_FILE_BYTES + 128 * 1024, onError: (c) => c.json({ error: 'Attachments must total 4 MiB or less.' }, 413) }), audited({
  action: 'mina.turn',
  readResult: true,
  target: ({ body, result, request }) => ({ type: 'conversation', id: result?.conversationId ?? body?.conversationId ?? request.extra?.conversationId }),
  record: {
    ...AI_META,
    surface: () => 'ask-mina',
    newConversation: ({ request }) => request.extra?.newConversation,
    historyTurns: ({ request }) => request.extra?.historyTurns,
    textLength: ({ body }) => (typeof body?.text === 'string' ? body.text.trim().length : undefined),
    blocks: ({ result }) => result?.blocks?.length,
    blockTypes: ({ result }) => (result?.blocks ? [...new Set((result.blocks as { type: string }[]).map((b) => b.type))].join(',') : undefined),
    repCost: 'result.repCost',
    validation: ({ request }) => request.extra?.validation,
    // 503 = AI off, 402 = out of REP, 502 = the model failed or did not answer in the schema.
    failure: ({ status }) => (status && status >= 400 ? status : undefined),
  },
}), async (c) => {
  const uid = userId(c);
  const multipart = c.req.header('content-type')?.startsWith('multipart/form-data');
  if (multipart && c.req.header('X-Mina-Upload') !== '1') throw badRequest('Send attachments from the chat composer.');
  const form = multipart ? await c.req.formData() : null;
  const b = form ? { text: form.get('text'), conversationId: form.get('conversationId') } : await jsonBody<MinaTurnInput>(c);
  const files = (form?.getAll('attachments') ?? []).map((file) => {
    if (typeof file === 'string') throw badRequest('Expected a file attachment.');
    return file;
  });
  const parts = await minaFileParts(files, !!process.env.ANTHROPIC_API_KEY);
  const text = (optString(b.text, 'text') ?? '').trim() || (files.length ? 'Help me understand the attached material.' : '');
  if (!text) throw badRequest('Ask Mina something');
  if (text.length > 500) throw badRequest('Keep it under 500 characters');
  const conversationId = optString(b.conversationId, 'conversationId') || newId();
  annotate({ conversationId, newConversation: !b.conversationId });

  if (aiOff(c) || !aiConfigured()) throw new HTTPException(503, { message: MINA_ERRORS.unavailable });
  const [p] = await db
    .select({ balance: profiles.repBalance, tutorStyle: profiles.tutorStyle, schoolYear: profiles.schoolYear, onboardedAt: profiles.onboardedAt, timeZone: profiles.timeZone })
    .from(profiles)
    .where(eq(profiles.userId, uid));
  const schoolYear = p ? effectiveSchoolYear(p.schoolYear, p.onboardedAt, new Date(), p.timeZone) : null;
  if ((p?.balance ?? 0) < 1) throw new HTTPException(402, { message: MINA_ERRORS.needsRep });

  const general = await generalContext(uid);
  // Scoped by user: someone else's conversation id finds no history.
  const past = await db
    .select({ role: minaMessages.role, text: minaMessages.text, blocks: minaMessages.blocks, context: minaMessages.context })
    .from(minaMessages)
    .where(and(eq(minaMessages.userId, uid), eq(minaMessages.conversationId, conversationId)))
    .orderBy(desc(minaMessages.createdAt))
    .limit(HISTORY);
  annotate({ historyTurns: past.length });
  // All of Mina's rows in this conversation, newest first: the stored concept (carried on every row) and the bank
  // questions already shown.
  const minaRows = await db
    .select({ conceptId: minaMessages.conceptId, blocks: minaMessages.blocks })
    .from(minaMessages)
    .where(and(eq(minaMessages.userId, uid), eq(minaMessages.conversationId, conversationId), eq(minaMessages.role, 'mina')))
    .orderBy(desc(minaMessages.createdAt));
  // The model tags the conversation's concept from the catalogue until the conversation has one.
  const cat = await conceptCatalogue();
  let conceptId = minaRows[0]?.conceptId ?? null;
  const lines = ['Learner context (asked from the tutor chat, no question or lesson open).'];
  if (schoolYear) lines.push(`School year: Year ${schoolYear}. Pitch the answer at this level.`);
  if (general.weakest) lines.push(`Weakest concept: ${general.weakest.name} (mastery ${general.weakest.score}/100).`);
  if (general.diagnosis) lines.push(`Latest diagnosis on ${general.diagnosis.conceptName}: ${general.diagnosis.note}`);
  if (general.lessons.length) lines.push(`Lessons on Stemina: ${general.lessons.map((l) => l.title).join(', ').slice(0, 1500)}`);
  // Left alone, the model puts the right option in the same place every time.
  lines.push(`If this reply has a question block, put its correct option at ${'ABCD'[Math.floor(Math.random() * 4)]}.`);
  const messages: ChatMessage[] = [
    { role: 'user', content: lines.join('\n') },
    ...past.reverse().map((m): ChatMessage => (m.role === 'user' ? { role: 'user', content: minaUserContent(m.text, m.context.attachments) } : { role: 'assistant', content: m.blocks ? JSON.stringify({ blocks: m.blocks }) : m.text })),
    { role: 'user', content: minaUserContent(text, parts) },
  ];
  const cachedSystem = `${loadPrompt('mina-teach')}\n\nConcept catalogue (number and name, by course and topic) for the \`concept\` field:\n${cat.text}`;
  const system = `Learner preference (always keep the JSON block pattern above): ${TUTOR_STYLE_PROMPT[p!.tutorStyle]}`;
  const ai = await chatCompletionWithUsage({ cachedSystem, system, persona: await companionPersona(uid), messages, schema: { name: 'mina_turn', schema: MINA_SCHEMA_WITH_CONCEPT }, maxTokens: 1500, timeoutMs: 40000, temperature: 0 });
  // A failed call or an answer that does not parse is neither shown, stored nor charged.
  if (!ai) throw new HTTPException(502, { message: MINA_ERRORS.failed });
  const parsed = parseMinaReply(unwrapJsonText(ai.text));
  if (parsed.error) {
    log.play.error(null, { message: 'Ask Mina returned an invalid answer', code: 'MINA_INVALID_ANSWER', operation: 'mina.turn' });
    annotate({ validation: parsed.error });
    throw new HTTPException(502, { message: MINA_ERRORS.failed });
  }
  if (!conceptId && parsed.concept !== null && Number.isInteger(parsed.concept)) conceptId = cat.ids[parsed.concept - 1] ?? null;
  let { blocks } = parsed;
  if (conceptId && blocks.some((x) => x.type === 'question')) blocks = await withBankQuestions(uid, conceptId, text, blocks, minaRows);
  // Priced at the model's cost (cache reads at their lower rate); whole REP leave the balance, the fraction carries.
  const { repCost, repBalance } = await chargeAiRep(uid, aiUsage(ai));

  const messageId = newId();
  const summary = blocks.find((x) => x.type === 'idea')?.md ?? '';
  await db.insert(minaMessages).values([
    { id: newId(), userId: uid, context: parts.length ? { attachments: parts } : {}, conversationId, role: 'user', text },
    { id: messageId, userId: uid, context: {}, conversationId, role: 'mina', text: summary, blocks, tokens: ai.totalTokens, repCost, conceptId },
  ]);
  // The first stored turn is what makes a conversation exist (nothing is kept for a turn that failed).
  if (!b.conversationId) recordAudit({ action: 'mina.conversation_start', targetType: 'conversation', targetId: conversationId, status: 200, meta: {} });
  return c.json<MinaTurn>({ conversationId, messageId, blocks: publicMinaBlocks(blocks), repCost, repBalance });
});

/**
 * Swap each question block for a bank question on the conversation's concept (practice pool, not shown in this
 * conversation yet, predicted P(correct) closest to the target), logged in recommendation_log. A block with no suitable bank question keeps the model's.
 */
async function withBankQuestions(
  uid: string,
  conceptId: string,
  text: string,
  blocks: MinaStoredBlock[],
  minaRows: { blocks: MinaStoredBlock[] | null }[],
): Promise<MinaStoredBlock[]> {
  const earlier = minaRows.flatMap((r) => (r.blocks ?? []).filter((x) => x.type === 'question').reverse());
  const shown = new Set(earlier.flatMap((x) => (x.type === 'question' && x.bankId ? [x.bankId] : [])));
  const [[m], [c], rows, l] = await Promise.all([
    db.select({ score: conceptMastery.score }).from(conceptMastery).where(and(eq(conceptMastery.userId, uid), eq(conceptMastery.conceptId, conceptId))),
    db.select({ courseId: concepts.courseId, topicId: dimensions.topicId }).from(concepts).innerJoin(dimensions, eq(dimensions.id, concepts.dimensionId)).where(eq(concepts.id, conceptId)),
    db
      .select({ id: questions.id, kind: questions.kind, difficulty: questions.difficulty, stem: questions.stem, body: questions.body, solution: questions.solution, conceptId: questions.conceptId, eloB: questions.eloB })
      .from(questions)
      .where(and(eq(questions.conceptId, conceptId), practicePool, eq(questions.kind, 'mcq'))),
    loadLearner(uid),
  ]);
  if (!c) return blocks;
  // The recommender's P(correct) (lib/recommend): closest to 0.70, or for "harder one" a step below the previous
  // question's (earlier[0], the latest shown).
  const p = await predictor(uid, c.courseId, l, new Map([[conceptId, { topicId: c.topicId, mastery: m?.score ?? null }]]));
  const pool = rows.map((q) => ({ ...q, p: p(q) }));
  const harder = /^harder one\b/i.test(text);
  const previous = earlier[0];
  const target = harder ? harderTarget(previous?.type === 'question' ? previous.p : undefined) : targetFor({});
  const served: Served[] = [];
  const out = blocks.map((x) => {
    if (x.type !== 'question') return x;
    const q = pickBankQuestion(pool, target, shown);
    if (!q) return x;
    shown.add(q.id);
    served.push({ itemId: q.id, pCorrect: q.p, score: -Math.abs(q.p - target), reason: harder ? 'harder-one' : 'difficulty-fit' });
    return bankBlock(q, x.id, q.p);
  });
  await logServed(uid, 'mina', served);
  return out;
}

mina.post('/mina/questions/:id/answer', audited({
  action: 'mina.question_answer',
  readResult: true,
  target: ({ params }) => ({ type: 'mina_question', id: params?.id }),
  record: { correct: 'result.correct' },
}), async (c) => {
  const uid = userId(c);
  const id = c.req.param('id');
  const b = await jsonBody<MinaAnswerInput>(c);
  if (!Number.isInteger(b.choice) || b.choice! < 0 || b.choice! > 3) throw badRequest('choice must be 0 to 3');
  const [row] = await db
    .select({ id: minaMessages.id, blocks: minaMessages.blocks })
    .from(minaMessages)
    .where(and(eq(minaMessages.userId, uid), sql`${minaMessages.blocks} @> ${JSON.stringify([{ type: 'question', id }])}::jsonb`));
  const q = row?.blocks?.find((x) => x.type === 'question' && x.id === id);
  if (!row || !q || q.type !== 'question') throw notFound('Question');
  if (q.choice != null) throw new HTTPException(409, { message: 'Already answered' });
  // One answer per question: the pick is kept on the block (Mina sees it in the next turn's history). Conditional on the
  // blocks as read, so of two simultaneous answers only one is stored and counted below.
  const [stored] = await db
    .update(minaMessages)
    .set({ blocks: row.blocks!.map((x) => (x === q ? { ...x, choice: b.choice } : x)) })
    .where(and(eq(minaMessages.id, row.id), sql`${minaMessages.blocks} = ${JSON.stringify(row.blocks)}::jsonb`))
    .returning({ id: minaMessages.id });
  if (!stored) throw new HTTPException(409, { message: 'Already answered' });
  // A bank question's answer counts like a practice answer: an attempt (no practice set) and the Elo update.
  const [bq] = q.bankId ? await db.select().from(questions).where(and(eq(questions.id, q.bankId), practicePool)) : [];
  if (bq) {
    const response = { kind: 'mcq' as const, choice: b.choice! };
    const m = mark({ kind: bq.kind, marks: bq.marks, body: bq.body, steps: bq.steps }, response);
    const [a] = await db
      .insert(attempts)
      .values({ id: newId(), userId: uid, questionId: bq.id, response, correct: m.correct, marksAwarded: m.marksAwarded, marksTotal: m.marksTotal, stepResults: m.steps, hintsUsed: 0, choice: m.choice })
      .returning();
    await learnFromAnswer(uid, bq, a);
  }
  return c.json<MinaAnswerResult>({ correct: b.choice === q.answer, answer: q.answer, explain: q.explain });
});

/** Today's chips per learner: one entry per user, replaced when the day or their interests change. Saves a model call
 * on every Home visit. Only model answers are kept; the fallback is cheap to rebuild. */
const suggestionCache = new Map<string, { key: string; suggestions: HomeSuggestion[] }>();
const AREAS: SubjectArea[] = ['maths', 'physics', 'chemistry', 'biology'];
export const SUGGEST_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['suggestions'],
  properties: {
    suggestions: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['label', 'prompt', 'area'],
        properties: { label: { type: 'string' }, prompt: { type: 'string' }, area: { anyOf: [{ type: 'string', enum: AREAS }, { type: 'null' }] } },
      },
    },
  },
};

/** What the learner did in the last `days` days, as short lines for the suggestions message: practice per concept,
 * lessons opened or finished, and their own Ask Mina questions, most recent first. */
export async function recentActivity(uid: string, timeZone: string, days = 7, now = new Date()): Promise<string[]> {
  const since = new Date(now.getTime() - days * 86_400_000);
  const last = sql<Date>`max(${attempts.createdAt})`;
  const [practice, read, asked] = await Promise.all([
    db
      .select({ concept: concepts.name, questions: sql<number>`count(*)::int`, correct: sql<number>`count(*) filter (where ${attempts.correct})::int`, last })
      .from(attempts)
      .innerJoin(questions, eq(questions.id, attempts.questionId))
      .innerJoin(concepts, eq(concepts.id, questions.conceptId))
      .where(and(eq(attempts.userId, uid), gte(attempts.createdAt, since)))
      .groupBy(concepts.id, concepts.name)
      .orderBy(desc(last))
      .limit(6),
    db
      .select({ title: lessons.title, completedAt: lessonProgress.completedAt, at: lessonProgress.updatedAt })
      .from(lessonProgress)
      .innerJoin(lessons, eq(lessons.id, lessonProgress.lessonId))
      .where(and(eq(lessonProgress.userId, uid), gte(lessonProgress.updatedAt, since)))
      .orderBy(desc(lessonProgress.updatedAt))
      .limit(5),
    db
      .select({ text: minaMessages.text, at: minaMessages.createdAt })
      .from(minaMessages)
      .where(and(eq(minaMessages.userId, uid), eq(minaMessages.role, 'user'), gte(minaMessages.createdAt, since)))
      .orderBy(desc(minaMessages.createdAt))
      .limit(5),
  ]);
  return recentActivityLines(
    {
      practice: practice.map((r) => ({ ...r, last: new Date(r.last) })),
      lessons: read.map((r) => ({ title: r.title, finished: r.completedAt != null, at: r.at })),
      asked,
    },
    now,
    timeZone,
    days,
  );
}

/** The model's usable chips (at most 6), or null when none are usable. */
function parseSuggestions(raw: unknown): HomeSuggestion[] | null {
  const list = (raw as { suggestions?: unknown } | null)?.suggestions;
  if (!Array.isArray(list)) return null;
  const out: HomeSuggestion[] = [];
  for (const x of list as Record<string, unknown>[]) {
    const label = typeof x?.label === 'string' ? x.label.trim() : '';
    const prompt = typeof x?.prompt === 'string' ? x.prompt.trim() : '';
    if (!label || label.length > 60 || !prompt || prompt.length > 500) continue;
    out.push({ label, prompt, area: AREAS.includes(x.area as SubjectArea) ? (x.area as SubjectArea) : null });
  }
  return out.length ? out.slice(0, 6) : null;
}

mina.get('/home/suggestions', async (c) => {
  const uid = userId(c);
  const [p] = await db
    .select({ year: profiles.schoolYear, onboardedAt: profiles.onboardedAt, areas: profiles.interestAreas, topicIds: profiles.interestTopicIds, timeZone: profiles.timeZone, courseIds: profiles.courseIds })
    .from(profiles)
    .where(eq(profiles.userId, uid));
  const year = p ? effectiveSchoolYear(p.year, p.onboardedAt, new Date(), p.timeZone) : null;
  const areas = (p?.areas ?? []).filter((a) => AREAS.includes(a));
  // Ids from before the coarse topics (seeded learners) are ignored.
  const topics = INTEREST_TOPICS.filter((t) => p?.topicIds.includes(t.id));
  // The recommender's top concepts and why: the model's inputs, the fallback chips and part of the cache key, so the
  // chips change when the recommendation does. aiOff is in the key so the dev no-AI header never gets cached AI chips.
  const ranked = await recommendConcepts(uid, p?.courseIds ?? []);
  const recommended = ranked.slice(0, 3).map((r) => ({ name: r.name, area: AREA_COURSES.find((x) => x.id === r.courseId)?.area ?? null, reason: r.reason, started: r.started, text: r.text, ask: r.ask }));
  const off = aiOff(c);
  const key = [dayIn(p?.timeZone ?? 'Australia/Adelaide'), year, areas.join(), topics.map((t) => t.id).join(), ranked.slice(0, 3).map((r) => `${r.conceptId}:${r.reason}`).join(), off].join('|');
  const hit = suggestionCache.get(uid);
  if (hit?.key === key) return c.json<HomeSuggestions>({ suggestions: hit.suggestions });

  if (!off && aiConfigured()) {
    const general = await generalContext(uid);
    const lines = [`School year: ${year ? `Year ${year}` : 'not given'}.`, `Subjects they like: ${areas.join(', ') || 'none picked'}.`];
    if (topics.length) lines.push(`Topics they like: ${topics.map((t) => `${t.name} (${t.area})`).join(', ')}.`);
    if (general.weakest) lines.push(`Weakest concept: ${general.weakest.name} (mastery ${general.weakest.score}/100).`);
    if (general.diagnosis) lines.push(`Latest diagnosis on ${general.diagnosis.conceptName}: ${general.diagnosis.note}`);
    if (recommended.length) lines.push(`Recommended concepts, best first, with why: ${recommended.map((r) => `${r.name} (${r.area ?? 'any subject'}): ${r.text}`).join('; ')}.`);
    lines.push('Recent activity (last 7 days):', ...(await recentActivity(uid, p?.timeZone ?? 'Australia/Adelaide')));
    // Not charged: these chips are part of the home page, not an answer.
    const ai = await chatCompletionWithUsage({ prompt: 'mina-suggest', persona: await companionPersona(uid), user: lines.join('\n'), schema: { name: 'home_suggestions', schema: SUGGEST_SCHEMA }, maxTokens: 600, timeoutMs: 15000, temperature: 0.7 });
    let parsed: HomeSuggestion[] | null = null;
    // A thrown call (timeout, API error) is already logged in lib/ai.ts; these lines cover the rest.
    if (!ai) console.warn('Home suggestions: no model answer (failed, refused or empty), using fallback chips');
    else {
      try {
        parsed = parseSuggestions(JSON.parse(unwrapJsonText(ai.text)));
        if (!parsed) console.warn('Home suggestions: no usable chip in the model answer, using fallback chips:', ai.text.slice(0, 300));
      } catch {
        console.warn('Home suggestions: model answer is not JSON, using fallback chips:', ai.text.slice(0, 300));
      }
    }
    if (parsed) {
      suggestionCache.set(uid, { key, suggestions: parsed });
      return c.json<HomeSuggestions>({ suggestions: parsed });
    }
  }
  return c.json<HomeSuggestions>({ suggestions: fallbackSuggestions(year, areas, topics.map((t) => t.id), recommended) });
});
