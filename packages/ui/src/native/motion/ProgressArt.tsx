// Progress drawn as a picture on the phone, by the same scenes as the web's (../../motion/progress.ts). The value springs
// from the old to the new one; reaching the end plays the look's finish once with a success haptic.
import { haptic } from '../haptics';
import { useEffect, useRef } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { bar, useProgressFrame, type ProgressLook } from '../../motion/progress';
import { SceneView } from './Scene';

/** `value` out of `total` (100 for a percentage). `label` names it for screen readers ("Practice set"). `follow` while a
 *  finger drags the value, so it stays under the finger instead of travelling. */
export function ProgressArt({ value, total = 100, label, look = bar, follow, style }: {
  value: number; total?: number; label: string; look?: ProgressLook; follow?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const { frame, moving, full } = useProgressFrame(value, total, look, useReducedMotion(), follow);
  const was = useRef(full);
  useEffect(() => {
    if (full && !was.current) haptic('success');
    was.current = full;
  }, [full]);
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: total, now: value, text: total === 100 ? `${value}%` : `${value} of ${total}` }} style={style}>
      <SceneView scene={look} frame={frame} playing={moving} />
    </View>
  );
}
