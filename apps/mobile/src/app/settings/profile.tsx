// Settings → Profile: the learner's name and Arena handle (PATCH /api/profile, as the web's Settings → Account), and
// their friend code to share. Open before onboarding too, like Settings.
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Share, View } from 'react-native';
import { meQuery, useMe, useSaveProfile } from '../../session';
import { Field, SaveError, SettingsPage } from '../../settings-page';
import { Button, Card, Icon, IconButton, Txt } from '../../ui';

export default function Profile() {
  const me = useMe();
  const qc = useQueryClient();
  const save = useSaveProfile();
  const [name, setName] = useState(me.user.name);
  const [handle, setHandle] = useState(me.profile.handle);
  const newName = name.trim();
  const newHandle = handle.trim().toLowerCase();
  const valid = newName.length >= 1 && newName.length <= 40 && /^[a-z0-9_]{2,20}$/.test(newHandle);
  const changed = newName !== me.user.name || newHandle !== me.profile.handle;
  const code = me.profile.friendCode;

  async function submit() {
    if (!valid || !changed || save.isPending) return;
    await save.mutateAsync({ ...(newName !== me.user.name && { name: newName }), ...(newHandle !== me.profile.handle && { handle: newHandle }) });
    // The name lives on the user, not the profile the PATCH returns: refetch `me` before going back.
    await qc.invalidateQueries({ queryKey: meQuery.queryKey });
    router.back();
  }

  return (
    <SettingsPage title="Profile">
      <Card style={{ gap: 16 }}>
        <Field label="Name" value={name} onChangeText={(t) => { setName(t); save.reset(); }} maxLength={40} autoComplete="name" textContentType="name" />
        <Field label="Handle" hint="Shown in the Arena. 2–20 letters, numbers or _" value={handle} onChangeText={(t) => { setHandle(t); save.reset(); }} maxLength={20}
          autoCapitalize="none" autoCorrect={false} spellCheck={false} />
        <SaveError error={save.error} />
        <Button title={save.isPending ? 'Saving…' : 'Save'} busy={save.isPending} disabled={!valid || !changed} onPress={() => void submit().catch(() => {})} />
      </Card>

      <Card style={{ gap: 0, paddingVertical: 6 }}>
        <View style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
          <Icon name="group_add" />
          <View style={{ flex: 1 }}>
            <Txt size={16} weight="semibold">Friend code</Txt>
            <Txt size={18} weight="bold" selectable numberOfLines={1} adjustsFontSizeToFit style={{ letterSpacing: 2 }} accessibilityLabel={`Friend code ${code.split('').join(' ')}`}>{code}</Txt>
          </View>
          <IconButton icon="share" label="Share friend code" tone="plain" onPress={() => void Share.share({ message: `My Stemina friend code: ${code}` }).catch(() => {})} />
        </View>
      </Card>
    </SettingsPage>
  );
}
