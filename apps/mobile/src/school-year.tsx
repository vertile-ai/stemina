// The school and year-level fields of first-run onboarding (app/onboarding.tsx) and Settings → School and year
// (app/settings/school.tsx): the school searched in the school directory or typed as entered, and the year level.
// Data: GET /api/onboarding/schools?q= (ranked by the request's IP state). Both screens save with POST /api/onboarding.
import type { OnboardingInput, ProfileView, SchoolResult, StateCode } from '@app/shared';
import { useQuery } from '@tanstack/react-query';
import * as Browser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Keyboard, Pressable, View } from 'react-native';
import { SearchField } from '@app/ui/native/motion';
import { api } from './auth';
import { useTheme } from './theme';
import { Icon, Txt, tap } from './ui';

const WEB_URL = process.env.EXPO_PUBLIC_WEB_URL ?? 'https://play.stemina.com.au';
/** The school directory names Australian states in full; the server keeps the state from it (routes/profile.ts). */
const stateCodes: Record<string, StateCode> = {
  'South Australia': 'sa', 'Northern Territory': 'nt', Victoria: 'vic', 'New South Wales': 'nsw', Queensland: 'qld',
  'Western Australia': 'wa', Tasmania: 'tas', 'Australian Capital Territory': 'act',
};
const YEARS = [7, 8, 9, 10, 11, 12];

/** The fields, prefilled from the profile; `ready` once a school is chosen and a year picked; `input()` is the body to save. */
export function useSchoolYear(profile: ProfileView) {
  const { c } = useTheme();
  const [name, setName] = useState(profile.schoolName ?? '');
  const [selected, setSelected] = useState<{ id: number; place?: string } | undefined>(
    profile.schoolDirectoryId == null ? undefined : { id: profile.schoolDirectoryId });
  const [editing, setEditing] = useState(!profile.schoolName);
  const [query, setQuery] = useState('');
  const [year, setYear] = useState(profile.schoolYear ?? null);
  useEffect(() => {
    const timer = setTimeout(() => setQuery(name.trim()), 200);
    return () => clearTimeout(timer);
  }, [name]);
  const schools = useQuery({ queryKey: ['schools', query],
    queryFn: () => api<SchoolResult[]>('/api/onboarding/schools?q=' + encodeURIComponent(query)),
    enabled: editing && query.length >= 3, staleTime: 60_000,
    // While a longer or shorter version of the same name is looked up, its last results stay on screen.
    placeholderData: (old, last) => { const was = String(last?.queryKey[1] ?? ''); return query.length >= 3 && (query.startsWith(was) || was.startsWith(query)) ? old : undefined; } });

  function selectSchool(value: string, school?: SchoolResult) {
    const code = school?.country === 'AU' ? stateCodes[school.region] : undefined;
    const place = school ? [school.suburb, code?.toUpperCase() ?? school.region].filter(Boolean).join(', ') : undefined;
    Keyboard.dismiss();
    setName(value);
    setSelected(school && { id: school.id, place });
    setEditing(false);
  }

  const typed = name.trim();
  const ready = !editing && !!typed && !!year;
  const searching = editing && typed.length >= 3;
  // Until the lookup catches up with the typing, results for another name are not offered.
  const related = query.length >= 3 && (typed.startsWith(query) || query.startsWith(typed));
  const found = searching && related && !schools.isError ? schools.data ?? [] : [];
  const waiting = query !== typed || schools.isPending || schools.isPlaceholderData;
  const asEntered = <Txt size={15} weight="semibold">Use “{typed}” as entered</Txt>;

  // Subjects are not chosen here. Saved interests stay as they are, and only shape suggestions and progress.
  const input = (): OnboardingInput => ({ schoolName: typed, schoolDirectoryId: selected?.id, schoolYear: year!,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });

  const fields = (
    <>
      <View style={{ gap: 8 }}>
        <Txt size={14} weight="semibold" color="ink2">School</Txt>
        <SearchField remote label="School" placeholder="Search your school by name" value={name} onChange={(t) => { setName(t.slice(0, 180)); setSelected(undefined); setEditing(true); }}
          items={found.map((s) => ({ id: String(s.id), label: s.name, hint: [s.suburb, s.region, s.country === 'AU' ? null : s.country].filter(Boolean).join(', ') }))}
          onPick={(it) => selectSchool(it.label, found.find((s) => String(s.id) === it.id))}
          note={searching && <>
            {schools.isError ? <Txt accessibilityRole="alert" size={14} style={{ padding: 12 }}>School search is unavailable. You can enter the name below.</Txt>
              : found.length ? null
              : <Txt accessibilityRole="alert" size={14} color="muted" style={{ padding: 12 }}>{waiting ? 'Searching schools…' : 'No matching schools found.'}</Txt>}
            <Pressable onPress={() => selectSchool(typed)} onPressIn={tap} accessibilityRole="button"
              style={({ pressed }) => ({ minHeight: 48, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 6, backgroundColor: pressed ? c.track : c.inset })}>
              {asEntered}
            </Pressable>
          </>} />
        {searching && (
          <Txt size={12} color="muted" accessibilityRole="link" onPress={() => void Browser.openBrowserAsync(`${WEB_URL}/school-data.txt`)}
            style={{ alignSelf: 'flex-end', paddingVertical: 6 }}>School data · ACARA and GeoNames</Txt>
        )}
        {!editing && (
          <View accessible accessibilityRole="text" style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Icon name="check_circle" size={18} color="success" />
            <Txt size={14} color="muted" style={{ flexShrink: 1 }}>School selected{selected?.place ? ` · ${selected.place}` : ''}</Txt>
          </View>
        )}
        {editing && typed.length > 0 && typed.length < 3 && (
          <Pressable onPress={() => selectSchool(typed)} onPressIn={tap} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
            {asEntered}
          </Pressable>
        )}
      </View>

      <View style={{ gap: 8 }}>
        <Txt size={14} weight="semibold">Year level</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {YEARS.map((y) => {
            const on = year === y;
            return (
              <Pressable key={y} onPress={() => setYear(y)} onPressIn={tap} accessibilityRole="button" accessibilityState={{ selected: on }}
                style={({ pressed }) => ({ flexBasis: '30%', flexGrow: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 8,
                  borderRadius: 12, borderWidth: 2, borderColor: on ? c.brand : c.line, backgroundColor: on ? c.selected : pressed ? c.track : c.surface })}>
                {on && <Icon name="check_circle" size={18} color="brandInk" />}
                <Txt size={14} weight={on ? 'bold' : 'semibold'}>Year {y}</Txt>
              </Pressable>
            );
          })}
        </View>
      </View>
    </>
  );

  return { fields, ready, input };
}
