// Progress bar (.bar in gen.py): 9pt pill on the track. Always labelled; colour is never the only signal.
import { View } from 'react-native';
import { size } from '../tokens';
import { useTheme } from './theme';

export function Progress({ value, label, tone = 'brand', thick, style }: { value: number; label: string; tone?: 'brand' | 'weak' | 'success'; thick?: boolean; style?: object }) {
  const { c } = useTheme();
  const v = Math.max(0, Math.min(100, value));
  const h = thick ? size.progress.thick : size.progress.height;
  return (
    <View accessible={!!label} accessibilityRole={label ? 'progressbar' : undefined} accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: Math.round(v) }}
      style={[{ height: h, borderRadius: size.progress.radius, backgroundColor: c.track, overflow: 'hidden' }, style]}>
      <View style={{ width: `${v}%`, height: h, borderRadius: size.progress.radius, backgroundColor: tone === 'weak' ? c.weakBg : tone === 'success' ? c.success : c.brand }} />
    </View>
  );
}
