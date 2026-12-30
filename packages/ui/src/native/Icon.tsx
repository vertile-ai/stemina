// Material Symbols Rounded, filled, from the static subset in assets/fonts (scripts/icon-font.mjs). The name is the
// ligature: <Icon name="home" />. Decorative unless it has a label.
import { Text, useWindowDimensions } from 'react-native';
import type { Colors } from '../tokens';
import { font, useTheme } from './theme';

/** Icons grow with Dynamic Type up to 1.3×; the box grows with the glyph so it is never clipped. */
const MAX_SCALE = 1.3;

export function Icon({ name, size = 24, color = 'muted', label }: { name: string; size?: number; color?: keyof Colors; label?: string }) {
  const { c } = useTheme();
  const box = Math.round(size * Math.min(useWindowDimensions().fontScale, MAX_SCALE));
  return (
    <Text
      accessible={!!label}
      accessibilityLabel={label}
      accessibilityRole={label ? 'image' : undefined}
      importantForAccessibility={label ? 'yes' : 'no-hide-descendants'}
      accessibilityElementsHidden={!label}
      allowFontScaling={false}
      style={{ fontFamily: font.icon, fontSize: box, lineHeight: box, width: box, height: box, color: c[color], textAlign: 'center', includeFontPadding: false }}
    >
      {name}
    </Text>
  );
}
