// Mistakes: every question the learner got wrong (practice, Arena, Ask Mina), as a list grouped by topic or by day.
// No board of its own; built from the Dashboard's card rows and the practice reveal. Data: GET /api/practice/mistakes.
// The view is in the URL (?view=time); a row expands in place to the question, the learner's last pick and the answer.
import { AREA_ICON, type MistakeEntry, type MistakeSource, type MistakesView, type SubjectArea } from '@app/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api, enc } from '../../lib/api';
import { ButtonLink, Card, ErrorState, Figure, Icon, IconButton, IconSegments, Loading, Rich, Sym, cx } from '../../ui';
import { plainChem } from './plainChem';
import { splitStem } from './Session';

const LETTERS = 'ABCD';
// The nav's icons for the areas a mistake came from (Ask Mina has no tab: a chat icon).
const SOURCE: Record<MistakeSource, { icon: string; label: string }> = {
  practice: { icon: 'quiz', label: 'Practice' },
  arena: { icon: 'swords', label: 'Arena' },
  mina: { icon: 'forum', label: 'Ask Mina' },
};

// The subject's icon (AREA_ICON, as on the Dashboard and Learn) in its world-art hue (the Home hero's art-* tokens).
const AREA_TINT: Record<SubjectArea, string> = { maths: 'text-art-maths', physics: 'text-art-physics', chemistry: 'text-art-chemistry', biology: 'text-art-biology' };

type View = 'topic' | 'time' | 'frequent';
type Section = { key: string; title: string; stage?: string | null; items: MistakeEntry[] };

export default function Mistakes() {
  const q = useQuery({ queryKey: ['mistakes'], queryFn: () => api<MistakesView>('/api/practice/mistakes') });
  const [params, setParams] = useSearchParams();
  const v = params.get('view');
  const view: View = v === 'time' || v === 'frequent' ? v : 'topic';
  // null until the learner folds something: then the view's default (topics start folded when there are more than 3).
  const [folded, setFolded] = useState<Set<string> | null>(null);
  const [open, setOpen] = useState<Set<string>>(new Set());

  if (q.isPending) return <Loading />;
  if (q.error) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  const { items, total } = q.data;
  // Most missed is one flat list, so it is a single section without a heading.
  const sections = view === 'topic' ? byTopic(items) : view === 'time' ? byDay(items) : [{ key: 'all', title: '', items: [...items].sort((a, b) => b.wrongCount - a.wrongCount || b.lastWrongAt.localeCompare(a.lastWrongAt)) }];
  const collapsed = folded ?? new Set(view === 'topic' && sections.length > 3 ? sections.map((s) => s.key) : []);
  const setCollapsed = (f: (c: Set<string>) => Set<string>) => setFolded(f(collapsed));
  const anyCollapsed = sections.some((s) => collapsed.has(s.key));
  const foldLabel = `${anyCollapsed ? 'Expand' : 'Collapse'} all ${view === 'topic' ? 'topics' : 'days'}`;
  const toggle = (set: Set<string>, key: string) => {
    const next = new Set(set);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    return next;
  };
  const setView = (v: View) => {
    setFolded(null);
    setParams(v === 'topic' ? {} : { view: v }, { replace: true });
  };

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="flex items-baseline gap-2 text-20 font-bold sm:text-28">
            Mistakes
            <span className="num text-16 font-normal text-muted">{total}</span>
          </h1>
          {total > items.length && <p className="text-14 text-muted">Showing the latest {items.length}.</p>}
        </div>
        {items.length > 0 && (
          <div className="flex items-center gap-2">
            <IconSegments label="View" value={view} onChange={setView} items={[
              { value: 'topic', icon: 'category', label: 'Group by topic', track: 'mistakes.view_topic' },
              { value: 'time', icon: 'schedule', label: 'By time', track: 'mistakes.view_time' },
              { value: 'frequent', icon: 'local_fire_department', label: 'Most missed', track: 'mistakes.view_frequent' },
            ]} />
            {view !== 'frequent' && <IconButton
              data-track="mistakes.fold"
              icon={anyCollapsed ? 'unfold_more' : 'unfold_less'}
              label={foldLabel}
              title={foldLabel}
              onClick={() => setFolded(anyCollapsed ? new Set() : new Set(sections.map((s) => s.key)))}
              className="size-12 text-ink-2 hover:text-ink"
              iconClassName="text-22"
            />}
          </div>
        )}
      </header>

      {!items.length ? (
        <div className="flex flex-col items-center gap-2 rounded-16 border border-line bg-surface p-8 text-center">
          <Icon name="assignment_late" className="text-24 text-muted" />
          <p className="text-16 text-ink-2">No mistakes yet. Wrong answers from practice, Ask Mina and the Arena land here.</p>
          <Link to="/practice" className="text-14 font-semibold">Go to practice</Link>
        </div>
      ) : (
        sections.map((s) => {
          const shut = collapsed.has(s.key);
          const misses = s.items.reduce((n, m) => n + m.wrongCount, 0);
          return (
            <Card key={s.key} aria-labelledby={s.title ? `sec-${s.key}` : undefined} aria-label={s.title ? undefined : 'Most missed questions'} className="flex flex-col p-4 sm:p-6">
              {s.title && <h2 id={`sec-${s.key}`} className="font-sans text-16 font-semibold tracking-normal">
                <button
                  type="button"
                  data-track="mistakes.section"
                  aria-expanded={!shut}
                  onClick={() => setCollapsed((c) => toggle(c, s.key))}
                  className="flex min-h-11 w-full cursor-pointer items-center gap-2 bg-transparent px-1 text-left text-ink"
                >
                  <Icon name={shut ? 'chevron_right' : 'keyboard_arrow_down'} className="text-22 text-muted" />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="min-w-0 break-words">{s.title}</span>
                      <Stage stage={s.stage ?? null} />
                    </span>
                    <span className="block text-12 font-normal text-muted">
                      {s.items.length} {s.items.length === 1 ? 'question' : 'questions'} · {misses} {misses === 1 ? 'miss' : 'misses'}
                    </span>
                  </span>
                </button>
              </h2>}
              {!shut && (
                <ul className={cx('m-0 flex list-none flex-col p-0', s.title ? 'mt-2' : '[&>li:first-child]:border-t-0')}>
                  {s.items.map((m) => (
                    <Row key={m.question.id} m={m} view={view} open={open.has(m.question.id)} onToggle={() => setOpen((o) => toggle(o, m.question.id))} />
                  ))}
                </ul>
              )}
            </Card>
          );
        })
      )}
    </>
  );
}

function byTopic(items: MistakeEntry[]): Section[] {
  // Entries arrive newest first, so each topic's first entry orders the sections by its most recent mistake.
  const map = new Map<string, Section>();
  for (const m of items) {
    const s = map.get(m.topic.id) ?? { key: m.topic.id, title: `${m.course.name} · ${m.topic.name}`, stage: m.stage, items: [] };
    s.items.push(m);
    map.set(m.topic.id, s);
  }
  return [...map.values()];
}

const dayKey = (d: Date) => d.toLocaleDateString('en-CA');

function byDay(items: MistakeEntry[]): Section[] {
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const map = new Map<string, Section>();
  for (const m of items) {
    const at = new Date(m.lastWrongAt);
    const key = dayKey(at);
    const title = key === dayKey(today) ? 'Today' : key === dayKey(yesterday) ? 'Yesterday' : at.toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');
    const s = map.get(key) ?? { key, title, items: [] };
    s.items.push(m);
    map.set(key, s);
  }
  return [...map.values()];
}

// Inside a day section (time view) the day is in the heading, so a row shows only the time.
const when = (iso: string, view: View) => new Date(iso).toLocaleString('en-AU', view === 'time' ? { hour: 'numeric', minute: '2-digit' } : { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

// The curriculum stage (orders.ts) as a short badge: Y11, Y12, Ext; IB SL, HL. The full label is the accessible name.
const STAGE_SHORT: Record<string, string> = { 'Year 11': 'Y11', 'Year 12': 'Y12', 'Beyond the syllabus': 'Ext', 'Standard level': 'SL', 'Higher level': 'HL' };

function Stage({ stage }: { stage: string | null }) {
  if (!stage) return null;
  return (
    <span className={pill}>
      <span aria-hidden>{STAGE_SHORT[stage] ?? stage}</span>
      <span className="sr-only">{stage}</span>
    </span>
  );
}

// A small outlined pill on the row's second line; the frequency pill is filled from 3 misses up.
const pill = 'inline-flex h-5 flex-none items-center gap-1 rounded-pill border border-line-strong px-2 text-12 font-semibold text-ink-2';

function Row({ m, view, open, onToggle }: { m: MistakeEntry; view: View; open: boolean; onToggle: () => void }) {
  const src = SOURCE[m.sources[0]];
  const panel = `mistake-${m.question.id}`;
  return (
    <li className="border-t border-track">
      <button
        type="button"
        data-track="mistakes.row"
        aria-expanded={open}
        aria-controls={panel}
        onClick={onToggle}
        className="flex min-h-14 w-full cursor-pointer items-center gap-3 bg-transparent px-1 py-2 text-left text-ink"
      >
        <Icon name={src.icon} label={m.sources.map((s) => SOURCE[s].label).join(', ')} className="text-18 text-muted" />
        <span className="min-w-0 flex-1">
          {/* A hard clip, not text-overflow: KaTeX's positioned parts paint past an ellipsis; `relative` also contains its
              absolutely placed MathML, which otherwise widened the page. */}
          <span className="relative block overflow-hidden whitespace-nowrap text-14 font-medium">
            {/* The first paragraph only: a display block later in the stem would break the line. */}
            <Rich text={plainChem(splitStem(m.question.stem).text.split(/\n\s*\n/)[0])} inline />
          </span>
          {/* Badges, then concept and time; on a phone the meta wraps under the badges, and only the concept truncates. */}
          <span className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-12 text-muted">
            {view !== 'topic' && (
              <span className={pill}>
                <Icon name={AREA_ICON[m.question.area]} className={cx('text-14', AREA_TINT[m.question.area])} />
                <span className="sr-only sm:not-sr-only">{m.course.name}</span>
              </span>
            )}
            <Stage stage={m.stage} />
            <span className={cx(pill, m.wrongCount >= 3 && 'border-weak-bg bg-weak-bg text-on-brand')}>
              <span aria-hidden>×{m.wrongCount}</span>
              <span className="sr-only">Wrong {m.wrongCount} {m.wrongCount === 1 ? 'time' : 'times'}</span>
            </span>
            <span className="flex min-w-0 flex-[1_1_160px] gap-1">
              <span className="min-w-0 truncate">
                <Sym>{view === 'topic' ? m.concept.name : `${m.topic.name} · ${m.concept.name}`}</Sym>
              </span>
              <span className="flex-none">· {when(m.lastWrongAt, view)}</span>
            </span>
          </span>
        </span>
        {m.resolved && (
          <span className="flex flex-none items-center gap-1 text-12 font-semibold text-success">
            <Icon name="check_circle" className="text-16" />
            <span className="sr-only sm:not-sr-only">Fixed</span>
          </span>
        )}
        <Icon name={open ? 'keyboard_arrow_up' : 'keyboard_arrow_down'} className="text-20 text-muted" />
      </button>
      {open && <Detail id={panel} m={m} />}
    </li>
  );
}

function Detail({ id, m }: { id: string; m: MistakeEntry }) {
  const q = m.question;
  const { text, equation } = splitStem(q.stem);
  const tiles = q.options;
  const timedOut = m.lastChoice == null && m.sources[0] === 'arena';
  return (
    <div id={id} className="flex flex-col gap-4 px-1 pt-1 pb-5">
      <Rich text={plainChem(text)} className="text-16" />
      {equation && (
        <div className="rounded-12 bg-bg p-4 text-center text-16">
          <Rich text={plainChem(equation)} inline />
        </div>
      )}
      {q.figure && (
        <div className="flex justify-center rounded-12 bg-bg p-3">
          <Figure figure={q.figure} />
        </div>
      )}
      {tiles ? (
        <ul aria-label="Answer choices" className="m-0 flex list-none flex-col gap-2 p-0">
          {tiles.map((o, i) => {
            const good = m.correctIndex === i;
            const mine = m.lastChoice === i && !good;
            return (
              <li key={i} className={cx('flex flex-wrap items-center gap-3 rounded-12 border-2 px-3 py-2', good ? 'border-success' : mine ? 'border-weak-bg' : 'border-line')}>
                <span aria-hidden className={cx('flex h-8 w-8 flex-none items-center justify-center rounded-8 text-14 font-bold', good ? 'bg-success text-surface' : mine ? 'bg-weak-bg text-on-brand' : 'bg-track text-ink-2')}>
                  {LETTERS[i]}
                </span>
                <span className="min-w-0 flex-1 text-14 font-semibold">
                  {q.optionFigures?.[i] && <Figure figure={q.optionFigures[i]} compact />}
                  <Rich text={plainChem(o)} inline />
                </span>
                {good && <Mark icon="check_circle" label="Correct answer" className="text-success" />}
                {mine && <Mark icon="cancel" label="Your answer" className="text-weak" />}
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="flex flex-col gap-1 rounded-12 bg-bg px-4 py-3 text-14">
          {m.lastAnswer && (
            <span className="mb-2 flex flex-wrap items-center gap-1.5">
              <span className="flex items-center gap-1.5 font-semibold text-weak">
                <Icon name="cancel" className="text-18" />
                Your answer:
              </span>
              <Sym>{m.lastAnswer}</Sym>
            </span>
          )}
          <span className="flex items-center gap-1.5 font-semibold text-success">
            <Icon name="check_circle" className="text-18" />
            {q.kind === 'worked' ? 'Model answer' : 'Correct answer'}
          </span>
          {q.kind === 'worked' ? <Rich text={m.correctAnswer} className="text-ink-2" /> : <Rich text={m.correctAnswer} inline />}
        </div>
      )}
      {timedOut && (
        <p className="flex items-center gap-1.5 text-14 text-ink-2">
          <Icon name="timer_off" className="text-18 text-muted" />
          Time ran out before you answered.
        </p>
      )}
      {m.solution && (
        <div className="rounded-12 bg-bg px-4 py-3 text-14">
          <p className="font-semibold text-ink">Worked solution</p>
          <Rich text={m.solution} className="mt-2 text-ink-2" />
        </div>
      )}
      <ButtonLink to={`/practice?concept=${enc(m.concept.id)}`} data-track="mistakes.practise" variant="secondary" size="md" className="self-start">
        <Icon name="play_arrow" className="text-18 text-muted" />
        Practise this concept
      </ButtonLink>
    </div>
  );
}

function Mark({ icon, label, className }: { icon: string; label: string; className: string }) {
  return (
    <span className={cx('flex flex-none items-center gap-1 text-12 font-semibold', className)}>
      <Icon name={icon} className="text-18" />
      {label}
    </span>
  );
}
