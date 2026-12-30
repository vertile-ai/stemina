// Practice on the open lesson page: one question at a time from the concept's bank (Arena questions never reach the
// browser, vite.config.ts). Multiple choice is marked here; numeric, worked and labelling questions show the model
// answer and solution on request, since marking working needs the app.
import type { QuestionDef } from '@app/content';
import type { Figure as FigureData } from '@app/shared';
import { Figure, Note, Rich } from '@app/content-ui';
import { ArrowLeft, ArrowRight, CircleCheck, CircleQuestionMark, CircleX, Eye, Lightbulb } from 'lucide-react';
import { useState } from 'react';
import { PLAY_URL, brandButton, card, lineButton } from '../home/ui';
import { kindLabel, prose } from './ui';

const LETTERS = 'ABCDEF';

/** One answer option: a lettered button that shows right and wrong once `answer` is known. */
export function Option({ index, text, figure, picked, answer, onPick }: { index: number; text: string; figure?: FigureData; picked: boolean; answer: number | null; onPick: () => void }) {
  const marked = answer !== null;
  const isAnswer = marked && index === answer;
  const wrongPick = marked && picked && index !== answer;
  const border = isAnswer ? 'border-success' : wrongPick ? 'border-weak' : 'border-line hover:border-line-strong';
  const key = isAnswer ? 'bg-success text-on-brand' : wrongPick ? 'bg-weak text-on-brand' : 'bg-track text-ink';
  return (
    <button
      type="button"
      role="radio"
      aria-checked={picked}
      disabled={marked}
      onClick={onPick}
      className={`flex min-h-14 cursor-pointer items-center gap-2.5 rounded-12 border-2 bg-surface px-3 py-2 text-left text-16 leading-[1.35] text-ink disabled:cursor-default ${border}`}
    >
      <span aria-hidden className={`flex size-7.5 flex-none items-center justify-center rounded-8 font-display text-13 ${key}`}>
        {LETTERS[index]}
      </span>
      {figure ? (
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <Figure figure={figure} compact />
          {marked && <Rich inline text={text} className="text-sm text-muted" />}
        </span>
      ) : (
        <Rich inline text={text} className="min-w-0 flex-1" />
      )}
      {isAnswer && <CircleCheck aria-label="Correct answer" size={22} className="flex-none text-success" />}
      {wrongPick && <CircleX aria-label="Your answer, incorrect" size={22} className="flex-none text-weak" />}
    </button>
  );
}

export function Practice({ questions, more }: { questions: QuestionDef[]; more: boolean }) {
  const [at, setAt] = useState(0);
  const q = questions[at];
  const last = at === questions.length - 1;
  return (
    <>
      <div className="flex items-center gap-3">
        <h2 className={`${kindLabel} flex-1`}>
          <CircleQuestionMark aria-hidden size={18} />
          Practice
        </h2>
        <div role="img" aria-label={`Question ${at + 1} of ${questions.length}`} className="flex gap-1">
          {questions.map((_, i) => (
            <span key={i} className={`h-1.5 w-4.5 rounded-pill ${i === at ? 'bg-brand' : 'bg-track'}`} />
          ))}
        </div>
      </div>
      <Question key={at} q={q} />
      <div className="flex flex-wrap items-center gap-3">
        {at > 0 && (
          <button type="button" onClick={() => setAt(at - 1)} className={`${lineButton} min-h-12 px-4 text-15`}>
            <ArrowLeft aria-hidden size={20} />
            Back
          </button>
        )}
        {!last && (
          <button type="button" onClick={() => setAt(at + 1)} className={`${brandButton} ml-auto min-h-12 px-5 text-15`}>
            Next
            <ArrowRight aria-hidden size={20} />
          </button>
        )}
        {last && (
          <a href={`${PLAY_URL}/sign-up`} className={`${brandButton} ml-auto min-h-12 px-5 text-15`}>
            {more ? 'More practice in the app' : 'Keep practising in the app'}
            <ArrowRight aria-hidden size={20} />
          </a>
        )}
      </div>
    </>
  );
}

function Question({ q }: { q: QuestionDef }) {
  const [pick, setPick] = useState<number | null>(null);
  const [hint, setHint] = useState(false);
  const [reveal, setReveal] = useState(false);
  const b = q.body;
  const answered = b.kind === 'mcq' ? pick !== null : reveal;
  const figure = 'figure' in b ? b.figure : undefined;
  return (
    <div className={`${card} flex flex-col gap-4 p-4 tablet:p-6`}>
      <div className="flex items-center gap-2 text-13 text-muted">
        <span role="img" aria-label={`Difficulty ${q.difficulty} of 5`} className="flex gap-0.75">
          {[1, 2, 3, 4, 5].map((n) => (
            <span key={n} className={`size-2 ${n <= q.difficulty ? 'bg-streak' : 'bg-track'}`} />
          ))}
        </span>
        <span>
          {q.marks} {q.marks === 1 ? 'mark' : 'marks'}
        </span>
      </div>
      <Rich text={q.stem} className={`${prose} text-ink`} />
      {figure && (
        <div className="flex justify-center rounded-12 bg-bg p-3">
          <Figure figure={figure} />
        </div>
      )}
      {b.kind === 'mcq' && (
        <div role="radiogroup" aria-label="Answer options" className="grid grid-cols-1 gap-2.5 tablet:grid-cols-2">
          {b.options.map((o, i) => (
            <Option key={i} index={i} text={o} figure={b.optionFigures?.[i]} picked={pick === i} answer={pick === null ? null : b.answer} onPick={() => setPick(i)} />
          ))}
        </div>
      )}
      {b.kind === 'label' && (
        <p className="text-15 text-ink-2">
          Terms: <Note text={b.terms.join(', ')} />
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        {q.hints && q.hints.length > 0 && !answered && (
          <button type="button" onClick={() => setHint(!hint)} aria-expanded={hint} className={`${lineButton} min-h-12 px-4 text-15`}>
            <Lightbulb aria-hidden size={20} className="text-streak" />
            Hint
          </button>
        )}
        {b.kind !== 'mcq' && !reveal && (
          <button type="button" onClick={() => setReveal(true)} className={`${lineButton} min-h-12 px-4 text-15`}>
            <Eye aria-hidden size={20} />
            Show solution
          </button>
        )}
      </div>
      {hint && !answered && q.hints && (
        <ul className="flex flex-col gap-1.5">
          {q.hints.map((h, i) => (
            <li key={i} className="flex items-start gap-2 text-15 leading-normal text-ink-2">
              <Lightbulb aria-hidden size={18} className="mt-0.5 flex-none text-streak" />
              <Rich inline text={h} />
            </li>
          ))}
        </ul>
      )}
      <div aria-live="polite">{answered && <Answer q={q} pick={pick} />}</div>
    </div>
  );
}

function Answer({ q, pick }: { q: QuestionDef; pick: number | null }) {
  const b = q.body;
  const correct = b.kind === 'mcq' && pick === b.answer;
  const why = b.kind === 'mcq' && pick !== null && !correct ? b.whyWrong?.[String(pick)] : undefined;
  return (
    <div className="flex flex-col gap-3 rounded-12 bg-bg p-4">
      {b.kind === 'mcq' ? (
        <span className={`flex items-center gap-2 text-16 font-bold ${correct ? 'text-success' : 'text-weak'}`}>
          {correct ? <CircleCheck aria-hidden size={20} /> : <CircleX aria-hidden size={20} />}
          {correct ? 'Correct' : `Not quite: the answer is ${LETTERS[b.answer]}`}
        </span>
      ) : (
        <span className="text-xs font-semibold tracking-[0.04em] text-brand-ink uppercase">Model answer</span>
      )}
      {why && <Rich text={why} className="text-15 leading-normal text-ink-2" />}
      {b.kind === 'numeric' && (
        <p className="text-16 font-bold text-ink">
          <Note text={`${b.answer}${b.unit ? ` ${b.unit}` : ''}`} />
        </p>
      )}
      {b.kind === 'worked' && <Rich text={b.modelAnswer} className="text-15 leading-normal text-ink" />}
      {b.kind === 'label' && (
        <ol className="flex flex-col gap-1 text-15 text-ink">
          {b.answer.map((t, i) => (
            <li key={i}>
              {i + 1}. <Note text={b.terms[t]} />
            </li>
          ))}
        </ol>
      )}
      <Rich text={q.solution} className="text-15 leading-normal text-ink-2" />
    </div>
  );
}
