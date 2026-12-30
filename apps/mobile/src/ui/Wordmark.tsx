// The Stemina wordmark as the web draws it: the unchanged wordmark art, plus the skin's trim on island (Sunrail train)
// and christmas (pixel cap), placed over it exactly as the trim's viewBox says (-9 -18.25 198 54.75 on a 180-wide mark).
import { Image } from 'expo-image';
import { View } from 'react-native';
import { useTheme, type Look } from '../theme';

const BASE = { light: require('../../assets/wordmark-light.png'), dark: require('../../assets/wordmark-dark.png') };
const TRIM = {
  island: require('../../../../design/shared/assets/stemina-wordmark/island.svg'),
  christmas: require('../../../../design/shared/assets/christmas/wordmark.svg'),
};

export function Wordmark({ width, look: forced }: { width: number; look?: Look }) {
  const theme = useTheme();
  const look = forced ?? theme.look;
  const h = (width * 146) / 720;
  const trim = look === 'island' || look === 'christmas' ? TRIM[look] : null;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="Stemina" style={{ width, height: h }}>
      <Image source={look === 'dark' ? BASE.dark : BASE.light} style={{ width, height: h }} contentFit="contain" />
      {trim && (
        <Image source={trim} contentFit="fill"
          style={{ position: 'absolute', left: (-width * 9) / 180, top: (-width * 18.25) / 180, width: (width * 198) / 180, height: (width * 54.75) / 180 }} />
      )}
    </View>
  );
}
