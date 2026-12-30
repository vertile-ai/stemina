// Companions: the selected champion standing in the arena scene, its perks and how to carry or earn it, then all twelve
// as a grid. Same API as the web (apps/web/src/screens/companions/Companions.tsx): GET /api/companions and
// POST /api/companions/:id/equip. Earned by learning, never sold.
import { AREA_ICON, areaLabel, xpBoostPercent, type CompanionView } from '@app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { api } from '../auth';
import { useTheme } from '../theme';
import {
  Button, Card, Champion, ChampionFace, DuelIcon, ErrorState, Icon, IconButton, Loading, Pill, Progress, Screen, Title, Txt, enc, tap, useLargeText,
} from '../ui';

const areaIcon = (c: CompanionView) => (c.area === 'all' ? 'apps' : AREA_ICON[c.area]);
/** The phone has no separate practice or home route for these: Learn holds practice, Home keeps the streak. */
const GO: Record<string, { label: string; href: '/learn' | '/arena' | '/' }> = {
  '/practice': { label: 'Start a practice set', href: '/learn' },
  '/learn': { label: 'Open mastery', href: '/learn' },
  '/home': { label: 'Keep your streak', href: '/' },
  '/arena': { label: 'Go to the Arena', href: '/arena' },
};

export default function Companions() {
  const qc = useQueryClient();
  const { c, look } = useTheme();
  const large = useLargeText();
  const { width } = useWindowDimensions();
  const q = useQuery({ queryKey: ['companions'], queryFn: () => api<CompanionView[]>('/api/companions') });
  const [selId, setSelId] = useState<string | null>(null);
  const equip = useMutation({
    mutationFn: (id: string) => api<CompanionView[]>(`/api/companions/${enc(id)}/equip`, { body: {} }),
    onSuccess: (list) => {
      qc.setQueryData(['companions'], list);
      for (const k of [['me'], ['arena'], ['home']]) void qc.invalidateQueries({ queryKey: k });
    },
  });
  const all = q.data ?? [];
  const sel = all.find((x) => x.id === selId) ?? all.find((x) => x.equipped) ?? all[0];
  const owned = all.filter((x) => x.owned).length;
  const cols = large ? 2 : 3;
  const tileW = Math.floor((width - 32 - (cols - 1) * 12) / cols);

  return (
    <Screen scene="arena" gap={16} onRefresh={() => q.refetch()}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <IconButton icon="arrow_back" label="Back" onPress={() => router.back()} />
        {q.data && (
          <View style={{ flexDirection: 'row', gap: 7 }}>
            <Pill label={`Every companion adds 2 percent XP: plus ${xpBoostPercent(owned)} percent`}>
              <Icon name="trending_up" size={18} color="brandInk" />
              <Txt size={14} weight="bold">+{xpBoostPercent(owned)}% XP</Txt>
            </Pill>
            <Pill label={`${owned} of ${all.length} collected`}>
              <Icon name="pets" size={18} color="brandInk" />
              <Txt size={14} weight="bold">{owned} / {all.length}</Txt>
            </Pill>
          </View>
        )}
      </View>
      {q.isPending ? <Loading /> : q.error ? <ErrorState error={q.error} retry={() => q.refetch()} /> : sel && (
        <>
          <Champion id={sel.id} pose="action" width={220} height={210} bob style={{ alignSelf: 'center', marginTop: 8, marginBottom: -10, opacity: sel.owned ? 1 : 0.6 }} />
          <Card style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <Title size={29} style={{ flexShrink: 1 }}>{sel.name}</Title>
              {sel.equipped && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 34, paddingHorizontal: 12, borderRadius: 999, backgroundColor: c.successBg }}>
                  <Icon name="check_circle" size={19} color="success" />
                  <Txt size={14} weight="bold" color="success">Carrying</Txt>
                </View>
              )}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Icon name={areaIcon(sel)} size={18} />
              <Txt size={14} color="ink2">{sel.species}, {areaLabel(sel.area)}</Txt>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
              {look === 'christmas' ? <DuelIcon size={24} label="Arena" /> : <Icon name="swords" size={21} color="brandInk" label="Arena" />}
              <Txt size={15} style={{ flex: 1 }}>{sel.arenaPerk}</Txt>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
              <Icon name="lightbulb" size={21} color="brandInk" label="Learning" />
              <Txt size={15} style={{ flex: 1 }}>{sel.learnPerk}</Txt>
            </View>
            {sel.equipped ? null : sel.owned ? (
              <Button title={`Carry ${sel.name}`} icon="pets" busy={equip.isPending} onPress={() => equip.mutate(sel.id)} />
            ) : (
              <>
                <Txt size={14} color="ink2">{sel.howToEarn}</Txt>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Progress value={(100 * Math.min(sel.progress, sel.goal)) / Math.max(1, sel.goal)} label={`${sel.progress} of ${sel.goal}`} style={{ flex: 1 }} />
                  <Txt size={14} weight="bold">{Math.min(sel.progress, sel.goal)} / {sel.goal}</Txt>
                </View>
                <Button title={GO[sel.goTo]?.label ?? 'Start learning'} variant="secondary" onPress={() => router.navigate(GO[sel.goTo]?.href ?? '/learn')} />
              </>
            )}
            {equip.error && <Txt size={14} weight="semibold" color="weak" accessibilityRole="alert">{(equip.error as Error).message}</Txt>}
          </Card>
          <View accessibilityLabel="All companions" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {all.map((x) => {
              const on = x.id === sel.id;
              return (
                <Pressable key={x.id} onPress={() => setSelId(x.id)} onPressIn={tap} accessibilityRole="button" accessibilityState={{ selected: on }}
                  accessibilityLabel={x.owned ? `${x.name}${x.equipped ? ', carrying' : ''}` : `${x.name}, locked, ${Math.min(x.progress, x.goal)} of ${x.goal}`}
                  style={{ width: tileW, minHeight: 128, padding: 8, gap: 5, alignItems: 'center', borderRadius: 19, backgroundColor: on ? c.selected : c.surface,
                    borderWidth: 2, borderBottomWidth: 4, borderColor: on ? c.brand : c.line }}>
                  <ChampionFace id={x.id} size={70} locked={!x.owned} />
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Icon name={x.owned ? areaIcon(x) : 'lock'} size={17} />
                    <Txt size={15} weight="bold" numberOfLines={1} style={{ flexShrink: 1 }}>{x.name}</Txt>
                  </View>
                  {!x.owned && <Progress value={(100 * Math.min(x.progress, x.goal)) / Math.max(1, x.goal)} label="" style={{ alignSelf: 'stretch', height: 6 }} />}
                </Pressable>
              );
            })}
          </View>
        </>
      )}
    </Screen>
  );
}
