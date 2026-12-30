// Reads and validates the content in packages/content (no database). Used by load.ts and by `pnpm content:check`, so
// authoring mistakes fail before anything is written.
//
// Lessons and questions are authored in source folders (courses/<id>/ and packs/<id>/). Play has one course per
// subject area of the public catalogue (topics.ts): the course id is the area slug, each catalogue topic is one topic
// and one map row (dimension), and every concept filed under the area brings the lessons and questions of the folder
// that authors it. Exam packs (definePack with `attach`) add their questions and tips to the concepts they name.
import { readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { CourseDef, CurriculumOrder, LessonDef, PackDef, PublicArea, QuestionSet, TopicDef } from '@app/content';
import { PLACEMENTS_BY_SLUG, type Placement } from '@app/content/curriculum';
import ORDERS from '@app/content/orders';
import { checkClassesTopics } from '@app/content/classes-topics';
import { AREA_COURSES, PLACED_SYSTEMS, SENIOR_SUBJECTS, type SubjectArea } from '@app/shared';

export const CONTENT_DIR = path.resolve(import.meta.dirname, '../../../../packages/content');
export const COURSES_DIR = path.join(CONTENT_DIR, 'courses');
export const PACKS_DIR = path.join(CONTENT_DIR, 'packs');
/** The public catalogue: every concept filed by topic, whatever folder it was written in. */
export const TOPICS_FILE = path.join(CONTENT_DIR, 'topics.ts');

/** One authored folder: a course folder or a pack. */
export interface Source {
  dir: string; // 'courses/sace-chemistry', 'packs/vce-exam-chemistry'
  def: CourseDef | PackDef;
  lessons: LessonDef[];
  questionSets: QuestionSet[];
}

/** A Play course: one subject area of topics.ts. */
export interface AreaCourseDef {
  id: string; // 'mathematics'
  name: string; // 'Mathematics'
  shortName: string;
  area: SubjectArea;
  sortOrder: number;
  /** Ranked Arena scopes beyond the whole course: mathematics has one per strand ('Calculus'). */
  arenaScopes: { label: string; hint: string; topics: number[] }[];
  /** Topic n (1-based position in the area) has one dimension, slug = the catalogue topic's slug. */
  topics: TopicDef[];
}

export interface LoadedCourse {
  course: AreaCourseDef;
  lessons: LessonDef[];
  questionSets: QuestionSet[];
}

const importDefault = async <T>(file: string): Promise<T> => (await import(pathToFileURL(file).href)).default as T;

const tsFiles = (dir: string) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.ts')).sort() : []);

const isExam = (s: Source) => 'attach' in s.def && !!s.def.attach;
const codesOf = (ts: TopicDef[]) => ts.flatMap((t) => t.dimensions.flatMap((d) => d.concepts.map((s) => s.code)));

/** Every course and pack folder, each validated on its own (problems are added to `errors`). */
export async function readSources(errors: string[] = []): Promise<Source[]> {
  const out: Source[] = [];
  for (const [kind, file] of [
    ['courses', 'course.ts'],
    ['packs', 'pack.ts'],
  ] as const) {
    const root = path.join(CONTENT_DIR, kind);
    for (const name of readdirSync(root).sort()) {
      const base = path.join(root, name);
      if (!existsSync(path.join(base, file))) continue;
      const def = await importDefault<CourseDef | PackDef>(path.join(base, file));
      const lessons = await Promise.all(tsFiles(path.join(base, 'lessons')).map((f) => importDefault<LessonDef>(path.join(base, 'lessons', f))));
      const questionSets = await Promise.all(tsFiles(path.join(base, 'questions')).map((f) => importDefault<QuestionSet>(path.join(base, 'questions', f))));
      const src: Source = { dir: `${kind}/${name}`, def, lessons, questionSets };
      errors.push(...validate(src));
      if (def.id !== name) errors.push(`${src.dir}: id ${def.id} must match its folder`);
      if (isExam(src) && (def.topics.length || lessons.length)) errors.push(`${src.dir}: an exam pack (attach) has questions and tips only, no topics or lessons`);
      out.push(src);
    }
  }
  return out;
}

/** The Play courses (all four, or the one whose id is `only`), built from topics.ts and the source folders. */
export async function readContent(only?: string): Promise<LoadedCourse[]> {
  const errors: string[] = [];
  const sources = await readSources(errors);
  const areas = await importDefault<PublicArea[]>(TOPICS_FILE);
  const authored = sources.filter((s) => !isExam(s));
  errors.push(...checkTopics(areas, authored.flatMap((s) => s.def.topics)));
  errors.push(...checkPlacements(areas, PLACEMENTS_BY_SLUG));
  // The recommender and onboarding read PLACED_SYSTEMS instead of scanning the placements.
  const placed = [...new Set(Object.values(PLACEMENTS_BY_SLUG).flat().map((p) => p.system).filter((s) => s !== 'ac9'))].sort().join();
  if (placed !== [...PLACED_SYSTEMS].sort().join()) errors.push(`curriculum.ts places senior systems ${placed}; PLACED_SYSTEMS in packages/shared says ${PLACED_SYSTEMS.join()}`);
  errors.push(...checkOrders(areas, ORDERS));
  errors.push(...checkClassesTopics());
  if (areas.map((a) => a.slug).join() !== AREA_COURSES.map((c) => c.id).join()) errors.push(`topics.ts: the areas must be ${AREA_COURSES.map((c) => c.id).join(', ')}, in that order (AREA_COURSES in packages/shared)`);
  // An exam pack's question or tip for a concept no folder authors would be dropped silently.
  const known = new Set(authored.flatMap((s) => codesOf(s.def.topics)));
  for (const s of sources.filter(isExam))
    for (const code of new Set([...s.questionSets.map((q) => q.concept), ...Object.keys((s.def as PackDef).attach!.tips ?? {})]))
      if (!known.has(code)) errors.push(`${s.dir}: no folder authors concept ${code}, which its questions or tips name`);
  const out: LoadedCourse[] = [];
  if (!errors.length)
    for (const [i, a] of areas.entries()) {
      if (only && a.slug !== only) continue;
      const r = buildArea(a, i, sources);
      if (typeof r === 'string') errors.push(r);
      else out.push(r);
    }
  if (only && !errors.length && !out.length) errors.push(`no course ${only}; the courses are ${areas.map((a) => a.slug).join(', ')}`);
  if (errors.length) throw new Error(`Content has ${errors.length} problem(s):\n  ${errors.join('\n  ')}`);
  return out;
}

/** topics.ts must file every authored concept exactly once, under slugs that are unique where they share a URL. */
export function checkTopics(areas: PublicArea[], authored: TopicDef[]): string[] {
  const errors: string[] = [];
  const known = new Set(codesOf(authored));
  const filed = new Map<string, string>();
  const dup = (xs: string[]) => xs.filter((x, i) => xs.indexOf(x) !== i);
  for (const s of dup(areas.map((a) => a.slug))) errors.push(`topics.ts: area ${s} is listed twice`);
  for (const a of areas) {
    for (const s of dup(a.topics.map((t) => t.slug))) errors.push(`topics.ts: ${a.slug}/${s} is listed twice`);
    for (const t of a.topics)
      for (const code of t.concepts) {
        const at = `${a.slug}/${t.slug}`;
        if (!known.has(code)) errors.push(`topics.ts: ${at} lists ${code}, which no course or pack has`);
        else if (filed.has(code)) errors.push(`topics.ts: ${code} is in ${filed.get(code)} and ${at}`);
        filed.set(code, at);
      }
  }
  for (const code of known) if (!filed.has(code)) errors.push(`topics.ts: ${code} is not filed under any topic`);
  return errors;
}

/** curriculum.ts must place only topics of topics.ts, under senior subjects of their own system. */
export function checkPlacements(areas: PublicArea[], bySlug: Record<string, Placement[]>): string[] {
  const errors: string[] = [];
  const topicConcepts = new Map(areas.flatMap((a) => a.topics.map((t) => [`${a.slug}/${t.slug}`, new Set(t.concepts)])));
  const subjects = new Map(SENIOR_SUBJECTS.map((s) => [s.id, s]));
  for (const [key, placements] of Object.entries(bySlug)) {
    const concepts = topicConcepts.get(key);
    if (!concepts) errors.push(`curriculum.ts: ${key} is not a topic in topics.ts`);
    for (const p of placements) {
      if (concepts) for (const c of p.concepts ?? []) if (!concepts.has(c)) errors.push(`curriculum.ts: ${key} lists concept ${c}, which is not in that topic`);
      if (p.fromYear !== undefined && p.untilYear !== undefined && p.fromYear > p.untilYear) errors.push(`curriculum.ts: ${key} has fromYear ${p.fromYear} after untilYear ${p.untilYear}`);
      if (p.system === 'ac9') continue;
      const subject = p.subjectId ? subjects.get(p.subjectId) : undefined;
      if (!subject) errors.push(`curriculum.ts: ${key} names subject ${p.subjectId}, which is not in SENIOR_SUBJECTS`);
      else if (subject.system !== p.system) errors.push(`curriculum.ts: ${key} places ${p.subjectId} under ${p.system}`);
    }
  }
  return errors;
}

/** orders.ts: every curriculum order lists every topic of every area exactly once, and nothing else. */
export function checkOrders(areas: PublicArea[], orders: CurriculumOrder[]): string[] {
  const errors: string[] = [];
  const dup = (xs: string[]) => xs.filter((x, i) => xs.indexOf(x) !== i);
  for (const s of dup(orders.map((o) => o.id))) errors.push(`orders.ts: order ${s} is listed twice`);
  for (const o of orders) {
    for (const s of Object.keys(o.areas)) if (!areas.some((a) => a.slug === s)) errors.push(`orders.ts: ${o.id} has area ${s}, which topics.ts does not`);
    for (const a of areas) {
      const stages = o.areas[a.slug];
      if (!stages) {
        errors.push(`orders.ts: ${o.id} has no order for area ${a.slug}`);
        continue;
      }
      const listed = stages.flatMap((s) => s.topics);
      const known = new Set(a.topics.map((t) => t.slug));
      for (const s of listed) if (!known.has(s)) errors.push(`orders.ts: ${o.id}/${a.slug} lists ${s}, which is not a topic in topics.ts`);
      for (const s of new Set(dup(listed))) errors.push(`orders.ts: ${o.id}/${a.slug} lists ${s} more than once`);
      for (const s of known) if (!listed.includes(s)) errors.push(`orders.ts: ${o.id}/${a.slug} omits ${s}`);
    }
  }
  return errors;
}

/** The Play course for one area of topics.ts: its topics, concepts, lessons and questions, or a problem. */
export function buildArea(a: PublicArea, index: number, sources: Source[]): LoadedCourse | string {
  const meta = AREA_COURSES.find((c) => c.id === a.slug);
  if (!meta) return `topics.ts: unknown area ${a.slug}`;
  const names = new Map<string, string>();
  for (const s of sources) for (const t of s.def.topics) for (const d of t.dimensions) for (const k of d.concepts) names.set(k.code, k.name);
  const topics: TopicDef[] = a.topics.map((t, i) => ({ number: i + 1, name: t.name, dimensions: [{ slug: t.slug, name: t.name, concepts: t.concepts.map((code) => ({ code, name: names.get(code)! })) }] }));
  const codes = new Set(codesOf(topics));
  const exams = sources.filter(isExam).map((s) => ({ dir: s.dir, attach: (s.def as PackDef).attach! }));
  const lessons = sources.flatMap((s) => s.lessons.filter((l) => codes.has(l.concept)).map((l) => ({ dir: s.dir, l: withExamTips(l, exams.map((e) => e.attach)) })));
  const problems: string[] = [];
  const bySlug = new Map<string, string>();
  for (const { dir, l } of lessons) {
    if (bySlug.has(l.slug)) problems.push(`${a.slug}: lesson slug ${l.slug} is in both ${bySlug.get(l.slug)} and ${dir} (lesson ids are <area>/<slug>)`);
    bySlug.set(l.slug, dir);
  }
  const questionSets = sources.flatMap((s) => s.questionSets.filter((q) => codes.has(q.concept)).map((set) => ({ dir: s.dir, set })));
  const qSlug = new Map<string, string>();
  for (const { dir, set } of questionSets)
    for (const q of set.questions) {
      const key = `${set.concept}/${q.slug}`;
      if (qSlug.has(key) && qSlug.get(key) !== dir) problems.push(`${a.slug}: question ${key} is in both ${qSlug.get(key)} and ${dir} (question ids are <area>/<concept>/<slug>)`);
      qSlug.set(key, dir);
    }
  if (problems.length) return problems.join('\n  ');
  return {
    course: { id: a.slug, name: a.name, shortName: meta.shortName, area: meta.area, sortOrder: index, arenaScopes: [], topics },
    lessons: lessons.map((x) => x.l),
    questionSets: questionSets.map((x) => x.set),
  };
}

/**
 * A lesson with the exam packs' tips for its concept added: appended to the lesson's "Exam tips" section under each
 * pack's heading, or as a new "Exam tips" section before the summary when the lesson has none.
 */
function withExamTips(l: LessonDef, exams: NonNullable<PackDef['attach']>[]): LessonDef {
  const extra = exams.flatMap((x) => (x.tips?.[l.concept]?.length ? [`**${x.label}**\n\n${x.tips[l.concept].map((t) => `- ${t}`).join('\n')}`] : []));
  if (!extra.length) return l;
  const sections = [...l.sections];
  const at = sections.findIndex((s) => s.kind === 'text' && /^Exam tips/i.test(s.title));
  if (at >= 0) {
    const s = sections[at] as Extract<LessonDef['sections'][number], { kind: 'text' }>;
    sections[at] = { ...s, body: `${s.body}\n\n${extra.join('\n\n')}` };
  } else {
    const end = sections.length && sections.at(-1)!.kind === 'summary' ? sections.length - 1 : sections.length;
    sections.splice(end, 0, { kind: 'text', title: 'Exam tips', body: extra.join('\n\n') });
  }
  return { ...l, sections };
}

/** Checks one source folder on its own: concept codes, lesson shape, question banks. */
export function validate({ dir, def, lessons, questionSets }: Source): string[] {
  const e: string[] = [];
  const at = (s: string) => `${dir}: ${s}`;
  const attach = 'attach' in def && !!def.attach;
  const codes = new Set<string>();
  const slugs = new Set<string>();
  for (const t of def.topics)
    for (const d of t.dimensions) {
      if (slugs.has(d.slug)) e.push(at(`duplicate dimension slug ${d.slug}`));
      slugs.add(d.slug);
      for (const s of d.concepts) {
        if (codes.has(s.code)) e.push(at(`duplicate concept code ${s.code}`));
        codes.add(s.code);
      }
    }
  const lessonSlugs = new Set<string>();
  for (const l of lessons) {
    if (!l?.slug) {
      e.push(at('a lessons/ file has no default defineLesson export'));
      continue;
    }
    if (lessonSlugs.has(l.slug)) e.push(at(`duplicate lesson slug ${l.slug}`));
    lessonSlugs.add(l.slug);
    if (!codes.has(l.concept)) e.push(at(`lesson ${l.slug} names unknown concept ${l.concept}`));
    if (l.sections.length < 5 || l.sections.length > 9) e.push(at(`lesson ${l.slug} has ${l.sections.length} sections; write 5–9`));
    if (!l.sections.some((s) => s.kind === 'example')) e.push(at(`lesson ${l.slug} needs a worked example`));
    if (!l.sections.some((s) => s.kind === 'check')) e.push(at(`lesson ${l.slug} needs a check`));
    if (l.sections.at(-1)?.kind !== 'summary') e.push(at(`lesson ${l.slug} must end with a summary`));
    if (!(l.minutes > 0)) e.push(at(`lesson ${l.slug} needs minutes`));
    l.sections.forEach((s, i) => {
      if (s.kind === 'check' && (s.answer < 0 || s.answer >= s.options.length)) e.push(at(`lesson ${l.slug} section ${i}: answer out of range`));
    });
  }
  const qs = new Set<string>();
  for (const set of questionSets) {
    if (!set?.concept) {
      e.push(at('a questions/ file has no default defineQuestions export'));
      continue;
    }
    // Exam packs' questions name concepts other folders author; readContent checks those.
    if (!attach && !codes.has(set.concept)) e.push(at(`questions for unknown concept ${set.concept}`));
    for (const q of set.questions) {
      const where = `question ${set.concept}/${q.slug}`;
      // A concept may have several question files (C1.3.ts, C1.3-arena.ts): slugs are unique per concept across them.
      if (qs.has(`${set.concept}/${q.slug}`)) e.push(at(`duplicate ${where}`));
      qs.add(`${set.concept}/${q.slug}`);
      if (q.kind !== q.body.kind) e.push(at(`${where}: kind ${q.kind} but body.kind ${q.body.kind}`));
      if (q.body.kind === 'mcq' && (q.body.answer < 0 || q.body.answer >= q.body.options.length)) e.push(at(`${where}: answer out of range`));
      if (q.body.kind === 'mcq' && q.body.options.length < 2) e.push(at(`${where}: needs at least 2 options`));
      if (q.arena && (q.body.kind !== 'mcq' || q.body.options.length !== 4)) e.push(at(`${where}: Arena questions are MCQ with exactly 4 options`));
      // The Arena's round screen shows text options only, in 20 seconds: no figures, no sketch options, no labelling.
      if (q.arena && 'figure' in q.body && q.body.figure) e.push(at(`${where}: Arena questions cannot have a figure (the Arena shows text only)`));
      if (q.arena && q.body.kind === 'mcq' && q.body.optionFigures) e.push(at(`${where}: Arena questions cannot be sketch questions (the Arena shows text options only)`));
      const stepMarks = (q.steps ?? []).reduce((a, s) => a + s.marks, 0);
      if (q.steps?.length && stepMarks !== q.marks) e.push(at(`${where}: steps add to ${stepMarks} marks, question says ${q.marks}`));
      if (!q.solution) e.push(at(`${where}: needs a solution`));
    }
  }
  return e;
}
