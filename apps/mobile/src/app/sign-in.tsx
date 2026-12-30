// Sign in and sign up, the flows of the old App.tsx: Google, email code, password, create account. Email is
// the one primary action; Google is secondary. Drawn as the island coast (signed out is always island): wordmark plate and
// outlined tagline over the coast and its train, and the form on a sheet at the bottom.
import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Keyboard, KeyboardAvoidingView, Linking, Platform, ScrollView, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { API_URL, clearSignInNotice, loginMethods, sendCode, signIn, signInNotice, signUp, signInSocial } from '../auth';
import { meQuery } from '../session';
import { font, useTheme } from '../theme';
import { Button, Icon, Title, Txt, Wordmark } from '../ui';

const COAST = require('../../../web/public/assets/island/coast.webp');

export default function SignIn() {
  const { c, dark } = useTheme();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const [isUp, setIsUp] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [resource, setResource] = useState('');
  const [methods, setMethods] = useState<string[] | null>(null);
  const [method, setMethod] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  // Why the app signed out (a deleted account), shown once.
  const [error, setError] = useState(signInNotice);
  useEffect(clearSignInNotice, []);
  const [notice, setNotice] = useState('');

  // With the keyboard up, scroll so the main button sits just above it (at large text it was hidden under the keyboard).
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const viewH = useRef(0);
  const actionBottom = useRef(0);
  const sheetY = useRef(0);
  const emailRef = useRef<ComponentRef<typeof TextInput>>(null);
  // The coast fills the space above the sheet, so the train always runs along the sheet's top edge. It keeps its size
  // while typing: the keyboard shrinks the page, and the picture should not jump.
  // With the keyboard up the header gives its picture space back, so the whole logo stays on screen.
  const [typing, setTyping] = useState(false);
  const [artH, setArtH] = useState(0);
  const coast = <Image source={COAST} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: artH }} contentFit="cover" contentPosition={{ left: '57%', top: '100%' }} transition={0} accessibilityIgnoresInvertColors />;
  const reveal = () => {
    const y = sheetY.current + actionBottom.current - viewH.current + 16;
    if (Keyboard.isVisible() && y > 0) scroll.current?.scrollTo({ y, animated: true });
  };
  useEffect(() => {
    const subs = [
      Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setTyping(true)),
      Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setTyping(false)),
      Keyboard.addListener('keyboardDidShow', () => requestAnimationFrame(reveal)),
    ];
    return () => subs.forEach((sub) => sub.remove());
  }, []);
  const fontScale = useWindowDimensions().fontScale;

  // Reset, not refetch: the last person's `me` must not show if this request fails.
  const done = () => qc.resetQueries({ queryKey: meQuery.queryKey });
  const clearMethod = () => { setMethods(null); setMethod(''); setPassword(''); };
  const run = (key: string, action: () => Promise<unknown>) => {
    setBusy(key);
    setError('');
    setNotice('');
    void action().catch((e: Error) => setError(e.message)).finally(() => setBusy(null));
  };
  const social = () => run('google', async () => { await signInSocial('google', resource || API_URL); clearMethod(); await done(); });
  const choose = (id: string) => run(id, async () => {
    if (id === 'google') { await signInSocial(id, resource); clearMethod(); await done(); return; }
    if (id === 'email-otp') await sendCode(email);
    setMethod(id);
  });
  // `typed` is the field's own text from onSubmitEditing: Return can fire before the last keystrokes reach state, which
  // sent a cut-off email (an unknown address the dev server could not look up).
  const submit = (typed?: string) => run('submit', async () => {
    const em = (typed ?? email).trim();
    if (typed != null) setEmail(em);
    if (isUp) { await signUp(name, em, password); setIsUp(false); clearMethod(); setNotice('Check your email for a verification link, then sign in.'); }
    else if (!methods) {
      const intent = await loginMethods(em);
      // One way in needs no choice. Google still gets its own button, since it leaves the app.
      const only = intent.methods.length === 1 && intent.methods[0] !== 'google' ? intent.methods[0] : '';
      if (only === 'email-otp') await sendCode(em);
      setMethods(intent.methods); setResource(intent.resource); setMethod(only);
    }
    else { await signIn(em, password, method); clearMethod(); await done(); }
  });

  const caret = { selectionColor: c.brandInk, cursorColor: c.brandInk };
  const input = { minHeight: Math.max(54, Math.ceil(17 * fontScale * 1.3) + 24), paddingHorizontal: 16, borderRadius: 16, borderWidth: 2, borderColor: c.lineStrong, backgroundColor: c.surface, color: c.ink, fontSize: 17, fontFamily: font.medium } as const;
  const showSecret = isUp || !!method;
  const showSubmit = isUp || !methods || !!method;
  const legal = (label: string, url: string) => (
    <Txt size={13} weight="semibold" color="brandInk" lineHeight={20} accessibilityRole="link" onPress={() => void Linking.openURL(url)}>{label}</Txt>
  );
  const methodLabel = (id: string) => (id === 'email-otp' ? 'Email me a code' : id === 'password' ? 'Use password' : 'Continue with Google');
  const methodIcon = (id: string) => (id === 'email-otp' ? 'mail' : id === 'password' ? 'password' : 'login');

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {coast}
      <ScrollView ref={scroll} onLayout={(e) => { viewH.current = e.nativeEvent.layout.height; }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 12 }}>
        <View style={{ flexGrow: 1, alignItems: 'center', paddingHorizontal: 16, paddingBottom: typing ? 18 : 132 }}>
          <View style={{ borderRadius: 22, paddingBottom: 5, backgroundColor: c.lineStrong }}>
            <View style={{ paddingTop: 16, paddingBottom: 13, paddingHorizontal: 20, borderRadius: 22, backgroundColor: '#ffffff' }}>
              <Wordmark width={196} />
            </View>
          </View>
          {!(typing && (isUp || methods)) && <View accessible accessibilityRole="header" accessibilityLabel="Play to learn. Learn via play." style={{ marginTop: 16, alignSelf: 'stretch' }}>
            <Title size={43} hero align="center" header={false}>Play to learn.</Title>
            <Title size={43} hero align="center" header={false} fill="#ffe765">Learn via play.</Title>
          </View>}
        </View>
        <View onLayout={(e) => { const { y } = e.nativeEvent.layout; sheetY.current = y; if (!typing) setArtH(y + 36); }} style={{ backgroundColor: c.bg, borderTopLeftRadius: 30, borderTopRightRadius: 30,
          paddingTop: 22, paddingHorizontal: 20, paddingBottom: insets.bottom, gap: 14 }}>
        <View style={{ gap: 12 }} onLayout={(e) => { actionBottom.current = e.nativeEvent.layout.y + e.nativeEvent.layout.height; reveal(); }}>
          {!!error && (
            <View accessibilityRole="alert" style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
              <Icon name="error" size={20} color="weak" />
              <Txt size={14} weight="semibold" color="weak" style={{ flex: 1 }}>{error}</Txt>
            </View>
          )}
          {!!notice && (
            <View accessibilityRole="alert" style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
              <Icon name="mail" size={20} color="success" />
              <Txt size={14} weight="semibold" color="ink" style={{ flex: 1 }}>{notice}</Txt>
            </View>
          )}
          {isUp && (
            <TextInput {...caret} style={input} placeholder="Name" placeholderTextColor={c.muted} keyboardAppearance={dark ? 'dark' : 'light'} autoComplete="name" textContentType="name" value={name} onChangeText={(t) => { setName(t); setError(''); }} accessibilityLabel="Name" />
          )}
          <TextInput {...caret} ref={emailRef} style={[input, methods && { color: c.muted }]} placeholder="Email" placeholderTextColor={c.muted} keyboardAppearance={dark ? 'dark' : 'light'} autoCapitalize="none" autoCorrect={false} spellCheck={false} autoComplete="email" textContentType="emailAddress"
            keyboardType="email-address" editable={!busy && !methods} value={email} onChangeText={(t) => { setEmail(t); setError(''); }} accessibilityLabel="Email"
            returnKeyType={showSubmit && !showSecret ? 'go' : 'next'} onSubmitEditing={(e) => { if (!methods && !isUp && e.nativeEvent.text.trim()) submit(e.nativeEvent.text); }} />
          {methods && !method && !methods.length && (
            <Txt size={14} color="ink2">No sign-in method is available. Check the email or create an account.</Txt>
          )}
          {methods && !method && methods.map((id) => (
            <Button key={id} title={methodLabel(id)} icon={methodIcon(id)} variant={id === methods[0] ? 'primary' : 'secondary'} busy={busy === id} disabled={!!busy} onPress={() => choose(id)} />
          ))}
          {showSecret && (
            <TextInput {...caret} key={method} style={input} placeholder={method === 'email-otp' ? 'Code from your email' : 'Password'} placeholderTextColor={c.muted} keyboardAppearance={dark ? 'dark' : 'light'}
              secureTextEntry={method !== 'email-otp'} keyboardType={method === 'email-otp' ? 'number-pad' : 'default'}
              autoComplete={method === 'email-otp' ? 'one-time-code' : isUp ? 'new-password' : 'current-password'}
              textContentType={method === 'email-otp' ? 'oneTimeCode' : isUp ? 'newPassword' : 'password'}
              autoFocus={!isUp} value={password} onChangeText={(t) => { setPassword(t); setError(''); }} accessibilityLabel={method === 'email-otp' ? 'Code from your email' : 'Password'}
              returnKeyType="go" onSubmitEditing={() => submit()} />
          )}
          {showSubmit && (
            <Button title={isUp ? 'Create account' : method ? 'Sign in' : 'Continue'} busy={busy === 'submit'} disabled={!!busy} onPress={() => (email.trim() ? submit() : emailRef.current?.focus())} />
          )}
          {methods && <Button title="Back" variant="quiet" size="md" disabled={!!busy} onPress={clearMethod} />}
        </View>

        {!isUp && !methods && (
          <View style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1, height: 1, backgroundColor: c.line }} />
              <Txt size={13} color="muted">or</Txt>
              <View style={{ flex: 1, height: 1, backgroundColor: c.line }} />
            </View>
            <Button title="Continue with Google" leading={<GoogleMark />} variant="secondary" busy={busy === 'google'} disabled={!!busy} onPress={() => social()} />
          </View>
        )}

        {!methods && (
          <Txt size={13} color="muted" lineHeight={20} style={{ textAlign: 'center' }}>
            By continuing, you agree to the{' \n'}{legal('Terms of Use', 'https://stemina.com.au/terms/')} and {legal('Privacy Policy', 'https://stemina.com.au/privacy/')}
          </Txt>
        )}

        {!methods && <Button title={isUp ? 'Sign in' : 'Create account'} variant="quiet" size="md" disabled={!!busy}
          onPress={() => { setIsUp(!isUp); setError(''); setNotice(''); }} />}

        <Txt size={13} weight="semibold" color="muted" accessibilityRole="link" onPress={() => void Linking.openURL('mailto:hello@stemina.com.au')}
          style={{ alignSelf: 'center', paddingVertical: 12, paddingHorizontal: 12, marginTop: -14 }}>Contact</Txt>
        </View>
      </ScrollView>
      {/* With the keyboard up the page scrolls: keep the title off the clock. */}
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, overflow: 'hidden' }}>{coast}</View>
    </KeyboardAvoidingView>
  );
}

/** Google's own four-colour G, as its sign-in branding asks. */
function GoogleMark() {
  return (
    <Svg width={20} height={20} viewBox="0 0 48 48">
      <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </Svg>
  );
}
