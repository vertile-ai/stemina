// Sliders on the phone, drawn by the same scenes as the web's (../../motion/sliders.ts). Drag or tap anywhere on the track;
// each new step gives a light tick. Screen readers get an adjustable control: swipe up or down to change it.
import { haptic } from '../haptics';
import { useRef, useState } from 'react';
import { View, type GestureResponderEvent, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { band, drop, type SliderLook } from '../../motion/sliders';
import { useSpring } from '../../motion/hooks';
import { Txt } from '../Txt';
import { HoldTouch } from './HoldTouch';
import { SceneView } from './Scene';

interface Common {
  label: string;
  min: number;
  max: number;
  step?: number;
  /** The value as read, with its unit. Default: the number. */
  format?: (n: number) => string;
  look?: SliderLook;
  /** The picture also moves by itself, as while sound plays. Without it, it moves only as the value does. */
  playing?: boolean;
  /** Hide the label row; the label stays for screen readers. */
  bare?: boolean;
  style?: StyleProp<ViewStyle>;
}
const tick = () => haptic('select');

function Row({ label, text }: { label: string; text?: string }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
      <Txt size={14} color="ink2">{label}</Txt>
      {text && <Txt size={14} weight="bold" style={{ fontVariant: ['tabular-nums'] }}>{text}</Txt>}
    </View>
  );
}
const hold = { onStartShouldSetResponder: () => true };

/** One value on a track. `look` picks the drawing (`sliders.drop`, `sliders.lens` …); drop is the default. */
export function Slider({ value, onChange, label, min, max, step = 1, format = String, look = drop, playing, bare, style }: Common & {
  value: number; onChange: (n: number) => void;
}) {
  const still = useReducedMotion();
  const w = useRef(1);
  const before = useRef(value);
  const [held, setHeld] = useState(false);
  const [pull, setPull] = useState(0);
  const v = useSpring((value - min) / (max - min), still, { stiffness: 900, damping: 46 });
  const press = useSpring(held ? 1 : 0, still, { stiffness: 420, damping: 24 });
  const over = useSpring(still ? 0 : pull, still || held, { stiffness: 700, damping: 15 });
  const text = format(value);
  const set = (n: number) => {
    const next = Math.min(max, Math.max(min, Number((min + Math.round((n - min) / step) * step).toFixed(6))));
    if (next !== value) { tick(); onChange(next); }
  };
  const drag = (e: GestureResponderEvent) => {
    const x = e.nativeEvent.locationX;
    set(min + ((x - look.pad) / Math.max(1, w.current - 2 * look.pad)) * (max - min));
    const out = x < 0 ? x : x > w.current ? x - w.current : 0;
    setPull(Math.sign(out) * (1 - Math.exp(-Math.abs(out) / 90)));
  };
  const end = () => { setHeld(false); setPull(0); };
  return (
    <View style={[{ alignSelf: 'stretch', zIndex: held ? 1 : 0 }, style]}>
      {!bare && <Row label={label} text={look.readout ? undefined : text} />}
      <HoldTouch sideways>
        <View accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ text }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={(e) => set(value + (e.nativeEvent.actionName === 'increment' ? step : -step))}
          onLayout={(e) => { w.current = e.nativeEvent.layout.width; }} {...hold}
          onResponderGrant={(e) => { before.current = value; setHeld(true); drag(e); }} onResponderMove={drag} onResponderRelease={end}
          onResponderTerminate={() => { end(); if (value !== before.current) onChange(before.current); }}>
          <View pointerEvents="none"><SceneView scene={look} playing={playing || held} frame={{ v: v.v, vel: v.vel, press: press.v, over: over.v, n: (max - min) / step, text }} /></View>
        </View>
      </HoldTouch>
    </View>
  );
}

/** Two values, `value[0]` never above `value[1]`. The handle nearest the finger moves. */
export function RangeSlider({ value: [lo, hi], onChange, label, min, max, step = 1, format = String, look = band, bare, style }: Common & {
  value: [number, number]; onChange: (v: [number, number]) => void;
}) {
  const still = useReducedMotion();
  const w = useRef(1);
  const top = useRef(false);
  const before = useRef([lo, hi] as [number, number]);
  const k = (n: number) => (n - min) / (max - min);
  const a = useSpring(k(lo), still, { stiffness: 900, damping: 46 });
  const b = useSpring(k(hi), still, { stiffness: 900, damping: 46 });
  const text = `${format(lo)} – ${format(hi)}`;
  const set = (n: number, drag = false) => {
    const next = Math.min(max, Math.max(min, Number((min + Math.round((n - min) / step) * step).toFixed(6))));
    let [from, to] = [lo, hi];
    // A dragged handle that runs into the other hands the drag over, so handles that meet part again whichever way
    // the finger goes.
    if (drag && !top.current && next > hi) [top.current, from] = [true, hi];
    else if (drag && top.current && next < lo) [top.current, to] = [false, lo];
    const pair: [number, number] = top.current ? [from, Math.max(from, next)] : [Math.min(to, next), to];
    if (pair[0] !== lo || pair[1] !== hi) { tick(); onChange(pair); }
  };
  const read = (e: GestureResponderEvent) => min + ((e.nativeEvent.locationX - look.pad) / Math.max(1, w.current - 2 * look.pad)) * (max - min);
  const handle = (upper: boolean) => (
    <View key={String(upper)} accessible accessibilityRole="adjustable" accessibilityLabel={`${label}, ${upper ? 'to' : 'from'}`} accessibilityValue={{ text: format(upper ? hi : lo) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} pointerEvents="none"
      onAccessibilityAction={(e) => { top.current = upper; set((upper ? hi : lo) + (e.nativeEvent.actionName === 'increment' ? step : -step)); }}
      style={{ position: 'absolute', top: 0, bottom: 0, width: '50%', left: upper ? '50%' : 0 }} />
  );
  return (
    <View style={[{ alignSelf: 'stretch' }, style]}>
      {!bare && <Row label={label} text={look.readout ? undefined : text} />}
      <HoldTouch sideways>
        <View onLayout={(e) => { w.current = e.nativeEvent.layout.width; }} {...hold}
          onResponderGrant={(e) => { before.current = [lo, hi]; const n = read(e); top.current = n > (lo + hi) / 2; set(n, true); }} onResponderMove={(e) => set(read(e), true)}
          onResponderTerminate={() => onChange(before.current)}>
          <View pointerEvents="none"><SceneView scene={look} frame={{ v: b.v, v2: a.v, vel: b.vel, text }} /></View>
          {handle(false)}{handle(true)}
        </View>
      </HoldTouch>
    </View>
  );
}
