// Development only (../../app/ui.tsx loads it only in a dev build): every component of the UI library's motion kit, live, in
// the four looks. Open /ui, or /ui?family=Sliders&look=dark. One file in ./families per family, listed here.
import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, ThemeContext, themeOf } from '@app/ui/native';
import type { Look } from '@app/ui/tokens';
import { ScrollStep } from './Demo';
import Sliders from './families/Sliders';
import Knobs from './families/Knobs';
import Volumes from './families/Volumes';
import Switches from './families/Switches';
import Buttons from './families/Buttons';
import Progress from './families/Progress';
import Loaders from './families/Loaders';
import Reactions from './families/Reactions';
import Celebrations from './families/Celebrations';
import PullToRefresh from './families/Pull to refresh';
import Timers from './families/Timers';
import Navigation from './families/Navigation';
import Menus from './families/Menus';
import Notices from './families/Notices';
import Numbers from './families/Numbers';
import Inputs from './families/Inputs';
import Charts from './families/Charts';
import Cards from './families/Cards';
import PointerAndText from './families/Pointer and text';
import Players from './families/Players';

const FAMILIES: Record<string, () => React.ReactNode> = {
  Sliders,
  Knobs,
  Volumes,
  Switches,
  Buttons,
  Progress,
  Loaders,
  Reactions,
  Celebrations,
  'Pull to refresh': PullToRefresh,
  Timers,
  Navigation,
  Menus,
  Notices,
  Numbers,
  Inputs,
  Charts,
  Cards,
  'Pointer and text': PointerAndText,
  Players,
};

/** Keyed by its link, so opening another one while the gallery is up switches to it. */
export default function Gallery() {
  const p = useLocalSearchParams<{ family?: string; look?: Look }>();
  return <Page key={`${p.family} ${p.look}`} {...p} />;
}
function Page(p: { family?: string; look?: Look }) {
  const [look, setLook] = useState<Look>(p.look ?? 'island');
  const [family, setFamily] = useState(p.family ?? Object.keys(FAMILIES)[0]);
  const theme = useMemo(() => themeOf(look), [look]);
  const inset = useSafeAreaInsets();
  const View_ = FAMILIES[family];
  const [step, setStep] = useState(0);
  return (
    <ThemeContext.Provider value={theme}>
      <ScrollView automaticallyAdjustKeyboardInsets scrollEventThrottle={64} onScroll={(e) => setStep(Math.round(e.nativeEvent.contentOffset.y / 150))} style={{ flex: 1, backgroundColor: theme.c.bg }} contentContainerStyle={{ padding: 16, paddingTop: inset.top + 12, paddingBottom: inset.bottom + 40, gap: 16 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {(['island', 'christmas', 'dark', 'light'] as const).map((l) => <Button key={l} size="sm" title={l} variant={l === look ? 'primary' : 'secondary'} onPress={() => setLook(l)} />)}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {Object.keys(FAMILIES).map((n) => <Button key={n} size="sm" title={n} variant={n === family ? 'primary' : 'secondary'} onPress={() => setFamily(n)} />)}
        </View>
        <ScrollStep value={step}>{View_ && <View_ />}</ScrollStep>
      </ScrollView>
    </ThemeContext.Provider>
  );
}
