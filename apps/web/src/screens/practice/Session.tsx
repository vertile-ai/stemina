// A practice set: design/play/boards/Practice.dc.html (+ .light, .phone). Data: GET /api/practice/sessions/:id, then
// …/hint, …/answer, …/finish and POST /api/mina/aside. The server picks, marks and scores; this screen only shows it.
import { WorksheetButton } from './WorksheetButton';
import {
  AREA_ICON,
  type AttemptResponse,
  type HintResult,
  type MarkResult,
  type MinaAsideReply,
  type PracticeSessionView,
  type PracticeSummary,
  type QuestionView,
  type Figure as FigureData,
  COMPANIONS,
  parseQuantity,
} from '@app/shared';
import { AnswerButton, RollingNumber } from '@app/ui/web/motion';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api, enc } from '../../lib/api';
import { track } from '../../lib/track';
import { Button, ButtonLink, CompanionAvatar, ErrorState, Figure, Icon, Loading, Note, Rich, Sym, cx, inputClass } from '../../ui';
import { MinaAvatar, MinaError, MinaQuestionNotice, RepCostNote, useCompanionName, useRepRefresh } from '../home/Mina';
import { plainChem } from './plainChem';
import { QuestionVote } from './QuestionVote';

const LETTERS = 'ABCD';

export default function Session() {
  const { sessionId = '' } = useParams();
  const q = useQuery({ queryKey: ['practice', 'sessions', sessionId], queryFn: () => api<PracticeSessionView>(`/api/practice/sessions/${enc(sessionId)}`) });
  if (q.isPending) return <Loading />;
  if (q.error)
    return (
      <div className="mx-auto flex max-w-[640px] flex-col gap-4 px-4 py-10">
        <ErrorState error={q.error} retry={() => q.refetch()} />
        <Link to="/practice" className="self-center text-14 font-semibold">
          Back to practice
        </Link>
      </div>
    );
  return <SetFlow key={sessionId} view={q.data} />;
}

/** Splits a trailing display equation off the stem: the board shows it in its own box under the question. */
export function splitStem(stem: string): { text: string; equation: string | null } {
  const m = stem.match(/\n*\s*\$\$([\s\S]+?)\$\$\s*$/);
  if (!m || m.index === 0) return { text: stem, equation: null };
  return { text: stem.slice(0, m.index).trim(), equation: `$${m[1].trim()}$` };
}

function SetFlow({ view }: { view: PracticeSessionView }) {
  const qc = useQueryClient();
  const key = ['practice', 'sessions', view.id];
  // The answered question stays on screen with its feedback until "Next question"; the server has moved on already.
  const [shown, setShown] = useState<{ question: QuestionView; reason: PracticeSessionView['reason']; hints: string[]; result: MarkResult; mina: MinaAsideReply } | null>(null);
  const [summary, setSummary] = useState<PracticeSummary | null>(view.summary);

  const finish = useMutation({
    mutationFn: () => api<PracticeSummary>(`/api/practice/sessions/${enc(view.id)}/finish`, { body: {} }),
    onSuccess: (s) => {
      setSummary(s);
      qc.invalidateQueries({ queryKey: ['home'] });
      qc.invalidateQueries({ queryKey: ['me'] });
      qc.invalidateQueries({ queryKey: ['practice'], exact: true });
      qc.invalidateQueries({ queryKey: ['courses'] });
      qc.invalidateQueries({ queryKey: ['concepts'] });
      qc.invalidateQueries({ queryKey: ['companions'] });
      qc.invalidateQueries({ queryKey: ['map'] });
      qc.invalidateQueries({ queryKey: ['suggestions'] });
    },
  });

  // A reload after the last answer: finish on the learner's behalf, so the summary (and the bonus) is never lost.
  const autoFinished = useRef(false);
  useEffect(() => {
    if (!view.question && !view.completed && view.answered.length && !shown && !autoFinished.current) {
      autoFinished.current = true;
      finish.mutate();
    }
  }, [view.question, view.completed, view.answered.length, shown, finish]);

  if (summary) return <Summary view={view} summary={summary} />;

  const current = shown?.question ?? view.question;
  if (!current) {
    if (finish.error) return <div className="mx-auto max-w-[720px] px-4 py-10"><ErrorState error={finish.error} retry={() => finish.mutate()} /></div>;
    return <Loading label="Adding up your set" />;
  }

  const doneCount = view.answered.length;
  const position = shown ? doneCount : doneCount + 1;
  const next = () => {
    setShown(null);
    if (!view.question) finish.mutate();
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto box-border flex w-full max-w-[1120px] items-center gap-4 px-4 py-3 sm:px-6 sm:py-5">
        <Link to="/practice" aria-label="Exit practice" className="flex h-11 w-11 flex-none items-center justify-center rounded-12 text-muted hover:text-ink">
          <Icon name="close" className="text-24" />
        </Link>
        <WorksheetButton title={view.courseName + " practice set"} sessionId={view.id} />
        <div role="progressbar" aria-label="Practice set progress" aria-valuemin={0} aria-valuemax={view.total} aria-valuenow={doneCount} className="h-1.5 flex-1 rounded-pill bg-track">
          <div className="h-1.5 rounded-pill bg-brand transition-[width]" style={{ width: `${(doneCount / view.total) * 100}%` }} />
        </div>
        <span className="num flex-none text-14 text-muted">
          {Math.min(position, view.total)}/{view.total}
        </span>
      </header>
      <Question
        key={current.id}
        sessionId={view.id}
        question={current}
        reason={shown ? shown.reason : view.reason}
        position={position}
        total={view.total}
        hintsLeft={view.hintsLeft}
        initialHints={shown?.hints ?? view.hints}
        initialMina={shown?.mina ?? view.mina}
        result={shown?.result ?? null}
        finishing={finish.isPending}
        onAnswered={(result, hints, mina) => {
          setShown({ question: current, reason: view.reason, hints, result, mina });
          qc.invalidateQueries({ queryKey: key });
          // Each answer moves the recommender: mark the Dashboard, maps and Mina's chips stale (none is mounted here,
          // so nothing refetches until the learner goes back).
          qc.invalidateQueries({ queryKey: ['home'] });
          qc.invalidateQueries({ queryKey: ['mistakes'] });
          qc.invalidateQueries({ queryKey: ['map'] });
          qc.invalidateQueries({ queryKey: ['suggestions'] });
        }}
        onNext={next}
        onSwapped={() => qc.invalidateQueries({ queryKey: key })}
      />
    </div>
  );
}

/** One question of a set; exported for the dev-only render audit (screens/dev/RenderAudit.tsx). */
export function Question({
  sessionId,
  question,
  reason = null,
  position,
  total,
  hintsLeft,
  initialHints,
  initialMina,
  result,
  finishing,
  onAnswered,
  onNext,
  onSwapped,
  initialPick = null,
  initialLabels = null,
}: {
  sessionId: string;
  question: QuestionView;
  /** Why the recommender picked it (PracticeSessionView.reason), shown as a quiet line above the question. */
  reason?: PracticeSessionView['reason'];
  position: number;
  total: number;
  hintsLeft: number;
  initialHints: string[];
  initialMina: MinaAsideReply;
  result: MarkResult | null;
  finishing: boolean;
  onAnswered: (r: MarkResult, hints: string[], mina: MinaAsideReply) => void;
  onNext: () => void;
  onSwapped: () => void;
  /** The option already picked (the render audit shows the answered state). */
  initialPick?: number | null;
  /** The labels already picked, for label questions (render audit). */
  initialLabels?: number[] | null;
}) {
  const [pick, setPick] = useState<number | null>(initialPick);
  const [labels, setLabels] = useState<number[]>(initialLabels ?? Array.from({ length: question.markers ?? 0 }, () => -1));
  const [value, setValue] = useState('');
  const [working, setWorking] = useState('');
  const [hints, setHints] = useState(initialHints);
  const [left, setLeft] = useState(hintsLeft);
  const [mina, setMina] = useState(initialMina);
  const started = useRef(Date.now());
  const nextRef = useRef<HTMLButtonElement>(null);
  const { text, equation } = splitStem(question.stem);
  const tiles = question.options;
  const typed = question.kind === 'numeric' && !tiles ? parseQuantity(value) : null;

  const answer = useMutation({
    mutationFn: (response: AttemptResponse) => api<MarkResult>(`/api/practice/sessions/${enc(sessionId)}/answer`, { body: { questionId: question.id, response, timeMs: Date.now() - started.current } }),
    // Mina's line and chips change once the answer is in ("Why is B wrong?").
    onSuccess: (r) => {
      setMina(r.mina);
      onAnswered(r, hints, r.mina);
    },
  });
  const hint = useMutation({
    mutationFn: () => api<HintResult>(`/api/practice/sessions/${enc(sessionId)}/hint`, { body: {} }),
    onSuccess: (h) => {
      setHints(h.hints);
      setLeft(h.hintsLeft);
    },
  });

  useEffect(() => {
    if (result) nextRef.current?.focus();
  }, [result]);

  const canCheck = question.kind === 'worked' ? working.trim().length > 0 : question.kind === 'label' ? labels.every((l) => l >= 0) : tiles ? pick != null : !!typed;
  const check = () => {
    if (!canCheck || answer.isPending) return;
    if (question.kind === 'worked') answer.mutate({ kind: 'worked', working });
    else if (question.kind === 'label') answer.mutate({ kind: 'label', choices: labels, working: working || undefined });
    else if (tiles) answer.mutate({ kind: 'mcq', choice: pick!, working: working || undefined });
    else answer.mutate({ kind: 'numeric', value: typed!.value, unit: typed!.unit || undefined, raw: value, working: working || undefined });
  };
  const picked = result ? (pick ?? null) : pick;
  const hintsAvailable = Math.min(left, question.hintsAvailable - hints.length);

  return (
    <div className="mx-auto box-border flex w-full max-w-[1120px] flex-1 flex-wrap items-start gap-6 px-4 pt-4 pb-24 sm:px-6 sm:pt-2 sm:pb-12">
      <main className="flex min-w-0 flex-[999_1_560px] flex-col gap-4">
        <section aria-labelledby="q-h" className="flex flex-col gap-5 rounded-16 border border-line bg-surface p-5 sm:p-7">
          <h1 id="q-h" className="sr-only">
            Question {position} of {total}
          </h1>
          {/* Always rendered at a fixed height, so the question does not move between items with and without a reason. */}
          <p aria-hidden={reason ? undefined : true} className="flex h-5 items-center gap-1.5 text-13 text-muted">
            {reason?.icon && <Icon name={reason.icon} className="text-16" />}
            {reason?.text}
          </p>
          <span className="flex items-center gap-2 text-14 text-muted">
            <Icon name={AREA_ICON[question.area]} className="text-18 text-muted" />
            {question.courseName}, {question.marks} {question.marks === 1 ? 'mark' : 'marks'}
          </span>
          <Rich text={plainChem(text)} className="text-16 sm:text-20" />
          {equation && (
            <div className="rounded-12 bg-bg p-4 text-center text-16">
              <Rich text={plainChem(equation)} inline />
            </div>
          )}

          {question.figure && (
            <div className="flex justify-center rounded-12 bg-bg p-3 sm:p-4">
              <Figure figure={question.figure} />
            </div>
          )}

          {tiles && (
            <div role="radiogroup" aria-label="Answer choices" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {tiles.map((o, i) => (
                <Tile key={i} index={i} text={o} figure={question.optionFigures?.[i]} selected={picked === i} result={result} disabled={!!result || answer.isPending} onPick={() => setPick(i)} />
              ))}
            </div>
          )}

          {question.kind === 'label' && question.terms && (
            <LabelPicker terms={question.terms} labels={labels} setLabels={setLabels} result={result} disabled={!!result || answer.isPending} />
          )}

          {question.kind === 'numeric' && !tiles && (
            <div className="flex flex-col gap-2">
              <label htmlFor="answer" className="text-14 font-semibold text-ink-2">
                Your answer{question.sigFigs ? <span className="font-normal text-muted"> to {question.sigFigs} significant figures</span> : null}
              </label>
              <div className="flex items-center gap-3">
                <input
                  id="answer"
                  inputMode="decimal"
                  autoComplete="off"
                  value={value}
                  disabled={!!result}
                  onChange={(e) => setValue(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && check()}
                  placeholder="e.g. 2.1 or 3.5e-4"
                  aria-describedby={question.unit ? 'answer-unit' : undefined}
                  aria-invalid={value.trim() !== '' && !typed}
                  className={cx('min-h-12 w-full max-w-[280px] rounded-12 border bg-bg px-4 text-16 text-ink placeholder:text-muted', result ? (result.correct ? 'border-success' : 'border-weak-bg') : 'border-line')}
                />
                {question.unit && (
                  <span id="answer-unit" className="text-16 font-semibold text-ink-2">
                    <Sym>{question.unit}</Sym>
                  </span>
                )}
              </div>
              {value.trim() !== '' && !typed && <span className="text-14 text-weak">Start with a number, like 0.25 or 2.5e-3.</span>}
            </div>
          )}

          <div className="flex flex-col gap-2">
            <label htmlFor="work" className="text-14 font-semibold text-ink-2">
              {question.kind === 'worked' ? 'Your answer' : question.kind === 'label' ? 'Your notes' : 'Your working'}
            </label>
            {question.kind === 'worked' && !result && (
              <p className="text-13 leading-normal text-ink-2">
                We may send your working to Anthropic in the US for AI marking. Leave out personal details.{' '}
                <a href="https://stemina.com.au/privacy/#ai-marking-and-mina" target="_blank" rel="noreferrer">How to request a human review</a>
              </p>
            )}
            <textarea
              id="work"
              rows={question.kind === 'worked' ? 6 : 3}
              value={working}
              readOnly={!!result}
              onChange={(e) => setWorking(e.target.value)}
              placeholder={question.kind === 'worked' ? 'Show each step: formula, substitution, answer with units.' : 'Optional. Your steps earn method marks.'}
              className="resize-y rounded-12 border border-line bg-bg px-4 py-3 text-14 leading-normal text-ink placeholder:text-muted"
            />
          </div>

          {!result && (
            <div className="flex flex-wrap justify-end gap-3">
              {answer.error && (
                <p role="alert" className="mr-auto self-center text-14 text-weak">
                  {(answer.error as Error).message}
                </p>
              )}
              <Button
                data-track="practice.hint"
                variant="secondary"
                onClick={() => hint.mutate()}
                disabled={hintsAvailable <= 0 || hint.isPending}
                aria-label={`Hint, ${left} left in this set`}
                className="w-full px-5 sm:w-auto"
              >
                <Icon name="lightbulb" className="text-20 text-muted" />
                Hint
                <span className="text-14 font-normal text-muted">{left}</span>
              </Button>
              <Button data-track="practice.check" onClick={check} disabled={!canCheck || answer.isPending} className="w-full px-7 sm:w-auto">
                {answer.isPending ? 'Checking…' : 'Check'}
              </Button>
            </div>
          )}
        </section>

        {result && <Feedback result={result} questionId={question.id} sessionId={sessionId} last={position >= total} finishing={finishing} onNext={onNext} nextRef={nextRef} />}
      </main>

      <MinaPanel
        sessionId={sessionId}
        questionId={question.id}
        mina={mina}
        setMina={setMina}
        hints={hints}
        hintError={hint.error ? (hint.error as Error).message : null}
        onSwapped={onSwapped}
      />
    </div>
  );
}

/** Label the diagram: one term picker per numbered marker on the figure. */
function LabelPicker({ terms, labels, setLabels, result, disabled }: { terms: string[]; labels: number[]; setLabels: (l: number[]) => void; result: MarkResult | null; disabled: boolean }) {
  return (
    <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
      <legend className="mb-2 text-14 font-semibold text-ink-2">Label each numbered part</legend>
      <ol className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2">
        {labels.map((l, i) => {
          const right = result?.correctLabels?.[i];
          const good = result != null && right === l;
          const bad = result != null && !good;
          return (
            <li key={i} className="flex min-w-0 flex-col gap-1">
              <div className="flex items-center gap-3">
                <span
                  aria-hidden
                  className={cx('flex h-8 w-8 flex-none items-center justify-center rounded-pill text-14 font-bold', good ? 'bg-success text-surface' : bad ? 'bg-weak-bg text-on-brand' : 'bg-brand text-on-brand')}
                >
                  {good ? <Icon name="check" className="text-20" /> : bad ? <Icon name="close" className="text-20" /> : i + 1}
                </span>
                <label htmlFor={`label-${i}`} className="sr-only">
                  Part {i + 1}
                </label>
                <select
                  id={`label-${i}`}
                  value={l}
                  disabled={disabled}
                  onChange={(e) => setLabels(labels.map((x, j) => (j === i ? Number(e.target.value) : x)))}
                  className={cx(inputClass, 'min-w-0 cursor-pointer pr-3', good ? 'border-success' : bad ? 'border-weak-bg' : '')}
                >
                  <option value={-1} disabled>
                    Choose…
                  </option>
                  {terms.map((t, k) => (
                    <option key={k} value={k}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              {bad && right != null && (
                <span className="pl-11 text-14 text-ink-2">
                  <span className="sr-only">Part {i + 1} is </span>
                  <span aria-hidden className="font-semibold">Answer: </span>
                  {terms[right]}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </fieldset>
  );
}

function Tile({ index, text, figure, selected, result, disabled, onPick }: { index: number; text: string; figure?: FigureData; selected: boolean; result: MarkResult | null; disabled: boolean; onPick: () => void }) {
  const good = !!result && result.correctIndex === index;
  const bad = !!result && selected && !good;
  const faded = !!result && !good && !selected;
  if (figure)
    return (
      <button
        type="button"
        role="radio"
        aria-checked={selected}
        aria-disabled={disabled}
        data-track="practice.answer_option"
        aria-label={`${LETTERS[index]}: ${figure.alt}`}
        onClick={() => !disabled && onPick()}
        className={cx(
          'flex min-w-0 flex-col items-stretch gap-2 rounded-12 border-2 p-3 text-left text-ink',
          disabled ? 'cursor-default' : 'cursor-pointer hover:border-line-strong',
          good ? 'border-success' : bad ? 'border-weak-bg' : selected ? 'border-brand' : 'border-line',
          selected ? 'bg-selected' : 'bg-surface',
          faded && 'opacity-50',
        )}
      >
        <span
          aria-hidden
          className={cx(
            'flex h-8 w-8 flex-none items-center justify-center rounded-8 text-14 font-bold',
            good ? 'bg-success text-surface' : bad ? 'bg-weak-bg text-on-brand' : selected ? 'bg-brand text-on-brand' : 'bg-track text-ink-2',
          )}
        >
          {good ? <Icon name="check" className="text-20" /> : bad ? <Icon name="close" className="text-20" /> : LETTERS[index]}
        </span>
        <Figure figure={figure} compact className="mx-auto" />
        {/* The description is the option's text: it gives the answer away, so it shows only once marked. */}
        {result && (
          <span className="text-14 text-ink-2">
            <Rich text={plainChem(text)} inline />
          </span>
        )}
        {good && <span className="sr-only">, correct answer</span>}
        {bad && <span className="sr-only">, your answer, incorrect</span>}
      </button>
    );
  return (
    <button data-track="practice.answer_option"
      type="button"
      role="radio"
      aria-checked={selected}
      aria-disabled={disabled}
      onClick={() => !disabled && onPick()}
      className={cx(
        'flex min-h-15 items-center gap-3 rounded-12 border-2 px-4 py-3 text-left text-ink',
        disabled ? 'cursor-default' : 'cursor-pointer hover:border-line-strong',
        good ? 'border-success' : bad ? 'border-weak-bg' : selected ? 'border-brand' : 'border-line',
        selected ? 'bg-selected' : 'bg-surface',
        faded && 'opacity-50',
      )}
    >
      <span
        aria-hidden
        className={cx(
          'flex h-8 w-8 flex-none items-center justify-center rounded-8 text-14 font-bold',
          good ? 'bg-success text-surface' : bad ? 'bg-weak-bg text-on-brand' : selected ? 'bg-brand text-on-brand' : 'bg-track text-ink-2',
        )}
      >
        {good ? <Icon name="check" className="text-20" /> : bad ? <Icon name="close" className="text-20" /> : LETTERS[index]}
      </span>
      <span className="min-w-0 text-16 font-semibold">
        <Rich text={plainChem(text)} inline />
      </span>
      {good && <span className="sr-only">, correct answer</span>}
      {bad && <span className="sr-only">, your answer, incorrect</span>}
    </button>
  );
}

function Feedback({ result: r, questionId, sessionId, last, finishing, onNext, nextRef }: { result: MarkResult; questionId: string; sessionId: string; last: boolean; finishing: boolean; onNext: () => void; nextRef: React.RefObject<HTMLButtonElement | null> }) {
  const tone = r.correct ? 'good' : 'bad';
  return (
    <section aria-labelledby="fb-h" aria-live="polite" className={cx('flex flex-col gap-4 rounded-16 border-2 bg-surface px-5 py-5 sm:px-7 sm:py-6', tone === 'good' ? 'border-success' : 'border-weak-bg')}>
      <div className="flex items-center gap-3">
        <span aria-hidden className={cx('flex h-9 w-9 flex-none items-center justify-center rounded-pill', tone === 'good' ? 'bg-success text-surface' : 'bg-weak-bg text-on-brand')}>
          <Icon name={r.correct ? 'check' : 'close'} className="text-22" />
        </span>
        <h2 id="fb-h" className={cx('text-20', tone === 'good' ? 'text-success' : 'text-weak')}>
          {r.correct ? 'Correct' : 'Not quite'}
        </h2>
        <span className="num ml-auto text-20" aria-label={`${r.marksAwarded} of ${r.marksTotal} marks`}>
          {r.marksAwarded}/{r.marksTotal}
        </span>
      </div>
      <p className="text-16 leading-normal text-ink-2">
        <Rich text={r.feedback} inline />
      </p>
      <ul aria-label="Marking" className="m-0 flex list-none flex-col gap-2 p-0">
        {r.steps.map((s, i) => (
          <li key={i} className="flex items-center gap-2 text-14">
            <Icon name={s.awarded >= s.marks ? 'check_circle' : 'cancel'} label={`${s.awarded} of ${s.marks} ${s.marks === 1 ? 'mark' : 'marks'}`} className={cx('text-20', s.awarded >= s.marks ? 'text-success' : 'text-weak')} />
            <span>
              <Note text={s.text} />
            </span>
          </li>
        ))}
      </ul>
      {r.notes.map((n) => (
        <p key={n} className="flex items-center gap-2 text-14 text-ink-2">
          <Icon name="info" className="text-18 text-muted" />
          {n}
        </p>
      ))}
      {!r.correct && (
        <details className="rounded-12 bg-bg px-4 py-3 text-14">
          <summary className="cursor-pointer font-semibold text-ink">
            Worked solution · answer: <Rich text={r.correctAnswer} inline />
          </summary>
          <Rich text={r.solution} className="mt-3 text-ink-2" />
        </details>
      )}
      <div className="flex flex-wrap items-center gap-3 border-t border-track pt-4">
        <span className="flex min-w-0 flex-[1_1_auto] items-center gap-1.5 text-14 leading-snug text-ink-2" title={r.concept.name}>
          <span className="line-clamp-2 min-w-0 break-words">
            <Sym>{conceptLabel(r.concept.name)}</Sym>
          </span>
        </span>
        <QuestionVote questionId={questionId} sessionId={sessionId} initial={r.vote ?? null} className="ml-auto" />
        <AnswerButton state={r.correct ? 'correct' : 'wrong'} data-track="practice.next" ref={nextRef} onClick={onNext} disabled={finishing} className="ml-auto flex-none">
          {last ? (finishing ? 'Adding up…' : 'See results') : 'Next question'}
        </AnswerButton>
      </div>
    </section>
  );
}

/** "Calculating K_c and comparing with Q" → "K_c concept", as the board labels it; other names stay whole. */
export function conceptLabel(name: string): string {
  const sym = name.match(/\b[A-Za-z]_(?:\{[^}]+\}|[A-Za-z0-9]+)/);
  return sym ? `${sym[0]} concept` : name;
}

function MinaPanel({
  sessionId,
  questionId,
  mina,
  setMina,
  hints,
  hintError,
  onSwapped,
}: {
  sessionId: string;
  questionId: string;
  mina: MinaAsideReply;
  setMina: (p: MinaAsideReply) => void;
  hints: string[];
  hintError: string | null;
  onSwapped: () => void;
}) {
  const name = useCompanionName();
  const [text, setText] = useState('');
  const [asked, setAsked] = useState<string | null>(null);
  const refresh = useRepRefresh();
  const ask = useMutation({
    mutationFn: (t: string) => api<MinaAsideReply>('/api/mina/aside', { body: { text: t, context: { sessionId, questionId } } }),
    // The question goes back into the box; "Try again" resends it.
    onError: (_e, t) => setText(t),
    onSuccess: (r) => {
      refresh(r.repCost);
      setMina(r);
      if (r.swapped) onSwapped();
    },
  });
  const send = (t: string) => {
    const v = t.trim();
    if (!v || ask.isPending) return;
    setAsked(v);
    setText('');
    ask.mutate(v);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    send(text);
  };
  return (
    <aside aria-labelledby="mina-h" className="box-border flex min-w-0 flex-[1_1_300px] flex-col gap-3 rounded-16 border border-line bg-surface p-5">
      <div className="flex items-center gap-3">
        <MinaAvatar size={32} expression={ask.isPending ? 'focus' : 'portrait'} />
        <h2 id="mina-h" className="sr-only">
          {name}
        </h2>
      </div>
      {asked && <p className="self-end rounded-12 border border-line px-3 py-2 text-14 text-ink-2">{asked}</p>}
      <div aria-live="polite" className="flex flex-col gap-3 empty:hidden">
        {ask.isPending ? (
          <p className="rounded-12 bg-bg px-4 py-3 text-14 leading-normal text-muted">{name} is thinking…</p>
        ) : ask.isError ? (
          <MinaError error={ask.error} onRetry={() => send(ask.variables)} className="flex flex-wrap items-center gap-3 rounded-12 bg-bg px-4 py-3" />
        ) : (
          mina.text ? (
            <div className="min-w-0 rounded-12 bg-bg px-4 py-3 text-14 leading-normal">
              {/* A model answer, including one that rounds to zero REP, is full Markdown: paragraphs, lists, tables, display maths. */}
              {mina.repCost != null ? <Rich text={mina.text} className="text-14" /> : <MinaText text={mina.text} />}
            </div>
          ) : null
        )}
      </div>
      {!ask.isPending && !ask.isError && <RepCostNote cost={mina.repCost} />}
      {hints.map((h, i) => (
        <div key={i} className="rounded-12 bg-selected px-4 py-3 text-14 leading-normal">
          <span className="sr-only">Hint {i + 1}: </span>
          <Rich text={h} inline />
        </div>
      ))}
      {hintError && <p className="text-14 text-weak">{hintError}</p>}
      <MinaQuestionNotice />
      <div className="flex flex-wrap gap-2">
        {/* A chip the learner just used is not offered again under Mina's answer to it. */}
        {mina.suggestions.filter((s) => s !== asked).map((s) => (
          <button data-track="practice.mina_prompt" key={s} type="button" onClick={() => send(s)} className="min-h-10 cursor-pointer rounded-12 border border-line-strong bg-transparent px-3 text-14 text-ink">
            {s}
          </button>
        ))}
      </div>
      <form onSubmit={submit}>
        <label htmlFor="chat" className="sr-only">
          Ask {name}
        </label>
        <input
          id="chat"
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={`Ask ${name}`}
          className="box-border min-h-11.5 w-full rounded-12 border border-line bg-bg px-4 text-14 text-ink placeholder:text-muted"
        />
      </form>
    </aside>
  );
}

/** Mina's short lines (whyWrong, swaps, diagnosis notes): plain text with K_c notation, or inline Markdown + KaTeX. */
const MinaText = Note;

function Summary({ view, summary: s }: { view: PracticeSessionView; summary: PracticeSummary }) {
  const nav = useNavigate();
  const qc = useQueryClient();
  const again = useMutation({
    mutationFn: () => api<PracticeSessionView>('/api/practice/sessions', { body: { courseId: view.courseId, mode: view.mode, conceptId: s.concepts.length === 1 && view.mode === 'concept' ? s.concepts[0].id : undefined } }),
    onSuccess: (v) => {
      track('practice_start', { kind: v.mode, courseId: v.courseId, via: 'again' }); // "Practise again" on the results screen: only once the set exists
      qc.setQueryData(['practice', 'sessions', v.id], v);
      nav(`/practice/${enc(v.id)}`);
    },
  });
  const wrong = view.answered.filter((a) => !a.correct).map((a) => a.questionId);
  const retry = useMutation({
    mutationFn: () => api<PracticeSessionView>('/api/practice/sessions', { body: { courseId: view.courseId, mode: 'review', questionIds: wrong } }),
    onSuccess: (v) => {
      track('practice_start', { kind: v.mode, courseId: v.courseId, via: 'retry', count: wrong.length }); // "Retry the ones you missed"
      qc.setQueryData(['practice', 'sessions', v.id], v);
      nav(`/practice/${enc(v.id)}`);
    },
  });
  const comp = COMPANIONS.find((c) => c.id === s.companionUnlocked);
  const perfect = s.correct === s.total;
  // The XP rolls up from zero once the summary is on screen.
  const [xp, setXp] = useState(0);
  useEffect(() => setXp(s.xp), [s.xp]);
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto box-border flex w-full max-w-[1120px] items-center gap-4 px-4 py-3 sm:px-6 sm:py-5">
        <Link to="/practice" aria-label="Close" className="flex h-11 w-11 flex-none items-center justify-center rounded-12 text-muted hover:text-ink">
          <Icon name="close" className="text-24" />
        </Link>
        <div role="progressbar" aria-label="Practice set progress" aria-valuemin={0} aria-valuemax={s.total} aria-valuenow={s.total} className="h-1.5 flex-1 rounded-pill bg-track">
          <div className="h-1.5 w-full rounded-pill bg-brand" />
        </div>
        <span className="num flex-none text-14 text-muted">
          {view.answered.length || s.total}/{s.total}
        </span>
      </header>
      <main className="mx-auto box-border flex w-full max-w-[720px] flex-col gap-4 px-4 pt-4 pb-24 sm:px-6 sm:pt-2">
        <section aria-labelledby="sum-h" className="flex flex-col gap-6 rounded-16 border border-line-strong bg-surface p-5 sm:p-8">
          <div className="flex items-center gap-4">
            <span aria-hidden className="flex h-14 w-14 flex-none items-center justify-center rounded-pill bg-selected text-brand-ink">
              <Icon name={perfect ? 'trophy' : 'task_alt'} className="text-30" />
            </span>
            <div className="flex min-w-0 flex-col gap-1">
              <h1 id="sum-h" className="text-20 sm:text-28">
                {perfect ? 'Perfect set' : 'Set complete'}
              </h1>
              <span className="text-14 text-muted">{view.courseName}</span>
            </div>
            <span className="num ml-auto text-20 text-brand-ink sm:text-28">+<RollingNumber value={xp} /> XP</span>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <Stat value={`${s.correct}/${s.total}`} label="Correct" />
            <Stat value={`${s.marksAwarded}/${s.marksTotal}`} label="Marks" />
            <Stat value={`+${s.xp}`} label="XP earned" />
          </div>
          {s.concepts.length > 0 && (
            <div>
              <h2 id="mastery-h" className="mb-2 text-14">Concept mastery (out of 100)</h2>
              <ul aria-labelledby="mastery-h" className="m-0 flex list-none flex-col p-0">
                {s.concepts.map((k) => {
                  const delta = k.after - (k.before ?? k.after);
                  const color = delta > 0 ? 'text-success' : delta < 0 ? 'text-weak' : 'text-muted';
                  return (
                    <li key={k.id} className="flex min-h-12 items-center gap-3 border-t border-track text-14">
                      <Icon name={delta > 0 ? 'trending_up' : delta < 0 ? 'trending_down' : 'horizontal_rule'} label={delta > 0 ? 'Up' : delta < 0 ? 'Down' : undefined} className={cx('text-20', color)} />
                      <span className="min-w-0 flex-1 font-medium">
                        <Sym>{k.name}</Sym>
                      </span>
                      <span className="num whitespace-nowrap">
                        {k.before ?? 'New'} → <span className={color}>{k.after}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          {s.diagnosis && (
            <div className="flex items-start gap-3 rounded-12 bg-bg px-4 py-3">
              <MinaAvatar size={32} expression={perfect ? 'cheering' : 'encourage'} />
              <p className="text-14 leading-normal">
                <span className="sr-only">Practice feedback. </span>
                <MinaText text={s.diagnosis} />
              </p>
            </div>
          )}
          {comp && (
            <div className="flex items-center gap-4 rounded-12 bg-selected px-4 py-3">
              <CompanionAvatar id={comp.id} size={56} expression="cheering" />
              <p className="text-14 leading-normal">
                <span className="font-semibold">{comp.name} the {comp.species.toLowerCase()} joined you.</span> {comp.learnPerk}.{' '}
                <Link to="/companions">See companions</Link>
              </p>
            </div>
          )}
          {(again.error || retry.error) && <p role="alert" className="text-14 text-weak">{((again.error || retry.error) as Error).message}</p>}
          <div className="flex flex-wrap gap-3">
            <Button data-track="practice.again" onClick={() => again.mutate()} disabled={again.isPending} className="w-full sm:w-auto">
              {again.isPending ? 'Starting…' : 'Practise again'}
            </Button>
            {wrong.length > 0 && (
              <Button data-track="practice.retry_missed" variant="secondary" onClick={() => retry.mutate()} disabled={retry.isPending} className="w-full sm:w-auto">
                {retry.isPending ? 'Starting…' : `Retry ${wrong.length === 1 ? 'the one you missed' : `the ${wrong.length} you missed`}`}
              </Button>
            )}
            <ButtonLink to={`/learn/${enc(view.courseId)}${s.concepts.length ? `?concept=${enc(s.concepts[0].id)}` : ''}`} variant="secondary" className="w-full px-5 sm:w-auto">
              Open the map
            </ButtonLink>
            <ButtonLink to="/home" variant="quiet" className="w-full sm:w-auto">
              Home
            </ButtonLink>
          </div>
        </section>
      </main>
    </div>
  );
}

const Stat = ({ value, label }: { value: string; label: string }) => (
  <span className="flex flex-col gap-1">
    <span className="num text-20 font-bold">{value}</span>
    <span className="text-12 text-muted">{label}</span>
  </span>
);
