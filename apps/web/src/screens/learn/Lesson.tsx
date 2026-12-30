// A text lesson: design/play/boards/Lesson.dc.html (+ .light, .phone). Header (close, course and dimension, title, view
// tabs), the main panel (the current section; the Video and 3D views), the section progress bar, the chapter strip
// (one chip per section) and Mina. Data: GET /api/lessons/:id; PUT …/progress on every move; POST …/check for the
// in-lesson checks (first answer counts toward mastery); POST …/complete at the end (+XP, streak).
import { AREA_ICON, type LessonCheckResult, type LessonCompleteResult, type LessonView } from '@app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { ApiError, api, enc } from '../../lib/api';
import { track } from '../../lib/track';
import { Button, ButtonLink, ErrorState, Icon, IconButton, Loading, Sym, Tabs, cx } from '../../ui';
import { HABER_PRESETS, HaberControls, HaberStage, useHaber } from './HaberStudio';
import { MinaPanel } from './MinaPanel';
import { type CheckState, SECTION_ICON, SectionView } from './Sections';

type View = 'read' | 'video' | '3d';

export default function Lesson() {
  const { lessonId = '' } = useParams();
  useLessonOpened(lessonId);
  const q = useQuery({ queryKey: ['lesson', lessonId], queryFn: () => api<LessonView>(`/api/lessons/${enc(lessonId)}`) });
  if (q.isPending) return <Loading label="Loading lesson" />;
  if (q.error)
    return (
      <div className="mx-auto flex max-w-[640px] flex-col gap-4 px-4 py-10">
        {q.error instanceof ApiError && q.error.status === 404 ? <ErrorState error={new Error('This lesson does not exist (any more).')} /> : <ErrorState error={q.error} retry={() => q.refetch()} />}
        <Link to="/learn" className="self-center text-14 font-semibold">
          Back to the map
        </Link>
      </div>
    );
  return <LessonScreen key={lessonId} lesson={q.data} />;
}

/** One `lesson_open` per lesson opened (the screen remounts per lesson). */
function useLessonOpened(lessonId: string) {
  useEffect(() => {
    if (lessonId) track('lesson_open', { ref: lessonId });
  }, [lessonId]);
}

/** The lesson screen; exported (with answered checks) for the dev-only render audit (screens/dev/RenderAudit.tsx). */
export function LessonScreen({ lesson, initialChecks }: { lesson: LessonView; initialChecks?: Record<number, CheckState> }) {
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const total = lesson.sections.length;
  const [index, setIndex] = useState(() => (lesson.progress.completed ? 0 : lesson.progress.sectionIndex));
  const [checks, setChecks] = useState<Record<number, CheckState>>(initialChecks ?? {});
  const [done, setDone] = useState<LessonCompleteResult | null>(null);
  const [studyMinutes, setStudyMinutes] = useState(0);
  const view: View = params.get('view') === '3d' && lesson.studio ? '3d' : params.get('view') === 'video' ? 'video' : 'read';
  const setView = (v: View) => setParams((p) => (v === 'read' ? p.delete('view') : p.set('view', v), p), { replace: true });
  const haber = useHaber();
  const section = lesson.sections[index];
  // Elements are found by id, not by object refs: the dev-only AgenticReact render tracker rewrites the props of any
  // fiber it reaches through a host element's RefObject, which blanks the screen in `pnpm dev`.

  const clock = useRef<{ since: number | null; elapsed: number; index: number; stopped: boolean; pending: Promise<void> }>({
    since: null, elapsed: 0, index, stopped: false, pending: Promise.resolve(),
  });
  const saveProgress = (sectionIndex: number, final = false) => {
    const c = clock.current;
    const now = Date.now();
    if (c.since !== null) c.elapsed += now - c.since;
    c.since = !final && document.visibilityState === 'visible' && document.hasFocus() ? now : null;
    const minutes = final ? Math.round(c.elapsed / 60_000) : Math.floor(c.elapsed / 60_000);
    c.elapsed = final ? 0 : c.elapsed - minutes * 60_000;
    c.index = sectionIndex;
    const body = { sectionIndex, percent: lesson.progress.completed ? 100 : Math.min(99, Math.round(((sectionIndex + 1) / total) * 100)), minutes };
    // Reopening starts from the cached lesson, so it must hold the newest position or leaving would save the old one back.
    // A refetch still in flight would put the old position back, so drop it first.
    void qc.cancelQueries({ queryKey: ['lesson', lesson.id] });
    qc.setQueryData<LessonView>(['lesson', lesson.id], (l) => l && { ...l, progress: { ...l.progress, sectionIndex, percent: body.percent } });
    c.pending = c.pending.catch(() => {}).then(async () => {
      const res = await fetch(`/api/lessons/${enc(lesson.id)}/progress`, {
        method: 'PUT', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', keepalive: true, body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error('Could not save lesson progress');
    });
    return c.pending;
  };
  useEffect(() => {
    const c = clock.current;
    const channel = new BroadcastChannel(`lesson-time:${lesson.id}`);
    let displayedMs = 0;
    let displaySince: number | null = null;
    const updateDisplay = (broadcast = true) => {
      const now = Date.now();
      if (displaySince !== null) {
        displayedMs += now - displaySince;
        displaySince = now;
      }
      setStudyMinutes(Math.floor(displayedMs / 60_000));
      if (broadcast) channel.postMessage({ type: 'time', ms: displayedMs });
    };
    channel.onmessage = (event: MessageEvent<{ type: string; ms?: number }>) => {
      if (event.data.type === 'request') updateDisplay();
      if (event.data.type === 'time' && typeof event.data.ms === 'number') {
        updateDisplay(false);
        displayedMs = Math.max(displayedMs, event.data.ms);
        setStudyMinutes(Math.floor(displayedMs / 60_000));
      }
    };
    channel.postMessage({ type: 'request' });
    const resume = () => {
      if (!c.stopped && c.since === null && document.visibilityState === 'visible' && document.hasFocus()) {
        c.since = Date.now();
        displaySince = c.since;
      }
    };
    const pause = () => {
      if (c.since !== null) {
        updateDisplay();
        displaySince = null;
        c.elapsed += Date.now() - c.since;
        c.since = null;
      }
    };
    const visibility = () => document.visibilityState === 'visible' ? resume() : pause();
    resume();
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('blur', pause);
    window.addEventListener('focus', resume);
    const interval = window.setInterval(() => {
      if (c.stopped && displaySince !== null) { updateDisplay(); displaySince = null; }
      if (!c.stopped && c.since !== null && displaySince === null) displaySince = Date.now();
      updateDisplay();
      if (c.since !== null && c.elapsed + Date.now() - c.since >= 25 * 60_000) void saveProgress(c.index).catch(console.error);
    }, 1000);
    const pagehide = () => { if (!c.stopped) { c.stopped = true; void saveProgress(c.index, true).catch(console.error); } };
    const pageshow = (event: PageTransitionEvent) => { if (event.persisted) { c.stopped = false; resume(); } };
    window.addEventListener('pagehide', pagehide);
    window.addEventListener('pageshow', pageshow);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('blur', pause);
      window.removeEventListener('focus', resume);
      window.removeEventListener('pagehide', pagehide);
      window.removeEventListener('pageshow', pageshow);
      window.clearInterval(interval);
      updateDisplay();
      channel.close();
      if (!c.stopped && (c.since !== null || c.elapsed > 0)) void saveProgress(c.index, true).catch(console.error);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the current chapter chip visible.
  useEffect(() => {
    document.getElementById('lesson-chapters')?.querySelector('[aria-current="step"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }, [index]);

  const go = (i: number) => {
    if (i < 0 || i >= total || i === index) return;
    void saveProgress(i).catch(console.error);
    qc.invalidateQueries({ queryKey: ['home'] });
    setIndex(i);
    setDone(null);
    if (view === '3d') haber.preset(lesson.sections[i].title);
    requestAnimationFrame(() => {
      const el = document.getElementById('lesson-stage');
      if (!el) return;
      if (el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
      el.querySelector<HTMLElement>('#section-h')?.focus({ preventScroll: true });
    });
  };

  const check = useMutation({
    mutationFn: (b: { sectionIndex: number; choice: number }) => api<LessonCheckResult>(`/api/lessons/${enc(lesson.id)}/check`, { body: b }),
    onSuccess: (result, b) => {
      setChecks((c) => ({ ...c, [b.sectionIndex]: { choice: b.choice, result } }));
      if (result.mastery) for (const k of [['map'], ['concept', lesson.conceptId], ['home']]) qc.invalidateQueries({ queryKey: k });
    },
    onError: (e, b) => setChecks((c) => ({ ...c, [b.sectionIndex]: { choice: b.choice, error: (e as Error).message || 'Could not check that answer. Try again.' } })),
  });
  const answer = (choice: number) => {
    setChecks((c) => ({ ...c, [index]: { choice } }));
    check.mutate({ sectionIndex: index, choice });
  };

  const complete = useMutation({
    mutationFn: async () => {
      clock.current.stopped = true;
      await saveProgress(clock.current.index, true);
      return api<LessonCompleteResult>(`/api/lessons/${enc(lesson.id)}/complete`, { body: {} });
    },
    onSuccess: (r) => {
      setDone(r);
      for (const k of [['home'], ['me'], ['map'], ['lesson', lesson.id]]) qc.invalidateQueries({ queryKey: k });
    },
    onError: () => {
      clock.current.stopped = false;
      if (document.visibilityState === 'visible' && document.hasFocus()) clock.current.since = Date.now();
    },
  });
  const last = index === total - 1;
  const next = () => (last ? complete.mutate() : go(index + 1));

  const tabs = [
    { key: 'read' as const, label: 'Read', icon: 'menu_book' },
    { key: 'video' as const, label: 'Video', icon: 'play_circle' },
    ...(lesson.studio ? [{ key: '3d' as const, label: '3D', icon: 'view_in_ar' }] : []),
  ];
  const exitTo = `/learn/${enc(lesson.courseId)}?concept=${enc(lesson.conceptId)}`;
  const progress = done ? 100 : Math.round(((index + 1) / total) * 100);

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto box-border flex w-full max-w-[1280px] items-center gap-4 px-4 py-3 sm:px-6 sm:py-5">
        <Link to={exitTo} aria-label="Exit lesson" className="flex h-11 w-11 flex-none items-center justify-center rounded-12 text-muted no-underline hover:text-ink">
          <Icon name="close" className="text-24" />
        </Link>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex items-center gap-2 truncate text-14 text-muted">
            <Icon name={AREA_ICON[lesson.area]} className="text-18 text-muted" />
            <span className="truncate">
              {lesson.courseName}, <Sym>{lesson.dimension}</Sym>
            </span>
          </span>
          <h1 className="truncate text-16 sm:text-20">
            <Sym>{lesson.title}</Sym>
          </h1>
        </div>
        <Tabs label="View mode" items={tabs} value={view} onChange={setView} hideLabels className="flex-none" />
      </header>

      <p className="mx-auto w-full max-w-[1280px] px-4 text-14 text-ink-2 sm:px-6">Study time: {studyMinutes} min</p>

      <div className="mx-auto box-border flex w-full max-w-[1280px] flex-1 flex-wrap items-start gap-6 px-4 pt-2 pb-24 sm:px-6 sm:pb-12">
        <main className="flex min-w-0 flex-[999_1_600px] flex-col gap-4">
          <div id="lesson-stage" className="scroll-mt-4">
            {view === '3d' ? (
              <HaberStage h={haber} />
            ) : view === 'video' ? (
              <section aria-label="Video" className="flex h-80.5 flex-col items-center justify-center gap-3 rounded-16 border border-line bg-inset px-6 text-center sm:h-120.5">
                <Icon name="movie" className="text-40 text-muted" />
                <h2 className="text-20">Video lessons are coming soon</h2>
                <p className="max-w-[420px] text-14 leading-normal text-ink-2">Everything in this lesson is in the text version, with worked examples and a quick check.</p>
                <Button data-track="lesson.read" variant="secondary" size="md" onClick={() => setView('read')}>
                  Read the lesson
                </Button>
              </section>
            ) : done ? (
              <Complete lesson={lesson} result={done} />
            ) : (
              <section aria-label="Lesson" className="min-h-80 rounded-16 border border-line bg-surface p-5 sm:min-h-120 sm:p-8">
                <SectionView section={section} index={index} total={total} check={checks[index]} onAnswer={answer} />
                {last && (
                  <div className="mt-8 flex flex-col gap-2 border-t border-track pt-6">
                    <Button data-track="lesson.finish" onClick={() => complete.mutate()} disabled={complete.isPending} className="w-full sm:w-auto sm:self-start">
                      {lesson.progress.completed ? 'Finish again' : `Finish lesson, +${lesson.xp} XP`}
                    </Button>
                    {complete.error && (
                      <p role="alert" className="text-14 text-weak">
                        Could not save: {(complete.error as Error).message}
                      </p>
                    )}
                  </div>
                )}
              </section>
            )}
          </div>

          <div className="flex items-center gap-3 sm:gap-4">
            <IconButton data-track="lesson.prev" icon="arrow_back" label="Previous section" onClick={() => go(index - 1)} disabled={index === 0} className="size-12" />
            <IconButton
              data-track="lesson.next"
              tone="brand"
              icon={last ? 'check' : 'arrow_forward'}
              label={last ? 'Finish lesson' : 'Next section'}
              onClick={next}
              disabled={complete.isPending || (last && !!done)}
              className="size-12"
              iconClassName="text-28"
            />
            <div role="img" aria-label={`Section ${index + 1} of ${total}`} className="relative h-1.5 flex-1 rounded-pill bg-track">
              <div className="h-1.5 rounded-pill bg-brand" style={{ width: `${progress}%` }} />
              {lesson.sections.slice(1).map((_, i) => (
                <span key={i} aria-hidden className="absolute top-0 h-1.5 w-0.75 bg-inset" style={{ left: `${((i + 1) / total) * 100}%` }} />
              ))}
            </div>
            <span className="num flex-none text-14 text-muted">
              {index + 1} / {total}
            </span>
          </div>

          {view === '3d' && <HaberControls h={haber} />}

          <nav id="lesson-chapters" aria-label="Chapters" className="flex gap-2 overflow-x-auto pb-1">
            {lesson.sections.map((s, i) => {
              const cur = i === index;
              const has3d = !!lesson.studio && s.title in HABER_PRESETS;
              return (
                <button data-track="lesson.step"
                  key={i}
                  type="button"
                  onClick={() => go(i)}
                  aria-current={cur ? 'step' : undefined}
                  className={cx('flex min-h-11 flex-none cursor-pointer items-center gap-2 rounded-12 border px-3.5 text-14 whitespace-nowrap text-ink', cur ? 'border-brand bg-selected' : 'border-line bg-surface hover:border-line-strong')}
                >
                  <span className="num text-12 text-muted">{String(i + 1).padStart(2, '0')}</span>
                  <Sym>{s.title}</Sym>
                  {has3d ? <Icon name="view_in_ar" label="has 3D" className="text-18 text-muted" /> : s.kind !== 'text' && <Icon name={SECTION_ICON[s.kind]} label={s.kind === 'check' ? 'quick check' : s.kind === 'example' ? 'worked example' : 'summary'} className="text-18 text-muted" />}
                  {checks[i]?.result && <span className="sr-only">, answered</span>}
                </button>
              );
            })}
          </nav>

          {view === '3d' && (
            <section aria-label="Lesson text" className="rounded-16 border border-line bg-surface p-5 sm:p-8">
              <SectionView section={section} index={index} total={total} check={checks[index]} onAnswer={answer} />
            </section>
          )}
        </main>

        <MinaPanel lesson={lesson} section={section} haber={view === '3d' ? haber : undefined} />
      </div>
    </div>
  );
}

function Complete({ lesson, result }: { lesson: LessonView; result: LessonCompleteResult }) {
  return (
    <section aria-labelledby="done-h" className="flex min-h-80 flex-col items-center justify-center gap-4 rounded-16 border border-line-strong bg-surface p-6 text-center sm:min-h-120 sm:p-10">
      <Icon name="emoji_events" className="text-56 text-streak" />
      <h2 id="done-h" tabIndex={-1} className="text-28">
        Lesson complete
      </h2>
      <p className="flex flex-wrap items-center justify-center gap-3 text-16">
        {result.xp > 0 ? <span className="num rounded-12 bg-selected px-3 py-1.5 text-brand-ink">+{result.xp} XP</span> : <span className="text-ink-2">Already completed, so no extra XP this time.</span>}
        <span className="flex items-center gap-1 font-semibold text-streak">
          <img src="/assets/streak.svg" alt="" width={20} height={20} />
          {result.streakDays} day streak
        </span>
      </p>
      <p className="max-w-[460px] text-14 leading-normal text-ink-2">
        <Sym>{`Lock in ${lesson.conceptName} with a practice set while it is fresh.`}</Sym>
      </p>
      <div className="mt-2 flex w-full flex-wrap justify-center gap-3">
        <ButtonLink to={`/practice?concept=${enc(lesson.conceptId)}`} className="flex-[1_1_180px] sm:flex-none">
          Practise this
        </ButtonLink>
        {lesson.nextLessonId && (
          <ButtonLink to={`/lesson/${enc(lesson.nextLessonId)}`} variant="secondary" className="flex-[1_1_180px] sm:flex-none">
            Next lesson
          </ButtonLink>
        )}
        <ButtonLink to={`/learn/${enc(lesson.courseId)}?concept=${enc(lesson.conceptId)}`} variant="quiet" className="flex-[1_1_180px] sm:flex-none">
          Back to the map
        </ButtonLink>
      </div>
    </section>
  );
}
