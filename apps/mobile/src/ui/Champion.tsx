// The learner's champion standing in a scene, dressed for the look (christmas costumes on christmas, the classic art
// everywhere else; design/shared/champions.ts). The image is fitted into the box and its feet are put on the box's bottom
// edge: transparent rows under the art (measured into champions.ts) are pushed below it. `bob` is the hero's gentle
// float, off under reduce motion. Decorative unless `label` is given.
import { DEFAULT_COMPANION_ID } from '@app/shared';
import { Image } from 'expo-image';
import { useEffect } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useMe } from '../session';
import { useTheme } from '../theme';
import { CHRISTMAS, CLASSIC, type Art } from './champions';

export type Pose = 'idle' | 'ready' | 'action' | 'finish' | 'think' | 'surf' | 'victory' | 'portrait';

/** The art for a champion in a look. Unknown ids fall back to the default companion. */
export function championArt(christmas: boolean, id: string, pose: Pose, still: boolean): Art {
  if (christmas) {
    const set = CHRISTMAS[id] ?? CHRISTMAS[DEFAULT_COMPANION_ID];
    return set[pose];
  }
  const set = CLASSIC[id] ?? CLASSIC[DEFAULT_COMPANION_ID];
  if (pose === 'idle' || pose === 'surf') return still ? set.still : set.idle;
  if (pose === 'victory' && still) return set.still;
  return set[pose];
}

/** The equipped companion of the signed-in learner. */
export function useChampionId() {
  return useMe().profile.equippedCompanionId ?? DEFAULT_COMPANION_ID;
}

export function Champion({ id, pose = 'idle', width, height = width, label, bob, flip, style }: {
  id: string; pose?: Pose; width: number; height?: number; label?: string; bob?: boolean; flip?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const { look } = useTheme();
  const reduce = useReducedMotion();
  const [src, w, h, pad] = championArt(look === 'christmas', id, pose, !!reduce);
  const s = Math.min(width / w, height / h);
  const y = useSharedValue(0);
  const float = bob && !reduce;
  useEffect(() => {
    if (!float) return;
    y.value = withRepeat(withTiming(-7, { duration: 1700, easing: Easing.inOut(Easing.sin) }), -1, true);
    return () => { y.value = 0; };
  }, [float, y]);
  const moving = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return (
    <Animated.View style={[{ width, height }, float && moving, style]} accessible={!!label} accessibilityRole={label ? 'image' : undefined} accessibilityLabel={label}>
      <View style={{ flex: 1, transform: [{ translateY: pad * s }, ...(flip ? [{ scaleX: -1 }] : [])] }}>
        <Image source={src} style={{ flex: 1 }} contentFit="contain" contentPosition="bottom" autoplay={!reduce} accessibilityIgnoresInvertColors />
      </View>
    </Animated.View>
  );
}

// Greyscale portraits for locked companions, [classic, christmas]. Made from the portraits with
// `magick <portrait> -resize 210x210 -colorspace Gray`: Expo Go's iOS build ignores the RN `filter` style.
const GREY: Record<string, [number, number]> = {
  platypus: [require('../../assets/grey/platypus.webp'), require('../../assets/grey/platypus-christmas.webp')],
  koala: [require('../../assets/grey/koala.webp'), require('../../assets/grey/koala-christmas.webp')],
  quokka: [require('../../assets/grey/quokka.webp'), require('../../assets/grey/quokka-christmas.webp')],
  echidna: [require('../../assets/grey/echidna.webp'), require('../../assets/grey/echidna-christmas.webp')],
  penguin: [require('../../assets/grey/penguin.webp'), require('../../assets/grey/penguin-christmas.webp')],
  wombat: [require('../../assets/grey/wombat.webp'), require('../../assets/grey/wombat-christmas.webp')],
  dingo: [require('../../assets/grey/dingo.webp'), require('../../assets/grey/dingo-christmas.webp')],
  possum: [require('../../assets/grey/possum.webp'), require('../../assets/grey/possum-christmas.webp')],
  axolotl: [require('../../assets/grey/axolotl.webp'), require('../../assets/grey/axolotl-christmas.webp')],
  kookaburra: [require('../../assets/grey/kookaburra.webp'), require('../../assets/grey/kookaburra-christmas.webp')],
  cockatoo: [require('../../assets/grey/cockatoo.webp'), require('../../assets/grey/cockatoo-christmas.webp')],
  kangaroo: [require('../../assets/grey/kangaroo.webp'), require('../../assets/grey/kangaroo-christmas.webp')],
};

/** A champion's face (portrait), for lists and avatars. Locked ones are shown in greyscale. */
export function ChampionFace({ id, size, locked, label }: { id: string; size: number; locked?: boolean; label?: string }) {
  const { look } = useTheme();
  const christmas = look === 'christmas';
  const [art] = championArt(christmas, id, 'portrait', true);
  const grey = locked ? (GREY[id] ?? GREY[DEFAULT_COMPANION_ID])[christmas ? 1 : 0] : null;
  return (
    <Image source={grey ?? art} style={{ width: size, height: size, opacity: locked ? 0.8 : 1 }} contentFit="contain" accessible={!!label} accessibilityLabel={label}
      accessibilityIgnoresInvertColors />
  );
}
