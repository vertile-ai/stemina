// The pieces of an ending (lesson, practice set, Arena match): a short run of full screens the learner moves through,
// numbers that count up, tiles that pop in, bars that fill from before to after, and the streak screen. Motion never
// gates a button, reduced motion shows final values at once, and screen readers hear the final value.
import { Image } from 'expo-image';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { useTheme, type Colors } from '../theme';
import { STREAK_ART } from './Art';
import { haptic, tap, Txt, type TxtProps } from '@app/ui/native';

/** The success haptic an ending opens with. */
export const celebrate = () => haptic('success');

/** Which screen of an ending is showing. A tap in the first 600 ms of a screen is ignored (`settled`), so a double tap
 *  on the button before it never presses the one now in its place. A step that drops out of the list is skipped. */
export function useSteps<S extends string>(steps: S[]) {
  const [at, setAt] = useState(steps[0]);
  const shownAt = useRef(Date.now());
  const i = Math.max(0, steps.indexOf(at));
  const settled = () => Date.now() - shownAt.current >= 600;
  const next = () => {
    if (!settled() || i >= steps.length - 1) return;
    shownAt.current = Date.now();
    setAt(steps[i + 1]);
  };
  return { at: steps[i], last: i === steps.length - 1, next, settled };
}

/** One screen of an ending: fades in, centred, scrolls at large text sizes. Give it `key={step}`. */
export function StepView({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <Animated.View entering={FadeIn.duration(220)} style={{ flex: 1 }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={[{ flexGrow: 1, justifyContent: 'center', padding: 20, gap: 16 }, style]}>{children}</ScrollView>
    </Animated.View>
  );
}

/** A number counting from `from` to `to` over 700 ms after `delay`, in tabular figures; a light haptic when it lands. */
export function CountUp({ from = 0, to, delay = 0, format = String, haptic = true, style, ...text }: Omit<TxtProps, 'children'> & {
  from?: number; to: number; delay?: number; format?: (n: number) => string; haptic?: boolean;
}) {
  const reduce = useReducedMotion();
  const [n, setN] = useState(reduce ? to : from);
  useEffect(() => {
    if (reduce || from === to) return setN(to);
    let frame = 0;
    let start = 0;
    const step = (now: number) => {
      start ||= now;
      const k = Math.min(1, (now - start) / 700);
      setN(Math.round(from + (to - from) * (1 - (1 - k) ** 3)));
      if (k < 1) frame = requestAnimationFrame(step);
      else if (haptic) tap();
    };
    const timer = setTimeout(() => (frame = requestAnimationFrame(step)), delay);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [from, to, delay, reduce, haptic]);
  return <Txt accessibilityLabel={format(to)} {...text} style={[{ fontVariant: ['tabular-nums'] }, style]}>{format(n)}</Txt>;
}

/** Springs in (scale and fade) after `delay`. */
export function PopIn({ delay = 0, children, style }: { delay?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduce = useReducedMotion();
  const k = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (!reduce) k.value = withDelay(delay, withSpring(1, { damping: 18, stiffness: 240, mass: 1 }));
  }, [delay, reduce, k]);
  const pop = useAnimatedStyle(() => ({ opacity: Math.min(1, k.value * 2), transform: [{ scale: 0.6 + 0.4 * k.value }] }));
  return <Animated.View style={[style, pop]}>{children}</Animated.View>;
}

/** A result tile: a coloured strip with the label over a white value box. */
export function StatTile({ label, tone, children }: { label: string; tone: keyof Colors; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ borderRadius: 16, borderWidth: 2.5, borderColor: c[tone], backgroundColor: c[tone], overflow: 'hidden' }}>
      <Txt size={12} weight="bold" color="surface" accessibilityLabel={label} style={{ textAlign: 'center', textTransform: 'uppercase', letterSpacing: 0.6, paddingVertical: 3, paddingHorizontal: 6 }}>
        {label}
      </Txt>
      <View style={{ backgroundColor: c.surface, borderRadius: 13, paddingVertical: 12, paddingHorizontal: 8, alignItems: 'center' }}>{children}</View>
    </View>
  );
}

/** A bar (0 to 100) filling, or emptying, from `from` to `to`. */
export function Bar({ from, to, tone, label, delay = 0 }: { from: number; to: number; tone: keyof Colors; label: string; delay?: number }) {
  const { c } = useTheme();
  const reduce = useReducedMotion();
  const w = useSharedValue(reduce ? to : from);
  useEffect(() => {
    if (!reduce) w.value = withDelay(delay, withTiming(to, { duration: 700, easing: Easing.out(Easing.cubic) }));
  }, [to, delay, reduce, w]);
  const fill = useAnimatedStyle(() => ({ width: `${Math.max(0, Math.min(100, w.value))}%` }));
  return (
    <View accessible accessibilityLabel={label} style={{ height: 12, borderRadius: 9, overflow: 'hidden', backgroundColor: c.track }}>
      <Animated.View style={[{ height: 12, borderRadius: 9, backgroundColor: c[tone] }, fill]} />
    </View>
  );
}

/** The streak screen's body: a large flame, the count ticking from the old streak to the new one, "day streak". */
export function StreakHero({ from, to }: { from: number; to: number }) {
  return (
    <View style={{ alignItems: 'center', gap: 2 }}>
      <PopIn>
        <Image source={STREAK_ART} style={{ width: 150, height: 150 }} contentFit="contain" accessibilityIgnoresInvertColors />
      </PopIn>
      <CountUp from={from} to={to} delay={350} display size={72} color="streak" format={(n) => `${n}`} accessibilityRole="header"
        accessibilityLabel={`${to} day streak`} style={{ textAlign: 'center' }} />
      <Txt size={22} weight="bold" color="streak" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">day streak</Txt>
    </View>
  );
}
