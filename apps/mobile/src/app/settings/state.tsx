// Settings → State: the learner's state (the state leaderboard, the school calendar and senior subjects), PATCH /api/profile.
import { router } from 'expo-router';
import { useMe, useSaveProfile } from '../../session';
import { STATE_NAMES, SaveError, SettingsPage } from '../../settings-page';
import { Card, Icon, Row, Txt } from '../../ui';

export default function State() {
  const current = useMe().profile.state;
  const save = useSaveProfile();
  return (
    <SettingsPage title="State">
      <Card style={{ gap: 0, paddingVertical: 6 }}>
        {Object.entries(STATE_NAMES).map(([code, name], i) => {
          const on = code === current;
          return (
            <Row key={code} first={i === 0} label={on ? `${name}, selected` : name}
              onPress={() => { if (on) router.back(); else if (!save.isPending) save.mutate({ state: code }, { onSuccess: () => router.back() }); }}>
              <Txt size={14} weight="bold" color="muted" style={{ width: 40 }}>{code}</Txt>
              <Txt size={16} weight={on ? 'bold' : 'semibold'} style={{ flex: 1 }}>{name}</Txt>
              {on ? <Icon name="check" size={22} color="brandInk" /> : save.isPending && save.variables?.state === code && <Txt size={13} color="muted">Saving…</Txt>}
            </Row>
          );
        })}
      </Card>
      <SaveError error={save.error} />
    </SettingsPage>
  );
}
