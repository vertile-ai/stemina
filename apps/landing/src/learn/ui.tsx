// Shared class strings and helpers for the /tools/topics pages.
import type { PublicArea } from '@app/content';
import type { LessonSection } from '@app/shared';
import { BookOpen, CircleQuestionMark, ListChecks, NotebookPen, type LucideIcon } from 'lucide-react';
import { ASSETS } from '../home/ui';

import { wrap } from '../ui';

export const learnWrap = wrap;
/** Small uppercase label above a section ("Worked example"). */
export const kindLabel = 'flex items-center gap-2 text-13 font-semibold tracking-[0.04em] text-muted uppercase';

/** The area's world art from the home page (world-maths.png …). */
export const worldArt = (a: PublicArea) => `${ASSETS}world-${a.slug === 'mathematics' ? 'maths' : a.slug}.png`;

/** Lesson prose: 17px on the board's desktop, 16px on phones. */
export const prose = 'text-16 leading-[1.65] text-ink-2 tablet:text-md';

export const SECTION_ICON: Record<LessonSection['kind'], LucideIcon> = { text: BookOpen, example: NotebookPen, check: CircleQuestionMark, summary: ListChecks };

export function NotFound() {
  return (
    <main className={`${learnWrap} flex flex-col items-start gap-4 py-18`}>
      <h1 className="font-display text-2xl font-bold tracking-display">Lesson not found</h1>
      <a href="/tools/topics" className="text-base font-semibold text-brand-ink">
        Back to Topics
      </a>
    </main>
  );
}
