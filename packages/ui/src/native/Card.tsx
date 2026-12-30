// Cards, as Duolingo's: a flat surface, radius 20, a 2pt line border and no shadow. A card that is tappable as a whole
// gets a thicker 4pt bottom.
import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { size } from '../tokens';
import { useTheme } from './theme';
import { Title } from './Title';

/** The card's border, for surfaces that are not a Card (headers, panels). `tappable` adds the thicker bottom. */
export function useLift(tappable?: boolean): ViewStyle {
  const { c } = useTheme();
  return { borderWidth: size.card.border, borderBottomWidth: tappable ? size.card.tappableBottom : size.card.border, borderColor: c.line };
}

export function Card({ children, hero, style }: { children: ReactNode; hero?: boolean; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const lift = useLift();
  return <View style={[{ backgroundColor: c.surface, borderRadius: size.card.radius, padding: hero ? 18 : 16, gap: 12 }, lift, style]}>{children}</View>;
}

/** A card's heading row: title on the left, an optional action or count on the right. */
export function CardTitle({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 28 }}>
      <Title size={22} style={{ flexShrink: 1 }}>{title}</Title>
      {right}
    </View>
  );
}
