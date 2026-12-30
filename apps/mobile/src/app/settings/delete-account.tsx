// Settings → Delete account: what closing the account means, then DELETE /api/account behind a native confirm. Open
// before onboarding too, like Settings. Afterwards the same clean-up as Sign out shows the sign-in screen.
import { ACCOUNT_ERASE_DAYS } from '@app/shared';
import { useMutation } from '@tanstack/react-query';
import { Alert, Linking, View } from 'react-native';
import { api } from '../../auth';
import { useSignOut } from '../../session';
import { SaveError, SettingsPage } from '../../settings-page';
import { Button, Card, Icon, Txt } from '../../ui';

const FACTS: [icon: string, text: string][] = [
  ['logout', 'Your account closes straight away and you are signed out on every device.'],
  ['visibility_off', 'Other learners no longer see you in leaderboards or friends.'],
  ['delete', `After ${ACCOUNT_ERASE_DAYS} days we permanently erase your account and all its data.`],
];

export default function DeleteAccount() {
  const signOut = useSignOut();
  const del = useMutation({
    mutationFn: () => api('/api/account', { method: 'DELETE' }),
    onSuccess: () => signOut(),
  });
  const confirm = () =>
    Alert.alert('Delete your account?', `Your account closes now and is permanently erased after ${ACCOUNT_ERASE_DAYS} days.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => del.mutate() },
    ]);
  return (
    <SettingsPage title="Delete account">
      <Card style={{ gap: 14 }}>
        {FACTS.map(([icon, text]) => (
          <View key={icon} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
            <Icon name={icon} />
            <Txt size={16} style={{ flex: 1 }}>{text}</Txt>
          </View>
        ))}
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
          <Icon name="mail" />
          <Txt size={16} style={{ flex: 1 }}>
            Changed your mind? Within {ACCOUNT_ERASE_DAYS} days, email{' '}
            <Txt size={16} weight="semibold" color="brandInk" accessibilityRole="link" onPress={() => void Linking.openURL('mailto:hello@stemina.com.au')}>hello@stemina.com.au</Txt> to get it back.
          </Txt>
        </View>
      </Card>
      <SaveError error={del.error} />
      <Button title="Delete account" icon="delete" tone="weak" busy={del.isPending} disabled={del.isPending} onPress={confirm} />
    </SettingsPage>
  );
}
