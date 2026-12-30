// `pnpm content:check [course-id]`: validate all content without touching the database.
import { orderWarnings } from './order';
import { readContent, readSources } from './read';

const loaded = await readContent(process.argv[2]);
let concepts = 0;
let lessons = 0;
for (const c of loaded) {
  const q = c.questionSets.reduce((a, s) => a + s.questions.length, 0);
  const n = c.course.topics.reduce((a, t) => a + t.dimensions.reduce((b, d) => b + d.concepts.length, 0), 0);
  concepts += n;
  lessons += c.lessons.length;
  console.log(`${c.course.id}: ${c.course.topics.length} topics, ${n} concepts, ${c.lessons.length} lessons, ${q} questions (${c.questionSets.reduce((a, s) => a + s.questions.filter((x) => x.arena).length, 0)} arena)`);
}
// Options are shuffled at load (arrange.ts): warn about text that names or places an option. Each source folder is
// scanned once.
if (!process.argv[2]) {
  const warnings = (await readSources()).flatMap((s) => orderWarnings(s.dir, s.lessons, s.questionSets));
  for (const w of warnings) console.warn(`warning: ${w}`);
  console.log(warnings.length ? `${warnings.length} option-order warning(s): options are shuffled, so reword these (src/content/order.ts).` : 'Option order: no text depends on it.');
}
console.log(`Content OK: ${loaded.length} course(s), ${concepts} concepts, ${lessons} lessons.`);
