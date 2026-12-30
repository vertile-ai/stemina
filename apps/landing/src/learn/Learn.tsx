import { type Head, libraryHead, lessonPageHead, notFoundHead, topicHead } from '../head';
import { findArea, findTopic, lessonHead, loadPractice, loadTopicLessons } from './content';
import { Library } from './Library';
import { type Loaded, LessonPage } from './LessonPage';
import { TopicPage } from './TopicPage';
import { NotFound } from './ui';

/** What a /tools/topics route shows: the library, a topic, a lesson, or nothing (an unknown URL). */
function resolve(route: string) {
  const [, , , areaSlug, topicSlug, slug, ...rest] = route.split('/');
  const area = areaSlug ? findArea(areaSlug) : undefined;
  const topic = area && topicSlug ? findTopic(area, topicSlug) : undefined;
  if (!areaSlug || (area && !topicSlug)) return { kind: 'library', area } as const;
  if (area && topic && !slug) return { kind: 'topic', area, topic } as const;
  if (area && topic && !rest.length) return { kind: 'lesson', area, topic, slug } as const;
  return { kind: 'missing' } as const;
}

/** A lesson route's lesson file and practice, loaded before rendering so the page (and its prerendered HTML) is whole. */
export async function loadLearn(route: string): Promise<Loaded | null | undefined> {
  const r = resolve(route);
  if (r.kind !== 'lesson') return undefined;
  const lessons = await loadTopicLessons(r.topic);
  const lesson = lessons.find((l) => l.slug === r.slug);
  return lesson ? { lessons, practice: await loadPractice(lesson.concept) } : null;
}

export function learnHead(route: string, data: Loaded | null | undefined): Head {
  const r = resolve(route);
  if (r.kind === 'library') return libraryHead();
  if (r.kind === 'topic') return topicHead(r.area, r.topic, r.topic.concepts.map((code) => lessonHead(code).title));
  const lesson = r.kind === 'lesson' ? data?.lessons.find((l) => l.slug === r.slug) : undefined;
  return lesson && r.kind === 'lesson' ? lessonPageHead(r.area, r.topic, lesson) : notFoundHead(route);
}

export default function Learn({ route, data }: { route: string; data: Loaded | null | undefined }) {
  const r = resolve(route);
  if (r.kind === 'library') return <Library areaSlug={r.area?.slug} />;
  if (r.kind === 'topic') return <TopicPage area={r.area} topic={r.topic} />;
  if (r.kind === 'lesson') return <LessonPage area={r.area} topic={r.topic} slug={r.slug} data={data ?? null} />;
  return <NotFound />;
}
