// New-skin reveal: full screen, drawn in the skin it offers (its scene, title outline and button), with the learner's own
// champion in that costume. Shown once per skin from Me (seen.ts), for a release skin that is earned and not equipped.
// Equip saves the skin and goes back to Me; Not now goes back.
import { DEFAULT_COMPANION_ID, skinCatalog } from '@app/shared';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { markRevealSeen } from '../seen';
import { useMe, useSaveProfile } from '../session';
import { ThemeContext, themeOf } from '../theme';
import { Button, Champion, IconButton, SKIN_ART, Title, Txt } from '../ui';

const COAST = require('../../../web/public/assets/island/coast.webp');

export default function Reveal() {
  const { skin } = useLocalSearchParams<{ skin: string }>();
  const me = useMe();
  const save = useSaveProfile();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const offer = skinCatalog(me.flags?.christmasSkin).releases.find((s) => s.id === skin);
  useEffect(() => { if (offer) void markRevealSeen(offer.id); }, [offer]);
  if (!offer) return null;
  const christmas = offer.id === 'christmas';
  const equip = () => save.mutate({ skin: offer.id }, { onSuccess: () => router.back() });
  return (
    <ThemeContext.Provider value={themeOf(offer.id)}>
      <View style={{ flex: 1 }}>
        <Image source={christmas ? SKIN_ART.pool : COAST} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover"
          contentPosition={{ left: christmas ? '89%' : '60%', top: '50%' }} accessibilityIgnoresInvertColors />
        <View style={{ flex: 1, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16, paddingHorizontal: 18 }}>
          <View style={{ alignSelf: 'center', paddingHorizontal: 16, paddingVertical: 7, borderRadius: 999, backgroundColor: '#ffe765' }}>
            <Txt size={15} weight="bold" style={{ color: '#102b59' }}>New skin</Txt>
          </View>
          <Title size={62} hero align="center" style={{ marginTop: 14 }}>{offer.name}</Title>
          <View style={{ flex: 1, justifyContent: 'flex-end', alignItems: 'center' }}>
            <Champion id={me.profile.equippedCompanionId ?? DEFAULT_COMPANION_ID} pose={christmas ? 'surf' : 'idle'} width={Math.min(360, height * 0.45)} bob
              label={`${me.profile.companionName} in the ${offer.name} costume`} />
          </View>
          {save.error && (
            <View accessibilityRole="alert" style={{ backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: 12, padding: 10, marginBottom: 10 }}>
              <Txt size={14} weight="semibold" color="weak">{(save.error as Error).message}</Txt>
            </View>
          )}
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
            <IconButton icon="close" label="Not now" boxSize={58} size={26} onPress={() => router.back()} />
            <Button title="Equip" busy={save.isPending} onPress={equip} style={{ flex: 1 }} />
          </View>
        </View>
      </View>
    </ThemeContext.Provider>
  );
}
