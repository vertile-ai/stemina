// Arena match flow: design/play/boards/Arena.dc.html (+ .light, .phone), the in-flow half: match found → 5 live rounds
// (20 s timer, reveal after each answer) → result, or the promoted screen after placements or a won series.
// Data: GET /api/arena/matches/:id, live over SSE (/events) with polling as the fallback. The server owns the clock,
// the scoring and the result; this screen only shows them. POST /next starts a round, POST /answer answers it.
import { stageOf, type ArenaAnswer, type ArenaScope, type MatchView, type QueueStatus } from '@app/shared';
import { RollingNumber } from '@app/ui/web/motion';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useMe } from '../../app/session';
import { ApiError, api } from '../../lib/api';
import { Button, CompanionArt, CompanionAvatar, ErrorState, Icon, Loading, RankBadge, Rich, cx } from '../../ui';
import './arena.css';
import { Fireworks, Victory } from './Victory';
import { FlowBody, FlowTop, StageCard, ordinal, useServerClock } from './parts';

const ROUND_S = 20;
const fmt = (n: number) => n.toLocaleString('en-AU');
const secs = (ms: number) => Math.max(1, Math.round(ms / 1000));
const answerText = (a: ArenaAnswer) => (a.correct ? `correct in ${secs(a.timeMs)} s, +${a.points}` : a.choice == null ? 'out of time, +0' : 'wrong, +0');

export default function Match() {
  const { matchId = '' } = useParams();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const key = ['arena', 'matches', matchId];
  const [live, setLive] = useState(false);
  const q = useQuery({
    queryKey: key,
    queryFn: () => api<MatchView>(`/api/arena/matches/${matchId}`),
    refetchInterval: (query) => (live || (query.state.data?.status === 'finished' && !query.state.data.waitingForOpponent) ? false : 2000),
  });

  // Live updates: every change on the server (opponent answered, a round timed out, the result) arrives as `state`.
  useEffect(() => {
    if (typeof EventSource === 'undefined') return;
    const es = new EventSource(`/api/arena/matches/${matchId}/events`);
    es.addEventListener('state', (e) => {
      const v = JSON.parse((e as MessageEvent).data) as MatchView;
      qc.setQueryData(key, v);
      setLive(true);
      if (v.status === 'finished' && (v.result || !v.waitingForOpponent)) es.close();
    });
    es.onerror = () => setLive(false);
    return () => es.close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchId]);

  const v = q.data;
  const hasResult = !!v?.result;
  useEffect(() => {
    if (!hasResult) return;
    for (const k of [['arena'], ['me'], ['companions'], ['home'], ['mistakes'], ['friends'], ['league']]) qc.invalidateQueries({ queryKey: k, refetchType: k[0] === 'arena' ? 'none' : 'active' });
    // Cached leaderboards would flash the old LP next to the new rank card, so they load fresh.
    qc.removeQueries({ queryKey: ['arena', 'leaderboard'] });
  }, [hasResult, qc]);

  const [seeResult, setSeeResult] = useState(false);
  // Opening a match that was already over (from a link or after a reload) goes straight to its result.
  const sawLive = useRef(false);
  if (v && v.status !== 'finished') sawLive.current = true;
  const toLobby = () => navigate(v?.kind === 'team' ? '/arena?mode=team' : v?.kind === 'friend' ? '/arena?mode=friends' : '/arena');

  if (q.isPending) return <Loading />;
  if (q.error || !v)
    return (
      <>
        <FlowTop />
        <FlowBody>
          <ErrorState error={q.error} retry={() => q.refetch()} />
        </FlowBody>
      </>
    );

  const set = (next: MatchView) => qc.setQueryData(key, next);

  if (v.result && (seeResult || !sawLive.current)) {
    if (v.result.kind === 'placed' || v.result.kind === 'promoted') return <Promoted v={v} onContinue={toLobby} />;
    return <Result v={v} onClose={toLobby} />;
  }
  if (!v.question && !v.reveal) {
    if (v.status === 'finished') return v.result ? <Result v={v} onClose={toLobby} /> : <Loading />;
    return <Found v={v} matchId={matchId} onStarted={set} onClose={toLobby} />;
  }
  return <Round v={v} matchId={matchId} onView={set} onClose={toLobby} onResult={() => setSeeResult(true)} />;
}

// ---------------------------------------------------------------------------------------------------------------

function Side({ name, sub, subInk, tier, ghost }: { name: string; sub: string; subInk?: string; tier: MatchView['me']['tier']; ghost?: boolean }) {
  return (
    <div className="flex w-40 flex-col items-center gap-2">
      <RankBadge tier={tier} size={72} />
      <span className="max-w-full truncate text-16 font-semibold">{name}</span>
      <span className={cx('text-14', subInk ?? 'text-ink-2')}>
        {sub}
        {ghost ? ', ghost' : ''}
      </span>
    </div>
  );
}

function MatchCompanions({ v }: { v: MatchView }) {
  const skin = useMe()?.profile.skin;
  if ((skin !== 'island' && skin !== 'christmas') || v.team || (!v.me.companionId && !v.opponent.companionId)) return null;
  const pose = (answer?: ArenaAnswer | null) => {
    if (skin === 'island') return 'idle';
    if (v.question) return 'action';
    return answer ? (answer.correct ? 'victory' : 'think') : 'ready';
  };
  return (
    <div className="arena-players" aria-hidden>
      {v.me.companionId && <CompanionArt id={v.me.companionId} size={280} motion={pose(v.reveal?.mine)} className="left-0" />}
      {v.opponent.companionId && <CompanionArt id={v.opponent.companionId} size={280} motion={pose(v.reveal?.theirs)} className="right-0" />}
    </div>
  );
}

function Found({ v, matchId, onStarted, onClose }: { v: MatchView; matchId: string; onStarted: (v: MatchView) => void; onClose: () => void }) {
  const now = useServerClock(v.serverNow, 500);
  const start = useMutation({ mutationFn: () => api<MatchView>(`/api/arena/matches/${matchId}/next`, { method: 'POST' }), onSuccess: onStarted });
  const auto = v.autoStartAt ? Math.max(0, Math.ceil((new Date(v.autoStartAt).getTime() - now) / 1000)) : null;
  const team = v.team;
  const line =
    v.kind === 'team' && team
      ? `School league, week ${team.week}, team score is the sum of all ${team.mine.players} players`
      : v.kind === 'friend'
        ? `Friendly match, no LP change, ${v.scopeLabel}`
        : `${v.courseName}, ${v.scopeLabel}${auto != null ? `. Starts on its own in ${auto} s` : ''}`;
  return (
    <>
      <FlowTop onClose={onClose} />
      <MatchCompanions v={v} />
      <FlowBody>
        <StageCard className="gap-6">
          <span className="text-14 font-semibold text-brand-ink uppercase">{v.stageLabel ?? 'Match found'}</span>
          <div className="arena-sides flex flex-wrap items-center justify-center gap-6">
            {team ? (
              <>
                <Side name={team.mine.name} sub={`You + ${team.mine.players - 1} teammates`} subInk="text-brand-ink" tier={v.me.tier} />
                <span className="num text-20 text-muted">vs</span>
                <Side name={team.theirs.name} sub={`${team.theirs.players} players`} tier={null} />
              </>
            ) : (
              <>
                <Side name={`You, ${v.me.handle}`} sub={v.me.rank} tier={v.me.tier} />
                <span className="num text-20 text-muted">vs</span>
                <Side name={v.opponent.handle} sub={v.opponent.rank} tier={v.opponent.tier} ghost={v.opponent.ghost} />
              </>
            )}
          </div>
          <p className="text-14 text-ink-2">{line}</p>
          {v.opponent.ghost && v.kind !== 'team' && (
            <p className="max-w-md text-14 text-muted">
              {v.opponent.handle} isn’t online right now, so you’re playing their ghost: the same five questions, answered at their level.
            </p>
          )}
          <Button data-track="arena.start_match" className="px-8" disabled={start.isPending} onClick={() => start.mutate()}>
            Start
          </Button>
          {start.error && (
            <p role="alert" className="text-14 text-weak">
              {(start.error as Error).message}
            </p>
          )}
        </StageCard>
      </FlowBody>
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------------

/** One live round; exported for the dev-only render audit (screens/dev/RenderAudit.tsx). */
export function Round({ v, matchId, onView, onClose, onResult }: { v: MatchView; matchId: string; onView: (v: MatchView) => void; onClose: () => void; onResult: () => void }) {
  const qc = useQueryClient();
  const now = useServerClock(v.serverNow, 200);
  const q = v.question;
  const rv = v.reveal && !q ? v.reveal : null;
  const roundNo = q ? q.round : (rv?.round ?? Math.min(v.round, 5));
  const [picked, setPicked] = useState<{ round: number; choice: number | null } | null>(null);
  const timedOut = useRef(0);

  const answer = useMutation({
    mutationFn: (body: { round: number; choice: number | null; timeMs: number }) => api<MatchView>(`/api/arena/matches/${matchId}/answer`, { body }),
    onSuccess: onView,
    onError: (e) => {
      if (e instanceof ApiError && e.status === 409) qc.invalidateQueries({ queryKey: ['arena', 'matches', matchId] });
    },
  });
  const next = useMutation({ mutationFn: () => api<MatchView>(`/api/arena/matches/${matchId}/next`, { method: 'POST' }), onSuccess: onView });

  const remainingMs = q ? new Date(q.endsAt).getTime() - now : 0;
  const pick = (choice: number | null) => {
    if (!q || answer.isPending || picked?.round === q.round) return;
    setPicked({ round: q.round, choice });
    answer.mutate({ round: q.round, choice, timeMs: Math.max(0, now - new Date(q.startedAt).getTime()) });
  };
  // Out of time: tell the server now rather than waiting for its grace period.
  useEffect(() => {
    if (q && remainingMs <= 0 && picked?.round !== q.round && timedOut.current !== q.round) {
      timedOut.current = q.round;
      pick(null);
    }
  });

  const left = q ? Math.max(0, Math.ceil(remainingMs / 1000)) : rv ? Math.max(0, Math.round(ROUND_S - rv.mine.timeMs / 1000)) : 0;
  const stem = q?.stem ?? rv?.stem ?? '';
  const tag = q?.tag ?? rv?.tag ?? '';
  const options = q?.options ?? rv?.options ?? [];
  const mine = q ? (picked?.round === q.round ? picked.choice : null) : (rv?.mine.choice ?? null);
  const team = v.team;
  const oppName = team ? team.theirs.name : v.opponent.handle;
  const answeredCount = v.me.answers.length;

  return (
    <>
      <FlowTop onClose={onClose}>
        <div aria-hidden className="flex flex-1 gap-1.5">
          {[0, 1, 2, 3, 4].map((i) => (
            <span key={i} className={cx('h-1.5 flex-1 rounded-pill', i < answeredCount ? 'bg-brand' : 'bg-track')} />
          ))}
        </div>
        <span className="num text-14 text-muted">
          <span className="sr-only">Round </span>
          {roundNo}/5
        </span>
      </FlowTop>
      <FlowBody>
        <div className="arena-score flex items-center gap-4">
          <MatchCompanions v={v} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-14 font-semibold">{team ? team.mine.name : `You, ${v.me.handle}`}</span>
            <RollingNumber value={team ? team.mine.score : v.me.score} format={fmt} className="num text-28" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col items-end">
            <span className="max-w-full truncate text-14 font-semibold">
              {oppName}
              {v.opponent.ghost && !team ? <span className="font-normal text-muted"> (ghost)</span> : null}
            </span>
            <RollingNumber value={team ? team.theirs.score : v.opponent.score} format={fmt} className="num text-28" />
          </span>
        </div>
        <div className="flex items-center gap-3">
          <Icon name="timer" className="text-20 text-muted" />
          <span aria-hidden className="h-1.5 flex-1 rounded-pill bg-track">
            <span className={cx('block h-1.5 rounded-pill transition-[width] duration-200 ease-linear', left < 6 ? 'bg-weak-bg' : 'bg-brand')} style={{ width: `${(left / ROUND_S) * 100}%` }} />
          </span>
          <span className="num w-10 text-right text-14" role="timer" aria-label={`${left} seconds left`}>
            {left} s
          </span>
        </div>

        <section aria-labelledby="mq-h" className="flex flex-col gap-5 rounded-16 border border-line bg-surface p-5 sm:p-7">
          <span className="text-14 text-muted">{tag}</span>
          <h2 id="mq-h" className="font-sans text-20 leading-normal font-medium tracking-normal">
            <Rich text={stem} inline />
          </h2>
          <div role="radiogroup" aria-label="Answer choices" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {options.map((text, i) => {
              const sel = mine === i;
              const right = !!rv && i === rv.answer;
              const wrong = !!rv && sel && i !== rv.answer;
              const dim = !!rv && !right && !sel;
              return (
                <button data-track="arena.answer_option"
                  key={i}
                  type="button"
                  role="radio"
                  aria-checked={sel}
                  disabled={!q || picked?.round === q.round}
                  onClick={() => pick(i)}
                  className={cx(
                    'flex min-h-15 cursor-pointer items-center gap-3 rounded-12 border-2 px-4 py-3 text-left text-ink disabled:cursor-default',
                    right ? 'border-success' : wrong ? 'border-weak-bg' : sel ? 'border-brand' : 'border-line',
                    sel ? 'bg-selected' : 'bg-surface',
                    dim && 'opacity-40',
                    q && !sel && 'hover:border-line-strong',
                  )}
                >
                  <span
                    aria-hidden
                    className={cx(
                      'flex h-8 w-8 flex-none items-center justify-center rounded-8 text-14 font-bold',
                      right ? 'bg-success text-surface' : wrong ? 'bg-weak-bg text-on-brand' : 'bg-track text-ink-2',
                    )}
                  >
                    {right ? <Icon name="check" className="text-20" /> : wrong ? <Icon name="close" className="text-20" /> : 'ABCD'[i]}
                  </span>
                  <span className="text-16 font-semibold">
                    <Rich text={text} inline />
                  </span>
                  {right && <span className="sr-only">, correct answer</span>}
                  {wrong && <span className="sr-only">, your answer, wrong</span>}
                </button>
              );
            })}
          </div>
          {q && (
            <span aria-live="polite" className="text-14 text-muted">
              {team
                ? `${team.theirs.name}: ${team.theirs.answered} of ${team.theirs.players} have answered, ${team.mine.name}: ${team.mine.answered} of ${team.mine.players}`
                : v.opponent.answered
                  ? `${v.opponent.handle} has answered.`
                  : `${v.opponent.handle} is still thinking…`}
            </span>
          )}
          {answer.error && !(answer.error instanceof ApiError && answer.error.status === 409) && (
            <p role="alert" className="text-14 text-weak">
              {(answer.error as Error).message}
            </p>
          )}
          {rv && (
            <div aria-live="polite" className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-track pt-4">
              <span className="text-14">
                You <span className={rv.mine.correct ? 'text-success' : 'text-weak'}>{answerText(rv.mine)}</span>
              </span>
              <span className="flex-[1_1_200px] text-14">
                {team ? `${shortName(team.theirs.name)} this round` : v.opponent.handle}{' '}
                {team ? (
                  <span className="text-ink-2">+{rv.teamTheirs ?? 0} across {team.theirs.players} players</span>
                ) : rv.theirs ? (
                  <span className={rv.theirs.correct ? 'text-success' : 'text-weak'}>{answerText(rv.theirs)}</span>
                ) : (
                  <span className="text-muted">is still thinking…</span>
                )}
              </span>
              {rv.round < 5 ? (
                <Button data-track="arena.next_round" className="px-6" disabled={next.isPending} onClick={() => next.mutate()}>
                  Next round
                </Button>
              ) : (
                <Button data-track="arena.see_result" className="px-6" disabled={!v.result} onClick={onResult}>
                  {v.result ? 'See result' : `Waiting for ${oppName}…`}
                </Button>
              )}
            </div>
          )}
        </section>
      </FlowBody>
    </>
  );
}

const shortName = (school: string) => school.replace(/\s+(High|College|Grammar|School)$/i, '');

// ---------------------------------------------------------------------------------------------------------------

const DELTA: Record<string, (d: number) => string> = {
  lp: (d) => (d > 0 ? `+${d} LP` : d < 0 ? `−${Math.abs(d)} LP` : '±0 LP'),
  divUp: (d) => `+${d} LP, division up`,
  promoStart: () => 'Promotion series unlocked',
  promo: () => 'Series updated',
  promoFail: () => 'Series lost, back to 70 LP',
  place: () => 'Placement recorded',
  placed: () => 'Placed',
  promoted: () => 'Promoted',
};

function Result({ v, onClose }: { v: MatchView; onClose: () => void }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const christmas = useMe()?.profile.skin === 'christmas';
  const r = v.result!;
  const win = r.outcome === 'win';
  const ink = win ? 'text-success' : r.outcome === 'loss' ? 'text-weak' : 'text-ink-2';
  const team = v.team;
  const word = r.outcome === 'draw' ? 'Draw' : v.kind === 'team' ? (win ? 'Team victory' : 'Team defeat') : v.kind === 'friend' ? (win ? 'Friendly win' : 'Friendly loss') : win ? 'Victory' : 'Defeat';
  const cap = v.kind === 'team' ? `School league, week ${team?.week ?? 1}` : v.kind === 'friend' ? `Friendly, ${v.opponent.handle}` : `Ranked, ${v.courseName}`;
  const score = team ? `${fmt(team.mine.score)} – ${fmt(team.theirs.score)}` : `${v.me.score} – ${v.opponent.score}`;
  const line = team ? `${team.mine.name} vs ${team.theirs.name}, your score ${v.me.score}` : `vs ${v.opponent.handle}, ${v.courseName}, ${v.scopeLabel}`;
  const after = r.rankAfter ? stageOf(r.rankAfter) : 'normal';

  const again = useMutation({
    mutationFn: () => api<QueueStatus>('/api/arena/queue', { body: { kind: 'ranked', courseId: v.courseId, scope: { kind: 'course', ids: [], label: v.scopeLabel } satisfies ArenaScope } }),
    onSuccess: (s) => {
      qc.setQueryData(['arena', 'queue'], s);
      navigate(s.matchId ? `/arena/match/${s.matchId}` : '/arena/queue');
    },
  });
  const againBtn =
    v.kind === 'friend'
      ? { label: 'Rematch', go: () => navigate(`/arena?mode=friends&friend=${encodeURIComponent(v.opponent.handle)}`) }
      : v.kind === 'team'
        ? { label: 'See league table', go: () => navigate('/arena?mode=team') }
        : { label: after === 'placement' ? 'Next placement' : after === 'promo' ? 'Play next promotion game' : 'Play again', go: () => again.mutate() };

  return (
    <>
      <FlowTop onClose={onClose} />
      <FlowBody>
        <section className={cx('overflow-hidden rounded-16 border-2 bg-surface text-center', win ? 'border-line' : r.outcome === 'loss' ? 'border-weak-bg' : 'border-line-strong')}>
          {win && <Victory title={word} />}
          <div className={cx('flex flex-col items-center px-6', win ? 'arena-prize gap-1.5 py-4' : 'gap-3 py-8')}>
            <span className="text-14 text-muted">{cap}</span>
            {!win && <h1 className={cx('text-40 font-bold', ink)}>{word}</h1>}
            <span className="num flex items-center gap-3 text-28">
              {christmas && !team && v.me.companionId && <CompanionArt id={v.me.companionId} motion={win ? 'victory' : 'think'} size={64} />}
              {score}
              {christmas && !team && v.opponent.companionId && <CompanionArt id={v.opponent.companionId} motion={r.outcome === 'loss' ? 'victory' : 'think'} size={64} className="-scale-x-100" />}
            </span>
            <span className="text-14 text-ink-2">{line}</span>
            {v.kind === 'ranked' && <span className={cx('num rounded-12 bg-selected px-4 py-2 text-16', ink)}>{(DELTA[r.kind] ?? DELTA.lp)(r.delta)}</span>}
            {v.kind === 'team' && r.league && (
              <span className="text-14">
                Now {ordinal(r.league.position)} in Division {r.league.division}, {r.league.record}, +{r.league.points} league points
              </span>
            )}
            {v.kind === 'ranked' && r.bonus > 0 && v.companion && (
              <span className="text-14 text-ink-2">
                {v.companion.name} bonus +{r.bonus} LP, added after the match
              </span>
            )}
            <span className={win ? 'text-14 text-ink-2' : 'text-12 text-muted'}>
              <span className={win ? 'font-bold text-success' : undefined}>+{r.xp} XP</span>{v.kind === 'ranked' ? `, now ${r.rankAfterLabel}` : ''}
            </span>
          </div>
        </section>

        {r.unlocked.map((c) => (
          <Link key={c.id} to="/companions" className="flex items-center gap-3 rounded-16 border border-brand bg-selected px-4 py-3 text-ink no-underline hover:text-ink">
            <CompanionAvatar id={c.id} size={40} expression="cheering" />
            <span className="flex-1 text-14">
              <strong>{c.name}</strong> joined your companions
            </span>
            <Icon name="chevron_right" className="text-24 text-muted" />
          </Link>
        ))}

        <section aria-labelledby="rb-h" className="flex flex-col gap-2 rounded-16 border border-line bg-surface p-6">
          <h2 id="rb-h" className="mb-2 text-16 font-bold">
            Rounds
          </h2>
          {v.tags.map((t, i) => {
            const m = v.me.answers.find((a) => a.round === i + 1);
            const o = v.opponent.answers.find((a) => a.round === i + 1);
            return (
              <div key={i} className="flex min-h-10.25 items-center gap-3 border-t border-track text-14">
                <span className="num w-5 text-muted">{i + 1}</span>
                <span className="min-w-0 flex-1">{t.split(', ').slice(1).join(', ') || t}</span>
                <span className={cx('num w-12 text-right', m?.correct ? 'text-success' : 'text-weak')}>+{m?.points ?? 0}</span>
                {!team && <span className="num w-12 text-right text-muted">+{o?.points ?? 0}</span>}
              </div>
            );
          })}
        </section>

        <div className="flex flex-wrap gap-3">
          <Button data-track="arena.play_again" className="flex-[1_1_200px]" disabled={again.isPending} onClick={againBtn.go}>
            {againBtn.label}
          </Button>
          <Button data-track="arena.back" variant="secondary" className="flex-[1_1_200px]" onClick={onClose}>
            Back to Arena
          </Button>
        </div>
        {again.error && (
          <p role="alert" className="text-14 text-weak">
            {(again.error as Error).message}
          </p>
        )}
      </FlowBody>
    </>
  );
}

function Promoted({ v, onContinue }: { v: MatchView; onContinue: () => void }) {
  const r = v.result!;
  const tier = r.rankAfter?.tier ?? null;
  const body =
    r.kind === 'placed'
      ? `Your ${v.courseName} rank is set. From here, every match moves your LP.`
      : `Welcome to ${tier}. You have 3 shielded games, and the ${tier} season reward is now unlocked.`;
  return (
    <>
      <FlowTop onClose={onContinue} />
      <FlowBody>
        <StageCard className="relative overflow-hidden">
          {r.outcome === 'win' && <Fireworks />}
          <RankBadge tier={tier} size={144} className="arena-rise" />
          <span className="text-14 font-semibold text-brand-ink">{r.kind === 'placed' ? 'Placements complete' : 'Promoted'}</span>
          <h1 className="text-40 font-bold text-ink-2">{r.rankAfterLabel}</h1>
          <p className="max-w-md text-16 leading-normal text-ink-2">{body}</p>
          <Button data-track="arena.continue" className="px-8" onClick={onContinue}>
            Continue
          </Button>
        </StageCard>
      </FlowBody>
    </>
  );
}
