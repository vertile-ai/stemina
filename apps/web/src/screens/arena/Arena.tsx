// Arena lobby: design/play/boards/Arena.dc.html (+ .light, .phone), the lobby half. Three modes (?mode=):
//  ranked  — subject cards, rank card with LP bar or series pips, question pool, Find match; leaderboard; season
//  friends — requests, friends list with head-to-head, challenge a friend (friendly, any topic), add by code
//  team    — this week's school league fixture with the roster, and the division table
// Data: GET /api/arena, /api/arena/leaderboard, /api/friends, /api/league. Queueing hands over to /arena/queue.
// Stamina (header): 5 battles a day, 1 per match of any kind; the server refuses a start at 0 (lib/stamina.ts).
import {
  PLACEMENT_GAMES,
  promoTarget,
  stageOf,
  type ArenaOverview,
  type ArenaScope,
  type CourseRank,
  type FriendView,
  type FriendsView,
  type LeaderboardScope,
  type LeaderboardView,
  type LeagueView,
  type QueueStatus,
  type StaminaView,
  type Tier,
} from '@app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { api, enc } from '../../lib/api';
import { track } from '../../lib/track';
import { Button, ButtonLink, Card, ErrorState, Icon, Input, Loading, RankBadge, WorldArt, cx } from '../../ui';
import { BigButton, Seg, lastSeenLabel, shortSchool, whenLabel } from './parts';

type Mode = 'ranked' | 'friends' | 'team';
const MODES: { key: Mode; label: string; icon: string }[] = [
  { key: 'ranked', label: 'Ranked', icon: 'military_tech' },
  { key: 'friends', label: 'Friends', icon: 'group' },
  { key: 'team', label: 'School team', icon: 'school' },
];

const h2Card = 'font-display text-20 font-bold';

export default function Arena() {
  const [params, setParams] = useSearchParams();
  const mode = (MODES.some((m) => m.key === params.get('mode')) ? params.get('mode') : 'ranked') as Mode;
  const setParam = (k: string, v: string | null) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        if (v == null) n.delete(k);
        else n.set(k, v);
        return n;
      },
      { replace: true },
    );
  const q = useQuery({ queryKey: ['arena'], queryFn: () => api<ArenaOverview>('/api/arena') });

  return (
    <>
      <header className="flex flex-wrap items-center gap-4">
        <h1 className="flex-auto text-20 font-bold sm:text-28">Arena</h1>
        {q.data?.stamina && <Stamina s={q.data.stamina} />}
        <Seg label="Arena mode" items={MODES} value={mode} onChange={(m) => setParam('mode', m === 'ranked' ? null : m)} />
      </header>
      {q.data && <Resume o={q.data} />}
      {mode === 'ranked' &&
        (q.isPending ? <Loading /> : q.error ? <ErrorState error={q.error} retry={() => q.refetch()} /> : <Ranked o={q.data} courseId={params.get('course')} pick={(id) => setParam('course', id)} />)}
      {mode === 'friends' && <Friends preselect={params.get('friend')} />}
      {mode === 'team' && <Team />}
    </>
  );
}

/** Battles left today. Each match of any kind uses 1; it refills at the learner's midnight. */
function Stamina({ s }: { s: StaminaView }) {
  const out = s.left <= 0;
  return (
    <span
      role="status"
      title={out ? 'No stamina left today. It refills at midnight.' : 'Each practice set or battle uses 1 stamina. It refills at midnight.'}
      aria-label={`Stamina ${s.left} of ${s.max}`}
      className={cx('inline-flex items-center gap-1.5 rounded-pill border border-line px-3 py-1 text-14 font-semibold', out ? 'bg-weak-bg text-weak' : 'bg-surface text-ink')}
    >
      <Icon name="bolt" className="text-20 text-brand-ink" />
      {s.left}/{s.max}
    </span>
  );
}

/** A match in progress or a queue the learner left open: offer to go back to it. */
function Resume({ o }: { o: ArenaOverview }) {
  if (!o.activeMatchId && !o.queued) return null;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-16 border border-line bg-surface px-4 py-3">
      <Icon name={o.activeMatchId ? 'swords' : 'hourglass_top'} className="text-24 text-brand-ink" />
      <span className="flex-[1_1_200px] text-14">{o.activeMatchId ? 'You have a match in progress' : 'You are still in the queue'}</span>
      <ButtonLink to={o.activeMatchId ? `/arena/match/${o.activeMatchId}` : '/arena/queue'} variant="secondary" size="md">
        {o.activeMatchId ? 'Resume match' : 'Back to the queue'}
      </ButtonLink>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Ranked

function Ranked({ o, courseId, pick }: { o: ArenaOverview; courseId: string | null; pick: (id: string) => void }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  // As on the board, a subject in a promotion series is the one shown first: that game is the next thing to play.
  const sel = o.ranks.find((r) => r.courseId === courseId) ?? o.ranks.find((r) => r.rank.promo) ?? o.ranks[0];
  const [scopeLabel, setScopeLabel] = useState<string | null>(null);
  const queue = useMutation({
    mutationFn: (body: { courseId: string; scope: ArenaScope }) => {
      track('arena_queue_start', { kind: 'ranked', courseId: body.courseId });
      return api<QueueStatus>('/api/arena/queue', { body: { ...body, kind: 'ranked' } });
    },
    onSuccess: (s) => {
      qc.setQueryData(['arena', 'queue'], s);
      qc.invalidateQueries({ queryKey: ['arena'], exact: true });
      navigate(s.matchId ? `/arena/match/${s.matchId}` : '/arena/queue');
    },
  });

  const stage = stageOf(sel.rank);
  const scope = stage === 'normal' ? (sel.scopes.find((s) => s.label === scopeLabel) ?? sel.scopes[0]) : sel.scopes[0];
  const r = sel.rank;
  const games = r.wins + r.losses;
  const rate = games ? `${Math.round((100 * r.wins) / games)}%` : '—';
  const cta = stage === 'promo' ? 'Promo game' : stage === 'placement' ? 'Placement' : 'Find match';
  const closed = sel.questions < 5;
  const tired = !!o.stamina && o.stamina.left <= 0 && !o.activeMatchId;

  return (
    <>
      <div role="radiogroup" aria-label="Subject" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {o.ranks.map((c) => {
          const on = c.courseId === sel.courseId;
          return (
            <button data-track={`arena.course:${c.courseId}`}
              key={c.courseId}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => {
                pick(c.courseId);
                setScopeLabel(null);
              }}
              className={cx('flex min-w-0 cursor-pointer items-center gap-3 rounded-16 border-2 p-3 text-left text-ink', on ? 'border-brand bg-selected' : 'border-line bg-surface hover:border-line-strong')}
            >
              <WorldArt area={c.area} size={40} className="flex-none" />
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="text-16 font-semibold">{c.shortName}</span>
                <span className="truncate text-14 text-muted">{c.label}</span>
              </span>
            </button>
          );
        })}
      </div>

      <Card aria-labelledby="rank-h" className="flex flex-wrap items-center gap-6">
        <RankBadge tier={r.tier} size={112} />
        <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-2">
          <span className="text-14 text-muted">{sel.name}</span>
          <h2 id="rank-h" className="text-28 font-bold">
            {sel.label}
          </h2>
          <RankProgress c={sel} />
          <span className="text-14 text-muted">
            {r.wins}W {r.losses}L, {rate} win rate{r.shield ? `, shield ${r.shield}` : ''}
          </span>
        </div>
        <div className="flex min-w-0 flex-[1_1_260px] flex-col gap-3">
          {stage === 'normal' && sel.scopes.length > 1 && (
            <Seg track="arena.pool"
              role="radio"
              inset
              stretch
              label="Question pool"
              items={sel.scopes.map((s) => ({ key: s.label, label: s.label, title: `${s.hint}, ${s.pool} at your tier` }))}
              value={scope.label}
              onChange={setScopeLabel}
              className="flex-wrap"
            />
          )}
          <BigButton track="arena.find_match"
            label={queue.isPending ? 'Joining…' : cta}
            sub={closed ? 'Opens when this subject has Arena questions' : tired ? 'No stamina left today. It refills at midnight.' : `${scope.label}, 5 rounds, 1 stamina`}
            disabled={closed || tired || queue.isPending || !!o.activeMatchId}
            onClick={() => queue.mutate({ courseId: sel.courseId, scope: { kind: scope.kind, ids: scope.ids, label: scope.label } })}
          />
          {queue.error && (
            <p role="alert" className="text-14 text-weak">
              {(queue.error as Error).message}
            </p>
          )}
        </div>
      </Card>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(320px,100%),1fr))] items-start gap-6">
        <Leaderboard course={sel} />
        <Season o={o} />
      </div>
    </>
  );
}

function Pip({ state, ring = 'border-line-strong' }: { state: 'win' | 'loss' | 'open'; ring?: string }) {
  return <span aria-hidden className={cx('h-3.5 w-3.5 rounded-pill border-2', state === 'win' ? 'border-transparent bg-success' : state === 'loss' ? 'border-transparent bg-weak-bg' : cx('bg-transparent', ring))} />;
}

function RankProgress({ c }: { c: CourseRank }) {
  const r = c.rank;
  if (r.placement || !r.tier) {
    const p = r.placement ?? { wins: 0, losses: 0, of: PLACEMENT_GAMES };
    const played = p.wins + p.losses;
    return (
      <div className="flex flex-wrap items-center gap-2" role="img" aria-label={`Placements ${played} of ${p.of}: ${p.wins} won, ${p.losses} lost`}>
        {Array.from({ length: p.of }, (_, i) => (
          <Pip key={i} state={i < p.wins ? 'win' : i < played ? 'loss' : 'open'} />
        ))}
        <span className="text-14 text-ink-2">Matched by mastery score until you are placed</span>
      </div>
    );
  }
  if (r.promo) {
    const played = r.promo.wins + r.promo.losses;
    return (
      <div className="flex flex-wrap items-center gap-2" role="img" aria-label={`Promotion series: ${r.promo.wins} won, ${r.promo.losses} lost`}>
        {[0, 1, 2].map((i) => (
          <Pip key={i} state={i < r.promo!.wins ? 'win' : i < played ? 'loss' : 'open'} ring="border-ink-2" />
        ))}
        <span className="text-14 text-ink-2">Win 2 to reach {promoTarget(r)}, lose 2 and drop to 70 LP</span>
      </div>
    );
  }
  return (
    <div className="flex max-w-80 items-center gap-3">
      <span aria-hidden className="h-1.5 flex-1 rounded-pill bg-track">
        <span className="block h-1.5 rounded-pill bg-brand" style={{ width: `${Math.min(100, r.lp)}%` }} />
      </span>
      <span className="num text-14">{r.lp} LP</span>
    </div>
  );
}

function Leaderboard({ course }: { course: CourseRank }) {
  const [scope, setScope] = useState<LeaderboardScope>('state');
  const q = useQuery({
    queryKey: ['arena', 'leaderboard', course.courseId, scope],
    queryFn: () => api<LeaderboardView>(`/api/arena/leaderboard?course=${enc(course.courseId)}&scope=${scope}`),
  });
  const stateLabel = q.data?.stateLabel ?? 'State';
  const rows = q.data ? [...q.data.rows, ...(q.data.me ? [null, q.data.me] : [])] : [];
  return (
    <Card aria-labelledby="lb-h" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="lb-h" className={cx(h2Card, 'flex-1')}>
          Leaderboard
        </h2>
        <Seg
          inset
          small
          label="Leaderboard scope"
          items={[
            { key: 'school', label: 'School' },
            { key: 'state', label: stateLabel },
            { key: 'national', label: 'Australia' },
          ]}
          value={scope}
          onChange={setScope}
        />
      </div>
      {q.isPending ? (
        <Loading />
      ) : q.error ? (
        <ErrorState error={q.error} retry={() => q.refetch()} />
      ) : q.data.emptyReason ? (
        <p className="py-6 text-center text-14 text-muted">{q.data.emptyReason}</p>
      ) : (
        <ol className="m-0 flex list-none flex-col p-0">
          {rows.map((b, i) =>
            b ? (
              <li key={`${b.pos}-${b.handle}`} className={cx('flex min-h-12 items-center gap-3 rounded-12 px-3', b.me && 'bg-selected')}>
                <span className="num w-11 flex-none text-14 text-muted">{b.pos.toLocaleString('en-AU')}</span>
                {b.tier ? <RankBadge tier={b.tier} size={24} alt={b.label} /> : <span className="h-6 w-6 flex-none" />}
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-14 font-semibold">{b.handle}</span>
                  <span className="truncate text-12 text-muted">{b.place}</span>
                </span>
                <span className="num text-14" title={b.label}>
                  {b.tier ? `${b.lp} LP` : 'Placing'}
                </span>
              </li>
            ) : (
              <li key={`gap-${i}`} aria-hidden className="flex min-h-12 items-center gap-3 px-3">
                <span className="num w-11 flex-none text-14 text-muted">…</span>
              </li>
            ),
          )}
        </ol>
      )}
    </Card>
  );
}

function Season({ o }: { o: ArenaOverview }) {
  return (
    <Card aria-labelledby="ss-h" className="flex flex-col gap-3">
      <div className="flex items-baseline gap-3">
        <h2 id="ss-h" className={cx(h2Card, 'flex flex-1 items-center gap-1.5')}>
          {o.season.name && <Icon name="star" className="text-20 text-streak" />}
          Season {o.season.number}
          {o.season.name && ` · ${o.season.name}`}
        </h2>
        <span className="text-14 text-muted">
          <span className="num text-ink">{o.season.daysLeft}</span> {o.season.daysLeft === 1 ? 'day' : 'days'} left
        </span>
      </div>
      <ul className="m-0 flex list-none flex-col p-0">
        {o.rewards.map((r) => (
          <li key={r.tier} className="flex min-h-13.25 items-center gap-3 border-t border-track">
            <RankBadge tier={r.tier as Tier} locked={r.status === 'Locked'} />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-14 font-semibold">{r.tier}</span>
              <span className="text-12 text-muted">{r.reward}</span>
            </span>
            <Icon
              name={r.status === 'Unlocked' ? 'check_circle' : r.status === 'Next' ? 'lock_open' : 'lock'}
              label={r.status}
              className={cx('text-22', r.status === 'Unlocked' ? 'text-success' : 'text-muted')}
            />
          </li>
        ))}
      </ul>
    </Card>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Friends

const statusLine = (f: FriendView) => (f.pending === 'outgoing' ? 'Request sent' : f.status === 'online' ? 'Online' : f.status === 'in-match' ? 'In a match' : lastSeenLabel(f.lastSeen));

function Friends({ preselect }: { preselect: string | null }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const q = useQuery({ queryKey: ['friends'], queryFn: () => api<FriendsView>('/api/friends'), refetchInterval: 15000 });
  const [friendId, setFriendId] = useState<string | null>(null);
  const [courseId, setCourseId] = useState<string | null>(null);
  const [scopeLabel, setScopeLabel] = useState<string | null>(null);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['friends'] });
    qc.invalidateQueries({ queryKey: ['arena', 'leaderboard'] });
  };
  const respond = useMutation({
    mutationFn: ({ id, accept }: { id: string; accept: boolean }) => (accept ? api(`/api/friends/${enc(id)}/accept`, { body: {} }) : api(`/api/friends/${enc(id)}`, { method: 'DELETE' })),
    onSuccess: refresh,
  });
  const challenge = useMutation({
    mutationFn: (body: { courseId: string; friendId: string; scope?: ArenaScope }) => api<QueueStatus>('/api/arena/queue', { body: { ...body, kind: 'friend' } }),
    onSuccess: (s) => {
      qc.setQueryData(['arena', 'queue'], s);
      qc.invalidateQueries({ queryKey: ['arena'], exact: true });
      navigate(s.matchId ? `/arena/match/${s.matchId}` : '/arena/queue');
    },
  });

  if (q.isPending) return <Loading />;
  if (q.error) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  const v = q.data;
  const fr = v.friends.find((f) => f.userId === friendId) ?? v.friends.find((f) => f.handle === preselect) ?? v.friends[0];
  const course = v.courses.find((c) => c.courseId === courseId) ?? v.courses[0];
  const scope = course?.scopes.find((s) => s.label === scopeLabel) ?? course?.scopes[0];

  return (
    <>
      {v.incoming.map((f) => (
        <div key={f.userId} className="flex flex-wrap items-center gap-3 rounded-16 border border-line bg-surface px-4 py-3">
          <Icon name="person_add" className="text-24 text-brand-ink" />
          <span className="flex-[1_1_200px] text-14">
            <strong>{f.handle}</strong> wants to be friends
          </span>
          <Button data-track="arena.friend_accept" variant="secondary" size="md" className="px-4" disabled={respond.isPending} onClick={() => respond.mutate({ id: f.userId, accept: true })}>
            Accept
          </Button>
          <Button data-track="arena.friend_decline" variant="quiet" size="md" className="px-2 text-muted" disabled={respond.isPending} onClick={() => respond.mutate({ id: f.userId, accept: false })}>
            Decline
          </Button>
        </div>
      ))}
      {v.challenges.map((c) => (
        <div key={c.fromUserId} className="flex flex-wrap items-center gap-3 rounded-16 border border-brand bg-selected px-4 py-3">
          <Icon name="swords" className="text-24 text-brand-ink" />
          <span className="flex-[1_1_200px] text-14">
            <strong>{c.fromHandle}</strong> challenged you: {c.courseName}, {c.scopeLabel}. Expires {whenLabel(c.expiresAt).replace(/^today /, 'at ')}.
          </span>
          <Button data-track="arena.challenge_accept" size="md" className="px-4" disabled={challenge.isPending} onClick={() => challenge.mutate({ courseId: c.courseId, friendId: c.fromUserId })}>
            Accept challenge
          </Button>
        </div>
      ))}

      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(320px,100%),1fr))] items-start gap-6">
        <Card aria-labelledby="fr-h" className="flex flex-col gap-2">
          <h2 id="fr-h" className={cx(h2Card, 'mb-2')}>
            Friends
          </h2>
          {v.friends.length === 0 && v.outgoing.length === 0 && <p className="py-2 text-14 text-muted">No friends yet. Share your code below, or add a friend’s code.</p>}
          {v.friends.map((f) => {
            const on = f.userId === fr?.userId;
            return (
              <button data-track="arena.friend_pick"
                key={f.userId}
                type="button"
                aria-pressed={on}
                onClick={() => setFriendId(f.userId)}
                className={cx('flex min-h-14 cursor-pointer items-center gap-3 rounded-12 border-0 px-3 text-left text-ink', on ? 'bg-selected' : 'bg-transparent hover:bg-bg')}
              >
                <Avatar handle={f.handle} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-14 font-semibold">{f.handle}</span>
                  <span className={cx('text-12', f.status === 'online' ? 'text-brand-ink' : 'text-muted')}>{statusLine(f)}</span>
                </span>
                <span className="num text-14 text-muted" title="Head to head">
                  {f.h2h.wins}–{f.h2h.losses}
                </span>
              </button>
            );
          })}
          {v.outgoing.map((f) => (
            <div key={f.userId} className="flex min-h-14 items-center gap-3 rounded-12 px-3">
              <Avatar handle={f.handle} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-14 font-semibold">{f.handle}</span>
                <span className="text-12 text-muted">Request sent</span>
              </span>
              <Button data-track="arena.challenge_cancel" variant="quiet" size="sm" className="text-muted" onClick={() => respond.mutate({ id: f.userId, accept: false })}>
                Cancel
              </Button>
            </div>
          ))}
          <AddFriend code={v.friendCode} onAdded={refresh} />
          <ButtonLink to="/invites" size="sm" variant="quiet" className="self-start">
            <Icon name="person_add" /> Invite your friend
          </ButtonLink>
        </Card>

        <Card aria-labelledby="ch-h" className="flex flex-col gap-4">
          {fr && course && scope ? (
            <>
              <div className="flex flex-col gap-1">
                <h2 id="ch-h" className={h2Card}>
                  Challenge {fr.handle}
                </h2>
                <span className="text-14 text-muted">
                  Friendly, no LP, you’re {fr.h2h.wins}–{fr.h2h.losses}
                </span>
              </div>
              <div role="radiogroup" aria-label="Subject" className="flex flex-wrap gap-2">
                {v.courses.map((c) => {
                  const on = c.courseId === course.courseId;
                  return (
                    <button data-track={`arena.challenge_course:${c.courseId}`}
                      key={c.courseId}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => {
                        setCourseId(c.courseId);
                        setScopeLabel(null);
                      }}
                      className={cx('min-h-10 cursor-pointer rounded-12 border px-3 text-14 font-semibold text-ink', on ? 'border-brand bg-selected' : 'border-line-strong bg-transparent')}
                    >
                      {c.name}
                    </button>
                  );
                })}
              </div>
              <div role="radiogroup" aria-label="Topic" className="flex flex-wrap gap-2">
                {course.scopes.map((s) => {
                  const on = s.label === scope.label;
                  return (
                    <button data-track="arena.challenge_scope"
                      key={s.label}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setScopeLabel(s.label)}
                      className={cx('min-h-10 cursor-pointer rounded-12 border px-3 text-left text-14 text-ink', on ? 'border-brand bg-selected' : 'border-line-strong bg-transparent')}
                    >
                      {s.label}
                    </button>
                  );
                })}
              </div>
              <Button data-track="arena.challenge_send" disabled={challenge.isPending} onClick={() => challenge.mutate({ courseId: course.courseId, friendId: fr.userId, scope })}>
                {challenge.isPending ? 'Sending…' : 'Send challenge'}
              </Button>
              {challenge.error && (
                <p role="alert" className="text-14 text-weak">
                  {(challenge.error as Error).message}
                </p>
              )}
            </>
          ) : (
            <>
              <h2 id="ch-h" className={h2Card}>
                Challenge a friend
              </h2>
              <p className="text-14 text-muted">Friendlies never move LP, and you can pick any topic. Add a friend by code to send your first challenge.</p>
            </>
          )}
        </Card>
      </div>
    </>
  );
}

function Avatar({ handle }: { handle: string }) {
  return <span aria-hidden className="flex h-9 w-9 flex-none items-center justify-center rounded-pill bg-line-2 text-14 font-bold text-ink">{handle[0]?.toUpperCase()}</span>;
}

function AddFriend({ code, onAdded }: { code: string; onAdded: () => void }) {
  const [value, setValue] = useState('');
  const add = useMutation({
    mutationFn: (c: string) => api<{ status: 'pending' | 'accepted'; handle: string }>('/api/friends', { body: { code: c } }),
    onSuccess: () => {
      setValue('');
      onAdded();
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (value.trim()) add.mutate(value.trim());
  };
  return (
    <form onSubmit={submit} className="mt-2 flex flex-col gap-2 border-t border-track pt-4">
      <label htmlFor="friend-code" className="text-14 text-ink-2">
        Add a friend by code. Yours is <span className="num text-ink">{code}</span>
      </label>
      <div className="flex gap-2">
        <Input id="friend-code" value={value} onChange={(e) => setValue(e.target.value)} placeholder="Friend code" autoComplete="off" className="min-h-10 flex-1 uppercase" />
        <Button data-track="arena.friend_add" type="submit" variant="secondary" size="md" disabled={add.isPending || !value.trim()}>
          Add
        </Button>
      </div>
      {add.data && <p className="text-14 text-success">{add.data.status === 'accepted' ? `You and ${add.data.handle} are now friends` : `Request sent to ${add.data.handle}`}</p>}
      {add.error && (
        <p role="alert" className="text-14 text-weak">
          {(add.error as Error).message}
        </p>
      )}
    </form>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// School team

function Team() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [courseId, setCourseId] = useState<string | null>(null);
  const q = useQuery({ queryKey: ['league', courseId], queryFn: () => api<LeagueView>(`/api/league${courseId ? `?course=${enc(courseId)}` : ''}`), refetchInterval: 20000 });
  const join = useMutation({
    mutationFn: (fixtureId: string) => api<QueueStatus>('/api/arena/queue', { body: { kind: 'team', courseId: q.data?.courseId, fixtureId } }),
    onSuccess: (s) => {
      qc.invalidateQueries({ queryKey: ['league'] });
      qc.invalidateQueries({ queryKey: ['arena'], exact: true });
      if (s.matchId) navigate(`/arena/match/${s.matchId}`);
    },
  });
  if (q.isPending) return <Loading />;
  if (q.error) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  const v = q.data;
  if (!v.school) return <JoinSchool />;
  const fx = v.nextFixture;
  return (
    <>
      {v.courses.length > 1 && (
        <Seg label="League subject" items={v.courses.map((c) => ({ key: c.courseId, label: c.shortName }))} value={v.courseId ?? v.courses[0].courseId} onChange={setCourseId} className="self-start" />
      )}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(320px,100%),1fr))] items-start gap-6">
        <Card aria-labelledby="tm-h" className="flex flex-col gap-4">
          {fx ? (
            <>
              <div className="flex flex-col gap-1">
                <span className="text-14 text-muted">
                  Week {fx.week}, {v.courseName}, {whenLabel(fx.scheduledAt)}
                </span>
                <h2 id="tm-h" className={h2Card}>
                  {shortSchool(fx.home)} vs {shortSchool(fx.away)}
                </h2>
              </div>
              <ul aria-label="Your team" className="m-0 flex list-none flex-col p-0">
                {fx.roster.map((p) => (
                  <li key={p.userId} className="flex min-h-11.25 items-center gap-3 border-t border-track text-14">
                    <RankBadge tier={p.tier} size={24} alt={p.rank} />
                    <span className={cx('min-w-0 flex-1 truncate', p.me ? 'font-bold' : 'font-normal')} title={p.rank}>
                      {p.handle}
                      {p.me ? ' (you)' : ''}
                      {p.captain ? ', captain' : ''}
                    </span>
                    <span className={p.ready ? 'text-brand-ink' : 'text-muted'}>{p.ready ? 'Ready' : 'Not yet'}</span>
                  </li>
                ))}
              </ul>
              <Button data-track="arena.team_join" disabled={!fx.open || join.isPending} onClick={() => join.mutate(fx.id)}>
                {join.isPending ? 'Joining…' : fx.open ? 'Join team lobby' : `Opens ${whenLabel(fx.scheduledAt)}`}
              </Button>
              {join.error && (
                <p role="alert" className="text-14 text-weak">
                  {(join.error as Error).message}
                </p>
              )}
            </>
          ) : (
            <>
              <h2 id="tm-h" className={h2Card}>
                {v.school.name}
              </h2>
              <p className="text-14 text-muted">No league match this week. Fixtures are weekly; your next one appears here.</p>
            </>
          )}
        </Card>
        <Card aria-labelledby="lg-h" className="flex flex-col gap-2">
          <h2 id="lg-h" className={cx(h2Card, 'mb-2')}>
            {v.state ? `${v.state} schools league` : 'Schools league'}
          </h2>
          {v.table.length === 0 ? (
            <p className="py-4 text-14 text-muted">The table fills in after the first week’s matches.</p>
          ) : (
            <ol className="m-0 flex list-none flex-col p-0">
              {v.table.map((t, i) => (
                <li key={t.schoolId} className={cx('flex min-h-11 items-center gap-3 rounded-12 px-3 text-14', t.me && 'bg-selected')}>
                  <span className="num w-5 text-muted">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate">
                    {t.name}
                    {t.me ? ', you' : ''}
                  </span>
                  <span className="text-muted">
                    {t.wins}–{t.losses}
                  </span>
                  <span className="num w-8 text-right">{t.points}</span>
                </li>
              ))}
            </ol>
          )}
          <p className="text-12 text-muted">Division {v.division}. Top 2 move up and bottom 2 move down at season end.</p>
        </Card>
      </div>
    </>
  );
}

function JoinSchool() {
  const qc = useQueryClient();
  const [code, setCode] = useState('');
  const join = useMutation({
    mutationFn: (c: string) => api<LeagueView>('/api/school/join', { body: { code: c } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['league'] });
      qc.invalidateQueries({ queryKey: ['arena'] });
      qc.invalidateQueries({ queryKey: ['me'] });
    },
  });
  return (
    <Card aria-labelledby="js-h" className="mx-auto flex w-full max-w-xl flex-col gap-4">
      <h2 id="js-h" className={h2Card}>
        Join your school team
      </h2>
      <p className="text-14 leading-normal text-ink-2">
        School teams play one 5v5 league match a week against other schools in your state. Your teacher has your school’s join code. Team matches don’t move personal LP, but every answer still updates your mastery map.
      </p>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (code.trim()) join.mutate(code.trim());
        }}
      >
        <Input aria-label="School join code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Join code" autoComplete="off" className="flex-1 uppercase" />
        <Button data-track="arena.school_join" type="submit" disabled={join.isPending || !code.trim()}>
          Join
        </Button>
      </form>
      {join.error && (
        <p role="alert" className="text-14 text-weak">
          {(join.error as Error).message}
        </p>
      )}
    </Card>
  );
}
