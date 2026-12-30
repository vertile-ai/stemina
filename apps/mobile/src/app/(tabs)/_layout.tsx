// The four tabs: Home, Learn (map and practice), Arena and Me (profile, companions and settings). The bar is a solid
// surface with a top line and equal cells of full-colour icons. The selected icon grows out of the bar, which bulges to
// hold it (TAB_BULGE above the top edge), and only that tab shows its name; the bulge slides when the tab changes.
// The bar takes its own layout space, so the screens above end at its top edge, under the bulge. On Home it hides while
// the keyboard is up.
import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import { useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '../../theme';
import { TAB_BULGE, TabIcon, Txt, tap, type Tab } from '../../ui';

function useKeyboardUp() {
  const [up, setUp] = useState(false);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () => setUp(true));
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setUp(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  return up;
}

// The bulge's outline, 2 thick like the bar's top line; it starts and ends on that line.
const BULGE_W = 124;
const BULGE_H = TAB_BULGE + 4;
const base = BULGE_H - 1;
const BULGE = `M0 ${base}C24 ${base} 26 3 50 3H74C98 3 100 ${base} ${BULGE_W} ${base}`;

function Bulge({ index, count }: { index: number; count: number }) {
  const { c } = useTheme();
  const cell = useWindowDimensions().width / count;
  const still = useReducedMotion();
  const at = useSharedValue(index);
  useEffect(() => { at.value = still ? index : withSpring(index, { damping: 25, stiffness: 260, mass: 1 }); }, [at, index, still]);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: (at.value + 0.5) * cell - BULGE_W / 2 }] }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: -BULGE_H }, slide]}>
      <Svg width={BULGE_W} height={BULGE_H}>
        <Path d={`${BULGE}V${BULGE_H}H0Z`} fill={c.surface} />
        <Path d={BULGE} fill="none" stroke={c.line} strokeWidth={2} />
      </Svg>
    </Animated.View>
  );
}

function TabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const { c } = useTheme();
  const keyboard = useKeyboardUp();
  if (keyboard && state.routes[state.index].name === 'index') return null;
  return (
    <View accessibilityRole="tablist"
      style={{ flexDirection: 'row', height: 60 + insets.bottom, paddingBottom: insets.bottom, backgroundColor: c.surface, borderTopWidth: 2, borderTopColor: c.line }}>
      <Bulge index={state.index} count={state.routes.length} />
      {state.routes.map((route, i) => {
        const on = i === state.index;
        // Keyed by name: a tab's route.key changes the first time it opens, which would remount the cell mid-animation.
        return (
          <TabCell key={route.name} tab={route.name as Tab} label={descriptors[route.key].options.title ?? route.name} on={on}
            onPress={() => {
              const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!on && !e.defaultPrevented) navigateToTab(route.key);
            }}
            onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })} />
        );
      })}
    </View>
  );
}

// Icons are drawn at their selected size and scaled down at rest, so the big one stays sharp.
const ICON = 48;
const REST = 32 / ICON;

function TabCell({ tab, label, on, onPress, onLongPress }: { tab: Tab; label: string; on: boolean; onPress: () => void; onLongPress: () => void }) {
  const still = useReducedMotion();
  const up = useSharedValue(on ? 1 : 0);
  const press = useSharedValue(1);
  useEffect(() => { up.value = still ? +on : withSpring(+on, { damping: 15, stiffness: 280, mass: 0.8 }); }, [on, still, up]);
  const icon = useAnimatedStyle(() => ({ transform: [{ translateY: -15 * up.value }, { scale: (REST + (1 - REST) * up.value) * press.value }] }));
  const name = useAnimatedStyle(() => ({ opacity: up.value, transform: [{ translateY: 6 * (1 - up.value) }] }));
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: on }}
      onPressIn={() => {
        tap();
        if (!still) press.value = withSequence(withTiming(0.82, { duration: 80 }), withSpring(1, { damping: 13, stiffness: 420, mass: 0.7 }));
      }}
      style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={icon}>
        <TabIcon tab={tab} size={ICON} />
      </Animated.View>
      <Animated.View style={[{ position: 'absolute', bottom: 3, left: 0, right: 0, alignItems: 'center' }, name]}>
        <Txt size={12} weight="bold" color="brandInk" numberOfLines={1} maxFontSizeMultiplier={1.15}>{label}</Txt>
      </Animated.View>
    </Pressable>
  );
}

export default function TabsLayout() {
  const { c } = useTheme();
  return (
    <Tabs tabBar={(p) => <TabBar {...p} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.bg } }}>
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="learn" options={{ title: 'Learn' }} />
      <Tabs.Screen name="arena" options={{ title: 'Arena' }} />
      <Tabs.Screen name="me" options={{ title: 'Me' }} />
    </Tabs>
  );
}
