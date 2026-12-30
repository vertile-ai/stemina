// Cards that move as a group, on the phone: a pile you throw away one by one, and a fan (arc, ring or spotlight) you turn
// through. Same names and maths as the web's (../../web/motion/Cards.tsx). The single cards are in ./CardFaces.tsx and the
// choosers in ./CardChoosers.tsx.
import { haptic } from '../haptics';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { PanResponder, Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { depthOf, dragPlace, FAN, fanOffset, fanPlace, flyPlace, settleIndex, stackPlace, STACK_DEPTH, throwOf, type FanLayout } from '../../motion/cards';
import { useSpring } from '../../motion/hooks';
import { IconButton } from '../Button';
import { useTheme } from '../theme';
import { Txt } from '../Txt';
import { useFace } from './CardFaces';

export * from './CardFaces';
export * from './CardChoosers';

const thud = () => haptic('light');

/** A horizontal drag that lets vertical scrolling and taps through: offset while held, and `onEnd(dx, vx px/s)`. */
function usePan(onEnd: (dx: number, vx: number) => void) {
  const [dx, setDx] = useState<number | null>(null);
  const end = useRef(onEnd);
  end.current = onEnd;
  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_, g) => setDx(g.dx),
    onPanResponderRelease: (_, g) => { setDx(null); end.current(g.dx, g.vx * 1000); },
    onPanResponderTerminate: () => setDx(null),
  }), []);
  return { dx, handlers: pan.panHandlers };
}

function StackCard({ d, place, held, minHeight, onSize, children }: {
  d: number; place: { x: number; y: number; rot: number; scale: number; o: number; z: number }; held: boolean; minHeight: number; onSize: (h: number) => void; children: ReactNode;
}) {
  const still = useReducedMotion();
  const face = useFace();
  const s = { stiffness: 300, damping: 24 };
  const x = useSpring(place.x, still || held, s);
  const y = useSpring(place.y, still || held, s);
  const rot = useSpring(place.rot, still || held, s);
  const scale = useSpring(place.scale, still || held, s);
  return (
    <View onLayout={(e) => onSize(e.nativeEvent.layout.height)} importantForAccessibility={d === 0 ? 'auto' : 'no-hide-descendants'} accessibilityElementsHidden={d !== 0}
      pointerEvents={d === 0 ? 'auto' : 'none'}
      style={[face, { position: 'absolute', left: 0, right: 0, top: 0, padding: 18, minHeight, zIndex: place.z, opacity: place.o, transform: [{ translateX: x.v }, { translateY: y.v }, { rotate: `${rot.v}deg` }, { scale: scale.v }] }]}>
      {children}
    </View>
  );
}

/** A pile of cards: drag the top one away (or press next) and the next rises; it tucks in at the back, so the pile goes
 *  round. Back brings the last one back. For a list of mistakes to go through. */
export function CardStack<T>({ items, render, label, style }: { items: T[]; render: (item: T) => ReactNode; label: string; style?: StyleProp<ViewStyle> }) {
  const still = useReducedMotion();
  const n = items.length;
  const [top, setTop] = useState(0);
  const [w, setW] = useState(300);
  const [heights, setHeights] = useState<Record<number, number>>({});
  const [flying, setFlying] = useState<{ i: number; dir: number } | null>(null);
  const shown = ((top % n) + n) % n;
  const next = (dir: number) => { if (n < 2) return; thud(); setFlying({ i: shown, dir }); setTop(top + 1); };
  const back = () => { if (n > 1) { setFlying(null); setTop(top - 1); } };
  const pan = usePan((dx, vx) => { const dir = throwOf(dx, vx, w); if (dir) next(dir); });
  useEffect(() => {
    if (!flying) return;
    const t = setTimeout(() => setFlying(null), still ? 0 : 200);
    return () => clearTimeout(t);
  }, [flying, still]);
  const tallest = Math.max(80, ...Object.values(heights));
  return (
    <View style={[{ alignSelf: 'stretch', gap: 12 }, style]}>
      <View accessibilityLabel={label} onLayout={(e) => setW(e.nativeEvent.layout.width)} {...pan.handlers} style={{ height: tallest + STACK_DEPTH * 10 }}>
        {items.map((item, i) => {
          const d = depthOf(i, top, n);
          const fly = flying?.i === i;
          const held = d === 0 && pan.dx !== null && !fly;
          const p = fly ? { ...flyPlace(flying.dir, w), scale: 1, o: 1 } : held ? { ...dragPlace(pan.dx ?? 0, 0), scale: 1, o: 1 } : { x: 0, rot: 0, ...stackPlace(d) };
          return (
            // Every card is as tall as the tallest, so a longer card behind never shows its text below the top one.
            <StackCard key={i} d={d} held={held} minHeight={tallest} place={{ ...p, z: fly ? n + 1 : n - d }} onSize={(h) => setHeights((s) => (s[i] === h ? s : { ...s, [i]: h }))}>
              {render(item)}
            </StackCard>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <IconButton icon="arrow_back" label="Previous card" onPress={back} disabled={n < 2} />
        <Txt size={14} color="ink2" accessibilityLiveRegion="polite">{`${shown + 1} of ${n}`}</Txt>
        <IconButton icon="arrow_forward" label="Next card" onPress={() => next(1)} disabled={n < 2} />
      </View>
    </View>
  );
}

/** Cards in an arc, a ring or a spotlight row, the focus in front. Drag to turn it (it runs on a little and settles), tap
 *  a card or the arrows to bring it forward. `caption` names the focused card under the fan. */
export function CardFan<T>({ items, render, layout = 'arc', label, caption, style }: {
  items: T[]; render: (item: T, focus: boolean) => ReactNode; layout?: FanLayout; label: string; caption?: (item: T) => string; style?: StyleProp<ViewStyle>;
}) {
  const still = useReducedMotion();
  const { c } = useTheme();
  const face = useFace();
  const n = items.length;
  const wrap = layout === 'ring';
  const size = FAN[layout];
  const step = size.w * 0.9;
  const [w, setW] = useState(340);
  const [index, setIndex] = useState(wrap ? 0 : Math.floor((n - 1) / 2));
  const go = (i: number) => { const to = wrap ? i : Math.min(n - 1, Math.max(0, i)); if (to !== index) haptic('select'); setIndex(to); };
  const pan = usePan((dx, vx) => go(settleIndex(index - dx / step, -vx / step, n, wrap)));
  const at = useSpring(index - (pan.dx ?? 0) / step, still, { stiffness: 220, damping: 24 });
  const focus = ((index % n) + n) % n;
  return (
    <View style={[{ alignSelf: 'stretch', gap: 8 }, style]}>
      <View accessibilityLabel={label} onLayout={(e) => setW(e.nativeEvent.layout.width)} {...pan.handlers}
        // The side cards run past the content, to the edge of the stage it stands on.
        style={{ height: size.stage, overflow: 'hidden', marginHorizontal: -16 }}>
        {items.map((item, i) => {
          const d = fanOffset(i, at.v, n, wrap);
          if (Math.abs(d) > 4.5) return null;
          const p = fanPlace(layout, d, w);
          if (p.dim >= 1) return null;
          const front = fanOffset(i, index, n, wrap) === 0;
          return (
            <Pressable key={i} onPress={() => go(index + fanOffset(i, index, n, wrap))} accessible={front} accessibilityElementsHidden={!front} importantForAccessibility={front ? 'auto' : 'no-hide-descendants'}
              style={[face, { position: 'absolute', top: 12, left: w / 2 - size.w / 2, width: size.w, height: size.h, zIndex: Math.round(p.z),
                transform: [{ translateX: p.x }, { translateY: p.y }, { rotate: `${p.rot}deg` }, { scaleX: p.scale * p.squash }, { scaleY: p.scale }] }]}>
              {/* Its own corners, inside the edge: iOS clips a filled child at the card's outer corners, over the edge. */}
              <View style={{ flex: 1, borderRadius: face.borderRadius as number - 2, overflow: 'hidden' }}>{render(item, front)}</View>
              <View pointerEvents="none" style={{ position: 'absolute', inset: 0, backgroundColor: c.bg, opacity: p.dim * 0.6 }} />
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <IconButton icon="chevron_left" label="Previous" onPress={() => go(index - 1)} disabled={!wrap && index <= 0} />
        <Txt size={14} weight="bold" accessibilityLiveRegion="polite" style={{ flex: 1, textAlign: 'center' }}>{caption?.(items[focus]) ?? ''}</Txt>
        <IconButton icon="chevron_right" label="Next" onPress={() => go(index + 1)} disabled={!wrap && index >= n - 1} />
      </View>
    </View>
  );
}
