// Learn, a place: a fixed scene, a header card with the subject and its four orbs, and a winding path per topic (rail on
// island, sand on christmas, a line on dark and light). Every concept is a node showing its mastery; it opens the concept
// sheet (/concept), which offers Learn and Practise. The path is a virtualised list, so long courses stay smooth. Review
// mistakes, Challenge and the weakest concepts sit above the path, recent sets below it, and the fixed bottom panel
// starts the adaptive "Fix weak spots" set. Data: GET /api/practice, /api/practice/mistakes and /api/courses/:id/map.
import { AREA_COURSES, AREA_ICON, MASTERY, type MasteryMap, type MistakesView, type PracticeHome, type StartPracticeInput, type SubjectArea } from '@app/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams, useScrollToTop } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { FlatList, Pressable, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { PULL_REST, PullPage } from '@app/ui/native/motion';
import { api } from '../../auth';
import { useStartSet } from '../../start-set';
import { AREA_PULL } from '../../subject-motion';
import { bannerColor, useTheme, type Look } from '../../theme';
import {
  Button, Card, CardTitle, Champion, Empty, ErrorState, Icon, IconButton, Loading, Progress, Row, Scene, Sym, TAB_BULGE, Title, TopStrip, Txt, WorldArt, enc, tap, usePress, useChampionId, useLargeText,
} from '../../ui';

type Concept = MasteryMap['topics'][number]['concepts'][number];
type Item =
  | { kind: 'topic'; key: string; name: string; score: number | null; started: number; total: number }
  | { kind: 'node'; key: string; c: Concept; i: number; next: number | null; why?: string; current: boolean; area: SubjectArea };

const isWeak = (s: number | null) => s != null && s < MASTERY.WEAK;
const isDone = (s: number | null) => s != null && s >= MASTERY.MASTERED;
/** Node x positions along the path, as fractions of the width (the design's 112, 276, 196, 82, 258 of 390). */
const XS = [0.29, 0.71, 0.5, 0.21, 0.66];

export default function Learn() {
  const params = useLocalSearchParams<{ course?: string }>();
  const [picked, setPicked] = useState<string | null>(null);
  const courseId = picked ?? (AREA_COURSES.some((c) => c.id === params.course) ? params.course! : AREA_COURSES[0].id);
  // A link from Home (?course=) wins over an earlier pick.
  const [lastParam, setLastParam] = useState(params.course);
  if (params.course !== lastParam) { setLastParam(params.course); setPicked(null); }
  const qc = useQueryClient();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const q = useQuery({ queryKey: ['map', courseId], queryFn: () => api<MasteryMap>(`/api/courses/${enc(courseId)}/map`) });
  const pq = useQuery({ queryKey: ['practice'], queryFn: () => api<PracticeHome>('/api/practice') });
  const mq = useQuery({ queryKey: ['practice', 'mistakes'], queryFn: () => api<MistakesView>('/api/practice/mistakes') });
  const start = useStartSet();
  const [headerH, setHeaderH] = useState(120);
  const [panelH, setPanelH] = useState(100);
  const [pulled, setPulled] = useState(false);
  const list = useRef<ComponentRef<typeof FlatList<Item>>>(null);
  const scrollTo = (offset: number, animated: boolean) => list.current?.scrollToOffset({ offset, animated });
  useScrollToTop(useRef({ scrollToTop: () => list.current?.scrollToOffset({ offset: PULL_REST, animated: true }) }));
  const sel = AREA_COURSES.find((x) => x.id === courseId)!;
  const scores = q.data?.subjects;

  const items: Item[] = [];
  if (q.data) {
    const rec = new Map(q.data.recommended.map((r) => [r.conceptId, r.reason]));
    const current = q.data.recommended[0]?.conceptId;
    // Shift the zigzag so the current concept sits in the middle (XS[2]), with its label on one side and the champion
    // on the other, as drawn.
    const at = q.data.topics.flatMap((t) => t.concepts).findIndex((x) => x.id === current);
    let n = at < 0 ? 0 : (((2 - at) % XS.length) + XS.length) % XS.length;
    for (const t of q.data.topics) {
      items.push({ kind: 'topic', key: `t-${t.id}`, name: t.name, score: t.score, started: t.concepts.filter((x) => x.score != null).length, total: t.concepts.length });
      t.concepts.forEach((x, j) => {
        const last = j === t.concepts.length - 1;
        items.push({ kind: 'node', key: x.id, c: x, i: n, next: last ? null : n + 1, why: rec.get(x.id), current: x.id === current, area: q.data.course.area });
        n++;
      });
    }
  }
  // Bring the current concept into view under the header once per subject, when it is further down the path.
  const currentAt = items.findIndex((it) => it.kind === 'node' && it.current);
  const scrolledFor = useRef<string | null>(null);
  useEffect(() => {
    if (currentAt < 3 || scrolledFor.current === courseId) return;
    scrolledFor.current = courseId;
    const t = setTimeout(() => list.current?.scrollToIndex({ index: currentAt, viewPosition: 0.3, animated: false }), 250);
    return () => clearTimeout(t);
  }, [currentAt, courseId]);
  const refresh = () => { setPulled(true); void Promise.all([qc.invalidateQueries({ queryKey: ['map'] }), pq.refetch(), mq.refetch()]).finally(() => setPulled(false)); };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Scene place="learn" />
      <PullPage refreshing={pulled} onRefresh={refresh} look={AREA_PULL[sel.area]} top={headerH + 12} scrollTo={scrollTo} list={({ header, minHeight, ...pull }) => <FlatList
        {...pull}
        ref={list}
        data={items}
        keyExtractor={(it) => it.key}
        renderItem={({ item }) => (item.kind === 'topic' ? <TopicRow t={item} area={sel.area} /> : <NodeRow n={item} />)}
        contentContainerStyle={{ minHeight, paddingTop: headerH + 12, paddingBottom: panelH + TAB_BULGE + 24 }}
        ListHeaderComponent={<>{header}<Above courseId={courseId} pq={pq} mq={mq} map={q} start={start} /></>}
        ListEmptyComponent={q.isPending ? <Loading area={sel.area} /> : q.error ? <View style={{ paddingHorizontal: 16 }}><ErrorState error={q.error} retry={() => void Promise.all([q.refetch(), pq.refetch(), mq.refetch()])} /></View> : q.data && !q.data.conceptsTotal
          ? <View style={{ paddingHorizontal: 16 }}><Empty icon="school" title={`${q.data.course.name} lessons are on the way`}>This subject has no concepts yet.</Empty></View> : undefined}
        ListFooterComponent={pq.data?.recent.length ? <View style={{ paddingHorizontal: 16, paddingTop: 20 }}><Recent home={pq.data} /></View> : undefined}
        onScrollToIndexFailed={(e) => {
          list.current?.scrollToOffset({ offset: e.averageItemLength * e.index, animated: false });
          setTimeout(() => list.current?.scrollToIndex({ index: e.index, viewPosition: 0.3, animated: false }), 200);
        }}
        initialNumToRender={12}
        windowSize={9}
      />} />
      <TopStrip place="learn" />
      <View onLayout={(e) => setHeaderH(e.nativeEvent.layout.height)} style={{ position: 'absolute', top: 0, left: 0, right: 0, paddingTop: insets.top + 6, paddingHorizontal: 12 }}>
        <Card style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 4, paddingVertical: 7, paddingHorizontal: 9 }}>
          <Title size={24} style={{ paddingLeft: 7, flexShrink: 1 }}>{sel.shortName}</Title>
          <View accessibilityLabel="Subject" style={{ flexDirection: 'row' }}>
            {AREA_COURSES.map((s) => {
              const on = s.id === courseId;
              const score = scores?.find((x) => x.courseId === s.id)?.score ?? null;
              return (
                <Pressable key={s.id} onPress={() => setPicked(s.id)} onPressIn={tap} accessibilityRole="button" accessibilityState={{ selected: on }}
                  accessibilityLabel={`${s.shortName}${score != null ? `, mastery ${score}` : ''}`}
                  style={{ width: 50, height: 50, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.selected : 'transparent', }}>
                  <WorldArt area={s.area} size={38} />
                </Pressable>
              );
            })}
          </View>
        </Card>
      </View>
      <View onLayout={(e) => setPanelH(e.nativeEvent.layout.height)} style={{ position: 'absolute', left: 21, right: 21, bottom: TAB_BULGE + 10 }}>
        <WeakPanel home={pq.data} start={start} />
      </View>
    </View>
  );
}

type Start = ReturnType<typeof useStartSet>;

/** Above the path: errors, the weakest concepts, Review mistakes and Challenge, and the subject's mastery. */
function Above({ courseId, pq, mq, map, start }: {
  courseId: string; pq: ReturnType<typeof useQuery<PracticeHome>>; mq: ReturnType<typeof useQuery<MistakesView>>; map: ReturnType<typeof useQuery<MasteryMap>>; start: Start;
}) {
  const large = useLargeText();
  const home = pq.data;
  const out = !!home && home.stamina.left <= 0;
  const course = home?.courses.find((x) => x.id === courseId);
  const m = map.data;
  // A review set falls back to new questions when the subject has no open mistakes, so with none on record (and the
  // list not cut off at its cap) Review mistakes is off. Mistakes the server already counts as resolved still enable it.
  const noMistakes = !!mq.data && mq.data.items.length === mq.data.total && !mq.data.items.some((x) => x.course.id === courseId);
  const busy = (mode: StartPracticeInput['mode']) => start.isPending && start.variables?.mode === mode;
  const [why, setWhy] = useState<string | null>(null);
  return (
    <View style={{ paddingHorizontal: 16, gap: 12, paddingBottom: 12 }}>
      {start.error && (
        <Card style={{ flexDirection: 'row', gap: 8, alignItems: 'center', paddingVertical: 10 }}>
          <Icon name="error" size={20} color="weak" />
          <Txt size={14} weight="semibold" color="weak" accessibilityRole="alert" style={{ flex: 1 }}>{(start.error as Error).message}</Txt>
        </Card>
      )}
      {/* One error card when everything failed (offline): the path's card below retries all of it. */}
      {pq.error && !map.error ? <ErrorState error={pq.error} retry={() => pq.refetch()} /> : null}
      {m && course && (
        <Card style={{ gap: 8, paddingVertical: 10, paddingHorizontal: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Txt display size={24} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ minWidth: 38 }}>{m.score ?? '–'}</Txt>
            <View style={{ flex: 1, gap: 5 }}>
              <Progress value={m.score ?? 0} tone={isWeak(m.score) ? 'weak' : 'brand'} label={m.score == null ? `${m.course.name} not started` : `${m.course.name} mastery ${m.score} of 100`} />
              <Txt size={13} color="muted" numberOfLines={large ? undefined : 1}>{m.conceptsStarted} of {m.conceptsTotal} started</Txt>
            </View>
            {course.questions > 0 && (
              <>
                <Gated icon="history" label={`Review ${course.shortName} mistakes, 1 stamina`} busy={busy('review')}
                  why={out ? 'Out of stamina for today.' : noMistakes ? `No ${course.shortName} mistakes to review yet.` : null}
                  onPress={() => start.mutate({ courseId: course.id, mode: 'review' })} onWhy={setWhy} />
                <Gated icon="local_fire_department" label={`${course.shortName} challenge set, 1 stamina`} busy={busy('challenge')}
                  why={out ? 'Out of stamina for today.' : null}
                  onPress={() => start.mutate({ courseId: course.id, mode: 'challenge' })} onWhy={setWhy} />
              </>
            )}
          </View>
          {why && <Txt size={13} color="muted" accessibilityLiveRegion="polite">{why}</Txt>}
        </Card>
      )}
    </View>
  );
}

/** An icon button that stays tappable when it can't run, so a tap (or the label) says why. */
function Gated({ icon, label, why, busy, onPress, onWhy }: { icon: string; label: string; why: string | null; busy: boolean; onPress: () => void; onWhy: (s: string | null) => void }) {
  return (
    <View style={{ opacity: why || busy ? 0.45 : 1 }}>
      <IconButton tone="soft" icon={icon} label={why ? `${label}. Unavailable: ${why}` : label} disabled={busy}
        onPress={() => { if (why) onWhy(why); else { onWhy(null); onPress(); } }} />
    </View>
  );
}

/** A topic's unit banner: full width, the subject's colour on a darker bottom edge, white name and score. */
function TopicRow({ t, area }: { t: Extract<Item, { kind: 'topic' }>; area: SubjectArea }) {
  const { c } = useTheme();
  const [face, edge] = bannerColor(c, area);
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 18, paddingBottom: 6 }}>
      <View accessible accessibilityRole="header" accessibilityLabel={`${t.name}, ${t.started} of ${t.total} started${t.score != null ? `, mastery ${t.score}` : ''}`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 16, backgroundColor: face, borderBottomWidth: 4, borderBottomColor: edge }}>
        <Sym display size={16} color="onBanner" style={{ flex: 1 }}>{t.name}</Sym>
        <Txt size={14} weight="bold" color="onBanner">{t.score == null ? `0/${t.total}` : `${t.score}%`}</Txt>
      </View>
    </View>
  );
}

const TRACK: Record<Look, { w: number; color: string; dash?: string }[]> = {
  island: [{ w: 26, color: '#1c4982' }, { w: 20, color: '#e8f3fb' }, { w: 20, color: '#7da9cf', dash: '4 12' }, { w: 9, color: '#e8f3fb' }, { w: 3, color: '#ff9d2e' }],
  christmas: [{ w: 25, color: '#c98a3c' }, { w: 19, color: '#ffe3a6' }, { w: 6, color: '#ce223b', dash: '1 17' }],
  dark: [{ w: 20, color: '#2a2b31' }],
  light: [{ w: 20, color: '#deded9' }],
};

function NodeRow({ n }: { n: Extract<Item, { kind: 'node' }> }) {
  const { c, look } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const champ = useChampionId();
  const press = usePress(5);
  const big = fontScale >= 1.35;
  const r0 = n.current ? 88 : 62;
  // Large text: the node sits near the row top and the label fills the row under it.
  const H = big ? Math.round(r0 + 36 + 62 * Math.min(fontScale, 2.4)) : Math.round(118 * Math.max(1, Math.min(fontScale, 1.8)));
  const x = XS[n.i % XS.length] * width;
  const r = n.current ? 88 : 62;
  const s = n.c.score;
  const done = isDone(s);
  const weak = isWeak(s);
  const k = n.current ? 'cur' : done ? 'done' : weak ? 'weak' : 'new';
  const face = { cur: c.brand, done: '#14a06e', weak: '#e5476b', new: c.nodeTop }[k];
  const edge = { cur: c.brandShadow, done: '#0b7a52', weak: '#b32748', new: c.nodeEdge }[k];
  const icon = n.current ? 'play_arrow' : done ? 'check' : weak ? 'bolt' : AREA_ICON[n.area];
  const iconColor = n.current ? 'onBrand' : k === 'new' ? 'muted' : 'onAct';
  const open = () => router.push({ pathname: '/concept', params: { id: n.c.id, reason: n.why ?? '' } });
  const mastery = s == null ? 'Not started' : `${s}% mastery`;
  const label = `${n.c.name}, ${mastery}${weak ? ', needs work' : ''}${n.why ? `, recommended: ${n.why}` : ''}`;
  // The label goes on the side with more room; the current node's champion stands on the other side.
  const roomL = x - r / 2 - 22;
  const roomR = width - (x + r / 2) - 22;
  const right = roomR >= roomL;
  // Large text has no room beside the node, so the label sits under it across the width, and the champion stays out.
  const large = big;
  const labelStyle = large ? { left: 16, right: 16, top: r + 16 }
    : right ? { left: x + r / 2 + 8, maxWidth: Math.min(200, roomR) } : { right: width - x + r / 2 + 8, maxWidth: Math.min(200, roomL) };
  const narrow = !large && Math.min(200, right ? roomR : roomL) < 160;
  const nx = n.next != null ? XS[n.next % XS.length] * width : null;
  const y0 = big ? r / 2 + 6 : H / 2;
  const d = nx != null ? `M${x} ${y0} C${x} ${y0 + H / 2 + 14},${nx} ${y0 + H / 2 - 14},${nx} ${y0 + H}` : null;
  const champLeft = !n.current || large ? null : right ? (roomL >= 100 ? x - r / 2 - 124 : null) : roomR >= 100 ? x + r / 2 + 6 : null;
  return (
    <View style={{ height: H, overflow: 'visible' }}>
      {d && (
        <Svg width={width} height={H * 2} style={{ position: 'absolute', top: 0, left: 0 }} pointerEvents="none">
          {TRACK[look].map((t, i) => <Path key={i} d={d} stroke={t.color} strokeWidth={t.w} strokeDasharray={t.dash} fill="none" />)}
          {(look === 'dark' || look === 'light') && s != null && <Path d={d} stroke={c.pathAccent} strokeWidth={5} fill="none" />}
        </Svg>
      )}
      {champLeft != null && (
        <Champion id={champ} pose="ready" width={124} height={122} flip={right} style={{ position: 'absolute', left: champLeft, top: y0 - 70 }} />
      )}
      {/* The face sinks onto its edge as a button does. */}
      <Pressable onPress={open} onPressIn={press.onPressIn} onPressOut={press.onPressOut} accessibilityRole="button" accessibilityLabel={label}
        style={{ position: 'absolute', left: x - r / 2, top: y0 - r / 2, width: r, height: r + 5 }}>
        <View style={{ position: 'absolute', left: 0, top: 5, width: r, height: r, borderRadius: r / 2, backgroundColor: edge }} />
        <Animated.View style={[{ width: r, height: r, borderRadius: r / 2, backgroundColor: face, alignItems: 'center', justifyContent: 'center' }, press.style]}>
          <Icon name={icon} size={n.current ? 46 : 30} color={iconColor} />
        </Animated.View>
      </Pressable>
      <Pressable onPress={open} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
        style={[{ position: 'absolute', top: y0 - (n.current ? 34 : 24), paddingTop: 6, paddingBottom: 7, paddingHorizontal: narrow ? 9 : 11, borderRadius: 13, borderWidth: 2, borderColor: c.line, backgroundColor: c.surface, gap: 1 }, labelStyle]}>
        {/* The name gets the label's full width (the star moved to the status line), so words wrap instead of being cut. */}
        <Sym size={narrow ? 13 : 14} weight="bold" lineHeight={narrow ? 16 : 17} numberOfLines={large ? 2 : n.current ? 6 : 4}>{n.c.name}</Sym>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Txt size={12.5} weight="bold" color={weak ? 'weak' : done ? 'success' : 'muted'}>{mastery}</Txt>
          {n.why && <Icon name="star" size={15} color="brandInk" />}
        </View>
      </Pressable>
    </View>
  );
}

/** The floating action over the map: the adaptive set over the weakest concepts, with the stamina left. */
function WeakPanel({ home, start }: { home?: PracticeHome; start: Start }) {
  const out = !!home && home.stamina.left <= 0;
  const go = () => home && start.mutate({ courseId: home.weak[0]?.courseId ?? home.courses[0].id, mode: 'adaptive' });
  return (
    <Button title={out ? 'Out of stamina until midnight' : 'Fix weak spots'} icon="bolt" variant="secondary" busy={start.isPending && start.variables?.mode === 'adaptive'} disabled={!home || out || start.isPending} onPress={go}
      trailing={home && !out ? <Txt size={14} weight="bold" color="muted">{home.stamina.left}/{home.stamina.max}</Txt> : undefined}
      accessibilityLabel={out ? 'Out of stamina until midnight' : `Start a weak spots set, 5 questions, 1 stamina${home ? `, ${home.stamina.left} of ${home.stamina.max} left` : ''}`} />
  );
}

function Recent({ home }: { home: PracticeHome }) {
  return (
    <Card style={{ gap: 4 }}>
      <CardTitle title="Recent sets" />
      {home.recent.map((r, i) => (
        <Row key={r.id} first={i === 0} onPress={() => router.push({ pathname: '/set/[id]', params: { id: r.id, area: r.area } })}
          label={`${r.title}, ${r.courseName}, ${r.completedAt ? `${r.correct} of ${r.total} correct, ${r.xp} XP` : 'in progress, resume'}`}>
          <WorldArt area={r.area} size={28} />
          <View style={{ flex: 1, gap: 2 }}>
            <Sym size={14} weight="medium">{r.title}</Sym>
            <Txt size={12} color="muted">{r.courseName} · {r.completedAt ? new Date(r.completedAt).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' }) : 'In progress'}</Txt>
          </View>
          {r.completedAt ? (
            <View style={{ alignItems: 'flex-end' }}>
              <Txt size={14} weight="bold">{r.correct}/{r.total}</Txt>
              <Txt size={12} color="muted">+{r.xp} XP</Txt>
            </View>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
              <Txt size={13} weight="semibold" color="brandInk">Resume</Txt>
              <Icon name="chevron_right" size={18} color="brandInk" />
            </View>
          )}
        </Row>
      ))}
    </Card>
  );
}
