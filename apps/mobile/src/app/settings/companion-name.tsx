// Settings → Mina → Name: the learner's own name for the carried companion, which the AI tutor goes by while it is
// carried. Same endpoint and rules as the web (Companions.tsx CompanionName): PATCH /api/companions/:id { name }.
import { DEFAULT_COMPANION_NAME, normalizeCompanionName, type CompanionView } from '@app/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { api } from '../../auth';
import { meQuery, useMe } from '../../session';
import { Field, SaveError, SettingsPage } from '../../settings-page';
import { Button, Card, enc } from '../../ui';

export default function CompanionName() {
  const p = useMe().profile;
  const qc = useQueryClient();
  const [draft, setDraft] = useState(p.companionName);
  const save = useMutation({
    // A name equal to the default is no custom name: send null (the server does the same).
    mutationFn: (raw: string) => {
      const name = normalizeCompanionName(raw) === DEFAULT_COMPANION_NAME ? null : raw.trim() || null;
      return api<CompanionView[]>(`/api/companions/${enc(p.equippedCompanionId ?? '')}`, { method: 'PATCH', body: { name } });
    },
    onSuccess: async (list) => {
      qc.setQueryData(['companions'], list);
      await qc.invalidateQueries({ queryKey: meQuery.queryKey });
      router.back();
    },
  });
  const changed = draft.trim() !== p.companionName;
  return (
    <SettingsPage title="Tutor's name">
      <Card style={{ gap: 16 }}>
        <Field label="Name" hint={`Your AI tutor's name while you carry this companion. Leave empty for ${DEFAULT_COMPANION_NAME}.`} value={draft}
          onChangeText={(t) => { setDraft(t); save.reset(); }} maxLength={20} autoCorrect={false} returnKeyType="done"
          onSubmitEditing={() => { if (changed && !save.isPending) save.mutate(draft); }} />
        <SaveError error={save.error} />
        <Button title={save.isPending ? 'Saving…' : 'Save'} busy={save.isPending} disabled={!changed || !p.equippedCompanionId} onPress={() => save.mutate(draft)} />
      </Card>
    </SettingsPage>
  );
}
