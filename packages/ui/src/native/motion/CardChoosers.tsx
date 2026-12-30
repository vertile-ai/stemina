// Cards for choosing and comparing, on the phone: a before/after slider, choice cards whose selection slides between
// them, a list that regroups when it changes, and a grid dealt in from a pile. Same names as the web's
// (../../web/motion/CardChoosers.tsx).
import { haptic } from '../haptics';
import { Children, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, View, type GestureResponderEvent, type LayoutRectangle, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';
import { DEAL_GAP, handle, pileTurn, GLASS } from '../../motion/cards';
import { useSpring } from '../../motion/hooks';
import { Icon } from '../Icon';
import { useTheme } from '../theme';
import { Txt } from '../Txt';
import { inFace, useFace } from './CardFaces';
import { HoldTouch } from './HoldTouch';
import { SceneView } from './Scene';

const tick = () => haptic('select');

/** Two pictures in one frame with a handle between them: `before` on the left, `after` on the right. Drag anywhere on it;
 *  screen readers get an adjustable control. */
export function CompareSlider({ before, after, label, beforeLabel = 'Before', afterLabel = 'After', style }: {
  before: ReactNode; after: ReactNode; label: string; beforeLabel?: string; afterLabel?: string; style?: StyleProp<ViewStyle>;
}) {
  const still = useReducedMotion();
  const { c } = useTheme();
  const card = useFace();
  const [w, setW] = useState(1);
  const [value, setValue] = useState(50);
  const [held, setHeld] = useState(false);
  const from = useRef(50);
  const v = useSpring(value, still, { stiffness: 700, damping: 40 });
  const press = useSpring(held ? 1 : 0, still, { stiffness: 420, damping: 24 });
  const set = (n: number) => setValue(Math.round(Math.min(100, Math.max(0, n))));
  const drag = (e: GestureResponderEvent) => set(((e.nativeEvent.locationX - 2) / w) * 100);
  const x = (v.v / 100) * w;
  // The knob stops inside the frame, so it is whole at both ends; the edge itself goes all the way.
  const knob = Math.min(w - 28, Math.max(28, x));
  const chip = (text: string, side: 'left' | 'right', shown: boolean) => (
    <View style={{ position: 'absolute', top: 10, [side]: 10, opacity: shown ? 1 : 0, backgroundColor: c.surface, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 3 }}>
      <Txt size={12} weight="bold">{text}</Txt>
    </View>
  );
  return (
    <View style={[{ alignSelf: 'stretch' }, style]}>
    <HoldTouch sideways>
    <View accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ text: `${value}% ${beforeLabel}, ${100 - value}% ${afterLabel}` }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={(e) => set(value + (e.nativeEvent.actionName === 'increment' ? 10 : -10))}
      onStartShouldSetResponder={() => true}
      onResponderGrant={(e) => { from.current = value; setHeld(true); drag(e); }} onResponderMove={drag} onResponderRelease={() => setHeld(false)}
      onResponderTerminate={() => { setHeld(false); setValue(from.current); }}
      style={card}>
      <View pointerEvents="none" style={inFace()} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <View>{before}</View>
      {/* The after picture keeps its full width and slides under a window that starts at the handle. */}
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: x, right: 0, overflow: 'hidden' }}>
        <View style={{ position: 'absolute', top: 0, bottom: 0, left: -x, width: w }}>{after}</View>
      </View>
      {chip(beforeLabel, 'left', v.v > 22)}
      {chip(afterLabel, 'right', v.v < 78)}
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: x - 2, width: 4, backgroundColor: c.surface }} />
      <View pointerEvents="none" style={{ position: 'absolute', top: '50%', left: knob - 22, marginTop: -22 }}><SceneView scene={handle} frame={{ press: press.v }} /></View>
      </View>
    </View>
    </HoldTouch>
    </View>
  );
}

/** The frame round the chosen card. It starts on the first choice, so only a change makes it slide. */
function ChoiceFrame({ r, glass }: { r: LayoutRectangle; glass?: boolean }) {
  const still = useReducedMotion();
  const { c } = useTheme();
  const spring = { stiffness: 300, damping: 22 };
  const x = useSpring(r.x, still, spring);
  const y = useSpring(r.y, still, spring);
  const w = useSpring(r.width, still, spring);
  const h = useSpring(r.height, still, spring);
  return <View pointerEvents="none" style={{ position: 'absolute', left: x.v, top: y.v, width: w.v, height: h.v, borderRadius: 16, borderWidth: glass ? 2.5 : 4, borderColor: glass ? GLASS.frame : c.brandInk }} />;
}
/** Cards to pick one of, as radio buttons: a thick frame slides from the old choice to the new one and settles. */
export function ChoiceCards<V extends string>({ options, value, onChange, label, glass, style }: {
  options: { value: V; label: string; content?: ReactNode }[]; value: V; onChange: (v: V) => void; label: string;
  /** Frosted cards for a dark or coloured stage. */
  glass?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  const [boxes, setBoxes] = useState<Record<number, LayoutRectangle>>({});
  const at = options.findIndex((o) => o.value === value);
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={[{ alignSelf: 'stretch', flexDirection: 'row', gap: 10 }, style]}>
      {options.map((o, i) => {
        const on = i === at;
        return (
          <Pressable key={o.value} accessibilityRole="radio" accessibilityLabel={o.label} accessibilityState={{ checked: on }} onPress={() => { if (!on) { tick(); onChange(o.value); } }}
            onLayout={(e) => { const l = e.nativeEvent.layout; setBoxes((b) => ({ ...b, [i]: l })); }}
            style={{ flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 2, padding: 10, borderRadius: 16, ...(glass
              ? { borderWidth: 1.5, borderColor: GLASS.edge, backgroundColor: on ? GLASS.on : GLASS.fill }
              : { borderWidth: 2, borderBottomWidth: 4, borderColor: c.line, backgroundColor: on ? c.selected : c.surface }) }}>
            {o.content}
            <Txt size={14} weight="bold" color={on && !glass ? 'brandInk' : 'ink'}>{o.label}</Txt>
            <View style={{ position: 'absolute', right: 4, top: 4, transform: [{ scale: on ? 1 : 0 }] }}><Icon name="check_circle" size={18} color={glass ? 'ink' : 'brandInk'} /></View>
          </Pressable>
        );
      })}
      {boxes[at] ? <ChoiceFrame r={boxes[at]} glass={glass} /> : null}
    </View>
  );
}

// No overshoot: a row that shoots past its place lands on its neighbour.
const regroup = LinearTransition.springify().mass(1).damping(29).stiffness(200);
/** A list whose rows slide to their new places when it changes (a filter, a sort, a row saved into another group); new
 *  rows fade in and gone ones fade out, and the list's own height moves with them. Give each item a stable key. */
export function RegroupList<T>({ items, keyOf, render, label, style }: {
  items: T[]; keyOf: (item: T) => string; render: (item: T) => ReactNode; label: string; style?: StyleProp<ViewStyle>;
}) {
  const still = useReducedMotion();
  const [tall, setTall] = useState<number | null>(null);
  // The first measured height is where it starts, not a place to grow to.
  const [ready, setReady] = useState(false);
  useEffect(() => { if (tall !== null) setReady(true); }, [tall]);
  const h = useSpring(tall ?? 0, still || !ready, { stiffness: 200, damping: 29 }).v;
  return (
    <View accessibilityRole="list" accessibilityLabel={label} style={[{ alignSelf: 'stretch', height: tall === null ? undefined : h }, style]}>
      <View onLayout={(e) => setTall(e.nativeEvent.layout.height)} style={[{ gap: 8 }, tall !== null && { position: 'absolute', left: 0, right: 0, top: 0 }]}>
        {items.map((item) => <Animated.View key={keyOf(item)} layout={regroup} entering={FadeIn.duration(220)} exiting={FadeOut.duration(150)}>{render(item)}</Animated.View>)}
      </View>
    </View>
  );
}

function Dealt({ i, round, midX, midY, still, width, children }: { i: number; round: number; midX: number; midY: number; still: boolean; width: number; children: ReactNode }) {
  const p = useSharedValue(still ? 1 : 0);
  const at = useRef({ x: 0, y: 0 });
  const dx = useSharedValue(0);
  const dy = useSharedValue(0);
  useEffect(() => {
    if (still) { p.value = 1; return; }
    p.value = 0;
    p.value = withDelay(i * DEAL_GAP, withSpring(1, { mass: 1, damping: 15, stiffness: 170 }));
  }, [round, still, i, p]);
  useEffect(() => { dx.value = midX - at.current.x; dy.value = midY - at.current.y; }, [midX, midY, dx, dy]);
  const turn = pileTurn(i);
  const look = useAnimatedStyle(() => ({
    opacity: Math.min(1, p.value * 5),
    transform: [{ translateX: dx.value * (1 - p.value) }, { translateY: dy.value * (1 - p.value) }, { rotate: `${turn * (1 - p.value)}deg` }, { scale: 0.7 + 0.3 * p.value }],
  }));
  return (
    <Animated.View style={[{ width }, look]} onLayout={(e) => {
      const l = e.nativeEvent.layout;
      at.current = { x: l.x + l.width / 2, y: l.y + l.height / 2 };
      dx.value = midX - at.current.x;
      dy.value = midY - at.current.y;
    }}>{children}</Animated.View>
  );
}
/** Children dealt in from a pile in the middle into a grid of `columns`, one after another, each turning straight as it
 *  lands. It deals on mount and again whenever `deal` changes. */
export function DealIn({ children, deal, columns = 3, style }: { children: ReactNode; deal?: unknown; columns?: number; style?: StyleProp<ViewStyle> }) {
  const still = useReducedMotion();
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [round, setRound] = useState(0);
  useEffect(() => setRound((r) => r + 1), [deal]);
  const gap = 8;
  const width = (box.w - gap * (columns - 1)) / columns;
  return (
    <View onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })} style={[{ alignSelf: 'stretch', flexDirection: 'row', flexWrap: 'wrap', gap }, style]}>
      {box.w > 0 && Children.toArray(children).map((c, i) => (
        <Dealt key={i} i={i} round={round} midX={box.w / 2} midY={box.h / 2} still={still} width={width}>{c}</Dealt>
      ))}
    </View>
  );
}
