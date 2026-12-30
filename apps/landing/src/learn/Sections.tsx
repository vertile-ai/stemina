// The four lesson section kinds (packages/shared LessonSection), stacked in one column as on the Learn board. The quick
// check is answered here: no account, nothing saved.
import type { LessonSection } from '@app/shared';
import { Figure, Rich, Sym } from '@app/content-ui';
import { CircleCheck, CircleX, Lightbulb, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { Champion } from '../Champion';
import { Option } from './Practice';
import { SECTION_ICON, kindLabel, prose } from './ui';

const KIND_LABEL: Record<LessonSection['kind'], string> = { text: 'Explanation', example: 'Worked example', check: 'Quick check', summary: 'Summary' };

export function SectionView({ id, section }: { id: string; section: LessonSection }) {
  const Icon = SECTION_ICON[section.kind];
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="flex scroll-mt-4 flex-col gap-3 border-t border-track py-7">
      <span className={kindLabel}>
        <Icon aria-hidden size={18} />
        {KIND_LABEL[section.kind]}
      </span>
      <h2 id={`${id}-h`} className="font-sans text-22 leading-snug font-bold tracking-[-0.01em]">
        <Sym>{section.title}</Sym>
      </h2>
      {section.kind === 'text' && <Rich text={section.body} className={prose} />}
      {section.kind === 'text' && section.figure && (
        <div className="flex justify-center rounded-12 bg-surface p-3 tablet:p-4">
          <Figure figure={section.figure} />
        </div>
      )}
      {section.kind === 'example' && <Example section={section} />}
      {section.kind === 'check' && <Check section={section} />}
      {section.kind === 'summary' && <Summary section={section} />}
    </section>
  );
}

function Example({ section }: { section: Extract<LessonSection, { kind: 'example' }> }) {
  return (
    <>
      <div className="rounded-12 border border-line bg-surface px-4 py-3.5">
        <Rich text={section.problem} className={`${prose} text-ink`} />
      </div>
      <ol className="mt-1 flex flex-col gap-3.5">
        {section.steps.map((s, i) => (
          <li key={i} className="flex gap-3">
            <span aria-hidden className="flex size-7 flex-none items-center justify-center rounded-8 bg-track font-display text-xs">
              {i + 1}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="sr-only">Step {i + 1}: </span>
              <Rich text={s.text} className="text-16 text-ink tablet:text-md" />
              {s.why && (
                <p className="flex items-start gap-1.5 text-sm leading-normal text-muted">
                  <Lightbulb aria-hidden size={16} className="mt-0.5 flex-none" />
                  <span className="sr-only">Why: </span>
                  <Rich inline text={s.why} />
                </p>
              )}
            </div>
          </li>
        ))}
      </ol>
      <div className="flex flex-col gap-0.5 rounded-12 border border-brand bg-selected px-4 py-3">
        <span className="text-xs font-semibold tracking-[0.04em] text-brand-ink uppercase">Answer</span>
        <Rich text={section.answer} className="text-md font-bold text-ink" />
      </div>
    </>
  );
}

function Check({ section }: { section: Extract<LessonSection, { kind: 'check' }> }) {
  const [pick, setPick] = useState<number | null>(null);
  const answered = pick !== null;
  const correct = pick === section.answer;
  return (
    <>
      <Rich text={section.question} className={`${prose} text-ink`} />
      <div role="radiogroup" aria-label="Answer options" className="grid grid-cols-1 gap-2.5 tablet:grid-cols-2">
        {section.options.map((o, i) => (
          <Option key={i} index={i} text={o} picked={pick === i} answer={answered ? section.answer : null} onPick={() => setPick(i)} />
        ))}
      </div>
      <div aria-live="polite">
        {answered && (
          <div className="flex items-start gap-3 rounded-12 border border-line bg-surface px-4 py-3">
            <Champion id="platypus" pose={correct ? 'cheering' : 'encourage'} size={44} className="size-11 flex-none object-contain" />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span className={`flex items-center gap-1.5 text-15 font-bold ${correct ? 'text-success' : 'text-weak'}`}>
                {correct ? <CircleCheck aria-hidden size={18} /> : <CircleX aria-hidden size={18} />}
                {correct ? 'Correct' : `Not quite: the answer is ${'ABCDEF'[section.answer]}`}
              </span>
              <Rich text={section.explain} className="text-15 leading-normal text-ink-2" />
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function Summary({ section }: { section: Extract<LessonSection, { kind: 'summary' }> }) {
  return (
    <>
      <ul aria-label="Key ideas" className="flex flex-col gap-2">
        {section.points.map((p, i) => (
          <li key={i} className="flex items-start gap-3 text-16 leading-normal">
            <CircleCheck aria-hidden size={20} className="mt-0.5 flex-none text-success" />
            <Rich inline text={p} className="min-w-0 flex-1" />
          </li>
        ))}
      </ul>
      {section.mistakes && section.mistakes.length > 0 && (
        <div className="mt-2 flex flex-col gap-2 rounded-12 border border-line bg-surface px-4 py-3">
          <h3 className="flex items-center gap-2 text-16 font-semibold">
            <TriangleAlert aria-hidden size={20} className="flex-none text-streak" />
            Common mistakes
          </h3>
          <ul className="flex flex-col gap-1.5">
            {section.mistakes.map((m, i) => (
              <li key={i} className="flex items-start gap-2 text-sm leading-normal text-ink-2">
                <span aria-hidden className="mt-2 size-1.5 flex-none rounded-pill bg-muted" />
                <Rich inline text={m} className="min-w-0 flex-1" />
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
