// The app's buttons, drawn flat as Duolingo's:
//  primary   one solid colour on a 4pt darker edge (3pt md and sm)
//  secondary the surface, a 2pt line border and a thicker 4pt line bottom
//  quiet     text only
//  disabled  a track face, muted text, no edge
// Pressing moves the face down onto its edge on the UI thread; the edge stays put, so the outer size never changes. Every
// press gives a light haptic. Height: lg 52, md 44, sm 36, plus the edge; the touch target is at least 44.
// Inside a centred (alignItems: 'center') column pass style={{ alignSelf: 'stretch' }}: shrink-to-fit, a title that wraps at
// large Dynamic Type is measured at its narrowest width and the button grows screens tall.
import { haptic } from './haptics';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { size as sizes } from '../tokens';
import { useTheme } from './theme';
import { Icon } from './Icon';
import { Txt } from './Txt';

type Variant = 'primary' | 'secondary' | 'quiet';

export const tap = () => haptic('light');

const DOWN_MS = 70;

/** The press of a face on an edge `depth` deep: down in 70 ms, back with a short spring. A tap released before the face
 *  lands still finishes the way down first. Spread `onPressIn`/`onPressOut` on the Pressable and `style` on the face. */
export function usePress(depth: number) {
  const y = useSharedValue(0);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return {
    style,
    onPressIn: () => {
      tap();
      y.value = withTiming(depth, { duration: DOWN_MS, easing: Easing.out(Easing.quad) });
    },
    onPressOut: () => {
      const left = depth ? Math.max(0, (1 - y.value / depth) * DOWN_MS) : 0;
      y.value = withSequence(withTiming(depth, { duration: left }), withSpring(0, { damping: 15, stiffness: 520, mass: 0.6 }));
    },
  };
}

export function Button({ title, onPress, variant = 'primary', disabled, busy, icon, leading, size = 'lg', style, accessibilityLabel, trailing, tone = 'brand' }: {
  title: string; onPress: () => void; variant?: Variant; disabled?: boolean; busy?: boolean; icon?: string; size?: 'lg' | 'md' | 'sm';
  style?: StyleProp<ViewStyle>; accessibilityLabel?: string; leading?: ReactNode; trailing?: ReactNode;
  /** A primary button's colour: `success` and `weak` match the answer panel they sit in. */
  tone?: 'brand' | 'success' | 'weak';
}) {
  const { c, look } = useTheme();
  const off = disabled || busy;
  const dead = off && !busy;
  const s = sizes.button[size];
  const h = s.height;
  const primary = variant === 'primary';
  const quiet = variant === 'quiet';
  // How far the face sits above the bottom: primary's edge, or secondary's extra 2pt under its border.
  const depth = quiet ? 0 : primary ? s.edge : sizes.button.secondaryEdge;
  const press = usePress(depth);
  const [fill, edge] = tone === 'success' ? [c.success, c.successShadow] : tone === 'weak' ? [c.weakBg, c.weakShadow] : [c.brand, c.brandShadow];
  const onFill = tone === 'brand' ? 'onBrand' : 'bg';
  const text = dead ? 'muted' : primary ? onFill : variant === 'secondary' ? 'ink' : 'ink2';
  const radius = s.radius;
  const faceColor = dead && !quiet ? c.track : primary ? fill : variant === 'secondary' ? c.surface : 'transparent';
  return (
    <Pressable
      onPress={onPress}
      onPressIn={quiet ? tap : press.onPressIn}
      onPressOut={quiet ? undefined : press.onPressOut}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      hitSlop={h < 44 ? (44 - h) / 2 : undefined}
      style={[{ minHeight: h + depth }, style]}
    >
      {({ pressed }) => (
        // Sized by the face, not the Pressable, so a stretched button keeps a 4pt edge.
        <View>
          {!dead && depth > 0 && (
            <View style={{ position: 'absolute', left: 0, right: 0, top: depth, bottom: 0, borderRadius: radius, backgroundColor: primary ? edge : c.line }} />
          )}
          <Animated.View
            style={[{
              // No flex: a zero flex-basis let large Dynamic Type text overflow, and flexGrow made the button fill a scroll column.
              minHeight: h,
              marginBottom: depth,
              borderRadius: radius,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              paddingHorizontal: s.padding,
              paddingVertical: 6,
              backgroundColor: quiet && pressed ? c.track : faceColor,
              borderWidth: variant === 'secondary' && !dead ? 2 : 0,
              borderColor: c.line,
            }, dead ? { transform: [{ translateY: depth }] } : press.style]}
          >
            {look === 'christmas' && primary && tone === 'brand' && !off && (
              <View pointerEvents="none" style={{ position: 'absolute', inset: 0, borderRadius: radius, overflow: 'hidden', flexDirection: 'row', justifyContent: 'space-between' }}>
                {[0, 1].map(side => (
                  <Svg key={side} width={9} height="100%" viewBox="0 0 9 52" preserveAspectRatio="none">
                    <Path d="M-2 13 12 -1 M-2 31 12 17 M-2 49 12 35" stroke={c.onBrand} strokeWidth={4} />
                  </Svg>
                ))}
              </View>
            )}
            {busy ? <ActivityIndicator size="small" color={primary ? c[onFill] : c.muted} /> : icon ? <Icon name={icon} size={size === 'lg' ? 24 : 20} color={text} /> : leading}
            <Txt size={s.font} weight="bold" color={text} style={{ textAlign: 'center', flexShrink: 1 }}>
              {title}
            </Txt>
            {trailing}
          </Animated.View>
        </View>
      )}
    </Pressable>
  );
}

/** A round icon-only control; the label is what screen readers say. `float` (default) is a bordered surface disc for scenes, `soft`
 *  a tinted disc for cards and docks, `brand` the main action, `plain` has no disc. */
export function IconButton({ icon, label, onPress, color, size = 24, tone = 'float', disabled, boxSize = 44, children }: {
  icon?: string; label: string; onPress: () => void; color?: Parameters<typeof Icon>[0]['color']; size?: number;
  tone?: 'float' | 'soft' | 'brand' | 'plain'; disabled?: boolean; boxSize?: number; children?: ReactNode;
}) {
  const { c } = useTheme();
  const scale = useSharedValue(1);
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => {
        tap();
        scale.value = withTiming(0.9, { duration: 90, easing: Easing.in(Easing.quad) });
      }}
      onPressOut={() => { scale.value = withSpring(1, { damping: 18, stiffness: 420, mass: 0.7 }); }}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={{ width: boxSize, height: boxSize, opacity: disabled ? 0.4 : 1 }}
    >
      <Animated.View style={[{
        flex: 1, borderRadius: boxSize / 2, alignItems: 'center', justifyContent: 'center',
        backgroundColor: tone === 'plain' ? 'transparent' : tone === 'brand' ? c.brand : tone === 'soft' ? c.track : c.surface,
      }, tone === 'float' && { borderWidth: 2, borderColor: c.line }, pop]}>
        {children ?? (icon ? <Icon name={icon} size={size} color={color ?? (tone === 'brand' ? 'onBrand' : 'ink')} /> : null)}
      </Animated.View>
    </Pressable>
  );
}
