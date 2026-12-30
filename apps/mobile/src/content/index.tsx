// Native side of the content webview: feeds it the theme and the type size, sizes it to its content and keeps it
// hidden until its first layout, so neither a white page nor a jump shows.
import * as Browser from 'expo-web-browser';
import { memo, type RefObject, useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, type StyleProp, View, type ViewStyle, useWindowDimensions } from 'react-native';
import { type Colors, useTheme } from '../theme';
import { Loader } from '@app/ui/native/motion';
import type { SubjectArea } from '@app/shared';
import { AREA_LOADER } from '../subject-motion';
import { Note } from '../ui';
import Doc, { type DocMessage } from './Doc';
import type { Doc as DocData, DocColors, MinaAction } from './types';

export type { Doc as DocData, MinaAction, MinaItem, MinaProgress, Tile } from './types';
export { plainChem } from './plainChem';

/** lineStrong → line-strong, ink2 → ink-2, atomN2 → atom-n-2: the CSS names of packages/ui/src/theme.css. */
const cssName = (k: string) => k.replace(/([A-Z0-9])/g, (m) => `-${m.toLowerCase()}`);
const toCss = (c: Colors): DocColors => Object.fromEntries(Object.entries(c).map(([k, v]) => [cssName(k), v]));

type Props = {
  doc: DocData;
  onPick?: (i: number) => void;
  /** A keyed question doc is laid out (its height already went to setHeight): see `key` in types.ts. */
  onReady?: (key: string) => void;
  /** Ask Mina's transcript: a tap the screen acts on. */
  onMina?: (a: MinaAction) => void;
  style?: StyleProp<ViewStyle>;
  minHeight?: number;
  /** The subject, for its loader while the page first opens. */
  area?: SubjectArea;
  /** Keep the page hidden (behind the spinner) though it has a height: a reused view waiting for its new doc's 'ready'. */
  hidden?: boolean;
};

/** onPick, onReady and onMina may be new functions each time: the page always calls the ones of the latest render. */
export function Content({ onPick, onReady, onMina, ...view }: Props) {
  const calls = useRef<Calls>({ onPick, onReady, onMina });
  calls.current = { onPick, onReady, onMina };
  return <ContentView {...view} calls={calls} />;
}

type Calls = Pick<Props, 'onPick' | 'onReady' | 'onMina'>;

/** Re-renders only for a new doc (or theme): each render of the webview wrapper re-sends every prop to the page, so
 *  typing in a field next to it must not render it. */
const ContentView = memo(function ContentView({ doc, calls, style, minHeight = 0, area, hidden = false }: Omit<Props, keyof Calls> & { calls: RefObject<Calls> }) {
  const { c, dark } = useTheme();
  const { fontScale } = useWindowDimensions();
  const colors = useMemo(() => toCss(c), [c]);
  const [height, setHeight] = useState(0);
  const receive = useCallback((m: DocMessage) => {
    // The page posts its height before 'ready', so the height is set first.
    if (m.t === 'height') setHeight(m.v);
    else if (m.t === 'ready') calls.current.onReady?.(m.v);
    else if (m.t === 'pick') calls.current.onPick?.(m.v);
    else if (m.t === 'mina') calls.current.onMina?.(m.v);
    else if (m.t === 'link') void Browser.openBrowserAsync(m.v);
  }, [calls]);
  // Never changes: the page's messages arrive through onMessage (see Doc.tsx), and the size is set on the View around
  // the webview, so a new height does not re-render (and re-send props to) the webview.
  const dom = useMemo(
    () => ({
      scrollEnabled: false,
      bounces: false,
      style: { flex: 1, backgroundColor: 'transparent' },
      containerStyle: { flex: 1, backgroundColor: 'transparent' },
      showsVerticalScrollIndicator: false,
      showsHorizontalScrollIndicator: false,
      onMessage: (e: { nativeEvent: { data: string } }) => {
        let msg: { type?: string; data?: DocMessage };
        try {
          msg = JSON.parse(e.nativeEvent.data);
        } catch {
          return;
        }
        if (msg.type === 'stemina' && msg.data) receive(msg.data);
      },
    }),
    [receive],
  );
  return (
    <View style={[{ height: height || minHeight || 1 }, style]}>
      {/* Hidden until the page has measured itself; a spinner holds the space meanwhile. */}
      <View style={{ flex: 1, opacity: height && !hidden ? 1 : 0 }}>
        <Doc doc={doc} colors={colors} dark={dark} scale={Math.min(fontScale, 2)} dom={dom} onWebMessage={Platform.OS === 'web' ? receive : undefined} />
      </View>
      {(!height || hidden) && minHeight >= 40 ? (
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
          {area && !height ? <Loader bare look={AREA_LOADER[area]} /> : <ActivityIndicator color={c.brand} accessibilityLabel="Loading" />}
        </View>
      ) : null}
    </View>
  );
});

/** A short content line: native text (with K_c notation) unless it holds maths or Markdown, which needs the webview. */
export function Line({ text, size = 14, tone = 'ink2' }: { text: string; size?: number; tone?: 'ink' | 'ink2' | 'muted' }) {
  if (/[$\\*]/.test(text)) return <Content doc={{ kind: 'rich', text, size, tone }} />;
  return <Note text={text} size={size} color={tone} />;
}

