// A practice set, full screen: GET /api/practice/sessions/:id, then …/hint, …/answer and …/finish (as apps/web
// screens/practice/Session.tsx). The answered question stays on screen with its result until "Next question".
import type { MarkResult, PracticeSessionView, PracticeSummary, QuestionView, SubjectArea } from '@app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Keyboard, View } from 'react-native';
import { api } from '../../auth';
import { Question, ResultPanel, feedbackDoc } from '../../practice/Question';
import { Results } from '../../practice/Results';
import { useMe } from '../../session';
import { Segments, StudyScene, TopBar, leave } from '../../practice/chrome';
import { areaOf } from '../../subject-motion';
import { useTheme } from '../../theme';
import type { DocData } from '../../content';
import { ErrorState, Loading, enc } from '../../ui';

/** What the hidden result panel holds before the first answer: an empty feedback doc, so its webview starts with the set. */
const WARM: DocData = { kind: 'feedback', key: 'warm', feedback: '', steps: [], notes: [], answer: null, solution: null };

export default function SetScreen() {
  const { id = '', area } = useLocalSearchParams<{ id: string; area?: SubjectArea }>();
  const { c } = useTheme();
  const q = useQuery({ queryKey: ['practice', 'sessions', id], queryFn: () => api<PracticeSessionView>(`/api/practice/sessions/${enc(id)}`) });
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Stack.Screen options={{ headerShown: false, gestureEnabled: true }} />
      <StudyScene />
      {q.data ? (
        <SetFlow key={id} view={q.data} />
      ) : (
        <>
          <TopBar closeLabel="Exit practice" onClose={() => leave('/learn')}>
            <Segments total={1} done={0} current={-1} label="Practice set progress" />
          </TopBar>
          {q.error ? (
            <View style={{ padding: 16 }}>
              <ErrorState error={q.error} retry={() => q.refetch()} />
            </View>
          ) : (
            <Loading label="Loading your set" area={area} />
          )}
        </>
      )}
    </View>
  );
}

type Shown = { question: QuestionView; reason: PracticeSessionView['reason']; hints: string[]; result: MarkResult };

function SetFlow({ view }: { view: PracticeSessionView }) {
  const qc = useQueryClient();
  const key = ['practice', 'sessions', view.id];
  const [shown, setShown] = useState<Shown | null>(null);
  // The streak on the way in: the day's first answer already raises it.
  const [streakBefore] = useState(useMe().profile.streakDays);
  const [summary, setSummary] = useState<PracticeSummary | null>(view.summary);
  // An answer waits here until the result panel's webview has laid out its feedback, then shows with it.
  const [feedback, setFeedback] = useState<{ key: string; doc: DocData; next: Shown | null }>({ key: 'warm', doc: WARM, next: null });
  // The answer whose feedback is being laid out, read by the panel's onReady. The page re-sends 'ready' for the
  // same doc after a text size, theme or rotation change: only the pending answer may show, once, and after Next nothing
  // comes back.
  const pending = useRef<{ key: string; next: Shown } | null>(null);

  const finish = useMutation({
    mutationFn: () => api<PracticeSummary>(`/api/practice/sessions/${enc(view.id)}/finish`, { body: {} }),
    onSuccess: (s) => {
      setSummary(s);
      for (const k of [['home'], ['me'], ['courses'], ['concepts'], ['companions'], ['map'], ['suggestions']]) void qc.invalidateQueries({ queryKey: k });
      void qc.invalidateQueries({ queryKey: ['practice'], exact: true });
      void qc.invalidateQueries({ queryKey: ['practice', 'mistakes'] });
    },
  });

  // Reopened after the last answer: finish on the learner's behalf, so the summary (and the bonus) is never lost.
  const autoFinished = useRef(false);
  useEffect(() => {
    if (!view.question && !view.completed && view.answered.length && !shown && !feedback.next && !autoFinished.current) {
      autoFinished.current = true;
      finish.mutate();
    }
  }, [view.question, view.completed, view.answered.length, shown, feedback.next, finish]);

  if (summary) return <Results view={view} summary={summary} streakBefore={streakBefore} />;

  // While its feedback is being laid out, the answered question stays put even if the refetched view has moved on.
  const held = shown ?? feedback.next;
  const current = held?.question ?? view.question;
  const done = view.answered.length;
  const position = shown ? done : done + 1;
  // Answered questions green or red, the current one in the brand colour (gen.py practice()).
  const tones = view.answered.map((a): 'success' | 'weak' | 'brand' => (a.correct ? 'success' : 'weak'));
  const bar = (right?: ReactNode) => (
    <TopBar closeLabel="Exit practice" onClose={() => leave('/learn')} right={right}>
      <Segments total={view.total} done={done} current={shown ? -1 : done} tones={shown ? tones : [...tones, 'brand']} label={`Question ${Math.min(position, view.total)} of ${view.total}`} />
    </TopBar>
  );
  if (!current)
    return (
      <>
        {bar()}
        {finish.error ? (
          <View style={{ padding: 16 }}>
            <ErrorState error={finish.error} retry={() => finish.mutate()} />
          </View>
        ) : (
          <Loading label="Adding up your set" area={areaOf(view.courseId)} />
        )}
      </>
    );

  return (
    <>
      <Question
        top={bar}
        sessionId={view.id}
        question={current}
        reason={held ? held.reason : view.reason}
        hintsLeft={view.hintsLeft}
        initialHints={held?.hints ?? view.hints}
        result={shown?.result ?? null}
        onAnswered={(result, hints) => {
          Keyboard.dismiss();
          const k = `${current.id}#${view.answered.length}`;
          const next = { question: current, reason: view.reason, hints, result };
          pending.current = { key: k, next };
          setFeedback({ key: k, doc: feedbackDoc(result, k, current.kind), next });
          void qc.invalidateQueries({ queryKey: key });
          for (const k of [['home'], ['practice', 'mistakes'], ['map'], ['suggestions']]) void qc.invalidateQueries({ queryKey: k });
        }}
      />
      <ResultPanel
        result={shown?.result ?? null}
        doc={feedback.doc}
        onReady={(k) => {
          const p = pending.current;
          if (p && k === p.key) {
            pending.current = null;
            setShown(p.next);
            setFeedback((f) => ({ ...f, next: null }));
          }
        }}
        last={position >= view.total}
        finishing={finish.isPending}
        onNext={() => {
          setShown(null);
          if (!view.question) finish.mutate();
        }}
      />
    </>
  );
}
