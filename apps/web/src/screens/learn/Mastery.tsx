// Learn tab, the mastery map: design/play/boards/Mastery.dc.html (+ .light, .phone).
// Data: the four subjects (AREA_COURSES) for the tabs, GET /api/courses/:id/map, GET /api/concepts/:id. The map's top 3
// recommended concepts (`recommended`) carry a star whose label is the reason; the map opens on the first of them, and
// the concept panel spells the reason out.
import { AREA_COURSES, AREA_ICON, MASTERY, type MasteryMap, type ConceptDetail } from '@app/shared';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { api, enc } from '../../lib/api';
import { ButtonLink, Empty, ErrorState, Icon, Loading, Sym, buttonClass, cx } from '../../ui';

type Concept = MasteryMap['topics'][number]['concepts'][number];

const isWeak = (s: number | null) => s != null && s < MASTERY.WEAK;

/** A score, or a quiet ring for "not started": the map must not repeat a word on every row. */
function Score({ value, className }: { value: number | null; className?: string }) {
  if (value == null) return <Icon name="radio_button_unchecked" label="Not started" className={cx('justify-self-end text-18 text-muted', className)} />;
  return <span className={cx('num text-right text-14', isWeak(value) ? 'text-weak' : 'text-ink', className)}>{value}</span>;
}

export default function Mastery() {
  const { courseId: routeCourse } = useParams();
  const courseId = AREA_COURSES.some((c) => c.id === routeCourse) ? routeCourse! : AREA_COURSES[0].id;
  return (
    <>
      <header className="flex flex-wrap items-center gap-4">
        <h1 className="flex-[1_1_auto] text-20 font-bold sm:text-28">Mastery</h1>
      </header>
      <CourseMap key={courseId} courseId={courseId} />
    </>
  );
}

function CourseMap({ courseId }: { courseId: string }) {
  const q = useQuery({ queryKey: ['map', courseId], queryFn: () => api<MasteryMap>(`/api/courses/${enc(courseId)}/map`) });
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const all = useMemo(() => q.data?.topics.flatMap((d) => d.concepts.map((s) => ({ ...s, topicId: d.id }))) ?? [], [q.data]);
  // Default selection: the first recommended concept; without one, the weakest started concept, as the board opens on
  // "Calculating Kc" (42).
  const fallback = useMemo(
    () => all.find((s) => s.id === q.data?.recommended[0]?.conceptId) ?? [...all].filter((s) => s.score != null).sort((a, b) => a.score! - b.score!)[0] ?? all[0],
    [all, q.data],
  );
  const selected = all.find((s) => s.id === (params.get('concept') ?? params.get('skill'))) ?? fallback;
  const [open, setOpen] = useState<string | null | undefined>(undefined);
  const openId = open === undefined ? selected?.topicId : open;

  if (q.isPending) return <Loading />;
  if (q.error) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  const m = q.data;
  const recommended = new Map(m.recommended.map((r) => [r.conceptId, r.reason]));
  if (!m.conceptsTotal) return <Empty icon="school" title={`${m.course.name} lessons are on the way`}>This subject has no concepts yet.</Empty>;

  const pick = (s: Concept) => {
    setParams((p) => (p.set('concept', s.id), p), { replace: true });
    // Phones stack the panel under the map: bring it into view, as the phone board shows it.
    if (matchMedia('(max-width: 600px)').matches) requestAnimationFrame(() => document.getElementById('concept-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  return (
    <>
      <section aria-label="Mastery overview" className="flex flex-col gap-3">
        <h2 className="text-20">Overall mastery <span className="num">{m.overallScore ?? '—'}</span></h2>
        <p className="text-14 text-muted">Scores are out of 100. Each average counts only concepts you have started.</p>
        <nav aria-label="Subject averages" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {AREA_COURSES.map((subject) => (
            <button data-track={`learn.course:${subject.id}`} key={subject.id} type="button" aria-pressed={subject.id === courseId}
              onClick={() => navigate(`/learn/${enc(subject.id)}`)}
              className={cx('flex min-h-12 items-center gap-2 rounded-12 border border-line px-3 text-left text-14 font-semibold text-ink', subject.id === courseId ? 'bg-selected' : 'bg-surface hover:bg-bg')}>
              <Icon name={AREA_ICON[subject.area]} className="text-18" />
              {subject.shortName}
              <Score value={m.subjects.find((s) => s.courseId === subject.id)?.score ?? null} className="ml-auto" />
            </button>
          ))}
        </nav>
      </section>
      <div className="flex flex-wrap items-start gap-6">
        <section aria-labelledby="dim-h" className="flex min-w-0 flex-[999_1_520px] flex-col gap-4 rounded-16 border border-line bg-surface p-6">
          <div className="flex items-end gap-4">
            <div className="flex flex-1 flex-col gap-1">
              <h2 id="dim-h" className="text-20">
                {m.course.name} topics
              </h2>
              <span className="text-14 text-muted">
                {m.conceptsStarted} of {m.conceptsTotal} concepts started
              </span>
            </div>
            {m.score != null && <span className="num text-40 leading-none font-bold">{m.score}</span>}
          </div>
          <Bar value={m.score} label={m.score == null ? 'Not started' : `Subject mastery ${m.score} of 100`} always />
          <ul className="mt-2 flex flex-col">
            {m.topics.map((d) => {
              const isOpen = openId === d.id;
              return (
                <li key={d.id} className="border-t border-track">
                  <button data-track="learn.topic_toggle"
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpen(isOpen ? null : d.id)}
                    className="grid min-h-13 w-full cursor-pointer grid-cols-[24px_minmax(0,1fr)_40px] items-center gap-3 border-0 bg-transparent p-0 text-left text-ink sm:grid-cols-[24px_minmax(0,1fr)_minmax(64px,160px)_40px]"
                  >
                    <Icon name={isOpen ? 'keyboard_arrow_down' : 'chevron_right'} className="text-24 text-muted" />
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate text-16 font-semibold">
                        <Sym>{d.name}</Sym>
                      </span>
                      {!isOpen && d.concepts.some((s) => recommended.has(s.id)) && <Icon name="star" label="Has a recommended concept" className="flex-none text-16 text-brand-ink" />}
                    </span>
                    <Bar value={d.score} label={d.score == null ? `${d.name}: not started` : `${d.name}: ${d.score}`} className="hidden sm:block" />
                    <Score value={d.score} />
                  </button>
                  {isOpen && (
                    <ul className="mb-3 flex flex-col gap-1 pl-9">
                      {d.concepts.map((s) => {
                        const sel = s.id === selected?.id;
                        return (
                          <li key={s.id}>
                            <button data-track="learn.concept_open"
                              type="button"
                              aria-pressed={sel}
                              onClick={() => pick(s)}
                              className={cx(
                                'grid min-h-11 w-full cursor-pointer grid-cols-[minmax(0,1fr)_40px] items-center gap-3 rounded-12 border-0 px-3 py-2 text-left text-ink sm:grid-cols-[minmax(0,1fr)_minmax(64px,160px)_40px] sm:py-0',
                                sel ? 'bg-selected' : 'bg-transparent hover:bg-bg',
                              )}
                            >
                              <span className="flex min-w-0 items-center gap-1.5">
                                <span className="min-w-0 text-14">
                                  <Sym>{s.name}</Sym>
                                  {isWeak(s.score) && <span className="sr-only">, needs work</span>}
                                </span>
                                {recommended.has(s.id) && <Icon name="star" label={`Recommended: ${recommended.get(s.id)}`} className="flex-none text-16 text-brand-ink" />}
                              </span>
                              <Bar value={s.score} label={s.score == null ? 'Not started' : `Mastery ${s.score}`} className="hidden sm:block" />
                              <Score value={s.score} />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
        {selected && <ConceptPanel conceptId={selected.id} area={m.course.area} reason={recommended.get(selected.id)} />}
      </div>
    </>
  );
}

function Bar({ value, label, className, always }: { value: number | null; label: string; className?: string; always?: boolean }) {
  return (
    <span role="img" aria-label={label} className={cx('block h-1.5 overflow-hidden rounded-pill bg-track', className)}>
      {(value != null || always) && <span className={cx('block h-full rounded-pill', isWeak(value) ? 'bg-weak-bg' : 'bg-brand')} style={{ width: `${value ?? 0}%` }} />}
    </span>
  );
}

// No object ref on the panel: see the AgenticReact note in Lesson.tsx.
function ConceptPanel({ conceptId, area, reason }: { conceptId: string; area: MasteryMap['course']['area']; reason?: string }) {
  const q = useQuery({ queryKey: ['concept', conceptId], queryFn: () => api<ConceptDetail>(`/api/concepts/${enc(conceptId)}`) });
  const body = () => {
    if (q.isPending) return <Loading />;
    if (q.error) return <ErrorState error={q.error} retry={() => q.refetch()} />;
    const s = q.data;
    return (
      <>
        <span className="flex items-center gap-2 text-14 text-muted">
          <Icon name={AREA_ICON[area]} className="text-18 text-muted" />
          <Sym>{s.dimension}</Sym>
        </span>
        <h2 id="sk-h" className="text-20 leading-snug">
          <Sym>{s.name}</Sym>
        </h2>
        {reason && (
          <span className="flex items-center gap-1.5 text-14 font-semibold text-ink-2">
            <Icon name="star" className="flex-none text-16 text-brand-ink" />
            Recommended: {reason}
          </span>
        )}
        {s.about && (
          <p className="text-14 leading-normal text-ink-2">
            <Sym>{s.about}</Sym>
          </p>
        )}
        {s.minutes != null && (
          <span className="flex items-center gap-1.5 text-13 text-muted">
            <Icon name="schedule" className="text-16" />
            {s.minutes} min lesson
          </span>
        )}
        {s.score != null && (
          <>
            <div className="flex items-center gap-4">
              <span className={cx('num text-40 leading-none font-bold', isWeak(s.score) ? 'text-weak' : 'text-ink')}>{s.score}</span>
              <Sparkline history={s.history.length ? s.history : [s.score, s.score]} weak={isWeak(s.score)} />
            </div>
            <p className="text-16 leading-normal text-ink-2">
              <Sym>{s.summary}</Sym>
            </p>
          </>
        )}
        {s.evidence.length > 0 && (
          <ul aria-label="Recent evidence" className="flex flex-col">
            {s.evidence.map((e, i) => (
              <li key={i} className="flex min-h-11.25 items-center gap-3 border-t border-track text-14">
                <span className="w-12 flex-none text-muted">{new Date(e.date).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })}</span>
                <span className="min-w-0 flex-1">{e.source}</span>
                <span className={cx('num', e.delta > 0 ? 'text-success' : e.delta < 0 ? 'text-weak' : 'text-muted')}>{e.delta > 0 ? `+${e.delta}` : e.delta < 0 ? `−${-e.delta}` : '0'}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap gap-3">
          {s.lessonId ? (
            <ButtonLink to={`/lesson/${enc(s.lessonId)}`} className="flex-[1_1_140px]">
              {/* "Re-learn" (the board's label) once the concept has a score; a concept not started yet is learnt first. */}
              {s.score == null ? 'Learn' : 'Re-learn'}
            </ButtonLink>
          ) : (
            <button data-track="learn.lesson_soon" type="button" disabled className={buttonClass('primary', 'lg', 'flex-[1_1_140px]')}>
              Lesson coming soon
            </button>
          )}
          <ButtonLink to={`/practice?concept=${enc(s.id)}`} variant="secondary" className="flex-[1_1_140px]">
            Practise
          </ButtonLink>
        </div>
      </>
    );
  };
  return (
    <aside id="concept-panel" aria-labelledby="sk-h" className="flex min-w-0 flex-[1_1_320px] scroll-mt-4 flex-col gap-4 rounded-16 border border-line bg-surface p-6">
      {body()}
    </aside>
  );
}

function Sparkline({ history, weak }: { history: number[]; weak: boolean }) {
  if (history.length < 2) return null;
  const trend = history.at(-1)! - history[0];
  const points = history.map((v, i) => `${(2 + (i * 146) / (history.length - 1)).toFixed(1)},${(46 - (v / 100) * 44).toFixed(1)}`).join(' ');
  return (
    <svg viewBox="0 0 150 48" width={150} height={48} role="img" aria-label={`Trend: ${trend > 0 ? 'up' : trend < 0 ? 'down' : 'flat'} ${Math.abs(trend)} over the last ${history.length} results`} className="flex-none">
      <polyline points={points} fill="none" className={weak ? 'stroke-weak' : 'stroke-ink'} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

