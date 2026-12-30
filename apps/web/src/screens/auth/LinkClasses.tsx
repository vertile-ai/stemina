// /link/classes#code=…: Classes' "Practise on Play" (lib/classes-link.ts). The code is kept before sign-in can leave
// the page; once signed in the learner confirms the account and it is posted to /api/classes/link, then Home opens (onboarding first for a new account,
// with the school year from Classes filled in) and says the accounts are linked.
import type { ClassesLinkResult } from '@app/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { RequireAuth, useMe } from '../../app/session';
import { api, signOut } from '../../lib/api';
import { clearClassesCode, markClassesLinked, readClassesCode, rememberClassesCodeFromHash } from '../../lib/classes-link';
import { Button, ButtonLink, Card, ErrorState, Icon, Loading } from '../../ui';

export default function LinkClasses() {
  // Before RequireAuth can redirect to sign-in, which would drop the fragment.
  useState(rememberClassesCodeFromHash);
  return (
    <RequireAuth>
      <Linking />
    </RequireAuth>
  );
}

function Linking() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const me = useMe();
  const [code] = useState(readClassesCode);
  const link = useMutation({
    mutationFn: () => api<ClassesLinkResult>('/api/classes/link', { body: { code } }),
    onSettled: clearClassesCode,
    onSuccess: async () => {
      markClassesLinked();
      await qc.invalidateQueries();
      navigate('/home', { replace: true });
    },
  });
  // Another account may already be signed in on this device (a shared computer): the learner confirms which account
  // gets linked, or signs out and back in with theirs (the code stays in sessionStorage).
  async function switchAccount() {
    await signOut().catch(() => {});
    qc.clear();
    navigate(`/sign-in?next=${encodeURIComponent('/link/classes')}`, { replace: true });
  }
  if (!code) return <Navigate to="/home" replace />;
  if (link.error)
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4">
        <ErrorState error={link.error} />
        <ButtonLink data-track="classes-link.home" to="/home" variant="secondary">
          Go to Home
        </ButtonLink>
      </div>
    );
  if (link.isPending || link.isSuccess) return <Loading label="Linking your Classes account" />;
  const who = me?.user.email || me?.user.name || 'this account';
  return (
    <Card aria-labelledby="link-h" className="mx-auto flex max-w-md flex-col gap-4">
      <span className="flex items-center gap-2 text-14 font-semibold text-ink-2">
        <Icon name="link" className="text-18 text-brand" />
        Classes
      </span>
      <h1 id="link-h" className="text-20 leading-tight font-bold">Link Classes to {who}?</h1>
      <p className="text-16 leading-normal text-ink-2">Your tutor's lessons and marks will shape your practice here.</p>
      <div className="flex flex-wrap gap-3">
        <Button data-track="classes-link.confirm" className="w-full sm:w-auto" onClick={() => link.mutate()}>
          Link accounts
        </Button>
        <Button data-track="classes-link.switch" variant="secondary" className="w-full sm:w-auto" onClick={() => void switchAccount()}>
          Use another account
        </Button>
      </div>
    </Card>
  );
}
