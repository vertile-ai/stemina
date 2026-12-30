// Numbers that move to their new value, on the phone. <RollingNumber> is text in the app's faces (Txt's props); each digit
// is a wheel clipped to one line and turned on the UI thread, so the line height never changes. <FlipNumber> draws a tile
// per character (../../motion/numbers.ts). VoiceOver reads the final value once.
import { haptic } from '../haptics';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Animated, { FadeIn, FadeOut, LayoutAnimationConfig, LinearTransition, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';
import type { Colors } from '../../tokens';
import { useOnce } from '../../motion/hooks';
import { ROLL, STAGGER_MS, WHEEL, at, flap, isDigit, turnTo, type TileLook } from '../../motion/numbers';
import { usePress } from '../Button';
import { Txt, type Weight } from '../Txt';
import { useTheme } from '../theme';
import { SceneView } from './Scene';

const toText = (n: number) => n.toLocaleString();
type TextProps = { size?: number; weight?: Weight; color?: keyof Colors; display?: boolean; allowFontScaling?: boolean };

function useDirection(value: number) {
  const [seen, setSeen] = useState({ value, dir: 1 });
  if (seen.value !== value) setSeen({ value, dir: value > seen.value ? 1 : -1 });
  return seen.value === value ? seen.dir : value > seen.value ? 1 : -1;
}

function Wheel({ digit, dir, delay, lh, text }: { digit: number; dir: number; delay: number; lh: number; text: TextProps }) {
  const still = useReducedMotion();
  const p = useSharedValue(digit);
  const pos = useRef(digit);
  useEffect(() => {
    const next = turnTo(pos.current, digit, dir);
    if (next === pos.current) return;
    pos.current = next;
    p.value = still ? next : withDelay(delay, withSpring(next, { ...ROLL, mass: 1 }));
  }, [digit]); // eslint-disable-line react-hooks/exhaustive-deps -- a new direction alone does not turn the wheel
  // wheelAt() inlined: this runs on the UI thread.
  const roll = useAnimatedStyle(() => ({ transform: [{ translateY: -((((p.value % 10) + 10) % 10) + 1) * lh }] }));
  return (
    <View style={{ height: lh, overflow: 'hidden' }}>
      <Txt {...text} lineHeight={lh} style={{ opacity: 0 }}>{digit}</Txt>
      <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0 }, roll]}>
        {/* A box of exactly one line each: text rounds its own height, and ten roundings add up to a crooked number. */}
        {WHEEL.map((d, i) => <View key={i} style={{ height: lh }}><Txt {...text} lineHeight={lh} style={{ textAlign: 'center' }}>{d}</Txt></View>)}
      </Animated.View>
    </View>
  );
}

/** A number whose digits roll like wheels to each new value: up when it grows, down when it shrinks, each place a touch
 *  later than the one on its right. Places that come or go fade while the others slide over. */
export function RollingNumber({ value, format = toText, size: base = 16, weight = 'bold', color = 'ink', display, style }: TextProps & {
  value: number; format?: (n: number) => string; style?: StyleProp<ViewStyle>;
}) {
  const { displayScale } = useTheme();
  const { fontScale } = useWindowDimensions();
  const still = useReducedMotion();
  const text = format(value);
  const dir = useDirection(value);
  // Dynamic Type is applied here, with Txt's own limit, so the wheels and their cells grow together.
  const size = base * (display ? Math.min(1.3, fontScale) : fontScale);
  // Txt's own line height, set explicitly so every wheel cell has exactly the height of the line.
  const px = display && displayScale === 1 ? Math.round(size * 1.3) : size;
  const lh = Math.round(px * (display ? 1.2 : 1.4));
  const props: TextProps = { size, weight, color, display, allowFontScaling: false };
  const places = Array.from({ length: text.length }, (_, i) => text.length - 1 - i);
  return (
    <View accessible accessibilityRole="text" accessibilityLabel={text} style={[{ flexDirection: 'row' }, style]}>
      <LayoutAnimationConfig skipEntering skipExiting={still}>
        {places.map((p) => {
          const ch = at(text, p);
          return (
            <Animated.View key={`${p}${isDigit(ch) ? 'd' : ch}`} entering={still ? undefined : FadeIn.duration(220)} exiting={still ? undefined : FadeOut.duration(160)}
              layout={still ? undefined : LinearTransition.springify().mass(1).damping(20).stiffness(220)}>
              {isDigit(ch) ? <Wheel digit={Number(ch)} dir={dir} delay={p * STAGGER_MS} lh={lh} text={props} /> : <Txt {...props} lineHeight={lh}>{ch}</Txt>}
            </Animated.View>
          );
        })}
      </LayoutAnimationConfig>
    </View>
  );
}

function Tile({ ch, dir, look }: { ch: string; dir: number; look: TileLook }) {
  const still = useReducedMotion();
  const [pair, setPair] = useState({ was: ch, now: ch, n: 0 });
  if (pair.now !== ch) setPair({ was: pair.now, now: ch, n: pair.n + 1 });
  const k = useOnce(pair.n, 420, still);
  return <SceneView scene={look} frame={{ v: pair.n ? k : 1, text: pair.was + pair.now, n: dir }} />;
}

/** A number on tiles that flip (`numbers.flap`, the default) or roll (`numbers.tile`) when a character changes. */
export function FlipNumber({ value, format = toText, look = flap, style }: { value: number; format?: (n: number) => string; look?: TileLook; style?: StyleProp<ViewStyle> }) {
  const text = format(value);
  const dir = useDirection(value);
  return (
    <View accessible accessibilityRole="text" accessibilityLabel={text} style={[{ flexDirection: 'row', gap: 4 }, style]}>
      {[...text].map((_, i) => {
        const place = text.length - 1 - i;
        return <Tile key={place} ch={at(text, place)} dir={dir} look={look} />;
      })}
    </View>
  );
}

const tick = () => haptic('select');

function Round({ plus, label, off, onPress, onLongPress, onPressOut }: { plus?: boolean; label: string; off: boolean; onPress: () => void; onLongPress: () => void; onPressOut: () => void }) {
  const { c } = useTheme();
  const press = usePress(4);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: off }} disabled={off} onPress={onPress}
      onLongPress={onLongPress} delayLongPress={380} onPressIn={press.onPressIn} onPressOut={() => { press.onPressOut(); onPressOut(); }} hitSlop={4}>
      <View style={{ width: 48, height: 52, borderRadius: 24, backgroundColor: c.line }}>
        <Animated.View style={[{ width: 48, height: 48, borderRadius: 24, borderWidth: 2, borderColor: c.line, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }, press.style]}>
          {/* Drawn: the icon font has no plus. */}
          <Svg width={24} height={24} viewBox="0 0 24 24"><Path d={plus ? 'M12 5v14M5 12h14' : 'M5 12h14'} stroke={off ? c.muted : c.ink} strokeWidth={3} strokeLinecap="round" /></Svg>
        </Animated.View>
      </View>
    </Pressable>
  );
}

/** Minus, the number on its wheels, plus. Hold a button to keep counting; each step gives a light tick. VoiceOver gets
 *  an adjustable control: swipe up or down. */
export function Stepper({ value, onChange, label, min, max, step = 1, format = toText, style }: {
  value: number; onChange: (n: number) => void; label: string; min: number; max: number; step?: number; format?: (n: number) => string; style?: StyleProp<ViewStyle>;
}) {
  const live = useRef(value);
  live.current = value;
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const nudge = (by: number) => {
    const next = Math.min(max, Math.max(min, live.current + by));
    if (next !== live.current) { live.current = next; tick(); onChange(next); }
  };
  // Long press: repeat, faster as it goes on, until the finger lifts.
  const hold = (by: number) => {
    let wait = 200;
    const again = () => { nudge(by); wait = Math.max(70, wait * 0.85); timer.current = setTimeout(again, wait); };
    again();
  };
  const stop = () => clearTimeout(timer.current);
  useEffect(() => stop, []);
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }, style]}>
      <Round label={`Decrease ${label}`} off={value <= min} onPress={() => nudge(-step)} onLongPress={() => hold(-step)} onPressOut={stop} />
      <View accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ text: format(value) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={(e) => nudge(e.nativeEvent.actionName === 'increment' ? step : -step)}>
        <RollingNumber value={value} format={format} size={40} display />
      </View>
      <Round plus label={`Increase ${label}`} off={value >= max} onPress={() => nudge(step)} onLongPress={() => hold(step)} onPressOut={stop} />
    </View>
  );
}
