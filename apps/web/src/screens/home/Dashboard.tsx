import { useCompanionDrag } from '../mina/useCompanionDrag';
import { MinaComposer, emptyDraft } from '../mina/MinaComposer';
// Home dashboard: design/play/boards/Dashboard.dc.html (+ .light, .phone). Data: GET /api/home (HomeSummary).
// Workstream A owns this screen; it is also the reference for how a screen uses the shared UI and the API.
import { AREA_ICON, COMPANIONS, minaLook, skinCatalog, type HomeSuggestions, type HomeSummary, type SubjectArea } from '@app/shared';
import { useQuery } from '@tanstack/react-query';
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { SkinFilm } from '../../../../../design/shared/SkinFilm';
import beach from '../../../../../design/shared/assets/christmas/play.webp';
import beachIntro from '../../../../../design/shared/assets/christmas/play-intro.mp4';
import beachLoop from '../../../../../design/shared/assets/christmas/play-loop.mp4';
import { useMe } from '../../app/session';
import { HeroBackdrop } from './HeroBackdrop';
import { useCompanionName } from './Mina';
import { Quests } from './Quests';
import { api, enc } from '../../lib/api';
import { takeRememberedAsk } from '../../lib/ask';
import { clearClassesLinked, readClassesLinked } from '../../lib/classes-link';
import { ButtonLink, Card, CardTitle, CompanionArt, CompanionAvatar, ErrorState, Icon, LevelBadge, Loading, Note, Progress, Sym, cx } from '../../ui';
import { Wordmark } from '../../ui/Wordmark';

/** By the learner's local hour: morning 5–11, afternoon 12–17, evening 18–21, and a plain "Hi" late at night (not
 *  "Good morning" at 2 am). */
const greeting = (h = new Date().getHours()) => (h >= 5 && h < 12 ? 'Good morning' : h >= 12 && h < 18 ? 'Good afternoon' : h >= 18 && h < 22 ? 'Good evening' : 'Hi');

export default function Dashboard() {
  // A question typed on the landing site before sign-in (lib/ask.ts) goes to Ask Mina as the first turn.
  const navigate = useNavigate();
  useEffect(() => {
    const ask = takeRememberedAsk();
    if (ask) navigate('/mina', { state: { ask } });
  }, [navigate]);
  // Just linked from Classes' "Practise on Play" (screens/auth/LinkClasses.tsx): say so once.
  const [linked] = useState(readClassesLinked);
  useEffect(clearClassesLinked, []);
  const q = useQuery({ queryKey: ['home'], queryFn: () => api<HomeSummary>('/api/home') });
  if (q.isPending) return <Loading />;
  if (q.error) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  const h = q.data;
  return (
    <>
      {linked && (
        <p role="status" className="flex items-center gap-2 px-4 text-14 font-semibold text-ink-2 sm:px-0">
          <Icon name="link" className="text-18 text-brand" />
          Linked to Classes: your tutor's lessons and marks now shape your practice.
        </p>
      )}
      <Hero h={h} />
      <h2 id="progress-h" className="scroll-mt-6 text-18 font-bold">
        Your progress
      </h2>
      <NextStep h={h} />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] gap-6">
        <Continue h={h} />
        <Weak h={h} />
        <MasteryCard h={h} />
      </div>
      <Week h={h} />
      <Quests h={h} />
      <PhoneMore h={h} />
    </>
  );
}

const pill = 'inline-flex min-h-8 items-center gap-1 rounded-pill border border-line bg-surface px-2.5 text-13 font-bold';
const AREA_NAME: Record<SubjectArea, string> = { maths: 'maths', physics: 'physics', chemistry: 'chemistry', biology: 'biology' };

function StatLink({ id, to, label, description, active, setActive, className, children }: {
  id: string; to: string; label: string; description: string; active: string | null; setActive: (id: string | null) => void; className?: string; children: ReactNode;
}) {
  return (
    <div onPointerEnter={(e) => { if (e.pointerType !== 'touch') setActive(id); }} onPointerLeave={(e) => { if (!e.currentTarget.contains(document.activeElement)) setActive(null); }}>
      <Link to={to} aria-label={label} aria-describedby={id}
        onFocus={() => setActive(id)} onBlur={() => setActive(null)}
        className={cx(pill, 'text-ink no-underline hover:border-line-strong hover:bg-selected', className)}>
        {children}
      </Link>
      <div id={id} role="tooltip" className={cx('absolute right-0 top-full z-10 w-72 max-w-full pt-1', active !== id && 'hidden')}>
        <div className="rounded-12 border border-line-strong bg-surface px-4 py-3 text-14 leading-normal text-ink">
          {description}
        </div>
      </div>
    </div>
  );
}

/** The first screen: a quiet top row, then Mina's composer centred in the viewport (chat-first, like an AI app's home).
 * The minimum height is the viewport less the shell's top padding (and the phone tab bar), so "Your progress" starts
 * below the fold. */
function Hero({ h }: { h: HomeSummary }) {
  const [activeTip, setActiveTip] = useState<string | null>(null);
  useEffect(() => {
    if (!activeTip) return;
    const dismiss = (e: KeyboardEvent) => { if (e.key === 'Escape') setActiveTip(null); };
    document.addEventListener('keydown', dismiss);
    return () => document.removeEventListener('keydown', dismiss);
  }, [activeTip]);
  const me = useMe();
  const profile = me?.profile;
  const latest = skinCatalog(me?.flags?.christmasSkin).latest;
  const areas = profile?.interestAreas ?? [];
  const toProgress = () =>
    document.getElementById('progress-h')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  const hero = useRef<HTMLElement>(null);
  // The phone layout centres the composer from its height, which changes as subject chips wrap or a question grows.
  useLayoutEffect(() => {
    const form = hero.current?.querySelector('form');
    if (!form) return;
    const measure = () => hero.current?.style.setProperty('--ask-half', `${form.offsetHeight / 2}px`);
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(form);
    return () => resize.disconnect();
  }, []);
  return (
    <section ref={hero} aria-labelledby="ask-h" className="dashboard-hero relative isolate flex min-h-[calc(100dvh-84px)] flex-col sm:min-h-[calc(100dvh-32px)]">
      {profile?.skin === 'island' ? (
        <SkinFilm className="island-arrival" intro="/assets/island/arrival.mp4" loop="/assets/island/arrival-loop.mp4" poster="/assets/island/coast.webp" />
      ) : profile?.skin === 'classic' && <HeroBackdrop areas={areas} />}
      <header className="relative z-10 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-14 font-semibold text-muted">
          {greeting()}, {h.name}
        </p>
        {profile?.skin === 'christmas' && <span className="sm:hidden"><Wordmark /></span>}
        {profile?.skin !== latest.id && (
          <Link to="/profile#skins" className="order-last inline-flex min-h-10 items-center gap-2 rounded-pill border border-line bg-surface py-1 pr-3 pl-1 text-13 font-semibold text-ink no-underline hover:border-brand-ink xl:order-none">
            <span data-preview={latest.id} className="skin-thumbnail h-8 w-14 rounded-pill" />
            <span className="text-brand-ink">New skin</span>
            {latest.name}
            <Icon name="chevron_right" className="text-18" />
          </Link>
        )}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <StatLink active={activeTip} setActive={setActiveTip} id="streak-tip" to="/companions" label={`Study streak: ${h.streakDays} ${h.streakDays === 1 ? 'day' : 'days'}. View companion rewards`}
            description={`${h.streakDays ? `You've studied ${h.streakDays} ${h.streakDays === 1 ? 'day' : 'days'} in a row.` : 'Study today to start your streak.'} A 7-day streak unlocks Sage the kookaburra.`}
            className="text-streak">
            <img src="/assets/streak.svg" alt="" width={16} height={16} />
            {h.streakDays}
          </StatLink>
          <StatLink active={activeTip} setActive={setActiveTip} id="level-tip" to="/profile" label={`Level ${h.level.level}. View profile`}
            description={`You're level ${h.level.level}. Earn ${(h.level.need - h.level.into).toLocaleString()} more XP to reach level ${h.level.level + 1}. Your level tracks lifetime XP. Companions unlock gameplay perks.`}
            className="gap-2">
            <LevelBadge level={h.level.level} />
            {h.level.level}
            <Progress value={h.level.percent} label={`${h.level.percent} percent to level ${h.level.level + 1}`} className="w-10" />
          </StatLink>
          <StatLink active={activeTip} setActive={setActiveTip} id="rep-tip" to="/mina" label={`${h.repBalance.toLocaleString()} REP. Open Ask Mina`}
            description="Reputation (REP) is your balance of AI credits. Earn REP alongside XP and spend it on Mina’s answers. Your level stays the same.">
            <img src="/assets/rep.svg" alt="" width={16} height={16} />
            {h.repBalance.toLocaleString()} REP
          </StatLink>
        </div>
      </header>
      <div className="mx-auto flex w-full max-w-[920px] flex-1 flex-col items-center justify-center gap-5 py-8 text-center sm:gap-6">
        <div className="flex flex-col items-center gap-3 sm:contents">
          {me?.flags?.floatingCompanion && <HomeCompanion id={minaLook(profile?.equippedCompanionId)} />}
          <h1 id="ask-h" className="text-28 leading-tight text-balance sm:text-40">
            What do you want to learn today?
          </h1>
        </div>
        <Composer areas={areas} year={profile?.schoolYear ?? null} />
        {profile?.skin === 'christmas' && (
          <div className="christmas-beach" aria-hidden>
            <SkinFilm intro={beachIntro} loop={beachLoop} poster={beach} wideOnly />
          </div>
        )}
        <Suggestions />
      </div>
      <button data-track="home.progress" type="button" onClick={toProgress} className="mx-auto flex min-h-11 cursor-pointer flex-col items-center border-0 bg-transparent px-3 text-13 font-semibold text-muted hover:text-ink">
        Your progress
        <Icon name="keyboard_arrow_down" className="text-24" />
      </button>
    </section>
  );
}

function HomeCompanion({ id }: { id: string }) {
  const drag = useCompanionDrag('home');
  return (
    <div id="home-companion" {...drag} className="relative cursor-grab touch-none select-none active:cursor-grabbing">
      <CompanionArt id={id} motion="idle" size={176} className="pointer-events-none max-h-[22dvh] max-w-[40vw]" />
    </div>
  );
}

/** What the learner types opens Ask Mina, which sends it as the first turn of a new conversation (router state `ask`). */
function useSend() {
  const navigate = useNavigate();
  return (text: string, files: File[] = []) => {
    const t = text.trim();
    if (!t && !files.length) return;
    const origin = document.getElementById('home-companion')?.getBoundingClientRect().toJSON();
    const composerOrigin = document.getElementById('home-ask')?.closest('form')?.getBoundingClientRect().toJSON();
    navigate('/mina', { state: { ask: t.slice(0, 500), files, origin, composerOrigin } });
  };
}

function Composer({ areas, year }: { areas: SubjectArea[]; year: number | null }) {
  const name = useCompanionName();
  const send = useSend();
  const [draft, setDraft] = useState(emptyDraft);
  return (
    <MinaComposer home name={name} draft={draft} onChange={setDraft} onSend={() => send(draft.text, draft.files)}>
        <ul aria-label={`${name} knows`} className="m-0 flex min-w-0 list-none flex-wrap gap-1.5 p-0">
          {year && <li className="inline-flex min-h-7 items-center rounded-pill bg-track px-2.5 text-12 font-semibold text-ink-2">Year {year}</li>}
          {areas.map((a) => (
            <li key={a} className="inline-flex min-h-7 items-center gap-1 rounded-pill bg-track px-2.5 text-12 font-semibold text-ink-2 capitalize">
              <Icon name={AREA_ICON[a]} className="text-14 text-muted" />
              {AREA_NAME[a]}
            </li>
          ))}
        </ul>
    </MinaComposer>
  );
}

/** Model-written starters; they load on their own, so Home never waits on the model. */
function Suggestions() {
  const send = useSend();
  const s = useQuery({ queryKey: ['suggestions'], queryFn: () => api<HomeSuggestions>('/api/home/suggestions'), staleTime: 10 * 60_000 });
  if (s.isPending)
    return (
      <div className="flex flex-wrap justify-center gap-2">
        <span role="status" className="sr-only">
          Loading suggestions
        </span>
        {[36, 44, 32, 40].map((w) => (
          <span key={w} aria-hidden className="h-9 animate-pulse rounded-pill bg-track" style={{ width: w * 4 }} />
        ))}
      </div>
    );
  if (!s.data?.suggestions.length) return null;
  return (
    <ul aria-label="Suggestions" className="m-0 flex list-none flex-wrap justify-center gap-2 p-0">
      {s.data.suggestions.map((x) => (
        <li key={x.label}>
          <button data-track="home.mina_prompt"
            type="button"
            title={x.prompt}
            onClick={() => send(x.prompt)}
            className="flex min-h-9 max-w-[16rem] cursor-pointer items-center gap-1.5 rounded-pill border border-line bg-surface/60 px-3 text-left text-13 font-medium text-ink-2 hover:border-line-strong hover:text-ink"
          >
            {/* A recommended concept shows why as its icon; the full prompt (name and reason) is the title. */}
            <Icon name={x.icon ?? (x.area ? AREA_ICON[x.area] : 'auto_awesome')} className="flex-none text-16 text-muted" />
            <span className="truncate">{x.label}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function NextStep({ h }: { h: HomeSummary }) {
  const comp = COMPANIONS.find((c) => c.id === h.companion?.id);
  const n = h.next;
  return (
    <Card hero aria-labelledby="next-h" className="flex flex-wrap items-center gap-6">
      <div className="flex min-w-0 flex-[1_1_360px] flex-col gap-4">
        <span className="flex items-center gap-2 text-14 font-semibold text-ink-2">
          <Icon name={n ? AREA_ICON[n.area] : 'school'} className="text-18 text-muted" />
          {n ? `Next step, ${n.courseName}, ${n.minutes} min` : 'Next step'}
        </span>
        <h2 id="next-h" className="text-20 leading-tight font-bold sm:text-28">
          {n ? <Sym>{n.title}</Sym> : 'Pick your first concept on the map'}
        </h2>
        <p className="text-16 leading-normal text-ink-2">{n ? <Note text={n.reason} /> : 'Every lesson and practice set builds your mastery map.'}</p>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          {n?.repair ? (
            <>
              <ButtonLink to={`/practice?concept=${enc(n.conceptId)}`} className="w-full sm:w-auto">
                Practise this
              </ButtonLink>
              <ButtonLink to={`/lesson/${enc(n.lessonId)}`} variant="secondary" className="w-full px-5 sm:w-auto">
                Read the lesson
              </ButtonLink>
            </>
          ) : (
            <>
              <ButtonLink to={n ? `/lesson/${enc(n.lessonId)}` : '/learn'} className="w-full sm:w-auto">
                {n ? `Start lesson, +${n.xp} XP` : 'Open the map'}
              </ButtonLink>
              <ButtonLink to={n ? `/practice?concept=${enc(n.conceptId)}` : '/practice'} variant="secondary" className="w-full px-5 sm:w-auto">
                Practise instead
              </ButtonLink>
            </>
          )}
        </div>
      </div>
      {comp && (
        <Link to="/companions" data-track="home.companion" aria-label={`${comp.name}, your companion`} className="hidden flex-none flex-col items-center gap-2 text-ink-2 no-underline sm:flex">
          <CompanionArt id={comp.id} size={148} motion="idle" />
          <span className="rounded-12 bg-selected px-2.5 py-1.5 text-12 font-semibold">{comp.name} adds +1 hint</span>
        </Link>
      )}
    </Card>
  );
}

function Continue({ h }: { h: HomeSummary }) {
  const c = h.continue;
  return (
    <Card aria-labelledby="cont-h" className="flex flex-col gap-4">
      <CardTitle id="cont-h">Continue</CardTitle>
      {c ? (
        <>
          <Link to={`/lesson/${enc(c.lessonId)}`} aria-label={`Resume ${c.title}`} className="relative block h-32 overflow-hidden rounded-12 bg-inset">
            <svg viewBox="0 0 300 128" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" aria-hidden>
              <line className="stroke-muted" x1="150" y1="68" x2="122" y2="92" strokeWidth="5" />
              <line className="stroke-muted" x1="150" y1="68" x2="180" y2="90" strokeWidth="5" />
              <line className="stroke-muted" x1="150" y1="68" x2="150" y2="34" strokeWidth="5" />
              <circle className="fill-atom-n-2" cx="150" cy="68" r="18" />
              <circle className="fill-ink-2" cx="122" cy="92" r="11" />
              <circle className="fill-ink-2" cx="180" cy="90" r="11" />
              <circle className="fill-ink-2" cx="150" cy="34" r="11" />
            </svg>
            <span className="absolute bottom-3 left-3 flex h-9 w-9 items-center justify-center rounded-pill bg-brand text-on-brand">
              <Icon name="play_arrow" className="text-24" />
            </span>
          </Link>
          <div className="flex flex-col gap-2">
            <span className="text-16 font-semibold"><Sym>{c.title}</Sym></span>
            <span className="flex items-center gap-3 text-14 text-muted">
              <Progress value={c.percent} label={`${c.percent} percent read`} className="flex-1" />
              {c.minutesLeft} min left
            </span>
          </div>
        </>
      ) : (
        <p className="text-14 text-ink-2">Nothing in progress. Start a lesson from the map.</p>
      )}
    </Card>
  );
}

const row = 'flex min-h-14.25 items-center gap-3 border-t border-track px-1 text-ink no-underline hover:text-ink';

function Weak({ h }: { h: HomeSummary }) {
  return (
    <Card aria-labelledby="weak-h" className="flex flex-col gap-1">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <CardTitle id="weak-h">Fix these first</CardTitle>
        <Link to="/learn" className="text-14 font-semibold no-underline">
          All
        </Link>
      </div>
      {h.weak.map((w) => (
        <Link key={w.conceptId} to={`/practice?concept=${enc(w.conceptId)}`} className={row}>
          <Icon name={AREA_ICON[w.area]} className="text-16 text-muted" />
          <span className="min-w-0 flex-1 text-14 leading-snug font-medium"><Sym>{w.name}</Sym></span>
          <span className={cx('num text-14 font-bold', w.score < 50 && 'text-weak')}>{w.score}</span>
          <Icon name="chevron_right" className="text-20 text-muted" />
        </Link>
      ))}
      {!h.weak.length && <p className="text-14 text-ink-2">Practise a few questions and your weak spots show up here.</p>}
    </Card>
  );
}

function MasteryCard({ h }: { h: HomeSummary }) {
  return (
    <Card aria-labelledby="subj-h" className="flex flex-col gap-1">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <CardTitle id="subj-h">Mastery</CardTitle>
        <Link to="/learn" className="text-14 font-semibold no-underline">
          Map
        </Link>
      </div>
      {/* Strongest first, as on the board; the map lists every subject. */}
      {[...h.courses].sort((a, b) => (b.score ?? -1) - (a.score ?? -1)).slice(0, 3).map((s) => (
        <Link key={s.courseId} to={`/learn/${enc(s.courseId)}`} className={cx(row, 'flex-col items-stretch justify-center gap-2')}>
          <span className="flex items-center gap-3">
            <Icon name={AREA_ICON[s.area]} className="text-16 text-muted" />
            <span className="min-w-0 flex-1 text-14 font-medium">{s.name}</span>
            <span className="num text-14 font-bold">{s.score ?? 'New'}</span>
          </span>
          <Progress value={s.score ?? 0} label={`${s.name} mastery ${s.score ?? 0} percent`} className="ml-7" />
        </Link>
      ))}
    </Card>
  );
}

function Week({ h }: { h: HomeSummary }) {
  const w = h.week;
  const hm = `${Math.floor(w.minutes / 60)}h ${w.minutes % 60}m`;
  const stats = [
    { v: hm, label: 'Learning' },
    { v: String(w.questions), label: 'Questions' },
    { v: `+${w.conceptsUp}`, label: 'Concepts up' },
    { v: `${w.arenaWins}–${w.arenaLosses}`, label: 'Arena W–L' },
  ];
  const today = new Date().toLocaleDateString('en-CA');
  return (
    <Card aria-labelledby="week-h" className="flex flex-wrap items-center gap-x-10 gap-y-6">
      <CardTitle id="week-h" className="flex-none">
        This week
      </CardTitle>
      <div className="grid flex-[1_1_360px] grid-cols-2 gap-4 sm:grid-cols-4">
        {stats.map((s) => (
          <span key={s.label} className="flex flex-col gap-1">
            <span className="num text-20 font-bold">{s.v}</span>
            <span className="text-12 text-muted">{s.label}</span>
          </span>
        ))}
      </div>
      <div role="img" aria-label="Minutes learned per day this week" className="flex h-16 flex-[0_1_240px] items-end gap-2">
        {w.days.map((d, i) => (
          <span key={d.day} className="flex flex-1 flex-col items-center gap-1">
            <span
              className={cx('w-full max-w-5 rounded-4', d.day === today ? 'bg-brand' : d.minutes ? 'bg-line-2' : 'bg-track')}
              style={{ height: Math.max(4, Math.min(44, d.minutes)) }}
            />
            <span className="text-12 text-muted">{'MTWTFSS'[i]}</span>
          </span>
        ))}
      </div>
    </Card>
  );
}

/** On phones the dashboard provides the destinations that don't fit in the tab bar. */
function PhoneMore({ h }: { h: HomeSummary }) {
  return (
    <Card aria-labelledby="more-h" className="flex flex-col gap-1 sm:hidden">
      <CardTitle id="more-h" className="mb-2">
        More
      </CardTitle>
      <Link to="/mistakes" className={row}>
        <Icon name="assignment_late" className="text-24 text-muted" />
        <span className="min-w-0 flex-1 text-14 font-medium">Mistakes</span>
        <Icon name="chevron_right" className="text-20 text-muted" />
      </Link>
      <Link to="/profile" className={row}>
        {h.companion ? <CompanionAvatar id={h.companion.id} size={24} className="rounded-pill bg-inset" /> : <Icon name="person" className="text-24 text-muted" />}
        <span className="min-w-0 flex-1 text-14 font-medium">My Profile</span>
        <Icon name="chevron_right" className="text-20 text-muted" />
      </Link>
      <Link to="/settings" className={row}>
        <Icon name="settings" className="text-24 text-muted" />
        <span className="min-w-0 flex-1 text-14 font-medium">Settings</span>
        <Icon name="chevron_right" className="text-20 text-muted" />
      </Link>
    </Card>
  );
}
