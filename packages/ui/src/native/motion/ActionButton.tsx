// Buttons with a moment of motion on the phone, named for what they are for and drawn by the same scenes as the web's
// (../../motion/buttons.ts). Each is one accessible button over the drawn one only (`look.hit`); the board around it takes
// no touch. The motion never delays the action, and with reduced motion they show the end state at once. Every press gives a light haptic, as Button does.
import { haptic } from '../haptics';
import { useEffect, useRef, useState, type ComponentProps, type ComponentRef, type ReactNode } from 'react';
import { Pressable, View, type AccessibilityActionEvent, type GestureResponderEvent, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { addTick, answerRays, balloon, BEAD_Y, BEADS, blackhole, charge, claim, clipboard, daynight, exporter, lens, magnet, mercury, shred, slam, spot, ticket, type Box, type ButtonLook, type PressLook } from '../../motion/buttons';
import { useFrames, useOnce, useSpring } from '../../motion/hooks';
import { Button, tap } from '../Button';
import { SceneView, type FrameProps } from './Scene';

function usePressed(still: boolean) {
  const [held, setHeld] = useState(false);
  const press = useSpring(held ? 1 : 0, still, { stiffness: 700, damping: 30 });
  return { v: press.v, events: { onPressIn: () => { tap(); setHeld(true); }, onPressOut: () => setHeld(false) } };
}

/** A scene with one accessible button over the drawn one. `label` is what it says and what screen readers hear; `hit`
 *  moves the button with a drawing that moves. */
function Drawn({ look, frame, label, playing, hit = look.hit, style, children, ...rest }: Omit<ComponentProps<typeof Pressable>, 'children' | 'style'> & {
  look: ButtonLook; frame: FrameProps; label: string; playing?: boolean; hit?: Box; style?: StyleProp<ViewStyle>; children?: ReactNode;
}) {
  return (
    <View pointerEvents="box-none" style={[{ alignSelf: 'flex-start' }, style]}>
      <SceneView scene={look} frame={{ text: label, ...frame }} playing={playing} />
      <Pressable accessibilityRole="button" accessibilityLabel={label} {...rest} style={spot(hit, look)}>{children}</Pressable>
    </View>
  );
}

/** The answer's Check button: our primary Button. When `state` turns correct it slams down from above, squashes, turns
 *  green and throws short rays; wrong gives a small shake in the weak colour. It stays mounted from one state to the next
 *  and the title can change with the state; pressing is never blocked. The caller gives the haptic when the answer comes in. */
export function AnswerButton({ state = 'idle', style, ...props }: Omit<ComponentProps<typeof Button>, 'tone'> & { state?: 'idle' | 'correct' | 'wrong' }) {
  const still = useReducedMotion();
  const y = useSharedValue(0);
  const x = useSharedValue(0);
  const sy = useSharedValue(1);
  const [shot, setShot] = useState(0);
  useEffect(() => {
    if (state === 'idle') return;
    if (state === 'correct') setShot((n) => n + 1);
    if (still) return;
    if (state === 'correct') {
      y.value = withSequence(withTiming(-26, { duration: 0 }), withTiming(5, { duration: 170, easing: Easing.in(Easing.quad) }), withTiming(-5, { duration: 120 }), withSpring(0, { mass: 0.6, stiffness: 420, damping: 14 }));
      sy.value = withSequence(withTiming(1, { duration: 150 }), withTiming(0.9, { duration: 40 }), withSpring(1, { mass: 0.5, stiffness: 500, damping: 12 }));
    } else {
      x.value = withSequence(withTiming(-6, { duration: 80 }), withTiming(5, { duration: 80 }), withTiming(-3, { duration: 80 }), withTiming(0, { duration: 90 }));
    }
  }, [state, still, x, y, sy]);
  const rays = useOnce(shot || null, 560, still);
  const move = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }, { scaleY: sy.value }] }));
  return (
    <Animated.View style={[move, style]}>
      <Button {...props} tone={state === 'correct' ? 'success' : state === 'wrong' ? 'weak' : 'brand'} />
      <SceneView scene={answerRays} frame={{ v: rays }} style={{ position: 'absolute', left: 0, right: 0, top: 0 }} />
    </Animated.View>
  );
}

/** Press and hold to fill it; when full it lands and calls `onDone`. A screen reader's double tap completes it at once.
 *  Pass `done` once it has. `look`: `buttons.charge` (default), `buttons.launch` or `buttons.ring`. */
export function HoldButton({ label, done, onDone, look = charge, ms = 900, style }: {
  label: string; done: boolean; onDone: () => void; look?: ButtonLook; ms?: number; style?: StyleProp<ViewStyle>;
}) {
  const still = useReducedMotion();
  const [held, setHeld] = useState(false);
  const [p, setP] = useState(0);
  useFrames(held && !done, (dt) => setP((q) => Math.min(1, q + (dt * 1000) / ms)));
  useEffect(() => {
    if (p < 1 || done) return;
    setHeld(false);
    setP(0);
    haptic('success');
    onDone();
  }, [p, done, onDone]);
  const fill = useSpring(held ? p : 0, still || held, { stiffness: 260, damping: 24 });
  const land = useOnce(done || null, look.ms ?? 600, still);
  return (
    <Drawn look={look} label={label} playing={held || (done && land < 1)} frame={{ v: done ? 1 : fill.v, v2: land, press: held ? 1 : 0 }} style={style}
      accessibilityHint="Press and hold" accessibilityState={{ checked: done }} accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={(e: AccessibilityActionEvent) => { if (e.nativeEvent.actionName === 'activate' && !done) onDone(); }}
      onPressIn={() => { if (!done) { tap(); setHeld(true); } }} onPressOut={() => { setHeld(false); setP(0); }} />
  );
}

/** Tap it `taps` times: the balloon swells each time, then pops into confetti and calls `onDone`. Pass `done` once it has;
 *  `doneLabel` is shown after. For cheering a friend. */
export function CheerButton({ label, doneLabel, done, onDone, taps = 3, style }: {
  label: string; doneLabel: string; done: boolean; onDone: () => void; taps?: number; style?: StyleProp<ViewStyle>;
}) {
  const still = useReducedMotion();
  const press = usePressed(still);
  const [n, setN] = useState(0);
  const full = useSpring(done ? 1 : n / taps, still, { stiffness: 380, damping: 11 });
  const pop = useOnce(done || null, balloon.ms ?? 1000, still);
  useEffect(() => { if (!done) setN(0); }, [done]);
  return (
    <Drawn {...press.events} look={balloon} label={done ? doneLabel : label} frame={{ v: full.v, v2: done ? Math.max(pop, 0.001) : 0, press: press.v }} style={style}
      onPress={() => { if (done) return; if (n + 1 >= taps) onDone(); else setN(n + 1); }} />
  );
}

type OneShotProps = { label: string; doneLabel: string; done: boolean; onPress: () => void; style?: StyleProp<ViewStyle> };
/** A button whose drawing plays once when `done` turns on, and whose words turn to `doneLabel` from `swap` on. `text`
 *  draws other words than the label, such as a code. */
function OneShot({ look, swap, label, doneLabel, done, onPress, style, text }: OneShotProps & { look: ButtonLook; swap: number; text?: string }) {
  const still = useReducedMotion();
  const press = usePressed(still);
  const k = useOnce(done || null, look.ms ?? 1000, still);
  const words = done && k >= swap ? doneLabel : label;
  return <Drawn {...press.events} look={look} label={words} playing={done && k < 1} frame={{ v: done ? Math.max(k, 0.001) : 0, press: press.v, text: text ?? words }} style={style} disabled={done} onPress={onPress} />;
}
/** Deletes at once (call your delete in `onPress`, then pass `done`): the draft is shredded into a pile of strips. */
export const DeleteButton = (p: OneShotProps) => <OneShot {...p} look={shred} swap={0.85} />;
/** Clears at once (then pass `done`): a black hole swallows the button and it comes back as `doneLabel`. */
export const ClearButton = (p: OneShotProps) => <OneShot {...p} look={blackhole} swap={0.8} />;
/** Joins at once (then pass `done`): the ticket's stub tears off and the rest is stamped. For joining a battle. */
export const JoinButton = (p: OneShotProps) => <OneShot {...p} look={ticket} swap={0.45} />;
/** Confirms at once (then pass `done`): the hard key jumps, slams down and flips over to green. */
export const SlamButton = (p: OneShotProps) => <OneShot {...p} look={slam} swap={0.23} />;
/** Starts an export (then pass `done`): the key sinks, a bar runs through it and the arrow turns into a tick. */
export const ExportButton = (p: OneShotProps) => <OneShot {...p} look={exporter} swap={0.72} />;
/** Copies `code`: pressing calls `onCopy`, which does the copying, then the code is selected and a copy of the paper lifts
 *  off (pass `done` once it has). The tick never shows before `onCopy` ran. */
export const ClipboardButton = ({ code, onCopy, ...p }: Omit<OneShotProps, 'onPress'> & { code: string; onCopy: () => void }) =>
  <OneShot {...p} look={clipboard} swap={0.5} text={code} onPress={onCopy} />;

/** A toggle: "Add" with a plus that turns into a tick as coloured blocks crash in. For adding to a plan or a list. */
export function AddButton({ label, added, onChange, style }: { label: string; added: boolean; onChange: (added: boolean) => void; style?: StyleProp<ViewStyle> }) {
  const still = useReducedMotion();
  const press = usePressed(still);
  const v = useSpring(added ? 1 : 0, still, { stiffness: 110, damping: 13 });
  return <Drawn {...press.events} look={addTick} label={label} accessibilityState={{ selected: added }} frame={{ v: v.v, press: press.v }} style={style} onPress={() => onChange(!added)} />;
}

/** One press on a material: `buttons.frost`, `mono` or `soft`. */
export function PressButton({ label, look, onPress, style }: { label: string; look: PressLook; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  const still = useReducedMotion();
  const press = usePressed(still);
  return <Drawn {...press.events} look={look} label={label} frame={{ press: press.v }} style={style} onPress={onPress} />;
}

/** A lens of liquid glass: hold it and what lies under it comes up large and sharp. */
export function GlassButton({ label, onPress, style }: { label: string; onPress?: () => void; style?: StyleProp<ViewStyle> }) {
  const still = useReducedMotion();
  const press = usePressed(still);
  return <Drawn {...press.events} look={lens} label={label} frame={{ press: press.v }} style={style} onPress={onPress} />;
}

/** A share button that pulls apart into three beads, each its own button: copy link, copy text, save. Picking one lights
 *  it and the pill shows the choice. */
export function ShareButton({ label, options, onPick, style }: {
  label: string; options: [string, string, string]; onPick: (i: 0 | 1 | 2) => void; style?: StyleProp<ViewStyle>;
}) {
  const still = useReducedMotion();
  const press = usePressed(still);
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState<{ i: number; at: number } | null>(null);
  const v = useSpring(open ? 1 : 0, still, { stiffness: 80, damping: 9 });
  const light = useOnce(pick?.at ?? null, 900, still);
  const text = pick && !open ? options[pick.i] : label;
  return (
    <View pointerEvents="box-none" style={[{ alignSelf: 'flex-start' }, style]}>
      <SceneView scene={mercury} frame={{ v: v.v, press: press.v, text, n: pick ? pick.i + 1 : 0, v2: light }} />
      {!open && <Pressable {...press.events} accessibilityRole="button" accessibilityLabel={text} accessibilityState={{ expanded: false }} onPress={() => setOpen(true)} style={spot(mercury.hit, mercury)} />}
      {open && options.map((o, i) => (
        <Pressable key={o} accessibilityRole="button" accessibilityLabel={o} onPressIn={tap} onPress={() => { onPick(i as 0 | 1 | 2); setPick({ i, at: Date.now() }); setTimeout(() => setOpen(false), still ? 0 : 450); }}
          style={spot([BEADS[i] - 28, BEAD_Y - 28, 56, 56], mercury)} />
      ))}
    </View>
  );
}

/** The phone's theme button: a window on the sky, day opening out from the moon. It shows the theme it is in. */
export function ThemeButton({ theme, onPress, style }: { theme: 'light' | 'dark'; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  const still = useReducedMotion();
  const press = usePressed(still);
  const v = useSpring(theme === 'light' ? 1 : 0, still, { stiffness: 40, damping: 12 });
  const label = theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme';
  return <Drawn {...press.events} look={daynight} label={label} frame={{ v: v.v, press: press.v, text: '' }} style={style} onPress={onPress} />;
}

/** A magnet's cap: drag it from its seat and it stretches on a neck and springs back. Tapping toggles `on` (attached). */
export function MagnetButton({ label, on, onPress, style }: { label: string; on: boolean; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  const still = useReducedMotion();
  const start = useRef<{ x: number; y: number } | null>(null);
  const dragged = useRef(false);
  const [to, setTo] = useState({ x: 0, y: 0 });
  const [held, setHeld] = useState(false);
  const x = useSpring(to.x, still, { stiffness: 330, damping: 11 });
  const y = useSpring(to.y, still, { stiffness: 330, damping: 11 });
  const attached = useSpring(on ? 1 : 0, still, { stiffness: 300, damping: 16 });
  const press = useSpring(held ? 1 : 0, still, { stiffness: 700, damping: 30 });
  const release = () => { start.current = null; setHeld(false); setTo({ x: 0, y: 0 }); };
  return (
    <View pointerEvents="box-none" style={[{ alignSelf: 'flex-start' }, style]}>
      <SceneView scene={magnet} frame={{ v: x.v, v2: y.v, n: attached.v, press: press.v, text: label }} />
      <View accessible accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} accessibilityActions={[{ name: 'activate' }]}
        onAccessibilityAction={onPress} style={spot(magnet.hit, magnet)}
        onStartShouldSetResponder={() => true}
        onResponderGrant={(e: GestureResponderEvent) => { tap(); dragged.current = false; setHeld(true); start.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY }; }}
        onResponderMove={(e: GestureResponderEvent) => {
          if (!start.current || still) return;
          const [dx, dy] = [e.nativeEvent.pageX - start.current.x, e.nativeEvent.pageY - start.current.y];
          if (Math.hypot(dx, dy) > 6) dragged.current = true;
          setTo({ x: Math.tanh(dx / 70), y: Math.tanh(dy / 70) });
        }}
        onResponderRelease={() => { if (!dragged.current) onPress(); release(); }} onResponderTerminate={release} />
    </View>
  );
}

/** The screen's main call to action. While the finger is down and moves, the face leans towards it and springs back on
 *  release. */
export function StartButton({ style, ...props }: ComponentProps<typeof Button>) {
  const still = useReducedMotion();
  const box = useRef({ x: 0, y: 0, w: 1, h: 1 });
  const view = useRef<ComponentRef<typeof View>>(null);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const lean = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }] }));
  const follow = (e: GestureResponderEvent) => {
    if (still) return;
    const b = box.current;
    const k = (n: number) => Math.max(-1, Math.min(1, n));
    x.value = withSpring(k((e.nativeEvent.pageX - b.x - b.w / 2) / (b.w / 2)) * 10, { mass: 0.5, stiffness: 300, damping: 14 });
    y.value = withSpring(k((e.nativeEvent.pageY - b.y - b.h / 2) / (b.h / 2)) * 6, { mass: 0.5, stiffness: 300, damping: 14 });
  };
  const back = () => { x.value = withSpring(0, { mass: 0.6, stiffness: 260, damping: 9 }); y.value = withSpring(0, { mass: 0.6, stiffness: 260, damping: 9 }); };
  return (
    // Measured at each touch, as the page may have scrolled since the last one.
    <View ref={view} onTouchStart={(e) => { view.current?.measureInWindow((bx, by, w, h) => { box.current = { x: bx, y: by, w, h }; }); follow(e); }}
      onTouchMove={follow} onTouchEnd={back} onTouchCancel={back} style={style}>
      <Animated.View style={lean}><Button {...props} /></Animated.View>
    </View>
  );
}

const HOPS = [0, -1, 1, 0.55];
/** A reward to claim that teases: the first three taps send it hopping aside, then it lets itself be caught and turns
 *  green (pass `done`). A screen reader's double tap and reduced motion always press it. */
export function ClaimButton({ label, done, onPress, style }: { label: string; done: boolean; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  const still = useReducedMotion();
  const press = usePressed(still);
  const [n, setN] = useState(0);
  const x = useSpring(HOPS[n], still, { stiffness: 300, damping: 16 });
  const caught = useSpring(done ? 1 : 0, still, { stiffness: 380, damping: 18 });
  const wipe = useOnce(done || null, 700, still);
  useEffect(() => { if (!done) setN(0); }, [done]);
  const [hx, hy, hw, hh] = claim.hit;
  return <Drawn {...press.events} look={claim} label={label} frame={{ v: x.v, vel: x.vel, n: caught.v, v2: wipe, press: press.v }} hit={[hx + x.v * 55, hy, hw, hh]} style={style}
    accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={() => { if (!done) onPress(); }}
    onPress={() => { if (done) return; if (!still && n < 3) setN(n + 1); else onPress(); }} />;
}
