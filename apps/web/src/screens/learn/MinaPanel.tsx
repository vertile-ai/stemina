// Mina, the lesson helper (Lesson board aside): "Practise this", a context bubble, suggestion chips and an ask box.
// Questions go to POST /api/mina/aside (workstream C): every answer comes from the AI model and uses REP. When it
// fails, the server's reason shows in the chat and the question goes back into the box.
import { type LessonSection, type LessonView, type MinaAsideReply } from '@app/shared';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { api, enc } from '../../lib/api';
import { Icon, IconButton, Rich, Sym, cx, inputClass } from '../../ui';
import { MinaAvatar, MinaError, MinaQuestionNotice, RepCostNote, useCompanionName, useRepRefresh } from '../home/Mina';
import type { Haber } from './HaberStudio';

interface Msg {
  me: boolean;
  text: string;
  repCost?: number;
}

const TIPS: Record<LessonSection['kind'], string> = {
  text: 'Read it once for the idea, then again for the why. Ask me if a step does not follow.',
  example: 'Cover the steps and try it yourself first. Then check each line and its reason.',
  check: 'Pick an answer. Your first try counts toward your mastery.',
  summary: 'Could you explain each point to a friend? Then finish the lesson for XP.',
};

export function MinaPanel({ lesson, section, haber }: { lesson: LessonView; section: LessonSection; haber?: Haber }) {
  const name = useCompanionName();
  const [chat, setChat] = useState<Msg[]>([]);
  const [draft, setDraft] = useState('');
  const [suggestions, setSuggestions] = useState<string[] | null>(null);
  const refresh = useRepRefresh();
  const ask = useMutation({
    mutationFn: (text: string) => api<MinaAsideReply>('/api/mina/aside', { body: { text, context: { lessonId: lesson.id } } }),
    // The question comes off the chat and back into the box; "Try again" resends it.
    onMutate: (text) => {
      setDraft('');
      setChat((c) => [...c, { me: true, text }]);
    },
    onError: (_e, text) => {
      setChat((c) => c.slice(0, -1));
      setDraft(text);
    },
    onSuccess: (reply) => {
      refresh(reply.repCost);
      setChat((c) => [...c, { me: false, text: reply.text, repCost: reply.repCost }]);
      if (reply.suggestions.length) setSuggestions(reply.suggestions.slice(0, 3));
    },
  });

  const send = (text: string) => {
    const q = text.trim();
    if (!q || ask.isPending) return;
    ask.mutate(q);
  };

  const chips: { label: string; ask: string }[] = haber
    ? [
        { label: 'Simpler', ask: 'Explain more simply' },
        { label: 'Why not Kc?', ask: 'Why doesn’t Kc change with pressure?' },
      ]
    : (suggestions ?? ['Simpler', 'Show an example']).map((s) => ({ label: s, ask: s === 'Simpler' ? 'Explain this more simply' : s }));

  const minutesLeft = Math.max(1, Math.round(lesson.minutes * (1 - lesson.sections.indexOf(section) / lesson.sections.length)));
  return (
    <aside aria-labelledby="mina-h" className="flex min-w-0 flex-[1_1_320px] flex-col gap-3 rounded-16 border border-line bg-surface p-5">
      <div className="flex items-center gap-3">
        <MinaAvatar size={36} expression={ask.isPending ? 'focus' : 'portrait'} />
        <h2 id="mina-h" className="flex-1 text-16">
          {name}
        </h2>
        <Link to={`/practice?concept=${enc(lesson.conceptId)}`} className="text-14 font-semibold no-underline">
          Practise this
        </Link>
      </div>
      <span className="flex items-center gap-2 self-end rounded-12 bg-selected px-3 py-2 text-14 text-ink-2">
        <Icon name={haber ? 'gesture' : 'menu_book'} className="text-18 text-brand-ink" />
        {haber ? 'What is this one doing?' : <span>Help with “<Sym>{section.title}</Sym>”</span>}
      </span>
      <div className="flex flex-col gap-2 rounded-12 bg-bg px-4 py-3 text-14 leading-normal">
        {haber ? (
          <>
            <span>
              <strong>{haber.answer.title}</strong> {haber.answer.what}
            </span>
            <span className="text-ink-2">{haber.answer.now}</span>
          </>
        ) : (
          <>
            <span>
              <strong><Sym>{section.title}</Sym>.</strong> {TIPS[section.kind]}
            </span>
            <span className="text-ink-2">
              {minutesLeft} min left in this lesson, +{lesson.xp} XP when you finish.
            </span>
          </>
        )}
      </div>
      <div aria-live="polite" className="flex flex-col gap-3 empty:-mt-3">
        {chat.map((m, i) => (
          <div key={i} className={cx('flex max-w-[88%] flex-col gap-1', m.me ? 'self-end' : 'self-start')}>
            <div className={cx('rounded-12 px-4 py-3 text-14 leading-normal', m.me ? 'bg-selected' : 'bg-bg')}>
              <span className="sr-only">{m.me ? 'You: ' : `${name}: `}</span>
              {m.me ? m.text : <Rich text={m.text} className="text-14" />}
            </div>
            <RepCostNote cost={m.repCost} />
          </div>
        ))}
        {ask.isPending && (
          <span role="status" className="self-start rounded-12 bg-bg px-4 py-3 text-14 text-muted">
            {name} is thinking…
          </span>
        )}
      </div>
      {ask.isError && <MinaError error={ask.error} onRetry={() => send(ask.variables)} />}
      <MinaQuestionNotice />
      <div className="flex flex-wrap gap-2">
        {chips.map((c) => (
          <button data-track="lesson.mina_prompt" key={c.label} type="button" disabled={ask.isPending} onClick={() => send(c.ask)} className="min-h-10 cursor-pointer rounded-12 border border-line-strong bg-transparent px-3 text-14 text-ink">
            {c.label}
          </button>
        ))}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          send(draft);
        }}
      >
        <label htmlFor="mina-ask" className="sr-only">
          Ask {name}
        </label>
        <input
          id="mina-ask"
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={haber ? `Ask ${name}, or tap a molecule` : `Ask ${name} about this lesson`}
          className={cx(inputClass, 'min-h-11.5 min-w-0 flex-1 px-4 text-14')}
        />
        <IconButton data-track="mina.send" type="submit" tone="brand" icon="arrow_upward" label="Send" iconClassName="text-22" />
      </form>
    </aside>
  );
}
