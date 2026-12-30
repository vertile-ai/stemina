// Root of the native app: fonts, the query client, the look (island, christmas, dark or light; theme.ts lookOf), and
// the sign-in gate. Signed out shows /sign-in. Signed in and set up shows the tabs and the full-screen study screens;
// signed in but not set up (`me.profile.onboarded` false, as apps/web/src/app/session.tsx) shows /onboarding. Settings (and its Profile screen)
// opens in both. A guard that flips sends its screens to `redirectTo`; without one, expo-router falls back to the first
// open route in its own file-name order (groups first, then the shortest name), which would pick /settings over
// /onboarding, so the signed-in groups name where to go.
import { Geist_400Regular, Geist_500Medium, Geist_600SemiBold, Geist_700Bold } from '@expo-google-fonts/geist';
import { Unbounded_800ExtraBold } from '@expo-google-fonts/unbounded';
import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, router, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import { View, useColorScheme } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SignedOut, loadTokens } from '../auth';
import { takeLaunchLink } from '../launch';
import { queryClient } from '../query';
import { meQuery } from '../session';
import { loadVibration } from '../vibration';
import { ISLAND, ThemeContext, font, lookOf, themeOf } from '../theme';
import { ErrorState, Loading } from '../ui';
import { LevelUp } from '../ui/LevelUp';

export default function Root() {
  const [fonts] = useFonts({
    [font.regular]: Geist_400Regular,
    [font.medium]: Geist_500Medium,
    [font.semibold]: Geist_600SemiBold,
    [font.bold]: Geist_700Bold,
    [font.display]: Unbounded_800ExtraBold,
    [font.lilita]: require('../../assets/fonts/lilita-one.ttf'),
    [font.icon]: require('../../assets/fonts/material-symbols-rounded.ttf'),
  });
  const [tokens, setTokens] = useState(false);
  useEffect(() => void loadTokens().finally(() => setTokens(true)), []);
  useEffect(() => void loadVibration().catch(() => {}), []);
  return (
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider>{fonts && tokens ? <Gate /> : <View style={{ flex: 1, backgroundColor: ISLAND.bg }} />}</SafeAreaProvider>
    </QueryClientProvider>
  );
}

function Gate() {
  const q = useQuery(meQuery);
  const system = useColorScheme();
  const look = lookOf(q.error instanceof SignedOut ? undefined : q.data, system);
  const theme = useMemo(() => themeOf(look), [look]);
  const { c, dark } = theme;
  const nav = useMemo(() => {
    const base = dark ? DarkTheme : DefaultTheme;
    return { ...base, colors: { ...base.colors, background: c.bg, card: c.surface, text: c.ink, border: c.line, primary: c.brand } };
  }, [dark, c]);
  const signedOut = q.error instanceof SignedOut;
  const signedIn = !!q.data && !signedOut;
  const onboarded = signedIn && !!q.data?.profile.onboarded;
  // The Stack mounts only once `me` has loaded, so a cold-start link (/settings, /companions, a notification) would land
  // on the first tab. Open the launch link once the learner is in and set up (also after signing in), since its targets
  // are guarded until then.
  useEffect(() => {
    if (!onboarded) return;
    void takeLaunchLink().then((link) => {
      if (link?.path) router.navigate({ pathname: `/${link.path}`, params: link.queryParams ?? {} } as Href);
    });
  }, [onboarded]);

  return (
    <ThemeContext.Provider value={theme}>
      <ThemeProvider value={nav}>
        <StatusBar style={dark ? 'light' : 'dark'} />
        {q.isPending ? (
          <View style={{ flex: 1, backgroundColor: c.bg }}><Loading /></View>
        ) : q.error && !signedOut && !q.data ? (
          // Only when `me` never loaded: a failed background refetch keeps the screens (and a running lesson or match).
          <View style={{ flex: 1, backgroundColor: c.bg, justifyContent: 'center', padding: 16 }}>
            <ErrorState error={q.error} retry={() => q.refetch()} />
          </View>
        ) : (
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
            <Stack.Protected guard={signedIn}>
              <Stack.Protected guard={onboarded} redirectTo="/onboarding">
                <Stack.Screen name="(tabs)" />
                <Stack.Screen name="concept" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.6, 1], sheetGrabberVisible: true, sheetCornerRadius: 24,
                  contentStyle: { backgroundColor: c.surface } }} />
                <Stack.Screen name="lesson/[id]" />
                <Stack.Screen name="set/[id]" />
                <Stack.Screen name="arena/queue" options={{ gestureEnabled: false }} />
                <Stack.Screen name="arena/[id]" options={{ gestureEnabled: false }} />
                <Stack.Screen name="mina" />
                <Stack.Screen name="companions" />
                <Stack.Screen name="reveal" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
                <Stack.Screen name="settings/school" />
                <Stack.Screen name="settings/state" />
                <Stack.Screen name="settings/subjects" />
                <Stack.Screen name="settings/companion-name" />
              </Stack.Protected>
              <Stack.Protected guard={!onboarded} redirectTo="/">
                <Stack.Screen name="onboarding" />
              </Stack.Protected>
              <Stack.Screen name="settings" />
              <Stack.Screen name="settings/profile" />
              <Stack.Screen name="settings/delete-account" />
              {/* Development gallery. Guarded: an open route here would be the signed-out start instead of /sign-in. */}
              <Stack.Screen name="ui" />
            </Stack.Protected>
            <Stack.Protected guard={!signedIn} redirectTo={onboarded ? '/' : '/onboarding'}>
              <Stack.Screen name="sign-in" />
            </Stack.Protected>
          </Stack>
        )}
        <LevelUp me={signedIn ? q.data : undefined} />
      </ThemeProvider>
    </ThemeContext.Provider>
  );
}
