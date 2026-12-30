// Companion and world art (the web app's own files, bundled by Metro). Metro needs static requires, hence the tables.
import { Image } from 'expo-image';
import { useReducedMotion } from 'react-native-reanimated';
import type { SubjectArea } from '@app/shared';
import { useTheme } from '../theme';
import { championArt } from './Champion';

const WORLD: Record<SubjectArea, number> = {
  maths: require('../../../web/public/assets/world-maths.png'),
  physics: require('../../../web/public/assets/world-physics.png'),
  chemistry: require('../../../web/public/assets/world-chemistry.png'),
  biology: require('../../../web/public/assets/world-biology.png'),
};

export const STREAK_ART = require('../../../web/public/assets/streak.svg');
export const REP_ART = require('../../../web/public/assets/rep.svg');

export function DuelIcon({ size, label }: { size: number; label?: string }) {
  return <Image source={require('../../../../design/shared/assets/christmas/duel.webp')} style={{ width: size, height: size }} contentFit="contain" accessible={!!label} accessibilityLabel={label} />;
}

/** A companion in the look's costume, decorative unless `label` is given. Unknown ids fall back to the default koala.
 *  Animated idle and victory; the still art when reduce motion is on. */
export function Companion({ id, motion = 'idle', size, label }: { id: string; motion?: 'idle' | 'victory' | 'portrait'; size: number; label?: string }) {
  const reduce = useReducedMotion();
  const { look } = useTheme();
  const [src] = championArt(look === 'christmas', id, motion, !!reduce);
  return (
    <Image source={src} style={{ width: size, height: size }} contentFit="contain" autoplay={!reduce}
      accessible={!!label} accessibilityLabel={label} accessibilityIgnoresInvertColors />
  );
}

export function WorldArt({ area, size }: { area: SubjectArea; size: number }) {
  return <Image source={WORLD[area]} style={{ width: size, height: size }} contentFit="contain" accessibilityIgnoresInvertColors />;
}
