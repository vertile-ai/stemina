// Queue, full screen (apps/web/src/screens/arena/Queue.tsx, ranked only), on the arena scene with the learner's
// champion. Polls GET /api/arena/queue every second; when the server pairs the learner it opens the match in this
// screen's place. Cancel leaves the queue.
import type { QueueStatus } from '@app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FlowTop, openMatch } from '../../arena/parts';
import { api } from '../../auth';
import { areaOf } from '../../subject-motion';
import { useTheme } from '../../theme';
import { Button, Card, Champion, ErrorState, Loading, Podium, Scene, Title, Txt, useChampionId } from '../../ui';

export default function Queue() {
  const { c, look } = useTheme();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const mine = useChampionId();
  const q = useQuery({ queryKey: ['arena', 'queue'], queryFn: () => api<QueueStatus>('/api/arena/queue'), refetchInterval: 1000 });
  const s = q.data;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/arena'));
  const cancel = useMutation({
    mutationFn: () => api<QueueStatus>('/api/arena/queue', { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['arena'] });
      back();
    },
  });

  useEffect(() => {
    if (s?.matchId) {
      void qc.invalidateQueries({ queryKey: ['arena'], exact: true });
      openMatch(s.matchId, true, s.courseId);
    }
  }, [s?.matchId, s?.courseId, qc]);

  const classic = look === 'dark' || look === 'light';
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Scene place="arena" />
      <FlowTop onClose={() => (s?.queued ? cancel.mutate() : back())} />
      <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 14, gap: 16 }}>
        {q.isPending ? <Loading /> : q.error ? <ErrorState error={q.error} retry={() => q.refetch()} /> : !s!.queued && !s!.matchId ? (
          <Card style={{ alignItems: 'center', gap: 12 }}>
            <Title size={28}>Not in the queue</Title>
            <Txt size={15} color="ink2" style={{ textAlign: 'center' }}>Pick a subject in the Arena to find a match.</Txt>
            <Button title="Back to Arena" onPress={back} style={{ alignSelf: 'stretch' }} />
          </Card>
        ) : (
          <>
            {/* The companion that searches for you (the server picks it), else your champion; on a stage in dark and light. */}
            <View style={{ alignSelf: 'center', width: 206, height: 206, marginBottom: classic ? 14 : -20 }}>
              {classic && <View style={{ position: 'absolute', left: 8, top: 178 }}><Podium width={190} /></View>}
              <Champion id={s!.companion?.id ?? mine} pose={look === 'christmas' ? 'surf' : 'action'} width={206} height={206} bob />
            </View>
            <Card style={{ alignItems: 'center', gap: 10, paddingTop: 18 }}>
              <Loading area={areaOf(s!.courseId)} />
              <Title size={28} align="center" style={{ alignSelf: 'stretch' }}>{s!.matchId ? 'Match found' : s!.title}</Title>
              <Txt size={15} color="ink2" accessibilityLiveRegion="polite" style={{ textAlign: 'center' }}>{s!.line}</Txt>
              {s!.companion ? <Txt size={14} color="muted" style={{ textAlign: 'center' }}>{s!.companion.line}</Txt> : null}
            </Card>
          </>
        )}
      </View>
      {s?.queued ? (
        <View style={{ paddingHorizontal: 14, paddingTop: 12, paddingBottom: insets.bottom + 16, gap: 8 }}>
          <Button title="Cancel" variant="secondary" busy={cancel.isPending} disabled={!!s.matchId} onPress={() => cancel.mutate()} />
          {cancel.error && <Txt size={13} weight="semibold" color="weak" accessibilityRole="alert" style={{ textAlign: 'center' }}>{(cancel.error as Error).message}</Txt>}
        </View>
      ) : null}
    </View>
  );
}
