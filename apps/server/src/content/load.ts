// Load content into the database: `pnpm content:load [course-id] [--prune]` in apps/server.
// Upserts the four area courses (read.ts) with their topics, dimensions, concepts, lessons and questions. Without
// --prune nothing is deleted (deleting a concept or question also deletes learners' mastery and attempts); with --prune,
// rows of the loaded courses that are no longer in the content are deleted.
import { and, eq, getTableColumns, notInArray, sql as raw } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';
import { db, sql } from '../db';
import { courses, dimensions, lessons, questions, concepts, topics } from '../schema';
import { arrangeBody, arrangeSection } from './arrange';
import { readContent, type LoadedCourse } from './read';

/** Insert or update many rows by primary key `id` in one statement per chunk. `keep` overrides the update of some columns. */
async function upsertMany<T extends PgTable>(table: T, rows: T['$inferInsert'][], keep: Record<string, unknown> = {}) {
  if (!rows.length) return;
  const cols = getTableColumns(table);
  const keys = Object.keys(rows[0]).filter((k) => k !== 'id');
  const set = { ...Object.fromEntries(keys.map((k) => [k, raw.raw(`excluded."${cols[k].name}"`)])), ...keep };
  for (let i = 0; i < rows.length; i += 500)
    await db
      .insert(table)
      .values(rows.slice(i, i + 500) as never)
      .onConflictDoUpdate({ target: (cols as Record<string, never>).id, set: set as never });
}

async function loadCourse({ course, lessons: ls, questionSets }: LoadedCourse, prune: boolean) {
  await upsertMany(courses, [{ id: course.id, name: course.name, shortName: course.shortName, area: course.area, arenaScopes: course.arenaScopes, sortOrder: course.sortOrder }]);

  const topicRows: (typeof topics.$inferInsert)[] = [];
  const dimRows: (typeof dimensions.$inferInsert)[] = [];
  const conceptRows: (typeof concepts.$inferInsert)[] = [];
  const conceptTopic = new Map<string, string>();
  for (const t of course.topics) {
    const topicId = `${course.id}/t${t.number}`;
    topicRows.push({ id: topicId, courseId: course.id, number: t.number, name: t.name });
    for (const d of t.dimensions) {
      const dimId = `${course.id}/${d.slug}`;
      dimRows.push({ id: dimId, courseId: course.id, topicId, name: d.name, sortOrder: dimRows.length });
      for (const s of d.concepts) {
        conceptTopic.set(s.code, topicId);
        conceptRows.push({ id: `${course.id}/${s.code}`, courseId: course.id, dimensionId: dimId, code: s.code, name: s.name, sortOrder: conceptRows.length });
      }
    }
  }
  const conceptIds = conceptRows.map((s) => s.id);
  const lessonRows = ls.map((l, i) => ({
    id: `${course.id}/${l.slug}`,
    courseId: course.id,
    conceptId: `${course.id}/${l.concept}`,
    title: l.title,
    summary: l.summary,
    minutes: l.minutes,
    xp: l.xp ?? 120,
    sections: l.sections.map((s, j) => arrangeSection(s, `${l.slug}/${j}`)),
    sortOrder: l.order ?? conceptIds.indexOf(`${course.id}/${l.concept}`) * 100 + i,
  }));
  const questionRows = questionSets.flatMap((set) =>
    set.questions.map((q) => ({
      id: `${course.id}/${set.concept}/${q.slug}`,
      courseId: course.id,
      topicId: conceptTopic.get(set.concept)!,
      conceptId: `${course.id}/${set.concept}`,
      kind: q.kind,
      difficulty: q.difficulty,
      marks: q.marks,
      stem: q.stem,
      body: arrangeBody(q.body, `${set.concept}/${q.slug}`),
      steps: q.steps ?? [],
      hints: q.hints ?? [],
      solution: q.solution,
      arena: !!q.arena,
      source: q.source ?? null,
      // The Elo prior (lib/recommend/elo.ts); answers move it, and a reload never resets a calibrated one.
      eloB: 0.8 * (q.difficulty - 3),
    })),
  );
  await upsertMany(topics, topicRows);
  await upsertMany(dimensions, dimRows);
  await upsertMany(concepts, conceptRows);
  await upsertMany(lessons, lessonRows);
  await upsertMany(questions, questionRows, { eloB: raw`case when ${questions.eloN} > 0 then ${questions.eloB} else excluded."elo_b" end` });

  if (prune) {
    const keep = (ids: string[]) => (ids.length ? ids : ['__none__']);
    await db.delete(questions).where(and(eq(questions.courseId, course.id), notInArray(questions.id, keep(questionRows.map((r) => r.id)))));
    await db.delete(lessons).where(and(eq(lessons.courseId, course.id), notInArray(lessons.id, keep(lessonRows.map((r) => r.id)))));
    await db.delete(concepts).where(and(eq(concepts.courseId, course.id), notInArray(concepts.id, keep(conceptIds))));
    await db.delete(dimensions).where(and(eq(dimensions.courseId, course.id), notInArray(dimensions.id, keep(dimRows.map((r) => r.id)))));
    await db.delete(topics).where(and(eq(topics.courseId, course.id), notInArray(topics.id, keep(topicRows.map((r) => r.id)))));
  }
  return { concepts: conceptRows.length, lessons: lessonRows.length, questions: questionRows.length };
}

export async function loadContent(opts: { only?: string; prune?: boolean; quiet?: boolean } = {}) {
  const log = opts.quiet ? () => {} : console.log;
  const loaded = await readContent(opts.only);
  for (const lc of loaded) {
    const n = await loadCourse(lc, !!opts.prune);
    log(`content ${lc.course.id}: ${n.concepts} concepts, ${n.lessons} lessons, ${n.questions} questions`);
  }
  return loaded.length;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  await loadContent({ only: args.find((a) => !a.startsWith('--')), prune: args.includes('--prune') });
  await sql.end();
}
