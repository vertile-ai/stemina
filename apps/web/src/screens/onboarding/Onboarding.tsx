import { type OnboardingInput, type SchoolResult, type StateCode } from '@app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useMe } from '../../app/session';
import { api, enc } from '../../lib/api';
import { track } from '../../lib/track';
import { Button, Icon, Input, cx } from '../../ui';
import { Wordmark } from '../../ui/Wordmark';
import { schoolSearchState } from './school-location';

const countries = new Intl.DisplayNames(['en'], { type: 'region' });
/** The school directory names Australian states in full; the server keeps the state from it (routes/profile.ts). */
const stateCodes: Record<string, StateCode> = {
  'South Australia': 'sa', 'Northern Territory': 'nt', Victoria: 'vic', 'New South Wales': 'nsw', Queensland: 'qld',
  'Western Australia': 'wa', Tasmania: 'tas', 'Australian Capital Territory': 'act',
};
const choice = (selected: boolean) => cx('flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-12 border px-3 text-14 font-semibold text-ink',
  selected ? 'border-brand bg-selected' : 'border-line bg-surface hover:border-line-strong');

export default function Onboarding() {
  const profile = useMe()?.profile;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [name, setName] = useState(profile?.schoolName ?? '');
  const [selected, setSelected] = useState<{ id: number; place?: string } | undefined>(
    profile?.schoolDirectoryId == null ? undefined : { id: profile.schoolDirectoryId });
  const [editing, setEditing] = useState(!profile?.schoolName);
  const [query, setQuery] = useState('');
  const [location, setLocation] = useState<{ state?: string; message: string; retry?: boolean }>();
  const [year, setYear] = useState(profile?.schoolYear ?? null);
  useEffect(() => {
    const timer = setTimeout(() => setQuery(name.trim()), 200);
    return () => clearTimeout(timer);
  }, [name]);
  const nearby = location?.state;
  const schools = useQuery({ queryKey: ['schools', query, nearby],
    queryFn: () => api<SchoolResult[]>('/api/onboarding/schools?q=' + enc(query) + (nearby ? '&state=' + enc(nearby) : '')),
    enabled: editing && query.length >= 3, staleTime: 60_000 });
  const save = useMutation({
    mutationFn: (body: OnboardingInput) => api<{ ok: true }>('/api/onboarding', { body }),
    onSuccess: async () => {
      await qc.invalidateQueries();
      navigate('/home', { replace: true });
    },
  });

  function locateSchools() {
    setLocation({ message: 'Finding your state…' });
    const unavailable = () => setLocation({ message: 'Location unavailable', retry: true });
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      const code = await schoolSearchState(coords).catch(() => undefined);
      if (code) setLocation({ state: code, message: `Location · ${code}` });
      else unavailable();
    }, unavailable, { timeout: 8000, maximumAge: 300_000 });
  }

  function selectSchool(value: string, school?: SchoolResult) {
    if (school) track('school_pick', { schoolId: school.id });
    const code = school?.country === 'AU' ? stateCodes[school.region] : undefined;
    const place = school && [school.suburb, code?.toUpperCase() ?? school.region].filter(Boolean).join(', ');
    setName(value);
    setSelected(school && { id: school.id, place });
    setEditing(false);
  }
  function next() {
    if (!year || editing || !name.trim()) return;
    // Subjects are not chosen here. Saved interests stay as they are, and only shape suggestions and progress.
    save.mutate({ schoolName: name.trim(), schoolDirectoryId: selected?.id, schoolYear: year,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });
  }

  return <main className="mx-auto flex min-h-dvh w-full max-w-[760px] flex-col px-5 pb-5 sm:px-8">
    <header className="flex items-center justify-between border-b border-line py-5">
      <Link to={profile?.onboarded ? '/home' : '/'} aria-label="Stemina home"><Wordmark /></Link>
    </header>
    <section className="my-7 flex flex-1 flex-col gap-5 sm:my-10">
      <h1 className="text-28 sm:text-36">Where do you study?</h1>
        <div className="flex flex-col gap-2">
          <div className="flex min-h-10 items-center justify-between gap-2 text-14">
            <label htmlFor="school-search" className="font-semibold text-ink-2">School</label>
            {editing && navigator.geolocation && <div role="status" className="flex items-center gap-2">
              {location && <span className="text-muted">{location.message}</span>}
              {(!location || location.retry) &&
                <button type="button" data-track="onboarding.school_location" onClick={locateSchools}
                  aria-label={location ? 'Retry location' : 'Use my location'} title="Show schools in your state first. Only your state is shared."
                  className="flex min-h-10 cursor-pointer items-center gap-1 font-semibold text-brand-ink hover:text-brand-ink-hover">
                  <Icon name="map" className="text-18" />{location ? 'Retry' : 'Use my location'}
                </button>}
            </div>}
          </div>
          <Input id="school-search" type="search" placeholder="Search your school by name" maxLength={180} value={name}
            onChange={(e) => { setName(e.target.value); setSelected(undefined); setEditing(true); }} />
          {editing && name.trim().length >= 3 && <>
            <div className="overflow-hidden rounded-12 border border-line bg-surface">
              {query !== name.trim() || schools.isPending ? <p role="status" className="p-3 text-14 text-muted">Searching schools…</p>
                : schools.isError ? <p role="status" className="p-3 text-14">School search is unavailable. You can enter the name below.</p>
                : schools.data.length === 0 ? <p role="status" className="p-3 text-14 text-muted">No matching schools found.</p>
                : <div aria-label="Matching schools" className="max-h-48 overflow-auto sm:max-h-60">{schools.data.map((s) =>
                  <button data-track="onboarding.school_pick" key={s.id} type="button" onClick={() => selectSchool(s.name, s)}
                    className="flex min-h-11 w-full cursor-pointer flex-col justify-center border-b border-line bg-surface px-4 py-1 text-left hover:bg-selected sm:min-h-12 sm:py-2">
                    <span className="text-14 font-semibold text-ink">{s.name}</span>
                    <span className="text-12 text-muted">{[s.suburb, s.region, countries.of(s.country)].filter(Boolean).join(', ')}</span>
                  </button>)}</div>}
              <button data-track="onboarding.school_custom" type="button" onClick={() => selectSchool(name.trim())} className="min-h-12 w-full cursor-pointer bg-inset px-4 text-left text-14 font-semibold text-ink">Use “{name.trim()}” as entered</button>
            </div>
            <a href="/school-data.txt" target="_blank" rel="noreferrer" className="self-end text-12 text-muted">School data · ACARA and GeoNames</a>
          </>}
          {!editing && <span role="status" className="flex items-center gap-1 text-14 text-muted"><Icon name="check_circle" />School selected{selected?.place && ` · ${selected.place}`}</span>}
          {editing && name.trim().length > 0 && name.trim().length < 3 && <button data-track="onboarding.school_custom" type="button" onClick={() => selectSchool(name.trim())} className="min-h-11 self-start text-14">Use “{name.trim()}” as entered</button>}
        </div>
        <fieldset className="m-0 grid grid-cols-3 gap-2 border-0 p-0 sm:grid-cols-6">
          <legend className="mb-2 text-14 font-semibold">Year level</legend>
          {[7, 8, 9, 10, 11, 12].map((y) => <button data-track="onboarding.year" key={y} type="button" aria-pressed={year === y} className={choice(year === y)} onClick={() => setYear(y)}>Year {y}</button>)}
        </fieldset>
    </section>
    <footer className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 border-t border-line bg-bg py-4">
      <span />
      {save.error && <p role="alert" className="w-full text-14 text-weak">{save.error.message}</p>}
      <Button data-track="onboarding.next" onClick={next} disabled={editing || !name.trim() || !year || save.isPending}>
        {save.isPending ? 'Saving…' : 'Start learning'}<Icon name="arrow_forward" />
      </Button>
    </footer>
  </main>;
}
