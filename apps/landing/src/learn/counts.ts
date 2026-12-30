// Lesson counts for the home page, from the public catalogue (packages/content/topics.ts): every concept has exactly
// one lesson, so no lesson file is loaded into the home bundle.
import AREAS from '../../../../packages/content/topics';

/** Lessons in one area ('physics'), or in every area when no slug is given. */
export const lessonCount = (areaSlug?: string) =>
  AREAS.filter((a) => !areaSlug || a.slug === areaSlug).reduce((n, a) => n + a.topics.reduce((m, t) => m + t.concepts.length, 0), 0);
