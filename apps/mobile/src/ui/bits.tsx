// Small pieces two or more screens use: pill, row, screen scroll container, sliding switcher.
import { useScrollToTop } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Linking, Pressable, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedRef, useAnimatedStyle, useReducedMotion, useScrollOffset, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { tap, Icon, Title, Txt } from '@app/ui/native';
import { PULL_REST, PullPage, type PullListProps } from '@app/ui/native/motion';
import { AREA_PULL, nextArea } from '../subject-motion';
import { Scene, TopStrip, type Place } from './Scene';

export const useReduceMotion = useReducedMotion;
export const enc = encodeURIComponent;
/** Dynamic Type at the accessibility sizes: side-by-side buttons and rows stack instead of cutting their text. */
export const useLargeText = () => useWindowDimensions().fontScale >= 1.35;

/** A rounded stat chip (streak, level, REP): a flat pill. Pressable when given onPress. */
export function Pill({ children, onPress, label, style }: { children: ReactNode; onPress?: () => void; label: string; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return (
    <Pressable onPress={onPress} onPressIn={onPress ? tap : undefined} disabled={!onPress} accessibilityRole={onPress ? 'button' : 'text'} accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed }) => [{ minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 11, borderRadius: 999, borderWidth: 2, borderColor: c.line, backgroundColor: c.surface, opacity: pressed ? 0.75 : 1 }, style]}>
      {children}
    </Pressable>
  );
}

/** A list row inside a card: top rule, 56pt high, leading icon, text, trailing content. */
export function Row({ children, onPress, label, first, style }: { children: ReactNode; onPress?: () => void; label?: string; first?: boolean; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const base: ViewStyle = { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderTopWidth: first ? 0 : 1, borderTopColor: c.track };
  // Without onPress a plain View, so VoiceOver reaches the controls inside (a Pressable merges its children).
  if (!onPress) return <View accessibilityLabel={label} style={[base, style]}>{children}</View>;
  return (
    <Pressable onPress={onPress} onPressIn={tap} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => [base, { opacity: pressed ? 0.6 : 1 }, style]}>
      {children}
    </Pressable>
  );
}

export function Chevron() {
  return <Icon name="chevron_right" size={20} />;
}

/** Page title row: display face, optional trailing control. */
export function PageTitle({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 44 }}>
      <Title size={30} style={{ flexShrink: 1 }}>{title}</Title>
      {right}
    </View>
  );
}

/** A tab screen's scroll view: safe top inset, 16 gutters, 24 between sections. With `onRefresh` a pull opens one of the
 *  subjects' scenes over the content, as on Learn, until its promise settles. With `scene` the place is drawn behind the
 *  content: it scrolls away with it and stays put during a pull. `footer` stays at the bottom of the screen. */
export function Screen({ children, onRefresh, top = true, scene, gap = 24, footer }: {
  children: ReactNode; onRefresh?: () => Promise<unknown>; top?: boolean; scene?: Place; gap?: number; footer?: ReactNode;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  // Only a refresh the learner pulled shows; background refetches stay silent.
  const [pulled, setPulled] = useState(false);
  const [look] = useState(() => AREA_PULL[nextArea()]);
  const refresh = () => { setPulled(true); void onRefresh?.().finally(() => setPulled(false)); };
  const rest = onRefresh ? PULL_REST : 0;
  const paddingTop = top ? insets.top + 8 : 16;
  const scroll = useAnimatedRef<Animated.ScrollView>();
  const y = useScrollOffset(scroll);
  const behind = useAnimatedStyle(() => ({ transform: [{ translateY: -Math.max(0, y.value - rest) }] }));
  // Tapping the current tab again scrolls it to the top.
  useScrollToTop(useRef({ scrollToTop: () => scroll.current?.scrollTo({ y: rest, animated: true }) }));
  const page = (pull?: PullListProps) => {
    const { header, minHeight, ...on } = pull ?? {};
    return (
      <Animated.ScrollView keyboardShouldPersistTaps="handled" {...on}
        ref={scroll}
        style={{ flex: 1 }}
        contentInsetAdjustmentBehavior="never"
        // A form's last field or result can scroll clear of the keyboard; tab pages with a pull keep their own insets.
        automaticallyAdjustKeyboardInsets={!onRefresh}
        contentContainerStyle={{ minHeight, paddingTop, paddingHorizontal: 16, paddingBottom: 32 }}
      >
        {header}
        <View style={{ gap }}>{children}</View>
      </Animated.ScrollView>
    );
  };
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {scene && <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }, behind]}><Scene place={scene} /></Animated.View>}
      {onRefresh ? <PullPage refreshing={pulled} onRefresh={refresh} look={look} top={paddingTop} scrollTo={(to, animated) => scroll.current?.scrollTo({ y: to, animated })} list={page} /> : page()}
      {footer && <View style={{ paddingHorizontal: 16, paddingBottom: insets.bottom }}>{footer}</View>}
      {/* Content scrolls under the status bar: keep the clock readable. */}
      {top && (scene ? <TopStrip place={scene} />
        : <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: c.bg, opacity: 0.94 }} />)}
    </View>
  );
}

/** One choice of a few: a soft track with a thumb that slides to the chosen item (stacked at large text sizes). */
export function Switcher<K extends string>({ items, value, onChange, label, disabled }: {
  items: { key: K; label: string; icon?: string; a11y?: string }[]; value: K | null; onChange: (k: K) => void; label: string; disabled?: boolean;
}) {
  const { c, dark } = useTheme();
  const large = useLargeText();
  const still = useReducedMotion();
  const [w, setW] = useState(0);
  const at = items.findIndex((x) => x.key === value);
  const item = w / items.length;
  const x = useSharedValue(0);
  // The first layout places the thumb; only a change of choice slides it.
  const placed = useRef(false);
  useEffect(() => {
    if (!item || at < 0) return;
    x.value = placed.current && !still ? withSpring(at * item, { damping: 26, stiffness: 320 }) : at * item;
    placed.current = true;
  }, [at, item, still, x]);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const thumb: ViewStyle = { borderRadius: 11, backgroundColor: dark ? c.lineStrong : c.surface, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } };
  return (
    <View accessibilityLabel={label} style={{ borderRadius: 14, padding: 3, backgroundColor: c.track }}>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ flexDirection: large ? 'column' : 'row' }}>
        {!large && at >= 0 && item > 0 && <Animated.View style={[{ position: 'absolute', top: 0, bottom: 0, left: 0, width: item }, thumb, slide]} />}
        {items.map((it, i) => {
          const on = i === at;
          return (
            <Pressable key={it.key} onPress={() => onChange(it.key)} onPressIn={tap} disabled={disabled} accessibilityRole="button"
              accessibilityState={{ selected: on, disabled: !!disabled }} accessibilityLabel={it.a11y ?? it.label}
              style={[{ flex: large ? undefined : 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 6 }, large && on && thumb]}>
              {it.icon && <Icon name={it.icon} size={20} color={on ? 'ink' : 'muted'} />}
              <Txt size={14} weight={on ? 'bold' : 'semibold'} color={on ? 'ink' : 'muted'} style={{ textAlign: 'center', flexShrink: 1 }}>{it.label}</Txt>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Terms, privacy and contact links (sign-in and Me). */
export function LegalLinks() {
  const link = (label: string, url: string) => (
    <Txt size={13} weight="semibold" color="brandInk" accessibilityRole="link" onPress={() => void Linking.openURL(url)} suppressHighlighting={false}
      style={{ paddingVertical: 12, paddingHorizontal: 4 }}>
      {label}
    </Txt>
  );
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 12 }}>
      {link('Terms of Use', 'https://stemina.com.au/terms/')}
      {link('Privacy Policy', 'https://stemina.com.au/privacy/')}
    </View>
  );
}
