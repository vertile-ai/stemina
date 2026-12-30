// Settings → Senior subjects, for Years 11–12: any of the subjects of the state's senior system (SENIOR_SUBJECTS,
// SYSTEM_OF), none included, saved with PATCH /api/profile (the server's pickSeniorSubjects has no other limit).
import { router } from 'expo-router';
import { useState } from 'react';
import { useMe, useSaveProfile } from '../../session';
import { SaveError, SettingsPage, seniorSubjectsOf } from '../../settings-page';
import { Button, Card, Icon, Row, Txt } from '../../ui';

export default function Subjects() {
  const p = useMe().profile;
  const save = useSaveProfile();
  const subjects = seniorSubjectsOf(p.state);
  const [picked, setPicked] = useState<string[]>(() => p.seniorSubjectIds.filter((id) => subjects.some((s) => s.id === id)));
  const changed = picked.length !== p.seniorSubjectIds.length || picked.some((id) => !p.seniorSubjectIds.includes(id));
  const toggle = (id: string) => { save.reset(); setPicked((xs) => (xs.includes(id) ? xs.filter((x) => x !== id) : [...xs, id])); };
  return (
    <SettingsPage title="Senior subjects" footer={
      <Button title={save.isPending ? 'Saving…' : 'Save'} busy={save.isPending} disabled={!changed}
        onPress={() => { if (changed) save.mutate({ seniorSubjectIds: picked }, { onSuccess: () => router.back() }); }} style={{ marginTop: 8 }} />
    }>
      <Card style={{ gap: 0, paddingVertical: 6 }}>
        {subjects.map((s, i) => {
          const on = picked.includes(s.id);
          return (
            <Row key={s.id} first={i === 0} label={`${s.name}, ${on ? 'chosen' : 'not chosen'}`} onPress={() => toggle(s.id)}>
              <Icon name={on ? 'check_box' : 'check_box_outline_blank'} color={on ? 'brandInk' : 'muted'} />
              <Txt size={16} weight={on ? 'bold' : 'semibold'} style={{ flex: 1 }}>{s.name}</Txt>
            </Row>
          );
        })}
      </Card>
      <SaveError error={save.error} />
    </SettingsPage>
  );
}
