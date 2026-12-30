// A whole-number control on the phone, drawn by the same counter scenes as the web's (../../motion/quantities.ts).
// Touch areas lie over the drawn keys: a press steps once with a tick, holding repeats faster and faster. A `drag` look
// pulls its handle sideways, a `scale` look is tapped or dragged along its scale. Screen readers hear an adjustable value.
import { haptic } from '../haptics';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View, type GestureResponderEvent, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useClock, useOnce, useSpring } from '../../motion/hooks';
import { countScene, roll, type Area, type QuantityLook } from '../../motion/quantities';
import { clamp } from '../../motion/scene';
import { HoldTouch } from './HoldTouch';
import { SceneView } from './Scene';

/** Controlled, `min` to `max` (0 to 99; a `scale` look 0 to 5). */
export function Quantity({ value, onChange, label, look = roll, min = 0, max = look.mode === 'scale' ? 5 : 99, style }: {
  value: number; onChange: (value: number) => void; min?: number; max?: number; label: string; look?: QuantityLook; style?: StyleProp<ViewStyle>;
}) {
  const still = useReducedMotion();
  const [room, setRoom] = useState(0);
  const width = Math.min(room, look.w * 1.4);
  const k = width / look.w;
  const place = ([x, y, w, h]: Area) => ({ position: 'absolute' as const, left: x * k, top: y * k, width: w * k, height: h * k });
  const [change, setChange] = useState({ from: value, to: value, n: 0 });
  if (change.to !== value) setChange({ from: change.to, to: value, n: change.n + 1 });
  const step = useOnce(change.n, 460, still);
  const [key, setKey] = useState(0);
  const press = useSpring(key ? 1 : 0, still, { stiffness: 600, damping: 30 });
  const hold = useClock(key !== 0 && !still);
  const [drag, setDrag] = useState<number | null>(null);
  const start = useRef(0);
  const latest = useRef(value);
  latest.current = value;
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const stop = () => { clearTimeout(timer.current); setKey(0); };
  useEffect(() => () => clearTimeout(timer.current), []);
  const set = (v: number) => {
    const next = clamp(Math.round(v), min, max);
    if (next === latest.current) return false;
    latest.current = next;
    haptic('select');
    onChange(next);
    return true;
  };
  // The first step is at once; then it repeats, each wait shorter than the last.
  const repeat = (by: number) => {
    setKey(by);
    let wait = 420;
    const again = () => {
      if (!set(latest.current + by)) return;
      timer.current = setTimeout(again, wait);
      wait = Math.max(60, wait * 0.78);
    };
    if (set(latest.current + by)) timer.current = setTimeout(again, wait);
  };
  const scale = look.mode === 'scale';
  const n = Math.max(1, max - min);
  /** Where the finger is: the handle's pull (-1 to 1), or the value under it on the scale. */
  const at = (e: GestureResponderEvent) => {
    const [x, , w] = look.keys.value;
    if (!scale) return clamp((e.nativeEvent.pageX - start.current) / (w * k * 0.35), -1, 1);
    const sx = x + e.nativeEvent.locationX / k;
    return min + Math.round(clamp((sx - 86) / 108) * n);
  };
  const shown = scale && drag !== null ? drag : value;
  const pull = useSpring(scale ? (shown - min) / n : drag ?? 0, still, scale ? { stiffness: 380, damping: 26 } : { stiffness: 300, damping: 12 });
  const q = { value, from: change.from, min, max, k: change.n ? step : 1, key, press: press.v, hold, drag: !scale && drag !== null ? drag : pull.v };
  const keyArea = (by: number) => {
    const off = by < 0 ? value <= min : value >= max;
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={(by > 0 ? 'Increase ' : 'Decrease ') + label} accessibilityState={{ disabled: off }}
        disabled={off} onPressIn={() => repeat(by)} onPressOut={stop} style={place(by < 0 ? look.keys.minus : look.keys.plus)} />
    );
  };
  const end = (e?: GestureResponderEvent) => {
    if (e && drag !== null) {
      const d = at(e);
      if (scale) set(d);
      else if (Math.abs(d) >= 0.65) set(value + Math.sign(d));
    }
    setDrag(null);
  };
  return (
    <View style={[{ alignSelf: 'stretch', alignItems: 'center' }, style]} onLayout={(e) => setRoom(e.nativeEvent.layout.width)}>
      {width > 0 && (
        <View accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ min, max, now: shown, text: String(shown) }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => set(value + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}
          style={{ width, height: look.h * k }}>
          <SceneView scene={countScene(look, q)} width={width} />
          {keyArea(-1)}
          {keyArea(1)}
          {look.mode && (
            <HoldTouch sideways style={place(look.keys.value)}>
              <View style={{ flex: 1 }} onStartShouldSetResponder={() => true}
                onResponderGrant={(e) => { start.current = e.nativeEvent.pageX; setDrag(at(e)); }}
                onResponderMove={(e) => setDrag(at(e))} onResponderRelease={end} onResponderTerminate={() => end()} />
            </HoldTouch>
          )}
        </View>
      )}
    </View>
  );
}
