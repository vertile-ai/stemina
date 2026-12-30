// Tutoring requests: the staff list for people with tutoring.manage. Everyone else is sent to /home.
import { type TutoringRequestView, type TutoringStatus, can } from '@app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, Navigate } from 'react-router';
import { useMe } from '../../app/session';
import { api, enc } from '../../lib/api';
import { Button, ButtonLink, Empty, ErrorState, Icon, Loading, Sym, Tabs, cx, inputClass } from '../../ui';

export default function Tutoring() {
  const me = useMe();
  if (me === undefined) return <Loading />;
  if (!me) return <Navigate to="/sign-in?next=%2Ftutoring" replace />;
  if (!can(me.role, 'tutoring.manage')) return <Navigate to="/home" replace />;
  return (
    <div className="flex min-h-dvh flex-col leading-[normal]">
      <header className="mx-auto box-border flex w-full max-w-[1120px] items-center gap-4 px-4 py-3 sm:px-6 sm:py-5">
        <Link to={me.profile.onboarded ? '/home' : '/'} aria-label="Close" className="flex h-11 w-11 flex-none items-center justify-center rounded-12 text-muted hover:text-ink">
          <Icon name="close" className="text-24" />
        </Link>
        <span className="text-16 font-semibold">Tutoring requests</span>
        <ButtonLink to="/assessments" size="md" variant="secondary" className="ml-auto">Assessments</ButtonLink>
      </header>
      <StaffList />
    </div>
  );
}

const STATUS_LABEL: Record<TutoringStatus, string> = { new: 'New', contacted: 'Contacted', matched: 'Matched', closed: 'Closed' };
type Filter = 'all' | TutoringStatus;

function StaffList() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<Filter>('new');
  const q = useQuery({ queryKey: ['tutoring', 'requests'], queryFn: () => api<TutoringRequestView[]>('/api/tutoring/requests') });
  const update = useMutation({
    mutationFn: ({ id, status }: { id: string; status: TutoringStatus }) => api(`/api/tutoring/requests/${enc(id)}`, { method: 'PATCH', body: { status } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tutoring', 'requests'] }),
  });
  const rows = (q.data ?? []).filter((r) => filter === 'all' || r.status === filter);
  const count = (f: Filter) => (q.data ?? []).filter((r) => f === 'all' || r.status === f).length;
  return (
    <main className="mx-auto box-border flex w-full max-w-[1120px] flex-1 flex-col gap-6 px-4 pt-6 pb-37 sm:px-6 sm:pb-16">
      <h1 className="text-20 sm:text-28">Tutoring requests</h1>
      <Tabs<Filter>
        label="Status"
        value={filter}
        onChange={setFilter}
        className="self-start"
        items={(['new', 'contacted', 'matched', 'closed', 'all'] as const).map((k) => ({ key: k, label: `${k === 'all' ? 'All' : STATUS_LABEL[k]} ${q.data ? count(k) : ''}`.trim() }))}
      />
      {q.isPending && <Loading />}
      {q.error && <ErrorState error={q.error} retry={() => q.refetch()} />}
      {q.data && !rows.length && <Empty icon="support_agent" title={filter === 'all' ? 'No requests yet' : `No ${STATUS_LABEL[filter].toLowerCase()} requests`} />}
      {update.error && (
        <p role="alert" className="text-14 font-semibold text-weak">
          {(update.error as Error).message}
        </p>
      )}
      <div className="flex flex-col gap-4">
        {rows.map((r) => (
          <article key={r.id} className="flex flex-col gap-4 rounded-16 border border-line bg-surface p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-1">
                <h2 className="font-sans text-16 font-semibold tracking-normal">
                  {r.learner.name} <span className="font-normal text-muted">@{r.learner.handle}</span>
                </h2>
                <span className="text-14 text-muted">
                  {[r.learner.courseLabel, new Date(r.createdAt).toLocaleString('en-AU', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })].filter(Boolean).join(' · ')}
                </span>
              </div>
              {r.status === 'matched' && r.tutor === null && <Button data-track="tutoring.take_match" size="sm" variant="secondary" disabled={update.isPending} onClick={() => update.mutate({id:r.id,status:'matched'})}>Take this match</Button>}
              <label className="flex items-center gap-2 text-14 font-semibold text-ink-2">
                Status
                <select
                  value={r.status}
                  disabled={update.isPending || r.tutor === 'other'}
                  onChange={(e) => update.mutate({ id: r.id, status: e.target.value as TutoringStatus })}
                  className={cx(inputClass, 'min-h-10 w-auto cursor-pointer px-3 text-14')}
                >
                  {(Object.keys(STATUS_LABEL) as TutoringStatus[]).map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABEL[s]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <dl className="m-0 grid grid-cols-1 gap-x-6 gap-y-3 text-14 sm:grid-cols-[160px_1fr]">
              <dt className="text-muted">Subjects</dt>
              <dd className="m-0">{r.courses.map((c) => (c.score != null ? `${c.name} (${c.score})` : c.name)).join(', ')}</dd>
              <dt className="text-muted">Times</dt>
              <dd className="m-0">{r.times.join(', ')}</dd>
              <dt className="text-muted">Email</dt>
              <dd className="m-0">
                <a href={`mailto:${r.email}`}>{r.email}</a>
                {r.parentEmail && (
                  <>
                    {' · parent '}
                    <a href={`mailto:${r.parentEmail}`}>{r.parentEmail}</a>
                  </>
                )}
              </dd>
              {r.notes && (
                <>
                  <dt className="text-muted">Notes</dt>
                  <dd className="m-0 whitespace-pre-wrap">{r.notes}</dd>
                </>
              )}
              <dt className="text-muted">Weak spots</dt>
              <dd className="m-0">
                {!r.shareMastery ? (
                  <span className="text-muted">Not shared</span>
                ) : r.weak.length ? (
                  r.weak.map((w, i) => (
                    <span key={w.name}>
                      {i > 0 && ', '}
                      <Sym>{w.name}</Sym> <span className={cx('font-semibold', w.score < 50 && 'text-weak')}>{w.score}</span>
                    </span>
                  ))
                ) : (
                  <span className="text-muted">No practice yet</span>
                )}
              </dd>
            </dl>
          </article>
        ))}
      </div>
    </main>
  );
}
