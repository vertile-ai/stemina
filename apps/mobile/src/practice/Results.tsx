// The end of a set (apps/web Session.tsx Summary), one idea per screen: the companion celebrating with score, marks
// and XP; the streak if this set raised it; a companion this set unlocked; mastery before → after per concept and the
// diagnosis. The last screen holds Practise again / Retry missed / Done.
import { COMPANIONS, DEFAULT_COMPANION_ID, type PracticeHome, type PracticeSessionView, type PracticeSummary } from '@app/shared';
import { RollingNumber } from '@app/ui/native/motion';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Line } from '../content';
import { api } from '../auth';
import { useMe } from '../session';
import { useStartSet } from '../start-set';
import { useTheme } from '../theme';
import { Bar, Button, Card, Champion, ChampionFace, CountUp, Icon, PopIn, StatTile, StepView, StreakHero, Sym, Title, Txt, celebrate, useSteps } from '../ui';
import { Dock, Segments, TopBar, leave } from './chrome';

type Step = 'score' | 'streak' | 'companion' | 'mastery';

export function Results({ view, summary: s, streakBefore: before }: { view: PracticeSessionView; summary: PracticeSummary; streakBefore: number }) {
  const { c } = useTheme();
  const me = useMe();
  const again = useStartSet({ replace: true });
  const retry = useStartSet({ replace: true });
  const wrong = view.answered.filter((a) => !a.correct).map((a) => a.questionId);
  const unlocked = COMPANIONS.find((x) => x.id === s.companionUnlocked);
  const companion = unlocked?.id ?? me.profile.equippedCompanionId ?? DEFAULT_COMPANION_ID;
  const perfect = s.correct === s.total;
  const error = again.error || retry.error;
  // Stamina as Learn shows it (the set's finish refetches it): with none left, both new sets are off and the dock says why.
  const practice = useQuery({ queryKey: ['practice'], queryFn: () => api<PracticeHome>('/api/practice') });
  const out = !!practice.data && practice.data.stamina.left <= 0;
  // Finishing refetches `me`: the streak screen joins once the refetched streak is higher.
  const streak = me.profile.streakDays;
  const list: Step[] = ['score'];
  if (streak > before) list.push('streak');
  if (unlocked) list.push('companion');
  if (s.concepts.length > 0 || s.diagnosis) list.push('mastery');
  // "See results" sat where Continue is: a quick second tap must not skip a screen or start a set and spend stamina.
  const steps = useSteps(list);
  const settled = steps.settled;
  useEffect(celebrate, []);
  // The XP rolls up from zero once its tile has popped in.
  const [xp, setXp] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => setXp(s.xp), 800);
    return () => clearTimeout(timer);
  }, [s.xp]);

  const tiles = [
    { label: 'Correct', tone: 'success', value: `${s.correct}/${s.total}` },
    { label: 'Marks', tone: 'brandInk', value: `${s.marksAwarded}/${s.marksTotal}` },
    { label: 'XP', tone: 'streak', value: null },
  ] as const;

  return (
    // Over the set screen's practice scene (StudyScene in app/set/[id].tsx).
    <View style={{ flex: 1 }}>
      <TopBar closeLabel="Close" onClose={() => leave('/learn')}>
        <Segments total={s.total} done={s.total} current={-1} label="Practice set complete" />
      </TopBar>
      <StepView key={steps.at} style={{ padding: 16, paddingBottom: 32, gap: 24 }}>
        {steps.at === 'score' && (
          <>
            <View style={{ alignItems: 'center', gap: 6 }}>
              <Champion id={companion} pose={perfect ? 'victory' : 'finish'} width={196} height={196} bob />
              <Title size={40} hero align="center">{perfect ? 'Perfect set' : 'Set complete'}</Title>
              <Txt size={14} weight="semibold" color="ink2" style={{ textAlign: 'center' }}>{view.courseName}</Txt>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {tiles.map((t, i) => (
                <PopIn key={t.label} delay={250 + i * 150} style={{ flexGrow: 1, flexBasis: 96 }}>
                  <StatTile label={t.label} tone={t.tone}>
                    {t.value ? (
                      <Txt display size={20} style={{ fontVariant: ['tabular-nums'] }}>{t.value}</Txt>
                    ) : (
                      <RollingNumber value={xp} format={(n) => `+${n}`} display size={20} />
                    )}
                  </StatTile>
                </PopIn>
              ))}
            </View>
          </>
        )}

        {steps.at === 'streak' && <StreakHero from={before} to={streak} />}

        {steps.at === 'companion' && unlocked && (
          <View style={{ alignItems: 'center', gap: 12 }}>
            <PopIn>
              <Champion id={unlocked.id} pose="victory" width={220} height={220} bob />
            </PopIn>
            <Title size={32} hero align="center">{unlocked.name} the {unlocked.species.toLowerCase()} joined you</Title>
            <Card style={{ alignSelf: 'stretch' }}>
              <Txt size={15} color="ink2" style={{ textAlign: 'center' }}>{unlocked.learnPerk}.</Txt>
            </Card>
          </View>
        )}

        {steps.at === 'mastery' && (
          <>
            {s.concepts.length > 0 && (
              <Card style={{ gap: 0 }}>
                <Title size={22} style={{ marginBottom: 4 }}>Concept mastery</Title>
                <Txt size={13} color="muted" style={{ marginBottom: 8 }}>Out of 100</Txt>
                {s.concepts.map((k, i) => {
                  const delta = k.after - (k.before ?? k.after);
                  const tone = delta > 0 ? 'success' : delta < 0 ? 'weak' : 'muted';
                  return (
                    <View key={k.id} style={{ gap: 8, borderTopWidth: 1, borderTopColor: c.track, paddingVertical: 10 }}>
                      <View style={{ minHeight: 32, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
                        {k.before == null ? (
                          <Icon name="star" label="New" size={22} color="brandInk" />
                        ) : (
                          <Icon name={delta > 0 ? 'trending_up' : delta < 0 ? 'trending_down' : 'horizontal_rule'} label={delta > 0 ? 'Up' : delta < 0 ? 'Down' : 'No change'} size={22} color={tone} />
                        )}
                        {/* The score wraps under a long name at large text sizes instead of squeezing it letter by letter. */}
                        <Sym size={15} weight="medium" style={{ flex: 1, minWidth: 160 }}>{k.name}</Sym>
                        <Txt size={15} color="ink2" style={{ fontVariant: ['tabular-nums'] }}>
                          {k.before ?? 'New'} →{' '}
                          <CountUp from={k.before ?? 0} to={k.after} delay={200 + i * 120} haptic={i === 0} size={15} weight="bold" color={tone === 'muted' ? 'ink' : tone} />
                        </Txt>
                      </View>
                      <Bar from={k.before ?? 0} to={k.after} delay={200 + i * 120} tone={tone === 'muted' ? 'brand' : tone} label={`${k.name}, ${k.after} out of 100`} />
                    </View>
                  );
                })}
              </Card>
            )}
            {s.diagnosis && (
              <Card style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
                <ChampionFace id={companion} size={44} />
                <View style={{ flex: 1, paddingTop: 2 }}>
                  <Line text={s.diagnosis} size={15} tone="ink2" />
                </View>
              </Card>
            )}
          </>
        )}
      </StepView>

      <Dock>
        {steps.last ? (
          <View style={{ flex: 1, gap: 8 }}>
            {out ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Icon name="hourglass_empty" size={20} color="muted" />
                <Txt size={14} color="ink2" style={{ flex: 1 }}>Out of stamina until midnight</Txt>
              </View>
            ) : error ? (
              <Txt size={14} color="weak" accessibilityRole="alert">{(error as Error).message}</Txt>
            ) : null}
            <Button
              title="Practise again"
              busy={again.isPending}
              disabled={out || retry.isPending}
              onPress={() =>
                settled() &&
                again.mutate({ courseId: view.courseId, mode: view.mode, conceptId: s.concepts.length === 1 && view.mode === 'concept' ? s.concepts[0].id : undefined })
              }
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {wrong.length > 0 && (
                <Button
                  title={wrong.length === 1 ? 'Retry the one missed' : `Retry ${wrong.length} missed`}
                  variant="secondary"
                  icon="replay"
                  busy={retry.isPending}
                  disabled={out || again.isPending}
                  onPress={() => settled() && retry.mutate({ courseId: view.courseId, mode: 'review', questionIds: wrong })}
                  style={{ flex: 1 }}
                />
              )}
              <Button title="Done" variant="quiet" onPress={() => settled() && leave('/learn')} style={{ flex: wrong.length ? 0 : 1, minWidth: 96 }} />
            </View>
          </View>
        ) : (
          <Button title="Continue" onPress={steps.next} style={{ flex: 1 }} />
        )}
      </Dock>
    </View>
  );
}
