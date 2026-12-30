// The Practice tab: pick "Fix weak spots first", a course and concept, a review of past mistakes or a challenge set.
// No board of its own; built from the Dashboard and Practice boards' parts. Data: GET /api/practice;
// POST /api/practice/sessions starts a set and opens /practice/:id (design/play/boards/Practice.dc.html).
// Deep links: /practice?concept=<concept id> (Dashboard "Fix these first", Mastery "Practise", Lesson "Practise this")
// and /practice?mode=weak[&course=<course id>] start a set straight away.
import { AREA_ICON, COMPANIONS, MASTERY, type PracticeHome, type PracticeSessionView, type StartPracticeInput } from '@app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { WorksheetButton } from './WorksheetButton';
import { useMe } from '../../app/session';
import { api, enc } from '../../lib/api';
import { track } from '../../lib/track';
import { Button, buttonClass, Card, CardTitle, CompanionArt, Empty, ErrorState, Icon, Loading, Note, Sym, Tabs, cx } from '../../ui';

export default function Start() {
  const q = useQuery({ queryKey: ['practice'], queryFn: () => api<PracticeHome>('/api/practice') });
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const start = useMutation({
    mutationFn: (input: StartPracticeInput) => api<PracticeSessionView>('/api/practice/sessions', { body: input }),
    onSuccess: (v) => {
      track('practice_start', { kind: v.mode, courseId: v.courseId, via: 'launcher' }); // only a set that really started
      qc.setQueryData(['practice', 'sessions', v.id], v);
      nav(`/practice/${enc(v.id)}`);
    },
  });

  // Deep links start a set once, then leave the launcher behind (replace, so Back skips the auto-start).
  const launched = useRef(false);
  const concept = params.get('concept') ?? params.get('skill'); // ?skill= is the pre-rename link
  const mode = params.get('mode');
  useEffect(() => {
    if (launched.current || !q.data) return;
    if (concept) {
      launched.current = true;
      const courseId = q.data.courses.find((c) => c.concepts.some((s) => s.id === concept))?.id ?? concept.split('/')[0];
      start.mutate({ courseId, conceptId: concept, mode: 'concept' });
      setParams({}, { replace: true });
    } else if (mode === 'weak' && q.data.courses.length) {
      launched.current = true;
      const courseId = params.get('course') ?? q.data.weak[0]?.courseId ?? q.data.courses[0].id;
      start.mutate({ courseId, mode: 'adaptive' });
      setParams({}, { replace: true });
    }
  }, [q.data, concept, mode, params, setParams, start]);

  if (q.isPending || (start.isPending && launched.current)) return <Loading label="Building your set" />;
  if (q.error) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  return <Launcher home={q.data} start={(i) => start.mutate(i)} starting={start.isPending ? (start.variables ?? null) : null} error={start.error} />;
}

type StartFn = (i: StartPracticeInput) => void;

function Launcher({ home, start, starting, error }: { home: PracticeHome; start: StartFn; starting: StartPracticeInput | null; error: unknown }) {
  const me = useMe();
  const [courseId, setCourseId] = useState(home.weak[0]?.courseId ?? home.courses[0]?.id ?? '');
  const course = home.courses.find((c) => c.id === courseId) ?? home.courses[0];
  const comp = COMPANIONS.find((c) => c.id === me?.profile.equippedCompanionId);

  return (
    <>
      <Title stamina={home.stamina} />
      {error ? <ErrorState error={error} /> : null}
      <WeakSpots home={home} start={start} starting={starting} companion={comp && comp.tier === 'starter' ? comp : undefined} />
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-20">By concept</h2>
          <Tabs label="Subject" hideLabels value={course.id} onChange={setCourseId} items={home.courses.map((c) => ({ key: c.id, label: c.shortName, icon: AREA_ICON[c.area] }))} />
        </div>
        <CourseCard course={course} start={start} starting={starting} />
      </div>
      <Recent home={home} />
    </>
  );
}

function Title({ stamina }: { stamina: PracticeHome['stamina'] }) {
  return (
    <header className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-20 font-bold sm:text-28">Practice</h1><Link to="/assessments">Assignments and inbox</Link></div>
      <p className="text-16 text-ink-2">Five questions a set, marked step by step. Every answer moves your mastery.</p>
      <p className="text-14 text-ink-2">Stamina {stamina.left}/{stamina.max}. Each practice set or Arena battle uses 1; it refills at midnight.</p>
    </header>
  );
}

function WeakSpots({ home, start, starting, companion }: { home: PracticeHome; start: StartFn; starting: StartPracticeInput | null; companion?: (typeof COMPANIONS)[number] }) {
  const w = home.weak;
  const courseId = w[0]?.courseId ?? home.courses[0].id;
  const busy = starting?.mode === 'adaptive';
  return (
    <Card hero aria-labelledby="weak-h" className="flex flex-wrap items-center gap-6">
      <div className="flex min-w-0 flex-[1_1_360px] flex-col gap-4">
        <span className="flex items-center gap-2 text-14 font-semibold text-ink-2">
          <Icon name="bolt" className="text-18 text-muted" />
          Recommended, 5 questions
        </span>
        <h2 id="weak-h" className="text-20 leading-tight font-bold sm:text-28">
          Fix weak spots first
        </h2>
        {w.length ? (
          <ul aria-label="Your weakest concepts" className="m-0 flex list-none flex-col p-0">
            {w.map((s) => (
              <li key={s.conceptId} className="flex min-h-12 items-center gap-3 border-t border-track">
                <Icon name={AREA_ICON[s.area]} className="text-16 text-muted" />
                <span className="min-w-0 flex-1 text-14 leading-snug font-medium">
                  <Sym>{s.name}</Sym>
                  {s.note && (
                    <span className="block text-12 font-normal text-muted">
                      <Note text={s.note} />
                    </span>
                  )}
                </span>
                <span className={cx('num text-14 font-bold', s.score < MASTERY.WEAK && 'text-weak')}>{s.score}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-16 leading-normal text-ink-2">No weak spots yet. A first set finds them: it mixes the concepts you have not tried.</p>
        )}
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <Button data-track="practice.start_set" onClick={() => start({ courseId, mode: 'adaptive' })} disabled={!!starting} className="w-full sm:w-auto">
            {busy ? 'Building your set…' : 'Start set, 5 questions'}
          </Button>
          <span className="flex items-center gap-1.5 text-14 text-muted">
            <Icon name="lightbulb" className="text-18" />
            {home.hintsPerSet} hints a set
          </span>
        </div>
      </div>
      {companion && (
        <Link to="/companions" data-track="practice.companion" aria-label={`${companion.name}, your companion`} className="hidden flex-none flex-col items-center gap-2 text-ink-2 no-underline sm:flex">
          <CompanionArt id={companion.id} size={120} motion="ready" />
          <span className="rounded-12 bg-selected px-2.5 py-1.5 text-12 font-semibold">{companion.name}: +1 hint in {companion.area === 'maths' ? 'Maths' : companion.area[0].toUpperCase() + companion.area.slice(1)}</span>
        </Link>
      )}
    </Card>
  );
}

function CourseCard({ course, start, starting }: { course: PracticeHome['courses'][number]; start: StartFn; starting: StartPracticeInput | null }) {
  if (!course.questions)
    return (
      <Empty icon="edit_note" title={`${course.name} questions are on the way`}>
        We are still writing this subject. Practise another one for now.
      </Empty>
    );
  const busy = (k: Partial<StartPracticeInput>) => !!starting && starting.mode === k.mode && starting.courseId === course.id && (k.conceptId == null || starting.conceptId === k.conceptId);
  return (
    <Card aria-labelledby="course-h" className="flex flex-col gap-1">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <CardTitle id="course-h" className="flex items-center gap-2">
          <Icon name={AREA_ICON[course.area]} className="text-20 text-muted" />
          {course.name}
          <span className="text-14 font-normal text-muted">{course.questions} questions</span>
        </CardTitle>
        <div className="flex flex-wrap gap-2 max-sm:w-full">
          <WorksheetButton title={course.name} courseId={course.id} />
          <Button data-track="practice.start_review" variant="secondary" size="md" className="max-sm:flex-1" disabled={!!starting} onClick={() => start({ courseId: course.id, mode: 'review' })}>
            <Icon name="history" className="text-18 text-muted" />
            {busy({ mode: 'review' }) ? 'Starting…' : 'Review mistakes'}
          </Button>
          <Link to="/mistakes" data-track="practice.mistakes" aria-label="See all mistakes" title="See all mistakes" className={buttonClass('secondary', 'md', 'w-11 px-0')}>
            <Icon name="assignment_late" className="text-18 text-muted" />
          </Link>
          <Button data-track="practice.start_challenge" variant="secondary" size="md" className="max-sm:flex-1" disabled={!!starting} onClick={() => start({ courseId: course.id, mode: 'challenge' })}>
            <Icon name="local_fire_department" className="text-18 text-muted" />
            {busy({ mode: 'challenge' }) ? 'Starting…' : 'Challenge set'}
          </Button>
        </div>
      </div>
      {course.concepts.map((s) => {
        const weak = s.score != null && s.score < MASTERY.WEAK;
        return (
          <div key={s.id} className="flex min-h-14 items-center gap-3 border-t border-track py-2">
            <span className="w-10 flex-none text-12 font-semibold text-muted sm:w-12">{s.code}</span>
            <span className="min-w-0 flex-1 text-14 leading-snug font-medium">
              <Sym>{s.name}</Sym>
              <span className="block text-12 font-normal text-muted">{s.questions} questions</span>
            </span>
            {s.trend !== 0 && (
              <span className={cx('hidden items-center text-12 font-semibold sm:flex', s.trend > 0 ? 'text-success' : 'text-weak')}>
                <Icon name={s.trend > 0 ? 'arrow_upward' : 'arrow_downward'} label={s.trend > 0 ? 'Up' : 'Down'} className="text-16" />
                {Math.abs(s.trend)}
              </span>
            )}
            <span className={cx('num w-10 text-right text-14 font-bold', weak && 'text-weak', s.score == null && 'text-muted')}>{s.score ?? 'New'}</span>
            {s.questions > 0 && <WorksheetButton title={course.shortName + " - " + s.name} courseId={course.id} conceptId={s.id} />}
            <Button
              variant="secondary"
              size="sm"
              disabled={!!starting || !s.questions}
              onClick={() => start({ courseId: course.id, conceptId: s.id, mode: 'concept' })}
              data-track="practice.start_concept"
              aria-label={`Practise ${s.name}`}
            >
              {busy({ mode: 'concept', conceptId: s.id }) ? '…' : 'Practise'}
            </Button>
          </div>
        );
      })}
    </Card>
  );
}

function Recent({ home }: { home: PracticeHome }) {
  if (!home.recent.length) return null;
  return (
    <Card aria-labelledby="recent-h" className="flex flex-col gap-1">
      <CardTitle id="recent-h" className="mb-2">
        Recent sets
      </CardTitle>
      {home.recent.map((r) => (
        <Link key={r.id} to={`/practice/${enc(r.id)}`} className="flex min-h-14 items-center gap-3 border-t border-track px-1 text-ink no-underline hover:text-ink">
          <Icon name={AREA_ICON[r.area]} className="text-16 text-muted" />
          <span className="min-w-0 flex-1 text-14 leading-snug font-medium">
            <Sym>{r.title}</Sym>
            <span className="block text-12 font-normal text-muted">
              {r.courseName} · {r.completedAt ? new Date(r.completedAt).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' }) : 'In progress'}
            </span>
          </span>
          <span className="num text-14 font-bold">{r.completedAt ? `${r.correct}/${r.total}` : ''}</span>
          {r.completedAt ? <span className="w-16 text-right text-12 text-muted">+{r.xp} XP</span> : <span className="w-16 text-right text-12 font-semibold text-brand-ink">Resume</span>}
        </Link>
      ))}
    </Card>
  );
}

