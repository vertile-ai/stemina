import { ACCOUNT_ERASE_DAYS, type EmailReminders, type Me, type ProfileView, can } from '@app/shared';
import { Switch } from '@app/ui/web/motion';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useMe, useSaveProfile, useSignOut } from '../../app/session';
import { api } from '../../lib/api';
import { Button, Card, CardTitle, Field, Icon, Input, Loading, cx, inputClass } from '../../ui';

const AU_STATES = ['SA', 'NT', 'VIC', 'NSW', 'QLD', 'WA', 'TAS', 'ACT'];

export default function Settings() {
  const me = useMe();
  if (!me) return <Loading />;
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-20 font-bold sm:text-28">Settings</h1>
        <Link to="/profile" className="inline-flex min-h-10 items-center gap-2 text-14 font-semibold no-underline">
          <Icon name="person" /> My Profile
        </Link>
      </header>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(320px,100%),1fr))] items-start gap-6">
        <Account me={me} />
        <div className="flex flex-col gap-6">
          <Learning profile={me.profile} />
          {me.user.email && <Reminders />}
          <Resources me={me} />
        </div>
      </div>
    </>
  );
}

function Saved({ show }: { show: boolean }) {
  return show ? (
    <span role="status" className="flex items-center gap-1 text-14 font-semibold text-success">
      <Icon name="check_circle" className="text-18" />
      Saved
    </span>
  ) : null;
}

function Account({ me }: { me: Me }) {
  const save = useSaveProfile();
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    save.mutate({ name: String(f.get('name')), handle: String(f.get('handle')) });
  }
  return (
    <Card aria-labelledby="acct-h">
      <form onSubmit={submit} className="m-0 flex flex-col gap-5">
        <CardTitle id="acct-h">Account</CardTitle>
        <Field label="Name">
          <Input name="name" defaultValue={me.user.name} required maxLength={40} autoComplete="given-name" />
        </Field>
        <Field label="Handle" hint="(shown in the Arena)">
          <Input name="handle" defaultValue={me.profile.handle} required minLength={3} maxLength={20} pattern="[A-Za-z0-9_]{3,20}" autoCapitalize="none" spellCheck={false} />
        </Field>
        <Field label="Email">
          <Input value={me.user.email ?? ''} placeholder={me.user.email ? undefined : 'No sign-in email'} readOnly disabled className="text-muted" />
        </Field>
        {me.accountEmailsUrl && <div className="flex flex-col gap-1">
          <a href={me.accountEmailsUrl} target="_blank" rel="noreferrer" className="text-14 font-semibold no-underline">
            Manage sign-in emails
          </a>
          <span className="text-12 text-muted">Add or remove a verified backup email.</span>
        </div>}
        {save.error && (
          <p role="alert" className="text-14 font-semibold text-weak">
            {(save.error as Error).message}
          </p>
        )}
        <div className="flex items-center gap-4">
          <Button data-track="profile.save_account" type="submit" size="md" disabled={save.isPending} className="px-5">
            Save
          </Button>
          <Saved show={save.isSuccess && !save.isPending} />
        </div>
      </form>
    </Card>
  );
}

function Learning({ profile }: { profile: ProfileView }) {
  const save = useSaveProfile();
  const [state, setState] = useState(profile.state ?? '');
  const dirty = state !== (profile.state ?? '');
  const bySchool = profile.schoolDirectoryId != null && !!profile.state;

  function submit(e: FormEvent) {
    e.preventDefault();
    save.mutate({ state });
  }

  return (
    <Card aria-labelledby="learning-h">
      <form onSubmit={submit} className="m-0 flex flex-col gap-5">
        <CardTitle id="learning-h">Your learning</CardTitle>
        {profile.schoolName && (
          <p className="text-16">
            {profile.schoolName}
            {profile.schoolYear ? ` · Year ${profile.schoolYear}` : ''}
          </p>
        )}
        <Link to="/onboarding" className="text-14 font-semibold no-underline">Edit school and year</Link>
        {bySchool ? (
          // A school from the directory decides the state.
          <div className="flex flex-col gap-1">
            <span className="text-14 font-semibold text-ink-2">State</span>
            <p className="text-16">{profile.state} · set by your school</p>
          </div>
        ) : (
          <>
            <Field label="State" hint="(for the state leaderboard)">
              <select value={state} onChange={(e) => setState(e.target.value)} className={cx(inputClass, 'cursor-pointer')}>
                {!state && <option value="">Pick a state</option>}
                {AU_STATES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </Field>
            {save.error && (
              <p role="alert" className="text-14 font-semibold text-weak">
                {(save.error as Error).message}
              </p>
            )}
            <div className="flex items-center gap-4">
              <Button data-track="profile.save_learning" type="submit" size="md" disabled={!dirty || !state || save.isPending} className="px-5">
                Save
              </Button>
              <Saved show={save.isSuccess && !save.isPending && !dirty} />
            </div>
          </>
        )}
      </form>
    </Card>
  );
}

/** Reminder emails to the current contact address. Only the reminders category: account emails carry sign-in codes. */
function Reminders() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['email-reminders'], queryFn: () => api<EmailReminders>('/api/email-reminders') });
  const save = useMutation({
    mutationFn: (on: boolean) => api<EmailReminders>('/api/email-reminders', { method: 'PUT', body: { on } }),
    onSuccess: (r) => qc.setQueryData(['email-reminders'], r),
  });
  if (q.data?.email === null) return null;
  const on = save.isPending ? !!save.variables : !!q.data?.on;
  const error = q.error ?? save.error;
  return (
    <Card aria-labelledby="email-h" className="flex flex-col gap-3">
      <CardTitle id="email-h">Email</CardTitle>
      <Switch data-track="profile.email_reminders" label="Email reminders" checked={on} disabled={!q.data || save.isPending} onChange={(v) => save.mutate(v)} />
      <p className="text-14 text-ink-2">{q.isPending ? 'Loading…' : q.data ? `${on ? 'On' : 'Off'} · ${q.data.email}` : ''}</p>
      {error && (
        <p role="alert" className="flex items-center gap-1 text-14 font-semibold text-weak">
          <Icon name="error" className="text-18" />
          {(error as Error).message}
        </p>
      )}
    </Card>
  );
}

const DELETE_FACTS = [
  'Your account closes straight away and you are signed out on every device.',
  'Other learners no longer see you in leaderboards or friends.',
  `After ${ACCOUNT_ERASE_DAYS} days we permanently erase your account and all its data.`,
];

function DeleteAccount() {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const del = useMutation({
    mutationFn: () => api('/api/account', { method: 'DELETE' }),
    // The server ended every session and cleared the cookie: only this tab's data is left to drop.
    onSuccess: () => location.assign('/sign-in'),
  });
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) { del.reset(); d.showModal(); }
    if (!open && d.open) d.close();
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps -- opens and closes with `open`
  return (
    <>
      <Button data-track="profile.delete_account" variant="quiet" size="md" icon="delete" onClick={() => setOpen(true)}>
        Delete account
      </Button>
      <dialog ref={ref} onClose={() => setOpen(false)} aria-labelledby="delete-h" className="m-auto box-border w-[min(480px,calc(100vw-32px))] rounded-16 border border-line-strong bg-surface p-0 text-ink backdrop:bg-bg/70">
        <div className="flex flex-col gap-4 p-5">
          <h2 id="delete-h" className="font-sans text-20 font-bold tracking-normal">Delete your account?</h2>
          <ul className="m-0 flex list-disc flex-col gap-2 pl-5 text-16">
            {DELETE_FACTS.map((f) => <li key={f}>{f}</li>)}
            <li>Changed your mind? Within {ACCOUNT_ERASE_DAYS} days, email <a href="mailto:hello@stemina.com.au" className="font-semibold">hello@stemina.com.au</a> to get it back.</li>
          </ul>
          {del.error && (
            <p role="alert" className="flex items-center gap-1 text-14 font-semibold text-weak">
              <Icon name="error" className="text-18" />
              {(del.error as Error).message}
            </p>
          )}
          <div className="flex justify-end gap-3">
            <Button data-track="profile.delete_account_cancel" variant="secondary" size="md" onClick={() => setOpen(false)}>Cancel</Button>
            <Button data-track="profile.delete_account_confirm" tone="weak" size="md" busy={del.isPending} disabled={del.isPending} onClick={() => del.mutate()}>Delete</Button>
          </div>
        </div>
      </dialog>
    </>
  );
}

function Resources({ me }: { me: Me }) {
  const signOut = useSignOut();
  return (
    <Card aria-labelledby="resources-h" className="flex flex-col gap-4">
      <CardTitle id="resources-h">Links and support</CardTitle>
      <div className="flex flex-wrap items-center gap-4">
        <a href="https://classes.stemina.com.au/" className="text-14 font-semibold no-underline">Open Classes</a>
        {can(me.role, 'tutoring.manage') && (
          <Link to="/tutoring" className="text-14 font-semibold no-underline">
            Tutoring requests
          </Link>
        )}
        <a href="https://stemina.com.au/terms/" className="text-14 font-semibold no-underline">Terms</a>
        <Link to="/privacy" className="text-14 font-semibold no-underline">Privacy</Link>
        <a href="mailto:hello@stemina.com.au" className="text-14 font-semibold no-underline">Contact</a>
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-track pt-4">
        <DeleteAccount />
        <Button data-track="profile.sign_out" variant="secondary" size="md" onClick={signOut} className="ml-auto">
          <Icon name="logout" className="text-20" />
          Sign out
        </Button>
      </div>
    </Card>
  );
}
