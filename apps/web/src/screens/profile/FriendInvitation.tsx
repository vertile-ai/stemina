import { type AcceptInviteResult } from '@app/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { Button, Card, Icon } from '../../ui';

export function FriendInvitation({ friend, onContinue }: { friend: NonNullable<AcceptInviteResult['friend']>; onContinue: () => void }) {
  const qc = useQueryClient();
  const request = useMutation({
    mutationFn: () => api<{ status: 'pending' | 'accepted' }>('/api/friends', { body: { code: friend.code } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['friends'] }),
  });
  return (
    <main className="mx-auto flex min-h-dvh max-w-[440px] flex-col justify-center px-4 py-8">
      <Card className="flex flex-col items-center gap-4 text-center">
        <Icon name={request.data ? 'check_circle' : 'person_add'} className="text-40 text-brand-ink" />
        <h1 className="text-20 break-all">@{friend.handle}</h1>
        {request.data ? <>
          <p role="status">{request.data.status === 'accepted' ? 'You’re now friends!' : 'Friend request sent!'}</p>
          <Button data-track="invites.continue" onClick={onContinue}>Continue</Button>
        </> : <>
          <p className="leading-normal text-ink-2">You’ve been invited to Stemina Play. Add this friend to challenge each other in the Arena.</p>
          {request.error && <p role="alert" className="text-14 text-weak">{request.error.message}</p>}
          <Button data-track="invites.add_friend" disabled={request.isPending} onClick={() => request.mutate()}>Add friend</Button>
          <Button data-track="invites.skip_friend" variant="quiet" size="sm" disabled={request.isPending} onClick={onContinue}>Not now</Button>
        </>}
      </Card>
    </main>
  );
}
