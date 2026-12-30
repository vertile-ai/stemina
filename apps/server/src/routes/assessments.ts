// Teacher-authored assignments use the Play tutoring roster. Classes has its own roster and records.
import { can, type Assessment, type AssessmentList, type AssessmentQuestion } from '@app/shared';
import { and, desc, eq, inArray, or } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { assessmentSettings, autoMark, field, hasAnswer, publicQuestion, readAnswer, readQuestions, readReview } from '../../../classes-server/assessment.mjs';
import { type AppEnv, badRequest, jsonBody, notFound, requirePermission, userId } from '../context';
import { db } from '../db';
import { audited } from '../lib/audit';
import { mark } from '../lib/marking';
import { newId } from '../lib/ids';
import { members, profiles, questions as bank, playAssessments as table, tutoringRequests, user } from '../schema';

export const assessments = new Hono<AppEnv>();
assessments.onError((err) => {
  if ('status' in err && err.status === 400) throw badRequest(err.message);
  throw err;
});

function roster(teacher: string, org: string) {
  return db.selectDistinct({ id: user.id, name: user.name }).from(tutoringRequests)
    .innerJoin(user, eq(user.id, tutoringRequests.userId)).innerJoin(members, eq(members.userId, user.id))
    .where(and(eq(members.orgId, org), eq(tutoringRequests.tutorId, teacher), eq(tutoringRequests.status, 'matched')));
}

assessments.get('/assessments', async c => {
  const member = c.get('member');
  const uid = member.user.id;
  const staff = can(member.role, 'tutoring.manage');
  const students = staff ? await roster(uid, member.orgId) : [];
  const rows = await db.select().from(table).where(staff ? or(eq(table.teacher, uid), eq(table.student, uid)) : eq(table.student, uid)).orderBy(desc(table.id));
  return c.json<AssessmentList>({ students, items: rows.map(row => {
    const { title, due, status, assessmentType, reminder } = row.record;
    return { id: row.id, title, due, status, assessmentType, reminder: row.student === uid && reminder?.due === due ? reminder?.text : undefined };
  }) });
});

async function courseBank(teacher: string, org: string, student: string, ids?: string[]) {
  if (!(await roster(teacher, org)).some(s => s.id === student)) throw notFound('Student');
  const [profile] = await db.select({ courses: profiles.courseIds }).from(profiles).where(eq(profiles.userId, student));
  if (!profile?.courses.length) return [];
  return db.select().from(bank).where(and(eq(bank.arena, false), inArray(bank.courseId, profile.courses),
    ids ? inArray(bank.id, ids) : undefined)).orderBy(bank.id);
}

assessments.get('/assessments/bank/:student', async c => {
  const member = c.get('member');
  requirePermission(member, 'tutoring.manage');
  const rows = await courseBank(member.user.id, member.orgId, c.req.param('student'));
  return c.json(rows.map(q => ({ id: q.id, prompt: q.stem, marks: q.marks })));
});

function bankQuestion(q: typeof bank.$inferSelect, marks: number): AssessmentQuestion {
  if (!Number.isInteger(marks) || marks < 1 || marks > 100) throw badRequest('Use 1–100 marks.');
  const body = q.body;
  const key = mark(q, {kind: 'mcq', choice: -1});
  const options = body.kind === 'mcq' || body.kind === 'numeric' ? body.options : undefined;
  const instructions = body.kind === 'label' ? 'Name each numbered marker using these terms: ' + body.terms.join(', ')
    : body.kind === 'numeric' ? [body.unit && 'Unit: ' + body.unit, body.sigFigs && 'Significant figures: ' + body.sigFigs].filter(Boolean).join(' · ') : '';
  const prompt = instructions ? q.stem + '\n\n' + instructions : q.stem;
  return { bankId: q.id, prompt, marks, figure: body.figure, solution: q.solution,
    optionFigures: body.kind === 'mcq' ? body.optionFigures : undefined,
    ...(options && key.correctIndex !== null ? {kind: 'choice', options, correct: [key.correctIndex]} :
      {kind: body.kind === 'worked' ? 'extended' : 'short', options: [], answer: key.correctAnswer}) };
}

assessments.post('/assessments', audited({
  action: 'assessment.create',
  target: ({ body }) => ({ type: 'assessment', subject: body?.student }),
  record: { questions: ({ body }) => body?.questions?.length, due: ({ body }) => body?.due },
}), async c => {
  const member = c.get('member');
  requirePermission(member, 'tutoring.manage');
  const b = await jsonBody<Assessment & {student: string}>(c);
  if (!(await roster(member.user.id, member.orgId)).some(s => s.id === b.student)) throw badRequest('Choose one of your matched students.');
  if (!Array.isArray(b.questions) || b.questions.length > 60) throw badRequest('Use up to 60 questions.');
  const ids = b.questions.map(q => q?.bankId).filter((id): id is string => typeof id === 'string');
  const source = ids.length ? await courseBank(member.user.id, member.orgId, b.student!, ids) : [];
  const questions = b.questions.map(q => {
    if (!q?.bankId) return readQuestions([q])[0];
    const row = source.find(item => item.id === q.bankId);
    if (!row) throw notFound('Bank question');
    return bankQuestion(row, Number(q.marks));
  });
  if (!questions.length || questions.some(q => 'parts' in q)) throw badRequest('Use one or more questions from the editor.');
  const due = b.due || null;
  if (due && (!/^\d{4}-\d{2}-\d{2}$/.test(due) || !Number.isFinite(Date.parse(due)) || new Date(due).toISOString().slice(0, 10) !== due)) throw badRequest('Choose a valid due date.');
  const id = newId();
  const record: Assessment = { ...assessmentSettings(b), title: field(b.title, 160), due, status: 'Assigned', questions,
    answers: questions.map(() => ({ text: '' })), review: questions.map(() => null) };
  await db.insert(table).values({ id, teacher: member.user.id, student: b.student!, record });
  return c.json({ id });
});

assessments.get('/assessments/:id', async c => {
  const uid = userId(c);
  const [row] = await db.select().from(table).where(eq(table.id, c.req.param('id')));
  if (!row || (row.teacher !== uid && row.student !== uid)) throw notFound('Assessment');
  const teacher = row.teacher === uid;
  if (teacher) requirePermission(c.get('member'), 'tutoring.manage');
  const record = row.record;
  const released = (i: number) => teacher || record.status === 'Reviewed' || !!record.answers[i].locked;
  return c.json({ ...record, teacher, questions: record.questions.map((q, i) => released(i) ? q : publicQuestion(q)),
    review: record.review.map((mark, i) => released(i) ? mark : null) });
});

assessments.post('/assessments/:id/:action', audited({
  // Only a hand-in and a release are audited; saving an answer or a check is not.
  action: (ctx) => ({ submit: 'assessment.submit', release: 'assessment.release' } as Record<string, string>)[ctx.params?.action ?? ''],
  target: ({ params }) => ({ type: 'assessment', id: params?.id }),
}), async c => {
  const uid = userId(c);
  const action = c.req.param('action');
  const b = await jsonBody<{ index: number; answer: object; review: unknown }>(c);
  return db.transaction(async tx => {
    const [row] = await tx.select().from(table).where(eq(table.id, c.req.param('id'))).for('update');
    if (!row || (row.student !== uid && row.teacher !== uid)) throw notFound('Assessment');
    const record = row.record;
    if (action === 'release') {
      requirePermission(c.get('member'), 'tutoring.manage');
      if (row.teacher !== uid || record.status !== 'Submitted') throw badRequest('Choose submitted work from your student.');
      record.review = readReview(record, b.review, false);
      record.status = 'Reviewed';
    } else {
      if (row.student !== uid) throw new HTTPException(403, { message: 'Only the assigned learner can submit.' });
      if (record.status !== 'Assigned') throw badRequest('Already handed in.');
      if (action === 'answer' || action === 'check') {
        const i = b.index!;
        if (!Number.isInteger(i) || !record.questions[i] || !b.answer || typeof b.answer !== 'object') throw badRequest('Choose a question and answer.');
        const a = record.answers[i];
        if (a.locked) throw badRequest('This answer has been submitted.');
        readAnswer(record.questions[i], a, b.answer);
        if (action === 'check') {
          if (record.reviewMode !== 'immediate' || !hasAnswer({ ...a, files: [] })) throw badRequest('Answer this question before review.');
          a.locked = true;
          const mark = autoMark(record.questions[i], a);
          record.review[i] = mark === null ? null : { mark, feedback: '', auto: true };
        }
      } else if (action === 'submit') {
        if (!record.answers.every(a => hasAnswer({ ...a, files: [] }))) throw badRequest('Answer every question before handing in.');
        record.review = record.questions.map((q, i) => {
          const mark = autoMark(q, record.answers[i]);
          return mark === null ? null : { mark, feedback: '', auto: true };
        });
        record.status = record.review.every(Boolean) ? 'Reviewed' : 'Submitted';
      } else throw notFound('Action');
    }
    await tx.update(table).set({ record }).where(eq(table.id, row.id));
    return c.json({ ok: true });
  });
});
