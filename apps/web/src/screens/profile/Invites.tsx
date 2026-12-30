import { type InviteCreated, type MyInvite } from '@app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { QRCodeSVG } from 'qrcode.react';
import { type FormEvent, useState } from 'react';
import { Link } from 'react-router';
import { useMe } from '../../app/session';
import { api } from '../../lib/api';
import { Card, CardTitle, CopyButton, ErrorState, Icon, IconButton, Input, Loading, SendButton } from '../../ui';

async function loadInvites() {
  const rows = await api<MyInvite[]>('/api/invites/mine');
  // A link can be used by a whole class. Create one only on the first visit.
  const link = rows.find((r) => !r.inviteeEmail && r.status === 'pending')
    ?? await api<InviteCreated>('/api/invites/create', { body: {} });
  return { url: link.inviteUrl, history: rows.filter((r) => r.id !== link.id) };
}

function ShareLink({ url }: { url: string }) {
  const [error, setError] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const canShare = typeof navigator.share === 'function';
  async function share() {
    setError(false);
    try {
      await navigator.share({ title: 'Stemina Play', text: 'Join me on Stemina Play!', url });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError(true);
    }
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <CardTitle>Invite link</CardTitle>
        <div role="group" aria-label="Invite link actions" className="flex shrink-0 items-center lg:gap-1">
          <CopyButton data-track="invites.copy" value={url} label="Copy invite link" />
          {canShare && (
            <IconButton data-track="invites.share" tone="action" icon="share" label="Share link" onClick={share} />
          )}
          <IconButton data-track="invites.mode_email" tone="action" icon="mail" label="Send by email"
            aria-expanded={emailOpen} onClick={() => setEmailOpen(!emailOpen)} />
        </div>
      </div>
      <p className="text-14 leading-normal wrap-anywhere text-ink-2 select-all">{url}</p>
      {error && <p role="alert" className="text-14 text-weak">Sharing is unavailable. Copy the link to send it instead.</p>}
      {emailOpen && <EmailInvite />}
    </div>
  );
}

function EmailInvite() {
  const qc = useQueryClient();
  const send = useMutation({
    mutationFn: (email: string) => api<InviteCreated>('/api/invites/create', { body: { email } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['invites', 'mine'] }),
  });
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    send.mutate(String(new FormData(form).get('email')).trim(), { onSuccess: () => form.reset() });
  }
  return (
    <form className="flex flex-col gap-2 pt-1 wrap-anywhere" onSubmit={submit}>
      <div className="flex items-center gap-2">
        <Input name="email" type="email" className="min-w-0 flex-1" aria-label="Email address" required autoComplete="off" placeholder="friend@example.com"
          readOnly={send.isPending} onChange={() => { if (send.isSuccess || send.isError) send.reset(); }} />
        <SendButton data-track="invites.submit" label="Send invitation" state={send.isPending ? 'sending' : send.data?.emailSent ? 'sent' : 'idle'} />
      </div>
      {send.error && <p role="alert" className="text-14 text-weak">{send.error.message}</p>}
      {send.data && (send.data.emailSent
        ? <p role="status" className="text-14 font-semibold text-success">Invitation sent to {send.data.inviteeEmail}</p>
        : <div className="flex flex-wrap items-center gap-2 text-14">
            <p role="alert" className="w-full text-warn">The invitation was created, but the email could not be sent.</p>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Share this link</p>
              <span className="select-all">{send.data.inviteUrl}</span>
            </div>
            <CopyButton data-track="invites.copy" value={send.data.inviteUrl} label="Copy email invitation" />
          </div>)}
    </form>
  );
}

function InvitationHistory({ rows }: { rows: MyInvite[] }) {
  const accepted = rows.filter((r) => r.status === 'accepted');
  const pending = rows.filter((r) => r.status === 'pending');
  return (
    <details className="group mt-5 border-t border-line pt-3">
      <summary data-track="invites.history" className="flex min-h-10 cursor-pointer list-none items-center justify-between text-14 font-semibold text-ink-2 hover:text-ink">
        Your invitations ({rows.length})
        <Icon name="keyboard_arrow_down" className="text-20 group-open:rotate-180" />
      </summary>
      {[accepted, pending].map((group) => {
        if (!group.length) return null;
        const joined = group === accepted;
        return (
          <div key={joined ? 'accepted' : 'pending'} className="mt-3">
            <h3 className="text-14 font-semibold text-ink-2">{joined ? 'Accepted' : 'Pending'} ({group.length})</h3>
            <ul className="mt-2 divide-y divide-line">
              {group.map((r) => (
                <li key={r.id} className="flex items-center gap-3 py-2">
                  <Icon name={joined ? 'check_circle' : 'schedule'} className={joined ? 'text-success' : 'text-muted'} />
                  <div className="min-w-0 flex-1">
                    <p className="text-14 font-semibold break-all">{r.inviteeName || r.inviteeEmail || 'Link invite'}</p>
                    <p className="text-13 text-muted">{joined ? 'Joined' : 'Created'} {new Date(r.acceptedAt ?? r.createdAt).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                    {!joined && <span className="text-13 break-all text-ink-2 select-all">{r.inviteUrl}</span>}
                  </div>
                  {!joined && <CopyButton data-track="invites.copy" value={r.inviteUrl} label={r.inviteeEmail ? `Copy invitation for ${r.inviteeEmail}` : 'Copy previous link'} />}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </details>
  );
}

export default function Invites() {
  const me = useMe();
  const invites = useQuery({ queryKey: ['invites', 'mine'], queryFn: loadInvites, retry: false });
  if (!me || invites.isPending) return <Loading />;
  if (invites.error) return <ErrorState error={invites.error} retry={() => invites.refetch()} />;
  return (
    <>
      <header className="mx-auto w-full max-w-2xl">
        <h1 className="text-20 sm:text-28">Invite your friend</h1>
      </header>
      <Card className="mx-auto w-full max-w-2xl max-lg:p-4">
        <div className="flex flex-col items-center gap-5 lg:flex-row lg:gap-8">
          <div className="flex w-full min-w-0 flex-1 flex-col gap-5">
            <ShareLink url={invites.data.url} />
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
              <div>
                <CardTitle>Friend code</CardTitle>
                <Link to="/arena?mode=friends" className="text-13 font-semibold">Arena → Friends</Link>
              </div>
              <div className="flex items-center gap-1">
                <span className="text-18 font-bold tracking-widest select-all lg:text-20">{me.profile.friendCode}</span>
                <CopyButton data-track="invites.copy_code" value={me.profile.friendCode} label="Copy friend code" />
              </div>
            </div>
          </div>
          <figure className="flex shrink-0 flex-col items-center gap-2">
            <QRCodeSVG value={invites.data.url} level="M" size={164} marginSize={4} className="rounded-12 border border-line" role="img" title="QR code for your invite link" />
            <figcaption className="text-14 font-semibold text-ink-2">Scan to join</figcaption>
          </figure>
        </div>
        {invites.data.history.length > 0 && <InvitationHistory rows={invites.data.history} />}
      </Card>
    </>
  );
}
