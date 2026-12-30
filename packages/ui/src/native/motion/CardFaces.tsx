// Single cards that move, on the phone: one that flips, one that leans towards the finger, one whose cover slides in from
// the side you touch, and one that grows into its detail. Same names and maths as the web's (../../web/motion/CardFaces.tsx).
import { createContext, useContext, useState, type ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { size } from '../../tokens';
import { edgeOf, edgeStep, glare, layerShift, TILT, tiltOf, type Edge } from '../../motion/cards';
import { useSpring } from '../../motion/hooks';
import { clamp, lerp, part, type Scene } from '../../motion/scene';
import { useLift } from '../Card';
import { tap } from '../Button';
import { Icon } from '../Icon';
import { useTheme } from '../theme';
import { Txt } from '../Txt';
import { SceneView, type FrameProps } from './Scene';

/** The Card look (../Card.tsx) with the thicker bottom of a card you can touch. `bare` when the children are the whole
 *  face (a drawn ticket, a postcard): only the corners. */
export function useFace(bare?: boolean): ViewStyle {
  const { c } = useTheme();
  const lift = useLift(true);
  return bare ? { borderRadius: size.card.radius, overflow: 'hidden' } : { backgroundColor: c.surface, borderRadius: size.card.radius, ...lift, overflow: 'hidden' };
}

/** The corners inside a face's border. iOS cuts a picture that fills a card along the card's outer corner, straight over
 *  the border, so a full picture sits in a box with these. */
export const inFace = (bare?: boolean): ViewStyle => ({ flexGrow: 1, borderRadius: size.card.radius - (bare ? 0 : 2), overflow: 'hidden' });

/** A card with two sides; a tap turns it over. `label` names it for screen readers ("Sodium flashcard"). The back is laid
 *  over the front, so give the front the taller content. */
export function FlipCard({ front, back, label, bare, style }: { front: ReactNode; back: ReactNode; label: string; bare?: boolean; style?: StyleProp<ViewStyle> }) {
  const still = useReducedMotion();
  const card = useFace(bare);
  const [flipped, setFlipped] = useState(false);
  const k = useSpring(flipped ? 1 : 0, still, { stiffness: 260, damping: 20 });
  const turn = k.v * 180;
  const pop = 1 - Math.sin(clamp(k.v) * Math.PI) * 0.06;
  const side = (turned: boolean): ViewStyle => ({ ...card, padding: bare ? 0 : 18, backfaceVisibility: 'hidden', transform: [{ perspective: 900 }, { rotateY: `${turn + (turned ? 180 : 0)}deg` }, { scale: pop }] });
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}, ${flipped ? 'back' : 'front'}`} onPress={() => { tap(); setFlipped(!flipped); }} style={[{ alignSelf: 'stretch' }, style]}>
      <View style={side(false)} importantForAccessibility={flipped ? 'no-hide-descendants' : 'auto'} accessibilityElementsHidden={flipped}>{front}</View>
      <View style={[side(true), { position: 'absolute', inset: 0 }]} importantForAccessibility={flipped ? 'auto' : 'no-hide-descendants'} accessibilityElementsHidden={!flipped}>{back}</View>
    </Pressable>
  );
}

const Lean = createContext({ rx: 0, ry: 0 });
/** A card that leans towards the finger while its <TiltLayer>s float above it, and settles back on release. A picture, not
 *  a control; it lets the page scroll. */
export function TiltCard({ children, bare, style }: { children: ReactNode; bare?: boolean; style?: StyleProp<ViewStyle> }) {
  const still = useReducedMotion();
  const card = useFace(bare);
  const [box, setBox] = useState({ w: 1, h: 1 });
  const [aim, setAim] = useState({ rx: 0, ry: 0 });
  const rx = useSpring(aim.rx, still, { stiffness: 180, damping: 16 });
  const ry = useSpring(aim.ry, still, { stiffness: 180, damping: 16 });
  const lean = { rx: still ? 0 : rx.v, ry: still ? 0 : ry.v };
  const [touching, setTouching] = useState(false);
  const near = useSpring(touching ? 1 : 0, still, { stiffness: 300, damping: 22 });
  const follow = (x: number, y: number) => { setTouching(true); setAim(tiltOf((x / box.w) * 2 - 1, (y / box.h) * 2 - 1)); };
  const release = () => { setTouching(false); setAim({ rx: 0, ry: 0 }); };
  return (
    <View style={{ alignSelf: 'stretch' }} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      onTouchStart={(e) => follow(e.nativeEvent.locationX, e.nativeEvent.locationY)} onTouchMove={(e) => follow(e.nativeEvent.locationX, e.nativeEvent.locationY)}
      onTouchEnd={release} onTouchCancel={release}>
      {/* The touches land on this outer box, never on the moving layers, so the finger's position stays true. */}
      <View pointerEvents="none" style={[card, style, { transform: [{ perspective: 800 }, { rotateX: `${lean.rx}deg` }, { rotateY: `${lean.ry}deg` }] }]}>
        <Lean.Provider value={lean}>{children}</Lean.Provider>
        {box.w > 1 && <SceneView scene={glare(box.w, box.h)} frame={{ v: lean.ry / TILT, over: -lean.rx / TILT, press: still ? 0 : near.v }} style={{ position: 'absolute', left: 0, top: 0 }} />}
      </View>
    </View>
  );
}
/** A layer of a TiltCard. `depth` 0 stays on the card, 1 floats furthest. */
export function TiltLayer({ depth, children, style }: { depth: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { rx, ry } = useContext(Lean);
  const s = layerShift(rx, ry, depth);
  return <View style={[style, { transform: [{ translateX: s.x }, { translateY: s.y }] }]}>{children}</View>;
}
/** A drawn card face that follows its TiltCard's lean: the scene reads it as `v` (across) and `over` (down), -1 to 1. */
export function TiltScene({ scene, frame }: { scene: Scene; frame?: FrameProps }) {
  const { rx, ry } = useContext(Lean);
  return <SceneView scene={scene} frame={{ ...frame, v: ry / TILT, over: -rx / TILT }} />;
}

/** A card whose `cover` slides in from the edge you touch and leaves the same way on the next tap. `label` names what the
 *  cover shows ("Show iron's facts"). */
export function RevealCard({ children, cover, label, bare, style }: { children: ReactNode; cover: ReactNode; label: string; bare?: boolean; style?: StyleProp<ViewStyle> }) {
  const still = useReducedMotion();
  const card = useFace(bare);
  const [box, setBox] = useState({ w: 1, h: 1 });
  const [s, setS] = useState<{ open: boolean; edge: Edge }>({ open: false, edge: 'bottom' });
  const k = useSpring(s.open ? 1 : 0, still, { stiffness: 340, damping: 30 });
  const [dx, dy] = edgeStep(s.edge);
  // Unless both sides are finished pictures (`bare`), a strip of the cover shows at rest, so the card looks like it opens.
  const away = (size: number) => (bare ? size * 1.01 : size - 10);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: s.open }}
      onPress={(e) => { tap(); setS({ open: !s.open, edge: e.nativeEvent.locationX || e.nativeEvent.locationY ? edgeOf(e.nativeEvent.locationX, e.nativeEvent.locationY, box.w, box.h) : 'bottom' }); }}
      style={[{ alignSelf: 'stretch' }, card, style]}>
      <View pointerEvents="none" style={inFace(bare)} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      <View>{children}</View>
      <View importantForAccessibility={s.open ? 'auto' : 'no-hide-descendants'}
        style={{ position: 'absolute', inset: 0, transform: [{ translateX: dx * (1 - k.v) * away(box.w) }, { translateY: dy * (1 - k.v) * away(box.h) }] }}>{cover}</View>
      </View>
    </Pressable>
  );
}

const THUMB = 72;
const BANNER = 150;
const PAD = 16;
/** A card that grows into its detail and back. The `cover` picture is shared: a thumbnail beside the title when closed,
 *  a banner over it when open. */
export function ExpandCard({ cover, title, meta, children, style }: { cover: ReactNode; title: string; meta?: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const still = useReducedMotion();
  const { c } = useTheme();
  const card = useFace();
  const [open, setOpen] = useState(false);
  const k = useSpring(open ? 1 : 0, still, { stiffness: 260, damping: 24 });
  const [m, setM] = useState({ w: 320, head: 44, body: 0 });
  const v = Math.max(0, k.v);
  const inner = m.w - 2 * PAD;
  const closedH = Math.max(THUMB, m.head) + 2 * PAD;
  const openH = PAD + BANNER + 12 + m.head + 12 + m.body + PAD;
  return (
    <View onLayout={(e) => { const w = e.nativeEvent.layout.width; setM((s) => (s.w === w ? s : { ...s, w })); }} style={[{ alignSelf: 'stretch' }, card, style, { height: lerp(closedH, openH, v) }]}>
      <View style={{ position: 'absolute', left: PAD, top: PAD, width: lerp(THUMB, inner, v), height: lerp(THUMB, BANNER, v), borderRadius: 12, overflow: 'hidden', backgroundColor: c.track, alignItems: 'center', justifyContent: 'center' }}>
        {/* The banner itself, scaled to fill the thumbnail, so the small picture is the same picture. */}
        <View style={{ width: inner, height: BANNER, transform: [{ scale: Math.max(lerp(THUMB, inner, v) / inner, lerp(THUMB, BANNER, v) / BANNER) }] }}>{cover}</View>
      </View>
      <View onLayout={(e) => { const h = e.nativeEvent.layout.height; setM((s) => (s.head === h ? s : { ...s, head: h })); }}
        style={{ position: 'absolute', flexDirection: 'row', gap: 8, left: lerp(PAD + THUMB + 12, PAD, v), top: lerp(PAD + Math.max(0, (THUMB - m.head) / 2), PAD + BANNER + 12, v), width: lerp(inner - THUMB - 12, inner, v) }}>
        <View style={{ flex: 1 }}>
          <Txt size={16} weight="bold">{title}</Txt>
          {meta ? <Txt size={14} color="ink2">{meta}</Txt> : null}
        </View>
        <View style={{ transform: [{ rotate: `${v * 180}deg` }] }}><Icon name="keyboard_arrow_down" /></View>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ expanded: open }} onPress={() => { tap(); setOpen(!open); }}
        style={{ position: 'absolute', left: 0, right: 0, top: 0, height: open ? openH - m.body - PAD : closedH }} />
      <View onLayout={(e) => { const h = e.nativeEvent.layout.height; setM((s) => (s.body === h ? s : { ...s, body: h })); }} pointerEvents={open ? 'auto' : 'none'}
        importantForAccessibility={open ? 'auto' : 'no-hide-descendants'} accessibilityElementsHidden={!open}
        style={{ position: 'absolute', left: PAD, width: inner, top: PAD + BANNER + 12 + m.head + 12, opacity: part(v, 0.45, 1) }}>
        {children}
      </View>
    </View>
  );
}
