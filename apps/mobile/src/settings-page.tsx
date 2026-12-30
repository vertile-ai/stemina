// The frame of a screen under Settings (app/settings/*): the same header, scroll view and christmas-only scene as Settings.
import { SENIOR_SUBJECTS, SYSTEM_OF, type StateCode } from '@app/shared';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { TextInput, View, useWindowDimensions, type TextInputProps } from 'react-native';
import { font, useTheme } from './theme';
import { Icon, IconButton, Screen, Title, Txt } from './ui';

/** The values of `profile.state` (PATCH /api/profile accepts these codes). */
export const STATE_NAMES: Record<string, string> = {
  SA: 'South Australia', NT: 'Northern Territory', VIC: 'Victoria', NSW: 'New South Wales', QLD: 'Queensland',
  WA: 'Western Australia', TAS: 'Tasmania', ACT: 'Australian Capital Territory',
};

/** The senior subjects a learner's state offers, empty when the state has no system. */
export const seniorSubjectsOf = (state: string | null) => {
  const system = SYSTEM_OF[state?.toLowerCase() as StateCode];
  return system ? SENIOR_SUBJECTS.filter((s) => s.system === system) : [];
};

export function SettingsPage({ title, children, footer }: { title: string; children: ReactNode; footer?: ReactNode }) {
  const christmas = useTheme().look === 'christmas';
  return (
    <Screen scene={christmas ? 'settings' : undefined} gap={16} footer={footer}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconButton icon="arrow_back" label="Back" onPress={() => router.back()} />
        <Title size={30} hero={christmas} style={{ flex: 1 }}>{title}</Title>
      </View>
      {children}
    </Screen>
  );
}

/** A labelled text field with an optional hint under it (Profile, Mina's name). */
export function Field({ label, hint, ...input }: TextInputProps & { label: string; hint?: string }) {
  const { c, dark } = useTheme();
  const { fontScale } = useWindowDimensions();
  return (
    <View style={{ gap: 6 }}>
      <Txt size={14} weight="semibold" color="ink2">{label}</Txt>
      <TextInput accessibilityLabel={label} accessibilityHint={hint} placeholderTextColor={c.muted} selectionColor={c.brandInk} cursorColor={c.brandInk} keyboardAppearance={dark ? 'dark' : 'light'} {...input}
        style={{ minHeight: Math.max(54, Math.ceil(17 * fontScale * 1.3) + 24), paddingHorizontal: 16, borderRadius: 16, borderWidth: 2, borderColor: c.lineStrong,
          backgroundColor: c.surface, color: c.ink, fontSize: 17, fontFamily: font.medium }} />
      {!!hint && <Txt size={13} color="muted">{hint}</Txt>}
    </View>
  );
}

/** A save error, with an icon so it does not rely on colour. */
export function SaveError({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <View accessibilityRole="alert" style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
      <Icon name="error" size={18} color="weak" />
      <Txt size={14} weight="semibold" color="weak" style={{ flex: 1 }}>{(error as Error).message}</Txt>
    </View>
  );
}
