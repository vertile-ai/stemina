// Queue: the board's "Finding an opponent…" / "Waiting for mito_mia…" card (design/play/boards/Arena.dc.html, isQueue).
// Polls GET /api/arena/queue; the server pairs live players by MMR (window widens while waiting) and finds an
// opponent near the learner's rank after a few seconds. A friend challenge can skip the wait with "Play <friend>'s
// ghost now". When a match is made it opens /arena/match/:id.
import type { QueueStatus } from '@app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { api } from '../../lib/api';
import { useSkin } from '../../app/theme';
import { Button, ButtonLink, CompanionArt, CompanionAvatar, ErrorState, Loading } from '../../ui';
import { FlowBody, FlowTop, Spinner, StageCard, useServerClock } from './parts';

export default function Queue() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['arena', 'queue'], queryFn: () => api<QueueStatus>('/api/arena/queue'), refetchInterval: 1000 });
  const s = q.data;
  const christmas = useSkin() === 'christmas';
  const now = useServerClock(s?.serverNow, 1000);
  const ghost = useMutation({ mutationFn: () => api<QueueStatus>('/api/arena/queue/ghost', { method: 'POST' }), onSuccess: (d) => qc.setQueryData(['arena', 'queue'], d) });
  const cancel = useMutation({
    mutationFn: () => api<QueueStatus>('/api/arena/queue', { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['arena'] });
      navigate('/arena');
    },
  });

  useEffect(() => {
    if (s?.matchId) {
      qc.invalidateQueries({ queryKey: ['arena'], exact: true });
      navigate(`/arena/match/${s.matchId}`, { replace: true });
    }
  }, [s?.matchId, navigate, qc]);

  const left = s?.expiresAt ? Math.max(0, Math.ceil((new Date(s.expiresAt).getTime() - now) / 60000)) : null;

  return (
    <>
      <FlowTop onClose={() => cancel.mutate()} />
      <FlowBody>
        {q.isPending ? (
          <Loading />
        ) : q.error ? (
          <ErrorState error={q.error} retry={() => q.refetch()} />
        ) : !s!.queued && !s!.matchId ? (
          <StageCard>
            <h1 className="text-28 font-bold">Not in the queue</h1>
            <p className="text-16 text-ink-2">Pick a subject in the Arena to find a match.</p>
            <ButtonLink to="/arena">Back to Arena</ButtonLink>
          </StageCard>
        ) : (
          <StageCard>
            {christmas && s!.companion ? <CompanionArt id={s!.companion.id} motion="surf" size={144} /> : <Spinner />}
            <h1 aria-live="polite" className="text-28 font-bold">
              {s!.matchId ? 'Match found' : s!.title}
            </h1>
            <p className="text-16 text-ink-2">{s!.line}</p>
            {s!.companion && (
              <span className="flex items-center gap-2 text-14 text-muted">
                {!christmas && <CompanionAvatar id={s!.companion.id} size={28} />}
                {s!.companion.line}
              </span>
            )}
            <div className="flex flex-wrap justify-center gap-3">
              {s!.kind === 'friend' && (
                <Button data-track="arena.play_ghost" className="px-6" disabled={ghost.isPending || !!s!.matchId} onClick={() => ghost.mutate()}>
                  {`Play ${s!.friendHandle}’s ghost now`}
                </Button>
              )}
              <Button data-track="arena.cancel_queue" variant="secondary" className="px-5" disabled={cancel.isPending} onClick={() => cancel.mutate()}>
                Cancel
              </Button>
            </div>
            {s!.kind === 'friend' && <p className="text-14 text-muted">{`${s!.friendHandle} gets your challenge in their Arena. It expires in ${left ?? 10} min.`}</p>}
            {(ghost.error || cancel.error) && (
              <p role="alert" className="text-14 text-weak">
                {((ghost.error || cancel.error) as Error).message}
              </p>
            )}
          </StageCard>
        )}
      </FlowBody>
    </>
  );
}
