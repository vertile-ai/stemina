// A celebration drawn by the same scenes as the web's (../../motion/celebrations.ts), two ways. <Celebration> is a
// one-shot picture over the screen: it plays when mounted and again whenever `play` changes, never takes touches from what
// is under it, and is hidden from screen readers, so the caller announces what happened ("Level 14") in its own words.
// <CelebrationButton> is the object itself at rest: pressing it sets it off, with a haptic.
import { haptic } from '../haptics';
import { useState } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { molecule, PEAK, usePlay, useStillFade, type CelebrationLook } from '../../motion/celebrations';
import { usePausedClock, useSpring } from '../../motion/hooks';
import type { ImageRef } from '../../motion/scene';
import { SceneView } from './Scene';

export function Celebration({ look = molecule, play, text = '', n = 0, img, onDone, style }: {
  look?: CelebrationLook;
  /** Change it (a level, a counter) to play again. `false` hides it. */
  play?: unknown;
  /** The level or word the scene shows, if it shows one. */
  text?: string;
  /** Picks a variant, such as the molecule. */
  n?: number;
  img?: Record<string, ImageRef | undefined>;
  onDone?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const still = useReducedMotion();
  const k = usePlay(play, look.ms, still, onDone);
  if (play === false) return null;
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={style}>
      <SceneView scene={look} frame={{ v: k, t: (k * look.ms) / 1000, text, n, img }} />
    </View>
  );
}

/** The scene at rest as a real button; each press plays it once. `label` names the action, such as "Launch fireworks". */
export function CelebrationButton({ look, label, text = '', n = 0, style }: {
  look: CelebrationLook; label: string; text?: string; n?: number; style?: StyleProp<ViewStyle>;
}) {
  const still = useReducedMotion();
  const [run, setRun] = useState(0);
  const [held, setHeld] = useState(false);
  const press = useSpring(held ? 1 : 0, still, { stiffness: 600, damping: 30 });
  const k = usePlay(run, look.ms, still);
  // An `idle` look also moves a little at rest, by the seconds in `v2`.
  const rest = usePausedClock(!!look.idle && !still);
  // Before the first press the scene shows its resting frame.
  const v = run ? k : 1;
  const peak = useStillFade(run, still);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPressIn={() => setHeld(true)} onPressOut={() => setHeld(false)}
      onPress={() => { haptic('medium'); setRun(run + 1); }} style={[{ alignSelf: 'stretch' }, style]}>
      <SceneView scene={look} frame={{ v, t: (v * look.ms) / 1000, press: press.v, v2: rest, text, n }} />
      {peak > 0 && (
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, opacity: peak }}>
          <SceneView scene={look} frame={{ v: look.peak ?? PEAK, t: ((look.peak ?? PEAK) * look.ms) / 1000, text, n }} />
        </View>
      )}
    </Pressable>
  );
}
