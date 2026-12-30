// A switch on the phone, drawn by the same scenes as the web's (../../motion/switches.ts). The whole row, label included,
// toggles it with a light tick; screen readers hear a switch with its state.
import { haptic } from '../haptics';
import { useState } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { pill, type SwitchLook } from '../../motion/switches';
import { useSpring } from '../../motion/hooks';
import { Txt } from '../Txt';
import { SceneView } from './Scene';

/** `look` picks the drawing (`switches.pill`, `switches.sky` …), drawn at its row `size`; pill is the default. */
export function Switch({ checked, onChange, label, look = pill, disabled, bare, style }: {
  checked: boolean; onChange: (checked: boolean) => void; label: string; look?: SwitchLook; disabled?: boolean;
  /** Hide the label; it stays for screen readers. */
  bare?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const still = useReducedMotion();
  const [held, setHeld] = useState(false);
  const v = useSpring(checked ? 1 : 0, still, { stiffness: 520, damping: 24 });
  const press = useSpring(held ? 1 : 0, still, { stiffness: 600, damping: 30 });
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked, disabled: !!disabled }} disabled={disabled}
      onPressIn={() => setHeld(true)} onPressOut={() => setHeld(false)}
      onPress={() => { haptic('select'); onChange(!checked); }}
      style={[{ minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: bare ? 'flex-start' : 'space-between', gap: 12, opacity: disabled ? 0.5 : 1 }, style]}>
      {!bare && <Txt size={16} style={{ flexShrink: 1 }}>{label}</Txt>}
      <View>
        <SceneView scene={look} width={look.size} frame={{ v: v.v, vel: v.vel, press: press.v }} />
      </View>
    </Pressable>
  );
}
