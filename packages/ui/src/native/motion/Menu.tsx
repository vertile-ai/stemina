// Menus on the phone. <RadialMenu>: a round trigger opens a menu drawn by the same scenes as the web's
// (../../motion/menus.ts), its options menu items laid over the drawing. <Select>: a button whose list unfolds under it,
// pushing what follows down. Each pick gives a light tick.
import { haptic } from '../haptics';
import { useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, Text, View, type GestureResponderEvent, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { FIELD, PAD, ring, ROW, rowIn, slide, type MenuLook, type SelectLook } from '../../motion/menus';
import { useOnce, useSpring } from '../../motion/hooks';
import { part, TICK, type Frame, type Scene } from '../../motion/scene';
import { Txt } from '../Txt';
import { font, useTheme } from '../theme';
import { HoldTouch } from './HoldTouch';
import { PoseFace, type NavItem } from './NavBar';
import { SceneView } from './Scene';

const tick = () => haptic('select');

/** A round plus that opens a few choices ("Add a note, photo, video …"). `look`: `menus.ring` (default), `drop`, `pull`
 *  or `pick`. Picking closes it and calls `onPick`. */
export function RadialMenu<K extends string>({ items, onPick, label, look = ring, style }: {
  items: Omit<NavItem<K>, 'badge'>[]; onPick: (key: K) => void;
  /** The trigger's name ("Add"). */
  label: string; look?: MenuLook; style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  const still = useReducedMotion();
  const box = useRef<ComponentRef<typeof View>>(null);
  const origin = useRef<[number, number]>([0, 0]);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const [held, setHeld] = useState(false);
  const n = items.length;
  const v = useSpring(open ? 1 : 0, still, { stiffness: 300, damping: 20 });
  const h = useSpring(at / Math.max(1, n - 1), still, { stiffness: 520, damping: 34 });
  const press = useSpring(held ? 1 : 0, still, { stiffness: 600, damping: 30 });
  const f: Frame = { w: look.w, h: look.h, v: v.v, v2: h.v, vel: v.vel, press: press.v, over: 0, t: 0, n, text: '', c, still, img: {} };
  const shown = open || v.v > 0.02;

  const choose = (i: number) => { tick(); setOpen(false); onPick(items[i].key); };
  // With `drag`, a finger on the open menu moves the highlight to the nearest option, and lifting it picks.
  const nearest = (e: GestureResponderEvent) => {
    const x = e.nativeEvent.pageX - origin.current[0];
    const y = e.nativeEvent.pageY - origin.current[1];
    let best = 0;
    items.forEach((_, i) => { const p = look.item(f, i); const q = look.item(f, best); if (Math.hypot(p.x - x, p.y - y) < Math.hypot(q.x - x, q.y - y)) best = i; });
    if (best !== at) tick();
    setAt(best);
    return best;
  };
  const onTrigger = (e: GestureResponderEvent) => {
    const [tx, ty] = look.trigger;
    return Math.hypot(e.nativeEvent.pageX - origin.current[0] - tx, e.nativeEvent.pageY - origin.current[1] - ty) < 30;
  };
  return (
    // An open drag menu keeps the touch, so dragging along it does not also scroll the page.
    <HoldTouch enabled={!!look.drag && open} style={style}>
    <View ref={box} style={{ width: look.w, height: look.h }}
      onStartShouldSetResponderCapture={(e) => {
        // Measured at each touch, as the page may have scrolled since the last one.
        box.current?.measureInWindow((x, y) => { origin.current = [x, y]; });
        return !!look.drag && open && !onTrigger(e);
      }}
      onResponderGrant={(e) => { nearest(e); }} onResponderMove={nearest} onResponderRelease={(e) => choose(nearest(e))} onResponderTerminationRequest={() => false}>
      <SceneView scene={look} frame={f} />
      {shown && (
        <View accessibilityRole="menu" accessibilityLabel={label} pointerEvents={open ? 'box-none' : 'none'} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }}>
          {items.map((it, i) => {
            const p = look.item(f, i);
            const hw = p.hw ?? 56;
            const left = (p.bx ?? p.x) - hw / 2;
            return (
              <Pressable key={it.key} accessibilityRole="menuitem" accessibilityLabel={it.label} onPressIn={() => setAt(i)} onPress={() => choose(i)}
                style={{ position: 'absolute', left, top: p.y - 22, width: hw, height: 44, opacity: p.o }}>
                <PoseFace pose={{ ...p, y: 22, ly: p.ly === undefined ? undefined : p.ly - p.y + 22 }} item={it} left={left} look={look} />
              </Pressable>
            );
          })}
        </View>
      )}
      <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: open }}
        onPressIn={() => setHeld(true)} onPressOut={() => setHeld(false)} onPress={() => { tick(); setAt(0); setOpen(!open); }}
        style={{ position: 'absolute', left: look.trigger[0] - 28, top: look.trigger[1] - 28, width: 56, height: 56, borderRadius: 28 }} />
    </View>
    </HoldTouch>
  );
}

export interface SelectOption<K extends string = string> {
  key: K;
  label: string;
  /** A picture, colour swatch or icon node before the name, or a Material Symbols name. */
  icon?: ReactNode;
}

/** A tick drawn in as `k` goes 0 to 1. */
function Tick({ k, color }: { k: number; color: string }) {
  return (
    <Svg width={20} height={20} viewBox="-10 -10 20 20">
      <Path d={TICK} fill="none" stroke={color} strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="22" strokeDashoffset={22 * (1 - k)} />
    </Svg>
  );
}

/** One choice from a short list. `look`: `menus.slide` (default), `unfold`, `wipe` or `sink`. The look draws the button
 *  and the open list, which unfolds under the button and pushes what follows down. */
export function Select<K extends string>({ options, value, onChange, label, look = slide, bare, style }: {
  options: SelectOption<K>[]; value: K; onChange: (key: K) => void; label: string; look?: SelectLook;
  /** Hide the label; it stays for screen readers. */
  bare?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const still = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [held, setHeld] = useState(false);
  const chosen = Math.max(0, options.findIndex((o) => o.key === value));
  const [at, setAt] = useState(chosen);
  const n = options.length;
  const o = useSpring(open ? 1 : 0, still, { stiffness: 420, damping: 30 });
  const mark = useSpring(at, still, { stiffness: 600, damping: 36 });
  const press = useSpring(held ? 1 : 0, still, { stiffness: 600, damping: 30 });
  const wiped = useOnce(look.wipe ? value : null, 420, still);
  const sheet = useMemo<Scene>(() => ({ h: n * ROW + 2 * PAD, draw: look.list }), [n, look]);
  // The open list and the gap above it.
  const full = n * ROW + 2 * PAD + 8;

  const choose = (i: number) => {
    tick();
    onChange(options[i].key);
    // The wipe is the point of its look, so the list stays open until it has crossed the row.
    if (look.wipe && !still) setTimeout(() => setOpen(false), 450); else setOpen(false);
  };
  const current = options[chosen];
  return (
    <View style={[{ alignSelf: 'stretch' }, style]}>
      {!bare && <Txt size={14} color="ink2" style={{ marginBottom: 6 }}>{label}</Txt>}
      <Pressable accessibilityRole="combobox" accessibilityLabel={label} accessibilityValue={{ text: current?.label }} accessibilityState={{ expanded: open }}
        onPress={() => { setAt(chosen); setOpen(!open); }} onPressIn={() => setHeld(true)} onPressOut={() => setHeld(false)}
        style={{ height: FIELD, flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 16, paddingRight: 48 }}>
        <SceneView scene={look.field} frame={{ v: o.v, press: press.v }} style={{ position: 'absolute', left: 0, top: 0, right: 0, width: 'auto' }} />
        {face(current?.icon, look.ink.field)}
        <Text numberOfLines={1} style={{ flex: 1, fontFamily: font.bold, fontSize: 16, color: look.ink.field }}>{current?.label}</Text>
      </Pressable>
      {/* Wider than the list by its shadow. */}
      <View style={{ height: Math.max(0, o.v) * full + 24, marginBottom: -24, marginHorizontal: -24, paddingHorizontal: 24, overflow: 'hidden' }} pointerEvents={open ? 'box-none' : 'none'}>
        {(open || o.v > 0.02) && (
          <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ marginTop: 8, padding: PAD }}>
            <SceneView scene={sheet} frame={{ v: o.v, v2: mark.v, n, press: wiped, text: String(chosen) }} style={{ position: 'absolute', left: 0, top: 0, right: 0, width: 'auto' }} />
            {options.map((opt, i) => {
              const k = rowIn(look, o.v, i, n);
              const picked = i === chosen;
              const ink = picked ? look.ink.picked : i === at ? look.ink.lit : look.ink.row;
              return (
                <Pressable key={opt.key} accessibilityRole="radio" accessibilityLabel={opt.label} accessibilityState={{ checked: picked }}
                  onPressIn={() => setAt(i)} onPress={() => choose(i)}
                  style={{ height: ROW, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, opacity: k,
                    transform: [{ translateY: (1 - k) * -10 + (look.keys && i === at ? 2 : 0) - (look.keys ? 3 : 0) }] }}>
                  {face(opt.icon, ink)}
                  <Text numberOfLines={1} style={{ flex: 1, fontFamily: picked ? font.bold : font.regular, fontSize: 16, color: ink }}>{opt.label}</Text>
                  {picked && <Tick k={look.wipe ? part(wiped, 0.5, 1) : 1} color={ink} />}
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
    </View>
  );
}
/** An option's picture: a node as given, or a Material Symbols name drawn as its icon in the row's colour. */
const face = (icon: ReactNode, color: string) => (typeof icon === 'string'
  ? <Text allowFontScaling={false} style={{ fontFamily: font.icon, fontSize: 20, lineHeight: 20, width: 20, textAlign: 'center', color }}>{icon}</Text> : icon);
