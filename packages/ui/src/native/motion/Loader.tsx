// A loader on the phone, by the same scenes as the web's (../../motion/loaders.ts), with its label under it. It loops
// quietly until `done`, then plays its finish once and stops. With reduced motion it is a still picture and the label.
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { dots, useLoaderFrame, type LoaderLook } from '../../motion/loaders';
import { Txt } from '../Txt';
import { SceneView } from './Scene';

/** Pass a new `label` with `done` ("Loaded"): screen readers announce it. */
export function Loader({ label = 'Loading', look = dots, done = false, bare, style }: {
  label?: string; look?: LoaderLook; done?: boolean;
  /** Only the picture; screen readers still get the label. */
  bare?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const frame = useLoaderFrame(done, useReducedMotion(), look.ms);
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityState={{ busy: !done }} accessibilityLiveRegion="polite"
      style={[{ alignItems: 'center', gap: 4 }, style]}>
      <SceneView scene={look} frame={frame} />
      {!bare && <Txt size={13} weight="bold" color="ink2">{label}</Txt>}
    </View>
  );
}
