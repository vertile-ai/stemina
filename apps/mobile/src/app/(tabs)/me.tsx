// Me, a place: the look's scene, the learner's champion face with the level badge, name, streak and REP; then level,
// skins (dark, light and the release skins, locked by their study rule as on the web), companions and the gear that
// opens settings (account, legal, sign out). A release skin that is earned and not equipped opens the full-screen reveal.
import { AREA_COURSES, DEFAULT_COMPANION_ID, skinCatalog, skinEnded, skinRuleText, type CompanionView, type Me, type ProfileBadges } from '@app/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import { api } from '../../auth';
import { revealSeen } from '../../seen';
import { useMe, useSaveProfile } from '../../session';
import { font, useTheme, type Look } from '../../theme';
import {
  BADGE_GOALS, BADGE_LEVELS, Card, CardTitle, ChampionFace, Icon, IconButton, Pill, Progress, REP_ART, SKIN_ART, STREAK_ART, Screen, SubjectBadge, Title, Txt, Wordmark, tap, useLargeText,
} from '../../ui';

export default function MeScreen() {
  const me = useMe();
  const p = me.profile;
  const { c, look } = useTheme();
  const qc = useQueryClient();
  const companions = useQuery({ queryKey: ['companions'], queryFn: () => api<CompanionView[]>('/api/companions') });
  const first = me.user.name.split(' ')[0];
  // The handle only shows when it says something the name does not.
  const handle = p.handle && p.handle.toLowerCase() !== first.toLowerCase() ? `@${p.handle}` : null;
  const sub = [p.courseLabel, p.schoolName].filter(Boolean);
  return (
    <Screen scene="me" gap={16} onRefresh={() => Promise.all([['me'], ['companions'], ['profile', 'badges']].map((queryKey) => qc.invalidateQueries({ queryKey })))}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <View style={{ width: 104, height: 104 }}>
          <View style={{ flex: 1, borderRadius: 32, backgroundColor: c.selected, borderWidth: 4, borderColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>
            <ChampionFace id={p.equippedCompanionId ?? DEFAULT_COMPANION_ID} size={84} label={`${p.companionName}, your companion`} />
          </View>
          <View accessible accessibilityLabel={`Level ${p.level.level}`} style={{ position: 'absolute', right: -12, bottom: -8, borderRadius: 13, backgroundColor: c.actBottom }}>
            <View style={{ minWidth: 40, height: 34, paddingHorizontal: 6, borderRadius: 13, borderWidth: 2.5, borderColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>
              <Title size={20} color="onAct" header={false} style={{}}>{String(p.level.level)}</Title>
            </View>
          </View>
        </View>
        <View style={{ flex: 1, gap: 9 }}>
          <Title size={37} hero numberOfLines={1}>{first}</Title>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
            <Pill label={`Study streak: ${p.streakDays} ${p.streakDays === 1 ? 'day' : 'days'}`}>
              <Image source={STREAK_ART} style={{ width: 17, height: 17 }} />
              <Txt size={14} weight="bold" color="streak">{p.streakDays}</Txt>
            </Pill>
            <Pill label={`${p.repBalance.toLocaleString()} REP for ${p.companionName}`}>
              <Image source={REP_ART} style={{ width: 17, height: 17 }} />
              <Txt size={14} weight="bold">{p.repBalance.toLocaleString()}</Txt>
            </Pill>
            {/* The handle rides in a pill so it stays readable over the scene. */}
            {handle && (
              <Pill label={`Handle ${handle}`}>
                <Txt size={14} weight="bold" color="ink2" numberOfLines={1}>{handle}</Txt>
              </Pill>
            )}
          </View>
        </View>
        <View style={{ alignSelf: 'flex-start' }}>
          <IconButton icon="settings" label="Settings" onPress={() => router.push('/settings')} />
        </View>
      </View>
      {sub.length > 0 && (
        <Txt size={14} weight="semibold" color={look === 'island' || look === 'christmas' ? 'ink' : 'ink2'} style={{ marginTop: -4 }}>{sub.join(' · ')}</Txt>
      )}

      <Skins me={me} />
      <Companions q={companions} />
      <Badges />

      <Card>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 12 }}>
          <Title size={22}>{`Level ${p.level.level}`}</Title>
          <Txt size={13} weight="semibold" color="muted">{p.xp.toLocaleString()} XP total</Txt>
        </View>
        <Progress thick value={p.level.percent} label={`${p.level.percent} percent to level ${p.level.level + 1}`} />
        <Txt size={13} color="ink2">{(p.level.need - p.level.into).toLocaleString()} XP to level {p.level.level + 1} · {p.repBalance.toLocaleString()} REP for {p.companionName}</Txt>
      </Card>
    </Screen>
  );
}

function Skins({ me }: { me: Me }) {
  const p = me.profile;
  const { look } = useTheme();
  const save = useSaveProfile();
  const large = useLargeText();
  const { width } = useWindowDimensions();
  const { choices, releases, latest } = skinCatalog(me.flags?.christmasSkin);
  const locked = releases.filter((s) => p.skin !== s.id && p.skinDays[s.id] < s.rule.days);
  // Screen gutters 32, card padding 32 and border 4, gap 14.
  const inner = width - 68;
  const tileW = Math.floor(large ? inner : (inner - 14) / 2);
  return (
    <Card>
      <CardTitle title="Skins" right={save.isPending ? <Txt size={13} weight="semibold" color="muted" accessibilityRole="text">Equipping…</Txt> : undefined} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
        {choices.map((skin) => {
          const id = skin.id as Look;
          const active = id === look;
          const lock = locked.find((s) => s.id === skin.id);
          const status = lock ? (skinEnded(lock.rule) ? 'Ended' : `${p.skinDays[lock.id]}/${lock.rule.days} days`) : active ? 'On' : null;
          const open = () => {
            if (!('rule' in skin)) return save.mutate({ skin: 'classic', theme: skin.id });
            // A release skin gets its reveal the first time only; after that it equips in place, as on the web.
            void revealSeen(skin.id).then((seen) => (seen ? save.mutate({ skin: skin.id }) : router.push({ pathname: '/reveal', params: { skin: skin.id } })));
          };
          return (
            <SkinTile key={skin.id} id={id} name={skin.name} width={tileW} active={active} lock={!!lock} status={status} isNew={'rule' in skin && skin.id === latest.id && !active && !lock}
              disabled={active || !!lock || save.isPending} onPress={open} />
          );
        })}
      </View>
      {locked.map((s) => {
        const days = p.skinDays[s.id];
        const ended = skinEnded(s.rule);
        return (
          <View key={s.id} style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
              <Icon name="lock" size={18} color="muted" />
              <Txt size={14} color="ink2" style={{ flex: 1 }}><Txt size={14} weight="bold">{s.name}</Txt> · {ended ? 'Event ended' : skinRuleText(s.rule)}</Txt>
            </View>
            {!ended && <Progress value={(100 * days) / s.rule.days} label={`${days} of ${s.rule.days} days toward ${s.name}`} />}
          </View>
        );
      })}
      {!!locked.length && <Txt size={13} color="ink2">Lessons and finished practice sets count.</Txt>}
      {save.error && <Txt size={13} weight="semibold" color="weak" accessibilityRole="alert">{(save.error as Error).message}</Txt>}
    </Card>
  );
}

function SkinTile({ id, name, width, active, lock, status, isNew, disabled, onPress }: {
  id: Look; name: string; width: number; active: boolean; lock: boolean; status: string | null; isNew: boolean; disabled: boolean; onPress: () => void;
}) {
  const { c } = useTheme();
  const painted = id === 'island' || id === 'christmas';
  return (
    <Pressable onPress={onPress} onPressIn={tap} disabled={disabled} accessibilityRole="button"
      accessibilityState={{ selected: active, disabled }} accessibilityLabel={`${name}${active ? ', equipped' : lock ? `, locked, ${status}` : ''}`}
      style={{ width, height: 112, borderRadius: 19, borderWidth: active ? 3 : 0, borderColor: c.brand, overflow: 'hidden' }}>
      {painted ? (
        <Image source={SKIN_ART[id]} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover"
          contentPosition={{ left: id === 'island' ? '70%' : '55%', top: '50%' }} />
      ) : (
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: id === 'dark' ? '#131418' : '#f6f6f4', alignItems: 'center', paddingTop: 30 }}>
          <LinearGradient colors={id === 'dark' ? ['rgba(124,92,255,0.35)', 'rgba(19,20,24,0)', 'rgba(255,122,69,0.3)'] : ['#ffd9c4', 'rgba(246,246,244,0)']}
            start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
          <Wordmark width={104} look={id} />
        </View>
      )}
      {lock && <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(7,26,53,0.35)' }} />}
      {isNew && (
        <View style={{ position: 'absolute', top: 8, left: 8, paddingHorizontal: 9, minHeight: 26, justifyContent: 'center', borderRadius: 999, backgroundColor: '#ffe765' }}>
          <Txt size={12} weight="bold" style={{ color: '#102b59' }}>New skin</Txt>
        </View>
      )}
      {status && (
        // Nothing covers the wordmark: on the starter tiles the pill sits at the bottom right, beside the name.
        <View style={{ position: 'absolute', zIndex: 1, ...(painted ? { top: 8 } : { bottom: 8 }), right: 8, flexDirection: 'row', alignItems: 'center', gap: 3, minHeight: 26, paddingHorizontal: 8, borderRadius: 999, backgroundColor: active ? c.brand : 'rgba(255,255,255,0.94)' }}>
          {/* The light pill sits on art in every look, so its ink is fixed. */}
          {active ? <Icon name="check" size={15} color="onBrand" /> : <Text style={{ fontFamily: font.icon, fontSize: 15, lineHeight: 15, color: '#17181c' }}>{lock ? 'lock' : 'check'}</Text>}
          {/* On a starter tile the check alone marks it, so the name keeps its room. */}
          {(painted || lock) && <Txt size={12} weight="bold" style={{ color: active ? c.onBrand : '#17181c' }}>{status}</Txt>}
        </View>
      )}
      <LinearGradient colors={painted || lock ? ['rgba(7,26,53,0)', 'rgba(7,26,53,0.85)'] : ['rgba(0,0,0,0)', 'rgba(0,0,0,0)']}
        style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 18, paddingBottom: 8, paddingHorizontal: 10 }}>
        <Txt size={14} weight="bold" numberOfLines={2} style={{ color: painted || lock || id === 'dark' ? '#fff' : '#17181c', marginRight: painted ? 0 : 30 }}>{name}</Txt>
      </LinearGradient>
    </Pressable>
  );
}

function Companions({ q }: { q: ReturnType<typeof useQuery<CompanionView[]>> }) {
  const { c } = useTheme();
  const list = q.data ?? [];
  const owned = list.filter((x) => x.owned);
  const shown = [...list.filter((x) => x.equipped), ...owned.filter((x) => !x.equipped), ...list.filter((x) => !x.owned && !x.equipped)].slice(0, 4);
  return (
    <Card style={{ gap: 10 }}>
      <CardTitle title="Companions" right={q.data ? <Txt size={14} weight="bold" color="ink2">{owned.length} / {list.length}</Txt> : undefined} />
      {q.error && !q.data ? (
        <Txt size={14} color="weak" accessibilityRole="alert">{(q.error as Error).message}</Txt>
      ) : (
        <Pressable onPress={() => router.push('/companions')} onPressIn={tap} accessibilityRole="button" accessibilityLabel={`Companions, ${owned.length} of ${list.length} collected. Open`}
          style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {shown.map((x) => (
            <View key={x.id} style={{ width: 58, height: 58, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: x.equipped ? c.selected : c.inset, borderWidth: x.equipped ? 2.5 : 0, borderColor: c.brand }}>
              <ChampionFace id={x.id} size={50} locked={!x.owned} />
            </View>
          ))}
          <View style={{ width: 58, height: 58, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: c.inset }}>
            <Icon name="chevron_right" size={28} color="ink2" />
          </View>
        </Pressable>
      )}
    </Card>
  );
}

/** Subject badges from GET /api/profile/badges, levelled by finished activities as on the web. */
function Badges() {
  const { c } = useTheme();
  const q = useQuery({ queryKey: ['profile', 'badges'], queryFn: () => api<ProfileBadges>('/api/profile/badges') });
  const large = useLargeText();
  if (q.error && !q.data) return <Card><Txt size={14} color="weak" accessibilityRole="alert">{(q.error as Error).message}</Txt></Card>;
  if (!q.data) return null;
  const a = q.data.activities;
  return (
    <Card style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12, columnGap: 0, paddingHorizontal: 10 }}>
      {AREA_COURSES.map(({ id, area, shortName }) => {
        const total = a[id] ?? 0;
        const level = BADGE_GOALS.filter((g) => total >= g).length;
        const goal = BADGE_GOALS[level];
        const name = level ? BADGE_LEVELS[level - 1] : null;
        const progress = goal ? `${total} of ${goal} activities to ${BADGE_LEVELS[level]}` : 'Max level';
        return (
          <Pressable key={id} onPress={() => router.navigate({ pathname: '/learn', params: { course: id } })} onPressIn={tap} accessibilityRole="button"
            accessibilityLabel={`${shortName} badge, ${name ? `level ${level}, ${name}` : 'locked'}. ${progress}. Open in Learn`}
            style={({ pressed }) => ({ width: large ? '48%' : '24%', alignItems: 'center', gap: 2, borderRadius: 16, paddingVertical: 4, backgroundColor: pressed ? c.track : 'transparent' })}>
            <SubjectBadge area={area} level={level} size={66} />
            <Txt size={13} weight="bold" numberOfLines={1}>{shortName}</Txt>
            <Txt size={11} weight="semibold" color="muted" numberOfLines={1}>{name ?? 'Locked'}</Txt>
          </Pressable>
        );
      })}
    </Card>
  );
}
