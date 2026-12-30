// Arena, a place: the arena scene with the learner's champion (on a glowing stage in dark and light), the rank card with
// the subject's emblem, LP or series pips, the four subjects and Find match; below, question pool, leaderboard and season
// rewards. Ranked only (apps/web/src/screens/arena/Arena.tsx, the ranked mode); Friends and School team are not in the
// native app yet. A match in progress or an open queue offers Resume.
// Data: GET /api/arena, /api/arena/leaderboard. Play: POST /api/arena/queue, then /arena/queue or /arena/[id].
import { stageOf, type ArenaOverview, type ArenaScope, type CourseRank, type LeaderboardScope, type LeaderboardView, type QueueStatus, type Tier } from '@app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { BattleButton, RankBadge, RankProgress, openMatch } from '../../arena/parts';
import { api } from '../../auth';
import { areaOf } from '../../subject-motion';
import { useTheme } from '../../theme';
import {
  BadgeMount, Button, Card, CardTitle, Champion, DuelIcon, ErrorState, Icon, Loading, Pill, Podium, Screen, Switcher, Title, Txt, WorldArt, enc, tap, useChampionId, useLargeText,
} from '../../ui';

export default function Arena() {
  const q = useQuery({ queryKey: ['arena'], queryFn: () => api<ArenaOverview>('/api/arena') });
  const qc = useQueryClient();
  // Back from a match or the queue: the rank, stamina and "match in progress" may have changed.
  const { refetch } = q;
  useFocusEffect(useCallback(() => void refetch(), [refetch]));
  return (
    <Screen scene="arena" gap={16} onRefresh={() => qc.invalidateQueries({ queryKey: ['arena'] })}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 44 }}>
        <Title size={36} hero style={{ flexShrink: 1 }}>Arena</Title>
        {q.data && <Stamina left={q.data.stamina.left} max={q.data.stamina.max} />}
      </View>
      {q.isPending ? <Loading /> : !q.data ? <ErrorState error={q.error} retry={() => q.refetch()} /> : (
        <>
          {/* A failed refresh keeps the last view on screen and says so. */}
          {q.error && (
            <Card style={{ flexDirection: 'row', gap: 8, alignItems: 'center', paddingVertical: 10 }}>
              <Icon name="error" size={20} color="weak" />
              <Txt size={14} weight="semibold" color="weak" accessibilityRole="alert" style={{ flex: 1 }}>{(q.error as Error).message}</Txt>
            </Card>
          )}
          <Ranked o={q.data} />
        </>
      )}
    </Screen>
  );
}

function Stamina({ left, max }: { left: number; max: number }) {
  const out = left <= 0;
  return (
    <Pill label={`Stamina ${left} of ${max}. Each battle uses 1; it refills at midnight.`}>
      <Icon name="bolt" size={18} color={out ? 'weak' : 'brandInk'} />
      <Txt size={14} weight="bold" color={out ? 'weak' : 'ink'}>{left}/{max}</Txt>
      {out && <Txt size={12} weight="bold" color="weak">Empty</Txt>}
    </Pill>
  );
}

/** The champion standing in the arena; dark and light put it on a stage. */
function Hero() {
  const { look } = useTheme();
  const id = useChampionId();
  const classic = look === 'dark' || look === 'light';
  const top = look === 'christmas' ? 40 : 66;
  return (
    <View style={{ alignSelf: 'center', width: 206, height: 206, marginTop: top, marginBottom: classic ? 8 : -14 }}>
      {classic && <View style={{ position: 'absolute', left: 8, top: 206 - 28 }}><Podium width={190} /></View>}
      <Champion id={id} pose="action" width={206} height={206} bob />
    </View>
  );
}

function Ranked({ o }: { o: ArenaOverview }) {
  const qc = useQueryClient();
  const { c, look } = useTheme();
  const large = useLargeText();
  // As on the web, a subject in a promotion series comes first: that game is the next thing to play.
  const [courseId, setCourseId] = useState<string | null>(null);
  const sel = o.ranks.find((r) => r.courseId === courseId) ?? o.ranks.find((r) => r.rank.promo) ?? o.ranks[0];
  const [scopeLabel, setScopeLabel] = useState<string | null>(null);
  const queue = useMutation({
    mutationFn: (body: { courseId: string; scope: ArenaScope }) => api<QueueStatus>('/api/arena/queue', { body: { ...body, kind: 'ranked' } }),
    onSuccess: (s) => {
      qc.setQueryData(['arena', 'queue'], s);
      void qc.invalidateQueries({ queryKey: ['arena'], exact: true });
      if (s.matchId) openMatch(s.matchId, false, s.courseId);
      else router.push('/arena/queue');
    },
  });
  if (!sel) return null;

  const stage = stageOf(sel.rank);
  const scope = stage === 'normal' ? (sel.scopes.find((s) => s.label === scopeLabel) ?? sel.scopes[0]) : sel.scopes[0];
  const r = sel.rank;
  const games = r.wins + r.losses;
  const cta = stage === 'promo' ? 'Play promo game' : stage === 'placement' ? 'Play placement' : 'Find match';
  const closed = sel.questions < 5;
  const tired = o.stamina.left <= 0 && !o.activeMatchId;
  const busy = !!o.activeMatchId || o.queued;

  return (
    <>
      {busy && (
        <Card style={{ flexDirection: large ? 'column' : 'row', alignItems: large ? 'stretch' : 'center', gap: 12, paddingVertical: 12 }}>
          {look === 'christmas' ? <DuelIcon size={30} /> : <Icon name={o.activeMatchId ? 'swords' : 'hourglass_top'} size={26} color="brandInk" />}
          <Txt size={15} weight="bold" style={large ? undefined : { flex: 1 }}>{o.activeMatchId ? 'Match in progress' : 'In the queue'}</Txt>
          <Button title={o.activeMatchId ? 'Resume' : 'Open queue'} icon="play_arrow" size="md" onPress={() => (o.activeMatchId ? openMatch(o.activeMatchId) : router.push('/arena/queue'))} />
        </Card>
      )}
      <Hero />
      <Card style={{ gap: 12, paddingBottom: 18, zIndex: 1 }}>
        <View style={{ flexDirection: large ? 'column' : 'row', alignItems: 'flex-start', gap: 12, marginTop: large ? -40 : -50 }}>
          <BadgeMount name={r.tier} size={112}>
            <RankBadge tier={r.tier} size={95} label={sel.label} />
          </BadgeMount>
          {/* The crest rises out of the card; the text starts at the card's top edge. */}
          <View style={{ flex: large ? undefined : 1, alignSelf: 'stretch', gap: 6, paddingTop: large ? 0 : 54 }}>
            <Title size={31}>{sel.label}</Title>
            <RankProgress c={sel} />
            <Txt size={13} weight="semibold" color="muted">
              {r.wins}W {r.losses}L{games ? ` · ${Math.round((100 * r.wins) / games)}% win rate` : ''}{r.shield ? ` · shield ${r.shield}` : ''}
            </Txt>
          </View>
        </View>
        <View accessibilityLabel="Subject" style={{ flexDirection: 'row', flexWrap: large ? 'wrap' : 'nowrap', gap: 5 }}>
          {o.ranks.map((x) => {
            const on = x.courseId === sel.courseId;
            return (
              <Pressable key={x.courseId} onPress={() => { setCourseId(x.courseId); setScopeLabel(null); }} onPressIn={tap} accessibilityRole="button"
                accessibilityState={{ selected: on }} accessibilityLabel={`${x.shortName}, ${x.label}`}
                style={{ flex: large ? undefined : 1, width: large ? '48%' : undefined, minHeight: 64, alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: 6, paddingHorizontal: 2,
                  borderRadius: 16, backgroundColor: on ? c.selected : 'transparent' }}>
                <WorldArt area={x.area} size={34} />
                <Txt size={11.5} weight="bold" color="ink2" numberOfLines={large ? undefined : 1} adjustsFontSizeToFit={!large} style={{ textAlign: 'center' }}>{x.label}</Txt>
              </Pressable>
            );
          })}
        </View>
        {stage === 'normal' && sel.scopes.length > 1 && (
          <Switcher label="Question pool" value={scope.label} onChange={setScopeLabel} items={sel.scopes.map((x) => ({ key: x.label, label: x.label, a11y: `${x.label}, ${x.hint}, ${x.pool} at your tier` }))} />
        )}
        <View style={{ gap: 6 }}>
          <BattleButton title={cta} icon="swords" busy={queue.isPending} disabled={closed || tired || busy}
            onPress={() => queue.mutate({ courseId: sel.courseId, scope: { kind: scope.kind, ids: scope.ids, label: scope.label } })} />
          <Txt size={12} weight="semibold" color="muted" style={{ textAlign: 'center' }}>
            {closed ? 'Opens when this subject has Arena questions' : tired ? 'Out of stamina until midnight' : `${scope.label} · 5 rounds · 1 stamina`}
          </Txt>
          {queue.error && <Txt size={13} weight="semibold" color="weak" accessibilityRole="alert" style={{ textAlign: 'center' }}>{(queue.error as Error).message}</Txt>}
        </View>
      </Card>

      <Leaderboard course={sel} />
      <Season o={o} />
    </>
  );
}

function Leaderboard({ course }: { course: CourseRank }) {
  const { c } = useTheme();
  const [scope, setScope] = useState<LeaderboardScope>('state');
  const q = useQuery({
    queryKey: ['arena', 'leaderboard', course.courseId, scope],
    queryFn: () => api<LeaderboardView>(`/api/arena/leaderboard?course=${enc(course.courseId)}&scope=${scope}`),
  });
  const rows = q.data ? [...q.data.rows, ...(q.data.me ? [null, q.data.me] : [])] : [];
  const scopes: { key: LeaderboardScope; label: string }[] = [{ key: 'school', label: 'School' }, { key: 'state', label: q.data?.stateLabel ?? 'State' }, { key: 'national', label: 'Australia' }];
  return (
    <Card style={{ gap: 8 }}>
      <CardTitle title="Leaderboard" />
      <Switcher label="Leaderboard scope" value={scope} onChange={setScope} items={scopes} />
      {q.isPending ? <Loading area={areaOf(course.courseId)} /> : q.error ? <ErrorState error={q.error} retry={() => q.refetch()} /> : q.data.emptyReason ? (
        <Txt size={14} color="muted" style={{ textAlign: 'center', paddingVertical: 20 }}>{q.data.emptyReason}</Txt>
      ) : (
        <View>
          {rows.map((b, i) => b ? (
            <View key={`${b.pos}-${b.handle}`} accessible accessibilityLabel={`${b.pos}, ${b.handle}${b.me ? ' (you)' : ''}, ${b.label}${b.tier ? `, ${b.lp} LP` : ''}`}
              style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 8, borderRadius: 12, backgroundColor: b.me ? c.selected : 'transparent' }}>
              <Txt size={13} weight="semibold" color="muted" style={{ width: 36 }}>{b.pos.toLocaleString('en-AU')}</Txt>
              {b.tier ? <RankBadge tier={b.tier} size={24} /> : <View style={{ width: 24 }} />}
              <View style={{ flex: 1 }}>
                <Txt size={14} weight="semibold" numberOfLines={1}>{b.handle}</Txt>
                <Txt size={12} color="muted">{b.place}</Txt>
              </View>
              <Txt size={14} weight="bold">{b.tier ? `${b.lp} LP` : 'Placing'}</Txt>
            </View>
          ) : <Txt key={`gap-${i}`} size={14} color="muted" style={{ paddingHorizontal: 8, paddingVertical: 4 }}>…</Txt>)}
        </View>
      )}
    </Card>
  );
}

function Season({ o }: { o: ArenaOverview }) {
  const { c } = useTheme();
  return (
    <Card style={{ gap: 4 }}>
      <CardTitle title={`Season ${o.season.number}`} right={<Txt size={13} color="muted">{o.season.daysLeft} {o.season.daysLeft === 1 ? 'day' : 'days'} left</Txt>} />
      {o.rewards.map((r, i) => (
        <View key={r.tier} accessible accessibilityLabel={`${r.tier}: ${r.reward}, ${r.status}`}
          style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.track }}>
          <RankBadge tier={r.tier as Tier} size={32} locked={r.status === 'Locked'} />
          <View style={{ flex: 1 }}>
            <Txt size={14} weight="semibold">{r.tier}</Txt>
            <Txt size={12} color="muted">{r.reward}</Txt>
          </View>
          <Icon name={r.status === 'Unlocked' ? 'check_circle' : r.status === 'Next' ? 'lock_open' : 'lock'} size={22} color={r.status === 'Unlocked' ? 'success' : 'muted'} />
        </View>
      ))}
    </Card>
  );
}
