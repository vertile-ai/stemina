// Ask Mina (/mina, board AskMina): a full-page tutor chat. Every answer is typed blocks in one teaching pattern
// (POST /api/mina): the idea, a worked example revealed step by step, a quick check whose options become the
// learner's next message, then a question the server marks (POST /api/mina/questions/:id/answer). The conversation
// lives in this screen's state; there is no history page.
import { minaLook, MINA_ERRORS, type MinaAnswerResult, type MinaBlock, type MinaTurn } from '@app/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useMe } from '../../app/session';
import { api, enc } from '../../lib/api';
import { track } from '../../lib/track';
import { Button, Icon, Rich, cx } from '../../ui';
import { MinaAvatar, MinaError, PracticeLink, useCompanionName, useRepRefresh } from '../home/Mina';
import { plainChem } from '../practice/plainChem';
import { ChatCompanion } from './ChatCompanion';
import './chat-companion.css';
import { MinaComposer, emptyDraft, type MinaDraft } from './MinaComposer';

type Item = { from: 'me'; text: string; files: string[] } | { from: 'mina'; turn: MinaTurn };
type Example = Extract<MinaBlock, { type: 'example' }>;
type Check = Extract<MinaBlock, { type: 'check' }>;
type Question = Extract<MinaBlock, { type: 'question' }>;

const LETTERS = 'ABCD';
const STARTERS = ['Why doesn’t a catalyst change the yield?', 'How do I use the chain rule?', 'What should I study next?'];
const FOLLOW_UPS = [
  { label: 'Harder one', icon: 'trending_up' },
  { label: 'Another example', icon: 'edit_note' },
];
const RAIL = [
  { label: 'The idea', icon: 'lightbulb' },
  { label: 'Worked example', icon: 'edit_note' },
  { label: 'Quick check', icon: 'forum' },
  { label: 'Your turn', icon: 'quiz' },
];

/** Progress of the blocks the learner works through, keyed by `${messageId}:${blockIndex}`. */
interface Progress {
  /** Example steps shown. */
  steps: Record<string, number>;
  /** Quick check option picked. */
  picks: Record<string, number>;
  /** Questions answered. */
  answered: Record<string, true>;
}

export default function AskMina() {
  const me = useMe();
  const floating = me?.flags?.floatingCompanion;
  const name = useCompanionName();
  const refreshRep = useRepRefresh();
  const [items, setItems] = useState<Item[]>([]);
  const [conversationId, setConversationId] = useState<string>();
  const [balance, setBalance] = useState<number>();
  const [draft, setDraft] = useState(emptyDraft);
  const [progress, setProgress] = useState<Progress>({ steps: {}, picks: {}, answered: {} });
  const end = useRef<HTMLDivElement>(null);

  const ask = useMutation({
    mutationFn: (turn: MinaDraft) => {
      if (!turn.files.length) return api<MinaTurn>('/api/mina', { body: { text: turn.text, conversationId } });
      const form = new FormData();
      form.set('text', turn.text);
      if (conversationId) form.set('conversationId', conversationId);
      for (const file of turn.files) form.append('attachments', file);
      return api<MinaTurn>('/api/mina', { body: form });
    },
    onMutate: (turn) => setItems(xs => [...xs, { from: 'me', text: turn.text, files: turn.files.map(f => f.name) }]),
    onError: (_e, turn) => {
      setItems(xs => xs.slice(0, -1));
      setDraft(turn);
    },
    onSuccess: (turn) => {
      setConversationId(turn.conversationId);
      setBalance(turn.repBalance);
      setItems((xs) => [...xs, { from: 'mina', turn }]);
      refreshRep(turn.repCost);
    },
  });

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [items.length, ask.isPending]);

  // A question typed on Home arrives as router state and is sent once as the first turn. The ref holds across
  // StrictMode's second effect run; clearing the state keeps back and refresh from sending it again.
  const location = useLocation();
  const [origin] = useState(() => (location.state as { origin?: DOMRectReadOnly } | null)?.origin);
  const [composerOrigin] = useState(() => (location.state as { composerOrigin?: DOMRectReadOnly } | null)?.composerOrigin);
  const navigate = useNavigate();
  const handed = useRef(false);
  useEffect(() => {
    const text = (location.state as { ask?: unknown } | null)?.ask;
    if (handed.current || typeof text !== 'string') return;
    handed.current = true;
    navigate(location.pathname, { replace: true, state: null });
    const files: File[] = location.state?.files ?? [];
    if (!send(text, files)) setDraft({ text, files });
  });

  const send = (text: string, files: File[] = []) => {
    const t = text.trim();
    if ((!t && !files.length) || ask.isPending || broke) return false;
    track('mina_send', { surface: 'ask-mina', len: t.length }); // the length only, never the text
    ask.mutate({ text: t, files });
    return true;
  };
  const update = (part: keyof Progress, key: string, value: number | true) => setProgress((p) => ({ ...p, [part]: { ...p[part], [key]: value } }));

  const turns = items.filter((x): x is Extract<Item, { from: 'mina' }> => x.from === 'mina');
  const lastTurn = turns.at(-1)?.turn;
  const failed = ask.isError ? ask.variables : undefined;
  const rep = balance ?? me?.profile.repBalance;
  // Every answer uses REP: with none left, say so before the learner types and keep send off.
  const broke = rep === 0;

  return (
    <div className="flex h-dvh flex-col">
      <header className="mx-auto box-border flex w-full max-w-[1120px] shrink-0 items-center gap-1.5 py-3 pr-18 pl-2 sm:gap-3 sm:py-5 sm:pr-20 sm:pl-6">
        <Link to="/home" data-track="mina.close" aria-label={`Close ${name}`} className="flex h-11 w-11 flex-none items-center justify-center rounded-12 text-muted hover:text-ink">
          <Icon name="close" className="text-24" />
        </Link>
        <MinaAvatar size={40} />
        <h1 className="min-w-0 flex-1 truncate text-18 sm:text-20">{name}</h1>
        {rep != null && (
          <span title="Reputation (REP)" className="flex flex-none items-center gap-1 rounded-12 border border-line bg-surface px-2 py-2 sm:gap-1.5 sm:px-3">
            <img src="/assets/rep.svg" alt="" width={18} height={18} />
            <span className="num text-14">{rep.toLocaleString()}</span>
            <span className="text-13 font-bold">REP</span>
          </span>
        )}
      </header>

      <div className="mx-auto box-border flex min-h-0 w-full max-w-[1120px] flex-1 items-start gap-8 overflow-y-auto px-4 pt-2 pb-5 sm:px-6">
        <main aria-label={`Conversation with ${name}`} className="flex min-w-0 max-w-[760px] flex-1 flex-col gap-5">
          {items.length === 0 && (
            <section aria-labelledby="start-h" className="flex flex-col gap-3 pt-4 sm:pt-8">
              <h2 id="start-h" className="text-20 sm:text-28">
                What are you stuck on?
              </h2>
              <p className="text-16 leading-normal text-ink-2">
                I’m an AI tutor and I can make mistakes. Answers use Reputation (REP), your AI credits.
              </p>
              <p className="text-14 leading-normal text-ink-2">
                Stemina saves your chats and files and sends them to Anthropic in the United States.
                Remove names and private details first, including in filenames.{' '}
                <a href="https://stemina.com.au/privacy/#ai-marking-and-mina" target="_blank" rel="noreferrer">What we send and keep</a>
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {STARTERS.map((s) => (
                  <button data-track="mina.suggestion" key={s} type="button" disabled={ask.isPending || broke} onClick={() => send(s)} className="flex min-h-11 cursor-pointer items-center rounded-12 border border-line-strong bg-transparent px-3.5 text-left text-14 font-semibold text-ink hover:bg-surface disabled:cursor-not-allowed disabled:opacity-50">
                    {s}
                  </button>
                ))}
              </div>
            </section>
          )}
          {items.map((item, i) =>
            item.from === 'me' ? (
              <p key={i} className="max-w-[80%] self-end rounded-16 rounded-br-4 bg-selected px-4 py-3 text-16 leading-normal">
                {item.text}
                {item.files.map((file, i) => <span key={i} className="block break-all text-13 font-semibold">{file}</span>)}
              </p>
            ) : (
              <MinaRow key={i}>
                <span className="text-13 text-muted">AI answer</span>
                <Turn turn={item.turn} progress={progress} update={update} send={send} busy={ask.isPending || broke} />
                <div className="flex flex-wrap items-center gap-2">
                  {item.turn === lastTurn &&
                    FOLLOW_UPS.map((f) => (
                      <button data-track="mina.followup"
                        key={f.label}
                        type="button"
                        disabled={ask.isPending || broke}
                        onClick={() => send(f.label)}
                        className="flex min-h-10 cursor-pointer items-center gap-1.5 rounded-12 border border-line-strong bg-transparent px-3 text-14 text-ink disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Icon name={f.icon} className="text-18 text-muted" />
                        {f.label}
                      </button>
                    ))}
                  {item.turn.repCost > 0 && (
                    <span title="What this answer cost" className="ml-auto flex items-center gap-1 text-13 text-muted">
                      <img src="/assets/rep.svg" alt="" width={16} height={16} />
                      −{item.turn.repCost} REP
                    </span>
                  )}
                </div>
              </MinaRow>
            ),
          )}
          {/* Always mounted, so screen readers announce the text when it changes. */}
          <p role="status" className="sr-only">
            {ask.isPending ? `${name} is thinking…` : ''}
          </p>
          {ask.isPending && (
            <MinaRow thinking={!floating}>
              <p aria-hidden className="text-16 leading-normal text-muted">
                {name} is thinking…
              </p>
            </MinaRow>
          )}
          {failed ? (
            <MinaError error={ask.error} onRetry={() => send(failed.text, failed.files) && setDraft(emptyDraft)} />
          ) : (
            broke && (
              <div role="status" className="flex flex-wrap items-center gap-3">
                <p className="text-14 leading-normal text-weak">{MINA_ERRORS.needsRep}</p>
                <PracticeLink />
              </div>
            )
          )}
          <div ref={end} />
        </main>
        {lastTurn && <Rail turns={turns.map((t) => t.turn)} progress={progress} />}
      </div>

      <div className="mina-dock relative z-10 mx-auto box-border w-full max-w-[1120px] shrink-0 px-3 pb-3 sm:px-6 sm:pb-5">
        {floating && <ChatCompanion id={minaLook(me.profile.equippedCompanionId)} origin={origin} thinking={ask.isPending} />}
        <MinaComposer origin={composerOrigin} name={name} draft={draft} onChange={setDraft} disabled={ask.isPending || broke}
          onSend={() => { if (send(draft.text, draft.files)) setDraft(emptyDraft); }} />
      </div>
    </div>
  );
}

function MinaRow({ children, thinking = false }: { children: ReactNode; thinking?: boolean }) {
  return (
    <div className="flex items-start gap-3">
      <span className={cx('relative mt-1 shrink-0', !thinking && 'hidden sm:block')}>
        <MinaAvatar size={32} expression={thinking ? 'focus' : 'portrait'} />
        {thinking && (
          <span aria-hidden="true" className="companion-thought absolute -top-6 left-3 flex h-5 w-8 items-center justify-center gap-1 rounded-pill border border-line bg-surface text-brand-ink">
            <span /><span /><span />
          </span>
        )}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-3">{children}</div>
    </div>
  );
}

function Heading({ id, icon, children }: { id: string; icon: string; children: ReactNode }) {
  return (
    <h2 id={id} className="flex items-center gap-2 text-14 text-brand-ink">
      <Icon name={icon} className="text-20" />
      {children}
    </h2>
  );
}

/** One answer from Mina. Blocks after a worked example wait until its last step is shown. */
function Turn({ turn, progress, update, send, busy }: { turn: MinaTurn; progress: Progress; update: (part: keyof Progress, key: string, value: number | true) => void; send: (text: string) => boolean; busy: boolean }) {
  const hasExample = turn.blocks.some((b) => b.type === 'example');
  const out: ReactNode[] = [];
  for (const [i, b] of turn.blocks.entries()) {
    const key = `${turn.messageId}:${i}`;
    const id = `b-${turn.messageId}-${i}`;
    if (b.type === 'idea')
      out.push(
        <section key={key} aria-labelledby={hasExample ? id : undefined} className="flex flex-col gap-2">
          {hasExample && (
            <Heading id={id} icon="lightbulb">
              The idea
            </Heading>
          )}
          <Rich text={plainChem(b.md)} className="text-16 leading-normal" />
        </section>,
      );
    else if (b.type === 'example') {
      const shown = progress.steps[key] ?? 1;
      out.push(<ExampleCard key={key} id={id} example={b} shown={shown} onNext={() => update('steps', key, shown + 1)} />);
      if (shown < b.steps.length) break;
    } else if (b.type === 'check')
      out.push(
        <CheckBlock
          key={key}
          id={id}
          check={b}
          picked={progress.picks[key]}
          busy={busy}
          onPick={(o) => {
            if (send(b.options[o])) update('picks', key, o);
          }}
        />,
      );
    else out.push(<QuestionCard key={key} id={id} question={b} onAnswered={() => update('answered', key, true)} />);
  }
  return <>{out}</>;
}

function ExampleCard({ id, example: b, shown, onNext }: { id: string; example: Example; shown: number; onNext: () => void }) {
  const done = shown >= b.steps.length;
  const newest = useRef<HTMLLIElement>(null);
  const revealed = useRef(false);
  useEffect(() => {
    if (revealed.current) newest.current?.focus();
  }, [shown]);
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3.5 rounded-16 border border-line bg-surface p-4 sm:p-5">
      <Heading id={id} icon="edit_note">
        Worked example
      </Heading>
      <Rich text={plainChem(b.problem)} className="text-16 leading-normal" />
      {b.equation && (
        <div className="rounded-12 bg-bg px-4 py-3 text-center text-16">
          <Rich text={plainChem(b.equation)} inline />
        </div>
      )}
      <ol aria-label="Steps" className="m-0 flex list-none flex-col gap-2.5 p-0">
        {b.steps.slice(0, shown).map((s, i) => (
          <li key={i} ref={i === shown - 1 ? newest : undefined} tabIndex={i === shown - 1 ? -1 : undefined} className="flex items-start gap-3 outline-offset-4">
            <span aria-hidden className="num flex h-7 w-7 flex-none items-center justify-center rounded-8 bg-track text-13 text-ink-2">
              {i + 1}
            </span>
            <span className="flex min-w-0 flex-col gap-0.5 pt-0.5 text-15 leading-normal">
              <Rich text={plainChem(s.text)} inline />
              {s.why && <Rich text={plainChem(s.why)} inline className="text-14 text-muted" />}
            </span>
          </li>
        ))}
      </ol>
      {done ? (
        <p className="flex items-center gap-2 border-t border-track pt-3.5 text-15 font-semibold">
          <Icon name="check_circle" className="text-20 text-success" />
          <Rich text={plainChem(b.answer)} inline />
        </p>
      ) : (
        <Button data-track="mina.next_question"
          variant="secondary"
          size="md"
          onClick={() => {
            revealed.current = true;
            onNext();
          }}
          className="min-h-11 self-start px-4"
        >
          <Icon name="south" className="text-20" />
          Next step
        </Button>
      )}
    </section>
  );
}

function CheckBlock({ id, check: b, picked, busy, onPick }: { id: string; check: Check; picked: number | undefined; busy: boolean; onPick: (o: number) => void }) {
  const done = picked != null;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2.5">
      <Heading id={id} icon="forum">
        Quick check
      </Heading>
      <Rich text={plainChem(b.prompt)} className="text-16 leading-normal" />
      <div role="group" aria-labelledby={id} className="flex flex-wrap gap-2">
        {b.options.map((o, i) => {
          const sel = picked === i;
          return (
            <button data-track="mina.check_option"
              key={i}
              type="button"
              aria-pressed={sel}
              disabled={done || busy}
              onClick={() => onPick(i)}
              className={cx(
                'flex min-h-11 cursor-pointer items-center gap-2 rounded-12 border-2 px-3.5 text-left text-14 font-semibold text-ink disabled:cursor-default',
                sel ? 'border-brand bg-selected' : 'border-line-strong bg-transparent',
                done && !sel && 'opacity-50',
              )}
            >
              <Icon name={i === b.options.length - 1 ? 'quiz' : 'help'} className="text-18 text-muted" />
              <Rich text={plainChem(o)} inline />
            </button>
          );
        })}
      </div>
    </section>
  );
}

function QuestionCard({ id, question: q, onAnswered }: { id: string; question: Question; onAnswered: () => void }) {
  const [pick, setPick] = useState<number | null>(null);
  const qc = useQueryClient();
  const mark = useMutation({
    mutationFn: (choice: number) => api<MinaAnswerResult>(`/api/mina/questions/${enc(q.id)}/answer`, { body: { choice } }),
    onSuccess: () => {
      onAnswered();
      // A bank question's answer moves the recommender: the Dashboard, the maps and Mina's chips refetch when next shown.
      for (const queryKey of [['home'], ['mistakes'], ['map'], ['suggestions']]) qc.invalidateQueries({ queryKey });
    },
  });
  const r = mark.data;
  const result = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (r) result.current?.focus();
  }, [r]);
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4.5 rounded-16 border-2 border-line-strong bg-surface p-4 sm:p-6">
      <div className="flex items-center gap-2">
        <Heading id={id} icon="quiz">
          Your turn
        </Heading>
        <span className="ml-auto text-14 text-muted">1 mark</span>
      </div>
      <Rich text={plainChem(q.stem)} className="text-16 leading-normal sm:text-18" />
      <div role="radiogroup" aria-label="Answer choices" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {q.options.map((o, i) => {
          const selected = pick === i;
          const good = !!r && r.answer === i;
          const bad = !!r && selected && !good;
          const disabled = !!r || mark.isPending;
          return (
            <button data-track="mina.question_option"
              key={i}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-disabled={disabled}
              onClick={() => !disabled && setPick(i)}
              className={cx(
                'flex min-h-15 items-center gap-3 rounded-12 border-2 px-4 py-3 text-left text-ink',
                disabled ? 'cursor-default' : 'cursor-pointer hover:border-line-strong',
                good ? 'border-success' : bad ? 'border-weak-bg' : selected ? 'border-brand' : 'border-line',
                selected ? 'bg-selected' : 'bg-surface',
                !!r && !good && !selected && 'opacity-50',
              )}
            >
              <span
                aria-hidden
                className={cx(
                  'flex h-8 w-8 flex-none items-center justify-center rounded-8 text-14 font-bold',
                  good ? 'bg-success text-surface' : bad ? 'bg-weak-bg text-on-brand' : selected ? 'bg-brand text-on-brand' : 'bg-track text-ink-2',
                )}
              >
                {good ? <Icon name="check" className="text-20" /> : bad ? <Icon name="close" className="text-20" /> : LETTERS[i]}
              </span>
              <span className="min-w-0 text-15 font-semibold leading-snug">
                <Rich text={plainChem(o)} inline />
              </span>
              {good && <span className="sr-only">, correct answer</span>}
              {bad && <span className="sr-only">, your answer, incorrect</span>}
            </button>
          );
        })}
      </div>
      {!r && (
        <div className="flex flex-wrap items-center justify-end gap-3">
          {mark.error && (
            <p role="alert" className="mr-auto text-14 text-weak">
              {(mark.error as Error).message}
            </p>
          )}
          <Button data-track="mina.question_check" onClick={() => pick != null && mark.mutate(pick)} disabled={pick == null || mark.isPending} className="px-7">
            {mark.isPending ? 'Checking…' : 'Check'}
          </Button>
        </div>
      )}
      {/* Always mounted, so screen readers announce the result when it appears. */}
      <div aria-live="polite" className={cx('flex flex-col gap-2', r && 'border-t border-track pt-4')}>
        {r && (
          <>
            <p ref={result} tabIndex={-1} className={cx('flex items-center gap-2 text-16 font-bold outline-offset-4', r.correct ? 'text-success' : 'text-weak')}>
              <Icon name={r.correct ? 'check_circle' : 'cancel'} className="text-22" />
              {r.correct ? 'Correct' : 'Not quite'}
            </p>
            <Rich text={plainChem(r.explain)} className="text-15 leading-normal text-ink-2" />
          </>
        )}
      </div>
    </section>
  );
}

/** Desktop only: where the learner is in the latest teaching sequence (from the last answer with a worked example). */
function Rail({ turns, progress }: { turns: MinaTurn[]; progress: Progress }) {
  const startAt = Math.max(0, turns.findLastIndex((t) => t.blocks.some((b) => b.type === 'example')));
  const blocks = turns.slice(startAt).flatMap((t) => t.blocks.map((b, i) => ({ b, key: `${t.messageId}:${i}` })));
  const example = blocks.find((x) => x.b.type === 'example');
  const check = blocks.findLast((x) => x.b.type === 'check');
  const question = blocks.findLast((x) => x.b.type === 'question');
  const done = [
    blocks.some((x) => x.b.type === 'idea'),
    !!example && (progress.steps[example.key] ?? 1) >= (example.b as Example).steps.length,
    !!check && progress.picks[check.key] != null,
    !!question && !!progress.answered[question.key],
  ];
  const now = done.indexOf(false);
  return (
    <aside aria-labelledby="rail-h" className="sticky top-6 box-border hidden w-[240px] flex-none flex-col gap-3 rounded-16 border border-line bg-surface p-5 sm:flex">
      <h2 id="rail-h" className="text-14 text-muted">
        This answer
      </h2>
      <ol className="m-0 flex list-none flex-col gap-1 p-0">
        {RAIL.map((r, i) => (
          <li key={r.label} className={cx('flex min-h-10 items-center gap-2.5 rounded-10 px-2 text-14 font-semibold', i === now ? 'bg-selected text-ink' : done[i] ? 'text-ink' : 'text-muted')}>
            <Icon name={done[i] ? 'check_circle' : r.icon} className={cx('text-20', done[i] ? 'text-success' : i === now ? 'text-brand-ink' : 'text-muted')} />
            {r.label}
            <span className="sr-only">{done[i] ? ', done' : i === now ? ', now' : ', next'}</span>
          </li>
        ))}
      </ol>
    </aside>
  );
}
