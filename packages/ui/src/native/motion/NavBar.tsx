// Navigation on the phone, drawn by the same scenes as the web's (../../motion/navs.ts). Each item is a tab button laid
// over the drawing where the look's `item()` puts it; a new tab gives a light tick. Looks with `drag` also follow a finger
// along the bar and settle on the nearest item when it lifts.
import { haptic } from '../haptics';
import { useRef, useState, type ReactNode } from 'react';
import { Pressable, Text, View, type GestureResponderEvent, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import type { Colors } from '../../tokens';
import { bulge, dots, underline, type Ink, type NavLook, type Pose } from '../../motion/navs';
import { useSpring } from '../../motion/hooks';
import { clamp, range, type Frame } from '../../motion/scene';
import { font, useTheme } from '../theme';
import { HoldTouch } from './HoldTouch';
import { SceneView } from './Scene';

export interface NavItem<K extends string = string> {
  key: K;
  label: string;
  /** A picture or icon node, or a Material Symbols name. */
  icon?: ReactNode;
  /** A count or short word in a bubble on the icon ("3", "new"). */
  badge?: string | number;
}
interface Props<K extends string> {
  items: NavItem<K>[];
  value: K;
  onChange: (key: K) => void;
  /** The tablist's name for screen readers ("Main", "Sections"). */
  label: string;
  look?: NavLook;
  style?: StyleProp<ViewStyle>;
}
const tick = () => haptic('select');
/** A look's colour name or fixed colour. */
export const navInk = (ink: Ink, c: Colors) => (ink in c ? c[ink as keyof Colors] : ink);

/** Rest and selected colours of the same content, crossfaded by `on`. */
function Inked({ on, rest, ink, children }: { on: number; rest: string; ink: string; children: (color: string) => ReactNode }) {
  return (
    <View>
      <View style={{ opacity: 1 - on }}>{children(rest)}</View>
      <View style={{ position: 'absolute', left: 0, top: 0, opacity: on }}>{children(ink)}</View>
    </View>
  );
}

/** An item's icon and name, placed and inked by its pose, inside its button whose left edge is at `left`. Shared with
 *  <RadialMenu>. */
export function PoseFace({ pose: p, item, left, look }: {
  pose: Pose; item: Omit<NavItem, 'key'>; left: number; look: Pick<NavLook, 'ink' | 'rest' | 'icon' | 'text'> & { name?: Ink };
}) {
  const { c } = useTheme();
  const on = p.on ?? 0;
  const rest = navInk(look.rest ?? 'muted', c);
  const ink = navInk(look.ink ?? 'brandInk', c);
  const size = look.icon ?? 24;
  const text = look.text ?? 12;
  const s = p.s ?? 1;
  // Where the name opens beside the icon, the badge crosses to the icon's other side.
  const badgeLeft = size * 0.6 - (p.start ? (size * 0.6 + 10) * (p.label ?? 0) : 0);
  const name = (color: string) => <Text allowFontScaling={false} numberOfLines={1} style={{ fontFamily: font.bold, fontSize: text, color }}>{item.label}</Text>;
  // The touch must land on the button, not on its face: a label that fades out during a drag is unmounted, and iOS drops a
  // touch with the view it began on.
  return (
    <View pointerEvents="none" style={{ position: 'absolute', inset: 0 }}>
      {item.icon !== undefined && (
        <View style={{ position: 'absolute', left: p.x - left - size / 2, top: p.y - size / 2, width: size, height: size, transform: [{ scaleX: s * (p.sx ?? 1) }, { scaleY: s }] }}>
          <Inked on={on} rest={rest} ink={ink}>
            {(color) => (typeof item.icon === 'string'
              ? <Text allowFontScaling={false} style={{ fontFamily: font.icon, fontSize: size, lineHeight: size, width: size, textAlign: 'center', color }}>{item.icon}</Text>
              : <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>{item.icon}</View>)}
          </Inked>
          {item.badge !== undefined && (
            <View style={{ position: 'absolute', top: -4, left: badgeLeft, minWidth: 20, height: 20, paddingHorizontal: 4, borderRadius: 10, backgroundColor: c.ink, borderWidth: 2, borderColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>
              <Text allowFontScaling={false} style={{ fontFamily: font.bold, fontSize: 11, color: c.surface }}>{item.badge}</Text>
            </View>
          )}
        </View>
      )}
      {(p.label ?? 0) > 0.01 && (
        <View style={{ position: 'absolute', top: (p.ly ?? p.y + 20) - text * 0.7, height: text * 1.4, opacity: p.label, ...(p.start ? { left: (p.lx ?? p.x) - left } : { left: (p.lx ?? p.x) - left - 60, width: 120, alignItems: 'center' }) }}>
          {look.name ? name(navInk(look.name, c)) : <Inked on={on} rest={rest} ink={ink}>{name}</Inked>}
        </View>
      )}
    </View>
  );
}

/** A bottom bar or row of places. `look` picks the drawing (`navs.bulge`, `navs.ink` …); bulge is the default. */
export function NavBar<K extends string>({ items, value, onChange, label, look = bulge, style }: Props<K>) {
  const { c } = useTheme();
  const still = useReducedMotion();
  const [w, setW] = useState(0);
  const n = items.length;
  const index = Math.max(0, items.findIndex((it) => it.key === value));
  const [drag, setDrag] = useState<number | null>(null);
  const [held, setHeld] = useState(false);
  const startX = useRef(0);
  const span = Math.max(1, n - 1);
  const target = (drag ?? index) / span;
  // The mark follows a finger closely and settles with a little bounce; its trailing twin is slower.
  const a = useSpring(target, still, drag === null ? { stiffness: 380, damping: 26 } : { stiffness: 900, damping: 50 });
  const b = useSpring(target, still, { stiffness: 150, damping: 20 });
  const press = useSpring(held ? 1 : 0, still, { stiffness: 420, damping: 24 });
  const f: Frame = { w, h: look.h, v: a.v, v2: b.v, vel: a.vel * span, press: press.v, over: 0, t: 0, n, text: '', c, still, img: {} };

  const pick = (i: number) => { const k = items[clamp(i, 0, n - 1)].key; if (k !== value) { tick(); onChange(k); } };
  // A drag moves the mark from where it was by the finger's travel, one item per item width.
  const at = (e: GestureResponderEvent) => clamp(index + ((e.nativeEvent.pageX - startX.current) * n) / Math.max(1, w), 0, n - 1);
  const follow = (e: GestureResponderEvent) => {
    const next = at(e);
    if (drag !== null && Math.round(next) !== Math.round(drag)) tick();
    setDrag(next);
  };
  const end = (e: GestureResponderEvent) => { pick(Math.round(at(e))); setDrag(null); setHeld(false); };
  // The page took the touch (an up or down swipe that scrolls it): the mark goes back to the selected tab.
  const cancel = () => { setDrag(null); setHeld(false); };
  return (
    // A drag look keeps the touch, so dragging along the bar does not also scroll the page.
    <HoldTouch sideways enabled={!!look.drag} style={[{ alignSelf: 'stretch' }, style]}>
    <View accessibilityRole="tablist" accessibilityLabel={label} onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: look.h }}
      onTouchStart={(e) => { startX.current = e.nativeEvent.pageX; setHeld(true); }} onTouchEnd={() => drag === null && setHeld(false)} onTouchCancel={() => drag === null && setHeld(false)}
      onMoveShouldSetResponderCapture={(e) => !!look.drag && Math.abs(e.nativeEvent.pageX - startX.current) > 6}
      onResponderGrant={follow} onResponderMove={follow} onResponderRelease={end} onResponderTerminate={cancel} onResponderTerminationRequest={() => false}>
      <SceneView scene={look} frame={f} />
      {w > 0 && items.map((it, i) => {
        const p = look.item(f, i);
        const hw = p.hw ?? Math.max(44, w / n);
        const left = (p.bx ?? p.x) - hw / 2;
        return (
          <Pressable key={it.key} accessibilityRole="tab" accessibilityState={{ selected: i === index }} onPress={() => pick(i)}
            accessibilityLabel={it.badge === undefined ? it.label : `${it.label}, ${it.badge}`}
            style={{ position: 'absolute', top: 0, left, width: hw, height: look.h }}>
            {/* Only the face fades: iOS gives no touch, and VoiceOver no stop, to a button that is itself invisible. */}
            <View pointerEvents="none" style={{ position: 'absolute', inset: 0, opacity: p.o }}><PoseFace pose={p} item={it} left={left} look={look} /></View>
          </Pressable>
        );
      })}
    </View>
    </HoldTouch>
  );
}

/** Sections within a page, by name. `look`: `navs.underline` (default), `pill`, `keys` or `slide`. */
export function Tabs<K extends string>({ look = underline, ...rest }: Omit<Props<K>, 'items'> & { items: { key: K; label: string }[] }) {
  return <NavBar look={look} {...rest} />;
}

/** Dots for the pages of a carousel or a short walkthrough; each dot is a tab. */
export function Pager({ count, value, onChange, label = 'Pages', look = dots, style }: {
  count: number; value: number; onChange: (page: number) => void; label?: string; look?: NavLook; style?: StyleProp<ViewStyle>;
}) {
  const items = range(count).map((i) => ({ key: String(i), label: `Page ${i + 1} of ${count}` }));
  return <NavBar items={items} value={String(value)} onChange={(k) => onChange(Number(k))} label={label} look={look} style={style} />;
}
