// Reactions on the phone, drawn by the same scenes as the web's (../../motion/reactions.ts): a like, favourite or bookmark
// toggle and a tap star rating. The toggle is controlled: it shows `pressed` as given, so a save the server rejects never
// lights up. Turning on gives a light haptic.
import { haptic } from '../haptics';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { like, ratingStar, useBurst, type ReactionLook } from '../../motion/reactions';
import { useSpring } from '../../motion/hooks';
import { Txt } from '../Txt';
import { SceneView } from './Scene';

const tap = () => haptic('light');

/** A toggle with an optional count. `onPress` asks for the change; the caller flips `pressed`. With `repeat`, holding the
 *  button keeps calling `onPress` (applause-style adding, `reactions.stream`). */
export function Reaction({ label, pressed, onPress, count, look = like, size, repeat, style }: {
  /** The action's name, such as "Like". */
  label: string; pressed: boolean; onPress: () => void; count?: number; look?: ReactionLook;
  /** Drawn width in pt. */
  size?: number; repeat?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const still = useReducedMotion();
  const [held, setHeld] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const v = useSpring(pressed ? 1 : 0, still, { stiffness: 520, damping: 20 });
  const press = useSpring(held ? 1 : 0, still, { stiffness: 600, damping: 30 });
  const burst = useBurst(pressed, count, still, look.ms);
  const latest = useRef(onPress);
  latest.current = onPress;
  useEffect(() => () => clearTimeout(timer.current), []);
  const add = () => { tap(); latest.current(); };
  const down = () => {
    setHeld(true);
    if (!repeat) return;
    // The first add is at once; holding adds more, a little faster than a person can tap.
    add();
    const again = (ms: number) => { timer.current = setTimeout(() => { add(); again(140); }, ms); };
    again(420);
  };
  const up = () => { setHeld(false); clearTimeout(timer.current); };
  const text = count === undefined ? '' : String(count);
  return (
    <Pressable accessibilityRole="togglebutton" accessibilityLabel={label} accessibilityState={{ checked: pressed }} accessibilityValue={text ? { text } : undefined}
      onPressIn={down} onPressOut={up} onPress={repeat ? undefined : () => { if (!pressed) tap(); onPress(); }}
      onAccessibilityTap={repeat ? onPress : undefined} hitSlop={4}
      style={[{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 4, minHeight: 44, minWidth: 44, justifyContent: 'center' }, style]}>
      <SceneView scene={look} width={size ?? look.size} playing={held} frame={{ v: v.v, vel: v.vel, press: press.v, v2: burst, n: count ?? 0, text }} />
      {text && !look.showsCount ? <Txt size={16} weight="bold" style={{ fontVariant: ['tabular-nums'], paddingRight: 8 }}>{text}</Txt> : null}
    </Pressable>
  );
}

function Star({ lit, checked, index, label, onPress }: { lit: boolean; checked: boolean; index: number; label: string; onPress: () => void }) {
  const still = useReducedMotion();
  // Later stars are a little slower, so a row lights up as a wave.
  const v = useSpring(lit ? 1 : 0, still, { stiffness: 320 - index * 30, damping: 15 });
  return (
    <Pressable accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked }} onPress={onPress}
      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <SceneView scene={ratingStar} frame={{ v: v.v, vel: v.vel }} />
    </Pressable>
  );
}

/** Tap a star to rate, 1 to `max`. */
export function Rating({ label, value, onChange, max = 5, style }: {
  label: string; value: number; onChange: (n: number) => void; max?: number; style?: StyleProp<ViewStyle>;
}) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={[{ flexDirection: 'row', gap: 2 }, style]}>
      {Array.from({ length: max }, (_, i) => (
        <Star key={i} lit={i < value} checked={i + 1 === value} index={i} label={`${i + 1} of ${max}`}
          onPress={() => { if (i + 1 !== value) haptic('select'); onChange(i + 1); }} />
      ))}
    </View>
  );
}
