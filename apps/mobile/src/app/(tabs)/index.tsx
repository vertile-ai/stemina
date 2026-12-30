// Home, an island place: the look's scene, wordmark and stats, the outlined question, the learner's champion, the Ask Mina
// composer and suggestions, then the next step. Below the fold: Continue, Fix these first, Quests, This week, Mastery.
// Data: GET /api/home (HomeSummary) and GET /api/home/suggestions, as apps/web/src/screens/home/Dashboard.tsx.
import { AREA_ICON, MASTERY, skinCatalog, type HomeSuggestions, type HomeSummary, type QuestClaimResult, type QuestView } from '@app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { api } from '../../auth';
import { useMe } from '../../session';
import { conceptSet, useStartSet } from '../../start-set';
import { font, useTheme } from '../../theme';
import {
  Button, Card, CardTitle, IconButton, Champion, Chevron, ErrorState, Icon, Loading, Pill, Progress, Row, STREAK_ART, Screen, Sym, Title, Txt,
  SKIN_ART, WorldArt, Wordmark, tap, useChampionId, useLargeText, useLift,
} from '../../ui';

const openLesson = (id: string) => router.push({ pathname: '/lesson/[id]', params: { id } });
const askMina = (ask?: string) => router.push(ask ? { pathname: '/mina', params: { ask } } : '/mina');

export default function Home() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['home'], queryFn: () => api<HomeSummary>('/api/home') });
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ['me'] }), qc.invalidateQueries({ queryKey: ['suggestions'] }), q.refetch()]);
  return (
    <Screen scene="home" gap={18} onRefresh={refresh}>
      <TopRow />
      <Ask />
      {q.isPending ? (
        <Loading />
      ) : !q.data ? (
        <ErrorState error={q.error} retry={() => q.refetch()} />
      ) : (
        <>
          {/* A failed refresh keeps the last summary on screen and says so. */}
          {q.error && <ErrorLine error={q.error} />}
          <Next h={q.data} />
          <Continue h={q.data} />
          <Weak h={q.data} />
          <Quests h={q.data} />
          <Week h={q.data} />
          <Mastery h={q.data} />
        </>
      )}
    </Screen>
  );
}

function TopRow() {
  const me = useMe();
  const { c, look } = useTheme();
  const p = me.profile;
  const latest = skinCatalog(me.flags?.christmasSkin).latest;
  const plate = look === 'island' || look === 'christmas';
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, minHeight: 44 }}>
        <View style={plate ? { paddingTop: 12, paddingBottom: 8, paddingHorizontal: 13, borderRadius: 18, backgroundColor: c.surface } : undefined}>
          <Wordmark width={112} />
        </View>
        <View style={{ flexDirection: 'row', gap: 7 }}>
          {p.skin !== latest.id && (
            <Pill label={`New skin: ${latest.name}. Open profile`} onPress={() => router.navigate('/me')}>
              {latest.id === 'christmas' ? <Image source={SKIN_ART.christmas} style={{ width: 36, height: 22, borderRadius: 7 }} /> : <Icon name="palette" size={18} color="brandInk" />}
            </Pill>
          )}
          <Pill label={`Study streak: ${p.streakDays} ${p.streakDays === 1 ? 'day' : 'days'}. Open profile`} onPress={() => router.navigate('/me')}>
            <Image source={STREAK_ART} style={{ width: 17, height: 17 }} />
            <Txt size={14} weight="bold" color="streak">{p.streakDays}</Txt>
          </Pill>
          <Pill label={`Level ${p.level.level}, ${p.level.percent} percent to level ${p.level.level + 1}. Open profile`} onPress={() => router.navigate('/me')}>
            <Icon name="star" size={18} color="brandInk" />
            <Txt size={14} weight="bold">{p.level.level}</Txt>
          </Pill>
        </View>
      </View>
    </View>
  );
}

/** The question, the champion standing in the scene, and the composer that opens Mina with what was typed. */
function Ask() {
  const me = useMe();
  const { c } = useTheme();
  const lift = useLift();
  const id = useChampionId();
  const [text, setText] = useState('');
  const [inputH, setInputH] = useState(0);
  const send = (typed = text) => {
    const ask = typed.trim();
    setText('');
    askMina(ask || undefined);
  };
  // Mina opens its attach menu; anything typed goes along as a draft, unsent.
  const attach = () => {
    const draft = text.trim();
    setText('');
    router.push({ pathname: '/mina', params: draft ? { attach: '1', draft } : { attach: '1' } });
  };
  return (
    <View>
      <Title size={37} hero align="center" style={{ marginTop: 4 }}>What do you want to learn today?</Title>
      <Champion id={id} pose="idle" width={200} height={206} bob style={{ alignSelf: 'center', marginTop: -4, marginBottom: -12, zIndex: 0 }}
        label={`${me.profile.companionName}, your companion`} />
      <View style={[{ backgroundColor: c.surface, borderRadius: 24, paddingTop: 15, paddingHorizontal: 14, paddingBottom: 12, zIndex: 1 }, lift]}>
        <TextInput value={text} onChangeText={setText} placeholder={`Ask ${me.profile.companionName} anything…`} placeholderTextColor={c.muted} multiline maxFontSizeMultiplier={2}
          accessibilityLabel={`Ask ${me.profile.companionName}`} onSubmitEditing={(e) => send(e.nativeEvent.text)}
          onContentSizeChange={(e) => setInputH(e.nativeEvent.contentSize.height)} submitBehavior="blurAndSubmit" returnKeyType="send"
          style={{ fontFamily: font.medium, fontSize: 17, color: c.ink, height: Math.min(120, Math.max(36, inputH)), paddingHorizontal: 4, paddingBottom: 8, paddingTop: 0 }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <IconButton tone="soft" icon="add" label="Attach a photo or file" onPress={attach} />
          {me.profile.courseLabel ? (
            <View accessible accessibilityLabel={me.profile.courseLabel} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 32, paddingHorizontal: 11, borderRadius: 999, backgroundColor: c.track, flexShrink: 1 }}>
              <Icon name="school" size={17} color="ink2" />
              <Txt size={13} weight="bold" color="ink2">{me.profile.courseLabel}</Txt>
            </View>
          ) : null}
          <View style={{ flex: 1 }} />
          {/* Brand only once there is something to send: Start is the screen's one main button. */}
          <IconButton tone={text.trim() ? 'brand' : 'soft'} icon="arrow_upward" label={text.trim() ? 'Send' : `Open ${me.profile.companionName}`} onPress={() => send()} />
        </View>
      </View>
      <Suggestions />
    </View>
  );
}

/** Model-written starters; they load on their own, so Home never waits on the model. Tapping one asks Mina. */
function Suggestions() {
  const { c } = useTheme();
  const s = useQuery({ queryKey: ['suggestions'], queryFn: () => api<HomeSuggestions>('/api/home/suggestions'), staleTime: 10 * 60_000 });
  if (!s.isPending && !s.data?.suggestions.length) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel="Suggestions" style={{ marginHorizontal: -16, marginTop: 14, flexGrow: 0 }}
      contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingBottom: 4 }}>
      {s.isPending
        ? [150, 180, 130].map((w) => <View key={w} accessible={w === 150} accessibilityLabel="Loading suggestions" style={{ width: w, height: 44, borderRadius: 999, backgroundColor: c.track }} />)
        : s.data!.suggestions.map((x) => (
          <Pill key={x.label} label={`Ask: ${x.prompt}`} onPress={() => askMina(x.prompt)} style={{ minHeight: 44, paddingHorizontal: 14, maxWidth: 280 }}>
            <Icon name={x.icon ?? (x.area ? AREA_ICON[x.area] : 'chat')} size={18} color="brandInk" />
            <Sym size={14} weight="semibold" color="ink2" numberOfLines={1} style={{ flexShrink: 1 }}>{x.label}</Sym>
          </Pill>
        ))}
    </ScrollView>
  );
}

function Next({ h }: { h: HomeSummary }) {
  const start = useStartSet();
  const large = useLargeText();
  const n = h.next;
  const practise = () => n && start.mutate(conceptSet(n.conceptId));
  // Progress on this lesson only shows as Continue (the most recent unfinished lesson).
  const resume = !!n && h.continue?.lessonId === n.lessonId;
  return (
    <Card style={{ gap: 12, padding: 14 }}>
      <View style={{ flexDirection: large ? 'column' : 'row', alignItems: large ? 'flex-start' : 'center', gap: 13 }}>
        {n ? <WorldArt area={n.area} size={62} /> : <Icon name="map" size={44} color="brandInk" />}
        <View style={{ flex: large ? undefined : 1, gap: 3 }}>
          <Txt size={13} weight="semibold" color="muted">{n ? `Next step, ${n.courseName}, ${n.minutes} min` : 'Next step'}</Txt>
          {n ? <Sym display size={n.title.length > 40 ? 15 : 17} numberOfLines={large ? undefined : 2} accessibilityRole="header">{n.title}</Sym> : <Txt display size={17} accessibilityRole="header">Pick your first concept on the map</Txt>}
        </View>
      </View>
      {start.error && <ErrorLine error={start.error} />}
      {!n ? (
        <Button title="Open the map" icon="map" onPress={() => router.navigate('/learn')} />
      ) : n.repair ? (
        <View style={{ gap: 2 }}>
          <Button title="Practise this" icon="bolt" busy={start.isPending} onPress={practise} />
          <Button title={resume ? 'Resume the lesson' : 'Read the lesson'} variant="quiet" onPress={() => openLesson(n.lessonId)} />
        </View>
      ) : (
        <View style={{ gap: 2 }}>
          <Button title={resume ? 'Resume' : 'Start'} icon="play_arrow" accessibilityLabel={`${resume ? 'Resume' : 'Start'} lesson, plus ${n.xp} XP`} onPress={() => openLesson(n.lessonId)}
            trailing={<Txt size={14} weight="bold" color="onBrand" style={{ opacity: 0.85 }}>+{n.xp} XP</Txt>} />
          <Button title="Practise instead" variant="quiet" busy={start.isPending} onPress={practise} />
        </View>
      )}
    </Card>
  );
}

function ErrorLine({ error }: { error: unknown }) {
  return (
    <View accessibilityRole="alert" style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
      <Icon name="error" size={18} color="weak" />
      <Txt size={14} weight="semibold" color="weak" style={{ flex: 1 }}>{(error as Error).message}</Txt>
    </View>
  );
}

/** Tappable as a whole, so the card gets the thicker bottom. */
function Continue({ h }: { h: HomeSummary }) {
  const { c } = useTheme();
  const lift = useLift(true);
  const x = h.continue;
  if (!x) return null;
  return (
    <Pressable onPress={() => openLesson(x.lessonId)} onPressIn={tap} accessibilityRole="button" accessibilityLabel={`Resume ${x.title}, ${x.percent} percent read, ${x.minutesLeft} minutes left`}
      style={({ pressed }) => [{ backgroundColor: pressed ? c.inset : c.surface, borderRadius: 20, padding: 16, gap: 12 }, lift]}>
      <CardTitle title="Continue" />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 48, height: 48, borderRadius: 999, backgroundColor: c.selected, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="play_arrow" size={28} color="brandInk" />
        </View>
        <View style={{ flex: 1, gap: 8 }}>
          <Sym size={16} weight="semibold">{x.title}</Sym>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 4 }}>
            <Progress value={x.percent} label="" style={{ flexGrow: 1, minWidth: 120 }} />
            <Txt size={13} color="muted">{x.minutesLeft} min left</Txt>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

function Weak({ h }: { h: HomeSummary }) {
  const start = useStartSet();
  const large = useLargeText();
  return (
    <Card style={{ gap: 4 }}>
      <CardTitle title="Fix these first" right={<Txt size={14} weight="semibold" color="brandInk" accessibilityRole="link" onPress={() => router.navigate('/learn')} style={{ paddingVertical: 8 }}>All</Txt>} />
      {h.weak.map((w, i) => {
        const weak = w.score < MASTERY.WEAK;
        return (
          <Row key={w.conceptId} first={i === 0} onPress={() => start.mutate(conceptSet(w.conceptId))} label={`Practise ${w.name}, mastery ${w.score}${weak ? ', needs work' : ''}`}>
            <Icon name={AREA_ICON[w.area]} size={18} />
            {/* At large text the score goes under the name, so long concept names keep whole words. */}
            <View style={{ flex: 1, flexDirection: large ? 'column' : 'row', alignItems: large ? 'flex-start' : 'center', gap: large ? 2 : 12 }}>
              <Sym size={15} weight="medium" style={{ flex: large ? undefined : 1 }}>{w.name}</Sym>
              <Txt size={15} weight="bold" color={weak ? 'weak' : 'ink'}>{w.score}</Txt>
            </View>
            <Chevron />
          </Row>
        );
      })}
      {!h.weak.length && <Txt size={14} color="ink2">Practise to find your weak spots.</Txt>}
      {start.error && <ErrorLine error={start.error} />}
    </Card>
  );
}

const unit = (q: QuestView) => (q.key === 'week-minutes' ? ' min' : '');

function Quests({ h }: { h: HomeSummary }) {
  const qc = useQueryClient();
  const large = useLargeText();
  const claim = useMutation({
    mutationFn: (key: string) => api<QuestClaimResult>(`/api/quests/${encodeURIComponent(key)}/claim`, { body: {} }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['home'] });
      void qc.invalidateQueries({ queryKey: ['me'] });
    },
  });
  if (!h.quests.length) return null;
  const open = h.quests.filter((q) => q.done && !q.claimed).length;
  const groups: [string, QuestView[]][] = [
    ['Today', h.quests.filter((q) => q.period === 'day')],
    ['This week', h.quests.filter((q) => q.period === 'week')],
  ];
  return (
    <Card style={{ gap: 8 }}>
      <CardTitle title="Quests" right={open > 0 ? <Txt size={14} weight="semibold" color="brandInk">{open} to claim</Txt> : undefined} />
      {groups.filter(([, qs]) => qs.length).map(([label, qs]) => (
        <View key={label} style={{ marginTop: 8 }}>
          <Txt size={12} weight="semibold" color="muted" style={{ marginBottom: 4 }}>{label}</Txt>
          {qs.map((q) => {
            const end = q.claimed ? (
              <Txt size={12} weight="semibold" color="muted">Claimed</Txt>
            ) : q.done ? (
              <Button title={`Claim +${q.xp} XP`} variant="secondary" size="sm" busy={claim.isPending && claim.variables === q.key} disabled={claim.isPending} onPress={() => claim.mutate(q.key)} />
            ) : (
              <Txt size={14} weight="bold" color="brandInk">+{q.xp} XP</Txt>
            );
            return (
              <Row key={q.key}>
                <Icon name={q.done ? 'check_circle' : 'radio_button_unchecked'} size={22} color={q.done ? 'success' : 'muted'} label={q.claimed ? 'Claimed' : q.done ? 'Done' : 'Not done'} />
                <View style={{ flex: 1, gap: 6 }}>
                  <Txt size={14} weight="medium" color={q.claimed ? 'muted' : 'ink'}>{q.label}</Txt>
                  {!q.done && (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Progress value={(q.progress / q.goal) * 100} label={`${q.progress} of ${q.goal}`} style={{ flex: 1, maxWidth: 128 }} />
                      <Txt size={12} color="muted">{q.progress}/{q.goal}{unit(q)}</Txt>
                    </View>
                  )}
                  {large && end}
                </View>
                {!large && end}
              </Row>
            );
          })}
        </View>
      ))}
      {claim.error && <ErrorLine error={claim.error} />}
    </Card>
  );
}

function Week({ h }: { h: HomeSummary }) {
  const { c } = useTheme();
  const large = useLargeText();
  const w = h.week;
  const today = new Date().toLocaleDateString('en-CA');
  const stats = [
    { v: `${Math.floor(w.minutes / 60)}h ${w.minutes % 60}m`, label: 'Learning' },
    { v: String(w.questions), label: 'Questions' },
    { v: `+${w.conceptsUp}`, label: 'Concepts up' },
  ];
  return (
    <Card>
      <CardTitle title="This week" />
      <View style={{ flexDirection: large ? 'column' : 'row', gap: 12 }}>
        {stats.map((s) => (
          <View key={s.label} style={{ flex: large ? undefined : 1, gap: 2 }} accessible accessibilityLabel={`${s.label}: ${s.v}`}>
            <Txt display size={20}>{s.v}</Txt>
            <Txt size={12} color="muted">{s.label}</Txt>
          </View>
        ))}
      </View>
      <View accessible accessibilityRole="image" accessibilityLabel={`Minutes learned per day: ${w.days.map((d) => d.minutes).join(', ')}`} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: 68, marginTop: 4 }}>
        {w.days.map((d, i) => (
          <View key={d.day} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
            <View style={{ width: '100%', maxWidth: 24, borderRadius: 4, height: Math.max(4, Math.min(44, d.minutes)), backgroundColor: d.day === today ? c.brand : d.minutes ? c.lineStrong : c.track }} />
            <Txt size={12} weight={d.day === today ? 'bold' : 'regular'} color={d.day === today ? 'ink' : 'muted'}>{'MTWTFSS'[i]}</Txt>
          </View>
        ))}
      </View>
    </Card>
  );
}

function Mastery({ h }: { h: HomeSummary }) {
  return (
    <Card style={{ gap: 4 }}>
      <CardTitle title="Mastery" right={<Txt size={14} weight="semibold" color="brandInk" accessibilityRole="link" onPress={() => router.navigate('/learn')} style={{ paddingVertical: 8 }}>Map</Txt>} />
      {[...h.courses].sort((a, b) => (b.score ?? -1) - (a.score ?? -1)).map((s, i) => (
        <Row key={s.courseId} first={i === 0} onPress={() => router.navigate({ pathname: '/learn', params: { course: s.courseId } })} label={`${s.name}, mastery ${s.score ?? 'not started'}`}>
          <Icon name={AREA_ICON[s.area]} size={18} />
          <View style={{ flex: 1, gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Txt size={15} weight="medium" style={{ flex: 1 }}>{s.name}</Txt>
              <Txt size={15} weight="bold" color={s.score == null ? 'muted' : 'ink'}>{s.available ? (s.score ?? 'New') : 'Soon'}</Txt>
            </View>
            <Progress value={s.score ?? 0} label="" />
          </View>
          <Chevron />
        </Row>
      ))}
    </Card>
  );
}
