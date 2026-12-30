// Every public URL path of the site: the fixed pages, the HSC honour roll pages (src/data/honour-schools.ts), and every
// /tools/topics page (library, topics, lessons), read from
// packages/content the same way src/learn/content.ts does. The sitemap (sitemap.ts) and the prerender (prerender.ts) both
// use this list. Fails if a catalogue concept has no lesson.
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { CourseDef, LessonDef, PackDef } from '@app/content';
import AREAS from '../../../packages/content/topics';
import { HONOUR_SCHOOLS } from '../src/data/honour-schools';
import { HONOUR_BASE } from '../src/data/nsw-honour';

const CONTENT = join(import.meta.dirname, '../../../packages/content');
const FIXED = [
  '/',
  '/tools/periodic-table',
  '/tools/atar-calculator/nsw',
  '/tools/atar-calculator/vic',
  '/tools/atar-calculator/qld',
  '/tools/atar-calculator/sa',
  '/tools/atar-calculator/wa',
  '/tools/atar-calculator/tas',
  '/tools/atar-calculator/act',
  '/tools/atar-calculator/sources',
  '/terms/',
  '/privacy/',
  '/accessibility/',
];

const load = async <T>(file: string) => ((await import(pathToFileURL(file).href)) as { default: T }).default;

// Concept code → lesson slug, from each course or pack folder that defines concepts.
const slugs = new Map<string, string>();
for (const [kind, defFile] of [
  ['courses', 'course.ts'],
  ['packs', 'pack.ts'],
] as const) {
  for (const id of readdirSync(join(CONTENT, kind))) {
    const dir = join(CONTENT, kind, id);
    if (id.startsWith(".")) continue;
    const def = await load<CourseDef | PackDef>(join(dir, defFile));
    if (!def.topics.length || !existsSync(join(dir, 'lessons'))) continue;
    for (const file of readdirSync(join(dir, 'lessons'))) {
      const lesson = await load<LessonDef>(join(dir, 'lessons', file));
      slugs.set(lesson.concept, lesson.slug);
    }
  }
}

export const paths = [...FIXED, HONOUR_BASE, ...HONOUR_SCHOOLS.map((s) => s.path), '/tools/topics'];
for (const a of AREAS) {
  for (const t of a.topics) {
    paths.push(`/tools/topics/${a.slug}/${t.slug}`);
    for (const code of t.concepts) {
      const slug = slugs.get(code);
      if (!slug) throw new Error(`routes: concept ${code} (${a.slug}/${t.slug}) has no lesson`);
      paths.push(`/tools/topics/${a.slug}/${t.slug}/${slug}`);
    }
  }
}

