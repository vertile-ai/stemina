// First-run setup, as apps/web/src/screens/onboarding/Onboarding.tsx: the learner's school (searched in the school
// directory or typed as entered) and year level. The root gate shows it while `me.profile.onboarded` is false, and swaps
// to the tabs once it is saved. The gear keeps sign out and account deletion reachable.
// The fields are shared with Settings → School and year (school-year.tsx). Data: POST /api/onboarding.
import type { OnboardingInput } from '@app/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '../auth';
import { useSchoolYear } from '../school-year';
import { useMe } from '../session';
import { useTheme } from '../theme';
import { Button, Icon, IconButton, Title, Txt, Wordmark } from '../ui';

export default function Onboarding() {
  const profile = useMe().profile;
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const { fields, ready, input } = useSchoolYear(profile);
  const save = useMutation({
    mutationFn: (body: OnboardingInput) => api<{ ok: true }>('/api/onboarding', { body }),
    // Everything cached before setup is stale. This waits for the active `me` refetch; once it says onboarded, the root
    // gate shows the tabs.
    onSuccess: () => qc.invalidateQueries(),
  });

  function next() {
    if (!ready) return;
    save.mutate(input());
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" alwaysBounceVertical={false} contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16, paddingHorizontal: 16, gap: 20 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, marginBottom: 4 }}>
          <Wordmark width={112} />
          <IconButton icon="settings" label="Settings" onPress={() => router.push('/settings')} />
        </View>
        <Title size={34}>Where do you study?</Title>

        {fields}

        <View style={{ flexGrow: 1 }} />
        {save.error && (
          <View accessibilityRole="alert" style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Icon name="error" size={18} color="weak" />
            <Txt size={14} weight="semibold" color="weak" style={{ flex: 1 }}>{save.error.message}</Txt>
          </View>
        )}
        <Button title={save.isPending ? 'Saving…' : 'Start learning'} busy={save.isPending} disabled={!ready} onPress={next}
          trailing={save.isPending ? undefined : <Icon name="arrow_forward" size={24} color={ready ? 'onBrand' : 'muted'} />} />
      </ScrollView>
      {/* With the keyboard up the page scrolls: keep the clock readable. */}
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: c.bg, opacity: 0.94 }} />
    </KeyboardAvoidingView>
  );
}
