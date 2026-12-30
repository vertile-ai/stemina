// A text lesson, full screen (apps/web screens/learn/Lesson.tsx): one section at a time in the content webview,
// a docked bar with Back and Next / Finish. PUT …/progress on every move and when the app leaves the foreground
// (study minutes, as the web does on visibility changes); POST …/check for in-lesson checks; POST …/complete at the end.
import { DEFAULT_COMPANION_NAME, type LessonCheckResult, type LessonCompleteResult, type LessonSection, type LessonView } from '@app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, ScrollView, type ScrollViewInstance, View } from 'react-native';
import { api } from '../../auth';
import { Content, type DocData } from '../../content';
import { Dock, Segments, StudyScene, TopBar, leave } from '../../practice/chrome';
import { useMe } from '../../session';
import { conceptSet, useStartSet } from '../../start-set';
import { areaOf } from '../../subject-motion';
import { useTheme } from '../../theme';
import {
  Button, Card, Champion, ChampionFace, CountUp, ErrorState, IconButton, Icon, Loading, PopIn, StatTile, StepView, StreakHero, Sym, Title, Txt, celebrate, enc,
  useChampionId, useSteps,
} from '../../ui';

const SECTION_ICON: Record<LessonSection['kind'], string> = { text: 'menu_book', example: 'edit_note', check: 'quiz', summary: 'checklist' };
const KIND_LABEL: Record<LessonSection['kind'], string> = { text: 'Explanation', example: 'Worked example', check: 'Quick check', summary: 'Summary' };

const KIND_PREFIX = /^(?:worked example|quick check|check)\s*:\s*/i;
const KIND_ONLY = /^(?:worked example|quick check|check|summary|explanation)$/i;

/** The hero title without a "Worked example: " prefix, and one card label: the kind, or the lesson title for a text
 *  section and for a title that is only the kind. */
function sectionHeader(section: LessonSection, lessonTitle: string) {
  const t = section.title.trim();
  const bare = t.replace(KIND_PREFIX, '');
  return {
    title: bare.charAt(0).toUpperCase() + bare.slice(1),
    label: section.kind === 'text' || KIND_ONLY.test(t) ? lessonTitle : KIND_LABEL[section.kind],
  };
}

const HERO_SIZES = [33, 28, 24];

/** At most two lines where it can: a longer title steps down a size instead of growing a third tall line. */
function HeroTitle({ title, label }: { title: string; label: string }) {
  const [step, setStep] = useState(0);
  return (
    <Title size={HERO_SIZES[step]} hero label={label} onTextLayout={(e) => e.nativeEvent.lines.length > 2 && step < HERO_SIZES.length - 1 && setStep(step + 1)}>
      {title}
    </Title>
  );
}

type CheckState = { choice: number; result?: LessonCheckResult; error?: string };

export default function LessonScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const q = useQuery({ queryKey: ['lesson', id], queryFn: () => api<LessonView>(`/api/lessons/${enc(id)}`) });
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Stack.Screen options={{ headerShown: false }} />
      <StudyScene />
      {q.data ? (
        <Lesson key={id} lesson={q.data} />
      ) : (
        <>
          <TopBar closeLabel="Exit lesson" onClose={() => leave('/learn')}>
            <Segments total={1} done={0} current={-1} label="Lesson progress" />
          </TopBar>
          {q.error ? (
            <View style={{ padding: 16 }}>
              <ErrorState error={q.error} retry={() => q.refetch()} />
            </View>
          ) : (
            <Loading label="Loading lesson" area={areaOf(id)} />
          )}
        </>
      )}
    </View>
  );
}

function Lesson({ lesson }: { lesson: LessonView }) {
  const qc = useQueryClient();
  const me = useMe();
  // The streak on the way in: study minutes saved mid-lesson can already raise it.
  const [streakBefore] = useState(me.profile.streakDays);
  const total = lesson.sections.length;
  const [index, setIndex] = useState(() => (lesson.progress.completed ? 0 : Math.min(lesson.progress.sectionIndex, total - 1)));
  const [checks, setChecks] = useState<Record<number, CheckState>>({});
  const [done, setDone] = useState<LessonCompleteResult | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const section = lesson.sections[index];

  // Study time: counted while the app is in the foreground, sent with each progress save in whole minutes.
  const clock = useRef({ since: Date.now() as number | null, elapsed: 0, index, stopped: false, pending: Promise.resolve() });
  const saveProgress = (sectionIndex: number, final = false) => {
    const k = clock.current;
    const now = Date.now();
    if (k.since !== null) k.elapsed += now - k.since;
    k.since = !final && AppState.currentState === 'active' ? now : null;
    const minutes = final ? Math.round(k.elapsed / 60_000) : Math.floor(k.elapsed / 60_000);
    k.elapsed = final ? 0 : k.elapsed - minutes * 60_000;
    k.index = sectionIndex;
    const body = { sectionIndex, percent: lesson.progress.completed ? 100 : Math.min(99, Math.round(((sectionIndex + 1) / total) * 100)), minutes };
    // The cached lesson follows every save: reopening it must start here, and its unmount must not save an older place.
    // A refetch still in flight would put the old position back, so drop it first.
    void qc.cancelQueries({ queryKey: ['lesson', lesson.id] });
    qc.setQueryData<LessonView>(['lesson', lesson.id], (l) => (l ? { ...l, progress: { ...l.progress, sectionIndex, percent: body.percent } } : l));
    k.pending = k.pending.catch(() => {}).then(() => api(`/api/lessons/${enc(lesson.id)}/progress`, { method: 'PUT', body }).then(() => {}));
    // Home and Learn show the percent and "Resume": refetch them only once the server has it.
    void k.pending.then(() => {
      for (const key of [['home'], ['map']]) void qc.invalidateQueries({ queryKey: key });
    }, () => {});
    return k.pending;
  };
  useEffect(() => {
    const k = clock.current;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        if (!k.stopped && k.since === null) k.since = Date.now();
      } else if (s === 'background' && !k.stopped && (k.since !== null || k.elapsed > 0)) {
        void saveProgress(k.index, true).catch(() => {});
      }
    });
    // A long sitting is saved every 25 minutes, as on the web.
    const timer = setInterval(() => {
      if (k.since !== null && k.elapsed + Date.now() - k.since >= 25 * 60_000) void saveProgress(k.index).catch(() => {});
    }, 60_000);
    return () => {
      sub.remove();
      clearInterval(timer);
      if (!k.stopped && (k.since !== null || k.elapsed > 0)) void saveProgress(k.index, true).catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const go = (i: number) => {
    if (i < 0 || i >= total || i === index) return;
    void saveProgress(i).catch(() => {});
    setIndex(i);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };

  const check = useMutation({
    mutationFn: (b: { sectionIndex: number; choice: number }) => api<LessonCheckResult>(`/api/lessons/${enc(lesson.id)}/check`, { body: b }),
    onSuccess: (result, b) => {
      setChecks((s) => ({ ...s, [b.sectionIndex]: { choice: b.choice, result } }));
      if (result.mastery) for (const k of [['map'], ['concept', lesson.conceptId], ['home']]) void qc.invalidateQueries({ queryKey: k });
    },
    onError: (e, b) => setChecks((s) => ({ ...s, [b.sectionIndex]: { choice: b.choice, error: (e as Error).message || 'Could not check that answer. Try again.' } })),
  });
  const answer = (choice: number) => {
    if (checks[index]?.result || check.isPending) return;
    setChecks((s) => ({ ...s, [index]: { choice } }));
    check.mutate({ sectionIndex: index, choice });
  };

  const complete = useMutation({
    mutationFn: async () => {
      clock.current.stopped = true;
      await saveProgress(clock.current.index, true);
      return api<LessonCompleteResult>(`/api/lessons/${enc(lesson.id)}/complete`, { body: {} });
    },
    onSuccess: (r) => {
      setDone(r);
      for (const k of [['home'], ['me'], ['map'], ['lesson', lesson.id]]) void qc.invalidateQueries({ queryKey: k });
    },
    onError: () => {
      clock.current.stopped = false;
      if (AppState.currentState === 'active') clock.current.since = Date.now();
    },
  });

  const state = checks[index];
  const doc = useMemo<DocData>(
    () => ({
      kind: 'section',
      section,
      check: state ? { choice: state.choice, answer: state.result?.answer, correct: state.result?.correct, pending: !state.result && !state.error } : undefined,
    }),
    [section, state],
  );

  const exit = () => leave('/learn');
  const champion = useChampionId();
  const name = me.profile.companionName || DEFAULT_COMPANION_NAME;
  if (done) return <Finished lesson={lesson} result={done} streakBefore={streakBefore} onClose={exit} />;

  const last = index === total - 1;
  const head = sectionHeader(section, lesson.title);
  return (
    <>
      <TopBar closeLabel="Exit lesson" onClose={exit}>
        <Segments total={total} done={index + 1} current={-1} label={`Section ${index + 1} of ${total}`} />
      </TopBar>
      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 32 }}>
        {/* The section title on the scene, the champion beside it standing on the card (gen.py lesson()). */}
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4, minHeight: 124, marginBottom: -8 }}>
          <View style={{ flex: 1, paddingLeft: 4, paddingBottom: 22 }}>
            <HeroTitle key={index} title={head.title} label={section.title} />
          </View>
          <Champion id={champion} pose="ready" width={118} height={124} />
        </View>
        <Card hero style={{ gap: 14, paddingHorizontal: 17 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Icon name={SECTION_ICON[section.kind]} size={18} color="brandInk" />
            <Sym size={13} weight="semibold" color="brandInk" style={{ flexShrink: 1 }}>{head.label}</Sym>
          </View>
          {/* One webview for the whole lesson: a new section is new props, not a new page. */}
          <Content doc={doc} onPick={answer} minHeight={200} area={lesson.area} />
          {state?.error ? <Txt size={14} color="weak" accessibilityRole="alert">{state.error}</Txt> : null}
          {state?.result?.mastery ? (
            <Txt size={14} color="muted">
              Concept mastery {state.result.mastery.before ?? 'new'} → <Txt size={14} weight="bold">{state.result.mastery.after}</Txt>
            </Txt>
          ) : null}
          {complete.error ? <Txt size={14} color="weak" accessibilityRole="alert">Could not save: {(complete.error as Error).message}</Txt> : null}
        </Card>
      </ScrollView>
      <Dock>
        <IconButton tone="soft" icon="arrow_back" label="Previous section" onPress={() => go(index - 1)} disabled={index === 0} boxSize={54} size={25} />
        <IconButton tone="soft" label={`Ask ${name}`} onPress={() => router.push('/mina')} boxSize={54}>
          <ChampionFace id={champion} size={42} />
        </IconButton>
        <Button
          title={last ? (lesson.progress.completed ? 'Finish again' : `Finish  +${lesson.xp} XP`) : 'Next'}
          trailing={last ? undefined : <Icon name="arrow_forward" size={23} color="onBrand" />}
          onPress={() => (last ? complete.mutate() : go(index + 1))}
          busy={complete.isPending}
          style={{ flex: 1 }}
        />
      </Dock>
    </>
  );
}

function Finished({ lesson, result, streakBefore: before, onClose }: { lesson: LessonView; result: LessonCompleteResult; streakBefore: number; onClose: () => void }) {
  const champion = useChampionId();
  const practise = useStartSet({ replace: true });
  const steps = useSteps(result.streakDays > before ? ['done', 'streak'] : ['done']);
  useEffect(celebrate, []);
  return (
    <>
      <TopBar closeLabel="Close" onClose={onClose}>
        <Segments total={lesson.sections.length} done={lesson.sections.length} current={-1} label="Lesson complete" />
      </TopBar>
      <StepView key={steps.at} style={{ alignItems: 'center', padding: 24 }}>
        {steps.at === 'done' ? (
          <>
            <Champion id={champion} pose="victory" width={210} height={210} bob />
            <Title size={36} hero align="center">Lesson complete</Title>
            {result.xp > 0 ? (
              <PopIn delay={250} style={{ minWidth: 140 }}>
                <StatTile label="XP" tone="streak">
                  <CountUp to={result.xp} delay={450} format={(n) => `+${n}`} display size={26} />
                </StatTile>
              </PopIn>
            ) : (
              <Txt size={14} color="ink2" style={{ textAlign: 'center' }}>Already completed</Txt>
            )}
          </>
        ) : (
          <StreakHero from={before} to={result.streakDays} />
        )}
        {steps.last && practise.error ? <Txt size={14} color="weak" accessibilityRole="alert">{(practise.error as Error).message}</Txt> : null}
      </StepView>
      <Dock>
        {steps.last ? (
          <View style={{ flex: 1, gap: 8 }}>
            <Button title="Practise this" icon="quiz" busy={practise.isPending} onPress={() => steps.settled() && practise.mutate(conceptSet(lesson.conceptId))} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {lesson.nextLessonId && (
                <Button
                  title="Next lesson"
                  variant="secondary"
                  icon="arrow_forward"
                  onPress={() => steps.settled() && router.replace({ pathname: '/lesson/[id]', params: { id: lesson.nextLessonId! } })}
                  style={{ flex: 1 }}
                />
              )}
              <Button title="Done" variant="quiet" onPress={() => steps.settled() && onClose()} style={{ flex: lesson.nextLessonId ? 0 : 1, minWidth: 96 }} />
            </View>
          </View>
        ) : (
          <Button title="Continue" onPress={steps.next} style={{ flex: 1 }} />
        )}
      </Dock>
    </>
  );
}
