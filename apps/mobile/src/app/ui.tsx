// The UI library's gallery (../dev/ui/Gallery.tsx), in development builds only; a released app goes home.
import { Redirect, Stack } from 'expo-router';

const Gallery: (() => React.ReactNode) | null = __DEV__ ? require('../dev/ui/Gallery').default : null;
export default function Ui() {
  if (!Gallery) return <Redirect href="/" />;
  // iOS 26+ goes back on a swipe anywhere, which takes a drag to the right from sliders and cards. Back stays on the edge.
  return <><Stack.Screen options={{ fullScreenGestureEnabled: false }} /><Gallery /></>;
}
