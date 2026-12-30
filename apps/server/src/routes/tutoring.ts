// Workstream A: tutoring request form (Tutoring board). Learners send and see their own requests; staff with
// tutoring.manage list every request (with the learner's mastery when they chose to share it) and update its status.
import { TUTORING_TIMES, type TutoringRequestInput, type TutoringRequestMine, type TutoringRequestView, type TutoringStatus } from '@app/shared';
import { and, desc, eq, inArray, isNull, or } from 'drizzle-orm';
import { Hono } from 'hono';
import { type AppEnv, badRequest, jsonBody, notFound, optString, requirePermission, userId } from '../context';
import { db } from '../db';
import { audited } from '../lib/audit';
import { newId } from '../lib/ids';
import { getProfile, profileView } from '../lib/progress';
import { courses, members, profiles, conceptMastery, concepts, tutoringRequests, user } from '../schema';

export const tutoring = new Hono<AppEnv>();

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const STATUSES: TutoringStatus[] = ['new', 'contacted', 'matched', 'closed'];

tutoring.post('/tutoring/requests', async (c) => {
  const uid = userId(c);
  const b = await jsonBody<TutoringRequestInput>(c);
  const p = await getProfile(uid);
  const courseIds = [...new Set(Array.isArray(b.courseIds) ? b.courseIds : [])];
  if (!courseIds.length) throw badRequest('Pick at least one subject');
  if (courseIds.some((x) => !p?.courseIds.includes(x))) throw badRequest('Unknown subject');
  const times = [...new Set(Array.isArray(b.times) ? b.times : [])];
  if (!times.length) throw badRequest('Pick at least one time');
  if (times.some((t) => !(TUTORING_TIMES as readonly string[]).includes(t))) throw badRequest('Unknown time');
  const email = (optString(b.email, 'email') ?? '').trim();
  if (!EMAIL.test(email) || email.length > 200) throw badRequest('Enter your email');
  const parentEmail = optString(b.parentEmail, 'parentEmail')?.trim() || null;
  if (parentEmail && (!EMAIL.test(parentEmail) || parentEmail.length > 200)) throw badRequest('Check the parent email');
  const notes = optString(b.notes, 'notes')?.trim() || null;
  if (notes && notes.length > 2000) throw badRequest('Keep the note under 2,000 characters');
  const id = newId();
  await db.insert(tutoringRequests).values({ id, userId: uid, courseIds, times, email, parentEmail, notes, shareMastery: !!b.shareMastery });
  return c.json({ id });
});

/** The signed-in learner's own requests, newest first. */
tutoring.get('/tutoring/requests/mine', async (c) => {
  const rows = await db.select().from(tutoringRequests).where(eq(tutoringRequests.userId, userId(c))).orderBy(desc(tutoringRequests.createdAt)).limit(20);
  const names = await courseNames(rows.flatMap((r) => r.courseIds));
  return c.json<TutoringRequestMine[]>(
    rows.map((r) => ({ id: r.id, courseNames: r.courseIds.map((x) => names.get(x) ?? x), times: r.times, status: r.status, createdAt: r.createdAt.toISOString() })),
  );
});

tutoring.get('/tutoring/requests', async (c) => {
  requirePermission(c.get('member'), 'tutoring.manage');
  const rows = await db
    .select({ r: tutoringRequests, name: user.name, profile: profiles })
    .from(tutoringRequests)
    .innerJoin(user, eq(user.id, tutoringRequests.userId))
    .innerJoin(profiles, eq(profiles.userId, tutoringRequests.userId))
    .innerJoin(members, eq(members.userId, user.id))
    .where(eq(members.orgId, c.get('member').orgId))
    .orderBy(desc(tutoringRequests.createdAt))
    .limit(200);
  const names = await courseNames(rows.flatMap((x) => x.r.courseIds));
  // Mastery only for learners who ticked "Share my mastery map with the tutor".
  const shared = rows.filter((x) => x.r.shareMastery).map((x) => x.r.userId);
  const scores = shared.length
    ? await db
        .select({ userId: conceptMastery.userId, name: concepts.name, courseId: concepts.courseId, score: conceptMastery.score })
        .from(conceptMastery)
        .innerJoin(concepts, eq(concepts.id, conceptMastery.conceptId))
        .where(inArray(conceptMastery.userId, [...new Set(shared)]))
    : [];
  return c.json<TutoringRequestView[]>(
    rows.map(({ r, name, profile }) => {
      const mine = r.shareMastery ? scores.filter((s) => s.userId === r.userId && r.courseIds.includes(s.courseId)) : [];
      const avg = (courseId: string) => {
        const xs = mine.filter((s) => s.courseId === courseId).map((s) => s.score);
        return xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null;
      };
      return {
        id: r.id,
        learner: { name, handle: profile.handle, courseLabel: profileView(profile).courseLabel },
        courses: r.courseIds.map((id) => ({ id, name: names.get(id) ?? id, score: r.shareMastery ? avg(id) : null })),
        times: r.times,
        email: r.email,
        parentEmail: r.parentEmail,
        notes: r.notes,
        shareMastery: r.shareMastery,
        weak: [...mine].sort((a, b) => a.score - b.score).slice(0, 3).map((s) => ({ name: s.name, score: s.score })),
        tutor: r.tutorId == null ? null : r.tutorId === userId(c) ? 'me' : 'other',
        status: r.status,
        createdAt: r.createdAt.toISOString(),
      };
    }),
  );
});

tutoring.patch('/tutoring/requests/:id', audited({
  action: 'tutoring.status',
  target: ({ params }) => ({ type: 'tutoring_request', id: params?.id }),
  record: { status: ({ body }) => body?.status },
}), async (c) => {
  requirePermission(c.get('member'), 'tutoring.manage');
  const { status } = await jsonBody<{ status: TutoringStatus }>(c);
  if (!status || !STATUSES.includes(status)) throw badRequest('Unknown status');
  const uid = userId(c);
  const [row] = await db.update(tutoringRequests).set({ status, tutorId: status === 'matched' ? uid : null })
    .where(and(eq(tutoringRequests.id, c.req.param('id')), or(isNull(tutoringRequests.tutorId), eq(tutoringRequests.tutorId, uid)),
      inArray(tutoringRequests.userId, db.select({ id: members.userId }).from(members).where(eq(members.orgId, c.get('member').orgId))))).returning({ id: tutoringRequests.id });
  if (!row) throw notFound('Request');
  return c.json({ ok: true });
});

/** Course names for ids; an id with no course row (an old request) shows as itself. */
async function courseNames(ids: string[]) {
  const unique = [...new Set(ids)];
  const rows = unique.length ? await db.select({ id: courses.id, name: courses.name }).from(courses).where(inArray(courses.id, unique)) : [];
  return new Map(unique.map((id) => [id, rows.find((r) => r.id === id)?.name ?? id]));
}
