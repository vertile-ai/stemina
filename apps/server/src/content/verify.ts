// `pnpm content:verify`: question-bank coverage and answer checks for every course (packages/content/src/verify.ts).
// Pass --concepts for a per-concept breakdown. Exits non-zero when any problem is found.
import { verifyBank } from '@app/content/verify';
import { readContent } from './read';

let bad = 0;
for (const { course, questionSets } of await readContent()) {
  const r = verifyBank(course, questionSets);
  const kinds = Object.values(r.perConcept).reduce<Record<string, number>>((a, s) => {
    for (const [k, n] of Object.entries(s.kinds)) a[k] = (a[k] ?? 0) + n;
    return a;
  }, {});
  console.log(`${r.course}: ${r.concepts} concepts, ${r.questions} questions (${r.arena} arena), ${r.computed} answers recomputed, kinds ${JSON.stringify(kinds)}`);
  if (process.argv.includes('--concepts')) for (const [code, s] of Object.entries(r.perConcept)) console.log(`   ${code.padEnd(6)} practice ${s.practice}  arena ${s.arena}  ${JSON.stringify(s.kinds)}`);
  for (const p of r.problems) console.log(`   ✗ ${p}`);
  bad += r.problems.length;
}
console.log(bad ? `\n${bad} problem(s)` : '\nQuestion bank OK');
process.exit(bad ? 1 : 0);
