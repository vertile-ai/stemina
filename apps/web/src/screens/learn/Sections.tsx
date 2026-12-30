// The four lesson section kinds (packages/shared content.ts LessonSection), rendered for the Lesson board's main panel.
import type { LessonCheckResult, LessonSection } from '@app/shared';
import { Figure, Icon, Rich, Sym, cx } from '../../ui';

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

export const SECTION_ICON: Record<LessonSection['kind'], string> = { text: 'menu_book', example: 'edit_note', check: 'quiz', summary: 'checklist' };
const KIND_LABEL: Record<LessonSection['kind'], string> = { text: 'Explanation', example: 'Worked example', check: 'Quick check', summary: 'Summary' };

export interface CheckState {
  choice: number;
  result?: LessonCheckResult;
  error?: string;
}

export function SectionView({ section, index, total, check, onAnswer }: { section: LessonSection; index: number; total: number; check?: CheckState; onAnswer: (choice: number) => void }) {
  return (
    <article aria-labelledby="section-h" className="flex flex-col gap-4">
      <span className="flex items-center gap-2 text-14 text-muted">
        <Icon name={SECTION_ICON[section.kind]} className="text-18 text-muted" />
        {KIND_LABEL[section.kind]}
        <span aria-hidden>·</span>
        <span className="num text-12">
          {index + 1} / {total}
        </span>
      </span>
      <h2 id="section-h" tabIndex={-1} className="text-20 leading-snug outline-none sm:text-22">
        <Sym>{section.title}</Sym>
      </h2>
      {section.kind === 'text' && <Rich text={section.body} className="text-16 text-ink-2" />}
      {section.kind === 'text' && section.figure && (
        <div className="flex justify-center rounded-12 bg-bg p-3 sm:p-4">
          <Figure figure={section.figure} />
        </div>
      )}
      {section.kind === 'example' && <Example section={section} />}
      {section.kind === 'check' && <Check section={section} state={check} onAnswer={onAnswer} />}
      {section.kind === 'summary' && <Summary section={section} />}
    </article>
  );
}

function Example({ section }: { section: Extract<LessonSection, { kind: 'example' }> }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-12 border border-line bg-bg px-4 py-3">
        <Rich text={section.problem} className="text-16" />
      </div>
      <ol className="flex flex-col gap-3">
        {section.steps.map((s, i) => (
          <li key={i} className="flex gap-3">
            <span aria-hidden className="num flex h-7 w-7 flex-none items-center justify-center rounded-8 bg-track text-12">
              {i + 1}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="sr-only">Step {i + 1}: </span>
              <Rich text={s.text} className="text-16" />
              {s.why && (
                <p className="flex items-start gap-2 text-14 leading-normal text-muted">
                  <Icon name="lightbulb" className="text-16" />
                  <span className="sr-only">Why: </span>
                  <Rich inline text={s.why} />
                </p>
              )}
            </div>
          </li>
        ))}
      </ol>
      <div className="flex flex-col gap-1 rounded-12 border border-brand bg-selected px-4 py-3">
        <span className="text-12 font-semibold tracking-wide text-brand-ink uppercase">Answer</span>
        <Rich text={section.answer} className="text-16 font-semibold" />
      </div>
    </div>
  );
}

function Check({ section, state, onAnswer }: { section: Extract<LessonSection, { kind: 'check' }>; state?: CheckState; onAnswer: (choice: number) => void }) {
  const result = state?.result;
  const pending = state != null && !result && !state.error;
  return (
    <div className="flex flex-col gap-4">
      <Rich text={section.question} className="text-16" />
      <div role="radiogroup" aria-label="Answer options" className="grid gap-3 sm:grid-cols-2">
        {section.options.map((o, i) => {
          const picked = state?.choice === i;
          const isAnswer = result && i === result.answer;
          const wrongPick = result && picked && !result.correct;
          return (
            <button data-track="lesson.check_option"
              key={i}
              type="button"
              role="radio"
              aria-checked={picked}
              disabled={!!result || pending}
              onClick={() => onAnswer(i)}
              className={cx(
                'flex min-h-14 cursor-pointer items-center gap-3 rounded-12 border-2 px-3 py-2 text-left text-16 leading-normal text-ink disabled:cursor-default',
                isAnswer ? 'border-success bg-surface' : wrongPick ? 'border-weak bg-surface' : picked ? 'border-brand bg-selected' : 'border-line bg-surface hover:border-line-strong',
              )}
            >
              <span aria-hidden className={cx('num flex h-8 w-8 flex-none items-center justify-center rounded-8 text-14', isAnswer ? 'bg-success text-on-brand' : wrongPick ? 'bg-weak-bg text-on-brand' : 'bg-track text-ink')}>
                {LETTERS[i]}
              </span>
              <Rich inline text={o} className="min-w-0 flex-1" />
              {isAnswer && <Icon name="check_circle" label="Correct answer" className="text-24 text-success" />}
              {wrongPick && <Icon name="cancel" label="Your answer, incorrect" className="text-24 text-weak" />}
            </button>
          );
        })}
      </div>
      <div aria-live="polite">
        {state?.error && <p className="text-14 text-weak">{state.error}</p>}
        {result && (
          <div className="flex flex-col gap-2 rounded-12 border border-line bg-bg px-4 py-3">
            <span className={cx('flex items-center gap-2 text-16 font-bold', result.correct ? 'text-success' : 'text-weak')}>
              <Icon name={result.correct ? 'check_circle' : 'cancel'} className="text-20" />
              {result.correct ? 'Correct' : `Not quite: the answer is ${LETTERS[result.answer]}`}
            </span>
            <Rich text={section.explain} className="text-14 text-ink-2" />
            {result.mastery && (
              <span className="text-14 text-muted">
                Concept mastery {result.mastery.before ?? 'new'} → <span className="num text-ink">{result.mastery.after}</span>
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Summary({ section }: { section: Extract<LessonSection, { kind: 'summary' }> }) {
  return (
    <div className="flex flex-col gap-5">
      <ul aria-label="Key ideas" className="flex flex-col gap-2">
        {section.points.map((p, i) => (
          <li key={i} className="flex items-start gap-3 text-16 leading-normal">
            <Icon name="check_circle" className="mt-0.5 text-20 text-success" />
            <Rich inline text={p} className="min-w-0 flex-1" />
          </li>
        ))}
      </ul>
      {section.mistakes && section.mistakes.length > 0 && (
        <div className="flex flex-col gap-2 rounded-12 border border-line bg-bg px-4 py-3">
          <h3 className="flex items-center gap-2 font-sans text-16 font-semibold tracking-normal">
            <Icon name="warning" className="text-20 text-streak" />
            Common mistakes
          </h3>
          <ul className="flex flex-col gap-1.5">
            {section.mistakes.map((m, i) => (
              <li key={i} className="flex items-start gap-2 text-14 leading-normal text-ink-2">
                <span aria-hidden className="mt-2 h-1.5 w-1.5 flex-none rounded-pill bg-muted" />
                <Rich inline text={m} className="min-w-0 flex-1" />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
