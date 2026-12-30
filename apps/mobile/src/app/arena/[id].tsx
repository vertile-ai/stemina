// A ranked match, full screen (apps/web/src/screens/arena/Match.tsx): match found → 5 live rounds (20 s timer, reveal
// after each answer) → result, or the promoted screen after placements or a won series. The server owns the clock,
// the scoring and the result. Data: GET /api/arena/matches/:id, live over the event stream (src/arena/live.ts) with
// polling while it is closed. POST /next starts a round, POST /answer answers it. Opening a finished match shows its
// result; opening a live one resumes it.
import { DEFAULT_COMPANION_ID, STARTER_IDS, stageOf, type ArenaAnswer, type ArenaOverview, type ArenaScope, type MatchView, type QueueStatus } from '@app/shared';
import { RollingNumber } from '@app/ui/native/motion';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { haptic } from '@app/ui/native';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Image } from 'expo-image';
import { Text as RNText, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, LinearTransition, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMatchStream, useServerClock } from '../../arena/live';
import { BattleButton, FlowTop, RankBadge, openMatch } from '../../arena/parts';
import { ApiError, api } from '../../auth';
import { Content, type DocData } from '../../content';
import { useMe } from '../../session';
import { areaOf } from '../../subject-motion';
import { useTheme, type Look } from '../../theme';
import {
  Bar, BadgeMount, Button, Card, Champion, ChampionFace, CountUp, DuelIcon, ErrorState, Icon, IconButton, Loading, Pill, Podium, PopIn, STREAK_ART, Scene, StepView, Title, Txt, tap,
  useSteps,
} from '../../ui';

const ROUND_S = 20;
const secs = (ms: number) => Math.max(1, Math.round(ms / 1000));
const answerText = (a: ArenaAnswer) => (a.correct ? `correct in ${secs(a.timeMs)} s, +${a.points}` : a.choice == null ? 'out of time, +0' : 'wrong, +0');
// The learner's champion, and the opponent's: the one the API names, else (the web shows none) a starter picked from
// their handle, never the learner's own.
const myChampion = (v: MatchView) => v.companion?.id ?? v.me.companionId ?? DEFAULT_COMPANION_ID;
const theirChampion = (v: MatchView) => {
  if (v.opponent.companionId) return v.opponent.companionId;
  const pool = STARTER_IDS.filter((id) => id !== myChampion(v));
  let h = 0;
  for (const ch of v.opponent.handle) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return pool[h % pool.length];
};
const toArena = () => (router.canGoBack() ? router.back() : router.replace('/arena'));

export default function Match() {
  const { id = '', course } = useLocalSearchParams<{ id: string; course?: string }>();
  const { c } = useTheme();
  const qc = useQueryClient();
  const key = ['arena', 'matches', id];
  const live = useMatchStream(id);
  const q = useQuery({
    queryKey: key,
    queryFn: () => api<MatchView>(`/api/arena/matches/${id}`),
    refetchInterval: (query) => (live || (query.state.data?.status === 'finished' && !query.state.data.waitingForOpponent) ? false : 2000),
  });
  const v = q.data;
  const hasResult = !!v?.result;
  useEffect(() => {
    if (!hasResult) return;
    // The overview (still mounted under this screen) refetches now; ['arena'] alone, not this match's own key.
    void qc.invalidateQueries({ queryKey: ['arena'], exact: true });
    for (const k of [['me'], ['home'], ['practice']]) void qc.invalidateQueries({ queryKey: k });
    qc.removeQueries({ queryKey: ['arena', 'leaderboard'] });
  }, [hasResult, qc]);

  const [seeResult, setSeeResult] = useState(false);
  // A match that was already over when opened goes straight to its result.
  const sawLive = useRef(false);
  if (v && v.status !== 'finished') sawLive.current = true;

  const wrap = (body: React.ReactNode) => <View style={{ flex: 1, backgroundColor: c.bg }}>{body}</View>;
  if (q.isPending) return wrap(<Loading area={areaOf(course)} />);
  if (q.error || !v) return wrap(<><FlowTop onClose={toArena} /><View style={{ padding: 16 }}><ErrorState error={q.error} retry={() => q.refetch()} /></View></>);
  const set = (next: MatchView) => qc.setQueryData(key, next);

  if (v.result && (seeResult || !sawLive.current)) return wrap(<Result v={v} />);
  if (!v.question && !v.reveal && v.status === 'finished') return wrap(v.result ? <Result v={v} /> : <Loading area={areaOf(v.courseId)} />);
  // Match found and the rounds are one screen, so the question webview mounts once (warm during Match found) and
  // only its doc changes per round.
  return wrap(<Round v={v} onView={set} onResult={() => setSeeResult(true)} />);
}

// ---------------------------------------------------------------------------------------------------------------

/** The two champions on the match scene with the VS badge between them (gen.py match()), the opponent flipped to
 *  face the learner with a small rank emblem at their feet. Dark and light put both on a stage. */
function Stage({ v, big }: { v: MatchView; big: boolean }) {
  const { look } = useTheme();
  const reduced = useReducedMotion();
  const { width } = useWindowDimensions();
  const classic = look === 'dark' || look === 'light';
  const pad = classic ? 16 : 24;
  // Before round 1 the stage is the hero: champions, podiums and VS up to 1.6x (as large as two podiums fit across),
  // centred in the free height. Going into round 1 it shrinks back over 240 ms (at once with reduced motion).
  const hero = Math.min(1.6, (width - 2 * pad) / (2 * 136 + 12));
  const k = useSharedValue(big ? hero : 1);
  useEffect(() => {
    k.value = reduced ? (big ? hero : 1) : withTiming(big ? hero : 1, { duration: 240 });
  }, [big, reduced, k, hero]);
  const left = useAnimatedStyle(() => ({ transform: [{ scale: k.value }] }));
  const vs = useAnimatedStyle(() => ({ bottom: 58 * k.value, transform: [{ scale: k.value }] }));
  const pose = (flip: boolean) => {
    if (look !== 'christmas') return flip ? 'idle' : 'ready';
    if (v.question) return 'action';
    const answer = flip ? v.reveal?.theirs : v.reveal?.mine;
    return answer ? (answer.correct ? 'victory' : 'think') : 'ready';
  };
  const fighter = (id: string, flip: boolean) => (
    <Animated.View style={[{ width: 130, height: 150, justifyContent: 'flex-end', alignItems: 'center', transformOrigin: flip ? 'right bottom' : 'left bottom' }, left]}>
      {classic && <View style={{ position: 'absolute', left: -3, bottom: -22 }}><Podium width={136} /></View>}
      <Champion id={id} pose={pose(flip)} width={130} height={150} flip={flip} />
      {flip && <View style={{ position: 'absolute', right: -6, bottom: -4 }}><RankBadge tier={v.opponent.tier} size={34} /></View>}
    </Animated.View>
  );
  return (
    <Animated.View layout={reduced ? undefined : LinearTransition.duration(240)} style={big ? { flex: 1, justifyContent: classic ? 'center' : 'flex-end', paddingBottom: classic ? 0 : 14 } : { height: 176 }}
      accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {/* The round-size rig; scaled up it grows upwards, so the top padding keeps it centred. */}
      <View style={{ height: 176 + (big ? 150 * (hero - 1) : 0), flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingHorizontal: pad, paddingBottom: classic ? 26 : 10 }}>
      {fighter(myChampion(v), false)}
      <Animated.View style={[{ position: 'absolute', left: 0, right: 0, alignItems: 'center', transformOrigin: 'center bottom' }, vs]}>
        <View style={{ width: 64, height: 58, alignItems: 'center', justifyContent: 'center', backgroundColor: '#ffe765', borderRadius: 18, borderWidth: 3, borderColor: '#102b59', borderBottomWidth: 8, transform: [{ rotate: '-8deg' }] }}>
          <Title size={33} fill="#102b59" header={false}>VS</Title>
        </View>
      </Animated.View>
      {fighter(theirChampion(v), true)}
      </View>
    </Animated.View>
  );
}

/** The sheet under the stage that holds scores, question and answers. */
function Panel({ children, fit }: { children: React.ReactNode; fit?: boolean }) {
  const { c } = useTheme();
  const reduced = useReducedMotion();
  return (
    // fit: only as tall as its content (Match found); otherwise the rest of the screen.
    <Animated.View layout={reduced ? undefined : LinearTransition.duration(240)} style={{ flex: fit ? undefined : 1, backgroundColor: c.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden' }}>
      {children}
    </Animated.View>
  );
}

function Found({ v, onStarted }: { v: MatchView; onStarted: (v: MatchView) => void }) {
  const insets = useSafeAreaInsets();
  const now = useServerClock(v.serverNow, 500);
  const start = useMutation({ mutationFn: () => api<MatchView>(`/api/arena/matches/${v.id}/next`, { method: 'POST' }), onSuccess: onStarted });
  const auto = v.autoStartAt ? Math.max(0, Math.ceil((new Date(v.autoStartAt).getTime() - now) / 1000)) : null;
  // At large text the badge goes above the name, so a handle is not broken mid-word.
  const stack = useWindowDimensions().fontScale > 1.3;
  return (
    <View>
      <View style={{ padding: 16, paddingTop: 18, gap: 14 }}>
        <Txt size={13} weight="bold" color="brandInk" style={{ textAlign: 'center', letterSpacing: 1 }}>{(v.stageLabel ?? 'Match found').toUpperCase()}</Txt>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1, flexDirection: stack ? 'column' : 'row', alignItems: stack ? 'flex-start' : 'center', gap: 8 }}>
            <RankBadge tier={v.me.tier} size={56} />
            <View style={{ flex: stack ? 0 : 1, alignSelf: 'stretch' }}>
              <Txt size={13} weight="bold" color="ink2">You, {v.me.handle}</Txt>
              <Title size={24} header={false}>{v.me.rank}</Title>
            </View>
          </View>
          <View style={{ flex: 1, flexDirection: stack ? 'column' : 'row-reverse', alignItems: stack ? 'flex-end' : 'center', gap: 8 }}>
            <RankBadge tier={v.opponent.tier} size={56} />
            <View style={{ flex: stack ? 0 : 1, alignSelf: 'stretch', alignItems: 'flex-end' }}>
              <Txt size={13} weight="bold" color="ink2" style={{ textAlign: 'right' }}>{v.opponent.handle}{v.opponent.ghost ? ', ghost' : ''}</Txt>
              <Title size={24} align="right" header={false}>{v.opponent.rank}</Title>
            </View>
          </View>
        </View>
        <Txt size={14} color="ink2" style={{ textAlign: 'center' }}>{v.courseName}, {v.scopeLabel}</Txt>
        {v.opponent.ghost && (
          <Txt size={13} color="muted" style={{ textAlign: 'center' }}>
            {v.opponent.handle} isn’t online right now, so you’re playing their ghost: the same five questions, answered at their level.
          </Txt>
        )}
      </View>
      <View style={{ padding: 16, paddingTop: 0, paddingBottom: insets.bottom + 12, gap: 8 }}>
        <BattleButton title={auto != null ? `Start · ${auto} s` : 'Start'} icon="play_arrow" busy={start.isPending} onPress={() => start.mutate()} />
        {start.error && <Txt size={13} weight="semibold" color="weak" accessibilityRole="alert" style={{ textAlign: 'center' }}>{(start.error as Error).message}</Txt>}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------------------------------------------

function Round({ v, onView, onResult }: { v: MatchView; onView: (v: MatchView) => void; onResult: () => void }) {
  const { c, look } = useTheme();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const now = useServerClock(v.serverNow, 200);
  const q = v.question;
  const rv = v.reveal && !q ? v.reveal : null;
  const roundNo = q ? q.round : (rv?.round ?? Math.min(v.round, 5));
  const [picked, setPicked] = useState<{ round: number; choice: number | null } | null>(null);
  const timedOut = useRef(0);

  const answer = useMutation({
    mutationFn: (body: { round: number; choice: number | null; timeMs: number }) => api<MatchView>(`/api/arena/matches/${v.id}/answer`, { body }),
    onSuccess: onView,
    onError: (e) => {
      if (e instanceof ApiError && e.status === 409) void qc.invalidateQueries({ queryKey: ['arena', 'matches', v.id] });
    },
  });
  const next = useMutation({ mutationFn: () => api<MatchView>(`/api/arena/matches/${v.id}/next`, { method: 'POST' }), onSuccess: onView });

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
  // Right or wrong, felt once per revealed round.
  const felt = useRef(0);
  useEffect(() => {
    if (!rv || felt.current === rv.round) return;
    felt.current = rv.round;
    haptic(rv.mine.correct ? 'success' : 'error');
  }, [rv]);

  // The result bar covers the lower options: bring all four into view, so the right answer is never hidden under it.
  const body = useRef<ComponentRef<typeof ScrollView>>(null);
  const revealed = rv?.round;
  useEffect(() => {
    if (!revealed) return body.current?.scrollTo({ y: 0, animated: false });
    const t = setTimeout(() => body.current?.scrollToEnd({ animated: true }), 120);
    return () => clearTimeout(t);
  }, [revealed]);

  const left = q ? Math.max(0, Math.ceil(remainingMs / 1000)) : rv ? Math.max(0, Math.round(ROUND_S - rv.mine.timeMs / 1000)) : 0;
  const stem = q?.stem ?? rv?.stem ?? '';
  const tag = q?.tag ?? rv?.tag ?? '';
  const options = q?.options ?? rv?.options ?? [];
  const mine = q ? (picked?.round === q.round ? picked.choice : null) : (rv?.mine.choice ?? null);
  const low = left < 6;
  const found = !q && !rv;
  const off = !q || picked?.round === q.round;

  // One question document for the whole match. Before round 1 it is a tiny warm-up doc (KaTeX loaded, page laid out);
  // a new round's doc stays hidden until the page reports that doc laid out, so the last question never flashes.
  const docKey = found ? 'warm' : `round-${roundNo}`;
  const [readyKey, setReadyKey] = useState('');
  const doc = useMemo<DocData>(
    () => found
      ? { kind: 'question', key: docKey, stem: '$x$', equation: null, pick: null, marked: null, disabled: true }
      : { kind: 'question', key: docKey, stem, equation: null, tiles: options.map((text) => ({ text })), pick: mine, marked: rv ? { correctIndex: rv.answer } : null, disabled: off },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [docKey, stem, options.join('\u0000'), mine, rv?.answer, off],
  );
  const { height: screenH } = useWindowDimensions();
  const shown = !found && readyKey === docKey;
  // The score bar: your share of the points so far, half and half before any.
  const total = v.me.score + v.opponent.score;
  const share = total ? v.me.score / total : 0.5;

  return (
    <>
      {/* Match found: the stadium reaches down behind the card (about 260pt tall), so the fighters stand on its floor. */}
      <Scene place="match" height={found ? screenH - 226 : undefined} />
      <FlowTop onClose={toArena}>
        {/* The round dots and the clock show once a round runs. */}
        {!found && <>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <View accessible accessibilityLabel={`Round ${roundNo} of 5`}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 14, height: 40, borderRadius: 999, backgroundColor: c.surface }}>
            {[1, 2, 3, 4, 5].map((n) => {
              const a = v.me.answers.find((x) => x.round === n);
              const now_ = !a && n === roundNo && !found;
              return (
                <View key={n} style={{ width: 20, height: 20, borderRadius: 999, alignItems: 'center', justifyContent: 'center',
                  backgroundColor: a ? (a.correct ? c.success : c.weak) : now_ ? c.brand : c.track, borderWidth: now_ ? 3 : 0, borderColor: c.selected }}>
                  {a ? <Icon name={a.correct ? 'check' : 'close'} size={15} color="surface" /> : null}
                </View>
              );
            })}
          </View>
        </View>
        <Pill label={`${left} seconds left`} style={{ height: 44, minWidth: 74, justifyContent: 'center', borderColor: low && q ? c.weak : c.line }}>
          <Icon name="timer" size={21} color={low && q ? 'weak' : 'ink'} />
          <Txt size={17} weight="bold" color={low && q ? 'weak' : 'ink'} accessibilityRole="timer" style={{ fontVariant: ['tabular-nums'] }}>{left}</Txt>
        </Pill>
        </>}
      </FlowTop>

      <Stage v={v} big={found} />

      <Panel fit={found}>
        {/* During Match found the round (and its warm webview) stays mounted behind the Found card. */}
        <View style={found ? StyleSheet.absoluteFill : { flex: 1 }} accessibilityElementsHidden={found} importantForAccessibility={found ? 'no-hide-descendants' : 'auto'}>
          <View style={{ paddingHorizontal: 16, paddingTop: 14, gap: 6 }}>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }} accessible accessibilityLabel={`You, ${v.me.score} points`}>
                <Txt size={13} weight="bold" color="ink2">You</Txt>
                <RollingNumber value={v.me.score} size={23} display />
              </View>
              <View style={{ flex: 1, alignItems: 'flex-end' }} accessible accessibilityLabel={`${v.opponent.handle}${v.opponent.ghost ? ', ghost' : ''}, ${v.opponent.score} points`}>
                <Txt size={13} weight="bold" color="ink2" numberOfLines={1} style={{ textAlign: 'right' }}>{v.opponent.handle}{v.opponent.ghost ? ' (ghost)' : ''}</Txt>
                <RollingNumber value={v.opponent.score} size={23} display />
              </View>
            </View>
            <View style={{ flexDirection: 'row', height: 13, gap: 3, borderRadius: 9, overflow: 'hidden' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <View style={{ flex: share || 0.001, backgroundColor: look === 'island' ? '#268bfc' : c.success }} />
              <View style={{ flex: 1 - share || 0.001, backgroundColor: look === 'christmas' ? '#ce223b' : '#ff7a45' }} />
            </View>
          </View>

          {/* Long questions scroll inside the panel; the stage and scores stay put. */}
          <ScrollView ref={body} style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingTop: 12, gap: 10 }}>
            <Txt size={13} weight="semibold" color="muted">{tag}</Txt>
            <View>
              <View style={{ opacity: shown ? 1 : 0 }}>
                <Content doc={doc} onPick={(i) => (tap(), pick(i))} onReady={setReadyKey} minHeight={300} />
              </View>
              {/* A resumed match opens a fresh webview (about 1.5 s cold); say so instead of showing a blank card. */}
              {!found && !readyKey && <View style={StyleSheet.absoluteFill}><Loading label="Loading question" area={areaOf(v.courseId)} /></View>}
            </View>
            {q && (
              <Txt size={13} color="muted" accessibilityLiveRegion="polite">{v.opponent.answered ? `${v.opponent.handle} has answered.` : `${v.opponent.handle} is still thinking…`}</Txt>
            )}
            {answer.error && !(answer.error instanceof ApiError && answer.error.status === 409) && (
              <Txt size={13} weight="semibold" color="weak" accessibilityRole="alert">{(answer.error as Error).message}</Txt>
            )}
          </ScrollView>

          {rv && (
            <View accessibilityLiveRegion="polite" style={{ borderTopWidth: 1.5, borderTopColor: c.line, backgroundColor: c.surface, padding: 16, paddingBottom: insets.bottom + 12, gap: 10 }}>
              <View style={{ gap: 4 }}>
                <Txt size={14}>You <Txt size={14} weight="semibold" color={rv.mine.correct ? 'success' : 'weak'}>{answerText(rv.mine)}</Txt></Txt>
                <Txt size={14}>{v.opponent.handle} {rv.theirs ? <Txt size={14} weight="semibold" color={rv.theirs.correct ? 'success' : 'weak'}>{answerText(rv.theirs)}</Txt> : <Txt size={14} color="muted">is still thinking…</Txt>}</Txt>
              </View>
              {rv.round < 5 ? (
                <Button title="Next round" icon="arrow_forward" busy={next.isPending} onPress={() => next.mutate()} />
              ) : (
                <Button title={v.result ? 'See result' : `Waiting for ${v.opponent.handle}…`} disabled={!v.result} onPress={onResult} />
              )}
            </View>
          )}
        </View>
        {found && <View style={{ backgroundColor: c.bg }}><Found v={v} onStarted={onView} /></View>}
      </Panel>
    </>
  );
}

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

/** Queue the same subject again; the queue (or the match, when paired at once) takes this screen's place. */
function usePlayAgain(v: MatchView) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<QueueStatus>('/api/arena/queue', { body: { kind: 'ranked', courseId: v.courseId, scope: { kind: 'course', ids: [], label: v.scopeLabel } satisfies ArenaScope } }),
    onSuccess: (s) => {
      qc.setQueryData(['arena', 'queue'], s);
      if (s.matchId) openMatch(s.matchId, true, v.courseId);
      else router.replace('/arena/queue');
    },
  });
}

type Outcome = 'win' | 'loss' | 'draw';

/** Fill, rays and glow of the result backdrop per look (gen.py victory()); a loss is the same scene in grey. */
const BACKDROP: Record<Look, [string, string, string]> = {
  island: ['#1355cc', '#268bfc', '#8fd6ff'],
  christmas: ['#007063', '#12a08e', '#ffe5af'],
  dark: ['#1b1230', '#3a2468', '#ff7a45'],
  light: ['#1b1230', '#3a2468', '#ff7a45'],
};
const GREY: [string, string, string] = ['#2b3346', '#3a4459', '#8d98ad'];
const TROPHY: Record<Look, number> = {
  island: require('../../../../web/public/assets/victory-island.webp'),
  christmas: require('../../../../web/public/assets/victory-christmas.webp'),
  dark: require('../../../../web/public/assets/victory-dark.webp'),
  light: require('../../../../web/public/assets/victory-light.webp'),
};
const CONFETTI = ['#ffbc27', '#ffffff', '#ff5c7a', '#4fd68a'];

/** The full-screen result backdrop: fill, slowly turning rays faded at the edge, a glow, confetti on a win. */
function Backdrop({ outcome }: { outcome: Outcome }) {
  const { look } = useTheme();
  const { width, height } = useWindowDimensions();
  const reduce = useReducedMotion();
  const [fill, ray, glow] = outcome === 'loss' ? GREY : BACKDROP[look];
  const spin = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    spin.value = withRepeat(withTiming(360, { duration: 80_000, easing: Easing.linear }), -1, false);
  }, [reduce, spin]);
  const turning = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value}deg` }] }));
  const R = 500;
  const wedges = Array.from({ length: 16 }, (_, i) => {
    const a0 = (i * 22.5 * Math.PI) / 180;
    const a1 = ((i * 22.5 + 11) * Math.PI) / 180;
    return `M${R} ${R}L${R + R * Math.sin(a0)} ${R - R * Math.cos(a0)}L${R + R * Math.sin(a1)} ${R - R * Math.cos(a1)}Z`;
  });
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { backgroundColor: fill, overflow: 'hidden' }]}>
      <Animated.View style={[{ position: 'absolute', left: width / 2 - R, top: 230 - R, width: 2 * R, height: 2 * R }, turning]}>
        <Svg width={2 * R} height={2 * R}>
          {wedges.map((d, i) => <Path key={i} d={d} fill={ray} />)}
        </Svg>
      </Animated.View>
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="fade" cx={width / 2} cy={230} rx={R * 0.66} ry={R * 0.66} fx={width / 2} fy={230} gradientUnits="userSpaceOnUse">
            <Stop offset="0.3" stopColor={fill} stopOpacity={0} />
            <Stop offset="1" stopColor={fill} stopOpacity={1} />
          </RadialGradient>
          <RadialGradient id="glow" cx={width / 2} cy={270} rx={180} ry={180} fx={width / 2} fy={270} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={glow} stopOpacity={0.67} />
            <Stop offset="0.65" stopColor={glow} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={width} height={height} fill="url(#fade)" />
        <Rect x={0} y={0} width={width} height={height} fill="url(#glow)" />
      </Svg>
      {outcome === 'win' && Array.from({ length: 22 }, (_, i) => (
        <View key={i} style={{ position: 'absolute', left: ((i * 71 + 13) % 380) * (width / 390), top: 60 + ((i * 97) % 150), width: 9 + (i % 3) * 3, height: 9 + (i % 2) * 8,
          borderRadius: 3, backgroundColor: CONFETTI[i % 4], transform: [{ rotate: `${i * 37}deg` }] }} />
      ))}
    </View>
  );
}

/** The result, one idea per screen: the outcome with both scores; each companion the match unlocked; the promoted or
 *  placed screen; then the rank (LP moving from before to after), XP, streak and the rounds, with Play again. */
function Result({ v }: { v: MatchView }) {
  const { look } = useTheme();
  const insets = useSafeAreaInsets();
  const me = useMe();
  const r = v.result!;
  const win = r.outcome === 'win';
  const word = r.outcome === 'draw' ? 'Draw' : win ? 'Victory!' : 'Defeat';
  const after = r.rankAfter ? stageOf(r.rankAfter) : 'normal';
  const again = usePlayAgain(v);
  // The Arena tab's stamina (['arena'], refetched when the result arrived): a match costs 1.
  const overview = useQuery({ queryKey: ['arena'], queryFn: () => api<ArenaOverview>('/api/arena') });
  const out = !!overview.data && overview.data.stamina.left <= 0;
  const felt = useRef(false);
  useEffect(() => {
    if (felt.current) return;
    felt.current = true;
    haptic(win ? 'success' : 'warning');
  }, [win]);
  // Promoted or placed shows the new rank on its own screen, so the last screen leaves the rank card out.
  const promoted = r.kind === 'placed' || r.kind === 'promoted';
  const steps = useSteps(['outcome', ...r.unlocked.map((u) => `companion:${u.id}`), ...(promoted ? ['promoted'] : []), 'rank']);
  if (steps.at === 'promoted') return <Promoted v={v} onContinue={steps.next} />;

  const champion = myChampion(v);
  const pose = win ? (look === 'christmas' ? 'victory' : 'finish') : r.outcome === 'draw' ? 'ready' : 'think';
  // Mid-series, the record as the web's Arena page words it.
  const delta = r.kind === 'promo' && r.rankAfter?.promo ? `Promotion series: ${r.rankAfter.promo.wins} won, ${r.rankAfter.promo.losses} lost` : (DELTA[r.kind] ?? DELTA.lp)(r.delta);
  const deltaTone = r.delta > 0 || win ? 'success' : r.delta < 0 ? 'weak' : 'ink2';
  const lpAfter = r.rankAfter && !r.rankAfter.placement && !r.rankAfter.promo ? r.rankAfter.lp : null;
  // Within one division the bar moves from the LP before the match; otherwise it shows where the learner is now.
  const before = r.rankBefore;
  const lpBefore = r.kind === 'lp' && before && !before.placement && !before.promo ? before.lp : lpAfter;
  const outline = look === 'island' ? '#0b1f4d' : look === 'christmas' ? '#00433d' : '#0e0f12';
  const unlocked = r.unlocked.find((u) => steps.at === `companion:${u.id}`);
  const white = { color: '#fff' };

  return (
    <View style={{ flex: 1 }}>
      <Backdrop outcome={r.outcome} />
      <StepView key={steps.at} style={{ paddingTop: insets.top + 18, paddingHorizontal: 14, paddingBottom: 16, gap: 14, justifyContent: steps.at === 'rank' ? 'flex-start' : 'center' }}>
        {steps.at === 'outcome' && (
          <>
            <View style={{ alignItems: 'center' }}>
              <Txt size={13} weight="bold" style={{ color: '#ffffffcc', textAlign: 'center' }}>Ranked · {v.courseName}</Txt>
              <ResultTitle text={word} outline={outline} />
            </View>
            {/* The trophy and the champion on a win; the champion alone otherwise. */}
            <View style={{ height: 222, marginTop: -6, marginBottom: -26 }}>
              {win && (
                <PopIn delay={150} style={{ position: 'absolute', left: 0, top: 0 }}>
                  <Image source={TROPHY[look]} style={{ width: 214, height: 214 }} contentFit="contain" accessibilityIgnoresInvertColors />
                </PopIn>
              )}
              <View style={{ position: 'absolute', right: win ? -6 : undefined, alignSelf: win ? undefined : 'center', top: 10 }}>
                <Champion id={champion} pose={pose} width={196} height={206} bob={win} />
              </View>
            </View>
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }} accessible accessibilityLabel={`You, ${v.me.score} points`}>
                <ChampionFace id={champion} size={48} />
                <View>
                  <Txt size={13} weight="bold" color="muted">You</Txt>
                  <Title size={28} header={false}>{v.me.score}</Title>
                </View>
              </View>
              <View style={{ flex: 1, flexDirection: 'row-reverse', alignItems: 'center', gap: 9 }} accessible accessibilityLabel={`${v.opponent.handle}, ${v.opponent.score} points`}>
                <ChampionFace id={theirChampion(v)} size={48} />
                <View style={{ alignItems: 'flex-end', flexShrink: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <RankBadge tier={v.opponent.tier} size={18} />
                    <Txt size={13} weight="bold" color="muted" numberOfLines={1} style={{ flexShrink: 1 }}>{v.opponent.handle}</Txt>
                  </View>
                  <Title size={28} header={false}>{v.opponent.score}</Title>
                </View>
              </View>
            </Card>
          </>
        )}

        {unlocked && (
          <View style={{ alignItems: 'center', gap: 8 }}>
            <PopIn>
              <Champion id={unlocked.id} pose="victory" width={230} height={230} bob />
            </PopIn>
            <ResultTitle text={unlocked.name} outline={outline} />
            <Txt size={16} weight="bold" style={{ color: '#ffffffd9', textAlign: 'center' }}>joined your companions</Txt>
          </View>
        )}

        {steps.at === 'rank' && (
          <>
            {!promoted && (
              <PopIn>
                <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 }}>
                  <BadgeMount name={r.rankAfter?.tier ?? null} size={80}>
                    <RankBadge tier={r.rankAfter?.tier ?? null} size={68} />
                  </BadgeMount>
                  <View style={{ flex: 1, gap: 7 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                      <Title size={24} header={false}>{r.rankAfterLabel}</Title>
                      {r.kind === 'lp' ? (
                        <CountUp to={r.delta} delay={300} format={DELTA.lp} haptic={r.delta > 0} display size={13} color={deltaTone} />
                      ) : (
                        <Title size={19} color={deltaTone} header={false}>{delta}</Title>
                      )}
                    </View>
                    {lpAfter != null && (
                      <Bar from={lpBefore ?? lpAfter} to={lpAfter} delay={300} tone={r.delta > 0 ? 'success' : 'brand'} label={`${lpAfter} of 100 LP`} />
                    )}
                    {r.bonus > 0 && v.companion && <Txt size={13} weight="semibold" color="muted">{v.companion.name} bonus +{r.bonus} LP, added after the match</Txt>}
                  </View>
                </Card>
              </PopIn>
            )}

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <PopIn delay={150} style={{ flex: 1 }}>
                <Card style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, minHeight: 56, paddingVertical: 8, borderRadius: 18 }}>
                  <Icon name="star" size={22} color="brandInk" />
                  <CountUp to={r.xp} delay={350} format={(n) => `+${n} XP`} haptic={false} size={16} weight="bold" />
                </Card>
              </PopIn>
              <PopIn delay={250} style={{ flex: 1 }}>
                <Card style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, minHeight: 56, paddingVertical: 8, borderRadius: 18 }}>
                  <Image source={STREAK_ART} style={{ width: 21, height: 21 }} accessibilityIgnoresInvertColors />
                  <Txt size={16} weight="bold" accessibilityLabel={`${me.profile.streakDays} day streak`}>{me.profile.streakDays}</Txt>
                </Card>
              </PopIn>
            </View>

            <Rounds v={v} />
          </>
        )}
      </StepView>
      <View style={{ paddingHorizontal: 14, paddingTop: 10, paddingBottom: insets.bottom + 12, gap: 8 }}>
        {steps.last ? (
          <>
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              <IconButton icon="swords" label="Back to Arena" onPress={() => steps.settled() && toArena()} boxSize={58} size={27}>
                {look === 'christmas' ? <DuelIcon size={32} /> : null}
              </IconButton>
              <BattleButton title={after === 'placement' ? 'Next placement' : after === 'promo' ? 'Play next promotion game' : 'Play again'} icon="replay" busy={again.isPending} disabled={out}
                onPress={() => steps.settled() && again.mutate()} style={{ flex: 1 }} />
            </View>
            {out && <Txt size={13} weight="bold" style={[{ textAlign: 'center' }, white]}>Out of stamina until midnight</Txt>}
            {again.error && <Txt size={13} weight="bold" accessibilityRole="alert" style={[{ textAlign: 'center' }, white]}>{(again.error as Error).message}</Txt>}
          </>
        ) : (
          <Button title="Continue" onPress={steps.next} />
        )}
      </View>
    </View>
  );
}

/** The outcome word: white, with the look's dark outline (gen.py victory()). */
function ResultTitle({ text, outline }: { text: string; outline: string }) {
  const { display, displayScale } = useTheme();
  const px = Math.round(62 * displayScale);
  const style = { fontFamily: display, fontSize: px, lineHeight: Math.round(px * 1.15), textAlign: 'center' as const, letterSpacing: displayScale === 1 ? 0 : -0.03 * px };
  const r = px * 0.09;
  return (
    <View>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
        {Array.from({ length: 16 }, (_, i) => {
          const a = (i / 16) * Math.PI * 2;
          return <RNText key={i} maxFontSizeMultiplier={1.2} style={[style, { position: 'absolute', left: Math.cos(a) * r, right: -Math.cos(a) * r, top: Math.sin(a) * r + px * 0.06, color: outline }]}>{text}</RNText>;
        })}
      </View>
      <RNText accessibilityRole="header" maxFontSizeMultiplier={1.2} style={[style, { color: '#fff' }]}>{text}</RNText>
    </View>
  );
}

function Rounds({ v }: { v: MatchView }) {
  const { c } = useTheme();
  return (
    <Card style={{ gap: 0 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingBottom: 8 }}>
        <Title size={20} style={{ flex: 1 }}>Rounds</Title>
        <Txt size={12} weight="semibold" color="muted" style={{ width: 48, textAlign: 'right' }}>You</Txt>
        <Txt size={12} weight="semibold" color="muted" style={{ width: 56, textAlign: 'right' }} numberOfLines={1}>Them</Txt>
      </View>
      {v.tags.map((t, i) => {
        const m = v.me.answers.find((a) => a.round === i + 1);
        const o = v.opponent.answers.find((a) => a.round === i + 1);
        return (
          <View key={i} accessible accessibilityLabel={`Round ${i + 1}, ${t}: you ${m?.points ?? 0}, ${v.opponent.handle} ${o?.points ?? 0}`}
            style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: c.track }}>
            <Txt size={13} color="muted" style={{ width: 16 }}>{i + 1}</Txt>
            <Txt size={14} style={{ flex: 1 }} numberOfLines={2}>{t.split(', ').slice(1).join(', ') || t}</Txt>
            <Txt size={14} weight="bold" color={m?.correct ? 'success' : 'weak'} style={{ width: 48, textAlign: 'right' }}>+{m?.points ?? 0}</Txt>
            <Txt size={14} color="muted" style={{ width: 56, textAlign: 'right' }}>+{o?.points ?? 0}</Txt>
          </View>
        );
      })}
    </Card>
  );
}

function Promoted({ v, onContinue }: { v: MatchView; onContinue: () => void }) {
  const { look } = useTheme();
  const insets = useSafeAreaInsets();
  const r = v.result!;
  const tier = r.rankAfter?.tier ?? null;
  const body = r.kind === 'placed'
    ? `Your ${v.courseName} rank is set.`
    : `3 shielded games. ${tier} season reward unlocked.`;
  useEffect(() => haptic('success'), []);
  const outline = look === 'island' ? '#0b1f4d' : look === 'christmas' ? '#00433d' : '#0e0f12';
  return (
    <View style={{ flex: 1 }}>
      <Backdrop outcome="win" />
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 }}>
        <BadgeMount name={tier} size={200}>
          <RankBadge tier={tier} size={170} label={r.rankAfterLabel} />
        </BadgeMount>
        <Txt size={14} weight="bold" style={{ color: '#ffffffd9' }}>{r.kind === 'placed' ? 'Placements complete' : 'Promoted'}</Txt>
        <ResultTitle text={r.rankAfterLabel} outline={outline} />
        <Card style={{ alignSelf: 'stretch' }}>
          <Txt size={15} color="ink2" style={{ textAlign: 'center' }}>{body}</Txt>
        </Card>
      </View>
      <View style={{ padding: 16, paddingBottom: insets.bottom + 12 }}>
        <Button title="Continue" onPress={onContinue} />
      </View>
    </View>
  );
}
