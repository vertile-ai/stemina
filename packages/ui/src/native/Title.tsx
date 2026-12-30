// Display titles. `size` is in design units (Lilita One px); Unbounded is drawn at 0.7x. `hero` titles stand on a scene:
// on island and christmas they get the outline and the drop edge of the design (text-stroke + text-shadow), drawn as
// copies of the text behind it, offset in a ring and once downwards. The copies are hidden from screen readers, so
// VoiceOver reads the title once. Display type follows Dynamic Type up to 1.3x; copies wrap exactly like the title
// because they share its width and style.
import type { ReactNode } from 'react';
import { Text, View, type StyleProp, type TextLayoutEvent, type TextStyle, type ViewStyle } from 'react-native';
import type { Colors } from '../tokens';
import { useTheme } from './theme';

const RING = 16;

export function Title({ children, size, hero, color = 'ink', fill, align, numberOfLines, style, header = true, label, onTextLayout }: {
  children: ReactNode; size: number; hero?: boolean; color?: keyof Colors; align?: 'left' | 'center' | 'right';
  /** A raw fill colour over the token (the sign-in tagline's yellow line). */
  fill?: string; numberOfLines?: number; style?: StyleProp<ViewStyle>; header?: boolean;
  /** What VoiceOver reads instead of the shown text. */
  label?: string;
  onTextLayout?: (e: TextLayoutEvent) => void;
}) {
  const { c, display, displayScale } = useTheme();
  const px = Math.round(size * displayScale);
  const outlined = hero && c.outline !== 'transparent';
  const text: TextStyle = {
    fontFamily: display,
    fontSize: px,
    lineHeight: Math.round(px * 1.1),
    letterSpacing: displayScale === 1 ? 0 : -0.03 * px,
    textAlign: align,
    color: fill ?? (hero ? c.titleInk : c[color]),
  };
  if (!outlined) {
    return (
      <View style={style}>
        <Text accessibilityRole={header ? 'header' : undefined} accessibilityLabel={label} onTextLayout={onTextLayout} maxFontSizeMultiplier={1.3} numberOfLines={numberOfLines} style={text}>{children}</Text>
      </View>
    );
  }
  // Island 0.16em, christmas 0.13em: the stroke width of the design, outside the glyph.
  const r = px * (c.outline === '#123567' ? 0.16 : 0.13) * 0.62;
  const drop = px * 0.085;
  const copy = (dx: number, dy: number, key: string, extra?: TextStyle) => (
    <Text key={key} maxFontSizeMultiplier={1.3} numberOfLines={numberOfLines}
      style={[text, { position: 'absolute', left: dx, right: -dx, top: dy, color: c.outline }, extra]}>
      {children}
    </Text>
  );
  const ring = Array.from({ length: RING }, (_, i) => {
    const a = (i / RING) * Math.PI * 2;
    return copy(Math.cos(a) * r, Math.sin(a) * r, `r${i}`);
  });
  return (
    <View style={[{ paddingHorizontal: r }, style]}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none"
        style={{ position: 'absolute', left: r, right: r, top: 0, bottom: 0 }}>
        {copy(0, drop + r * 0.6, 'shadow', { textShadowColor: 'rgba(0,0,0,0.2)', textShadowOffset: { width: 0, height: px * 0.12 }, textShadowRadius: px * 0.3 })}
        {ring}
        {copy(0, drop, 'drop')}
        {Array.from({ length: 8 }, (_, i) => {
          const a = (i / 8) * Math.PI * 2;
          return copy(Math.cos(a) * r, drop + Math.sin(a) * r, `d${i}`);
        })}
      </View>
      <Text accessibilityRole={header ? 'header' : undefined} accessibilityLabel={label} onTextLayout={onTextLayout} maxFontSizeMultiplier={1.3} numberOfLines={numberOfLines} style={text}>{children}</Text>
    </View>
  );
}
