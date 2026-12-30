// A switch as the hero of its place, on the phone: the same scenes as the web's SwitchArt (../../motion/switches.ts),
// filling its container. A tap toggles it, a sideways drag carries the knob and lets go on the nearer side, and a look
// with `pull` (the lamp) is pulled down like a cord. Screen readers hear a switch with its state.
import { haptic } from '../haptics';
import { useRef, useState } from 'react';
import { View, type GestureResponderEvent, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSpring } from '../../motion/hooks';
import type { SwitchLook } from '../../motion/switches';
import { HoldTouch } from './HoldTouch';
import { SceneView } from './Scene';

export function SwitchArt({ look, label, checked, onChange, style }: {
  look: SwitchLook; label: string; checked: boolean; onChange: (checked: boolean) => void; style?: StyleProp<ViewStyle>;
}) {
  const still = useReducedMotion();
  const [room, setRoom] = useState(0);
  const width = Math.min(room, look.w * 1.4);
  const start = useRef({ x: 0, y: 0 });
  const [drag, setDrag] = useState<number | null>(null);
  const [held, setHeld] = useState(false);
  // While dragged the spring chases the finger, so letting go carries on from where the knob is.
  const v = useSpring(!look.pull && drag !== null ? drag : checked ? 1 : 0, still, look.spring ?? { stiffness: 520, damping: 24 });
  const press = useSpring(look.pull ? drag ?? (held ? 0.35 : 0) : held ? 1 : 0, still, look.pull ? { stiffness: 260, damping: 8 } : { stiffness: 600, damping: 30 });
  const toggle = (next: boolean) => {
    if (next !== checked) haptic(look.pull ? 'medium' : 'light');
    onChange(next);
  };
  /** How far the finger has gone along the look's axis, as part of the knob's travel (or of the cord's pull). */
  const moved = (e: GestureResponderEvent) => {
    const k = width / look.w;
    return look.pull ? (e.nativeEvent.pageY - start.current.y) / (40 * k) : (e.nativeEvent.pageX - start.current.x) / ((look.w * 5) / 12 * k);
  };
  const end = (e?: GestureResponderEvent) => {
    if (e) {
      const d = moved(e);
      // A swipe that went up or down is not a tap.
      const off = Math.abs(e.nativeEvent.pageY - start.current.y) > 12;
      if (look.pull || (drag === null && !off)) toggle(!checked);
      else if (drag !== null) toggle(Number(checked) + d > 0.5);
    }
    setDrag(null);
    setHeld(false);
  };
  return (
    <View style={[{ alignSelf: 'stretch', alignItems: 'center' }, style]} onLayout={(e) => setRoom(e.nativeEvent.layout.width)}>
      {width > 0 && (
        <HoldTouch sideways={!look.pull}>
          <View accessible accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked }}
            onAccessibilityTap={() => toggle(!checked)}
            onStartShouldSetResponder={() => true}
            onResponderGrant={(e) => { start.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY }; setHeld(true); }}
            onResponderMove={(e) => {
              const d = moved(e);
              if (look.pull) setDrag(Math.min(1.3, Math.max(0, d)));
              else if (drag !== null || Math.abs(d) > 0.06) setDrag(Math.min(1, Math.max(0, Number(checked) + d)));
            }}
            onResponderRelease={end} onResponderTerminate={() => end()}>
            <SceneView scene={look} width={width} frame={{ v: drag !== null && !look.pull ? drag : v.v, vel: v.vel, press: press.v, n: 1 }} />
          </View>
        </HoldTouch>
      )}
    </View>
  );
}
