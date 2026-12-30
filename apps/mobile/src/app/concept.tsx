// The concept sheet (a native form sheet over Learn): score and trend, what it covers, recent evidence, and Learn
// and Practise. Data: GET /api/concepts/:id, as the web's ConceptPanel.
import { AREA_ICON, MASTERY, type ConceptDetail, type PracticeHome } from '@app/shared';
import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, View } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '../auth';
import { conceptSet, useStartSet } from '../start-set';
import { areaOf } from '../subject-motion';
import { useTheme } from '../theme';
import { Button, Card, ErrorState, Icon, IconButton, Loading, Note, Sym, Title, Txt, WorldArt, enc, useLargeText } from '../ui';

const isWeak = (s: number | null) => s != null && s < MASTERY.WEAK;

export default function ConceptSheet() {
  const { id, reason } = useLocalSearchParams<{ id: string; reason?: string }>();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const q = useQuery({ queryKey: ['concept', id], queryFn: () => api<ConceptDetail>(`/api/concepts/${enc(id)}`) });
  const start = useStartSet({ dismiss: true });
  const s = q.data;
  const large = useLargeText();
  // Stamina, as Learn shows it: a set costs 1.
  const pq = useQuery({ queryKey: ['practice'], queryFn: () => api<PracticeHome>('/api/practice') });
  const out = !!pq.data && pq.data.stamina.left <= 0;
  // The ScrollView is the screen's first child, as react-native-screens' form sheet needs; the action bar follows it.
  return (
    <>
      <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ padding: 18, paddingTop: 24, gap: 16, paddingBottom: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
          {s && <WorldArt area={s.area} size={52} />}
          <View style={{ flex: 1, gap: 6 }}>
            {s && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Icon name={AREA_ICON[s.area]} size={18} />
                <Sym size={13} weight="semibold" color="muted" style={{ flex: 1 }}>{s.dimension}</Sym>
              </View>
            )}
            {s && <Title size={s.name.length > 48 ? 21 : s.name.length > 28 ? 24 : 28} numberOfLines={large ? undefined : 3}>{s.name}</Title>}
          </View>
          <IconButton tone="soft" icon="close" label="Close" onPress={() => router.back()} />
        </View>
        {q.isPending ? <Loading area={areaOf(id)} /> : q.error ? <ErrorState error={q.error} retry={() => q.refetch()} /> : s && (
          <>
            {!!reason && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, backgroundColor: c.selected }}>
                <Icon name="star" size={16} color="brandInk" />
                <Note size={13} weight="semibold" color="ink" style={{ flexShrink: 1 }} text={`Recommended: ${reason}`} />
              </View>
            )}
            <Card style={{ gap: 14 }}>
            {s.score != null && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
                <View accessible accessibilityLabel={`Mastery ${s.score} of 100${isWeak(s.score) ? ', needs work' : ''}`}>
                  <Title size={46} color={isWeak(s.score) ? 'weak' : 'ink'} header={false}>{s.score}</Title>
                  <Txt size={12} color="muted">{isWeak(s.score) ? 'Needs work' : 'Mastery'}</Txt>
                </View>
                {s.history.length > 1 && <Sparkline history={s.history} weak={isWeak(s.score)} />}
              </View>
            )}
            {/* Summary and about can hold TeX: Note keeps their words, as Home's reasons do. */}
            {s.score != null && !!s.summary && <Note size={15} color="ink2" text={s.summary} />}
            {!!s.about && <Note size={15} color="ink2" text={s.about} />}
            {s.minutes != null && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Icon name="schedule" size={16} />
                <Txt size={13} color="muted">{s.minutes} min lesson</Txt>
              </View>
            )}
            </Card>
            {s.evidence.length > 0 && (
              <Card style={{ gap: 0, paddingVertical: 6 }}>
                {s.evidence.map((e, i) => (
                  <View key={i} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.track }}>
                    <Txt size={13} color="muted" style={{ width: 52 }}>{new Date(e.date).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })}</Txt>
                    <Note size={14} style={{ flex: 1 }} numberOfLines={1} text={e.source} />
                    <Txt size={14} weight="bold" color={e.delta > 0 ? 'success' : e.delta < 0 ? 'weak' : 'muted'}>{e.delta > 0 ? `+${e.delta}` : e.delta < 0 ? `−${-e.delta}` : '0'}</Txt>
                  </View>
                ))}
              </Card>
            )}
          </>
        )}
      </ScrollView>
      {s && (
        // The action bar: why Practise is off, or why it failed, shows here next to it (not at the end of the scroll).
        <View style={{ backgroundColor: c.surface, gap: 10, paddingHorizontal: 18, paddingTop: 14, paddingBottom: Math.max(insets.bottom, 16) }}>
          {(out || !!start.error) && (
            <View accessibilityRole="alert" style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <Icon name={out ? 'bolt' : 'error'} size={18} color={out ? 'muted' : 'weak'} />
              <Txt size={14} weight="semibold" color={out ? 'ink2' : 'weak'} style={{ flex: 1 }}>{out ? 'Out of stamina until midnight' : (start.error as Error).message}</Txt>
            </View>
          )}
          <View style={{ flexDirection: large ? 'column' : 'row', gap: 12 }}>
            {s.lessonId ? (
              <Button style={large ? undefined : { flex: 1 }} title={s.score == null ? 'Learn' : 'Re-learn'} icon="menu_book"
                onPress={() => { router.back(); router.push({ pathname: '/lesson/[id]', params: { id: s.lessonId! } }); }} />
            ) : (
              <Button style={large ? undefined : { flex: 1 }} title="Lesson soon" disabled onPress={() => {}} />
            )}
            <Button style={large ? undefined : { flex: 1 }} title="Practise" icon="bolt" variant="secondary" busy={start.isPending} disabled={out}
              accessibilityLabel={out ? 'Practise, out of stamina until midnight' : undefined} onPress={() => start.mutate(conceptSet(s.id))} />
          </View>
        </View>
      )}
    </>
  );
}

function Sparkline({ history, weak }: { history: number[]; weak: boolean }) {
  const { c } = useTheme();
  if (history.length < 2) return null;
  const trend = history.at(-1)! - history[0];
  const points = history.map((v, i) => `${(2 + (i * 146) / (history.length - 1)).toFixed(1)},${(46 - (v / 100) * 44).toFixed(1)}`).join(' ');
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`Trend: ${trend > 0 ? 'up' : trend < 0 ? 'down' : 'flat'} ${Math.abs(trend)} over the last ${history.length} results`} style={{ flex: 1, alignItems: 'flex-end' }}>
      <Svg viewBox="0 0 150 48" width={150} height={48}>
        <Polyline points={points} fill="none" stroke={weak ? c.weak : c.ink} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </View>
  );
}
