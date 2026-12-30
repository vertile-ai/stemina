// Pull to refresh on the phone. The scene (../../motion/pulls.ts) sits behind the list, whose top `peek` pt always show;
// the list starts scrolled past a see-through spacer that uncovers the rest of the scene. Pulling down at the top just
// scrolls into that spacer, so the gesture stays the scroll view's own on iOS and Android alike (Android has no overscroll
// to borrow) and normal scrolling is untouched. The spacer is TRIGGER tall, so the same finger travel arms every look.
// Screen readers reach the spacer as a Refresh button.
import { haptic } from '../haptics';
import { useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { ScrollView, View, type NativeScrollEvent, type ScrollViewInstance, type NativeSyntheticEvent, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { leap, MIN_SHOW, TRIGGER, type PullLook } from '../../motion/pulls';
import { useClock, useSpring } from '../../motion/hooks';
import { Icon } from '../Icon';
import { useTheme } from '../theme';
import { Txt } from '../Txt';
import { SceneView } from './Scene';

/** The gesture: a list that rests `rest` pt down, past a spacer of that height, and what the pull is doing. */
function usePull({ refreshing, onRefresh, rest, scrollTo }: { refreshing: boolean; onRefresh: () => void; rest: number; scrollTo: (y: number, animated: boolean) => void }) {
  const still = useReducedMotion();
  const y = useRef(rest);
  const dragging = useRef(false);
  const placed = useRef(false);
  const sized = useRef(false);
  const later = useRef<ReturnType<typeof setTimeout>>(undefined);
  const reach = useRef(0);
  const fromTop = useRef(false);
  const [pull, setPull] = useState(0);
  const [armed, setArmed] = useState(false);
  const [height, setHeight] = useState(0);
  const [fired, setFired] = useState(false);
  const t = useClock(fired || refreshing);
  const open = refreshing || (fired && t < MIN_SHOW);
  const press = useSpring(open ? 1 : 0, still, { stiffness: 300, damping: 26 });
  const go = (to: number) => scrollTo(to, !still);
  const fire = () => { fromTop.current = false; setFired(true); setArmed(false); onRefresh(); go(0); };

  // Close once the refresh is over, and forget the release when the header is shut.
  useEffect(() => { if (!open && y.current < rest) go(rest); }, [open]);
  useEffect(() => { if (fired && !open && pull < 0.01) setFired(false); }, [fired, open, pull]);

  const scroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    y.current = e.nativeEvent.contentOffset.y;
    const v = Math.min(1.3, Math.max(0, (rest - y.current) / rest));
    if (v > 0 || pull > 0) setPull(v);
    reach.current = v;
    if (!dragging.current) {
      // A long flick from the top counts too when its momentum opens the rest of the header (see `release`).
      if (fromTop.current && !open && v >= 0.98) { haptic('medium'); fire(); }
      pause();
    }
    const now = dragging.current && !open && v >= 0.98;
    // One firm tap as the pull passes the point where letting go refreshes.
    if (now && !armed) haptic('medium');
    if (now !== armed) setArmed(now);
  };
  // Once the list has stood still for a moment short of the trigger, it slides home. Not sooner: iOS reports the end of a
  // drag before its own momentum starts, and a scroll asked for then is lost and takes the momentum's end event with it.
  const settle = () => { if (!open && !dragging.current && y.current < rest) go(rest); };
  const latest = useRef(settle);
  latest.current = settle;
  const pause = () => { clearTimeout(later.current); later.current = setTimeout(() => latest.current(), 90); };
  useEffect(() => () => clearTimeout(later.current), []);
  const release = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    dragging.current = false;
    const pulled = Math.max(reach.current, (rest - e.nativeEvent.contentOffset.y) / rest);
    if (!open && pulled >= 0.98) return fire();
    // Momentum may finish a pull that the finger took most of the way, not a light flick or a fling through the rows.
    if (pulled < 0.66) fromTop.current = false;
    if (Math.abs(e.nativeEvent.velocity?.y ?? 1) < 0.05) settle();
    pause();
  };
  // Start below the header, once both the box and the rows are laid out, in either order. iOS can drop the first
  // `contentOffset`, given before that.
  const place = () => { if (!placed.current && height && sized.current) { placed.current = true; scrollTo(rest, false); } };
  useEffect(place, [height]); // eslint-disable-line react-hooks/exhaustive-deps -- when the box gets its height

  return {
    armed, open, height, setHeight, fire,
    frame: { v: pull, press: press.v, t: open || fired ? t : 0 },
    onScroll: scroll,
    onScrollBeginDrag: (e: NativeSyntheticEvent<NativeScrollEvent>) => { dragging.current = true; fromTop.current = e.nativeEvent.contentOffset.y <= rest + 1; clearTimeout(later.current); },
    onScrollEndDrag: release,
    onContentSizeChange: () => { sized.current = true; place(); },
  };
}

/** What screen readers find above the list. */
function Spacer({ height, open, fire }: { height: number; open: boolean; fire: () => void }) {
  return <View style={{ height }} accessible accessibilityRole="button" accessibilityLabel="Refresh" accessibilityState={{ busy: open }}
    accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={() => { if (!open) fire(); }} />;
}

/** `style` sizes the box (give it a height or flex). */
export function PullToRefresh({ refreshing, onRefresh, look = leap, style, children }: {
  refreshing: boolean; onRefresh: () => void; look?: PullLook; style?: StyleProp<ViewStyle>; children: ReactNode;
}) {
  const { c } = useTheme();
  const list = useRef<ScrollViewInstance>(null);
  const { armed, open, height, setHeight, fire, frame, ...on } = usePull({ refreshing, onRefresh, rest: TRIGGER, scrollTo: (y, animated) => list.current?.scrollTo({ y, animated }) });
  return (
    <View style={[{ overflow: 'hidden', borderRadius: 16, backgroundColor: c.bg }, style]} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      <SceneView scene={look} frame={frame} style={{ position: 'absolute', top: 0, left: 0, right: 0 }} />
      <ScrollView showsVerticalScrollIndicator={false} ref={list} nestedScrollEnabled contentOffset={{ x: 0, y: TRIGGER }} scrollEventThrottle={16} accessibilityState={{ busy: open }} {...on}
        contentContainerStyle={{ minHeight: height + TRIGGER }}>
        <Spacer height={look.h} open={open} fire={fire} />
        <View style={{ flexGrow: 1, backgroundColor: c.bg, borderTopLeftRadius: 16, borderTopRightRadius: 16, shadowColor: '#000', shadowOpacity: 0.16, shadowRadius: 8, shadowOffset: { width: 0, height: -4 }, elevation: 4 }}>
          <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ height: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
            <View style={{ transform: [{ rotate: armed ? '180deg' : '0deg' }] }}><Icon name={open ? 'refresh' : 'arrow_downward'} size={16} color={armed ? 'ink' : 'muted'} /></View>
            <Txt size={12} weight="bold" color={armed ? 'ink' : 'muted'}>{open ? 'Refreshing…' : armed ? 'Release to refresh' : 'Pull to refresh'}</Txt>
          </View>
          {children}
        </View>
      </ScrollView>
    </View>
  );
}

/** How far down a PullPage's list rests, for a "scroll to top" of the page's own. */
export const PULL_REST = leap.h + 12;
/** What a PullPage gives its list. Put `header` first in the list's header and `minHeight` on its content. */
export interface PullListProps extends Pick<ReturnType<typeof usePull>, 'onScroll' | 'onScrollBeginDrag' | 'onScrollEndDrag' | 'onContentSizeChange'> {
  contentOffset: { x: number; y: number }; scrollEventThrottle: number; header: ReactElement; minHeight: number;
}
/** Pull to refresh for a whole page whose background shows through: at rest nothing of the scene is seen; pulled, it opens
 *  as a card in the gap over the rows, `top` pt down. `list` renders the page's own list (a long one stays virtualised),
 *  and is not called again while the card moves. */
export function PullPage({ refreshing, onRefresh, look = leap, top, scrollTo, list }: {
  refreshing: boolean; onRefresh: () => void; look?: PullLook; top: number; scrollTo: (y: number, animated: boolean) => void; list: (p: PullListProps) => ReactElement;
}) {
  const { c } = useTheme();
  const pull = usePull({ refreshing, onRefresh, rest: PULL_REST, scrollTo });
  const { open, height, setHeight, frame } = pull;
  const latest = useRef(pull);
  latest.current = pull;
  const rows = useMemo(() => list({
    onScroll: (e) => latest.current.onScroll(e), onScrollBeginDrag: (e) => latest.current.onScrollBeginDrag(e), onScrollEndDrag: (e) => latest.current.onScrollEndDrag(e),
    onContentSizeChange: () => latest.current.onContentSizeChange(),
    contentOffset: { x: 0, y: PULL_REST }, scrollEventThrottle: 16, minHeight: height + PULL_REST,
    header: <Spacer height={PULL_REST} open={open} fire={() => latest.current.fire()} />,
  }), [list, height, open]);
  // The gap less some air under the header; the whole scene at the trigger, however far the pull goes on.
  const shown = Math.max(0, Math.min(look.h, frame.v * PULL_REST - 6));
  return (
    <View style={{ flex: 1 }} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      {shown > 0 && (
        <View style={{ position: 'absolute', top, left: 16, right: 16, height: shown, borderRadius: 20, overflow: 'hidden', borderWidth: 2, borderColor: c.line }}>
          <SceneView scene={look} frame={{ ...frame, v: Math.min(1, frame.v) }} />
        </View>
      )}
      {rows}
    </View>
  );
}
