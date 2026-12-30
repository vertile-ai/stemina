// Settings, behind the gear on Me, as grouped rows that each show their current value: the profile (name, handle,
// friend code) and sign-in emails; once onboarded, learning (school and year, state, senior subjects) and Mina (tutor
// style, name); the app (theme, skins, vibration, email reminders); contact and account deletion; then sign out in red. The legal links
// and the app version stay fixed at the bottom. Sub-screens live in app/settings/.
import { DEFAULT_COMPANION_ID, SENIOR_SUBJECTS, TUTOR_STYLES, skinCatalog, type EmailReminders, type TutorStyle } from '@app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { useState } from 'react';
import { Linking, Switch, View } from 'react-native';
import { router } from 'expo-router';
import { api } from '../auth';
import { useMe, useSaveProfile, useSignOut } from '../session';
import { STATE_NAMES, seniorSubjectsOf } from '../settings-page';
import { useTheme } from '../theme';
import { saveVibration } from '../vibration';
import { Card, ChampionFace, Chevron, Icon, IconButton, LegalLinks, Row, Screen, Switcher, Title, Txt, hapticsOn, useLargeText } from '../ui';

const THEMES = [
  { key: 'system', label: 'System', icon: 'contrast' },
  { key: 'light', label: 'Light', icon: 'light_mode' },
  { key: 'dark', label: 'Dark', icon: 'dark_mode' },
] as const;

/** The same names and descriptions as the web (Companions.tsx). */
const STYLE: Record<TutorStyle, { icon: string; label: string; about: string }> = {
  coach: { icon: 'sports', label: 'Coach', about: 'Encouraging, step-by-step hints' },
  socratic: { icon: 'psychology_alt', label: 'Socratic', about: 'Guiding questions, never the answer first' },
  direct: { icon: 'bolt', label: 'Direct', about: 'The shortest correct explanation' },
};

/** A row's title with its current value under it, muted. */
function Value({ title, value, wide }: { title: string; value: string; wide?: boolean }) {
  const large = useLargeText();
  return (
    <View style={{ flex: 1, ...(wide && { flexBasis: '70%' }) }}>
      <Txt size={16} weight="semibold">{title}</Txt>
      <Txt size={14} color="muted" numberOfLines={large ? 3 : 1}>{value}</Txt>
    </View>
  );
}

export default function Settings() {
  const me = useMe();
  const { c, look } = useTheme();
  const christmas = look === 'christmas';
  const save = useSaveProfile();
  const saveStyle = useSaveProfile();
  const [vibration, setVibration] = useState(hapticsOn);
  const signOut = useSignOut();
  const [emailsBusy, setEmailsBusy] = useState(false);
  const [error, setError] = useState('');
  const large = useLargeText();
  // At the largest text sizes a switch goes under its label, which would otherwise break inside words.
  const wrap = large ? { flexWrap: 'wrap' as const } : undefined;
  const qc = useQueryClient();
  // Reminder emails go to the current contact address; without one the row is hidden.
  const reminders = useQuery({ queryKey: ['email-reminders'], queryFn: () => api<EmailReminders>('/api/email-reminders'), enabled: !!me.user.email });
  const setReminders = useMutation({
    mutationFn: (on: boolean) => api<EmailReminders>('/api/email-reminders', { method: 'PUT', body: { on } }),
    onSuccess: (r) => qc.setQueryData(['email-reminders'], r),
  });
  const remindersOn = setReminders.isPending ? setReminders.variables : reminders.data?.on;
  const remindersError = reminders.error ?? setReminders.error;
  const p = me.profile;
  const companion = p.equippedCompanionId ?? DEFAULT_COMPANION_ID;
  const style = (saveStyle.isPending && saveStyle.variables?.tutorStyle) || p.tutorStyle;
  const skin = skinCatalog(me.flags?.christmasSkin).choices.find((s) => s.id === look)?.name ?? 'Classic';
  const school = [p.schoolName, p.courseLabel].filter(Boolean).join(' · ') || 'Not set';
  const state = p.state ? STATE_NAMES[p.state] ?? p.state : 'Not set';
  // A school from the directory decides the state: shown, not changed here.
  const stateBySchool = p.schoolDirectoryId != null && !!p.state;
  const offersSubjects = (p.schoolYear ?? 0) >= 11 && seniorSubjectsOf(p.state).length > 0;
  const subjects = p.seniorSubjectIds.map((id) => SENIOR_SUBJECTS.find((s) => s.id === id)?.name).filter(Boolean).join(', ') || 'None chosen';
  const version = Constants.expoConfig?.version;

  async function openAccountEmails() {
    setEmailsBusy(true);
    setError('');
    try {
      if (!me.accountEmailsUrl) throw new Error('Account settings are unavailable.');
      // The API binds this one-use hosted URL to the current mobile bearer; never open an anonymous Vertile page.
      const result = await api<{ url: string }>('/api/session/account-emails', { method: 'POST' });
      if (!result.url) throw new Error('Account settings are unavailable.');
      await Linking.openURL(result.url);
    } catch (e) {
      setError((e as Error).message || 'Could not open account settings.');
    } finally {
      setEmailsBusy(false);
    }
  }

  const legal = (
    <View style={{ paddingBottom: 8 }}>
      <LegalLinks />
      {!!version && <Txt size={12} color="muted" style={{ textAlign: 'center' }}>Version {version}</Txt>}
    </View>
  );

  return (
    // Fixed at the bottom, except at the largest text sizes, where it would take a third of the screen.
    <Screen scene={christmas ? 'settings' : undefined} gap={16} footer={large ? undefined : legal}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconButton icon="arrow_back" label="Back" onPress={() => router.back()} />
        <Title size={30} hero={christmas} style={{ flex: 1 }}>Settings</Title>
      </View>

      <Card style={{ gap: 0, paddingVertical: 6 }}>
        <Row first style={{ minHeight: 76 }} onPress={() => router.push('/settings/profile')} label={`Profile, ${me.user.name}${p.handle ? `, @${p.handle}` : ''}. Edit`}>
          <View style={{ width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: c.selected }}>
            <ChampionFace id={companion} size={48} />
          </View>
          <View style={{ flex: 1 }}>
            {/* Title stops growing at 1.3x; at the largest text sizes the name must not end up smaller than the row's text. */}
            {large ? <Txt size={20} weight="bold" numberOfLines={2}>{me.user.name}</Txt> : <Title size={22} numberOfLines={1}>{me.user.name}</Title>}
            {!!p.handle && <Txt size={14} color="muted" numberOfLines={1}>@{p.handle}</Txt>}
          </View>
          <Chevron />
        </Row>
        <Row onPress={() => { if (!emailsBusy) void openAccountEmails(); }} label={`Sign-in emails, ${me.user.email ?? 'none linked yet'}. Manage`}>
          <Icon name="mail" />
          <View style={{ flex: 1 }}>
            <Txt size={16} weight="semibold">Sign-in emails</Txt>
            <Txt size={14} color="muted" numberOfLines={1}>{emailsBusy ? 'Opening…' : me.user.email ?? 'None linked yet'}</Txt>
          </View>
          <Icon name="open_in_new" size={20} />
        </Row>
        {!!error && <Txt size={13} weight="semibold" color="weak" accessibilityRole="alert" style={{ paddingBottom: 10 }}>{error}</Txt>}
      </Card>

      {p.onboarded && (
        <Card style={{ gap: 0, paddingVertical: 6 }}>
          <Row first onPress={() => router.push('/settings/school')} label={`School and year, ${school}. Change`}>
            <Icon name="school" />
            <Value title="School and year" value={school} />
            <Chevron />
          </Row>
          {stateBySchool ? (
            <Row label={`State, ${state}, set by your school`}>
              <Icon name="location_on" />
              <Value title="State" value={`${state} · set by your school`} />
            </Row>
          ) : (
            <Row onPress={() => router.push('/settings/state')} label={`State, ${state}. Change`}>
              <Icon name="location_on" />
              <Value title="State" value={state} />
              <Chevron />
            </Row>
          )}
          {offersSubjects && (
            <Row onPress={() => router.push('/settings/subjects')} label={`Senior subjects, ${subjects}. Change`}>
              <Icon name="menu_book" />
              <Value title="Senior subjects" value={subjects} />
              <Chevron />
            </Row>
          )}
        </Card>
      )}

      {p.onboarded && (
        <Card style={{ gap: 4, paddingVertical: 6 }}>
          <Row first>
            <Icon name={STYLE[style].icon} />
            <Value title="Tutor style" value={STYLE[style].about} />
          </Row>
          <Switcher label="Tutor style" value={style} onChange={(s) => { if (s !== style) saveStyle.mutate({ tutorStyle: s }); }} disabled={saveStyle.isPending}
            items={TUTOR_STYLES.map((s) => ({ key: s, label: STYLE[s].label, icon: STYLE[s].icon, a11y: `${STYLE[s].label}: ${STYLE[s].about}` }))} />
          {saveStyle.error && <Txt size={13} weight="semibold" color="weak" accessibilityRole="alert">{(saveStyle.error as Error).message}</Txt>}
          {!!p.equippedCompanionId && (
            <Row onPress={() => router.push('/settings/companion-name')} label={`Tutor's name, ${p.companionName}. Rename`} style={{ marginTop: 4 }}>
              <ChampionFace id={companion} size={28} />
              <Value title="Name" value={p.companionName} />
              <Chevron />
            </Row>
          )}
        </Card>
      )}

      <Card style={{ gap: 4, paddingVertical: 6 }}>
        <Row first>
          <Icon name="palette" />
          {/* A release skin has its own colours: choosing a theme takes the skin off. */}
          <Value title="Theme" value={p.skin === 'classic' ? THEMES.find((t) => t.key === p.theme)!.label : `Choosing one replaces ${skin}`} />
        </Row>
        <Switcher label="Theme" value={p.skin === 'classic' ? p.theme : null} onChange={(theme) => save.mutate({ skin: 'classic', theme })} disabled={save.isPending}
          items={THEMES.map((t) => ({ ...t, a11y: `${t.label} theme` }))} />
        {save.error && <Txt size={13} weight="semibold" color="weak">{(save.error as Error).message}</Txt>}
        {p.onboarded && (
          <Row onPress={() => router.navigate('/me')} label={`Skins, ${skin}. Open on Me`} style={{ marginTop: 4 }}>
            <Icon name="checkroom" />
            <Value title="Skins" value={skin} />
            <Chevron />
          </Row>
        )}
        <Row style={wrap}>
          <Icon name="mobile_vibrate" />
          <Value wide={large} title="Vibration" value={vibration ? 'On' : 'Off'} />
          <Switch value={vibration} accessibilityLabel="Vibration" trackColor={{ true: c.brand, false: c.lineStrong }} ios_backgroundColor={c.lineStrong}
            onValueChange={(on) => { setVibration(on); void saveVibration(on); }} />
        </Row>
        {!!me.user.email && reminders.data?.email !== null && (
          <Row style={wrap}>
            <Icon name="notifications" />
            <Value wide={large} title="Email reminders" value={reminders.isPending ? 'Loading…' : reminders.error ? 'Could not load' : remindersOn ? 'On' : 'Off'} />
            <Switch value={!!remindersOn} disabled={!reminders.data || setReminders.isPending} accessibilityLabel="Email reminders" trackColor={{ true: c.brand, false: c.lineStrong }} ios_backgroundColor={c.lineStrong}
              onValueChange={(on) => setReminders.mutate(on)} />
          </Row>
        )}
        {!!remindersError && <Txt size={13} weight="semibold" color="weak" accessibilityRole="alert" style={{ paddingBottom: 10 }}>{(remindersError as Error).message}</Txt>}
      </Card>

      <Card style={{ gap: 0, paddingVertical: 6 }}>
        <Row first onPress={() => void Linking.openURL('mailto:hello@stemina.com.au')} label="Contact us">
          <Icon name="help" />
          <Txt size={16} weight="semibold" style={{ flex: 1 }}>Contact us</Txt>
          <Icon name="open_in_new" size={20} />
        </Row>
        <Row onPress={() => router.push('/settings/delete-account')} label="Delete account">
          <Icon name="delete" />
          <Txt size={16} weight="semibold" style={{ flex: 1 }}>Delete account</Txt>
          <Chevron />
        </Row>
      </Card>

      {/* Leaving the account stands apart from the settings, in red. */}
      <Card style={{ paddingVertical: 6 }}>
        <Row first onPress={() => void signOut()} label="Sign out">
          <Icon name="logout" color="weak" />
          <Txt size={16} weight="bold" color="weak" style={{ flex: 1 }}>Sign out</Txt>
        </Row>
      </Card>
      {large && legal}
    </Screen>
  );
}
