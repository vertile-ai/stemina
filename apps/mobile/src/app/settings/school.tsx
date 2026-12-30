// Settings → School and year: the onboarding fields (school-year.tsx), saved the same way (POST /api/onboarding).
import type { OnboardingInput } from '@app/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { api } from '../../auth';
import { useSchoolYear } from '../../school-year';
import { meQuery, useMe } from '../../session';
import { SaveError, SettingsPage } from '../../settings-page';
import { Button, Card, Txt } from '../../ui';

export default function School() {
  const qc = useQueryClient();
  const p = useMe().profile;
  const { fields, ready, input } = useSchoolYear(p);
  const next = ready ? input() : null;
  const changed = !!next && (next.schoolName !== p.schoolName || (next.schoolDirectoryId ?? null) !== p.schoolDirectoryId || next.schoolYear !== p.schoolYear);
  const save = useMutation({
    mutationFn: (body: OnboardingInput) => api<{ ok: true }>('/api/onboarding', { body }),
    // The year and state reshape what the rest of the app shows; wait only for `me` before going back.
    onSuccess: async () => {
      void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
      await qc.invalidateQueries({ queryKey: meQuery.queryKey });
      router.back();
    },
  });
  return (
    <SettingsPage title="School and year">
      <Card style={{ gap: 20 }}>
        {fields}
        <Txt size={13} color="muted">Your state changes to match an Australian school, and senior subjects it does not offer are removed.</Txt>
        <SaveError error={save.error} />
        <Button title={save.isPending ? 'Saving…' : 'Save'} busy={save.isPending} disabled={!changed} onPress={() => { if (next) save.mutate(next); }} />
      </Card>
    </SettingsPage>
  );
}
